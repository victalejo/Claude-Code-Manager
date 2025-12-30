'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Activity, Cpu, HardDrive } from 'lucide-react';

export function Header() {
  const [stats, setStats] = useState({
    cpu: 0,
    memory: 0,
    activeSessions: 0,
    totalSessions: 0,
  });

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await api.getSystemStats();
        if (response.success && response.data) {
          setStats(response.data);
        }
      } catch (error) {
        console.error('Error fetching stats:', error);
      }
    };

    fetchStats();
    const interval = setInterval(fetchStats, 5000);

    return () => clearInterval(interval);
  }, []);

  return (
    <header className="border-b border-border bg-background px-6 py-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Claude Code Manager</h1>
          <p className="text-sm text-muted-foreground">
            Gestiona múltiples sesiones en paralelo
          </p>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm">
              <span className="font-medium">{stats.cpu}%</span> CPU
            </span>
          </div>

          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm">
              <span className="font-medium">{stats.memory}%</span> RAM
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm">
              <span className="font-medium">
                {stats.activeSessions}/{stats.totalSessions}
              </span>{' '}
              Sesiones
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
