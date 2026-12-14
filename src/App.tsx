import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { CameraPip } from './components/CameraPip';
import { BirdBadgeIcon, PigTargetIcon } from './components/GameIcons';
import { StatusModal, TitleOverlay } from './components/GameModals';
import { SlingcrestEngine } from './game/engine';
import { EMPTY_GESTURE_FRAME, WebcamHandTracker } from './game/handTracker';
import { LEVELS, loadSaveData, persistSaveData } from './game/levels';
import { renderGameScene } from './game/renderer';
import { soundEngine } from './game/sound';
import type { BirdKind, CameraStatus, HandGestureFrame, HudSnapshot, SaveData } from './game/types';

const BIRD_LABEL: Record<BirdKind, { name: string; ability: string }> = {
  cardinal: { name: 'Cardinal', ability: 'Pinch mid-air for Kinetic Surge' },
  falcon: { name: 'Amber Falcon', ability: 'Pinch mid-air for Turbo Dash' },
  bomb: { name: 'Obsidian Bomb', ability: 'Pinch mid-air to Detonate' },
  trio: { name: 'Cobalt Trio', ability: 'Pinch mid-air to Split x3' },
};

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  levelIndex: 0,
  levelName: LEVELS[0].name,
  score: 0,
  bestScore: 0,
  birdsRemaining: LEVELS[0].birds.slice(1),
  activeBirdKind: LEVELS[0].birds[0],
  activeBirdInFlight: false,
  activeBirdAbilityUsed: false,
  pigsRemaining: LEVELS[0].pigs.length,
  totalPigs: LEVELS[0].pigs.length,
  isPulling: false,
  pullRatio: 0,
  starsEarned: 0,
  birdBonus: 0,
  handDetected: false,
  handPinching: false,
  gestureHint: '',
};

