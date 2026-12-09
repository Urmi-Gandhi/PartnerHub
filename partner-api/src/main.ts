import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';

/** Bootstraps the NestJS application using validated configuration. */
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.getOrThrow<number>('PORT');

  await app.listen(port);
}

bootstrap().catch((error: unknown) => {
  console.error('Failed to start PartnerHub API:', error);
  process.exit(1);
});
