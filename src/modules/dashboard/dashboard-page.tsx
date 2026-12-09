import React, { useState, useEffect } from 'react';
import {
  Users,
  MapPin,
  Calendar,
  Compass,
  CheckCircle,
  AlertCircle,
  TrendingUp,
  ShieldAlert,
  ArrowUpRight,
  RefreshCw,
  Sparkles,
  HelpCircle,
  Star,
  Activity
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { staffList } from '@/lib/staff-api';
import { getAllKodaiPois } from '@/lib/kodaikanal-pois';
import { getEventsList } from '@/lib/events-data';

type Stats = {
  users: number;
  staff: number;
  places: number;
  savedTrips: number;
  pendingSuggestions: number;
  openQueries: number;
  flaggedReviews: number;
};

export const DashboardPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);

  const loadLiveStats = async () => {
    setLoading(true);
    setError(null);
    try {
      setStats(await staffList<Stats>('stats'));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLiveStats();
  }, []);

  const n = (v?: number) => (stats ? (v ?? 0).toLocaleString() : '—');
  const metricCards = [
    { label: 'ACCOUNTS', value: n(stats?.users), icon: Users, color: 'text-blue-400' },
    { label: 'STAFF', value: n(stats?.staff), icon: ShieldAlert, color: 'text-indigo-400' },
    { label: 'PLACES IN DB', value: n(stats?.places), icon: MapPin, color: 'text-emerald-400' },
    { label: 'SAVED TRIPS', value: n(stats?.savedTrips), icon: Compass, color: 'text-cyan-400' },
    { label: 'EVENTS (STATIC)', value: getEventsList().length.toLocaleString(), icon: Calendar, color: 'text-teal-400' },
    { label: 'KODAI POIS (STATIC)', value: getAllKodaiPois().length.toLocaleString(), icon: Sparkles, color: 'text-amber-400' },
  ];

  const pendingItems = [
    { label: 'Place suggestions waiting', count: stats?.pendingSuggestions ?? 0, link: '/suggestions', alert: true },
    { label: 'Open traveler queries', count: stats?.openQueries ?? 0, link: '/helpdesk', alert: true },
    { label: 'Flagged reviews', count: stats?.flaggedReviews ?? 0, link: '/reviews', alert: true },
  ];
  const pendingTotal = pendingItems.reduce((sum, i) => sum + i.count, 0);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Executive Operations Dashboard</h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">
            Live counts from the shared ExploreTN database, and the queues that need a staff decision.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadLiveStats} loading={loading} className="gap-2 font-mono">
          <RefreshCw className="size-3.5" />
          <span>Refresh</span>
        </Button>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>}

      {/* Top KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {metricCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="p-3.5 rounded-2xl bg-[#0d121a] border border-zinc-800/80 hover:border-zinc-700/80 transition-all flex flex-col justify-between"
            >
              <div className="flex items-center justify-between text-zinc-500 mb-2">
                <span className="text-[10px] font-mono font-bold tracking-wider uppercase">{card.label}</span>
                <Icon className={`size-3.5 ${card.color}`} />
              </div>
              <div className="text-lg font-bold text-white tracking-tight">{card.value}</div>
            </div>
          );
        })}
      </div>

      {/* Split Grid: Pending Actions & System Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: PENDING ACTIONS (7 cols) */}
        <div className="lg:col-span-12 rounded-2xl bg-[#0d121a] border border-zinc-800/80 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 text-amber-400" />
              <h2 className="text-sm font-bold text-white">Pending Moderation & Staff Actions</h2>
            </div>
            <span className="text-[10px] font-mono bg-amber-500/10 text-amber-400 px-2 py-0.5 rounded border border-amber-500/20">
              {stats ? `${pendingTotal} Tasks` : '…'}
            </span>
          </div>

          <div className="divide-y divide-zinc-800/60">
            {pendingItems.map((item) => (
              <div key={item.label} className="py-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-zinc-200">{item.label}</p>
                  <p className="text-[10px] font-mono text-zinc-500">Requires staff decision or review</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${item.alert && item.count > 0 ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-zinc-800 text-zinc-300'}`}>
                    {item.count}
                  </span>
                  <a
                    href={item.link}
                    className="p-1 rounded-lg text-zinc-400 hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                  >
                    <ArrowUpRight className="size-4" />
                  </a>
                </div>
              </div>
            ))}
          </div>

        </div>

      </div>
    </div>
  );
};
