import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from '../audit/audit-log.entity';
import { MedicinesModule } from '../medicines/medicines.module';
import { CoursesController } from './courses.controller';
import { CoursesService } from './courses.service';
import { DoseCourse } from './dose-course.entity';

@Module({
  imports: [TypeOrmModule.forFeature([DoseCourse, AuditLog]), MedicinesModule],
  controllers: [CoursesController],
  providers: [CoursesService],
})
export class CoursesModule {}
