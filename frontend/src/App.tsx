import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from './app/hooks';
import { ChatPage } from './components/ChatPage';
import { AuthPage } from './features/auth/AuthPage';
import { restoreSession, selectAuthStatus } from './features/auth/authSlice';

export function App() {
  const status = useAppSelector(selectAuthStatus);
  const dispatch = useAppDispatch();

  useEffect(() => {
    // Only on first mount (status is read once on purpose): later status changes are driven by the thunks.
    if (status === 'restoring') void dispatch(restoreSession());
  }, []);

  if (status === 'restoring') {
    return <div className="flex h-full items-center justify-center text-sm text-zinc-500">Restoring session…</div>;
  }
  return status === 'authenticated' ? <ChatPage /> : <AuthPage />;
}
