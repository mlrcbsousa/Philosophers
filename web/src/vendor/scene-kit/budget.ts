// Performance budget for 3D demos: pure functions, so tests run without WebGL.

export interface Device {
  dpr: number;
  cores?: number;
  memoryGb?: number;
  coarse?: boolean;
}

export interface Budget {
  pixelRatio: number;
  shadows: boolean;
  antialias: boolean;
  /** Grid size for heightfields and other dense meshes. */
  detail: number;
}

export function lowEnd(d: Device): boolean {
  return (d.cores ?? 8) <= 4 || (d.memoryGb ?? 8) <= 4;
}

export function budget(d: Device, maxPixelRatio = 2): Budget {
  const low = lowEnd(d);
  const cap = low ? Math.min(maxPixelRatio, 1.5) : maxPixelRatio;

  return {
    pixelRatio: Math.max(1, Math.min(d.dpr || 1, cap)),
    shadows: !low && !d.coarse,
    antialias: !low,
    detail: low ? 192 : d.coarse ? 320 : 512,
  };
}

/** Vertical field of view that keeps a scene `width` wide in view on a narrow screen. */
export function fitFov(baseFov: number, aspect: number, minAspect = 1.2): number {
  if (aspect >= minAspect) return baseFov;

  const half = (baseFov * Math.PI) / 360;
  const widened = Math.atan((Math.tan(half) * minAspect) / aspect);

  return Math.min(100, (widened * 360) / Math.PI);
}
