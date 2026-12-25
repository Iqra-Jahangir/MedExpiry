import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { Role } from '../common/enums';
import { CreateMedicineDto, MarkOpenedDto, MedicineQueryDto, RefillDto, UpdateMedicineDto, SafetyCheckDto, UseDoseDto } from './dto/medicine.dto';
import { ScanDto } from './dto/scan.dto';
import { ScanService } from './scan.service';
import { MedicinesService } from './medicines.service';

@Controller('medicines')
export class MedicinesController {
  constructor(private svc: MedicinesService, private scanner: ScanService) {}

  @Get() list(@CurrentUser() u: AuthUser, @Query() q: MedicineQueryDto) { return this.svc.list(u, q); }
  @Get('export.csv') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="medicines.csv"')
  exportCsv(@CurrentUser() u: AuthUser) { return this.svc.exportCsv(u); }
  /** Photo of a box -> suggested name / expiry / amount. Nothing is saved: the form is pre-filled for the user to confirm. */
  @HttpCode(200) @Post('scan') scan(@CurrentUser() u: AuthUser, @Body() dto: ScanDto) { return this.scanner.scan(u.id, dto.imageBase64, dto.mediaType); }
  @Post() create(@CurrentUser() u: AuthUser, @Body() dto: CreateMedicineDto) { return this.svc.create(u, dto); }
  @Get(':id') get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }
  @Patch(':id') update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMedicineDto) { return this.svc.update(u, id, dto); }
  /** Deleting is admin-only: members can use and refill, but not remove records. */
  @Roles(Role.ADMIN) @Delete(':id') remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.remove(u, id); }
  /** Pre-dose safety warnings (allergy / duplicate ingredient / interactions); records nothing. */
  @HttpCode(200) @Post(':id/safety-check') safetyCheck(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SafetyCheckDto) { return this.svc.safetyCheck(u, id, dto.personId); }
  @HttpCode(200) @Post(':id/use') use(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UseDoseDto) { return this.svc.useDose(u, id, dto); }
  @HttpCode(200) @Post(':id/refill') refill(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RefillDto) { return this.svc.refill(u, id, dto); }
  @HttpCode(200) @Post(':id/open') markOpened(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MarkOpenedDto) { return this.svc.markOpened(u, id, dto); }
  @Get(':id/history') history(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.history(u, id); }
}
