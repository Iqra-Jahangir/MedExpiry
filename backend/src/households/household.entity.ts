import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { User } from '../users/user.entity';

@Entity('households')
export class Household {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 60 }) name: string;
  @Column({ unique: true, length: 8 }) inviteCode: string;
  @OneToMany(() => User, (u) => u.household) users: User[];
  @CreateDateColumn() createdAt: Date;
}
