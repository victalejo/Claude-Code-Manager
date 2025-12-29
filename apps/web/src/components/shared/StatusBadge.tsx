import { cn } from '@/lib/utils';
import type { SessionStatus } from '@claude-manager/shared';

interface StatusBadgeProps {
  status: SessionStatus;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const colors = {
    idle: 'bg-gray-500',
    running: 'bg-green-500',
    paused: 'bg-yellow-500',
    error: 'bg-red-500',
  };

  return (
    <span
      className={cn(
        'inline-block h-3 w-3 rounded-full',
        colors[status],
        className
      )}
      title={status}
    />
  );
}
