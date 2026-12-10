import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PortalHeader } from '../components/layout/PortalHeader';
import { Card, Badge, Button } from '../components/ui/Primitives';
import { api } from '../services/api';

export function ShareGalleryPage() {
  const { token } = useParams();

  const { data, isLoading, error } = useQuery({
    queryKey: ['share-gallery', token],
    queryFn: async () => (await api.get(`/portal/share/${token}`)).data.data,
  });

  return (
    <div className="min-h-screen bg-canvas dark:bg-slate-950 text-navy dark:text-white">
      <PortalHeader />
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10">
        {isLoading && <p className="text-sm text-slatebrand">Loading shared memories...</p>}
        {error && (
          <Card className="p-10 text-center space-y-3">
            <h1 className="font-display text-xl font-bold">Shared Link Expired</h1>
            <p className="text-sm text-slatebrand">{(error as Error).message}</p>
            <Link to="/portal">
              <Button>Open Client Portal</Button>
            </Link>
          </Card>
        )}
        {data && (
          <div className="space-y-6">
            <Card className="p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <Badge variant="violet">Shared Collection</Badge>
                <h1 className="font-display text-2xl font-bold mt-2">{data.event?.title}</h1>
                <p className="text-xs text-slatebrand mt-1 tabular-nums">
                  {data.photos?.length || 0} photos • Expires{' '}
                  {data.expiresAt ? new Date(data.expiresAt).toLocaleDateString() : 'Never'}
                </p>
              </div>
              <Link to={`/portal?code=${data.event?.eventCode || ''}`}>
                <Button>Find Your Own Photos via Selfie</Button>
              </Link>
            </Card>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {(data.photos || []).map((p: any) => (
                <div
                  key={p._id}
                  className="rounded-2xl overflow-hidden border border-borderbrand dark:border-slate-800 bg-white dark:bg-slate-900"
                >
                  <img src={p.previewUrl} alt={p.originalName} className="w-full h-64 object-cover" />
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
