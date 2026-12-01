import * as cheerio from 'cheerio';
import { CrawledAsset, CrawledPage } from '../types/crawler';
import { parseSrcsetEntries, resolveArchivePath } from './urlHelper';

export interface PreviewBuildResult {
  html: string;
  createdBlobUrls: string[];
  stats: {
    resolvedAssets: number;
    missingLocalAssets: number;
  };
}

export function isHydrationHeavyHtml(html: string): boolean {
  if (!html) return false;
  return (
    /__NEXT_DATA__|__NUXT__|vitepress|data-reactroot|type=["']module["']/i.test(html) ||
    /\/_next\/static\/|\/assets\/index-[a-zA-Z0-9_-]+\.js/i.test(html)
  );
}

function isNonRelativeScheme(ref: string): boolean {
  const trimmed = ref.trim().toLowerCase();
  return (
    !trimmed ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('%23') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('javascript:')
  );
}

/**
 * Materializes a crawled page's ZIP-ready rewrittenHtml into a self-contained
 * Preview HTML document where every local relative asset (CSS, @import, fonts,
 * background images, <img>, srcset, SVG, scripts) resolves to live same-origin blob: URLs.
 */
export function buildPreviewDocument(
  page: CrawledPage,
  assets: CrawledAsset[],
  options: { executeScripts: boolean }
): PreviewBuildResult {
  const createdBlobUrls: string[] = [];
  const assetByPath = new Map<string, CrawledAsset>();
  for (const asset of assets) {
    if (!asset.skipped && asset.status > 0 && asset.status < 400) {
      assetByPath.set(asset.relativePath, asset);
    }
  }

  const rawBlobCache = new Map<string, string>();
  const getBaseBlobUrl = (asset: CrawledAsset): string | null => {
    const cached = rawBlobCache.get(asset.relativePath);
    if (cached) return cached;
    if (asset.blobUrl) {
      rawBlobCache.set(asset.relativePath, asset.blobUrl);
      return asset.blobUrl;
    }
    if (asset.textContent !== undefined) {
      const url = URL.createObjectURL(
        new Blob([asset.textContent], { type: asset.mimeType || 'text/plain;charset=utf-8' })
      );
      createdBlobUrls.push(url);
      rawBlobCache.set(asset.relativePath, url);
      return url;
    }
    if (asset.base64Data) {
      const byteChars = atob(asset.base64Data);
      const bytes = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        bytes[i] = byteChars.charCodeAt(i);
      }
      const url = URL.createObjectURL(
        new Blob([bytes], { type: asset.mimeType || 'application/octet-stream' })
      );
      createdBlobUrls.push(url);
      rawBlobCache.set(asset.relativePath, url);
      return url;
    }
    return null;
  };

  const materializedCssBlobCache = new Map<string, string>();
  let resolvedAssets = 0;
  let missingLocalAssets = 0;

  const resolveLocalCssText = (
    cssText: string,
    fromArchiveFile: string,
    visiting: Set<string>
  ): string => {
    if (!cssText) return cssText;

    const mapRef = (rawRef: string): string => {
      const trimmed = rawRef.trim();
      if (isNonRelativeScheme(trimmed)) return trimmed;

      const hashIdx = trimmed.indexOf('#');
      const pathOnly = hashIdx !== -1 ? trimmed.slice(0, hashIdx) : trimmed;
      const hash = hashIdx !== -1 ? trimmed.slice(hashIdx) : '';

      const targetArchivePath = resolveArchivePath(fromArchiveFile, pathOnly);
      const targetAsset = assetByPath.get(targetArchivePath);
      if (!targetAsset) {
        missingLocalAssets++;
        return trimmed;
      }

      const isCssTarget =
        targetAsset.category === 'css' ||
        targetAsset.mimeType.toLowerCase().includes('text/css');

      if (isCssTarget) {
        const cssBlob = materializeCssAssetBlob(targetAsset, visiting);
        if (cssBlob) {
          resolvedAssets++;
          return `${cssBlob}${hash}`;
        }
      }

      const blobUrl = getBaseBlobUrl(targetAsset);
      if (blobUrl) {
        resolvedAssets++;
        return `${blobUrl}${hash}`;
      }
      return trimmed;
    };

    let out = cssText.replace(
      /@import\s+(?!url\()(['"])([^'"]+)\1/gi,
      (_full, quote: string, rawRef: string) => `@import ${quote}${mapRef(rawRef)}${quote}`
    );

    out = out.replace(
      /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,
      (_full, quote: string, rawRef: string) => {
        const nextRef = mapRef(rawRef);
        const q = nextRef === rawRef.trim() ? quote : quote || '"';
        return `url(${q}${nextRef}${q})`;
      }
    );

    return out;
  };

  const materializeCssAssetBlob = (
    cssAsset: CrawledAsset,
    visiting: Set<string>
  ): string | null => {
    const existing = materializedCssBlobCache.get(cssAsset.relativePath);
    if (existing) return existing;
    if (visiting.has(cssAsset.relativePath)) {
      return getBaseBlobUrl(cssAsset);
    }

    visiting.add(cssAsset.relativePath);
    const sourceCss = cssAsset.textContent ?? cssAsset.rawTextContent ?? '';
    const previewCss = resolveLocalCssText(sourceCss, cssAsset.relativePath, visiting);
    visiting.delete(cssAsset.relativePath);

    const blobUrl = URL.createObjectURL(
      new Blob([previewCss], { type: 'text/css;charset=utf-8' })
    );
    createdBlobUrls.push(blobUrl);
    materializedCssBlobCache.set(cssAsset.relativePath, blobUrl);
    return blobUrl;
  };

  const sourceHtml = page.rewrittenHtml || page.rawHtml;
  const $ = cheerio.load(sourceHtml);

  const mapHtmlAssetRef = (rawVal: string | undefined): string | null => {
    if (!rawVal || isNonRelativeScheme(rawVal)) return null;
    const trimmed = rawVal.trim();
    const hashIdx = trimmed.indexOf('#');
    const pathOnly = hashIdx !== -1 ? trimmed.slice(0, hashIdx) : trimmed;
    const hash = hashIdx !== -1 ? trimmed.slice(hashIdx) : '';

    const archivePath = resolveArchivePath(page.relativePath, pathOnly);
    const asset = assetByPath.get(archivePath);
    if (!asset) {
      return null;
    }

    const isCss =
      asset.category === 'css' || asset.mimeType.toLowerCase().includes('text/css');
    const blobUrl = isCss
      ? materializeCssAssetBlob(asset, new Set())
      : getBaseBlobUrl(asset);

    if (!blobUrl) return null;
    resolvedAssets++;
    return `${blobUrl}${hash}`;
  };

  const mapSrcset = (rawSrcset: string | undefined): string | null => {
    if (!rawSrcset) return null;
    const entries = parseSrcsetEntries(rawSrcset);
    if (entries.length === 0) return null;
    const next = entries.map(({ url, descriptor }) => {
      const mapped = mapHtmlAssetRef(url);
      const finalUrl = mapped || url;
      return descriptor ? `${finalUrl} ${descriptor}` : finalUrl;
    });
    return next.join(', ');
  };

  // Map stylesheets, icons, preloads
  $('link[href]').each((_, el) => {
    const $el = $(el);
    const relTokens = ($el.attr('rel') || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (
      relTokens.includes('canonical') ||
      (relTokens.includes('alternate') && !relTokens.includes('stylesheet') && !relTokens.includes('icon'))
    ) {
      const rawHref = $el.attr('href')?.trim();
      if (rawHref && !/^https?:|^data:|^blob:|^#/i.test(rawHref) && /^https?:/i.test(page.url)) {
        try {
          $el.attr('href', new URL(rawHref, page.url).href);
        } catch {}
      }
      return;
    }
    const mapped = mapHtmlAssetRef($el.attr('href'));
    if (mapped) {
      $el.attr('href', mapped);
      $el.removeAttr('integrity');
      $el.removeAttr('crossorigin');
    }
  });

  // Map images & lazy attrs
  $('img').each((_, el) => {
    const $el = $(el);
    for (const attr of ['src', 'data-src', 'data-lazy-src', 'data-original', 'data-url']) {
      const mapped = mapHtmlAssetRef($el.attr(attr));
      if (mapped) $el.attr(attr, mapped);
    }
    for (const sAttr of ['srcset', 'data-srcset', 'data-lazy-srcset']) {
      const mapped = mapSrcset($el.attr(sAttr));
      if (mapped) $el.attr(sAttr, mapped);
    }
  });

  $('source').each((_, el) => {
    const $el = $(el);
    const mappedSrcset = mapSrcset($el.attr('srcset'));
    if (mappedSrcset) $el.attr('srcset', mappedSrcset);
    const mappedSrc = mapHtmlAssetRef($el.attr('src'));
    if (mappedSrc) $el.attr('src', mappedSrc);
  });

  $('video').each((_, el) => {
    const $el = $(el);
    const mappedPoster = mapHtmlAssetRef($el.attr('poster'));
    if (mappedPoster) $el.attr('poster', mappedPoster);
    const mappedSrc = mapHtmlAssetRef($el.attr('src'));
    if (mappedSrc) $el.attr('src', mappedSrc);
  });

  $('audio[src], embed[src]').each((_, el) => {
    const mapped = mapHtmlAssetRef($(el).attr('src'));
    if (mapped) $(el).attr('src', mapped);
  });

  $('object[data]').each((_, el) => {
    const mapped = mapHtmlAssetRef($(el).attr('data'));
    if (mapped) $(el).attr('data', mapped);
  });

  $('image, use').each((_, el) => {
    const $el = $(el);
    const hrefMapped = mapHtmlAssetRef($el.attr('href'));
    if (hrefMapped) $el.attr('href', hrefMapped);
    const xlinkMapped = mapHtmlAssetRef($el.attr('xlink:href'));
    if (xlinkMapped) $el.attr('xlink:href', xlinkMapped);
  });

  // Map <style> tags and inline style="..."
  $('style').each((_, el) => {
    const raw = $(el).html();
    if (raw) {
      $(el).html(resolveLocalCssText(raw, page.relativePath, new Set()));
    }
  });

  $('[style]').each((_, el) => {
    const raw = $(el).attr('style');
    if (raw && /url\s*\(/i.test(raw)) {
      $(el).attr('style', resolveLocalCssText(raw, page.relativePath, new Set()));
    }
  });

  // Handle scripts in Preview
  if (!options.executeScripts) {
    $('script').remove();
  } else {
    $('script[src]').each((_, el) => {
      const $el = $(el);
      const mapped = mapHtmlAssetRef($el.attr('src'));
      if (mapped) {
        $el.attr('src', mapped);
        $el.removeAttr('integrity');
        $el.removeAttr('crossorigin');
      }
    });
  }

  // Inject Preview-only internal link navigation interceptor when scripts are enabled
  // (When executeScripts is false, PreviewPanel attaches the click handler via iframe onLoad so allow-scripts stays off)
  if (options.executeScripts) {
    const navScript = `<script data-sitevault-preview-nav="true">
(function () {
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('a[href], area[href]') : null;
    if (!el) return;
    var href = el.getAttribute('href');
    if (!href || href.charAt(0) === '#' || /^mailto:|^tel:|^javascript:/i.test(href)) return;
    if (/^https?:\\/\\//i.test(href)) {
      e.preventDefault();
      var ext = document.createElement('a');
      ext.href = href;
      ext.target = '_blank';
      ext.rel = 'noopener noreferrer';
      document.body.appendChild(ext);
      ext.click();
      document.body.removeChild(ext);
      return;
    }
    e.preventDefault();
    window.parent.postMessage({ type: 'sitevault:preview-navigate', href: href }, '*');
  }, true);
})();
</script>`;

    if ($('body').length > 0) {
      $('body').append(navScript);
    } else {
      $.root().append(navScript);
    }
  }

  return {
    html: $.html(),
    createdBlobUrls,
    stats: {
      resolvedAssets,
      missingLocalAssets,
    },
  };
}
