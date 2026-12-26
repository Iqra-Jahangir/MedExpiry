import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { StorageType } from '../common/enums';
import { Category } from '../categories/category.entity';
import { Person } from '../people/person.entity';
import { Household } from '../households/household.entity';
import { User } from '../users/user.entity';

@Entity('medicines')
@Check('"quantity" >= 0')
@Check('"lowStockThreshold" >= 0')
@Check('"useWithinDays" IS NULL OR "useWithinDays" >= 1')
export class Medicine {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 100 }) name: string;
  /** Generic/active ingredient (e.g. "paracetamol") used by the pre-dose safety checks. */
  @Column({ type: 'varchar', length: 100, nullable: true }) activeIngredient: string | null;
  @Column({ type: 'int' }) quantity: number;
  @Column({ length: 20, default: 'tablets' }) unit: string;
  @Column({ type: 'int', default: 5 }) lowStockThreshold: number;
  @Index() @Column({ type: 'date' }) expiryDate: string;
  /** Optional date the bottle/tube/box was first opened. Used with useWithinDays for effective expiry. */
  @Column({ type: 'date', nullable: true }) openedOn: string | null;
  /** Optional shelf life in days after opening (e.g. 28 for eye drops or syrups). */
  @Column({ type: 'int', nullable: true }) useWithinDays: number | null;
  @Column({ type: 'enum', enum: StorageType, default: StorageType.ROOM_TEMPERATURE }) storage: StorageType;
  @Column({ type: 'varchar', length: 60, nullable: true }) forWhom: string | null;
  /** Set when the medicine is for a saved family member; forWhom then holds that person's name. */
  @ManyToOne(() => Person, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'forPersonId' }) forPerson: Person | null;
  @Index() @Column({ type: 'uuid', nullable: true }) forPersonId: string | null;
  @Column({ type: 'text', nullable: true }) notes: string | null;
  @Column({ type: 'timestamp', nullable: true }) lastRefilledAt: Date | null;
  @ManyToOne(() => Category, (c) => c.medicines, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'categoryId' }) category: Category | null;
  @Column({ type: 'uuid', nullable: true }) categoryId: string | null;
  @ManyToOne(() => Household, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'householdId' }) household: Household;
  @Index() @Column() householdId: string;
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'createdById' }) createdBy: User | null;
  @Column({ type: 'uuid', nullable: true }) createdById: string | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
