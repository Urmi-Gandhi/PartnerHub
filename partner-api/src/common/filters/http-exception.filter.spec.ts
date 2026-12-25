import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter.js';

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;

  const mockResponse = {
    status: vi.fn(),
    json: vi.fn(),
    setHeader: vi.fn(),
  };

  const mockRequest = {
    method: 'POST',
    url: '/partner/loans',
    path: '/partner/loans',
  };

  const mockHost = {
    switchToHttp: () => ({
      getResponse: () => mockResponse,
      getRequest: () => mockRequest,
    }),
  } as unknown as ArgumentsHost;

  beforeEach(() => {
    vi.resetAllMocks();

    mockRequest.method = 'POST';
    mockRequest.url = '/partner/loans';
    mockRequest.path = '/partner/loans';

    mockResponse.status.mockReturnValue(mockResponse);

    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

    filter = new HttpExceptionFilter();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should return a standardized validation error', () => {
    filter.catch(new BadRequestException('Invalid loan amount'), mockHost);

    expect(mockResponse.status).toHaveBeenCalledWith(400);

    expect(mockResponse.json).toHaveBeenCalledWith({
      errorCode: 'VALIDATION_ERROR',
      message: 'Invalid loan amount',
      correlationId: expect.any(String),
    });
  });

  it('should preserve multiple validation messages', () => {
    const messages = [
      'amount must be positive',
      'Borrower PAN must be in a valid format',
    ];

    filter.catch(new BadRequestException(messages), mockHost);

    expect(mockResponse.json).toHaveBeenCalledWith({
      errorCode: 'VALIDATION_ERROR',
      message: messages,
      correlationId: expect.any(String),
    });
  });

  it.each([
    [new UnauthorizedException(), 401, 'UNAUTHORIZED'],
    [new ForbiddenException(), 403, 'FORBIDDEN'],
    [new NotFoundException(), 404, 'NOT_FOUND'],
    [new ConflictException(), 409, 'CONFLICT'],
  ])(
    'should map %s to status %i and error code %s',
    (exception, status, errorCode) => {
      filter.catch(exception, mockHost);

      expect(mockResponse.status).toHaveBeenCalledWith(status);

      expect(mockResponse.json).toHaveBeenCalledWith({
        errorCode,
        message: expect.any(String),
        correlationId: expect.any(String),
      });
    },
  );

  it('should hide unexpected internal error details', () => {
    filter.catch(new Error('Database connection failed'), mockHost);

    expect(mockResponse.status).toHaveBeenCalledWith(500);

    expect(mockResponse.json).toHaveBeenCalledWith({
      errorCode: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
      correlationId: expect.any(String),
    });
  });

  it('should hide internal HTTP exception details', () => {
    filter.catch(
      new InternalServerErrorException('Sensitive database error'),
      mockHost,
    );

    expect(mockResponse.status).toHaveBeenCalledWith(500);

    expect(mockResponse.json).toHaveBeenCalledWith({
      errorCode: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
      correlationId: expect.any(String),
    });
  });

  it('should generate a unique correlation ID for each error', () => {
    filter.catch(new BadRequestException('First error'), mockHost);
    filter.catch(new BadRequestException('Second error'), mockHost);

    const firstResponse = mockResponse.json.mock.calls[0][0];
    const secondResponse = mockResponse.json.mock.calls[1][0];

    expect(firstResponse.correlationId).not.toBe(secondResponse.correlationId);
  });

  it('should preserve health check failure statuses', () => {
    mockRequest.method = 'GET';
    mockRequest.url = '/health';
    mockRequest.path = '/health';

    const healthResponse = {
      status: 'error',
      info: {
        database: { status: 'up' },
      },
      error: {
        'mock-bank': { status: 'down' },
      },
      details: {
        database: { status: 'up' },
        'mock-bank': { status: 'down' },
      },
    };

    filter.catch(new ServiceUnavailableException(healthResponse), mockHost);

    expect(mockResponse.status).toHaveBeenCalledWith(503);

    expect(mockResponse.json).toHaveBeenCalledWith(healthResponse);

    expect(mockResponse.setHeader).toHaveBeenCalledWith(
      'x-correlation-id',
      expect.any(String),
    );
  });

  it('should remove sensitive health indicator error details', () => {
    mockRequest.method = 'GET';
    mockRequest.url = '/health';
    mockRequest.path = '/health';

    const databaseError = {
      status: 'down',
      message: 'Sensitive database connection details',
    };

    filter.catch(
      new ServiceUnavailableException({
        status: 'error',
        info: {},
        error: {
          database: databaseError,
        },
        details: {
          database: databaseError,
        },
      }),
      mockHost,
    );

    expect(mockResponse.json).toHaveBeenCalledWith({
      status: 'error',
      info: {},
      error: {
        database: { status: 'down' },
      },
      details: {
        database: { status: 'down' },
      },
    });
  });

  it('should standardize 503 errors on other API routes', () => {
    filter.catch(
      new ServiceUnavailableException('Bank service unavailable'),
      mockHost,
    );

    expect(mockResponse.status).toHaveBeenCalledWith(503);

    expect(mockResponse.json).toHaveBeenCalledWith({
      errorCode: 'HTTP_503',
      message: 'An unexpected error occurred',
      correlationId: expect.any(String),
    });
  });

  it('should standardize non-health-check errors on the health route', () => {
    mockRequest.method = 'GET';
    mockRequest.url = '/health';
    mockRequest.path = '/health';

    filter.catch(
      new ServiceUnavailableException('Unexpected service failure'),
      mockHost,
    );

    expect(mockResponse.status).toHaveBeenCalledWith(503);

    expect(mockResponse.json).toHaveBeenCalledWith({
      errorCode: 'HTTP_503',
      message: 'An unexpected error occurred',
      correlationId: expect.any(String),
    });
  });
});
