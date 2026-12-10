import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus, Trash2, Send } from 'lucide-react';
import { StudioLayout } from '../../components/layout/StudioLayout';
import { Button, Card, Input, Badge } from '../../components/ui/Primitives';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../services/api';
import { useAppStore } from '../../app/store';

export function SettingsPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const setStudio = useAppStore((s) => s.setStudio);

  const { data: studio } = useQuery({
    queryKey: ['my-studio'],
    queryFn: async () => (await api.get('/studios/me')).data.data,
  });

  const { data: team = [] } = useQuery({
    queryKey: ['studio-team'],
    queryFn: async () => (await api.get('/studios/me/team')).data.data,
  });

  const { data: leads = [] } = useQuery({
    queryKey: ['studio-leads'],
    queryFn: async () => (await api.get('/studios/me/leads')).data.data,
  });

  const updateLeadMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/studios/me/leads/${id}`, { status }),
    onSuccess: () => {
      toast({ title: 'Inquiry status updated' });
      qc.invalidateQueries({ queryKey: ['studio-leads'] });
    },
  });

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+91 98795 98568');
  const [city, setCity] = useState('');
  const [watermarkText, setWatermarkText] = useState('');
  const [watermarkEnabled, setWatermarkEnabled] = useState(true);
  const [threshold, setThreshold] = useState(0.4);
  const [retentionDays, setRetentionDays] = useState(90);

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');

  useEffect(() => {
    if (studio) {
      setName(studio.name || '');
      setPhone(studio.phone || '+91 98795 98568');
      setCity(studio.city || '');
      setWatermarkText(studio.branding?.watermarkText || '');
      setWatermarkEnabled(studio.branding?.watermarkEnabled ?? true);
      setThreshold(studio.settings?.defaultMatchThreshold ?? 0.4);
      setRetentionDays(studio.settings?.retentionDays ?? 90);
    }
  }, [studio]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.patch('/studios/me', {
        name,
        phone,
        city,
        branding: { watermarkText, watermarkEnabled },
        settings: { defaultMatchThreshold: Number(threshold), retentionDays: Number(retentionDays) },
      }),
    onSuccess: (res) => {
      setStudio(res.data.data);
      toast({ title: 'Studio settings saved' });
    },
  });

  const inviteMutation = useMutation({
    mutationFn: () => api.post('/studios/me/team', { name: inviteName, email: inviteEmail }),
    onSuccess: () => {
      toast({ title: 'Team member invited' });
      setInviteName('');
      setInviteEmail('');
      qc.invalidateQueries({ queryKey: ['studio-team'] });
    },
    onError: (err: Error) => toast({ title: 'Invite failed', description: err.message, variant: 'error' }),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/studios/me/team/${id}`),
    onSuccess: () => {
      toast({ title: 'Team member removed' });
      qc.invalidateQueries({ queryKey: ['studio-team'] });
    },
  });

  const testNotification = async (channel: 'email' | 'whatsapp') => {
    const res = await api.post('/notifications/send-test', { channel });
    toast({
      title: `${channel.toUpperCase()} test dispatched`,
      description: `Adapter mode: ${res.data.data.mode}`,
    });
  };

  return (
    <StudioLayout title="Studio Settings & Team" subtitle="Configure branding, watermarks, AI threshold, and team permissions.">
      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <h2 className="font-display text-base font-semibold">Studio Profile &amp; Branding</h2>
          <Input label="Studio Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            label="WhatsApp Bot & Studio Phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98795 98568"
          />
          <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} />
          <Input
            label="Watermark Text"
            value={watermarkText}
            onChange={(e) => setWatermarkText(e.target.value)}
          />
          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={watermarkEnabled}
              onChange={(e) => setWatermarkEnabled(e.target.checked)}
            />
            Apply watermark to preview images
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Default AI Match Threshold"
              type="number"
              step="0.05"
              min="0.2"
              max="0.8"
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
            />
            <Input
              label="Retention Days"
              type="number"
              min="7"
              max="3650"
              value={retentionDays}
              onChange={(e) => setRetentionDays(Number(e.target.value))}
            />
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button onClick={() => saveMutation.mutate()} loading={saveMutation.isPending}>
              Save Settings
            </Button>
            <Button variant="outline" onClick={() => testNotification('email')}>
              <Send className="w-3.5 h-3.5" /> Test Email
            </Button>
            <Button variant="outline" onClick={() => testNotification('whatsapp')}>
              <Send className="w-3.5 h-3.5" /> Test WhatsApp
            </Button>
          </div>
        </Card>

        <Card className="p-6 space-y-5">
          <h2 className="font-display text-base font-semibold">Team Accounts (Photographers &amp; Editors)</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              inviteMutation.mutate();
            }}
            className="grid sm:grid-cols-3 gap-2 items-end"
          >
            <Input
              label="Name"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Rohan Desai"
              required
            />
            <Input
              label="Email"
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="rohan@studio.in"
              required
            />
            <Button type="submit" loading={inviteMutation.isPending}>
              <UserPlus className="w-4 h-4" /> Invite
            </Button>
          </form>

          <div className="space-y-2.5">
            {team.map((m: any) => (
              <div
                key={m._id}
                className="flex items-center justify-between p-3 rounded-xl border border-borderbrand dark:border-slate-800 text-xs"
              >
                <div>
                  <p className="font-semibold">{m.name}</p>
                  <p className="text-slatebrand">{m.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="violet">{m.permissions?.length || 0} perms</Badge>
                  <button
                    onClick={() => removeMutation.mutate(m._id)}
                    className="p-1 text-red-500 hover:bg-red-50 rounded"
                    title="Remove team member"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Booking Leads & Inquiries from Client Galleries */}
      <Card className="p-6 mt-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold">
              Client Gallery Booking Inquiries (Leads)
            </h2>
            <p className="text-xs text-slatebrand">
              Guests who clicked &ldquo;Book MURLIDHAR STUDIO&rdquo; inside delivered event galleries.
            </p>
          </div>
          <Badge variant="violet">{leads.length} inquiries</Badge>
        </div>

        {leads.length === 0 ? (
          <p className="text-sm text-slatebrand">No event booking inquiries yet.</p>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {leads.map((lead: any) => (
              <div
                key={lead._id}
                className="p-4 rounded-xl border border-borderbrand dark:border-slate-800 bg-canvas dark:bg-slate-950 flex flex-col justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">{lead.name}</span>
                    <Badge
                      variant={
                        lead.status === 'booked'
                          ? 'success'
                          : lead.status === 'contacted'
                            ? 'violet'
                            : 'warning'
                      }
                    >
                      {lead.status}
                    </Badge>
                  </div>
                  <p className="text-slatebrand font-mono">
                    {lead.phone} {lead.email ? `• ${lead.email}` : ''}
                  </p>
                  <p className="text-slatebrand">
                    {lead.eventType || 'Event'} {lead.eventDate ? `on ${lead.eventDate}` : ''}
                  </p>
                  {lead.message && <p className="text-navy dark:text-slate-200 pt-1">{lead.message}</p>}
                </div>
                <div className="flex gap-2 pt-2 border-t border-borderbrand dark:border-slate-800">
                  {(['new', 'contacted', 'booked'] as const).map((st) => (
                    <button
                      key={st}
                      onClick={() => updateLeadMutation.mutate({ id: lead._id, status: st })}
                      className={`px-2.5 py-1 rounded-lg font-semibold capitalize ${
                        lead.status === st
                          ? 'bg-navy text-white'
                          : 'bg-white dark:bg-slate-900 border border-borderbrand text-slatebrand'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </StudioLayout>
  );
}
