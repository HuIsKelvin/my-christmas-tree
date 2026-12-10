import * as THREE from 'three';

const { PI, sin, cos } = Math;
const tau = 2 * PI;
const up = new THREE.Vector3(0, 1, 0);

export function makeTree() {
  const tree = new THREE.Group();
  const lamps: THREE.Vector3[] = [];
  const verts: number[] = [];
  const colors: number[] = [];
  const forest = ['#375947', '#294c3c', '#2c654f', '#234437', '#54795d'].map(hex => new THREE.Color(hex));

  let seed = 5821;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };

  function needle(base: THREE.Vector3, tip: THREE.Vector3, width: number, color: THREE.Color) {
    const side = new THREE.Vector3().subVectors(tip, base).cross(up).normalize().multiplyScalar(width);
    const left = base.clone().add(side);
    const right = base.clone().sub(side);
    const ridge = base.clone().lerp(tip, .36).addScaledVector(up, width * .8);
    verts.push(...left, ...ridge, ...tip, ...ridge, ...right, ...tip);
    for (let i = 0; i < 6; i++) colors.push(color.r, color.g, color.b);
  }

  for (let ring = 0; ring < 24; ring++) {
    const fraction = ring / 24;
    const radius = (1 - fraction) ** 1.14 * 2.22 + .05;
    const height = .84 + fraction * 5.04;
    const count = Math.round(7 + radius * 5);
    for (let branch = 0; branch < count; branch++) {
      const angle = tau * branch / count + ring * 2.39996 + (random() - .5) * .28;
      const radial = new THREE.Vector3(cos(angle), 0, sin(angle));
      const lateral = new THREE.Vector3(-sin(angle), 0, cos(angle));
      const length = radius * (.77 + .34 * random());
      const root = new THREE.Vector3(0, height + (random() - .5) * .16, 0);
      const curve = (t: number) => root.clone().addScaledVector(radial, length * t)
        .addScaledVector(up, length * (.11 * t * t - .18 * t));
      const color = forest[Math.floor(random() * forest.length)];
      needle(root, curve(1.05), length * .066, color);

      for (let twig = 0; twig < 13; twig++) {
        const t = (twig + 1) / 14;
        const base = curve(t);
        const side = twig % 2 ? 1 : -1;
        const spread = length * (.32 - .22 * t) * (.63 + .55 * random());
        const tip = base.clone().addScaledVector(radial, spread * .85)
          .addScaledVector(lateral, side * spread)
          .addScaledVector(up, spread * (.15 + .45 * random()));
        needle(base, tip, spread * .09, color);
        for (let leaf = 1; leaf <= 7; leaf++) {
          const along = leaf / 8;
          const origin = base.clone().lerp(tip, along);
          const leafLength = .035 + spread * (.49 - .23 * along);
          const end = origin.clone()
            .addScaledVector(radial, leafLength * (.6 + .5 * random()))
            .addScaledVector(lateral, leafLength * (leaf % 2 ? side : -side) * (.4 + random()))
            .addScaledVector(up, leafLength * (.15 + .45 * random()));
          needle(origin, end, leafLength * .095, forest[Math.floor(random() * forest.length)]);
        }
      }

      if (ring % 3 !== 1 || branch % 2 === 1) {
        lamps.push(curve(.86 + random() * .2).addScaledVector(up, .025));
      }
    }
  }

  const foliageGeometry = new THREE.BufferGeometry();
  foliageGeometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  foliageGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  foliageGeometry.computeVertexNormals();
  tree.add(new THREE.Mesh(foliageGeometry, new THREE.MeshLambertMaterial({
    vertexColors: true, side: THREE.DoubleSide,
  })));

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(.095, .14, 1.16, 9),
    new THREE.MeshLambertMaterial({ color: '#483529' }),
  );
  trunk.position.y = .57;
  tree.add(trunk);

  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(.031, 6, 4),
    new THREE.MeshBasicMaterial(),
    lamps.length,
  );
  const matrix = new THREE.Matrix4();
  const bulbsColor = ['#ffe7ad', '#ffc665', '#ffaf72'].map(hex => new THREE.Color(hex));
  const lampColors: number[] = [];
  lamps.forEach((lamp, i) => {
    bulbs.setMatrixAt(i, matrix.makeTranslation(lamp.x, lamp.y, lamp.z));
    const color = bulbsColor[i % bulbsColor.length];
    bulbs.setColorAt(i, color);
    lampColors.push(color.r, color.g, color.b);
  });
  tree.add(bulbs);

  const ornaments = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshPhongMaterial({ shininess: 75, specular: '#d0ad82' }),
    36,
  );
  const baubleColors = ['#aa392e', '#e5b466', '#d7cec0'].map(hex => new THREE.Color(hex));
  for (let i = 0; i < ornaments.count; i++) {
    const lamp = lamps[Math.floor((i + .5) * lamps.length / ornaments.count)];
    const size = .045 + random() * .045;
    ornaments.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(lamp.x, lamp.y - .12, lamp.z));
    ornaments.setColorAt(i, baubleColors[i % baubleColors.length]);
  }
  tree.add(ornaments);

  const edge = Array.from({ length: 10 }, (_, i) => {
    const angle = PI / 2 + i * PI / 5;
    const length = i % 2 === 0 ? .34 : .148;
    return new THREE.Vector3(cos(angle) * length, sin(angle) * length, 0);
  });
  const facets: number[] = [];
  const gold: number[] = [];
  const starColors = ['#ffdfa0', '#c58e41', '#fff1ca', '#e8b56c', '#ffedbd'].map(hex => new THREE.Color(hex));
  for (let i = 0; i < edge.length; i++) {
    const color = starColors[i % starColors.length];
    facets.push(0, 0, .09, ...edge[i], ...edge[(i + 1) % edge.length]);
    gold.push(...color.toArray(), ...color.toArray(), ...color.toArray());
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(facets, 3));
  starGeometry.setAttribute('color', new THREE.Float32BufferAttribute(gold, 3));
  const star = new THREE.Mesh(starGeometry, new THREE.MeshBasicMaterial({ vertexColors: true }));
  star.position.set(0, 6.02, 0);
  tree.add(star);

  const glowGeometry = new THREE.BufferGeometry();
  glowGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
    ...lamps.flatMap(lamp => lamp.toArray()), 0, 6.02, .075,
  ], 3));
  glowGeometry.setAttribute('tint', new THREE.Float32BufferAttribute([...lampColors, 1, .64, .23], 3));
  glowGeometry.setAttribute('size', new THREE.Float32BufferAttribute(
    [...lamps.map(() => .88 + random() * .52), 6], 1,
  ));
  const glow = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, wave: { value: -1 }, pixels: { value: 1 } },
    vertexShader: `
      uniform float time, wave, pixels;
      attribute vec3 tint;
      attribute float size;
      varying vec3 vTint;
      varying float energy;
      void main() {
        float star = step(4.0, size);
        float band = wave < 0.0 ? 0.0 : exp(-pow((position.y - wave) / 0.60, 2.0));
        energy = (0.40 + 0.11 * sin(time * 1.5 + position.y * 5.0 + position.x * 3.0))
          + band * 0.72 + star * 0.12;
        vTint = tint;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (15.0 + 4.0 * band) * size * pixels;
      }
    `,
    fragmentShader: `
      varying vec3 vTint;
      varying float energy;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float halo = exp(-5.5 * r) * (1.0 - smoothstep(0.65, 1.0, r));
        gl_FragColor = vec4(vTint, halo * energy);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  tree.add(new THREE.Points(glowGeometry, glow));

  return { tree, glow, star };
}

export function makeSnow(count: number) {
  const positions: number[] = [];
  for (let i = 0; i < count; i++) {
    positions.push((Math.random() - .5) * 25, Math.random() * 9, (Math.random() - .5) * 14);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, pixels: { value: 1 } },
    vertexShader: `
      uniform float time, pixels;
      varying float op;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * (0.19 + 0.09 * sin(p.x)), 9.0) - 1.0;
        p.x += 0.31 * sin(time * 0.42 + p.y + p.z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (2.0 + 2.9 * abs(sin(position.x))) * pixels;
        op = mix(0.18, 0.67, smoothstep(-4.0, 7.0, p.z));
      }
    `,
    fragmentShader: `
      varying float op;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(0.76, 0.84, 0.93, op * (1.0 - smoothstep(0.08, 1.0, r)));
      }
    `,
    transparent: true, depthWrite: false,
  });
  const snow = new THREE.Points(geometry, material);
  snow.frustumCulled = false;
  return snow;
}
