'use client';

import { SessionCard } from '@/components/sessions/SessionCard';

export function SessionGrid() {
  // Por ahora, mostrar un mensaje de placeholder
  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      <div className="col-span-full text-center text-muted-foreground">
        <p className="mb-2">No hay sesiones activas</p>
        <p className="text-sm">
          Crea un proyecto y una sesión desde el sidebar para empezar
        </p>
      </div>
    </div>
  );
}
