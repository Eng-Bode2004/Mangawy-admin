import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, Mail, MailCheck, ShieldCheck, Smartphone } from 'lucide-react';
import { ApiError, authApi, errorText, session, type LoginStep } from '@/lib/api';
import { CodeInput, Spinner, cn } from '@/components/ui';

type Stage =
  | { kind: 'credentials' }
  | { kind: 'forgot' }
  | { kind: 'resetCode' }
  | { kind: 'newPassword'; token: string }
  | { kind: 'email'; token: string; firstTime: boolean; hint: string; expiresAt: number }
  | { kind: 'totp'; token: string; expiresAt: number };

const STEPS = [
  { icon: Lock, label: 'Password' },
  { icon: MailCheck, label: 'Email code' },
  { icon: Smartphone, label: 'Authenticator' },
];

export default function Login() {
  const [stage, setStage] = useState<Stage>({ kind: 'credentials' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
      setResendIn((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const handle = (step: LoginStep) => {
    setCode('');
    setError(null);
    if (step.step === 'EMAIL_CODE') {
      setStage({ kind: 'email', token: step.challengeToken, firstTime: step.firstTimeSetup, hint: step.emailHint, expiresAt: Date.now() + step.expiresInSeconds * 1000 });
      setResendIn(60);
    } else if (step.step === 'TOTP') {
      setStage({ kind: 'totp', token: step.challengeToken, expiresAt: Date.now() + step.expiresInSeconds * 1000 });
    } else {
      session.adopt(step);
    }
  };

  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.code === 'RATE_LIMITED') {
      const s = Number(e.details?.retryAfterSeconds ?? 0);
      setError(s ? `Please wait ${s}s before asking for another code.` : e.message);
    } else if (e instanceof ApiError && e.status === 401 && (stage.kind === 'email' || stage.kind === 'totp') && /expired|no longer/i.test(e.message)) {
      setError('This sign-in expired. Start again.');
    } else setError(errorText(e));
  };

  const submitCredentials = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    setError(null);
    try {
      handle(await authApi.login(email.trim(), password));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (value = code) => {
    if ((stage.kind !== 'email' && stage.kind !== 'totp') || busy) return;
    setBusy(true);
    setError(null);
    try {
      handle(stage.kind === 'email' ? await authApi.verifyCode(stage.token, value) : await authApi.verifyTotp(stage.token, value));
    } catch (err) {
      setCode('');
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (stage.kind !== 'email') return;
    setBusy(true);
    setError(null);
    try {
      const r = await authApi.resend(stage.token);
      setStage({ ...stage, expiresAt: Date.now() + r.expiresInSeconds * 1000 });
      setResendIn(60);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const restart = () => {
    setStage({ kind: 'credentials' });
    setCode('');
    setError(null);
    setUseRecovery(false);
    setNewPassword('');
    setConfirmPassword('');
  };

  // ── Forgot password ──
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const startForgot = () => {
    restart();
    setNotice(null);
    setStage({ kind: 'forgot' });
  };
  const sendResetCode = () =>
    run(async () => {
      await authApi.sendResetCode(email.trim());
      setCode('');
      setResendIn(60);
      setStage({ kind: 'resetCode' });
    });
  const submitResetCode = (value = code) =>
    run(async () => {
      try {
        const { token } = await authApi.verifyResetCode(email.trim(), value);
        setCode('');
        setStage({ kind: 'newPassword', token });
      } catch (err) {
        setCode('');
        throw err;
      }
    });
  const submitNewPassword = (e: FormEvent) => {
    e.preventDefault();
    if (stage.kind !== 'newPassword') return;
    if (newPassword !== confirmPassword) {
      setError('The two passwords are different.');
      return;
    }
    void run(async () => {
      await authApi.resetPassword(stage.token, newPassword);
      restart();
      setPassword('');
      setNotice('Password changed. Sign in with your new password.');
    });
  };

  const resetting = stage.kind === 'forgot' || stage.kind === 'resetCode' || stage.kind === 'newPassword';
  const stepIndex = stage.kind === 'email' ? 1 : stage.kind === 'totp' ? 2 : 0;
  const left = stage.kind === 'email' || stage.kind === 'totp' ? Math.max(0, Math.round((stage.expiresAt - now) / 1000)) : 0;

  return (
    <div className="relative grid min-h-screen overflow-hidden lg:grid-cols-[1.1fr_1fr]">
      {/* Left: brand / HUD art */}
      <div className="hud-grid relative hidden overflow-hidden border-r border-line lg:block">
        <div className="absolute -left-40 top-1/4 h-[520px] w-[520px] rounded-full bg-violet/25 blur-[120px]" />
        <div className="absolute -bottom-40 right-0 h-[420px] w-[420px] rounded-full bg-cyan/20 blur-[120px]" />
        <div className="absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 animate-spin-slow rounded-full border border-dashed border-cyan/20" />
        <div className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-violet/20" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="" className="h-11 w-11 rounded-xl" />
            <div>
              <p className="font-display text-lg font-bold tracking-[0.2em]">MANGAWY</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-cyan">Command Center</p>
            </div>
          </div>
          <div className="max-w-md">
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-orange">Restricted area</p>
            <h1 className="mt-3 font-display text-4xl font-black leading-tight">
              Run the whole <span className="bg-gradient-to-r from-cyan via-violet-soft to-orange bg-clip-text text-transparent">Mangawy</span> universe from one place.
            </h1>
            <p className="mt-4 text-ink-muted">Anime, manga, people, Mawy AI, shops and money: watched, curated and protected here.</p>
            <div className="mt-8 grid grid-cols-3 gap-3">
              {[
                ['3-step', 'sign-in'],
                ['12 h', 'sessions'],
                ['Full', 'audit trail'],
              ].map(([a, b]) => (
                <div key={b} className="panel px-3 py-3 text-center">
                  <p className="font-display text-lg font-bold text-cyan">{a}</p>
                  <p className="label mt-0.5">{b}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-ink-dim">Every sign-in is recorded · Unauthorized access is prohibited</p>
        </div>
      </div>

      {/* Right: the form */}
      <div className="relative flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img src="/logo.png" alt="" className="h-10 w-10 rounded-xl" />
            <p className="font-display text-lg font-bold tracking-[0.2em]">MANGAWY</p>
          </div>

          <ol className={cn('mb-8 flex items-center gap-2', resetting && 'invisible')} aria-label="Sign-in steps">
            {STEPS.map((s, i) => (
              <li key={s.label} className="flex flex-1 items-center gap-2">
                <span
                  className={cn(
                    'grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition',
                    i < stepIndex ? 'border-mint/50 bg-mint/15 text-mint' : i === stepIndex ? 'border-cyan/60 bg-cyan/15 text-cyan shadow-glow' : 'border-line text-ink-dim',
                  )}
                >
                  <s.icon className="h-4 w-4" />
                </span>
                <span className={cn('hidden text-xs sm:inline', i === stepIndex ? 'text-ink' : 'text-ink-dim')}>{s.label}</span>
                {i < STEPS.length - 1 && <span className={cn('h-px flex-1', i < stepIndex ? 'bg-mint/50' : 'bg-line')} />}
              </li>
            ))}
          </ol>

          <div className="panel corner p-7">
            {stage.kind === 'credentials' && (
              <form onSubmit={submitCredentials} className="space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-bold">Admin sign-in</h2>
                  <p className="mt-1 text-sm text-ink-muted">Use your admin email and password. We’ll email you a code next.</p>
                </div>
                <label className="block">
                  <span className="label mb-1.5 block">Email</span>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
                    <input className="input pl-10" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@mangawy.app" />
                  </div>
                </label>
                <label className="block">
                  <span className="label mb-1.5 block">Password</span>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
                    <input
                      className="input px-10"
                      type={showPw ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••"
                    />
                    <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-dim hover:text-ink" aria-label={showPw ? 'Hide password' : 'Show password'}>
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <span className="mt-1.5 flex items-start justify-between gap-3 text-xs text-ink-dim">
                    <span>First time here? The password you type now becomes your admin password (10+ characters).</span>
                    <button type="button" onClick={startForgot} className="shrink-0 text-cyan hover:underline">
                      Forgot password?
                    </button>
                  </span>
                </label>
                {notice && !error && <p role="status" className="rounded-lg border border-mint/40 bg-mint/10 px-3 py-2 text-sm text-mint">{notice}</p>}
                {error && <p role="alert" className="rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-sm text-rose">{error}</p>}
                <button className="btn-primary w-full py-3" disabled={busy || !email || !password}>
                  {busy ? <Spinner /> : <Lock className="h-4 w-4" />} Continue
                </button>
              </form>
            )}

            {stage.kind === 'forgot' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendResetCode();
                }}
                className="space-y-5"
              >
                <div>
                  <h2 className="font-display text-2xl font-bold">Reset your password</h2>
                  <p className="mt-1 text-sm text-ink-muted">Enter your admin email. If it has an account, we’ll email it a code.</p>
                </div>
                <label className="block">
                  <span className="label mb-1.5 block">Email</span>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
                    <input className="input pl-10" type="email" autoComplete="username" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@mangawy.app" />
                  </div>
                </label>
                {error && <p role="alert" className="rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-sm text-rose">{error}</p>}
                <button className="btn-primary w-full py-3" disabled={busy || !email}>
                  {busy ? <Spinner /> : <MailCheck className="h-4 w-4" />} Send code
                </button>
              </form>
            )}

            {stage.kind === 'resetCode' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-bold">Check your email</h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    If <b className="text-ink">{email.trim()}</b> has an account, we sent it a 5-digit code to reset the password.
                  </p>
                </div>
                <CodeInput length={5} value={code} onChange={setCode} onComplete={(v) => void submitResetCode(v)} autoFocus invalid={!!error} />
                {error && <p role="alert" className="text-center text-sm text-rose">{error}</p>}
                <button className="btn-primary w-full py-3" disabled={busy || code.length !== 5} onClick={() => void submitResetCode()}>
                  {busy && <Spinner />} Verify code
                </button>
                <div className="flex justify-end text-xs">
                  <button type="button" onClick={() => void sendResetCode()} disabled={busy || resendIn > 0} className="text-cyan hover:underline disabled:text-ink-dim disabled:no-underline">
                    {resendIn > 0 ? `Resend in ${resendIn}s` : 'Send a new code'}
                  </button>
                </div>
              </div>
            )}

            {stage.kind === 'newPassword' && (
              <form onSubmit={submitNewPassword} className="space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-bold">Choose a new password</h2>
                  <p className="mt-1 text-sm text-ink-muted">At least 10 characters. You’ll be signed out everywhere else.</p>
                </div>
                <label className="block">
                  <span className="label mb-1.5 block">New password</span>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
                    <input className="input px-10" type={showPw ? 'text' : 'password'} autoComplete="new-password" required minLength={10} maxLength={128} autoFocus value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                    <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-dim hover:text-ink" aria-label={showPw ? 'Hide password' : 'Show password'}>
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>
                <label className="block">
                  <span className="label mb-1.5 block">Repeat it</span>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
                    <input className="input pl-10" type={showPw ? 'text' : 'password'} autoComplete="new-password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                  </div>
                </label>
                {error && <p role="alert" className="rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-sm text-rose">{error}</p>}
                <button className="btn-primary w-full py-3" disabled={busy || newPassword.length < 10 || !confirmPassword}>
                  {busy ? <Spinner /> : <Lock className="h-4 w-4" />} Save new password
                </button>
              </form>
            )}

            {stage.kind === 'email' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-bold">Check your email</h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    We sent a 5-digit code to <b className="text-ink">{stage.hint}</b>.
                  </p>
                </div>
                {stage.firstTime && (
                  <div className="flex gap-3 rounded-xl border border-violet/40 bg-violet/10 px-3.5 py-3 text-sm text-violet-soft">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>First-time setup: once you enter this code, the password you just typed is saved as the admin password and your admin account is created.</p>
                  </div>
                )}
                <CodeInput length={5} value={code} onChange={setCode} onComplete={(v) => submitCode(v)} autoFocus invalid={!!error} />
                {error && <p role="alert" className="text-center text-sm text-rose">{error}</p>}
                <button className="btn-primary w-full py-3" disabled={busy || code.length !== 5} onClick={() => submitCode()}>
                  {busy && <Spinner />} Verify code
                </button>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-ink-dim">{left > 0 ? `Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Code expired'}</span>
                  <button type="button" onClick={resend} disabled={busy || resendIn > 0} className="text-cyan hover:underline disabled:text-ink-dim disabled:no-underline">
                    {resendIn > 0 ? `Resend in ${resendIn}s` : 'Send a new code'}
                  </button>
                </div>
              </div>
            )}

            {stage.kind === 'totp' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-bold">Two-factor check</h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    {useRecovery ? 'Enter one of your recovery codes. Each code works once.' : 'Open your authenticator app and enter the 6-digit code for Mangawy.'}
                  </p>
                </div>
                {useRecovery ? (
                  <input className="input text-center font-mono tracking-[0.2em]" autoFocus value={code} onChange={(e) => setCode(e.target.value)} placeholder="xxxx-xxxx" />
                ) : (
                  <CodeInput length={6} value={code} onChange={setCode} onComplete={(v) => submitCode(v)} autoFocus invalid={!!error} />
                )}
                {error && <p role="alert" className="text-center text-sm text-rose">{error}</p>}
                <button className="btn-primary w-full py-3" disabled={busy || (useRecovery ? code.trim().length < 6 : code.length !== 6)} onClick={() => submitCode(code.trim())}>
                  {busy && <Spinner />} Verify and sign in
                </button>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-ink-dim">{left > 0 ? `Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Expired'}</span>
                  <button
                    type="button"
                    className="text-cyan hover:underline"
                    onClick={() => {
                      setUseRecovery((v) => !v);
                      setCode('');
                      setError(null);
                    }}
                  >
                    {useRecovery ? 'Use the authenticator app' : 'Use a recovery code'}
                  </button>
                </div>
              </div>
            )}

            {stage.kind !== 'credentials' && (
              <button type="button" onClick={restart} className="mt-6 flex items-center gap-1.5 text-xs text-ink-dim hover:text-ink">
                <ArrowLeft className="h-3.5 w-3.5" /> {resetting ? 'Back to sign-in' : 'Start over'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
