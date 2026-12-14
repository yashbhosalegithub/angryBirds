import Matter from 'matter-js';
import {
  GROUND_Y,
  LAUNCH_SPEED_SCALE,
  MATERIAL_STATS,
  MAX_PULL_DISTANCE,
  MIN_LAUNCH_DISTANCE,
  PIG_STATS,
  SLING_ANCHOR,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  clamp,
  clampSlingshotPull,
  computeImpactDamage,
  computeLaunchVelocity,
  computeVictorySummary,
  distance2D,
  lerp,
  predictTrajectoryPoints,
} from './gestureMath';
import { EMPTY_GESTURE_FRAME } from './handTracker';
import { LEVELS } from './levels';
import { ParticlePool } from './particles';
import { soundEngine } from './sound';
import type {
  BirdKind,
  BlockMaterial,
  GamePhase,
  HandGestureFrame,
  HudSnapshot,
  LevelDefinition,
  PigKind,
  Vec2,
} from './types';

export interface BlockEntity {
  id: number;
  body: Matter.Body;
  material: BlockMaterial;
  w: number;
  h: number;
  shape: 'rect' | 'circle';
  hp: number;
  maxHp: number;
  hitFlash: number;
  seed: number;
}

export interface PigEntity {
  id: number;
  body: Matter.Body;
  kind: PigKind;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  blinkTimer: number;
  scared: number;
  dyingTimer: number; // >0 means playing KO pop animation before removal
}

export interface ActiveBirdEntity {
  id: number;
  body: Matter.Body;
  kind: BirdKind;
  radius: number;
  launched: boolean;
  abilityUsed: boolean;
  hasCollided: boolean;
  flightTime: number;
  postHitTime: number;
  fuseTimer: number; // For bomb bird after impact
  trail: Vec2[];
  trailAccum: number;
  squashX: number;
  squashY: number;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  targetX: number;
  targetY: number;
  targetZoom: number;
  shakeTrauma: number;
  shakeX: number;
  shakeY: number;
  introPanTimer: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onLevelComplete: (levelIndex: number, score: number, stars: number) => void;
}

const BIRD_RADIUS: Record<BirdKind, number> = {
  cardinal: 21,
  falcon: 20,
  bomb: 24,
  trio: 15,
};

const BIRD_DENSITY: Record<BirdKind, number> = {
  cardinal: 0.0052,
  falcon: 0.0044,
  bomb: 0.0068,
  trio: 0.0036,
};

export class SlingcrestEngine {
  public phase: GamePhase = 'title';
  public levelIndex = 0;
  public currentLevel: LevelDefinition = LEVELS[0];

  public physicsEngine: Matter.Engine;
  public blocks: BlockEntity[] = [];
  public pigs: PigEntity[] = [];
  public activeBirds: ActiveBirdEntity[] = [];
  public waitingBirds: BirdKind[] = [];
  public particles = new ParticlePool();

  // Slingshot & elastic band state
  public readyBirdKind: BirdKind | null = null;
  public isPulling = false;
  public pouchPos: Vec2 = { ...SLING_ANCHOR };
  public pouchSpringVel: Vec2 = { x: 0, y: 0 };
  public pullRatio = 0;
  public trajectoryPreview: Vec2[] = [];
  public lastLaunchTrail: Vec2[] = [];
  private grabOriginWorld: Vec2 | null = null;

  // Hand gesture state
  public gesture: HandGestureFrame = { ...EMPTY_GESTURE_FRAME };
  public handWorldPos: Vec2 = { x: SLING_ANCHOR.x, y: SLING_ANCHOR.y };
  public viewportW = 1440;
  public viewportH = 900;

  // Scoring & pacing
  public score = 0;
  public bestScores: Record<number, number> = {};
  public starsEarned = 0;
  public birdBonus = 0;
  public time = 0;
  private hitstopTimer = 0;
  private settleGraceTimer = 0.8;
  private roundEndDelay = 0;
  private reloadTimer = 0;
  private nextEntityId = 1;
  private accumulator = 0;
  private lastHudHash = '';

