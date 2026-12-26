import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, Validate, ValidatorConstraint, ValidatorConstraintInterface } from 'class-validator';
import { StorageType } from '../../common/enums';

@ValidatorConstraint({ name: 'realDate' })
class RealDate implements ValidatorConstraintInterface {
  validate(v: any) { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const d = new Date(v + 'T00:00:00Z'); return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v; }
  defaultMessage() { return 'Enter a real date in YYYY-MM-DD format'; }
}
const trim = ({ value }: { value: any }) => (typeof value === 'string' ? value.trim() : value);
const emptyToNull = ({ value }: { value: any }) => (value === '' ? null : value);

export class CreateMedicineDto {
  @Transform(trim) @IsString() @Length(1, 100, { message: 'Name is required (max 100 characters)' }) name: string;
  @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value)) @IsString() @MaxLength(100) activeIngredient?: string | null;
  @IsInt({ message: 'Quantity must be a whole number' }) @Min(0) @Max(100000) quantity: number;
  @IsOptional() @Transform(trim) @IsString() @Length(1, 20) unit?: string;
  @IsOptional() @IsInt() @Min(0) @Max(100000) lowStockThreshold?: number;
  @Validate(RealDate) expiryDate: string;
  @IsOptional() @Transform(emptyToNull) @Validate(RealDate) openedOn?: string | null;
  @IsOptional() @Transform(emptyToNull) @IsInt({ message: 'Shelf life after opening must be a whole number of days' }) @Min(1, { message: 'Shelf life after opening must be at least 1 day' }) @Max(3650, { message: 'Shelf life after opening must be at most 3650 days' }) useWithinDays?: number | null;
  @IsOptional() @Transform(emptyToNull) @IsUUID() categoryId?: string | null;
  @IsOptional() @IsEnum(StorageType, { message: 'Storage must be one of ' + Object.values(StorageType).join(', ') }) storage?: StorageType;
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(60) forWhom?: string | null;
  @IsOptional() @Transform(emptyToNull) @IsUUID() forPersonId?: string | null;
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(500) notes?: string | null;
}
export class UpdateMedicineDto extends PartialType(CreateMedicineDto) {}

export class MedicineQueryDto {
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsIn(['EXPIRED', 'EXPIRING', 'LOW', 'GOOD']) status?: 'EXPIRED' | 'EXPIRING' | 'LOW' | 'GOOD';
  @IsOptional() @IsEnum(StorageType) storage?: StorageType;
  @IsOptional() @IsIn(['expiry', 'name', 'quantity']) sort?: 'expiry' | 'name' | 'quantity';
}

export class UseDoseDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) amount?: number;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(200) note?: string;
  @IsOptional() @IsBoolean() allowExpired?: boolean;
  /** Who is taking the dose (defaults to the signed-in person); used by the safety checks. */
  @IsOptional() @IsUUID() personId?: string;
  /** Set after the person has seen the safety warnings and chosen to continue anyway. */
  @IsOptional() @IsBoolean() confirmWarnings?: boolean;
}
export class SafetyCheckDto {
  @IsOptional() @IsUUID() personId?: string;
}
export class RefillDto {
  @Type(() => Number) @IsInt({ message: 'Amount must be a whole number' }) @Min(1) @Max(100000) amount: number;
  @IsOptional() @Validate(RealDate) expiryDate?: string;
}
export class MarkOpenedDto {
  @IsOptional() @Transform(emptyToNull) @Validate(RealDate) openedOn?: string | null;
  @IsOptional() @Transform(emptyToNull) @IsInt({ message: 'Shelf life after opening must be a whole number of days' }) @Min(1, { message: 'Shelf life after opening must be at least 1 day' }) @Max(3650, { message: 'Shelf life after opening must be at most 3650 days' }) useWithinDays?: number | null;
}
