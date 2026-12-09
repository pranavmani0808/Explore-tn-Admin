import React, { useEffect, useState } from 'react';
import { DataTable, Column } from '@/components/tables/data-table';
import { staffList } from '@/lib/staff-api';

export const AuditPage: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  useEffect(() => {
    staffList<any[]>('audit')
      .then(setLogs)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const columns: Column<any>[] = [
    { key: 'created_at', header: 'Time', render: (l) => <span className="font-mono text-zinc-400">{new Date(l.created_at).toLocaleString()}</span> },
    {
      key: 'performed_by',
      header: 'Staff Member',
      render: (l) => (
        <div>
          <p className="font-bold text-white">{l.performed_by}</p>
          <p className="text-[10px] font-mono text-zinc-500">{l.role}</p>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (l) => (
        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">{l.action}</span>
      ),
    },
    {
      key: 'entity_name',
      header: 'Target',
      render: (l) => (
        <div>
          <p className="text-zinc-300 font-medium">{l.entity_name || l.entity_id}</p>
          <p className="text-[10px] font-mono text-zinc-500">{l.entity_type}</p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Administrative Audit Logs</h1>
        <p className="text-xs text-zinc-400 font-mono mt-1">Every change made through this console, newest first.</p>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

      <DataTable
        columns={columns}
        data={logs.slice((page - 1) * pageSize, page * pageSize)}
        totalCount={logs.length}
        currentPage={page}
        pageSize={pageSize}
        loading={loading}
        onPageChange={setPage}
        emptyMessage="No staff actions recorded yet."
      />
    </div>
  );
};