  // Camera
  public camera: CameraState = {
    x: 920,
    y: 520,
    zoom: 0.9,
    targetX: 920,
    targetY: 520,
    targetZoom: 0.9,
    shakeTrauma: 0,
    shakeX: 0,
    shakeY: 0,
    introPanTimer: 0,
  };

  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks, initialBestScores: Record<number, number> = {}) {
    this.callbacks = callbacks;
    this.bestScores = { ...initialBestScores };
    this.physicsEngine = this.createPhysicsWorld();
    this.loadLevel(0, 'title');
  }

  private createPhysicsWorld(): Matter.Engine {
    const engine = Matter.Engine.create({
      positionIterations: 8,
      velocityIterations: 6,
      constraintIterations: 3,
    });
    engine.gravity.x = 0;
    engine.gravity.y = 1.0;
    engine.gravity.scale = 0.001;

    Matter.Events.on(engine, 'collisionStart', (event) => {
      this.handleCollisions(event.pairs);
    });

    return engine;
  }

  public setViewportSize(width: number, height: number): void {
    this.viewportW = Math.max(320, width);
    this.viewportH = Math.max(240, height);
  }

  public setBestScores(scores: Record<number, number>): void {
    this.bestScores = { ...scores };
    this.emitHud(true);
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public setPhase(next: GamePhase): void {
    this.phase = next;
    if (typeof document !== 'undefined') {
      document.body.dataset.state =
        next === 'victory' || next === 'gameover' ? 'gameover' : next;
    }
    if (next === 'playing') {
      this.isPulling = false;
      this.grabOriginWorld = null;
      this.pouchPos = { ...SLING_ANCHOR };
      this.pullRatio = 0;
      this.trajectoryPreview = [];
    }
    this.emitHud(true);
  }

  public startGame(levelIdx?: number): void {
    soundEngine.unlock();
    const target = levelIdx !== undefined ? clamp(levelIdx, 0, LEVELS.length - 1) : this.levelIndex;
    this.loadLevel(target, 'playing');
  }

  public restartLevel(): void {
    soundEngine.unlock();
    this.loadLevel(this.levelIndex, 'playing');
  }

  public nextLevel(): void {
    soundEngine.unlock();
    const nextIdx = (this.levelIndex + 1) % LEVELS.length;
    this.loadLevel(nextIdx, 'playing');
  }

  public returnToTitle(): void {
    this.loadLevel(this.levelIndex, 'title');
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.setPhase('paused');
    } else if (this.phase === 'paused') {
      this.setPhase('playing');
    }
  }

  public loadLevel(index: number, targetPhase: GamePhase): void {
    this.levelIndex = clamp(index, 0, LEVELS.length - 1);
    this.currentLevel = LEVELS[this.levelIndex];

    // Reset physics world cleanly
    Matter.World.clear(this.physicsEngine.world, false);
    Matter.Engine.clear(this.physicsEngine);
    this.blocks = [];
    this.pigs = [];
    this.activeBirds = [];
    this.particles.clear();
    this.lastLaunchTrail = [];
    this.trajectoryPreview = [];

    // Static ground & side boundaries
    const ground = Matter.Bodies.rectangle(WORLD_WIDTH * 0.5, GROUND_Y + 90, WORLD_WIDTH + 600, 180, {
      isStatic: true,
      friction: 0.85,
      restitution: 0.12,
      label: 'ground',
    });
    const rightWall = Matter.Bodies.rectangle(WORLD_WIDTH + 160, WORLD_HEIGHT * 0.5, 120, WORLD_HEIGHT * 2, {
      isStatic: true,
      label: 'wall',
    });
    const leftWall = Matter.Bodies.rectangle(-160, WORLD_HEIGHT * 0.5, 120, WORLD_HEIGHT * 2, {
      isStatic: true,
      label: 'wall',
    });
    Matter.World.add(this.physicsEngine.world, [ground, rightWall, leftWall]);

    // Build fortress blocks
    const originX = this.currentLevel.fortOriginX;
    for (const spec of this.currentLevel.blocks) {
      const stats = MATERIAL_STATS[spec.material];
      const bx = originX + spec.x;
      const by = GROUND_Y - spec.y;
      const body =
        spec.shape === 'circle'
          ? Matter.Bodies.circle(bx, by, spec.w * 0.5, {
              density: stats.density,
              friction: stats.friction,
              restitution: stats.restitution,
              frictionAir: 0.008,
              label: `block:${this.nextEntityId}`,
            })
          : Matter.Bodies.rectangle(bx, by, spec.w, spec.h, {
              density: stats.density,
              friction: stats.friction,
              restitution: stats.restitution,
              frictionAir: 0.01,
              angle: spec.angle ?? 0,
              chamfer: { radius: 2 },
              label: `block:${this.nextEntityId}`,
            });

      const entity: BlockEntity = {
        id: this.nextEntityId++,
        body,
        material: spec.material,
        w: spec.w,
        h: spec.h,
        shape: spec.shape ?? 'rect',
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        hitFlash: 0,
        seed: (this.nextEntityId * 137.5) % 100,
      };
      this.blocks.push(entity);
      Matter.World.add(this.physicsEngine.world, body);
    }

    // Spawn defender pigs
    for (const spec of this.currentLevel.pigs) {
      const stats = PIG_STATS[spec.kind];
      const px = originX + spec.x;
      const py = GROUND_Y - spec.y;
      const body = Matter.Bodies.circle(px, py, stats.radius, {
        density: stats.density,
        friction: 0.6,
        restitution: 0.25,
        frictionAir: 0.012,
        label: `pig:${this.nextEntityId}`,
      });
      const pig: PigEntity = {
        id: this.nextEntityId++,
        body,
        kind: spec.kind,
        radius: stats.radius,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        hitFlash: 0,
        blinkTimer: 1.5 + Math.random() * 3,
        scared: 0,
        dyingTimer: 0,
      };
      this.pigs.push(pig);
      Matter.World.add(this.physicsEngine.world, body);
    }

    // Queue birds
    this.waitingBirds = [...this.currentLevel.birds];
    this.readyBirdKind = this.waitingBirds.shift() ?? null;
    this.isPulling = false;
    this.grabOriginWorld = null;
    this.pouchPos = { ...SLING_ANCHOR };
    this.pouchSpringVel = { x: 0, y: 0 };
    this.pullRatio = 0;

    this.score = 0;
    this.starsEarned = 0;
    this.birdBonus = 0;
    this.hitstopTimer = 0;
    this.settleGraceTimer = 0.85;
    this.roundEndDelay = 0;
    this.reloadTimer = 0;

    // Frame camera nicely for overview or title tour
    const baseZoom = this.computeBaseFitZoom();
    this.camera.zoom = baseZoom;
    this.camera.targetZoom = baseZoom;
    if (targetPhase === 'playing') {
      // Brief scenic glance at the fort, then glide to the slingshot
      this.camera.x = originX - 180;
      this.camera.y = 510;
      this.camera.targetX = this.computeAimCameraX();
      this.camera.targetY = 515;
      this.camera.introPanTimer = 0.85;
    } else {
      this.camera.x = 960;
      this.camera.y = 500;
      this.camera.introPanTimer = 0;
    }

    this.setPhase(targetPhase);
  }

  public computeBaseFitZoom(): number {
    // Show both slingshot (x=340) and fort (x=1450) nicely on 1440px desktop
    const desiredSpanX = 1660;
    const zoomX = this.viewportW / desiredSpanX;
    const zoomY = this.viewportH / 840;
    return clamp(Math.min(zoomX, zoomY), 0.56, 1.08);
  }

  private computeAimCameraX(): number {
    const visibleWidth = this.viewportW / this.computeBaseFitZoom();
    const minX = visibleWidth * 0.5 + 20;
    const ideal = Math.max(minX, 940);
    return clamp(ideal, minX, WORLD_WIDTH - visibleWidth * 0.5);
  }

  public screenToWorld(screenX: number, screenY: number): Vec2 {
    const wx = (screenX - this.viewportW * 0.5) / this.camera.zoom + this.camera.x;
    const wy = (screenY - this.viewportH * 0.5) / this.camera.zoom + this.camera.y;
    return { x: wx, y: wy };
  }

  public worldToScreen(worldX: number, worldY: number): Vec2 {
    return {
      x: (worldX - this.camera.x) * this.camera.zoom + this.viewportW * 0.5,
      y: (worldY - this.camera.y) * this.camera.zoom + this.viewportH * 0.5,
    };
  }

  /**
   * Feeds a live hand-gesture frame (from MediaPipe webcam OR fallback/test driver).
   */
  public applyGestureFrame(frame: HandGestureFrame): void {
    this.gesture = frame;

    if (frame.detected) {
      const screenX = frame.normX * this.viewportW;
      const screenY = frame.normY * this.viewportH;
      this.handWorldPos = this.screenToWorld(screenX, screenY);
    }

    if (this.phase !== 'playing') return;

    // Skip intro pan immediately when user engages their hand
    if (frame.justPinched && this.camera.introPanTimer > 0) {
      this.camera.introPanTimer = 0;
    }

    // Case 1: Bird is in flight -> fresh pinch triggers special ability!
    const primaryFlightBird = this.activeBirds.find((b) => b.launched && !b.hasCollided && !b.abilityUsed);
    if (primaryFlightBird && frame.justPinched) {
      this.triggerBirdSpecial(primaryFlightBird);
      return;
    }

    // Case 2: Bird is loaded in slingshot pouch -> pinch to grab & pull!
    if (this.readyBirdKind && this.activeBirds.length === 0) {
      if (frame.justPinched && frame.detected) {
        // Ergonomic grab: allow pinching anywhere near slingshot or left 62% of screen
        const nearSling = distance2D(this.handWorldPos, SLING_ANCHOR) < 340 || frame.normX < 0.62;
        if (nearSling) {
          soundEngine.unlock();
          this.isPulling = true;
          this.grabOriginWorld = { ...this.handWorldPos };
          soundEngine.playStretchCreak(0.15);
          this.emitHud(true);
        }
      }

      if (this.isPulling && frame.isPinching && frame.detected) {
        // Ergonomic hybrid pull: direct pull near anchor or smooth relative drag from pinch point
        let targetWorld: Vec2;
        if (this.grabOriginWorld) {
          const relDx = (this.handWorldPos.x - this.grabOriginWorld.x) * 1.35;
          const relDy = (this.handWorldPos.y - this.grabOriginWorld.y) * 1.35;
          const directDist = distance2D(this.grabOriginWorld, SLING_ANCHOR);
          if (directDist < 95) {
            targetWorld = {
              x: SLING_ANCHOR.x + (this.handWorldPos.x - SLING_ANCHOR.x) * 1.25,
              y: SLING_ANCHOR.y + (this.handWorldPos.y - SLING_ANCHOR.y) * 1.25,
            };
          } else {
            targetWorld = {
              x: SLING_ANCHOR.x + relDx,
              y: SLING_ANCHOR.y + relDy,
            };
          }
        } else {
          targetWorld = this.handWorldPos;
        }

        const prevRatio = this.pullRatio;
        const clamped = clampSlingshotPull(SLING_ANCHOR, targetWorld, MAX_PULL_DISTANCE, GROUND_Y);
        this.pouchPos = clamped.pouch;
        this.pullRatio = clamped.pullRatio;

        if (Math.abs(this.pullRatio - prevRatio) > 0.055 && this.pullRatio > 0.15) {
          soundEngine.playStretchCreak(this.pullRatio);
        }

        if (clamped.stretch >= MIN_LAUNCH_DISTANCE) {
          const vel = computeLaunchVelocity(SLING_ANCHOR, this.pouchPos, LAUNCH_SPEED_SCALE);
          this.trajectoryPreview = predictTrajectoryPoints(this.pouchPos, vel, {
            steps: 78,
            sampleEvery: 4,
            gravityPerStep: 0.278,
            frictionAir: 0.0035,
            groundY: GROUND_Y,
          });
        } else {
          this.trajectoryPreview = [];
        }
      }

      if (this.isPulling && (!frame.isPinching || frame.justReleased || !frame.detected)) {
        this.releaseSlingshot();
      }
    }
  }

  /**
   * Programmatic helper for direct pull-and-fire verification (testing/automation).
   */
  public simulatePullAndFire(pullDx: number, pullDy: number): void {
    if (this.phase !== 'playing' || !this.readyBirdKind) return;
    this.isPulling = true;
    const clamped = clampSlingshotPull(
      SLING_ANCHOR,
      { x: SLING_ANCHOR.x + pullDx, y: SLING_ANCHOR.y + pullDy },
      MAX_PULL_DISTANCE,
      GROUND_Y,
    );
    this.pouchPos = clamped.pouch;
    this.pullRatio = clamped.pullRatio;
    this.releaseSlingshot();
  }

  private releaseSlingshot(): void {
    const stretch = distance2D(SLING_ANCHOR, this.pouchPos);
    this.isPulling = false;
    this.grabOriginWorld = null;
    this.trajectoryPreview = [];

    if (!this.readyBirdKind || stretch < MIN_LAUNCH_DISTANCE) {
      // Too small a tug -> gently snap back without wasting bird
      this.pouchSpringVel.x = (SLING_ANCHOR.x - this.pouchPos.x) * 14;
      this.pouchSpringVel.y = (SLING_ANCHOR.y - this.pouchPos.y) * 14;
      this.pullRatio = 0;
      this.emitHud(true);
      return;
    }

    const kind = this.readyBirdKind;
    this.readyBirdKind = null;
    const vel = computeLaunchVelocity(SLING_ANCHOR, this.pouchPos, LAUNCH_SPEED_SCALE);

    const radius = BIRD_RADIUS[kind];
    const body = Matter.Bodies.circle(this.pouchPos.x, this.pouchPos.y, radius, {
      density: BIRD_DENSITY[kind],
      friction: 0.55,
      restitution: 0.34,
      frictionAir: 0.0035,
      label: `bird:${this.nextEntityId}`,
    });
    Matter.Body.setVelocity(body, vel);
    Matter.Body.setAngularVelocity(body, (vel.x > 0 ? 1 : -1) * 0.06);

    const birdEntity: ActiveBirdEntity = {
      id: this.nextEntityId++,
      body,
      kind,
      radius,
      launched: true,
      abilityUsed: false,
      hasCollided: false,
      flightTime: 0,
      postHitTime: 0,
      fuseTimer: 0,
      trail: [{ x: this.pouchPos.x, y: this.pouchPos.y }],
      trailAccum: 0,
      squashX: 1.24,
      squashY: 0.8,
    };

    this.activeBirds.push(birdEntity);
    Matter.World.add(this.physicsEngine.world, body);
    this.lastLaunchTrail = [];

    // Elastic band forward whip recoil
    this.pouchSpringVel.x = (SLING_ANCHOR.x - this.pouchPos.x) * 24;
    this.pouchSpringVel.y = (SLING_ANCHOR.y - this.pouchPos.y) * 24;
    this.pullRatio = 0;

    soundEngine.playLaunch(clamp(stretch / MAX_PULL_DISTANCE, 0.2, 1), kind);
    this.particles.spawnFeathers(this.pouchPos.x, this.pouchPos.y, this.getBirdPrimaryColor(kind), 6);
    this.emitHud(true);
  }

  private getBirdPrimaryColor(kind: BirdKind): string {
    switch (kind) {
      case 'falcon':
        return '#f2b129';
      case 'bomb':
        return '#2b2d34';
      case 'trio':
        return '#3687e8';
      default:
        return '#d93824';
    }
  }

  public triggerBirdSpecial(bird: ActiveBirdEntity): void {
    if (bird.abilityUsed) return;
    bird.abilityUsed = true;

    const pos = bird.body.position;
    const vel = bird.body.velocity;

    if (bird.kind === 'falcon') {
      // Supersonic turbo dash along current flight angle!
      const speed = Math.max(10, Math.hypot(vel.x, vel.y));
      const nx = vel.x / speed;
      const ny = vel.y / speed;
      Matter.Body.setVelocity(bird.body, {
        x: nx * 31,
        y: ny * 31 + 1.5,
      });
      bird.squashX = 1.45;
      bird.squashY = 0.65;
      this.camera.shakeTrauma = Math.min(1, this.camera.shakeTrauma + 0.25);
      this.particles.spawnFeathers(pos.x, pos.y, '#f5c03b', 14);
      soundEngine.playSpecial('falcon');
    } else if (bird.kind === 'bomb') {
      this.detonateExplosion(pos.x, pos.y, 205, 0.24, 95);
      this.removeBirdBody(bird);
    } else if (bird.kind === 'trio') {
      // Split into 3 fanning bluebirds
      const baseAngle = Math.atan2(vel.y, vel.x);
      const speed = Math.max(14, Math.hypot(vel.x, vel.y) * 1.12);
      const offsets = [-0.24, 0.24];
      for (const dAng of offsets) {
        const ang = baseAngle + dAng;
        const cloneBody = Matter.Bodies.circle(pos.x, pos.y + Math.sign(dAng) * 16, BIRD_RADIUS.trio, {
          density: BIRD_DENSITY.trio,
          friction: 0.5,
          restitution: 0.36,
          frictionAir: 0.0035,
          label: `bird:${this.nextEntityId}`,
        });
        Matter.Body.setVelocity(cloneBody, {
          x: Math.cos(ang) * speed,
          y: Math.sin(ang) * speed,
        });
        const clone: ActiveBirdEntity = {
          id: this.nextEntityId++,
          body: cloneBody,
          kind: 'trio',
          radius: BIRD_RADIUS.trio,
          launched: true,
          abilityUsed: true,
          hasCollided: false,
          flightTime: bird.flightTime,
          postHitTime: 0,
          fuseTimer: 0,
          trail: [{ x: pos.x, y: pos.y }],
          trailAccum: 0,
          squashX: 1.2,
          squashY: 0.85,
        };
        this.activeBirds.push(clone);
        Matter.World.add(this.physicsEngine.world, cloneBody);
      }
      this.particles.spawnFeathers(pos.x, pos.y, '#4da3ff', 14);
      soundEngine.playSpecial('trio');
    } else if (bird.kind === 'cardinal') {
      // Battle-cry kinetic surge forward
      Matter.Body.setVelocity(bird.body, { x: vel.x * 1.18 + 2.5, y: vel.y * 0.9 });
      this.particles.spawnFeathers(pos.x, pos.y, '#e3422b', 9);
      soundEngine.playLaunch(0.5, 'cardinal');
    }
    this.emitHud(true);
  }

  private removeBirdBody(bird: ActiveBirdEntity): void {
    Matter.World.remove(this.physicsEngine.world, bird.body);
    this.activeBirds = this.activeBirds.filter((b) => b.id !== bird.id);
  }

  private detonateExplosion(cx: number, cy: number, radius: number, forceMag: number, maxDmg: number): void {
    soundEngine.playExplosion();
    this.particles.spawnExplosion(cx, cy, radius);
    this.camera.shakeTrauma = Math.min(1, this.camera.shakeTrauma + 0.82);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.05);

    const blocksSnapshot = [...this.blocks];
    for (const block of blocksSnapshot) {
      const dx = block.body.position.x - cx;
      const dy = block.body.position.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < radius && dist > 0.01) {
        const falloff = 1 - dist / radius;
        const push = forceMag * falloff * block.body.mass * 0.14;
        Matter.Body.applyForce(block.body, block.body.position, {
          x: (dx / dist) * push,
          y: (dy / dist) * push - push * 0.35,
        });
        this.damageBlock(block, maxDmg * falloff * 1.15);
      }
    }

    const pigsSnapshot = [...this.pigs];
    for (const pig of pigsSnapshot) {
      if (pig.dyingTimer > 0) continue;
      const dx = pig.body.position.x - cx;
      const dy = pig.body.position.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < radius && dist > 0.01) {
        const falloff = 1 - dist / radius;
        const push = forceMag * falloff * 0.06;
        Matter.Body.applyForce(pig.body, pig.body.position, {
          x: (dx / dist) * push,
          y: (dy / dist) * push - push * 0.3,
        });
        this.damagePig(pig, maxDmg * falloff * 1.25);
      }
    }
  }

  private handleCollisions(pairs: Matter.Pair[]): void {
    if (this.settleGraceTimer > 0 || this.phase !== 'playing') return;

    for (const pair of pairs) {
      const { bodyA, bodyB } = pair;
      const rvx = bodyA.velocity.x - bodyB.velocity.x;
      const rvy = bodyA.velocity.y - bodyB.velocity.y;
      const impactSpeed = Math.hypot(rvx, rvy);
      if (impactSpeed < 2.2) continue;

      const birdA = this.findBirdByBody(bodyA);
      const birdB = this.findBirdByBody(bodyB);
      const blockA = this.findBlockByBody(bodyA);
      const blockB = this.findBlockByBody(bodyB);
      const pigA = this.findPigByBody(bodyA);
      const pigB = this.findPigByBody(bodyB);

      if (birdA) this.onBirdHit(birdA, impactSpeed);
      if (birdB) this.onBirdHit(birdB, impactSpeed);

      // Material bonuses: Trio shatters glass, Falcon cleaves wood, Bomb crushes stone
      if (blockA) {
        let bonus = 1.0;
        if (birdB?.kind === 'trio' && blockA.material === 'glass') bonus = 2.6;
        if (birdB?.kind === 'falcon' && blockA.material === 'wood') bonus = 2.2;
        if (birdB?.kind === 'bomb' && blockA.material === 'stone') bonus = 1.9;
        const massFactor = bodyB.isStatic ? 1.0 : Math.sqrt(bodyB.mass / Math.max(0.5, bodyA.mass));
        const dmg = computeImpactDamage(impactSpeed, massFactor, MATERIAL_STATS[blockA.material].damageMultiplier * bonus);
        if (dmg > 0) this.damageBlock(blockA, dmg, impactSpeed);
      }

      if (blockB) {
        let bonus = 1.0;
        if (birdA?.kind === 'trio' && blockB.material === 'glass') bonus = 2.6;
        if (birdA?.kind === 'falcon' && blockB.material === 'wood') bonus = 2.2;
        if (birdA?.kind === 'bomb' && blockB.material === 'stone') bonus = 1.9;
        const massFactor = bodyA.isStatic ? 1.0 : Math.sqrt(bodyA.mass / Math.max(0.5, bodyB.mass));
        const dmg = computeImpactDamage(impactSpeed, massFactor, MATERIAL_STATS[blockB.material].damageMultiplier * bonus);
        if (dmg > 0) this.damageBlock(blockB, dmg, impactSpeed);
      }

      if (pigA && pigA.dyingTimer === 0) {
        const massFactor = bodyB.isStatic ? 1.15 : Math.sqrt(bodyB.mass / Math.max(0.5, bodyA.mass)) * 1.2;
        const dmg = computeImpactDamage(impactSpeed, massFactor, 1.25);
        if (dmg > 0) this.damagePig(pigA, dmg);
      }

      if (pigB && pigB.dyingTimer === 0) {
        const massFactor = bodyA.isStatic ? 1.15 : Math.sqrt(bodyA.mass / Math.max(0.5, bodyB.mass)) * 1.2;
        const dmg = computeImpactDamage(impactSpeed, massFactor, 1.25);
        if (dmg > 0) this.damagePig(pigB, dmg);
      }
    }
  }

  private onBirdHit(bird: ActiveBirdEntity, impactSpeed: number): void {
    if (!bird.hasCollided && impactSpeed > 3.2) {
      bird.hasCollided = true;
      bird.squashX = 0.78;
      bird.squashY = 1.24;
      this.particles.spawnFeathers(
        bird.body.position.x,
        bird.body.position.y,
        this.getBirdPrimaryColor(bird.kind),
        Math.min(12, Math.round(impactSpeed * 0.7)),
      );
      if (impactSpeed > 9) {
        this.camera.shakeTrauma = Math.min(1, this.camera.shakeTrauma + 0.28);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.032);
      }
      if (bird.kind === 'bomb' && !bird.abilityUsed && bird.fuseTimer === 0) {
        bird.fuseTimer = 1.15;
      }
    }
  }

  private damageBlock(block: BlockEntity, amount: number, impactSpeed: number = 6): void {
    if (!this.blocks.includes(block)) return;
    block.hp -= amount;
    block.hitFlash = 0.08;

    const pos = block.body.position;
    if (block.hp <= 0) {
      this.blocks = this.blocks.filter((b) => b.id !== block.id);
      Matter.World.remove(this.physicsEngine.world, block.body);

      const pts = MATERIAL_STATS[block.material].scoreValue;
      this.score += pts;
      this.particles.spawnPopup(pos.x, pos.y - 12, `+${pts}`, '#fff3c4', 0.9);

      if (block.material === 'tnt') {
        this.detonateExplosion(pos.x, pos.y, 220, 0.26, 105);
      } else {
        const debrisKind =
          block.material === 'glass' ? 'glass' : block.material === 'wood' ? 'wood' : 'stone';
        this.particles.spawnDebris(pos.x, pos.y, debrisKind, 14, 1.15);
        soundEngine.playMaterialHit(block.material, impactSpeed, true);
        if (block.material === 'stone') {
          this.camera.shakeTrauma = Math.min(1, this.camera.shakeTrauma + 0.22);
        }
      }
    } else if (amount > 6) {
      soundEngine.playMaterialHit(block.material, impactSpeed, false);
      const debrisKind =
        block.material === 'glass' ? 'glass' : block.material === 'wood' ? 'wood' : 'stone';
      this.particles.spawnDebris(pos.x, pos.y, debrisKind, 4, 0.65);
    }
  }

  private damagePig(pig: PigEntity, amount: number): void {
    if (pig.dyingTimer > 0) return;
    pig.hp -= amount;
    pig.hitFlash = 0.1;
    pig.scared = 1.2;

    if (pig.hp <= 0) {
      pig.dyingTimer = 0.28;
      this.camera.shakeTrauma = Math.min(1, this.camera.shakeTrauma + 0.28);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.035);
      soundEngine.playPigDefeat();
    }
  }

  private findBirdByBody(body: Matter.Body): ActiveBirdEntity | undefined {
    return this.activeBirds.find((b) => b.body === body);
  }

  private findBlockByBody(body: Matter.Body): BlockEntity | undefined {
    return this.blocks.find((b) => b.body === body);
  }

  private findPigByBody(body: Matter.Body): PigEntity | undefined {
    return this.pigs.find((p) => p.body === body);
  }

  public step(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    this.time += dt;

    // Update camera shake decay & hitstop in real dt
    if (this.camera.shakeTrauma > 0) {
      this.camera.shakeTrauma = Math.max(0, this.camera.shakeTrauma - dt * 1.9);
      const shake = this.camera.shakeTrauma * this.camera.shakeTrauma;
      this.camera.shakeX = (Math.random() * 2 - 1) * 18 * shake;
      this.camera.shakeY = (Math.random() * 2 - 1) * 15 * shake;
    } else {
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
    }

    // Smooth title screen scenic parallax pan
    if (this.phase === 'title') {
      const baseZoom = this.computeBaseFitZoom();
      this.camera.zoom = lerp(this.camera.zoom, baseZoom * 1.03, dt * 2.5);
      this.camera.x = 960 + Math.sin(this.time * 0.28) * 185;
      this.camera.y = 505 + Math.cos(this.time * 0.22) * 14;
      this.updatePigsCosmetics(dt);
      return;
    }

    if (this.phase === 'paused') {
      return;
    }

    // Update particles even during hitstop / end screens
    this.particles.update(dt, GROUND_Y);

    // Hitstop pauses physics simulation briefly on heavy hits
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.settleGraceTimer > 0) {
      this.settleGraceTimer = Math.max(0, this.settleGraceTimer - dt);
    }

    // Fixed-step Matter.js integration
    const fixedStep = 1 / 60;
    this.accumulator = Math.min(this.accumulator + dt, fixedStep * 4);
    while (this.accumulator >= fixedStep) {
      Matter.Engine.update(this.physicsEngine, fixedStep * 1000);
      this.accumulator -= fixedStep;
    }

    // Elastic band damped spring recoil when not pulling
    if (!this.isPulling) {
      const k = 220;
      const damp = 14;
      const ax = (SLING_ANCHOR.x - this.pouchPos.x) * k - this.pouchSpringVel.x * damp;
      const ay = (SLING_ANCHOR.y - this.pouchPos.y) * k - this.pouchSpringVel.y * damp;
      this.pouchSpringVel.x += ax * dt;
      this.pouchSpringVel.y += ay * dt;
      this.pouchPos.x += this.pouchSpringVel.x * dt;
      this.pouchPos.y += this.pouchSpringVel.y * dt;
    }

    // Update hit flashes on blocks
    for (const b of this.blocks) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    }

    // Update pigs (KO pop transition + scared look + out-of-bounds cleanup)
    this.updatePigsCosmetics(dt);
    const finishedPigs: PigEntity[] = [];
    for (const pig of this.pigs) {
      if (pig.dyingTimer > 0) {
        pig.dyingTimer -= dt;
        if (pig.dyingTimer <= 0) {
          finishedPigs.push(pig);
        }
      } else if (pig.body.position.x > WORLD_WIDTH + 60 || pig.body.position.y > GROUND_Y + 80) {
        pig.dyingTimer = 0.05;
      }
    }
    for (const deadPig of finishedPigs) {
      const pos = deadPig.body.position;
      const pts = PIG_STATS[deadPig.kind].scoreValue;
      this.score += pts;
      this.particles.spawnPigPop(pos.x, pos.y);
      this.particles.spawnPopup(pos.x, pos.y - 18, `+${pts}`, '#a8ff78', 1.25);
      Matter.World.remove(this.physicsEngine.world, deadPig.body);
      this.pigs = this.pigs.filter((p) => p.id !== deadPig.id);
    }

    // Update active birds in flight
    const birdsToExplode: ActiveBirdEntity[] = [];
    for (const bird of this.activeBirds) {
      bird.flightTime += dt;
      if (bird.hasCollided) bird.postHitTime += dt;
      bird.squashX = lerp(bird.squashX, 1, dt * 10);
      bird.squashY = lerp(bird.squashY, 1, dt * 10);

      // Record dotted flight trail before impact
      if (!bird.hasCollided && bird.trail.length < 48) {
        bird.trailAccum += dt;
        if (bird.trailAccum >= 0.045) {
          bird.trailAccum = 0;
          bird.trail.push({ x: bird.body.position.x, y: bird.body.position.y });
        }
      }

      // Bomb bird fuse countdown
      if (bird.fuseTimer > 0) {
        bird.fuseTimer -= dt;
        if (bird.fuseTimer <= 0) {
          birdsToExplode.push(bird);
        }
      }
    }
    for (const b of birdsToExplode) {
      b.abilityUsed = true;
      this.detonateExplosion(b.body.position.x, b.body.position.y, 205, 0.24, 95);
      this.removeBirdBody(b);
    }

    // Check round progression / bird reload
    if (this.phase === 'playing') {
      this.updateRoundFlow(dt);
    }

    // Update smooth gameplay camera
    this.updateCamera(dt);
    this.emitHud(false);
  }

  private updatePigsCosmetics(dt: number): void {
    const threatBird = this.activeBirds[0];
    for (const pig of this.pigs) {
      if (pig.hitFlash > 0) pig.hitFlash = Math.max(0, pig.hitFlash - dt);
      pig.blinkTimer -= dt;
      if (pig.blinkTimer < -0.14) {
        pig.blinkTimer = 2.0 + Math.random() * 3.5;
      }
      if (threatBird && distance2D(threatBird.body.position, pig.body.position) < 280) {
        pig.scared = 0.7;
      } else if (pig.scared > 0) {
        pig.scared = Math.max(0, pig.scared - dt);
      }
    }
  }

  private updateRoundFlow(dt: number): void {
    // Victory check: all pigs eliminated!
    if (this.pigs.length === 0) {
      this.roundEndDelay += dt;
      if (this.roundEndDelay >= 1.15) {
        const unusedCount = this.waitingBirds.length + (this.readyBirdKind ? 1 : 0);
        const summary = computeVictorySummary(
          this.score,
          unusedCount,
          this.currentLevel.starThresholds,
        );
        this.birdBonus = summary.birdBonus;
        this.score = summary.finalScore;
        this.starsEarned = summary.stars;

        if (unusedCount > 0) {
          this.particles.spawnPopup(
            SLING_ANCHOR.x,
            SLING_ANCHOR.y - 60,
            `+${summary.birdBonus.toLocaleString()} Bird Bonus!`,
            '#ffe066',
            1.35,
          );
        }

        const prevBest = this.bestScores[this.currentLevel.id] ?? 0;
        if (this.score > prevBest) {
          this.bestScores[this.currentLevel.id] = this.score;
        }
        soundEngine.playVictory();
        this.setPhase('victory');
        this.callbacks.onLevelComplete(this.levelIndex, this.score, this.starsEarned);
      }
      return;
    }

    // Check if active birds have settled or left bounds
    if (this.activeBirds.length > 0) {
      let allDone = true;
      for (const b of this.activeBirds) {
        const speed = Math.hypot(b.body.velocity.x, b.body.velocity.y);
        const outOfBounds =
          b.body.position.x > WORLD_WIDTH + 90 ||
          b.body.position.x < -90 ||
          b.body.position.y > GROUND_Y + 90;
        const settled = (b.hasCollided && speed < 0.75 && b.postHitTime > 1.35) || b.postHitTime > 4.2 || b.flightTime > 7.2;
        if (!outOfBounds && !settled && b.fuseTimer <= 0) {
          allDone = false;
          break;
        }
      }

      if (allDone) {
        this.reloadTimer += dt;
        if (this.reloadTimer >= 0.6) {
          this.reloadTimer = 0;
          // Archive flight trail of primary bird for reference on next shot
          if (this.activeBirds[0]?.trail.length > 2) {
            this.lastLaunchTrail = [...this.activeBirds[0].trail];
          }
          for (const b of this.activeBirds) {
            this.particles.spawnFeathers(
              b.body.position.x,
              b.body.position.y,
              this.getBirdPrimaryColor(b.kind),
              8,
            );
            Matter.World.remove(this.physicsEngine.world, b.body);
          }
          this.activeBirds = [];

          if (this.waitingBirds.length > 0) {
            this.readyBirdKind = this.waitingBirds.shift() ?? null;
            this.pouchPos = { ...SLING_ANCHOR };
            this.emitHud(true);
          }
        }
      } else {
        this.reloadTimer = 0;
      }
    } else if (!this.readyBirdKind && this.waitingBirds.length === 0) {
      // No birds left; wait briefly for any falling debris to settle before Game Over
      const anyMoving = this.blocks.some(
        (b) => Math.hypot(b.body.velocity.x, b.body.velocity.y) > 0.9,
      );
      if (!anyMoving) {
        this.roundEndDelay += dt;
        if (this.roundEndDelay >= 1.1) {
          soundEngine.playDefeat();
          this.setPhase('gameover');
        }
      } else {
        this.roundEndDelay = Math.max(0, this.roundEndDelay - dt * 0.5);
      }
    }
  }

  private updateCamera(dt: number): void {
    const baseZoom = this.computeBaseFitZoom();
    const visibleW = this.viewportW / this.camera.zoom;
    const minCamX = visibleW * 0.5;
    const maxCamX = Math.max(minCamX, WORLD_WIDTH - visibleW * 0.5);

    if (this.camera.introPanTimer > 0) {
      this.camera.introPanTimer = Math.max(0, this.camera.introPanTimer - dt);
      this.camera.targetX = this.currentLevel.fortOriginX - 180;
      this.camera.targetY = 515;
      this.camera.targetZoom = baseZoom;
    } else if (this.activeBirds.length > 0) {
      // Track leading bird smoothly
      let lead = this.activeBirds[0];
      for (const b of this.activeBirds) {
        if (b.body.position.x > lead.body.position.x) lead = b;
      }
      const bx = lead.body.position.x;
      const by = lead.body.position.y;
      this.camera.targetX = clamp(bx + 140, minCamX, maxCamX);
      // Zoom out slightly on very high arcs so the bird never leaves frame
      const heightAbove = Math.max(0, 320 - by);
      this.camera.targetZoom = clamp(baseZoom - heightAbove * 0.00055, baseZoom * 0.78, baseZoom * 1.04);
      this.camera.targetY = clamp(515 - heightAbove * 0.25, 360, 535);
    } else {
      // Framing slingshot + fortress in one clear panorama
      this.camera.targetX = clamp(this.computeAimCameraX(), minCamX, maxCamX);
      this.camera.targetY = 515;
      this.camera.targetZoom = baseZoom;
    }

    const followSpeed = this.activeBirds.length > 0 ? 4.8 : 3.2;
    this.camera.x = lerp(this.camera.x, this.camera.targetX, Math.min(1, dt * followSpeed));
    this.camera.y = lerp(this.camera.y, this.camera.targetY, Math.min(1, dt * followSpeed));
    this.camera.zoom = lerp(this.camera.zoom, this.camera.targetZoom, Math.min(1, dt * 3.0));
  }

  private computeGestureHint(): string {
    if (this.phase !== 'playing') return '';
    const flightBird = this.activeBirds.find((b) => b.launched && !b.hasCollided && !b.abilityUsed);
    if (flightBird) {
      if (flightBird.kind === 'falcon') return 'Pinch mid-air for Falcon Turbo Dash!';
      if (flightBird.kind === 'bomb') return 'Pinch mid-air to Detonate!';
      if (flightBird.kind === 'trio') return 'Pinch mid-air to Split into 3!';
      return 'Pinch mid-air for Kinetic Surge!';
    }
    if (this.isPulling) {
      return this.pullRatio > 0.2
        ? 'Aim & open your fingers to Launch!'
        : 'Pull back further to build tension';
    }
    if (this.readyBirdKind) {
      return this.gesture.detected
        ? 'Pinch thumb & index finger to pull the slingshot'
        : 'Show your hand to the camera and pinch to pull';
    }
    return 'Watch the fortress crumble...';
  }

  private emitHud(force: boolean): void {
    const flightBird = this.activeBirds[0] ?? null;
    const hint = this.computeGestureHint();
    const hash = [
      this.phase,
      this.levelIndex,
      Math.round(this.score),
      this.waitingBirds.length,
      this.readyBirdKind ?? 'none',
      flightBird?.id ?? 0,
      flightBird?.abilityUsed ? 1 : 0,
      this.pigs.length,
      this.isPulling ? 1 : 0,
      Math.round(this.pullRatio * 20),
      this.gesture.detected ? 1 : 0,
      this.gesture.isPinching ? 1 : 0,
      hint,
    ].join('|');

    if (!force && hash === this.lastHudHash) return;
    this.lastHudHash = hash;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      levelIndex: this.levelIndex,
      levelName: this.currentLevel.name,
      score: Math.round(this.score),
      bestScore: Math.round(Math.max(this.score, this.bestScores[this.currentLevel.id] ?? 0)),
      birdsRemaining: [...this.waitingBirds],
      activeBirdKind: this.readyBirdKind ?? flightBird?.kind ?? null,
      activeBirdInFlight: Boolean(flightBird),
      activeBirdAbilityUsed: Boolean(flightBird?.abilityUsed),
      pigsRemaining: this.pigs.length,
      totalPigs: this.currentLevel.pigs.length,
      isPulling: this.isPulling,
      pullRatio: this.pullRatio,
      starsEarned: this.starsEarned,
      birdBonus: this.birdBonus,
      handDetected: this.gesture.detected,
      handPinching: this.gesture.isPinching,
      gestureHint: hint,
    });
  }
}
