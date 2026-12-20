import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { NotificationType } from '../common/enums';
import { Medicine } from '../medicines/medicine.entity';
import { User } from '../users/user.entity';

@Entity('notifications')
@Unique(['userId', 'dedupeKey'])
export class Notification {
  @PrimaryGeneratedColumn('uuid') id: string;
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' }) user: User;
  @Column() userId: string;
  @Column() householdId: string;
  @Column({ type: 'enum', enum: NotificationType }) type: NotificationType;
  @Column({ length: 255 }) message: string;
  @ManyToOne(() => Medicine, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'medicineId' }) medicine: Medicine | null;
  @Column({ type: 'uuid', nullable: true }) medicineId: string | null;
  @Column({ default: false }) isRead: boolean;
  /** Prevents the same alert being created twice (e.g. daily job + manual run). */
  @Column({ length: 120 }) dedupeKey: string;
  /** Set once this alert has been included in an email, so it is never emailed twice. */
  @Column({ type: 'timestamp', nullable: true }) emailedAt: Date | null;
  @CreateDateColumn() createdAt: Date;
}
