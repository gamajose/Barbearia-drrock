import React from 'react';

const STATUS_STYLES: Record<string, { label: string; classes: string }> = {
  PENDING: { label: 'Pendente', classes: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30' },
  CONFIRMED: { label: 'Confirmado', classes: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  IN_PROGRESS: { label: 'Em atendimento', classes: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  COMPLETED: { label: 'Concluído', classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  CANCELLED: { label: 'Cancelado', classes: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  NO_SHOW: { label: 'Não compareceu', classes: 'bg-orange-500/15 text-orange-300 border-orange-500/30' },
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cfg = STATUS_STYLES[status] || { label: status, classes: 'bg-zinc-800 text-zinc-300 border-zinc-700' };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.classes}`}>
      {cfg.label}
    </span>
  );
};
