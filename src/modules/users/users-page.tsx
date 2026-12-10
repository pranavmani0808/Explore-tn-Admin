import React, { useState, useEffect, useMemo } from 'react';
import { DataTable, Column } from '@/components/tables/data-table';
import { staffList, staffUpdate } from '@/lib/staff-api';
import { useAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/permissions/rbac';
import { ShieldCheck, UserCheck, Eye, Edit, Trash2, Plus, Users, UserCog, Ban } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmModal } from '@/components/modals/confirm-modal';
import { UserEditorModal } from './user-editor-modal';

export const UsersPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'all' | 'staff' | 'users'>('all');
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mainSiteConnected, setMainSiteConnected] = useState(true);
  const { user: me } = useAuth();
  const canManageStaff = me ? hasPermission(me.role, 'manage_rbac') : false;
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [modalMode, setModalMode] = useState<'user' | 'staff'>('staff');
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  const toRow = (u: any) => ({
    id: u.id,
    name: u.name || 'User',
    email: u.email,
    role: (u.role || 'EXPLORER').toUpperCase(),
    status: (u.status || 'ACTIVE').toUpperCase(),
    suspendedUntil: u.suspended_until ? new Date(u.suspended_until).toLocaleDateString() : null,
    created: u.created_at ? u.created_at.split('T')[0] : '—',
    source: u.source,
    lastSignIn: u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleDateString() : '—',
  });

  const fetchUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await staffList<{ users: any[]; mainSiteConnected: boolean }>('users');
      setUsers(res.users.map(toRow));
      setMainSiteConnected(res.mainSiteConnected);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const isStaffRole = (role: string) => {
    return [
      'SUPER_ADMIN',
      'ADMIN',
      'CONTENT_MANAGER',
      'EVENT_MODERATOR',
      'COMMUNITY_MODERATOR',
      'ORGANIZER_MANAGER',
      'AI_ADMIN',
      'ANALYST',
      'SUPPORT_AGENT',
      'SYSTEM_ADMIN',
    ].includes(role);
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchSearch =
        u.name.toLowerCase().includes(search.toLowerCase()) ||
        u.email.toLowerCase().includes(search.toLowerCase()) ||
        u.role.toLowerCase().includes(search.toLowerCase());

      if (!matchSearch) return false;

      if (activeTab === 'staff') return isStaffRole(u.role);
      if (activeTab === 'users') return !isStaffRole(u.role);
      return true;
    });
  }, [users, search, activeTab]);

  const pagedUsers = useMemo(() => {
    return filteredUsers.slice((page - 1) * pageSize, page * pageSize);
  }, [filteredUsers, page, pageSize]);

  // Errors are thrown so the editor modal shows them and stays open.
  const handleSaveUser = async (formData: any) => {
    if (editingUser) {
      const saved = await staffUpdate('users', { id: editingUser.id, name: formData.name, role: formData.role, status: formData.status, password: formData.password || undefined });
      setUsers((prev) => prev.map((u) => (u.id === saved.id ? { ...u, ...toRow(saved), source: u.source, lastSignIn: u.lastSignIn } : u)));
    } else {
      const saved = await staffUpdate('staff-create', { name: formData.name, email: formData.email, password: formData.password, role: formData.role });
      setUsers((prev) => [toRow(saved), ...prev]);
    }
  };

  const suspendForWeek = async (u: any) => {
    if (!window.confirm(`Suspend ${u.email} for 1 week? They can't sign in until then; access comes back by itself.`)) return;
    try {
      const saved = await staffUpdate('users', { action: 'suspend', id: u.id });
      setUsers((prev) => prev.map((x) => (x.id === saved.id ? { ...x, ...toRow(saved), source: x.source, lastSignIn: x.lastSignIn } : x)));
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    try {
      await staffUpdate('users', { action: 'delete', id: deleteTarget.id });
      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDeleteTarget(null);
    }
  };

  const columns: Column<any>[] = [
    {
      key: 'name',
      header: 'Account Identity',
      render: (u) => (
        <div>
          <p className="font-bold text-white">{u.name}</p>
          <p className="text-[10px] font-mono text-zinc-400">{u.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Privilege Role',
      render: (u) => {
        const isSuper = u.role === 'SUPER_ADMIN';
        const isStaff = isStaffRole(u.role);
        return (
          <span
            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
              isSuper
                ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                : isStaff
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-zinc-800 text-zinc-300 border-zinc-700/60'
            }`}
          >
            {u.role}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Account Status',
      render: (u) => {
        const isActive = u.status === 'ACTIVE';
        return (
          <span
            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
              isActive ? 'text-emerald-400 bg-emerald-500/10' : 'text-rose-400 bg-rose-500/10'
            }`}
          >
            ● {u.status}
            {u.status === 'SUSPENDED' && <span className="font-normal"> · {u.suspendedUntil ? `until ${u.suspendedUntil}` : 'until lifted'}</span>}
          </span>
        );
      },
    },
    {
      key: 'created',
      header: 'Registered',
      render: (u) => (
        <div className="font-mono text-[11px] text-zinc-400">
          <p>{u.created}</p>
          <p className="text-[10px] text-zinc-500">{u.source === 'main site' ? `Main site · last sign-in ${u.lastSignIn}` : 'Database only'}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (u) => {
        if (u.id === me?.id) return <span className="text-[10px] font-mono text-zinc-500">You</span>;
        if (isStaffRole(u.role) && !canManageStaff) return null;
        return (
        <div className="flex items-center justify-end gap-1.5">
          <button
            onClick={() => {
              setEditingUser(u);
              setModalMode(isStaffRole(u.role) ? 'staff' : 'user');
              setIsModalOpen(true);
            }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Edit User Details / Change Role"
          >
            <Edit className="size-3.5" />
          </button>
          {u.status !== 'SUSPENDED' && (
            <button
              onClick={() => suspendForWeek(u)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-amber-400 hover:bg-amber-500/10 transition-colors cursor-pointer"
              title="Suspend for 1 week"
              aria-label={`Suspend ${u.email} for 1 week`}
            >
              <Ban className="size-3.5" />
            </button>
          )}
          <button
            onClick={() => setDeleteTarget(u)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
            title="Delete permanently"
            aria-label={`Delete ${u.email} permanently`}
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            User & Staff Access Management
          </h1>
          <p className="text-xs text-zinc-400 font-mono mt-1">
            Every account in the shared ExploreTN database. Only a Super Admin can add staff or change staff roles.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {canManageStaff && <Button
            size="sm"
            onClick={() => {
              setEditingUser(null);
              setModalMode('staff');
              setIsModalOpen(true);
            }}
            className="gap-1.5 font-bold cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>Add Staff Member</span>
          </Button>}
        </div>
      </div>

      {!loading && !mainSiteConnected && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          Main-site accounts aren't listed: travelers sign in with Clerk, and the staff API has no CLERK_SECRET_KEY. Add the
          main site's CLERK_SECRET_KEY to this app's environment to see every account.
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-xl w-fit text-xs font-mono">
        <button
          onClick={() => {
            setActiveTab('all');
            setPage(1);
          }}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
            activeTab === 'all' ? 'bg-emerald-500 text-black font-bold' : 'text-zinc-400 hover:text-white'
          }`}
        >
          All Accounts ({users.length})
        </button>
        <button
          onClick={() => {
            setActiveTab('staff');
            setPage(1);
          }}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
            activeTab === 'staff' ? 'bg-emerald-500 text-black font-bold' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Staff & Operations ({users.filter((u) => isStaffRole(u.role)).length})
        </button>
        <button
          onClick={() => {
            setActiveTab('users');
            setPage(1);
          }}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
            activeTab === 'users' ? 'bg-emerald-500 text-black font-bold' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Travelers & Scouts ({users.filter((u) => !isStaffRole(u.role)).length})
        </button>
      </div>

      {/* Data Table */}
      <DataTable
        columns={columns}
        data={pagedUsers}
        totalCount={filteredUsers.length}
        currentPage={page}
        pageSize={pageSize}
        loading={loading}
        onPageChange={setPage}
        onSearch={(q) => {
          setSearch(q);
          setPage(1);
        }}
        searchPlaceholder="Search by name, email, or role..."
      />

      {/* User / Staff Editor Modal */}
      <UserEditorModal
        isOpen={isModalOpen}
        initialData={editingUser}
        mode={modalMode}
        onClose={() => {
          setIsModalOpen(false);
          setEditingUser(null);
        }}
        onSave={handleSaveUser}
      />

      {/* Delete / Suspend Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={`Delete Account: ${deleteTarget?.name}`}
        description={`Permanently delete "${deleteTarget?.email}"? Their login, profile, saved trips and reviews are removed from the database and the main site. This cannot be undone. To block access but keep the account, edit it and set the status to Suspended instead.`}
        variant="danger"
        confirmLabel="Delete Permanently"
        onConfirm={handleDeleteUser}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
