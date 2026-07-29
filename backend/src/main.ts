import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import * as compression from 'compression';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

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
];

function validateEnv(): void {
  const logger = new Logger('Bootstrap');
  const faltando = REQUIRED_ENV_VARS.filter((key) => !process.env[key]);
  if (faltando.length > 0) {
    throw new Error(`Variáveis de ambiente obrigatórias ausentes: ${faltando.join(', ')}. Configure o .env antes de iniciar o servidor.`);
  }
  if (process.env.NODE_ENV === 'production') {
    for (const key of ['JWT_SECRET', 'JWT_REFRESH_SECRET']) {
      if (KNOWN_WEAK_SECRETS.includes(process.env[key] as string)) {
        throw new Error(`${key} está usando um valor de exemplo/dev conhecido — gere um segredo forte e único para produção antes de subir.`);
      }
    }
    logger.log('Variáveis de ambiente críticas validadas.');
  }
}

async function bootstrap() {
  validateEnv();
  // rawBody:true expõe req.rawBody (Buffer) sem afetar o parsing normal de
  // @Body() — necessário pra validar assinatura HMAC de webhooks que assinam
  // os bytes exatos do corpo (Stripe/Pagar.me), não o JSON reparseado.
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'], rawBody: true });

  app.use(helmet());
  app.use(compression());

  // Em produção, restringe a allowlist a FRONTEND_URL/WEBSITE_URL — origins de
  // localhost só entram fora de produção (resíduo de dev não deve sobreviver ao deploy).
  const corsOrigins = new Set([
    process.env.FRONTEND_URL || 'http://localhost:5173',
    process.env.WEBSITE_URL || 'http://localhost:3000',
  ]);
  if (process.env.NODE_ENV !== 'production') {
    corsOrigins.add('http://localhost:3000');
    corsOrigins.add('http://localhost:5173');
  }

  app.enableCors({
    origin: [...corsOrigins],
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

  await app.listen(port);

  console.log('\n================================================');
  console.log('  ✅  TechDriver Backend rodando com sucesso!');
  console.log('================================================');
  console.log(`  🚀 API:      http://localhost:${port}/api/v1`);
  if (env !== 'production') {
    console.log(`  📚 Swagger:  http://localhost:${port}/api/docs`);
  }
  console.log(`  🌍 Ambiente: ${env}`);
  console.log('================================================\n');
}
bootstrap();
