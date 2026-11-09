// Scene-label formatting until Task 14's formatHeight lands.
export function formatMetres(m: number): string {
  if (m >= 1000) return `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km`;
  if (m >= 1) return `${m.toFixed(2)} m`;
  return `${Math.round(m * 100)} cm`;
}
