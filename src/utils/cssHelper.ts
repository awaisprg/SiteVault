import { AssetCategory } from '../types/crawler';
import { getAssetCategory, getRelativePathBetween, lookupUrlInMap } from './urlHelper';

export interface CssDependency {
  url: string;
  category: AssetCategory;
}

/**
 * Extract all external @import stylesheets, fonts, images, and SVG URLs from CSS text
 */
export function extractCssDependencies(cssText: string, cssBaseUrl: string): CssDependency[] {
  if (!cssText) return [];

  const deps = new Map<string, CssDependency>();
  // Strip comments while preserving structure
  const stripped = cssText.replace(/\/\*[\s\S]*?\*\//g, ' ');

  // Track character ranges belonging to @font-face blocks to accurately classify extensionless CDN font URLs
  const fontFaceRanges: Array<[number, number]> = [];
  const fontFaceRe = /@font-face\s*\{[^}]*\}/gi;
  let ffMatch: RegExpExecArray | null;
  while ((ffMatch = fontFaceRe.exec(stripped)) !== null) {
    fontFaceRanges.push([ffMatch.index, ffMatch.index + ffMatch[0].length]);
  }

  const isInsideFontFace = (index: number) =>
    fontFaceRanges.some(([start, end]) => index >= start && index <= end);

  const registerDep = (rawRef: string, forcedCategory?: AssetCategory, insideFontFace = false) => {
    const trimmed = rawRef.trim();
    if (
      !trimmed ||
      trimmed.startsWith('data:') ||
      trimmed.startsWith('blob:') ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('%23') ||
      trimmed.startsWith('javascript:')
    ) {
      return;
    }
    try {
      const resolved = new URL(trimmed, cssBaseUrl);
      if (!['http:', 'https:'].includes(resolved.protocol)) return;
      resolved.hash = '';

      let category: AssetCategory = forcedCategory || getAssetCategory(resolved.href);
      if (!forcedCategory && category === 'other') {
        category = insideFontFace ? 'font' : 'image';
      }

      if (!deps.has(resolved.href)) {
        deps.set(resolved.href, { url: resolved.href, category });
      }
    } catch {}
  };

  // 1. @import url(...) and @import "..."
  const importRe = /@import\s+(?:url\(\s*(['"]?)([^'")]+)\1\s*\)|(['"])([^'"]+)\3)/gi;
  let m: RegExpExecArray | null;
  while ((m = importRe.exec(stripped)) !== null) {
    const rawRef = m[2] || m[4] || '';
    registerDep(rawRef, 'css', false);
  }

  // 2. url(...)
  const urlRe = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  while ((m = urlRe.exec(stripped)) !== null) {
    const rawRef = m[2] || '';
    registerDep(rawRef, undefined, isInsideFontFace(m.index));
  }

  return Array.from(deps.values());
}

/**
 * Rewrite @import and url(...) inside CSS text to local relative paths for offline/ZIP viewing
 */
export function rewriteCssUrls(
  cssText: string,
  cssBaseUrl: string,
  cssRelativePath: string,
  assetUrlMap: Map<string, string>
): string {
  if (!cssText) return cssText;

  // Remove sourceMappingURL comments so offline DevTools stays free of 404 map warnings
  let rewritten = cssText.replace(/\/\*[#@]\s*sourceMappingURL=[\s\S]*?\*\//gi, '');

  const resolveCssRef = (rawRef: string): string => {
    const trimmed = rawRef.trim();
    if (
      !trimmed ||
      trimmed.startsWith('data:') ||
      trimmed.startsWith('blob:') ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('%23') ||
      trimmed.startsWith('javascript:')
    ) {
      return trimmed;
    }

    try {
      const resolved = new URL(trimmed, cssBaseUrl);
      if (!['http:', 'https:'].includes(resolved.protocol)) return trimmed;

      const hash = resolved.hash || '';
      resolved.hash = '';

      const localTarget = lookupUrlInMap(resolved.href, assetUrlMap);
      if (localTarget) {
        return `${getRelativePathBetween(cssRelativePath, localTarget)}${hash}`;
      }

      // If not downloaded locally, turn relative URLs into absolute URLs so they do not point to dead local paths
      return `${resolved.href}${hash}`;
    } catch {
      return trimmed;
    }
  };

  // Rewrite @import "..." / '...' (not wrapped in url(...))
  rewritten = rewritten.replace(
    /@import\s+(?!url\()(['"])([^'"]+)\1/gi,
    (_full, quote: string, rawRef: string) => {
      const nextRef = resolveCssRef(rawRef);
      return `@import ${quote}${nextRef}${quote}`;
    }
  );

  // Rewrite url(...)
  rewritten = rewritten.replace(
    /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,
    (_full, quote: string, rawRef: string) => {
      const nextRef = resolveCssRef(rawRef);
      const q = nextRef === rawRef.trim() ? quote : quote || '"';
      return `url(${q}${nextRef}${q})`;
    }
  );

  return rewritten;
}
