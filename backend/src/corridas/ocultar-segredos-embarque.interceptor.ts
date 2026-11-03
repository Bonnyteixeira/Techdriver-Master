import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { Role } from '../roles/roles.enum';
import { semSegredosDeEmbarque } from './embarque-pin';

// P0-20 / RN-060 — o motorista nunca recebe o PIN/código de embarque, em
// NENHUMA rota de corridas (detalhe, listagem, e a corrida devolvida por
// aceitar/status/iniciar/paradas/finalizar/cancelar). Um ponto único na saída
// do controller em vez de lembrar de limpar cada retorno do service — rota
// nova herda a proteção sem fazer nada.
@Injectable()
export class OcultarSegredosEmbarqueInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const role = context.switchToHttp().getRequest()?.user?.role;
    if (role !== Role.DRIVER) return next.handle();
    return next.handle().pipe(map((corpo) => semSegredosDeEmbarque(corpo)));
  }
}
