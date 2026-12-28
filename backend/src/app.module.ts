import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlertsModule } from './alerts/alerts.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { CoursesModule } from './courses/courses.module';
import { MailModule } from './mail/mail.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { HouseholdsModule } from './households/households.module';
import { MedicinesModule } from './medicines/medicines.module';
import { PeopleModule } from './people/people.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (c: ConfigService) => ({
        type: 'postgres' as const, host: c.get<string>('DB_HOST', 'localhost'), port: Number(c.get('DB_PORT', 5432)),
        username: c.get<string>('DB_USER'), password: c.get<string>('DB_PASSWORD'), database: c.get<string>('DB_NAME'),
        ssl: c.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false,
        autoLoadEntities: true, synchronize: c.get('DB_SYNC') === 'true',
        dropSchema: c.get('DB_DROP_SCHEMA') === 'true',
      }),
    }),
    MailModule, AuditModule, AuthModule, UsersModule, HouseholdsModule, CategoriesModule, MedicinesModule, PeopleModule, CoursesModule, AlertsModule,
  ],
  // Everything is protected by default; @Public() opts a route out and @Roles() restricts by role.
  providers: [{ provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: RolesGuard }],
})
export class AppModule {}
