import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { AllocationResult } from '@partnerhub/allocation';
import { Loan } from '../../loan/entities/loan.entity.js';
import { LenderType } from '../../loan/entities/lender-share.entity.js';
import { Payment, PaymentStatus } from '../entities/payment.entity.js';
import {
  Allocation,
  AllocationComponent,
} from '../entities/allocation.entity.js';
import { Emi, EmiStatus } from '../entities/emi.entity.js';
import { Collection, CollectionStatus } from '../entities/collection.entity.js';
import { AllocationService } from '../allocation/allocation.service.js';
import type { BankPaymentData, BankPaymentEvent } from './payment.interface.js';
import { AuditService } from '../../audit/audit.service.js';
import { AuditActorType } from '../../audit/entities/audit-log.entity.js';
import { QueryFailedError } from 'typeorm';
import { createPaymentAllocatedEvent } from '../../events/business-event.factory.js';
import type { PaymentAllocatedEvent } from '../../events/interfaces/business-event.interface.js';

@Injectable()
export class PaymentService {
  constructor(
    private readonly allocationService: AllocationService,
    private readonly auditService: AuditService,
  ) {}

  /** Processes a bank payment result within a transaction. */
  async processPaymentResult(
    payload: BankPaymentEvent,
    manager: EntityManager,
    correlationId: string | null,
    onAllocated?: (event: PaymentAllocatedEvent) => void,
  ): Promise<Payment> {
    const { data } = payload;
    const isSuccess = payload.event === 'payment.received';

    if (
      (isSuccess && data.status !== 'SUCCESS') ||
      (!isSuccess && data.status !== 'FAILED')
    ) {
      throw new BadRequestException('Payment event and status do not match');
    }

    if (!Number.isSafeInteger(data.amount) || data.amount <= 0) {
      throw new BadRequestException('Invalid payment amount');
    }

    const { loan, emi, collection } = await this.validatePaymentContext(
      data,
      manager,
    );

    const existingPayment = await this.findExistingPayment(data, manager);

    if (existingPayment) {
      return existingPayment;
    }

    if (isSuccess && loan.status !== 'DISBURSED') {
      throw new ConflictException('Loan is already completed');
    }

    if (isSuccess) {
      this.validatePaymentAmount(data.amount, emi, collection);
    }

    const previousData = this.getRepaymentSnapshot(emi, collection);

    const payment = await this.createPayment(payload, manager);

    if (isSuccess) {
      const allocation = await this.allocatePayment(payment, emi, manager);

      await this.updateRepaymentBalances(emi, collection, allocation, manager);

      if (emi.status === EmiStatus.PAID) {
        await this.completeLoanIfFullyPaid(loan, manager, correlationId);
      }
    }

    await this.auditService.createLog(
      {
        action: isSuccess ? 'PAYMENT_RECEIVED' : 'PAYMENT_FAILED',
        entityType: 'Payment',
        entityId: payment.id,
        actorType: AuditActorType.SYSTEM,
        actorId: null,
        correlationId,
        previousData,
        newData: {
          ...this.getRepaymentSnapshot(emi, collection),
          loanId: payment.loanId,
          emiId: payment.emiId,
          collectionId: payment.collectionId,
          paymentStatus: payment.status,
          paymentMethod: payment.paymentMethod,
          amount: payment.amount,
          transactionReference: payment.transactionReference,
          failureReason: payment.failureReason,
        },
      },
      manager,
    );

    if (isSuccess && onAllocated) {
      const allocations = await manager.find(Allocation, {
        where: {
          paymentId: payment.id,
        },
      });

      const event = createPaymentAllocatedEvent(
        loan.partnerId,
        {
          loanId: loan.id,
          partnerLoanRef: loan.partnerLoanRef,
          paymentId: payment.id,
          emiId: payment.emiId,
          transactionReference: data.transactionReference,
          amount: payment.amount,

          allocations: allocations.map((allocation) => ({
            component: allocation.component,
            lenderType: allocation.lenderType,
            amount: allocation.amount,
          })),
        },
        payload.createdAt,
        correlationId,
      );

      onAllocated(event);
    }

    return payment;
  }

