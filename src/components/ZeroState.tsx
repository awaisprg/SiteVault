import React from 'react';
import { ArrowDown, Download, Globe, HardDrive, ShieldCheck } from 'lucide-react';

export const ZeroState: React.FC = () => {
  return (
    <div className="flex-1 overflow-auto bg-zinc-950 p-6 sm:p-12 flex flex-col items-center justify-center">
      <div className="max-w-3xl w-full space-y-8 my-auto text-center">
        {/* Simple Hero Section */}
        <div className="space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-600/10 border border-blue-500/20 text-blue-400 flex items-center justify-center mx-auto shadow-sm">
            <Globe className="w-6 h-6" />
          </div>

          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
            Download Any Website for Offline Use
          </h1>

          <p className="text-sm sm:text-base text-zinc-400 max-w-lg mx-auto">
            Paste any link in the input bar above. SiteVault captures the pages, styles, scripts, and images, and packages everything into an offline ZIP archive.
          </p>
        </div>

        {/* 3 Simple Feature Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-2">
            <div className="w-8 h-8 rounded-lg bg-zinc-800 flex items-center justify-center text-blue-400 font-bold font-mono text-sm">
              1
            </div>
            <h3 className="text-sm font-semibold text-white">Paste URL</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Enter any web link and choose Single Page or Whole Site download.
            </p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-2">
            <div className="w-8 h-8 rounded-lg bg-zinc-800 flex items-center justify-center text-blue-400 font-bold font-mono text-sm">
              2
            </div>
            <h3 className="text-sm font-semibold text-white">Capture Assets</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Downloads all HTML, CSS, JavaScript, and images while rewriting local paths.
            </p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-2">
            <div className="w-8 h-8 rounded-lg bg-zinc-800 flex items-center justify-center text-blue-400 font-bold font-mono text-sm">
              3
            </div>
            <h3 className="text-sm font-semibold text-white">Offline ZIP</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Extract the ZIP file and double-click index.html to browse disconnected.
            </p>
          </div>
        </div>

        {/* Quiet Hint */}
        <div className="text-xs text-zinc-500 flex items-center justify-center gap-1.5 pt-2">
          <ShieldCheck className="w-4 h-4 text-zinc-400" />
          <span>Self-contained local offline packages · Zero tracking · Runs in standard browsers</span>
        </div>
      </div>
    </div>
  );
};
