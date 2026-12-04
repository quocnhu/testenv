import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function corsOrigin(value: string): string | RegExp {
  if (!value.includes('*')) {
    return value;
  }

  const escaped = value
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');

  return new RegExp(`^${escaped}$`);
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const port = Number(requireEnv('PORT'));

  if (!Number.isInteger(port) || port <= 0) {
    throw new Error('PORT must be a positive integer');
  }

  const origins = requireEnv('CORS_ORIGINS')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error('CORS_ORIGINS must contain at least one origin');
  }

  app.enableCors({ origin: origins.map(corsOrigin) });

  await app.listen(port, '0.0.0.0');

  console.log(`Backend running on port ${port} (GET /hello, GET /weather)`);
  console.log(`CORS allowed origins: ${origins.join(', ')}`);
}

bootstrap().catch((error) => {
  console.error('Failed to start the backend', error);
  process.exit(1);
});
