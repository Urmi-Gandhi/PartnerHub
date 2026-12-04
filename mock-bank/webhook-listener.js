import { createServer } from 'node:http';
import { createHmac, timingSafeEqual } from 'node:crypto';

const PORT = 5000;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || 'partnerhub-local-secret';

/**
 * Generates the expected HMAC-SHA256 signature.
 */
function generateSignature(payload) {
  return createHmac('sha256', WEBHOOK_SECRET).update(payload).digest('hex');
}

/**
 * Verifies the webhook signature using a timing-safe comparison.
 */
function verifySignature(payload, receivedSignature) {
  const expectedSignature = generateSignature(payload);

  const expectedBuffer = Buffer.from(expectedSignature, 'hex');
  const receivedBuffer = Buffer.from(receivedSignature, 'hex');

  if (expectedBuffer.length !== receivedBuffer.length || receivedBuffer.length === 0) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, receivedBuffer);
}

/** Handles incoming webhook requests. */
function handleWebhook(req, res) {
  if (req.method === 'POST' && req.url === '/webhooks') {
    let body = '';

    req.on('data', (chunk) => {
      body += chunk;
    });

    req.on('end', () => {
      const receivedSignature = req.headers['x-webhook-signature'];

      if (!receivedSignature || !verifySignature(body, receivedSignature)) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Invalid webhook signature' }));
        return;
      }

      console.log('Webhook received:');
      console.log(JSON.parse(body));

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Webhook received successfully' }));
    });

    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ message: 'Route not found' }));
}

const server = createServer(handleWebhook);

server.listen(PORT, () => {
  console.log(`Webhook Listener running on http://localhost:${PORT}`);
});
