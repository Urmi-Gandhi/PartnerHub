import { createServer } from 'node:http';
import { randomUUID, createHmac } from 'node:crypto';

const PORT = 4000;
const WEBHOOK_URL = process.env.WEBHOOK_URL || 'http://localhost:3000/webhooks/bank';
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || 'partnerhub-local-secret';

const disbursementRequests = new Map();
const upiCollectRequests = [];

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

/**
 * Simulates UPI payment processing and sends the result.
 */
async function processUpiPayment(request) {
  await delay(getRandomDelay());

  if (isSuccessful()) {
    await sendWebhook('payment.received', {
      ...request,
      status: 'SUCCESS',
    });
  } else {
    await sendWebhook('payment.failed', {
      ...request,
      status: 'FAILED',
    });
  }
}

/** Reads and parses the incoming JSON request body. */
async function getRequestBody(req) {
  const chunks = [];

  for await (const chunk of req) {
    chunks.push(chunk);
  }

  return JSON.parse(Buffer.concat(chunks).toString());
}

/** Handles incoming HTTP requests. */
async function handleRequest(req, res) {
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
    try {
      const body = await getRequestBody(req);
      upiCollectRequests.push(body);

      // Process the UPI payment asynchronously.
      processUpiPayment(body).catch((error) => {
        console.error('UPI payment processing failed:', error);
      });

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          message: 'UPI collect-link request received',
          data: body,
        }),
      );
    } catch (error) {
      console.error(error);

      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Invalid JSON body' }));
    }

    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ message: 'Route not found' }));
}

const server = createServer(handleRequest);

server.listen(PORT, () => {
  console.log(`Mock Bank running on http://localhost:${PORT}`);
});
