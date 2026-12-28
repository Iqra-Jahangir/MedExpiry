import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsString, Length, MaxLength, Min, Validate, ValidateIf, ValidatorConstraint, ValidatorConstraintInterface } from 'class-validator';

@ValidatorConstraint({ name: 'notInFuture' })
class NotInFuture implements ValidatorConstraintInterface {
  validate(v: unknown) { return typeof v === 'number' && v <= new Date().getUTCFullYear(); }
  defaultMessage() { return 'Birth year cannot be in the future'; }
}

const trim = ({ value }: { value: any }) => (typeof value === 'string' ? value.trim() : value);
/** Trims entries, drops blanks and case-insensitive repeats. Non-strings are left for the validator to reject. */
const cleanList = ({ value }: { value: any }) => {
  if (!Array.isArray(value)) return value;
  const seen = new Set<string>();
  return value.map((v) => (typeof v === 'string' ? v.trim() : v)).filter((v) => {
    if (typeof v !== 'string') return true;
    const key = v.toLowerCase();
    if (!v || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
/** Unlike @IsOptional(), this still rejects an explicit null. */
const Optional = () => ValidateIf((_o, v) => v !== undefined);

export class CreatePersonDto {
  @Transform(trim) @IsString() @Length(1, 60, { message: 'Name is required (max 60 characters)' }) name: string;

  @IsInt({ message: 'Birth year must be a whole number' }) @Min(1900, { message: 'Birth year must be 1900 or later' }) @Validate(NotInFuture)
  birthYear: number;

  @Optional() @Transform(cleanList) @IsArray({ message: 'Allergies must be a list' }) @ArrayMaxSize(30, { message: 'At most 30 allergies' })
  @IsString({ each: true, message: 'Each allergy must be text' }) @MaxLength(60, { each: true, message: 'Each allergy can be at most 60 characters' })
  allergies?: string[];
}

export class UpdatePersonDto {
  @Optional() @Transform(trim) @IsString() @Length(1, 60, { message: 'Name is required (max 60 characters)' }) name?: string;

  @Optional() @IsInt({ message: 'Birth year must be a whole number' }) @Min(1900, { message: 'Birth year must be 1900 or later' }) @Validate(NotInFuture)
  birthYear?: number;

  @Optional() @Transform(cleanList) @IsArray({ message: 'Allergies must be a list' }) @ArrayMaxSize(30, { message: 'At most 30 allergies' })
  @IsString({ each: true, message: 'Each allergy must be text' }) @MaxLength(60, { each: true, message: 'Each allergy can be at most 60 characters' })
  allergies?: string[];
}
