'use client';

import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { Search, Filter, Download, RefreshCw, AlertCircle, Info, AlertTriangle, Bug } from 'lucide-react';
import type { SessionLog, LogLevel, LogSource } from '@claude-manager/shared';

interface LogsPanelProps {
  sessionId: string;
}

export function LogsPanel({ sessionId }: LogsPanelProps) {
  const [logs, setLogs] = useState<SessionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<LogLevel | ''>('');
  const [sourceFilter, setSourceFilter] = useState<LogSource | ''>('');
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const limit = 50;

  useEffect(() => {
    loadLogs(true);
  }, [sessionId, search, levelFilter, sourceFilter]);

  const loadLogs = async (reset = false) => {
    setLoading(true);
    try {
      const newOffset = reset ? 0 : offset;

      const response = await api.getSessionLogs(sessionId, {
        search: search || undefined,
        level: levelFilter || undefined,
        source: sourceFilter || undefined,
        limit,
        offset: newOffset,
      });

      if (response.success) {
        if (reset) {
          setLogs(response.data.logs);
        } else {
          setLogs([...logs, ...response.data.logs]);
        }
        setHasMore(response.data.hasMore);
        setOffset(newOffset + response.data.logs.length);
      }
    } catch (error) {
      console.error('Error loading logs:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMore = () => {
    loadLogs(false);
  };

  const handleExport = () => {
    const logText = logs
      .map((log) => {
        const timestamp = new Date(log.createdAt).toISOString();
        const metadata = log.metadata ? ` ${JSON.stringify(log.metadata)}` : '';
        return `[${timestamp}] [${log.level.toUpperCase()}] [${log.source}] ${log.message}${metadata}`;
      })
      .join('\n');

    const blob = new Blob([logText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `session-${sessionId}-logs.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getLevelIcon = (level: LogLevel) => {
    switch (level) {
      case 'info':
        return <Info className="h-4 w-4 text-blue-500" />;
      case 'warn':
        return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
      case 'error':
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      case 'debug':
        return <Bug className="h-4 w-4 text-gray-500" />;
    }
  };

  const getLevelBadgeClass = (level: LogLevel) => {
    switch (level) {
      case 'info':
        return 'bg-blue-500/10 text-blue-500';
      case 'warn':
        return 'bg-yellow-500/10 text-yellow-500';
      case 'error':
        return 'bg-red-500/10 text-red-500';
      case 'debug':
        return 'bg-gray-500/10 text-gray-500';
    }
  };

  return (
    <div className="flex h-full flex-col space-y-4">
      {/* Header with Filters */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold">Registros de Sesión</h3>
            <p className="text-sm text-muted-foreground">
              Ver y buscar en los registros de ejecución
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => loadLogs(true)}
              className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent"
            >
              <RefreshCw className="h-4 w-4" />
              Refrescar
            </button>
            <button
              onClick={handleExport}
              disabled={logs.length === 0}
              className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Exportar
            </button>
          </div>
        </div>

        {/* Search and Filters */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Buscar registros..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-md border border-input bg-background py-2 pl-9 pr-3 text-sm"
            />
          </div>

          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value as LogLevel | '')}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="">Todos los Niveles</option>
            <option value="info">Info</option>
            <option value="warn">Advertencia</option>
            <option value="error">Error</option>
            <option value="debug">Debug</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as LogSource | '')}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="">Todas las Fuentes</option>
            <option value="stdout">stdout</option>
            <option value="stderr">stderr</option>
            <option value="system">Sistema</option>
            <option value="tool">Herramienta</option>
          </select>
        </div>
      </div>

      {/* Logs List */}
      <div className="flex-1 overflow-auto rounded-md border border-border bg-black p-4 font-mono text-sm">
        {loading && logs.length === 0 ? (
          <div className="flex items-center justify-center p-8 text-gray-500">
            <RefreshCw className="h-6 w-6 animate-spin" />
          </div>
        ) : logs.length === 0 ? (
          <div className="flex items-center justify-center p-8 text-gray-500">
            Sin registros
          </div>
        ) : (
          <div className="space-y-1">
            {logs.map((log) => (
              <div
                key={log.id}
                className="group flex items-start gap-2 border-b border-gray-800 pb-1"
              >
                {/* Timestamp */}
                <span className="text-gray-600">
                  {new Date(log.createdAt).toLocaleTimeString()}
                </span>

                {/* Level Icon & Badge */}
                <div className="flex items-center gap-1">
                  {getLevelIcon(log.level)}
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-medium ${getLevelBadgeClass(
                      log.level
                    )}`}
                  >
                    {log.level.toUpperCase()}
                  </span>
                </div>

                {/* Source */}
                <span className="text-gray-500">[{log.source}]</span>

                {/* Message */}
                <span className="flex-1 text-gray-300">{log.message}</span>

                {/* Metadata (if exists) */}
                {log.metadata && (
                  <span className="text-xs text-gray-600">
                    {JSON.stringify(log.metadata)}
                  </span>
                )}
              </div>
            ))}

            {/* Load More Button */}
            {hasMore && (
              <button
                onClick={handleLoadMore}
                disabled={loading}
                className="w-full py-3 text-center text-sm text-gray-500 hover:text-gray-300 disabled:opacity-50"
              >
                {loading ? (
                  <RefreshCw className="mx-auto h-4 w-4 animate-spin" />
                ) : (
                  'Cargar Más'
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Footer Stats */}
      <div className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
        <span>Mostrando {logs.length} registros</span>
        {hasMore && <span>Hay más registros disponibles</span>}
      </div>
    </div>
  );
}
