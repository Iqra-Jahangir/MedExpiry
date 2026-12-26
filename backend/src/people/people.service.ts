import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';
import { AuditAction } from '../common/enums';
import { Medicine } from '../medicines/medicine.entity';
import { CreatePersonDto, UpdatePersonDto } from './dto/person.dto';
import { Person } from './person.entity';

/** Age is derived from the birth year, so it can be one year high before the birthday. */
const toView = (p: Person) => ({ ...p, age: new Date().getUTCFullYear() - p.birthYear });

@Injectable()
export class PeopleService {
  constructor(
    @InjectRepository(Person) private repo: Repository<Person>,
    @InjectDataSource() private ds: DataSource,
    private audit: AuditService,
  ) {}

  /** Every lookup is scoped to the caller's household: another household's person is simply "not found". */
  private async load(m: EntityManager, user: AuthUser, id: string) {
    const person = await m.findOne(Person, { where: { id, householdId: user.householdId } });
    if (!person) throw new NotFoundException('Family member not found');
    return person;
  }

  async list(user: AuthUser) {
    return (await this.repo.find({ where: { householdId: user.householdId }, order: { name: 'ASC' } })).map(toView);
  }

  async get(user: AuthUser, id: string) {
    return toView(await this.load(this.repo.manager, user, id));
  }

  create(user: AuthUser, dto: CreatePersonDto) {
    return this.ds.transaction(async (m) => {
      const person = await m.save(Person, m.create(Person, { ...dto, allergies: dto.allergies ?? [], householdId: user.householdId }));
      await this.audit.log(m, user, AuditAction.PERSON_CREATE, { type: 'Person', id: person.id, label: person.name });
      return toView(person);
    });
  }

  update(user: AuthUser, id: string, dto: UpdatePersonDto) {
    return this.ds.transaction(async (m) => {
      const person = await this.load(m, user, id);
      const changed = (Object.keys(dto) as (keyof UpdatePersonDto)[])
        .filter((k) => dto[k] !== undefined && JSON.stringify(dto[k]) !== JSON.stringify(person[k]));
      if (!changed.length) return toView(person);
      Object.assign(person, Object.fromEntries(changed.map((k) => [k, dto[k]])));
      await m.save(Person, person);
      // Medicines keep a copy of the name for search and CSV, so a rename has to follow through.
      if (changed.includes('name')) await m.update(Medicine, { forPersonId: id, householdId: user.householdId }, { forWhom: person.name });
      // Only field names are logged: allergy and age details stay out of the activity log.
      await this.audit.log(m, user, AuditAction.PERSON_UPDATE, { type: 'Person', id, label: person.name }, { fields: changed });
      return toView(person);
    });
  }

  /** Linked medicines stay; the database clears their forPersonId and the name text remains. */
  remove(user: AuthUser, id: string) {
    return this.ds.transaction(async (m) => {
      const person = await this.load(m, user, id);
      await m.delete(Person, { id, householdId: user.householdId });
      await this.audit.log(m, user, AuditAction.PERSON_DELETE, { type: 'Person', id, label: person.name });
      return { removed: true };
    });
  }
}
