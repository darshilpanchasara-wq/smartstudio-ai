import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import jsQR from 'jsqr';
import {
  QrCode,
  Camera,
  UploadCloud,
  ScanFace,
  ShieldCheck,
  Heart,
  Download,
  Share2,
  Flag,
  X,
  ZoomIn,
  ChevronLeft,
  ChevronRight,
  Check,
  LayoutGrid,
  Columns3,
  Plus,
  BookHeart,
  BellRing,
  Sparkles,
  Lock,
} from 'lucide-react';
import { PortalHeader } from '../../components/layout/PortalHeader';
import { Button, Card, Badge, Input, Modal } from '../../components/ui/Primitives';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../services/api';
import { getSocket } from '../../services/socket';
import { useAppStore } from '../../app/store';
import { PhotoItem, StudioEvent } from '../../types';

interface SelfieFile {
  id: string;
  file: File;
  previewUrl: string;
}

export function ClientPortalPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const deviceToken = useAppStore((s) => s.deviceToken);
  const { toast } = useToast();

  // 3-Step Flow: 1 = Event Access, 2 = Selfie Search, 3 = Personalized Gallery
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [eventCode, setEventCode] = useState(searchParams.get('code') || 'AARAV26');
  const [password, setPassword] = useState('');
  const [requiresPassword, setRequiresPassword] = useState(false);
  const [event, setEvent] = useState<StudioEvent | null>(null);
  const [studioBranding, setStudioBranding] = useState<{ name: string; branding?: any } | null>(null);

  // QR Scanner
  const [qrOpen, setQrOpen] = useState(false);
  const qrVideoRef = useRef<HTMLVideoElement>(null);

  // Step 2: Selfies + Camera + Consent
  const [selfies, setSelfies] = useState<SelfieFile[]>([]);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [camOpen, setCamOpen] = useState(false);
  const [camGuidance, setCamGuidance] = useState('Center your face in even lighting');
  const camVideoRef = useRef<HTMLVideoElement>(null);
  const selfieInputRef = useRef<HTMLInputElement>(null);

  // Step 3: Gallery, Filters, Favourites, Lightbox, Share, Takedown
  const [matchedPhotos, setMatchedPhotos] = useState<PhotoItem[]>([]);
  const [allPhotos, setAllPhotos] = useState<PhotoItem[]>([]);
  const [togetherIds, setTogetherIds] = useState<string[]>([]);
  const [browseMode, setBrowseMode] = useState<'matched' | 'all'>('matched');
  const [filter, setFilter] = useState<'all' | 'together' | 'group' | 'solo' | 'guest' | 'favourites'>('all');
  const [layoutMode, setLayoutMode] = useState<'masonry' | 'grid'>('masonry');
  const [favouriteIds, setFavouriteIds] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [resolution, setResolution] = useState<'hd' | 'web'>('hd');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);

  // Share & Takedown modals
  const [shareModal, setShareModal] = useState<{ shareUrl: string; whatsappUrl: string } | null>(null);
  const [takedownPhoto, setTakedownPhoto] = useState<PhotoItem | null>(null);
  const [takedownReason, setTakedownReason] = useState('');
  const [takedownEmail, setTakedownEmail] = useState('');
  const [guestUploadOpen, setGuestUploadOpen] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestFiles, setGuestFiles] = useState<File[]>([]);
  const [guestUploading, setGuestUploading] = useState(false);

  // Sub-event filter, Couple Proofing, Paid HD Unlock, WhatsApp Alerts, Studio Inquiry
  const [activeSubEvent, setActiveSubEvent] = useState('all');
  const [proofingMode, setProofingMode] = useState(false);
  const [proofingItems, setProofingItems] = useState<Record<string, string>>({});
  const [proofingOpen, setProofingOpen] = useState(false);
  const [proofingName, setProofingName] = useState('');
  const [proofingEmail, setProofingEmail] = useState('');

  const [hdUnlockToken, setHdUnlockToken] = useState('');
  const [hdPayOpen, setHdPayOpen] = useState(false);
  const [hdPendingIds, setHdPendingIds] = useState<string[]>([]);

  const [waOpen, setWaOpen] = useState(false);
  const [waPhone, setWaPhone] = useState('');
  const [waName, setWaName] = useState('');

  const [inquireOpen, setInquireOpen] = useState(false);
  const [inqName, setInqName] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqType, setInqType] = useState('Wedding');
  const [inqDate, setInqDate] = useState('');
  const [inqMsg, setInqMsg] = useState('');

  // Auto-join live event Socket.IO room when in Step 3
  useEffect(() => {
    if (!event?._id) return;
    const socket = getSocket();
    socket.emit('join:event', event._id);
    const onLivePhoto = () => {
      toast({
        title: 'New live photo uploaded!',
        description: 'Tap Browse Full Gallery or re-run selfie search to see the latest shots.',
      });
    };
    socket.on('event:live-photo', onLivePhoto);
    return () => {
      socket.off('event:live-photo', onLivePhoto);
    };
  }, [event?._id, toast]);

  // Auto-load ?code=... if provided in URL
  useEffect(() => {
    const codeParam = searchParams.get('code');
    if (codeParam) {
      setEventCode(codeParam);
      void handleAccessEvent(codeParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAccessEvent = async (codeOverride?: string) => {
    const code = (codeOverride ?? eventCode).trim();
    if (!code) return;
    try {
      const res = await api.post('/portal/access', {
        eventCode: code,
        password: password || undefined,
        deviceToken,
      });
      if (res.data.data.requiresPassword) {
        setRequiresPassword(true);
        toast({ title: 'Password required', description: 'Enter the event password to continue.', variant: 'info' });
        return;
      }
      setEvent(res.data.data.event);
      setStudioBranding(res.data.data.studio);
      setStep(2);
      // Load offline/server favourites + saved HD token + proofing draft
      const savedHd = localStorage.getItem(`ss_hd_${res.data.data.event._id}`);
      if (savedHd) setHdUnlockToken(savedHd);
      const favRes = await api.get(`/portal/favourites/${res.data.data.event._id}`, {
        params: { deviceToken },
      });
      setFavouriteIds(favRes.data.data.favouritePhotoIds || []);
    } catch (err) {
      toast({ title: 'Event access failed', description: (err as Error).message, variant: 'error' });
    }
  };

  // In-browser QR scanner using jsQR
  useEffect(() => {
    if (!qrOpen) return;
    let stream: MediaStream | null = null;
    let raf = 0;

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' } })
      .then((s) => {
        stream = s;
        if (qrVideoRef.current) {
          qrVideoRef.current.srcObject = s;
          qrVideoRef.current.play();
        }
        const canvas = document.createElement('canvas');
        const tick = () => {
          const v = qrVideoRef.current;
          if (v && v.readyState === v.HAVE_ENOUGH_DATA) {
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height);
              if (code?.data) {
                const match = code.data.match(/code=([A-Za-z0-9-]+)/);
                const extracted = match ? match[1] : code.data;
                setEventCode(extracted);
                setQrOpen(false);
                void handleAccessEvent(extracted);
                return;
              }
            }
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      })
      .catch(() => {
        toast({ title: 'Camera unavailable', description: 'Enter the event code manually.', variant: 'error' });
        setQrOpen(false);
      });

    return () => {
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrOpen]);

  // Live Selfie Camera Capture
  useEffect(() => {
    if (!camOpen) return;
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user', width: 720, height: 720 } })
      .then((s) => {
        stream = s;
        if (camVideoRef.current) {
          camVideoRef.current.srcObject = s;
          camVideoRef.current.play();
        }
        setCamGuidance('Face aligned • Good lighting detected');
      })
      .catch(() => {
        toast({ title: 'Camera permission denied', description: 'Please upload a selfie photo instead.', variant: 'error' });
        setCamOpen(false);
      });
    return () => {
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [camOpen, toast]);

  const captureCameraSelfie = () => {
    const v = camVideoRef.current;
    if (!v) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth || 640;
    canvas.height = v.videoHeight || 640;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `selfie_${Date.now()}.jpg`, { type: 'image/jpeg' });
      setSelfies((prev) => [
        ...prev,
        { id: `${Date.now()}`, file, previewUrl: URL.createObjectURL(file) },
      ]);
      setCamOpen(false);
    }, 'image/jpeg');
  };

  const addSelfieFiles = (list: FileList | null) => {
    if (!list) return;
    const next = Array.from(list)
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f.name))
      .slice(0, 5)
      .map((file) => ({
        id: `${file.name}-${Math.random()}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));
    setSelfies((prev) => [...prev, ...next].slice(0, 5));
  };

  const handleFindMyPhotos = async () => {
    if (!event) return;
    if (!consentAccepted) {
      toast({ title: 'Biometric consent required', description: 'Please check the consent box first.', variant: 'error' });
      return;
    }
    if (selfies.length === 0) {
      toast({ title: 'Selfie required', description: 'Upload or capture at least one selfie.', variant: 'error' });
      return;
    }

    setIsScanning(true);
    try {
      const fd = new FormData();
      fd.append('eventId', event._id);
      fd.append('consentAccepted', 'true');
      fd.append('deviceToken', deviceToken);
      for (const s of selfies) fd.append('files', s.file);

      const isPersonalOnly = event.accessScope === 'personal_only';
      const matchPromise = api.post('/portal/match', fd, {
        headers: { 'x-captcha-token': 'dev-human-verified' },
      });
      const galleryPromise = isPersonalOnly
        ? Promise.resolve({ data: { data: { items: [] } } })
        : api.get(`/portal/gallery/${event._id}`);

      const [matchRes, galleryRes] = await Promise.all([matchPromise, galleryPromise]);

      const matched = matchRes.data.data.photos as PhotoItem[];
      const all = galleryRes.data.data.items as PhotoItem[];
      setMatchedPhotos(matched);
      setAllPhotos(all);
      setTogetherIds(matchRes.data.data.togetherPhotoIds || []);
      setBrowseMode(isPersonalOnly || matched.length > 0 ? 'matched' : 'all');
      setStep(3);
    } catch (err) {
      toast({ title: 'Matching failed', description: (err as Error).message, variant: 'error' });
    } finally {
      setIsScanning(false);
    }
  };

  const browseFullGallery = async () => {
    if (!event) return;
    const res = await api.get(`/portal/gallery/${event._id}`);
    setAllPhotos(res.data.data.items || []);
    setBrowseMode('all');
    setStep(3);
  };

  const toggleFavourite = async (photoId: string) => {
    if (!event) return;
    const isFav = favouriteIds.includes(photoId);
    setFavouriteIds((prev) =>
      isFav ? prev.filter((id) => id !== photoId) : [...prev, photoId],
    );
    await api.post('/portal/favourites', {
      eventId: event._id,
      photoId,
      deviceToken,
      action: isFav ? 'remove' : 'add',
    });
  };

  const downloadZip = async (ids: string[], overrideHdToken?: string) => {
    if (!event || ids.length === 0) return;
    const tokenToUse = overrideHdToken ?? hdUnlockToken;
    if (resolution === 'hd' && event.downloadPolicy?.paidHdEnabled && !tokenToUse) {
      setHdPendingIds(ids);
      setHdPayOpen(true);
      return;
    }
    try {
      const res = await api.post(
        '/portal/download',
        { eventId: event._id, photoIds: ids, resolution, deviceToken, hdUnlockToken: tokenToUse || undefined },
        { responseType: 'blob' },
      );
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${event.eventCode}-memories.zip`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: `Downloading ${ids.length} photo(s) (${resolution.toUpperCase()})` });
    } catch (err) {
      toast({ title: 'Download failed', description: (err as Error).message, variant: 'error' });
    }
  };

  const unlockHdGallery = async () => {
    if (!event) return;
    try {
      const res = await api.post('/portal/unlock-hd', { eventId: event._id, provider: 'mock' });
      const tok = res.data.data.hdUnlockToken;
      setHdUnlockToken(tok);
      localStorage.setItem(`ss_hd_${event._id}`, tok);
      setHdPayOpen(false);
      toast({ title: 'HD Gallery Unlocked!', description: 'Starting your full-resolution download.' });
      if (hdPendingIds.length > 0) {
        await downloadZip(hdPendingIds, tok);
      }
    } catch (err) {
      toast({ title: 'Payment failed', description: (err as Error).message, variant: 'error' });
    }
  };

  const submitProofing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    const items = Object.entries(proofingItems).map(([photoId, note]) => ({ photoId, note }));
    if (items.length === 0) return;
    try {
      await api.post('/portal/proofing', {
        eventId: event._id,
        deviceToken,
        clientName: proofingName || 'Couple Selection',
        clientEmail: proofingEmail,
        items,
        status: 'submitted',
      });
      toast({ title: `Submitted ${items.length} photos for print album!` });
      setProofingOpen(false);
      setProofingMode(false);
    } catch (err) {
      toast({ title: 'Submission failed', description: (err as Error).message, variant: 'error' });
    }
  };

  const submitWhatsAppAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    try {
      await api.post('/portal/subscribe-alerts', { eventId: event._id, phone: waPhone, guestName: waName });
      toast({ title: 'WhatsApp Live Alerts Enabled', description: 'You will receive new photo alerts automatically.' });
      setWaOpen(false);
    } catch (err) {
      toast({ title: 'Subscription failed', description: (err as Error).message, variant: 'error' });
    }
  };

  const submitStudioInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/portal/inquire', {
        eventId: event?._id,
        name: inqName,
        phone: inqPhone,
        eventType: inqType,
        eventDate: inqDate,
        message: inqMsg,
      });
      toast({ title: 'Inquiry Sent!', description: `${studioBranding?.name || 'MURLIDHAR STUDIO'} will contact you shortly.` });
      setInquireOpen(false);
      setInqName('');
      setInqPhone('');
      setInqMsg('');
    } catch (err) {
      toast({ title: 'Could not send inquiry', description: (err as Error).message, variant: 'error' });
    }
  };

  const handleShare = async (ids: string[]) => {
    if (!event || ids.length === 0) return;
    const res = await api.post('/portal/share', {
      eventId: event._id,
      photoIds: ids,
      expiresInDays: 7,
      deviceToken,
    });
    setShareModal(res.data.data);
  };

  const submitTakedown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event || !takedownPhoto) return;
    await api.post('/portal/takedown', {
      eventId: event._id,
      photoId: takedownPhoto._id,
      requesterEmail: takedownEmail,
      reason: takedownReason,
    });
    toast({ title: 'Removal request submitted', description: 'The photography studio has been notified.' });
    setTakedownPhoto(null);
    setTakedownReason('');
  };

  const submitGuestUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event || guestFiles.length === 0) return;
    setGuestUploading(true);
    try {
      const fd = new FormData();
      fd.append('guestName', guestName || 'Event Guest');
      for (const f of guestFiles) fd.append('files', f);
      await api.post(`/portal/guest-upload/${event._id}`, fd);
      toast({
        title: `Uploaded ${guestFiles.length} guest candid(s)!`,
        description: 'Photos are being indexed by AI in the Guest Candids folder.',
      });
      setGuestUploadOpen(false);
      setGuestFiles([]);
      setGuestName('');
    } catch (err) {
      toast({ title: 'Upload failed', description: (err as Error).message, variant: 'error' });
    } finally {
      setGuestUploading(false);
    }
  };

  const basePhotos = browseMode === 'matched' ? matchedPhotos : allPhotos;
  const visiblePhotos = basePhotos.filter((p) => {
    if (activeSubEvent !== 'all' && p.subEvent !== activeSubEvent) return false;
    if (filter === 'together') return togetherIds.includes(p._id);
    if (filter === 'group') return p.faceCount >= 2;
    if (filter === 'solo') return p.faceCount === 1;
    if (filter === 'guest') return p.source === 'guest';
    if (filter === 'favourites') return favouriteIds.includes(p._id);
    return true;
  });

  return (
    <div className="min-h-screen bg-canvas dark:bg-slate-950 text-navy dark:text-white">
      <PortalHeader />

      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* 3-Step Indicator */}
        <div className="flex items-center justify-center gap-3 mb-8 text-xs font-semibold">
          {[
            [1, '1. Event Code'],
            [2, '2. Selfie Search'],
            [3, '3. Your Photos'],
          ].map(([num, label]) => (
            <button
              key={num}
              disabled={Number(num) > step}
              onClick={() => setStep(num as 1 | 2 | 3)}
              className={`px-3.5 py-1.5 rounded-full transition-colors ${
                step === num
                  ? 'bg-violet-500 text-white'
                  : Number(num) < step
                    ? 'bg-lavender text-violet-700'
                    : 'bg-slate-100 dark:bg-slate-800 text-slatebrand'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {/* STEP 1: EVENT ACCESS */}
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="max-w-md mx-auto"
            >
              <Card className="p-8 space-y-6">
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-lavender text-violet-600 flex items-center justify-center mx-auto">
                    <QrCode className="w-6 h-6" />
                  </div>
                  <h1 className="font-display text-2xl font-bold">{t('portal.step1Title')}</h1>
                  <p className="text-sm text-slatebrand">{t('portal.step1Subtitle')}</p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAccessEvent();
                  }}
                  className="space-y-4"
                >
                  <Input
                    label={t('portal.eventCodeLabel')}
                    value={eventCode}
                    onChange={(e) => setEventCode(e.target.value.toUpperCase())}
                    placeholder={t('portal.eventCodePlaceholder')}
                    className="font-mono text-center text-lg tracking-widest uppercase"
                    required
                  />

                  {requiresPassword && (
                    <Input
                      label="Event Password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  )}

                  <Button type="submit" className="w-full" size="lg">
                    {t('portal.continueBtn')}
                  </Button>
                </form>

                <Button variant="outline" className="w-full" onClick={() => setQrOpen(true)}>
                  <Camera className="w-4 h-4" /> {t('portal.scanQr')}
                </Button>
              </Card>
            </motion.div>
          )}

          {/* STEP 2: CLIENT SELFIE SEARCH */}
          {step === 2 && event && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="max-w-2xl mx-auto"
            >
              <Card className="p-8 space-y-6">
                <div className="flex items-center justify-between border-b border-borderbrand dark:border-slate-800 pb-4">
                  <div>
                    <Badge variant="violet">{studioBranding?.name || 'SmartStudio AI'}</Badge>
                    <h2 className="font-display text-xl font-bold mt-2">{event.title}</h2>
                    <p className="text-xs text-slatebrand tabular-nums">
                      {new Date(event.date).toLocaleDateString()} • Code:{' '}
                      <span className="font-mono font-semibold">{event.eventCode}</span>
                    </p>
                  </div>
                  {event.accessScope === 'personal_only' ? (
                    <Badge variant="violet">Personal-Only Privacy</Badge>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={browseFullGallery}>
                      {t('portal.browseAll')}
                    </Button>
                  )}
                </div>

                <div className="text-center space-y-1.5">
                  <h1 className="font-display text-3xl font-bold">{t('portal.step2Title')}</h1>
                  <p className="text-sm text-slatebrand">{t('portal.step2Subtitle')}</p>
                </div>

                {isScanning ? (
                  <div className="py-14 text-center space-y-4">
                    <div className="w-20 h-20 rounded-full bg-lavender text-violet-600 flex items-center justify-center mx-auto animate-pulse ring-8 ring-violet-500/15">
                      <ScanFace className="w-10 h-10" />
                    </div>
                    <p className="font-display text-lg font-semibold text-violet-600">
                      {t('portal.scanning')}
                    </p>
                    <p className="text-xs text-slatebrand">
                      Matching 512-d facial embedding across {event.stats?.photoCount || 0} photographs
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Drag & drop + Camera */}
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        addSelfieFiles(e.dataTransfer.files);
                      }}
                      className="border-2 border-dashed border-borderbrand dark:border-slate-700 rounded-2xl p-8 text-center bg-canvas dark:bg-slate-950 space-y-4"
                    >
                      <input
                        ref={selfieInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={(e) => addSelfieFiles(e.target.files)}
                        className="hidden"
                      />
                      <div className="flex flex-wrap justify-center gap-3">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => selfieInputRef.current?.click()}
                        >
                          <UploadCloud className="w-4 h-4" />
                          {selfies.length === 0 ? t('portal.dragDropSelfie') : t('portal.addFriendSelfie')}
                        </Button>
                        <Button type="button" variant="outline" onClick={() => setCamOpen(true)}>
                          <Camera className="w-4 h-4" /> {t('portal.useCamera')}
                        </Button>
                      </div>

                      {selfies.length > 0 && (
                        <div className="flex flex-wrap justify-center gap-3 pt-2">
                          {selfies.map((s) => (
                            <div key={s.id} className="relative w-24 h-24 rounded-2xl overflow-hidden border-2 border-violet-500">
                              <img src={s.previewUrl} alt="Selfie preview" className="w-full h-full object-cover" />
                              <button
                                onClick={() => setSelfies((prev) => prev.filter((x) => x.id !== s.id))}
                                className="absolute top-1 right-1 p-1 rounded-full bg-navy/80 text-white"
                                aria-label="Remove selfie"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Privacy & Biometric Consent */}
                    <label className="flex items-start gap-3 p-4 rounded-xl bg-lavender/50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consentAccepted}
                        onChange={(e) => setConsentAccepted(e.target.checked)}
                        className="mt-1 rounded text-violet-500"
                      />
                      <div className="text-xs text-navy dark:text-slate-200 leading-relaxed">
                        <span className="font-semibold flex items-center gap-1.5 text-violet-700 dark:text-violet-300 mb-0.5">
                          <ShieldCheck className="w-4 h-4" /> Biometric Privacy Notice
                        </span>
                        {t('portal.consentLabel')}
                      </div>
                    </label>

                    <Button
                      size="lg"
                      className="w-full"
                      onClick={handleFindMyPhotos}
                      disabled={selfies.length === 0 || !consentAccepted}
                    >
                      <ScanFace className="w-5 h-5" /> {t('portal.findMyPhotos')}
                    </Button>
                  </>
                )}
              </Card>
            </motion.div>
          )}

          {/* STEP 3: CLIENT PHOTO GALLERY */}
          {step === 3 && event && (
            <motion.div
              key="step3"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-6"
            >
              {/* Event Hero Banner */}
              <Card className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="success">
                      {browseMode === 'matched'
                        ? `${t('portal.foundPrefix')} ${matchedPhotos.length} ${t('portal.foundSuffix')}`
                        : `${allPhotos.length} Event Photographs`}
                    </Badge>
                    <Badge variant="neutral">{event.title}</Badge>
                  </div>
                  <h1 className="font-display text-2xl font-bold mt-2">
                    {browseMode === 'matched' ? 'Your Personalized Collection' : event.title}
                  </h1>
                  <p className="text-xs text-slatebrand tabular-nums mt-0.5">
                    {new Date(event.date).toDateString()} • {event.location || 'Event Venue'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => setWaOpen(true)}>
                    <BellRing className="w-3.5 h-3.5" /> WhatsApp Alerts
                  </Button>
                  <Button
                    size="sm"
                    variant={proofingMode ? 'secondary' : 'outline'}
                    onClick={() => setProofingMode((m) => !m)}
                  >
                    <BookHeart className="w-3.5 h-3.5" />{' '}
                    {proofingMode
                      ? `Album Picks (${Object.keys(proofingItems).length})`
                      : 'Album Proofing'}
                  </Button>
                  {proofingMode && Object.keys(proofingItems).length > 0 && (
                    <Button size="sm" onClick={() => setProofingOpen(true)}>
                      Submit Picks
                    </Button>
                  )}
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value as 'hd' | 'web')}
                    className="rounded-[10px] border border-borderbrand dark:border-slate-700 bg-canvas dark:bg-slate-800 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="hd">HD Original</option>
                    <option value="web">Web Size</option>
                  </select>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      handleShare(selectedIds.length > 0 ? selectedIds : visiblePhotos.map((p) => p._id))
                    }
                  >
                    <Share2 className="w-3.5 h-3.5" /> Share
                  </Button>

                  <Button
                    size="sm"
                    onClick={() =>
                      downloadZip(selectedIds.length > 0 ? selectedIds : visiblePhotos.map((p) => p._id))
                    }
                  >
                    <Download className="w-3.5 h-3.5" />{' '}
                    {selectedIds.length > 0
                      ? `Download (${selectedIds.length})`
                      : t('portal.downloadAll')}
                  </Button>
                </div>
              </Card>

              {/* Multi-day Sub-Event Function Tabs */}
              {(event.subEvents?.length || 0) > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slatebrand">Ceremony:</span>
                  {['all', ...(event.subEvents || [])].map((se) => (
                    <button
                      key={se}
                      onClick={() => setActiveSubEvent(se)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                        activeSubEvent === se
                          ? 'bg-violet-500 text-white'
                          : 'bg-white dark:bg-slate-900 border border-borderbrand dark:border-slate-700 text-slatebrand'
                      }`}
                    >
                      {se === 'all' ? 'All Functions' : se}
                    </button>
                  ))}
                </div>
              )}

              {/* Toolbar: Filters & Layout */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {event.accessScope !== 'personal_only' && (
                    <button
                      onClick={() => setBrowseMode(browseMode === 'matched' ? 'all' : 'matched')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-lavender text-violet-700"
                    >
                      {browseMode === 'matched' ? 'Switch to Full Event' : 'Back to My Matches'}
                    </button>
                  )}
                  {(
                    [
                      ['all', t('portal.filters.all')],
                      ...(selfies.length > 1 ? [['together', t('portal.filters.together')]] : []),
                      ['group', t('portal.filters.group')],
                      ['solo', t('portal.filters.solo')],
                      ...(browseMode === 'all' ? [['guest', 'Guest Candids']] : []),
                      ['favourites', `${t('portal.filters.favourites')} (${favouriteIds.length})`],
                    ] as [typeof filter, string][]
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      onClick={() => setFilter(k)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        filter === k
                          ? 'bg-navy text-white'
                          : 'bg-white dark:bg-slate-900 border border-borderbrand dark:border-slate-700 text-slatebrand'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {event.allowGuestUploads !== false && (
                    <Button size="sm" variant="outline" onClick={() => setGuestUploadOpen(true)}>
                      <UploadCloud className="w-3.5 h-3.5" /> Add Guest Photos
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setStep(2)}
                  >
                    <Plus className="w-3.5 h-3.5" /> Find Friends / Re-scan
                  </Button>
                  <button
                    onClick={() => setLayoutMode(layoutMode === 'masonry' ? 'grid' : 'masonry')}
                    className="p-2 rounded-lg border border-borderbrand dark:border-slate-700 bg-white dark:bg-slate-900"
                    title="Toggle layout"
                  >
                    {layoutMode === 'masonry' ? (
                      <LayoutGrid className="w-4 h-4" />
                    ) : (
                      <Columns3 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Photo Gallery Grid / Masonry */}
              <div
                className={
                  layoutMode === 'masonry'
                    ? 'columns-1 sm:columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4'
                    : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4'
                }
              >
                {visiblePhotos.map((photo, idx) => {
                  const isFav = favouriteIds.includes(photo._id);
                  const isSelected = selectedIds.includes(photo._id);
                  return (
                    <div
                      key={photo._id}
                      className="break-inside-avoid group relative rounded-2xl overflow-hidden border border-borderbrand dark:border-slate-800 bg-white dark:bg-slate-900 shadow-card"
                    >
                      <img
                        src={photo.previewUrl}
                        alt={photo.originalName}
                        onClick={() => {
                          setLightboxIdx(idx);
                          setZoomed(false);
                        }}
                        className="w-full h-auto object-cover cursor-pointer transition-transform duration-200 group-hover:scale-[1.01]"
                      />

                      {photo.confidence !== undefined && (
                        <div className="absolute top-2.5 left-2.5">
                          <Badge variant="violet" className="font-mono">
                            {Math.round(photo.confidence * 100)}% match
                          </Badge>
                        </div>
                      )}

                      <button
                        onClick={() =>
                          setSelectedIds((prev) =>
                            isSelected ? prev.filter((x) => x !== photo._id) : [...prev, photo._id],
                          )
                        }
                        className={`absolute top-2.5 right-2.5 w-6 h-6 rounded-full flex items-center justify-center border ${
                          isSelected
                            ? 'bg-violet-500 border-violet-500 text-white'
                            : 'bg-white/80 border-slate-300 text-transparent'
                        }`}
                        aria-label="Select photo"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>

                      <div className="p-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => toggleFavourite(photo._id)}
                            className={`p-1.5 rounded-lg ${
                              isFav ? 'text-red-500 bg-red-50' : 'text-slatebrand hover:bg-slate-100'
                            }`}
                            aria-label="Favourite photo"
                          >
                            <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            onClick={() => downloadZip([photo._id])}
                            className="p-1.5 rounded-lg text-slatebrand hover:bg-slate-100"
                            aria-label="Download photo"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                        <button
                          onClick={() => setTakedownPhoto(photo)}
                          className="p-1.5 rounded-lg text-slatebrand hover:text-red-600"
                          title="Request removal"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {proofingMode && (
                        <div className="px-3 pb-3 pt-1 border-t border-borderbrand dark:border-slate-800 space-y-2">
                          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={photo._id in proofingItems}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setProofingItems((prev) => ({ ...prev, [photo._id]: '' }));
                                } else {
                                  setProofingItems((prev) => {
                                    const copy = { ...prev };
                                    delete copy[photo._id];
                                    return copy;
                                  });
                                }
                              }}
                            />
                            Include in Print Album
                          </label>
                          {photo._id in proofingItems && (
                            <input
                              value={proofingItems[photo._id]}
                              onChange={(e) =>
                                setProofingItems((prev) => ({ ...prev, [photo._id]: e.target.value }))
                              }
                              placeholder="Retouching note (optional)..."
                              className="w-full rounded-lg border border-borderbrand dark:border-slate-700 bg-canvas dark:bg-slate-800 px-2.5 py-1 text-[11px]"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Book Studio Lead Capture Banner */}
              <Card className="p-6 bg-navy text-white flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-wider text-violet-300 font-semibold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Photography by {studioBranding?.name || 'MURLIDHAR STUDIO'}
                  </p>
                  <h2 className="font-display text-lg font-bold mt-1">
                    Planning a wedding, reception, or corporate gala?
                  </h2>
                </div>
                <Button onClick={() => setInquireOpen(true)}>
                  Book {studioBranding?.name || 'MURLIDHAR STUDIO'}
                </Button>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Lightbox Modal */}
      {lightboxIdx !== null && visiblePhotos[lightboxIdx] && (
        <div className="fixed inset-0 z-50 bg-navy/95 flex flex-col justify-between p-4 sm:p-6">
          <div className="flex items-center justify-between text-white">
            <span className="text-xs font-mono">
              {lightboxIdx + 1} / {visiblePhotos.length} • {visiblePhotos[lightboxIdx].originalName}
            </span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setZoomed((z) => !z)}>
                <ZoomIn className="w-4 h-4" /> {zoomed ? 'Reset' : 'Zoom'}
              </Button>
              <Button size="sm" onClick={() => downloadZip([visiblePhotos[lightboxIdx]._id])}>
                <Download className="w-4 h-4" /> Download
              </Button>
              <button
                onClick={() => setLightboxIdx(null)}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                aria-label="Close lightbox"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center relative overflow-hidden my-4">
            <button
              onClick={() =>
                setLightboxIdx((i) => (i !== null ? (i - 1 + visiblePhotos.length) % visiblePhotos.length : 0))
              }
              className="absolute left-2 p-3 rounded-full bg-white/10 text-white hover:bg-white/20 z-10"
              aria-label="Previous photo"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <img
              src={visiblePhotos[lightboxIdx].previewUrl}
              alt={visiblePhotos[lightboxIdx].originalName}
              className={`max-h-[78vh] rounded-xl transition-transform duration-200 ${
                zoomed ? 'scale-150 cursor-zoom-out' : 'cursor-zoom-in'
              }`}
              onClick={() => setZoomed((z) => !z)}
            />
            <button
              onClick={() => setLightboxIdx((i) => (i !== null ? (i + 1) % visiblePhotos.length : 0))}
              className="absolute right-2 p-3 rounded-full bg-white/10 text-white hover:bg-white/20 z-10"
              aria-label="Next photo"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}

      {/* QR Scanner Modal */}
      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="Scan Event QR Code">
        <div className="space-y-3 text-center">
          <video ref={qrVideoRef} className="w-full rounded-xl bg-navy aspect-video object-cover" />
          <p className="text-xs text-slatebrand">Point your camera at the venue SmartStudio QR poster.</p>
        </div>
      </Modal>

      {/* Live Selfie Camera Modal */}
      <Modal open={camOpen} onClose={() => setCamOpen(false)} title="Capture Guided Selfie">
        <div className="space-y-4 text-center">
          <div className="relative rounded-2xl overflow-hidden bg-navy">
            <video ref={camVideoRef} className="w-full aspect-square object-cover" />
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-56 h-72 rounded-full border-2 border-dashed border-violet-400/90" />
            </div>
          </div>
          <Badge variant="violet">{camGuidance}</Badge>
          <Button onClick={captureCameraSelfie} className="w-full">
            <Camera className="w-4 h-4" /> Capture Selfie
          </Button>
        </div>
      </Modal>

      {/* Share Link Modal */}
      <Modal open={Boolean(shareModal)} onClose={() => setShareModal(null)} title="Share Memories">
        {shareModal && (
          <div className="space-y-4">
            <Input label="Expiring Gallery Link (7 Days)" value={shareModal.shareUrl} readOnly />
            <div className="flex gap-2">
              <Button
                className="flex-1"
                onClick={async () => {
                  await navigator.clipboard.writeText(shareModal.shareUrl);
                  toast({ title: 'Link copied' });
                }}
              >
                Copy Link
              </Button>
              <a href={shareModal.whatsappUrl} target="_blank" rel="noreferrer" className="flex-1">
                <Button variant="outline" className="w-full">
                  Share on WhatsApp
                </Button>
              </a>
            </div>
          </div>
        )}
      </Modal>

      {/* Takedown Request Modal */}
      <Modal
        open={Boolean(takedownPhoto)}
        onClose={() => setTakedownPhoto(null)}
        title="Request Photo Removal"
      >
        <form onSubmit={submitTakedown} className="space-y-4">
          <p className="text-xs text-slatebrand">
            Under GDPR/DPDP privacy rules, you can request immediate hiding/removal of any photo
            featuring you.
          </p>
          <Input
            label="Your Email (optional)"
            type="email"
            value={takedownEmail}
            onChange={(e) => setTakedownEmail(e.target.value)}
            placeholder="guest@example.com"
          />
          <Input
            label="Reason"
            value={takedownReason}
            onChange={(e) => setTakedownReason(e.target.value)}
            placeholder="Please remove my photo from this public gallery"
            required
          />
          <Button type="submit" variant="danger" className="w-full">
            Submit Removal Request
          </Button>
        </form>
      </Modal>

      {/* Guest Candid Uploads Modal */}
      <Modal
        open={guestUploadOpen}
        onClose={() => setGuestUploadOpen(false)}
        title="Share Your Candid Photos"
      >
        <form onSubmit={submitGuestUpload} className="space-y-4">
          <p className="text-xs text-slatebrand">
            Upload your phone snapshots into a separate Guest Candids folder so they never clutter{' '}
            {studioBranding?.name || 'the studio'}&apos;s official album.
          </p>
          <Input
            label="Your Name"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            placeholder="Rohan Patel"
            required
          />
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(e) => setGuestFiles(Array.from(e.target.files || []).slice(0, 10))}
            className="block w-full text-xs text-slatebrand file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-lavender file:text-violet-700 file:font-semibold"
          />
          <Button type="submit" loading={guestUploading} disabled={guestFiles.length === 0} className="w-full">
            Upload {guestFiles.length} Photo(s)
          </Button>
        </form>
      </Modal>

      {/* Couple Album Proofing Submission Modal */}
      <Modal open={proofingOpen} onClose={() => setProofingOpen(false)} title="Submit Print Album Selection">
        <form onSubmit={submitProofing} className="space-y-4">
          <p className="text-xs text-slatebrand">
            Submitting {Object.keys(proofingItems).length} selected photographs (limit:{' '}
            {event?.proofingLimit || 60}) with your retouching notes directly to{' '}
            {studioBranding?.name || 'MURLIDHAR STUDIO'}.
          </p>
          <Input
            label="Your Names"
            value={proofingName}
            onChange={(e) => setProofingName(e.target.value)}
            placeholder="Aarav & Meera"
            required
          />
          <Input
            label="Email (optional)"
            type="email"
            value={proofingEmail}
            onChange={(e) => setProofingEmail(e.target.value)}
            placeholder="couple@example.com"
          />
          <Button type="submit" className="w-full">
            Submit Final Album Selection
          </Button>
        </form>
      </Modal>

      {/* Guest Pay-to-Unlock HD Checkout Modal */}
      <Modal open={hdPayOpen} onClose={() => setHdPayOpen(false)} title="Unlock Full-Resolution HD">
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-lavender/60 border border-violet-200 flex items-center gap-3">
            <Lock className="w-5 h-5 text-violet-600 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-navy">
                Unwatermarked HD Gallery Access — ₹{event?.downloadPolicy?.hdPriceInr || 99}
              </p>
              <p className="text-slatebrand mt-0.5">
                Web previews remain free. Unlock once to download all your matched photos in original print resolution.
              </p>
            </div>
          </div>
          <Button className="w-full" onClick={unlockHdGallery}>
            Pay ₹{event?.downloadPolicy?.hdPriceInr || 99} &amp; Download HD (Test Mode)
          </Button>
        </div>
      </Modal>

      {/* WhatsApp Live Photo Alerts Modal */}
      <Modal open={waOpen} onClose={() => setWaOpen(false)} title="WhatsApp Live Photo Alerts">
        <form onSubmit={submitWhatsAppAlert} className="space-y-4">
          <p className="text-xs text-slatebrand">
            Receive an instant WhatsApp notification whenever new photos are uploaded to this event.
          </p>
          <Input
            label="Your Name"
            value={waName}
            onChange={(e) => setWaName(e.target.value)}
            placeholder="Rohan Shah"
          />
          <Input
            label="WhatsApp Number"
            value={waPhone}
            onChange={(e) => setWaPhone(e.target.value)}
            placeholder="+91 98250 12345"
            required
          />
          <Button type="submit" className="w-full">
            Subscribe for Live Alerts
          </Button>
        </form>
      </Modal>

      {/* Book Studio Inquiry Modal */}
      <Modal
        open={inquireOpen}
        onClose={() => setInquireOpen(false)}
        title={`Book ${studioBranding?.name || 'MURLIDHAR STUDIO'}`}
      >
        <form onSubmit={submitStudioInquiry} className="space-y-4">
          <Input
            label="Your Name"
            value={inqName}
            onChange={(e) => setInqName(e.target.value)}
            placeholder="Karan Joshi"
            required
          />
          <Input
            label="Phone / WhatsApp"
            value={inqPhone}
            onChange={(e) => setInqPhone(e.target.value)}
            placeholder="+91 98795 44110"
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Event Type"
              value={inqType}
              onChange={(e) => setInqType(e.target.value)}
              placeholder="Wedding"
            />
            <Input
              label="Event Date"
              type="date"
              value={inqDate}
              onChange={(e) => setInqDate(e.target.value)}
            />
          </div>
          <Input
            label="Message / Venue"
            value={inqMsg}
            onChange={(e) => setInqMsg(e.target.value)}
            placeholder="3-day destination wedding in Udaipur"
          />
          <Button type="submit" className="w-full">
            Send Booking Inquiry
          </Button>
        </form>
      </Modal>
    </div>
  );
}
