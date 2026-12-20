import { Controller, Get, Query } from '@nestjs/common';
import { IsDateString, IsOptional, IsString, IsUUID, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { CurrentUser, AuthUser, Roles } from '../common/decorators';
import { Role } from '../common/enums';
import { AuditService } from './audit.service';

class AuditQueryDto {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsUUID() userId?: string;
  @IsOptional() @IsString() action?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

@Controller('audit-logs')
export class AuditController {
  constructor(private audit: AuditService) {}

  /** Admin-only activity log for the whole household. */
  @Roles(Role.ADMIN)
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() q: AuditQueryDto) { return this.audit.list(user, q); }
}
