import { useState, type FormEvent } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { validatePassword, validateUsername } from '../../lib/validation';
import { authErrorCleared, login, register, selectAuthError, selectAuthStatus } from './authSlice';

type Mode = 'login' | 'register';

export function AuthPage() {
  const dispatch = useAppDispatch();
  const serverError = useAppSelector(selectAuthError);
  const submitting = useAppSelector(selectAuthStatus) === 'submitting';
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    // Full rules only on registration; on login a wrong value just fails as "invalid credentials".
    const errors =
      mode === 'register'
        ? { username: validateUsername(username) ?? undefined, password: validatePassword(password) ?? undefined }
        : { username: username.trim() ? undefined : 'Enter your username', password: password ? undefined : 'Enter your password' };
    setFieldErrors(errors);
    if (errors.username || errors.password) return;
    const credentials = { username: username.trim(), password };
    void dispatch(mode === 'login' ? login(credentials) : register(credentials));
  };

  const switchMode = () => {
    setMode((m) => (m === 'login' ? 'register' : 'login'));
    setFieldErrors({});
    dispatch(authErrorCleared());
  };

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <form onSubmit={onSubmit} noValidate className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm ring-1 ring-zinc-200 sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">{mode === 'login' ? 'Welcome back' : 'Create account'}</h1>
        <p className="mt-1 text-sm text-zinc-500">Real-time chat</p>

        <Field
          label="Username"
          value={username}
          onChange={setUsername}
          error={fieldErrors.username}
          autoComplete="username"
        />
        <Field
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          error={fieldErrors.password}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        />

        {serverError && (
          <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm whitespace-pre-line text-rose-700">
            {serverError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="mt-6 w-full rounded-lg bg-zinc-900 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
        >
          {submitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Sign up'}
        </button>

        <button type="button" onClick={switchMode} className="mt-4 w-full text-sm text-zinc-500 hover:text-zinc-900">
          {mode === 'login' ? "No account? Sign up" : 'Already have an account? Sign in'}
        </button>
      </form>
    </div>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  type?: string;
  autoComplete?: string;
}

function Field({ label, value, onChange, error, type = 'text', autoComplete }: FieldProps) {
  return (
    <label className="mt-5 block">
      <span className="text-sm font-medium text-zinc-700">{label}</span>
      <input
        type={type}
        value={value}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        className={`mt-1.5 block w-full rounded-lg border px-3 py-2 text-base outline-none transition md:text-sm focus:ring-2 ${
          error ? 'border-rose-400 focus:ring-rose-200' : 'border-zinc-300 focus:border-zinc-400 focus:ring-zinc-200'
        }`}
      />
      {error && <span className="mt-1 block text-xs text-rose-600">{error}</span>}
    </label>
  );
}
