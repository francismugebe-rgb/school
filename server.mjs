import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 3000;
const distDir = path.resolve(__dirname, 'dist');
const indexHtml = path.join(distDir, 'index.html');

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({limit: '100kb'}));
app.use(express.urlencoded({extended: false, limit: '100kb'}));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ─── Paynow Zimbabwe Server-Side Verification Helpers ────────────────────────
const ALLOWED_PAYNOW_HOSTS = new Set(['www.paynow.co.zw', 'paynow.co.zw']);

function getPaynowConfig() {
  const integrationId = (process.env.PAYNOW_INTEGRATION_ID || '').trim();
  const integrationKey = (process.env.PAYNOW_INTEGRATION_KEY || '').trim();
  const appUrl = (process.env.APP_URL || '').trim().replace(/\/$/, '');
  return {
    configured: Boolean(integrationId && integrationKey),
    integrationId,
    integrationKey,
    appUrl,
  };
}

function computePaynowHash(values, integrationKey) {
  const raw = values.join('') + integrationKey;
  return crypto.createHash('sha512').update(raw, 'utf8').digest('hex').toUpperCase();
}

function isAllowedPaynowUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    return parsed.protocol === 'https:' && ALLOWED_PAYNOW_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function parsePaynowBody(text) {
  const params = new URLSearchParams(text);
  const out = {};
  for (const [k, v] of params.entries()) {
    out[k.toLowerCase()] = v;
  }
  return out;
}

// Track recently verified references in memory to prevent duplicate processing callbacks
const seenWebhookRefs = new Set();

app.get('/api/health', (_req, res) => {
  res.json({status: 'ok'});
});

app.get('/api/payments/paynow/status', (_req, res) => {
  const cfg = getPaynowConfig();
  res.json({
    configured: cfg.configured,
    providers: ['EcoCash', 'Innbucks', 'OneMoney', 'Bank', 'Paynow', 'Card'],
    mode: cfg.configured ? 'live_gateway' : 'manual_verification',
  });
});

app.post('/api/payments/paynow/initiate', async (req, res) => {
  const cfg = getPaynowConfig();
  if (!cfg.configured) {
    res.status(503).json({
      configured: false,
      error:
        'Online Paynow gateway credentials are not yet configured. Submit your EcoCash, Innbucks, OneMoney, or Bank reference for Bursar verification.',
    });
    return;
  }

  const {reference, amount, email, phone, method, description} = req.body || {};
  const cleanRef = String(reference || '').trim().slice(0, 64);
  const cleanAmount = Number(amount);
  const cleanEmail = String(email || '').trim().slice(0, 160);
  const cleanDesc = String(description || 'School Fees').trim().slice(0, 120);
  const cleanMethod = String(method || 'paynow').toLowerCase();
  const cleanPhone = String(phone || '').replace(/[^\d+]/g, '').slice(0, 20);

  if (!cleanRef || !Number.isFinite(cleanAmount) || cleanAmount <= 0 || cleanAmount > 50000) {
    res.status(400).json({error: 'Invalid payment reference or amount.'});
    return;
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({error: 'A valid payer email is required.'});
    return;
  }

  const returnUrl = cfg.appUrl ? `${cfg.appUrl}/` : 'http://localhost:3000/';
  const resultUrl = cfg.appUrl ? `${cfg.appUrl}/api/payments/paynow/webhook` : returnUrl;

  const fields = {
    id: cfg.integrationId,
    reference: cleanRef,
    amount: cleanAmount.toFixed(2),
    additionalinfo: cleanDesc,
    returnurl: returnUrl,
    resulturl: resultUrl,
    authemail: cleanEmail,
    status: 'Message',
  };

  const hashValues = Object.values(fields);
  const hash = computePaynowHash(hashValues, cfg.integrationKey);
  const payload = new URLSearchParams({...fields, hash});

  let endpoint = 'https://www.paynow.co.zw/interface/initiatetransaction';
  if (['ecocash', 'onemoney', 'innbucks'].includes(cleanMethod) && cleanPhone) {
    endpoint = 'https://www.paynow.co.zw/interface/remotetransaction';
    const remoteFields = {
      ...fields,
      phone: cleanPhone,
      method: cleanMethod,
    };
    const remoteHash = computePaynowHash(Object.values(remoteFields), cfg.integrationKey);
    const remotePayload = new URLSearchParams({...remoteFields, hash: remoteHash});
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/x-www-form-urlencoded'},
        body: remotePayload.toString(),
      });
      const data = parsePaynowBody(await response.text());
      if (data.status?.toLowerCase() !== 'ok' || !isAllowedPaynowUrl(data.pollurl)) {
        res.status(502).json({error: data.error || 'Could not initiate mobile payment.'});
        return;
      }
      res.json({
        status: 'pending',
        reference: cleanRef,
        pollUrl: data.pollurl,
        instructions: data.instructions || 'Approve the prompt on your mobile phone.',
      });
      return;
    } catch {
      res.status(502).json({error: 'Unable to reach Paynow gateway right now.'});
      return;
    }
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: payload.toString(),
    });
    const data = parsePaynowBody(await response.text());
    if (data.status?.toLowerCase() !== 'ok' || !isAllowedPaynowUrl(data.browserurl)) {
      res.status(502).json({error: data.error || 'Could not initiate Paynow checkout.'});
      return;
    }
    res.json({
      status: 'pending',
      reference: cleanRef,
      redirectUrl: data.browserurl,
      pollUrl: isAllowedPaynowUrl(data.pollurl) ? data.pollurl : undefined,
    });
  } catch {
    res.status(502).json({error: 'Unable to reach Paynow gateway right now.'});
  }
});

