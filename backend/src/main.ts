import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import * as compression from 'compression';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { initSentry, captureException } from './common/observability/sentry';
import { getAllowedOrigins } from './common/utils/cors-origins.util';
import { StructuredLogger } from './common/observability/structured-logger.service';
import { RedisIoAdapter } from './common/websocket/redis-io.adapter';

// Falha o boot imediatamente se um segredo crítico não estiver setado — melhor
// travar aqui, com uma mensagem clara, do que deixar módulos individuais
// caírem em fallbacks inseguros (achado real: events.module.ts tinha
// `cfg.get('JWT_SECRET', 'fallback-secret')`) ou em erros só na primeira
// requisição/conexão WebSocket.
const REQUIRED_ENV_VARS = ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'DB_HOST', 'DB_USERNAME', 'DB_PASSWORD', 'DB_NAME'];
// Valores conhecidos de dev/exemplo (.env, .env.example, docker-compose.yml) — nunca devem ir para produção.
const KNOWN_WEAK_SECRETS = [
  'fallback-secret',
  'techdriver_jwt_secret_super_seguro_2024',
  'mude_este_secret_em_producao',
  'mude_este_refresh_secret_em_producao',
  'techdriver_jwt_secret_super_seguro_producao_2024',
  'techdriver_refresh_secret_super_seguro_producao_2024',
  'changeme',
  'secret',
  // TD-M07: senhas de seed que já foram default no código (ver run-seeds.ts).
  'TechDriver@2024',
  'SuperAdmin@2024',
  // TD-A13/TD-M07: senha de banco hardcoded no compose antigo.
  'techdriver_password',
  // TD-M07: ENCRYPTION_KEY de exemplo do .env.example.
  'mude_esta_chave_em_producao_use_pelo_menos_32_caracteres',
];

function validateEnv(): void {
  const logger = new Logger('Bootstrap');
  const faltando = REQUIRED_ENV_VARS.filter((key) => !process.env[key]);
  if (faltando.length > 0) {
    throw new Error(`Variáveis de ambiente obrigatórias ausentes: ${faltando.join(', ')}. Configure o .env antes de iniciar o servidor.`);
  }
  if (process.env.NODE_ENV === 'production') {
    // TD-M07: além de JWT_SECRET*, agora também ENCRYPTION_KEY, DB_PASSWORD e
    // as senhas de admin de seed são barradas se usarem um valor conhecido.
    for (const key of ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'ENCRYPTION_KEY', 'DB_PASSWORD', 'MASTER_ADMIN_PASSWORD', 'SUPER_ADMIN_PASSWORD']) {
      const val = process.env[key];
      if (val && KNOWN_WEAK_SECRETS.includes(val)) {
        throw new Error(`${key} está usando um valor de exemplo/dev conhecido — gere um segredo forte e único para produção antes de subir.`);
      }
    }
    // P7 (hardening — certificação nacional): sem ENCRYPTION_KEY,
    // encrypted-column.transformer.ts cai numa chave de dev fixa e conhecida
    // (só emite console.warn) — qualquer credencial de gateway/MFA secret
    // gravada em produção com essa chave fica decifrável por quem ler o
    // código-fonte. Antes desta checagem nada impedia esse boot silencioso.
    if (!process.env.ENCRYPTION_KEY) {
      throw new Error('ENCRYPTION_KEY ausente em produção — sem ela, credenciais de gateway e segredos MFA seriam cifrados com uma chave de desenvolvimento pública/conhecida. Configure antes de subir.');
    }
    // TD-M07: ENCRYPTION_KEY curta demais é tão ruim quanto ausente.
    if ((process.env.ENCRYPTION_KEY as string).length < 32) {
      throw new Error('ENCRYPTION_KEY tem menos de 32 caracteres — use uma chave forte (>= 32 chars) em produção.');
    }

    // GATE 6 (F-11) — observabilidade obrigatória em produção. Sentry (captura
    // de erros), METRICS_TOKEN (scrape autenticado do Prometheus) e
    // ALERT_WEBHOOK_URL (alertas de indisponibilidade) existiam mas eram
    // fail-open/opt-in — um erro em produção só aparecia se alguém estivesse
    // olhando o log naquele instante. Agora o boot falha sem eles, mesmo
    // padrão da ENCRYPTION_KEY. Escape de emergência auditável:
    // ALLOW_DEGRADED_OBSERVABILITY=true (loga aviso alto, não recomendado).
    const obsFaltando = ['SENTRY_DSN', 'METRICS_TOKEN', 'ALERT_WEBHOOK_URL'].filter((k) => !process.env[k]);
    if (obsFaltando.length > 0) {
      if (process.env.ALLOW_DEGRADED_OBSERVABILITY === 'true') {
        logger.warn(`⚠️  Observabilidade DEGRADADA em produção — faltam: ${obsFaltando.join(', ')} (ALLOW_DEGRADED_OBSERVABILITY=true).`);
      } else {
        throw new Error(
          `Observabilidade obrigatória em produção — configure ${obsFaltando.join(', ')} ` +
          `(Sentry para captura de erros, METRICS_TOKEN para o scrape do Prometheus, ALERT_WEBHOOK_URL para alertas de queda). ` +
          `Para subir mesmo assim (não recomendado): ALLOW_DEGRADED_OBSERVABILITY=true.`,
        );
      }
    }
    logger.log('Variáveis de ambiente críticas validadas.');
  }
}

