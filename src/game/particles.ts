export type ParticleKind = 'wood' | 'stone' | 'glass' | 'feather' | 'smoke' | 'spark' | 'ring';

export interface Particle {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  vAngle: number;
  life: number;
  maxLife: number;
  color: string;
  secondaryColor: string;
}

export interface ScorePopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

const MAX_PARTICLES = 280;
const MAX_POPUPS = 32;

export class ParticlePool {
  public readonly particles: Particle[];
  public readonly popups: ScorePopup[];
  private cursor = 0;
  private popupCursor = 0;

  constructor() {
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      kind: 'wood',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      angle: 0,
      vAngle: 0,
      life: 0,
      maxLife: 1,
      color: '#b87a43',
      secondaryColor: '#7a4a22',
    }));

    this.popups = Array.from({ length: MAX_POPUPS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -45,
      text: '',
      color: '#fff4cc',
      life: 0,
      maxLife: 1,
      scale: 1,
    }));
  }

  public clear(): void {
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }
    for (let i = 0; i < this.popups.length; i++) {
      this.popups[i].active = false;
    }
  }

  private alloc(): Particle {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    p.active = true;
    return p;
  }

  public spawnPopup(x: number, y: number, text: string, color: string = '#fff3c4', scale: number = 1): void {
    const pop = this.popups[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % MAX_POPUPS;
    pop.active = true;
    pop.x = x;
    pop.y = y;
    pop.vy = -52;
    pop.text = text;
    pop.color = color;
    pop.life = 1.05;
    pop.maxLife = 1.05;
    pop.scale = scale;
  }

  public spawnDebris(
    x: number,
    y: number,
    kind: 'wood' | 'stone' | 'glass',
    count: number,
    power: number = 1,
  ): void {
    const palette =
      kind === 'wood'
        ? ['#c68642', '#a8672b', '#deaa68', '#7d4a1e']
        : kind === 'stone'
          ? ['#9aa1a8', '#788088', '#b8bfc5', '#5d656d']
          : ['#c8f0ff', '#e8fbff', '#8ad2ed', '#ffffff'];

    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      const theta = Math.random() * Math.PI * 2;
      const speed = (95 + Math.random() * 240) * power;
      p.kind = kind;
      p.x = x + (Math.random() - 0.5) * 18;
      p.y = y + (Math.random() - 0.5) * 18;
      p.vx = Math.cos(theta) * speed;
      p.vy = Math.sin(theta) * speed - 95 * power;
      p.size = kind === 'wood' ? 7 + Math.random() * 11 : 5 + Math.random() * 8;
      p.angle = Math.random() * Math.PI * 2;
      p.vAngle = (Math.random() - 0.5) * 14;
      p.maxLife = 0.55 + Math.random() * 0.55;
      p.life = p.maxLife;
      p.color = palette[i % palette.length];
      p.secondaryColor = palette[(i + 1) % palette.length];
    }
  }

  public spawnFeathers(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      const theta = Math.random() * Math.PI * 2;
      const speed = 55 + Math.random() * 165;
      p.kind = 'feather';
      p.x = x + (Math.random() - 0.5) * 14;
      p.y = y + (Math.random() - 0.5) * 14;
      p.vx = Math.cos(theta) * speed;
      p.vy = Math.sin(theta) * speed - 65;
      p.size = 6 + Math.random() * 6;
      p.angle = Math.random() * Math.PI * 2;
      p.vAngle = (Math.random() - 0.5) * 8;
      p.maxLife = 0.8 + Math.random() * 0.65;
      p.life = p.maxLife;
      p.color = color;
      p.secondaryColor = '#fff7e6';
    }
  }

  public spawnExplosion(x: number, y: number, radius: number = 140): void {
    // Expanding shockwave ring
    const ring = this.alloc();
    ring.kind = 'ring';
    ring.x = x;
    ring.y = y;
    ring.vx = 0;
    ring.vy = 0;
    ring.size = radius;
    ring.angle = 0;
    ring.vAngle = 0;
    ring.maxLife = 0.42;
    ring.life = 0.42;
    ring.color = '#ffbe4f';
    ring.secondaryColor = '#ff5722';

    // Dense fire & smoke puffs
    for (let i = 0; i < 20; i++) {
      const p = this.alloc();
      const theta = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 210;
      p.kind = 'smoke';
      p.x = x + (Math.random() - 0.5) * 24;
      p.y = y + (Math.random() - 0.5) * 24;
      p.vx = Math.cos(theta) * speed;
      p.vy = Math.sin(theta) * speed - 50;
      p.size = 18 + Math.random() * 26;
      p.angle = Math.random() * Math.PI * 2;
      p.vAngle = (Math.random() - 0.5) * 2;
      p.maxLife = 0.55 + Math.random() * 0.5;
      p.life = p.maxLife;
      p.color = i < 9 ? '#ff7b29' : i < 14 ? '#ffd166' : '#4a4440';
      p.secondaryColor = '#2b2623';
    }

    // Glowing embers
    for (let i = 0; i < 16; i++) {
      const p = this.alloc();
      const theta = Math.random() * Math.PI * 2;
      const speed = 160 + Math.random() * 340;
      p.kind = 'spark';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(theta) * speed;
      p.vy = Math.sin(theta) * speed - 120;
      p.size = 3 + Math.random() * 4;
      p.angle = 0;
      p.vAngle = 0;
      p.maxLife = 0.35 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.color = '#fff2a6';
      p.secondaryColor = '#ff5c1a';
    }
  }

  public spawnPigPop(x: number, y: number): void {
    for (let i = 0; i < 12; i++) {
      const p = this.alloc();
      const theta = (i / 12) * Math.PI * 2 + Math.random() * 0.25;
      const speed = 55 + Math.random() * 90;
      p.kind = 'smoke';
      p.x = x + Math.cos(theta) * 10;
      p.y = y + Math.sin(theta) * 10;
      p.vx = Math.cos(theta) * speed;
      p.vy = Math.sin(theta) * speed - 30;
      p.size = 14 + Math.random() * 14;
      p.angle = 0;
      p.vAngle = 0;
      p.maxLife = 0.45 + Math.random() * 0.3;
      p.life = p.maxLife;
      p.color = i % 2 === 0 ? '#eef7e2' : '#cbe8a6';
      p.secondaryColor = '#93c460';
    }
  }

  public update(dt: number, groundY: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      if (p.kind === 'ring') continue;

      if (p.kind === 'feather') {
        p.vy += 120 * dt;
        p.vx *= 1 - 2.6 * dt;
        p.vy *= 1 - 1.8 * dt;
        p.x += (p.vx + Math.sin(p.life * 10) * 32) * dt;
        p.y += p.vy * dt;
        p.angle += p.vAngle * dt;
      } else if (p.kind === 'smoke') {
        p.vx *= 1 - 2.4 * dt;
        p.vy = p.vy * (1 - 2.0 * dt) - 35 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.size += 18 * dt;
      } else {
        p.vy += 680 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.vAngle * dt;
        if (p.y > groundY - 4) {
          p.y = groundY - 4;
          p.vy *= -0.35;
          p.vx *= 0.65;
        }
      }
    }

    for (let i = 0; i < this.popups.length; i++) {
      const pop = this.popups[i];
      if (!pop.active) continue;
      pop.life -= dt;
      if (pop.life <= 0) {
        pop.active = false;
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= 1 - 2.2 * dt;
    }
  }
}
