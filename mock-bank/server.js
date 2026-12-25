import { createServer } from 'node:http';
import { randomUUID, createHmac } from 'node:crypto';

const PORT = 4000;
const WEBHOOK_URL = process.env.WEBHOOK_URL || 'http://localhost:3000/webhooks/bank';
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || 'partnerhub-local-secret';

const disbursementRequests = new Map();
const upiCollectRequests = new Map();
const paymentRequests = new Map();

/**
 * Generates an HMAC-SHA256 signature for a webhook payload.
 */
function generateSignature(payload) {
  return createHmac('sha256', WEBHOOK_SECRET).update(payload).digest('hex');
}

/**
 * Sends a signed webhook to the configured destination.
 */
async function sendWebhook(event, data) {
  const payload = JSON.stringify({
    id: randomUUID(),
    event,
    data,
    createdAt: new Date().toISOString(),
  });

  const signature = generateSignature(payload);

  try {
    const response = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': signature,
      },
      body: payload,
    });

    if (!response.ok) {
      throw new Error(`Webhook failed with status ${response.status}`);
    }

    console.log(`Webhook ${event} sent. Status: ${response.status}`);
  } catch (error) {
    console.error(`Failed to send webhook ${event}:`, error.message);
  }
}
/**
 * Waits for the specified number of milliseconds.
 */
function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Returns a random delay between 3 and 5 seconds.
 */
function getRandomDelay() {
  return Math.floor(Math.random() * 2001) + 3000;
}

/**
 * Simulates an 80% success and 20% failure outcome.
 */
function isSuccessful() {
  return Math.random() < 0.8;
}

/**
 * Generates a mock UTR number for successful disbursements.
 */
function generateUtr() {
  return `UTR${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

/**
 * Simulates bank processing and sends the disbursement result.
 */
async function processDisbursement(request) {
  await delay(getRandomDelay());

  if (isSuccessful()) {
    await sendWebhook('disbursement.success', {
      ...request,
      utr: generateUtr(),
    });
  } else {
    await sendWebhook('disbursement.failed', {
      ...request,
      status: 'FAILED',
    });
  }
}

/** Simulates bank payment processing and sends the result. */
async function processPayment(request) {
  await delay(getRandomDelay());

  const successful = isSuccessful();

  const result = {
    collectionId: request.collectionId,
    emiId: request.emiId,
    loanId: request.loanId,
    amount: request.amount,
    paymentMethod: request.paymentMethod,
    transactionReference: request.transactionReference,
    status: successful ? 'SUCCESS' : 'FAILED',
  };

  request.status = result.status;

  await sendWebhook(successful ? 'payment.received' : 'payment.failed', result);
}

/** Reads and parses the incoming JSON request body. */
async function getRequestBody(req) {
  const chunks = [];

  for await (const chunk of req) {
    chunks.push(chunk);
  }

  return JSON.parse(Buffer.concat(chunks).toString());
}

/** Generates a mock UPI Intent payment link. */
function generateUpiPaymentLink(request) {
  const amount = BigInt(request.amount);

  const amountInRupees = `${amount / 100n}.${String(amount % 100n).padStart(2, '0')}`;

  const params = new URLSearchParams({
    pa: 'partnerhub@mock',
    pn: 'PartnerHub',
    am: amountInRupees,
    cu: 'INR',
    tr: request.reference,
    tn: 'EMI Repayment',
  });

  return `upi://pay?${params.toString()}`;
}

/** Validates and accepts a simulated borrower payment. */
async function handlePaymentRequest(req, res, paymentMethod) {
  const respond = (status, body) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
    });

    return res.end(JSON.stringify(body));
  };

  let body;

  try {
    body = await getRequestBody(req);
  } catch {
    return respond(400, {
      message: 'Invalid JSON body',
    });
  }

  const { collectionId, emiId, loanId, amount, transactionReference } = body ?? {};

  const requiredFields = [collectionId, emiId, loanId, transactionReference];

  if (
    requiredFields.some((value) => typeof value !== 'string' || !value.trim()) ||
    transactionReference.length > 100 ||
    !Number.isSafeInteger(amount) ||
    amount <= 0
  ) {
    return respond(400, {
      message: 'Invalid payment request',
    });
  }

  const existing = paymentRequests.get(transactionReference);

  if (existing) {
    if (
      existing.collectionId !== collectionId ||
      existing.emiId !== emiId ||
      existing.loanId !== loanId ||
      existing.amount !== amount ||
      existing.paymentMethod !== paymentMethod
    ) {
      return respond(409, {
        message: 'Conflicting payment request',
      });
    }

    return respond(200, {
      message: 'Payment request already received',
      data: existing,
    });
  }

  if (paymentMethod === 'UPI') {
    const collection = upiCollectRequests.get(collectionId);

    if (!collection) {
      return respond(404, {
        message: 'UPI collection not found',
      });
    }

    if (collection.emiId !== emiId || collection.loanId !== loanId) {
      return respond(409, {
        message: 'Payment does not match UPI collection',
      });
    }

    const reservedAmount = [...paymentRequests.values()]
      .filter(
        (payment) =>
          payment.collectionId === collectionId &&
          payment.paymentMethod === 'UPI' &&
          payment.status !== 'FAILED',
      )
      .reduce((total, payment) => total + payment.amount, 0);

    if (amount > collection.amount - reservedAmount) {
      return respond(400, {
        message: 'Payment exceeds remaining collection amount',
      });
    }
  }

  const request = {
    collectionId,
    emiId,
    loanId,
    amount,
    paymentMethod,
    transactionReference,
    status: 'PENDING',
  };

  paymentRequests.set(transactionReference, request);

  console.log(`Processing ${paymentMethod} payment: ${transactionReference}`);

  processPayment(request).catch((error) => {
    console.error('Payment processing failed:', error);
  });

  return respond(200, {
    message: 'Payment request received',
    data: request,
  });
}

