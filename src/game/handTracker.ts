import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import {
  computePinchMidpoint,
  computePinchRatio,
  smoothPoint,
  updatePinchState,
} from './gestureMath';
import type { CameraStatus, HandGestureFrame, HandLandmarkPoint, Vec2 } from './types';

const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export const EMPTY_GESTURE_FRAME: HandGestureFrame = {
  detected: false,
  normX: 0.25,
  normY: 0.55,
  pinchRatio: 1.5,
  isPinching: false,
  justPinched: false,
  justReleased: false,
  isOpenPalm: false,
  landmarks: null,
};

export interface HandTrackerCallbacks {
  onStatus: (status: CameraStatus, message?: string) => void;
  onFrame: (frame: HandGestureFrame) => void;
}

export class WebcamHandTracker {
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private landmarker: HandLandmarker | null = null;
  private rafId: number | null = null;
  private running = false;
  private lastVideoTime = -1;
  private smoothedPos: Vec2 | null = null;
  private wasPinching = false;
  private missedFrames = 0;
  private callbacks: HandTrackerCallbacks;

  constructor(callbacks: HandTrackerCallbacks) {
    this.callbacks = callbacks;
  }

  public getVideoElement(): HTMLVideoElement | null {
    return this.video;
  }

  public async start(videoElement: HTMLVideoElement): Promise<void> {
    if (this.running) return;
    this.video = videoElement;
    this.callbacks.onStatus('requesting', 'Requesting camera permission...');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.callbacks.onStatus(
        'unavailable',
        'Camera API is not available in this browser.',
      );
      return;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });

      videoElement.srcObject = this.stream;
      videoElement.muted = true;
      videoElement.playsInline = true;
      await videoElement.play();
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.callbacks.onStatus(
          'denied',
          'Camera permission was denied. Allow webcam access to play with hand gestures.',
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        this.callbacks.onStatus(
          'unavailable',
          'No webcam detected on this device.',
        );
      } else {
        this.callbacks.onStatus(
          'error',
          'Could not start webcam stream.',
        );
      }
      return;
    }

    this.callbacks.onStatus('loading-model', 'Loading hand tracking model...');

    try {
      if (!this.landmarker) {
        const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
        try {
          this.landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          });
        } catch {
          // Graceful CPU fallback when WebGL delegate isn't available
          this.landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          });
        }
      }
    } catch {
      this.callbacks.onStatus(
        'error',
        'Hand tracking model failed to load. Check network connectivity and retry.',
      );
      return;
    }

    this.running = true;
    this.missedFrames = 0;
    this.wasPinching = false;
    this.smoothedPos = null;
    this.callbacks.onStatus('ready', 'Hand tracking active');
    this.loop();
  }

  private loop = (): void => {
    if (!this.running || !this.video || !this.landmarker) return;

    const video = this.video;
    if (video.readyState >= 2 && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      const nowMs = performance.now();

      try {
        const result = this.landmarker.detectForVideo(video, nowMs);
        if (result.landmarks && result.landmarks.length > 0) {
          this.missedFrames = 0;
          // Mirror X so moving your real hand right moves the reticle right
          const mirrored: HandLandmarkPoint[] = result.landmarks[0].map((pt) => ({
            x: 1 - pt.x,
            y: pt.y,
            z: pt.z,
          }));

          const pinchRatio = computePinchRatio(mirrored);
          const isPinching = updatePinchState(this.wasPinching, pinchRatio);
          const justPinched = !this.wasPinching && isPinching;
          const justReleased = this.wasPinching && !isPinching;
          this.wasPinching = isPinching;

          const rawMid = computePinchMidpoint(mirrored);
          // Slight ergonomic expansion so you don't have to reach extreme camera corners
          const mapped: Vec2 = {
            x: Math.max(0.02, Math.min(0.98, (rawMid.x - 0.12) / 0.76)),
            y: Math.max(0.04, Math.min(0.96, (rawMid.y - 0.1) / 0.8)),
          };
          const smooth = smoothPoint(this.smoothedPos, mapped);
          this.smoothedPos = smooth;

          const isOpenPalm = pinchRatio > 0.78;

          this.callbacks.onFrame({
            detected: true,
            normX: smooth.x,
            normY: smooth.y,
            pinchRatio,
            isPinching,
            justPinched,
            justReleased,
            isOpenPalm,
            landmarks: mirrored,
          });
        } else {
          this.missedFrames++;
          // Brief grace window (5 frames) so a 1-frame flicker doesn't accidentally fire the slingshot
          if (this.missedFrames > 5) {
            const justReleased = this.wasPinching;
            this.wasPinching = false;
            this.smoothedPos = null;
            this.callbacks.onFrame({
              ...EMPTY_GESTURE_FRAME,
              justReleased,
            });
          }
        }
      } catch {
        // Ignore occasional single-frame inference glitches
      }
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    this.wasPinching = false;
    this.smoothedPos = null;
  }

  public dispose(): void {
    this.stop();
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
  }
}
