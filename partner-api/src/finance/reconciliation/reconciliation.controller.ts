import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Param,
  Query,
  ParseUUIDPipe,
  UploadedFile,
  UseInterceptors,
  UseGuards,
  HttpCode,
  HttpStatus,
  ServiceUnavailableException,
  Logger,
  Req,
  Body,
  Patch,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { rm } from 'node:fs/promises';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import { Roles } from '../../auth/decorators/roles.decorator.js';
import { UserRole } from '../../user/enums/user-role.enum.js';
import { ReconciliationService } from './reconciliation.service.js';
import { ReconciliationQueueService } from './reconciliation-queue.service.js';
import { reconciliationUploadOptions } from './reconciliation-upload.config.js';
import { ReconciliationReviewQueryDto } from '../dto/reconciliation-review-query.dto.js';
import type { AuthenticatedRequest } from '../../auth/interfaces/authenticated-request.interface.js';

import { ResolveReconciliationRecordDto } from '../dto/resolve-reconciliation-record.dto.js';

@Controller('finance/reconciliation')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.FINANCE)
export class ReconciliationController {
  private readonly logger = new Logger(ReconciliationController.name);

  constructor(
    private readonly reconciliationService: ReconciliationService,
    private readonly queueService: ReconciliationQueueService,
  ) {}

  /** Removes a file when batch creation fails. */
  private async removeUploadedFile(filePath: string): Promise<void> {
    try {
      await rm(filePath, { force: true });
    } catch (error) {
      this.logger.warn(`Failed to remove uploaded file: ${String(error)}`);
    }
  }

  /** Accepts a bank statement and queues reconciliation. */
  @Post('upload')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseInterceptors(FileInterceptor('file', reconciliationUploadOptions))
  async uploadStatement(@UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('CSV file is required');
    }

    if (file.size === 0) {
      await this.removeUploadedFile(file.path);

      throw new BadRequestException('CSV file must not be empty');
    }

    if (file.originalname.length > 255) {
      await this.removeUploadedFile(file.path);

      throw new BadRequestException('CSV file name is too long');
    }

    let batch: Awaited<ReturnType<ReconciliationService['createBatch']>>;

    try {
      batch = await this.reconciliationService.createBatch(file.originalname);
    } catch (error) {
      await this.removeUploadedFile(file.path);
      throw error;
    }

    try {
      const jobId = await this.queueService.enqueueReconciliation(
        batch.id,
        file.path,
      );

      return {
        message: 'Bank statement queued for reconciliation',
        batchId: batch.id,
        jobId,
        status: batch.status,
      };
    } catch (error) {
      this.logger.error(
        `Failed to queue batch ${batch.id}`,
        error instanceof Error ? error.stack : String(error),
      );

      await this.reconciliationService.markBatchFailed(
        batch.id,
        'Failed to queue reconciliation',
      );

      throw new ServiceUnavailableException('Unable to queue reconciliation');
    }
  }

  /** Retrieves reconciliation batch status and progress. */
  @Get(':batchId')
  async getBatch(@Param('batchId', ParseUUIDPipe) batchId: string) {
    return this.reconciliationService.getBatch(batchId);
  }

  /** Retrieves paginated records requiring manual review. */
  @Get(':batchId/review')
  async getReviewRecords(
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @Query() query: ReconciliationReviewQueryDto,
  ) {
    return this.reconciliationService.getReviewRecords(
      batchId,
      query.page,
      query.limit,
      query.reviewStatus,
    );
  }

  /** Resolves an unmatched or invalid reconciliation record. */
  @Patch(':batchId/records/:recordId/resolve')
  async resolveRecord(
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Body() input: ResolveReconciliationRecordDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const record = await this.reconciliationService.resolveRecord(
      batchId,
      recordId,
      input.resolutionNote,
      request.user.sub,
    );

    try {
      await this.queueService.removeReviewJob(recordId);
    } catch (error) {
      this.logger.warn(
        `Failed to remove review job for record ${recordId}: ${String(error)}`,
      );
    }

    return {
      message: 'Reconciliation record resolved successfully',
      record,
    };
  }
}
