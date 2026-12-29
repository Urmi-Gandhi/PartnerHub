# RCA — Duplicate Payment Webhook Storm

**Project:** PartnerHub  
**Date:** 29 December 2026  
**Incident type:** Simulated payment processing incident  
**Status:** Preventive controls verified

## 1. Incident summary

A bank may deliver the same payment webhook multiple times due to network timeouts, retries or missing acknowledgements. Concurrent duplicate requests could result in repeated payment processing if idempotency controls are absent.

Two scenarios were simulated:

- 100 concurrent webhooks with the same event ID and UTR.
- 100 concurrent webhooks with different event IDs but the same UTR.

## 2. Potential impact

- Duplicate payment records and lender allocations.
- Incorrect EMI outstanding balances.
- Incorrect collection amounts.
- Inaccurate lender settlements and financial reports.

No actual financial impact occurred during testing.

## 3. Root cause

The underlying risk is repeated webhook delivery combined with concurrent processing. Without atomic duplicate detection and database-level safeguards, multiple requests could process the same financial transaction before detecting that it has already been handled.

## 4. Resolution and preventive controls

- **Webhook deduplication:** Unique event IDs prevent repeated processing of identical events.
- **UTR uniqueness:** A unique transaction reference prevents duplicate payments across different webhook events.
- **Database transactions:** Payment, allocation and balance updates execute atomically.
- **Pessimistic locking:** Concurrent requests cannot independently modify the same financial records.
- **HMAC verification:** Rejects unauthenticated bank webhook requests.
- **Automated regression tests:** Validate duplicate handling through real API requests and database assertions.

## 5. Validation results

| Metric                | Identical events |  Same UTR |
| --------------------- | ---------------: | --------: |
| Concurrent requests   |              100 |       100 |
| Successful responses  |              100 |       100 |
| Webhook records       |                1 |       100 |
| Payment records       |                1 |         1 |
| Allocation records    |                6 |         6 |
| Total allocated       |             ₹400 |      ₹400 |
| Payment audit records |                1 |         1 |
| Request duration      |        414.93 ms | 818.29 ms |

All 57 E2E tests passed. Lint and build checks passed.

## 6. Follow-up actions

- Include webhook storm tests in the CI regression suite.
- Introduce monitoring and alerts for abnormal duplicate webhook rates.
- Conduct sustained load testing across multiple application instances before production deployment.

## 7. Conclusion

PartnerHub successfully prevented duplicate financial processing under both simulated webhook storm scenarios. Payment records, lender allocations, EMI balances and collection amounts remained consistent.

The results demonstrate concurrency correctness in a local test environment, not production-scale performance capacity.
