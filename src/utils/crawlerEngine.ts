import JSZip from 'jszip';
import {
  CrawlConfig,
  CrawledAsset,
  CrawledPage,
  CrawlStats,
  CrawlStatus,
  LogEntry,
} from '../types/crawler';
import {
  formatBytes,
  getAssetCategory,
  getAssetRelativePath,
  getPageRelativePath,
  rewriteHtmlLinks,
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

  // Listeners
  public onUpdate?: () => void;
  public onLog?: (log: LogEntry) => void;

  constructor(config: CrawlConfig) {
    this.config = config;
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

  public async start(): Promise<void> {
    if (this.status === 'crawling') return;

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

    this.addLog('info', `Starting deep crawl on ${this.config.rootUrl} (Max depth: ${this.config.maxDepth}, Max pages: ${this.config.maxPages})`);

    const queue: Array<{ url: string; depth: number }> = [
      { url: this.config.rootUrl, depth: 1 },
    ];
    const visited = new Set<string>();

    let rootDomain = '';
    try {
      rootDomain = new URL(this.config.rootUrl).hostname;
    } catch (e) {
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

        if (this.pages.size >= this.config.maxPages) {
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

        // Crawl the page via backend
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

          const relativePath = getPageRelativePath(currentUrl, this.config.rootUrl);

          const page: CrawledPage = {
            id: Math.random().toString(36).substring(2, 9),
            url: data.url || currentUrl,
            title: data.title || 'Untitled Page',
            relativePath,
            depth: item.depth,
            status: data.status,
            sizeBytes: data.sizeBytes,
            rawHtml: data.rawHtml,
            rewrittenHtml: data.rawHtml, // will rewrite after collecting all maps
            subpagesDiscovered: data.subpages || [],
            assetsLinked: (data.assets || []).map((a: { url: string }) => a.url),
          };

          this.pages.set(currentUrl, page);
          this.stats.pagesCrawled = this.pages.size;
          this.stats.totalBytes += data.sizeBytes;

          const elapsedSec = (Date.now() - this.stats.startTime) / 1000;
          this.stats.pagesPerSecond = elapsedSec > 0 ? parseFloat((this.stats.pagesCrawled / elapsedSec).toFixed(1)) : 0;

          this.addLog('success', `Captured [Depth ${item.depth}] ${page.title} (${formatBytes(data.sizeBytes)})`, page.relativePath);

          // Queue new subpages if within max depth
          if (item.depth < this.config.maxDepth) {
            for (const sub of page.subpagesDiscovered) {
              if (!visited.has(sub) && !queue.some((q) => q.url === sub)) {
                queue.push({ url: sub, depth: item.depth + 1 });
                this.stats.pagesDiscovered++;
              }
            }
          }

          // Register discovered assets
          if (Array.isArray(data.assets)) {
            for (const ast of data.assets) {
              if (!this.assets.has(ast.url)) {
                const category = ast.category || getAssetCategory(ast.url);
                const relPath = getAssetRelativePath(ast.url, category);
                this.assets.set(ast.url, {
                  id: Math.random().toString(36).substring(2, 9),
                  originalUrl: ast.url,
                  relativePath: relPath,
                  category,
                  mimeType: '',
                  sizeBytes: 0,
                  status: 0,
                  isText: ['css', 'js', 'html'].includes(category),
                });
                this.stats.assetsDiscovered = this.assets.size;
              }
            }
          }

          this.onUpdate?.();
        } catch (pageErr: unknown) {
          const msg = pageErr instanceof Error ? pageErr.message : String(pageErr);
          this.addLog('error', `Failed to crawl ${currentUrl}: ${msg}`);
        }
      }

      // Step 2: Download all assets in batches
      if (!this.cancelRequested && this.assets.size > 0) {
        this.addLog('info', `Downloading ${this.assets.size} linked stylesheets, scripts, images & fonts...`);
        await this.downloadAssets();
      }

      // Step 3: Rewrite HTML and CSS links for 100% offline local viewing
      if (!this.cancelRequested && this.pages.size > 0) {
        this.addLog('info', 'Rewriting internal links and asset paths for offline navigation...');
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

  private async downloadAssets(): Promise<void> {
    const assetList = Array.from(this.assets.values());
    const concurrency = 4;
    let completed = 0;

    for (let i = 0; i < assetList.length; i += concurrency) {
      if (this.cancelRequested) break;

      const chunk = assetList.slice(i, i + concurrency);
      await Promise.all(
        chunk.map(async (asset) => {
          if (this.cancelRequested) return;
          try {
            this.stats.currentAction = `Downloading asset: ${asset.relativePath}`;
            this.onUpdate?.();

            const resp = await fetch('/api/fetch-asset', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                url: asset.originalUrl,
                maxAssetSizeMB: this.config.maxAssetSizeMB,
              }),
            });

            if (resp.ok) {
              const data = await resp.json();
              asset.status = data.status || 200;
              asset.mimeType = data.contentType || '';
              asset.sizeBytes = data.sizeBytes || 0;
              asset.isText = data.isText || false;

              if (data.skipped) {
                asset.skipped = true;
                asset.skipReason = data.skipReason;
                this.addLog(
                  'info',
                  `Filtered out asset exceeding ${this.config.maxAssetSizeMB} MB limit: ${asset.relativePath} (${formatBytes(asset.sizeBytes)})`
                );
                return;
              }

              asset.textContent = data.textContent || undefined;
              asset.base64Data = data.base64 || undefined;

              // Generate a client-side Blob URL for fast live preview
              if (data.base64) {
                const byteCharacters = atob(data.base64);
                const byteNumbers = new Array(byteCharacters.length);
                for (let j = 0; j < byteCharacters.length; j++) {
                  byteNumbers[j] = byteCharacters.charCodeAt(j);
                }
                const byteArray = new Uint8Array(byteNumbers);
                const blob = new Blob([byteArray], { type: asset.mimeType || 'application/octet-stream' });
                asset.blobUrl = URL.createObjectURL(blob);
              }

              this.stats.totalBytes += asset.sizeBytes;
              this.stats.assetsDownloaded++;
              completed++;
            } else {
              asset.status = resp.status;
            }
          } catch (e: unknown) {
            asset.status = 500;
          }
        })
      );
      this.onUpdate?.();
    }

    this.addLog('success', `Downloaded ${completed} of ${assetList.length} assets`);
  }

  private rewriteAllLinks(): void {
    const pageUrlMap = new Map<string, string>();
    for (const [url, page] of this.pages.entries()) {
      pageUrlMap.set(url, page.relativePath);
    }

    const assetUrlMap = new Map<string, string>();
    for (const [url, asset] of this.assets.entries()) {
      assetUrlMap.set(url, asset.relativePath);
    }

    for (const page of this.pages.values()) {
      page.rewrittenHtml = rewriteHtmlLinks(
        page.rawHtml,
        page.relativePath,
        pageUrlMap,
        assetUrlMap
      );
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

    if (bundleType === 'images-only') {
      // 1. Add all images
      let imageCount = 0;
      const imageList: string[] = [];
      for (const asset of this.assets.values()) {
        if (asset.category === 'image') {
          if (asset.base64Data) {
            zip.file(asset.relativePath, asset.base64Data, { base64: true });
            imageList.push(asset.relativePath);
            imageCount++;
          }
        }
      }

      // Add simple visual image gallery HTML
      const galleryHtml = `<!DOCTYPE html>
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
    ${imageList.map(img => `<div class="card"><img src="${img}" alt="${img}" /><div class="name">${img}</div></div>`).join('\n    ')}
  </div>
</body>
</html>`;
      zip.file('gallery.html', galleryHtml);

      zip.file('README.txt', `================================================================================
SiteVault Images-Only Bundle
================================================================================
Target URL:        ${this.config.rootUrl}
Export Type:       Images-Only Bundle
Total Images:      ${imageCount}
Crawled On:        ${new Date().toISOString()}

Open "gallery.html" to view all captured images in a single local gallery.
All individual image files are stored in the /assets/image/ directory.
`);
    } else if (bundleType === 'code-only') {
      // 1. Add all HTML pages
      for (const page of this.pages.values()) {
        zip.file(page.relativePath, page.rewrittenHtml || page.rawHtml);
      }

      // 2. Add only CSS and JS scripts
      let codeAssetCount = 0;
      for (const asset of this.assets.values()) {
        if (asset.category === 'css' || asset.category === 'js' || asset.isText) {
          if (asset.textContent) {
            zip.file(asset.relativePath, asset.textContent);
            codeAssetCount++;
          } else if (asset.base64Data) {
            zip.file(asset.relativePath, asset.base64Data, { base64: true });
            codeAssetCount++;
          }
        }
      }

      zip.file('README.txt', `================================================================================
SiteVault Code-Only Bundle (HTML, CSS & JS)
================================================================================
Target URL:        ${this.config.rootUrl}
Export Type:       Code-Only Bundle (Excluded heavy media)
Total HTML Pages:  ${this.pages.size}
Total Code Assets: ${codeAssetCount}
Crawled On:        ${new Date().toISOString()}

Double-click "index.html" to view the code and structure offline.
All stylesheets and scripts are saved in /assets/css/ and /assets/js/.
`);
    } else {
      // Full site archive
      for (const page of this.pages.values()) {
        zip.file(page.relativePath, page.rewrittenHtml || page.rawHtml);
      }

      for (const asset of this.assets.values()) {
        if (asset.base64Data) {
          zip.file(asset.relativePath, asset.base64Data, { base64: true });
        } else if (asset.textContent) {
          zip.file(asset.relativePath, asset.textContent);
        }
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
3. All internal links, stylesheets, scripts, and media have been rewritten to
   relative offline paths, meaning you can browse the site completely disconnected
   from the internet!
`;
      zip.file('README.txt', readme);
    }

    return await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    }, (metadata) => {
      if (onZipProgress) {
        onZipProgress(Math.round(metadata.percent));
      }
    });
  }
}