// P7 (hardening — certificação nacional): achado real por teste de failover
// — derrubar o Postgres (docker stop) crashava o processo Node inteiro
// (erro 57P01 "terminating connection due to administrator command" saindo
// como exceção não tratada), em vez de as requisições em andamento falharem
// e o driver reconectar sozinho quando o banco voltasse. TypeORM já
// registra seu próprio handler no `error` do pool (evita a maior parte
// disso), mas uma conexão derrubada no meio de uma query ativa ainda pode
// rejeitar de um jeito que escapa como unhandledRejection/uncaughtException
// dependendo do timing exato — sem um handler de último nível, isso derruba
// o processo inteiro e só volta por causa do restart:unless-stopped do
// Docker (~30s de indisponibilidade total, incluindo re-rodar migrations e
// seed, em vez de alguns segundos de requisições com erro). Registra o erro
// (agora com stack trace de verdade — ver structured-logger.service.ts — e
// no Sentry, se configurado) e mantém o processo de pé; requisições que
// dependem do banco continuam falhando normalmente enquanto ele estiver
// fora, e voltam a funcionar sozinhas quando o TypeORM reconectar.
function registrarHandlersGlobaisDeErro(): void {
  const logger = new Logger('UnhandledError');
  process.on('unhandledRejection', (reason) => {
    logger.error(reason instanceof Error ? reason : new Error(String(reason)));
    captureException(reason);
  });
  process.on('uncaughtException', (err) => {
    logger.error(err);
    captureException(err);
  });
}

