import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { writeFileSync } from 'fs';
import helmet from 'helmet';
import { join } from 'path';
import { AppModule } from './app.module';
import { buildAllowedOrigins } from './common/cors';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';
import { StructuredLoggerService } from './common/logger/structured-logger.service';

async function bootstrap(): Promise<void> {
  const logger = new StructuredLoggerService();
  const app = await NestFactory.create(AppModule, {
    logger,
    rawBody: true,
  });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  const allowedOrigins = buildAllowedOrigins(
    process.env.FRONTEND_ORIGIN,
    process.env.PUBLIC_APP_URL,
  );
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-request-id', 'If-None-Match'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new GlobalHttpExceptionFilter(logger));

  const swaggerConfig = new DocumentBuilder()
    .setTitle('RiveFlow API')
    .setDescription('RiveFlow collective payments & ledger API')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  if (process.env.NODE_ENV !== 'production') {
    const outPath = join(process.cwd(), 'openapi.json');
    writeFileSync(outPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
    logger.log('openapi_emitted', { outPath });
  }

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  logger.log('backend_listening', { port, allowedOrigins });
}

void bootstrap();
