/**
 * Central typed registry of static assets stored in `public/assets/`.
 * Vite copies `public/assets/` directly to `dist/assets/` during builds.
 */
export const ASSETS = {
  images: {
    favicon: './assets/images/favicon.svg',
    logo: './assets/images/logo-orrery.svg',
    polarityPos: './assets/images/icon-polarity-pos.svg',
    polarityNeg: './assets/images/icon-polarity-neg.svg',
    commutator: './assets/images/icon-commutator.svg',
    capacitor: './assets/images/icon-capacitor.svg',
    clutch: './assets/images/icon-clutch.svg',
  },
  audio: {
    cueSheet: './assets/audio/cue-sheet.json',
  },
  data: {
    manifest: './assets/data/manifest.json',
  },
} as const;
