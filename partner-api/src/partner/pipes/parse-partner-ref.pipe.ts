import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

/** Validates and normalizes a partner loan reference. */
@Injectable()
export class ParsePartnerRefPipe implements PipeTransform<unknown, string> {
  transform(value: unknown): string {
    if (typeof value !== 'string') {
      throw new BadRequestException('Partner loan reference must be a string');
    }

    const reference = value.trim();

    if (!reference) {
      throw new BadRequestException('Partner loan reference cannot be blank');
    }

    if (reference.length > 100) {
      throw new BadRequestException(
        'Partner loan reference cannot exceed 100 characters',
      );
    }

    return reference;
  }
}
