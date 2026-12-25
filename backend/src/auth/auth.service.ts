import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuditAction, Role } from '../common/enums';
import { Household } from '../households/household.entity';
import { HouseholdsService } from '../households/households.service';
import { User } from '../users/user.entity';
import { LoginDto, RegisterDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private users: Repository<User>,
    @InjectDataSource() private ds: DataSource,
    private jwt: JwtService,
    private households: HouseholdsService,
    private audit: AuditService,
  ) {}

  private publicUser(u: User) { return { id: u.id, name: u.name, email: u.email, role: u.role, householdId: u.householdId, emailReminders: u.emailReminders, allergies: u.allergies ?? null }; }
  private token(u: User) { return this.jwt.sign({ sub: u.id }); }

  async register(dto: RegisterDto) {
    if (await this.users.exists({ where: { email: dto.email } })) throw new ConflictException('An account with this email already exists');
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.ds.transaction(async (m) => {
      let household: Household;
      let role: Role;
      if (dto.mode === 'create') {
        household = await this.households.createWithDefaults(m, dto.householdName!);
        role = Role.ADMIN;
      } else {
        const found = await m.findOne(Household, { where: { inviteCode: dto.inviteCode } });
        if (!found) throw new NotFoundException('That invite code was not found. Please check it with your household admin.');
        household = found;
        role = Role.MEMBER;
      }
      const u = await m.save(User, m.create(User, { name: dto.name, email: dto.email, passwordHash, role, householdId: household.id }));
      await this.audit.log(m, { id: u.id, name: u.name, householdId: household.id },
        dto.mode === 'create' ? AuditAction.HOUSEHOLD_CREATE : AuditAction.MEMBER_JOIN,
        { type: dto.mode === 'create' ? 'Household' : 'User', id: dto.mode === 'create' ? household.id : u.id, label: dto.mode === 'create' ? household.name : u.name });
      return u;
    });
    return { accessToken: this.token(user), user: this.publicUser(user) };
  }

  async login(dto: LoginDto) {
    const user = await this.users.createQueryBuilder('u').addSelect('u.passwordHash').where('u.email = :e', { e: dto.email }).getOne();
    // Same message for unknown email and wrong password so accounts can not be probed.
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) throw new UnauthorizedException('Invalid email or password');
    return { accessToken: this.token(user), user: this.publicUser(user) };
  }
}