/** Handles incoming HTTP requests. */
async function handleRequest(req, res) {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, {
      'Content-Type': 'application/json',
    });

    return res.end(
      JSON.stringify({
        status: 'ok',
        service: 'mock-bank',
      }),
    );
  }

  if (req.method === 'POST' && req.url === '/disbursements') {
    try {
      const body = await getRequestBody(req);

      const { disbursementId, loanId, amount } = body ?? {};

      // Validate the required disbursement fields.
      if (
        typeof disbursementId !== 'string' ||
        !disbursementId.trim() ||
        typeof loanId !== 'string' ||
        !loanId.trim() ||
        !Number.isSafeInteger(amount) ||
        amount <= 0
      ) {
        res.writeHead(400, {
          'Content-Type': 'application/json',
        });

        res.end(
          JSON.stringify({
            message: 'Invalid disbursement request',
          }),
        );

        return;
      }

      const existingRequest = disbursementRequests.get(disbursementId);

      // Prevent duplicate disbursement processing.
      if (existingRequest) {
        if (existingRequest.loanId !== loanId || existingRequest.amount !== amount) {
          res.writeHead(409, {
            'Content-Type': 'application/json',
          });

          res.end(
            JSON.stringify({
              message: 'Disbursement ID already used with different data',
            }),
          );

          return;
        }

        console.log(`Duplicate disbursement request: ${disbursementId}`);

        res.writeHead(200, {
          'Content-Type': 'application/json',
        });

        res.end(
          JSON.stringify({
            message: 'Disbursement request already received',
            data: existingRequest,
          }),
        );

        return;
      }

      // Store the request before starting bank processing.
      const request = { disbursementId, loanId, amount };

      disbursementRequests.set(disbursementId, request);

      console.log(`Processing disbursement: ${disbursementId}`);

      processDisbursement(request).catch((error) => {
        console.error('Disbursement processing failed:', error);
      });

      res.writeHead(200, {
        'Content-Type': 'application/json',
      });

      res.end(
        JSON.stringify({
          message: 'Disbursement request received',
          data: request,
        }),
      );
    } catch (error) {
      console.error(error);

      res.writeHead(400, {
        'Content-Type': 'application/json',
      });

      res.end(JSON.stringify({ message: 'Invalid JSON body' }));
    }

    return;
  }

  if (req.method === 'POST' && req.url === '/upi/collect-links') {
    const body = await getRequestBody(req);

    const { collectionId, emiId, loanId, amount, reference } = body ?? {};

    if (
      typeof collectionId !== 'string' ||
      !collectionId.trim() ||
      typeof emiId !== 'string' ||
      !emiId.trim() ||
      typeof loanId !== 'string' ||
      !loanId.trim() ||
      typeof reference !== 'string' ||
      !reference.trim() ||
      !Number.isSafeInteger(amount) ||
      amount <= 0
    ) {
      res.writeHead(400, {
        'Content-Type': 'application/json',
      });

      return res.end(
        JSON.stringify({
          message: 'Invalid UPI collection request',
        }),
      );
    }

    const existing = upiCollectRequests.get(collectionId);

    if (existing) {
      if (
        existing.emiId !== emiId ||
        existing.loanId !== loanId ||
        existing.amount !== amount ||
        existing.reference !== reference
      ) {
        res.writeHead(409, {
          'Content-Type': 'application/json',
        });

        return res.end(
          JSON.stringify({
            message: 'Conflicting collection request',
          }),
        );
      }

      res.writeHead(200, {
        'Content-Type': 'application/json',
      });

      return res.end(
        JSON.stringify({
          message: 'Existing UPI collection link',
          data: {
            collectionId,
            reference,
            paymentLink: existing.paymentLink,
          },
        }),
      );
    }

    const paymentLink = generateUpiPaymentLink({
      amount,
      reference,
    });

    upiCollectRequests.set(collectionId, {
      collectionId,
      emiId,
      loanId,
      amount,
      reference,
      paymentLink,
    });

    console.log(`UPI collection link created: ${collectionId}`);

    res.writeHead(200, {
      'Content-Type': 'application/json',
    });

    return res.end(
      JSON.stringify({
        message: 'UPI collection link created',
        data: {
          collectionId,
          reference,
          paymentLink,
        },
      }),
    );
  }

  if (req.method === 'POST' && req.url === '/upi/payments') {
    return handlePaymentRequest(req, res, 'UPI');
  }

  if (req.method === 'POST' && req.url === '/neft/payments') {
    return handlePaymentRequest(req, res, 'AutoNEFT');
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ message: 'Route not found' }));
}

const server = createServer(handleRequest);

server.listen(PORT, () => {
  console.log(`Mock Bank running on http://localhost:${PORT}`);
});
