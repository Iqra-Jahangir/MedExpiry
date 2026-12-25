import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Role } from '../common/enums';
import { Household } from '../households/household.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 60 }) name: string;
  @Column({ unique: true, length: 120 }) email: string;
  @Column({ select: false }) passwordHash: string;
  @Column({ type: 'enum', enum: Role, default: Role.MEMBER }) role: Role;
  @ManyToOne(() => Household, (h) => h.users, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'householdId' }) household: Household;
  @Column() householdId: string;
  /** Daily email digest of new alerts (see DigestService). On by default; each person can turn it off. */
  @Column({ default: true }) emailReminders: boolean;
  /** Optional known allergies shown on the printable Doctor-visit summary. */
  @Column({ type: 'text', nullable: true }) allergies: string | null;
  @CreateDateColumn() createdAt: Date;
}
