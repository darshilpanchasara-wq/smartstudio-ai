import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, FileDown, RefreshCw, ExternalLink, Tv } from 'lucide-react';
import { StudioLayout } from '../../components/layout/StudioLayout';
import { Button, Card, Badge } from '../../components/ui/Primitives';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../services/api';
import { StudioEvent } from '../../types';

export function QrGeneratorPage() {
  const [params] = useSearchParams();
  const [selectedEventId, setSelectedEventId] = useState(params.get('eventId') || '');
  const { toast } = useToast();

  const { data: events = [] } = useQuery({
    queryKey: ['studio-events'],
    queryFn: async () => (await api.get('/events')).data.data as StudioEvent[],
  });

  useEffect(() => {
    if (!selectedEventId && events.length > 0) setSelectedEventId(events[0]._id);
  }, [events, selectedEventId]);

  const current = events.find((e) => e._id === selectedEventId);
  const portalUrl = current
    ? `${window.location.origin}/portal?code=${current.eventCode}`
    : window.location.origin;

  const copyText = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    toast({ title: `${label} copied to clipboard` });
  };

  const downloadPosterPdf = async () => {
    if (!current) return;
    const res = await api.get(`/events/${current._id}/qr-poster`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${current.eventCode}-QR-Poster.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const regenerateQr = async () => {
    if (!current) return;
    await api.post(`/events/${current._id}/qr`);
    toast({ title: 'QR code refreshed' });
  };

  return (
    <StudioLayout
      title="QR Code Generator"
      subtitle="Generate printable venue QR posters and shareable client access codes."
    >
      <div className="grid lg:grid-cols-2 gap-8 items-start">
        <Card className="p-6 space-y-5">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Select Event</label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="w-full rounded-[10px] border border-borderbrand dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-medium"
            >
              {events.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.title} ({e.eventCode})
                </option>
              ))}
            </select>
          </div>

          {current && (
            <>
              <div className="p-4 rounded-xl bg-canvas dark:bg-slate-950 border border-borderbrand dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slatebrand">Event Access Code</span>
                  <Badge variant="violet">Active</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-2xl font-bold tracking-wider text-navy dark:text-white">
                    {current.eventCode}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copyText(current.eventCode, 'Event code')}
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Code
                  </Button>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-canvas dark:bg-slate-950 border border-borderbrand dark:border-slate-800 space-y-2">
                <span className="text-xs font-semibold text-slatebrand">Direct Client Portal Link</span>
                <div className="flex items-center gap-2">
                  <code className="flex-1 font-mono text-xs truncate text-violet-600">
                    {portalUrl}
                  </code>
                  <Button size="sm" variant="outline" onClick={() => copyText(portalUrl, 'Portal URL')}>
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                  <a href={portalUrl} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="ghost">
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Button>
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button onClick={downloadPosterPdf}>
                  <FileDown className="w-4 h-4" /> Download Printable QR Poster (PDF)
                </Button>
                <Button variant="outline" onClick={regenerateQr}>
                  <RefreshCw className="w-4 h-4" /> Refresh QR
                </Button>
                <a href={`/slideshow/${current.eventCode}`} target="_blank" rel="noreferrer">
                  <Button variant="secondary">
                    <Tv className="w-4 h-4" /> Launch Venue TV Slideshow
                  </Button>
                </a>
              </div>
            </>
          )}
        </Card>

        {/* Live Poster Card Preview */}
        {current && (
          <Card className="p-8 text-center space-y-5 bg-white dark:bg-slate-900">
            <div className="bg-navy text-white rounded-2xl p-6">
              <p className="text-xs uppercase tracking-widest text-violet-300 font-semibold">
                Scan to Find Your Photos
              </p>
              <h2 className="font-display text-2xl font-bold mt-1">{current.title}</h2>
              <p className="text-xs text-slate-300 mt-1">
                {new Date(current.date).toDateString()}
              </p>
            </div>
            <div className="inline-flex p-6 rounded-2xl border-2 border-borderbrand bg-white">
              <QRCodeSVG value={portalUrl} size={220} fgColor="#111827" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slatebrand uppercase tracking-wider">
                Or Enter Event Code
              </p>
              <p className="font-mono text-2xl font-bold text-violet-600 mt-1">
                {current.eventCode}
              </p>
            </div>
          </Card>
        )}
      </div>
    </StudioLayout>
  );
}
