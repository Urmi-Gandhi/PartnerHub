import { describe, it, expect } from 'vitest';
import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { CurrentPartner } from './current-partner.decorator.js';
import type { AuthenticatedPartner } from '../interfaces/partner-request.interface.js';

type DecoratorFactory = (
  data: keyof AuthenticatedPartner | undefined,
  context: ExecutionContext,
) => unknown;

class TestController {
  testMethod(@CurrentPartner() partner: AuthenticatedPartner) {
    return partner;
  }
}

/** Retrieves the registered custom parameter decorator factory. */
function getDecoratorFactory(): DecoratorFactory {
  const metadata = Reflect.getMetadata(
    ROUTE_ARGS_METADATA,
    TestController,
    'testMethod',
  ) as Record<string, { factory: DecoratorFactory }>;

  return Object.values(metadata)[0].factory;
}

/** Creates a mock request containing an authenticated partner. */
function createContext(partner?: AuthenticatedPartner) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ partner }),
    }),
  } as unknown as ExecutionContext;
}

describe('CurrentPartner decorator', () => {
  const partner: AuthenticatedPartner = {
    id: 'partner-001',
    name: 'Demo Partner',
  };

  it('should return the authenticated partner', () => {
    const factory = getDecoratorFactory();

    expect(factory(undefined, createContext(partner))).toEqual(partner);
  });

  it('should return only the partner ID when requested', () => {
    const factory = getDecoratorFactory();

    expect(factory('id', createContext(partner))).toBe(partner.id);
  });

  it('should return only the partner name when requested', () => {
    const factory = getDecoratorFactory();

    expect(factory('name', createContext(partner))).toBe(partner.name);
  });

  it('should reject requests without an authenticated partner', () => {
    const factory = getDecoratorFactory();

    expect(() => factory(undefined, createContext())).toThrow(
      UnauthorizedException,
    );
  });
});
