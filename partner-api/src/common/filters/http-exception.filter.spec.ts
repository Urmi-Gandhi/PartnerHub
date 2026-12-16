import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
  InternalServerErrorException,
  Logger,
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
});
