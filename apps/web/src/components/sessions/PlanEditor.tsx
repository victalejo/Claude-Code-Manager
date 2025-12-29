'use client';

import { useState } from 'react';
import type { Plan } from '@claude-manager/shared';

interface PlanEditorProps {
  plan: Plan;
  onSave: (content: string) => void;
  onCancel: () => void;
}

export function PlanEditor({ plan, onSave, onCancel }: PlanEditorProps) {
  const [content, setContent] = useState(plan.content);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave(content);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-lg font-semibold">Editar Plan #{plan.id}</h3>
        <span className="text-sm text-muted-foreground">Modo edición</span>
      </div>

      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        className="w-full rounded-md border border-input bg-background p-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        rows={20}
        placeholder="Escribe el plan en formato Markdown..."
      />

      <div className="mt-4 flex gap-2">
        <button
          onClick={handleSave}
          disabled={isSaving || content === plan.content}
          className="rounded-md bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {isSaving ? 'Guardando...' : 'Guardar Cambios'}
        </button>
        <button
          onClick={onCancel}
          disabled={isSaving}
          className="rounded-md border border-border px-4 py-2 hover:bg-accent"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
