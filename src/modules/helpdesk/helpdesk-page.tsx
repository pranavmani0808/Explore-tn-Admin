import React, { useEffect, useState } from 'react';
import { DataTable, Column } from '@/components/tables/data-table';
import { staffList, staffUpdate } from '@/lib/staff-api';

const STATUS_STYLE: Record<string, string> = {
  open: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  in_progress: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  resolved: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
};

export const HelpdeskPage: React.FC = () => {
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    staffList<any[]>('queries')
      .then(setTickets)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const setStatus = async (t: any, status: 'in_progress' | 'resolved') => {
    let reply = t.reply ?? null;
    if (status === 'resolved') {
      const note = window.prompt('Resolution note (saved on the ticket; it is not emailed to the traveler):', reply ?? '');
      if (note === null) return;
      reply = note || null;
    }
    try {
      const saved = await staffUpdate('queries', { id: t.id, status, reply });
      setTickets((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const columns: Column<any>[] = [
    {
      key: 'subject',
      header: 'Query',
      render: (t) => (
        <div>
          <p className="font-bold text-white">{t.subject || '(no subject)'}</p>
          <p className="text-[10px] font-mono text-emerald-400">
            {t.user_name || 'Traveler'} {t.user_email && `(${t.user_email})`} · {t.category}
          </p>
          {t.message && <p className="text-[11px] text-zinc-400 max-w-lg whitespace-pre-wrap">{t.message}</p>}
          {t.reply && <p className="text-[11px] text-zinc-500 italic mt-1">Note: {t.reply}</p>}
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (t) => <span className="text-[10px] font-mono uppercase text-zinc-300">{t.priority}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (t) => (
        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border uppercase ${STATUS_STYLE[t.status] || 'bg-zinc-800 text-zinc-300'}`}>
          {String(t.status).replace('_', ' ')}
        </span>
      ),
    },
    {
      key: 'created_at',
      header: 'Received',
      render: (t) => <span className="font-mono text-[11px] text-zinc-400">{new Date(t.created_at).toLocaleString()}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (t) => (
        <div className="flex justify-end gap-1.5 text-[11px] font-semibold">
          {t.status === 'open' && (
            <button onClick={() => setStatus(t, 'in_progress')} className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer">
              Start
            </button>
          )}
          {t.status !== 'resolved' && (
            <button onClick={() => setStatus(t, 'resolved')} className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 cursor-pointer">
              Resolve
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">User Queries & Support Helpdesk</h1>
        <p className="text-xs text-zinc-400 font-mono mt-1">Questions travelers sent from the main site.</p>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

      <DataTable
        columns={columns}
        data={tickets.slice((page - 1) * pageSize, page * pageSize)}
        totalCount={tickets.length}
        currentPage={page}
        pageSize={pageSize}
        loading={loading}
        onPageChange={setPage}
        emptyMessage="No traveler queries yet."
      />
    </div>
  );
};
