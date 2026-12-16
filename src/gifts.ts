import * as THREE from 'three';

// Batch all the stationary boxes and ribbons into one draw call.
export function makeGifts() {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const red = 0xe93238;
  const gold = 0xffcc76;
  const color = new THREE.Color();

  function gift(x: number, z: number, size: number, height: number, yaw: number, paper: number, ribbon = red) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    function vertex(u: number, y: number, v: number, tint: number, shade: number) {
      positions.push(x + size * (u * cos + v * sin), y * size, z + size * (v * cos - u * sin));
      // As in the particle shader, these are display colors.
      color.setHex(tint, THREE.LinearSRGBColorSpace).multiplyScalar(shade);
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
      for (const index of shape.index!.array) indices.push(base + index);
    }

    const lid = .15;
    const body = height - lid;
    part(new THREE.BoxGeometry(.94, body, .82), body / 2, paper);
    part(new THREE.BoxGeometry(.95, .045, .83), body - .022, paper, .52);
    part(new THREE.BoxGeometry(1, lid, .88), height - lid / 2, paper, 1.12);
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
        for (const edge of [-1, 1]) {
          vertex(side * .36 * reach, height + .06 + reach * (.185 + .15 * Math.cos(angle)) - edge * .026,
            -.04 * Math.sin(2 * angle) + edge * .095, ribbon, 1.0 + .1 * Math.cos(angle));
        }
        if (i) indices.push(base - 2, base - 1, base, base, base - 1, base + 1);
      }
    }
    part(new THREE.SphereGeometry(.1, 10, 6).scale(1, .86, 1.2), height + .1, ribbon);
  }

  gift(-1.95, 1.36, .58, .82, .32, 0x259165);
  gift(-1.46, 2.02, .44, .78, -.24, 0xc23648, gold);
  gift(-1.02, 1.67, .36, .86, .14, 0x36a377);
  gift(1.78, 1.54, .62, .75, -.36, 0x218b66);
  gift(1.24, 2.04, .42, .74, .24, 0xeed5a6);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexColors: true,
    vertexShader: `
      varying vec3 tint, surface;
      void main() {
        tint = color;
        surface = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 tint, surface;
      void main() {
        vec3 n = normalize(surface) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 light = normalize(vec3(-0.45, 0.85, 0.55));
        float diffuse = max(dot(n, light), 0.0);
        float glint = pow(max(dot(n, normalize(light + vec3(0., 0., 1.))), 0.0), 18.0);
        vec3 warm = vec3(1.0, 0.83, 0.58);
        gl_FragColor = vec4(tint * (0.56 + 0.68 * diffuse) + warm * glint * 0.4, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geometry, material);
}
