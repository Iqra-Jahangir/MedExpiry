import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditLog } from '../audit/audit-log.entity';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';
import { computeAdherence } from '../common/dose-schedule';
import { AuditAction, Role } from '../common/enums';
import { Medicine } from '../medicines/medicine.entity';
import { MedicinesService } from '../medicines/medicines.service';
import { User } from '../users/user.entity';
import { CreateCourseDto, TakenDto } from './dto/course.dto';
import { DoseCourse } from './dose-course.entity';

const isRealDate = (v: string) => {
  const d = new Date(v + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const MAX_COURSE_DAYS = 366;

@Injectable()
export class CoursesService {
  constructor(
    @InjectRepository(DoseCourse) private repo: Repository<DoseCourse>,
    @InjectRepository(AuditLog) private auditLogs: Repository<AuditLog>,
    @InjectDataSource() private ds: DataSource,
    private audit: AuditService,
    private medicines: MedicinesService,
  ) {}

  private async load(user: AuthUser, id: string) {
    const course = await this.repo.findOne({
      where: { id, householdId: user.householdId },
      relations: { medicine: true, person: true },
    });
    if (!course) throw new NotFoundException('Course not found');
    return course;
  }

  /** Taken-dose timestamps for a course, from the audit log entries use-a-dose wrote. */
  private async takenAts(householdId: string, courseId: string): Promise<Date[]> {
    const logs = await this.auditLogs.createQueryBuilder('a')
      .where('a.householdId = :h AND a.action = :act', { h: householdId, act: AuditAction.MEDICINE_USE })
      .andWhere("a.details ->> 'courseId' = :cid", { cid: courseId })
      .orderBy('a.createdAt', 'ASC')
      .getMany();
    return logs.map((l) => l.createdAt);
  }

  private async view(user: AuthUser, course: DoseCourse, withSlots = false) {
    const { adherence, slots } = computeAdherence(
      course,
      await this.takenAts(user.householdId, course.id),
      new Date(),
      { quantity: course.medicine.quantity, unit: course.medicine.unit, medicineName: course.medicine.name },
    );
    return {
      id: course.id,
      medicineId: course.medicineId,
      medicine: { id: course.medicine.id, name: course.medicine.name, unit: course.medicine.unit, quantity: course.medicine.quantity, activeIngredient: course.medicine.activeIngredient },
      personId: course.personId,
      person: { id: course.person.id, name: course.person.name },
      doseAmount: course.doseAmount,
      timesPerDay: course.timesPerDay,
      startDate: course.startDate,
      endDate: course.endDate,
      notes: course.notes,
      createdById: course.createdById,
      createdAt: course.createdAt,
      adherence,
      ...(withSlots ? { slots } : {}),
    };
  }

  async list(user: AuthUser) {
    const courses = await this.repo.find({
      where: { householdId: user.householdId },
      relations: { medicine: true, person: true },
      order: { endDate: 'DESC', createdAt: 'DESC' },
    });
    return Promise.all(courses.map((c) => this.view(user, c)));
  }

  async get(user: AuthUser, id: string) {
    return this.view(user, await this.load(user, id), true);
  }

  create(user: AuthUser, dto: CreateCourseDto) {
    if (!isRealDate(dto.startDate) || !isRealDate(dto.endDate)) throw new BadRequestException('Enter real start and end dates');
    if (dto.endDate < dto.startDate) throw new BadRequestException('The end date cannot be before the start date');
    const days = (Date.parse(dto.endDate) - Date.parse(dto.startDate)) / 86400000 + 1;
    if (days > MAX_COURSE_DAYS) throw new BadRequestException(`A course can be at most ${MAX_COURSE_DAYS} days long`);
    return this.ds.transaction(async (m) => {
      const med = await m.findOne(Medicine, { where: { id: dto.medicineId, householdId: user.householdId } });
      if (!med) throw new BadRequestException('That medicine does not exist in your household');
      const person = await m.findOne(User, { where: { id: dto.personId, householdId: user.householdId } });
      if (!person) throw new BadRequestException('That person is not in your household');
      const course = await m.save(DoseCourse, m.create(DoseCourse, {
        medicineId: dto.medicineId, personId: dto.personId,
        doseAmount: dto.doseAmount ?? 1, timesPerDay: dto.timesPerDay,
        startDate: dto.startDate, endDate: dto.endDate, notes: dto.notes ?? null,
        householdId: user.householdId, createdById: user.id,
      }));
      await this.audit.log(m, user, AuditAction.COURSE_CREATE, { type: 'DoseCourse', id: course.id, label: med.name },
        { medicineId: med.id, personId: person.id, personName: person.name, doseAmount: course.doseAmount, timesPerDay: course.timesPerDay, startDate: course.startDate, endDate: course.endDate });
      course.medicine = med;
      course.person = person;
      return this.view(user, course, true);
    });
  }

  /**
   * The Taken button: records one scheduled dose through the existing
   * use-a-dose workflow (stock, audit, low-stock alert, safety warnings),
   * tagged with the course so adherence can be derived from the audit log.
   */
  async taken(user: AuthUser, id: string, dto: TakenDto) {
    const course = await this.load(user, id);
    const result = await this.medicines.useDose(user, course.medicineId, {
      amount: course.doseAmount,
      personId: course.personId,
      confirmWarnings: dto.confirmWarnings,
      allowExpired: dto.allowExpired,
      note: dto.note,
    }, { courseId: course.id });
    const fresh = await this.load(user, id);
    return { ...result, course: await this.view(user, fresh, true) };
  }

  remove(user: AuthUser, id: string) {
    return this.ds.transaction(async (m) => {
      const course = await m.findOne(DoseCourse, { where: { id, householdId: user.householdId }, relations: { medicine: true } });
      if (!course) throw new NotFoundException('Course not found');
      if (user.role !== Role.ADMIN && course.createdById !== user.id && course.personId !== user.id)
        throw new ForbiddenException('Only an admin, the person on the course, or whoever created it can delete this course');
      await m.delete(DoseCourse, { id });
      await this.audit.log(m, user, AuditAction.COURSE_DELETE, { type: 'DoseCourse', id, label: course.medicine.name },
        { medicineId: course.medicineId, personId: course.personId, startDate: course.startDate, endDate: course.endDate });
      return { removed: true };
    });
  }
}
