// Pure helpers, no three.js import, so they run under `node --test`.

/** Device pixel ratio to render at: capped at 2, and lowered so the backing store stays under maxPixels. */
export function pixelRatioFor(dpr: number, cssWidth: number, cssHeight: number, maxPixels = 2_400_000): number {
  const base = Math.min(Math.max(dpr || 1, 1), 2);
  const area = Math.max(1, cssWidth * cssHeight);
  const fit = Math.sqrt(maxPixels / area);
  return Math.max(0.5, Math.min(base, fit));
}

/** Camera distance so a sphere of `radius` fits a perspective view of `fovDeg` (vertical) at `aspect`. */
export function fitDistance(radius: number, fovDeg: number, aspect: number, margin = 1.1): number {
  const v = (fovDeg * Math.PI) / 180;
  const h = 2 * Math.atan(Math.tan(v / 2) * aspect);
  const half = Math.min(v, h) / 2;
  return (radius * margin) / Math.sin(half);
}

/** Quality tier from a crude device probe: "low" on small or low-memory phones. */
export function qualityFor(p: { dpr: number; cores?: number; memoryGb?: number; coarse: boolean }): "low" | "high" {
  if ((p.memoryGb ?? 8) <= 4) return "low";
  if ((p.cores ?? 8) <= 4) return "low";
  if (p.coarse && p.dpr >= 3) return "low";
  return "high";
}
