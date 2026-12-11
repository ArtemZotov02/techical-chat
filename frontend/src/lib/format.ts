const timeFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

/** "14:05" for today, "3 Dec" otherwise. */
export function formatShortTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  return date.toDateString() === now.toDateString() ? timeFmt.format(date) : dayFmt.format(date);
}

export const formatTime = (iso: string): string => timeFmt.format(new Date(iso));
