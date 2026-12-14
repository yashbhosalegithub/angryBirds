export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export type BirdKind = 'cardinal' | 'falcon' | 'bomb' | 'trio';

export type BlockMaterial = 'wood' | 'stone' | 'glass' | 'tnt' | 'boulder';

export type PigKind = 'scout' | 'corporal' | 'king';

export type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'loading-model'
  | 'ready'
  | 'denied'
  | 'unavailable'
  | 'error';

export interface Vec2 {
  x: number;
  y: number;
}

export interface HandLandmarkPoint {
  x: number;
  y: number;
  z: number;
}

export interface HandGestureFrame {
  detected: boolean;
  /** Mirrored normalized coordinates in [0, 1] across viewport */
  normX: number;
  normY: number;
  /** Pinch ratio = thumb-index distance / palm scale */
  pinchRatio: number;
  isPinching: boolean;
  /** Edge trigger when pinch starts on this frame */
  justPinched: boolean;
  /** Edge trigger when pinch releases on this frame */
  justReleased: boolean;
  /** Open palm spread detected (optional secondary cue) */
  isOpenPalm: boolean;
  /** Raw 21 mirrored landmarks for PiP skeleton overlay */
  landmarks: HandLandmarkPoint[] | null;
}

export interface BlockSpec {
  x: number; // offset from fortOriginX
  y: number; // height above GROUND_Y (center height)
  w: number;
  h: number;
  material: BlockMaterial;
  angle?: number;
  shape?: 'rect' | 'circle';
}

export interface PigSpec {
  x: number; // offset from fortOriginX
  y: number; // height above GROUND_Y
  kind: PigKind;
}

export interface LevelDefinition {
  id: number;
  name: string;
  subtitle: string;
  fortOriginX: number;
  birds: BirdKind[];
  blocks: BlockSpec[];
  pigs: PigSpec[];
  starThresholds: [number, number, number];
}

export interface LevelProgress {
  bestScore: number;
  stars: number;
}

export interface SaveData {
  unlockedLevel: number;
  levels: Record<number, LevelProgress>;
}

export interface HudSnapshot {
  phase: GamePhase;
  levelIndex: number;
  levelName: string;
  score: number;
  bestScore: number;
  birdsRemaining: BirdKind[];
  activeBirdKind: BirdKind | null;
  activeBirdInFlight: boolean;
  activeBirdAbilityUsed: boolean;
  pigsRemaining: number;
  totalPigs: number;
  isPulling: boolean;
  pullRatio: number;
  starsEarned: number;
  birdBonus: number;
  handDetected: boolean;
  handPinching: boolean;
  gestureHint: string;
}
