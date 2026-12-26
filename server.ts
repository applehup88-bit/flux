import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_REDIRECTS = 3;
const CHECK_TIMEOUT_MS = 4500;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;
const ANDROID_TV_DIR = path.resolve(__dirname, 'android-tv');
const ANDROID_TV_FILES = [
  'settings.gradle.kts',
  'build.gradle.kts',
  'gradle.properties',
  'README.md',
  '.github/workflows/build-apk.yml',
  'app/build.gradle.kts',
  'app/proguard-rules.pro',
  'app/src/main/AndroidManifest.xml',
  'app/src/main/java/com/fluxweb/tv/MainActivity.kt',
  'app/src/main/res/values/strings.xml',
  'app/src/main/res/values/themes.xml',
  'app/src/main/res/drawable/ic_launcher.xml',
  'app/src/main/res/drawable/tv_banner.xml',
] as const;

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let j = 0; j < 8; j += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipArchive(entries: Array<{ name: string; content: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const data = entry.content;
    const sum = crc32(data);

    // Local file header (method 0 = STORE, universally compatible)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(0, 8); // compression method: store
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x5421, 12); // mod date
    localHeader.writeUInt32LE(sum, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, data);

    // Central directory header
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(0, 10); // store
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(sum, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + data.length;
  }

  const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralSize, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, endRecord]);
}

function sanitizeTvStartUrl(raw: unknown): string {
  const fallback = 'https://french-stream.net/';
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return fallback;
    if (parsed.username || parsed.password) return fallback;
    return parsed.toString();
  } catch {
    return fallback;
  }
}

function sanitizeTvDomains(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  const domainRegex = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/;
  return raw
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/^www\./, ''))
    .filter((d) => d.length > 0 && d.length <= 253 && domainRegex.test(d))
    .slice(0, 50);
}

const rateLimitMap = new Map<string, number[]>();

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const timestamps = rateLimitMap.get(clientKey) ?? [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    rateLimitMap.set(clientKey, recent);
    return true;
  }
  recent.push(now);
  rateLimitMap.set(clientKey, recent);
  if (rateLimitMap.size > 500) {
    for (const [key, list] of rateLimitMap.entries()) {
      const pruned = list.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
      if (pruned.length === 0) rateLimitMap.delete(key);
      else rateLimitMap.set(key, pruned);
    }
  }
  return false;
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 127) return true; // Loopback 127.0.0.0/8
  if (a === 169 && b === 254) return true; // Link-local / Metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918 172.16.0.0/12
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
  if (a === 192 && b === 168) return true; // RFC1918 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & Reserved
  return false;
}

function isBlockedIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().split('%')[0];
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) return isBlockedIpv4(mapped);
    return true;
  }
  const firstHextet = parseInt(ip.split(':')[0] || '0', 16);
  if ((firstHextet & 0xfe00) === 0xfc00) return true; // Unique local fc00::/7
  if ((firstHextet & 0xffc0) === 0xfe80) return true; // Link-local fe80::/10
  if ((firstHextet & 0xff00) === 0xff00) return true; // Multicast ff00::/8
  if (ip.startsWith('2001:db8:')) return true; // Documentation
  return false;
}

function isBlockedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isBlockedIpv4(ip);
  if (family === 6) return isBlockedIpv6(ip);
  return true;
}

function isDisallowedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/\.$/, '');
  if (!lower) return true;
  if (lower === 'localhost' || lower.endsWith('.localhost')) return true;
  if (lower.endsWith('.local') || lower.endsWith('.internal')) return true;
  if (lower === 'metadata.google.internal') return true;
  return false;
}

async function assertPublicHttpUrl(rawUrl: string): Promise<URL> {
  if (rawUrl.length > 2048) {
    throw new Error('Adresse trop longue.');
  }
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Seuls les liens HTTP et HTTPS sont acceptés.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Identifiants intégrés non autorisés.');
  }
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (isDisallowedHostname(hostname)) {
    throw new Error('Adresse locale ou privée non autorisée.');
  }

  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new Error('Adresse réseau privée bloquée.');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records.length) {
    throw new Error('Domaine introuvable.');
  }
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new Error('Le domaine résout vers une adresse privée.');
    }
  }
  return parsed;
}

type FrameCheckResult = {
  embeddable: boolean | 'unknown';
  reason: 'ok' | 'x-frame-options' | 'csp-frame-ancestors';
  headerDetail: string | null;
};

