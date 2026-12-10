import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, Eye, EyeOff, ShieldCheck, ArrowLeft, CheckCircle2, Circle } from 'lucide-react';
import { api } from '../services/api';
import { signInWithGoogleAdapter } from '../services/firebase';
import { useAppStore } from '../app/store';
import { Button, Input, Badge } from '../components/ui/Primitives';
import { useToast } from '../components/ui/Toast';
import { evaluatePasswordStrength } from '../utils/password';

type AuthMode = 'studio-login' | 'studio-register' | 'client-login' | 'forgot';

const HAS_FIREBASE_WEB_CONFIG = Boolean(import.meta.env.VITE_FIREBASE_API_KEY);

export function AuthPage() {
  const [mode, setMode] = useState<AuthMode>('studio-login');
  const [name, setName] = useState('');
  const [studioName, setStudioName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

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
        if (!strength.valid) {
          toast({
            title: 'Weak password',
            description: 'Use at least 12 characters with upper, lower, number, and symbol.',
            variant: 'error',
          });
          setLoading(false);
          return;
        }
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
                setPassword('');
                setEmail('');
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
            <div className="space-y-2">
              <div className="relative">
                <Input
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 12 characters (A-Z, a-z, 0-9, !@#$)"
                  autoComplete={mode === 'studio-register' ? 'new-password' : 'current-password'}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-8 text-slatebrand hover:text-navy dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {mode === 'studio-register' && password.length > 0 && (
                <div className="p-3 rounded-xl bg-canvas dark:bg-slate-900 border border-borderbrand dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-navy dark:text-white">
                      Password Strength
                    </span>
                    <span
                      className={`font-semibold ${
                        strength.valid
                          ? 'text-successbrand'
                          : strength.score >= 3
                            ? 'text-amber-600'
                            : 'text-rose-600'
                      }`}
                    >
                      {strength.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div
                        key={n}
                        className={`h-1.5 rounded-full ${
                          strength.score >= n
                            ? strength.valid
                              ? 'bg-emerald-500'
                              : 'bg-amber-500'
                            : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[11px] text-slatebrand">
                    {[
                      [strength.checks.length, '12+ characters'],
                      [strength.checks.upper && strength.checks.lower, 'Upper & lowercase'],
                      [strength.checks.digit, 'At least 1 number'],
                      [strength.checks.symbol, 'Special symbol (!@#$)'],
                    ].map(([ok, label]) => (
                      <div key={String(label)} className="flex items-center gap-1">
                        {ok ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                        ) : (
                          <Circle className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                        <span>{String(label)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <Button type="submit" loading={loading} className="w-full" size="lg">
            {mode === 'studio-register'
              ? 'Create Studio Account'
              : mode === 'forgot'
                ? 'Send Reset Link'
                : 'Sign In Securely'}
          </Button>
        </form>

        {mode !== 'forgot' && (
          <div className="mt-6 space-y-4">
            {HAS_FIREBASE_WEB_CONFIG && (
              <>
                <div className="my-4 flex items-center gap-3">
                  <div className="h-px flex-1 bg-borderbrand dark:bg-slate-800" />
                  <span className="text-xs text-slatebrand">or continue with</span>
                  <div className="h-px flex-1 bg-borderbrand dark:bg-slate-800" />
                </div>
                <Button variant="outline" className="w-full" onClick={handleGoogleSignIn} disabled={loading}>
                  Continue with Google (Firebase)
                </Button>
              </>
            )}

            <div className="p-4 rounded-xl bg-canvas dark:bg-slate-900 border border-borderbrand dark:border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-navy dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" /> Protected Workspace Access
              </p>
              <p className="text-xs text-slatebrand leading-relaxed">
                Admin and Studio credentials are hardened with 12-round bcrypt hashing, 5-attempt brute-force lockout, and token rotation.
              </p>
              <Link
                to="/portal?code=AARAV26"
                className="inline-flex text-xs font-semibold text-violet-600 hover:underline pt-1"
              >
                Looking for wedding photos as a guest? Open Guest Portal (AARAV26) →
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
