import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { refreshDoCookie } from '../session-cookies';

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh') {
  constructor(configService: ConfigService) {
    super({
      // Corpo (app mobile) OU cookie HttpOnly restrito a /auth (painel).
      jwtFromRequest: ExtractJwt.fromExtractors([ExtractJwt.fromBodyField('refreshToken'), refreshDoCookie]),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_REFRESH_SECRET'),
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: any) {
    const doCorpo = req.body?.refreshToken;
    const refreshToken = doCorpo || refreshDoCookie(req);
    if (!refreshToken) throw new UnauthorizedException('Refresh token ausente');
    // origem decide a resposta: refresh vindo do cookie NUNCA devolve token no corpo.
    return { ...payload, refreshToken, refreshOrigem: doCorpo ? 'corpo' : 'cookie' };
  }
}
