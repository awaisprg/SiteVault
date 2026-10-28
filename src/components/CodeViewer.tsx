import React, { useState, useMemo } from 'react';
import { CrawledAsset, CrawledPage } from '../types/crawler';
import { formatBytes } from '../utils/urlHelper';
import {
  FileCode,
  FileText,
  Copy,
  Check,
  Download,
  Search,
  WrapText,
} from 'lucide-react';

interface CodeViewerProps {
  pages: CrawledPage[];
  assets: CrawledAsset[];
  initialFilePath?: string;
}

interface TextFileItem {
  id: string;
  path: string;
  category: string;
  size: number;
  content: string;
}

export const CodeViewer: React.FC<CodeViewerProps> = ({
  pages,
  assets,
  initialFilePath,
}) => {
  const textFiles = useMemo<TextFileItem[]>(() => {
    const list: TextFileItem[] = [];

    for (const p of pages) {
      list.push({
        id: p.id,
        path: p.relativePath,
        category: 'HTML',
        size: p.sizeBytes,
        content: p.rewrittenHtml || p.rawHtml,
      });
    }

    for (const a of assets) {
      if (a.isText && a.textContent) {
        list.push({
          id: a.id,
          path: a.relativePath,
          category: a.category.toUpperCase(),
          size: a.sizeBytes,
          content: a.textContent,
        });
      }
    }

    return list;
  }, [pages, assets]);

  const [selectedPath, setSelectedPath] = useState<string>(() => {
    if (initialFilePath && textFiles.some((f) => f.path === initialFilePath)) {
      return initialFilePath;
    }
    return textFiles[0]?.path || '';
  });

  const [fileSearch, setFileSearch] = useState('');
  const [contentSearch, setContentSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(true);

  const filteredFiles = useMemo(() => {
    if (!fileSearch.trim()) return textFiles;
    const q = fileSearch.toLowerCase();
    return textFiles.filter((f) => f.path.toLowerCase().includes(q) || f.category.toLowerCase().includes(q));
  }, [textFiles, fileSearch]);

  const activeFile = textFiles.find((f) => f.path === selectedPath) || textFiles[0];

  const lines = useMemo(() => {
    if (!activeFile) return [];
    return activeFile.content.split('\n');
  }, [activeFile]);

  const handleCopy = () => {
    if (!activeFile) return;
    navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.path.split('/').pop() || 'file.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (textFiles.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[450px] p-8 text-center bg-zinc-950 text-zinc-500">
        <FileCode className="w-12 h-12 text-zinc-700 mb-3" />
        <h3 className="text-base font-semibold text-zinc-300">No Code Files to Inspect</h3>
        <p className="text-sm text-zinc-500 max-w-md mt-1">
          Downloaded HTML pages and CSS/JS source files will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full bg-zinc-950 overflow-hidden">
      {/* File List Sidebar */}
      <div className="w-72 bg-zinc-900 border-r border-zinc-800 flex flex-col shrink-0">
        <div className="p-3 border-b border-zinc-800 space-y-2">
          <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider block">
            Offline Source Files
          </span>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" />
            <input
              type="text"
              value={fileSearch}
              onChange={(e) => setFileSearch(e.target.value)}
              placeholder="Filter files..."
              className="w-full pl-8 pr-3 py-1 bg-zinc-950 border border-zinc-800 rounded-lg text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {filteredFiles.map((f) => {
            const isSelected = f.path === activeFile?.path;
            return (
              <button
                key={f.path}
                onClick={() => setSelectedPath(f.path)}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between group transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  {f.category === 'HTML' ? (
                    <FileText className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-blue-400' : 'text-zinc-500'}`} />
                  ) : (
                    <FileCode className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-blue-400' : 'text-zinc-500'}`} />
                  )}
                  <span className="truncate font-mono">{f.path}</span>
                </div>
                <span className="font-mono text-[10px] tabular-nums text-zinc-500 shrink-0 ml-1">
                  {formatBytes(f.size)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Code Area */}
      <div className="flex-1 flex flex-col bg-zinc-950 overflow-hidden">
        {activeFile && (
          <>
            <div className="px-5 py-2.5 bg-zinc-900 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-sm text-white font-bold">{activeFile.path}</span>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-400 font-mono tabular-nums">
                  {lines.length} lines
                </span>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-400 font-mono tabular-nums">
                  {formatBytes(activeFile.size)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-zinc-500" />
                  <input
                    type="text"
                    value={contentSearch}
                    onChange={(e) => setContentSearch(e.target.value)}
                    placeholder="Find in file..."
                    className="pl-7 pr-3 py-1 bg-zinc-950 border border-zinc-800 rounded-lg text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-blue-500 w-36"
                  />
                </div>

                <button
                  onClick={() => setWrapLines(!wrapLines)}
                  title="Toggle Word Wrap"
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    wrapLines ? 'bg-zinc-800 text-blue-400' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <WrapText className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1 px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg transition-colors text-xs cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-blue-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>

                <button
                  onClick={handleDownload}
                  className="flex items-center gap-1 px-2.5 py-1 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 rounded-lg transition-colors text-xs cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Download</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto font-mono text-xs flex bg-zinc-950">
              <div className="py-4 pl-3 pr-4 select-none text-right text-zinc-600 bg-zinc-950 border-r border-zinc-800 tabular-nums">
                {lines.map((_, i) => (
                  <div key={i} className="leading-5 h-5">
                    {i + 1}
                  </div>
                ))}
              </div>

              <div className="flex-1 p-4 overflow-x-auto text-zinc-200">
                <pre className={`leading-5 font-mono ${wrapLines ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'}`}>
                  {contentSearch.trim() ? (
                    lines.map((line, idx) => {
                      const match = line.toLowerCase().includes(contentSearch.toLowerCase());
                      return (
                        <div
                          key={idx}
                          className={`h-5 ${match ? 'bg-blue-600/20 text-blue-200' : ''}`}
                        >
                          {line || ' '}
                        </div>
                      );
                    })
                  ) : (
                    activeFile.content
                  )}
                </pre>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
