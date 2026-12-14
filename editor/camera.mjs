const CAMERA_POSE_KEYS = Object.freeze(['yaw', 'pitch', 'x', 'y', 'z', 'focusDistance']);
const CAMERA_DEFAULT_POSE = Object.freeze({yaw: 0, pitch: 0, x: 0, y: 0, z: 3.2, focusDistance: 3.02});
const CAMERA_DEFAULT_LAG = 0.22;
const CAMERA_MIN_LAG = 0.035;
const CAMERA_MAX_STEP = 0.05;
const CAMERA_EPSILON = 1e-5;

function cameraCopyPose(pose) {
  return Object.fromEntries(CAMERA_POSE_KEYS.map(key => [key, pose[key]]));
}

function cameraValidPose(value) {
  if (!value || typeof value !== 'object') return null;
  const pose = {};
  for (const key of CAMERA_POSE_KEYS) {
    const component = Number(value[key]);
    if (!Number.isFinite(component)) return null;
    pose[key] = component;
  }
  return pose;
}

function cameraSafeLag(value) {
  const lag = Number(value);
  return Number.isFinite(lag) && lag > 0 ? Math.max(CAMERA_MIN_LAG, lag) : CAMERA_DEFAULT_LAG;
}

function cameraSpeedOrError(current, target, velocity) {
  return Math.max(...CAMERA_POSE_KEYS.map(key => Math.abs(target[key] - current[key])), ...CAMERA_POSE_KEYS.map(key => Math.abs(velocity[key])));
}

/** Critically damped camera pose controller in the existing world units. */
export class CameraRig {
  constructor(initial = CAMERA_DEFAULT_POSE) {
    const pose = cameraValidPose(initial) || cameraCopyPose(CAMERA_DEFAULT_POSE);
    this._current = pose;
    this._target = cameraCopyPose(pose);
    this._velocity = Object.fromEntries(CAMERA_POSE_KEYS.map(key => [key, 0]));
  }

  /** Explicit startup/manual seek: move immediately and clear stored velocity. */
  snap(target) {
    const pose = cameraValidPose(target);
    if (!pose) return this.current();
    this._current = pose;
    this._target = cameraCopyPose(pose);
    for (const key of CAMERA_POSE_KEYS) this._velocity[key] = 0;
    return this.current();
  }

  /** Advance an analytic critically damped spring; target changes never teleport. */
  step(target, dt, lag = CAMERA_DEFAULT_LAG) {
    const pose = cameraValidPose(target);
    const rawDt = Number(dt);
    if (!pose || !Number.isFinite(rawDt)) return this.current();
    this._target = pose;
    const step = Math.min(CAMERA_MAX_STEP, Math.max(0, rawDt));
    if (step === 0) return this.current();
    const omega = 2 / cameraSafeLag(lag);
    const decay = Math.exp(-omega * step);
    for (const key of CAMERA_POSE_KEYS) {
      const offset = this._current[key] - this._target[key];
      const velocity = this._velocity[key];
      const coefficient = velocity + omega * offset;
      this._current[key] = this._target[key] + (offset + coefficient * step) * decay;
      this._velocity[key] = (velocity - omega * coefficient * step) * decay;
    }
    return this.current();
  }

  current() {
    return cameraCopyPose(this._current);
  }

  velocity() {
    return cameraCopyPose(this._velocity);
  }

  get moving() {
    return cameraSpeedOrError(this._current, this._target, this._velocity) > CAMERA_EPSILON;
  }
}

export const cameraPoseKeys = CAMERA_POSE_KEYS;
export const cameraDefaults = CAMERA_DEFAULT_POSE;
