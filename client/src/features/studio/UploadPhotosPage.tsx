import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { UploadCloud, X, CheckCircle2, FileArchive, Sparkles, Loader2 } from 'lucide-react';
import { StudioLayout } from '../../components/layout/StudioLayout';
import { Button, Card, Badge } from '../../components/ui/Primitives';
import { useToast } from '../../components/ui/Toast';
import { api, formatBytes } from '../../services/api';
import { getSocket } from '../../services/socket';
import { StudioEvent } from '../../types';

interface QueuedFile {
  id: string;
  file: File;
  preview: string;
  status: 'pending' | 'uploading' | 'queued' | 'processing' | 'done' | 'failed';
  progress: number;
  photoId?: string;
}

export function UploadPhotosPage() {
  const { data: events = [] } = useQuery({
    queryKey: ['studio-events'],
    queryFn: async () => {
      const res = await api.get('/events');
      return res.data.data as StudioEvent[];
    },
  });

  const [selectedEventId, setSelectedEventId] = useState('');
  const [selectedSubEvent, setSelectedSubEvent] = useState('');
  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!selectedEventId && events.length > 0) {
      setSelectedEventId(events[0]._id);
    }
  }, [events, selectedEventId]);

  useEffect(() => {
    if (!selectedEventId) return;
    const socket = getSocket();
    socket.emit('join:event', selectedEventId);
    const onStatus = (payload: { photoId: string; status: 'processing' | 'done' | 'failed' }) => {
      setFiles((prev) =>
        prev.map((f) => (f.photoId === payload.photoId ? { ...f, status: payload.status } : f)),
      );
    };
    socket.on('photo:status', onStatus);
    return () => {
      socket.off('photo:status', onStatus);
    };
  }, [selectedEventId]);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next: QueuedFile[] = Array.from(list)
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f.name))
      .map((f) => ({
        id: `${f.name}-${f.size}-${Math.random()}`,
        file: f,
        preview: URL.createObjectURL(f),
        status: 'pending',
        progress: 0,
      }));
    setFiles((prev) => [...prev, ...next]);
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const startProcessing = async () => {
    if (!selectedEventId || files.length === 0) return;
    setUploading(true);
    const pending = files.filter((f) => f.status === 'pending');

    try {
      // Upload in batches of 8 (or chunked if file > 5MB)
      for (const item of pending) {
        setFiles((prev) =>
          prev.map((f) => (f.id === item.id ? { ...f, status: 'uploading', progress: 30 } : f)),
        );

        if (item.file.size > 5 * 1024 * 1024) {
          const chunkSize = 2 * 1024 * 1024;
          const totalChunks = Math.ceil(item.file.size / chunkSize);
          const uploadId = `up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
          let finalPhotoId = '';

          for (let c = 0; c < totalChunks; c++) {
            const slice = item.file.slice(c * chunkSize, (c + 1) * chunkSize);
            const fd = new FormData();
            fd.append('uploadId', uploadId);
            fd.append('chunkIndex', String(c));
            fd.append('totalChunks', String(totalChunks));
            fd.append('originalName', item.file.name);
            fd.append('chunk', slice, item.file.name);
            const res = await api.post(`/events/${selectedEventId}/photos/upload-chunk`, fd);
            if (res.data.data?.complete) {
              finalPhotoId = res.data.data.photo._id;
            }
            const pct = Math.round(((c + 1) / totalChunks) * 100);
            setFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, progress: pct } : f)));
          }

          setFiles((prev) =>
            prev.map((f) =>
              f.id === item.id ? { ...f, status: 'queued', progress: 100, photoId: finalPhotoId } : f,
            ),
          );
        } else {
          const fd = new FormData();
          fd.append('files', item.file);
          if (selectedSubEvent) fd.append('subEvent', selectedSubEvent);
          const res = await api.post(`/events/${selectedEventId}/photos/upload`, fd, {
            onUploadProgress: (ev) => {
              const pct = ev.total ? Math.round((ev.loaded / ev.total) * 100) : 70;
              setFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, progress: pct } : f)));
            },
          });
          const uploadedPhoto = res.data.data[0];
          setFiles((prev) =>
            prev.map((f) =>
              f.id === item.id
                ? { ...f, status: 'queued', progress: 100, photoId: uploadedPhoto?._id }
                : f,
            ),
          );
        }
      }
      toast({
        title: 'Photos uploaded to AI pipeline',
        description: 'Live face detection & FAISS indexing in progress.',
      });
    } catch (err) {
      toast({ title: 'Upload failed', description: (err as Error).message, variant: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const handleZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedEventId) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post(`/events/${selectedEventId}/photos/upload-zip`, fd);
      toast({
        title: `ZIP extracted (${res.data.data.count} photos)`,
        description: 'AI processing queued for all extracted images.',
      });
    } catch (err) {
      toast({ title: 'ZIP upload failed', description: (err as Error).message, variant: 'error' });
    } finally {
      setUploading(false);
    }
  };

  return (
    <StudioLayout
      title="Upload Photos"
      subtitle="Upload your event photographs and let AI organize them automatically."
    >
      <div className="space-y-6">
        <Card className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div className="flex-1 max-w-md">
              <label className="block text-xs font-semibold mb-1.5">Target Event</label>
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
            <div className="w-56">
              <label className="block text-xs font-semibold mb-1.5">Sub-Event / Function</label>
              <select
                value={selectedSubEvent}
                onChange={(e) => setSelectedSubEvent(e.target.value)}
                className="w-full rounded-[10px] border border-borderbrand dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm font-medium"
              >
                <option value="">All / Unassigned</option>
                {(events.find((e) => e._id === selectedEventId)?.subEvents || ['Haldi', 'Sangeet', 'Wedding Pheras', 'Reception']).map((se) => (
                  <option key={se} value={se}>
                    {se}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                ref={zipInputRef}
                type="file"
                accept=".zip"
                onChange={handleZipUpload}
                className="hidden"
              />
              <Button variant="outline" onClick={() => zipInputRef.current?.click()} disabled={uploading}>
                <FileArchive className="w-4 h-4" /> Upload ZIP Archive
              </Button>
              <Button onClick={startProcessing} loading={uploading} disabled={files.length === 0}>
                <Sparkles className="w-4 h-4" /> Start AI Processing ({files.filter((f) => f.status === 'pending').length})
              </Button>
            </div>
          </div>

          {/* Drag & Drop Area */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              addFiles(e.dataTransfer.files);
            }}
            className={`border-2 border-dashed rounded-2xl p-10 text-center transition-colors ${
              isDragging
                ? 'border-violet-500 bg-lavender/60 dark:bg-violet-950/30'
                : 'border-borderbrand dark:border-slate-700 bg-canvas dark:bg-slate-950'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => addFiles(e.target.files)}
              className="hidden"
            />
            <div className="w-14 h-14 rounded-2xl bg-lavender text-violet-500 flex items-center justify-center mx-auto mb-4">
              <UploadCloud className="w-7 h-7" />
            </div>
            <p className="font-display text-base font-semibold">
              Drag &amp; drop event photographs or folders here
            </p>
            <p className="text-xs text-slatebrand mt-1">
              Supports JPEG, PNG, WebP • Resumable chunked uploads for large files • Real-time Socket.IO AI tracking
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => fileInputRef.current?.click()}
            >
              Browse Files
            </Button>
          </div>
        </Card>

        {files.length > 0 && (
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">
                Upload Queue ({files.length} files)
              </h2>
              <button
                onClick={() => setFiles([])}
                className="text-xs font-semibold text-slatebrand hover:text-navy"
              >
                Clear List
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {files.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-borderbrand dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900"
                >
                  <div className="aspect-square relative bg-slate-100">
                    <img
                      src={item.preview}
                      alt={item.file.name}
                      className="w-full h-full object-cover"
                    />
                    {item.status === 'pending' && (
                      <button
                        onClick={() => removeFile(item.id)}
                        className="absolute top-1.5 right-1.5 p-1 rounded-full bg-navy/75 text-white"
                        aria-label="Remove image"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <div className="absolute bottom-1.5 left-1.5">
                      <Badge
                        variant={
                          item.status === 'done'
                            ? 'success'
                            : item.status === 'failed'
                              ? 'error'
                              : item.status === 'pending'
                                ? 'neutral'
                                : 'violet'
                        }
                      >
                        {item.status === 'processing' && <Loader2 className="w-3 h-3 animate-spin" />}
                        {item.status === 'done' && <CheckCircle2 className="w-3 h-3" />}
                        {item.status}
                      </Badge>
                    </div>
                  </div>
                  <div className="p-2.5 space-y-1.5">
                    <p className="text-xs font-medium truncate">{item.file.name}</p>
                    <p className="text-[11px] font-mono text-slatebrand tabular-nums">
                      {formatBytes(item.file.size)}
                    </p>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-violet-500 transition-all"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </StudioLayout>
  );
}
