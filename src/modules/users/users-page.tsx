import React, { useState, useEffect, useMemo } from 'react';
import { DataTable, Column } from '@/components/tables/data-table';
import { staffList, staffUpdate } from '@/lib/staff-api';
import { useAuth } from '@/lib/auth/context';
import { hasPermission, isProtectedSuperAdmin } from '@/lib/permissions/rbac';
import { ShieldCheck, UserCheck, Eye, Edit, Trash2, Plus, Users, UserCog, Ban, RotateCcw, UserX, ShieldOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmModal } from '@/components/modals/confirm-modal';
import { UserEditorModal } from './user-editor-modal';
import { LoginsTable } from './logins-table';

export const UsersPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'all' | 'staff' | 'users' | 'logins'>('all');
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
  const [oldTarget, setOldTarget] = useState<any | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<any | null>(null);
  const [suspendFor, setSuspendFor] = useState<'week' | 'forever'>('week');
  const [superTarget, setSuperTarget] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);

  const toRow = (u: any) => ({
    id: u.id,
    name: u.name || 'User',
    email: u.email,
    role: (u.role || 'EXPLORER').toUpperCase(),
    status: (u.status || 'ACTIVE').toUpperCase(),
    suspendedUntil: u.suspended_until ? new Date(u.suspended_until).toLocaleDateString() : null,
    created: u.created_at ? u.created_at.split('T')[0] : '—',
    hasLogin: u.has_login,
    olderAccount: u.older_account,
    lastSignIn: u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleString() : null,
  });

  const fetchUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await staffList<{ users: any[] }>('users');
      setUsers(res.users.map(toRow));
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

  // A saved account comes back without its login details, so keep the ones on screen.
  const mergeSaved = (id: string, saved: any) =>
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...toRow(saved), hasLogin: u.hasLogin, olderAccount: u.olderAccount, lastSignIn: u.lastSignIn } : u)));

  // Errors are thrown so the editor modal shows them and stays open.
  const handleSaveUser = async (formData: any) => {
    if (editingUser) {
      const saved = await staffUpdate('users', { id: editingUser.id, name: formData.name, role: formData.role, status: formData.status, password: formData.password || undefined });
      mergeSaved(editingUser.id, saved);
    } else {
      const saved = await staffUpdate('staff-create', { name: formData.name, email: formData.email, password: formData.password, role: formData.role });
      setUsers((prev) => [toRow({ ...saved, has_login: true }), ...prev]);
    }
  };

  // Runs one account action, shows its error on the page, and closes whichever dialog asked for it.
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
      setDeleteTarget(null);
      setOldTarget(null);
      setSuspendTarget(null);
      setSuperTarget(null);
    }
  };

  const handleSuspend = () =>
    run(async () => mergeSaved(suspendTarget.id, await staffUpdate('users', { action: 'suspend', id: suspendTarget.id, duration: suspendFor })));
  const handleUnsuspend = (u: any) => run(async () => mergeSaved(u.id, await staffUpdate('users', { action: 'unsuspend', id: u.id })));
  const handleRemoveSuper = () =>
    run(async () => mergeSaved(superTarget.id, await staffUpdate('users', { action: 'remove-super-admin', id: superTarget.id })));
  const handleDeleteUser = () =>
    run(async () => {
      await staffUpdate('users', { action: 'delete', id: deleteTarget.id });
      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
    });
  const handleRemoveOld = () =>
    run(async () => {
      await staffUpdate('users', { action: 'remove-old', id: oldTarget.id });
      await fetchUsers(); // the newer login takes its place in the list
    });

  const columns: Column<any>[] = [
    {
      key: 'name',
      header: 'Account Identity',
      render: (u) => (
        <div>
          <p className="font-bold text-white">{u.name}</p>
          <p className="text-xs font-mono text-zinc-400">{u.email}</p>
          {u.olderAccount && <p className="text-xs text-amber-400">Older account: a newer login uses this email</p>}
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
            className={`text-xs font-mono font-bold px-2 py-0.5 rounded border ${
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
            className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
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
        <div className="font-mono text-xs text-zinc-400">
          <p>{u.created}</p>
          <p className="text-xs text-zinc-500">{!u.hasLogin ? 'No login' : u.lastSignIn ? `Last sign-in ${u.lastSignIn}` : 'Never signed in'}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (u) => {
        if (u.id === me?.id) return <span className="text-xs font-mono text-zinc-500">You</span>;
        if (isStaffRole(u.role) && !canManageStaff) return null;
        const isSuper = u.role === 'SUPER_ADMIN'; // the staff API refuses to suspend these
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
          {u.status === 'SUSPENDED' ? (
            <button
              onClick={() => handleUnsuspend(u)}
              disabled={busy}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer disabled:opacity-50"
              title="Lift suspension"
              aria-label={`Lift the suspension of ${u.email}`}
            >
              <RotateCcw className="size-3.5" />
            </button>
          ) : !isSuper && (
            <button
              onClick={() => {
                setSuspendFor('week');
                setSuspendTarget(u);
              }}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-amber-400 hover:bg-amber-500/10 transition-colors cursor-pointer"
              title="Suspend"
              aria-label={`Suspend ${u.email}`}
            >
              <Ban className="size-3.5" />
            </button>
          )}
          {isSuper && !isProtectedSuperAdmin(u.email) && (
            <button
              onClick={() => setSuperTarget(u)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              title="Remove Super Admin"
              aria-label={`Remove Super Admin from ${u.email}`}
            >
              <ShieldOff className="size-3.5" />
            </button>
          )}
          {u.olderAccount && !isSuper && (
            <button
              onClick={() => setOldTarget(u)}
              className="p-1.5 rounded-lg text-amber-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              title="Remove older account"
              aria-label={`Remove the older account of ${u.email}`}
            >
              <UserX className="size-3.5" />
            </button>
          )}
          {!isProtectedSuperAdmin(u.email) && (
            <button
              onClick={() => setDeleteTarget(u)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              title="Delete permanently"
              aria-label={`Delete ${u.email} permanently`}
            >
              <Trash2 className="size-3.5" />
            </button>
          )}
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

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">{error}</div>
      )}

      {/* Tabs */}
      <div className="flex items-center flex-wrap gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-xl w-fit text-xs font-mono">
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
        <button
          onClick={() => setActiveTab('logins')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
            activeTab === 'logins' ? 'bg-emerald-500 text-black font-bold' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Logins
        </button>
      </div>

      {activeTab === 'logins' ? <LoginsTable /> : <DataTable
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
      />}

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
        description={`Permanently delete "${deleteTarget?.email}"? Their login, profile, saved trips and reviews are removed from the database and the main site. This cannot be undone. To block access but keep the account, suspend it instead.`}
        variant="danger"
        confirmLabel="Delete Permanently"
        loading={busy}
        onConfirm={handleDeleteUser}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        isOpen={Boolean(superTarget)}
        title={`Remove Super Admin: ${superTarget?.name}`}
        description={`"${superTarget?.email}" loses all access to this console and becomes a regular traveler. Nothing is deleted. To keep them as staff, edit the account and pick another role instead.`}
        variant="danger"
        confirmLabel="Remove Super Admin"
        loading={busy}
        onConfirm={handleRemoveSuper}
        onCancel={() => setSuperTarget(null)}
      />

      <ConfirmModal
        isOpen={Boolean(oldTarget)}
        title={`Remove older account: ${oldTarget?.name}`}
        description={`"${oldTarget?.email}" signed in with a newer login. Remove the older account with its profile, saved trips and reviews? The newer login stays and starts with a fresh account at its next sign-in. This cannot be undone.`}
        variant="danger"
        confirmLabel="Remove Older Account"
        loading={busy}
        onConfirm={handleRemoveOld}
        onCancel={() => setOldTarget(null)}
      />

      <ConfirmModal
        isOpen={Boolean(suspendTarget)}
        title={`Suspend Account: ${suspendTarget?.name}`}
        description={`"${suspendTarget?.email}" can't sign in while suspended. Nothing is deleted.`}
        variant="danger"
        confirmLabel="Suspend"
        loading={busy}
        onConfirm={handleSuspend}
        onCancel={() => setSuspendTarget(null)}
      >
        <label className="block text-xs text-zinc-400">
          How long
          <select
            value={suspendFor}
            onChange={(e) => setSuspendFor(e.target.value as 'week' | 'forever')}
            className="mt-1 w-full h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:outline-none focus:border-emerald-500"
          >
            <option value="week">1 week, then access comes back by itself</option>
            <option value="forever">Until an admin lifts it</option>
          </select>
        </label>
      </ConfirmModal>
    </div>
  );
};