  /** Validates and locks the entities involved in a payment. */
  private async validatePaymentContext(
    data: BankPaymentData,
    manager: EntityManager,
  ): Promise<{
    loan: Loan;
    emi: Emi;
    collection: Collection;
  }> {
    const loan = await manager.findOne(Loan, {
      where: { id: data.loanId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!loan) {
      throw new NotFoundException('Loan not found');
    }

    if (loan.status !== 'DISBURSED' && loan.status !== 'COMPLETED') {
      throw new ConflictException('Loan is not eligible for repayment');
    }

    const emi = await manager.findOne(Emi, {
      where: { id: data.emiId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!emi) {
      throw new NotFoundException('EMI not found');
    }

    if (emi.loanId !== loan.id) {
      throw new ConflictException('EMI does not belong to the specified loan');
    }

    const collection = await manager.findOne(Collection, {
      where: { id: data.collectionId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!collection) {
      throw new NotFoundException('Collection not found');
    }

    if (collection.emiId !== emi.id) {
      throw new ConflictException(
        'Collection does not belong to the specified EMI',
      );
    }

    if (collection.paymentMethod !== data.paymentMethod) {
      throw new ConflictException('Payment method does not match collection');
    }

    return { loan, emi, collection };
  }

  /** Ensures a payment does not exceed outstanding balances. */
  private validatePaymentAmount(
    amount: number,
    emi: Emi,
    collection: Collection,
  ): void {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new BadRequestException('Invalid payment amount');
    }

    if (emi.status === EmiStatus.PAID) {
      throw new ConflictException('EMI is already paid');
    }

    if (
      collection.status !== CollectionStatus.PENDING &&
      collection.status !== CollectionStatus.PARTIALLY_PAID
    ) {
      throw new ConflictException('Collection is not active');
    }

    const outstandingAmount =
      emi.outstandingPenalty +
      emi.outstandingInterest +
      emi.outstandingPrincipal;

    const remainingCollectionAmount =
      collection.expectedAmount - collection.receivedAmount;

    if (
      !Number.isSafeInteger(outstandingAmount) ||
      !Number.isSafeInteger(remainingCollectionAmount)
    ) {
      throw new ConflictException('Invalid outstanding balance');
    }

    if (amount > outstandingAmount) {
      throw new BadRequestException('Payment exceeds EMI outstanding amount');
    }

    if (amount > remainingCollectionAmount) {
      throw new BadRequestException(
        'Payment exceeds remaining collection amount',
      );
    }
  }

  /** Persists the bank payment result. */
  private async createPayment(
    payload: BankPaymentEvent,
    manager: EntityManager,
  ): Promise<Payment> {
    const { data } = payload;
    const isSuccess = payload.event === 'payment.received';

    const payment = manager.create(Payment, {
      loanId: data.loanId,
      emiId: data.emiId,
      collectionId: data.collectionId,
      amount: data.amount,
      paymentMethod: data.paymentMethod,
      transactionReference: data.transactionReference,
      status: isSuccess ? PaymentStatus.SUCCESS : PaymentStatus.FAILED,
      failureReason: isSuccess ? null : 'Bank payment failed',
      paidAt: isSuccess ? new Date(payload.createdAt) : null,
    });

    try {
      return await manager.save(payment);
    } catch (error) {
      if (this.isDuplicatePaymentReference(error)) {
        throw new ConflictException(
          'Payment reference already exists with different details',
        );
      }

      throw error;
    }
  }

  /** Allocates a successful payment across components and lenders. */
  private async allocatePayment(
    payment: Payment,
    emi: Emi,
    manager: EntityManager,
  ): Promise<AllocationResult> {
    const result = this.allocationService.allocate({
      paymentAmount: payment.amount,
      outstandingPenalty: emi.outstandingPenalty,
      outstandingInterest: emi.outstandingInterest,
      outstandingPrincipal: emi.outstandingPrincipal,
    });

    if (
      result.unallocatedAmount !== 0 ||
      result.totalAllocated !== payment.amount
    ) {
      throw new ConflictException('Payment could not be fully allocated');
    }

    const components = [
      {
        component: AllocationComponent.PENALTY,
        allocation: result.penalty,
      },
      {
        component: AllocationComponent.INTEREST,
        allocation: result.interest,
      },
      {
        component: AllocationComponent.PRINCIPAL,
        allocation: result.principal,
      },
    ];

    const allocations: Allocation[] = [];

    for (const { component, allocation } of components) {
      const lenders = [
        {
          lenderType: LenderType.BANK,
          amount: allocation.bank,
        },
        {
          lenderType: LenderType.NBFC,
          amount: allocation.nbfc,
        },
      ];

      for (const lender of lenders) {
        if (lender.amount === 0) {
          continue;
        }

        allocations.push(
          manager.create(Allocation, {
            paymentId: payment.id,
            component,
            lenderType: lender.lenderType,
            amount: lender.amount,
          }),
        );
      }
    }

    await manager.save(allocations);

    return result;
  }

  /** Updates outstanding balances after successful allocation. */
  private async updateRepaymentBalances(
    emi: Emi,
    collection: Collection,
    allocation: AllocationResult,
    manager: EntityManager,
  ): Promise<void> {
    emi.outstandingPenalty -= allocation.penalty.total;
    emi.outstandingInterest -= allocation.interest.total;
    emi.outstandingPrincipal -= allocation.principal.total;

    const remainingAmount =
      emi.outstandingPenalty +
      emi.outstandingInterest +
      emi.outstandingPrincipal;

    emi.status =
      remainingAmount === 0 ? EmiStatus.PAID : EmiStatus.PARTIALLY_PAID;

    collection.receivedAmount += allocation.totalAllocated;

    collection.status =
      collection.receivedAmount === collection.expectedAmount
        ? CollectionStatus.COMPLETED
        : CollectionStatus.PARTIALLY_PAID;

    await manager.save(emi);
    await manager.save(collection);
  }

  /** Prevents repeated processing of the same payment reference. */
  private async findExistingPayment(
    data: BankPaymentData,
    manager: EntityManager,
  ): Promise<Payment | null> {
    const existingPayment = await manager.findOne(Payment, {
      where: {
        transactionReference: data.transactionReference,
      },
    });

    if (!existingPayment) {
      return null;
    }

    const expectedStatus =
      data.status === 'SUCCESS' ? PaymentStatus.SUCCESS : PaymentStatus.FAILED;

    if (
      existingPayment.loanId !== data.loanId ||
      existingPayment.emiId !== data.emiId ||
      existingPayment.collectionId !== data.collectionId ||
      existingPayment.amount !== data.amount ||
      existingPayment.paymentMethod !== data.paymentMethod ||
      existingPayment.status !== expectedStatus
    ) {
      throw new ConflictException(
        'Payment reference already exists with different details',
      );
    }

    return existingPayment;
  }

  /** Captures repayment balances for audit logging. */
  private getRepaymentSnapshot(emi: Emi, collection: Collection) {
    return {
      emiStatus: emi.status,
      outstandingPenalty: emi.outstandingPenalty,
      outstandingInterest: emi.outstandingInterest,
      outstandingPrincipal: emi.outstandingPrincipal,
      collectionStatus: collection.status,
      receivedAmount: collection.receivedAmount,
    };
  }

  /** Completes the loan when all EMIs are fully paid. */
  private async completeLoanIfFullyPaid(
    loan: Loan,
    manager: EntityManager,
    correlationId: string | null,
  ): Promise<void> {
    if (loan.status !== 'DISBURSED') {
      return;
    }

    const hasUnpaidEmis = await manager
      .getRepository(Emi)
      .createQueryBuilder('emi')
      .where('emi.loanId = :loanId', {
        loanId: loan.id,
      })
      .andWhere(
        `(
        emi.status != :paidStatus
        OR emi.outstandingPrincipal != 0
        OR emi.outstandingInterest != 0
        OR emi.outstandingPenalty != 0
      )`,
        {
          paidStatus: EmiStatus.PAID,
        },
      )
      .getExists();

    if (hasUnpaidEmis) {
      return;
    }

    const previousStatus = loan.status;

    loan.status = 'COMPLETED';

    await manager.save(loan);

    await this.auditService.createLog(
      {
        action: 'LOAN_COMPLETED',
        entityType: 'Loan',
        entityId: loan.id,
        actorType: AuditActorType.SYSTEM,
        actorId: null,
        correlationId,
        previousData: {
          status: previousStatus,
        },
        newData: {
          status: loan.status,
        },
      },
      manager,
    );
  }

  /** Identifies duplicate payment transaction reference errors. */
  private isDuplicatePaymentReference(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) {
      return false;
    }

    const driverError = error.driverError as {
      code?: string;
      constraint?: string;
    };

    return (
      driverError.code === '23505' &&
      driverError.constraint === 'UQ_payments_transaction_reference'
    );
  }
}
