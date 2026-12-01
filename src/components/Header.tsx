import React from 'react';
import { StudioTab } from '../types/crawler';
import { Download, Eye, FolderArchive, Code, Globe, Plus, Tags } from 'lucide-react';

interface HeaderProps {
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  hasArchive: boolean;
  onExportZip: () => void;
  onNewDownload?: () => void;
  isExportingZip: boolean;
  zipProgress: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  hasArchive,
  onExportZip,
  onNewDownload,
  isExportingZip,
  zipProgress,
}) => {
  return (
    <header className="flex items-center justify-between gap-4 px-5 py-3 bg-zinc-900 border-b border-zinc-800 sticky top-0 z-40">
      {/* Brand */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm">
          <Globe className="w-4 h-4" />
        </div>
        <div>
          <span className="text-base font-bold tracking-tight text-white block leading-tight">
            SiteVault
          </span>
          <span className="text-[11px] text-zinc-400 block leading-tight">
            Website Downloader
          </span>
        </div>
      </div>

      {/* Main Studio Tabs */}
      {hasArchive && (
        <nav className="flex items-center bg-zinc-950 border border-zinc-800 rounded-lg p-0.5 text-xs font-medium">
          <button
            onClick={() => onTabChange('preview')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              activeTab === 'preview'
                ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview</span>
          </button>
          <button
            onClick={() => onTabChange('assets')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'assets'
                ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FolderArchive className="w-3.5 h-3.5" />
            <span>Files & Assets</span>
          </button>
          <button
            onClick={() => onTabChange('seo')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'seo'
                ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Tags className="w-3.5 h-3.5" />
            <span>Meta & SEO</span>
          </button>
          <button
            onClick={() => onTabChange('code')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'code' || activeTab === 'logs' || activeTab === 'structure'
                ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Code className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Code & Logs</span>
            <span className="sm:hidden">Code</span>
          </button>
        </nav>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 shrink-0">
        {hasArchive ? (
          <>
            {onNewDownload && (
              <button
                onClick={onNewDownload}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New Download</span>
              </button>
            )}
            <button
              onClick={onExportZip}
              disabled={isExportingZip}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 active:bg-blue-700 rounded-lg shadow-sm transition-all cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{isExportingZip ? `Packaging (${zipProgress}%)...` : 'Download ZIP'}</span>
            </button>
          </>
        ) : (
          <div className="text-xs text-zinc-500 hidden sm:block">
            100% Offline Archival
          </div>
        )}
      </div>
    </header>
  );
};
