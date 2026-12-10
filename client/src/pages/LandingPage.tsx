import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  MapPin,
  Heart,
  Eye,
  X,
  MessageCircle,
  Award,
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
  subtitle?: string;
  location?: string;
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

interface CustomerStoryItem {
  id: string;
  title: string;
  couple: string;
  category: 'Wedding' | 'Engagement' | 'Pre-Wedding' | 'Haldi & Mehendi' | 'Sangeet & Reception';
  location: string;
  image: string;
  eventCode: string;
  caption: string;
  featuredSpan?: boolean;
}

const EDITORIAL_HERO_SLIDES: ShowcaseSlide[] = [
  {
    _id: 'ed_varmala',
    originalName: 'varmala_ceremony.jpg',
    previewUrl: '/showcase/varmala_ceremony.jpg',
    thumbUrl: '/showcase/varmala_ceremony.jpg',
    tags: ['wedding', 'varmala', 'ceremony'],
    faceCount: 6,
    eventTitle: 'Aarav & Meera — Royal Udaipur Wedding',
    eventCode: 'AARAV26',
    eventType: 'Destination Wedding',
    location: 'Taj Lake Palace, Udaipur',
    studioName: 'MURLIDHAR STUDIO',
    subtitle: 'Heartfelt varmala joy beneath floral chandeliers & cheering family',
  },
  {
    _id: 'ed_engagement',
    originalName: 'engagement_ring.jpg',
    previewUrl: '/showcase/engagement_ring.jpg',
    thumbUrl: '/showcase/engagement_ring.jpg',
    tags: ['engagement', 'couple', 'twilight'],
    faceCount: 2,
    eventTitle: 'Rohan & Rhea — Twilight Ring Ceremony',
    eventCode: 'SANGEET26',
    eventType: 'Luxury Engagement',
    location: 'ITC Narmada Gardens, Ahmedabad',
    studioName: 'MURLIDHAR STUDIO',
    subtitle: 'Intimate vows under pastel rose florals and golden garden lights',
  },
  {
    _id: 'ed_prewedding',
    originalName: 'prewedding_udaipur.jpg',
    previewUrl: '/showcase/prewedding_udaipur.jpg',
    thumbUrl: '/showcase/prewedding_udaipur.jpg',
    tags: ['pre-wedding', 'golden-hour', 'editorial'],
    faceCount: 2,
    eventTitle: 'Kabir & Diya — Lake Pichola Sunset Story',
    eventCode: 'AARAV26',
    eventType: 'Pre-Wedding Editorial',
    location: 'Heritage Sandstone Terrace, Udaipur',
    studioName: 'MURLIDHAR STUDIO',
    subtitle: 'Golden-hour fine-art couple portraits crafted with natural rim light',
  },
  {
    _id: 'ed_haldi',
    originalName: 'haldi_celebration.jpg',
    previewUrl: '/showcase/haldi_celebration.jpg',
    thumbUrl: '/showcase/haldi_celebration.jpg',
    tags: ['haldi', 'candid', 'marigold'],
    faceCount: 5,
    eventTitle: 'Aarav & Meera — Marigold Haldi Carnival',
    eventCode: 'AARAV26',
    eventType: 'Haldi Ceremony',
    location: 'Sunlit Courtyard, Udaipur',
    studioName: 'MURLIDHAR STUDIO',
    subtitle: 'Motion-frozen marigold showers and unfiltered laughter with loved ones',
  },
  {
    _id: 'ed_sangeet',
    originalName: 'sangeet_dance.jpg',
    previewUrl: '/showcase/sangeet_dance.jpg',
    thumbUrl: '/showcase/sangeet_dance.jpg',
    tags: ['sangeet', 'dance', 'sparklers'],
    faceCount: 4,
    eventTitle: 'Rohan & Rhea — Sparkler Sangeet Night',
    eventCode: 'SANGEET26',
    eventType: 'Sangeet & Reception',
    location: 'Grand Ballroom, Ahmedabad',
    studioName: 'MURLIDHAR STUDIO',
    subtitle: 'Electric dance floor spotlights, sparkler fountains & celebration',
  },
];

