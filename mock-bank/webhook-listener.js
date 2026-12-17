import { createServer } from 'node:http';
import { createHmac, timingSafeEqual } from 'node:crypto';

const PORT = 5000;

const WEBHOOK_SECRET = process.env.PARTNER_WEBHOOK_SECRET || 'partnerhub-partner-local-secret';

const receivedEvents = new Set();

/** Verifies the signature against the original request body. */
function verifySignature(payload, receivedSignature) {
  if (typeof receivedSignature !== 'string' || !/^[a-fA-F0-9]{64}$/.test(receivedSignature)) {
    return false;
  }

  const expectedSignature = createHmac('sha256', WEBHOOK_SECRET).update(payload).digest();

  const receivedBuffer = Buffer.from(receivedSignature, 'hex');

  return timingSafeEqual(expectedSignature, receivedBuffer);
}

/** Sends a JSON HTTP response. */
function sendResponse(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
  });

  res.end(JSON.stringify(data));
}

/** Receives and verifies partner webhook notifications. */
async function handleWebhook(req, res) {
  const chunks = [];

  for await (const chunk of req) {
    chunks.push(chunk);
  }

  const rawBody = Buffer.concat(chunks);
  const signature = req.headers['x-webhook-signature'];

  if (!verifySignature(rawBody, signature)) {
    console.error('Invalid partner webhook signature');

    return sendResponse(res, 401, {
      message: 'Invalid webhook signature',
    });
  }

  let payload;

  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return sendResponse(res, 400, {
      message: 'Invalid JSON payload',
    });
  }

  if (!payload || typeof payload.id !== 'string' || !payload.id) {
    return sendResponse(res, 400, {
      message: 'Event ID is required',
    });
  }

  if (receivedEvents.has(payload.id)) {
    console.log('Duplicate partner webhook:', payload.id);

    return sendResponse(res, 200, {
      message: 'Webhook already received',
      duplicate: true,
    });
  }

  receivedEvents.add(payload.id);

  console.log('Partner webhook received:');
  console.log(JSON.stringify(payload, null, 2));

  return sendResponse(res, 200, {
    message: 'Partner webhook received successfully',
    duplicate: false,
  });
}

const server = createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/webhooks') {
    handleWebhook(req, res).catch((error) => {
      console.error('Webhook processing error:', error);

      if (!res.headersSent) {
        sendResponse(res, 500, {
          message: 'Internal server error',
        });
      } else {
        res.end();
      }
    });

    return;
  }

  sendResponse(res, 404, {
    message: 'Route not found',
  });
});

server.listen(PORT, () => {
  console.log(`Mock partner webhook listener running on port ${PORT}`);
});
