import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { AuthCardShell } from '../components/AuthCardShell';
import { ErrorBanner } from '../components/FeedbackStates';
import { FormField } from '../components/FormField';
import { useAuth } from '../context/AuthContext';

function validateRegisterInput(name: string, email: string, password: string): string | null {
  if (!name) return 'Full name is required';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Please enter a valid email address';
  }
  if (!password.trim()) return 'Password cannot be blank';
  if (password.length < 8) return 'Password must be at least 8 characters long';
  return null;
}

function getRegistrationErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Unable to register account. Please try again.';
}

function useRegisterForm() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const validationError = validateRegisterInput(trimmedName, trimmedEmail, password);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }
    setIsSubmitting(true);
    try {
      await register({ name: trimmedName, email: trimmedEmail, password });
      navigate('/events', { replace: true });
    } catch (error) {
      setErrorMessage(getRegistrationErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  return { name, setName, email, setEmail, password, setPassword, errorMessage, isSubmitting, handleSubmit };
}

function RegisterFormBody(form: ReturnType<typeof useRegisterForm>) {
  const fields = [
    { id: 'register-name', name: 'name', label: 'Full Name', type: 'text', autoComplete: 'name', value: form.name, onChange: form.setName, placeholder: 'Full Name' },
    { id: 'register-email', name: 'email', label: 'Email', type: 'email', autoComplete: 'email', value: form.email, onChange: form.setEmail, placeholder: 'Email Address' },
    { id: 'register-password', name: 'password', label: 'Password', type: 'password', autoComplete: 'new-password', value: form.password, onChange: form.setPassword, placeholder: 'Minimum 8 characters' },
  ];

  return (
    <form onSubmit={form.handleSubmit} noValidate className="mt-6 space-y-4">
      {fields.map((f) => (
        <FormField
          key={f.id}
          id={f.id}
          name={f.name}
          label={f.label}
          labelClassName="block text-sm font-medium text-slate-700"
          type={f.type}
          autoComplete={f.autoComplete}
          value={f.value}
          onChange={(e) => f.onChange(e.target.value)}
          placeholder={f.placeholder}
        />
      ))}
      <button
        type="submit"
        disabled={form.isSubmitting}
        className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {form.isSubmitting ? 'Creating account...' : 'Create Account'}
      </button>
    </form>
  );
}

export function RegisterPage() {
  const form = useRegisterForm();

  return (
    <AuthCardShell
      title="Create Account"
      subtitle="Register to browse upcoming events and book tickets."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">
            Sign in
          </Link>
        </>
      }
    >
      {form.errorMessage && <ErrorBanner message={form.errorMessage} className="mt-4" />}
      <RegisterFormBody {...form} />
    </AuthCardShell>
  );
}
