import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Household } from '../households/household.entity';
import { Medicine } from '../medicines/medicine.entity';
import { User } from '../users/user.entity';

/**
 * A dose course (Member 2): e.g. Amoxicillin, 1 capsule, 3 times a day,
 * 1-7 Dec. Taken doses themselves are recorded through the existing
 * use-a-dose workflow and found again via the audit log (details.courseId),
 * so stock, audit and low-stock alerts stay in one place.
 */
@Entity('dose_courses')
@Check('"doseAmount" >= 1')
@Check('"timesPerDay" BETWEEN 1 AND 6')
@Check('"endDate" >= "startDate"')
export class DoseCourse {
  @PrimaryGeneratedColumn('uuid') id: string;
  @ManyToOne(() => Medicine, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'medicineId' }) medicine: Medicine;
  @Index() @Column() medicineId: string;
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'personId' }) person: User;
  @Column() personId: string;
  @Column({ type: 'int', default: 1 }) doseAmount: number;
  @Column({ type: 'int' }) timesPerDay: number;
  @Column({ type: 'date' }) startDate: string;
  @Column({ type: 'date' }) endDate: string;
  @Column({ type: 'text', nullable: true }) notes: string | null;
  @ManyToOne(() => Household, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'householdId' }) household: Household;
  @Index() @Column() householdId: string;
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'createdById' }) createdBy: User | null;
  @Column({ type: 'uuid', nullable: true }) createdById: string | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
