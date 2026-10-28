import { AssetCategory } from '../types/crawler';

/**
 * Format bytes into readable string (e.g., "1.4 MB", "320 KB")
 */
export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

/**
 * Determine category of an asset from its URL and optional MIME type
 */
export function getAssetCategory(urlStr: string, mimeType?: string): AssetCategory {
  if (mimeType) {
    const mime = mimeType.toLowerCase();
    if (mime.includes('text/html') || mime.includes('application/xhtml')) return 'html';
    if (mime.includes('text/css')) return 'css';
    if (mime.includes('javascript') || mime.includes('ecmascript')) return 'js';
    if (mime.includes('image/')) return 'image';
    if (mime.includes('font') || mime.includes('woff') || mime.includes('truetype') || mime.includes('opentype')) return 'font';
    if (mime.includes('video/') || mime.includes('audio/')) return 'media';
  }

  try {
    const parsed = new URL(urlStr);
    const pathname = parsed.pathname.toLowerCase();
    if (pathname.endsWith('.html') || pathname.endsWith('.htm')) return 'html';
    if (pathname.endsWith('.css')) return 'css';
    if (pathname.endsWith('.js') || pathname.endsWith('.mjs')) return 'js';
    if (/\.(png|jpe?g|gif|svg|webp|avif|ico|bmp|tiff)$/i.test(pathname)) return 'image';
    if (/\.(woff|woff2|ttf|otf|eot)$/i.test(pathname)) return 'font';
    if (/\.(mp4|webm|ogg|mp3|wav|flac|aac)$/i.test(pathname)) return 'media';
  } catch {}

  return 'other';
}

/**
 * Sanitize segment to be a valid file or folder name
 */
