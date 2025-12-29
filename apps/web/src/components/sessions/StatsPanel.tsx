'use client';

import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { DollarSign, MessageSquare, Zap, AlertTriangle, Clock, RefreshCw } from 'lucide-react';
import type { SessionStats } from '@claude-manager/shared';

interface StatsPanelProps {
  sessionId: string;
}

export function StatsPanel({ sessionId }: StatsPanelProps) {
  const [stats, setStats] = useState<SessionStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
    // Poll for updates every 10 seconds
    const interval = setInterval(loadStats, 10000);
    return () => clearInterval(interval);
  }, [sessionId]);

  const loadStats = async () => {
    try {
      const response = await api.getSessionStats(sessionId);
      if (response.success) {
        setStats(response.data);
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCost = (cost: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 4,
    }).format(cost);
  };

  const formatDuration = (start?: Date, end?: Date) => {
    if (!start) return 'N/A';

    const endTime = end || new Date();
    const startTime = new Date(start);
    const duration = endTime.getTime() - startTime.getTime();

    const hours = Math.floor(duration / (1000 * 60 * 60));
    const minutes = Math.floor((duration % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((duration % (1000 * 60)) / 1000);

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    } else {
      return `${seconds}s`;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="rounded-md border border-border p-8 text-center text-muted-foreground">
        No stats available for this session
      </div>
    );
  }

  const statCards = [
    {
      icon: DollarSign,
      label: 'Total Cost',
      value: formatCost(stats.totalCostUsd),
      color: 'text-green-500',
      bgColor: 'bg-green-500/10',
    },
    {
      icon: Zap,
      label: 'Total Tokens',
      value: stats.totalTokens.toLocaleString(),
      color: 'text-blue-500',
      bgColor: 'bg-blue-500/10',
    },
    {
      icon: MessageSquare,
      label: 'Messages',
      value: stats.totalMessages,
      color: 'text-purple-500',
      bgColor: 'bg-purple-500/10',
    },
    {
      icon: Zap,
      label: 'Tool Calls',
      value: stats.totalToolCalls,
      color: 'text-yellow-500',
      bgColor: 'bg-yellow-500/10',
    },
    {
      icon: AlertTriangle,
      label: 'Errors',
      value: stats.totalErrors,
      color: 'text-red-500',
      bgColor: 'bg-red-500/10',
    },
    {
      icon: Clock,
      label: 'Duration',
      value: formatDuration(stats.startTime, stats.endTime),
      color: 'text-indigo-500',
      bgColor: 'bg-indigo-500/10',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">Session Statistics</h3>
          <p className="text-sm text-muted-foreground">
            Track costs, usage, and performance metrics
          </p>
        </div>
        <button
          onClick={loadStats}
          className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="flex items-start gap-4 rounded-lg border border-border bg-card p-4"
            >
              <div className={`rounded-md p-2 ${stat.bgColor}`}>
                <Icon className={`h-5 w-5 ${stat.color}`} />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
                <p className="text-2xl font-bold">{stat.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Cost Breakdown */}
      <div className="rounded-lg border border-border bg-card p-4">
        <h4 className="mb-3 text-sm font-semibold">Cost Breakdown</h4>
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Average cost per message:</span>
            <span className="font-medium">
              {stats.totalMessages > 0
                ? formatCost(stats.totalCostUsd / stats.totalMessages)
                : '$0.0000'}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Average cost per token:</span>
            <span className="font-medium">
              {stats.totalTokens > 0
                ? formatCost(stats.totalCostUsd / stats.totalTokens)
                : '$0.0000'}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Average tokens per message:</span>
            <span className="font-medium">
              {stats.totalMessages > 0
                ? Math.round(stats.totalTokens / stats.totalMessages)
                : 0}
            </span>
          </div>
        </div>
      </div>

      {/* Session Timeline */}
      <div className="rounded-lg border border-border bg-card p-4">
        <h4 className="mb-3 text-sm font-semibold">Session Timeline</h4>
        <div className="space-y-2 text-sm">
          {stats.startTime && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Started:</span>
              <span className="font-medium">
                {new Date(stats.startTime).toLocaleString()}
              </span>
            </div>
          )}
          {stats.endTime && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Ended:</span>
              <span className="font-medium">
                {new Date(stats.endTime).toLocaleString()}
              </span>
            </div>
          )}
          {!stats.endTime && stats.startTime && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Status:</span>
              <span className="font-medium text-green-500">Active</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
