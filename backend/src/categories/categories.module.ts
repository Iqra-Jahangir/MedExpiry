import { Body, ConflictException, Controller, Delete, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { InjectDataSource, InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { AuditAction, Role } from '../common/enums';
import { Medicine } from '../medicines/medicine.entity';
import { Category } from './category.entity';

class CreateCategoryDto { @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @Length(2, 40) name: string; }

@Controller('categories')
export class CategoriesController {
  constructor(@InjectRepository(Category) private repo: Repository<Category>, @InjectDataSource() private ds: DataSource, private audit: AuditService) {}

  @Get()
  async list(@CurrentUser() u: AuthUser) {
    const rows = await this.repo.createQueryBuilder('c')
      .loadRelationCountAndMap('c.medicineCount', 'c.medicines')
      .where('c.householdId = :h', { h: u.householdId }).orderBy('c.name').getMany();
    return rows;
  }

  @Roles(Role.ADMIN) @Post()
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateCategoryDto) {
    return this.ds.transaction(async (m) => {
      if (await m.exists(Category, { where: { householdId: u.householdId, name: dto.name } })) throw new ConflictException('You already have a category with that name');
      const c = await m.save(Category, m.create(Category, { name: dto.name, householdId: u.householdId }));
      await this.audit.log(m, u, AuditAction.CATEGORY_CREATE, { type: 'Category', id: c.id, label: c.name });
      return c;
    });
  }

  @Roles(Role.ADMIN) @Delete(':id')
  remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.ds.transaction(async (m) => {
      const c = await m.findOne(Category, { where: { id, householdId: u.householdId } });
      if (!c) throw new NotFoundException('Category not found');
      const inUse = await m.count(Medicine, { where: { categoryId: id } });
      await m.delete(Category, { id });
      await this.audit.log(m, u, AuditAction.CATEGORY_DELETE, { type: 'Category', id, label: c.name }, { medicinesUncategorised: inUse });
      return { removed: true, medicinesUncategorised: inUse };
    });
  }
}

@Module({ imports: [TypeOrmModule.forFeature([Category, Medicine])], controllers: [CategoriesController] })
export class CategoriesModule {}
