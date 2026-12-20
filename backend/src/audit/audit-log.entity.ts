import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Household } from '../households/household.entity';
import { User } from '../users/user.entity';

/** Server-side activity log: who did what, to which record, and when. Never holds secrets. */
@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 40 }) action: string;
  @Column({ length: 30 }) entityType: string;
  @Index() @Column({ type: 'varchar', nullable: true }) entityId: string | null;
  @Column({ type: 'varchar', length: 120, nullable: true }) entityLabel: string | null;
  @Column({ type: 'jsonb', default: {} }) details: Record<string, any>;
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'userId' }) user: User | null;
  @Column({ type: 'uuid', nullable: true }) userId: string | null;
  /** Snapshot so the log stays readable after a member leaves. */
  @Column({ length: 60 }) actorName: string;
  @ManyToOne(() => Household, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'householdId' }) household: Household;
  @Index() @Column() householdId: string;
  @Index() @CreateDateColumn() createdAt: Date;
}
