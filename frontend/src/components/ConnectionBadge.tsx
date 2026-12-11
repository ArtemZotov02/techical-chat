import { useAppSelector } from '../app/hooks';
import { selectConnectionStatus, type ConnectionStatus } from '../realtime/connectionSlice';

const VIEW: Record<ConnectionStatus, { label: string; dot: string }> = {
  idle: { label: 'Offline', dot: 'bg-zinc-400' },
  connecting: { label: 'Connecting…', dot: 'bg-amber-400 animate-pulse' },
  connected: { label: 'Online', dot: 'bg-emerald-500' },
  reconnecting: { label: 'Reconnecting…', dot: 'bg-amber-400 animate-pulse' },
};

export function ConnectionBadge() {
  const { label, dot } = VIEW[useAppSelector(selectConnectionStatus)];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500" role="status">
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {label}
    </span>
  );
}
