import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ScanFace,
  QrCode,
  ShieldCheck,
  Sparkles,
  Zap,
  Check,
  ArrowRight,
  Camera,
  Download,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  MapPin,
} from 'lucide-react';
import { PortalHeader } from '../components/layout/PortalHeader';
import { Button, Card, Badge } from '../components/ui/Primitives';
import { api } from '../services/api';

interface ShowcaseSlide {
  _id: string;
  originalName: string;
  previewUrl: string;
  thumbUrl: string;
  tags: string[];
  faceCount: number;
  eventTitle: string;
  eventCode: string;
  eventType: string;
  eventDate?: string;
  studioName: string;
}

interface ShowcaseEvent {
  _id: string;
  title: string;
  type: string;
  date: string;
  location?: string;
  eventCode: string;
  coverUrl?: string;
  studioName: string;
  photoCount: number;
}

export function LandingPage() {
  const [slides, setSlides] = useState<ShowcaseSlide[]>([]);
  const [events, setEvents] = useState<ShowcaseEvent[]>([]);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get('/portal/showcase')
      .then((res) => {
        if (!active) return;
        setSlides(res.data.data?.slides || []);
        setEvents(res.data.data?.events || []);
      })
      .catch(() => {
        // Fallback gracefully in offline/unit-test environments
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isPlaying || slides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [isPlaying, slides.length]);

  const currentSlide = slides[activeSlide];

  const steps = [
    {
      num: '01',
      title: 'Upload Event Photos',
      desc: 'Drag & drop thousands of RAW-converted JPEGs or ZIP archives. AI scores blur, duplicates, and faces in real time.',
      icon: Camera,
    },
    {
      num: '02',
      title: 'Share QR or Event Code',
      desc: 'Generate a printable QR poster or 6-character event code. No mandatory guest login required.',
      icon: QrCode,
    },
    {
      num: '03',
      title: 'Selfie Match & Download',
      desc: 'Guests snap a quick selfie, get explicit consent clarity, and instantly receive every photo of themselves in HD.',
      icon: ScanFace,
    },
  ];

  const testimonials = [
    {
      quote:
        'We delivered 4,800 Udaipur wedding photos in 12 minutes. Guests stopped messaging us for their pictures the very same night.',
      author: 'PARMAR GIRISHBHAI',
      studio: 'MURLIDHAR STUDIO, Ahmedabad',
    },
    {
      quote:
        'People clustering and duplicate culling cut our post-event delivery workflow by 70%. Clients love the "Photos Together" filter.',
      author: 'Ananya Mehta',
      studio: 'Studio Aura, Mumbai',
    },
  ];

  const faqs = [
    {
      q: 'Are client selfies stored permanently?',
      a: 'Never. Selfies are processed strictly in memory, matched against the event FAISS index, and discarded immediately. Face embeddings are encrypted per studio and never shared across studios.',
    },
    {
      q: 'Do guests need to install an app or create an account?',
      a: 'No. Guests simply scan the event QR code or enter the event code, capture a selfie, and view or ZIP-download their photos immediately. The portal is also installable as a lightweight PWA.',
    },
    {
      q: 'Can we watermark previews or charge for HD downloads?',
      a: 'Yes. Studios can toggle watermarked previews, password-protect events, set expiry dates, and enable HD downloads per event.',
    },
  ];

  return (
    <div className="min-h-screen bg-canvas dark:bg-slate-950 text-navy dark:text-white">
      <PortalHeader />

      {/* Hero with Live Studio Event Slideshow */}
      <section className="relative overflow-hidden border-b border-borderbrand dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-14 sm:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="lg:col-span-6 space-y-6"
          >
            <Badge variant="violet">
              <Sparkles className="w-3.5 h-3.5" />
              MURLIDHAR STUDIO • AI Photography Platform
            </Badge>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-navy dark:text-white leading-[1.1]">
              Every Memory, <span className="text-violet-500">Automatically Found.</span>
            </h1>
            <p className="text-base sm:text-lg text-slatebrand dark:text-slate-300 max-w-2xl leading-relaxed">
              Upload thousands of wedding and corporate event photographs. Let InsightFace &amp; FAISS
              indexing deliver personalized selfie galleries to every guest in seconds.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to={`/portal?code=${currentSlide?.eventCode || 'AARAV26'}`}>
                <Button size="lg">
                  <ScanFace className="w-5 h-5" />
                  Try Live Selfie Search ({currentSlide?.eventCode || 'AARAV26'})
                </Button>
              </Link>
              <Link to="/login">
                <Button variant="outline" size="lg">
                  Studio Workspace
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-6 pt-3 text-xs font-medium text-slatebrand dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-successbrand" />
                Zero selfie retention (GDPR / DPDP)
              </span>
              <span className="flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-violet-500" />
                512-d encrypted embeddings
              </span>
              <span className="flex items-center gap-1.5">
                <Download className="w-4 h-4 text-navy dark:text-slate-200" />
                1-click HD ZIP downloads
              </span>
            </div>
          </motion.div>

          {/* Studio Event Photo Slideshow */}
          <div className="lg:col-span-6">
            <Card
              className="overflow-hidden border-borderbrand shadow-elevated bg-navy text-white"
              onMouseEnter={() => setIsPlaying(false)}
              onMouseLeave={() => setIsPlaying(true)}
            >
              {currentSlide ? (
                <div className="relative">
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900">
                    <AnimatePresence mode="wait">
                      <motion.img
                        key={currentSlide._id}
                        src={currentSlide.previewUrl}
                        alt={currentSlide.eventTitle}
                        initial={{ opacity: 0, scale: 1.03 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.45 }}
                        className="w-full h-full object-cover"
                      />
                    </AnimatePresence>

                    {/* Top badges */}
                    <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                      <Badge variant="violet" className="shadow-sm">
                        {currentSlide.studioName}
                      </Badge>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2.5 py-1 rounded-full bg-navy/80 text-white font-mono text-[11px] font-semibold">
                          {currentSlide.eventCode}
                        </span>
                        <button
                          onClick={() => setIsPlaying((p) => !p)}
                          className="p-1.5 rounded-full bg-navy/80 text-white hover:bg-navy"
                          aria-label={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
                        >
                          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* Prev / Next arrows */}
                    {slides.length > 1 && (
                      <>
                        <button
                          onClick={() =>
                            setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length)
                          }
                          className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-navy/75 text-white hover:bg-navy transition-colors"
                          aria-label="Previous event photo"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          onClick={() => setActiveSlide((prev) => (prev + 1) % slides.length)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-navy/75 text-white hover:bg-navy transition-colors"
                          aria-label="Next event photo"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </>
                    )}

                    {/* Bottom overlay caption */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy/95 via-navy/65 to-transparent p-5 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-wider text-violet-300 font-semibold">
                          {currentSlide.eventType} • {currentSlide.faceCount} faces indexed
                        </p>
                        <h2 className="font-display text-lg font-bold text-white truncate">
                          {currentSlide.eventTitle}
                        </h2>
                      </div>
                      <Link to={`/portal?code=${currentSlide.eventCode}`} className="shrink-0">
                        <Button size="sm">Find My Photos</Button>
                      </Link>
                    </div>
                  </div>

                  {/* Thumbnail strip & slide dots */}
                  <div className="p-3 bg-navy flex items-center justify-between gap-3 border-t border-white/10">
                    <div className="flex items-center gap-2 overflow-x-auto overflow-y-hidden py-0.5">
                      {slides.map((s, idx) => (
                        <button
                          key={s._id}
                          onClick={() => setActiveSlide(idx)}
                          className={`w-12 h-9 rounded-lg overflow-hidden border-2 shrink-0 transition-opacity ${
                            idx === activeSlide
                              ? 'border-violet-400 opacity-100'
                              : 'border-transparent opacity-60 hover:opacity-100'
                          }`}
                          aria-label={`View slide ${idx + 1}`}
                        >
                          <img src={s.thumbUrl} alt={s.originalName} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                    <span className="font-mono text-xs text-slate-300 shrink-0 tabular-nums">
                      {activeSlide + 1} / {slides.length}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-8 space-y-5 bg-canvas dark:bg-slate-950 text-navy dark:text-white">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slatebrand">
                      Studio Event Showcase
                    </span>
                    <Badge variant="success">AI Ready</Badge>
                  </div>
                  <div className="rounded-xl bg-navy text-white p-6">
                    <p className="text-xs text-slate-400">Featured Studio</p>
                    <p className="font-display text-xl font-bold text-violet-300 mt-1">
                      MURLIDHAR STUDIO
                    </p>
                    <p className="text-xs text-slate-300 mt-2">
                      Event photographs uploaded by the studio appear here automatically as a live slideshow.
                    </p>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      </section>

      {/* Featured Studio Events Strip */}
      {events.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-14">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <Badge variant="violet">Studio Portfolio</Badge>
              <h2 className="font-display text-2xl font-bold mt-2">
                Recent Events by MURLIDHAR STUDIO
              </h2>
            </div>
            <Link to="/portal" className="text-sm font-semibold text-violet-500 hover:underline">
              Enter Event Code →
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.slice(0, 3).map((evt) => (
              <Card key={evt._id} className="overflow-hidden flex flex-col justify-between">
                <div className="h-44 bg-navy relative">
                  {evt.coverUrl ? (
                    <img src={evt.coverUrl} alt={evt.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-violet-300 text-xs font-semibold">
                      {evt.studioName}
                    </div>
                  )}
                  <Badge variant="violet" className="absolute top-3 left-3 capitalize">
                    {evt.type}
                  </Badge>
                  <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-navy/85 text-white font-mono text-xs font-semibold">
                    {evt.eventCode}
                  </span>
                </div>
                <div className="p-5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-base truncate">{evt.title}</h3>
                    <p className="text-xs text-slatebrand mt-0.5 flex items-center gap-1 truncate tabular-nums">
                      {new Date(evt.date).toLocaleDateString()}
                      {evt.location && (
                        <>
                          <span>•</span>
                          <MapPin className="w-3 h-3 shrink-0" /> {evt.location}
                        </>
                      )}
                    </p>
                  </div>
                  <Link to={`/portal?code=${evt.eventCode}`} className="shrink-0">
                    <Button size="sm" variant="outline">
                      Open
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* 3-Step Workflow */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="font-display text-3xl font-bold">Built for Modern Photography Studios</h2>
          <p className="text-sm text-slatebrand dark:text-slate-400 mt-2">
            From camera card to every guest&apos;s phone in three automated steps.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <Card key={s.num} className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-lavender text-violet-500 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-slatebrand">{s.num}</span>
                </div>
                <h3 className="font-display text-lg font-semibold">{s.title}</h3>
                <p className="text-sm text-slatebrand dark:text-slate-400 leading-relaxed">{s.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Pricing Preview */}
      <section className="bg-white dark:bg-slate-900 border-y border-borderbrand dark:border-slate-800 py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-display text-3xl font-bold">Transparent Studio Pricing</h2>
              <p className="text-sm text-slatebrand dark:text-slate-400 mt-1">
                Start free. Upgrade as your wedding &amp; corporate bookings grow.
              </p>
            </div>
            <Link to="/pricing" className="text-sm font-semibold text-violet-500 hover:underline">
              Compare all features →
            </Link>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                name: 'Starter Free',
                price: '₹0',
                sub: '3 active events • 5 GB storage',
                items: ['AI Selfie Search', 'QR Code Generator', 'Standard gallery delivery'],
              },
              {
                name: 'Studio Pro',
                price: '₹2,499',
                sub: '50 active events • 250 GB storage',
                popular: true,
                items: [
                  'Custom branding & watermarks',
                  'People clustering & smart culling',
                  'Live Event Mode + Album PDF',
                ],
              },
              {
                name: 'Studio+ Enterprise',
                price: '₹6,999',
                sub: 'Unlimited events • 2 TB storage',
                items: [
                  'Custom domain white-label',
                  'Multi-photographer team roles',
                  'WhatsApp + Email delivery suite',
                ],
              },
            ].map((p) => (
              <Card
                key={p.name}
                className={`p-6 flex flex-col justify-between ${
                  p.popular ? 'border-2 border-violet-500 shadow-elevated' : ''
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold">{p.name}</h3>
                    {p.popular && <Badge variant="violet">Most Popular</Badge>}
                  </div>
                  <p className="font-display text-3xl font-extrabold mt-4 tabular-nums">
                    {p.price}
                    <span className="text-sm font-normal text-slatebrand"> /month</span>
                  </p>
                  <p className="text-xs text-slatebrand mt-1">{p.sub}</p>
                  <ul className="mt-5 space-y-2.5">
                    {p.items.map((item) => (
                      <li key={item} className="flex items-center gap-2 text-sm">
                        <Check className="w-4 h-4 text-successbrand shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link to="/login" className="mt-6 block">
                  <Button variant={p.popular ? 'primary' : 'outline'} className="w-full">
                    Get Started
                  </Button>
                </Link>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials & FAQ */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16 grid lg:grid-cols-2 gap-10">
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold">Trusted by Studios</h2>
          {testimonials.map((t) => (
            <Card key={t.author} className="p-6 space-y-3">
              <p className="text-sm leading-relaxed text-navy dark:text-slate-200">“{t.quote}”</p>
              <div className="text-xs">
                <p className="font-semibold text-navy dark:text-white">{t.author}</p>
                <p className="text-slatebrand">{t.studio}</p>
              </div>
            </Card>
          ))}
        </div>
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold">Frequently Asked Questions</h2>
          {faqs.map((f) => (
            <Card key={f.q} className="p-5">
              <h3 className="font-semibold text-sm text-navy dark:text-white">{f.q}</h3>
              <p className="text-xs text-slatebrand dark:text-slate-400 mt-1.5 leading-relaxed">
                {f.a}
              </p>
            </Card>
          ))}
        </div>
      </section>

      <footer className="border-t border-borderbrand dark:border-slate-800 bg-white dark:bg-slate-900 py-8">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slatebrand">
          <p>© {new Date().getFullYear()} MURLIDHAR STUDIO • SmartStudio AI — Every Memory, Automatically Found.</p>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href="https://wa.me/919879598568"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              WhatsApp: +91 98795 98568
            </a>
            <Link to="/privacy" className="hover:text-navy dark:hover:text-white">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-navy dark:hover:text-white">
              Terms of Service
            </Link>
            <Link to="/portal" className="hover:text-navy dark:hover:text-white">
              Client Portal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
