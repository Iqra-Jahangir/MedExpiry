import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsNotEmpty, IsString, Length, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';

const trim = ({ value }: { value: any }) => (typeof value === 'string' ? value.trim() : value);
export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/;
export const PASSWORD_MSG = 'Password must be 8-64 characters and include at least one letter and one number';

export class RegisterDto {
  @Transform(trim) @IsString() @Length(2, 60) name: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)) @IsEmail({}, { message: 'Enter a valid email address' }) @MaxLength(120) email: string;
  @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MSG }) password: string;
  @IsIn(['create', 'join'], { message: 'mode must be "create" or "join"' }) mode: 'create' | 'join';
  @ValidateIf((o) => o.mode === 'create') @Transform(trim) @IsString() @Length(2, 60, { message: 'Household name must be 2-60 characters' }) householdName?: string;
  @ValidateIf((o) => o.mode === 'join') @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value)) @IsString() @Length(6, 8, { message: 'Enter the invite code from your household admin' }) inviteCode?: string;
}

export class LoginDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)) @IsEmail({}, { message: 'Enter a valid email address' }) email: string;
  @IsString() @IsNotEmpty() password: string;
}
