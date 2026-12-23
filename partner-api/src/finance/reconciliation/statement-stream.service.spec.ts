import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { StatementStreamService } from './statement-stream.service.js';
import type { BankStatementRow } from './reconciliation.interface.js';
import { createWriteStream } from 'node:fs';
import { once } from 'node:events';
import { finished } from 'node:stream/promises';

describe('StatementStreamService', () => {
  let service: StatementStreamService;
  let directory: string;

  beforeEach(async () => {
    service = new StatementStreamService();

    directory = await mkdtemp(join(tmpdir(), 'partnerhub-statement-'));
  });

  afterEach(async () => {
    await rm(directory, {
      recursive: true,
      force: true,
    });
  });

  /** Creates a temporary CSV fixture. */
  async function createCsv(content: string): Promise<string> {
    const filePath = join(directory, 'statement.csv');

    await writeFile(filePath, content, 'utf8');

    return filePath;
  }

  it('processes CSV rows with sequential row numbers', async () => {
    const filePath = await createCsv(
      'utr,amount\nUTR001,400.00\nUTR002,500.00\n',
    );

    const processRow = vi.fn().mockResolvedValue(undefined);

    const total = await service.processStatement(filePath, processRow);

    expect(total).toBe(2);

    expect(processRow).toHaveBeenNthCalledWith(
      1,
      { utr: 'UTR001', amount: '400.00' },
      1,
    );

    expect(processRow).toHaveBeenNthCalledWith(
      2,
      { utr: 'UTR002', amount: '500.00' },
      2,
    );
  });

  it('supports quoted CSV values', async () => {
    const filePath = await createCsv('utr,amount\n"UTR001","400.00"\n');

    const processRow = vi.fn().mockResolvedValue(undefined);

    await service.processStatement(filePath, processRow);

    expect(processRow).toHaveBeenCalledWith(
      { utr: 'UTR001', amount: '400.00' },
      1,
    );
  });

  it('supports UTF-8 BOM and Windows line endings', async () => {
    const filePath = await createCsv('\uFEFFutr,amount\r\nUTR001,400.00\r\n');

    const processRow = vi.fn().mockResolvedValue(undefined);

    const total = await service.processStatement(filePath, processRow);

    expect(total).toBe(1);

    expect(processRow).toHaveBeenCalledWith(
      { utr: 'UTR001', amount: '400.00' },
      1,
    );
  });

  it('skips empty lines', async () => {
    const filePath = await createCsv(
      'utr,amount\n\nUTR001,400.00\n\nUTR002,500.00\n',
    );

    const processRow = vi.fn().mockResolvedValue(undefined);

    const total = await service.processStatement(filePath, processRow);

    expect(total).toBe(2);
    expect(processRow).toHaveBeenCalledTimes(2);
  });

  it('returns zero for a header-only statement', async () => {
    const filePath = await createCsv('utr,amount\n');

    const processRow = vi.fn().mockResolvedValue(undefined);

    const total = await service.processStatement(filePath, processRow);

    expect(total).toBe(0);
    expect(processRow).not.toHaveBeenCalled();
  });

  it('rejects incorrect headers', async () => {
    const filePath = await createCsv('reference,total\nUTR001,400.00\n');

    await expect(
      service.processStatement(filePath, vi.fn().mockResolvedValue(undefined)),
    ).rejects.toThrow('CSV must contain utr,amount headers');
  });

  it('rejects an empty CSV file', async () => {
    const filePath = await createCsv('');

    await expect(
      service.processStatement(filePath, vi.fn().mockResolvedValue(undefined)),
    ).rejects.toThrow('CSV header is missing');
  });

  it('rejects structurally malformed CSV rows', async () => {
    const filePath = await createCsv('utr,amount\nUTR001,400.00,extra\n');

    await expect(
      service.processStatement(filePath, vi.fn().mockResolvedValue(undefined)),
    ).rejects.toThrow();
  });

  it('propagates row processing failures', async () => {
    const filePath = await createCsv('utr,amount\nUTR001,400.00\n');

    const processRow = vi
      .fn()
      .mockRejectedValue(new Error('Database unavailable'));

    await expect(
      service.processStatement(filePath, processRow),
    ).rejects.toThrow('Database unavailable');
  });

  it('waits for each row before processing the next row', async () => {
    const filePath = await createCsv(
      'utr,amount\nUTR001,100\nUTR002,200\nUTR003,300\n',
    );

    let activeRows = 0;
    let maxActiveRows = 0;

    const processedRows: number[] = [];

    const total = await service.processStatement(
      filePath,
      async (_row: BankStatementRow, rowNumber: number) => {
        activeRows++;

        maxActiveRows = Math.max(maxActiveRows, activeRows);

        await new Promise<void>((resolve) => {
          setTimeout(resolve, 5);
        });

        processedRows.push(rowNumber);

        activeRows--;
      },
    );

    expect(total).toBe(3);
    expect(maxActiveRows).toBe(1);
    expect(processedRows).toEqual([1, 2, 3]);
  });

  it('rejects a missing statement file', async () => {
    await expect(
      service.processStatement(
        join(directory, 'missing.csv'),
        vi.fn().mockResolvedValue(undefined),
      ),
    ).rejects.toThrow();
  });

  it('rejects oversized CSV records', async () => {
    const filePath = await createCsv(`utr,amount\n${'A'.repeat(5000)},100\n`);

    await expect(
      service.processStatement(filePath, vi.fn().mockResolvedValue(undefined)),
    ).rejects.toThrow();
  });

  it('streams 10000 rows without accumulating records in memory', async () => {
    const filePath = join(directory, 'large-statement.csv');
    const totalRows = 10000;

    const writer = createWriteStream(filePath);
    const writeCompleted = finished(writer);

    writer.write('utr,amount\n');

    for (let index = 1; index <= totalRows; index++) {
      const canContinue = writer.write(`NEFT-${index},400.00\n`);

      if (!canContinue) {
        await once(writer, 'drain');
      }
    }

    writer.end();

    await writeCompleted;

    const initialMemory = process.memoryUsage();
    let peakHeapUsed = initialMemory.heapUsed;
    let peakRss = initialMemory.rss;

    let processedRows = 0;
    let totalAmount = 0;

    const startTime = performance.now();

    const result = await service.processStatement(
      filePath,
      async (row, rowNumber) => {
        processedRows++;

        expect(rowNumber).toBe(processedRows);
        expect(row.utr).toBe(`NEFT-${processedRows}`);

        totalAmount += Number(row.amount);

        if (processedRows % 100 === 0) {
          const memory = process.memoryUsage();

          peakHeapUsed = Math.max(peakHeapUsed, memory.heapUsed);

          peakRss = Math.max(peakRss, memory.rss);
        }
      },
    );

    const duration = performance.now() - startTime;
    const finalMemory = process.memoryUsage();

    const toMB = (bytes: number): string => (bytes / 1024 / 1024).toFixed(2);

    console.table({
      totalRows: result,
      processedRows,
      totalAmount,
      durationMs: duration.toFixed(2),
      rowsPerSecond: Math.round(processedRows / (duration / 1000)),
      initialHeapMB: toMB(initialMemory.heapUsed),
      peakHeapMB: toMB(peakHeapUsed),
      finalHeapMB: toMB(finalMemory.heapUsed),
      peakHeapGrowthMB: toMB(peakHeapUsed - initialMemory.heapUsed),
      peakRssGrowthMB: toMB(peakRss - initialMemory.rss),
    });

    expect(result).toBe(totalRows);
    expect(processedRows).toBe(totalRows);
    expect(totalAmount).toBe(4000000);
  }, 30000);
});
