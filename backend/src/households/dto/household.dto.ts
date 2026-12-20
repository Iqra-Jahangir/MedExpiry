import { Transform } from 'class-transformer';
import { IsEnum, IsString, Length } from 'class-validator';
import { Role } from '../../common/enums';

export class UpdateHouseholdDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @Length(2, 60) name: string;
}
export class ChangeRoleDto {
  @IsEnum(Role, { message: 'role must be ADMIN or MEMBER' }) role: Role;
}
