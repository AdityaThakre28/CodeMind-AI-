import { AlertCircle, CheckCircle2, Clock, Loader2, MinusCircle } from 'lucide-react';
import type { IndexingStatus } from '@codemind/shared';

const STATUS_META: Record<
  IndexingStatus,
  { label: string; className: string; icon: typeof CheckCircle2; spin?: boolean }
> = {
  not_indexed: {
    label: 'Not indexed',
    className: 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--muted-foreground)]',
    icon: MinusCircle,
  },
  queued: {
    label: 'Queued',
    className: 'border-[var(--primary)]/30 bg-[var(--primary)]/10 text-[var(--primary)]',
    icon: Clock,
  },
  indexing: {
    label: 'Indexing',
    className: 'border-[var(--primary)]/30 bg-[var(--primary)]/10 text-[var(--primary)]',
    icon: Loader2,
    spin: true,
  },
  ready: {
    label: 'Ready',
    className: 'border-[var(--success)]/30 bg-[var(--success)]/10 text-[var(--success)]',
    icon: CheckCircle2,
  },
  partial: {
    label: 'Partial',
    className: 'border-[var(--warning)]/30 bg-[var(--warning)]/10 text-[var(--warning)]',
    icon: AlertCircle,
  },
  failed: {
    label: 'Failed',
    className: 'border-[var(--danger)]/30 bg-[var(--danger)]/10 text-[var(--danger)]',
    icon: AlertCircle,
  },
};

export function StatusBadge({ status }: { status: IndexingStatus }) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${meta.className}`}
    >
      <Icon className={`h-3.5 w-3.5 ${meta.spin ? 'animate-spin' : ''}`} />
      <span>{meta.label}</span>
    </span>
  );
}
