import React, { useEffect, useMemo, useState } from 'react';
import { DataTable, Column } from '@/components/tables/data-table';
import { Check, X } from 'lucide-react';
import { ConfirmModal } from '@/components/modals/confirm-modal';
import { staffList, staffUpdate } from '@/lib/staff-api';

const BADGE: Record<string, string> = {
  pending: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  approved: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  rejected: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
};

export const SuggestionsPage: React.FC = () => {
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [activeModal, setActiveModal] = useState<{ action: 'approved' | 'rejected'; item: any } | null>(null);
  const [saving, setSaving] = useState(false);
  const pageSize = 10;

  useEffect(() => {
    staffList<any[]>('suggestions')
      .then(setSuggestions)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return suggestions.filter((s) => [s.name, s.district, s.user_email].some((v) => (v || '').toLowerCase().includes(q)));
  }, [suggestions, search]);

  const handleAction = async () => {
    if (!activeModal) return;
    setSaving(true);
    try {
      const saved = await staffUpdate('suggestions', { id: activeModal.item.id, status: activeModal.action });
      setSuggestions((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
      setActiveModal(null);
    }
  };

  const columns: Column<any>[] = [
    {
      key: 'name',
      header: 'Suggested Place',
      render: (s) => (
        <div>
          <p className="font-bold text-white">{s.name}</p>
          <p className="text-[10px] font-mono text-emerald-400">{[s.district, s.category].filter(Boolean).join(' · ')}</p>
          {s.description && <p className="text-[11px] text-zinc-400 max-w-md truncate">{s.description}</p>}
        </div>
      ),
    },
    {
      key: 'submitter',
      header: 'Submitted By',
      render: (s) => <p className="text-[11px] font-mono text-zinc-400">{s.user_email || 'Anonymous'}</p>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (s) => (
        <div>
          <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border uppercase ${BADGE[s.status] || 'bg-zinc-800 text-zinc-300'}`}>
            {s.status}
          </span>
          {s.reviewed_by && <p className="text-[10px] font-mono text-zinc-500 mt-1">by {s.reviewed_by}</p>}
        </div>
      ),
    },
    {
      key: 'created_at',
      header: 'Date',
      render: (s) => <span className="font-mono text-[11px] text-zinc-400">{(s.created_at || '').split('T')[0]}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (s) => (
        <div className="flex items-center justify-end gap-1.5">
          {s.status !== 'approved' && (
            <button
              onClick={() => setActiveModal({ action: 'approved', item: s })}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer"
              title="Approve"
            >
              <Check className="size-3.5" />
            </button>
          )}
          {s.status !== 'rejected' && (
            <button
              onClick={() => setActiveModal({ action: 'rejected', item: s })}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              title="Reject"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Place Suggestions</h1>
        <p className="text-xs text-zinc-400 font-mono mt-1">Places travelers suggested on the main site. Approve or reject each one.</p>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

      <DataTable
        columns={columns}
        data={filtered.slice((page - 1) * pageSize, page * pageSize)}
        totalCount={filtered.length}
        currentPage={page}
        pageSize={pageSize}
        loading={loading}
        onPageChange={setPage}
        onSearch={(q) => {
          setSearch(q);
          setPage(1);
        }}
        searchPlaceholder="Search by place, district or email..."
        emptyMessage="No place suggestions yet."
      />

      <ConfirmModal
        isOpen={Boolean(activeModal)}
        title={activeModal?.action === 'approved' ? 'Approve suggestion' : 'Reject suggestion'}
        description={
          activeModal?.action === 'approved'
            ? `Mark "${activeModal?.item.name}" as approved? This records the decision; adding the place to the public catalog is still a separate step.`
            : `Reject "${activeModal?.item.name}"?`
        }
        variant={activeModal?.action === 'approved' ? 'primary' : 'danger'}
        confirmLabel={activeModal?.action === 'approved' ? 'Approve' : 'Reject'}
        loading={saving}
        onConfirm={handleAction}
        onCancel={() => setActiveModal(null)}
      />
    </div>
  );
};
