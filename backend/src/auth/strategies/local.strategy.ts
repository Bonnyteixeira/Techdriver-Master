import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import type { Request } from 'express';
import { AuthService } from '../auth.service';
import { SiemService } from '../../siem/siem.service';
import { SiemAction } from '../../siem/entities/siem-event.entity';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(
    private authService: AuthService,
    private siemService: SiemService,
  ) {
    super({ usernameField: 'email', passReqToCallback: true });
  }

  async validate(req: Request, email: string, password: string) {
    const user = await this.authService.validateUser(email, password);
    const ip = req.ip;
    const userAgent = req.headers['user-agent'];
    if (!user) {
      void this.siemService.emit({ action: SiemAction.LOGIN_FAILED, ip, userAgent, metadata: { email } });
      throw new UnauthorizedException('E-mail ou senha incorretos');
    }
    return user;
  }
}
