import React, { useState, useEffect, useRef } from 'react';
import { CrawledAsset, CrawledPage } from '../types/crawler';
import { buildPreviewDocument, isHydrationHeavyHtml } from '../utils/previewBuilder';
import { resolveArchivePath } from '../utils/urlHelper';
import {
  Monitor,
  Smartphone,
  Tablet,
  Laptop,
  RotateCcw,
  ExternalLink,
  Globe,
  Download,
  FileText,
  Code,
} from 'lucide-react';

interface PreviewPanelProps {
  pages: CrawledPage[];
  assets: CrawledAsset[];
  selectedPageId?: string;
  onSelectPage: (pageId: string) => void;
  onExportZip?: () => void;
}

type ViewportMode = 'desktop' | 'laptop' | 'tablet' | 'mobile';

export const PreviewPanel: React.FC<PreviewPanelProps> = ({
  pages,
  assets,
  selectedPageId,
  onSelectPage,
  onExportZip,
}) => {
  const [viewport, setViewport] = useState<ViewportMode>('desktop');
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [iframeKey, setIframeKey] = useState(0);
  const [scriptOverride, setScriptOverride] = useState<'auto' | 'on' | 'off'>('auto');
  const [resolvedAssetCount, setResolvedAssetCount] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const currentPage = pages.find((p) => p.id === selectedPageId) || pages[0];
  const isHydrationSite = isHydrationHeavyHtml(
    currentPage?.rewrittenHtml || currentPage?.rawHtml || ''
  );
  const executeScripts =
    scriptOverride === 'on' ? true : scriptOverride === 'off' ? false : !isHydrationSite;

  useEffect(() => {
    if (!currentPage) {
      setBlobUrl('');
      setResolvedAssetCount(0);
      return;
    }

    const built = buildPreviewDocument(currentPage, assets, { executeScripts });
    const blob = new Blob([built.html], { type: 'text/html;charset=utf-8' });
    const htmlUrl = URL.createObjectURL(blob);
    setBlobUrl(htmlUrl);
    setResolvedAssetCount(built.stats.resolvedAssets);

    return () => {
      URL.revokeObjectURL(htmlUrl);
      for (const tempUrl of built.createdBlobUrls) {
        URL.revokeObjectURL(tempUrl);
      }
    };
  }, [currentPage, assets, executeScripts]);

  // Listen for internal page link clicks inside the Preview iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (event.data?.type !== 'sitevault:preview-navigate' || !currentPage) return;

      const href = String(event.data.href || '');
      const targetArchivePath = resolveArchivePath(currentPage.relativePath, href);
      const matched = pages.find((p) => p.relativePath === targetArchivePath);
      if (matched) {
        onSelectPage(matched.id);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [currentPage, pages, onSelectPage]);

  const handleRefresh = () => {
    setIframeKey((prev) => prev + 1);
  };

  const handleIframeLoad = () => {
    if (executeScripts) return;
    const doc = iframeRef.current?.contentDocument;
    if (!doc || !currentPage) return;

    doc.addEventListener(
      'click',
      (e: MouseEvent) => {
        const target = e.target as Element | null;
        const el = target?.closest ? target.closest('a[href], area[href]') : null;
        if (!el) return;
        const href = el.getAttribute('href');
        if (!href || href.startsWith('#') || /^mailto:|^tel:|^javascript:/i.test(href)) return;
        if (/^https?:\/\//i.test(href)) {
          e.preventDefault();
          const ext = document.createElement('a');
          ext.href = href;
          ext.target = '_blank';
          ext.rel = 'noopener noreferrer';
          document.body.appendChild(ext);
          ext.click();
          document.body.removeChild(ext);
          return;
        }
        e.preventDefault();
        const targetArchivePath = resolveArchivePath(currentPage.relativePath, href);
        const matched = pages.find((p) => p.relativePath === targetArchivePath);
        if (matched) {
          onSelectPage(matched.id);
        }
      },
      true
    );
  };

  const handleOpenExternal = () => {
    if (blobUrl) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  if (!currentPage || pages.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[450px] p-8 text-center bg-zinc-950 text-zinc-400">
        <Globe className="w-12 h-12 text-zinc-700 mb-3" />
        <h3 className="text-base font-semibold text-zinc-200">No Website Downloaded Yet</h3>
        <p className="text-sm text-zinc-500 max-w-md mt-1">
          Paste any website URL in the search bar above to download and preview the offline site here.
        </p>
      </div>
    );
  }

  const getViewportWidthClass = () => {
    switch (viewport) {
      case 'mobile':
        return 'max-w-[375px] h-[667px] shadow-2xl rounded-2xl border-4 border-zinc-700 my-auto';
      case 'tablet':
        return 'max-w-[768px] h-[850px] shadow-2xl rounded-xl border-2 border-zinc-700 my-auto';
      case 'laptop':
        return 'max-w-[1024px] h-[720px] shadow-xl rounded-lg border border-zinc-700 my-auto';
      default:
        return 'w-full h-full';
    }
  };

  return (
    <div className="flex flex-col h-full bg-zinc-950 overflow-hidden">
      {/* Browser Chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-zinc-900 border-b border-zinc-800 text-xs">
        {/* Page Switcher */}
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="text-zinc-400 font-medium shrink-0">Page:</span>

          {pages.length <= 4 ? (
            <div className="flex items-center gap-1">
              {pages.map((p) => (
                <button
                  key={p.id}
                  onClick={() => onSelectPage(p.id)}
                  className={`px-2.5 py-1 rounded text-xs transition-colors cursor-pointer truncate max-w-[140px] ${
                    p.id === currentPage.id
                      ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30 font-semibold'
                      : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                  title={p.title || p.relativePath}
                >
                  {p.relativePath}
                </button>
              ))}
            </div>
          ) : (
            <select
              value={currentPage.id}
              onChange={(e) => onSelectPage(e.target.value)}
              className="bg-zinc-950 border border-zinc-700 text-zinc-200 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-blue-500 max-w-[220px] truncate"
            >
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.relativePath} — {p.title || p.url}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Offline Address Bar */}
        <div className="flex-1 max-w-md mx-2 hidden md:flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1 text-zinc-300 font-mono text-[11px] truncate">
          <div className="flex items-center truncate">
            <span className="text-blue-400 mr-1.5 font-bold">offline://</span>
            <span className="truncate">{currentPage.relativePath}</span>
          </div>
          {resolvedAssetCount > 0 && (
            <span className="text-zinc-500 text-[10px] ml-2 shrink-0 tabular-nums">
              {resolvedAssetCount} local refs
            </span>
          )}
        </div>

        {/* Device Viewports & Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setScriptOverride(executeScripts ? 'off' : 'on')}
            title={
              executeScripts
                ? 'Page JS scripts are active (click to pause JS for static layout inspection)'
                : 'Page JS scripts are paused to preserve SSR layout (click to run scripts)'
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              executeScripts
                ? 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:text-white'
                : 'bg-blue-600/15 border-blue-500/30 text-blue-300 hover:bg-blue-600/20'
            }`}
          >
            <Code className="w-3.5 h-3.5" />
            <span>{executeScripts ? 'JS: On' : 'JS: Safe'}</span>
          </button>

          <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-lg p-0.5">
            <button
              onClick={() => setViewport('desktop')}
              title="Desktop View (Full Width)"
              className={`p-1.5 rounded-md transition-colors ${
                viewport === 'desktop'
                  ? 'bg-zinc-800 text-blue-400'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewport('laptop')}
              title="Laptop View"
              className={`p-1.5 rounded-md transition-colors ${
                viewport === 'laptop'
                  ? 'bg-zinc-800 text-blue-400'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewport('tablet')}
              title="Tablet View"
              className={`p-1.5 rounded-md transition-colors ${
                viewport === 'tablet'
                  ? 'bg-zinc-800 text-blue-400'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Tablet className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewport('mobile')}
              title="Mobile View"
              className={`p-1.5 rounded-md transition-colors ${
                viewport === 'mobile'
                  ? 'bg-zinc-800 text-blue-400'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={handleRefresh}
            title="Reload Preview"
            className="p-1.5 bg-zinc-950 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-white rounded-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleOpenExternal}
            title="Open Offline Page in New Window"
            className="p-1.5 bg-zinc-950 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-white rounded-lg transition-colors cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          {onExportZip && (
            <button
              onClick={onExportZip}
              className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg transition-colors cursor-pointer text-xs ml-1 shadow-sm whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download ZIP</span>
            </button>
          )}
        </div>
      </div>

      {/* Sandboxed Iframe Container */}
      <div className="flex-1 bg-zinc-950 p-2 sm:p-4 flex items-center justify-center overflow-auto">
        {blobUrl ? (
          <div className={`transition-all duration-300 w-full flex items-center justify-center ${viewport !== 'desktop' ? 'my-auto' : 'h-full'}`}>
            <iframe
              key={`${currentPage.id}-${iframeKey}-${executeScripts ? 'js' : 'safe'}`}
              ref={iframeRef}
              src={blobUrl}
              onLoad={handleIframeLoad}
              title={`Preview: ${currentPage.title}`}
              sandbox={
                executeScripts
                  ? 'allow-scripts allow-same-origin allow-forms allow-popups'
                  : 'allow-same-origin allow-forms allow-popups'
              }
              className={`bg-white transition-all duration-200 ${getViewportWidthClass()}`}
            />
          </div>
        ) : (
          <div className="text-zinc-500 text-xs">Loading offline preview...</div>
        )}
      </div>
    </div>
  );
};
