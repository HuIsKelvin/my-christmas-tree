import * as THREE from 'three';

const ringRadius = 3.12;
const ringHalo = .16;
export const minSceneWidth = (ringRadius + ringHalo) * 2 + .54;

export function makeTree() {
  const tree = new THREE.Group();
  const palette = ['#ffefd4', '#ffce7c', '#65bc99', '#ed5962', '#ffe2a0'].map(hex => new THREE.Color(hex));
  const centers: number[] = [];
  const tints: number[] = [];
  const details: number[] = [];
  const spiralProgress: number[] = [];
  const crown = new THREE.Vector3(0, 6.12, 0);

  let seed = 5821;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };

  // One small star per 3D cell. A stride of 64 spans the full tree on each axis.
  const occupied = new Set<number>();
  function spark(x: number, y: number, z: number, size: number, hue: number, brightness: number, spiral = -1, thin = false) {
    // Consume both draws even for skipped stars so the seeded branches stay in place.
    const phase = random();
    const tilt = (random() - .5) * .54;
    if (thin) {
      const cell = .135;
      const key = Math.floor(x / cell) + 64 * Math.floor(z / cell) + 4096 * Math.floor(y / cell);
      if (occupied.has(key)) return;
      occupied.add(key);
    }
    centers.push(x, y, z);
    tints.push(...palette[hue].toArray());
    details.push(size, phase, brightness, tilt);
    spiralProgress.push(spiral);
  }

  spark(crown.x, crown.y, crown.z, .77, 4, 1);

  const points = 3000;
  for (let i = 0; i < points; i++) {
    const t = 1 - (1 - random()) ** .68;
    const angle = random() * Math.PI * 2;
    const tier = (t * 7) % 1;
    const branch = .1 * Math.sin(angle * 9 + Math.floor(t * 7));
    const silhouette = (1 - t) ** .92 * (2.36 - .48 * tier + branch) + .065;
    const radius = silhouette * (.28 + .72 * random() ** .38);
    const slot = i % 16;
    const hue = slot === 15 || i % 64 === 8 ? 3 : slot < 7 ? 2 : slot < 10 ? 0 : 1;
    const accent = i % 14 === 0;
    const size = (accent ? .163 + .129 * random() : .039 + .093 * random() ** 2) * (1 - .32 * t);
    spark(Math.cos(angle) * radius, .69 + t * 5.15, Math.sin(angle) * radius, size, hue, .49 + random() * .42, -1, !accent);
  }

  const lights = 300;
  const sweep = .64;
  const climb = 1 - sweep;
  for (let i = 0; i < lights; i++) {
    // Invert the approximate arc length to avoid crowding near the crown.
    const distance = (i + random() * .55) / lights;
    const progress = (Math.sqrt(climb ** 2 + 4 * sweep * distance) - climb) / (2 * sweep);
    const size = .046 + .043 * random() ** 2;
    spark(0, 0, 0, size, i % 5 === 0 ? 4 : 1, .76 + random() * .22, progress);
  }

  // Moving particles use center.y as a soft glow flag and spiralProgress for lag.
  for (let i = 0; i < 32; i++) {
    const lag = i / 32;
    const star = i % 6 === 0;
    const size = star ? .21 - .14 * lag : .09 - .04 * lag;
    const energy = star ? 1.18 - lag : .55 * (1 - lag) ** 2;
    spark(0, star ? 0 : 1, 0, size, i < 8 ? 0 : 4, energy, 2 + lag);
  }
  const coreCount = centers.length / 3;

  for (let i = 0; i < 200; i++) {
    const angle = random() * Math.PI * 2;
    const spread = 1.25 + random() ** .78 * 2;
    spark(Math.cos(angle) * spread, .16 + random() ** 2 * .4, Math.sin(angle) * spread,
      .018 + random() * .056, i % 3 === 0 ? 1 : 0, .25 + random() * .43);
  }

  const geometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(2, 2);
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position);
  geometry.setAttribute('uv', quad.attributes.uv);
  geometry.setAttribute('center', new THREE.InstancedBufferAttribute(new Float32Array(centers), 3));
  geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(tints), 3));
  geometry.setAttribute('detail', new THREE.InstancedBufferAttribute(new Float32Array(details), 4));
  geometry.setAttribute('spiralProgress', new THREE.InstancedBufferAttribute(new Float32Array(spiralProgress), 1));
  geometry.instanceCount = centers.length / 3;
  const count = geometry.instanceCount;

  const wave = { value: -1 };
  const lit = { value: 0 };
  const glow = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, wave, lit },
    vertexShader: `
      uniform float time, wave, lit;
      attribute vec3 center, tint;
      attribute vec4 detail;
      attribute float spiralProgress;
      varying vec3 vTint;
      varying vec2 point;
      varying float energy, crown, softGlow;

      vec3 helix(float t) {
        float angle = t * 21.99 + 0.28;
        float radius = mix(0.30, 2.71, t) + 0.09 * sin(t * 3.14159);
        return vec3(cos(angle) * radius, mix(5.77, 0.56, t), sin(angle) * radius);
      }

      void main() {
        crown = step(0.7, detail.x);
        bool moving = spiralProgress >= 2.0;
        softGlow = moving ? center.y : 0.0;
        float t = spiralProgress;
        if (moving) {
          float phase = mod(time * 0.15 + 0.89, 1.12);
          // Shorten the time lag as the spiral widens to keep stars grouped.
          t = phase - (spiralProgress - 2.0) * 0.065 / (0.35 + phase);
        }
        vec3 positionOnTree = spiralProgress < 0.0 ? center : helix(clamp(t, 0.0, 1.0));
        float seed = detail.y;
        float offset = (positionOnTree.y - wave) / 1.08;
        float band = 1.0 - smoothstep(0.0, 1.0, abs(offset));
        float scale = 1.0;
        float a = detail.w;
        float twinkle = 0.5 + 0.5 * sin(time * (1.1 + 1.8 * seed) + seed * 91.0);
        energy = detail.z * (0.68 + 0.48 * twinkle + lit * 0.3);
        vTint = tint;
        if (crown > 0.0) {
          a = 0.0;
          energy = 0.95 + 0.05 * twinkle + band * 0.26 + lit * 0.12;
          scale += 0.035 * twinkle + band * 0.09;
        } else if (moving) {
          float fade = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.94, 1.0, t));
          energy = detail.z * fade;
        } else {
          if (abs(offset) < 1.25 && spiralProgress < 0.0 && center.y >= 0.69) {
            // Stagger the outward swirl, then let the sparks settle into their original branches.
            float spread = 1.0 - smoothstep(0.0, 1.0, abs(offset + (seed - 0.5) * 0.5));
            float turn = spread * (0.25 + seed * 0.65);
            positionOnTree.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * center.xz;
            positionOnTree.xz *= 1.0 + spread * (0.08 + seed * 0.32);
            positionOnTree.y += spread * (seed - 0.5) * 0.46;
            a += turn;
          }
          energy *= 1.0 + band * 0.48;
          scale += 0.14 * twinkle * twinkle + band * 0.28;
          vTint = mix(tint, vec3(1.0, 0.75, 0.32), band * 0.56);
        }
        vec4 view = modelViewMatrix * vec4(positionOnTree, 1.0);
        if (crown == 0.0) {
          float depth = view.z - modelViewMatrix[3].z;
          float rear = moving ? 0.65 : 0.45;
          energy *= mix(rear, 1.0, smoothstep(-0.85, 1.1, depth));
        }
        view.xy += (mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy) * detail.x * scale;
        gl_Position = projectionMatrix * view;
        point = position.xy;
      }
    `,
    fragmentShader: `
      varying vec3 vTint;
      varying vec2 point;
      varying float energy, crown, softGlow;
      void main() {
        vec2 q = abs(point);
        float d = length(point);
        float fade = 1.0 - smoothstep(0.62, 0.89, d);
        if (crown > 0.0) {
          float axis = pow(q.x * 1.42, 0.48) + pow(q.y * 1.42, 0.48);
          float star = 1.0 - smoothstep(0.91, 1.06, axis);
          vec3 gold = mix(vec3(1.0, 0.67, 0.26), vec3(1.0, 1.0, 0.9), exp(-12.0 * d * d));
          vec3 aura = vec3(1.0, 0.67, 0.26) * exp(-4.2 * d) * 0.8 * fade;
          vec3 light = mix(aura, gold, star);
          gl_FragColor = vec4(light, light.r) * energy;
          return;
        }
        float axis = max(q.x, q.y) + 3.2 * min(q.x, q.y);
        float aa = clamp(fwidth(axis) * 0.5, 0.045, 0.52);
        float star = 1.0 - smoothstep(0.59 - aa, 0.59 + aa, axis);
        float core = exp(-38.0 * d * d);
        float halo = exp(-5.8 * d * d) * 0.23;
        vec3 color = mix(vTint, vec3(1.0, 0.97, 0.87), core * 0.3);
        float light = mix(star * 0.7 + halo + core * 0.42, exp(-9.0 * d * d), softGlow);
        gl_FragColor = vec4(color, 1.0) * (light * fade * energy);
      }
    `,
    premultipliedAlpha: true, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geometry, glow);
  mesh.frustumCulled = false;
  tree.add(mesh);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(ringRadius - ringHalo, ringRadius + ringHalo, 96),
    new THREE.ShaderMaterial({
      uniforms: { wave, lit, radius: { value: ringRadius } },
      vertexShader: `
        varying vec2 ringPoint;
        void main() {
          ringPoint = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float wave, lit, radius;
        varying vec2 ringPoint;
        void main() {
          float r = length(ringPoint);
          float edge = abs(r - radius);
          float line = 1.0 - smoothstep(0.005, max(0.022, fwidth(r) * 0.75), edge);
          float halo = 1.0 - smoothstep(0.008, 0.14, edge);

          // The arc starts as the lower edge of the wave reaches the ring.
          float sweep = clamp((0.8 - wave) / 1.5, 0.0, 1.0);
          float angle = 1.8 + sweep * 6.28318;
          float arc = smoothstep(0.7, 1.0, dot(ringPoint / r, vec2(cos(angle), sin(angle))));
          float flash = arc * smoothstep(0.0, 0.22, sweep) * (1.0 - smoothstep(0.58, 1.0, sweep));
          float light = line * (0.29 + lit * 0.18 + flash * 0.66)
            + halo * (0.065 + lit * 0.035 + flash * 0.25);
          gl_FragColor = vec4(1.0, 0.73 + flash * 0.19, 0.39 + flash * 0.34, 1.0) * light;
        }
      `,
      side: THREE.DoubleSide, forceSinglePass: true, premultipliedAlpha: true,
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    }),
  );
  ring.rotation.x = -Math.PI / 2;

  return {
    tree, ring, glow, crown,
    setQuality: (quality: number) => {
      geometry.instanceCount = [count, coreCount + Math.floor((count - coreCount) / 2), coreCount][quality];
    },
  };
}
