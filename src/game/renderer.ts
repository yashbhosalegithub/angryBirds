import type { ActiveBirdEntity, BlockEntity, PigEntity, SlingcrestEngine } from './engine';
import { GROUND_Y, SLING_ANCHOR, WORLD_WIDTH, clamp } from './gestureMath';
import type { BirdKind, Vec2 } from './types';

const BACK_FORK_ANCHOR: Vec2 = { x: SLING_ANCHOR.x + 17, y: SLING_ANCHOR.y - 6 };
const FRONT_FORK_ANCHOR: Vec2 = { x: SLING_ANCHOR.x - 18, y: SLING_ANCHOR.y - 2 };

/**
 * Renders the full painterly sunlit valley, carved hardwood slingshot,
 * textured materials, expressive birds & pigs, particles, and diegetic hand reticle.
 */
export function renderGameScene(
  ctx: CanvasRenderingContext2D,
  engine: SlingcrestEngine,
  width: number,
  height: number,
): void {
  ctx.save();

  // 1. Golden-hour sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, '#4f91c9');
  skyGrad.addColorStop(0.45, '#8bc1df');
  skyGrad.addColorStop(0.78, '#e8dcc0');
  skyGrad.addColorStop(1, '#f4d39c');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle warm sun halo on upper-right horizon
  const sunX = width * 0.78 - (engine.camera.x - 900) * 0.04;
  const sunY = height * 0.2;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 210);
  sunGlow.addColorStop(0, 'rgba(255, 248, 214, 0.92)');
  sunGlow.addColorStop(0.28, 'rgba(255, 224, 152, 0.42)');
  sunGlow.addColorStop(1, 'rgba(255, 224, 152, 0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 210, 0, Math.PI * 2);
  ctx.fill();

  // 2. Parallax clouds & distant alpine ridges (screen-space parallax)
  drawParallaxBackdrop(ctx, engine, width, height);

  // 3. Enter world camera space
  ctx.save();
  ctx.translate(
    width * 0.5 + engine.camera.shakeX,
    height * 0.5 + engine.camera.shakeY,
  );
  ctx.scale(engine.camera.zoom, engine.camera.zoom);
  ctx.translate(-engine.camera.x, -engine.camera.y);

  // Ground soil strata, lush meadow turf & swaying grass
  drawGroundTerrain(ctx, engine.time);

  // Faint previous launch trail for aiming reference
  if (engine.lastLaunchTrail.length > 1) {
    drawTrailDots(ctx, engine.lastLaunchTrail, 'rgba(255, 250, 236, 0.34)', 3.2);
  }

  // Active ballistic trajectory preview while pinching & pulling
  if (engine.isPulling && engine.trajectoryPreview.length > 0) {
    drawTrajectoryPreview(ctx, engine.trajectoryPreview);
  }

  // Waiting bird queue perched near slingshot
  drawWaitingBirds(ctx, engine);

  // Slingshot BACK wooden fork & back rubber band (behind bird!)
  drawSlingshotBack(ctx, engine);

  // Ready bird sitting inside the slingshot leather pouch
  if (engine.readyBirdKind && engine.activeBirds.length === 0) {
    const pullAngle = engine.isPulling
      ? Math.atan2(SLING_ANCHOR.y - engine.pouchPos.y, SLING_ANCHOR.x - engine.pouchPos.x)
      : 0;
    const stretchScale = 1 + engine.pullRatio * 0.14;
    drawBirdSprite(
      ctx,
      engine.pouchPos.x,
      engine.pouchPos.y,
      getBirdRadius(engine.readyBirdKind),
      engine.readyBirdKind,
      pullAngle * 0.35,
      stretchScale,
      1 / Math.sqrt(stretchScale),
      engine.isPulling,
      0,
      engine.time,
    );
  }

  // Slingshot leather pouch, FRONT rubber band & FRONT wooden fork
  drawSlingshotFront(ctx, engine);

  // Ground contact shadows under blocks and pigs
  drawGroundContactShadows(ctx, engine);

  // Fortress structural blocks
  for (const block of engine.blocks) {
    drawBlock(ctx, block);
  }

  // Defender pigs
  for (const pig of engine.pigs) {
    drawPig(ctx, pig, engine);
  }

  // Active flying birds & live flight trails
  for (const bird of engine.activeBirds) {
    if (bird.trail.length > 1) {
      drawTrailDots(ctx, bird.trail, 'rgba(255, 252, 240, 0.72)', 4.5);
    }
    drawActiveBird(ctx, bird, engine.time);
  }

  // Pooled particles & floating score popups
  drawParticles(ctx, engine);

  // Diegetic in-world hand gesture reticle & pull tension cue
  if (engine.phase === 'playing' && engine.gesture.detected) {
    drawHandWorldReticle(ctx, engine);
  }

  ctx.restore();
  ctx.restore();
}

