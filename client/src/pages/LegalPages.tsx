import React from 'react';
import { Link } from 'react-router-dom';
import { PortalHeader } from '../components/layout/PortalHeader';
import { Card, Button } from '../components/ui/Primitives';

export function PrivacyPage() {
  return (
    <div className="min-h-screen bg-canvas dark:bg-slate-950 text-navy dark:text-white">
      <PortalHeader />
      <main className="max-w-3xl mx-auto px-4 py-12">
        <Card className="p-8 space-y-5">
          <h1 className="font-display text-3xl font-bold">Privacy Policy (GDPR &amp; DPDP Act)</h1>
          <p className="text-sm text-slatebrand leading-relaxed">
            SmartStudio AI processes biometric facial embeddings solely to deliver event photography
            galleries on behalf of the photography studio you attended.
          </p>
          <ul className="list-disc pl-5 text-sm space-y-2 text-slatebrand">
            <li>Explicit biometric consent is required prior to every selfie search.</li>
            <li>Selfie images and temporary search embeddings are discarded immediately after matching.</li>
            <li>Event face embeddings are encrypted at rest with AES-256-GCM and isolated per studio.</li>
            <li>Guests may request instant removal (&ldquo;Right to Erasure&rdquo;) from any photo.</li>
          </ul>
        </Card>
      </main>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="min-h-screen bg-canvas dark:bg-slate-950 text-navy dark:text-white">
      <PortalHeader />
      <main className="max-w-3xl mx-auto px-4 py-12">
        <Card className="p-8 space-y-5">
          <h1 className="font-display text-3xl font-bold">Terms of Service</h1>
          <p className="text-sm text-slatebrand leading-relaxed">
            Photography studios retain full copyright ownership of uploaded photographs. Clients are
            granted personal, non-commercial download rights according to each event&apos;s download policy.
          </p>
        </Card>
      </main>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="min-h-screen bg-canvas dark:bg-slate-950 flex items-center justify-center p-6">
      <Card className="p-10 text-center max-w-md space-y-4">
        <p className="font-mono text-4xl font-bold text-violet-500">404</p>
        <h1 className="font-display text-2xl font-bold text-navy dark:text-white">Page Not Found</h1>
        <p className="text-sm text-slatebrand">The memory or workspace route you requested does not exist.</p>
        <Link to="/" className="inline-block">
          <Button>Return Home</Button>
        </Link>
      </Card>
    </div>
  );
}
