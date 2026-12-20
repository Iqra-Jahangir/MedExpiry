import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { Household } from '../households/household.entity';
import { Medicine } from '../medicines/medicine.entity';

@Entity('categories')
@Unique(['householdId', 'name'])
export class Category {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 40 }) name: string;
  @ManyToOne(() => Household, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'householdId' }) household: Household;
  @Column() householdId: string;
  @OneToMany(() => Medicine, (m) => m.category) medicines: Medicine[];
}
