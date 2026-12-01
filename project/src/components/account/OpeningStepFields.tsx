import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Landmark, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { navigate, useRoute } from '@/lib/navigation';
import { Field, Notice, buttonVariants, inputClass } from '@/components/ui/primitives';
import { SiteHeader } from '@/components/site/SiteHeader';

function signInErrorMessage(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'The email or password you entered is not correct.';
  }

  if (lower.includes('email not confirmed')) {
    return 'Please contact the bank for assistance with your application.';
  }

  if (lower.includes('too many')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }

  return 'We could not sign you in right now. Please try again.';
}

export function SignInPage() {
  const { params } = useRoute();
  const next = params.get('next') || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }

    setSubmitting(true);

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError(signInErrorMessage(signInError.message));
        return;
      }

      const userId = data.user?.id;

      if (!userId) {
        await supabase.auth.signOut();
        setError('We could not verify your account. Please try again.');
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('status, is_admin')
        .eq('id', userId)
        .maybeSingle();

      if (profileError || !profile) {
        await supabase.auth.signOut();
        setError('Your account application could not be verified. Please contact the bank.');
        return;
      }

      // Preserve administrator access.
      if (profile.is_admin) {
        navigate('/admin');
        return;
      }

      // Only administrator-approved customers may sign in.
      if (profile.status !== 'active') {
        await supabase.auth.signOut();

        if (profile.status === 'rejected') {
          setError('Your application was not approved. Please contact the bank for assistance.');
        } else {
          setError(
            'Your application is awaiting administrator approval. You can sign in once it has been approved.'
          );
        }

        return;
      }

      navigate(next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
    } catch {
      await supabase.auth.signOut();
      setError('We could not verify your account right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <SiteHeader overHero={false} />

      <main className="relative mx-auto flex min-h-screen max-w-7xl items-center px-5 pb-16 pt-32 sm:px-8">
        <div
          className="absolute -right-32 top-1/4 h-96 w-96 rounded-full bg-emerald-500/15 blur-3xl"
          aria-hidden
        />

        <div className="relative grid w-full gap-12 lg:grid-cols-2 lg:items-center">
          <div className="hidden space-y-6 lg:block">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500 text-slate-950 shadow-xl shadow-emerald-500/30">
              <Landmark className="h-7 w-7" aria-hidden />
            </span>

            <h1 className="text-4xl font-bold leading-tight">
              Welcome back to Eagle FCU.
            </h1>

            <p className="max-w-md text-lg leading-relaxed text-slate-300">
              Check your balance, send money, manage your cards and track your loan applications from one secure place.
            </p>
          </div>

          <div className="mx-auto w-full max-w-md rounded-3xl bg-white p-8 text-slate-900 shadow-2xl sm:p-10">
            <div className="mb-8 space-y-2">
              <h2 className="text-2xl font-bold">Sign in</h2>
              <p className="text-sm text-slate-600">
                Use the email and password you chose when opening your account.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <Field label="Email address">
                <input
                  type="email"
                  className={inputClass}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                />
              </Field>

              <Field label="Password">
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className={`${inputClass} pr-12`}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </Field>

              {error && <Notice tone="error">{error}</Notice>}

              <button
                type="submit"
                disabled={submitting}
                className={`${buttonVariants.primary} w-full`}
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {submitting ? 'Signing in...' : 'Sign in'}
                {!submitting && <ArrowRight className="h-4 w-4" aria-hidden />}
              </button>
            </form>

            <p className="mt-8 text-center text-sm text-slate-600">
              New to Eagle FCU?{' '}
              <button
                type="button"
                onClick={() => navigate('/open-account')}
                className="font-semibold text-emerald-700 hover:text-emerald-600"
              >
                Open an account
              </button>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
