// GPU solver body: the embedding WebGL2 program supplies #version and precision.
// Textures are 1024 columns wide; each 256x256 tile is one depth layer.
export const physicsGLSL = `
uniform sampler2D currentPositions;
uniform sampler2D currentVelocities;
uniform sampler2D homePositions;
uniform int particleCount;
uniform int layerCount;
uniform float deltaSeconds;
uniform float worldClock;
// dynamics = home stiffness, drag, maximum acceleration, maximum speed.
uniform vec4 dynamics;
// ruleControls = force strength, neighbour radius, alignment, cohesion.
uniform vec4 ruleControls;
// ruleExtras = separation, field scale, field speed, seeded variation.
uniform vec4 ruleExtras;
// axisControls is the vortex axis. modeState/seedState are old, new, blend.
uniform vec3 axisControls;
uniform vec3 modeState;
uniform vec3 seedState;
// contactForce.xyz is a world point; contactForce.w is its pressure.
uniform vec4 contactForce;
// interactionStyle = contact strength and Gaussian radius.
uniform vec2 interactionStyle;

layout(location=0) out vec4 nextPosition;
layout(location=1) out vec4 nextVelocity;

const float GPU_FLOAT_LIMIT = 65504.0;
const float MAX_WORLD = 16.0;
const float MAX_STEP = 0.05;

bool finiteScalar(float x) {
  return x >= -GPU_FLOAT_LIMIT && x <= GPU_FLOAT_LIMIT;
}
bool finite3(vec3 x) {
  return all(greaterThanEqual(x, vec3(-GPU_FLOAT_LIMIT))) &&
    all(lessThanEqual(x, vec3(GPU_FLOAT_LIMIT)));
}
bool finite4(vec4 x) {
  return finite3(x.xyz) && finiteScalar(x.w);
}
float safeNonNegative(float x, float fallback) {
  return finiteScalar(x) ? max(x, 0.0) : fallback;
}
float smoothBlend(float x) {
  return smoothstep(0.0, 1.0, finiteScalar(x) ? clamp(x, 0.0, 1.0) : 1.0);
}
vec3 safeNormalize(vec3 x, vec3 fallback) {
  float d = dot(x, x);
  if (!finiteScalar(d) || d < 0.0000001) return fallback;
  return x * inversesqrt(d);
}
ivec2 address(int id) {
  return ivec2(id % 1024, id / 1024);
}

uint hashUint(uint x) {
  x ^= x >> 16u;
  x *= 0x7feb352du;
  x ^= x >> 15u;
  x *= 0x846ca68bu;
  x ^= x >> 16u;
  return x;
}
float hash01(uint x) {
  return float(hashUint(x)) / 4294967295.0;
}
uint seedBits(float seed) {
  return uint(clamp(floor(finiteScalar(seed) ? abs(seed) : 0.0), 0.0, 1048575.0));
}
float groupSign(int id, float seed) {
  return hash01(uint(id) ^ (seedBits(seed) * 2654435761u)) < 0.5 ? -1.0 : 1.0;
}
vec3 seededField(int id, vec3 p, float seed, float clock, float scale, float speed) {
  uint s = seedBits(seed) ^ (uint(id) * 2246822519u);
  float phase = hash01(s) * 6.28318530718;
  vec3 base = vec3(
    hash01(s ^ 0x68bc21ebu) * 2.0 - 1.0,
    hash01(s ^ 0x02e5be93u) * 2.0 - 1.0,
    hash01(s ^ 0x967a889bu) * 2.0 - 1.0
  );
  float t = clock * speed;
  base += 0.32 * vec3(
    sin(dot(p, vec3(1.7, -1.1, 0.8)) * scale + t + phase),
    cos(dot(p, vec3(-0.9, 1.4, 1.2)) * scale - t * 0.73 + phase),
    sin(dot(p, vec3(1.1, 0.6, -1.8)) * scale + t * 0.51 - phase)
  );
  return safeNormalize(base, vec3(0.0, 0.0, 1.0));
}

struct NeighborData {
  float count;
  vec3 positions;
  vec3 velocities;
  vec3 separation;
  vec3 magnetic;
};

NeighborData emptyNeighborData() {
  NeighborData n;
  n.count = 0.0;
  n.positions = vec3(0.0);
  n.velocities = vec3(0.0);
  n.separation = vec3(0.0);
  n.magnetic = vec3(0.0);
  return n;
}

void addNeighbor(
  int other,
  int id,
  vec3 p,
  vec3 fallbackNormal,
  float radius,
  float oldSeed,
  float newSeed,
  float seedMix,
  inout NeighborData n
) {
  if (other < 0 || other >= particleCount || radius <= 0.0) return;
  vec4 q = texelFetch(currentPositions, address(other), 0);
  if (!finite4(q) || q.w <= 0.5) return;
  vec3 delta = q.xyz - p;
  float d2 = dot(delta, delta);
  float radius2 = radius * radius;
  if (!finiteScalar(d2) || !finiteScalar(radius2) || d2 > radius2) return;
  float d = sqrt(max(d2, 0.0));
  vec3 direction = safeNormalize(delta, fallbackNormal);
  vec4 qv = texelFetch(currentVelocities, address(other), 0);
  vec3 neighborVelocity = finite4(qv) ? qv.xyz : vec3(0.0);
  float weight = 1.0 - clamp(d / max(radius, 0.0001), 0.0, 1.0);
  weight *= weight;
  n.count += 1.0;
  n.positions += q.xyz;
  n.velocities += neighborVelocity;
  n.separation -= direction * weight;
  float oldSign = groupSign(id, oldSeed) * groupSign(other, oldSeed);
  float newSign = groupSign(id, newSeed) * groupSign(other, newSeed);
  // Blend each signed pair force; never hash an interpolated seed.
  n.magnetic += mix(direction * oldSign, direction * newSign, seedMix) * weight;
}

NeighborData gatherNeighbors(int id, vec3 p, vec3 fallbackNormal, float radius, float oldSeed, float newSeed, float seedMix) {
  NeighborData n = emptyNeighborData();
  int localX = id % 256;
  int localY = (id / 256) % 256;
  int layer = id / 65536;
  int layers = max(layerCount, 1);
  // The six reads are fixed grid neighbours; each boundary guard prevents tile wrapping.
  if (localX > 0) addNeighbor(id - 1, id, p, fallbackNormal, radius, oldSeed, newSeed, seedMix, n);
  if (localX < 255) addNeighbor(id + 1, id, p, fallbackNormal, radius, oldSeed, newSeed, seedMix, n);
  if (localY > 0) addNeighbor(id - 256, id, p, fallbackNormal, radius, oldSeed, newSeed, seedMix, n);
  if (localY < 255) addNeighbor(id + 256, id, p, fallbackNormal, radius, oldSeed, newSeed, seedMix, n);
  if (layer > 0) addNeighbor(id - 65536, id, p, fallbackNormal, radius, oldSeed, newSeed, seedMix, n);
  if (layer + 1 < layers && id + 65536 < particleCount) {
    addNeighbor(id + 65536, id, p, fallbackNormal, radius, oldSeed, newSeed, seedMix, n);
  }
  return n;
}

int modeIndex(float value) {
  float safe = finiteScalar(value) ? value : 0.0;
  return int(clamp(floor(safe + 0.5), 0.0, 7.0));
}
vec3 modeField(
  int mode,
  int id,
  vec3 p,
  vec3 target,
  vec3 velocity,
  vec3 normal,
  NeighborData n,
  vec3 seeded,
  vec3 axis,
  float clock,
  float scale,
  float speed,
  float alignment,
  float cohesion,
  float separation,
  float variation
) {
  float count = max(n.count, 1.0);
  if (mode == 0) {
    // Elastic keeps a small extra pull without replacing the shared home spring.
    return (target - p) * 0.16 - velocity * 0.12;
  }
  if (mode == 1) {
    // Viscous-flow is a bounded field with velocity drag.
    vec3 flow = vec3(
      sin(p.y * scale + clock * speed),
      cos(p.z * scale - clock * speed * 0.77),
      sin(p.x * scale * 0.71 + clock * speed * 0.53)
    );
    vec3 averageVelocity = n.count > 0.5 ? n.velocities / count : velocity;
    vec3 velocitySmoothing = clamp(averageVelocity - velocity, vec3(-1.0), vec3(1.0));
    return flow * 0.48 - velocity * 0.24 + velocitySmoothing * 0.35;
  }
  if (mode == 2) {
    // Flock alignment/cohesion/separation only uses the six local neighbours.
    if (n.count < 0.5) return vec3(0.0);
    vec3 center = n.positions / count;
    vec3 averageVelocity = n.velocities / count;
    return (averageVelocity - velocity) * alignment * 0.35 +
      (center - p) * cohesion * 0.65 + n.separation / count * separation * 0.75;
  }
  if (mode == 3) {
    // Vortex rotates around the supplied axis.
    vec3 radial = p;
    vec3 tangent = cross(axis, radial);
    return tangent * 0.62 - radial * 0.08 + normal * sin(clock * speed + float(id % 17)) * 0.05;
  }
  if (mode == 4) {
    // Same signed group attracts; the opposite group repels.
    return n.magnetic / count * 0.72;
  }
  if (mode == 5) {
    // Resonance is a home-normal wave, not a camera or point-size change.
    float phase = dot(target, vec3(2.7, -1.9, 1.3)) * scale + clock * speed + float(id % 23) * 0.13;
    vec3 tangent = safeNormalize(cross(normal, axis), vec3(1.0, 0.0, 0.0));
    return normal * sin(phase) * (0.30 + variation * 0.08) + tangent * cos(phase * 0.63) * 0.16;
  }
  if (mode == 6) {
    // Peeling moves along an approximate portrait normal.
    float phase = dot(target, vec3(1.3, 2.1, -1.7)) * scale + clock * speed * 1.4 + float(id % 29) * 0.07;
    return normal * sin(phase) * (0.44 + variation * 0.10) + (target - p) * 0.06;
  }
  // Coherent seeded drift uses static per-particle hashes, never per-frame RNG.
  float phase = clock * speed * 0.73 + dot(target, vec3(1.1, -0.7, 1.9)) * scale;
  return seeded * (0.38 + variation * 0.12) * (0.72 + 0.28 * sin(phase));
}

void main() {
  nextPosition = vec4(0.0);
  nextVelocity = vec4(0.0);
  ivec2 cell = ivec2(gl_FragCoord.xy);
  if (cell.x < 0 || cell.x >= 1024 || cell.y < 0) return;
  int id = cell.x + cell.y * 1024;
  if (id < 0 || id >= particleCount) return;

  vec4 homeSample = texelFetch(homePositions, cell, 0);
  if (!finite4(homeSample) || homeSample.w <= 0.5) return;
  vec3 target = homeSample.xyz;
  float occupancy = clamp(homeSample.w, 0.0, 1.0);
  vec4 currentSample = texelFetch(currentPositions, cell, 0);
  vec3 p = (finite4(currentSample) && currentSample.w > 0.5) ? currentSample.xyz : target;
  vec4 velocitySample = texelFetch(currentVelocities, cell, 0);
  vec3 velocity = finite4(velocitySample) ? velocitySample.xyz : vec3(0.0);

  float homeStiffness = clamp(safeNonNegative(dynamics.x, 90.0), 0.0, 160.0);
  float drag = clamp(safeNonNegative(dynamics.y, 12.0), 0.0, 64.0);
  float maxAcceleration = clamp(safeNonNegative(dynamics.z, 10.0), 0.0, 128.0);
  float maxSpeed = clamp(safeNonNegative(dynamics.w, 1.6), 0.0, 16.0);
  float ruleStrength = clamp(safeNonNegative(ruleControls.x, 0.45), 0.0, 8.0);
  float neighborRadius = clamp(safeNonNegative(ruleControls.y, 0.08), 0.0, 4.0);
  float alignment = clamp(safeNonNegative(ruleControls.z, 0.35), 0.0, 8.0);
  float cohesion = clamp(safeNonNegative(ruleControls.w, 0.35), 0.0, 8.0);
  float separation = clamp(safeNonNegative(ruleExtras.x, 0.45), 0.0, 8.0);
  float fieldScale = clamp(safeNonNegative(ruleExtras.y, 1.0), 0.0, 32.0);
  float fieldSpeed = clamp(safeNonNegative(ruleExtras.z, 1.0), 0.0, 32.0);
  float variation = clamp(safeNonNegative(ruleExtras.w, 0.5), 0.0, 8.0);
  float clock = finiteScalar(worldClock) ? worldClock : 0.0;
  float dt = finiteScalar(deltaSeconds) ? clamp(deltaSeconds, 0.0, MAX_STEP) : 0.0;

  vec3 homeNormal = safeNormalize(target + vec3(0.0, 0.0, 0.7), vec3(0.0, 0.0, 1.0));
  vec3 axis = safeNormalize(axisControls, vec3(0.0, 1.0, 0.0));
  float modeMix = smoothBlend(modeState.z);
  float seedMix = smoothBlend(seedState.z);
  int oldMode = modeIndex(modeState.x);
  int newMode = modeIndex(modeState.y);
  NeighborData neighbors = emptyNeighborData();
  bool oldNeedsNeighbors = modeMix < 1.0 && (oldMode == 1 || oldMode == 2 || oldMode == 4);
  bool newNeedsNeighbors = newMode == 1 || newMode == 2 || newMode == 4;
  if (oldNeedsNeighbors || newNeedsNeighbors) {
    neighbors = gatherNeighbors(id, p, homeNormal, neighborRadius, seedState.x, seedState.y, seedMix);
  }
  vec3 oldSeeded = seededField(id, target, seedState.x, clock, fieldScale, fieldSpeed);
  vec3 newSeeded = seededField(id, target, seedState.y, clock, fieldScale, fieldSpeed);
  vec3 seeded = mix(oldSeeded, newSeeded, seedMix);
  vec3 blendedField;
  if (oldMode == newMode || modeMix >= 1.0) {
    blendedField = modeField(newMode, id, p, target, velocity, homeNormal, neighbors, seeded, axis, clock, fieldScale, fieldSpeed, alignment, cohesion, separation, variation);
  } else if (modeMix <= 0.0) {
    blendedField = modeField(oldMode, id, p, target, velocity, homeNormal, neighbors, seeded, axis, clock, fieldScale, fieldSpeed, alignment, cohesion, separation, variation);
  } else {
    vec3 oldField = modeField(oldMode, id, p, target, velocity, homeNormal, neighbors, seeded, axis, clock, fieldScale, fieldSpeed, alignment, cohesion, separation, variation);
    vec3 newField = modeField(newMode, id, p, target, velocity, homeNormal, neighbors, seeded, axis, clock, fieldScale, fieldSpeed, alignment, cohesion, separation, variation);
    blendedField = mix(oldField, newField, modeMix);
  }

  vec3 acceleration = (target - p) * homeStiffness + blendedField * ruleStrength;
  vec3 contactPoint = finite3(contactForce.xyz) ? contactForce.xyz : p;
  float contactMagnitude = safeNonNegative(contactForce.w, 0.0);
  float contactStrength = clamp(safeNonNegative(interactionStyle.x, 0.0), 0.0, 4.0);
  float contactRadius = clamp(safeNonNegative(interactionStyle.y, 0.08), 0.001, 4.0);
  vec3 contactDelta = p - contactPoint;
  float contactD2 = dot(contactDelta, contactDelta);
  if (finiteScalar(contactD2) && contactMagnitude > 0.0 && contactStrength > 0.0) {
    float gaussian = exp(-contactD2 / max(contactRadius * contactRadius, 0.000001));
    vec3 contactDirection = safeNormalize(contactDelta, homeNormal);
    acceleration += contactDirection * min(contactMagnitude * contactStrength * 3.0, 8.0) * gaussian;
  }
  if (!finite3(acceleration)) acceleration = vec3(0.0);
  float accelerationLength = length(acceleration);
  if (finiteScalar(accelerationLength) && accelerationLength > maxAcceleration && maxAcceleration > 0.0) {
    acceleration *= maxAcceleration / accelerationLength;
  } else if (maxAcceleration <= 0.0) {
    acceleration = vec3(0.0);
  }

  velocity *= exp(-drag * dt);
  velocity += acceleration * dt;
  if (!finite3(velocity)) velocity = vec3(0.0);
  float speed = length(velocity);
  if (finiteScalar(speed) && speed > maxSpeed && maxSpeed > 0.0) velocity *= maxSpeed / speed;
  else if (maxSpeed <= 0.0) velocity = vec3(0.0);
  vec3 outPosition = p + velocity * dt;
  if (!finite3(outPosition)) outPosition = target;
  outPosition = clamp(outPosition, vec3(-MAX_WORLD), vec3(MAX_WORLD));
  nextPosition = vec4(outPosition, occupancy);
  nextVelocity = vec4(velocity, 0.0);
}
`;