declare global {
  interface Window {
    __slingcrest?: {
      engine: SlingcrestEngine;
      feedGesture: (frame: Partial<HandGestureFrame>) => void;
      pullAndFire: (pullDx: number, pullDy: number) => void;
      triggerSpecial: () => void;
      enableFallbackPointer: () => void;
    };
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const engineRef = useRef<SlingcrestEngine | null>(null);
  const trackerRef = useRef<WebcamHandTracker | null>(null);
  const gestureRef = useRef<HandGestureFrame>({ ...EMPTY_GESTURE_FRAME });

  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveData());
  const [selectedLevel, setSelectedLevel] = useState<number>(0);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [cameraError, setCameraError] = useState('');
  const [pipCollapsed, setPipCollapsed] = useState(false);
  const [fallbackPointerEnabled, setFallbackPointerEnabled] = useState(false);

  const fallbackPointerRef = useRef(false);
  const pointerDownRef = useRef(false);

  useEffect(() => {
    fallbackPointerRef.current = fallbackPointerEnabled;
  }, [fallbackPointerEnabled]);

  const startCameraTracking = useCallback(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (!trackerRef.current) {
      trackerRef.current = new WebcamHandTracker({
        onStatus: (status, message) => {
          setCameraStatus(status);
          setCameraError(message ?? '');
        },
        onFrame: (frame) => {
          gestureRef.current = frame;
          engineRef.current?.applyGestureFrame(frame);
        },
      });
    }
    void trackerRef.current.start(videoEl);
  }, []);

  const handleLevelComplete = useCallback(
    (levelIdx: number, score: number, stars: number) => {
      const lvlId = LEVELS[levelIdx].id;
      setSaveData((prev) => {
        const existing = prev.levels[lvlId];
        const nextUnlocked = Math.min(LEVELS.length - 1, Math.max(prev.unlockedLevel, levelIdx + 1));
        const next: SaveData = {
          unlockedLevel: nextUnlocked,
          levels: {
            ...prev.levels,
            [lvlId]: {
              bestScore: Math.max(existing?.bestScore ?? 0, score),
              stars: Math.max(existing?.stars ?? 0, stars),
            },
          },
        };
        persistSaveData(next);
        return next;
      });
    },
    [],
  );

  // Mount physics engine and 60fps canvas loop ONCE so React HUD updates never reset the game
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const initialSave = loadSaveData();
    const bestMap: Record<number, number> = {};
    for (const [idStr, prog] of Object.entries(initialSave.levels)) {
      bestMap[Number(idStr)] = prog.bestScore;
    }

    const engine = new SlingcrestEngine(
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onLevelComplete: handleLevelComplete,
      },
      bestMap,
    );
    engineRef.current = engine;

    const ctx = canvas.getContext('2d');
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width));
      const h = Math.max(240, Math.round(rect.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      engine.setViewportSize(w, h);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    // Expose verification hook for deterministic gesture checks
    window.__slingcrest = {
      engine,
      feedGesture: (partial) => {
        const next: HandGestureFrame = {
          ...gestureRef.current,
          detected: true,
          justPinched: false,
          justReleased: false,
          ...partial,
        };
        gestureRef.current = next;
        engine.applyGestureFrame(next);
      },
      pullAndFire: (dx, dy) => engine.simulatePullAndFire(dx, dy),
      triggerSpecial: () => {
        const b = engine.activeBirds[0];
        if (b) engine.triggerBirdSpecial(b);
      },
      enableFallbackPointer: () => setFallbackPointerEnabled(true),
    };

    // Support ?autostart=1 to jump directly into Stage 1
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame(0);
    }

    let rafId = 0;
    let yieldTimer: number | null = null;
    let disposed = false;
    let lastTs = performance.now();

    const scheduleNext = (frameWorkMs: number) => {
      if (disposed) return;
      if (frameWorkMs > 14) {
        yieldTimer = window.setTimeout(() => {
          yieldTimer = null;
          if (!disposed) rafId = requestAnimationFrame(frameLoop);
        }, 12);
      } else {
        rafId = requestAnimationFrame(frameLoop);
      }
    };

    const frameLoop = (now: number) => {
      if (disposed) return;
      const workStart = performance.now();
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      engine.step(dt);

      if (ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderGameScene(ctx, engine, engine.viewportW, engine.viewportH);
        ctx.restore();
      }
      scheduleNext(performance.now() - workStart);
    };

    rafId = requestAnimationFrame(frameLoop);

    const onBlur = () => {
      pointerDownRef.current = false;
    };
    window.addEventListener('blur', onBlur);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (yieldTimer !== null) window.clearTimeout(yieldTimer);
      observer.disconnect();
      window.removeEventListener('blur', onBlur);
      trackerRef.current?.dispose();
      trackerRef.current = null;
      delete window.__slingcrest;
    };
  }, [handleLevelComplete, startCameraTracking]);

  // Start live webcam hand tracking automatically once the playing HUD & CameraPip video element mount
  useEffect(() => {
    if (hud.phase === 'playing' && cameraStatus === 'idle') {
      startCameraTracking();
    } else if (hud.phase === 'title' && cameraStatus !== 'idle') {
      trackerRef.current?.stop();
      setCameraStatus('idle');
    }
  }, [hud.phase, cameraStatus, startCameraTracking]);

  // Global keyboard shortcuts (Enter/Space on Title, P/Esc Pause, R Restart, M Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (engine.getPhase() === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        engine.startGame(selectedLevel);
        return;
      }

      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (engine.getPhase() === 'playing' || engine.getPhase() === 'paused') {
          e.preventDefault();
          engine.togglePause();
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (engine.getPhase() === 'playing' || engine.getPhase() === 'paused') {
          e.preventDefault();
          engine.restartLevel();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        const nextMuted = !soundEngine.isMuted();
        soundEngine.setMuted(nextMuted);
        setMuted(nextMuted);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLevel, startCameraTracking]);

  // Optional fallback pointer handler — ONLY active if user explicitly enables Mouse Practice after camera fails
  const handleCanvasPointer = useCallback(
    (type: 'down' | 'move' | 'up', clientX: number, clientY: number) => {
      if (!fallbackPointerRef.current) return;
      const canvas = canvasRef.current;
      const engine = engineRef.current;
      if (!canvas || !engine || engine.getPhase() !== 'playing') return;

      const rect = canvas.getBoundingClientRect();
      const normX = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const normY = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));

      if (type === 'down') {
        pointerDownRef.current = true;
        const frame: HandGestureFrame = {
          detected: true,
          normX,
          normY,
          pinchRatio: 0.18,
          isPinching: true,
          justPinched: true,
          justReleased: false,
          isOpenPalm: false,
          landmarks: null,
        };
        gestureRef.current = frame;
        engine.applyGestureFrame(frame);
      } else if (type === 'move') {
        const frame: HandGestureFrame = {
          detected: true,
          normX,
          normY,
          pinchRatio: pointerDownRef.current ? 0.18 : 0.9,
          isPinching: pointerDownRef.current,
          justPinched: false,
          justReleased: false,
          isOpenPalm: !pointerDownRef.current,
          landmarks: null,
        };
        gestureRef.current = frame;
        engine.applyGestureFrame(frame);
      } else if (type === 'up') {
        const wasDown = pointerDownRef.current;
        pointerDownRef.current = false;
        const frame: HandGestureFrame = {
          detected: true,
          normX,
          normY,
          pinchRatio: 0.95,
          isPinching: false,
          justPinched: false,
          justReleased: wasDown,
          isOpenPalm: true,
          landmarks: null,
        };
        gestureRef.current = frame;
        engine.applyGestureFrame(frame);
      }
    },
    [],
  );

  const handleStart = useCallback((levelIdx: number) => {
    setSelectedLevel(levelIdx);
    engineRef.current?.startGame(levelIdx);
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !soundEngine.isMuted();
    soundEngine.setMuted(nextMuted);
    setMuted(nextMuted);
  }, []);

  const handleRetryCamera = useCallback(() => {
    trackerRef.current?.stop();
    setFallbackPointerEnabled(false);
    startCameraTracking();
  }, [startCameraTracking]);

  const activeBirdInfo = hud.activeBirdKind ? BIRD_LABEL[hud.activeBirdKind] : null;

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#1e2c26]">
      {/* Full-bleed live physics canvas */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        onPointerDown={(e) => handleCanvasPointer('down', e.clientX, e.clientY)}
        onPointerMove={(e) => handleCanvasPointer('move', e.clientX, e.clientY)}
        onPointerUp={(e) => handleCanvasPointer('up', e.clientX, e.clientY)}
        className={`block h-full w-full ${fallbackPointerEnabled ? 'cursor-crosshair' : 'cursor-default'}`}
      />

      {/* Title Screen Overlay */}
      {hud.phase === 'title' && (
        <TitleOverlay
          saveData={saveData}
          selectedLevel={selectedLevel}
          onSelectLevel={(idx) => {
            setSelectedLevel(idx);
            engineRef.current?.loadLevel(idx, 'title');
          }}
          onStart={handleStart}
        />
      )}

      {/* Active Playing World-Matched HUD (keeps >85% viewport unobstructed) */}
      {hud.phase !== 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5">
          {/* Top Perimeter Row */}
          <div className="flex items-start justify-between gap-4">
            {/* Top-Left: Score, Stage & Bird Roster */}
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline gap-4">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-widest text-[#fff1cc] drop-shadow-[0_1px_2px_rgba(24,12,6,0.85)]">
                    Stage {hud.levelIndex + 1} · {hud.levelName}
                  </div>
                  <div
                    data-testid="hud-score"
                    className="font-mono-num text-stroke-warm text-3xl font-bold leading-none text-[#fff6dc] sm:text-4xl"
                  >
                    {hud.score.toLocaleString()}
                  </div>
                </div>

                <div className="hidden sm:block">
                  <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#ffe8b3] drop-shadow-[0_1px_2px_rgba(24,12,6,0.85)]">
                    Best
                  </div>
                  <div className="font-mono-num text-stroke-sm text-lg font-bold leading-none text-[#f7d88b]">
                    {hud.bestScore.toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Live Bird Roster & Remaining Pigs counter */}
              <div className="flex items-center gap-3 text-xs font-bold text-[#fff5dc] drop-shadow-[0_1px_2px_rgba(24,12,6,0.9)]">
                <div className="flex items-center gap-1" aria-label={`Pigs remaining: ${hud.pigsRemaining}`}>
                  <PigTargetIcon size={20} />
                  <span className="font-mono-num text-sm">{hud.pigsRemaining}</span>
                </div>
                <span aria-hidden="true" className="opacity-60">·</span>
                <div className="flex items-center gap-1" aria-label={`Birds queued: ${hud.birdsRemaining.length + (hud.activeBirdKind ? 1 : 0)}`}>
                  {hud.activeBirdKind && (
                    <div className="rounded-md bg-[#3c2314]/80 p-0.5 ring-1 ring-[#f6bd28]">
                      <BirdBadgeIcon kind={hud.activeBirdKind} size={22} />
                    </div>
                  )}
                  {hud.birdsRemaining.map((kind, i) => (
                    <div key={`${kind}-${i}`} className="opacity-90">
                      <BirdBadgeIcon kind={kind} size={20} />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Top-Right: Compact Square Utility Controls */}
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                tabIndex={-1}
                aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleMute();
                }}
                className="btn-wood-game flex h-10 w-10 items-center justify-center rounded-lg text-[#fff2d6] cursor-pointer"
              >
                {muted ? <VolumeX className="h-4.5 w-4.5" /> : <Volume2 className="h-4.5 w-4.5" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Restart level (R)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.restartLevel();
                }}
                className="btn-wood-game flex h-10 w-10 items-center justify-center rounded-lg text-[#fff2d6] cursor-pointer"
              >
                <RotateCcw className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Pause game (P)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.togglePause();
                }}
                className="btn-wood-game flex h-10 w-10 items-center justify-center rounded-lg text-[#fff2d6] cursor-pointer"
              >
                <Pause className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          {/* Bottom Perimeter Row: Live Camera PiP (Bottom-Left) + Active Bird Gesture Cue (Bottom-Right) */}
          <div className="flex items-end justify-between gap-4">
            <CameraPip
              videoRef={videoRef}
              status={cameraStatus}
              errorMessage={cameraError}
              gestureRef={gestureRef}
              handDetected={hud.handDetected}
              handPinching={hud.handPinching}
              collapsed={pipCollapsed}
              fallbackPointerEnabled={fallbackPointerEnabled}
              onToggleCollapsed={() => setPipCollapsed((prev) => !prev)}
              onRetryCamera={handleRetryCamera}
              onEnableFallbackPointer={() => setFallbackPointerEnabled(true)}
            />

            {/* Bottom-right diegetic gesture & bird ability cue */}
            {hud.phase === 'playing' && (
              <div className="hidden max-w-sm text-right sm:block">
                {activeBirdInfo && (
                  <div className="text-stroke-sm text-xs font-extrabold tracking-wide text-[#ffe08a]">
                    {activeBirdInfo.name} · {activeBirdInfo.ability}
                  </div>
                )}
                {hud.gestureHint && (
                  <div
                    data-testid="gesture-hint"
                    className="text-stroke-sm mt-0.5 text-sm font-bold text-[#fff8e8]"
                  >
                    {hud.gestureHint}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pause / Victory / Game Over Modals */}
      <StatusModal
        hud={hud}
        hasNextLevel={hud.levelIndex < LEVELS.length - 1}
        onResume={() => engineRef.current?.togglePause()}
        onRestart={() => engineRef.current?.restartLevel()}
        onNextLevel={() => engineRef.current?.nextLevel()}
        onTitle={() => engineRef.current?.returnToTitle()}
      />
    </main>
  );
}
