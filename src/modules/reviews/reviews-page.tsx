import React, { useEffect, useState } from 'react';
import { DataTable, Column } from '@/components/tables/data-table';
import { staffList, staffUpdate } from '@/lib/staff-api';

const STATUS_STYLE: Record<string, string> = {
  published: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  flagged: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  hidden: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
};

export const ReviewsPage: React.FC = () => {
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    staffList<any[]>('reviews')
      .then(setReviews)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const setStatus = async (r: any, status: 'published' | 'hidden') => {
    try {
      const saved = await staffUpdate('reviews', { id: r.id, status });
      setReviews((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const columns: Column<any>[] = [
    {
      key: 'place',
      header: 'Place',
      render: (r) => (
        <div>
          <p className="font-bold text-white">{r.place_name}</p>
          <p className="text-[10px] font-mono text-zinc-500">{r.district}</p>
        </div>
      ),
    },
    { key: 'rating', header: 'Score', render: (r) => <span className="font-mono text-amber-400 font-bold">★ {r.rating}</span> },
    { key: 'review_text', header: 'Review', render: (r) => <p className="text-xs text-zinc-300 max-w-md whitespace-pre-wrap">{r.review_text}</p> },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border uppercase ${STATUS_STYLE[r.status] || 'bg-zinc-800 text-zinc-300'}`}>{r.status}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) =>
        r.status === 'hidden' ? (
          <button onClick={() => setStatus(r, 'published')} className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 cursor-pointer">
            Publish
          </button>
        ) : (
          <button onClick={() => setStatus(r, 'hidden')} className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-[11px] text-rose-300 cursor-pointer">
            Hide
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Reviews & Content Moderation</h1>
        <p className="text-xs text-zinc-400 font-mono mt-1">Reviews travelers posted on the main site. Hide anything abusive or spam.</p>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

      <DataTable
        columns={columns}
        data={reviews.slice((page - 1) * pageSize, page * pageSize)}
        totalCount={reviews.length}
        currentPage={page}
        pageSize={pageSize}
        loading={loading}
        onPageChange={setPage}
        emptyMessage="No reviews yet."
      />
    </div>
  );
};
