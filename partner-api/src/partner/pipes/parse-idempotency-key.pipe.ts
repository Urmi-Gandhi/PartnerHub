import { Injectable, PipeTransform, BadRequestException } from '@nestjs/common';

/** Validates the idempotency key supplied by the partner. */
@Injectable()
export class ParseIdempotencyKeyPipe implements PipeTransform<unknown, string> {
  transform(value: unknown): string {
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException('Idempotency-Key header is required');
    }

    if (value.length > 255) {
      throw new BadRequestException(
        'Idempotency-Key must not exceed 255 characters',
      );
    }

    if (!/^[a-zA-Z0-9._:-]+$/.test(value)) {
      throw new BadRequestException(
        'Idempotency-Key contains invalid characters',
      );
    }

    return value;
  }
}
