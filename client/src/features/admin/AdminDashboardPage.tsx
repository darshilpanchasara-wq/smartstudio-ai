import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CalendarDays,
  Image as ImageIcon,
  Users,
  IndianRupee,
  ShieldCheck,
  UserCheck,
  Ban,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { Button, Card, Badge, Input } from '../../components/ui/Primitives';
import { useToast } from '../../components/ui/Toast';
import { api, formatBytes } from '../../services/api';
import { useAppStore } from '../../app/store';

export function AdminDashboardPage() {
  const [tab, setTab] = useState<'studios' | 'plans' | 'logs' | 'settings'>('studios');
  const { logout, setAuth } = useAppStore();
  const navigate = useNavigate();
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: analytics } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: async () => (await api.get('/admin/analytics')).data.data,
  });

  const { data: studios = [] } = useQuery({
    queryKey: ['admin-studios'],
    queryFn: async () => (await api.get('/admin/studios')).data.data,
  });

  const { data: plans = [] } = useQuery({
    queryKey: ['admin-plans'],
    enabled: tab === 'plans',
    queryFn: async () => (await api.get('/admin/plans')).data.data,
  });

  const { data: logs = [] } = useQuery({
    queryKey: ['admin-logs'],
    enabled: tab === 'logs',
    queryFn: async () => (await api.get('/admin/logs')).data.data,
  });

  const { data: settings } = useQuery({
    queryKey: ['admin-settings'],
    enabled: tab === 'settings',
    queryFn: async () => (await api.get('/admin/settings')).data.data,
  });

  const [threshold, setThreshold] = useState<number | null>(null);
  const [retention, setRetention] = useState<number | null>(null);

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/admin/studios/${id}/status`, { status }),
    onSuccess: () => {
      toast({ title: 'Studio status updated' });
      qc.invalidateQueries({ queryKey: ['admin-studios'] });
    },
  });

  const impersonateMutation = useMutation({
    mutationFn: (id: string) => api.post(`/admin/studios/${id}/impersonate`),
    onSuccess: (res) => {
      setAuth(res.data.data);
      toast({ title: `Impersonating ${res.data.data.studio.name}` });
      navigate('/studio');
    },
  });

  const saveSettings = useMutation({
    mutationFn: () =>
      api.patch('/admin/settings', {
        defaultMatchThreshold: threshold ?? settings?.defaultMatchThreshold ?? 0.4,
        defaultRetentionDays: retention ?? settings?.defaultRetentionDays ?? 90,
      }),
    onSuccess: () => {
      toast({ title: 'Platform global settings updated' });
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
    },
  });

  return (
    <div className="min-h-screen bg-canvas dark:bg-slate-950 text-navy dark:text-white">
      <header className="bg-navy text-white border-b border-white/10 px-6 py-4">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-violet-500 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold">SmartStudio AI — Admin Console</h1>
              <p className="text-xs text-slate-400">Multi-tenant SaaS governance &amp; audit trail</p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              logout();
              navigate('/login');
            }}
          >
            <LogOut className="w-4 h-4" /> Logout
          </Button>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto p-6 sm:p-8 space-y-8">
        {/* Platform KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {[
            { label: 'Studios', value: analytics?.totalStudios ?? 0, icon: Building2 },
            { label: 'Events', value: analytics?.totalEvents ?? 0, icon: CalendarDays },
            { label: 'Photos', value: analytics?.totalPhotos ?? 0, icon: ImageIcon },
            { label: 'Active Users', value: analytics?.totalUsers ?? 0, icon: Users },
            { label: 'Revenue (INR)', value: `₹${analytics?.totalRevenueInr ?? 0}`, icon: IndianRupee },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <Card key={k.label} className="p-5">
                <div className="flex items-center justify-between text-xs text-slatebrand font-semibold">
                  <span>{k.label}</span>
                  <Icon className="w-4 h-4 text-violet-500" />
                </div>
                <p className="font-display text-2xl font-bold mt-2 tabular-nums">{k.value}</p>
              </Card>
            );
          })}
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['studios', 'Studios Directory'],
              ['plans', 'Subscription Plans'],
              ['logs', 'Audit Trail'],
              ['settings', 'Global Settings & Flags'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`px-4 py-2 rounded-[10px] text-xs font-semibold ${
                tab === k
                  ? 'bg-violet-500 text-white'
                  : 'bg-white dark:bg-slate-900 border border-borderbrand dark:border-slate-700 text-slatebrand'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'studios' && (
          <Card className="p-6 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slatebrand border-b border-borderbrand dark:border-slate-800">
                <tr>
                  <th className="py-2.5">Studio</th>
                  <th className="py-2.5">Plan</th>
                  <th className="py-2.5">Storage</th>
                  <th className="py-2.5">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borderbrand dark:divide-slate-800">
                {studios.map((s: any) => (
                  <tr key={s._id}>
                    <td className="py-3">
                      <p className="font-semibold">{s.name}</p>
                      <p className="text-xs text-slatebrand">{s.email}</p>
                    </td>
                    <td className="py-3 uppercase text-xs font-semibold">{s.plan}</td>
                    <td className="py-3 text-xs tabular-nums">{formatBytes(s.storageUsedBytes)}</td>
                    <td className="py-3">
                      <Badge variant={s.status === 'active' ? 'success' : 'error'}>{s.status}</Badge>
                    </td>
                    <td className="py-3 text-right space-x-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => impersonateMutation.mutate(s._id)}
                      >
                        <UserCheck className="w-3.5 h-3.5" /> Impersonate
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          statusMutation.mutate({
                            id: s._id,
                            status: s.status === 'active' ? 'suspended' : 'active',
                          })
                        }
                      >
                        <Ban className="w-3.5 h-3.5" />{' '}
                        {s.status === 'active' ? 'Suspend' : 'Activate'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {tab === 'plans' && (
          <div className="grid md:grid-cols-3 gap-6">
            {plans.map((p: any) => (
              <Card key={p._id} className="p-6 space-y-2">
                <div className="flex justify-between">
                  <h3 className="font-display font-bold">{p.name}</h3>
                  <Badge variant="violet">{p.code}</Badge>
                </div>
                <p className="font-display text-2xl font-bold tabular-nums">₹{p.priceMonthlyInr}/mo</p>
                <p className="text-xs text-slatebrand tabular-nums">
                  {formatBytes(p.storageLimitBytes)} •{' '}
                  {p.maxEvents < 0 ? 'Unlimited' : p.maxEvents} events
                </p>
              </Card>
            ))}
          </div>
        )}

        {tab === 'logs' && (
          <Card className="p-6 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slatebrand border-b border-borderbrand dark:border-slate-800">
                <tr>
                  <th className="py-2">Action</th>
                  <th className="py-2">Actor</th>
                  <th className="py-2">Resource</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borderbrand dark:divide-slate-800">
                {logs.map((l: any) => (
                  <tr key={l._id}>
                    <td className="py-2.5 font-mono font-semibold text-violet-600">{l.action}</td>
                    <td className="py-2.5">{l.actorUserId?.email || l.actorRole || 'System'}</td>
                    <td className="py-2.5">{l.resourceType}</td>
                    <td className="py-2.5 tabular-nums">{new Date(l.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {tab === 'settings' && settings && (
          <Card className="p-6 max-w-lg space-y-4">
            <h2 className="font-display text-base font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-violet-500" /> Global AI &amp; Retention Rules
            </h2>
            <Input
              label="Default Face Match Threshold"
              type="number"
              step="0.05"
              value={threshold ?? settings.defaultMatchThreshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
            />
            <Input
              label="Default Event Retention (Days)"
              type="number"
              value={retention ?? settings.defaultRetentionDays}
              onChange={(e) => setRetention(Number(e.target.value))}
            />
            <Button onClick={() => saveSettings.mutate()} loading={saveSettings.isPending}>
              Save Platform Settings
            </Button>
          </Card>
        )}
      </main>
    </div>
  );
}
