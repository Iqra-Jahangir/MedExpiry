import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Household } from '../households/household.entity';

/** A family member who does not need an account (child, elderly relative). Always belongs to one household. */
@Entity('people')
export class Person {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 60 }) name: string;
  @Column({ type: 'int' }) birthYear: number;
  @Column({ type: 'text', array: true, default: '{}' }) allergies: string[];
  @ManyToOne(() => Household, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'householdId' }) household: Household;
  @Index() @Column() householdId: string;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
