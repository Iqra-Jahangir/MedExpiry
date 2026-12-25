import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../common/decorators';
import { CoursesService } from './courses.service';
import { CreateCourseDto, TakenDto } from './dto/course.dto';

@Controller('courses')
export class CoursesController {
  constructor(private svc: CoursesService) {}

  @Get() list(@CurrentUser() u: AuthUser) { return this.svc.list(u); }
  @Post() create(@CurrentUser() u: AuthUser, @Body() dto: CreateCourseDto) { return this.svc.create(u, dto); }
  @Get(':id') get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }
  /** Taken button: one scheduled dose, via the existing use-a-dose workflow. */
  @HttpCode(200) @Post(':id/taken') taken(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TakenDto) { return this.svc.taken(u, id, dto); }
  @Delete(':id') remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.remove(u, id); }
}
