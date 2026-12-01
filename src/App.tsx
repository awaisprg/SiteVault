import React, { useState, useRef, useCallback } from 'react';
import {
  CrawlConfig,
  CrawledAsset,
  CrawledPage,
  CrawlStats,
  CrawlStatus,
  LogEntry,
  MetaInjectionConfig,
  StudioTab,
} from './types/crawler';
import { CrawlerEngine } from './utils/crawlerEngine';
import { createDefaultMetaConfig, extractMetaFromHtml } from './utils/metaInjector';
import { Header } from './components/Header';
import { CrawlForm } from './components/CrawlForm';
import { PreviewPanel } from './components/PreviewPanel';
import { AssetInspector } from './components/AssetInspector';
import { MetaInjectorPanel } from './components/MetaInjectorPanel';
import { CodeViewer } from './components/CodeViewer';
import { StructureGraph } from './components/StructureGraph';
import { CrawlLogPanel } from './components/CrawlLogPanel';
import { CheckCircle2, Download, AlertCircle, FileCode, Layers, Terminal } from 'lucide-react';

export default function App() {
  const [config, setConfig] = useState<CrawlConfig>({
    rootUrl: '',
    maxDepth: 2,
    includeImages: true,
    includeStyles: true,
    includeScripts: true,
    includeFonts: true,
    quickExportBundle: 'full',
    maxAssetSizeMB: 10,
  });

  const [status, setStatus] = useState<CrawlStatus>('idle');
  const [stats, setStats] = useState<CrawlStats>({
    pagesDiscovered: 0,
    pagesCrawled: 0,
    assetsDiscovered: 0,
    assetsDownloaded: 0,
    totalBytes: 0,
    startTime: 0,
    currentAction: 'Idle',
  });

  const [pages, setPages] = useState<CrawledPage[]>([]);
  const [assets, setAssets] = useState<CrawledAsset[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const [activeTab, setActiveTab] = useState<StudioTab>('preview');
  const [detailSubTab, setDetailSubTab] = useState<'code' | 'structure' | 'logs'>('code');
  const [selectedPageId, setSelectedPageId] = useState<string>('');
  const [codeViewerPath, setCodeViewerPath] = useState<string>('');
  const [showHeroMode, setShowHeroMode] = useState<boolean>(true);

  const [isExportingZip, setIsExportingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [metaConfig, setMetaConfig] = useState<MetaInjectionConfig>(() => createDefaultMetaConfig());
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  const engineRef = useRef<CrawlerEngine | null>(null);

  const showToast = useCallback((type: 'success' | 'info' | 'error', text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => {
      setToastMessage((cur) => (cur?.text === text ? null : cur));
    }, 4500);
  }, []);

  const handleStartCrawl = useCallback(async () => {
    if (!config.rootUrl) return;

    engineRef.current?.dispose();
    const engine = new CrawlerEngine(config);
    engineRef.current = engine;

    engine.onUpdate = () => {
      setStatus(engine.getStatus());
      setStats({ ...engine.getStats() });
      const currentPages = engine.getPages();
      setPages([...currentPages]);
      setAssets([...engine.getAssets()]);
      setLogs([...engine.getLogs()]);

      if (currentPages.length > 0) {
        setSelectedPageId((prev) => prev || currentPages[0].id);
      }
    };

    engine.onLog = (entry) => {
      if (entry.type === 'error') {
        showToast('error', entry.message);
      }
    };

    setSelectedPageId('');
    const freshMeta = createDefaultMetaConfig();
    setMetaConfig(freshMeta);
    engine.setMetaConfig(freshMeta);

    setStatus('crawling');
    showToast('info', `Connecting to ${config.rootUrl}...`);

    await engine.start();

    const capturedPages = engine.getPages();
    if (capturedPages.length > 0) {
      const extracted = extractMetaFromHtml(capturedPages[0].rawHtml, capturedPages[0].url || config.rootUrl);
      setMetaConfig(extracted);
      engine.setMetaConfig(extracted);
    }

    if (engine.getStatus() === 'completed') {
      showToast('success', `Website downloaded! ${capturedPages.length} pages captured.`);
      setShowHeroMode(false);
      setActiveTab('preview');
    }
  }, [config, showToast]);

  const handlePauseCrawl = useCallback(() => {
    engineRef.current?.pause();
    setStatus('paused');
    showToast('info', 'Download paused');
  }, [showToast]);

  const handleResumeCrawl = useCallback(() => {
    engineRef.current?.resume();
    setStatus('crawling');
    showToast('info', 'Download resumed');
  }, [showToast]);

  const handleCancelCrawl = useCallback(() => {
    engineRef.current?.cancel();
    setStatus('cancelled');
    showToast('info', 'Download stopped');
  }, [showToast]);

  const handleExportZip = useCallback(async () => {
    if (!engineRef.current || pages.length === 0) {
      showToast('error', 'No website downloaded yet to export.');
      return;
    }

    try {
      setIsExportingZip(true);
      setZipProgress(0);

      const zipBlob = await engineRef.current.generateZip((progress) => {
        setZipProgress(progress);
      });

      let domain = 'website';
      try {
        domain = new URL(config.rootUrl).hostname.replace(/[^a-zA-Z0-9.-]/g, '_');
      } catch {}

      const timestamp = new Date().toISOString().slice(0, 10);
      const downloadName = `${domain}-offline-archive-${timestamp}.zip`;

      const blobUrl = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = downloadName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);

      showToast(
        'success',
        metaConfig.enabled
          ? `Downloaded "${downloadName}" with custom Meta & SEO tags!`
          : `Downloaded "${downloadName}" successfully!`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast('error', `Failed to export ZIP: ${msg}`);
    } finally {
      setIsExportingZip(false);
      setZipProgress(0);
    }
  }, [config.rootUrl, metaConfig.enabled, pages.length, showToast]);

  const handleMetaConfigChange = useCallback((next: MetaInjectionConfig) => {
    setMetaConfig(next);
    engineRef.current?.setMetaConfig(next);
  }, []);

  const handleOpenCodeViewer = useCallback((filePath: string) => {
    setCodeViewerPath(filePath);
    setDetailSubTab('code');
    setActiveTab('code');
  }, []);

  const handleNewDownload = useCallback(() => {
    setShowHeroMode(true);
  }, []);

  const hasArchive = pages.length > 0;
  const isCenteredHeroView = !hasArchive || showHeroMode;

  return (
    <div className="flex flex-col h-screen w-full bg-zinc-950 text-zinc-100 overflow-hidden font-sans">
      {/* Header */}
      <Header
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setShowHeroMode(false);
        }}
        hasArchive={hasArchive}
        onExportZip={handleExportZip}
        onNewDownload={handleNewDownload}
        isExportingZip={isExportingZip}
        zipProgress={zipProgress}
      />

      {/* Main Content Area */}
      <main className="flex-1 overflow-hidden relative flex flex-col">
        {isCenteredHeroView ? (
          /* CENTERED HERO DOWNLOADER (Requested by User for High Visibility) */
          <div className="flex-1 overflow-auto flex flex-col justify-center items-center">
            <CrawlForm
              config={config}
              status={status}
              stats={stats}
              onConfigChange={setConfig}
              onStartCrawl={handleStartCrawl}
              onPauseCrawl={handlePauseCrawl}
              onResumeCrawl={handleResumeCrawl}
              onCancelCrawl={handleCancelCrawl}
              onExportZip={handleExportZip}
              hasArchive={hasArchive}
              isExportingZip={isExportingZip}
              isHero={true}
              onViewPreview={() => {
                setShowHeroMode(false);
                setActiveTab('preview');
              }}
              onOpenMetaInjector={() => {
                setShowHeroMode(false);
                setActiveTab('seo');
              }}
            />
          </div>
        ) : (
          /* STUDIO WORKSPACE (With Compact Downloader at Top) */
          <div className="flex-1 overflow-hidden flex flex-col">
            {/* Compact top downloader bar */}
            <CrawlForm
              config={config}
              status={status}
              stats={stats}
              onConfigChange={setConfig}
              onStartCrawl={handleStartCrawl}
              onPauseCrawl={handlePauseCrawl}
              onResumeCrawl={handleResumeCrawl}
              onCancelCrawl={handleCancelCrawl}
              onExportZip={handleExportZip}
              hasArchive={hasArchive}
              isExportingZip={isExportingZip}
              isHero={false}
            />

            {/* Studio Views */}
            <div className="flex-1 overflow-hidden flex flex-col">
              {/* Primary View: Live Interactive Website Preview */}
              {activeTab === 'preview' && (
                <PreviewPanel
                  pages={pages}
                  assets={assets}
                  selectedPageId={selectedPageId || pages[0]?.id}
                  onSelectPage={setSelectedPageId}
                  onExportZip={handleExportZip}
                />
              )}

              {/* Files & Assets Explorer */}
              {activeTab === 'assets' && (
                <AssetInspector
                  pages={pages}
                  assets={assets}
                  onOpenCodeViewer={handleOpenCodeViewer}
                />
              )}

              {/* Dynamic Meta-Tag & SEO Injector */}
              {activeTab === 'seo' && (
                <MetaInjectorPanel
                  pages={pages}
                  rootUrl={config.rootUrl}
                  metaConfig={metaConfig}
                  onMetaConfigChange={handleMetaConfigChange}
                  onExportZip={handleExportZip}
                  onInspectCode={handleOpenCodeViewer}
                  isExportingZip={isExportingZip}
                  zipProgress={zipProgress}
                />
              )}

              {/* Code & Advanced Technical Details */}
              {(activeTab === 'code' || activeTab === 'structure' || activeTab === 'logs') && (
                <div className="flex-1 overflow-hidden flex flex-col bg-zinc-950">
                  <div className="flex items-center gap-2 px-6 py-2 bg-zinc-900 border-b border-zinc-800 text-xs">
                    <span className="text-zinc-500 font-medium mr-2">Details:</span>
                    <button
                      onClick={() => setDetailSubTab('code')}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-md transition-colors cursor-pointer ${
                        detailSubTab === 'code'
                          ? 'bg-zinc-800 text-blue-400 font-semibold'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <FileCode className="w-3.5 h-3.5" />
                      <span>Source Code</span>
                    </button>
                    <button
                      onClick={() => setDetailSubTab('structure')}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-md transition-colors cursor-pointer ${
                        detailSubTab === 'structure'
                          ? 'bg-zinc-800 text-blue-400 font-semibold'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Site Tree</span>
                    </button>
                    <button
                      onClick={() => setDetailSubTab('logs')}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-md transition-colors cursor-pointer ${
                        detailSubTab === 'logs'
                          ? 'bg-zinc-800 text-blue-400 font-semibold'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Terminal className="w-3.5 h-3.5" />
                      <span>Log ({logs.length})</span>
                    </button>
                  </div>

                  <div className="flex-1 overflow-hidden">
                    {detailSubTab === 'code' && (
                      <CodeViewer
                        pages={pages}
                        assets={assets}
                        initialFilePath={codeViewerPath}
                      />
                    )}

                    {detailSubTab === 'structure' && (
                      <StructureGraph
                        pages={pages}
                        onSelectPage={setSelectedPageId}
                        onOpenPreview={(id) => {
                          setSelectedPageId(id);
                          setActiveTab('preview');
                        }}
                      />
                    )}

                    {detailSubTab === 'logs' && (
                      <CrawlLogPanel
                        logs={logs}
                        onClearLogs={() => setLogs([])}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Floating Toast Notification */}
        {toastMessage && (
          <div
            className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl border shadow-2xl text-xs font-medium transition-all animate-in fade-in slide-in-from-bottom-2 ${
              toastMessage.type === 'success'
                ? 'bg-zinc-900 border-zinc-700 text-blue-300'
                : toastMessage.type === 'error'
                ? 'bg-zinc-900 border-red-500/40 text-red-300'
                : 'bg-zinc-900 border-zinc-800 text-zinc-200'
            }`}
          >
            {toastMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />}
            {toastMessage.type === 'error' && <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />}
            {toastMessage.type === 'info' && <Download className="w-4 h-4 text-blue-400 shrink-0" />}
            <span>{toastMessage.text}</span>
          </div>
        )}
      </main>
    </div>
  );
}
