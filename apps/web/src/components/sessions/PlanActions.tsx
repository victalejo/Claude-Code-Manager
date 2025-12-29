'use client';

import { Check, X, Edit } from 'lucide-react';
import type { Plan } from '@claude-manager/shared';

interface PlanActionsProps {
  plan: Plan;
  onApprove: () => void;
  onReject: () => void;
  onEdit: () => void;
  isProcessing?: boolean;
}

export function PlanActions({
  plan,
  onApprove,
  onReject,
  onEdit,
  isProcessing = false,
}: PlanActionsProps) {
  // Solo mostrar acciones si el plan está pendiente
  if (plan.status !== 'pending') {
    return null;
  }

  return (
    <div className="mt-4 flex gap-2">
      <button
        onClick={onApprove}
        disabled={isProcessing}
        className="flex items-center gap-2 rounded-md bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-50"
        title="Aprobar y ejecutar el plan"
      >
        <Check className="h-4 w-4" />
        Aprobar
      </button>

      <button
        onClick={onEdit}
        disabled={isProcessing}
        className="flex items-center gap-2 rounded-md border border-border px-4 py-2 hover:bg-accent disabled:opacity-50"
        title="Editar el plan antes de aprobar"
      >
        <Edit className="h-4 w-4" />
        Editar
      </button>

      <button
        onClick={onReject}
        disabled={isProcessing}
        className="flex items-center gap-2 rounded-md bg-red-600 px-4 py-2 text-white hover:bg-red-700 disabled:opacity-50"
        title="Rechazar el plan"
      >
        <X className="h-4 w-4" />
        Rechazar
      </button>
    </div>
  );
}
