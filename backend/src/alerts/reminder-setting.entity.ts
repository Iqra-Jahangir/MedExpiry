import { Check, Column, Entity, JoinColumn, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Household } from '../households/household.entity';

@Entity('reminder_settings')
@Check('"expiryLeadDays" BETWEEN 1 AND 365')
export class ReminderSetting {
  @PrimaryGeneratedColumn('uuid') id: string;
  @OneToOne(() => Household, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'householdId' }) household: Household;
  @Column({ unique: true }) householdId: string;
  @Column({ type: 'int', default: 30 }) expiryLeadDays: number;
  @Column({ default: true }) refillAlertsOn: boolean;
}
