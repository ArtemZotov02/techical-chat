import { useEffect } from 'react';
import { useAppSelector, useAppStore } from '../app/hooks';
import { socketClient } from '../app/store';
import { selectToken } from '../features/auth/authSlice';
import { bindRealtime } from './bindRealtime';
import { connectionChanged } from './connectionSlice';

/** Opens the socket while the chat screen is mounted with a token; closes it on unmount / logout. */
export function useRealtimeConnection(): void {
  const token = useAppSelector(selectToken);
  const store = useAppStore();

  useEffect(() => {
    if (!token) return;
    const socket = socketClient.create(token);
    const unbind = bindRealtime(socket, store);
    store.dispatch(connectionChanged('connecting'));
    socket.connect();
    return () => {
      unbind();
      socketClient.disconnect();
    };
  }, [token, store]);
}
