import React from 'react';
import { CrawledPage } from '../types/crawler';
import { formatBytes } from '../utils/urlHelper';
import { Globe, ArrowRight, FileText, Layers, ExternalLink } from 'lucide-react';

interface StructureGraphProps {
  pages: CrawledPage[];
  onSelectPage: (pageId: string) => void;
  onOpenPreview: (pageId: string) => void;
}

export const StructureGraph: React.FC<StructureGraphProps> = ({
  pages,
  onSelectPage,
  onOpenPreview,
}) => {
  if (pages.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[450px] p-8 text-center bg-zinc-950 text-zinc-500">
        <Layers className="w-12 h-12 text-zinc-700 mb-3" />
        <h3 className="text-base font-semibold text-zinc-300">No Site Structure Yet</h3>
        <p className="text-sm text-zinc-500 max-w-md mt-1">
          Crawled subpages and their link hierarchy will be displayed here.
        </p>
      </div>
    );
  }

  const depthGroups = new Map<number, CrawledPage[]>();
  for (const page of pages) {
    const d = page.depth || 1;
    if (!depthGroups.has(d)) depthGroups.set(d, []);
    depthGroups.get(d)!.push(page);
  }

  const sortedDepths = Array.from(depthGroups.keys()).sort((a, b) => a - b);

  return (
    <div className="flex flex-col h-full bg-zinc-950 p-6 overflow-auto">
      <div className="max-w-5xl mx-auto w-full space-y-6">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Globe className="w-4 h-4 text-blue-400" />
            <span>Site Hierarchy Map</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            {pages.length} crawled HTML pages organized by depth level.
          </p>
        </div>

        <div className="space-y-6">
          {sortedDepths.map((depth) => {
            const groupPages = depthGroups.get(depth) || [];
            return (
              <div key={depth} className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between text-xs border-b border-zinc-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-400" />
                    <span className="font-bold text-white font-mono">
                      {depth === 1 ? 'Root Level (Entry Page)' : `Depth Level ${depth}`}
                    </span>
                    <span className="text-zinc-600">·</span>
                    <span className="text-zinc-400 font-mono tabular-nums">
                      {groupPages.length} {groupPages.length === 1 ? 'page' : 'pages'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {groupPages.map((page) => (
                    <div
                      key={page.id}
                      className="bg-zinc-950 border border-zinc-800 hover:border-zinc-700 rounded-xl p-3.5 space-y-2 transition-all"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 truncate">
                          <FileText className="w-4 h-4 text-blue-400 shrink-0" />
                          <span className="text-xs font-mono font-semibold text-zinc-100 truncate" title={page.relativePath}>
                            {page.relativePath}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-zinc-500 tabular-nums shrink-0">
                          {formatBytes(page.sizeBytes)}
                        </span>
                      </div>

                      <p className="text-xs text-zinc-400 truncate" title={page.title}>
                        {page.title || 'Untitled Page'}
                      </p>

                      <div className="text-[11px] font-mono text-zinc-500 flex items-center justify-between pt-1 border-t border-zinc-900">
                        <span>{page.subpagesDiscovered.length} outgoing links</span>
                        <span>{page.assetsLinked.length} assets</span>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => {
                            onSelectPage(page.id);
                            onOpenPreview(page.id);
                          }}
                          className="flex-1 py-1 px-2 bg-zinc-900 hover:bg-zinc-800 text-blue-400 text-xs font-medium rounded-lg transition-colors text-center cursor-pointer flex items-center justify-center gap-1 border border-zinc-800"
                        >
                          <span>Preview</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <a
                          href={page.url}
                          target="_blank"
                          rel="noreferrer noopener"
                          title="View live original web URL"
                          className="p-1 text-zinc-500 hover:text-zinc-200 rounded-lg bg-zinc-900 hover:bg-zinc-800 transition-colors border border-zinc-800"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
