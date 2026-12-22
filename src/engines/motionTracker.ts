/**
 * AirBeat — On-device motion tracking (MediaPipe Tasks Vision, local WASM + models, GPU → CPU fallback)
 * Hands: 21 landmarks × 2 hands. Body (optional): knees/ankles for foot pedals.
 * Zero frames leave the device.
 *
 * © 2026 Igor Cedeno, Quintana Roo, Mexico. All Rights Reserved.
 */
import type { HandLandmarker as HandLandmarkerT, PoseLandmarker as PoseLandmarkerT } from '@mediapipe/tasks-vision';

export interface P2 {
  x: number;
  y: number;
}

export interface TrackedHand {
  label: 'Left' | 'Right';
  landmarks: P2[];
  score: number;
}

export interface TrackedBody {
  leftKnee: P2 | null;
  rightKnee: P2 | null;
  leftWrist: P2 | null;
  rightWrist: P2 | null;
}

export interface TrackFrame {
  hands: TrackedHand[];
  body: TrackedBody | null;
  fresh: boolean;
}

export type TrackerState = 'idle' | 'loading' | 'ready' | 'error';

/**
 * index   – the index finger IS the drumstick; its fingertip is the stick tip (default)
 * fingers – every finger is a stick; all five fingertips hit (hand drums, kalimba, marimba runs)
 * stick   – long virtual drumstick extending out of the fist
 * palm    – palm centre (slaps)
 */
export type StrikeMode = 'index' | 'fingers' | 'palm' | 'stick';

export interface StrikeTip {
  /** the hitting point (stick tip) */
  tip: P2;
  /** butt of the stick (finger knuckle) – used to draw the finger as a drumstick */
  base: P2 | null;
  /** stable id suffix */
  key: string;
}

const FINGERS: Array<[tip: number, base: number, key: string]> = [
  [8, 5, 'i'],
  [12, 9, 'm'],
  [16, 13, 'r'],
  [20, 17, 'p'],
  [4, 2, 't'],
];

/** All hitting points of a hand for a strike mode */
export function strikeTips(lm: P2[], mode: StrikeMode, aspect: number): StrikeTip[] {
  if (mode === 'index') return [{ tip: lm[8], base: lm[5], key: 'i' }];
  if (mode === 'fingers') return FINGERS.map(([t, b, k]) => ({ tip: lm[t], base: lm[b], key: k }));
  if (mode === 'stick') return [{ tip: strikePoint(lm, 'stick', aspect), base: lm[9], key: 's' }];
  return [{ tip: strikePoint(lm, 'palm', aspect), base: null, key: 'p' }];
}

