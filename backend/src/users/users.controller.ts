import { BadRequestException, Body, Controller, HttpCode, Patch, Post, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { Repository } from 'typeorm';
import { DigestService } from '../alerts/digest.service';
import { PASSWORD_MSG, PASSWORD_RULE } from '../auth/dto/auth.dto';
import { AuthUser, CurrentUser } from '../common/decorators';
import { User } from './user.entity';

class UpdateProfileDto {
  @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @Length(2, 60) name?: string;
  @IsOptional() @IsBoolean({ message: 'emailReminders must be true or false' }) emailReminders?: boolean;
  @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? (value.trim() || null) : value)) @IsString() @MaxLength(500, { message: 'Allergies must be 500 characters or fewer' }) allergies?: string | null;
}
class ChangePasswordDto {
  @IsString() currentPassword: string;
  @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MSG }) newPassword: string;
}

@Controller('users')
export class UsersController {
  constructor(@InjectRepository(User) private users: Repository<User>, private digest: DigestService) {}

  @Patch('me')
  async update(@CurrentUser() u: AuthUser, @Body() dto: UpdateProfileDto) {
    const patch: Partial<User> = {};
    if (dto.name) patch.name = dto.name;
    if (dto.emailReminders !== undefined) patch.emailReminders = dto.emailReminders;
    if (dto.allergies !== undefined) patch.allergies = dto.allergies;
    if (Object.keys(patch).length) await this.users.update(u.id, patch);
    const fresh = await this.users.findOneByOrFail({ id: u.id });
    return { id: fresh.id, name: fresh.name, email: fresh.email, role: fresh.role, householdId: fresh.householdId, emailReminders: fresh.emailReminders, allergies: fresh.allergies ?? null };
  }

  /** Sends the signed-in person an example reminder email (or prints it in the server log when SMTP is not configured). */
  @HttpCode(200) @Post('me/test-email')
  testEmail(@CurrentUser() u: AuthUser) { return this.digest.sendTest(u); }

  @Patch('me/password')
  async password(@CurrentUser() u: AuthUser, @Body() dto: ChangePasswordDto) {
    const user = await this.users.createQueryBuilder('u').addSelect('u.passwordHash').where('u.id = :id', { id: u.id }).getOneOrFail();
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) throw new UnauthorizedException('Current password is incorrect');
    if (dto.currentPassword === dto.newPassword) throw new BadRequestException('Choose a password different from the current one');
    await this.users.update(u.id, { passwordHash: await bcrypt.hash(dto.newPassword, 10) });
    return { changed: true };
  }
}
