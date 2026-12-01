export type AssetCategory = 'html' | 'css' | 'js' | 'image' | 'font' | 'media' | 'other';

export type QuickExportBundle = 'full' | 'images-only' | 'code-only';

export interface CrawlConfig {
  rootUrl: string;
  maxDepth: number; // 1 to 4
  maxPages?: number; // Optional cap; undefined/0 = unlimited up to maxDepth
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
  requestedUrl?: string;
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
  finalUrl?: string;
  relativePath: string;
  category: AssetCategory;
  mimeType: string;
  sizeBytes: number;
  status: number;
  isText: boolean;
  rawTextContent?: string;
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

export type StudioTab = 'preview' | 'assets' | 'seo' | 'code' | 'structure' | 'logs';

export interface CustomMetaTag {
  id: string;
  attrType: 'name' | 'property';
  key: string;
  value: string;
}

export type MetaInjectionScope = 'all' | 'root-only' | 'selected';
export type MetaInjectionMode = 'replace' | 'append-missing';

export interface MetaInjectionConfig {
  enabled: boolean;
  scope: MetaInjectionScope;
  selectedPageIds: string[];
  mode: MetaInjectionMode;
  seo: {
    title: string;
    description: string;
    keywords: string;
    author: string;
    robots: string;
    canonical: string;
    themeColor: string;
  };
  openGraph: {
    title: string;
    description: string;
    type: string;
    url: string;
    siteName: string;
    image: string;
    locale: string;
  };
  twitter: {
    card: string;
    title: string;
    description: string;
    image: string;
    site: string;
  };
  customTags: CustomMetaTag[];
}
