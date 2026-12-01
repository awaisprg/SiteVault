import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import dns from 'dns/promises';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import * as cheerio from 'cheerio';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'broadcasthost',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
  'host.docker.internal',
]);

class SsrfBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SsrfBlockedError';
  }
}

class PayloadTooLargeError extends Error {
  public declaredBytes: number;
  constructor(message: string, declaredBytes: number) {
    super(message);
    this.name = 'PayloadTooLargeError';
    this.declaredBytes = declaredBytes;
  }
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/\.$/, '');
  if (BLOCKED_HOSTNAMES.has(lower)) return true;
  if (
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.localdomain') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  return false;
}

function parseIpv6ToGroups(ip: string): number[] | null {
  const zoneIdx = ip.indexOf('%');
  const clean = (zoneIdx !== -1 ? ip.slice(0, zoneIdx) : ip).toLowerCase();
  if (!net.isIPv6(clean)) return null;

  // Expand embedded IPv4 tail if present (e.g. ::ffff:127.0.0.1)
  const lastColon = clean.lastIndexOf(':');
  let normalized = clean;
  if (lastColon !== -1 && clean.slice(lastColon + 1).includes('.')) {
    const ipv4Part = clean.slice(lastColon + 1);
    if (!net.isIPv4(ipv4Part)) return null;
    const octets = ipv4Part.split('.').map(Number);
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    normalized = `${clean.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = normalized.split('::');
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;

  const groups: number[] = [];
  for (const h of left) groups.push(parseInt(h, 16));
  for (let i = 0; i < (halves.length === 2 ? missing : 0); i++) groups.push(0);
  for (const h of right) groups.push(parseInt(h, 16));

  return groups.length === 8 ? groups : null;
}

function isPrivateIpv4Octets(a: number, b: number, c: number): boolean {
  if (a === 0 || a === 10 || a === 127) return true; // Unspecified, RFC1918, Loopback
  if (a === 169 && b === 254) return true; // Link-local / Cloud Metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT RFC6598
  if (a === 192 && b === 0 && c === 0) return true; // IETF Protocol Assignments
  if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & Reserved & Broadcast
  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const unbracketed = ip.trim().replace(/^\[|\]$/g, '');
  const clean = unbracketed.replace(/^::ffff:/i, '');

  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    return isPrivateIpv4Octets(parts[0], parts[1], parts[2]);
  }

  const groups = parseIpv6ToGroups(unbracketed);
  if (groups) {
    const isAllZeroPrefix =
      groups[0] === 0 &&
      groups[1] === 0 &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0;

    // :: (unspecified) or ::1 (loopback)
    if (isAllZeroPrefix && groups[5] === 0 && groups[6] === 0 && (groups[7] === 0 || groups[7] === 1)) {
      return true;
    }

    // ::ffff:0:0/96 IPv4-mapped or ::/96 IPv4-compatible IPv6
    if (isAllZeroPrefix && (groups[5] === 0xffff || groups[5] === 0)) {
      const a = (groups[6] >> 8) & 0xff;
      const b = groups[6] & 0xff;
      const c = (groups[7] >> 8) & 0xff;
      return isPrivateIpv4Octets(a, b, c);
    }

    // Unique local fc00::/7 (includes fd00:ec2::254 AWS IPv6 metadata)
    if ((groups[0] & 0xfe00) === 0xfc00) return true;
    // Link-local fe80::/10
    if ((groups[0] & 0xffc0) === 0xfe80) return true;
    // Multicast ff00::/8
    if ((groups[0] & 0xff00) === 0xff00) return true;
    // NAT64 64:ff9b::/96 (check embedded IPv4 in groups[6..7])
    if (groups[0] === 0x0064 && groups[1] === 0xff9b && groups[2] === 0 && groups[3] === 0 && groups[4] === 0 && groups[5] === 0) {
      const a = (groups[6] >> 8) & 0xff;
      const b = groups[6] & 0xff;
      const c = (groups[7] >> 8) & 0xff;
      return isPrivateIpv4Octets(a, b, c);
    }
    // 6to4 2002::/16 (check embedded IPv4 in groups[1..2])
    if (groups[0] === 0x2002) {
      const a = (groups[1] >> 8) & 0xff;
      const b = groups[1] & 0xff;
      const c = (groups[2] >> 8) & 0xff;
      return isPrivateIpv4Octets(a, b, c);
    }
    return false;
  }

  return false;
}

export async function validatePublicTargetUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new SsrfBlockedError('Invalid URL protocol. Only HTTP and HTTPS are supported.');
  }

  const hostname = parsed.hostname.toLowerCase();
  const unbracketed = hostname.replace(/^\[|\]$/g, '');

  if (isBlockedHostname(unbracketed) || isPrivateOrReservedIp(unbracketed)) {
    throw new SsrfBlockedError('Target host is not allowed.');
  }

  if (net.isIP(unbracketed) !== 0) {
    return parsed;
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(unbracketed, { all: true });
  } catch {
    throw new SsrfBlockedError('Target hostname could not be resolved safely.');
  }

  if (!records || records.length === 0) {
    throw new SsrfBlockedError('Target hostname resolved to no network addresses.');
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new SsrfBlockedError('Target resolves to a restricted network address.');
    }
  }

  return parsed;
}

async function readResponseBufferWithLimit(
  response: globalThis.Response,
  maxBytes: number
): Promise<Buffer> {
  const contentLengthHeader = response.headers.get('content-length');
  if (maxBytes > 0 && contentLengthHeader) {
    const declaredBytes = parseInt(contentLengthHeader, 10);
    if (!isNaN(declaredBytes) && declaredBytes > maxBytes) {
      await response.body?.cancel().catch(() => {});
      throw new PayloadTooLargeError('Response exceeds maximum allowed byte limit', declaredBytes);
    }
  }

  if (!response.body) {
    return Buffer.alloc(0);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (maxBytes > 0 && total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new PayloadTooLargeError('Response stream exceeds maximum allowed byte limit', total);
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, total);
}

async function safeFetch(
  rawUrl: string,
  options: {
    headers?: Record<string, string>;
    timeoutMs?: number;
    maxRedirects?: number;
  } = {}
): Promise<{ response: globalThis.Response; finalUrl: string }> {
  const { headers = {}, timeoutMs = 20000, maxRedirects = 5 } = options;
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    await validatePublicTargetUrl(currentUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(currentUrl, {
        signal: controller.signal,
        headers,
        redirect: 'manual',
      });

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        await response.body?.cancel().catch(() => {});
        if (!location) {
          return { response, finalUrl: currentUrl };
        }
        currentUrl = new URL(location, currentUrl).href;
        continue;
      }

      return { response, finalUrl: response.url || currentUrl };
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new Error('Too many redirects');
}

// Health Check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Proxy endpoint to stream or fetch any external asset (bypassing CORS)
app.get('/api/proxy', async (req: Request, res: Response) => {
  const targetUrl = req.query.url as string;
  if (!targetUrl) {
    res.status(400).json({ error: 'Missing "url" query parameter' });
    return;
  }

  try {
    const parsed = new URL(targetUrl);
    const { response } = await safeFetch(targetUrl, {
      timeoutMs: 20000,
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': `${parsed.protocol}//${parsed.host}/`,
      },
    });

    const buffer = await readResponseBufferWithLimit(response, 25 * 1024 * 1024);
    const contentType = response.headers.get('content-type') || 'application/octet-stream';

    res.status(response.status);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(buffer.byteLength));
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; img-src * data: blob:; style-src 'unsafe-inline'"
    );
    res.setHeader('Cache-Control', 'public, max-age=3600');

    res.send(buffer);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const status =
      err instanceof SsrfBlockedError ? 403 : err instanceof PayloadTooLargeError ? 413 : 502;
    res.status(status).json({ error: `Proxy fetch failed: ${message}`, url: targetUrl });
  }
});

