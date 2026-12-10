import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ScanFace,
  Users,
  Sparkles,
  RefreshCw,
  Merge,
  AlertTriangle,
  Wand2,
  ArrowRight,
  Edit3,
} from 'lucide-react';
import { StudioLayout } from '../../components/layout/StudioLayout';
import { Button, Card, Badge, Input } from '../../components/ui/Primitives';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../services/api';
import { PersonClusterItem, PhotoItem, StudioEvent } from '../../types';

const workflowSteps = [
  'Photo Upload',
  'Face Detection',
  'Face Indexing',
  'AI Matching',
  'Client Gallery',
];

export function AiFaceRecognitionPage() {
  const [selectedEventId, setSelectedEventId] = useState('');
  const [smartFilter, setSmartFilter] = useState<'all' | 'blurry' | 'duplicates' | 'closedEyes' | 'noFaces'>('all');
  const [selectedClusterIds, setSelectedClusterIds] = useState<string[]>([]);
  const [editingClusterId, setEditingClusterId] = useState<string | null>(null);
  const [labelInput, setLabelInput] = useState('');
  const [previewEnhancePhoto, setPreviewEnhancePhoto] = useState<PhotoItem | null>(null);

  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: events = [] } = useQuery({
    queryKey: ['studio-events'],
    queryFn: async () => (await api.get('/events')).data.data as StudioEvent[],
  });

  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(events[0]._id);
  }, [events, selectedEventId]);

  const currentEvent = events.find((e) => e._id === selectedEventId);

  const { data: people = [] } = useQuery({
    queryKey: ['event-people', selectedEventId],
    enabled: Boolean(selectedEventId),
    queryFn: async () => (await api.get(`/events/${selectedEventId}/people`)).data.data as PersonClusterItem[],
  });

  const { data: photosData } = useQuery({
    queryKey: ['event-photos-ai', selectedEventId, smartFilter],
    enabled: Boolean(selectedEventId),
    queryFn: async () =>
      (await api.get(`/events/${selectedEventId}/photos`, { params: { filter: smartFilter } })).data.data,
  });

  const photos = (photosData?.items || []) as PhotoItem[];

  const clusterMutation = useMutation({
    mutationFn: () => api.post(`/events/${selectedEventId}/people/cluster`),
    onSuccess: (res) => {
      toast({ title: `Clustered ${res.data.data.clustersCreated} people groups` });
      qc.invalidateQueries({ queryKey: ['event-people', selectedEventId] });
    },
    onError: (err: Error) => toast({ title: 'Clustering failed', description: err.message, variant: 'error' }),
  });

  const reindexMutation = useMutation({
    mutationFn: () => api.post(`/events/${selectedEventId}/photos/reindex`),
    onSuccess: (res) => {
      toast({ title: `FAISS index rebuilt (${res.data.data.indexedFaces} faces)` });
    },
    onError: (err: Error) => toast({ title: 'Re-index failed', description: err.message, variant: 'error' }),
  });

  const renameMutation = useMutation({
    mutationFn: ({ id, label }: { id: string; label: string }) =>
      api.patch(`/events/${selectedEventId}/people/${id}`, { label }),
    onSuccess: () => {
      toast({ title: 'Person cluster renamed' });
      setEditingClusterId(null);
      qc.invalidateQueries({ queryKey: ['event-people', selectedEventId] });
    },
  });

  const mergeMutation = useMutation({
    mutationFn: () =>
      api.post(`/events/${selectedEventId}/people/merge`, { clusterIds: selectedClusterIds }),
    onSuccess: () => {
      toast({ title: 'Clusters merged' });
      setSelectedClusterIds([]);
      qc.invalidateQueries({ queryKey: ['event-people', selectedEventId] });
    },
  });

  const applyEnhanceMutation = useMutation({
    mutationFn: (photoId: string) =>
      api.post(`/events/${selectedEventId}/photos/${photoId}/enhance`),
    onSuccess: (res) => {
      toast({ title: 'AI enhancement permanently saved to photo!' });
      setPreviewEnhancePhoto(res.data.data);
      qc.invalidateQueries({ queryKey: ['event-photos-ai', selectedEventId] });
    },
    onError: (err: Error) => toast({ title: 'Enhance failed', description: err.message, variant: 'error' }),
  });

  const toggleClusterSelect = (id: string) => {
    setSelectedClusterIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <StudioLayout
      title="AI Face Recognition & Smart Tools"
      subtitle="Unsupervised face clustering, FAISS vector indexing, and smart quality culling."
    >
      {/* Visual AI Workflow Pipeline */}
      <Card className="p-5 mb-6 bg-white dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-500" />
            <h2 className="font-display text-sm font-semibold">Active AI Recognition Pipeline</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="rounded-lg border border-borderbrand dark:border-slate-700 bg-canvas dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold"
            >
              {events.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.title} ({e.eventCode})
                </option>
              ))}
            </select>
            <Button size="sm" variant="outline" onClick={() => clusterMutation.mutate()} loading={clusterMutation.isPending}>
              <Users className="w-3.5 h-3.5" /> Run People Clustering
            </Button>
            <Button size="sm" onClick={() => reindexMutation.mutate()} loading={reindexMutation.isPending}>
              <RefreshCw className="w-3.5 h-3.5" /> Rebuild FAISS Index
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {workflowSteps.map((step, idx) => (
            <React.Fragment key={step}>
              <div className="px-3.5 py-2 rounded-xl bg-lavender dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 text-xs font-semibold text-violet-700 dark:text-violet-200">
                {step}
              </div>
              {idx < workflowSteps.length - 1 && <ArrowRight className="w-4 h-4 text-violet-400" />}
            </React.Fragment>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 pt-4 border-t border-borderbrand dark:border-slate-800 text-xs">
          <div>
            <p className="text-slatebrand">Total Images Scanned</p>
            <p className="font-display text-xl font-bold tabular-nums mt-0.5">
              {currentEvent?.stats?.photoCount || 0}
            </p>
          </div>
          <div>
            <p className="text-slatebrand">Faces Detected</p>
            <p className="font-display text-xl font-bold text-violet-600 tabular-nums mt-0.5">
              {currentEvent?.stats?.faceCount || 0}
            </p>
          </div>
          <div>
            <p className="text-slatebrand">Successfully Processed</p>
            <p className="font-display text-xl font-bold text-successbrand tabular-nums mt-0.5">
              {currentEvent?.stats?.processedCount || 0}
            </p>
          </div>
          <div>
            <p className="text-slatebrand">Identified People Clusters</p>
            <p className="font-display text-xl font-bold tabular-nums mt-0.5">{people.length}</p>
          </div>
        </div>
      </Card>

      {/* People View (Clustered Faces) */}
      <Card className="p-6 mb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold">People View (Auto-Clustered Faces)</h2>
            <p className="text-xs text-slatebrand">
              Click to rename (e.g. &ldquo;Bride&rdquo;, &ldquo;Groom&rdquo;) or select two or more clusters to merge.
            </p>
          </div>
          {selectedClusterIds.length >= 2 && (
            <Button size="sm" onClick={() => mergeMutation.mutate()} loading={mergeMutation.isPending}>
              <Merge className="w-3.5 h-3.5" /> Merge {selectedClusterIds.length} Selected
            </Button>
          )}
        </div>

        {people.length === 0 ? (
          <p className="text-sm text-slatebrand py-4">
            No person clusters yet. Click &ldquo;Run People Clustering&rdquo; after uploading photos.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-4">
            {people.map((person) => {
              const selected = selectedClusterIds.includes(person._id);
              return (
                <div
                  key={person._id}
                  className={`rounded-2xl border p-3 transition-all ${
                    selected
                      ? 'border-violet-500 bg-lavender/40'
                      : 'border-borderbrand dark:border-slate-800 bg-canvas dark:bg-slate-950'
                  }`}
                >
                  <div
                    onClick={() => toggleClusterSelect(person._id)}
                    className="aspect-square rounded-xl overflow-hidden bg-slate-200 cursor-pointer mb-2.5 relative"
                  >
                    {person.avatarUrl ? (
                      <img src={person.avatarUrl} alt={person.label} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slatebrand">
                        <ScanFace className="w-8 h-8" />
                      </div>
                    )}
                    <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-navy/80 text-white text-[10px] font-mono tabular-nums">
                      {person.photoCount} photos
                    </span>
                  </div>

                  {editingClusterId === person._id ? (
                    <div className="flex gap-1">
                      <Input
                        value={labelInput}
                        onChange={(e) => setLabelInput(e.target.value)}
                        className="!py-1 !px-2 text-xs"
                      />
                      <Button
                        size="sm"
                        onClick={() => renameMutation.mutate({ id: person._id, label: labelInput })}
                      >
                        Save
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold truncate">{person.label}</span>
                      <button
                        onClick={() => {
                          setEditingClusterId(person._id);
                          setLabelInput(person.label);
                        }}
                        className="text-slatebrand hover:text-violet-500 p-1"
                        title="Rename person"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Smart Quality Culling & Enhancement Tools */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold">Smart Quality Culling &amp; Auto-Enhancement</h2>
            <p className="text-xs text-slatebrand">
              Inspect Laplacian blur scores, perceptual hash duplicates, closed eyes, and exposure fixes.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All Indexed'],
                ['blurry', 'Blurry'],
                ['duplicates', 'Duplicates'],
                ['closedEyes', 'Closed Eyes'],
                ['noFaces', 'No Faces'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setSmartFilter(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  smartFilter === k
                    ? 'bg-violet-500 text-white'
                    : 'bg-canvas dark:bg-slate-800 text-slatebrand hover:text-navy'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {photos.map((p) => (
            <div
              key={p._id}
              className="rounded-xl border border-borderbrand dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900"
            >
              <div className="aspect-[4/3] relative bg-slate-100">
                <img src={p.thumbUrl} alt={p.originalName} className="w-full h-full object-cover" />
                <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                  {p.flags?.blurry && <Badge variant="warning">Blurry</Badge>}
                  {p.flags?.duplicate && <Badge variant="error">Duplicate</Badge>}
                  {p.flags?.closedEyes && <Badge variant="warning">Closed Eyes</Badge>}
                </div>
                <div className="absolute bottom-2 right-2 bg-navy/85 text-white px-2 py-0.5 rounded text-[10px] font-mono tabular-nums">
                  {p.faceCount} faces • Blur {Math.round(p.blurScore)}
                </div>
              </div>
              <div className="p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{p.originalName}</p>
                  <p className="text-[11px] text-slatebrand truncate">
                    Tags: {(p.tags || []).join(', ') || 'ceremony'}
                  </p>
                </div>
                <button
                  onClick={() => setPreviewEnhancePhoto(p)}
                  className="p-1.5 rounded-lg bg-lavender text-violet-600 hover:bg-violet-100"
                  title="Auto-enhance preview"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {previewEnhancePhoto && (
          <div className="mt-4 p-4 rounded-2xl border border-violet-200 bg-lavender/40 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-violet-600" />
                <span className="text-xs font-semibold">
                  Auto-Enhancement Preview — {previewEnhancePhoto.originalName} (
                  {previewEnhancePhoto.exposureStatus})
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Button
                  size="sm"
                  loading={applyEnhanceMutation.isPending}
                  onClick={() => applyEnhanceMutation.mutate(previewEnhancePhoto._id)}
                >
                  <Wand2 className="w-3.5 h-3.5" /> Save Enhanced Version Permanently
                </Button>
                <button
                  onClick={() => setPreviewEnhancePhoto(null)}
                  className="text-xs font-semibold text-violet-700"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] font-semibold text-slatebrand mb-1">Original</p>
                <img
                  src={previewEnhancePhoto.previewUrl}
                  alt="Before"
                  className="rounded-xl w-full h-48 object-cover"
                />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-violet-700 mb-1">
                  Suggested Auto-Enhance (Contrast ×
                  {previewEnhancePhoto.enhancement?.contrastMultiplier ?? 1.12})
                </p>
                <img
                  src={previewEnhancePhoto.previewUrl}
                  alt="After"
                  className="rounded-xl w-full h-48 object-cover"
                  style={{
                    filter: `brightness(${1 + (previewEnhancePhoto.enhancement?.brightnessDelta ?? 0.08)}) contrast(${previewEnhancePhoto.enhancement?.contrastMultiplier ?? 1.12})`,
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </Card>
    </StudioLayout>
  );
}
