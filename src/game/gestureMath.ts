import type { BlockMaterial, HandLandmarkPoint, PigKind, Vec2 } from './types';

export const WORLD_WIDTH = 2240;
export const WORLD_HEIGHT = 960;
export const GROUND_Y = 820;
export const SLING_ANCHOR: Vec2 = { x: 340, y: 650 };
export const MAX_PULL_DISTANCE = 152;
export const MIN_LAUNCH_DISTANCE = 26;
export const LAUNCH_SPEED_SCALE = 0.158;

/**
 * Pinch detection normalized against palm size (wrist #0 to middle MCP #9).
 * Using hysteresis prevents jittery accidental releases while pulling.
 */
export const PINCH_ON_RATIO = 0.42;
export const PINCH_OFF_RATIO = 0.58;

export function distance2D(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes thumb-tip (#4) to index-tip (#8) distance normalized by palm scale
 * (wrist #0 to middle-finger MCP #9), making pinch detection distance-invariant.
 */
export function computePinchRatio(landmarks: HandLandmarkPoint[]): number {
  if (landmarks.length < 10) return 1.5;
  const wrist = landmarks[0];
  const thumbTip = landmarks[4];
  const indexTip = landmarks[8];
  const middleMcp = landmarks[9];

  const palmScale = Math.max(0.04, distance2D(wrist, middleMcp));
  const tipDist = distance2D(thumbTip, indexTip);
  return tipDist / palmScale;
}

/**
 * Hysteresis state transition for pinch recognition.
 */
export function updatePinchState(wasPinching: boolean, pinchRatio: number): boolean {
  if (wasPinching) {
    return pinchRatio < PINCH_OFF_RATIO;
  }
  return pinchRatio < PINCH_ON_RATIO;
}

/**
 * Computes the midpoint between thumb tip and index tip (the natural "pinch point").
 */
export function computePinchMidpoint(landmarks: HandLandmarkPoint[]): Vec2 {
  if (landmarks.length < 9) return { x: 0.5, y: 0.5 };
  return {
    x: (landmarks[4].x + landmarks[8].x) * 0.5,
    y: (landmarks[4].y + landmarks[8].y) * 0.5,
  };
}

/**
 * Velocity-adaptive smoothing: steady when holding aim, responsive on quick sweeps.
 */
export function smoothPoint(prev: Vec2 | null, target: Vec2): Vec2 {
  if (!prev) return { ...target };
  const speed = distance2D(prev, target);
  const alpha = clamp(0.24 + speed * 4.2, 0.24, 0.72);
  return {
    x: lerp(prev.x, target.x, alpha),
    y: lerp(prev.y, target.y, alpha),
  };
}

/**
 * Clamps a requested pouch point to the realistic slingshot stretch circle
 * and prevents pulling beneath the turf surface.
 */
export function clampSlingshotPull(
  anchor: Vec2,
  pointerWorld: Vec2,
  maxPull: number = MAX_PULL_DISTANCE,
  groundY: number = GROUND_Y,
): { pouch: Vec2; stretch: number; pullRatio: number } {
  let dx = pointerWorld.x - anchor.x;
  let dy = pointerWorld.y - anchor.y;
  const dist = Math.hypot(dx, dy);

  if (dist > maxPull && dist > 0.0001) {
    const scale = maxPull / dist;
    dx *= scale;
    dy *= scale;
  }

  let px = anchor.x + dx;
  let py = anchor.y + dy;

  // Keep leather pouch comfortably above the soil line
  const maxAllowedY = groundY - 34;
  if (py > maxAllowedY) {
    py = maxAllowedY;
    dx = px - anchor.x;
    dy = py - anchor.y;
  }

  const finalStretch = Math.min(maxPull, Math.hypot(dx, dy));
  return {
    pouch: { x: px, y: py },
    stretch: finalStretch,
    pullRatio: clamp(finalStretch / maxPull, 0, 1),
  };
}

/**
 * Computes initial launch velocity vector (Matter.js px/step units) from anchor and pouch.
 */
export function computeLaunchVelocity(
  anchor: Vec2,
  pouch: Vec2,
  speedScale: number = LAUNCH_SPEED_SCALE,
): Vec2 {
  const dx = anchor.x - pouch.x;
  const dy = anchor.y - pouch.y;
  return {
    x: dx * speedScale,
    y: dy * speedScale,
  };
}

/**
 * Predicts ballistic arc points for the aiming sight line.
 * Mirrors Matter.js discrete step integration (60Hz fixed step, gravity ~1.0, frictionAir).
 */
export function predictTrajectoryPoints(
  startPos: Vec2,
  velocity: Vec2,
  options?: {
    steps?: number;
    sampleEvery?: number;
    gravityPerStep?: number;
    frictionAir?: number;
    groundY?: number;
  },
): Vec2[] {
  const steps = options?.steps ?? 72;
  const sampleEvery = options?.sampleEvery ?? 4;
  const gravityPerStep = options?.gravityPerStep ?? 0.278;
  const frictionAir = options?.frictionAir ?? 0.0035;
  const groundY = options?.groundY ?? GROUND_Y;

  const points: Vec2[] = [];
  let x = startPos.x;
  let y = startPos.y;
  let vx = velocity.x;
  let vy = velocity.y;

  for (let i = 1; i <= steps; i++) {
    vx *= 1 - frictionAir;
    vy = vy * (1 - frictionAir) + gravityPerStep;
    x += vx;
    y += vy;
    if (y >= groundY - 12) break;
    if (i % sampleEvery === 0) {
      points.push({ x, y });
    }
  }
  return points;
}

export interface MaterialStats {
  maxHp: number;
  density: number;
  friction: number;
  restitution: number;
  scoreValue: number;
  damageMultiplier: number;
}

export const MATERIAL_STATS: Record<BlockMaterial, MaterialStats> = {
  wood: {
    maxHp: 38,
    density: 0.0022,
    friction: 0.68,
    restitution: 0.08,
    scoreValue: 500,
    damageMultiplier: 1.0,
  },
  stone: {
    maxHp: 88,
    density: 0.0046,
    friction: 0.78,
    restitution: 0.04,
    scoreValue: 900,
    damageMultiplier: 0.72,
  },
  glass: {
    maxHp: 16,
    density: 0.0014,
    friction: 0.42,
    restitution: 0.14,
    scoreValue: 400,
    damageMultiplier: 1.55,
  },
  tnt: {
    maxHp: 12,
    density: 0.002,
    friction: 0.65,
    restitution: 0.1,
    scoreValue: 1200,
    damageMultiplier: 1.4,
  },
  boulder: {
    maxHp: 220,
    density: 0.0068,
    friction: 0.45,
    restitution: 0.22,
    scoreValue: 1000,
    damageMultiplier: 0.4,
  },
};

export const PIG_STATS: Record<
  PigKind,
  { radius: number; maxHp: number; scoreValue: number; density: number }
> = {
  scout: { radius: 21, maxHp: 20, scoreValue: 5000, density: 0.002 },
  corporal: { radius: 26, maxHp: 44, scoreValue: 6500, density: 0.0024 },
  king: { radius: 34, maxHp: 78, scoreValue: 10000, density: 0.0028 },
};

/**
 * Converts a relative collision impact speed into damage points.
 * Low gentle settling contacts (< 2.3 px/step) deal zero damage so forts stay stable.
 */
export function computeImpactDamage(
  impactSpeed: number,
  impactMassFactor: number,
  materialMultiplier: number = 1.0,
): number {
  const threshold = 2.3;
  if (impactSpeed <= threshold) return 0;
  const effective = (impactSpeed - threshold) * 5.6 * clamp(impactMassFactor, 0.45, 2.6) * materialMultiplier;
  return Math.max(0, effective);
}

/**
 * Computes end-of-level unused bird bonus and star rating (1 to 3 stars on victory).
 */
export function computeVictorySummary(
  baseScore: number,
  unusedBirdCount: number,
  starThresholds: [number, number, number],
): { birdBonus: number; finalScore: number; stars: number } {
  const birdBonus = Math.max(0, unusedBirdCount) * 10000;
  const finalScore = Math.round(baseScore + birdBonus);
  let stars = 1;
  if (finalScore >= starThresholds[2]) {
    stars = 3;
  } else if (finalScore >= starThresholds[1]) {
    stars = 2;
  }
  return { birdBonus, finalScore, stars };
}