interface ScrapeAsset {
  url: string;
  category: 'css' | 'js' | 'image' | 'font' | 'media' | 'other';
  tag: string;
}

const NON_HTML_LINK_EXT_RE =
  /\.(png|jpe?g|gif|svg|webp|avif|ico|bmp|tiff|woff2?|ttf|otf|eot|css|js|mjs|map|json|xml|pdf|zip|tar|gz|rar|7z|mp4|webm|ogg|mp3|wav|flac|aac|exe|dmg)$/i;

function classifyUrlByExt(rawUrl: string): ScrapeAsset['category'] {
  try {
    const ext = path.extname(new URL(rawUrl).pathname).toLowerCase();
    if (['.woff', '.woff2', '.ttf', '.eot', '.otf'].includes(ext)) return 'font';
    if (['.png', '.jpg', '.jpeg', '.svg', '.gif', '.webp', '.avif', '.ico', '.bmp', '.tiff'].includes(ext)) return 'image';
    if (['.css'].includes(ext)) return 'css';
    if (['.js', '.mjs'].includes(ext)) return 'js';
    if (['.mp4', '.webm', '.ogg', '.mp3', '.wav', '.flac', '.aac'].includes(ext)) return 'media';
  } catch {}
  return 'other';
}

function parseSrcsetUrls(srcset: string): string[] {
  const urls: string[] = [];
  if (!srcset) return urls;
  // Split commas that start a new candidate (do not split inside data: URIs)
  const parts = srcset.split(/,(?=\s*(?:https?:|\/|\.\.?\/|[a-zA-Z0-9_-]|data:))/);
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const candidate = trimmed.split(/\s+/)[0];
    if (candidate && !candidate.startsWith('data:')) {
      urls.push(candidate);
    }
  }
  return urls;
}

