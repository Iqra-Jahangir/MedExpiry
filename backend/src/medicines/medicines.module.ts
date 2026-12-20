import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlertsModule } from '../alerts/alerts.module';
import { MedicinesController } from './medicines.controller';
import { Medicine } from './medicine.entity';
import { MedicinesService } from './medicines.service';
import { ScanService } from './scan.service';

@Module({ imports: [TypeOrmModule.forFeature([Medicine]), AlertsModule], controllers: [MedicinesController], providers: [MedicinesService, ScanService] })
export class MedicinesModule {}
