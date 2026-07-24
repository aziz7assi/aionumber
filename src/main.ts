import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const apiPrefix = process.env.API_PREFIX || 'api';
  app.setGlobalPrefix(apiPrefix);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new TransformInterceptor());

  app.enableCors({
    origin: process.env.ALLOWED_ORIGIN || '*',
  });

  const config = new DocumentBuilder()
    .setTitle('AIO-NUM API')
    .setDescription(
      'API for AIO-NUM: personal wallets, contact entries, unique number search and marketplace.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(`${apiPrefix}/docs`, app, document);

  // cPanel's Node.js App Selector injects a dynamic PORT; `0` lets the OS
  // pick a free port for local runs where PORT isn't set.
  await app.listen(process.env.PORT || 0);

  const address = app.getHttpServer().address();
  const boundPort = typeof address === 'object' && address ? address.port : address;
  // eslint-disable-next-line no-console
  console.log(`AIO-NUM API running on http://localhost:${boundPort}/${apiPrefix}`);
}
bootstrap();
