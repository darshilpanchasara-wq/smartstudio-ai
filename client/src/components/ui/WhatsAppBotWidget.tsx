import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  Send,
  ExternalLink,
  CheckCircle2,
  ScanFace,
  BellRing,
  CalendarHeart,
  HelpCircle,
  MessageCircle,
} from 'lucide-react';
import { api } from '../../services/api';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  time: string;
  action?: {
    label: string;
    href?: string;
    route?: string;
  };
}

const DEFAULT_WHATSAPP_RAW = '+91 98795 98568';

function normalizeWaDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits || '919879598568';
}

function nowTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function WhatsAppBotWidget() {
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [studioPhone, setStudioPhone] = useState(DEFAULT_WHATSAPP_RAW);
  const [studioName, setStudioName] = useState('MURLIDHAR STUDIO');
  const [ownerName, setOwnerName] = useState('PARMAR GIRISHBHAI');
  const [input, setInput] = useState('');
  const [activeMode, setActiveMode] = useState<'chat' | 'alert' | 'book'>('chat');

  // Inline alert / booking state
  const [alertPhone, setAlertPhone] = useState('');
  const [alertEventCode, setAlertEventCode] = useState('AARAV26');
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadEventType, setLeadEventType] = useState('Wedding + Haldi');
  const [submitting, setSubmitting] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Namaste! Welcome to MURLIDHAR STUDIO (PARMAR GIRISHBHAI). I can help you find your event photos, enable WhatsApp photo alerts, or connect you directly on +91 98795 98568.',
      time: nowTime(),
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    api
      .get('/portal/showcase')
      .then((res) => {
        if (!active) return;
        const contact = res.data?.data?.studioContact;
        if (contact?.phone) setStudioPhone(contact.phone);
        if (contact?.name) setStudioName(contact.name);
        if (contact?.ownerName) setOwnerName(contact.ownerName);
      })
      .catch(() => {
        // Keep defaults in offline / test contexts
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, activeMode]);

  const waDigits = useMemo(() => normalizeWaDigits(studioPhone), [studioPhone]);

  // Hide on full-screen venue TV slideshow
  if (location.pathname.startsWith('/slideshow/')) {
    return null;
  }

  const pushMessage = (msg: Omit<ChatMessage, 'id' | 'time'>) => {
    setMessages((prev) => [
      ...prev,
      { ...msg, id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, time: nowTime() },
    ]);
  };

  const buildWaUrl = (text: string) =>
    `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`;

  const handleQuickTopic = (topic: 'find' | 'alerts' | 'book' | 'help') => {
    setActiveMode('chat');
    if (topic === 'find') {
      pushMessage({ sender: 'user', text: 'Find my event photos' });
      pushMessage({
        sender: 'bot',
        text: 'Open our AI Selfie Search and enter your 6-character event code (try demo code AARAV26). Our AI finds every photo of you in seconds!',
        action: { label: 'Open Selfie Search (AARAV26)', route: '/portal?code=AARAV26' },
      });
      return;
    }
    if (topic === 'alerts') {
      pushMessage({ sender: 'user', text: 'Enable live WhatsApp photo alerts' });
      setActiveMode('alert');
      pushMessage({
        sender: 'bot',
        text: 'Enter your WhatsApp number below and we will notify you as soon as live event photos go online.',
      });
      return;
    }
    if (topic === 'book') {
      pushMessage({ sender: 'user', text: 'Wedding & event booking packages' });
      setActiveMode('book');
      pushMessage({
        sender: 'bot',
        text: `${studioName} offers full Wedding, Pre-Wedding, Haldi, Sangeet & Corporate coverage with instant AI Selfie Delivery. Leave your details below or chat with ${ownerName} on WhatsApp (${studioPhone}).`,
        action: {
          label: `WhatsApp ${studioPhone}`,
          href: buildWaUrl(`Hi ${studioName}, I would like to inquire about photography & SmartStudio AI event coverage.`),
        },
      });
      return;
    }
    pushMessage({ sender: 'user', text: 'How do HD downloads & album proofing work?' });
    pushMessage({
      sender: 'bot',
      text: 'In your guest gallery, tap "Album Proofing" to shortlist favourite frames with retouching notes for print, or use "Download All" for HD/web ZIP downloads. Need assistance from our team?',
      action: {
        label: `Message ${studioPhone} on WhatsApp`,
        href: buildWaUrl(`Hi ${studioName}, I need help with my event photo gallery / album proofing.`),
      },
    });
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = input.trim();
    if (!raw) return;
    setInput('');
    setActiveMode('chat');
    pushMessage({ sender: 'user', text: raw });

    const lower = raw.toLowerCase();
    const codeMatch = raw.toUpperCase().match(/\b(AARAV26|SANGEET26|MURLI26|MS-[A-Z0-9]{4,8})\b/);
    if (codeMatch) {
      const code = codeMatch[1];
      pushMessage({
        sender: 'bot',
        text: `Great! Tap below to open Event ${code} directly and scan your selfie or browse the gallery.`,
        action: { label: `Open Event ${code}`, route: `/portal?code=${code}` },
      });
      return;
    }

    if (lower.includes('price') || lower.includes('package') || lower.includes('book') || lower.includes('wedding') || lower.includes('quote')) {
      setActiveMode('book');
      pushMessage({
        sender: 'bot',
        text: `We would love to cover your celebration! Share your name & phone below for a callback from ${ownerName}, or start a direct WhatsApp chat right now.`,
        action: {
          label: `Chat on WhatsApp (${studioPhone})`,
          href: buildWaUrl(`Hi ${studioName}, ${raw}`),
        },
      });
      return;
    }

    if (lower.includes('photo') || lower.includes('selfie') || lower.includes('find') || lower.includes('haldi') || lower.includes('gallery')) {
      pushMessage({
        sender: 'bot',
        text: 'You can search any ceremony (Haldi, Sangeet, Wedding Pheras, Reception) by uploading a quick selfie on the Client Portal.',
        action: { label: 'Go to Client Portal', route: '/portal?code=AARAV26' },
      });
      return;
    }

    pushMessage({
      sender: 'bot',
      text: `Thanks for messaging ${studioName}! Tap below to send "${raw}" directly to ${ownerName} on WhatsApp (${studioPhone}) for an immediate human reply.`,
      action: {
        label: `Send to ${studioPhone} on WhatsApp`,
        href: buildWaUrl(`Hi ${studioName} (${ownerName}), ${raw}`),
      },
    });
  };

  const handleSubscribeAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertPhone.trim()) return;
    setSubmitting(true);
    try {
      const acc = await api.post('/portal/access', { eventCode: alertEventCode.trim() || 'AARAV26' });
      const evtId = acc.data?.data?.event?._id || 'evt_aarav_26';
      await api.post('/portal/subscribe-alerts', {
        eventId: evtId,
        phone: alertPhone.trim(),
        guestName: 'WhatsApp Bot Guest',
      });
      setActiveMode('chat');
      setAlertPhone('');
      pushMessage({
        sender: 'bot',
        text: `Live WhatsApp alerts enabled for ${alertPhone.trim()} on event ${alertEventCode.toUpperCase()}!`,
        action: { label: 'Open Event Gallery', route: `/portal?code=${alertEventCode.toUpperCase()}` },
      });
    } catch {
      pushMessage({
        sender: 'bot',
        text: `Could not verify code "${alertEventCode}". Tap below to message ${studioPhone} on WhatsApp for event access help.`,
        action: {
          label: `Ask on WhatsApp (${studioPhone})`,
          href: buildWaUrl(`Hi ${studioName}, please share live photo alert access for event ${alertEventCode}. My WhatsApp number is ${alertPhone}.`),
        },
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadName.trim() || !leadPhone.trim()) return;
    setSubmitting(true);
    try {
      await api.post('/portal/inquire', {
        name: leadName.trim(),
        phone: leadPhone.trim(),
        eventType: leadEventType,
        message: 'Inquiry via SmartStudio AI WhatsApp Bot widget',
      });
      const savedName = leadName.trim();
      const savedPhone = leadPhone.trim();
      setActiveMode('chat');
      setLeadName('');
      setLeadPhone('');
      pushMessage({
        sender: 'bot',
        text: `Thank you ${savedName}! Your inquiry has been logged for ${ownerName} (${studioName}). You can also open WhatsApp right now to chat live.`,
        action: {
          label: `Continue on WhatsApp (${studioPhone})`,
          href: buildWaUrl(`Namaste ${ownerName}, my name is ${savedName} (${savedPhone}). I inquired for ${leadEventType} photography on SmartStudio AI.`),
        },
      });
    } catch {
      pushMessage({
        sender: 'bot',
        text: `Tap below to send your booking details straight to ${studioPhone} on WhatsApp.`,
        action: {
          label: `Open WhatsApp (${studioPhone})`,
          href: buildWaUrl(`Namaste ${studioName}, my name is ${leadName} (${leadPhone}). Looking for ${leadEventType} photography.`),
        },
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="mb-3 w-[340px] sm:w-[375px] rounded-2xl overflow-hidden shadow-2xl border border-emerald-700/20 bg-white dark:bg-slate-900"
          >
            {/* Header */}
            <div className="bg-[#075E54] text-white px-4 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#25D366] text-white font-display font-bold text-xs flex items-center justify-center shrink-0 relative">
                  MS
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-300 ring-2 ring-[#075E54]" />
                </div>
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm truncate">
                    {studioName} • Bot
                  </p>
                  <p className="text-[11px] text-emerald-100 truncate">
                    {ownerName} • {studioPhone}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close WhatsApp Chat Bot"
                className="p-1.5 rounded-lg hover:bg-white/10 text-emerald-100 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Messages */}
            <div
              ref={scrollRef}
              className="h-72 overflow-y-auto p-3.5 space-y-2.5 bg-[#EFEAE2] dark:bg-slate-950"
            >
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                      m.sender === 'user'
                        ? 'bg-[#D9FDD3] text-slate-900 rounded-tr-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-sm'
                    }`}
                  >
                    <p>{m.text}</p>
                    {m.action && (
                      <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                        {m.action.href ? (
                          <a
                            href={m.action.href}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#075E54] dark:text-emerald-400 hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            {m.action.label}
                          </a>
                        ) : m.action.route ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              navigate(m.action!.route!);
                            }}
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-600 dark:text-violet-400 hover:underline"
                          >
                            <ScanFace className="w-3.5 h-3.5" />
                            {m.action.label}
                          </button>
                        ) : null}
                      </div>
                    )}
                    <p className="text-[10px] text-slate-400 text-right mt-1">{m.time}</p>
                  </div>
                </div>
              ))}

              {/* Inline Mini Forms when triggered */}
              {activeMode === 'alert' && (
                <form
                  onSubmit={handleSubscribeAlert}
                  className="bg-white dark:bg-slate-800 rounded-xl p-3 space-y-2 border border-emerald-200 dark:border-emerald-800 shadow-sm"
                >
                  <p className="text-[11px] font-semibold text-[#075E54] dark:text-emerald-400 flex items-center gap-1.5">
                    <BellRing className="w-3.5 h-3.5" /> Live WhatsApp Alert Setup
                  </p>
                  <input
                    value={alertEventCode}
                    onChange={(e) => setAlertEventCode(e.target.value)}
                    placeholder="Event Code (e.g. AARAV26)"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    required
                    value={alertPhone}
                    onChange={(e) => setAlertPhone(e.target.value)}
                    placeholder="Your WhatsApp number (+91...)"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {submitting ? 'Enabling...' : 'Enable Live Alerts'}
                  </button>
                </form>
              )}

              {activeMode === 'book' && (
                <form
                  onSubmit={handleSubmitLead}
                  className="bg-white dark:bg-slate-800 rounded-xl p-3 space-y-2 border border-emerald-200 dark:border-emerald-800 shadow-sm"
                >
                  <p className="text-[11px] font-semibold text-[#075E54] dark:text-emerald-400 flex items-center gap-1.5">
                    <CalendarHeart className="w-3.5 h-3.5" /> Quick Booking Callback
                  </p>
                  <input
                    required
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="Your Name"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    required
                    value={leadPhone}
                    onChange={(e) => setLeadPhone(e.target.value)}
                    placeholder="Your WhatsApp / Phone"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    value={leadEventType}
                    onChange={(e) => setLeadEventType(e.target.value)}
                    placeholder="Event Type (Wedding, Pre-Wedding...)"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-1.5 rounded-lg bg-[#075E54] hover:bg-[#064e46] text-white text-xs font-semibold"
                  >
                    {submitting ? 'Sending...' : 'Request Callback'}
                  </button>
                </form>
              )}
            </div>

            {/* Quick Reply Chips */}
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleQuickTopic('find')}
                className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:border-[#25D366] flex items-center gap-1"
              >
                <ScanFace className="w-3 h-3 text-violet-600" /> Find Photos
              </button>
              <button
                type="button"
                onClick={() => handleQuickTopic('alerts')}
                className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:border-[#25D366] flex items-center gap-1"
              >
                <BellRing className="w-3 h-3 text-emerald-600" /> Live Alerts
              </button>
              <button
                type="button"
                onClick={() => handleQuickTopic('book')}
                className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:border-[#25D366] flex items-center gap-1"
              >
                <CalendarHeart className="w-3 h-3 text-rose-500" /> Book Studio
              </button>
              <button
                type="button"
                onClick={() => handleQuickTopic('help')}
                className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:border-[#25D366] flex items-center gap-1"
              >
                <HelpCircle className="w-3 h-3 text-slatebrand" /> Proofing / HD
              </button>
            </div>

            {/* Direct WhatsApp Banner + Input */}
            <form
              onSubmit={handleSendText}
              className="p-2.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type message or event code..."
                className="flex-1 rounded-full bg-slate-100 dark:bg-slate-800 px-3.5 py-2 text-xs outline-none focus:ring-2 focus:ring-[#25D366]"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="w-8 h-8 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white flex items-center justify-center shrink-0 transition"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>

            <a
              href={buildWaUrl(
                `Namaste ${studioName} (${ownerName}), I am messaging from SmartStudio AI.`,
              )}
              target="_blank"
              rel="noreferrer"
              className="block w-full text-center py-2 bg-[#25D366]/10 hover:bg-[#25D366]/20 text-[#075E54] dark:text-emerald-400 text-[11px] font-semibold border-t border-emerald-500/20 transition"
            >
              Open Direct WhatsApp Chat: {studioPhone} ↗
            </a>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating WhatsApp Chat Bot Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open MURLIDHAR STUDIO WhatsApp Chat Bot"
        className="group flex items-center gap-2.5 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white pl-3.5 pr-4 py-3 shadow-elevated transition-all hover:scale-[1.03] active:scale-[0.98]"
      >
        <div className="relative flex items-center justify-center">
          <MessageCircle className="w-5 h-5 fill-white/20" />
          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-white ring-2 ring-[#25D366] animate-pulse" />
        </div>
        <div className="text-left leading-tight">
          <p className="text-xs font-bold tracking-tight">WhatsApp Bot</p>
          <p className="text-[10px] text-emerald-50 font-medium">{studioPhone}</p>
        </div>
      </button>
    </div>
  );
}