function getBirdRadius(kind: BirdKind): number {
  if (kind === 'bomb') return 24;
  if (kind === 'trio') return 15;
  if (kind === 'falcon') return 20;
  return 21;
}

function drawParallaxBackdrop(
  ctx: CanvasRenderingContext2D,
  engine: SlingcrestEngine,
  width: number,
  height: number,
): void {
  const camOffset = engine.camera.x - 900;
  const horizonY = height * 0.74;

  // Soft drifting volumetric clouds
  const cloudSeeds = [
    { x: 140, y: height * 0.17, s: 1.15, speed: 6 },
    { x: 540, y: height * 0.12, s: 0.9, speed: 4.5 },
    { x: 960, y: height * 0.21, s: 1.25, speed: 5.5 },
    { x: 1360, y: height * 0.14, s: 0.85, speed: 7 },
  ];
  for (const c of cloudSeeds) {
    const cx = ((c.x + engine.time * c.speed - camOffset * 0.08) % (width + 320)) - 160;
    drawCloud(ctx, cx, c.y, c.s);
  }

  // Far misty mountain silhouettes
  ctx.fillStyle = '#7ea3ba';
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = -40; x <= width + 100; x += 100) {
    const wx = x + camOffset * 0.12;
    const ridge =
      Math.sin(wx * 0.0032) * 62 +
      Math.sin(wx * 0.0078 + 1.2) * 34 +
      Math.cos(wx * 0.0018) * 28;
    ctx.lineTo(x, horizonY - 125 - ridge);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  // Midground warm olive/pine rolling hills
  ctx.fillStyle = '#5e8a52';
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = -40; x <= width + 100; x += 90) {
    const wx = x + camOffset * 0.24;
    const h = Math.sin(wx * 0.0045 + 0.5) * 40 + Math.cos(wx * 0.009) * 18;
    ctx.lineTo(x, horizonY - 40 - h);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  // Foreground gentle sunlit meadow ridge
  ctx.fillStyle = '#5c8c46';
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = -40; x <= width + 100; x += 80) {
    const wx = x + camOffset * 0.42;
    const h = Math.sin(wx * 0.006 + 2.1) * 24 + Math.cos(wx * 0.014) * 9;
    ctx.lineTo(x, horizonY + 18 - h);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(255, 250, 238, 0.78)';
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.arc(28, -8, 32, 0, Math.PI * 2);
  ctx.arc(62, -2, 24, 0, Math.PI * 2);
  ctx.arc(32, 10, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGroundTerrain(ctx: CanvasRenderingContext2D, time: number): void {
  const startX = -320;
  const endX = WORLD_WIDTH + 360;

  // Deep rich soil strata
  ctx.fillStyle = '#56361e';
  ctx.fillRect(startX, GROUND_Y, endX - startX, 340);
  ctx.fillStyle = '#402614';
  ctx.fillRect(startX, GROUND_Y + 92, endX - startX, 248);

  // Embedded soil stones / pebble texture (batched single path)
  ctx.fillStyle = 'rgba(32, 18, 9, 0.26)';
  ctx.beginPath();
  for (let x = 0; x < WORLD_WIDTH + 120; x += 110) {
    const py = GROUND_Y + 42 + ((x * 37) % 64);
    const rw = 12 + ((x * 13) % 14);
    const rh = 6 + ((x * 7) % 6);
    ctx.moveTo(x + rw, py);
    ctx.ellipse(x, py, rw, rh, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // Lush turf rim
  ctx.fillStyle = '#5d9630';
  ctx.fillRect(startX, GROUND_Y - 2, endX - startX, 24);
  ctx.fillStyle = '#457322';
  ctx.fillRect(startX, GROUND_Y + 14, endX - startX, 10);

  // Top sunlit grass highlight line
  ctx.fillStyle = '#a3d863';
  ctx.fillRect(startX, GROUND_Y - 3, endX - startX, 4);

  // Gently swaying grass tufts (batched single stroke call!)
  ctx.strokeStyle = '#73b03b';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let x = 40; x < WORLD_WIDTH + 80; x += 56) {
    const sway = Math.sin(time * 2.1 + x * 0.025) * 4;
    const h = 10 + ((x * 19) % 10);
    ctx.moveTo(x, GROUND_Y);
    ctx.quadraticCurveTo(x + sway * 0.5, GROUND_Y - h * 0.6, x + sway, GROUND_Y - h);
  }
  ctx.stroke();

  // Raised wooden turf mound under the slingshot
  ctx.fillStyle = '#5e9632';
  ctx.beginPath();
  ctx.ellipse(SLING_ANCHOR.x, GROUND_Y + 3, 92, 16, 0, Math.PI, Math.PI * 2);
  ctx.fill();
}

function drawWaitingBirds(ctx: CanvasRenderingContext2D, engine: SlingcrestEngine): void {
  const queue = engine.waitingBirds;
  for (let i = 0; i < queue.length; i++) {
    const kind = queue[i];
    const r = getBirdRadius(kind);
    const bx = SLING_ANCHOR.x - 82 - i * 48;
    const hop = Math.max(0, Math.sin(engine.time * 3.1 + i * 1.9)) * 7;
    const by = GROUND_Y - r - hop;

    // Ground shadow
    ctx.fillStyle = 'rgba(26, 36, 16, 0.28)';
    ctx.beginPath();
    ctx.ellipse(bx, GROUND_Y - 1, r * 0.85, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    drawBirdSprite(ctx, bx, by, r, kind, 0, 1, 1, false, 0, engine.time + i * 0.8);
  }
}

function drawSlingshotBack(ctx: CanvasRenderingContext2D, engine: SlingcrestEngine): void {
  const baseX = SLING_ANCHOR.x;
  const baseY = GROUND_Y;

  // Ground contact shadow
  ctx.fillStyle = 'rgba(22, 32, 12, 0.35)';
  ctx.beginPath();
  ctx.ellipse(baseX, baseY + 2, 42, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Carved hardwood base stem & right (back) fork
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer dark bark outline
  ctx.strokeStyle = '#331c0d';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(baseX, baseY + 2);
  ctx.lineTo(baseX, SLING_ANCHOR.y + 62);
  ctx.quadraticCurveTo(baseX + 16, SLING_ANCHOR.y + 32, BACK_FORK_ANCHOR.x, BACK_FORK_ANCHOR.y);
  ctx.stroke();

  // Warm walnut timber core
  ctx.strokeStyle = '#734525';
  ctx.lineWidth = 19;
  ctx.stroke();

  // Inner wood highlight
  ctx.strokeStyle = '#996037';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(baseX - 3, baseY - 10);
  ctx.lineTo(baseX - 3, SLING_ANCHOR.y + 62);
  ctx.quadraticCurveTo(baseX + 12, SLING_ANCHOR.y + 32, BACK_FORK_ANCHOR.x - 3, BACK_FORK_ANCHOR.y);
  ctx.stroke();

  // Back rubber strap (from back fork to pouch)
  drawElasticBand(ctx, BACK_FORK_ANCHOR, engine.pouchPos, engine.pullRatio, '#2b1912', '#5c311f');
  ctx.restore();
}

function drawSlingshotFront(ctx: CanvasRenderingContext2D, engine: SlingcrestEngine): void {
  const baseX = SLING_ANCHOR.x;

  // Leather cradle pouch wrapped behind the bird's back side
  const pullAngle = Math.atan2(SLING_ANCHOR.y - engine.pouchPos.y, SLING_ANCHOR.x - engine.pouchPos.x);
  ctx.save();
  ctx.translate(engine.pouchPos.x, engine.pouchPos.y);
  ctx.rotate(pullAngle);
  ctx.fillStyle = '#4a2916';
  ctx.strokeStyle = '#241208';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-24, -13, 18, 26, 7);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Front rubber strap (from front fork to pouch)
  drawElasticBand(ctx, FRONT_FORK_ANCHOR, engine.pouchPos, engine.pullRatio, '#382016', '#783f26');

  // Front (left) hardwood fork arm
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = '#331c0d';
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.moveTo(baseX, SLING_ANCHOR.y + 68);
  ctx.quadraticCurveTo(baseX - 18, SLING_ANCHOR.y + 34, FRONT_FORK_ANCHOR.x, FRONT_FORK_ANCHOR.y);
  ctx.stroke();

  ctx.strokeStyle = '#82502c';
  ctx.lineWidth = 17;
  ctx.stroke();

  ctx.strokeStyle = '#ab6e42';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(baseX - 4, SLING_ANCHOR.y + 62);
  ctx.quadraticCurveTo(baseX - 21, SLING_ANCHOR.y + 32, FRONT_FORK_ANCHOR.x - 3, FRONT_FORK_ANCHOR.y);
  ctx.stroke();

  // Brass leather lashing wraps near tips
  ctx.strokeStyle = '#2c180c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(FRONT_FORK_ANCHOR.x - 10, FRONT_FORK_ANCHOR.y + 4);
  ctx.lineTo(FRONT_FORK_ANCHOR.x + 10, FRONT_FORK_ANCHOR.y + 2);
  ctx.stroke();

  ctx.restore();
}

function drawElasticBand(
  ctx: CanvasRenderingContext2D,
  forkAnchor: Vec2,
  pouch: Vec2,
  pullRatio: number,
  outlineColor: string,
  fillColor: string,
): void {
  // Band visibly thins as rubber stretches taut!
  const thickness = Math.max(4.5, 11.5 - pullRatio * 5.2);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = thickness + 3.5;
  ctx.beginPath();
  ctx.moveTo(forkAnchor.x, forkAnchor.y);
  ctx.lineTo(pouch.x, pouch.y);
  ctx.stroke();

  ctx.strokeStyle = fillColor;
  ctx.lineWidth = thickness;
  ctx.stroke();
  ctx.restore();
}

function drawGroundContactShadows(ctx: CanvasRenderingContext2D, engine: SlingcrestEngine): void {
  ctx.fillStyle = 'rgba(24, 34, 14, 0.25)';
  for (const block of engine.blocks) {
    const heightAbove = GROUND_Y - (block.body.position.y + block.h * 0.5);
    if (heightAbove < 45) {
      const alpha = clamp(1 - heightAbove / 45, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha * 0.35;
      ctx.beginPath();
      ctx.ellipse(block.body.position.x, GROUND_Y + 1, block.w * 0.55, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawBlock(ctx: CanvasRenderingContext2D, block: BlockEntity): void {
  const { body, w, h, material, shape, hp, maxHp, hitFlash, seed } = block;
  const damageRatio = 1 - clamp(hp / maxHp, 0, 1);

  ctx.save();
  ctx.translate(body.position.x, body.position.y);
  ctx.rotate(body.angle);

  if (shape === 'circle' || material === 'boulder') {
    const r = w * 0.5;
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
    grad.addColorStop(0, '#8d969e');
    grad.addColorStop(0.55, '#596169');
    grad.addColorStop(1, '#31373d');
    ctx.fillStyle = hitFlash > 0 ? '#ffffff' : grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#202429';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Subtle riveted iron band detail
    ctx.strokeStyle = 'rgba(210, 224, 235, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-r * 0.25, -r * 0.25, r * 0.35, Math.PI * 0.9, Math.PI * 1.6);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const hw = w * 0.5;
  const hh = h * 0.5;

  if (material === 'wood') {
    ctx.fillStyle = hitFlash > 0 ? '#fff6e0' : '#be7c38';
    ctx.fillRect(-hw, -hh, w, h);

    // Subtle sunlit upper bevel & batched wood grain lines
    ctx.fillStyle = 'rgba(255, 224, 173, 0.22)';
    ctx.fillRect(-hw + 2, -hh + 2, w - 4, Math.min(6, h * 0.3));

    ctx.strokeStyle = 'rgba(84, 44, 14, 0.3)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    const isHorizontal = w >= h;
    if (isHorizontal) {
      for (let gy = -hh + 6; gy < hh - 3; gy += 7) {
        ctx.moveTo(-hw + 3, gy);
        ctx.lineTo(hw - 3, gy + Math.sin(seed + gy) * 1.4);
      }
    } else {
      for (let gx = -hw + 6; gx < hw - 3; gx += 7) {
        ctx.moveTo(gx, -hh + 3);
        ctx.lineTo(gx + Math.sin(seed + gx) * 1.4, hh - 3);
      }
    }
    ctx.stroke();

    ctx.strokeStyle = '#5c3412';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-hw + 0.5, -hh + 0.5, w - 1, h - 1);
  } else if (material === 'stone') {
    ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#8d969e';
    ctx.fillRect(-hw, -hh, w, h);

    // Chiseled masonry highlight
    ctx.fillStyle = 'rgba(235, 242, 248, 0.32)';
    ctx.fillRect(-hw + 2, -hh + 2, w - 4, 4);

    ctx.strokeStyle = '#3f464d';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-hw + 0.5, -hh + 0.5, w - 1, h - 1);
  } else if (material === 'glass') {
    ctx.fillStyle = hitFlash > 0 ? 'rgba(255,255,255,0.95)' : 'rgba(164, 228, 247, 0.65)';
    ctx.fillRect(-hw, -hh, w, h);

    // Specular diagonal glass gleam
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-hw + 4, -hh + 14);
    ctx.lineTo(-hw + 14, -hh + 4);
    ctx.stroke();

    ctx.strokeStyle = '#4e96b0';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-hw + 0.5, -hh + 0.5, w - 1, h - 1);
  } else if (material === 'tnt') {
    // Timber crate with crimson danger band & bold TNT lettering
    ctx.fillStyle = hitFlash > 0 ? '#fff2cc' : '#b8682c';
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, 4);
    ctx.fill();

    // Crimson center band
    ctx.fillStyle = '#cc2c1d';
    ctx.fillRect(-hw + 3, -10, w - 6, 20);

    // Corner iron braces
    ctx.strokeStyle = '#47250e';
    ctx.lineWidth = 3;
    ctx.strokeRect(-hw + 1.5, -hh + 1.5, w - 3, h - 3);

    // Bold TNT mark
    ctx.fillStyle = '#fff5d6';
    ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TNT', 0, 1);
  }

  // Progressive structural cracks when damaged
  if (damageRatio > 0.25) {
    ctx.strokeStyle = material === 'glass' ? 'rgba(255, 255, 255, 0.85)' : 'rgba(32, 18, 10, 0.75)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.4, -hh * 0.3);
    ctx.lineTo(0, 2);
    ctx.lineTo(hw * 0.35, -hh * 0.15);
    if (damageRatio > 0.58) {
      ctx.moveTo(0, 2);
      ctx.lineTo(-hw * 0.2, hh * 0.48);
      ctx.moveTo(0, 2);
      ctx.lineTo(hw * 0.42, hh * 0.38);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawPig(ctx: CanvasRenderingContext2D, pig: PigEntity, engine: SlingcrestEngine): void {
  const { body, radius, kind, hp, maxHp, hitFlash, blinkTimer, scared, dyingTimer } = pig;
  const damageRatio = 1 - clamp(hp / maxHp, 0, 1);

  ctx.save();
  ctx.translate(body.position.x, body.position.y);
  ctx.rotate(body.angle);

  // KO pop inflate-and-dissolve transition
  if (dyingTimer > 0) {
    const progress = 1 - dyingTimer / 0.28;
    const scale = 1 + progress * 0.32;
    ctx.scale(scale, scale);
    ctx.globalAlpha = clamp(1 - progress * 0.8, 0.15, 1);
  }

  // Pig ears
  ctx.fillStyle = '#7fc241';
  ctx.strokeStyle = '#335c14';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-radius * 0.65, -radius * 0.72, radius * 0.25, 0, Math.PI * 2);
  ctx.arc(radius * 0.65, -radius * 0.72, radius * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Main body sphere with sunlit shading
  const bodyGrad = ctx.createRadialGradient(-radius * 0.3, -radius * 0.32, radius * 0.15, 0, 0, radius);
  bodyGrad.addColorStop(0, '#b5e86b');
  bodyGrad.addColorStop(0.55, '#86ca44');
  bodyGrad.addColorStop(1, '#589422');
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : bodyGrad;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2d5210';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Bruise mark if injured
  if (damageRatio > 0.38) {
    ctx.fillStyle = 'rgba(116, 75, 128, 0.38)';
    ctx.beginPath();
    ctx.arc(radius * 0.44, radius * 0.18, radius * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyes tracking incoming bird
  const blinking = blinkTimer < 0;
  const eyeY = -radius * 0.12;
  const eyeOffsetX = radius * 0.42;
  const eyeR = radius * 0.24;

  let lookX = 0;
  let lookY = 0;
  const activeBird = engine.activeBirds[0];
  if (activeBird) {
    const dx = activeBird.body.position.x - body.position.x;
    const dy = activeBird.body.position.y - body.position.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    lookX = (dx / d) * eyeR * 0.34;
    lookY = (dy / d) * eyeR * 0.34;
  }

  for (const side of [-1, 1]) {
    const ex = side * eyeOffsetX;
    if (dyingTimer > 0) {
      // Dizzy X eyes on KO
      ctx.strokeStyle = '#1f2b12';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ex - 4, eyeY - 4);
      ctx.lineTo(ex + 4, eyeY + 4);
      ctx.moveTo(ex + 4, eyeY - 4);
      ctx.lineTo(ex - 4, eyeY + 4);
      ctx.stroke();
    } else if (blinking && scared <= 0) {
      ctx.strokeStyle = '#243b10';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ex - eyeR * 0.7, eyeY);
      ctx.lineTo(ex + eyeR * 0.7, eyeY);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#2d4d12';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ex, eyeY, eyeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#181f12';
      ctx.beginPath();
      ctx.arc(ex + lookX, eyeY + lookY, scared > 0 ? eyeR * 0.32 : eyeR * 0.44, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Expressive snout
  ctx.fillStyle = '#a7e055';
  ctx.strokeStyle = '#335913';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, radius * 0.14, radius * 0.36, radius * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Nostrils
  ctx.fillStyle = '#223d0b';
  ctx.beginPath();
  ctx.ellipse(-radius * 0.12, radius * 0.14, radius * 0.08, radius * 0.11, -0.15, 0, Math.PI * 2);
  ctx.ellipse(radius * 0.13, radius * 0.14, radius * 0.07, radius * 0.1, 0.15, 0, Math.PI * 2);
  ctx.fill();

  // Worried open mouth when bird approaches
  if (scared > 0) {
    ctx.fillStyle = '#3b1510';
    ctx.beginPath();
    ctx.ellipse(0, radius * 0.56, radius * 0.18, radius * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Corporal Steel Helmet
  if (kind === 'corporal') {
    const helmGrad = ctx.createLinearGradient(0, -radius * 1.15, 0, -radius * 0.25);
    helmGrad.addColorStop(0, '#9faab5');
    helmGrad.addColorStop(0.55, '#68737d');
    helmGrad.addColorStop(1, '#434b52');
    ctx.fillStyle = helmGrad;
    ctx.strokeStyle = '#252a30';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -radius * 0.22, radius * 0.98, Math.PI * 1.05, Math.PI * 1.95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // King Boar Golden Crown
  if (kind === 'king') {
    ctx.fillStyle = '#f5bf36';
    ctx.strokeStyle = '#6e470c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.58, -radius * 0.78);
    ctx.lineTo(-radius * 0.68, -radius * 1.32);
    ctx.lineTo(-radius * 0.26, -radius * 1.04);
    ctx.lineTo(0, -radius * 1.44);
    ctx.lineTo(radius * 0.26, -radius * 1.04);
    ctx.lineTo(radius * 0.68, -radius * 1.32);
    ctx.lineTo(radius * 0.58, -radius * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crown ruby jewel
    ctx.fillStyle = '#d92929';
    ctx.beginPath();
    ctx.arc(0, -radius * 0.98, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawActiveBird(ctx: CanvasRenderingContext2D, bird: ActiveBirdEntity, time: number): void {
  const angle = bird.hasCollided
    ? bird.body.angle
    : Math.atan2(bird.body.velocity.y, bird.body.velocity.x) * 0.65;
  drawBirdSprite(
    ctx,
    bird.body.position.x,
    bird.body.position.y,
    bird.radius,
    bird.kind,
    angle,
    bird.squashX,
    bird.squashY,
    !bird.hasCollided,
    bird.fuseTimer,
    time,
  );
}

function drawBirdSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  kind: BirdKind,
  angle: number,
  scaleX: number,
  scaleY: number,
  intense: boolean,
  fuseTimer: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scaleX, scaleY);

  // Tail feathers
  ctx.fillStyle = '#241c1a';
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, 0);
  ctx.lineTo(-r * 1.42, -r * 0.34);
  ctx.lineTo(-r * 1.25, 0);
  ctx.lineTo(-r * 1.45, r * 0.24);
  ctx.closePath();
  ctx.fill();

  if (kind === 'falcon') {
    // Sleek triangular amber falcon silhouette
    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, '#ffe066');
    grad.addColorStop(0.55, '#f2a81d');
    grad.addColorStop(1, '#c4710e');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#5c3105';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.18);
    ctx.quadraticCurveTo(r * 1.15, r * 0.25, r * 0.92, r * 0.88);
    ctx.quadraticCurveTo(0, r * 1.05, -r * 0.95, r * 0.88);
    ctx.quadraticCurveTo(-r * 1.05, r * 0.2, 0, -r * 1.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cream belly
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.ellipse(r * 0.06, r * 0.65, r * 0.62, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Round Cardinal / Bomb / Cobalt Trio
    const topColor =
      kind === 'bomb'
        ? fuseTimer > 0 && Math.sin(time * 36) > 0
          ? '#ff6b35'
          : '#4e525c'
        : kind === 'trio'
          ? '#6eb5ff'
          : '#f04e37';
    const midColor =
      kind === 'bomb' ? '#2c2f36' : kind === 'trio' ? '#3687e8' : '#cf2e1d';
    const rimColor =
      kind === 'bomb' ? '#17191d' : kind === 'trio' ? '#1d56a3' : '#85180d';

    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.35, r * 0.15, 0, 0, r);
    grad.addColorStop(0, topColor);
    grad.addColorStop(0.62, midColor);
    grad.addColorStop(1, rimColor);

    ctx.fillStyle = grad;
    ctx.strokeStyle = '#241410';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Soft belly patch
    ctx.fillStyle = kind === 'bomb' ? '#585c66' : '#f7e5c8';
    ctx.beginPath();
    ctx.ellipse(r * 0.08, r * 0.56, r * 0.58, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crest tuft or sparkling bomb fuse!
    if (kind === 'bomb') {
      ctx.strokeStyle = '#c9a66b';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(4, -r - 12, 11, -r - 15);
      ctx.stroke();

      // Glowing spark tip
      const sparkR = fuseTimer > 0 ? 7 + Math.sin(time * 40) * 2.5 : 4.5;
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(12, -r - 15, sparkR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff4d1a';
      ctx.beginPath();
      ctx.arc(12, -r - 15, sparkR * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = midColor;
      ctx.strokeStyle = '#241410';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-r * 0.12, -r * 1.05, r * 0.32, r * 0.18, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Expressive eyes
  const eyeX1 = r * 0.16;
  const eyeX2 = r * 0.52;
  const eyeY = -r * 0.1;
  const eyeR = r * 0.24;

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1f1410';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(eyeX1, eyeY, eyeR, 0, Math.PI * 2);
  ctx.arc(eyeX2, eyeY, eyeR * 0.92, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#141010';
  ctx.beginPath();
  ctx.arc(eyeX1 + eyeR * 0.25, eyeY, eyeR * 0.42, 0, Math.PI * 2);
  ctx.arc(eyeX2 + eyeR * 0.22, eyeY, eyeR * 0.4, 0, Math.PI * 2);
  ctx.fill();

  // Fierce determined eyebrows
  ctx.strokeStyle = kind === 'bomb' ? '#b83c1a' : '#1f120e';
  ctx.lineWidth = Math.max(3, r * 0.19);
  ctx.lineCap = 'round';
  const tilt = intense ? 5 : 3;
  ctx.beginPath();
  ctx.moveTo(eyeX1 - eyeR, eyeY - eyeR - tilt * 0.5);
  ctx.lineTo(eyeX1 + eyeR * 0.75, eyeY - eyeR * 0.35 + tilt * 0.35);
  ctx.moveTo(eyeX2 + eyeR, eyeY - eyeR - tilt * 0.5);
  ctx.lineTo(eyeX2 - eyeR * 0.6, eyeY - eyeR * 0.35 + tilt * 0.35);
  ctx.stroke();

  // Golden curved beak
  ctx.fillStyle = '#f5b324';
  ctx.strokeStyle = '#5c3408';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(r * 0.32, r * 0.08);
  ctx.lineTo(r * 0.98, r * 0.24);
  ctx.lineTo(r * 0.32, r * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawTrailDots(
  ctx: CanvasRenderingContext2D,
  points: Vec2[],
  color: string,
  baseRadius: number,
): void {
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const r = baseRadius * (i % 2 === 0 ? 1.0 : 0.65);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTrajectoryPreview(ctx: CanvasRenderingContext2D, points: Vec2[]): void {
  ctx.save();
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const t = i / Math.max(1, points.length - 1);
    const alpha = clamp(0.92 * (1 - t * 0.82), 0.14, 0.92);
    const r = 6.2 - t * 3.1;
    ctx.fillStyle = `rgba(255, 250, 232, ${alpha})`;
    ctx.strokeStyle = `rgba(54, 28, 12, ${alpha * 0.65})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, engine: SlingcrestEngine): void {
  for (const p of engine.particles.particles) {
    if (!p.active) continue;
    const t = clamp(p.life / p.maxLife, 0, 1);

    ctx.save();
    ctx.translate(p.x, p.y);

    if (p.kind === 'ring') {
      const progress = 1 - t;
      const rad = p.size * (0.2 + progress * 0.9);
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = t * 0.85;
      ctx.lineWidth = 10 * t;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'smoke') {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = t * 0.72;
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = t;
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'glass') {
      ctx.rotate(p.angle);
      ctx.globalAlpha = t * 0.92;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -p.size);
      ctx.lineTo(p.size * 0.7, p.size * 0.6);
      ctx.lineTo(-p.size * 0.6, p.size * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'feather') {
      ctx.rotate(p.angle);
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 1.25, p.size * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Wood splinters & stone chunks
      ctx.rotate(p.angle);
      ctx.globalAlpha = clamp(t * 1.3, 0, 1);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.secondaryColor;
      ctx.lineWidth = 1.2;
      const w = p.kind === 'wood' ? p.size * 1.7 : p.size;
      const h = p.kind === 'wood' ? p.size * 0.55 : p.size * 0.85;
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
      ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
    }

    ctx.restore();
  }

  // Floating score popups
  for (const pop of engine.particles.popups) {
    if (!pop.active) continue;
    const t = clamp(pop.life / pop.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = clamp(t * 1.5, 0, 1);
    ctx.font = `900 ${Math.round(24 * pop.scale)}px "Fraunces", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#2b160c';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }
}

function drawHandWorldReticle(ctx: CanvasRenderingContext2D, engine: SlingcrestEngine): void {
  const pos = engine.isPulling ? engine.pouchPos : engine.handWorldPos;
  const pinching = engine.gesture.isPinching;

  ctx.save();
  ctx.translate(pos.x, pos.y);

  // Subtle pull tension gauge ring around slingshot pouch when pulling
  if (engine.isPulling) {
    ctx.strokeStyle = 'rgba(255, 245, 214, 0.28)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.stroke();

    const powerColor = engine.pullRatio > 0.78 ? '#ef4426' : '#f5b82e';
    ctx.strokeStyle = powerColor;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 38, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * engine.pullRatio);
    ctx.stroke();
  } else {
    // Open-hand hovering reticle
    ctx.strokeStyle = pinching ? '#ef4426' : '#fff4d4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, pinching ? 18 : 26, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(43, 22, 12, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, pinching ? 21 : 29, 0, Math.PI * 2);
    ctx.stroke();

    // Center dot
    ctx.fillStyle = pinching ? '#ef4426' : '#f5b82e';
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
