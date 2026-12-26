import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { Role } from '../common/enums';
import { CreatePersonDto, UpdatePersonDto } from './dto/person.dto';
import { PeopleService } from './people.service';

@Controller('people')
export class PeopleController {
  constructor(private svc: PeopleService) {}

  @Get() list(@CurrentUser() u: AuthUser) { return this.svc.list(u); }
  @Get(':id') get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }
  @Roles(Role.ADMIN, Role.MEMBER) @Post() create(@CurrentUser() u: AuthUser, @Body() dto: CreatePersonDto) { return this.svc.create(u, dto); }
  @Roles(Role.ADMIN, Role.MEMBER) @Patch(':id') update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePersonDto) { return this.svc.update(u, id, dto); }
  @Roles(Role.ADMIN, Role.MEMBER) @Delete(':id') remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.remove(u, id); }
}
