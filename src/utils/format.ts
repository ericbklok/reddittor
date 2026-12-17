export function formatScore(score: number | null): string {
  if (score === null) return '•';
  const abs = Math.abs(score);
  if (abs >= 1_000_000) return `${(score / 1_000_000).toFixed(1)}m`;
  if (abs >= 1_000) return `${(score / 1_000).toFixed(1)}k`;
  return String(score);
}

export function formatRelativeTime(timestamp?: string): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const ms = date.getTime();
  if (!Number.isFinite(ms)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return `${diffMo}mo`;
  return `${Math.floor(diffMo / 12)}y`;
}
