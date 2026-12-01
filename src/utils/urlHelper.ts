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
 * Sanitize segment to be a valid file or folder name without %XX encoding mismatches
 */
export function sanitizePathSegment(segment: string): string {
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {}
  const cleaned = decoded
    .replace(/[<>:"/\\|?*#%]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .substring(0, 100);
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return '_';
  }
  return cleaned;
}

const KNOWN_ASSET_EXT_RE =
  /\.(css|js|mjs|json|xml|txt|png|jpe?g|gif|svg|webp|avif|ico|bmp|tiff|woff2?|ttf|otf|eot|mp4|webm|ogg|mp3|wav|flac|aac|pdf|webmanifest)$/i;

/**
 * Generate a consistent, safe local relative file path for a crawled page
 */
export function getPageRelativePath(pageUrl: string, rootUrl: string): string {
  try {
    const pageObj = new URL(pageUrl);
    const rootObj = new URL(rootUrl);

    const isSubdomain =
      pageObj.hostname.toLowerCase() !== rootObj.hostname.toLowerCase() &&
      pageObj.hostname.toLowerCase() !== `www.${rootObj.hostname.toLowerCase()}` &&
      `www.${pageObj.hostname.toLowerCase()}` !== rootObj.hostname.toLowerCase();

    const domainPrefix = isSubdomain ? `_domains/${sanitizePathSegment(pageObj.hostname)}/` : '';

    let pathname = pageObj.pathname;
    if (pathname === '/' || pathname === '') {
      let suffix = '';
      if (pageObj.search) {
        const cleanSearch = sanitizePathSegment(pageObj.search.replace('?', '_'));
        suffix = `_${cleanSearch.substring(0, 20)}`;
      }
      return `${domainPrefix}index${suffix}.html`;
    }

    if (pathname.startsWith('/')) {
      pathname = pathname.substring(1);
    }
    if (pathname.endsWith('/')) {
      pathname = pathname.substring(0, pathname.length - 1);
    }

    const segments = pathname.split('/').filter(Boolean).map(sanitizePathSegment);
    if (segments.length === 0) {
      return `${domainPrefix}index.html`;
    }

    let suffix = '';
    if (pageObj.search) {
      const cleanSearch = sanitizePathSegment(pageObj.search.replace('?', '_'));
      suffix = `_${cleanSearch.substring(0, 20)}`;
    }

    const last = segments[segments.length - 1];
    if (last.endsWith('.html') || last.endsWith('.htm')) {
      segments[segments.length - 1] = last.replace(/\.html?$/i, `${suffix}.html`);
      return `${domainPrefix}${segments.join('/')}`;
    }

    return `${domainPrefix}${segments.join('/')}${suffix}.html`;
  } catch {
    return `page_${Math.random().toString(36).substring(2, 8)}.html`;
  }
}

function inferExtensionFromMime(category: AssetCategory, mimeType?: string): string {
  const mime = (mimeType || '').toLowerCase();
  if (mime.includes('text/css')) return '.css';
  if (mime.includes('javascript') || mime.includes('ecmascript')) return '.js';
  if (mime.includes('image/svg+xml')) return '.svg';
  if (mime.includes('image/png')) return '.png';
  if (mime.includes('image/jpeg')) return '.jpg';
  if (mime.includes('image/webp')) return '.webp';
  if (mime.includes('image/avif')) return '.avif';
  if (mime.includes('image/gif')) return '.gif';
  if (mime.includes('image/x-icon') || mime.includes('image/vnd.microsoft.icon')) return '.ico';
  if (mime.includes('font/woff2') || mime.includes('woff2')) return '.woff2';
  if (mime.includes('font/woff') || mime.includes('woff')) return '.woff';
  if (mime.includes('font/ttf') || mime.includes('truetype')) return '.ttf';
  if (mime.includes('font/otf') || mime.includes('opentype')) return '.otf';
  if (mime.includes('application/json') || mime.includes('manifest+json')) return '.json';

  switch (category) {
    case 'css': return '.css';
    case 'js': return '.js';
    case 'image': return '.png';
    case 'font': return '.woff2';
    case 'media': return '.mp4';
    default: return '.bin';
  }
}

/**
 * Generate a consistent, safe local relative file path for an asset
 */
export function getAssetRelativePath(assetUrl: string, category: AssetCategory, mimeType?: string): string {
  try {
    const parsed = new URL(assetUrl);
    let pathname = parsed.pathname;

    if (pathname.startsWith('/')) pathname = pathname.substring(1);

    const segments = pathname.split('/').filter(Boolean).map(sanitizePathSegment);
    let filename = segments.pop() || 'asset';

    const hasKnownExt = KNOWN_ASSET_EXT_RE.test(filename);
    if (!hasKnownExt) {
      filename += inferExtensionFromMime(category, mimeType);
    } else if (category === 'css' && !filename.toLowerCase().endsWith('.css')) {
      filename += '.css';
    } else if (category === 'js' && !/\.(js|mjs)$/i.test(filename)) {
      filename += '.js';
    }

    const folder = `assets/${category}`;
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
    return `assets/${category}/asset_${hash}${inferExtensionFromMime(category, mimeType)}`;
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
 * Example: from "assets/css/style.css" to "assets/font/inter.woff2" -> "../font/inter.woff2"
 */
export function getRelativePathBetween(fromFile: string, toFile: string): string {
  const fromParts = fromFile.split('/').filter(Boolean);
  fromParts.pop(); // Remove filename itself, leaving directory parts
  const toParts = toFile.split('/').filter(Boolean);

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
 * Resolve a local relative reference (e.g. "../font/inter.woff2") against a file path (e.g. "assets/css/style.css")
 * Returns normalized POSIX archive path like "assets/font/inter.woff2"
 */
export function resolveArchivePath(fromFile: string, relativeRef: string): string {
  const cleanRef = relativeRef.split('#')[0].split('?')[0].trim();
  const baseParts = fromFile.split('/').filter(Boolean);
  baseParts.pop();

  const refParts = cleanRef.split('/');
  for (const part of refParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (baseParts.length > 0) baseParts.pop();
    } else {
      baseParts.push(part);
    }
  }
  return baseParts.join('/');
}

/**
 * Look up a resolved URL (without hash) in a URL -> local path map safely
 * Handles exact matches, optional trailing slash differences, and http/https equivalence
 */
export function lookupUrlInMap(rawResolvedUrl: string, urlMap: Map<string, string>): string | undefined {
  let targetNoHash = rawResolvedUrl;
  try {
    const u = new URL(rawResolvedUrl);
    u.hash = '';
    targetNoHash = u.href;
  } catch {
    targetNoHash = rawResolvedUrl.split('#')[0];
  }

  const direct = urlMap.get(targetNoHash);
  if (direct) return direct;

  // Try trailing slash variation on path (only when no query string or matching path)
  try {
    const u = new URL(targetNoHash);
    if (u.pathname.length > 1) {
      const toggledPath = u.pathname.endsWith('/') ? u.pathname.slice(0, -1) : `${u.pathname}/`;
      const alt = new URL(u.href);
      alt.pathname = toggledPath;
      const altHit = urlMap.get(alt.href);
      if (altHit) return altHit;
    }

    // Try http/https swap
    const protoSwap = new URL(targetNoHash);
    protoSwap.protocol = protoSwap.protocol === 'https:' ? 'http:' : 'https:';
    const protoHit = urlMap.get(protoSwap.href);
    if (protoHit) return protoHit;
  } catch {}

  return undefined;
}

/**
 * Parse a srcset string into individual { url, descriptor } items safely
 */
export function parseSrcsetEntries(srcset: string): Array<{ url: string; descriptor: string }> {
  const entries: Array<{ url: string; descriptor: string }> = [];
  if (!srcset) return entries;

  const parts = srcset.split(/,(?=\s*(?:https?:|\/|\.\.?\/|[a-zA-Z0-9_-]|data:))/);
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^(\S+)([\s\S]*)$/);
    if (match) {
      entries.push({
        url: match[1],
        descriptor: match[2] ? match[2].trim() : '',
      });
    }
  }
  return entries;
}
