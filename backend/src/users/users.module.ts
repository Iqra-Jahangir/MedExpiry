import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlertsModule } from '../alerts/alerts.module';
import { User } from './user.entity';
import { UsersController } from './users.controller';

@Module({ imports: [TypeOrmModule.forFeature([User]), AlertsModule], controllers: [UsersController] })
export class UsersModule {}
