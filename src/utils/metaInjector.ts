import { MetaInjectionConfig } from '../types/crawler';

const INJECT_START_MARKER = '<!-- SiteVault Meta & SEO Tags -->';
const INJECT_END_MARKER = '<!-- /SiteVault Meta & SEO Tags -->';

export function createDefaultMetaConfig(): MetaInjectionConfig {
  return {
    enabled: false,
    scope: 'all',
    selectedPageIds: [],
    mode: 'replace',
    seo: {
      title: '',
      description: '',
      keywords: '',
      author: '',
      robots: '',
      canonical: '',
      themeColor: '',
    },
    openGraph: {
      title: '',
      description: '',
      type: 'website',
      url: '',
      siteName: '',
      image: '',
      locale: '',
    },
    twitter: {
      card: 'summary_large_image',
      title: '',
      description: '',
      image: '',
      site: '',
    },
    customTags: [],
  };
}

export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface TagDescriptor {
  kind: 'meta-name' | 'meta-property' | 'link-canonical';
  key: string;
  value: string;
}

export function collectMetaTagDescriptors(config: MetaInjectionConfig): TagDescriptor[] {
  const tags: TagDescriptor[] = [];

  const pushMeta = (kind: 'meta-name' | 'meta-property', key: string, rawVal: string) => {
    const value = rawVal.trim();
    if (value) {
      tags.push({ kind, key, value });
    }
  };

  // SEO Core
  pushMeta('meta-name', 'description', config.seo.description);
  pushMeta('meta-name', 'keywords', config.seo.keywords);
  pushMeta('meta-name', 'author', config.seo.author);
  pushMeta('meta-name', 'robots', config.seo.robots);
  pushMeta('meta-name', 'theme-color', config.seo.themeColor);
  if (config.seo.canonical.trim()) {
    tags.push({ kind: 'link-canonical', key: 'canonical', value: config.seo.canonical.trim() });
  }

  // Open Graph (only emit og:type if at least one OG field is filled or user explicitly set a non-empty value when OG has data)
  const hasAnyOgContent = Boolean(
    config.openGraph.title.trim() ||
      config.openGraph.description.trim() ||
      config.openGraph.url.trim() ||
      config.openGraph.siteName.trim() ||
      config.openGraph.image.trim() ||
      config.openGraph.locale.trim()
  );

  pushMeta('meta-property', 'og:title', config.openGraph.title);
  pushMeta('meta-property', 'og:description', config.openGraph.description);
  if (hasAnyOgContent && config.openGraph.type.trim()) {
    pushMeta('meta-property', 'og:type', config.openGraph.type);
  }
  pushMeta('meta-property', 'og:url', config.openGraph.url);
  pushMeta('meta-property', 'og:site_name', config.openGraph.siteName);
  pushMeta('meta-property', 'og:image', config.openGraph.image);
  pushMeta('meta-property', 'og:locale', config.openGraph.locale);

  // Twitter / X Card
  const hasAnyTwitterContent = Boolean(
    config.twitter.title.trim() ||
      config.twitter.description.trim() ||
      config.twitter.image.trim() ||
      config.twitter.site.trim()
  );
  if (hasAnyTwitterContent && config.twitter.card.trim()) {
    pushMeta('meta-name', 'twitter:card', config.twitter.card);
  }
  pushMeta('meta-name', 'twitter:title', config.twitter.title);
  pushMeta('meta-name', 'twitter:description', config.twitter.description);
  pushMeta('meta-name', 'twitter:image', config.twitter.image);
  pushMeta('meta-name', 'twitter:site', config.twitter.site);

  // Custom dynamic tags
  for (const custom of config.customTags) {
    const key = custom.key.trim();
    const val = custom.value.trim();
    if (!key || !val) continue;
    tags.push({
      kind: custom.attrType === 'property' ? 'meta-property' : 'meta-name',
      key,
      value: val,
    });
  }

  return tags;
}

