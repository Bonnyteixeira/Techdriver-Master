import { Injectable, ExecutionContext, HttpException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    return super.canActivate(context);
  }

  handleRequest(err: any, user: any) {
    // Erro tipado da strategy (ex.: 503 quando o banco de auth está fora) passa
    // adiante como está — não é "sessão expirada", e mascarar como 401 faz o
    // cliente deslogar o usuário durante um incidente de infra.
    if (err instanceof HttpException) throw err;
    if (err || !user) throw new UnauthorizedException('Sessão expirada. Faça login novamente');
    return user;
  }
}
