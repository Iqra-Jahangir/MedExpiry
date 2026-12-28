import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlertsModule } from '../alerts/alerts.module';
import { AuditLog } from '../audit/audit-log.entity';
import { Person } from '../people/person.entity';
import { User } from '../users/user.entity';
import { DrugInteractionsService } from './drug-interactions.service';
import { Medicine } from './medicine.entity';
import { MedicinesController } from './medicines.controller';
import { MedicinesService } from './medicines.service';
import { SafetyService } from './safety.service';
import { ScanService } from './scan.service';

@Module({
  imports: [TypeOrmModule.forFeature([Medicine, User, AuditLog, Person]), AlertsModule],
  controllers: [MedicinesController],
  providers: [MedicinesService, ScanService, SafetyService, DrugInteractionsService],
  exports: [MedicinesService, SafetyService, DrugInteractionsService],
})
export class MedicinesModule {}
