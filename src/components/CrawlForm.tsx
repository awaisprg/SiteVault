import React, { useState } from 'react';
import { CrawlConfig, CrawlStats, CrawlStatus, QuickExportBundle } from '../types/crawler';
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
  Layers,
  ArrowRight,
  Activity,
  HardDrive,
  Clock,
  FolderArchive,
  Image as ImageIcon,
  FileCode,
  Package,
  Filter,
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

  const handleSelectExportBundle = (bundle: QuickExportBundle) => {
    if (bundle === 'images-only') {
      onConfigChange({
        ...config,
        quickExportBundle: 'images-only',
        includeImages: true,
        includeStyles: false,
        includeScripts: false,
        includeFonts: false,
      });
    } else if (bundle === 'code-only') {
      onConfigChange({
        ...config,
        quickExportBundle: 'code-only',
        includeImages: false,
        includeStyles: true,
        includeScripts: true,
        includeFonts: false,
      });
    } else {
      onConfigChange({
        ...config,
        quickExportBundle: 'full',
        includeImages: true,
        includeStyles: true,
        includeScripts: true,
        includeFonts: true,
      });
    }
  };

  const currentMode =
    config.maxDepth === 1
      ? 'single'
      : config.maxDepth === 2 && config.maxPages <= 20
      ? 'website'
      : 'deep';

  const exportBundle = config.quickExportBundle || 'full';

  // Compute elapsed time, throughput, and progress percentage
  const elapsedSec = stats.startTime
    ? Math.max(0.1, ((stats.endTime || Date.now()) - stats.startTime) / 1000)
    : 1;

  const throughput = typeof stats.pagesPerSecond === 'number' && stats.pagesPerSecond >= 0
    ? stats.pagesPerSecond
    : stats.pagesCrawled > 0
    ? parseFloat((stats.pagesCrawled / elapsedSec).toFixed(1))
    : 0;

  const targetPages = Math.min(Math.max(stats.pagesDiscovered, 1), config.maxPages);
  const progressPercent = Math.min(100, Math.round((stats.pagesCrawled / targetPages) * 100));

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
        <div className="w-full bg-zinc-900 border border-zinc-700/80 hover:border-zinc-600 rounded-2xl shadow-2xl p-4 sm:p-5 transition-all space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Top row: URL Input, Scope, Actions */}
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
                  className={`h-14 w-14 flex items-center justify-center border rounded-xl transition-colors cursor-pointer shrink-0 ${
                    showAdvanced
                      ? 'bg-blue-600/20 border-blue-500/40 text-blue-400'
                      : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border-zinc-800'
                  }`}
                >
                  <SlidersHorizontal className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* QUICK SETTINGS: EXPORT BUNDLE & ASSET SIZE FILTER */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-zinc-800/80">
              {/* Left: Quick Export Bundle */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs text-zinc-300 font-semibold shrink-0">
                  <Package className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>Bundle:</span>
                </div>
                <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl p-1 shrink-0 text-xs font-medium">
                  <button
                    type="button"
                    disabled={isCrawling || isPaused}
                    onClick={() => handleSelectExportBundle('full')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      exportBundle === 'full'
                        ? 'bg-blue-600 text-white font-semibold shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                    title="Archive all pages, CSS, JS, images, and fonts"
                  >
                    <FolderArchive className="w-3.5 h-3.5" />
                    <span>Full Site</span>
                  </button>
                  <button
                    type="button"
                    disabled={isCrawling || isPaused}
                    onClick={() => handleSelectExportBundle('images-only')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      exportBundle === 'images-only'
                        ? 'bg-blue-600 text-white font-semibold shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                    title="Extract all photos, graphics, and generate an image gallery"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Images Only</span>
                  </button>
                  <button
                    type="button"
                    disabled={isCrawling || isPaused}
                    onClick={() => handleSelectExportBundle('code-only')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      exportBundle === 'code-only'
                        ? 'bg-blue-600 text-white font-semibold shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                    title="Fast code package: HTML structure, CSS stylesheets, and JS scripts"
                  >
                    <FileCode className="w-3.5 h-3.5" />
                    <span>Code Only</span>
                  </button>
                </div>
              </div>

              {/* Right: Asset Size Filter */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="flex items-center gap-1.5 text-xs text-zinc-300 font-semibold shrink-0"
                  title="Exclude assets (like videos or large images) exceeding megabyte threshold to speed up crawling"
                >
                  <Filter className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span>Size Filter:</span>
                </div>
                <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl p-1 shrink-0 text-xs font-medium">
                  {[
                    { label: 'Off', val: 0, title: 'Download all assets without size limit' },
                    { label: '2 MB', val: 2, title: 'Exclude assets > 2 MB' },
                    { label: '5 MB', val: 5, title: 'Exclude assets > 5 MB' },
                    { label: '10 MB', val: 10, title: 'Exclude assets > 10 MB (Recommended)' },
                    { label: '25 MB', val: 25, title: 'Exclude assets > 25 MB' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      disabled={isCrawling || isPaused}
                      onClick={() => onConfigChange({ ...config, maxAssetSizeMB: opt.val })}
                      className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                        (config.maxAssetSizeMB ?? 0) === opt.val
                          ? 'bg-blue-600 text-white font-semibold shadow-sm'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                      title={opt.title}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Optional Settings Drawer */}
            {showAdvanced && (
              <div className="pt-3 border-t border-zinc-800 bg-zinc-950/80 p-4 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs animate-in fade-in">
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
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-zinc-200">Asset Size Filter</span>
                    <span className="text-[11px] font-mono text-blue-400">
                      {config.maxAssetSizeMB && config.maxAssetSizeMB > 0 ? `≤ ${config.maxAssetSizeMB} MB` : 'No Limit'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {[
                      { label: 'Off', val: 0 },
                      { label: '2M', val: 2 },
                      { label: '5M', val: 5 },
                      { label: '10M', val: 10 },
                      { label: '25M', val: 25 },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => onConfigChange({ ...config, maxAssetSizeMB: opt.val })}
                        className={`flex-1 py-1 rounded-md font-mono text-center transition-colors ${
                          (config.maxAssetSizeMB ?? 0) === opt.val
                            ? 'bg-blue-600 text-white font-bold'
                            : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-[10px] text-zinc-500 mt-1 block">
                    Skips heavy files (large videos/images) to speed up crawling.
                  </span>
                </div>

                <div>
                  <span className="font-semibold text-zinc-200 block mb-1">Individual Asset Overrides</span>
                  <div className="flex items-center gap-3 text-zinc-300 pt-1">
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

            {/* ENHANCED REAL-TIME PROGRESS BAR & CRAWLSTATS IN HERO VIEW */}
            {(isCrawling || isPaused) && (
              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 sm:p-5 space-y-3.5 animate-in fade-in">
                {/* Header row with current action & real-time progress percentage */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-800/80 pb-3">
                  <div className="flex items-center gap-2.5 text-xs text-zinc-200 min-w-0">
                    <Loader2 className={`w-4 h-4 text-blue-400 shrink-0 ${isCrawling ? 'animate-spin' : ''}`} />
                    <span className="font-bold text-white shrink-0">
                      {isPaused ? 'Download Paused' : 'Downloading Website'}
                    </span>
                    <span className="text-zinc-600">·</span>
                    <span className="text-zinc-400 truncate max-w-sm font-mono text-[11px]">{stats.currentAction}</span>
                  </div>

                  {/* Real-time progress percentage */}
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <span className="text-xs text-zinc-400">Progress:</span>
                    <span className="font-mono text-base font-bold text-blue-400 tabular-nums">
                      {progressPercent}%
                    </span>
                  </div>
                </div>

                {/* Real-Time Progress Bar */}
                <div className="space-y-1.5">
                  <div className="w-full h-3 bg-zinc-900 rounded-full overflow-hidden p-0.5 border border-zinc-800">
                    <div
                      className="h-full bg-gradient-to-r from-blue-600 via-blue-500 to-blue-400 transition-all duration-300 rounded-full shadow-sm"
                      style={{ width: `${Math.max(4, progressPercent)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-zinc-500 tabular-nums">
                    <span>0%</span>
                    <span>{stats.pagesCrawled} of {targetPages} target pages</span>
                    <span>100%</span>
                  </div>
                </div>

                {/* Real-time CrawlStats Telemetry Grid with Throughput Indicator */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  {/* Throughput Indicator (pages/second) */}
                  <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-2.5 flex items-center gap-2.5 shadow-sm">
                    <div className="w-8 h-8 rounded-lg bg-blue-600/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
                      <Activity className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-semibold text-zinc-500 block leading-tight">Throughput</span>
                      <div className="font-mono text-xs sm:text-sm font-bold text-blue-400 tabular-nums truncate">
                        {throughput} <span className="text-[10px] font-normal text-zinc-400">pages/sec</span>
                      </div>
                    </div>
                  </div>

                  {/* Pages Crawled */}
                  <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-2.5 flex items-center gap-2.5 shadow-sm">
                    <div className="w-8 h-8 rounded-lg bg-zinc-800 text-zinc-300 flex items-center justify-center shrink-0">
                      <Layers className="w-4 h-4 text-blue-400" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-semibold text-zinc-500 block leading-tight">Pages</span>
                      <div className="font-mono text-xs sm:text-sm font-bold text-zinc-200 tabular-nums truncate">
                        {stats.pagesCrawled} <span className="text-[10px] font-normal text-zinc-500">/ {stats.pagesDiscovered}</span>
                      </div>
                    </div>
                  </div>

                  {/* Assets Downloaded */}
                  <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-2.5 flex items-center gap-2.5 shadow-sm">
                    <div className="w-8 h-8 rounded-lg bg-zinc-800 text-zinc-300 flex items-center justify-center shrink-0">
                      <HardDrive className="w-4 h-4 text-zinc-400" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-semibold text-zinc-500 block leading-tight">Assets</span>
                      <div className="font-mono text-xs sm:text-sm font-bold text-zinc-200 tabular-nums truncate">
                        {stats.assetsDownloaded} <span className="text-[10px] font-normal text-zinc-500">saved</span>
                      </div>
                    </div>
                  </div>

                  {/* Total Transferred & Elapsed */}
                  <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-2.5 flex items-center gap-2.5 shadow-sm">
                    <div className="w-8 h-8 rounded-lg bg-zinc-800 text-zinc-300 flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4 text-zinc-400" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-semibold text-zinc-500 block leading-tight">Data / Time</span>
                      <div className="font-mono text-xs sm:text-sm font-bold text-zinc-200 tabular-nums truncate">
                        {formatBytes(stats.totalBytes)} <span className="text-[10px] font-normal text-zinc-500">({Math.floor(elapsedSec)}s)</span>
                      </div>
                    </div>
                  </div>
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
                        ({stats.pagesCrawled} pages · {throughput} pages/sec · {stats.assetsDownloaded} assets · {formatBytes(stats.totalBytes)})
                      </span>
                    </h4>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {exportBundle === 'images-only'
                        ? 'Images extracted into bundle. Includes gallery.html to view photos.'
                        : exportBundle === 'code-only'
                        ? 'Code bundle ready. Open index.html to view offline structure.'
                        : 'Ready to view offline. Open index.html to browse without internet.'}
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
            <span>Full Site, Images-Only or Code-Only Bundles</span>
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
      <form onSubmit={handleSubmit} className="max-w-6xl mx-auto space-y-2.5">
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

          {/* Quick Export Bundle Switcher */}
          <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl p-0.5 shrink-0 text-xs font-medium">
            <button
              type="button"
              disabled={isCrawling || isPaused}
              onClick={() => handleSelectExportBundle('full')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                exportBundle === 'full'
                  ? 'bg-blue-600 text-white font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Full Site Bundle"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>Full</span>
            </button>
            <button
              type="button"
              disabled={isCrawling || isPaused}
              onClick={() => handleSelectExportBundle('images-only')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                exportBundle === 'images-only'
                  ? 'bg-blue-600 text-white font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Images-Only Bundle"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Images</span>
            </button>
            <button
              type="button"
              disabled={isCrawling || isPaused}
              onClick={() => handleSelectExportBundle('code-only')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                exportBundle === 'code-only'
                  ? 'bg-blue-600 text-white font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Code-Only Bundle"
            >
              <FileCode className="w-3.5 h-3.5" />
              <span>Code</span>
            </button>
          </div>

          {/* Size Filter Selector */}
          <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl p-0.5 shrink-0 text-xs font-medium">
            <div className="pl-2 pr-1 text-[11px] text-zinc-500 flex items-center gap-1 select-none" title="Asset size filter">
              <Filter className="w-3 h-3 text-blue-400" />
              <span className="hidden xl:inline">Max:</span>
            </div>
            {[
              { label: 'All', val: 0, title: 'No asset size limit' },
              { label: '2M', val: 2, title: 'Max 2 MB per asset' },
              { label: '5M', val: 5, title: 'Max 5 MB per asset' },
              { label: '10M', val: 10, title: 'Max 10 MB per asset' },
              { label: '25M', val: 25, title: 'Max 25 MB per asset' },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                disabled={isCrawling || isPaused}
                onClick={() => onConfigChange({ ...config, maxAssetSizeMB: opt.val })}
                title={opt.title}
                className={`px-2 py-1.5 rounded-lg transition-colors cursor-pointer text-xs ${
                  (config.maxAssetSizeMB ?? 0) === opt.val
                    ? 'bg-zinc-800 text-blue-400 font-semibold shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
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
              Single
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
              Site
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
              Deep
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

        {/* Real-time Progress Bar and Throughput in Compact View */}
        {(isCrawling || isPaused) && (
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-2 text-zinc-300">
                <Loader2 className={`w-3 h-3 text-blue-400 ${isCrawling ? 'animate-spin' : ''}`} />
                <span className="font-semibold">{isPaused ? 'Paused' : 'Downloading...'}</span>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-500 truncate max-w-xs">{stats.currentAction}</span>
              </div>
              <div className="flex items-center gap-3 font-mono tabular-nums text-zinc-400">
                <span className="text-blue-400 font-bold">{progressPercent}%</span>
                <span className="text-blue-400 flex items-center gap-1">
                  <Activity className="w-3 h-3" />
                  {throughput} pg/s
                </span>
                <span>{stats.pagesCrawled}/{targetPages} pages</span>
                <span>{stats.assetsDownloaded} assets</span>
                <span className="text-zinc-200 font-semibold">{formatBytes(stats.totalBytes)}</span>
              </div>
            </div>
            <div className="w-full h-1.5 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800/80">
              <div
                className="h-full bg-gradient-to-r from-blue-600 to-blue-400 transition-all duration-300 rounded-full"
                style={{ width: `${Math.max(4, progressPercent)}%` }}
              />
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