export function sanitizePathSegment(segment: string): string {
  return segment
    .replace(/[<>:"/\\|?*#]+/g, '_')
    .replace(/\s+/g, '_')
    .substring(0, 100);
}

/**
 * Generate a consistent, safe local relative file path for a crawled page
 */
export function getPageRelativePath(pageUrl: string, rootUrl: string): string {
  try {
    const pageObj = new URL(pageUrl);
    const rootObj = new URL(rootUrl);

    let pathname = pageObj.pathname;
    if (pathname === '/' || pathname === '') {
      return 'index.html';
    }

    // Strip leading slash
    if (pathname.startsWith('/')) {
      pathname = pathname.substring(1);
    }
    // Strip trailing slash
    if (pathname.endsWith('/')) {
      pathname = pathname.substring(0, pathname.length - 1);
    }

    // Split into segments
    const segments = pathname.split('/').map(sanitizePathSegment);

    // If query parameters exist, hash or attach them
    let suffix = '';
    if (pageObj.search) {
      const cleanSearch = sanitizePathSegment(pageObj.search.replace('?', '_'));
      suffix = `_${cleanSearch.substring(0, 20)}`;
    }

    const last = segments[segments.length - 1];
    if (last.endsWith('.html') || last.endsWith('.htm')) {
      segments[segments.length - 1] = last.replace(/\.html?$/i, `${suffix}.html`);
      return segments.join('/');
    }

    // Otherwise treat as folder with index.html or slug.html
    return `${segments.join('/')}${suffix}.html`;
  } catch {
    return `page_${Math.random().toString(36).substring(2, 8)}.html`;
  }
}

/**
 * Generate a consistent, safe local relative file path for an asset
 */
export function getAssetRelativePath(assetUrl: string, category: AssetCategory): string {
  try {
    const parsed = new URL(assetUrl);
    let pathname = parsed.pathname;

    // Remove leading slash
    if (pathname.startsWith('/')) pathname = pathname.substring(1);

    const segments = pathname.split('/').filter(Boolean).map(sanitizePathSegment);
    let filename = segments.pop() || 'asset';

    // Ensure extension exists based on category if missing
    if (!filename.includes('.')) {
      switch (category) {
        case 'css': filename += '.css'; break;
        case 'js': filename += '.js'; break;
        case 'image': filename += '.png'; break;
        case 'font': filename += '.woff2'; break;
        default: filename += '.bin';
      }
    }

    // Prefix by category folder to keep ZIP clean and organized
    const folder = `assets/${category}`;
    // Add short hash of full URL to avoid collisions with same-named assets from different folders
    const hash = Math.abs(hashCode(assetUrl)).toString(36).substring(0, 6);
    const extIndex = filename.lastIndexOf('.');
    if (extIndex !== -1) {
      const base = filename.substring(0, extIndex);
      const ext = filename.substring(extIndex);
      return `${folder}/${base}_${hash}${ext}`;
    }

    return `${folder}/${filename}_${hash}`;
  } catch {
    const hash = Math.abs(hashCode(assetUrl)).toString(36).substring(0, 8);
    return `assets/${category}/asset_${hash}`;
  }
}

function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

/**
 * Calculate relative path from one file path to another
 * Example: from "blog/article.html" to "assets/css/style.css" -> "../assets/css/style.css"
 * Example: from "index.html" to "assets/css/style.css" -> "assets/css/style.css"
 */
export function getRelativePathBetween(fromFile: string, toFile: string): string {
  const fromParts = fromFile.split('/');
  fromParts.pop(); // Remove the filename itself, leaving folder parts
  const toParts = toFile.split('/');

  // Find common root
  let common = 0;
  while (common < fromParts.length && common < toParts.length && fromParts[common] === toParts[common]) {
    common++;
  }

  const upCount = fromParts.length - common;
  const upPrefix = '../'.repeat(upCount);
  const remainingTo = toParts.slice(common).join('/');

  return upPrefix + remainingTo || './';
}

/**
 * Rewrite HTML content to replace absolute or root-relative URLs with relative local paths
 */
export function rewriteHtmlLinks(
  html: string,
  pagePath: string,
  pageUrlMap: Map<string, string>, // originalUrl -> relativePath
  assetUrlMap: Map<string, string>  // originalUrl -> relativePath
): string {
  // 1. Remove base tag to ensure relative resolution works properly offline
  let rewritten = html.replace(/<base[^>]*>/gi, '<!-- base removed for offline browsing -->');

  // Helper replacer for attributes
  const replaceAttr = (fullTag: string, attr: string, rawVal: string): string => {
    if (!rawVal || rawVal.startsWith('data:') || rawVal.startsWith('javascript:') || rawVal.startsWith('#')) {
      return fullTag;
    }

    // Try matching page map first
    let localTarget: string | undefined;

    // Check exact or without trailing slash
    for (const [origUrl, targetPath] of pageUrlMap.entries()) {
      if (rawVal === origUrl || rawVal === origUrl.replace(/\/$/, '') || origUrl.endsWith(rawVal)) {
        localTarget = targetPath;
        break;
      }
    }

    if (!localTarget) {
      for (const [origUrl, targetPath] of assetUrlMap.entries()) {
        if (rawVal === origUrl || origUrl.endsWith(rawVal)) {
          localTarget = targetPath;
          break;
        }
      }
    }

    if (localTarget) {
      const rel = getRelativePathBetween(pagePath, localTarget);
      return fullTag.replace(`${attr}="${rawVal}"`, `${attr}="${rel}"`).replace(`${attr}='${rawVal}'`, `${attr}='${rel}'`);
    }

    return fullTag;
  };

  // Replace href in <a>, <link>
  rewritten = rewritten.replace(/<(a|link)\b[^>]*?\b(href)=["']([^"']+)["'][^>]*>/gi, (match, _tag, attr, val) => {
    return replaceAttr(match, attr, val);
  });

  // Replace src in <script>, <img>, <iframe>, <source>, <audio>, <video>
  rewritten = rewritten.replace(/<(script|img|iframe|source|audio|video|embed)\b[^>]*?\b(src)=["']([^"']+)["'][^>]*>/gi, (match, _tag, attr, val) => {
    return replaceAttr(match, attr, val);
  });

  // Replace poster in <video>
  rewritten = rewritten.replace(/<video\b[^>]*?\b(poster)=["']([^"']+)["'][^>]*>/gi, (match, attr, val) => {
    return replaceAttr(match, attr, val);
  });

  return rewritten;
}
