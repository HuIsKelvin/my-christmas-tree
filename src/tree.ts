import * as THREE from 'three';

const ringRadius = 3.12;
const ringHalo = .16;
export const minSceneWidth = (ringRadius + ringHalo) * 2 + .54;

export function makeTree(car: boolean) {
  const tree = new THREE.Group();
  const palette = ['#e8f2ff', '#ffca6b', '#54e8a5', '#ff666e', '#fff1d2'].map(hex => new THREE.Color(hex));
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

  function spark(x: number, y: number, z: number, size: number, hue: number, brightness: number, spiral = -1) {
    centers.push(x, y, z);
    tints.push(...palette[hue].toArray());
    details.push(size, random(), brightness, (random() - .5) * .54);
    spiralProgress.push(spiral);
  }

  spark(crown.x, crown.y, crown.z, .77, 4, 1.22);

  const points = car ? 1200 : 1860;
  for (let i = 0; i < points; i++) {
    const t = random() ** 1.23;
    const angle = random() * Math.PI * 2;
    const tier = (t * 8.5) % 1;
    const silhouette = (1 - t) ** .96 * (2.35 - .36 * tier) + .08;
    const radius = silhouette * (.52 + .48 * random() ** .45);
    const hue = i % 13 < 4 ? 2 : i % 13 < 8 ? 0 : i % 13 < 11 ? 1 : 3;
    const size = (i % 9 === 0 ? .17 + .17 * random() : .038 + .103 * random() ** 2) * (1 - .27 * t);
    spark(Math.cos(angle) * radius, .69 + t * 5.15, Math.sin(angle) * radius, size, hue, .44 + random() * .54);
  }
  const garland = car ? 230 : 330;
  for (let i = 0; i < garland; i++) {
    const progress = (i + random() * .6) / garland;
    spark(0, 0, 0, .029 + .035 * random() ** 2, i % 7 === 0 ? 1 : 4,
      .45 + random() * .27, progress);
  }
  const tailCount = 72;
  for (let i = 0; i < tailCount; i++) {
    const lag = i / (tailCount - 1);
    spark(0, 0, 0, .085 - lag * .045, i < 10 ? 4 : 1, (1 - lag) ** 2 * .9, 2 + lag);
  }
  const coreCount = centers.length / 3;

  for (let i = 0; i < (car ? 110 : 200); i++) {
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
      varying float energy, crown, trail;

      vec3 helix(float t) {
        float angle = t * 18.85 + 0.4;
        float radius = mix(0.24, 2.53, t) + 0.16 * sin(t * 3.14159);
        return vec3(cos(angle) * radius, mix(5.77, 0.56, t), sin(angle) * radius);
      }

      void main() {
        crown = step(0.7, detail.x);
        trail = step(2.0, spiralProgress);
        float phase = mod(time * 0.15 + 0.24, 1.25);
        float t = mix(spiralProgress, phase - (spiralProgress - 2.0) * 0.17, trail);
        vec3 positionOnTree = spiralProgress < 0.0 ? center : helix(clamp(t, 0.0, 1.0));
        float offset = (positionOnTree.y - wave) / 0.72;
        float band = wave <= -1.0 ? 0.0 : exp(-offset * offset);
        float twinkle = 0.76 + 0.24 * sin(time * (0.9 + 2.6 * detail.y) + detail.y * 91.0);
        energy = detail.z * (twinkle + lit * 0.24) + band * 0.72;
        if (trail > 0.0) {
          float fade = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.94, 1.0, t));
          energy = detail.z * fade;
        }
        vTint = tint;
        float a = detail.w * (1.0 - crown);
        vec4 view = modelViewMatrix * vec4(positionOnTree, 1.0);
        view.xy += (mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy) * detail.x;
        gl_Position = projectionMatrix * view;
        point = position.xy;
      }
    `,
    fragmentShader: `
      varying vec3 vTint;
      varying vec2 point;
      varying float energy, crown, trail;
      void main() {
        vec2 q = abs(point);
        float axis = pow(q.x * 1.42, 0.48) + pow(q.y * 1.42, 0.48);
        float star = 1.0 - smoothstep(0.91, 1.06, axis);
        float d = length(point);
        float falloff = 1.0 - smoothstep(0.66, 1.0, d);
        float halo = exp(-5.7 * d) * (0.23 + crown * 0.23) * falloff;
        float core = exp(-18.0 * d) * 0.42;
        float facet = step(0.0, point.x * point.y) * 0.13 * crown;
        vec3 color = mix(vTint, vec3(1.0, 0.98, 0.94), 0.2 + core + facet);
        vec3 ivory = mix(vec3(1.0, 0.83, 0.62), vec3(1.0, 0.99, 0.94),
          (1.0 - smoothstep(0.0, 0.72, d)) * (0.82 + facet));
        color = mix(color, ivory, crown);
        float light = mix(star + halo + core, exp(-9.0 * d * d) * falloff, trail);
        gl_FragColor = vec4(color, light * energy);
      }
    `,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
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
          gl_FragColor = vec4(1.0, 0.73 + flash * 0.19, 0.39 + flash * 0.34, light);
        }
      `,
      side: THREE.DoubleSide, forceSinglePass: true,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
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
