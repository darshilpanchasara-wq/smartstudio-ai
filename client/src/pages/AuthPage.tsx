import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, Mail, Lock, User as UserIcon, Building2, ArrowLeft } from 'lucide-react';
import { api } from '../services/api';
import { signInWithGoogleAdapter } from '../services/firebase';
import { useAppStore } from '../app/store';
import { Button, Input, Badge } from '../components/ui/Primitives';
import { useToast } from '../components/ui/Toast';

type AuthMode = 'studio-login' | 'studio-register' | 'client-login' | 'forgot';

export function AuthPage() {
  const [mode, setMode] = useState<AuthMode>('studio-login');
  const [name, setName] = useState('');
  const [studioName, setStudioName] = useState('');
  const [email, setEmail] = useState('studio@murlidharstudio.in');
  const [password, setPassword] = useState('Password@123');
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const setAuth = useAppStore((s) => s.setAuth);
  const { toast } = useToast();

  const routeAfterAuth = (role: string) => {
    if (role === 'admin') navigate('/admin');
    else if (role === 'studio') navigate('/studio');
    else navigate('/portal');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === 'forgot') {
        await api.post('/auth/forgot-password', { email });
        toast({ title: 'Reset email sent', description: 'Check your inbox for recovery instructions.' });
        setMode('studio-login');
      } else if (mode === 'studio-register') {
        const res = await api.post('/auth/register', {
          name,
          email,
          password,
          role: 'studio',
          studioName,
        });
        setAuth(res.data.data);
        toast({ title: 'Welcome to SmartStudio AI!' });
        routeAfterAuth(res.data.data.user.role);
      } else {
        const res = await api.post('/auth/login', { email, password });
        setAuth(res.data.data);
        toast({ title: `Signed in as ${res.data.data.user.name}` });
        routeAfterAuth(res.data.data.user.role);
      }
    } catch (err) {
      toast({ title: 'Authentication failed', description: (err as Error).message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setLoading(true);
    try {
      const res = await api.post('/auth/login', { email: demoEmail, password: 'Password@123' });
      setAuth(res.data.data);
      toast({ title: `Signed in as ${res.data.data.user.name}` });
      routeAfterAuth(res.data.data.user.role);
    } catch (err) {
      toast({ title: 'Demo login failed', description: (err as Error).message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      const role = mode === 'client-login' ? 'client' : 'studio';
      const fb = await signInWithGoogleAdapter(role);
      const res = await api.post('/auth/session', {
        idToken: fb.idToken,
        role,
        name: fb.name,
      });
      setAuth(res.data.data);
      toast({ title: 'Signed in with Google' });
      routeAfterAuth(res.data.data.user.role);
    } catch (err) {
      toast({ title: 'Google sign-in failed', description: (err as Error).message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white dark:bg-slate-950">
      {/* Left Split-Screen Editorial Wedding Photography Panel */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-navy text-white relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 25% 25%, #7456F1 0%, transparent 55%), radial-gradient(circle at 80% 75%, #481DC4 0%, transparent 50%)',
          }}
        />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-500 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <span className="font-display text-xl font-bold">SmartStudio AI</span>
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <Badge variant="violet">Editorial Photography SaaS</Badge>
          <h2 className="font-display text-4xl font-bold leading-tight">
            Deliver 10,000 wedding memories in minutes, not weeks.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            “SmartStudio AI transformed how our guests experience wedding galleries. One selfie,
            and every candid moment appears instantly.”
          </p>
          <div className="pt-2 border-t border-white/10 text-xs text-slate-400">
            MURLIDHAR STUDIO • Featured Studio Partner
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          Every Memory, Automatically Found.
        </div>
      </div>

      {/* Right Clean Auth Form */}
      <div className="flex flex-col justify-center px-6 sm:px-14 py-12 max-w-xl w-full mx-auto">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slatebrand hover:text-navy mb-8"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
        </Link>

        <div className="flex flex-wrap gap-2 mb-6">
          {(
            [
              ['studio-login', 'Studio Login'],
              ['studio-register', 'Studio Register'],
              ['client-login', 'Client Login'],
              ['forgot', 'Forgot Password'],
            ] as [AuthMode, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setMode(k);
                if (k === 'client-login') setEmail('client@example.com');
                if (k === 'studio-login') setEmail('studio@murlidharstudio.in');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                mode === k
                  ? 'bg-lavender text-violet-700'
                  : 'text-slatebrand hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <h1 className="font-display text-2xl font-bold text-navy dark:text-white">
          {mode === 'studio-register'
            ? 'Create your Studio Workspace'
            : mode === 'client-login'
              ? 'Client Sign In'
              : mode === 'forgot'
                ? 'Reset Password'
                : 'Sign in to SmartStudio AI'}
        </h1>
        <p className="text-sm text-slatebrand mt-1 mb-6">
          {mode === 'forgot'
            ? 'Enter your studio email and we will send recovery instructions.'
            : 'Manage events, run AI face indexing, and delight your clients.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'studio-register' && (
            <>
              <div className="relative">
                <Input
                  label="Your Full Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="PARMAR GIRISHBHAI"
                  required
                />
              </div>
              <div className="relative">
                <Input
                  label="Studio Name"
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  placeholder="MURLIDHAR STUDIO"
                  required
                />
              </div>
            </>
          )}

          <Input
            label="Email Address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="studio@murlidharstudio.in"
            required
          />

          {mode !== 'forgot' && (
            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          )}

          <Button type="submit" loading={loading} className="w-full" size="lg">
            {mode === 'studio-register'
              ? 'Create Studio Account'
              : mode === 'forgot'
                ? 'Send Reset Link'
                : 'Sign In'}
          </Button>
        </form>

        {mode !== 'forgot' && (
          <>
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-borderbrand dark:bg-slate-800" />
              <span className="text-xs text-slatebrand">or continue with</span>
              <div className="h-px flex-1 bg-borderbrand dark:bg-slate-800" />
            </div>

            <Button variant="outline" className="w-full" onClick={handleGoogleSignIn} disabled={loading}>
              Continue with Google (Firebase)
            </Button>

            <div className="mt-6 p-4 rounded-xl bg-canvas dark:bg-slate-900 border border-borderbrand dark:border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-navy dark:text-white">
                Quick Demo Accounts (Password: <code className="font-mono">Password@123</code>)
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleDemoLogin('studio@murlidharstudio.in')}
                >
                  <Building2 className="w-3.5 h-3.5" /> MURLIDHAR STUDIO
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleDemoLogin('admin@smartstudio.ai')}
                >
                  <Lock className="w-3.5 h-3.5" /> Platform Admin
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleDemoLogin('client@example.com')}
                >
                  <UserIcon className="w-3.5 h-3.5" /> Client Demo
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
