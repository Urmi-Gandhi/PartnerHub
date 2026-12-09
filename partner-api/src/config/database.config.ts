import type { ConfigService } from '@nestjs/config';
import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import type { DataSourceOptions } from 'typeorm';

/** Creates reusable PostgreSQL connection options. */
export function getPostgresConfig(
  configService: ConfigService,
): DataSourceOptions {
  return {
    type: 'postgres',
    host: configService.getOrThrow<string>('DB_HOST'),
    port: configService.getOrThrow<number>('DB_PORT'),
    username: configService.getOrThrow<string>('DB_USERNAME'),
    password: configService.getOrThrow<string>('DB_PASSWORD'),
    database: configService.getOrThrow<string>('DB_DATABASE'),
    synchronize: false,
    logging: configService.get<string>('NODE_ENV') === 'development',
  };
}

/** Creates NestJS-specific database connection options. */
export function getDatabaseConfig(
  configService: ConfigService,
): TypeOrmModuleOptions {
  return {
    ...getPostgresConfig(configService),
    autoLoadEntities: true,
  };
}
