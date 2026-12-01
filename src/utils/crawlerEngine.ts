import JSZip from 'jszip';
import {
  CrawlConfig,
  CrawledAsset,
  CrawledPage,
  CrawlStats,
  CrawlStatus,
  LogEntry,
  MetaInjectionConfig,
} from '../types/crawler';
import { extractCssDependencies, rewriteCssUrls } from './cssHelper';
import { rewriteHtmlLinks } from './htmlRewriter';
import { injectMetaTagsIntoHtml, shouldInjectOnPage } from './metaInjector';
import {
  formatBytes,
  getAssetCategory,
  getAssetRelativePath,
  getPageRelativePath,
} from './urlHelper';

export class CrawlerEngine {
  private config: CrawlConfig;
  private status: CrawlStatus = 'idle';
  private pages = new Map<string, CrawledPage>(); // url -> page
  private assets = new Map<string, CrawledAsset>(); // url -> asset
  private logs: LogEntry[] = [];
  private stats: CrawlStats = {
    pagesDiscovered: 0,
    pagesCrawled: 0,
    assetsDiscovered: 0,
    assetsDownloaded: 0,
    totalBytes: 0,
    startTime: 0,
    currentAction: 'Idle',
  };

  private cancelRequested = false;
  private pauseRequested = false;
  private metaConfig: MetaInjectionConfig | null = null;

  public onUpdate?: () => void;
  public onLog?: (log: LogEntry) => void;

  constructor(config: CrawlConfig) {
    this.config = config;
  }

  public setMetaConfig(metaConfig: MetaInjectionConfig | null): void {
    this.metaConfig = metaConfig;
    if (this.pages.size > 0) {
      this.rewriteAllLinks();
      this.onUpdate?.();
    }
  }

  public getStatus(): CrawlStatus {
    return this.status;
  }

  public getPages(): CrawledPage[] {
    return Array.from(this.pages.values());
  }

  public getAssets(): CrawledAsset[] {
    return Array.from(this.assets.values());
  }

  public getLogs(): LogEntry[] {
    return this.logs;
  }

  public getStats(): CrawlStats {
    return this.stats;
  }

  private addLog(type: LogEntry['type'], message: string, details?: string) {
    const entry: LogEntry = {
      id: Math.random().toString(36).substring(2, 9),
      timestamp: new Date().toLocaleTimeString(),
      type,
      message,
      details,
    };
    this.logs.unshift(entry);
    if (this.logs.length > 300) this.logs.pop();
    this.onLog?.(entry);
    this.onUpdate?.();
  }

  public dispose(): void {
    for (const asset of this.assets.values()) {
      if (asset.blobUrl) {
        URL.revokeObjectURL(asset.blobUrl);
        asset.blobUrl = undefined;
      }
    }
  }

