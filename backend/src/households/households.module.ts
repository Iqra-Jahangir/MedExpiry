import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/user.entity';
import { HouseholdsController } from './households.controller';
import { Household } from './household.entity';
import { HouseholdsService } from './households.service';

@Module({ imports: [TypeOrmModule.forFeature([Household, User])], controllers: [HouseholdsController], providers: [HouseholdsService], exports: [HouseholdsService] })
export class HouseholdsModule {}
