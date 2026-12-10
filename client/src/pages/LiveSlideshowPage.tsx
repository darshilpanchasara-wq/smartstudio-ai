import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { Play, Pause, Maximize2, ArrowLeft, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { PhotoItem } from '../types';

export function LiveSlideshowPage() {
  const { eventCode = '' } = useParams();
  const [eventInfo, setEventInfo] = useState<{
    _id: string;
    title: string;
    type: string;
    date: string;
    location?: string;
    eventCode: string;
  } | null>(null);
  const [studioName, setStudioName] = useState('MURLIDHAR STUDIO');
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/portal/slideshow/${eventCode}`)
      .then((res) => {
        setEventInfo(res.data.data.event);
        setStudioName(res.data.data.studio?.name || 'MURLIDHAR STUDIO');
        setPhotos(res.data.data.photos || []);
      })
      .catch((err) => setError((err as Error).message));
  }, [eventCode]);

  useEffect(() => {
    if (!eventInfo?._id) return;
    const socket = getSocket();
    socket.emit('join:event', eventInfo._id);
    const onLive = (payload: { photoId: string; thumbUrl: string }) => {
      // Refresh slideshow feed to include newly AI-indexed live event photos
      api
        .get(`/portal/slideshow/${eventCode}`)
        .then((res) => setPhotos(res.data.data.photos || []))
        .catch(() => undefined);
    };
    socket.on('event:live-photo', onLive);
    return () => {
      socket.off('event:live-photo', onLive);
    };
  }, [eventInfo?._id, eventCode]);

  useEffect(() => {
    if (!playing || photos.length <= 1) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % photos.length), 4500);
    return () => clearInterval(t);
  }, [playing, photos.length]);

  const current = photos[index];
  const portalUrl = `${window.location.origin}/portal?code=${eventCode.toUpperCase()}`;

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => undefined);
    } else {
      document.exitFullscreen().catch(() => undefined);
    }
  };

  if (error) {
    return (
      <div className="min-h-screen bg-navy text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <p className="font-display text-2xl font-bold">Slideshow Unavailable</p>
        <p className="text-sm text-slate-300">{error}</p>
        <Link to="/" className="px-4 py-2 rounded-lg bg-violet-500 text-sm font-semibold">
          Back Home
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen h-screen bg-[#070B14] text-white relative overflow-hidden flex items-center justify-center">
      {current ? (
        <AnimatePresence mode="wait">
          <motion.img
            key={current._id}
            src={current.previewUrl}
            alt={current.originalName}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7 }}
            className="w-full h-full object-contain"
          />
        </AnimatePresence>
      ) : (
        <div className="text-slate-400 text-sm">Waiting for live event photos...</div>
      )}

      {/* Top Branding Overlay */}
      <div className="absolute top-5 left-6 right-6 flex items-center justify-between pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-3 bg-navy/80 backdrop-blur px-4 py-2.5 rounded-2xl border border-white/10">
          <div className="w-8 h-8 rounded-lg bg-violet-500 flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-widest text-violet-300 font-semibold">
              {studioName} • Live Venue Wall
            </p>
            <p className="font-display text-sm font-bold">{eventInfo?.title || eventCode}</p>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={() => setPlaying((p) => !p)}
            className="p-2.5 rounded-xl bg-navy/80 backdrop-blur border border-white/10 hover:bg-navy"
            aria-label="Play or pause"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            onClick={toggleFullscreen}
            className="p-2.5 rounded-xl bg-navy/80 backdrop-blur border border-white/10 hover:bg-navy"
            aria-label="Toggle fullscreen"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <Link
            to="/studio/qr"
            className="p-2.5 rounded-xl bg-navy/80 backdrop-blur border border-white/10 hover:bg-navy"
            aria-label="Back to studio"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Bottom Corner Scan-to-Get-Photos QR Overlay */}
      <div className="absolute bottom-6 right-6 bg-white text-navy p-3.5 rounded-2xl shadow-elevated flex items-center gap-3.5 max-w-xs">
        <QRCodeSVG value={portalUrl} size={78} fgColor="#111827" />
        <div className="space-y-0.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-violet-600">
            Scan for Your Photos
          </p>
          <p className="font-mono text-lg font-extrabold leading-tight">{eventCode.toUpperCase()}</p>
          <p className="text-[11px] text-slatebrand leading-snug">
            Upload a selfie to unlock your gallery
          </p>
        </div>
      </div>

      {/* Slide Counter */}
      {photos.length > 0 && (
        <div className="absolute bottom-6 left-6 px-3 py-1.5 rounded-full bg-navy/80 backdrop-blur border border-white/10 font-mono text-xs text-slate-200 tabular-nums">
          {index + 1} / {photos.length}
        </div>
      )}
    </div>
  );
}