export function countConfiguredTags(config: MetaInjectionConfig): {
  seoCount: number;
  ogCount: number;
  twitterCount: number;
  customCount: number;
  totalCount: number;
} {
  let seoCount = 0;
  if (config.seo.title.trim()) seoCount++;
  if (config.seo.description.trim()) seoCount++;
  if (config.seo.keywords.trim()) seoCount++;
  if (config.seo.author.trim()) seoCount++;
  if (config.seo.robots.trim()) seoCount++;
  if (config.seo.canonical.trim()) seoCount++;
  if (config.seo.themeColor.trim()) seoCount++;

  let ogCount = 0;
  if (config.openGraph.title.trim()) ogCount++;
  if (config.openGraph.description.trim()) ogCount++;
  if (config.openGraph.url.trim()) ogCount++;
  if (config.openGraph.siteName.trim()) ogCount++;
  if (config.openGraph.image.trim()) ogCount++;
  if (config.openGraph.locale.trim()) ogCount++;
  if (ogCount > 0 && config.openGraph.type.trim()) ogCount++;

  let twitterCount = 0;
  if (config.twitter.title.trim()) twitterCount++;
  if (config.twitter.description.trim()) twitterCount++;
  if (config.twitter.image.trim()) twitterCount++;
  if (config.twitter.site.trim()) twitterCount++;
  if (twitterCount > 0 && config.twitter.card.trim()) twitterCount++;

  const customCount = config.customTags.filter((t) => t.key.trim() && t.value.trim()).length;

  return {
    seoCount,
    ogCount,
    twitterCount,
    customCount,
    totalCount: seoCount + ogCount + twitterCount + customCount,
  };
}

function formatDescriptorLine(tag: TagDescriptor): string {
  const escapedVal = escapeHtmlAttr(tag.value);
  const escapedKey = escapeHtmlAttr(tag.key);
  if (tag.kind === 'link-canonical') {
    return `  <link rel="canonical" href="${escapedVal}" />`;
  }
  if (tag.kind === 'meta-property') {
    return `  <meta property="${escapedKey}" content="${escapedVal}" />`;
  }
  return `  <meta name="${escapedKey}" content="${escapedVal}" />`;
}

export function buildMetaTagsSnippet(config: MetaInjectionConfig, includeTitle = true): string {
  const lines: string[] = [];
  if (includeTitle && config.seo.title.trim()) {
    lines.push(`  <title>${escapeHtmlText(config.seo.title.trim())}</title>`);
  }
  const descriptors = collectMetaTagDescriptors(config);
  for (const tag of descriptors) {
    lines.push(formatDescriptorLine(tag));
  }
  return lines.join('\n');
}

/**
 * Extract existing SEO, Open Graph, and Twitter meta tags from raw HTML
 */
export function extractMetaFromHtml(rawHtml: string, fallbackUrl = ''): MetaInjectionConfig {
  const config = createDefaultMetaConfig();

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(rawHtml, 'text/html');

      const titleText = doc.querySelector('title')?.textContent?.trim() || '';
      config.seo.title = titleText;

      const canonicalHref = doc.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() || '';
      config.seo.canonical = canonicalHref || fallbackUrl;

      const getMeta = (attr: 'name' | 'property', key: string): string => {
        const metas = Array.from(doc.querySelectorAll('meta'));
        for (const el of metas) {
          const val = el.getAttribute(attr);
          if (val && val.toLowerCase() === key.toLowerCase()) {
            return el.getAttribute('content')?.trim() || '';
          }
        }
        return '';
      };

      config.seo.description = getMeta('name', 'description');
      config.seo.keywords = getMeta('name', 'keywords');
      config.seo.author = getMeta('name', 'author');
      config.seo.robots = getMeta('name', 'robots');
      config.seo.themeColor = getMeta('name', 'theme-color');

      config.openGraph.title = getMeta('property', 'og:title');
      config.openGraph.description = getMeta('property', 'og:description');
      config.openGraph.type = getMeta('property', 'og:type') || 'website';
      config.openGraph.url = getMeta('property', 'og:url') || fallbackUrl;
      config.openGraph.siteName = getMeta('property', 'og:site_name');
      config.openGraph.image = getMeta('property', 'og:image');
      config.openGraph.locale = getMeta('property', 'og:locale');

      config.twitter.card = getMeta('name', 'twitter:card') || 'summary_large_image';
      config.twitter.title = getMeta('name', 'twitter:title');
      config.twitter.description = getMeta('name', 'twitter:description');
      config.twitter.image = getMeta('name', 'twitter:image');
      config.twitter.site = getMeta('name', 'twitter:site');

      return config;
    } catch {
      // Fall through to regex fallback
    }
  }

  const titleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch) {
    config.seo.title = titleMatch[1].trim();
  }
  config.openGraph.url = fallbackUrl;
  config.seo.canonical = fallbackUrl;
  return config;
}

export function shouldInjectOnPage(
  config: MetaInjectionConfig,
  pageId: string,
  pageRelativePath: string,
  isRootPage = false
): boolean {
  if (!config.enabled) return false;
  if (config.scope === 'all') return true;
  if (config.scope === 'root-only') {
    return isRootPage || pageRelativePath === 'index.html' || pageRelativePath === 'gallery.html';
  }
  if (config.scope === 'selected') {
    return config.selectedPageIds.includes(pageId);
  }
  return true;
}

