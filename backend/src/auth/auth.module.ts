import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthService } from './auth.service';
import { PerfisService } from './perfis.service';
import { PerfisController } from './perfis.controller';
import { AuthController } from './auth.controller';
import { MfaService } from './mfa.service';
import { LoginThrottleService } from './login-throttle.service';
import { MfaController } from './mfa.controller';
import { UsersModule } from '../users/users.module';
import { User } from '../users/entities/user.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtRefreshStrategy } from './strategies/jwt-refresh.strategy';
import { LocalStrategy } from './strategies/local.strategy';
import { SiemModule } from '../siem/siem.module';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [
    UsersModule,
    TypeOrmModule.forFeature([User, Tenant]),
    PassportModule,
    SiemModule,
    SettingsModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cfg: ConfigService) => ({
        secret: cfg.get('JWT_SECRET'),
        signOptions: { expiresIn: cfg.get('JWT_EXPIRES_IN', '15m') },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController, MfaController, PerfisController],
  providers: [AuthService, MfaService, LoginThrottleService, JwtStrategy, JwtRefreshStrategy, LocalStrategy, PerfisService],
  exports: [AuthService, MfaService, LoginThrottleService, PerfisService],
})
export class AuthModule {}
