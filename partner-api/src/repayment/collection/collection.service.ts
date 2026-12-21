import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { Emi, EmiStatus } from '../entities/emi.entity.js';
import { Collection, CollectionStatus } from '../entities/collection.entity.js';
import { Loan } from '../../loan/entities/loan.entity.js';
import { Partner } from '../../partner/entities/partner.entity.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { ACTIVE_COLLECTION_STATUSES } from './collection.constants.js';
import type { CollectionResponse } from './collection.interface.js';
import { CollectionAdapter } from '../adapters/collection.adapter.js';
import type { EntityManager } from 'typeorm';
import { AuditService } from '../../audit/audit.service.js';
import { AuditActorType } from '../../audit/entities/audit-log.entity.js';

@Injectable()
export class CollectionService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly collectionAdapter: CollectionAdapter,
    private readonly auditService: AuditService,
  ) {}

  /** Creates or reuses a collection database record. */
  private async createCollectionRecord(
    emiId: string,
    asOfDate: Date,
  ): Promise<Collection> {
    return this.dataSource.transaction(async (manager) => {
      const emi = await manager.findOne(Emi, {
        where: { id: emiId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!emi) {
        throw new NotFoundException('EMI not found');
      }

      if (emi.status === EmiStatus.PAID) {
        throw new ConflictException('EMI is already paid');
      }

      const today = asOfDate.toISOString().slice(0, 10);

      if (emi.dueDate > today) {
        throw new BadRequestException('EMI is not due yet');
      }

      const loan = await manager.findOne(Loan, {
        where: { id: emi.loanId },
      });

      if (!loan) {
        throw new NotFoundException('Loan not found');
      }

      if (loan.status !== 'DISBURSED') {
        throw new ConflictException('Loan is not eligible for collection');
      }

      const existingCollection = await manager.findOne(Collection, {
        where: {
          emiId,
          status: In([...ACTIVE_COLLECTION_STATUSES]),
        },
      });

      if (existingCollection) {
        return existingCollection;
      }

      const partner = await manager.findOne(Partner, {
        where: { id: loan.partnerId },
      });

      if (!partner) {
        throw new NotFoundException('Partner not found');
      }

      const expectedAmount =
        emi.outstandingPrincipal +
        emi.outstandingInterest +
        emi.outstandingPenalty;

      if (!Number.isSafeInteger(expectedAmount) || expectedAmount <= 0) {
        throw new BadRequestException('Invalid outstanding EMI amount');
      }

      const paymentMethod = partner.supportsUpi
        ? PaymentMethod.UPI
        : PaymentMethod.AUTO_NEFT;

      const collection = manager.create(Collection, {
        emiId,
        paymentMethod,
        expectedAmount,
        receivedAmount: 0,
        reference: `COL-${randomUUID()}`,
        paymentLink: null,
        status: CollectionStatus.PENDING,
      });

      const savedCollection = await manager.save(collection);

      await this.auditService.createLog(
        {
          action: 'COLLECTION_CREATED',
          entityType: 'Collection',
          entityId: savedCollection.id,
          actorType: AuditActorType.SYSTEM,
          actorId: null,
          correlationId: null,
          previousData: null,
          newData: {
            loanId: loan.id,
            emiId: savedCollection.emiId,
            paymentMethod: savedCollection.paymentMethod,
            expectedAmount: savedCollection.expectedAmount,
            receivedAmount: savedCollection.receivedAmount,
            reference: savedCollection.reference,
            status: savedCollection.status,
          },
        },
        manager,
      );

      return savedCollection;
    });
  }

  /** Creates a collection and generates a UPI link if required. */
  async createCollection(
    emiId: string,
    asOfDate: Date = new Date(),
  ): Promise<CollectionResponse> {
    const collection = await this.createCollectionRecord(emiId, asOfDate);

    if (
      collection.paymentMethod === PaymentMethod.AUTO_NEFT ||
      collection.paymentLink
    ) {
      return this.toCollectionResponse(collection);
    }

    const emi = await this.dataSource.getRepository(Emi).findOne({
      where: { id: collection.emiId },
    });

    if (!emi) {
      throw new NotFoundException('EMI not found');
    }

    const response = await this.collectionAdapter.createUpiCollection({
      collectionId: collection.id,
      emiId: collection.emiId,
      loanId: emi.loanId,
      amount: collection.expectedAmount,
      reference: collection.reference,
    });

    const updatedCollection = await this.dataSource.transaction((manager) =>
      this.savePaymentLink(collection.id, response.data.paymentLink, manager),
    );

    return this.toCollectionResponse(updatedCollection);
  }

  /** Safely persists the generated UPI payment link. */
  private async savePaymentLink(
    collectionId: string,
    paymentLink: string,
    manager: EntityManager,
  ): Promise<Collection> {
    const collection = await manager.findOne(Collection, {
      where: { id: collectionId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!collection) {
      throw new NotFoundException('Collection not found');
    }

    if (collection.paymentLink) {
      return collection;
    }

    if (
      !ACTIVE_COLLECTION_STATUSES.some((status) => status === collection.status)
    ) {
      throw new ConflictException('Collection is no longer active');
    }

    collection.paymentLink = paymentLink;

    return manager.save(Collection, collection);
  }

  /** Converts a collection entity into an API response. */
  private toCollectionResponse(collection: Collection): CollectionResponse {
    return {
      id: collection.id,
      emiId: collection.emiId,
      paymentMethod: collection.paymentMethod,
      expectedAmount: collection.expectedAmount,
      receivedAmount: collection.receivedAmount,
      reference: collection.reference,
      paymentLink: collection.paymentLink,
      status: collection.status,
    };
  }
}
