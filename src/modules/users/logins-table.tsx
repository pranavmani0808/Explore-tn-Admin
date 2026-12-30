import React, { useEffect, useMemo, useState } from 'react';
import { DataTable, Column } from '@/components/tables/data-table';
import { staffList } from '@/lib/staff-api';

type Login = { id: string; user_id: string; email: string; role: string; created_at: string; first_login: boolean; refused: boolean };
const PAGE_SIZE = 15;

const columns: Column<Login>[] = [
  { key: 'created_at', header: 'Time', render: (l) => <span className="font-mono text-zinc-400">{new Date(l.created_at).toLocaleString()}</span> },
  {
    key: 'email',
    header: 'User',
    render: (l) => (
      <div>
        <p className="font-bold text-white">{l.email}</p>
        <p className="text-xs font-mono text-zinc-500">{l.user_id}</p>
      </div>
    ),
  },
  { key: 'role', header: 'Role', render: (l) => <span className="font-mono text-xs">{l.role?.toUpperCase()}</span> },
  {
    key: 'result',
    header: 'Result',
    render: (l) => (
      <span className={`text-xs font-mono font-bold ${l.refused ? 'text-rose-400' : 'text-emerald-400'}`}>
        {l.refused ? 'Refused, suspended' : l.first_login ? 'New user' : 'Signed in'}
      </span>
    ),
  },
];

/** The newest 500 sign-ins on the main site. */
export const LoginsTable: React.FC = () => {
  const [logins, setLogins] = useState<Login[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    staffList<Login[]>('logins')
      .then(setLogins)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const shown = useMemo(() => logins.filter((l) => l.email.toLowerCase().includes(search.trim().toLowerCase())), [logins, search]);

  if (error) return <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>;
  return (
    <DataTable
      columns={columns}
      data={shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
      totalCount={shown.length}
      currentPage={page}
      pageSize={PAGE_SIZE}
      loading={loading}
      onPageChange={setPage}
      onSearch={(q) => {
        setSearch(q);
        setPage(1);
      }}
      searchPlaceholder="Search by email..."
      emptyMessage="No main-site logins noted yet."
    />
  );
};
