import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { PortalHeader } from '../components/layout/PortalHeader';
import { Button, Card, Badge } from '../components/ui/Primitives';
import { api, formatBytes } from '../services/api';
import { PlanItem } from '../types';

export function PricingPage() {
  const { data: plans = [] } = useQuery({
    queryKey: ['public-plans'],
    queryFn: async () => {
      const res = await api.get('/billing/plans');
      return res.data.data as PlanItem[];
    },
  });

  return (
    <div className="min-h-screen bg-canvas dark:bg-slate-950 text-navy dark:text-white">
      <PortalHeader />
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <Badge variant="violet">Simple SaaS Billing</Badge>
          <h1 className="font-display text-4xl font-bold mt-3">Choose Your Studio Plan</h1>
          <p className="text-sm text-slatebrand dark:text-slate-400 mt-2">
            Use coupon <code className="font-mono text-violet-500 font-semibold">WELCOME20</code> at
            checkout for 20% off your first month.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <Card
              key={plan.code}
              className={`p-7 flex flex-col justify-between ${
                plan.isPopular ? 'border-2 border-violet-500 shadow-elevated' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold">{plan.name}</h2>
                  {plan.isPopular && <Badge variant="violet">Popular</Badge>}
                </div>
                <p className="text-xs text-slatebrand mt-1">{plan.description}</p>
                <p className="font-display text-4xl font-extrabold mt-5 tabular-nums">
                  ₹{plan.priceMonthlyInr.toLocaleString('en-IN')}
                  <span className="text-sm font-normal text-slatebrand"> /mo</span>
                </p>
                <p className="text-xs text-slatebrand mt-1 tabular-nums">
                  {formatBytes(plan.storageLimitBytes)} storage •{' '}
                  {plan.maxEvents < 0 ? 'Unlimited events' : `${plan.maxEvents} events`}
                </p>
                <ul className="mt-6 space-y-2.5">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm">
                      <Check className="w-4 h-4 text-successbrand shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link to="/login" className="mt-7 block">
                <Button variant={plan.isPopular ? 'primary' : 'outline'} className="w-full">
                  Start with {plan.name}
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