const CUSTOMER_STORIES: CustomerStoryItem[] = [
  {
    id: 'st_1',
    title: 'Royal Varmala Beneath Chandeliers',
    couple: 'Aarav & Meera',
    category: 'Wedding',
    location: 'Taj Lake Palace, Udaipur',
    image: '/showcase/varmala_ceremony.jpg',
    eventCode: 'AARAV26',
    caption: 'A split-second candid garland moment surrounded by clapping family and warm candle glow.',
    featuredSpan: true,
  },
  {
    id: 'st_2',
    title: 'Twilight Engagement Ring Exchange',
    couple: 'Rohan & Rhea',
    category: 'Engagement',
    location: 'ITC Narmada, Ahmedabad',
    image: '/showcase/engagement_ring.jpg',
    eventCode: 'SANGEET26',
    caption: 'Soft 85mm bokeh and ivory pastel florals framing the newly engaged couple.',
  },
  {
    id: 'st_3',
    title: 'Lake Pichola Golden Hour',
    couple: 'Kabir & Diya',
    category: 'Pre-Wedding',
    location: 'Udaipur Heritage Terrace',
    image: '/showcase/prewedding_udaipur.jpg',
    eventCode: 'AARAV26',
    caption: 'Timeless destination pre-wedding frames overlooking the shimmering palace waters.',
  },
  {
    id: 'st_4',
    title: 'Marigold Petals & Turmeric Joy',
    couple: 'Aarav & Meera',
    category: 'Haldi & Mehendi',
    location: 'Udaipur Courtyard',
    image: '/showcase/haldi_celebration.jpg',
    eventCode: 'AARAV26',
    caption: 'Pure morning sunlight and bursts of orange marigold petals in full candid motion.',
  },
  {
    id: 'st_5',
    title: 'Bridal Mehendi with Bridesmaids',
    couple: 'Meera & Squad',
    category: 'Haldi & Mehendi',
    location: 'Heritage Garden Swing',
    image: '/showcase/mehendi_portrait.jpg',
    eventCode: 'AARAV26',
    caption: 'Intricate henna storytelling and joyful bridesmaid laughter beneath floral swings.',
  },
  {
    id: 'st_6',
    title: 'Grand Sparkler Sangeet First Dance',
    couple: 'Rohan & Rhea',
    category: 'Sangeet & Reception',
    location: 'Ahmedabad Ballroom',
    image: '/showcase/sangeet_dance.jpg',
    eventCode: 'SANGEET26',
    caption: 'Cold sparklers and choreographed stage magic captured at razor-sharp high ISO.',
    featuredSpan: true,
  },
  {
    id: 'st_7',
    title: 'Sacred Mandap Vows & Pheras',
    couple: 'Aarav & Meera',
    category: 'Wedding',
    location: 'Taj Lake Palace, Udaipur',
    image: '/showcase/couple_mandap.jpg',
    eventCode: 'AARAV26',
    caption: 'Sacred rituals immortalized with rich warm highlights and cinematic depth.',
  },
  {
    id: 'st_8',
    title: 'Bridal Couture Editorial Portrait',
    couple: 'Bride Meera',
    category: 'Wedding',
    location: 'Udaipur Palace Suite',
    image: '/showcase/bride_portrait.jpg',
    eventCode: 'AARAV26',
    caption: 'Fine-art heirloom jewellery & bridal portrait crafted during the getting-ready hour.',
  },
  {
    id: 'st_9',
    title: 'Three Generations Together',
    couple: 'Parmar & Shah Families',
    category: 'Sangeet & Reception',
    location: 'Reception Stage, Ahmedabad',
    image: '/showcase/family_group.jpg',
    eventCode: 'AARAV26',
    caption: 'Warm family portraits auto-tagged by face clusters so every relative gets theirs.',
  },
  {
    id: 'st_10',
    title: 'The Groom’s Royal Sherwani Frame',
    couple: 'Groom Aarav',
    category: 'Engagement',
    location: 'Palace Archway, Udaipur',
    image: '/showcase/groom_portrait.jpg',
    eventCode: 'AARAV26',
    caption: 'Clean natural-light portraiture before the baraat procession begins.',
  },
];

