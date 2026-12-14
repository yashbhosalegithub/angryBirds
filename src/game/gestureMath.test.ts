import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_PULL_DISTANCE,
  SLING_ANCHOR,
  clampSlingshotPull,
  computeImpactDamage,
  computeLaunchVelocity,
  computePinchMidpoint,
  computePinchRatio,
  computeVictorySummary,
  predictTrajectoryPoints,
  smoothPoint,
  updatePinchState,
} from './gestureMath';
import type { HandLandmarkPoint } from './types';

function makeHandLandmarks(thumb: { x: number; y: number }, index: { x: number; y: number }): HandLandmarkPoint[] {
  const pts: HandLandmarkPoint[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  // Wrist at (0.5, 0.8), middle MCP at (0.5, 0.5) => palmScale = 0.3
  pts[0] = { x: 0.5, y: 0.8, z: 0 };
  pts[9] = { x: 0.5, y: 0.5, z: 0 };
  pts[4] = { x: thumb.x, y: thumb.y, z: 0 };
  pts[8] = { x: index.x, y: index.y, z: 0 };
  return pts;
}

test('computePinchRatio normalizes thumb-index distance by palm scale', () => {
  const pinched = makeHandLandmarks({ x: 0.48, y: 0.45 }, { x: 0.51, y: 0.45 });
  const ratioPinched = computePinchRatio(pinched);
  // dist = 0.03, palmScale = 0.3 => 0.1
  assert.ok(Math.abs(ratioPinched - 0.1) < 0.001);

  const open = makeHandLandmarks({ x: 0.35, y: 0.45 }, { x: 0.65, y: 0.45 });
  const ratioOpen = computePinchRatio(open);
  // dist = 0.30, palmScale = 0.3 => 1.0
  assert.ok(Math.abs(ratioOpen - 1.0) < 0.001);
});

test('updatePinchState applies hysteresis cleanly', () => {
  // Not pinching -> stays false in middle band (0.5)
  assert.equal(updatePinchState(false, 0.5), false);
  // Drops below PINCH_ON_RATIO (0.42) -> enters pinch
  assert.equal(updatePinchState(false, 0.35), true);
  // While pinching -> stays true in hysteresis band (0.5)
  assert.equal(updatePinchState(true, 0.5), true);
  // Exceeds PINCH_OFF_RATIO (0.58) -> releases pinch
  assert.equal(updatePinchState(true, 0.62), false);
});

test('computePinchMidpoint averages thumb and index tips', () => {
  const hand = makeHandLandmarks({ x: 0.2, y: 0.4 }, { x: 0.4, y: 0.6 });
  const mid = computePinchMidpoint(hand);
  assert.ok(Math.abs(mid.x - 0.3) < 0.0001);
  assert.ok(Math.abs(mid.y - 0.5) < 0.0001);
});

test('smoothPoint interpolates smoothly toward target', () => {
  const first = smoothPoint(null, { x: 0.5, y: 0.5 });
  assert.deepEqual(first, { x: 0.5, y: 0.5 });

  const next = smoothPoint({ x: 0.5, y: 0.5 }, { x: 0.6, y: 0.5 });
  assert.ok(next.x > 0.5 && next.x < 0.6);
  assert.equal(next.y, 0.5);
});

test('clampSlingshotPull caps pull radius and prevents sub-ground pull', () => {
  const farLeft = clampSlingshotPull(SLING_ANCHOR, { x: SLING_ANCHOR.x - 400, y: SLING_ANCHOR.y });
  assert.ok(Math.abs(farLeft.stretch - MAX_PULL_DISTANCE) < 0.01);
  assert.equal(farLeft.pullRatio, 1);

  const underground = clampSlingshotPull(SLING_ANCHOR, { x: SLING_ANCHOR.x - 50, y: 950 });
  assert.ok(underground.pouch.y <= 820 - 34);
});

test('computeLaunchVelocity fires opposite to pull direction', () => {
  const vel = computeLaunchVelocity({ x: 340, y: 650 }, { x: 240, y: 700 });
  assert.ok(vel.x > 0, 'pulling left should launch right');
  assert.ok(vel.y < 0, 'pulling down should launch upward');
});

test('predictTrajectoryPoints produces a parabolic arc above ground', () => {
  const vel = computeLaunchVelocity(SLING_ANCHOR, { x: SLING_ANCHOR.x - 120, y: SLING_ANCHOR.y + 60 });
  const arc = predictTrajectoryPoints({ x: SLING_ANCHOR.x - 120, y: SLING_ANCHOR.y + 60 }, vel);
  assert.ok(arc.length >= 6);
  assert.ok(arc[0].x < arc[arc.length - 1].x, 'trajectory moves rightward');
  assert.ok(arc[2].y < SLING_ANCHOR.y, 'upward pull arc climbs higher than anchor');
});

test('computeImpactDamage ignores gentle resting contacts and scales heavy hits', () => {
  assert.equal(computeImpactDamage(1.5, 1.0, 1.0), 0);
  const woodHit = computeImpactDamage(10, 1.2, 1.0);
  const glassHit = computeImpactDamage(10, 1.2, 1.55);
  assert.ok(woodHit > 20);
  assert.ok(glassHit > woodHit);
});

test('computeVictorySummary awards unused bird bonuses and 1-3 stars', () => {
  const res3 = computeVictorySummary(18000, 2, [10000, 25000, 35000]);
  assert.equal(res3.birdBonus, 20000);
  assert.equal(res3.finalScore, 38000);
  assert.equal(res3.stars, 3);

  const res1 = computeVictorySummary(12000, 0, [10000, 25000, 35000]);
  assert.equal(res1.stars, 1);
});
