import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  Image as ImageIcon,
  Users,
  Sparkles,
  Download,
  ArrowUpRight,
  HardDrive,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { StudioLayout } from '../../components/layout/StudioLayout';
import { Card, Badge, Button, Skeleton } from '../../components/ui/Primitives';
import { api, formatBytes } from '../../services/api';

export function StudioDashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['studio-overview'],
    queryFn: async () => {
      const res = await api.get('/analytics/studio/overview');
      return res.data.data;
    },
  });

  const stats = data?.stats;
  const storagePct = stats
    ? Math.min(100, Math.round((stats.storageUsedBytes / Math.max(1, stats.storageLimitBytes)) * 100))
    : 0;

  const statCards = [
    { label: 'Total Events', value: stats?.totalEvents ?? 0, icon: CalendarDays, accent: 'bg-lavender text-violet-600' },
    { label: 'Total Photos Uploaded', value: stats?.totalPhotos ?? 0, icon: ImageIcon, accent: 'bg-slate-100 text-navy' },
    { label: 'Total Clients Searched', value: stats?.totalClients ?? 0, icon: Users, accent: 'bg-lavender text-violet-600' },
    { label: 'AI Processed Photos', value: stats?.aiProcessedPhotos ?? 0, icon: Sparkles, accent: 'bg-emerald-50 text-successbrand' },
    { label: 'Total Downloads', value: stats?.totalDownloads ?? 0, icon: Download, accent: 'bg-slate-100 text-navy' },
  ];

  return (
    <StudioLayout title="Studio Dashboard" subtitle="Monitor your events, AI indexing pipeline, and client engagement.">
      {/* 5 Statistic Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-28" />)
          : statCards.map((card) => {
              const Icon = card.icon;
              return (
                <Card key={card.label} className="p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slatebrand">{card.label}</span>
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.accent}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <p className="font-display text-2xl font-bold text-navy dark:text-white mt-3 tabular-nums">
                    {card.value.toLocaleString()}
                  </p>
                </Card>
              );
            })}
      </div>

      {/* Main Grid: Activity Chart + Storage & AI Status */}
      <div className="grid lg:grid-cols-3 gap-6 mb-8">
        <Card className="lg:col-span-2 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold">Client Gallery Activity</h2>
              <p className="text-xs text-slatebrand">Views, AI selfie searches, and downloads (Last 7 days)</p>
            </div>
            <Link to="/studio/analytics">
              <Button size="sm" variant="outline">
                Full Analytics <ArrowUpRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.chartSeries || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Area type="monotone" dataKey="views" stroke="#111827" fill="#E2E8F0" name="Views" />
                <Area type="monotone" dataKey="searches" stroke="#7456F1" fill="#F1EEFF" name="Selfie Searches" />
                <Area type="monotone" dataKey="downloads" stroke="#16A34A" fill="#DCFCE7" name="Downloads" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">AI Processing Status</h2>
              <Badge variant="violet">FAISS Active</Badge>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-medium">
                <span>Indexed Photos</span>
                <span className="tabular-nums">
                  {stats?.aiProcessedPhotos ?? 0} / {stats?.totalPhotos ?? 0}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-violet-500 rounded-full transition-all"
                  style={{
                    width: `${
                      stats?.totalPhotos
                        ? Math.round((stats.aiProcessedPhotos / stats.totalPhotos) * 100)
                        : 100
                    }%`,
                  }}
                />
              </div>
              <p className="text-xs text-slatebrand tabular-nums">
                {stats?.totalFaces ?? 0} face embeddings encrypted &amp; indexed
              </p>
            </div>
            <Link to="/studio/ai-faces" className="block">
              <Button variant="outline" size="sm" className="w-full">
                Open AI Face Recognition
              </Button>
            </Link>
          </Card>

          <Card className="p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-violet-500" />
                <h2 className="font-display text-base font-semibold">Storage Usage</h2>
              </div>
              <span className="text-xs font-mono font-semibold text-slatebrand tabular-nums">
                {storagePct}%
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-navy dark:bg-violet-500 rounded-full" style={{ width: `${Math.max(4, storagePct)}%` }} />
            </div>
            <p className="text-xs text-slatebrand tabular-nums">
              {formatBytes(stats?.storageUsedBytes ?? 0)} of {formatBytes(stats?.storageLimitBytes ?? 0)} used
            </p>
          </Card>
        </div>
      </div>

      {/* Recent Events + Recent Uploads + Recent Client Activity */}
      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">Recent Events</h2>
            <Link to="/studio/events" className="text-xs font-semibold text-violet-500 hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-3">
            {(data?.recentEvents || []).slice(0, 4).map((evt: any) => (
              <Link
                key={evt._id}
                to={`/studio/galleries?eventId=${evt._id}`}
                className="flex items-center justify-between p-3 rounded-xl border border-borderbrand dark:border-slate-800 hover:border-violet-300 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{evt.title}</p>
                  <p className="text-xs text-slatebrand tabular-nums">
                    Code: <span className="font-mono font-semibold text-violet-600">{evt.eventCode}</span> •{' '}
                    {evt.stats?.photoCount || 0} photos
                  </p>
                </div>
                <Badge variant="success">{evt.status}</Badge>
              </Link>
            ))}
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">Recent Photo Uploads</h2>
            <Link to="/studio/upload" className="text-xs font-semibold text-violet-500 hover:underline">
              Upload more
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(data?.recentUploads || []).slice(0, 6).map((p: any) => (
              <div key={p._id} className="aspect-square rounded-xl overflow-hidden bg-slate-100 relative">
                <img src={p.thumbUrl} alt={p.originalName} className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="font-display text-base font-semibold">Recent Client Activity</h2>
          <div className="space-y-2.5 max-h-64 overflow-y-auto">
            {(data?.recentActivity || []).slice(0, 8).map((act: any) => (
              <div
                key={act._id}
                className="flex items-center justify-between text-xs py-2 border-b border-borderbrand dark:border-slate-800 last:border-0"
              >
                <div>
                  <span className="font-semibold capitalize">{act.type}</span>{' '}
                  <span className="text-slatebrand">in {act.eventId?.title || 'Event'}</span>
                </div>
                <span className="text-slatebrand tabular-nums">
                  {new Date(act.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </StudioLayout>
  );
}
