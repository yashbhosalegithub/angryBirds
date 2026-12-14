import { Camera, Lock, Play, RotateCcw, Trophy } from 'lucide-react';
import { LEVELS } from '../game/levels';
import type { HudSnapshot, SaveData } from '../game/types';
import { SlingcrestEmblem, StarIcon } from './GameIcons';

interface TitleOverlayProps {
  saveData: SaveData;
  selectedLevel: number;
  onSelectLevel: (idx: number) => void;
  onStart: (levelIdx: number) => void;
}

export function TitleOverlay({
  saveData,
  selectedLevel,
  onSelectLevel,
  onStart,
}: TitleOverlayProps) {
  const activeLevel = LEVELS[selectedLevel] ?? LEVELS[0];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
      {/* Top-left / upper sky calm negative space title lockup */}
      <div className="pointer-events-auto mx-auto mt-2 flex w-full max-w-2xl flex-col items-center text-center sm:mt-6">
        <div className="flex items-center gap-3">
          <SlingcrestEmblem />
          <h1 className="font-display text-stroke-warm text-5xl font-black tracking-tight text-[#fff5dc] sm:text-6xl">
            Slingcrest
          </h1>
        </div>

        <p className="mt-2 max-w-md text-sm font-bold text-[#fff8e6] drop-shadow-[0_2px_4px_rgba(24,12,6,0.88)] sm:text-base">
          Pinch your fingers in front of the camera to pull the slingshot and shatter every fortress.
        </p>

        {/* Primary CTA */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart(selectedLevel);
            }}
            className="btn-primary-game inline-flex items-center gap-2.5 rounded-xl px-7 py-3.5 text-base font-extrabold tracking-wide text-[#fff9ef] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="h-5 w-5" aria-hidden="true" />
            <span>Play Stage {activeLevel.id}</span>
          </button>
        </div>

        {/* 5-Stage Selector Strip */}
        <div
          className="mt-5 flex flex-wrap items-center justify-center gap-2"
          role="group"
          aria-label="Select siege stage"
        >
          {LEVELS.map((lvl, idx) => {
            const locked = idx > saveData.unlockedLevel;
            const progress = saveData.levels[lvl.id];
            const stars = progress?.stars ?? 0;
            const isSelected = idx === selectedLevel;

            return (
              <button
                key={lvl.id}
                type="button"
                disabled={locked}
                aria-label={
                  locked
                    ? `Stage ${lvl.id}: ${lvl.name} (Locked)`
                    : `Select Stage ${lvl.id}: ${lvl.name}`
                }
                aria-pressed={isSelected}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectLevel(idx);
                }}
                className={`flex min-w-[92px] flex-col items-center rounded-xl px-3 py-2 transition-transform whitespace-nowrap shrink-0 ${
                  locked
                    ? 'cursor-not-allowed border-2 border-[#4d3422]/70 bg-[#2d1d13]/75 text-[#a1866e] opacity-75'
                    : isSelected
                      ? 'timber-panel -translate-y-0.5 border-[#f6bd28] text-[#fff6e0] ring-2 ring-[#f6bd28]/70 cursor-pointer'
                      : 'timber-panel text-[#e8d2b0] hover:-translate-y-0.5 cursor-pointer'
                }`}
              >
                <span className="font-mono-num text-xs font-bold">
                  {locked ? (
                    <span className="inline-flex items-center gap-1">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Stage {lvl.id}
                    </span>
                  ) : (
                    `Stage ${lvl.id}`
                  )}
                </span>
                <div className="mt-1 flex items-center gap-0.5">
                  {[1, 2, 3].map((s) => (
                    <StarIcon key={s} filled={!locked && stars >= s} size={14} />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom flat borderless inline control hint */}
      <div className="mx-auto text-center text-xs font-semibold tracking-wide text-[#fff7e6] drop-shadow-[0_1px_2px_rgba(20,10,4,0.9)] sm:text-sm">
        Pinch Thumb &amp; Index to Pull · Release to Launch · Pinch Mid-Air for Special · P Pause
      </div>
    </div>
  );
}

interface StatusModalProps {
  hud: HudSnapshot;
  hasNextLevel: boolean;
  onResume: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onTitle: () => void;
}

export function StatusModal({
  hud,
  hasNextLevel,
  onResume,
  onRestart,
  onNextLevel,
  onTitle,
}: StatusModalProps) {
  if (hud.phase !== 'paused' && hud.phase !== 'victory' && hud.phase !== 'gameover') {
    return null;
  }

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#140c06]/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        hud.phase === 'paused'
          ? 'Game Paused'
          : hud.phase === 'victory'
            ? 'Stage Cleared'
            : 'Stage Failed'
      }
    >
      <div className="parchment-card w-full max-w-md rounded-2xl p-6 text-center text-[#2e1a0d]">
        {hud.phase === 'paused' && (
          <>
            <p className="text-xs font-bold uppercase tracking-widest text-[#7c4d27]">
              Stage {hud.levelIndex + 1} · {hud.levelName}
            </p>
            <h2 className="font-display mt-1 text-3xl font-black text-[#2e1a0d]">
              Paused
            </h2>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#c8a97e] bg-[#f7ead0] px-3 py-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#7c4d27]">
                  Score
                </div>
                <div className="font-mono-num text-xl font-bold text-[#2e1a0d]">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-[#c8a97e] bg-[#f7ead0] px-3 py-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#7c4d27]">
                  Pigs Left
                </div>
                <div className="font-mono-num text-xl font-bold text-[#2e1a0d]">
                  {hud.pigsRemaining} / {hud.totalPigs}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onResume();
                }}
                className="btn-primary-game inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold text-[#fff8ee] whitespace-nowrap cursor-pointer"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                Resume
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onRestart();
                  }}
                  className="btn-wood-game inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold text-[#fff4de] whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Restart
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onTitle();
                  }}
                  className="btn-wood-game inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold text-[#fff4de] whitespace-nowrap cursor-pointer"
                >
                  Title Menu
                </button>
              </div>
            </div>
          </>
        )}

        {hud.phase === 'victory' && (
          <>
            <div className="mx-auto flex items-center justify-center gap-2">
              {[1, 2, 3].map((s) => (
                <div key={s} className={s === 2 ? '-translate-y-2 scale-115' : ''}>
                  <StarIcon filled={hud.starsEarned >= s} size={46} />
                </div>
              ))}
            </div>

            <p className="mt-3 text-xs font-bold uppercase tracking-widest text-[#7c4d27]">
              Stage {hud.levelIndex + 1} · {hud.levelName}
            </p>
            <h2 className="font-display mt-0.5 text-3xl font-black text-[#2e1a0d]">
              Fortress Cleared!
            </h2>

            <div className="mt-5 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-[#c8a97e] bg-[#f7ead0] px-2.5 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#7c4d27]">
                  Score
                </div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#2e1a0d]">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-[#c8a97e] bg-[#f7ead0] px-2.5 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#7c4d27]">
                  Bird Bonus
                </div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#2c6b1c]">
                  +{hud.birdBonus.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-[#c8a97e] bg-[#f7ead0] px-2.5 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#7c4d27]">
                  Best
                </div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#7c4d27]">
                  {hud.bestScore.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (hasNextLevel) {
                    onNextLevel();
                  } else {
                    onRestart();
                  }
                }}
                className="btn-primary-game inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold text-[#fff8ee] whitespace-nowrap cursor-pointer"
              >
                <Trophy className="h-4 w-4" aria-hidden="true" />
                {hasNextLevel ? 'Next Stage' : 'Play Final Stage Again'}
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onRestart();
                  }}
                  className="btn-wood-game inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold text-[#fff4de] whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Replay
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onTitle();
                  }}
                  className="btn-wood-game inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold text-[#fff4de] whitespace-nowrap cursor-pointer"
                >
                  Stage Select
                </button>
              </div>
            </div>
          </>
        )}

        {hud.phase === 'gameover' && (
          <>
            <p className="text-xs font-bold uppercase tracking-widest text-[#94311c]">
              Stage {hud.levelIndex + 1} · {hud.levelName}
            </p>
            <h2 className="font-display mt-1 text-3xl font-black text-[#2e1a0d]">
              Out of Birds
            </h2>
            <p className="mt-1 text-sm font-medium text-[#5c3a21]">
              {hud.pigsRemaining} {hud.pigsRemaining === 1 ? 'pig' : 'pigs'} still holding the fortress.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-[#c8a97e] bg-[#f7ead0] px-2.5 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#7c4d27]">
                  Score
                </div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#2e1a0d]">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-[#c8a97e] bg-[#f7ead0] px-2.5 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#7c4d27]">
                  Best
                </div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#7c4d27]">
                  {hud.bestScore.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-[#c8a97e] bg-[#f7ead0] px-2.5 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#7c4d27]">
                  Pigs Left
                </div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#94311c]">
                  {hud.pigsRemaining} / {hud.totalPigs}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="btn-primary-game inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold text-[#fff8ee] whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Try Again
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTitle();
                }}
                className="btn-wood-game inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold text-[#fff4de] whitespace-nowrap cursor-pointer"
              >
                Stage Select
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