app.post('/api/payments/paynow/verify', async (req, res) => {
  const cfg = getPaynowConfig();
  if (!cfg.configured) {
    res.status(503).json({verified: false, error: 'Paynow credentials not configured.'});
    return;
  }

  const {pollUrl} = req.body || {};
  if (!isAllowedPaynowUrl(pollUrl)) {
    res.status(400).json({verified: false, error: 'Invalid Paynow verification URL.'});
    return;
  }

  try {
    const response = await fetch(String(pollUrl), {method: 'GET'});
    const data = parsePaynowBody(await response.text());
    const status = (data.status || '').toLowerCase();
    res.json({
      verified: status === 'paid',
      status: data.status || 'Pending',
      amount: Number(data.amount) || 0,
      paynowReference: data.paynowreference || '',
      reference: data.reference || '',
    });
  } catch {
    res.status(502).json({verified: false, error: 'Verification request failed.'});
  }
});

app.post('/api/payments/paynow/webhook', (req, res) => {
  const cfg = getPaynowConfig();
  if (!cfg.configured) {
    res.status(503).send('Gateway not configured');
    return;
  }
  const body = req.body || {};
  const providedHash = String(body.hash || '').toUpperCase();
  const orderedValues = Object.entries(body)
    .filter(([k]) => k.toLowerCase() !== 'hash')
    .map(([, v]) => String(v));
  const expectedHash = computePaynowHash(orderedValues, cfg.integrationKey);
  if (!providedHash || providedHash.length !== expectedHash.length) {
    res.status(403).send('Invalid signature');
    return;
  }
  const match = crypto.timingSafeEqual(
    Buffer.from(providedHash, 'utf8'),
    Buffer.from(expectedHash, 'utf8'),
  );
  if (!match) {
    res.status(403).send('Invalid signature');
    return;
  }
  const ref = String(body.paynowreference || body.reference || '').trim();
  if (ref && seenWebhookRefs.has(ref)) {
    res.status(200).send('OK');
    return;
  }
  if (ref) seenWebhookRefs.add(ref);
  console.log(`Verified Paynow webhook received for ref=${ref} status=${String(body.status || '')}`);
  res.status(200).send('OK');
});

app.use(express.static(distDir, {maxAge: '1h'}));

app.use((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).send('Method Not Allowed');
    return;
  }
  if (fs.existsSync(indexHtml)) {
    res.sendFile(indexHtml);
    return;
  }
  res.status(404).send('Build not found. Run npm run build first.');
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${port}`);
});
