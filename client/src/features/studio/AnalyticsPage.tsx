import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Eye, Download, Search, Heart } from 'lucide-react';
import { StudioLayout } from '../../components/layout/StudioLayout';
import { Card } from '../../components/ui/Primitives';
import { api } from '../../services/api';
import { StudioEvent } from '../../types';

export function AnalyticsPage() {
  const [selectedEventId, setSelectedEventId] = useState('');

  const { data: events = [] } = useQuery({
    queryKey: ['studio-events'],
    queryFn: async () => (await api.get('/events')).data.data as StudioEvent[],
  });

  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(events[0]._id);
  }, [events, selectedEventId]);

  const { data: statsData } = useQuery({
    queryKey: ['event-analytics', selectedEventId],
    enabled: Boolean(selectedEventId),
    queryFn: async () => (await api.get(`/events/${selectedEventId}/stats`)).data.data,
  });

  const evt = statsData?.event as StudioEvent | undefined;

  return (
    <StudioLayout title="Event Analytics" subtitle="Track views, unique visitors, selfie searches, and most-liked photos.">
      <div className="mb-6">
        <select
          value={selectedEventId}
          onChange={(e) => setSelectedEventId(e.target.value)}
          className="rounded-[10px] border border-borderbrand dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-medium"
        >
          {events.map((e) => (
            <option key={e._id} value={e._id}>
              {e.title} ({e.eventCode})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Gallery Views', value: evt?.stats?.views ?? 0, icon: Eye },
          { label: 'Unique Visitors', value: evt?.stats?.uniqueVisitors ?? 0, icon: Heart },
          { label: 'AI Selfie Searches', value: evt?.stats?.clientSearches ?? 0, icon: Search },
          { label: 'Photo Downloads', value: evt?.stats?.downloads ?? 0, icon: Download },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="p-5">
              <div className="flex items-center justify-between text-slatebrand text-xs font-semibold">
                <span>{item.label}</span>
                <Icon className="w-4 h-4 text-violet-500" />
              </div>
              <p className="font-display text-2xl font-bold mt-2 tabular-nums">
                {item.value.toLocaleString()}
              </p>
            </Card>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h2 className="font-display text-base font-semibold mb-4">Peak Activity Hours</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statsData?.hourlyActivity || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="hour" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#7456F1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="font-display text-base font-semibold">Most-Liked Photos</h2>
          <div className="space-y-3">
            {(statsData?.topLiked || []).map((p: any) => (
              <div
                key={p._id}
                className="flex items-center justify-between p-3 rounded-xl border border-borderbrand dark:border-slate-800 text-xs"
              >
                <span className="font-semibold truncate">{p.originalName}</span>
                <span className="font-mono text-violet-600 font-semibold tabular-nums">
                  ♥ {p.likesCount} likes
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </StudioLayout>
  );
}
