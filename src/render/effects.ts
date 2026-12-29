export type ParticleKind = 'spark' | 'orb' | 'shimmer';

export interface VFXParticle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  length: number;
}

export interface ShockwaveRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
}

const MAX_PARTICLES = 180;

/**
 * Premium Canvas 2D visual effects engine:
 * - Velocity-aligned electrical sparks & copper relay puffs
 * - Celestial drifting stardust orbs & 4-point diamond shimmers
 * - Rare background shooting stars
 * - Expanding brass/energy shockwave rings & screen-fade level transitions
 * - Automatic reduced-motion safety & strict particle count capping
 */
export class VFXSystem {
  public particles: VFXParticle[] = [];
  public shockwaves: ShockwaveRing[] = [];
  public shootingStars: ShootingStar[] = [];
  /** Iris fade-in overlay intensity [0 = clear, 1 = veiled] on level switches. */
  public transitionAlpha = 0;

  private ambientTimer = 0;
  private meteorTimer = 3.5;

  public clear(): void {
    this.particles.length = 0;
    this.shockwaves.length = 0;
    this.shootingStars.length = 0;
    this.transitionAlpha = 0;
  }

  public triggerLevelTransition(cx: number, cy: number, maxR: number, reducedMotion: boolean): void {
    if (reducedMotion) {
      this.clear();
      return;
    }
    this.transitionAlpha = 0.65;
    this.shockwaves.push({
      x: cx,
      y: cy,
      r: maxR * 0.14,
      maxR: maxR * 1.12,
      life: 0.65,
      maxLife: 0.65,
      color: '#e6c885',
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      this.pushParticle({
        kind: 'shimmer',
        x: cx + Math.cos(a) * maxR * 0.25,
        y: cy + Math.sin(a) * maxR * 0.25,
        vx: Math.cos(a) * 55,
        vy: Math.sin(a) * 55,
        life: 0.7 + Math.random() * 0.4,
        maxLife: 1.1,
        color: i % 2 === 0 ? '#ffe59e' : '#9ef6ff',
        size: 2.2 + Math.random() * 2.0,
      });
    }
  }

  public emitElectricalSparks(
    x: number,
    y: number,
    count: number,
    primaryColor: string,
    secondaryColor = '#ffffff'
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 175;
      this.pushParticle({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.28 + Math.random() * 0.34,
        maxLife: 0.62,
        color: i % 3 === 0 ? secondaryColor : primaryColor,
        size: 1.4 + Math.random() * 1.8,
      });
    }
  }

  public emitShockwave(x: number, y: number, r: number, maxR: number, duration: number, color: string): void {
    this.shockwaves.push({ x, y, r, maxR, life: duration, maxLife: duration, color });
  }

