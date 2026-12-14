import type { BirdKind } from '../game/types';

export function SlingcrestEmblem() {
  return (
    <svg
      viewBox="0 0 112 72"
      className="h-14 w-22 shrink-0 drop-shadow-[0_4px_6px_rgba(24,12,6,0.45)]"
      aria-hidden="true"
    >
      {/* Carved Y-Slingshot silhouette */}
      <path
        d="M56 66 L56 40 C56 32 42 22 36 10 M56 40 C56 32 70 22 76 10"
        fill="none"
        stroke="#2c160b"
        strokeWidth="12"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M56 66 L56 40 C56 32 42 22 36 10 M56 40 C56 32 70 22 76 10"
        fill="none"
        stroke="#8d562d"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Rubber band arc */}
      <path
        d="M36 14 Q56 26 76 14"
        fill="none"
        stroke="#3b1d10"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      {/* Crest Cardinal perched above fork */}
      <circle cx="56" cy="24" r="13" fill="#d93824" stroke="#2a130b" strokeWidth="2.8" />
      <ellipse cx="57" cy="30" rx="7.5" ry="4" fill="#f7e4c6" />
      <circle cx="58" cy="22" r="3" fill="#ffffff" stroke="#1e100a" strokeWidth="1.2" />
      <circle cx="63" cy="22" r="2.7" fill="#ffffff" stroke="#1e100a" strokeWidth="1.2" />
      <circle cx="59" cy="22" r="1.2" fill="#140d0a" />
      <circle cx="63.6" cy="22" r="1.1" fill="#140d0a" />
      <path d="M54 18 L61 20.2 M66.5 18 L60.5 20.2" stroke="#1f110b" strokeWidth="2.4" strokeLinecap="round" />
      <polygon points="60,24 70,26.5 60,29.5" fill="#f5b324" stroke="#5c3408" strokeWidth="1.4" />
    </svg>
  );
}

export function BirdBadgeIcon({
  kind,
  size = 28,
}: {
  kind: BirdKind;
  size?: number;
}) {
  if (kind === 'falcon') {
    return (
      <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
        <path
          d="M16 4 L28 26 Q16 29 4 26 Z"
          fill="#f2aa1d"
          stroke="#2c1608"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <ellipse cx="16" cy="24" rx="7" ry="2.6" fill="#fff1c7" />
        <circle cx="17.5" cy="17" r="2.4" fill="#fff" stroke="#241208" strokeWidth="1" />
        <circle cx="21.5" cy="17" r="2.1" fill="#fff" stroke="#241208" strokeWidth="1" />
        <circle cx="18.2" cy="17" r="1" fill="#180e0a" />
        <circle cx="22" cy="17" r="0.9" fill="#180e0a" />
        <polygon points="19,19.5 26,21 19,23" fill="#e67e17" stroke="#4d2604" strokeWidth="1.1" />
      </svg>
    );
  }

  const fill =
    kind === 'bomb' ? '#2c3038' : kind === 'trio' ? '#3687e8' : '#d93824';
  const belly = kind === 'bomb' ? '#5d626e' : '#f7e5c8';

  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      {kind === 'bomb' && (
        <>
          <path d="M16 7 Q18 2 22 2" fill="none" stroke="#c9a66b" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="23" cy="2.5" r="2.5" fill="#ffbe3b" />
        </>
      )}
      <circle cx="16" cy="17" r="11" fill={fill} stroke="#24130b" strokeWidth="2.4" />
      <ellipse cx="16.5" cy="23" rx="6.5" ry="3.2" fill={belly} />
      <circle cx="17.5" cy="15.5" r="2.5" fill="#fff" stroke="#1e100a" strokeWidth="1.1" />
      <circle cx="21.8" cy="15.5" r="2.2" fill="#fff" stroke="#1e100a" strokeWidth="1.1" />
      <circle cx="18.2" cy="15.5" r="1.1" fill="#120c0a" />
      <circle cx="22.3" cy="15.5" r="1" fill="#120c0a" />
      <polygon points="19.5,17.8 27,19.6 19.5,21.8" fill="#f5b324" stroke="#5c3408" strokeWidth="1.1" />
    </svg>
  );
}

export function StarIcon({
  filled,
  size = 24,
}: {
  filled: boolean;
  size?: number;
}) {
  return (
    <svg viewBox="0 0 28 28" width={size} height={size} aria-hidden="true">
      <path
        d="M14 2.5 L17.6 9.8 L25.6 10.9 L19.8 16.5 L21.2 24.5 L14 20.7 L6.8 24.5 L8.2 16.5 L2.4 10.9 L10.4 9.8 Z"
        fill={filled ? '#f6bd28' : '#4a311e'}
        stroke={filled ? '#6b3f08' : '#2b190d'}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {filled && (
        <path
          d="M14 5.2 L16.3 10 L21.4 10.8"
          fill="none"
          stroke="#fff3b0"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function PigTargetIcon({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 28 28" width={size} height={size} aria-hidden="true">
      <circle cx="8" cy="7.5" r="3" fill="#7fc241" stroke="#2d5210" strokeWidth="1.6" />
      <circle cx="20" cy="7.5" r="3" fill="#7fc241" stroke="#2d5210" strokeWidth="1.6" />
      <circle cx="14" cy="15" r="10" fill="#8fd44a" stroke="#2d5210" strokeWidth="2" />
      <circle cx="10" cy="14" r="2.2" fill="#fff" stroke="#2d5210" strokeWidth="1" />
      <circle cx="18" cy="14" r="2.2" fill="#fff" stroke="#2d5210" strokeWidth="1" />
      <circle cx="10" cy="14" r="1" fill="#18220f" />
      <circle cx="18" cy="14" r="1" fill="#18220f" />
      <ellipse cx="14" cy="17.2" rx="3.8" ry="2.8" fill="#ace55e" stroke="#2d5210" strokeWidth="1.3" />
      <circle cx="12.6" cy="17.2" r="0.9" fill="#233d0c" />
      <circle cx="15.4" cy="17.2" r="0.9" fill="#233d0c" />
    </svg>
  );
}
