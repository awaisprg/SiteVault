import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import * as cheerio from 'cheerio';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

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
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      res.status(400).json({ error: 'Invalid URL protocol. Only HTTP and HTTPS are supported.' });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    const response = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': `${parsed.protocol}//${parsed.host}/`,
      },
      redirect: 'follow',
    });

    clearTimeout(timeout);

    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    const contentLength = response.headers.get('content-length');

    res.status(response.status);
    res.setHeader('Content-Type', contentType);
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    const arrayBuffer = await response.arrayBuffer();
    res.send(Buffer.from(arrayBuffer));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(502).json({ error: `Proxy fetch failed: ${message}`, url: targetUrl });
  }
});

interface ScrapeAsset {
  url: string;
  category: 'css' | 'js' | 'image' | 'font' | 'media' | 'other';
  tag: string;
}

// Scrape and parse page endpoint
app.post('/api/crawl-page', async (req: Request, res: Response) => {
  const { url, rootDomain, includeImages = true, includeStyles = true, includeScripts = true, includeFonts = true } = req.body;

  if (!url) {
    res.status(400).json({ error: 'Missing "url" in request body' });
    return;
  }

  try {
    const pageUrlObj = new URL(url);
    const domainToMatch = rootDomain || pageUrlObj.hostname;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
    });

    clearTimeout(timeout);

    const finalUrl = response.url || url;
    const finalUrlObj = new URL(finalUrl);
    const contentType = response.headers.get('content-type') || '';
    const isHtml = contentType.toLowerCase().includes('text/html') || contentType.toLowerCase().includes('application/xhtml');

    if (!isHtml) {
      const arrayBuffer = await response.arrayBuffer();
      res.json({
        url: finalUrl,
        isHtml: false,
        contentType,
        status: response.status,
        sizeBytes: arrayBuffer.byteLength,
        title: path.basename(finalUrlObj.pathname) || finalUrl,
        subpages: [],
        assets: [],
        rawHtml: '',
      });
      return;
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    const title = $('title').first().text().trim() || finalUrlObj.hostname;

    const subpagesSet = new Set<string>();
    const assetsMap = new Map<string, ScrapeAsset>();

    // 1. Extract internal subpages from <a> tags
    $('a[href]').each((_, el) => {
      const href = $(el).attr('href');
      if (!href) return;
      if (href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return;
      }
      try {
        const resolved = new URL(href, finalUrl);
        // Same domain or subdomain match
        const isSameDomain =
          resolved.hostname === domainToMatch ||
          resolved.hostname.endsWith(`.${domainToMatch}`) ||
          domainToMatch.endsWith(`.${resolved.hostname}`);

        if (isSameDomain && ['http:', 'https:'].includes(resolved.protocol)) {
          // Strip fragment hash
          resolved.hash = '';
          const cleanUrl = resolved.href;
          subpagesSet.add(cleanUrl);
        }
      } catch {
        // Ignore invalid URL
      }
    });

    // 2. Extract Stylesheets (<link rel="stylesheet">)
    if (includeStyles) {
      $('link[rel="stylesheet"], link[as="style"]').each((_, el) => {
        const href = $(el).attr('href');
        if (!href) return;
        try {
          const resolved = new URL(href, finalUrl).href;
          assetsMap.set(resolved, { url: resolved, category: 'css', tag: 'link' });
        } catch {}
      });
    }

    // 3. Extract Scripts (<script src="...">)
    if (includeScripts) {
      $('script[src]').each((_, el) => {
        const src = $(el).attr('src');
        if (!src) return;
        try {
          const resolved = new URL(src, finalUrl).href;
          assetsMap.set(resolved, { url: resolved, category: 'js', tag: 'script' });
        } catch {}
      });
    }

    // 4. Extract Images & Favicons
    if (includeImages) {
      // <img> tags
      $('img').each((_, el) => {
        const src = $(el).attr('src') || $(el).attr('data-src') || $(el).attr('data-lazy-src');
        if (src && !src.startsWith('data:')) {
          try {
            const resolved = new URL(src, finalUrl).href;
            assetsMap.set(resolved, { url: resolved, category: 'image', tag: 'img' });
          } catch {}
        }

        // srcset
        const srcset = $(el).attr('srcset');
        if (srcset) {
          const parts = srcset.split(',');
          for (const part of parts) {
            const trimmed = part.trim().split(/\s+/)[0];
            if (trimmed && !trimmed.startsWith('data:')) {
              try {
                const resolved = new URL(trimmed, finalUrl).href;
                assetsMap.set(resolved, { url: resolved, category: 'image', tag: 'srcset' });
              } catch {}
            }
          }
        }
      });

      // Favicons & icons
      $('link[rel*="icon"], link[rel="apple-touch-icon"]').each((_, el) => {
        const href = $(el).attr('href');
        if (href && !href.startsWith('data:')) {
          try {
            const resolved = new URL(href, finalUrl).href;
            assetsMap.set(resolved, { url: resolved, category: 'image', tag: 'icon' });
          } catch {}
        }
      });

      // SVG images
      $('image').each((_, el) => {
        const href = $(el).attr('href') || $(el).attr('xlink:href');
        if (href && !href.startsWith('data:')) {
          try {
            const resolved = new URL(href, finalUrl).href;
            assetsMap.set(resolved, { url: resolved, category: 'image', tag: 'svg-image' });
          } catch {}
        }
      });
    }

    // 5. Extract Fonts (<link rel="preload" as="font">)
    if (includeFonts) {
      $('link[as="font"], link[rel="preload"][as="font"]').each((_, el) => {
        const href = $(el).attr('href');
        if (href) {
          try {
            const resolved = new URL(href, finalUrl).href;
            assetsMap.set(resolved, { url: resolved, category: 'font', tag: 'font-preload' });
          } catch {}
        }
      });
    }

    // 6. CSS Inline and url(...) extraction
    const cssUrlRegex = /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi;
    $('style').each((_, el) => {
      const styleContent = $(el).html() || '';
      let match;
      while ((match = cssUrlRegex.exec(styleContent)) !== null) {
        const raw = match[1].trim();
        if (raw && !raw.startsWith('data:') && !raw.startsWith('#')) {
          try {
            const resolved = new URL(raw, finalUrl).href;
            const ext = path.extname(new URL(resolved).pathname).toLowerCase();
            let cat: ScrapeAsset['category'] = 'other';
            if (['.woff', '.woff2', '.ttf', '.eot', '.otf'].includes(ext)) cat = 'font';
            else if (['.png', '.jpg', '.jpeg', '.svg', '.gif', '.webp', '.avif'].includes(ext)) cat = 'image';
            else if (['.css'].includes(ext)) cat = 'css';

            if ((cat === 'image' && includeImages) || (cat === 'font' && includeFonts) || (cat === 'css' && includeStyles)) {
              assetsMap.set(resolved, { url: resolved, category: cat, tag: 'css-url' });
            }
          } catch {}
        }
      }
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
    res.status(500).json({ error: `Failed to crawl page: ${message}`, url });
  }
});

// Fetch asset and return as base64 with metadata
app.post('/api/fetch-asset', async (req: Request, res: Response) => {
  const { url, maxAssetSizeMB } = req.body;
  if (!url) {
    res.status(400).json({ error: 'Missing "url" in body' });
    return;
  }

  const maxBytes = maxAssetSizeMB && Number(maxAssetSizeMB) > 0 ? Number(maxAssetSizeMB) * 1024 * 1024 : 0;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        'Accept': '*/*',
        'Referer': url,
      },
      redirect: 'follow',
    });

    clearTimeout(timeout);

    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    const contentLengthHeader = response.headers.get('content-length');

    // If Content-Length header is present and exceeds max threshold, abort reading body
    if (maxBytes > 0 && contentLengthHeader) {
      const declaredBytes = parseInt(contentLengthHeader, 10);
      if (!isNaN(declaredBytes) && declaredBytes > maxBytes) {
        res.json({
          url,
          status: response.status,
          contentType,
          sizeBytes: declaredBytes,
          skipped: true,
          skipReason: `Exceeds ${maxAssetSizeMB} MB size filter (${(declaredBytes / (1024 * 1024)).toFixed(1)} MB)`,
          isText: false,
          textContent: null,
          base64: null,
        });
        return;
      }
    }

    const buffer = Buffer.from(await response.arrayBuffer());

    // If buffer length exceeds threshold
    if (maxBytes > 0 && buffer.byteLength > maxBytes) {
      res.json({
        url,
        status: response.status,
        contentType,
        sizeBytes: buffer.byteLength,
        skipped: true,
        skipReason: `Exceeds ${maxAssetSizeMB} MB size filter (${(buffer.byteLength / (1024 * 1024)).toFixed(1)} MB)`,
        isText: false,
        textContent: null,
        base64: null,
      });
      return;
    }

    const isText =
      contentType.includes('text') ||
      contentType.includes('javascript') ||
      contentType.includes('json') ||
      contentType.includes('xml') ||
      contentType.includes('svg');

    res.json({
      url,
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
    res.status(502).json({ error: message, url });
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
    const distPath = path.resolve(__dirname, 'dist');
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
