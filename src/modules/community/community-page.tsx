import React, { useEffect, useMemo, useState } from 'react';
import { ConfirmModal } from '@/components/modals/confirm-modal';
import { staffList, staffUpdate } from '@/lib/staff-api';

type Post = {
  id: string;
  kind: 'story' | 'review' | 'festival' | 'event_interest';
  author_name: string;
  contact: string | null;
  subject: string;
  subject_slug: string | null;
  rating: number | null;
  body: string;
  has_photo: boolean;
  photo_url: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  reviewed_by: string | null;
};

const KIND: Record<Post['kind'], string> = {
  story: 'Story',
  review: 'Place review',
  festival: 'Festival suggestion',
  event_interest: 'Event interest',
};
// Stories and reviews go public when approved. The other two are only for staff to act on.
const isPublic = (p: Post) => p.kind === 'story' || p.kind === 'review';

const STATUS: Record<Post['status'], string> = {
  pending: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  approved: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  rejected: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
};

export const CommunityPage: React.FC = () => {
  const [posts, setPosts] = useState<Post[]>([]);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Post['status'] | 'all'>('pending');
  const [asking, setAsking] = useState<{ post: Post; status: 'approved' | 'rejected' } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    staffList<Post[]>('community')
      .then(setPosts)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const shown = useMemo(() => posts.filter((p) => status === 'all' || p.status === status), [posts, status]);

  const loadPhoto = async (post: Post) => {
    try {
      const { photo_data, photo_url } = await staffUpdate('community', { id: post.id, action: 'photo' });
      const src = photo_url ?? photo_data;
      if (src) setPhotos((p) => ({ ...p, [post.id]: src }));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const decide = async () => {
    if (!asking) return;
    setSaving(true);
    setError(null);
    try {
      const saved: Post = await staffUpdate('community', { id: asking.post.id, status: asking.status });
      setPosts((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
      setAsking(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Traveller Posts to Check</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Stories and reviews appear on the main site only after you approve them. Festival suggestions and event interest stay here for you to follow up.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
        {(['pending', 'approved', 'rejected', 'all'] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => setStatus(s)}
            className={`min-h-10 px-3 rounded-lg border text-sm font-semibold capitalize cursor-pointer ${
              status === s ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'text-zinc-400 border-zinc-800 hover:text-white'
            }`}
          >
            {s} ({s === 'all' ? posts.length : posts.filter((p) => p.status === s).length})
          </button>
        ))}
      </div>

      {error && <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm">{error}</div>}
      {loading && <p className="text-sm text-zinc-400">Loading posts...</p>}
      {!loading && !error && shown.length === 0 && <p className="text-sm text-zinc-400">Nothing here.</p>}

      <ul className="space-y-3">
        {shown.map((p) => (
          <li key={p.id} className="rounded-xl border border-zinc-800 p-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-emerald-400">{KIND[p.kind]}</span>
              <span className={`px-2 py-0.5 rounded border font-bold uppercase ${STATUS[p.status]}`}>{p.status}</span>
              <span className="text-zinc-500">{p.created_at.split('T')[0]}</span>
              {p.reviewed_by && <span className="text-zinc-500">checked by {p.reviewed_by}</span>}
            </div>
            <p className="font-bold text-white break-words">
              {p.subject}
              {p.rating ? ` · ${p.rating} of 5` : ''}
            </p>
            <p className="text-sm text-zinc-300 whitespace-pre-wrap break-words">{p.body}</p>
            <p className="text-xs text-zinc-400 break-words">
              From {p.author_name}
              {p.contact && (
                <>
                  {' · '}
                  <a className="text-emerald-400 hover:underline" href={`mailto:${p.contact}`}>
                    {p.contact}
                  </a>
                </>
              )}
            </p>
            {photos[p.id] ? (
              <img src={photos[p.id]} alt={`Sent with ${p.subject}`} className="max-h-80 rounded-lg" />
            ) : (
              p.has_photo && (
                <button type="button" onClick={() => loadPhoto(p)} className="text-sm text-emerald-400 hover:underline cursor-pointer">
                  Show the photo
                </button>
              )
            )}
            <div className="flex gap-2 pt-1">
              {p.status !== 'approved' && (
                <button
                  type="button"
                  // A photo goes public with the post, so it has to be opened first.
                  disabled={p.has_photo && !photos[p.id]}
                  title={p.has_photo && !photos[p.id] ? 'Open the photo first' : undefined}
                  onClick={() => setAsking({ post: p, status: 'approved' })}
                  className="min-h-10 px-4 rounded-lg bg-emerald-500 text-black text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isPublic(p) ? 'Approve' : 'Mark as handled'}
                </button>
              )}
              {p.status !== 'rejected' && (
                <button
                  type="button"
                  onClick={() => setAsking({ post: p, status: 'rejected' })}
                  className="min-h-10 px-4 rounded-lg border border-rose-500/30 text-rose-400 text-sm font-bold cursor-pointer"
                >
                  Reject
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <ConfirmModal
        isOpen={Boolean(asking)}
        title={asking?.status === 'approved' ? (isPublic(asking.post) ? 'Approve this post' : 'Mark as handled') : 'Reject this post'}
        description={
          asking?.status === 'approved'
            ? isPublic(asking.post)
              ? `"${asking.post.subject}" will show on the main site for everyone.`
              : `This only records that you have dealt with "${asking.post.subject}". Nothing is published.`
            : `"${asking?.post.subject}" will not show on the main site. ${asking?.post.has_photo ? 'Its photo is deleted for good.' : ''}`
        }
        variant={asking?.status === 'approved' ? 'primary' : 'danger'}
        confirmLabel={asking?.status === 'approved' ? 'Yes' : 'Reject'}
        loading={saving}
        onConfirm={decide}
        onCancel={() => setAsking(null)}
      />
    </div>
  );
};
