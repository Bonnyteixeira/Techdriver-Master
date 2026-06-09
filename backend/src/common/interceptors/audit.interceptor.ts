import { Injectable, NestInterceptor, ExecutionContext, CallHandler, Logger } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Audit');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const { method, url, user, ip } = request;
    const start = Date.now();

    return next.handle().pipe(
      tap(() => {
        const duration = Date.now() - start;
        const userId = user?.sub || 'anônimo';
        const tenantId = user?.tenantId || request.headers['x-tenant-id'] || 'master';
        this.logger.log(`[${method}] ${url} | user:${userId} | tenant:${tenantId} | ip:${ip} | ${duration}ms`);
      }),
    );
  }
}
