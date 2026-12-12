import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { AuthCardShell } from '../components/AuthCardShell';
import { ErrorBanner } from '../components/FeedbackStates';
import { FormField } from '../components/FormField';
import { useAuth } from '../context/AuthContext';

interface LocationState {
  from?: { pathname?: string };
}

function validateLoginInput(email: string, password: string): string | null {
  if (!email) return 'Email is required';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Please enter a valid email address';
  if (!password.trim()) return 'Password is required';
  return null;
}

function useLoginForm(redirectTo: string) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const trimmedEmail = email.trim();
    const validationError = validateLoginInput(trimmedEmail, password);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }
    setIsSubmitting(true);
    try {
      await login({ email: trimmedEmail, password });
      navigate(redirectTo, { replace: true });
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'Unable to sign in. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return { email, setEmail, password, setPassword, errorMessage, isSubmitting, handleSubmit };
}

function LoginFormBody(form: ReturnType<typeof useLoginForm>) {
  return (
    <form onSubmit={form.handleSubmit} noValidate className="mt-6 space-y-4">
      <FormField
        id="login-email"
        name="email"
        label="Email"
        labelClassName="block text-sm font-medium text-slate-700"
        type="email"
        autoComplete="email"
        value={form.email}
        onChange={(e) => form.setEmail(e.target.value)}
        placeholder="Email Address"
      />
      <FormField
        id="login-password"
        name="password"
        label="Password"
        labelClassName="block text-sm font-medium text-slate-700"
        type="password"
        autoComplete="current-password"
        value={form.password}
        onChange={(e) => form.setPassword(e.target.value)}
        placeholder="Enter your password"
      />
      <button
        type="submit"
        disabled={form.isSubmitting}
        className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {form.isSubmitting ? 'Signing in...' : 'Sign In'}
      </button>
    </form>
  );
}

export function LoginPage() {
  const location = useLocation();
  const redirectTo = (location.state as LocationState | null)?.from?.pathname || '/events';
  const form = useLoginForm(redirectTo);

  return (
    <AuthCardShell
      title="Sign In"
      subtitle="Access your tickets and upcoming event bookings."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-700">
            Create an account
          </Link>
        </>
      }
    >
      {form.errorMessage && <ErrorBanner message={form.errorMessage} className="mt-4" />}
      <LoginFormBody {...form} />
    </AuthCardShell>
  );
}
