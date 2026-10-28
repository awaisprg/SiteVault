import React, { useState } from 'react';
import { LogEntry } from '../types/crawler';
import { Terminal, Trash2, Download, Copy, Check } from 'lucide-react';

interface CrawlLogPanelProps {
  logs: LogEntry[];
  onClearLogs?: () => void;
}

export const CrawlLogPanel: React.FC<CrawlLogPanelProps> = ({ logs, onClearLogs }) => {
  const [filterType, setFilterType] = useState<string>('all');
  const [copied, setCopied] = useState(false);

  const filteredLogs = logs.filter((log) => {
    if (filterType === 'all') return true;
    return log.type === filterType;
  });

  const handleCopyLogs = () => {
    const text = logs
      .map((l) => `[${l.timestamp}] [${l.type.toUpperCase()}] ${l.message} ${l.details || ''}`)
      .join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadLogs = () => {
    const text = logs
      .map((l) => `[${l.timestamp}] [${l.type.toUpperCase()}] ${l.message} ${l.details || ''}`)
      .join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crawl-log-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full bg-zinc-950 font-mono text-xs overflow-hidden">
      {/* Log Header Toolbar */}
      <div className="p-3 bg-zinc-900 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-blue-400" />
          <span className="font-semibold text-white">Event Log</span>
          <span className="text-zinc-600">·</span>
          <span className="text-zinc-400 tabular-nums">{logs.length} events</span>
        </div>

        {/* Filter buttons */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-lg p-0.5">
            {['all', 'success', 'info', 'warn', 'error'].map((type) => (
              <button
                key={type}
                onClick={() => setFilterType(type)}
                className={`px-2 py-0.5 rounded text-[11px] capitalize transition-colors ${
                  filterType === type
                    ? 'bg-zinc-800 text-blue-400 font-bold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {type}
              </button>
            ))}
          </div>

          <button
            onClick={handleCopyLogs}
            title="Copy Logs"
            className="flex items-center gap-1 px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-xs transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-blue-400" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            onClick={handleDownloadLogs}
            title="Download Log File"
            className="p-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          {onClearLogs && (
            <button
              onClick={onClearLogs}
              title="Clear Logs"
              className="p-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-red-400 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Log Feed */}
      <div className="flex-1 overflow-auto p-4 space-y-1.5 select-text">
        {filteredLogs.length === 0 ? (
          <div className="text-center py-12 text-zinc-600 font-sans">
            No events logged yet.
          </div>
        ) : (
          filteredLogs.map((log) => {
            let color = 'text-zinc-300';
            let tagColor = 'text-zinc-400 bg-zinc-900 border border-zinc-800';
            if (log.type === 'success') {
              color = 'text-emerald-300';
              tagColor = 'text-emerald-400 bg-emerald-950/40 border border-emerald-900/60';
            } else if (log.type === 'warn') {
              color = 'text-amber-300';
              tagColor = 'text-amber-400 bg-amber-950/40 border border-amber-900/60';
            } else if (log.type === 'error') {
              color = 'text-red-300';
              tagColor = 'text-red-400 bg-red-950/40 border border-red-900/60';
            } else if (log.type === 'info') {
              color = 'text-zinc-300';
              tagColor = 'text-blue-400 bg-blue-950/30 border border-blue-900/50';
            }

            return (
              <div
                key={log.id}
                className="flex items-start gap-2.5 py-1 px-2 rounded-lg hover:bg-zinc-900/50 transition-colors leading-5"
              >
                <span className="text-zinc-600 tabular-nums shrink-0">{log.timestamp}</span>
                <span className={`text-[10px] uppercase font-bold px-1.5 py-0.2 rounded shrink-0 ${tagColor}`}>
                  {log.type}
                </span>
                <div className="flex-1 min-w-0">
                  <span className={`${color} break-all`}>{log.message}</span>
                  {log.details && (
                    <div className="text-zinc-500 text-[11px] mt-0.5 break-all pl-2 border-l border-zinc-800">
                      {log.details}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
