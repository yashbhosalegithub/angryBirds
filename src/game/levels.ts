import type { LevelDefinition, SaveData } from './types';

export const LEVELS: LevelDefinition[] = [
  {
    id: 1,
    name: 'Timber Outpost',
    subtitle: 'Pinch the bird, pull back, and release to topple the oak watchtower.',
    fortOriginX: 1320,
    birds: ['cardinal', 'cardinal', 'falcon', 'cardinal'],
    blocks: [
      // Ground floor pillars (top = 116)
      { x: -115, y: 58, w: 22, h: 116, material: 'wood' },
      { x: -15, y: 58, w: 22, h: 116, material: 'wood' },
      { x: 115, y: 58, w: 22, h: 116, material: 'wood' },
      // Mid beams (bottom = 116, top = 138)
      { x: -65, y: 127, w: 146, h: 22, material: 'wood' },
      { x: 55, y: 127, w: 146, h: 22, material: 'wood' },
      // Second floor glass & timber walls (bottom = 138, top = 234)
      { x: -95, y: 186, w: 20, h: 96, material: 'glass' },
      { x: 0, y: 186, w: 20, h: 96, material: 'wood' },
      { x: 95, y: 186, w: 20, h: 96, material: 'glass' },
      // Roof beam (bottom = 234, top = 256)
      { x: 0, y: 245, w: 224, h: 22, material: 'wood' },
      // Top capstone (bottom = 256, top = 312)
      { x: -45, y: 284, w: 20, h: 56, material: 'wood' },
      { x: 45, y: 284, w: 20, h: 56, material: 'wood' },
      { x: 0, y: 322, w: 124, h: 20, material: 'wood' },
    ],
    pigs: [
      { x: -65, y: 21, kind: 'scout' },
      { x: 50, y: 21, kind: 'scout' },
      { x: 0, y: 277, kind: 'scout' },
    ],
    starThresholds: [14000, 26000, 36000],
  },
  {
    id: 2,
    name: 'Glass Conservatory',
    subtitle: 'Pinch mid-air with the Cobalt Trio to shatter glass bays and trigger the TNT.',
    fortOriginX: 1360,
    birds: ['trio', 'falcon', 'trio', 'bomb'],
    blocks: [
      // Stone base pedestals (top = 48)
      { x: -150, y: 24, w: 56, h: 48, material: 'stone' },
      { x: 0, y: 24, w: 56, h: 48, material: 'stone' },
      { x: 150, y: 24, w: 56, h: 48, material: 'stone' },
      // Glass columns (bottom = 48, top = 160)
      { x: -150, y: 104, w: 20, h: 112, material: 'glass' },
      { x: -55, y: 56, w: 20, h: 112, material: 'glass' },
      { x: 55, y: 56, w: 20, h: 112, material: 'glass' },
      { x: 150, y: 104, w: 20, h: 112, material: 'glass' },
      // TNT crate on center pedestal (bottom = 48, top = 94)
      { x: 0, y: 71, w: 46, h: 46, material: 'tnt' },
      // Upper timber bridges (bottom = 160, top = 180)
      { x: -102, y: 170, w: 132, h: 20, material: 'wood' },
      { x: 102, y: 170, w: 132, h: 20, material: 'wood' },
      // Center glass skylight arch (bottom = 180, top = 270)
      { x: -80, y: 225, w: 18, h: 90, material: 'glass' },
      { x: 80, y: 225, w: 18, h: 90, material: 'glass' },
      { x: 0, y: 280, w: 196, h: 20, material: 'glass' },
      // High lookout frame (bottom = 290, top = 362)
      { x: -42, y: 326, w: 18, h: 72, material: 'wood' },
      { x: 42, y: 326, w: 18, h: 72, material: 'wood' },
      { x: 0, y: 372, w: 120, h: 20, material: 'wood' },
    ],
    pigs: [
      { x: -102, y: 21, kind: 'scout' },
      { x: 102, y: 21, kind: 'scout' },
      { x: 0, y: 316, kind: 'corporal' },
      { x: 0, y: 403, kind: 'scout' },
    ],
    starThresholds: [22000, 34000, 44000],
  },
  {
    id: 3,
    name: 'Stone Bastion',
    subtitle: 'Crack the limestone battlements or dislodge the iron boulder perched above.',
    fortOriginX: 1390,
    birds: ['bomb', 'falcon', 'cardinal', 'bomb'],
    blocks: [
      // Heavy stone left tower (top = 120)
      { x: -160, y: 60, w: 30, h: 120, material: 'stone' },
      { x: -70, y: 60, w: 30, h: 120, material: 'stone' },
      { x: -115, y: 132, w: 132, h: 24, material: 'stone' },
      // Timber scaffolding holding boulder (bottom = 144, top = 236)
      { x: -145, y: 190, w: 20, h: 92, material: 'wood' },
      { x: -85, y: 190, w: 20, h: 92, material: 'wood' },
      { x: -115, y: 246, w: 102, h: 20, material: 'wood' },
      // Heavy iron boulder perched on top (bottom = 256, radius = 28)
      { x: -115, y: 284, w: 56, h: 56, material: 'boulder', shape: 'circle' },
      // Main bastion hall (top = 120)
      { x: 35, y: 60, w: 28, h: 120, material: 'stone' },
      { x: 175, y: 60, w: 28, h: 120, material: 'stone' },
      { x: 105, y: 132, w: 180, h: 24, material: 'stone' },
      // Second floor bunker (bottom = 144, top = 244)
      { x: 50, y: 194, w: 24, h: 100, material: 'wood' },
      { x: 160, y: 194, w: 24, h: 100, material: 'wood' },
      { x: 105, y: 255, w: 150, h: 22, material: 'stone' },
      // Glass crown window
      { x: 70, y: 296, w: 18, h: 60, material: 'glass' },
      { x: 140, y: 296, w: 18, h: 60, material: 'glass' },
      { x: 105, y: 336, w: 102, h: 20, material: 'wood' },
    ],
    pigs: [
      { x: -115, y: 21, kind: 'scout' },
      { x: 105, y: 26, kind: 'corporal' },
      { x: 105, y: 170, kind: 'corporal' },
      { x: 105, y: 287, kind: 'scout' },
    ],
    starThresholds: [26000, 38000, 49000],
  },
  {
    id: 4,
    name: 'Powder Keg Bridge',
    subtitle: 'Chain-detonate the timber bridge spans with precision Falcon dashes and Bombs.',
    fortOriginX: 1400,
    birds: ['falcon', 'bomb', 'trio', 'bomb', 'cardinal'],
    blocks: [
      // Left bridge pier (top = 130)
      { x: -195, y: 65, w: 26, h: 130, material: 'stone' },
      { x: -105, y: 65, w: 26, h: 130, material: 'wood' },
      { x: -150, y: 141, w: 136, h: 22, material: 'wood' },
      // Center bridge pier (top = 130)
      { x: -10, y: 65, w: 24, h: 130, material: 'wood' },
      { x: 75, y: 65, w: 24, h: 130, material: 'wood' },
      { x: 32, y: 141, w: 130, h: 22, material: 'wood' },
      // Right bridge pier (top = 130)
      { x: 165, y: 65, w: 26, h: 130, material: 'wood' },
      { x: 255, y: 65, w: 26, h: 130, material: 'stone' },
      { x: 210, y: 141, w: 136, h: 22, material: 'wood' },
      // TNT charges nestled under and on the span
      { x: -150, y: 23, w: 46, h: 46, material: 'tnt' },
      { x: 32, y: 175, w: 46, h: 46, material: 'tnt' },
      { x: 210, y: 23, w: 46, h: 46, material: 'tnt' },
      // Upper bridge deck (bottom = 152, pillars to 246)
      { x: -160, y: 199, w: 20, h: 94, material: 'glass' },
      { x: -60, y: 199, w: 20, h: 94, material: 'wood' },
      { x: 120, y: 199, w: 20, h: 94, material: 'wood' },
      { x: 220, y: 199, w: 20, h: 94, material: 'glass' },
      // Top beams (bottom = 246, top = 268)
      { x: -110, y: 257, w: 140, h: 22, material: 'wood' },
      { x: 170, y: 257, w: 140, h: 22, material: 'wood' },
      // Bridge cross-span
      { x: 30, y: 257, w: 142, h: 20, material: 'glass' },
    ],
    pigs: [
      { x: 32, y: 26, kind: 'corporal' },
      { x: -110, y: 173, kind: 'scout' },
      { x: 170, y: 173, kind: 'scout' },
      { x: -110, y: 294, kind: 'corporal' },
      { x: 170, y: 294, kind: 'corporal' },
    ],
    starThresholds: [32000, 46000, 58000],
  },
  {
    id: 5,
    name: "King Boar's Citadel",
    subtitle: 'Breach the grand stone-and-timber keep to dethrone King Boar.',
    fortOriginX: 1420,
    birds: ['trio', 'bomb', 'falcon', 'bomb', 'cardinal'],
    blocks: [
      // Outer west wall (top = 136)
      { x: -215, y: 68, w: 28, h: 136, material: 'stone' },
      { x: -125, y: 68, w: 24, h: 136, material: 'wood' },
      { x: -170, y: 148, w: 130, h: 24, material: 'stone' },
      // Throne room pillars (top = 136)
      { x: -45, y: 68, w: 28, h: 136, material: 'stone' },
      { x: 95, y: 68, w: 28, h: 136, material: 'stone' },
      { x: 25, y: 148, w: 186, h: 24, material: 'stone' },
      // Outer east wall (top = 136)
      { x: 175, y: 68, w: 24, h: 136, material: 'wood' },
      { x: 265, y: 68, w: 28, h: 136, material: 'stone' },
      { x: 220, y: 148, w: 130, h: 24, material: 'stone' },
      // West turret (bottom = 160, top = 266)
      { x: -200, y: 213, w: 20, h: 106, material: 'glass' },
      { x: -140, y: 213, w: 20, h: 106, material: 'wood' },
      { x: -170, y: 277, w: 96, h: 22, material: 'wood' },
      // East turret (bottom = 160, top = 266)
      { x: 190, y: 213, w: 20, h: 106, material: 'wood' },
      { x: 250, y: 213, w: 20, h: 106, material: 'glass' },
      { x: 220, y: 277, w: 96, h: 22, material: 'wood' },
      // Upper Royal Chamber (bottom = 160, top = 280)
      { x: -35, y: 220, w: 24, h: 120, material: 'wood' },
      { x: 85, y: 220, w: 24, h: 120, material: 'wood' },
      { x: 25, y: 292, w: 164, h: 24, material: 'stone' },
      // Hidden TNT on west parapet
      { x: -170, y: 183, w: 46, h: 46, material: 'tnt' },
      // Crown spire (bottom = 304, top = 394)
      { x: -18, y: 349, w: 20, h: 90, material: 'glass' },
      { x: 68, y: 349, w: 20, h: 90, material: 'glass' },
      { x: 25, y: 404, w: 128, h: 20, material: 'wood' },
    ],
    pigs: [
      { x: 25, y: 34, kind: 'king' },
      { x: -170, y: 26, kind: 'corporal' },
      { x: 220, y: 26, kind: 'corporal' },
      { x: 25, y: 186, kind: 'corporal' },
      { x: 25, y: 325, kind: 'scout' },
    ],
    starThresholds: [38000, 52000, 68000],
  },
];

const SAVE_STORAGE_KEY = 'slingcrest_progress_v1';

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return { unlockedLevel: 0, levels: {} };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      unlockedLevel:
        typeof parsed.unlockedLevel === 'number'
          ? Math.max(0, Math.min(LEVELS.length - 1, parsed.unlockedLevel))
          : 0,
      levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
    };
  } catch {
    return { unlockedLevel: 0, levels: {} };
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore private browsing quota errors
  }
}
