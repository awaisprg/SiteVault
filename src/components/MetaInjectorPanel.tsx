import React, { useMemo, useState } from 'react';
import {
  CrawledPage,
  CustomMetaTag,
  MetaInjectionConfig,
  MetaInjectionMode,
  MetaInjectionScope,
} from '../types/crawler';
import {
  buildMetaTagsSnippet,
  countConfiguredTags,
  createDefaultMetaConfig,
  extractMetaFromHtml,
  shouldInjectOnPage,
} from '../utils/metaInjector';
import {
  Check,
  Code,
  Copy,
  Download,
  Globe,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Tags,
  Trash2,
} from 'lucide-react';

interface MetaInjectorPanelProps {
  pages: CrawledPage[];
  rootUrl: string;
  metaConfig: MetaInjectionConfig;
  onMetaConfigChange: (next: MetaInjectionConfig) => void;
  onExportZip: () => void;
  onInspectCode: (filePath: string) => void;
  isExportingZip: boolean;
  zipProgress: number;
}

type EditorSection = 'seo' | 'og' | 'twitter' | 'custom';

export const MetaInjectorPanel: React.FC<MetaInjectorPanelProps> = ({
  pages,
  rootUrl,
  metaConfig,
  onMetaConfigChange,
  onExportZip,
  onInspectCode,
  isExportingZip,
  zipProgress,
}) => {
  const [section, setSection] = useState<EditorSection>('seo');
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [previewImgError, setPreviewImgError] = useState(false);

  const counts = useMemo(() => countConfiguredTags(metaConfig), [metaConfig]);

  const rootPage = pages[0];
  const targetedPagesCount = useMemo(() => {
    if (!metaConfig.enabled) return 0;
    return pages.filter((p, idx) =>
      shouldInjectOnPage(metaConfig, p.id, p.relativePath, idx === 0)
    ).length;
  }, [pages, metaConfig]);

  const domainDisplay = useMemo(() => {
    try {
      const target = metaConfig.openGraph.url || metaConfig.seo.canonical || rootUrl;
      return new URL(target).hostname;
    } catch {
      return rootUrl || 'example.com';
    }
  }, [metaConfig.openGraph.url, metaConfig.seo.canonical, rootUrl]);

  const snippetHtml = useMemo(() => buildMetaTagsSnippet(metaConfig, true), [metaConfig]);

  const updateSeo = (field: keyof MetaInjectionConfig['seo'], value: string) => {
    onMetaConfigChange({
      ...metaConfig,
      enabled: true,
      seo: { ...metaConfig.seo, [field]: value },
    });
  };

  const updateOg = (field: keyof MetaInjectionConfig['openGraph'], value: string) => {
    if (field === 'image') setPreviewImgError(false);
    onMetaConfigChange({
      ...metaConfig,
      enabled: true,
      openGraph: { ...metaConfig.openGraph, [field]: value },
    });
  };

  const updateTwitter = (field: keyof MetaInjectionConfig['twitter'], value: string) => {
    onMetaConfigChange({
      ...metaConfig,
      enabled: true,
      twitter: { ...metaConfig.twitter, [field]: value },
    });
  };

  const handleToggleEnabled = () => {
    onMetaConfigChange({
      ...metaConfig,
      enabled: !metaConfig.enabled,
    });
  };

  const handleScopeChange = (scope: MetaInjectionScope) => {
    let selectedPageIds = metaConfig.selectedPageIds;
    if (scope === 'selected' && selectedPageIds.length === 0 && rootPage) {
      selectedPageIds = [rootPage.id];
    }
    onMetaConfigChange({
      ...metaConfig,
      enabled: true,
      scope,
      selectedPageIds,
    });
  };

  const handleTogglePageSelection = (pageId: string) => {
    const exists = metaConfig.selectedPageIds.includes(pageId);
    const nextIds = exists
      ? metaConfig.selectedPageIds.filter((id) => id !== pageId)
      : [...metaConfig.selectedPageIds, pageId];
    onMetaConfigChange({
      ...metaConfig,
      enabled: true,
      selectedPageIds: nextIds,
    });
  };

  const handleModeChange = (mode: MetaInjectionMode) => {
    onMetaConfigChange({
      ...metaConfig,
      enabled: true,
      mode,
    });
  };

  const handleLoadSiteDefaults = () => {
    if (!rootPage) return;
    const extracted = extractMetaFromHtml(rootPage.rawHtml, rootPage.url || rootUrl);
    setPreviewImgError(false);
    onMetaConfigChange({
      ...extracted,
      enabled: true,
      scope: metaConfig.scope,
      selectedPageIds: metaConfig.selectedPageIds,
      mode: metaConfig.mode,
    });
  };

  const handleClearAll = () => {
    const empty = createDefaultMetaConfig();
    setPreviewImgError(false);
    onMetaConfigChange({
      ...empty,
      enabled: false,
      scope: metaConfig.scope,
      selectedPageIds: metaConfig.selectedPageIds,
      mode: metaConfig.mode,
    });
  };

  const handleSyncOgFromSeo = () => {
    onMetaConfigChange({
      ...metaConfig,
      enabled: true,
      openGraph: {
        ...metaConfig.openGraph,
        title: metaConfig.seo.title || metaConfig.openGraph.title,
        description: metaConfig.seo.description || metaConfig.openGraph.description,
        url: metaConfig.seo.canonical || metaConfig.openGraph.url,
      },
    });
  };

  const handleSyncTwitterFromOg = () => {
    onMetaConfigChange({
      ...metaConfig,
      enabled: true,
      twitter: {
        ...metaConfig.twitter,
        title: metaConfig.openGraph.title || metaConfig.seo.title || metaConfig.twitter.title,
        description:
          metaConfig.openGraph.description ||
          metaConfig.seo.description ||
          metaConfig.twitter.description,
        image: metaConfig.openGraph.image || metaConfig.twitter.image,
      },
    });
  };

  const handleAddCustomTag = (preset?: { attrType: 'name' | 'property'; key: string; value?: string }) => {
    const nextTag: CustomMetaTag = {
      id: Math.random().toString(36).substring(2, 9),
      attrType: preset?.attrType || 'name',
      key: preset?.key || '',
      value: preset?.value || '',
    };
    onMetaConfigChange({
      ...metaConfig,
      enabled: true,
      customTags: [...metaConfig.customTags, nextTag],
    });
  };

  const handleUpdateCustomTag = (
    id: string,
    patch: Partial<Pick<CustomMetaTag, 'attrType' | 'key' | 'value'>>
  ) => {
    onMetaConfigChange({
      ...metaConfig,
      enabled: true,
      customTags: metaConfig.customTags.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    });
  };

  const handleRemoveCustomTag = (id: string) => {
    onMetaConfigChange({
      ...metaConfig,
      customTags: metaConfig.customTags.filter((t) => t.id !== id),
    });
  };

  const handleCopySnippet = () => {
    if (!snippetHtml) return;
    navigator.clipboard.writeText(snippetHtml);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 2000);
  };

  const previewTitle =
    metaConfig.seo.title.trim() ||
    metaConfig.openGraph.title.trim() ||
    rootPage?.title ||
    'Untitled Page';
  const previewDescription =
    metaConfig.seo.description.trim() ||
    metaConfig.openGraph.description.trim() ||
    'Add a meta description to customize how search engines summarize this downloaded project.';
  const previewUrl =
    metaConfig.seo.canonical.trim() || metaConfig.openGraph.url.trim() || rootUrl || 'https://example.com';

  const ogPreviewTitle =
    metaConfig.openGraph.title.trim() || metaConfig.seo.title.trim() || rootPage?.title || 'Project Preview';
  const ogPreviewDesc =
    metaConfig.openGraph.description.trim() ||
    metaConfig.seo.description.trim() ||
    'Define Open Graph metadata to control how links to this project render when shared.';
  const ogPreviewImage = metaConfig.openGraph.image.trim();

  return (
    <div className="flex-1 overflow-y-auto bg-zinc-950 p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Top Action & Status Bar */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <Tags className="w-4 h-4 text-blue-400 shrink-0" />
              <h2 className="text-base font-bold text-white tracking-tight">
                Dynamic Meta-Tag &amp; SEO Injector
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span className="font-mono text-zinc-300">{domainDisplay}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {counts.totalCount} tag{counts.totalCount === 1 ? '' : 's'} configured
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {metaConfig.enabled
                  ? `Active on ${targetedPagesCount} of ${pages.length} page${pages.length === 1 ? '' : 's'}`
                  : 'Injection paused (exports original metadata)'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Enable Switch */}
            <button
              type="button"
              onClick={handleToggleEnabled}
              role="switch"
              aria-checked={metaConfig.enabled}
              className={`flex items-center gap-2.5 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                metaConfig.enabled
                  ? 'bg-blue-600/15 border-blue-500/40 text-blue-300'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span
                className={`w-7 h-4 rounded-full relative transition-colors ${
                  metaConfig.enabled ? 'bg-blue-600' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform ${
                    metaConfig.enabled ? 'left-3.5' : 'left-0.5'
                  }`}
                />
              </span>
              <span>{metaConfig.enabled ? 'Injecting on ZIP Export' : 'Enable Injection'}</span>
            </button>

            <button
              type="button"
              onClick={handleLoadSiteDefaults}
              disabled={!rootPage}
              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
              title="Re-extract meta tags from the downloaded index page"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Load Site Tags</span>
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-200 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Clear all custom fields"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>

            <button
              type="button"
              onClick={onExportZip}
              disabled={isExportingZip || pages.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExportingZip ? `Packaging (${zipProgress}%)...` : 'Export Final ZIP'}</span>
            </button>
          </div>
        </div>

        {/* Main Workspace Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Tag Configuration Editor */}
          <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            {/* Target Scope & Mode Bar */}
            <div className="p-4 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-zinc-400 shrink-0">Target:</span>
                <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-lg p-0.5 text-xs">
                  {(
                    [
                      { id: 'all', label: 'All Pages' },
                      { id: 'root-only', label: 'Home Only' },
                      { id: 'selected', label: 'Selected' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleScopeChange(opt.id)}
                      className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        metaConfig.scope === opt.id
                          ? 'bg-zinc-800 text-blue-400 font-semibold'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-zinc-400 shrink-0">Conflict Mode:</span>
                <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-lg p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => handleModeChange('replace')}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      metaConfig.mode === 'replace'
                        ? 'bg-zinc-800 text-blue-400 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Replace Existing
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeChange('append-missing')}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      metaConfig.mode === 'append-missing'
                        ? 'bg-zinc-800 text-blue-400 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Add Missing Only
                  </button>
                </div>
              </div>
            </div>

            {/* Optional Page Selector when 'selected' scope is active */}
            {metaConfig.scope === 'selected' && (
              <div className="px-4 py-3 bg-zinc-950/60 border-b border-zinc-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400 font-medium">
                    Select pages to inject ({metaConfig.selectedPageIds.length} of {pages.length}):
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        onMetaConfigChange({
                          ...metaConfig,
                          enabled: true,
                          selectedPageIds: pages.map((p) => p.id),
                        })
                      }
                      className="text-blue-400 hover:text-blue-300 cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onMetaConfigChange({
                          ...metaConfig,
                          selectedPageIds: [],
                        })
                      }
                      className="text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      None
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {pages.map((p) => {
                    const checked = metaConfig.selectedPageIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleTogglePageSelection(p.id)}
                        className={`px-2.5 py-1 rounded-md border text-xs font-mono transition-colors cursor-pointer truncate max-w-[210px] ${
                          checked
                            ? 'bg-blue-600/15 border-blue-500/40 text-blue-300'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                        title={p.relativePath}
                      >
                        {p.relativePath}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Category Tabs */}
            <div className="px-4 pt-3 border-b border-zinc-800 flex items-center gap-1 overflow-x-auto">
              {(
                [
                  { id: 'seo', label: 'SEO & Search', count: counts.seoCount },
                  { id: 'og', label: 'Open Graph', count: counts.ogCount },
                  { id: 'twitter', label: 'Twitter / X', count: counts.twitterCount },
                  { id: 'custom', label: 'Custom Tags', count: counts.customCount },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSection(tab.id)}
                  className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2 ${
                    section === tab.id
                      ? 'border-blue-500 text-blue-400 font-semibold'
                      : 'border-transparent text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                    ({tab.count})
                  </span>
                </button>
              ))}
            </div>

            {/* Section Form Fields */}
            <div className="p-4 sm:p-5 space-y-4">
              {section === 'seo' && (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-medium text-zinc-300">
                        Document Title (<span className="font-mono text-zinc-400">&lt;title&gt;</span>)
                      </label>
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          metaConfig.seo.title.length > 60 ? 'text-amber-400' : 'text-zinc-500'
                        }`}
                      >
                        {metaConfig.seo.title.length}/60 chars
                      </span>
                    </div>
                    <input
                      type="text"
                      value={metaConfig.seo.title}
                      onChange={(e) => updateSeo('title', e.target.value)}
                      placeholder="e.g. Acme Studio — Product Design & Architecture"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-medium text-zinc-300">
                        Meta Description (<span className="font-mono text-zinc-400">name=&quot;description&quot;</span>)
                      </label>
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          metaConfig.seo.description.length > 160 ? 'text-amber-400' : 'text-zinc-500'
                        }`}
                      >
                        {metaConfig.seo.description.length}/160 chars
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      value={metaConfig.seo.description}
                      onChange={(e) => updateSeo('description', e.target.value)}
                      placeholder="Concise summary displayed in search engine results..."
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500 resize-y"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                        Canonical URL (<span className="font-mono text-zinc-400">rel=&quot;canonical&quot;</span>)
                      </label>
                      <input
                        type="url"
                        value={metaConfig.seo.canonical}
                        onChange={(e) => updateSeo('canonical', e.target.value)}
                        placeholder="https://example.com/"
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                        Robots Directive (<span className="font-mono text-zinc-400">name=&quot;robots&quot;</span>)
                      </label>
                      <select
                        value={metaConfig.seo.robots}
                        onChange={(e) => updateSeo('robots', e.target.value)}
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:border-blue-500"
                      >
                        <option value="">Keep original / Unset</option>
                        <option value="index, follow">index, follow</option>
                        <option value="noindex, nofollow">noindex, nofollow</option>
                        <option value="noindex, follow">noindex, follow</option>
                        <option value="index, nofollow">index, nofollow</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-1">
                      <label className="text-xs font-medium text-zinc-300 block mb-1.5">Author</label>
                      <input
                        type="text"
                        value={metaConfig.seo.author}
                        onChange={(e) => updateSeo('author', e.target.value)}
                        placeholder="Team / Author name"
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div className="sm:col-span-1">
                      <label className="text-xs font-medium text-zinc-300 block mb-1.5">Keywords</label>
                      <input
                        type="text"
                        value={metaConfig.seo.keywords}
                        onChange={(e) => updateSeo('keywords', e.target.value)}
                        placeholder="design, studio, web"
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div className="sm:col-span-1">
                      <label className="text-xs font-medium text-zinc-300 block mb-1.5">Theme Color</label>
                      <input
                        type="text"
                        value={metaConfig.seo.themeColor}
                        onChange={(e) => updateSeo('themeColor', e.target.value)}
                        placeholder="#09090b"
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {section === 'og' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-1 border-b border-zinc-800/80">
                    <span className="text-xs text-zinc-400">
                      Controls social link previews across LinkedIn, Facebook, Slack, and Discord.
                    </span>
                    <button
                      type="button"
                      onClick={handleSyncOgFromSeo}
                      className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer whitespace-nowrap shrink-0 ml-3"
                    >
                      Copy from SEO Fields
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                        og:title
                      </label>
                      <input
                        type="text"
                        value={metaConfig.openGraph.title}
                        onChange={(e) => updateOg('title', e.target.value)}
                        placeholder="Open Graph headline"
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                        og:site_name
                      </label>
                      <input
                        type="text"
                        value={metaConfig.openGraph.siteName}
                        onChange={(e) => updateOg('siteName', e.target.value)}
                        placeholder="Brand or site name"
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                      og:description
                    </label>
                    <textarea
                      rows={3}
                      value={metaConfig.openGraph.description}
                      onChange={(e) => updateOg('description', e.target.value)}
                      placeholder="Description displayed in social share cards..."
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500 resize-y"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                      og:image
                    </label>
                    <input
                      type="text"
                      value={metaConfig.openGraph.image}
                      onChange={(e) => updateOg('image', e.target.value)}
                      placeholder="https://example.com/assets/og-cover.png or assets/image/cover.png"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500 font-mono"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                        og:url
                      </label>
                      <input
                        type="text"
                        value={metaConfig.openGraph.url}
                        onChange={(e) => updateOg('url', e.target.value)}
                        placeholder="https://example.com/"
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                        og:type
                      </label>
                      <select
                        value={metaConfig.openGraph.type}
                        onChange={(e) => updateOg('type', e.target.value)}
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:border-blue-500"
                      >
                        <option value="website">website</option>
                        <option value="article">article</option>
                        <option value="product">product</option>
                        <option value="profile">profile</option>
                        <option value="video.other">video.other</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                        og:locale
                      </label>
                      <input
                        type="text"
                        value={metaConfig.openGraph.locale}
                        onChange={(e) => updateOg('locale', e.target.value)}
                        placeholder="en_US"
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {section === 'twitter' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-1 border-b border-zinc-800/80">
                    <span className="text-xs text-zinc-400">
                      Twitter / X Card metadata for rich timeline previews.
                    </span>
                    <button
                      type="button"
                      onClick={handleSyncTwitterFromOg}
                      className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer whitespace-nowrap shrink-0 ml-3"
                    >
                      Copy from Open Graph
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                        twitter:card
                      </label>
                      <select
                        value={metaConfig.twitter.card}
                        onChange={(e) => updateTwitter('card', e.target.value)}
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 focus:outline-none focus:border-blue-500"
                      >
                        <option value="summary_large_image">summary_large_image</option>
                        <option value="summary">summary</option>
                        <option value="app">app</option>
                        <option value="player">player</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                        twitter:site
                      </label>
                      <input
                        type="text"
                        value={metaConfig.twitter.site}
                        onChange={(e) => updateTwitter('site', e.target.value)}
                        placeholder="@brandhandle"
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                      twitter:title
                    </label>
                    <input
                      type="text"
                      value={metaConfig.twitter.title}
                      onChange={(e) => updateTwitter('title', e.target.value)}
                      placeholder="Card title"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                      twitter:description
                    </label>
                    <textarea
                      rows={3}
                      value={metaConfig.twitter.description}
                      onChange={(e) => updateTwitter('description', e.target.value)}
                      placeholder="Card description..."
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500 resize-y"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-zinc-300 block mb-1.5">
                      twitter:image
                    </label>
                    <input
                      type="text"
                      value={metaConfig.twitter.image}
                      onChange={(e) => updateTwitter('image', e.target.value)}
                      placeholder="https://example.com/assets/twitter-card.png"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500 font-mono"
                    />
                  </div>
                </div>
              )}

              {section === 'custom' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800/80">
                    <span className="text-xs text-zinc-400">
                      Add arbitrary <span className="font-mono text-zinc-300">name</span> or{' '}
                      <span className="font-mono text-zinc-300">property</span> meta tags.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAddCustomTag()}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Custom Tag</span>
                    </button>
                  </div>

                  {/* Quick Presets */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-zinc-500">Quick add:</span>
                    {[
                      { label: 'og:image:alt', attrType: 'property' as const, key: 'og:image:alt' },
                      { label: 'article:author', attrType: 'property' as const, key: 'article:author' },
                      { label: 'fb:app_id', attrType: 'property' as const, key: 'fb:app_id' },
                      {
                        label: 'google-site-verification',
                        attrType: 'name' as const,
                        key: 'google-site-verification',
                      },
                    ].map((preset) => (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => handleAddCustomTag(preset)}
                        className="px-2.5 py-1 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 rounded-md font-mono text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        + {preset.label}
                      </button>
                    ))}
                  </div>

                  {metaConfig.customTags.length === 0 ? (
                    <div className="py-8 text-center border border-dashed border-zinc-800 rounded-xl space-y-2">
                      <p className="text-sm font-medium text-zinc-300">No custom tags added yet</p>
                      <p className="text-xs text-zinc-500 max-w-md mx-auto">
                        Use &quot;Add Custom Tag&quot; or a preset above to inject extra verification,
                        Open Graph, or schema meta tags.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {metaConfig.customTags.map((tag) => (
                        <div
                          key={tag.id}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-zinc-950 p-2.5 rounded-lg border border-zinc-800"
                        >
                          <select
                            value={tag.attrType}
                            onChange={(e) =>
                              handleUpdateCustomTag(tag.id, {
                                attrType: e.target.value === 'property' ? 'property' : 'name',
                              })
                            }
                            className="sm:col-span-3 px-2.5 py-1.5 bg-zinc-900 border border-zinc-800 rounded-md text-xs font-mono text-zinc-200 focus:outline-none focus:border-blue-500"
                          >
                            <option value="name">name</option>
                            <option value="property">property</option>
                          </select>

                          <input
                            type="text"
                            value={tag.key}
                            onChange={(e) => handleUpdateCustomTag(tag.id, { key: e.target.value })}
                            placeholder="Key (e.g. og:video)"
                            className="sm:col-span-4 px-2.5 py-1.5 bg-zinc-900 border border-zinc-800 rounded-md text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                          />

                          <input
                            type="text"
                            value={tag.value}
                            onChange={(e) => handleUpdateCustomTag(tag.id, { value: e.target.value })}
                            placeholder="Content value"
                            className="sm:col-span-4 px-2.5 py-1.5 bg-zinc-900 border border-zinc-800 rounded-md text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                          />

                          <button
                            type="button"
                            onClick={() => handleRemoveCustomTag(tag.id)}
                            title="Remove custom tag"
                            className="sm:col-span-1 flex items-center justify-center p-1.5 text-zinc-500 hover:text-red-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Live Search, Social & HTML Output Previews */}
          <div className="lg:col-span-5 space-y-5">
            {/* Search Engine Preview */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <Search className="w-3.5 h-3.5 text-blue-400" />
                  <span>Search Result Preview</span>
                </div>
                <span className="text-[11px] text-zinc-500 font-mono">SERP</span>
              </div>

              <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3.5 space-y-1">
                <div className="flex items-center gap-2 text-xs text-zinc-400 truncate">
                  <Globe className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                  <span className="truncate font-mono text-[11px]">{previewUrl}</span>
                </div>
                <h3 className="text-base font-medium text-blue-400 leading-snug line-clamp-1">
                  {previewTitle}
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
                  {previewDescription}
                </p>
              </div>
            </div>

            {/* Open Graph Social Share Card */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <Share2 className="w-3.5 h-3.5 text-blue-400" />
                  <span>Open Graph Social Card</span>
                </div>
                <span className="text-[11px] text-zinc-500 font-mono">
                  {metaConfig.openGraph.type || 'website'}
                </span>
              </div>

              <div className="bg-zinc-950 border border-zinc-800 rounded-lg overflow-hidden">
                {ogPreviewImage && !previewImgError ? (
                  <div className="h-36 w-full bg-zinc-900 border-b border-zinc-800 overflow-hidden">
                    <img
                      src={ogPreviewImage}
                      alt={ogPreviewTitle}
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="h-28 w-full bg-zinc-900/70 border-b border-zinc-800 flex flex-col items-center justify-center gap-1.5 text-zinc-500">
                    <ImageIcon className="w-6 h-6 text-zinc-600" />
                    <span className="text-[11px]">
                      {ogPreviewImage ? 'External preview unavailable (URL saved)' : 'No og:image set'}
                    </span>
                  </div>
                )}

                <div className="p-3.5 space-y-1">
                  <div className="text-[11px] font-mono text-zinc-500 truncate">
                    {metaConfig.openGraph.siteName || domainDisplay}
                  </div>
                  <div className="text-sm font-semibold text-zinc-100 line-clamp-1">
                    {ogPreviewTitle}
                  </div>
                  <div className="text-xs text-zinc-400 line-clamp-2">{ogPreviewDesc}</div>
                </div>
              </div>
            </div>

            {/* Generated <head> Markup */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-zinc-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <Code className="w-3.5 h-3.5 text-blue-400" />
                  <span>Generated &lt;head&gt; Tags</span>
                </div>

                <div className="flex items-center gap-2">
                  {rootPage && (
                    <button
                      type="button"
                      onClick={() => onInspectCode(rootPage.relativePath)}
                      className="text-xs text-blue-400 hover:text-blue-300 cursor-pointer whitespace-nowrap"
                    >
                      View in Source
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopySnippet}
                    disabled={!snippetHtml}
                    className="flex items-center gap-1 px-2.5 py-1 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 rounded-md text-xs transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  >
                    {copiedSnippet ? (
                      <Check className="w-3 h-3 text-blue-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedSnippet ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="p-3.5 bg-zinc-950 font-mono text-[11px] text-zinc-300 overflow-x-auto max-h-56 overflow-y-auto">
                {snippetHtml ? (
                  <pre className="whitespace-pre leading-relaxed">{snippetHtml}</pre>
                ) : (
                  <span className="text-zinc-500">
                    Enter SEO or Open Graph fields on the left to generate &lt;meta&gt; tags.
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
