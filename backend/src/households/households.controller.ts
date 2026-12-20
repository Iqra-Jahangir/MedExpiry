import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { Role } from '../common/enums';
import { ChangeRoleDto, UpdateHouseholdDto } from './dto/household.dto';
import { HouseholdsService } from './households.service';

@Controller('households')
export class HouseholdsController {
  constructor(private svc: HouseholdsService) {}

  @Get('me') me(@CurrentUser() u: AuthUser) { return this.svc.me(u); }
  @Roles(Role.ADMIN) @Patch('me') rename(@CurrentUser() u: AuthUser, @Body() dto: UpdateHouseholdDto) { return this.svc.rename(u, dto.name); }
  @Get('members') members(@CurrentUser() u: AuthUser) { return this.svc.members(u); }
  @Roles(Role.ADMIN) @Delete('members/:id') remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.removeMember(u, id); }
  @Roles(Role.ADMIN) @Patch('members/:id/role') role(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ChangeRoleDto) { return this.svc.changeRole(u, id, dto.role); }
  @Roles(Role.ADMIN) @Post('invite-code/regenerate') regenerate(@CurrentUser() u: AuthUser) { return this.svc.regenerateInvite(u); }
}
