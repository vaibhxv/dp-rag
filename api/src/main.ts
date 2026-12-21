import './env.js'; // first: loads .env before modules read process.env
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(','),
  });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  // Behind Next's /api rewrite (and Funnel) in production: trust the proxy's
  // X-Forwarded-* headers. HOST=127.0.0.1 keeps port 4000 off the network.
  app.getHttpAdapter().getInstance().set('trust proxy', 'loopback');
  await app.listen(process.env.PORT ?? 4000, process.env.HOST ?? '0.0.0.0');
}
await bootstrap();
