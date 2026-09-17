import { createHash } from 'crypto';

// Maximum accepted request body size (10 KB) to prevent memory exhaustion / DoS
const MAX_BODY_BYTES = 10240;

// Rate limiting: Maximum 30 violation reports per minute per client IP hash
const MAX_REPORTS_PER_MINUTE = 30;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_RATE_LIMIT_MAP_SIZE = 1000;

// In-memory sliding rate limit tracker: ipHash -> { count, resetAt }
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ipHash: string): boolean {
  const now = Date.now();

  // Prune expired entries if map grows large
  if (rateLimitMap.size > MAX_RATE_LIMIT_MAP_SIZE) {
    for (const [key, record] of rateLimitMap.entries()) {
      if (now > record.resetAt) {
        rateLimitMap.delete(key);
      }
    }
  }

  const existing = rateLimitMap.get(ipHash);
  if (!existing || now > existing.resetAt) {
    rateLimitMap.set(ipHash, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }

  if (existing.count >= MAX_REPORTS_PER_MINUTE) {
    return true;
  }

  existing.count += 1;
  return false;
}

function resolveIpHash(req: Request): string {
  try {
    const cfIp = req.headers.get('cf-connecting-ip');
    const forwarded = req.headers.get('x-forwarded-for');
    const realIp = req.headers.get('x-real-ip');

    const rawIp =
      (cfIp && cfIp.trim()) ||
      (forwarded && forwarded.split(',')[0].trim()) ||
      (realIp && realIp.trim()) ||
      '127.0.0.1';

    return createHash('sha256').update(`${rawIp}:csp_salt`).digest('hex').slice(0, 32);
  } catch {
    return 'unknown_client';
  }
}

/**
 * Strips query strings, hash fragments, CRLF, and control characters from URLs.
 * Caps length at 300 characters to prevent log bloat.
 */
function sanitizeUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '';
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    // Strip search (query params) and hash fragments
    return `${parsed.origin}${parsed.pathname}`
      .replace(/[\x00-\x1f\x7f]/g, '')
      .slice(0, 300);
  } catch {
    // Relative path or non-standard URI: strip query and hash manually
    const cleaned = trimmed.split('?')[0].split('#')[0];
    return cleaned.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 300);
  }
}

/**
 * Sanitizes arbitrary string inputs: strips CRLF/control characters and truncates.
 */
function sanitizeString(val: unknown, maxLen = 150): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\x00-\x1f\x7f]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Validates integer line and column numbers.
 */
function sanitizeNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
    return Math.floor(val);
  }
  if (typeof val === 'string') {
    const parsed = parseInt(val, 10);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return null;
}

function methodNotAllowed() {
  return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
    status: 405,
    headers: {
      'Content-Type': 'application/json',
      Allow: 'POST',
    },
  });
}

export async function POST(req: Request): Promise<Response> {
  // 1. Validate Content-Type
  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  if (
    !contentType.includes('application/csp-report') &&
    !contentType.includes('application/json')
  ) {
    return new Response(JSON.stringify({ error: 'Unsupported Media Type' }), {
      status: 415,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // 2. Enforce Content-Length limit
  const contentLength = req.headers.get('content-length');
  if (contentLength && parseInt(contentLength, 10) > MAX_BODY_BYTES) {
    return new Response(JSON.stringify({ error: 'Payload Too Large' }), {
      status: 413,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // 3. Rate limiting check
  const ipHash = resolveIpHash(req);
  if (isRateLimited(ipHash)) {
    return new Response(JSON.stringify({ error: 'Too Many Requests' }), {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': '60',
      },
    });
  }

  // 4. Read body and verify size
  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return new Response(JSON.stringify({ error: 'Failed to read request body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (rawBody.length > MAX_BODY_BYTES) {
    return new Response(JSON.stringify({ error: 'Payload Too Large' }), {
      status: 413,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // 5. Parse JSON safely
  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // 6. Extract reports (supports CSP Level 2 and Reporting API v1/v2 format)
  const reports: any[] = [];
  if (payload && typeof payload === 'object') {
    if (payload['csp-report'] && typeof payload['csp-report'] === 'object') {
      reports.push(payload['csp-report']);
    } else if (Array.isArray(payload)) {
      for (const item of payload) {
        if (item?.body && typeof item.body === 'object') {
          reports.push(item.body);
        } else if (item && typeof item === 'object') {
          reports.push(item);
        }
      }
    } else if (payload.body && typeof payload.body === 'object') {
      reports.push(payload.body);
    } else {
      reports.push(payload);
    }
  }

  // 7. Sanitize and log each extracted violation report
  // Strictly extracts ONLY the 8 allowed fields. Never logs raw payload, headers, or tokens.
  for (const rep of reports.slice(0, 5)) {
    const documentUri = sanitizeUrl(rep['document-uri'] || rep.documentURL || rep.url);
    const blockedUri = sanitizeUrl(rep['blocked-uri'] || rep.blockedURL);
    const violatedDirective = sanitizeString(rep['violated-directive'] || rep.violatedDirective, 100);
    const effectiveDirective = sanitizeString(rep['effective-directive'] || rep.effectiveDirective, 100);
    const sourceFile = sanitizeUrl(rep['source-file'] || rep.sourceFile);
    const lineNumber = sanitizeNumber(rep['line-number'] ?? rep.lineNumber);
    const columnNumber = sanitizeNumber(rep['column-number'] ?? rep.columnNumber);
    const disposition = sanitizeString(rep.disposition || 'report', 20);

    // Drop empty noise
    if (!documentUri && !blockedUri && !violatedDirective && !effectiveDirective) {
      continue;
    }

    // Filter out common browser extension noise if blockedUri matches browser extension schemes
    const isExtensionNoise =
      blockedUri.startsWith('chrome-extension://') ||
      blockedUri.startsWith('moz-extension://') ||
      blockedUri.startsWith('safari-extension://');

    if (!isExtensionNoise) {
      console.warn('[CSP-REPORT]', JSON.stringify({
        documentUri,
        blockedUri,
        violatedDirective: violatedDirective || effectiveDirective,
        effectiveDirective: effectiveDirective || violatedDirective,
        sourceFile,
        lineNumber,
        columnNumber,
        disposition,
      }));
    }
  }

  // 8. Return standard 204 No Content for report ingestion
  return new Response(null, { status: 204 });
}

export async function GET(): Promise<Response> {
  return methodNotAllowed();
}

export async function PUT(): Promise<Response> {
  return methodNotAllowed();
}

export async function DELETE(): Promise<Response> {
  return methodNotAllowed();
}

export async function PATCH(): Promise<Response> {
  return methodNotAllowed();
}
