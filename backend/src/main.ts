import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import * as compression from 'compression';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });

  app.use(helmet());
  app.use(compression());

  app.enableCors({
    origin: [
      ...new Set([
        process.env.FRONTEND_URL || 'http://localhost:5173',
        process.env.WEBSITE_URL || 'http://localhost:3000',
        'http://localhost:3000',
        'http://localhost:5173',
      ]),
    ],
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