export const DEFAULT_DYNAMICS = Object.freeze([90.0, 12.0, 10.0, 1.6]);

const GPU_FLOAT_LIMIT = 65504;
const MAX_STEP = 0.05;
const MAX_WORLD = 16;

function finiteVector(value, fallback = [0, 0, 0]) {
  const out = [Number(value?.[0]), Number(value?.[1]), Number(value?.[2])];
  return out.every(component => Number.isFinite(component) && Math.abs(component) <= GPU_FLOAT_LIMIT)
    ? out
    : fallback.slice();
}

function dynamicsValue(dynamics, key, index, fallback, maximum) {
  const raw = dynamics?.[key] ?? dynamics?.[index];
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(maximum, Math.max(0, value)) : fallback;
}

function vectorLength(value) {
  return Math.hypot(value[0], value[1], value[2]);
}

/**
 * CPU reference for the GPU's bounded semi-implicit damped integrator.
 * `dynamics` may be [homeStiffness, drag, maxAcceleration, maxSpeed] or an object
 * with those four property names. The returned arrays are always fresh and finite.
 */
export function integrateParticle(position, velocity, target, force, dt, dynamics = DEFAULT_DYNAMICS) {
  const safeTarget = finiteVector(target);
  const p = finiteVector(position, safeTarget);
  const v = finiteVector(velocity);
  const f = finiteVector(force);
  const step = Number.isFinite(dt) ? Math.min(MAX_STEP, Math.max(0, dt)) : 0;
  const stiffness = dynamicsValue(dynamics, 'homeStiffness', 0, DEFAULT_DYNAMICS[0], 160);
  const drag = dynamicsValue(dynamics, 'drag', 1, DEFAULT_DYNAMICS[1], 64);
  const maxAcceleration = dynamicsValue(dynamics, 'maxAcceleration', 2, DEFAULT_DYNAMICS[2], 128);
  const maxSpeed = dynamicsValue(dynamics, 'maxSpeed', 3, DEFAULT_DYNAMICS[3], 16);
  const acceleration = [
    f[0] + (safeTarget[0] - p[0]) * stiffness,
    f[1] + (safeTarget[1] - p[1]) * stiffness,
    f[2] + (safeTarget[2] - p[2]) * stiffness
  ];
  const accelerationLength = vectorLength(acceleration);
  if (accelerationLength > maxAcceleration && maxAcceleration > 0) {
    const scale = maxAcceleration / accelerationLength;
    acceleration[0] *= scale;
    acceleration[1] *= scale;
    acceleration[2] *= scale;
  } else if (maxAcceleration <= 0) {
    acceleration.fill(0);
  }
  const nextVelocity = [
    v[0] * Math.exp(-drag * step) + acceleration[0] * step,
    v[1] * Math.exp(-drag * step) + acceleration[1] * step,
    v[2] * Math.exp(-drag * step) + acceleration[2] * step
  ];
  const speed = vectorLength(nextVelocity);
  if (speed > maxSpeed && maxSpeed > 0) {
    const scale = maxSpeed / speed;
    nextVelocity[0] *= scale;
    nextVelocity[1] *= scale;
    nextVelocity[2] *= scale;
  } else if (maxSpeed <= 0) {
    nextVelocity.fill(0);
  }
  const nextPosition = [
    p[0] + nextVelocity[0] * step,
    p[1] + nextVelocity[1] * step,
    p[2] + nextVelocity[2] * step
  ].map(value => Math.max(-MAX_WORLD, Math.min(MAX_WORLD, value)));
  return {position: nextPosition, velocity: nextVelocity};
}