function evaluateFrameHeaders(headers: Headers): FrameCheckResult {
  const xfo = headers.get('x-frame-options');
  const csp = headers.get('content-security-policy');

  if (csp) {
    const directives = csp.split(';').map((d) => d.trim());
    for (const directive of directives) {
      if (directive.toLowerCase().startsWith('frame-ancestors')) {
        const value = directive.slice('frame-ancestors'.length).trim();
        const tokens = value.toLowerCase().split(/\s+/).filter(Boolean);
        const allowsAll = tokens.includes('*') || tokens.includes('https:') || tokens.includes('http:');
        if (!allowsAll) {
          return {
            embeddable: false,
            reason: 'csp-frame-ancestors',
            headerDetail: `Content-Security-Policy: frame-ancestors ${value || "'none'"}`,
          };
        }
      }
    }
  }

  if (xfo) {
    const normalized = xfo.trim().toUpperCase();
    if (
      normalized.includes('DENY') ||
      normalized.includes('SAMEORIGIN') ||
      normalized.includes('ALLOW-FROM')
    ) {
      return {
        embeddable: false,
        reason: 'x-frame-options',
        headerDetail: `X-Frame-Options: ${xfo.trim()}`,
      };
    }
  }

  return {
    embeddable: true,
    reason: 'ok',
    headerDetail: null,
  };
}

async function fetchHeadersSafely(
  initialUrl: string,
): Promise<{
  finalUrl: string;
  status: number;
  headers: Headers;
  responseTimeMs: number;
}> {
  const start = Date.now();
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const safeUrl = await assertPublicHttpUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(safeUrl.toString(), {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'FluxWeb-EmbedCheck/1.0',
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        },
      });

      if (response.status === 405 || response.status === 400 || response.status === 501) {
        await response.body?.cancel().catch(() => undefined);
        response = await fetch(safeUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'FluxWeb-EmbedCheck/1.0',
            Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
          },
        });
      }
    } finally {
      clearTimeout(timer);
    }

    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel().catch(() => undefined);
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    await response.body?.cancel().catch(() => undefined);
    return {
      finalUrl: safeUrl.toString(),
      status: response.status,
      headers: response.headers,
      responseTimeMs: Date.now() - start,
    };
  }

  throw new Error('Trop de redirections.');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.get('/api/check-embed', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        embeddable: 'unknown',
        reason: 'rate-limited',
        headerDetail: null,
        message: 'Trop de vérifications simultanées. Patientez quelques secondes.',
      });
      return;
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({
        embeddable: false,
        reason: 'invalid-url',
        headerDetail: null,
        message: 'Adresse URL manquante.',
      });
      return;
    }

    let validated: URL;
    try {
      validated = await assertPublicHttpUrl(rawUrl);
    } catch (err) {
      res.status(400).json({
        url: rawUrl,
        finalUrl: rawUrl,
        status: null,
        embeddable: false,
        reason: 'invalid-url',
        headerDetail: null,
        responseTimeMs: null,
        message: err instanceof Error ? err.message : 'Adresse invalide.',
      });
      return;
    }

    try {
      const result = await fetchHeadersSafely(validated.toString());
      const frame = evaluateFrameHeaders(result.headers);
      res.json({
        url: validated.toString(),
        finalUrl: result.finalUrl,
        status: result.status,
        embeddable: frame.embeddable,
        reason: frame.reason,
        headerDetail: frame.headerDetail,
        responseTimeMs: result.responseTimeMs,
        isHttps: result.finalUrl.startsWith('https://'),
      });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      res.json({
        url: validated.toString(),
        finalUrl: validated.toString(),
        status: null,
        embeddable: 'unknown',
        reason: 'unreachable',
        headerDetail: isAbort ? 'Délai dépassé (> 4,5 s)' : null,
        responseTimeMs: null,
        isHttps: validated.protocol === 'https:',
        message: isAbort
          ? 'Le site a mis trop de temps à répondre.'
          : 'Impossible de vérifier les en-têtes depuis le serveur.',
      });
    }
  });

  app.get('/api/download-android-tv', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({ error: 'Trop de requêtes. Patientez quelques secondes.' });
      return;
    }

    const startUrl = sanitizeTvStartUrl(req.query.url);
    const customBlockedDomains = sanitizeTvDomains(req.query.domains);

    const entries: Array<{ name: string; content: Buffer }> = [];
    for (const relPath of ANDROID_TV_FILES) {
      const resolved = path.resolve(ANDROID_TV_DIR, relPath);
      if (!resolved.startsWith(ANDROID_TV_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid path' });
        return;
      }
      if (!fs.existsSync(resolved)) {
        continue;
      }
      entries.push({
        name: `FluxWeb-AndroidTV/${relPath}`,
        content: fs.readFileSync(resolved),
      });
    }

    const configJson = JSON.stringify({ startUrl, customBlockedDomains }, null, 2);
    entries.push({
      name: 'FluxWeb-AndroidTV/app/src/main/assets/config.json',
      content: Buffer.from(configJson, 'utf8'),
    });

    const zipBuffer = buildZipArchive(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="FluxWeb-AndroidTV.zip"');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(zipBuffer);
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      try {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'Not found' });
          return;
        }
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FluxWeb server ready on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
