import { detentToRadians } from '../core/math';
import type { LevelDef } from '../core/types';
import type { BoardGeometry } from './geometry';
import { THEME } from './theme';

interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  tint: string;
  flare: boolean;
}

interface ConstellationEdge {
  a: number;
  b: number;
}

export class CelestialBackground {
  private stars: Star[] = [];
  private constellations: ConstellationEdge[] = [];

  constructor() {
    let seed = 42197;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const tints = ['242, 226, 188', '205, 228, 255', '255, 212, 152', '180, 240, 255'];
    for (let i = 0; i < 120; i++) {
      const bright = rand() > 0.88;
      this.stars.push({
        x: rand(),
        y: rand(),
        r: bright ? 1.5 + rand() * 1.1 : 0.45 + rand() * 1.15,
        phase: rand() * Math.PI * 2,
        speed: 0.45 + rand() * 1.35,
        tint: tints[Math.floor(rand() * tints.length)],
        flare: bright,
      });
    }

    // Subtle decorative constellation threads between nearby bright stars
    const brightIndices = this.stars
      .map((s, idx) => (s.flare ? idx : -1))
      .filter((idx) => idx >= 0);
    for (let i = 0; i < brightIndices.length; i++) {
      const sA = this.stars[brightIndices[i]];
      for (let j = i + 1; j < brightIndices.length; j++) {
        const sB = this.stars[brightIndices[j]];
        const dist = Math.hypot(sA.x - sB.x, sA.y - sB.y);
        if (dist > 0.06 && dist < 0.22) {
          this.constellations.push({ a: brightIndices[i], b: brightIndices[j] });
        }
      }
    }
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    geom: BoardGeometry,
    level: LevelDef,
    time: number,
    reducedMotion: boolean,
    autoRunning: boolean,
    jamFlash: number
  ): void {
    const t = reducedMotion ? 0 : time;

    // Deep obsidian-indigo night sky base
    const baseGrad = ctx.createRadialGradient(
      geom.cx,
      geom.cy,
      geom.hubRadius * 0.25,
      geom.cx,
      geom.cy,
      Math.max(w, h) * 0.72
    );
    baseGrad.addColorStop(0, '#141d31');
    baseGrad.addColorStop(0.52, THEME.bgMid);
    baseGrad.addColorStop(1, THEME.bgEdge);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Slow drifting celestial nebula clouds (warm amber + cool sapphire haze)
    const driftA = t * 0.06;
    const neb1X = geom.cx + Math.cos(driftA) * w * 0.16;
    const neb1Y = geom.cy + Math.sin(driftA * 0.7) * h * 0.14;
    const neb1 = ctx.createRadialGradient(neb1X, neb1Y, 10, neb1X, neb1Y, Math.max(w, h) * 0.36);
    neb1.addColorStop(0, 'rgba(32, 92, 132, 0.11)');
    neb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, w, h);

