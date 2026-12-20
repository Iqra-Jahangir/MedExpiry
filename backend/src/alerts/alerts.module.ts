import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from '../audit/audit-log.entity';
import { Household } from '../households/household.entity';
import { Medicine } from '../medicines/medicine.entity';
import { User } from '../users/user.entity';
import { AlertsController, NotificationsController, RemindersController } from './alerts.controllers';
import { AlertsService } from './alerts.service';
import { AnalyticsService } from './analytics.service';
import { DigestService } from './digest.service';
import { Notification } from './notification.entity';
import { NotificationsService } from './notifications.service';
import { ReminderSetting } from './reminder-setting.entity';
import { RemindersService } from './reminders.service';

@Module({
  imports: [TypeOrmModule.forFeature([Notification, ReminderSetting, Medicine, AuditLog, Household, User])],
  controllers: [AlertsController, NotificationsController, RemindersController],
  providers: [AlertsService, AnalyticsService, NotificationsService, RemindersService, DigestService],
  exports: [NotificationsService, RemindersService, DigestService],
})
export class AlertsModule {}
