export type AssetCategory = 'html' | 'css' | 'js' | 'image' | 'font' | 'media' | 'other';

export type QuickExportBundle = 'full' | 'images-only' | 'code-only';

export interface CrawlConfig {
  rootUrl: string;
  maxDepth: number; // 1 to 5
  maxPages: number; // e.g. 5 to 100
  includeImages: boolean;
  includeStyles: boolean;
  includeScripts: boolean;
  includeFonts: boolean;
  quickExportBundle?: QuickExportBundle;
  maxAssetSizeMB?: number; // 0 or undefined = No Limit, e.g. 2, 5, 10, 25, 50
}

export interface CrawledPage {
  id: string;
  url: string;
  title: string;
  relativePath: string;
  depth: number;
  status: number;
  sizeBytes: number;
  rawHtml: string;
  rewrittenHtml: string;
  subpagesDiscovered: string[];
  assetsLinked: string[];
}

export interface CrawledAsset {
  id: string;
  originalUrl: string;
  relativePath: string;
  category: AssetCategory;
  mimeType: string;
  sizeBytes: number;
  status: number;
  isText: boolean;
  textContent?: string;
  base64Data?: string;
  blobUrl?: string;
  skipped?: boolean;
  skipReason?: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  type: 'info' | 'success' | 'warn' | 'error';
  message: string;
  details?: string;
}

export interface CrawlStats {
  pagesDiscovered: number;
  pagesCrawled: number;
  assetsDiscovered: number;
  assetsDownloaded: number;
  totalBytes: number;
  startTime: number;
  endTime?: number;
  currentAction: string;
  pagesPerSecond?: number;
}

export type CrawlStatus = 'idle' | 'crawling' | 'paused' | 'completed' | 'cancelled' | 'error';

export type StudioTab = 'preview' | 'assets' | 'code' | 'structure' | 'logs';
