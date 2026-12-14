import { useEffect, useRef } from 'react';
import { Camera, CameraOff, Hand, MousePointer2, RefreshCw } from 'lucide-react';
import type { CameraStatus, HandGestureFrame } from '../game/types';

// Standard MediaPipe 21-landmark hand bone connections
const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

interface CameraPipProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  status: CameraStatus;
  errorMessage: string;
  gestureRef: React.MutableRefObject<HandGestureFrame>;
  handDetected: boolean;
  handPinching: boolean;
  collapsed: boolean;
  fallbackPointerEnabled: boolean;
  onToggleCollapsed: () => void;
  onRetryCamera: () => void;
  onEnableFallbackPointer: () => void;
}

export function CameraPip({
  videoRef,
  status,
  errorMessage,
  gestureRef,
  handDetected,
  handPinching,
  collapsed,
  fallbackPointerEnabled,
  onToggleCollapsed,
  onRetryCamera,
  onEnableFallbackPointer,
}: CameraPipProps) {
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Lightweight 30fps skeleton overlay draw over the mirrored webcam feed
  useEffect(() => {
    if (collapsed || status !== 'ready') return;
    let rafId = 0;

    const drawOverlay = () => {
      const canvas = overlayCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          const frame = gestureRef.current;
          if (frame.detected && frame.landmarks) {
            const pts = frame.landmarks;
            const w = canvas.width;
            const h = canvas.height;

            // Draw skeletal connections
            ctx.strokeStyle = frame.isPinching
              ? 'rgba(255, 196, 61, 0.92)'
              : 'rgba(255, 244, 214, 0.78)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (const [a, b] of HAND_CONNECTIONS) {
              ctx.moveTo(pts[a].x * w, pts[a].y * h);
              ctx.lineTo(pts[b].x * w, pts[b].y * h);
            }
            ctx.stroke();

            // Draw subtle joints
            ctx.fillStyle = '#fff3d1';
            for (let i = 0; i < pts.length; i++) {
              ctx.beginPath();
              ctx.arc(pts[i].x * w, pts[i].y * h, i === 4 || i === 8 ? 4.2 : 2.1, 0, Math.PI * 2);
              ctx.fill();
            }

            // Highlight thumb (#4) & index (#8) pinch bridge
            const thumb = pts[4];
            const index = pts[8];
            const mx = ((thumb.x + index.x) * 0.5) * w;
            const my = ((thumb.y + index.y) * 0.5) * h;

            ctx.strokeStyle = frame.isPinching ? '#ef4426' : '#f5b82e';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(thumb.x * w, thumb.y * h);
            ctx.lineTo(index.x * w, index.y * h);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(mx, my, frame.isPinching ? 11 : 7, 0, Math.PI * 2);
            ctx.strokeStyle = frame.isPinching ? '#ff5938' : '#ffe082';
            ctx.lineWidth = 2.4;
            ctx.stroke();
          }
        }
      }
      rafId = requestAnimationFrame(drawOverlay);
    };

    rafId = requestAnimationFrame(drawOverlay);
    return () => cancelAnimationFrame(rafId);
  }, [collapsed, status, gestureRef]);

  const cameraFailed = status === 'denied' || status === 'unavailable' || status === 'error';

  const statusText =
    status === 'ready'
      ? handPinching
        ? 'Pinched · Pull to Aim'
        : handDetected
          ? 'Hand Ready · Pinch to Pull'
          : 'Show Hand to Camera'
      : status === 'requesting'
        ? 'Allow Camera Access'
        : status === 'loading-model'
          ? 'Loading Hand Tracker...'
          : fallbackPointerEnabled
            ? 'Pointer Practice Mode'
            : 'Camera Unavailable';

  return (
    <div className="pointer-events-auto flex flex-col items-start gap-2">
      {/* Keep video element mounted so stream never drops when collapsed */}
      <div
        className={`timber-panel overflow-hidden rounded-xl transition-all duration-200 ${
          collapsed ? 'h-0 w-0 border-0 opacity-0 pointer-events-none' : 'w-[220px] sm:w-[244px]'
        }`}
      >
        <div className="relative aspect-[4/3] w-full bg-[#1a130e]">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full -scale-x-100 object-cover ${
              status === 'ready' ? 'opacity-95' : 'opacity-20'
            }`}
          />
          <canvas
            ref={overlayCanvasRef}
            width={244}
            height={183}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {/* Loading or Error state scrim inside PiP */}
          {status !== 'ready' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#1c130d]/88 px-3 text-center">
              {cameraFailed ? (
                <>
                  <CameraOff className="h-5 w-5 text-[#f4b06a]" aria-hidden="true" />
                  <p className="text-[11px] leading-snug text-[#f4e4cb]">
                    {errorMessage || 'Camera could not start.'}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onRetryCamera();
                      }}
                      className="btn-wood-game inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold text-[#fff3dc] whitespace-nowrap"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      Retry Camera
                    </button>
                    {!fallbackPointerEnabled && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onEnableFallbackPointer();
                        }}
                        className="btn-primary-game inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold text-[#fff8ee] whitespace-nowrap"
                      >
                        <MousePointer2 className="h-3 w-3" aria-hidden="true" />
                        Use Mouse
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <Camera className="h-5 w-5 text-[#f4c66a]" aria-hidden="true" />
                  <p className="text-xs font-medium text-[#f5e6cf]">{statusText}</p>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer strip inside timber monitor */}
        <div className="flex items-center justify-between gap-2 border-t border-[#754a29]/60 bg-[#2b190f] px-2.5 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <Hand
              className={`h-3.5 w-3.5 shrink-0 ${
                handPinching
                  ? 'text-[#ff6a45]'
                  : handDetected
                    ? 'text-[#8ad653]'
                    : 'text-[#d9b88c]'
              }`}
              aria-hidden="true"
            />
            <span className="truncate text-[11px] font-semibold tracking-wide text-[#f7e7cc]">
              {statusText}
            </span>
          </div>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Hide hand camera monitor"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCollapsed();
            }}
            className="text-[11px] font-semibold text-[#d9b88c] hover:text-[#fff2d6] whitespace-nowrap shrink-0"
          >
            Hide
          </button>
        </div>
      </div>

      {collapsed && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Show hand camera monitor"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleCollapsed();
          }}
          className="timber-panel inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-[#fdf2dc] hover:brightness-110 whitespace-nowrap"
        >
          <Camera className="h-4 w-4 text-[#f5b83b]" aria-hidden="true" />
          <span>{statusText}</span>
        </button>
      )}
    </div>
  );
}
