import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HardDrive, Check, FileDown, CreditCard } from 'lucide-react';
import { StudioLayout } from '../../components/layout/StudioLayout';
import { Button, Card, Badge, Input } from '../../components/ui/Primitives';
import { useToast } from '../../components/ui/Toast';
import { api, formatBytes } from '../../services/api';
import { useAppStore } from '../../app/store';
import { PlanItem } from '../../types';

export function StorageBillingPage() {
  const [couponCode, setCouponCode] = useState('');
  const [provider, setProvider] = useState<'mock' | 'razorpay' | 'stripe'>('mock');
  const { toast } = useToast();
  const qc = useQueryClient();
  const setStudio = useAppStore((s) => s.setStudio);

  const { data } = useQuery({
    queryKey: ['billing-summary'],
    queryFn: async () => (await api.get('/billing/summary')).data.data,
  });

  const checkoutMutation = useMutation({
    mutationFn: (planCode: string) =>
      api.post('/billing/checkout', { planCode, provider, couponCode: couponCode || undefined }),
    onSuccess: async (res) => {
      toast({
        title: 'Plan updated',
        description: `Invoice ${res.data.data.payment.invoiceNumber} generated.`,
      });
      const meRes = await api.get('/studios/me');
      setStudio(meRes.data.data);
      qc.invalidateQueries({ queryKey: ['billing-summary'] });
    },
    onError: (err: Error) => toast({ title: 'Checkout error', description: err.message, variant: 'error' }),
  });

  const studio = data?.studio;
  const plans = (data?.plans || []) as PlanItem[];
  const invoices = data?.invoices || [];
  const pct = studio
    ? Math.min(100, Math.round((studio.storageUsedBytes / Math.max(1, studio.storageLimitBytes)) * 100))
    : 0;

  const downloadInvoice = async (paymentId: string, invoiceNum: string) => {
    const res = await api.get(`/billing/invoices/${paymentId}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${invoiceNum}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <StudioLayout
      title="Storage Management & Billing"
      subtitle="Monitor storage usage, switch subscription tiers, and download tax invoices."
    >
      <div className="grid lg:grid-cols-3 gap-6 mb-8">
        <Card className="lg:col-span-2 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-violet-500" />
              <h2 className="font-display text-base font-semibold">Storage Allocation</h2>
            </div>
            <Badge variant="violet" className="uppercase">
              {studio?.plan || 'free'} plan
            </Badge>
          </div>
          <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-violet-500 rounded-full" style={{ width: `${Math.max(4, pct)}%` }} />
          </div>
          <p className="text-sm text-slatebrand tabular-nums">
            {formatBytes(studio?.storageUsedBytes || 0)} used of{' '}
            {formatBytes(studio?.storageLimitBytes || 0)} ({pct}%)
          </p>
        </Card>

        <Card className="p-6 space-y-3">
          <h2 className="font-display text-base font-semibold flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-violet-500" /> Payment Settings
          </h2>
          <Input
            label="Promo Coupon (Try WELCOME20)"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value)}
            placeholder="WELCOME20"
          />
          <div>
            <label className="block text-xs font-semibold mb-1">Checkout Gateway</label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as any)}
              className="w-full rounded-[10px] border border-borderbrand dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium"
            >
              <option value="mock">Instant Test Checkout (Mock)</option>
              <option value="razorpay">Razorpay (Test Mode)</option>
              <option value="stripe">Stripe (Test Mode)</option>
            </select>
          </div>
        </Card>
      </div>

      {/* Plans */}
      <div className="grid md:grid-cols-3 gap-6 mb-8">
        {plans.map((p) => {
          const isCurrent = studio?.plan === p.code;
          return (
            <Card
              key={p.code}
              className={`p-6 flex flex-col justify-between ${
                p.isPopular ? 'border-2 border-violet-500' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold">{p.name}</h3>
                  {isCurrent && <Badge variant="success">Current</Badge>}
                </div>
                <p className="font-display text-3xl font-extrabold mt-3 tabular-nums">
                  ₹{p.priceMonthlyInr.toLocaleString('en-IN')}
                  <span className="text-xs font-normal text-slatebrand"> /month</span>
                </p>
                <ul className="mt-4 space-y-2 text-xs">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-successbrand" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Button
                className="mt-6 w-full"
                variant={isCurrent ? 'outline' : 'primary'}
                disabled={isCurrent || checkoutMutation.isPending}
                onClick={() => checkoutMutation.mutate(p.code)}
              >
                {isCurrent ? 'Active Plan' : `Switch to ${p.name}`}
              </Button>
            </Card>
          );
        })}
      </div>

      {/* Invoices */}
      <Card className="p-6">
        <h2 className="font-display text-base font-semibold mb-4">Billing History &amp; Invoices</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slatebrand border-b border-borderbrand dark:border-slate-800">
              <tr>
                <th className="py-2.5">Invoice #</th>
                <th className="py-2.5">Description</th>
                <th className="py-2.5">Gateway</th>
                <th className="py-2.5">Amount</th>
                <th className="py-2.5">Status</th>
                <th className="py-2.5 text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borderbrand dark:divide-slate-800">
              {invoices.map((inv: any) => (
                <tr key={inv._id}>
                  <td className="py-3 font-mono text-xs">{inv.invoiceNumber}</td>
                  <td className="py-3">{inv.description}</td>
                  <td className="py-3 capitalize text-xs">{inv.provider}</td>
                  <td className="py-3 tabular-nums font-semibold">₹{inv.amountInr}</td>
                  <td className="py-3">
                    <Badge variant={inv.status === 'paid' ? 'success' : 'warning'}>{inv.status}</Badge>
                  </td>
                  <td className="py-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => downloadInvoice(inv._id, inv.invoiceNumber)}
                    >
                      <FileDown className="w-3.5 h-3.5" /> PDF
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </StudioLayout>
  );
}
