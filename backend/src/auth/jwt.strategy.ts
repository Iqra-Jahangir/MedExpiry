import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Repository } from 'typeorm';
import { AuthUser } from '../common/decorators';
import { User } from '../users/user.entity';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(cfg: ConfigService, @InjectRepository(User) private users: Repository<User>) {
    super({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), ignoreExpiration: false, secretOrKey: cfg.getOrThrow<string>('JWT_SECRET') });
  }
  /** Loads the user fresh each request, so removed members / changed roles take effect immediately. */
  async validate(payload: { sub: string }): Promise<AuthUser | null> {
    const u = await this.users.findOne({ where: { id: payload.sub } });
    return u ? { id: u.id, name: u.name, email: u.email, role: u.role, householdId: u.householdId, emailReminders: u.emailReminders, allergies: u.allergies ?? null } : null;
  }
}