    const neb2X = geom.cx + Math.cos(driftA + Math.PI) * w * 0.18;
    const neb2Y = geom.cy + Math.sin(driftA * 0.9 + 2.1) * h * 0.12;
    const neb2 = ctx.createRadialGradient(neb2X, neb2Y, 10, neb2X, neb2Y, Math.max(w, h) * 0.34);
    neb2.addColorStop(0, 'rgba(180, 120, 38, 0.09)');
    neb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, w, h);

    // Faint constellation lines
    ctx.save();
    ctx.strokeStyle = 'rgba(198, 178, 130, 0.075)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const edge of this.constellations) {
      const a = this.stars[edge.a];
      const b = this.stars[edge.b];
      ctx.moveTo(a.x * w, a.y * h);
      ctx.lineTo(b.x * w, b.y * h);
    }
    ctx.stroke();

    // Multi-layered twinkling stars + diamond cross flares
    for (const s of this.stars) {
      const twinkle = reducedMotion
        ? 0.65
        : 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(time * s.speed + s.phase));
      const px = s.x * w;
      const py = s.y * h;
      ctx.fillStyle = `rgba(${s.tint}, ${twinkle * (s.flare ? 0.8 : 0.48)})`;
      ctx.beginPath();
      ctx.arc(px, py, s.r, 0, Math.PI * 2);
      ctx.fill();

      if (s.flare) {
        const len = s.r * (3.0 + twinkle * 1.4);
        ctx.strokeStyle = `rgba(${s.tint}, ${twinkle * 0.28})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(px - len, py);
        ctx.lineTo(px + len, py);
        ctx.moveTo(px, py - len);
        ctx.lineTo(px, py + len);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Slowly rotating outer celestial ecliptic filigree ring
    this.drawRotatingEcliptic(ctx, geom, level, t, autoRunning);

    // Jam warning edge vignette pulse
    if (jamFlash > 0) {
      const jamGrad = ctx.createRadialGradient(
        geom.cx,
        geom.cy,
        geom.bezelInner * 0.7,
        geom.cx,
        geom.cy,
        Math.max(w, h) * 0.65
      );
      jamGrad.addColorStop(0, 'rgba(255, 90, 50, 0)');
      jamGrad.addColorStop(1, `rgba(255, 90, 50, ${jamFlash * 0.22})`);
      ctx.fillStyle = jamGrad;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawRotatingEcliptic(
    ctx: CanvasRenderingContext2D,
    geom: BoardGeometry,
    level: LevelDef,
    t: number,
    autoRunning: boolean
  ): void {
    const { cx, cy, bezelOuter, bezelInner, hubRadius, maxRadius } = geom;

    ctx.save();
    // Ultra-slow drifting outer astrolabe filigree halo
    const outerFiligreeR = bezelOuter + Math.max(26, maxRadius * 0.13);
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.018);

    ctx.strokeStyle = 'rgba(214, 182, 111, 0.11)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, outerFiligreeR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small engraved degree nodes orbiting slowly
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * outerFiligreeR, Math.sin(a) * outerFiligreeR, i % 3 === 0 ? 2.4 : 1.3, 0, Math.PI * 2);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(230, 200, 133, 0.28)' : 'rgba(181, 141, 75, 0.16)';
      ctx.fill();
    }

    // Subtle counter-rotating inner filigree curve
    ctx.rotate(-t * 0.042);
    const innerR = bezelInner - Math.max(4, maxRadius * 0.015);
    ctx.strokeStyle = 'rgba(120, 188, 220, 0.09)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 4; k++) {
      const start = (k / 4) * Math.PI * 2 + 0.18;
      ctx.beginPath();
      ctx.arc(0, 0, innerR, start, start + Math.PI * 0.36);
      ctx.stroke();
    }
    ctx.restore();

    // Soft sweeping meridian beam when Auto Run is active
    if (autoRunning) {
      ctx.save();
      const beamAngle = -Math.PI / 2 + t * 1.15;
      const beamGrad = ctx.createRadialGradient(cx, cy, hubRadius, cx, cy, bezelOuter);
      beamGrad.addColorStop(0, 'rgba(255, 200, 96, 0.09)');
      beamGrad.addColorStop(1, 'rgba(255, 200, 96, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, bezelOuter, beamAngle - 0.18, beamAngle);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Fixed engraved meridian spokes & bezel plate
    ctx.save();
    ctx.strokeStyle = 'rgba(181, 141, 75, 0.14)';
    ctx.lineWidth = 1;
    for (let d = 0; d < level.detents; d++) {
      const a = detentToRadians(d, level.detents);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * hubRadius, cy + Math.sin(a) * hubRadius);
      ctx.lineTo(cx + Math.cos(a) * bezelInner, cy + Math.sin(a) * bezelInner);
      ctx.stroke();
    }

    // Bezel brass ring fill
    ctx.beginPath();
    ctx.arc(cx, cy, (bezelOuter + bezelInner) / 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(18, 23, 36, 0.65)';
    ctx.lineWidth = bezelOuter - bezelInner;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, bezelOuter, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(230, 200, 133, 0.44)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, bezelInner, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(181, 141, 75, 0.34)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Fine degree tick marks on bezel
    const totalTicks = level.detents * 6;
    for (let i = 0; i < totalTicks; i++) {
      const a = -Math.PI / 2 + (i / totalTicks) * Math.PI * 2;
      const major = i % 6 === 0;
      const mid = i % 3 === 0;
      const r0 = bezelInner;
      const r1 = major ? bezelOuter : mid ? bezelInner + (bezelOuter - bezelInner) * 0.72 : bezelInner + (bezelOuter - bezelInner) * 0.45;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.strokeStyle = major
        ? 'rgba(242, 214, 146, 0.68)'
        : mid
        ? 'rgba(198, 162, 92, 0.36)'
        : 'rgba(181, 141, 75, 0.18)';
      ctx.lineWidth = major ? 1.8 : 1;
      ctx.stroke();
    }

    // Cardinal Roman numerals
    const numerals: Array<[number, string]> = [
      [0, 'XII'],
      [0.25, 'III'],
      [0.5, 'VI'],
      [0.75, 'IX'],
    ];
    ctx.fillStyle = 'rgba(235, 206, 140, 0.68)';
    ctx.font = `700 ${Math.max(11, Math.round(maxRadius * 0.048))}px "Palatino Linotype", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelR = bezelOuter + Math.max(16, maxRadius * 0.07);
    for (const [frac, txt] of numerals) {
      const a = -Math.PI / 2 + frac * Math.PI * 2;
      ctx.fillText(txt, cx + Math.cos(a) * labelR, cy + Math.sin(a) * labelR);
    }
    ctx.restore();
  }
}
