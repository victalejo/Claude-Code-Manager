'use client';

import { MarkdownViewer } from '@/components/shared/MarkdownViewer';
import type { Plan } from '@claude-manager/shared';

interface PlanViewerProps {
  plan: Plan;
  className?: string;
}

export function PlanViewer({ plan, className }: PlanViewerProps) {
  const getStatusColor = () => {
    switch (plan.status) {
      case 'approved':
        return 'border-green-500 bg-green-50';
      case 'rejected':
        return 'border-red-500 bg-red-50';
      case 'executed':
        return 'border-blue-500 bg-blue-50';
      default:
        return 'border-yellow-500 bg-yellow-50';
    }
  };

  const getStatusLabel = () => {
    switch (plan.status) {
      case 'approved':
        return 'Aprobado';
      case 'rejected':
        return 'Rechazado';
      case 'executed':
        return 'Ejecutado';
      default:
        return 'Pendiente';
    }
  };

  return (
    <div className={`rounded-lg border-2 ${getStatusColor()} p-4 ${className || ''}`}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-lg font-semibold">Plan #{plan.id}</h3>
        <span className="rounded-full px-3 py-1 text-sm font-medium">
          {getStatusLabel()}
        </span>
      </div>

      <div className="prose prose-sm max-w-none">
        <MarkdownViewer content={plan.content} />
      </div>

      {plan.approvedAt && (
        <div className="mt-4 text-xs text-muted-foreground">
          Aprobado: {new Date(plan.approvedAt).toLocaleString()}
        </div>
      )}

      {plan.executedAt && (
        <div className="mt-1 text-xs text-muted-foreground">
          Ejecutado: {new Date(plan.executedAt).toLocaleString()}
        </div>
      )}
    </div>
  );
}
