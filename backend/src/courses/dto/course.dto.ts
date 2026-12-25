import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MSG = 'Enter a real date in YYYY-MM-DD format';

export class CreateCourseDto {
  @IsUUID() medicineId: string;
  @IsUUID() personId: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) doseAmount?: number;
  @Type(() => Number) @IsInt({ message: 'Times per day must be a whole number' }) @Min(1) @Max(6, { message: 'Times per day must be between 1 and 6' }) timesPerDay: number;
  @Matches(DATE, { message: DATE_MSG }) startDate: string;
  @Matches(DATE, { message: DATE_MSG }) endDate: string;
  @IsOptional() @Transform(({ value }) => (value === '' ? null : value)) @IsString() @MaxLength(300) notes?: string | null;
}

export class TakenDto {
  @IsOptional() @IsBoolean() confirmWarnings?: boolean;
  @IsOptional() @IsBoolean() allowExpired?: boolean;
  @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MaxLength(200) note?: string;
}