  public async start(): Promise<void> {
    if (this.status === 'crawling') return;

    this.dispose();
    this.status = 'crawling';
    this.cancelRequested = false;
    this.pauseRequested = false;
    this.pages.clear();
    this.assets.clear();
    this.logs = [];

    this.stats = {
      pagesDiscovered: 1,
      pagesCrawled: 0,
      assetsDiscovered: 0,
      assetsDownloaded: 0,
      totalBytes: 0,
      startTime: Date.now(),
      currentAction: `Initializing crawl for ${this.config.rootUrl}`,
    };

    const pageLimitLabel =
      this.config.maxPages && this.config.maxPages > 0
        ? `Max pages: ${this.config.maxPages}`
        : 'Unlimited subpages';
    this.addLog(
      'info',
      `Starting deep crawl on ${this.config.rootUrl} (Max depth: ${this.config.maxDepth}, ${pageLimitLabel})`
    );

    const queue: Array<{ url: string; depth: number }> = [
      { url: this.config.rootUrl, depth: 1 },
    ];
    const queuedUrls = new Set<string>([this.config.rootUrl]);
    const visited = new Set<string>();
    const usedPagePaths = new Set<string>();

    let rootDomain = '';
    try {
      rootDomain = new URL(this.config.rootUrl).hostname;
    } catch {
      this.status = 'error';
      this.addLog('error', `Invalid target root URL: ${this.config.rootUrl}`);
      return;
    }

    try {
      while (queue.length > 0 && !this.cancelRequested) {
        if (this.pauseRequested) {
          this.status = 'paused';
          this.stats.currentAction = 'Paused by user';
          this.addLog('info', 'Crawl paused');
          this.onUpdate?.();
          await this.waitWhilePaused();
          if (this.cancelRequested) break;
          this.status = 'crawling';
        }

        if (this.config.maxPages && this.config.maxPages > 0 && this.pages.size >= this.config.maxPages) {
          this.addLog('info', `Reached configured maximum limit of ${this.config.maxPages} pages`);
          break;
        }

        const item = queue.shift();
        if (!item) break;

        const currentUrl = item.url;
        if (visited.has(currentUrl)) continue;
        visited.add(currentUrl);

        this.stats.currentAction = `Fetching [D${item.depth}] ${currentUrl}`;
        this.onUpdate?.();

        try {
          const resp = await fetch('/api/crawl-page', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url: currentUrl,
              rootDomain,
              includeImages: this.config.includeImages,
              includeStyles: this.config.includeStyles,
              includeScripts: this.config.includeScripts,
              includeFonts: this.config.includeFonts,
            }),
          });

          if (!resp.ok) {
            const errBody = await resp.json().catch(() => ({}));
            this.addLog('warn', `HTTP error ${resp.status} crawling page ${currentUrl}`, errBody.error);
            continue;
          }

          const data = await resp.json();
          if (!data.isHtml) {
            this.addLog('info', `Skipping non-HTML response at ${currentUrl}`);
            continue;
          }

          const finalUrl = data.url || currentUrl;
          // If redirect landed on an already-captured finalUrl, skip duplicate page
          if (finalUrl !== currentUrl && visited.has(finalUrl) && this.pages.has(finalUrl)) {
            continue;
          }
          visited.add(finalUrl);

          let relativePath = getPageRelativePath(finalUrl, this.config.rootUrl);
          if (usedPagePaths.has(relativePath)) {
            const extIdx = relativePath.lastIndexOf('.html');
            const stem = extIdx !== -1 ? relativePath.slice(0, extIdx) : relativePath;
            let suffix = 2;
            while (usedPagePaths.has(`${stem}_${suffix}.html`)) suffix++;
            relativePath = `${stem}_${suffix}.html`;
          }
          usedPagePaths.add(relativePath);

          const page: CrawledPage = {
            id: Math.random().toString(36).substring(2, 9),
            url: finalUrl,
            requestedUrl: currentUrl !== finalUrl ? currentUrl : undefined,
            title: data.title || 'Untitled Page',
            relativePath,
            depth: item.depth,
            status: data.status,
            sizeBytes: data.sizeBytes,
            rawHtml: data.rawHtml,
            rewrittenHtml: data.rawHtml,
            subpagesDiscovered: data.subpages || [],
            assetsLinked: (data.assets || []).map((a: { url: string }) => a.url),
          };

          this.pages.set(finalUrl, page);
          this.stats.pagesCrawled = this.pages.size;
          this.stats.totalBytes += data.sizeBytes;

          const elapsedSec = (Date.now() - this.stats.startTime) / 1000;
          this.stats.pagesPerSecond =
            elapsedSec > 0 ? parseFloat((this.stats.pagesCrawled / elapsedSec).toFixed(1)) : 0;

          this.addLog(
            'success',
            `Captured [Depth ${item.depth}] ${page.title} (${formatBytes(data.sizeBytes)})`,
            page.relativePath
          );

          // Warn cleanly if entry page looks like an empty JS-only SPA shell
          if (this.pages.size === 1) {
            const textOnly = data.rawHtml
              .replace(/<script[\s\S]*?<\/script>/gi, '')
              .replace(/<style[\s\S]*?<\/style>/gi, '')
              .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();
            if (textOnly.length < 100 && /<script\b/i.test(data.rawHtml)) {
              this.addLog(
                'warn',
                'Entry page appears client-side JS rendered (minimal static HTML). Preview and local HTTP serving ("npx serve .") are recommended for dynamic content.'
              );
            }
          }

          if (item.depth < this.config.maxDepth) {
            const maxQueuedBudget =
              this.config.maxPages && this.config.maxPages > 0
                ? Math.max(this.config.maxPages * 4, 40)
                : Number.POSITIVE_INFINITY;
            for (const sub of page.subpagesDiscovered) {
              if (this.pages.size + queue.length >= maxQueuedBudget) break;
              if (!visited.has(sub) && !queuedUrls.has(sub)) {
                queuedUrls.add(sub);
                queue.push({ url: sub, depth: item.depth + 1 });
                this.stats.pagesDiscovered++;
              }
            }
          }

          if (Array.isArray(data.assets)) {
            for (const ast of data.assets) {
              this.enqueueAsset(ast.url, ast.category || getAssetCategory(ast.url));
            }
          }

          this.onUpdate?.();
        } catch (pageErr: unknown) {
          const msg = pageErr instanceof Error ? pageErr.message : String(pageErr);
          this.addLog('error', `Failed to crawl ${currentUrl}: ${msg}`);
        }
      }

      // Step 2: Download all assets recursively (including CSS @import, fonts, and CSS url(...) sub-resources)
      if (!this.cancelRequested && this.assets.size > 0) {
        this.addLog(
          'info',
          `Downloading ${this.assets.size} linked stylesheets, scripts, images & fonts (plus CSS sub-resources)...`
        );
        await this.downloadAssets();
      }

      // Step 3: Rewrite CSS sub-resources and HTML links for 100% offline local viewing
      if (!this.cancelRequested && this.pages.size > 0) {
        this.addLog('info', 'Rewriting CSS asset references and HTML paths for offline parity...');
        this.rewriteAllLinks();
      }

      this.stats.endTime = Date.now();
      const totalElapsed = Math.max(0.1, (this.stats.endTime - this.stats.startTime) / 1000);
      this.stats.pagesPerSecond = parseFloat((this.stats.pagesCrawled / totalElapsed).toFixed(1));

      if (this.cancelRequested) {
        this.status = 'cancelled';
        this.stats.currentAction = 'Crawl cancelled by user';
        this.addLog('warn', 'Crawl process stopped by user.');
      } else {
        this.status = 'completed';
        this.stats.currentAction = `Crawl complete. ${this.pages.size} pages & ${this.stats.assetsDownloaded} assets ready.`;
        this.addLog(
          'success',
          `Crawl finished! Captured ${this.pages.size} pages and ${this.stats.assetsDownloaded} assets (${formatBytes(this.stats.totalBytes)}). Ready for offline preview and ZIP export.`
        );
      }
    } catch (err: unknown) {
      this.status = 'error';
      const msg = err instanceof Error ? err.message : String(err);
      this.addLog('error', `Fatal error during crawling: ${msg}`);
    } finally {
      this.onUpdate?.();
    }
  }

  private enqueueAsset(url: string, category: CrawledAsset['category']): CrawledAsset | null {
    if (!url || this.assets.has(url)) return null;
    const relPath = getAssetRelativePath(url, category);
    const asset: CrawledAsset = {
      id: Math.random().toString(36).substring(2, 9),
      originalUrl: url,
      relativePath: relPath,
      category,
      mimeType: '',
      sizeBytes: 0,
      status: 0,
      isText: ['css', 'js', 'html'].includes(category),
    };
    this.assets.set(url, asset);
    this.stats.assetsDiscovered = this.assets.size;
    return asset;
  }

  private async downloadAssets(): Promise<void> {
    const queue = Array.from(this.assets.values());
    const cssSubDepthMap = new Map<string, number>();
    for (const a of queue) {
      cssSubDepthMap.set(a.originalUrl, 0);
    }

    const concurrency = 5;
    let completed = 0;
    const maxTotalCssDiscovered = 400;
    let cssDiscoveredCount = 0;

    while (queue.length > 0 && !this.cancelRequested) {
      const chunk = queue.splice(0, concurrency);
      await Promise.all(
        chunk.map(async (asset) => {
          if (this.cancelRequested) return;
          try {
            this.stats.currentAction = `Downloading asset: ${asset.relativePath}`;

            const resp = await fetch('/api/fetch-asset', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                url: asset.originalUrl,
                maxAssetSizeMB: this.config.maxAssetSizeMB,
              }),
            });

            if (!resp.ok) {
              asset.status = resp.status;
              return;
            }

            const data = await resp.json();
            asset.status = data.status || 200;
            asset.finalUrl = data.finalUrl || asset.originalUrl;
            asset.mimeType = data.contentType || '';
            asset.sizeBytes = data.sizeBytes || 0;
            asset.isText = Boolean(data.isText);

            if (data.skipped) {
              asset.skipped = true;
              asset.skipReason = data.skipReason;
              this.addLog(
                'info',
                `Filtered out asset: ${asset.relativePath} (${data.skipReason || formatBytes(asset.sizeBytes)})`
              );
              return;
            }

            // Refine category & file extension using authoritative MIME type (e.g. Google Fonts /css2 -> .css)
            const refinedCat = getAssetCategory(asset.finalUrl || asset.originalUrl, asset.mimeType);
            if (
              refinedCat !== 'other' &&
              refinedCat !== 'html' &&
              (asset.category === 'other' || refinedCat !== asset.category)
            ) {
              asset.category = refinedCat;
              asset.relativePath = getAssetRelativePath(asset.originalUrl, refinedCat, asset.mimeType);
            } else if (!/\.[a-z0-9]{1,6}$/i.test(asset.relativePath) || asset.relativePath.endsWith('.bin')) {
              asset.relativePath = getAssetRelativePath(asset.originalUrl, asset.category, asset.mimeType);
            }

            asset.rawTextContent = data.textContent !== null && data.textContent !== undefined ? data.textContent : undefined;
            asset.textContent = data.textContent !== null && data.textContent !== undefined ? data.textContent : undefined;
            asset.base64Data = data.base64 !== null && data.base64 !== undefined ? data.base64 : undefined;

            if (asset.base64Data) {
              asset.blobUrl = this.createBlobUrlFromBase64(
                asset.base64Data,
                asset.mimeType || 'application/octet-stream'
              );
            } else if (asset.textContent !== undefined) {
              asset.blobUrl = URL.createObjectURL(
                new Blob([asset.textContent], { type: asset.mimeType || 'text/plain;charset=utf-8' })
              );
            }

            this.stats.totalBytes += asset.sizeBytes;
            this.stats.assetsDownloaded++;
            completed++;

            // Recursively parse downloaded CSS stylesheets for @import, @font-face fonts, and url(...) images/SVGs
            const isCss =
              asset.category === 'css' || asset.mimeType.toLowerCase().includes('text/css');
            const currentDepth = cssSubDepthMap.get(asset.originalUrl) ?? 0;

            if (isCss && asset.rawTextContent && currentDepth < 4) {
              const cssDeps = extractCssDependencies(
                asset.rawTextContent,
                asset.finalUrl || asset.originalUrl
              );
              for (const dep of cssDeps) {
                if (cssDiscoveredCount >= maxTotalCssDiscovered) break;
                const allowed =
                  (dep.category === 'css' && this.config.includeStyles) ||
                  (dep.category === 'font' && this.config.includeFonts) ||
                  (dep.category === 'image' && this.config.includeImages) ||
                  (dep.category === 'other' && this.config.includeImages);
                if (!allowed) continue;

                const added = this.enqueueAsset(dep.url, dep.category);
                if (added) {
                  cssDiscoveredCount++;
                  cssSubDepthMap.set(added.originalUrl, currentDepth + 1);
                  queue.push(added);
                }
              }
            }
          } catch {
            asset.status = 500;
          }
        })
      );
      this.onUpdate?.();
    }

    this.addLog(
      'success',
      `Downloaded ${completed} of ${this.assets.size} assets (${cssDiscoveredCount} discovered via CSS)`
    );
  }

  private createBlobUrlFromBase64(base64: string, mimeType: string): string {
    const byteCharacters = atob(base64);
    const byteArray = new Uint8Array(byteCharacters.length);
    for (let j = 0; j < byteCharacters.length; j++) {
      byteArray[j] = byteCharacters.charCodeAt(j);
    }
    return URL.createObjectURL(new Blob([byteArray], { type: mimeType }));
  }

  private rewriteAllLinks(): void {
    const pageUrlMap = new Map<string, string>();
    for (const page of this.pages.values()) {
      pageUrlMap.set(page.url, page.relativePath);
      if (page.requestedUrl) {
        pageUrlMap.set(page.requestedUrl, page.relativePath);
      }
    }

    const assetUrlMap = new Map<string, string>();
    for (const asset of this.assets.values()) {
      if (asset.skipped) continue;
      if (asset.status >= 400 || asset.status === 0) continue;
      if (asset.base64Data === undefined && asset.textContent === undefined) continue;

      assetUrlMap.set(asset.originalUrl, asset.relativePath);
      if (asset.finalUrl && asset.finalUrl !== asset.originalUrl) {
        assetUrlMap.set(asset.finalUrl, asset.relativePath);
      }
    }

    // Step 1: Rewrite all CSS stylesheets first so their internal @import, font, and image urls become local relative paths
    for (const asset of this.assets.values()) {
      const isCss =
        asset.category === 'css' || asset.mimeType.toLowerCase().includes('text/css');
      if (isCss && asset.rawTextContent !== undefined) {
        const rewrittenCss = rewriteCssUrls(
          asset.rawTextContent,
          asset.finalUrl || asset.originalUrl,
          asset.relativePath,
          assetUrlMap
        );
        asset.textContent = rewrittenCss;
        if (asset.blobUrl) {
          URL.revokeObjectURL(asset.blobUrl);
        }
        asset.blobUrl = URL.createObjectURL(
          new Blob([rewrittenCss], { type: 'text/css;charset=utf-8' })
        );
      }
    }

    // Step 2: Rewrite all HTML pages using Cheerio and full URL resolution
    let pageIndex = 0;
    for (const page of this.pages.values()) {
      let html = rewriteHtmlLinks(
        page.rawHtml,
        page.url,
        page.relativePath,
        pageUrlMap,
        assetUrlMap
      );

      if (
        this.metaConfig?.enabled &&
        shouldInjectOnPage(this.metaConfig, page.id, page.relativePath, pageIndex === 0)
      ) {
        html = injectMetaTagsIntoHtml(html, this.metaConfig);
      }

      page.rewrittenHtml = html;
      pageIndex++;
    }
  }

  public pause(): void {
    if (this.status === 'crawling') {
      this.pauseRequested = true;
    }
  }

  public resume(): void {
    if (this.status === 'paused') {
      this.pauseRequested = false;
    }
  }

  public cancel(): void {
    this.cancelRequested = true;
    this.pauseRequested = false;
  }

  private waitWhilePaused(): Promise<void> {
    return new Promise((resolve) => {
      const check = () => {
        if (!this.pauseRequested || this.cancelRequested) {
          resolve();
        } else {
          setTimeout(check, 200);
        }
      };
      check();
    });
  }

  /**
   * Export all pages and assets into a clean, working ZIP archive
   */
  public async generateZip(onZipProgress?: (percent: number) => void): Promise<Blob> {
    const zip = new JSZip();
    const bundleType = this.config.quickExportBundle || 'full';

    const writeAssetToZip = (asset: CrawledAsset) => {
      if (asset.skipped) return;
      if (asset.isText && asset.textContent !== undefined) {
        zip.file(asset.relativePath, asset.textContent);
      } else if (asset.base64Data) {
        zip.file(asset.relativePath, asset.base64Data, { base64: true });
      }
    };

    if (bundleType === 'images-only') {
      let imageCount = 0;
      const imageList: string[] = [];
      for (const asset of this.assets.values()) {
        if (asset.category === 'image' && !asset.skipped && (asset.base64Data || asset.textContent)) {
          writeAssetToZip(asset);
          imageList.push(asset.relativePath);
          imageCount++;
        }
      }

      let galleryHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Images Export - ${this.config.rootUrl}</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #09090b; color: #f4f4f5; margin: 0; padding: 24px; }
    h1 { font-size: 20px; margin-bottom: 8px; }
    p { font-size: 13px; color: #a1a1aa; margin-bottom: 24px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; }
    .card { background: #18181b; border: 1px solid #27272a; border-radius: 8px; overflow: hidden; padding: 8px; display: flex; flex-direction: column; align-items: center; justify-content: center; }
    img { max-width: 100%; max-height: 180px; object-fit: contain; }
    .name { font-size: 11px; font-family: monospace; color: #a1a1aa; margin-top: 8px; word-break: break-all; }
  </style>
</head>
<body>
  <h1>Images-Only Bundle (${imageCount} images)</h1>
  <p>Source: ${this.config.rootUrl} &middot; Crawled: ${new Date().toLocaleDateString()}</p>
  <div class="grid">
    ${imageList.map((img) => `<div class="card"><img src="${img}" alt="${img}" /><div class="name">${img}</div></div>`).join('\n    ')}
  </div>
</body>
</html>`;
      if (this.metaConfig?.enabled) {
        galleryHtml = injectMetaTagsIntoHtml(galleryHtml, this.metaConfig);
      }
      zip.file('gallery.html', galleryHtml);

      zip.file(
        'README.txt',
        `================================================================================
SiteVault Images-Only Bundle
================================================================================
Target URL:        ${this.config.rootUrl}
Export Type:       Images-Only Bundle
Total Images:      ${imageCount}
Crawled On:        ${new Date().toISOString()}

Open "gallery.html" to view all captured images in a single local gallery.
All individual image files are stored in the /assets/image/ directory.
`
      );
    } else if (bundleType === 'code-only') {
      for (const page of this.pages.values()) {
        zip.file(page.relativePath, page.rewrittenHtml || page.rawHtml);
      }

      let codeAssetCount = 0;
      for (const asset of this.assets.values()) {
        if ((asset.category === 'css' || asset.category === 'js' || asset.isText) && !asset.skipped) {
          if (asset.textContent !== undefined || asset.base64Data) {
            writeAssetToZip(asset);
            codeAssetCount++;
          }
        }
      }

      zip.file(
        'README.txt',
        `================================================================================
SiteVault Code-Only Bundle (HTML, CSS & JS)
================================================================================
Target URL:        ${this.config.rootUrl}
Export Type:       Code-Only Bundle (Excluded heavy media)
Total HTML Pages:  ${this.pages.size}
Total Code Assets: ${codeAssetCount}
Crawled On:        ${new Date().toISOString()}

HOW TO BROWSE THIS ARCHIVE OFFLINE:
1. Extract all files into a folder.
2. Open "index.html" in your browser (for sites using ES module scripts, run "npx serve ." inside the folder).
`
      );
    } else {
      for (const page of this.pages.values()) {
        zip.file(page.relativePath, page.rewrittenHtml || page.rawHtml);
      }

      for (const asset of this.assets.values()) {
        writeAssetToZip(asset);
      }

      const readme = `================================================================================
SiteVault Offline Website Archive (Full Site)
================================================================================
Target URL:        ${this.config.rootUrl}
Export Type:       Full Site Bundle (All Pages & Assets)
Crawled On:        ${new Date().toISOString()}
Total Pages:       ${this.pages.size}
Total Assets:      ${this.stats.assetsDownloaded}
Total File Size:   ${formatBytes(this.stats.totalBytes)}

HOW TO BROWSE THIS ARCHIVE OFFLINE:
--------------------------------------------------------------------------------
1. Extract all files into a folder on your computer.
2. Double-click "index.html" to open the website in any modern web browser.
3. For JavaScript-heavy sites using ES modules (<script type="module">), run a
   local static server inside the extracted folder (e.g. "npx serve ." or
   "python3 -m http.server 8080") so the browser allows module scripts cleanly.
`;
      zip.file('README.txt', readme);
    }

    return await zip.generateAsync(
      {
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      },
      (metadata) => {
        if (onZipProgress) {
          onZipProgress(Math.round(metadata.percent));
        }
      }
    );
  }
}