  public emitVictoryAurora(cx: number, cy: number, hubR: number, maxR: number): void {
    this.emitShockwave(cx, cy, hubR * 0.75, maxR * 1.24, 1.05, '#ffd26b');
    this.emitShockwave(cx, cy, hubR * 0.55, maxR * 0.96, 0.78, '#8cf4ff');
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2 + Math.random() * 0.08;
      const spd = 80 + Math.random() * 210;
      this.pushParticle({
        kind: i % 3 === 0 ? 'shimmer' : 'spark',
        x: cx + Math.cos(a) * hubR,
        y: cy + Math.sin(a) * hubR,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.85 + Math.random() * 0.8,
        maxLife: 1.65,
        color: i % 3 === 0 ? '#8cf4ff' : i % 3 === 1 ? '#ffd26b' : '#ffffff',
        size: 2.0 + Math.random() * 2.8,
      });
    }
  }

  public step(dt: number, width: number, height: number, reducedMotion: boolean): void {
    if (reducedMotion) {
      this.clear();
      return;
    }

    const safeDt = Math.min(dt, 0.05);
    if (this.transitionAlpha > 0) {
      this.transitionAlpha = Math.max(0, this.transitionAlpha - safeDt * 1.8);
    }

    // Gentle ambient drifting stardust motes
    this.ambientTimer -= safeDt;
    if (this.ambientTimer <= 0 && width > 0 && height > 0) {
      this.ambientTimer = 0.24;
      this.pushParticle({
        kind: 'orb',
        x: Math.random() * width,
        y: height * (0.15 + Math.random() * 0.75),
        vx: (Math.random() - 0.5) * 14,
        vy: -10 - Math.random() * 14,
        life: 2.4 + Math.random() * 1.6,
        maxLife: 4.0,
        color: Math.random() > 0.45 ? 'rgba(235, 206, 140, 0.55)' : 'rgba(130, 224, 255, 0.45)',
        size: 1.1 + Math.random() * 1.5,
      });
    }

    // Occasional distant celestial shooting star
    this.meteorTimer -= safeDt;
    if (this.meteorTimer <= 0 && width > 200 && height > 200) {
      this.meteorTimer = 6.5 + Math.random() * 5.0;
      const startX = Math.random() * width * 0.65;
      const startY = Math.random() * height * 0.35;
      const angle = 0.42 + Math.random() * 0.24;
      const spd = 420 + Math.random() * 180;
      this.shootingStars.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.75,
        maxLife: 0.75,
        length: 68 + Math.random() * 44,
      });
    }

    // Update shooting stars
    for (let i = this.shootingStars.length - 1; i >= 0; i--) {
      const m = this.shootingStars[i];
      m.life -= safeDt;
      if (m.life <= 0) {
        this.shootingStars.splice(i, 1);
        continue;
      }
      m.x += m.vx * safeDt;
      m.y += m.vy * safeDt;
    }

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= safeDt;
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= safeDt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      if (p.kind === 'spark') {
        const drag = Math.pow(0.22, safeDt);
        p.vx *= drag;
        p.vy *= drag;
      }
    }
  }

  public drawBackgroundEffects(ctx: CanvasRenderingContext2D): void {
    for (const m of this.shootingStars) {
      const alpha = Math.sin((m.life / m.maxLife) * Math.PI) * 0.65;
      const spd = Math.hypot(m.vx, m.vy) || 1;
      const tx = m.x - (m.vx / spd) * m.length;
      const ty = m.y - (m.vy / spd) * m.length;
      const grad = ctx.createLinearGradient(tx, ty, m.x, m.y);
      grad.addColorStop(0, 'rgba(255, 240, 200, 0)');
      grad.addColorStop(1, `rgba(255, 246, 224, ${alpha})`);
      ctx.save();
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  public drawForegroundEffects(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    // Shockwaves
    for (const sw of this.shockwaves) {
      const p = 1 - sw.life / sw.maxLife;
      const r = sw.r + (sw.maxR - sw.r) * p;
      ctx.save();
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = (1 - p) * 0.72;
      ctx.lineWidth = 3.5 * (1 - p) + 0.8;
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of this.particles) {
      const ratio = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = ratio;

      if (p.kind === 'spark') {
        const len = Math.max(3, Math.hypot(p.vx, p.vy) * 0.032);
        const ang = Math.atan2(p.vy, p.vx);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(ang) * len, p.y - Math.sin(ang) * len);
        ctx.stroke();
      } else if (p.kind === 'shimmer') {
        const s = p.size * (0.7 + ratio * 0.6);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s * 1.6);
        ctx.lineTo(p.x + s * 0.45, p.y - s * 0.45);
        ctx.lineTo(p.x + s * 1.6, p.y);
        ctx.lineTo(p.x + s * 0.45, p.y + s * 0.45);
        ctx.lineTo(p.x, p.y + s * 1.6);
        ctx.lineTo(p.x - s * 0.45, p.y + s * 0.45);
        ctx.lineTo(p.x - s * 1.6, p.y);
        ctx.lineTo(p.x - s * 0.45, p.y - s * 0.45);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // Soft level-transition iris veil fade
    if (this.transitionAlpha > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(6, 9, 18, ${this.transitionAlpha})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  private pushParticle(p: VFXParticle): void {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(p);
  }
}