function buildMetaMatchRegex(attr: 'name' | 'property', key: string): RegExp {
  const escaped = escapeRegExp(key);
  return new RegExp(
    `^[ \\t]*<meta\\b[^>]*\\b${attr}\\s*=\\s*(?:"${escaped}"|'${escaped}')[^>]*>\\s*\\r?\\n?`,
    'gim'
  );
}

function buildMetaInlineMatchRegex(attr: 'name' | 'property', key: string): RegExp {
  const escaped = escapeRegExp(key);
  return new RegExp(
    `<meta\\b[^>]*\\b${attr}\\s*=\\s*(?:"${escaped}"|'${escaped}')[^>]*>`,
    'gi'
  );
}

function hasExistingMeta(html: string, tag: TagDescriptor): boolean {
  if (tag.kind === 'link-canonical') {
    return /<link\b[^>]*\brel\s*=\s*(?:"canonical"|'canonical')[^>]*>/i.test(html);
  }
  const attr = tag.kind === 'meta-property' ? 'property' : 'name';
  return buildMetaInlineMatchRegex(attr, tag.key).test(html);
}

/**
 * Inject custom Open Graph and SEO meta tags into an HTML document cleanly.
 * Idempotent: strips any prior SiteVault-injected block before applying.
 */
export function injectMetaTagsIntoHtml(html: string, config: MetaInjectionConfig): string {
  if (!config.enabled) return html;

  // 1. Strip any previous SiteVault injected block
  const blockRegex = new RegExp(
    `[ \\t]*${escapeRegExp(INJECT_START_MARKER)}[\\s\\S]*?${escapeRegExp(INJECT_END_MARKER)}\\s*\\r?\\n?`,
    'g'
  );
  let output = html.replace(blockRegex, '');

  // 2. Handle <title>
  const customTitle = config.seo.title.trim();
  let titleInjectedInline = false;
  if (customTitle) {
    const hasTitle = /<title\b[^>]*>[\s\S]*?<\/title>/i.test(output);
    if (hasTitle) {
      if (config.mode === 'replace') {
        output = output.replace(
          /<title\b[^>]*>[\s\S]*?<\/title>/i,
          `<title>${escapeHtmlText(customTitle)}</title>`
        );
      }
      titleInjectedInline = true;
    }
  }

  // 3. Collect tags and apply replace / append-missing rules
  const descriptors = collectMetaTagDescriptors(config);
  const linesToInsert: string[] = [];

  if (customTitle && !titleInjectedInline) {
    linesToInsert.push(`  <title>${escapeHtmlText(customTitle)}</title>`);
  }

  for (const tag of descriptors) {
    if (config.mode === 'replace') {
      if (tag.kind === 'link-canonical') {
        output = output.replace(
          /^[ \t]*<link\b[^>]*\brel\s*=\s*(?:"canonical"|'canonical')[^>]*>\s*\r?\n?/gim,
          ''
        );
        output = output.replace(
          /<link\b[^>]*\brel\s*=\s*(?:"canonical"|'canonical')[^>]*>/gi,
          ''
        );
      } else {
        const attr = tag.kind === 'meta-property' ? 'property' : 'name';
        output = output.replace(buildMetaMatchRegex(attr, tag.key), '');
        output = output.replace(buildMetaInlineMatchRegex(attr, tag.key), '');
      }
      linesToInsert.push(formatDescriptorLine(tag));
    } else {
      // append-missing
      if (!hasExistingMeta(output, tag)) {
        linesToInsert.push(formatDescriptorLine(tag));
      }
    }
  }

  if (linesToInsert.length === 0) {
    return output;
  }

  const injectedBlock = `${INJECT_START_MARKER}\n${linesToInsert.join('\n')}\n  ${INJECT_END_MARKER}\n`;

  // 4. Insert inside <head> cleanly
  if (/<\/head>/i.test(output)) {
    output = output.replace(/<\/head>/i, `  ${injectedBlock}</head>`);
  } else if (/<head\b[^>]*>/i.test(output)) {
    output = output.replace(/<head\b[^>]*>/i, (match) => `${match}\n  ${injectedBlock}`);
  } else if (/<html\b[^>]*>/i.test(output)) {
    output = output.replace(/<html\b[^>]*>/i, (match) => `${match}\n<head>\n  ${injectedBlock}</head>`);
  } else {
    output = `${injectedBlock}${output}`;
  }

  return output;
}
