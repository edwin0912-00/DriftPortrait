import assert from 'node:assert/strict';
import {DEFAULT_DYNAMICS, integrateParticle, physicsGLSL} from './physics.mjs';

assert.equal(typeof physicsGLSL, 'string');
assert(!physicsGLSL.includes('#version'));
assert(!physicsGLSL.includes('precision '));
assert(!/\bactive\b/.test(physicsGLSL), 'active is reserved in GLSL ES');
for (const declaration of [
  'uniform sampler2D currentPositions',
  'uniform sampler2D currentVelocities',
  'uniform sampler2D homePositions',
  'uniform int particleCount',
  'uniform int layerCount',
  'uniform vec4 dynamics',
  'uniform vec4 ruleControls',
  'uniform vec4 ruleExtras',
  'uniform vec3 modeState',
  'uniform vec3 seedState',
  'layout(location=0) out vec4 nextPosition',
  'layout(location=1) out vec4 nextVelocity'
]) assert(physicsGLSL.includes(declaration), `missing shader API: ${declaration}`);
for (const mode of ['Elastic', 'Viscous', 'flock', 'vortex', 'magnetic', 'resonance', 'peel', 'seeded']) {
  assert(physicsGLSL.toLowerCase().includes(mode.toLowerCase()), `missing mode marker: ${mode}`);
}
assert(physicsGLSL.includes('bool oldNeedsNeighbors'));
assert(physicsGLSL.includes('NeighborData neighbors = emptyNeighborData()'));
assert(physicsGLSL.includes('if (oldMode == newMode || modeMix >= 1.0)'));
assert(physicsGLSL.includes('mix(direction * oldSign, direction * newSign, seedMix)'));
assert.equal(DEFAULT_DYNAMICS.length, 4);
assert.deepEqual(DEFAULT_DYNAMICS, [90, 12, 10, 1.6]);

const finite = value => value.every(component => Number.isFinite(component));
const speed = value => Math.hypot(...value);
const dynamics = [2.8, 4.5, 3, 0.5];

// The controls expose stiffness above 64; the reference must preserve that range.
const lowStiffness = integrateParticle([0, 0, 0], [0, 0, 0], [0.03, 0, 0], [0, 0, 0], 1 / 120, [64, 12, 10, 1.6]);
const highStiffness = integrateParticle([0, 0, 0], [0, 0, 0], [0.03, 0, 0], [0, 0, 0], 1 / 120, [120, 12, 10, 1.6]);
assert(highStiffness.velocity[0] > lowStiffness.velocity[0], 'stiffness above 64 should affect acceleration');
const defaultStep = integrateParticle([0, 0, 0], [0, 0, 0], [0.03, 0, 0], [0, 0, 0], 1 / 120);
assert(finite(defaultStep.position) && finite(defaultStep.velocity));

// Equilibrium does not invent motion or drift the target.
let state = integrateParticle([0.25, -0.1, 0.4], [0, 0, 0], [0.25, -0.1, 0.4], [0, 0, 0], 1, dynamics);
assert.deepEqual(state.position, [0.25, -0.1, 0.4]);
assert.deepEqual(state.velocity, [0, 0, 0]);

// Large dt and extreme finite force stay finite, bounded, and capped.
state = integrateParticle([0, 0, 0], [0, 0, 0], [1, 0, 0], [1e9, -1e9, 1e9], Infinity, dynamics);
assert(finite(state.position) && finite(state.velocity));
assert(speed(state.velocity) <= dynamics[3] + 1e-12);
assert(state.position.every(component => Math.abs(component) <= 16));

// Drag decays a persistent velocity without resetting the state to rest.
state = {position: [0, 0, 0], velocity: [1, 0, 0]};
const initialSpeed = speed(state.velocity);
for (let i = 0; i < 60; i++) {
  state = integrateParticle(state.position, state.velocity, [0, 0, 0], [0, 0, 0], 1 / 120, [0, 5, 8, 4]);
  assert(finite(state.position) && finite(state.velocity));
}
assert(state.position[0] > 0, 'persistent velocity should advance position');
assert(speed(state.velocity) < initialSpeed, 'drag should decay velocity');

// A normal mode step retains motion: zero force is not a hard reset.
state = integrateParticle([0, 0, 0], [0.7, -0.2, 0], [0, 0, 0], [0, 0, 0], 1 / 60, [0, 0, 8, 4]);
assert(state.position[0] > 0 && state.position[1] < 0);
assert(speed(state.velocity) > 0);

// Invalid values are contained at the CPU boundary as the shader does.
state = integrateParticle([NaN, Infinity, 0], [NaN, 0, 0], [0, 0, 0], [0, 0, 0], NaN, dynamics);
assert(finite(state.position) && finite(state.velocity));

console.log(JSON.stringify({shaderBytes: physicsGLSL.length, defaults: DEFAULT_DYNAMICS, integrator: 'finite-bounded-persistent'}));
