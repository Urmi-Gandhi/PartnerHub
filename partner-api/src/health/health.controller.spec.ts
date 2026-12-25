import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';

import {
  HealthCheckService,
  HttpHealthIndicator,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  let controller: HealthController;

  const check = vi.fn();
  const databasePingCheck = vi.fn();
  const httpPingCheck = vi.fn();
  const getOrThrow = vi.fn();

  const healthyResponse = {
    status: 'ok',
    info: {
      database: {
        status: 'up',
      },
      'mock-bank': {
        status: 'up',
      },
    },
    error: {},
    details: {
      database: {
        status: 'up',
      },
      'mock-bank': {
        status: 'up',
      },
    },
  };

  beforeEach(async () => {
    vi.resetAllMocks();

    getOrThrow.mockReturnValue('http://localhost:4000');

    databasePingCheck.mockResolvedValue({
      database: {
        status: 'up',
      },
    });

    httpPingCheck.mockResolvedValue({
      'mock-bank': {
        status: 'up',
      },
    });

    check.mockImplementation(
      async (indicators: Array<() => Promise<unknown>>) => {
        await Promise.all(indicators.map((indicator) => indicator()));

        return healthyResponse;
      },
    );

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthCheckService,
          useValue: { check },
        },
        {
          provide: TypeOrmHealthIndicator,
          useValue: {
            pingCheck: databasePingCheck,
          },
        },
        {
          provide: HttpHealthIndicator,
          useValue: {
            pingCheck: httpPingCheck,
          },
        },
        {
          provide: ConfigService,
          useValue: { getOrThrow },
        },
      ],
    }).compile();

    controller = module.get(HealthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should return a healthy response', async () => {
    await expect(controller.check()).resolves.toEqual(healthyResponse);
  });

  it('should check database connectivity', async () => {
    await controller.check();

    expect(databasePingCheck).toHaveBeenCalledExactlyOnceWith('database', {
      timeout: 2000,
    });
  });

  it('should check Mock Bank availability', async () => {
    await controller.check();

    expect(httpPingCheck).toHaveBeenCalledExactlyOnceWith(
      'mock-bank',
      'http://localhost:4000/health',
      {
        timeout: 2000,
      },
    );
  });

  it('should retrieve the bank URL from configuration', async () => {
    await controller.check();

    expect(getOrThrow).toHaveBeenCalledExactlyOnceWith('BANK_BASE_URL');
  });

  it('should handle trailing slashes in the bank URL', async () => {
    getOrThrow.mockReturnValue('http://localhost:4000/');

    await controller.check();

    expect(httpPingCheck).toHaveBeenCalledWith(
      'mock-bank',
      'http://localhost:4000/health',
      {
        timeout: 2000,
      },
    );
  });

  it('should propagate health check failures', async () => {
    check.mockRejectedValue(new Error('Health check failed'));

    await expect(controller.check()).rejects.toThrow('Health check failed');
  });
});
