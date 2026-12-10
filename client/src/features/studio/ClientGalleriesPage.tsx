import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Star,
  EyeOff,
  Trash2,
  BookOpen,
  FileDown,
  Sparkles,
  Check,
  ShieldAlert,
} from 'lucide-react';
import { StudioLayout } from '../../components/layout/StudioLayout';
import { Button, Card, Badge } from '../../components/ui/Primitives';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../services/api';
import { PhotoItem, StudioEvent } from '../../types';

export function ClientGalleriesPage() {
  const [params] = useSearchParams();
  const [selectedEventId, setSelectedEventId] = useState(params.get('eventId') || '');
  const [filter, setFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [tab, setTab] = useState<'photos' | 'albums' | 'proofing' | 'takedowns'>('photos');

  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: events = [] } = useQuery({
    queryKey: ['studio-events'],
    queryFn: async () => (await api.get('/events')).data.data as StudioEvent[],
  });

  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(events[0]._id);
  }, [events, selectedEventId]);

  const { data: photosData } = useQuery({
    queryKey: ['studio-gallery-photos', selectedEventId, filter],
    enabled: Boolean(selectedEventId),
    queryFn: async () =>
      (await api.get(`/events/${selectedEventId}/photos`, { params: { filter } })).data.data,
  });

  const { data: albums = [] } = useQuery({
    queryKey: ['event-albums', selectedEventId],
    enabled: Boolean(selectedEventId) && tab === 'albums',
    queryFn: async () => (await api.get(`/events/${selectedEventId}/albums`)).data.data,
  });

  const { data: proofings = [] } = useQuery({
    queryKey: ['event-proofings', selectedEventId],
    enabled: Boolean(selectedEventId) && tab === 'proofing',
    queryFn: async () => (await api.get(`/events/${selectedEventId}/albums/proofing`)).data.data,
  });

  const approveProofingMutation = useMutation({
    mutationFn: (proofingId: string) =>
      api.patch(`/events/${selectedEventId}/albums/proofing/${proofingId}`, { status: 'approved' }),
    onSuccess: () => {
      toast({ title: 'Couple album selection approved!' });
      qc.invalidateQueries({ queryKey: ['event-proofings', selectedEventId] });
    },
  });

  const { data: overview } = useQuery({
    queryKey: ['studio-overview'],
    enabled: tab === 'takedowns',
    queryFn: async () => (await api.get('/analytics/studio/overview')).data.data,
  });

  const bulkMutation = useMutation({
    mutationFn: (action: 'feature' | 'hide' | 'unhide' | 'delete') =>
      api.patch(`/events/${selectedEventId}/photos/bulk`, { photoIds: selectedIds, action }),
    onSuccess: (_res, action) => {
      toast({ title: `Bulk ${action} applied to ${selectedIds.length} photos` });
      setSelectedIds([]);
      qc.invalidateQueries({ queryKey: ['studio-gallery-photos', selectedEventId] });
    },
  });

  const autoAlbumMutation = useMutation({
    mutationFn: () => api.post(`/events/${selectedEventId}/albums/auto-suggest`),
    onSuccess: (res) => {
      toast({ title: `Generated ${res.data.data.length} AI album suggestions` });
      qc.invalidateQueries({ queryKey: ['event-albums', selectedEventId] });
    },
  });

  const resolveTakedownMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      api.patch(`/analytics/takedowns/${id}`, { status }),
    onSuccess: () => {
      toast({ title: 'Takedown request updated' });
      qc.invalidateQueries({ queryKey: ['studio-overview'] });
    },
  });

  const photos = (photosData?.items || []) as PhotoItem[];

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const downloadAlbumPdf = async (albumId: string, title: string) => {
    const res = await api.get(`/events/${selectedEventId}/albums/${albumId}/pdf`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <StudioLayout
      title="Client Galleries & Album Builder"
      subtitle="Curate event photos, auto-build PDF albums, and manage client takedown requests."
    >
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="rounded-[10px] border border-borderbrand dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium"
          >
            {events.map((e) => (
              <option key={e._id} value={e._id}>
                {e.title} ({e.eventCode})
              </option>
            ))}
          </select>

          <div className="flex rounded-xl border border-borderbrand dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
            {(
              [
                ['photos', 'Photo Manager'],
                ['albums', 'Album Builder'],
                ['proofing', 'Couple Proofing'],
                ['takedowns', 'Takedown Requests'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  tab === k ? 'bg-violet-500 text-white' : 'text-slatebrand'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'photos' && selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="violet">{selectedIds.length} selected</Badge>
            <Button size="sm" variant="outline" onClick={() => bulkMutation.mutate('feature')}>
              <Star className="w-3.5 h-3.5" /> Feature
            </Button>
            <Button size="sm" variant="outline" onClick={() => bulkMutation.mutate('hide')}>
              <EyeOff className="w-3.5 h-3.5" /> Hide
            </Button>
            <Button size="sm" variant="danger" onClick={() => bulkMutation.mutate('delete')}>
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </Button>
          </div>
        )}
      </div>

      {tab === 'photos' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {['all', 'featured', 'group', 'blurry', 'duplicates', 'noFaces', 'hidden'].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                  filter === f
                    ? 'bg-navy text-white'
                    : 'bg-white dark:bg-slate-900 border border-borderbrand dark:border-slate-700 text-slatebrand'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {photos.map((p) => {
              const selected = selectedIds.includes(p._id);
              return (
                <div
                  key={p._id}
                  onClick={() => toggleSelect(p._id)}
                  className={`group rounded-2xl border overflow-hidden cursor-pointer transition-all bg-white dark:bg-slate-900 ${
                    selected
                      ? 'border-2 border-violet-500 shadow-elevated'
                      : 'border-borderbrand dark:border-slate-800'
                  }`}
                >
                  <div className="aspect-[4/3] relative bg-slate-100">
                    <img src={p.thumbUrl} alt={p.originalName} className="w-full h-full object-cover" />
                    <div
                      className={`absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center border ${
                        selected
                          ? 'bg-violet-500 border-violet-500 text-white'
                          : 'bg-white/85 border-slate-300 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </div>
                    {p.featured && (
                      <div className="absolute top-2 left-2">
                        <Badge variant="violet">Featured</Badge>
                      </div>
                    )}
                    {p.hidden && (
                      <div className="absolute bottom-2 left-2">
                        <Badge variant="error">Hidden</Badge>
                      </div>
                    )}
                  </div>
                  <div className="p-2.5 flex items-center justify-between text-xs">
                    <span className="truncate font-medium">{p.originalName}</span>
                    <span className="text-slatebrand tabular-nums shrink-0">{p.faceCount}f</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'albums' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-slatebrand">
              Auto-generate curated wedding &amp; portrait albums by face and moment, then export as PDF.
            </p>
            <Button onClick={() => autoAlbumMutation.mutate()} loading={autoAlbumMutation.isPending}>
              <Sparkles className="w-4 h-4" /> Auto-Suggest Albums
            </Button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {albums.map((a: any) => (
              <Card key={a._id} className="overflow-hidden">
                <div className="h-40 bg-navy relative">
                  {a.coverUrl && (
                    <img src={a.coverUrl} alt={a.title} className="w-full h-full object-cover" />
                  )}
                  <Badge variant="violet" className="absolute top-3 left-3">
                    {a.theme}
                  </Badge>
                </div>
                <div className="p-5 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-semibold text-sm">{a.title}</h3>
                    <p className="text-xs text-slatebrand tabular-nums">
                      {a.photoIds?.length || 0} photos
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => downloadAlbumPdf(a._id, a.title)}>
                    <FileDown className="w-3.5 h-3.5" /> Export PDF
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'proofing' && (
        <div className="space-y-4">
          {proofings.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slatebrand">
              No couple proofing selections submitted yet for this event.
            </Card>
          ) : (
            proofings.map((sel: any) => (
              <Card key={sel._id} className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-base font-semibold">{sel.clientName}</h2>
                      <Badge variant={sel.status === 'approved' ? 'success' : 'violet'}>
                        {sel.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-slatebrand mt-0.5 tabular-nums">
                      {sel.items?.length || 0} / {sel.maxAllowed || 60} selected photos
                      {sel.clientEmail ? ` • ${sel.clientEmail}` : ''}
                    </p>
                  </div>
                  {sel.status !== 'approved' && (
                    <Button
                      size="sm"
                      loading={approveProofingMutation.isPending}
                      onClick={() => approveProofingMutation.mutate(sel._id)}
                    >
                      Approve Selection for Print
                    </Button>
                  )}
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(sel.items || []).map((item: any, idx: number) => (
                    <div
                      key={idx}
                      className="flex gap-3 p-3 rounded-xl border border-borderbrand dark:border-slate-800 bg-canvas dark:bg-slate-950"
                    >
                      {item.thumbUrl && (
                        <img
                          src={item.thumbUrl}
                          alt="Proof"
                          className="w-16 h-16 rounded-lg object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0 text-xs">
                        <p className="font-semibold truncate">
                          {item.photoId?.originalName || `Photo #${idx + 1}`}
                        </p>
                        <p className="text-slatebrand mt-1">
                          {item.note || 'No retouching notes'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'takedowns' && (
        <Card className="p-6 space-y-4">
          <h2 className="font-display text-base font-semibold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-violet-500" /> Guest Photo Removal Requests (GDPR / DPDP)
          </h2>
          {(overview?.pendingTakedowns || []).length === 0 ? (
            <p className="text-sm text-slatebrand">No pending takedown requests.</p>
          ) : (
            <div className="space-y-3">
              {overview.pendingTakedowns.map((t: any) => (
                <div
                  key={t._id}
                  className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-borderbrand dark:border-slate-800"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {t.eventId?.title} • {t.photoId?.originalName}
                    </p>
                    <p className="text-xs text-slatebrand mt-0.5">
                      Reason: {t.reason} ({t.requesterEmail || 'Anonymous guest'})
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => resolveTakedownMutation.mutate({ id: t._id, status: 'approved' })}
                    >
                      Approve &amp; Hide Photo
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => resolveTakedownMutation.mutate({ id: t._id, status: 'rejected' })}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </StudioLayout>
  );
}
