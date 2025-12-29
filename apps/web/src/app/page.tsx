'use client';

import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { SessionGrid } from '@/components/layout/SessionGrid';

export default function Home() {
  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Sidebar */}
      <Sidebar />

      {/* Main Content */}
      <div className="flex flex-1 flex-col">
        {/* Header */}
        <Header />

        {/* Session Grid */}
        <main className="flex-1 overflow-auto p-6">
          <SessionGrid />
        </main>
      </div>
    </div>
  );
}
