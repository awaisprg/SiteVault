import React, { useState } from 'react';
import { CrawlConfig, CrawlStats, CrawlStatus } from '../types/crawler';
import { formatBytes } from '../utils/urlHelper';
import {
  Download,
  Pause,
  Play,
  Square,
  Globe,
  SlidersHorizontal,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Layers,
  ArrowRight,
} from 'lucide-react';

interface CrawlFormProps {
  config: CrawlConfig;
  status: CrawlStatus;
  stats: CrawlStats;
  onConfigChange: (config: CrawlConfig) => void;
  onStartCrawl: () => void;
  onPauseCrawl: () => void;
  onResumeCrawl: () => void;
  onCancelCrawl: () => void;
  onExportZip?: () => void;
  hasArchive: boolean;
  isExportingZip?: boolean;
  isHero?: boolean;
  onViewPreview?: () => void;
}

export const CrawlForm: React.FC<CrawlFormProps> = ({
  config,
  status,
  stats,
  onConfigChange,
  onStartCrawl,
  onPauseCrawl,
  onResumeCrawl,
  onCancelCrawl,
  onExportZip,
  hasArchive,
  isExportingZip,
  isHero = false,
  onViewPreview,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const isCrawling = status === 'crawling';
  const isPaused = status === 'paused';
  const isCompleted = status === 'completed';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!config.rootUrl.trim()) return;
    let normalized = config.rootUrl.trim();
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
      onConfigChange({ ...config, rootUrl: normalized });
    }
    onStartCrawl();
  };

  const handleSelectPresetMode = (mode: 'single' | 'website' | 'deep') => {
    if (mode === 'single') {
      onConfigChange({ ...config, maxDepth: 1, maxPages: 1 });
    } else if (mode === 'website') {
      onConfigChange({ ...config, maxDepth: 2, maxPages: 15 });
    } else {
      onConfigChange({ ...config, maxDepth: 3, maxPages: 35 });
    }
  };

  const currentMode =
    config.maxDepth === 1
      ? 'single'
      : config.maxDepth === 2 && config.maxPages <= 20
      ? 'website'
      : 'deep';

  // --- HERO CENTERED VIEW (High Visibility in Center of Screen) ---
  if (isHero) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 my-auto max-w-4xl mx-auto w-full">
        {/* Title & Headline */}
        <div className="text-center space-y-3 mb-8 w-full">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-600/10 border border-blue-500/20 text-blue-400 text-xs font-semibold">
            <Globe className="w-3.5 h-3.5" />
            <span>Website Downloader & Offline Archiver</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white max-w-2xl mx-auto leading-tight">
            Download Any Website from the Internet
          </h1>

          <p className="text-sm sm:text-base text-zinc-400 max-w-lg mx-auto">
            Paste any link below. SiteVault captures all pages, stylesheets, scripts, and images into a self-contained offline ZIP file.
          </p>
        </div>

        {/* The Centered Main Box */}
        <div className="w-full bg-zinc-900 border border-zinc-700/80 hover:border-zinc-600 rounded-2xl shadow-2xl p-3 sm:p-4 transition-all">
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="flex flex-col lg:flex-row items-stretch gap-2.5">
              {/* Large URL Input */}
              <div className="relative flex-1">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-zinc-500">
                  <Globe className="w-5 h-5 text-blue-400" />
                </div>
                <input
                  type="text"
                  value={config.rootUrl}
                  onChange={(e) => onConfigChange({ ...config, rootUrl: e.target.value })}
                  placeholder="Enter any website URL (e.g. https://example.com)..."
                  disabled={isCrawling || isPaused}
                  className="w-full pl-12 pr-4 h-14 bg-zinc-950 border border-zinc-800 rounded-xl text-base text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 transition-all disabled:opacity-60"
                  autoFocus
                />
              </div>

              {/* Scope Selector */}
              <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl p-1 shrink-0 text-xs font-medium h-14">
                <button
                  type="button"
                  disabled={isCrawling || isPaused}
                  onClick={() => handleSelectPresetMode('single')}
                  className={`px-3.5 h-full rounded-lg transition-colors cursor-pointer flex items-center ${
                    currentMode === 'single'
                      ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Single Page
                </button>
                <button
                  type="button"
                  disabled={isCrawling || isPaused}
                  onClick={() => handleSelectPresetMode('website')}
                  className={`px-3.5 h-full rounded-lg transition-colors cursor-pointer flex items-center ${
                    currentMode === 'website'
                      ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Whole Site
                </button>
                <button
                  type="button"
                  disabled={isCrawling || isPaused}
                  onClick={() => handleSelectPresetMode('deep')}
                  className={`px-3.5 h-full rounded-lg transition-colors cursor-pointer flex items-center ${
                    currentMode === 'deep'
                      ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Deep Archive
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                {!isCrawling && !isPaused ? (
                  <button
                    type="submit"
                    disabled={!config.rootUrl.trim()}
                    className="w-full lg:w-auto h-14 flex items-center justify-center gap-2 px-7 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold text-base rounded-xl shadow-lg shadow-blue-600/25 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-5 h-5" />
                    <span>Download Website</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2 w-full lg:w-auto h-14">
                    {isCrawling && (
                      <button
                        type="button"
                        onClick={onPauseCrawl}
                        className="flex-1 lg:flex-initial h-full flex items-center justify-center gap-2 px-5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 font-medium text-sm rounded-xl transition-colors cursor-pointer"
                      >
                        <Pause className="w-4 h-4 fill-current text-amber-400" />
                        <span>Pause</span>
                      </button>
                    )}
                    {isPaused && (
                      <button
                        type="button"
                        onClick={onResumeCrawl}
                        className="flex-1 lg:flex-initial h-full flex items-center justify-center gap-2 px-5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/30 font-medium text-sm rounded-xl transition-colors cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Resume</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onCancelCrawl}
                      className="flex-1 lg:flex-initial h-full flex items-center justify-center gap-2 px-5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 font-medium text-sm rounded-xl transition-colors cursor-pointer"
                    >
                      <Square className="w-4 h-4 fill-current text-red-400" />
                      <span>Stop</span>
                    </button>
                  </div>
                )}

                {/* Advanced Options Toggle */}
                <button
                  type="button"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  title="Customize download settings"
                  className="h-14 w-14 flex items-center justify-center bg-zinc-950 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800 rounded-xl transition-colors cursor-pointer shrink-0"
                >
                  <SlidersHorizontal className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Optional Settings Drawer */}
            {showAdvanced && (
              <div className="pt-3 border-t border-zinc-800 bg-zinc-950/80 p-4 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs animate-in fade-in">
                <div>
                  <span className="font-semibold text-zinc-200 block mb-1">Max Subpage Limit</span>
                  <div className="flex items-center gap-1.5">
                    {[1, 5, 15, 30, 60].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => onConfigChange({ ...config, maxPages: num })}
                        className={`flex-1 py-1 rounded-md font-mono text-center transition-colors ${
                          config.maxPages === num
                            ? 'bg-blue-600 text-white font-bold'
                            : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="font-semibold text-zinc-200 block mb-1">Crawl Depth</span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onConfigChange({ ...config, maxDepth: d })}
                        className={`flex-1 py-1 rounded-md font-mono text-center transition-colors ${
                          config.maxDepth === d
                            ? 'bg-blue-600 text-white font-bold'
                            : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                        }`}
                      >
                        {d === 1 ? 'L1' : `L${d}`}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="font-semibold text-zinc-200 block mb-1">Included Assets</span>
                  <div className="flex items-center gap-3 text-zinc-300">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.includeImages}
                        onChange={(e) => onConfigChange({ ...config, includeImages: e.target.checked })}
                        className="accent-blue-600 rounded"
                      />
                      <span>Images</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.includeStyles}
                        onChange={(e) => onConfigChange({ ...config, includeStyles: e.target.checked })}
                        className="accent-blue-600 rounded"
                      />
                      <span>Styles</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.includeScripts}
                        onChange={(e) => onConfigChange({ ...config, includeScripts: e.target.checked })}
                        className="accent-blue-600 rounded"
                      />
                      <span>Scripts</span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Live Progress Bar when crawling */}
            {isCrawling && (
              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-2.5 animate-in fade-in">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-zinc-200">
                    <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
                    <span className="font-semibold">Downloading Website...</span>
                    <span className="text-zinc-600">·</span>
                    <span className="text-zinc-400 truncate max-w-xs">{stats.currentAction}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-zinc-400">
                    <span>{stats.pagesCrawled} pages</span>
                    <span>{stats.assetsDownloaded} assets</span>
                    <span className="text-blue-400 font-bold">{formatBytes(stats.totalBytes)}</span>
                  </div>
                </div>
                <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-all duration-300 rounded-full"
                    style={{
                      width: `${
                        stats.pagesDiscovered > 0
                          ? Math.min(100, Math.round((stats.pagesCrawled / Math.min(stats.pagesDiscovered, config.maxPages)) * 100))
                          : 25
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Completed Notification Box */}
            {isCompleted && hasArchive && (
              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 animate-in fade-in">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <span>Download Complete!</span>
                      <span className="font-mono text-xs font-normal text-zinc-400">
                        ({stats.pagesCrawled} pages · {stats.assetsDownloaded} assets · {formatBytes(stats.totalBytes)})
                      </span>
                    </h4>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Ready to view offline. Open index.html to browse without internet.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  {onViewPreview && (
                    <button
                      type="button"
                      onClick={onViewPreview}
                      className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white font-semibold text-xs rounded-xl transition-all cursor-pointer whitespace-nowrap"
                    >
                      <span>Open Preview</span>
                      <ArrowRight className="w-3.5 h-3.5 text-blue-400" />
                    </button>
                  )}
                  {onExportZip && (
                    <button
                      type="button"
                      onClick={onExportZip}
                      disabled={isExportingZip}
                      className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Download className="w-4 h-4" />
                      <span>{isExportingZip ? 'Packaging...' : 'Download ZIP Archive'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Feature Points below the main box */}
        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-8 text-xs text-zinc-400 mt-8 select-none">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
            <span>Preserves CSS, JS & Images</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
            <span>Rewrites Links for Local Paths</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
            <span>100% Offline Browsing</span>
          </div>
        </div>
      </div>
    );
  }

  // --- COMPACT VIEW (For when user is viewing Preview or Files) ---
  return (
    <div className="bg-zinc-900 border-b border-zinc-800 px-4 sm:px-6 py-3 transition-all">
      <form onSubmit={handleSubmit} className="max-w-5xl mx-auto space-y-2.5">
        <div className="flex flex-col sm:flex-row items-stretch gap-2">
          {/* URL Input */}
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
              <Globe className="w-4 h-4 text-blue-400" />
            </div>
            <input
              type="text"
              value={config.rootUrl}
              onChange={(e) => onConfigChange({ ...config, rootUrl: e.target.value })}
              placeholder="Enter another website URL to download..."
              disabled={isCrawling || isPaused}
              className="w-full pl-10 pr-4 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs sm:text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30 transition-all disabled:opacity-60"
            />
          </div>

          {/* Scope Selector */}
          <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl p-0.5 shrink-0 text-xs font-medium">
            <button
              type="button"
              disabled={isCrawling || isPaused}
              onClick={() => handleSelectPresetMode('single')}
              className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                currentMode === 'single'
                  ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Single Page
            </button>
            <button
              type="button"
              disabled={isCrawling || isPaused}
              onClick={() => handleSelectPresetMode('website')}
              className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                currentMode === 'website'
                  ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Whole Site
            </button>
            <button
              type="button"
              disabled={isCrawling || isPaused}
              onClick={() => handleSelectPresetMode('deep')}
              className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                currentMode === 'deep'
                  ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Deep Archive
            </button>
          </div>

          {/* Action */}
          <div className="flex items-center gap-1.5 shrink-0">
            {!isCrawling && !isPaused ? (
              <button
                type="submit"
                disabled={!config.rootUrl.trim()}
                className="flex items-center justify-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs rounded-xl shadow-sm transition-all disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                {isCrawling && (
                  <button
                    type="button"
                    onClick={onPauseCrawl}
                    className="flex items-center gap-1 px-3 py-1.5 bg-zinc-800 text-zinc-200 border border-zinc-700 font-medium text-xs rounded-xl cursor-pointer"
                  >
                    <Pause className="w-3 h-3 text-amber-400" />
                    <span>Pause</span>
                  </button>
                )}
                {isPaused && (
                  <button
                    type="button"
                    onClick={onResumeCrawl}
                    className="flex items-center gap-1 px-3 py-1.5 bg-blue-600/20 text-blue-400 border border-blue-500/30 font-medium text-xs rounded-xl cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>Resume</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCancelCrawl}
                  className="flex items-center gap-1 px-3 py-1.5 bg-zinc-800 text-zinc-300 border border-zinc-700 font-medium text-xs rounded-xl cursor-pointer"
                >
                  <Square className="w-3 h-3 text-red-400" />
                  <span>Stop</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Progress Bar in Compact View */}
        {isCrawling && (
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-2 text-zinc-300">
                <Loader2 className="w-3 h-3 text-blue-400 animate-spin" />
                <span className="font-semibold">Downloading...</span>
                <span className="text-zinc-500 truncate max-w-xs">{stats.currentAction}</span>
              </div>
              <div className="flex items-center gap-2 font-mono tabular-nums text-zinc-400">
                <span>{stats.pagesCrawled} pages</span>
                <span>{stats.assetsDownloaded} assets</span>
                <span className="text-blue-400 font-bold">{formatBytes(stats.totalBytes)}</span>
              </div>
            </div>
            <div className="w-full h-1 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-300 rounded-full"
                style={{
                  width: `${
                    stats.pagesDiscovered > 0
                      ? Math.min(100, Math.round((stats.pagesCrawled / Math.min(stats.pagesDiscovered, config.maxPages)) * 100))
                      : 25
                  }%`,
                }}
              />
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
