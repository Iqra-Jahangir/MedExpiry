import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HouseholdsModule } from '../households/households.module';
import { User } from '../users/user.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';

@Module({
  imports: [
    TypeOrmModule.forFeature([User]), PassportModule, HouseholdsModule,
    JwtModule.registerAsync({ imports: [ConfigModule], inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({ secret: cfg.getOrThrow('JWT_SECRET'), signOptions: { expiresIn: cfg.get('JWT_EXPIRES_IN') ?? '1d' } }) }),
  ],
  controllers: [AuthController], providers: [AuthService, JwtStrategy],
})
export class AuthModule {}
