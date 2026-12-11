const PALETTE = ['bg-sky-500', 'bg-violet-500', 'bg-emerald-500', 'bg-amber-500', 'bg-rose-500', 'bg-teal-500', 'bg-indigo-500'];

/** Stable color per name, so the same person always looks the same. */
function colorFor(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length]!;
}

interface Props {
  name: string;
  online?: boolean;
  size?: 'sm' | 'md';
}

export function Avatar({ name, online, size = 'md' }: Props) {
  const dims = size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm';
  return (
    <div className="relative shrink-0">
      <div className={`${dims} ${colorFor(name)} flex items-center justify-center rounded-full font-semibold text-white`}>
        {name.slice(0, 1).toUpperCase()}
      </div>
      {online && (
        <span
          className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500"
          aria-label="online"
        />
      )}
    </div>
  );
}
