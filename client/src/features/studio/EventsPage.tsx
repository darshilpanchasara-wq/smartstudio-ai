import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  CalendarDays,
  QrCode,
  Copy,
  Trash2,
  Eye,
  Archive,
  MapPin,
} from 'lucide-react';
import { StudioLayout } from '../../components/layout/StudioLayout';
import { Button, Card, Badge, Input, Modal, EmptyState } from '../../components/ui/Primitives';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../services/api';
import { EventType, StudioEvent } from '../../types';

const categories: { value: string; label: string }[] = [
  { value: 'all', label: 'All Categories' },
  { value: 'wedding', label: 'Wedding' },
  { value: 'engagement', label: 'Engagement' },
  { value: 'birthday', label: 'Birthday' },
  { value: 'reception', label: 'Reception' },
  { value: 'pre-wedding', label: 'Pre-Wedding' },
  { value: 'corporate', label: 'Corporate Events' },
];

export function EventsPage() {
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [type, setType] = useState<EventType>('wedding');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'password' | 'private'>('public');
  const [accessScope, setAccessScope] = useState<'full' | 'personal_only'>('full');
  const [allowGuestUploads, setAllowGuestUploads] = useState(true);
  const [subEventsInput, setSubEventsInput] = useState('Haldi, Sangeet, Wedding Pheras, Reception');
  const [proofingLimit, setProofingLimit] = useState(60);
  const [paidHdEnabled, setPaidHdEnabled] = useState(false);
  const [hdPriceInr, setHdPriceInr] = useState(99);
  const [password, setPassword] = useState('');
  const [watermarkPreviewOnly, setWatermarkPreviewOnly] = useState(false);

  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['studio-events', search, category],
    queryFn: async () => {
      const res = await api.get('/events', { params: { search, type: category } });
      return res.data.data as StudioEvent[];
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/events', {
        title,
        type,
        date,
        location,
        privacy,
        accessScope,
        allowGuestUploads,
        subEvents: subEventsInput.split(',').map((s) => s.trim()).filter(Boolean),
        proofingLimit: Number(proofingLimit) || 60,
        password: privacy === 'password' ? password : undefined,
        downloadPolicy: { watermarkPreviewOnly, paidHdEnabled, hdPriceInr: Number(hdPriceInr) || 99 },
      }),
    onSuccess: () => {
      toast({ title: 'Event created successfully' });
      setModalOpen(false);
      setTitle('');
      setLocation('');
      setPassword('');
      qc.invalidateQueries({ queryKey: ['studio-events'] });
    },
    onError: (err: Error) => toast({ title: 'Could not create event', description: err.message, variant: 'error' }),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => api.post(`/events/${id}/duplicate`),
    onSuccess: () => {
      toast({ title: 'Event duplicated' });
      qc.invalidateQueries({ queryKey: ['studio-events'] });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/events/${id}`, { status: 'archived' }),
    onSuccess: () => {
      toast({ title: 'Event archived' });
      qc.invalidateQueries({ queryKey: ['studio-events'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/events/${id}`),
    onSuccess: () => {
      toast({ title: 'Event deleted' });
      qc.invalidateQueries({ queryKey: ['studio-events'] });
    },
  });

  return (
    <StudioLayout title="My Events" subtitle="Create, configure privacy policies, and manage event photo collections.">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slatebrand absolute left-3 top-3" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events or code..."
              className="w-full pl-9 pr-3 py-2 rounded-[10px] border border-borderbrand dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <button
                key={c.value}
                onClick={() => setCategory(c.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  category === c.value
                    ? 'bg-violet-500 text-white'
                    : 'bg-white dark:bg-slate-900 border border-borderbrand dark:border-slate-700 text-slatebrand hover:text-navy'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <Button onClick={() => setModalOpen(true)}>
          <Plus className="w-4 h-4" /> Create New Event
        </Button>
      </div>

      {!isLoading && events.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="w-6 h-6" />}
          title="No events match your filter"
          description="Create your first wedding, reception, or corporate event to generate a QR code and upload photographs."
          action={<Button onClick={() => setModalOpen(true)}>Create New Event</Button>}
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((evt) => (
            <Card key={evt._id} className="overflow-hidden flex flex-col">
              <div className="h-44 bg-navy relative overflow-hidden">
                {evt.coverUrl ? (
                  <img src={evt.coverUrl} alt={evt.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-violet-300 text-sm font-medium">
                    No cover photo yet
                  </div>
                )}
                <div className="absolute top-3 left-3 flex gap-1.5">
                  <Badge variant="violet" className="capitalize">
                    {evt.type}
                  </Badge>
                  <Badge variant={evt.status === 'active' ? 'success' : 'neutral'}>
                    {evt.status}
                  </Badge>
                </div>
                <div className="absolute bottom-3 right-3 bg-navy/85 text-white px-2.5 py-1 rounded-lg font-mono text-xs font-semibold">
                  {evt.eventCode}
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <h3 className="font-display text-base font-bold text-navy dark:text-white">
                    {evt.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slatebrand mt-1.5 tabular-nums">
                    <span>{new Date(evt.date).toLocaleDateString()}</span>
                    {evt.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {evt.location}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center rounded-xl bg-canvas dark:bg-slate-800 p-2.5 text-xs">
                    <div>
                      <p className="font-bold tabular-nums">{evt.stats?.photoCount || 0}</p>
                      <p className="text-[11px] text-slatebrand">Photos</p>
                    </div>
                    <div>
                      <p className="font-bold tabular-nums">{evt.stats?.processedCount || 0}</p>
                      <p className="text-[11px] text-slatebrand">AI Done</p>
                    </div>
                    <div>
                      <p className="font-bold tabular-nums">{evt.stats?.clientSearches || 0}</p>
                      <p className="text-[11px] text-slatebrand">Searches</p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-borderbrand dark:border-slate-800 gap-2">
                  <Link to={`/studio/galleries?eventId=${evt._id}`} className="flex-1">
                    <Button size="sm" variant="primary" className="w-full">
                      <Eye className="w-3.5 h-3.5" /> View Event
                    </Button>
                  </Link>
                  <Link to={`/studio/qr?eventId=${evt._id}`}>
                    <Button size="sm" variant="outline" title="QR Code">
                      <QrCode className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="outline"
                    title="Duplicate"
                    onClick={() => duplicateMutation.mutate(evt._id)}
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    title="Archive"
                    onClick={() => archiveMutation.mutate(evt._id)}
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Delete"
                    onClick={() => deleteMutation.mutate(evt._id)}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-500" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create New Event">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Event Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Kabir & Diya Udaipur Wedding"
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Category</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as EventType)}
                className="w-full rounded-[10px] border border-borderbrand dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
              >
                {categories
                  .filter((c) => c.value !== 'all')
                  .map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
              </select>
            </div>
            <Input
              label="Event Date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
          <Input
            label="Venue / Location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="City Palace, Jaipur"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Access Privacy</label>
              <select
                value={privacy}
                onChange={(e) => setPrivacy(e.target.value as any)}
                className="w-full rounded-[10px] border border-borderbrand dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
              >
                <option value="public">Public via Event Code</option>
                <option value="password">Password Protected</option>
                <option value="private">Private (Studio Only)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Guest Gallery Scope</label>
              <select
                value={accessScope}
                onChange={(e) => setAccessScope(e.target.value as 'full' | 'personal_only')}
                className="w-full rounded-[10px] border border-borderbrand dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
              >
                <option value="full">Full Event + Selfie Match</option>
                <option value="personal_only">Personal-Only (Selfie Match Only)</option>
              </select>
            </div>
            {privacy === 'password' && (
              <Input
                label="Event Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            )}
          </div>
          <Input
            label="Sub-Events / Ceremonies (comma-separated)"
            value={subEventsInput}
            onChange={(e) => setSubEventsInput(e.target.value)}
            placeholder="Haldi, Sangeet, Wedding Pheras, Reception"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Album Proofing Limit (photos)"
              type="number"
              min="5"
              max="1000"
              value={proofingLimit}
              onChange={(e) => setProofingLimit(Number(e.target.value))}
            />
            {paidHdEnabled && (
              <Input
                label="HD Unlock Price (INR)"
                type="number"
                min="10"
                value={hdPriceInr}
                onChange={(e) => setHdPriceInr(Number(e.target.value))}
              />
            )}
          </div>
          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={paidHdEnabled}
              onChange={(e) => setPaidHdEnabled(e.target.checked)}
              className="rounded border-borderbrand text-violet-500"
            />
            Charge guests to unlock unwatermarked HD downloads
          </label>
          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={allowGuestUploads}
              onChange={(e) => setAllowGuestUploads(e.target.checked)}
              className="rounded border-borderbrand text-violet-500"
            />
            Allow guests to upload candid photos into Guest Candids folder
          </label>
          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={watermarkPreviewOnly}
              onChange={(e) => setWatermarkPreviewOnly(e.target.checked)}
              className="rounded border-borderbrand text-violet-500"
            />
            Deliver watermarked previews for downloads
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              Create Event &amp; Generate QR
            </Button>
          </div>
        </form>
      </Modal>
    </StudioLayout>
  );
}
