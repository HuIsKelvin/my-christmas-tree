// Lower tiers keep the same tree and controls. Reduce fill rate and secondary
// effects before dropping any of the stars that define the silhouette.
export const tiers = [
  { fps: 60, snowFps: 30, pixels: 3_000_000, snowPixels: 1_600_000, scale: 1, snow: 1, dropBelow: 38 },
  { fps: 30, snowFps: 15, pixels: 960_000, snowPixels: 540_000, scale: .85, snow: .55, dropBelow: 23 },
  { fps: 20, snowFps: 10, pixels: 540_000, snowPixels: 300_000, scale: .65, snow: .3, dropBelow: 0 },
];

export const mode = new URLSearchParams(location.search).get('quality');
export const initialTier = mode === 'low' || (mode !== 'high' && /\bTesla\b/i.test(navigator.userAgent)) ? 1 : 0;
