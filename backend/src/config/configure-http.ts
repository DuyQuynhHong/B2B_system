import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { RequestContext } from '../common/request-context.service.js';

export function createOpenApiDocument(app: NestExpressApplication) {
  return SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Retail Management API')
      .setDescription(
        'Multi-branch retail API. Cost/profit fields are omitted without their data permissions.',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build(),
  );
}

export function configureHttp(app: NestExpressApplication, options = { swagger: true }) {
  const config = app.get(ConfigService);
  const context = app.get(RequestContext);
  const logger = new Logger('HTTP');

  app.useBodyParser('json', { limit: '6mb' });
  app.set('trust proxy', config.get<number>('TRUST_PROXY_HOPS') || false);
  app.disable('x-powered-by');
  app.enableShutdownHooks();
  app.enableCors({
    origin: new URL(config.getOrThrow<string>('FRONTEND_URL')).origin,
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'Content-Disposition', 'Retry-After'],
  });
  app.use(
    (
      request: { method: string; path: string },
      response: {
        setHeader(name: string, value: string): void;
        on(event: 'finish', callback: () => void): void;
        statusCode: number;
      },
      next: () => void,
    ) => {
      context.run(() => {
        const requestId = context.requestId;
        const started = performance.now();

        response.setHeader('X-Request-Id', requestId);
        response.setHeader('X-Content-Type-Options', 'nosniff');
        response.setHeader('X-Frame-Options', 'DENY');
        response.setHeader('Referrer-Policy', 'no-referrer');
        response.setHeader('Cache-Control', 'no-store');

        if (config.get<string>('NODE_ENV') === 'production') {
          response.on('finish', () => {
            logger.log(
              JSON.stringify({
                requestId,
                method: request.method,
                // Exclude query strings, credentials, request and response bodies.
                path: request.path,
                status: response.statusCode,
                durationMs: Math.round(performance.now() - started),
              }),
            );
          });
        }

        next();
      });
    },
  );
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter(app.get(HttpAdapterHost)));

  if (options.swagger && config.get<string>('NODE_ENV') !== 'production') {
    SwaggerModule.setup('api/docs', app, createOpenApiDocument(app));
  }
}
