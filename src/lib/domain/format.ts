export function formatHeight(m: number): string {
  if (m < 1) return `${Math.round(m * 100)} cm`;
  if (m < 1000) return `${m.toFixed(2)} m`;
  const km = m / 1000;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

export function formatDelta(m: number): string {
  const abs = Math.abs(m);
  const text = abs < 1 ? `${Math.round(abs * 100)} cm` : formatHeight(abs);
  return `${m < 0 ? '−' : '+'}${text}`;
}
