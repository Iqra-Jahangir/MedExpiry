import { Body, Controller, Get, HttpCode, Patch, Post, Put, Query } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { Transform } from 'class-transformer';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { Role } from '../common/enums';
import { AlertsService } from './alerts.service';
import { AnalyticsService } from './analytics.service';
import { NotificationsService } from './notifications.service';
import { RemindersService } from './reminders.service';

class AlertQueryDto { @IsIn(['expiring', 'expired', 'low'], { message: 'type must be expiring, expired or low' }) type: 'expiring' | 'expired' | 'low'; }
class NotificationQueryDto { @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() unread?: boolean; }
class MarkReadDto { @IsOptional() @IsArray() @IsUUID('all', { each: true }) ids?: string[]; }
class ReminderDto {
  @IsInt() @Min(1, { message: 'Warn at least 1 day ahead' }) @Max(365, { message: 'Warn at most 365 days ahead' }) expiryLeadDays: number;
  @IsBoolean() refillAlertsOn: boolean;
}

@Controller()
export class AlertsController {
  constructor(private alerts: AlertsService, private analytics: AnalyticsService) {}
  @Get('dashboard') dashboard(@CurrentUser() u: AuthUser) { return this.alerts.dashboard(u); }
  @Get('alerts') list(@CurrentUser() u: AuthUser, @Query() q: AlertQueryDto) { return this.alerts.list(u, q.type); }
  @Get('alerts/shopping-list') shopping(@CurrentUser() u: AuthUser) { return this.alerts.shoppingList(u); }
  @Roles(Role.ADMIN) @HttpCode(200) @Post('alerts/run-check') run(@CurrentUser() u: AuthUser) { return this.alerts.runCheck(u.householdId); }
  @Get('analytics') summary(@CurrentUser() u: AuthUser) { return this.analytics.summary(u); }
}

@Controller('notifications')
export class NotificationsController {
  constructor(private svc: NotificationsService) {}
  @Get() list(@CurrentUser() u: AuthUser, @Query() q: NotificationQueryDto) { return this.svc.list(u, q.unread); }
  @Get('unread-count') async count(@CurrentUser() u: AuthUser) { return { count: await this.svc.unreadCount(u) }; }
  @Patch('read') read(@CurrentUser() u: AuthUser, @Body() dto: MarkReadDto) { return this.svc.markRead(u, dto.ids); }
}

@Controller('reminders')
export class RemindersController {
  constructor(private svc: RemindersService) {}
  @Get() get(@CurrentUser() u: AuthUser) { return this.svc.get(u); }
  @Roles(Role.ADMIN) @Put() update(@CurrentUser() u: AuthUser, @Body() dto: ReminderDto) { return this.svc.update(u, dto); }
}
