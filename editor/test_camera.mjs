import assert from 'node:assert/strict';
import {CameraRig, cameraDefaults, cameraPoseKeys} from './camera.mjs';

const close = (actual, expected, epsilon = 1e-10) => assert(Math.abs(actual - expected) <= epsilon, `${actual} !== ${expected}`);
const finitePose = pose => cameraPoseKeys.every(key => Number.isFinite(pose[key]));
const pose = (x = 0, y = 0, z = 3.2) => ({yaw: 0, pitch: 0, x, y, z, focusDistance: 3.02});

assert.deepEqual(new CameraRig().current(), cameraDefaults);
assert.deepEqual(Object.keys(cameraDefaults).sort(), [...cameraPoseKeys].sort());

// A target change never teleports or clears the spring velocity.
const rig = new CameraRig();
const first = rig.step(pose(1), 1 / 60);
assert(first.x > 0 && first.x < 1);
assert(rig.velocity().x > 0);
assert(rig.moving);

// The first step matches the closed-form critically damped solution.
const dt = 0.02, lag = 0.22, omega = 2 / lag, decay = Math.exp(-omega * dt);
const expectedX = 1 + (-1 + (-omega) * dt) * decay;
const expectedVelocity = (0 - omega * (-omega) * dt) * decay;
const exact = new CameraRig();
exact.step(pose(1), dt, lag);
close(exact.current().x, expectedX);
close(exact.velocity().x, expectedVelocity);

// Zero dt preserves the current pose and velocity while retaining the target.
const beforeZero = exact.current(), velocityBeforeZero = exact.velocity();
exact.step(pose(0.5), 0);
assert.deepEqual(exact.current(), beforeZero);
assert.deepEqual(exact.velocity(), velocityBeforeZero);
assert(exact.moving);

// Invalid targets/dt are ignored; they cannot reset the camera to an origin.
const beforeInvalid = exact.current(), velocityBeforeInvalid = exact.velocity();
exact.step({...pose(99), z: NaN}, 1 / 60);
exact.step(pose(99), NaN);
assert.deepEqual(exact.current(), beforeInvalid);
assert.deepEqual(exact.velocity(), velocityBeforeInvalid);
assert(finitePose(exact.current()) && finitePose(exact.velocity()));

// Explicit snapping is the only operation that resets pose and velocity.
exact.snap(pose(0.25, -0.1, 3.05));
assert.deepEqual(exact.current(), pose(0.25, -0.1, 3.05));
assert.deepEqual(exact.velocity(), {yaw: 0, pitch: 0, x: 0, y: 0, z: 0, focusDistance: 0});
assert(!exact.moving);

// Input snapshots are copies, not aliases into controller state.
const currentSnapshot = exact.current(), velocitySnapshot = exact.velocity();
currentSnapshot.x = 99;
velocitySnapshot.x = 99;
assert.notEqual(exact.current().x, 99);
assert.notEqual(exact.velocity().x, 99);

// Over several seconds the spring returns to rest at its target.
const settling = new CameraRig();
settling.step(pose(0.8, 0.2, 3.5), 1 / 60);
for (let i = 0; i < 600; i++) settling.step(pose(), 1 / 120);
assert(!settling.moving);
assert(Math.abs(settling.current().x) < 1e-5 && Math.abs(settling.current().y) < 1e-5);

// 120 ms target jumps remain finite and produce bounded frame-to-frame velocity changes.
for (const hz of [30, 60, 120]) {
  const sample = new CameraRig();
  let previousVelocity = sample.velocity(), maxJump = 0;
  for (let frame = 0; frame < hz * 2; frame++) {
    const targetIndex = Math.floor((frame / hz) / 0.12);
    const target = pose(targetIndex % 2 ? 0.8 : -0.8, targetIndex % 3 ? 0.18 : -0.18, 3.2 + (targetIndex % 4) * 0.04);
    sample.step(target, 1 / hz);
    const nextVelocity = sample.velocity();
    const jump = Math.max(...cameraPoseKeys.map(key => Math.abs(nextVelocity[key] - previousVelocity[key])));
    maxJump = Math.max(maxJump, jump);
    assert(finitePose(sample.current()) && finitePose(nextVelocity));
    previousVelocity = nextVelocity;
  }
  assert(maxJump < 4, `unbounded ${hz} Hz velocity jump: ${maxJump}`);
}

console.log(JSON.stringify({keys: cameraPoseKeys.length, defaultZ: cameraDefaults.z, boundedHz: [30, 60, 120], copySafe: true}));