/** The point that "hits" for each strike mode (display-space, normalized 0..1) */
export function strikePoint(lm: P2[], mode: StrikeMode, aspect: number): P2 {
  if (mode === 'index' || mode === 'fingers') return lm[8];
  const palm = {
    x: (lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5,
    y: (lm[0].y + lm[5].y + lm[9].y + lm[13].y + lm[17].y) / 5,
  };
  if (mode === 'palm') return palm;
  // virtual drumstick: extends from wrist through the middle knuckle, ~2.4× hand length
  const dx = (lm[9].x - lm[0].x) * aspect;
  const dy = lm[9].y - lm[0].y;
  const len = Math.hypot(dx, dy) || 1e-3;
  const stickLen = len * 2.4;
  return { x: lm[9].x + ((dx / len) * stickLen) / aspect, y: lm[9].y + (dy / len) * stickLen };
}

export function palmCenter(lm: P2[]): P2 {
  return { x: (lm[0].x + lm[9].x) / 2, y: (lm[0].y + lm[9].y) / 2 };
}

export class MotionTracker {
  private hand: HandLandmarkerT | null = null;
  private pose: PoseLandmarkerT | null = null;
  private vision: unknown = null;
  private lastVideoTime = -1;
  private last: TrackFrame = { hands: [], body: null, fresh: false };
  private poseLoading: Promise<void> | null = null;
  state: TrackerState = 'idle';
  delegate: 'GPU' | 'CPU' | '' = '';

  async init(): Promise<void> {
    if (this.hand) return;
    this.state = 'loading';
    try {
      const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
      this.vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      const opts = (delegate: 'GPU' | 'CPU') => ({
        baseOptions: { modelAssetPath: '/mediapipe/hand_landmarker.task', delegate },
        runningMode: 'VIDEO' as const,
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
      try {
        this.hand = await HandLandmarker.createFromOptions(this.vision as never, opts('GPU'));
        this.delegate = 'GPU';
      } catch {
        this.hand = await HandLandmarker.createFromOptions(this.vision as never, opts('CPU'));
        this.delegate = 'CPU';
      }
      this.state = 'ready';
    } catch (e) {
      console.error('[AirBeat] hand tracker failed', e);
      this.state = 'error';
      throw e;
    }
  }

  /** Lazy-load body pose (for foot pedals) only when the user enables it */
  async enablePose(): Promise<void> {
    if (this.pose) return;
    if (this.poseLoading) return this.poseLoading;
    this.poseLoading = (async () => {
      const { PoseLandmarker } = await import('@mediapipe/tasks-vision');
      const opts = (delegate: 'GPU' | 'CPU') => ({
        baseOptions: { modelAssetPath: '/mediapipe/pose_landmarker_lite.task', delegate },
        runningMode: 'VIDEO' as const,
        numPoses: 1,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
      try {
        this.pose = await PoseLandmarker.createFromOptions(this.vision as never, opts('GPU'));
      } catch {
        this.pose = await PoseLandmarker.createFromOptions(this.vision as never, opts('CPU'));
      }
    })();
    return this.poseLoading;
  }

  get poseReady() {
    return !!this.pose;
  }

  detect(video: HTMLVideoElement, nowMs: number, mirrored: boolean, usePose: boolean): TrackFrame {
    if (!this.hand || video.readyState < 2 || !video.videoWidth) return { ...this.last, fresh: false };
    if (video.currentTime === this.lastVideoTime) return { ...this.last, fresh: false };
    this.lastVideoTime = video.currentTime;
    const mx = (x: number) => (mirrored ? 1 - x : x);
    try {
      const res = this.hand.detectForVideo(video, nowMs);
      const hands: TrackedHand[] = (res.landmarks ?? []).map((lm, i) => {
        const cat = res.handednesses?.[i]?.[0];
        // MediaPipe labels assume a selfie-flipped input; we feed the raw camera frame, so swap
        // to get the player's anatomical hand.
        const label: 'Left' | 'Right' = cat?.categoryName === 'Left' ? 'Right' : 'Left';
        return { label, score: cat?.score ?? 0.9, landmarks: lm.map((p) => ({ x: mx(p.x), y: p.y })) };
      });
      // de-duplicate identical labels (MediaPipe occasionally labels both hands the same)
      if (hands.length === 2 && hands[0].label === hands[1].label) {
        const [a, b] = hands[0].landmarks[0].x < hands[1].landmarks[0].x ? [hands[0], hands[1]] : [hands[1], hands[0]];
        a.label = mirrored ? 'Left' : 'Right';
        b.label = mirrored ? 'Right' : 'Left';
      }
      let body: TrackedBody | null = null;
      if (usePose && this.pose) {
        const pr = this.pose.detectForVideo(video, nowMs);
        const p = pr.landmarks?.[0];
        if (p) {
          const pick = (i: number) => (p[i] && (p[i].visibility ?? 1) > 0.4 ? { x: mx(p[i].x), y: p[i].y } : null);
          // indices: 25 left knee, 26 right knee, 15/16 wrists (MediaPipe = subject's own left/right)
          body = { leftKnee: pick(25), rightKnee: pick(26), leftWrist: pick(15), rightWrist: pick(16) };
        }
      }
      this.last = { hands, body, fresh: true };
      return this.last;
    } catch {
      return { ...this.last, fresh: false };
    }
  }

  close() {
    try {
      this.hand?.close();
      this.pose?.close();
    } catch {
      /* noop */
    }
    this.hand = null;
    this.pose = null;
  }
}
