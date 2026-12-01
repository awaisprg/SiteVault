import * as cheerio from 'cheerio';
import { rewriteCssUrls } from './cssHelper';
import { getRelativePathBetween, lookupUrlInMap, parseSrcsetEntries } from './urlHelper';

const PLACEHOLDER_SRC_RE = /^(?:data:image\/(?:gif|svg\+xml)|about:blank|#?$)/i;

/**
 * Rewrite HTML content using Cheerio DOM parsing and RFC-3986 URL resolution
 * so all crawled pages, stylesheets, scripts, images, fonts, and inline styles
 * resolve accurately using local relative paths.
 */
export function rewriteHtmlLinks(
  html: string,
  pageUrl: string,
  pagePath: string,
  pageUrlMap: Map<string, string>,
  assetUrlMap: Map<string, string>
): string {
  if (!html) return html;

  const $ = cheerio.load(html);

  // Respect <base href> before removing it for offline relative resolution
  let effectiveBaseUrl = pageUrl;
  const baseHref = $('base[href]').first().attr('href');
  if (baseHref) {
    try {
      effectiveBaseUrl = new URL(baseHref.trim(), pageUrl).href;
    } catch {}
  }
  $('base').remove();

  const rewriteRef = (
    rawVal: string | undefined,
    preferPage = false
  ): { value: string; isLocal: boolean } | null => {
    if (!rawVal) return null;
    const trimmed = rawVal.trim();
    if (
      !trimmed ||
      trimmed.startsWith('data:') ||
      trimmed.startsWith('blob:') ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('%23') ||
      trimmed.startsWith('javascript:') ||
      trimmed.startsWith('mailto:') ||
      trimmed.startsWith('tel:')
    ) {
      return null;
    }

    try {
      const resolved = new URL(trimmed, effectiveBaseUrl);
      if (!['http:', 'https:'].includes(resolved.protocol)) return null;

      const hash = resolved.hash || '';
      resolved.hash = '';
      const resolvedNoHash = resolved.href;

      const primaryMap = preferPage ? pageUrlMap : assetUrlMap;
      const secondaryMap = preferPage ? assetUrlMap : pageUrlMap;

      const localTarget =
        lookupUrlInMap(resolvedNoHash, primaryMap) ||
        lookupUrlInMap(resolvedNoHash, secondaryMap);

      if (localTarget) {
        return {
          value: `${getRelativePathBetween(pagePath, localTarget)}${hash}`,
          isLocal: true,
        };
      }

      // Preserve external/uncrawled references as full absolute URLs
      return {
        value: `${resolvedNoHash}${hash}`,
        isLocal: false,
      };
    } catch {
      return null;
    }
  };

  const rewriteSrcsetValue = (rawSrcset: string | undefined): { value: string; hasLocal: boolean } | null => {
    if (!rawSrcset) return null;
    const entries = parseSrcsetEntries(rawSrcset);
    if (entries.length === 0) return null;

    let hasLocal = false;
    const rewrittenEntries = entries.map(({ url, descriptor }) => {
      const res = rewriteRef(url, false);
      const nextUrl = res ? res.value : url;
      if (res?.isLocal) hasLocal = true;
      return descriptor ? `${nextUrl} ${descriptor}` : nextUrl;
    });

    return { value: rewrittenEntries.join(', '), hasLocal };
  };

  // 1. Anchor & area navigation links
  $('a[href], area[href]').each((_, el) => {
    const res = rewriteRef($(el).attr('href'), true);
    if (res) {
      $(el).attr('href', res.value);
    }
  });

  // 2. Stylesheets, preloads, icons, manifests
  $('link[href]').each((_, el) => {
    const $el = $(el);
    const relTokens = ($el.attr('rel') || '').toLowerCase().split(/\s+/).filter(Boolean);
    // Keep canonical/alternate feed SEO links pointing to full remote URLs rather than broken root-relative paths
    if (
      relTokens.includes('canonical') ||
      (relTokens.includes('alternate') && !relTokens.includes('stylesheet') && !relTokens.includes('icon'))
    ) {
      const rawHref = $el.attr('href')?.trim();
      if (rawHref && !/^https?:|^data:|^blob:|^#/i.test(rawHref)) {
        try {
          const abs = new URL(rawHref, effectiveBaseUrl);
          if (['http:', 'https:'].includes(abs.protocol)) {
            $el.attr('href', abs.href);
          }
        } catch {}
      }
      return;
    }

    const res = rewriteRef($el.attr('href'), false);
    if (res) {
      $el.attr('href', res.value);
      if (res.isLocal) {
        $el.removeAttr('integrity');
        $el.removeAttr('crossorigin');
      }
    }
  });

  // 3. Scripts
  $('script[src]').each((_, el) => {
    const $el = $(el);
    const res = rewriteRef($el.attr('src'), false);
    if (res) {
      $el.attr('src', res.value);
      if (res.isLocal) {
        $el.removeAttr('integrity');
        $el.removeAttr('crossorigin');
      }
    }
  });

  // 4. Images & lazy-loaded image attributes
  $('img').each((_, el) => {
    const $el = $(el);
    let promotedSrc: string | null = null;

    const lazyAttrs = ['data-src', 'data-lazy-src', 'data-original', 'data-url'];
    for (const attr of lazyAttrs) {
      const res = rewriteRef($el.attr(attr), false);
      if (res) {
        $el.attr(attr, res.value);
        if (res.isLocal && !promotedSrc) {
          promotedSrc = res.value;
        }
      }
    }

    const srcAttr = $el.attr('src');
    const srcRes = rewriteRef(srcAttr, false);
    if (srcRes) {
      $el.attr('src', srcRes.value);
    }

    // Promote lazy-loaded local image if src is absent or a placeholder
    if (promotedSrc && (!srcAttr || PLACEHOLDER_SRC_RE.test(srcAttr.trim()))) {
      $el.attr('src', promotedSrc);
    }

    let promotedSrcset: string | null = null;
    for (const sAttr of ['data-srcset', 'data-lazy-srcset']) {
      const sRes = rewriteSrcsetValue($el.attr(sAttr));
      if (sRes) {
        $el.attr(sAttr, sRes.value);
        if (sRes.hasLocal && !promotedSrcset) {
          promotedSrcset = sRes.value;
        }
      }
    }

    const srcsetRes = rewriteSrcsetValue($el.attr('srcset'));
    if (srcsetRes) {
      $el.attr('srcset', srcsetRes.value);
    } else if (promotedSrcset) {
      $el.attr('srcset', promotedSrcset);
    }
  });

  // 5. <picture> / <source>, <video>, <audio>, <iframe>, <embed>, <object>
  $('source').each((_, el) => {
    const $el = $(el);
    const srcsetRes = rewriteSrcsetValue($el.attr('srcset'));
    if (srcsetRes) $el.attr('srcset', srcsetRes.value);

    const dataSrcsetRes = rewriteSrcsetValue($el.attr('data-srcset'));
    if (dataSrcsetRes) {
      $el.attr('data-srcset', dataSrcsetRes.value);
      if (!srcsetRes && dataSrcsetRes.hasLocal) {
        $el.attr('srcset', dataSrcsetRes.value);
      }
    }

    const srcRes = rewriteRef($el.attr('src'), false);
    if (srcRes) $el.attr('src', srcRes.value);
  });

  $('video').each((_, el) => {
    const $el = $(el);
    const posterRes = rewriteRef($el.attr('poster'), false);
    if (posterRes) $el.attr('poster', posterRes.value);
    const srcRes = rewriteRef($el.attr('src'), false);
    if (srcRes) $el.attr('src', srcRes.value);
  });

  $('audio[src], iframe[src], embed[src]').each((_, el) => {
    const $el = $(el);
    const isIframe = el.tagName.toLowerCase() === 'iframe';
    const srcRes = rewriteRef($el.attr('src'), isIframe);
    if (srcRes) $el.attr('src', srcRes.value);
  });

  $('object[data]').each((_, el) => {
    const res = rewriteRef($(el).attr('data'), false);
    if (res) $(el).attr('data', res.value);
  });

  // 6. SVG <image> and <use> external sprite references
  $('image, use').each((_, el) => {
    const $el = $(el);
    const hrefRes = rewriteRef($el.attr('href'), false);
    if (hrefRes) $el.attr('href', hrefRes.value);
    const xlinkRes = rewriteRef($el.attr('xlink:href'), false);
    if (xlinkRes) $el.attr('xlink:href', xlinkRes.value);
  });

  // 7. Inline <style> blocks
  $('style').each((_, el) => {
    const rawCss = $(el).html();
    if (rawCss) {
      $(el).html(rewriteCssUrls(rawCss, effectiveBaseUrl, pagePath, assetUrlMap));
    }
  });

  // 8. Inline style="..." attributes
  $('[style]').each((_, el) => {
    const rawStyle = $(el).attr('style');
    if (rawStyle && /url\s*\(/i.test(rawStyle)) {
      $(el).attr('style', rewriteCssUrls(rawStyle, effectiveBaseUrl, pagePath, assetUrlMap));
    }
  });

  return $.html();
}