function extractCssSnippetUrls(cssText: string): Array<{ raw: string; isImport: boolean }> {
  const results: Array<{ raw: string; isImport: boolean }> = [];
  if (!cssText) return results;
  const stripped = cssText.replace(/\/\*[\s\S]*?\*\//g, '');

  const importRe = /@import\s+(?:url\(\s*(['"]?)([^'")]+)\1\s*\)|(['"])([^'"]+)\3)/gi;
  let m: RegExpExecArray | null;
  while ((m = importRe.exec(stripped)) !== null) {
    const raw = (m[2] || m[4] || '').trim();
    if (raw && !raw.startsWith('data:') && !raw.startsWith('#') && !raw.startsWith('%23')) {
      results.push({ raw, isImport: true });
    }
  }

  const urlRe = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  while ((m = urlRe.exec(stripped)) !== null) {
    const raw = (m[2] || '').trim();
    if (raw && !raw.startsWith('data:') && !raw.startsWith('#') && !raw.startsWith('%23')) {
      results.push({ raw, isImport: false });
    }
  }

  return results;
}

// Scrape and parse page endpoint
app.post('/api/crawl-page', async (req: Request, res: Response) => {
  const { url, rootDomain, includeImages = true, includeStyles = true, includeScripts = true, includeFonts = true } = req.body;

  if (!url) {
    res.status(400).json({ error: 'Missing "url" in request body' });
    return;
  }

  try {
    const pageUrlObj = await validatePublicTargetUrl(url);
    const domainToMatch = rootDomain || pageUrlObj.hostname;

    const { response, finalUrl } = await safeFetch(url, {
      timeoutMs: 20000,
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    const finalUrlObj = new URL(finalUrl);
    const contentType = response.headers.get('content-type') || '';
    const isHtml =
      contentType.toLowerCase().includes('text/html') ||
      contentType.toLowerCase().includes('application/xhtml');

    if (!isHtml) {
      await response.body?.cancel().catch(() => {});
      res.json({
        url: finalUrl,
        isHtml: false,
        contentType,
        status: response.status,
        sizeBytes: 0,
        title: path.basename(finalUrlObj.pathname) || finalUrl,
        subpages: [],
        assets: [],
        rawHtml: '',
      });
      return;
    }

    const htmlBuffer = await readResponseBufferWithLimit(response, 15 * 1024 * 1024);
    const html = htmlBuffer.toString('utf8');
    const $ = cheerio.load(html);

    const baseHref = $('base[href]').first().attr('href');
    let effectiveBaseUrl = finalUrl;
    if (baseHref) {
      try {
        effectiveBaseUrl = new URL(baseHref, finalUrl).href;
      } catch {}
    }

    const title = $('title').first().text().trim() || finalUrlObj.hostname;

    const subpagesSet = new Set<string>();
    const assetsMap = new Map<string, ScrapeAsset>();

    const addAsset = (rawVal: string | undefined, category: ScrapeAsset['category'], tag: string) => {
      if (!rawVal) return;
      const trimmed = rawVal.trim();
      if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('#') || trimmed.startsWith('%23') || trimmed.startsWith('javascript:')) {
        return;
      }
      try {
        const resolved = new URL(trimmed, effectiveBaseUrl);
        if (!['http:', 'https:'].includes(resolved.protocol)) return;
        resolved.hash = '';
        if (!assetsMap.has(resolved.href)) {
          assetsMap.set(resolved.href, { url: resolved.href, category, tag });
        }
      } catch {}
    };

    // 1. Extract internal subpages from <a> and <area> tags
    $('a[href], area[href]').each((_, el) => {
      const href = $(el).attr('href');
      if (!href) return;
      const trimmed = href.trim();
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('javascript:') || trimmed.startsWith('mailto:') || trimmed.startsWith('tel:')) {
        return;
      }
      try {
        const resolved = new URL(trimmed, effectiveBaseUrl);
        const isSameDomain =
          resolved.hostname === domainToMatch ||
          resolved.hostname.endsWith(`.${domainToMatch}`) ||
          domainToMatch.endsWith(`.${resolved.hostname}`);

        if (isSameDomain && ['http:', 'https:'].includes(resolved.protocol)) {
          if (NON_HTML_LINK_EXT_RE.test(resolved.pathname)) {
            return;
          }
          resolved.hash = '';
          subpagesSet.add(resolved.href);
        }
      } catch {}
    });

    // 2. Extract Stylesheets (<link rel="stylesheet"> & preload styles)
    if (includeStyles) {
      $('link[rel="stylesheet"], link[as="style"]').each((_, el) => {
        addAsset($(el).attr('href'), 'css', 'link');
      });
    }

    // 3. Extract Scripts (<script src="...">, modulepreload, preload script)
    if (includeScripts) {
      $('script[src]').each((_, el) => {
        addAsset($(el).attr('src'), 'js', 'script');
      });
      $('link[rel="modulepreload"], link[rel="preload"][as="script"]').each((_, el) => {
        addAsset($(el).attr('href'), 'js', 'modulepreload');
      });
    }

    // 4. Extract Images, Picture/Source, Video Posters, Icons & SVG Sprites
    if (includeImages) {
      $('img').each((_, el) => {
        const attrs = ['src', 'data-src', 'data-lazy-src', 'data-original', 'data-url'];
        for (const attr of attrs) {
          addAsset($(el).attr(attr), 'image', 'img');
        }
        const srcsetAttrs = ['srcset', 'data-srcset', 'data-lazy-srcset'];
        for (const sAttr of srcsetAttrs) {
          const val = $(el).attr(sAttr);
          if (val) {
            for (const candidate of parseSrcsetUrls(val)) {
              addAsset(candidate, 'image', 'srcset');
            }
          }
        }
      });

      $('picture source, source').each((_, el) => {
        const srcset = $(el).attr('srcset') || $(el).attr('data-srcset');
        if (srcset) {
          for (const candidate of parseSrcsetUrls(srcset)) {
            addAsset(candidate, 'image', 'picture-source');
          }
        }
        const src = $(el).attr('src');
        if (src) {
          try {
            const resolvedSrc = new URL(src, effectiveBaseUrl).href;
            const cat = classifyUrlByExt(resolvedSrc);
            if (cat === 'image') {
              addAsset(src, 'image', 'source');
            }
          } catch {}
        }
      });

      $('video').each((_, el) => {
        addAsset($(el).attr('poster'), 'image', 'video-poster');
      });

      $('link[rel*="icon"], link[rel="apple-touch-icon"], link[rel="mask-icon"], link[rel="preload"][as="image"]').each((_, el) => {
        addAsset($(el).attr('href'), 'image', 'icon');
      });

      $('image, use').each((_, el) => {
        const rawHref = $(el).attr('href') || $(el).attr('xlink:href');
        if (rawHref && !rawHref.trim().startsWith('#')) {
          addAsset(rawHref, 'image', 'svg-ref');
        }
      });
    }

    // 5. Extract Fonts (<link as="font">)
    if (includeFonts) {
      $('link[as="font"], link[rel="preload"][as="font"]').each((_, el) => {
        addAsset($(el).attr('href'), 'font', 'font-preload');
      });
    }

    // 6. CSS Inline <style> blocks and style="..." attributes
    const handleCssText = (cssText: string, tagLabel: string) => {
      for (const { raw, isImport } of extractCssSnippetUrls(cssText)) {
        try {
          const resolved = new URL(raw, effectiveBaseUrl).href;
          let cat: ScrapeAsset['category'] = isImport ? 'css' : classifyUrlByExt(resolved);
          if (!isImport && cat === 'other') {
            // Unextensioned CSS url(...) is almost always an image (e.g. CDN image)
            cat = 'image';
          }
          if (
            (cat === 'image' && includeImages) ||
            (cat === 'font' && includeFonts) ||
            (cat === 'css' && includeStyles)
          ) {
            addAsset(resolved, cat, tagLabel);
          }
        } catch {}
      }
    };

    $('style').each((_, el) => {
      handleCssText($(el).html() || '', 'css-url');
    });

    $('[style]').each((_, el) => {
      handleCssText($(el).attr('style') || '', 'inline-style');
    });

    res.json({
      url: finalUrl,
      isHtml: true,
      contentType,
      status: response.status,
      sizeBytes: Buffer.byteLength(html, 'utf8'),
      title,
      subpages: Array.from(subpagesSet),
      assets: Array.from(assetsMap.values()),
      rawHtml: html,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const status =
      err instanceof SsrfBlockedError ? 403 : err instanceof PayloadTooLargeError ? 413 : 500;
    res.status(status).json({ error: `Failed to crawl page: ${message}`, url });
  }
});

// Fetch asset and return as base64 with metadata
app.post('/api/fetch-asset', async (req: Request, res: Response) => {
  const { url, maxAssetSizeMB } = req.body;
  if (!url) {
    res.status(400).json({ error: 'Missing "url" in body' });
    return;
  }

  const userMaxBytes =
    maxAssetSizeMB && Number(maxAssetSizeMB) > 0 ? Number(maxAssetSizeMB) * 1024 * 1024 : 0;
  const serverHardCeiling = 50 * 1024 * 1024;
  const effectiveLimitBytes =
    userMaxBytes > 0 ? Math.min(userMaxBytes, serverHardCeiling) : serverHardCeiling;

  try {
    const parsedReq = new URL(url);
    const { response, finalUrl } = await safeFetch(url, {
      timeoutMs: 15000,
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': `${parsedReq.protocol}//${parsedReq.host}/`,
      },
    });

    const contentType = response.headers.get('content-type') || 'application/octet-stream';

    let buffer: Buffer;
    try {
      buffer = await readResponseBufferWithLimit(response, effectiveLimitBytes);
    } catch (sizeErr) {
      if (sizeErr instanceof PayloadTooLargeError) {
        const reason =
          userMaxBytes > 0 && sizeErr.declaredBytes > userMaxBytes
            ? `Exceeds ${maxAssetSizeMB} MB size filter (${(sizeErr.declaredBytes / (1024 * 1024)).toFixed(1)} MB)`
            : `Exceeds 50 MB server single-asset ceiling (${(sizeErr.declaredBytes / (1024 * 1024)).toFixed(1)} MB)`;
        res.json({
          url,
          finalUrl,
          status: response.status,
          contentType,
          sizeBytes: sizeErr.declaredBytes,
          skipped: true,
          skipReason: reason,
          isText: false,
          textContent: null,
          base64: null,
        });
        return;
      }
      throw sizeErr;
    }

    const lowerMime = contentType.toLowerCase();
    const urlPath = new URL(finalUrl).pathname.toLowerCase();
    const isText =
      lowerMime.includes('text') ||
      lowerMime.includes('javascript') ||
      lowerMime.includes('ecmascript') ||
      lowerMime.includes('json') ||
      lowerMime.includes('xml') ||
      lowerMime.includes('svg') ||
      /\.(css|js|mjs|svg|json|xml|txt)$/i.test(urlPath);

    res.json({
      url,
      finalUrl,
      status: response.status,
      contentType,
      sizeBytes: buffer.byteLength,
      skipped: false,
      isText,
      textContent: isText ? buffer.toString('utf8') : null,
      base64: buffer.toString('base64'),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const status = err instanceof SsrfBlockedError ? 403 : 502;
    res.status(status).json({ error: message, url });
  }
});

// Setup Vite middleware in dev or static files in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use('/api', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'API endpoint not found' });
    });

    const distPath = path.resolve(__dirname, 'dist');
    if (!fs.existsSync(path.join(distPath, 'index.html'))) {
      console.warn(`[SiteVault] Warning: Production build not found at ${distPath}. Run "npm run build" first.`);
    }
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SiteVault] Server running at http://0.0.0.0:${PORT} (mode: ${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('[SiteVault] Failed to start server:', err);
  process.exit(1);
});
