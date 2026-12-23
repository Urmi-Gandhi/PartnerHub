import { mkdirSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { diskStorage } from 'multer';
import { BadRequestException } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface.js';

export const RECONCILIATION_UPLOAD_DIR = resolve(
  process.cwd(),
  'uploads',
  'reconciliation',
);

export const reconciliationUploadOptions: MulterOptions = {
  storage: diskStorage({
    destination: (_request, _file, callback) => {
      try {
        mkdirSync(RECONCILIATION_UPLOAD_DIR, {
          recursive: true,
        });

        callback(null, RECONCILIATION_UPLOAD_DIR);
      } catch (error) {
        callback(
          error instanceof Error ? error : new Error(String(error)),
          RECONCILIATION_UPLOAD_DIR,
        );
      }
    },

    filename: (_request, _file, callback) => {
      callback(null, `${randomUUID()}.csv`);
    },
  }),

  limits: {
    fileSize: 20 * 1024 * 1024,
    files: 1,
  },

  fileFilter: (_request, file, callback) => {
    if (extname(file.originalname).toLowerCase() !== '.csv') {
      callback(new BadRequestException('Only CSV files are allowed'), false);

      return;
    }

    callback(null, true);
  },
};
