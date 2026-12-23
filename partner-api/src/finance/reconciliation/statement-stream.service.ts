import { Injectable } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { parse } from 'csv-parse';
import type { BankStatementRow } from './reconciliation.interface.js';

@Injectable()
export class StatementStreamService {
  /** Reads a bank statement incrementally without buffering the entire file. */
  async processStatement(
    filePath: string,
    processRow: (row: BankStatementRow, rowNumber: number) => Promise<void>,
  ): Promise<number> {
    let rowNumber = 0;
    let headerValidated = false;

    const parser = parse({
      bom: true,
      trim: true,
      skip_empty_lines: true,
      max_record_size: 4096,
      columns: (headers: string[]) => {
        if (
          headers.length !== 2 ||
          headers[0] !== 'utr' ||
          headers[1] !== 'amount'
        ) {
          throw new Error('CSV must contain utr,amount headers');
        }

        headerValidated = true;

        return headers;
      },
    });

    await pipeline(
      createReadStream(filePath),
      parser,
      async (source: AsyncIterable<unknown>) => {
        for await (const record of source) {
          rowNumber++;

          await processRow(record as BankStatementRow, rowNumber);
        }
      },
    );

    if (!headerValidated) {
      throw new Error('CSV header is missing');
    }

    return rowNumber;
  }
}