const CATEGORIES = [
  'All Celebrations',
  'Wedding',
  'Engagement',
  'Pre-Wedding',
  'Haldi & Mehendi',
  'Sangeet & Reception',
] as const;

export function LandingPage() {
  const navigate = useNavigate();
  const [apiSlides, setApiSlides] = useState<ShowcaseSlide[]>([]);
  const [events, setEvents] = useState<ShowcaseEvent[]>([]);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [activeCategory, setActiveCategory] = useState<(typeof CATEGORIES)[number]>('All Celebrations');
  const [quickCode, setQuickCode] = useState('AARAV26');
  const [lightboxStory, setLightboxStory] = useState<CustomerStoryItem | null>(null);

  useEffect(() => {
    let active = true;
    api
      .get('/portal/showcase')
      .then((res) => {
        if (!active) return;
        setApiSlides(res.data.data?.slides || []);
        setEvents(res.data.data?.events || []);
      })
      .catch(() => {
        // Editorial fallback renders seamlessly in offline / unit-test environments
      });
    return () => {
      active = false;
    };
  }, []);

  // Merge high-res editorial showcase first, followed by live studio-uploaded slides
  const slides = useMemo(() => {
    if (!apiSlides.length) return EDITORIAL_HERO_SLIDES;
    const seen = new Set(EDITORIAL_HERO_SLIDES.map((s) => s.originalName));
    const freshApi = apiSlides.filter((s) => !seen.has(s.originalName)).slice(0, 4);
    return [...EDITORIAL_HERO_SLIDES, ...freshApi];
  }, [apiSlides]);

  useEffect(() => {
    if (!isPlaying || slides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [isPlaying, slides.length]);

  const currentSlide = slides[activeSlide] || EDITORIAL_HERO_SLIDES[0];

  const filteredStories = useMemo(
    () =>
      activeCategory === 'All Celebrations'
        ? CUSTOMER_STORIES
        : CUSTOMER_STORIES.filter((s) => s.category === activeCategory),
    [activeCategory],
  );

  const steps = [
    {
      num: '01',
      title: 'Candid Artistry + RAW Upload',
      desc: 'PARMAR GIRISHBHAI and team capture heartfelt celebrations, syncing camera shots straight into SmartStudio AI.',
      icon: Camera,
    },
    {
      num: '02',
      title: 'QR & Event Code at the Venue',
      desc: 'Display a scannable QR poster or live TV slideshow wall at your wedding or engagement — zero app install needed.',
      icon: QrCode,
    },
    {
      num: '03',
      title: 'Instant Selfie Delivery in HD',
      desc: 'Guests snap one selfie, browse every photo they appear in, shortlist print album picks, and download HD ZIPs.',
      icon: ScanFace,
    },
  ];

  const testimonials = [
    {
      quote:
        'We delivered 4,800 Udaipur wedding photos in 12 minutes. Every relative found their candid dancing and varmala pictures the same night.',
      author: 'PARMAR GIRISHBHAI',
      studio: 'MURLIDHAR STUDIO • Lead Photographer & Founder',
    },
    {
      quote:
        'Our engagement guests loved the QR selfie magic! Finding every couple frame & family group photo took 5 seconds flat.',
      author: 'Rohan & Rhea Desai',
      studio: 'Engagement & Sangeet • ITC Narmada, Ahmedabad',
    },
  ];

  const faqs = [
    {
      q: 'How do guests find their wedding or engagement photos?',
      a: 'Simply tap "Find My Photos", enter your Event Code (like AARAV26) or scan the venue QR code, and take a 1-second selfie. AI immediately builds your personal gallery.',
    },
    {
      q: 'Are client selfies stored permanently?',
      a: 'Never. Selfies are processed strictly in memory, matched against encrypted 512-d face embeddings for that single event, and erased immediately.',
    },
    {
      q: 'Can couples shortlist favourite frames for their print album?',
      a: 'Yes! Guests and couples can open Album Proofing right inside the gallery, select favourite photographs, add retouching notes, and submit directly to MURLIDHAR STUDIO.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-slate-950 text-navy dark:text-white">
      <PortalHeader />

      {/* 1. Full-Bleed Luxury Editorial Hero Slideshow */}
      <section
        className="relative overflow-hidden bg-navy text-white min-h-[78vh] flex items-end"
        onMouseEnter={() => setIsPlaying(false)}
        onMouseLeave={() => setIsPlaying(true)}
      >
        <AnimatePresence mode="wait">
          <motion.img
            key={currentSlide._id}
            src={currentSlide.previewUrl}
            alt={currentSlide.eventTitle}
            initial={{ opacity: 0.25, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0.2 }}
            transition={{ duration: 0.7 }}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        </AnimatePresence>

        {/* Rich editorial gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090D16] via-[#090D16]/45 to-[#090D16]/40" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#090D16]/85 via-[#090D16]/35 to-transparent" />

        {/* Top bar badges inside hero */}
        <div className="absolute top-6 inset-x-0 z-10 max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/45 backdrop-blur-md border border-amber-300/30 text-amber-200 text-xs font-semibold tracking-wide">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            MURLIDHAR STUDIO • Weddings &amp; Engagements
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/15 font-mono text-xs text-white">
              Featured Code: <strong className="text-amber-300">{currentSlide.eventCode}</strong>
            </span>
            <button
              onClick={() => setIsPlaying((p) => !p)}
              className="p-2 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-white hover:bg-black/75 transition"
              aria-label={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Hero Foreground Copy & Controls */}
        <div className="relative z-10 max-w-[1280px] w-full mx-auto px-4 sm:px-6 pt-28 pb-14 grid lg:grid-cols-12 gap-8 items-end">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-7 space-y-5"
          >
            <p className="text-xs sm:text-sm uppercase tracking-[0.22em] text-amber-300 font-semibold">
              {currentSlide.eventType}
              {currentSlide.location ? ` • ${currentSlide.location}` : ''}
            </p>
            <h1
              className="text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-tight leading-[1.08] text-white"
              style={{ fontFamily: "'Cormorant Garamond', 'Plus Jakarta Sans', serif" }}
            >
              Timeless Wedding Stories.{' '}
              <span className="text-amber-200 italic font-semibold">
                Every Memory, Automatically Found.
              </span>
            </h1>
            <p className="text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed">
              Handcrafted wedding, engagement &amp; pre-wedding photography by{' '}
              <strong className="text-white">PARMAR GIRISHBHAI</strong> — paired with SmartStudio AI
              so every guest finds every photo of themselves with one effortless selfie.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link to={`/portal?code=${currentSlide.eventCode || 'AARAV26'}`}>
                <Button size="lg" className="bg-violet-500 hover:bg-violet-600 text-white shadow-lg">
                  <ScanFace className="w-5 h-5" />
                  Try Live Selfie Search ({currentSlide.eventCode || 'AARAV26'})
                </Button>
              </Link>
              <a href="#customer-work">
                <Button
                  variant="outline"
                  size="lg"
                  className="border-white/30 bg-white/10 backdrop-blur-md text-white hover:bg-white/20"
                >
                  Explore Weddings &amp; Engagements
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-2 text-xs text-slate-200">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Zero Selfie Retention (DPDP Safe)
              </span>
              <span className="flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-300" />
                Haldi • Mehendi • Sangeet • Pheras
              </span>
              <span className="flex items-center gap-1.5">
                <Heart className="w-4 h-4 text-rose-400" />
                Couple Print Album Proofing
              </span>
            </div>
          </motion.div>

          {/* Compact Slide Switcher Card on Right */}
          <div className="lg:col-span-5 flex flex-col items-start lg:items-end gap-3">
            <div className="w-full max-w-md rounded-2xl bg-black/50 backdrop-blur-md border border-white/15 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-amber-200 font-semibold uppercase tracking-wider">
                    Now Showing • {activeSlide + 1} / {slides.length}
                  </p>
                  <p className="font-display font-bold text-sm text-white truncate">
                    {currentSlide.eventTitle}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() =>
                      setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length)
                    }
                    className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
                    aria-label="Previous event photo"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setActiveSlide((prev) => (prev + 1) % slides.length)}
                    className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
                    aria-label="Next event photo"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                {slides.map((s, idx) => (
                  <button
                    key={s._id}
                    onClick={() => setActiveSlide(idx)}
                    className={`w-14 h-10 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                      idx === activeSlide
                        ? 'border-amber-300 scale-105 opacity-100'
                        : 'border-transparent opacity-55 hover:opacity-95'
                    }`}
                    aria-label={`View slide ${idx + 1}`}
                  >
                    <img
                      src={s.thumbUrl}
                      alt={s.originalName}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Quick Guest Event Finder Bar */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 -mt-6 relative z-20">
        <Card className="p-4 sm:p-5 bg-white dark:bg-slate-900 shadow-elevated border border-amber-200/60 dark:border-slate-800 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display font-bold text-sm text-navy dark:text-white">
                Attended a MURLIDHAR STUDIO Wedding or Engagement?
              </p>
              <p className="text-xs text-slatebrand">
                Enter your Event Code (`AARAV26`, `SANGEET26`, `MURLI26`) to find all your photos by selfie.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigate(`/portal?code=${encodeURIComponent(quickCode.trim().toUpperCase() || 'AARAV26')}`);
            }}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2"
          >
            <input
              value={quickCode}
              onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
              placeholder="Event Code (e.g. AARAV26)"
              className="rounded-xl border border-borderbrand dark:border-slate-700 bg-canvas dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono font-semibold uppercase tracking-wider w-full sm:w-48 outline-none focus:ring-2 focus:ring-violet-500"
            />
            <Button type="submit" size="md" className="w-full sm:w-auto shrink-0">
              <ScanFace className="w-4 h-4" /> Find My Photos
            </Button>
          </form>
        </Card>
      </section>

      {/* 3. Customer Work Portfolio — Weddings, Engagements, Pre-Weddings, Haldi & Sangeet */}
      <section id="customer-work" className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.2em] font-semibold text-amber-700 dark:text-amber-400">
              <Heart className="w-3.5 h-3.5" /> Curated Customer Work
            </span>
            <h2
              className="text-3xl sm:text-4xl font-bold text-navy dark:text-white"
              style={{ fontFamily: "'Cormorant Garamond', 'Plus Jakarta Sans', serif" }}
            >
              Real Weddings, Engagements &amp; Celebrations
            </h2>
            <p className="text-sm text-slatebrand dark:text-slate-400">
              Explore heartfelt moments crafted for couples across Udaipur, Ahmedabad &amp; Jaipur — tap any photograph to view its story or launch the couple&apos;s AI guest gallery.
            </p>
          </div>

          <a
            href="https://wa.me/919879598568?text=Namaste%20MURLIDHAR%20STUDIO%2C%20I%20would%20like%20to%20book%20wedding%20%2F%20engagement%20photography."
            target="_blank"
            rel="noreferrer"
            className="shrink-0"
          >
            <Button variant="outline" className="border-emerald-600/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30">
              <MessageCircle className="w-4 h-4" /> Book Your Date (+91 98795 98568)
            </Button>
          </a>
        </div>

        {/* Ceremony Filter Pills */}
        <div className="flex flex-wrap gap-2 mb-8">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-all ${
                activeCategory === cat
                  ? 'bg-navy text-white dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-borderbrand dark:border-slate-800 text-slatebrand hover:text-navy dark:hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Luxury Editorial Bento Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredStories.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0.6 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.25 }}
              onClick={() => setLightboxStory(item)}
              className={`group relative overflow-hidden rounded-2xl bg-slate-900 cursor-pointer shadow-sm hover:shadow-elevated transition-all ${
                item.featuredSpan && activeCategory === 'All Celebrations'
                  ? 'lg:col-span-2 aspect-[16/10]'
                  : 'aspect-[4/3]'
              }`}
            >
              <img
                src={item.image}
                alt={`${item.couple} — ${item.title}`}
                loading="lazy"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent opacity-90 group-hover:opacity-100 transition-opacity" />

              <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-sm border border-white/15 text-[11px] font-semibold text-amber-200">
                  {item.category}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-sm text-white text-[11px] font-medium flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Eye className="w-3 h-3" /> View Story
                </span>
              </div>

              <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                <p className="text-[11px] uppercase tracking-wider text-amber-200/90 font-semibold flex items-center gap-1.5">
                  <span>{item.couple}</span>
                  <span>•</span>
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">{item.location}</span>
                </p>
                <h3
                  className="text-xl sm:text-2xl font-bold mt-1 leading-snug"
                  style={{ fontFamily: "'Cormorant Garamond', 'Plus Jakarta Sans', serif" }}
                >
                  {item.title}
                </h3>
                <p className="text-xs text-slate-200/90 mt-1 line-clamp-1">{item.caption}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 4. Signature Studio Stats & Editorial Promise */}
      <section className="bg-navy text-white py-14 border-y border-white/10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-3">
            <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.2em] text-amber-300 font-semibold">
              <Award className="w-4 h-4" /> MURLIDHAR STUDIO • PARMAR GIRISHBHAI
            </span>
            <h2
              className="text-3xl sm:text-4xl font-bold leading-tight"
              style={{ fontFamily: "'Cormorant Garamond', 'Plus Jakarta Sans', serif" }}
            >
              Crafted with Heart. Delivered with Instant AI Precision.
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Every celebration blends unobtrusive candid storytelling with privacy-first AI distribution so no guest ever leaves without their favourite memories.
            </p>
          </div>
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { num: '18+ Yrs', label: 'Wedding Legacy' },
              { num: '450+', label: 'Couples & Families' },
              { num: '1.2M+', label: 'Faces Indexed' },
              { num: '< 1 Sec', label: 'Selfie Photo Match' },
            ].map((st) => (
              <div
                key={st.label}
                className="rounded-2xl bg-white/5 border border-white/10 p-5 text-center"
              >
                <p
                  className="text-2xl sm:text-3xl font-bold text-amber-300 tabular-nums"
                  style={{ fontFamily: "'Cormorant Garamond', 'Plus Jakarta Sans', serif" }}
                >
                  {st.num}
                </p>
                <p className="text-xs text-slate-300 mt-1">{st.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Live Studio Client Galleries Strip (from API) */}
      {events.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-16">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <Badge variant="violet">Live Client Galleries</Badge>
              <h2 className="font-display text-2xl sm:text-3xl font-bold mt-2">
                Open Guest Galleries by MURLIDHAR STUDIO
              </h2>
            </div>
            <Link to="/portal" className="text-sm font-semibold text-violet-600 hover:underline">
              Open Selfie Portal →
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.slice(0, 3).map((evt, idx) => (
              <Card key={evt._id} className="overflow-hidden flex flex-col justify-between group">
                <div className="h-48 bg-navy relative overflow-hidden">
                  <img
                    src={
                      evt.coverUrl ||
                      (idx === 0
                        ? '/showcase/couple_mandap.jpg'
                        : idx === 1
                          ? '/showcase/sangeet_dance.jpg'
                          : '/showcase/engagement_ring.jpg')
                    }
                    alt={evt.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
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
                      Open Gallery
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* 6. 3-Step Experience */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="font-display text-3xl font-bold">From Camera Lens to Every Guest&apos;s Phone</h2>
          <p className="text-sm text-slatebrand dark:text-slate-400 mt-2">
            Designed for destination weddings, intimate engagements, and grand receptions.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <Card key={s.num} className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-lavender text-violet-600 flex items-center justify-center">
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

      {/* 7. Studio SaaS Plans Preview */}
      <section className="bg-white dark:bg-slate-900 border-y border-borderbrand dark:border-slate-800 py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-display text-3xl font-bold">For Photography Studios: Transparent Plans</h2>
              <p className="text-sm text-slatebrand dark:text-slate-400 mt-1">
                Start free. Upgrade as your wedding &amp; engagement bookings grow.
              </p>
            </div>
            <Link to="/pricing" className="text-sm font-semibold text-violet-600 hover:underline">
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
                    Studio Workspace
                  </Button>
                </Link>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Couple Stories & FAQ */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16 grid lg:grid-cols-2 gap-10">
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold">Words from Our Couples &amp; Studio</h2>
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

      {/* Story Lightbox Modal */}
      <AnimatePresence>
        {lightboxStory && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLightboxStory(null)}
          >
            <motion.div
              initial={{ scale: 0.96 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-4xl w-full rounded-2xl overflow-hidden bg-slate-900 border border-white/15 shadow-2xl grid md:grid-cols-12"
            >
              <div className="md:col-span-7 bg-black flex items-center justify-center max-h-[75vh]">
                <img
                  src={lightboxStory.image}
                  alt={lightboxStory.title}
                  className="w-full h-full object-contain max-h-[75vh]"
                />
              </div>
              <div className="md:col-span-5 p-6 flex flex-col justify-between text-white space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-300 text-xs font-semibold">
                      {lightboxStory.category}
                    </span>
                    <button
                      onClick={() => setLightboxStory(null)}
                      aria-label="Close story preview"
                      className="p-1.5 rounded-full hover:bg-white/10 text-slate-300"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-amber-200 font-semibold uppercase tracking-wider">
                    {lightboxStory.couple}
                  </p>
                  <h3
                    className="text-2xl font-bold leading-snug"
                    style={{ fontFamily: "'Cormorant Garamond', 'Plus Jakarta Sans', serif" }}
                  >
                    {lightboxStory.title}
                  </h3>
                  <p className="text-xs text-slate-300 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-300" />
                    {lightboxStory.location}
                  </p>
                  <p className="text-sm text-slate-200 leading-relaxed pt-2">
                    {lightboxStory.caption}
                  </p>
                  <p className="text-[11px] text-slate-400 pt-2">
                    Shot by MURLIDHAR STUDIO • PARMAR GIRISHBHAI
                  </p>
                </div>

                <div className="space-y-2.5 pt-4 border-t border-white/10">
                  <Link
                    to={`/portal?code=${lightboxStory.eventCode}`}
                    className="block"
                    onClick={() => setLightboxStory(null)}
                  >
                    <Button className="w-full">
                      <ScanFace className="w-4 h-4" /> Find Your Photos ({lightboxStory.eventCode})
                    </Button>
                  </Link>
                  <a
                    href={`https://wa.me/919879598568?text=${encodeURIComponent(`Namaste MURLIDHAR STUDIO, I loved "${lightboxStory.title}" (${lightboxStory.couple}) and want to inquire for our celebration!`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="block"
                  >
                    <Button
                      variant="outline"
                      className="w-full border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/50"
                    >
                      <MessageCircle className="w-4 h-4" /> Inquire Similar Shoot on WhatsApp
                    </Button>
                  </a>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="border-t border-borderbrand dark:border-slate-800 bg-white dark:bg-slate-900 py-8">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slatebrand">
          <p>
            © {new Date().getFullYear()} MURLIDHAR STUDIO • PARMAR GIRISHBHAI — SmartStudio AI.
          </p>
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