async function bootstrap() {
  validateEnv();
  registrarHandlersGlobaisDeErro();
  initSentry();
  // rawBody:true expõe req.rawBody (Buffer) sem afetar o parsing normal de
  // @Body() — necessário pra validar assinatura HMAC de webhooks que assinam
  // os bytes exatos do corpo (Stripe/Pagar.me), não o JSON reparseado.
  // P9 (hardening): logs estruturados (uma linha JSON por evento — timestamp/
  // level/context/message) em vez do texto colorido padrão do Nest, pronto
  // pra qualquer coletor de log (ELK/CloudWatch/Loki) indexar por campo.
  const app = await NestFactory.create(AppModule, {
    logger: new StructuredLogger({ logLevels: ['error', 'warn'] }),
    rawBody: true,
  });

  app.use(helmet());
  app.use(compression());

  // TD-M09 (Remediação Go-Live): sem `trust proxy`, atrás do nginx o Express
  // ignora `X-Forwarded-For`/`X-Real-IP` — todas as requisições anônimas
  // colapsam num único balde de rate-limit (um atacante bloqueia o login de
  // toda a plataforma) e SIEM/AuditLog gravam o IP do container nginx em vez
  // do IP real do cliente. `TRUST_PROXY_HOPS` (default 1) casa com uma camada
  // de proxy confiável; 0 desliga (dev sem proxy). A porta 3001 deve ficar
  // acessível apenas ao nginx (rede interna do Docker) — ver docker-compose.
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? '1');
  const httpAdapter = app.getHttpAdapter().getInstance();
  if (trustProxyHops > 0 && typeof httpAdapter?.set === 'function') {
    httpAdapter.set('trust proxy', trustProxyHops);
  }

  // Achado real via teste em aparelho físico: o limite padrão do body-parser
  // do Express é 100kb — nunca estourava em teste porque toda foto usada até
  // então era um placeholder minúsculo. O padrão de upload já estabelecido
  // no projeto é base64-dentro-do-JSON (não multipart), e o cadastro de
  // motorista manda selfie + até 5 documentos numa única requisição — uma
  // única foto real de câmera já passa de 100kb em base64. 25mb cobre esse
  // caso com folga sem abrir a porta pra payloads arbitrariamente grandes.
  app.use(json({ limit: '25mb' }));
  app.use(urlencoded({ limit: '25mb', extended: true }));

  // P7 (hardening — certificação nacional): sem isso, WebSocket (tracking,
  // notificações em tempo real) não escala horizontalmente — ver
  // redis-io.adapter.ts para o achado completo.
  const redisIoAdapter = new RedisIoAdapter(app);
  await redisIoAdapter.connectToRedis();
  app.useWebSocketAdapter(redisIoAdapter);

  // Certificação de produção (Gestão Operacional — 3ª passada, achado real —
  // Seção 21 "Graceful Shutdown", provado ao vivo contra o container real:
  // `docker stop` terminava com exit code 137/SIGKILL). `app.enableShutdownHooks()`
  // sozinho não bastava — só dispara onModuleDestroy() nos providers geridos
  // pelo Nest, e o RedisIoAdapter acima é instanciado com `new` direto, fora
  // do container de DI (não dá pra registrar um WebSocket adapter como
  // provider antes do app existir) — seus 2 clientes ioredis (pub+sub) nunca
  // eram fechados, prendendo o processo vivo além do prazo de graça do
  // Docker. Handler explícito: fecha o adapter primeiro, deixa o Nest fechar
  // o resto (HTTP/DB/demais onModuleDestroy — LoginThrottleService/
  // DashboardCacheService/WsRateLimiterService) e força a saída se passar de
  // 8s (Docker manda SIGKILL aos 10s por padrão — nunca deixa o processo
  // brigar pra perder essa corrida).
  const shutdownLogger = new Logger('Shutdown');
  let encerrando = false;
  const encerrarComGraca = (sinal: string) => {
    if (encerrando) return;
    encerrando = true;
    shutdownLogger.log(`${sinal} recebido — encerrando graciosamente...`);
    const timeoutForcado = setTimeout(() => {
      shutdownLogger.warn('Encerramento gracioso excedeu o prazo — forçando saída.');
      process.exit(1);
    }, 8000);
    timeoutForcado.unref();
    Promise.resolve()
      .then(() => redisIoAdapter.close())
      .then(() => app.close())
      .then(() => {
        shutdownLogger.log('Encerrado com sucesso.');
        clearTimeout(timeoutForcado);
        process.exit(0);
      })
      .catch((err: Error) => {
        shutdownLogger.error(`Erro ao encerrar graciosamente: ${err.message}`);
        clearTimeout(timeoutForcado);
        process.exit(1);
      });
  };
  process.on('SIGTERM', () => encerrarComGraca('SIGTERM'));
  process.on('SIGINT', () => encerrarComGraca('SIGINT'));

  // Em produção, restringe a allowlist a FRONTEND_URL/WEBSITE_URL — origins de
  // localhost só entram fora de produção (resíduo de dev não deve sobreviver ao deploy).
  app.enableCors({
    origin: getAllowedOrigins(),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-ID'],
  });

  app.setGlobalPrefix(process.env.API_PREFIX || 'api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('TechDriver API')
      .setDescription('API da Plataforma TechDriver — SaaS Multi-Tenant de Mobilidade Urbana')
      .setVersion('1.0')
      .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'JWT')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document, {
      swaggerOptions: { persistAuthorization: true },
    });
  }

  const port = process.env.PORT || 3001;
  const env = process.env.NODE_ENV || 'development';
  // Fuso oficial da operação (Sprint de Hardening do Dashboard — Etapa 5).
  // Visível no boot pra flagrar drift: se não for America/Sao_Paulo, os cortes
  // de "hoje/ontem" do Dashboard e dos relatórios financeiros ficam errados.
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (tz !== 'America/Sao_Paulo') {
    new Logger('Bootstrap').warn(
      `Timezone do processo é "${tz}", esperado "America/Sao_Paulo". Configure TZ=America/Sao_Paulo (e instale tzdata no container) — cortes de dia do Dashboard/financeiro dependem disso.`,
    );
  }

  await app.listen(port);

  console.log('\n================================================');
  console.log('  ✅  TechDriver Backend rodando com sucesso!');
  console.log('================================================');
  console.log(`  🚀 API:      http://localhost:${port}/api/v1`);
  if (env !== 'production') {
    console.log(`  📚 Swagger:  http://localhost:${port}/api/docs`);
  }
  console.log(`  🌍 Ambiente: ${env}`);
  console.log(`  🕐 Timezone: ${tz}`);
  console.log('================================================\n');
}
bootstrap();
