import React, { useState, useMemo } from 'react';
import { AssetCategory, CrawledAsset, CrawledPage } from '../types/crawler';
import { formatBytes } from '../utils/urlHelper';
import {
  Search,
  FileCode,
  Image as ImageIcon,
  Type,
  FileText,
  Download,
  Eye,
  ExternalLink,
  X,
  Copy,
  Check,
  Film,
} from 'lucide-react';

interface AssetInspectorProps {
  pages: CrawledPage[];
  assets: CrawledAsset[];
  onOpenCodeViewer?: (filePath: string) => void;
}

interface UnifiedAssetItem {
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
  isPage: boolean;
  skipped?: boolean;
  skipReason?: string;
}

export const AssetInspector: React.FC<AssetInspectorProps> = ({
  pages,
  assets,
  onOpenCodeViewer,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [previewModalAsset, setPreviewModalAsset] = useState<UnifiedAssetItem | null>(null);
  const [copied, setCopied] = useState(false);

  // Combine pages and assets
  const allItems = useMemo<UnifiedAssetItem[]>(() => {
    const pageItems: UnifiedAssetItem[] = pages.map((p) => ({
      id: p.id,
      originalUrl: p.url,
      relativePath: p.relativePath,
      category: 'html',
      mimeType: 'text/html; charset=utf-8',
      sizeBytes: p.sizeBytes,
      status: p.status,
      isText: true,
      textContent: p.rewrittenHtml || p.rawHtml,
      base64Data: undefined,
      blobUrl: undefined,
      isPage: true,
      skipped: false,
    }));

    const assetItems: UnifiedAssetItem[] = assets.map((a) => ({
      ...a,
      isPage: false,
    }));

    return [...pageItems, ...assetItems];
  }, [pages, assets]);

  // Filtered items
  const filtered = useMemo(() => {
    return allItems.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        return false;
      }
      if (search.trim()) {
        const query = search.toLowerCase();
        return (
          item.relativePath.toLowerCase().includes(query) ||
          item.originalUrl.toLowerCase().includes(query) ||
          item.mimeType.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [allItems, selectedCategory, search]);

  // Counts by category
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allItems.length };
    for (const item of allItems) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [allItems]);

  const handleDownloadSingle = (item: UnifiedAssetItem) => {
    let blob: Blob;
    if (item.textContent) {
      blob = new Blob([item.textContent], { type: item.mimeType || 'text/plain' });
    } else if (item.base64Data) {
      const byteCharacters = atob(item.base64Data);
      const byteNumbers = new Array(byteCharacters.length);
      for (let j = 0; j < byteCharacters.length; j++) {
        byteNumbers[j] = byteCharacters.charCodeAt(j);
      }
      blob = new Blob([new Uint8Array(byteNumbers)], { type: item.mimeType || 'application/octet-stream' });
    } else {
      return;
    }

    const filename = item.relativePath.split('/').pop() || 'file';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyText = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const renderCategoryIcon = (category: AssetCategory) => {
    switch (category) {
      case 'html': return <FileText className="w-3.5 h-3.5 text-blue-400" />;
      case 'css': return <FileCode className="w-3.5 h-3.5 text-blue-400" />;
      case 'js': return <FileCode className="w-3.5 h-3.5 text-blue-400" />;
      case 'image': return <ImageIcon className="w-3.5 h-3.5 text-zinc-400" />;
      case 'font': return <Type className="w-3.5 h-3.5 text-zinc-400" />;
      case 'media': return <Film className="w-3.5 h-3.5 text-zinc-400" />;
      default: return <FileText className="w-3.5 h-3.5 text-zinc-400" />;
    }
  };

  return (
    <div className="flex flex-col h-full bg-zinc-950 overflow-hidden">
      {/* Search and Category Filter Toolbar */}
      <div className="p-4 bg-zinc-900 border-b border-zinc-800 space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search files by name or path..."
              className="w-full pl-9 pr-4 py-1.5 bg-zinc-950 border border-zinc-800 rounded-lg text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="text-xs text-zinc-400 font-mono tabular-nums">
            Showing <span className="text-white font-bold">{filtered.length}</span> of {allItems.length} files
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-zinc-950 border border-zinc-800 rounded-lg">
          {[
            { id: 'all', label: 'All Files' },
            { id: 'html', label: 'HTML' },
            { id: 'css', label: 'CSS' },
            { id: 'js', label: 'JS' },
            { id: 'image', label: 'Images' },
            { id: 'font', label: 'Fonts' },
            { id: 'media', label: 'Media' },
            { id: 'other', label: 'Other' },
          ].map((cat) => {
            const count = categoryCounts[cat.id] || 0;
            if (cat.id !== 'all' && count === 0) return null;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  selectedCategory === cat.id
                    ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
                }`}
              >
                <span>{cat.label}</span>
                <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                  ({count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Data Grid */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-zinc-900 sticky top-0 z-10 border-b border-zinc-800 text-zinc-400 font-medium select-none">
            <tr>
              <th className="py-2.5 px-4">Local File Path</th>
              <th className="py-2.5 px-3">Original URL</th>
              <th className="py-2.5 px-3">Category</th>
              <th className="py-2.5 px-3">MIME Type</th>
              <th className="py-2.5 px-3 text-right">Size</th>
              <th className="py-2.5 px-3 text-center">Status</th>
              <th className="py-2.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60 font-mono text-zinc-300">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-zinc-500 font-sans">
                  No files found matching your search.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr
                  key={item.id}
                  className="hover:bg-zinc-900/60 transition-colors h-[38px] group"
                >
                  {/* Local Path */}
                  <td className="py-2 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-2 max-w-[280px]">
                      {renderCategoryIcon(item.category)}
                      <span className="text-zinc-100 truncate font-medium" title={item.relativePath}>
                        {item.relativePath}
                      </span>
                    </div>
                  </td>

                  {/* Original URL */}
                  <td className="py-2 px-3 whitespace-nowrap max-w-[220px]">
                    <a
                      href={item.originalUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="text-zinc-500 hover:text-blue-400 transition-colors truncate flex items-center gap-1 group-hover:text-zinc-300"
                      title={item.originalUrl}
                    >
                      <span className="truncate">{item.originalUrl}</span>
                      <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 shrink-0" />
                    </a>
                  </td>

                  {/* Category */}
                  <td className="py-2 px-3 whitespace-nowrap font-sans text-zinc-400 uppercase text-[11px]">
                    {item.category}
                  </td>

                  {/* MIME */}
                  <td className="py-2 px-3 whitespace-nowrap text-zinc-400 truncate max-w-[140px]" title={item.mimeType}>
                    {item.mimeType || 'unknown'}
                  </td>

                  {/* Size */}
                  <td className="py-2 px-3 whitespace-nowrap text-right tabular-nums text-zinc-200">
                    {item.sizeBytes ? formatBytes(item.sizeBytes) : '-'}
                  </td>

                  {/* Status */}
                  <td className="py-2 px-3 whitespace-nowrap text-center">
                    {item.skipped ? (
                      <span
                        className="text-[10px] font-semibold text-amber-300 bg-amber-950/60 border border-amber-800/60 px-1.5 py-0.5 rounded cursor-help"
                        title={item.skipReason || 'Asset excluded due to size threshold'}
                      >
                        Skipped
                      </span>
                    ) : (
                      <span
                        className={`font-semibold tabular-nums ${
                          item.status === 200 || item.status === 0
                            ? 'text-emerald-400'
                            : item.status >= 400
                            ? 'text-red-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {item.status || 200}
                      </span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="py-2 px-4 whitespace-nowrap text-right font-sans">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => setPreviewModalAsset(item)}
                        title="View Asset"
                        className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      {item.isText && onOpenCodeViewer && (
                        <button
                          onClick={() => onOpenCodeViewer(item.relativePath)}
                          title="Open Code"
                          className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-blue-400 transition-colors cursor-pointer"
                        >
                          <FileCode className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        onClick={() => handleDownloadSingle(item)}
                        title="Download File"
                        className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-blue-400 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Preview Modal */}
      {previewModalAsset && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-800">
              <div className="flex items-center gap-2 truncate">
                {renderCategoryIcon(previewModalAsset.category)}
                <span className="font-mono text-sm text-white font-semibold truncate">
                  {previewModalAsset.relativePath}
                </span>
                <span className="text-zinc-600">·</span>
                <span className="text-xs text-zinc-400 font-mono tabular-nums">
                  {previewModalAsset.sizeBytes ? formatBytes(previewModalAsset.sizeBytes) : ''}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {previewModalAsset.textContent && (
                  <button
                    onClick={() => handleCopyText(previewModalAsset.textContent || '')}
                    className="flex items-center gap-1 px-2.5 py-1 text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg transition-colors"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-blue-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                )}
                <button
                  onClick={() => setPreviewModalAsset(null)}
                  className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 bg-zinc-950">
              {previewModalAsset.category === 'image' && (
                <div className="flex flex-col items-center justify-center min-h-[300px]">
                  {previewModalAsset.base64Data ? (
                    <img
                      src={`data:${previewModalAsset.mimeType || 'image/png'};base64,${previewModalAsset.base64Data}`}
                      alt={previewModalAsset.relativePath}
                      className="max-h-[60vh] max-w-full object-contain rounded border border-zinc-800"
                    />
                  ) : (
                    <img
                      src={`/api/proxy?url=${encodeURIComponent(previewModalAsset.originalUrl)}`}
                      alt={previewModalAsset.relativePath}
                      className="max-h-[60vh] max-w-full object-contain rounded border border-zinc-800"
                    />
                  )}
                  <p className="text-xs text-zinc-500 mt-3 font-mono">
                    {previewModalAsset.originalUrl}
                  </p>
                </div>
              )}

              {(previewModalAsset.category === 'html' ||
                previewModalAsset.category === 'css' ||
                previewModalAsset.category === 'js' ||
                previewModalAsset.isText) && (
                <pre className="font-mono text-xs text-zinc-300 bg-zinc-900/60 p-4 rounded-lg overflow-x-auto whitespace-pre-wrap max-h-[65vh]">
                  {previewModalAsset.textContent || 'No text content available.'}
                </pre>
              )}

              {previewModalAsset.category !== 'image' &&
                !previewModalAsset.isText && (
                  <div className="flex flex-col items-center justify-center p-8 text-center text-zinc-400">
                    <FileText className="w-12 h-12 text-zinc-600 mb-2" />
                    <p className="text-sm font-semibold text-zinc-300">Binary File</p>
                    <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                      {previewModalAsset.mimeType}
                    </p>
                    <button
                      onClick={() => handleDownloadSingle(previewModalAsset)}
                      className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download File</span>
                    </button>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
