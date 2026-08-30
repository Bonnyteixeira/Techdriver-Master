import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import type { Request } from 'express';
import { AuthService } from '../auth.service';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(private authService: AuthService) {
    super({ usernameField: 'email', passReqToCallback: true });
  }

  async validate(req: Request, email: string, password: string) {
    // TD-M06: validateUser agora aplica o lockout progressivo por e-mail e
    // emite LOGIN_FAILED / SUSPICIOUS_ACTIVITY internamente (com o IP real —
    // ver `trust proxy` em main.ts). Se a conta estiver bloqueada, lança 423.
    const user = await this.authService.validateUser(email, password, req.ip, req.headers['user-agent']);
    if (!user) {
      throw new UnauthorizedException('E-mail ou senha incorretos');
    }
    return user;
  }
}
