import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Batch all the stationary boxes and ribbons into one draw call.
export function makeGifts(flash: THREE.IUniform<number>) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const satin: number[] = [];
  const footprints: THREE.Vector3[] = [];
  const red = 0xb52639;
  const gold = 0xe9b86c;
  const color = new THREE.Color();

  function gift(x: number, z: number, size: number, height: number, yaw: number, paper: number, ribbon = red) {
    footprints.push(new THREE.Vector3(x, z, size));
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    function vertex(u: number, y: number, v: number, tint: number, shade: number) {
      positions.push(x + size * (u * cos + v * sin), y * size, z + size * (v * cos - u * sin));
      // As in the particle shader, these are display colors.
      color.setHex(tint, THREE.LinearSRGBColorSpace).multiplyScalar(shade);
      satin.push(tint === ribbon || tint === gold ? 1 : 0);
      colors.push(color.r, color.g, color.b);
    }

    function part(shape: THREE.BufferGeometry, y: number, tint: number, shade = 1) {
      const p = shape.attributes.position;
      const base = positions.length / 3;
      for (let i = 0; i < p.count; i++) {
        const py = y + p.getY(i);
        const light = .62 + .48 * Math.min(1, py / height) + .12 * p.getX(i);
        vertex(p.getX(i), py, p.getZ(i), tint, shade * light);
      }
      for (let i = 0; i < (shape.index?.count ?? p.count); i++) indices.push(base + (shape.index?.getX(i) ?? i));
    }

    const lid = .15;
    const body = height - lid;
    part(new RoundedBoxGeometry(.94, body, .82, 1, .035), body / 2, paper);
    part(new THREE.BoxGeometry(.95, .045, .83), body - .022, paper, .52);
    part(new RoundedBoxGeometry(1, lid, .88, 1, .025), height - lid / 2, paper, 1.12);
    part(new THREE.BoxGeometry(1.003, .016, .883), body + .024, gold, .85);
    // Cross the ribbon over the lid and wrap it down all four sides.
    part(new THREE.BoxGeometry(.16, height, .84), height / 2, ribbon);
    part(new THREE.BoxGeometry(.96, height, .16), height / 2, ribbon);
    part(new THREE.BoxGeometry(.16, lid + .024, .895), height - lid / 2, ribbon);
    part(new THREE.BoxGeometry(1.015, lid + .018, .16), height - lid / 2, ribbon);

    for (const side of [-1, 1]) {
      // Fold a wide strip back towards the knot, exposing the satin edge.
      for (let i = 0; i <= 24; i++) {
        const angle = Math.PI * i / 24;
        const reach = Math.sin(angle);
        const base = positions.length / 3;
        for (let j = 0; j <= 6; j++) {
          const edge = j / 3 - 1;
          const fold = Math.cos(edge * Math.PI * 2 + angle) * .013;
          vertex(side * .36 * reach, height + .06 + reach * (.185 + .15 * Math.cos(angle)) - edge * .026 + fold,
            -.04 * Math.sin(2 * angle) + edge * .095, ribbon, 1.0 + .1 * Math.cos(angle));
          if (i && j) {
            const k = base + j;
            indices.push(k - 8, k - 7, k - 1, k - 1, k - 7, k);
          }
        }
      }
    }
    part(new THREE.SphereGeometry(.1, 10, 6).scale(1, .86, 1.2), height + .1, ribbon);
  }

  gift(-1.95, 1.36, .58, .82, .32, 0x135443);
  gift(-1.46, 2.02, .44, .78, -.24, 0x902438, gold);
  gift(-1.02, 1.67, .36, .86, .14, 0x26715a);
  gift(1.78, 1.54, .62, .75, -.36, 0x185c49);
  gift(1.24, 2.04, .42, .74, .24, 0xefdebb);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('satin', new THREE.Float32BufferAttribute(satin, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexColors: true,
    uniforms: { flash },
    vertexShader: `
      attribute float satin;
      varying vec3 tint, surface, local;
      varying float silk;
      void main() {
        local = position;
        silk = satin;
        tint = color;
        surface = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float flash;
      varying vec3 tint, surface, local;
      varying float silk;
      void main() {
        vec3 n = normalize(surface) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 light = normalize(vec3(-0.45, 0.85, 0.55));
        float diffuse = max(dot(n, light), 0.0);
        float spec = max(dot(n, normalize(light + vec3(0., 0., 1.))), 0.0);
        vec3 warm = vec3(1.0, 0.83, 0.58);
        float grain = fract(52.982 * fract(dot(local.xy + local.z, vec2(35.7, 139.1))));
        float sheen = pow(1.0 - abs(n.z), 2.0);
        vec3 paper = tint * (0.64 + 0.58 * diffuse + 0.12 * grain) + sheen * vec3(.12,.14,.13);
        float stripe = 0.5 + 0.5 * sin(local.y * 33.0 + local.x * 9.0);
        vec3 ribbon = tint * (0.63 + diffuse * 0.72 + stripe * 0.29)
          + warm * (0.55 * pow(spec, 14.0) + flash * (0.18 + 0.58 * stripe));
        gl_FragColor = vec4(mix(paper, ribbon, silk) + warm * flash * diffuse * 0.15, 1.0);
      }
    `,
  });
  const gifts = new THREE.Group();
  gifts.add(new THREE.Mesh(geometry, material));

  // A shallow ice disc catches light at the rim. Each parcel shades its own footprint.
  const ice = new THREE.Mesh(new THREE.CircleGeometry(3.12, 96), new THREE.ShaderMaterial({
    uniforms: { footprints: { value: footprints }, flash },
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 ground;
      void main() {
        ground = position.xy * vec2(1., -1.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 ground;
      uniform vec3 footprints[${footprints.length}];
      uniform float flash;
      void main() {
        float shade = 0.;
        for (int i = 0; i < ${footprints.length}; i++) {
          vec3 box = footprints[i];
          shade = max(shade, 1. - smoothstep(.37, .84, length(ground - box.xy) / box.z));
        }
        float radius = length(ground);
        float frost = sin(ground.y * 92. + sin(ground.x * 7.) + ground.x * 3.);
        vec3 ice = vec3(.033,.057,.084) * (1. + .16 * frost);
        float streak = pow(max(0., sin(ground.x * 16. + sin(ground.x * 21.) + .18 * frost)), 8.);
        ice += vec3(.095,.063,.029) * streak * exp(-2.4 * abs(radius - 2.32));
        ice += vec3(.18,.115,.05) * (exp(-4. * abs(radius - 3.12)) + .72 * flash);
        gl_FragColor = vec4(ice * (1. - .96 * shade), .87);
      }
    `,
  }));
  ice.rotation.x = -Math.PI / 2;
  ice.renderOrder = -2;
  gifts.add(ice);

  // Reuse the batch below the ice, fading the reflection before it reaches the rim.
  const mirror = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    vertexColors: true, transparent: true, depthWrite: false, uniforms: { flash },
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 reflection;
      varying float depth;
      void main() {
        depth = position.y;

        vec3 p = position * vec3(1., -.38, 1.);
        p.x += .012 * sin(160. * depth + p.x * 9.);
        // Intersect the orthographic ray with the ice at y = 0.
        float pitch = viewMatrix[1].z;
        vec2 hit = p.xz - p.y * vec2(viewMatrix[0].z, viewMatrix[2].z) / max(.001, pitch);
        reflection = color * smoothstep(.01, .12, pitch) * (1. - smoothstep(2.92, 3.12, length(hit)));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 reflection;
      varying float depth;
      uniform float flash;
      void main() {
        gl_FragColor = vec4(reflection, (.32 + .16 * flash) * exp(-6.8 * depth));
      }
    `,
  }));
  mirror.material.side = THREE.BackSide;
  mirror.renderOrder = -1;
  gifts.add(mirror);
  return gifts;
}
