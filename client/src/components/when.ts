// One formatter for every row: making one per call costs more than the rest of the row.
const WHEN = new Intl.DateTimeFormat([], {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** "Dec 22, 14:05". */
export function when(iso: string): string {
  return WHEN.format(new Date(iso));
}
