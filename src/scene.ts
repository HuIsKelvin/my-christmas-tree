import * as THREE from 'three';
import { makeSnow, makeTree } from './tree';
import type { makeBloom } from './bloom';

export function mount(stage: HTMLElement, canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
  const root = document.documentElement;
  const car = root.dataset.mode === 'car';
  const poster = stage.querySelector<HTMLImageElement>('.poster')!;
  const crown = stage.querySelector<HTMLButtonElement>('.star')!;
  const controls = document.querySelector<HTMLElement>('.controls')!;
  const hint = document.querySelector<HTMLElement>('.hint')!;
  const status = document.querySelector<HTMLElement>('.status')!;
  const motion = document.querySelector<HTMLButtonElement>('#motion')!;
  const immersive = document.querySelector<HTMLButtonElement>('#immersive')!;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const renderer = new THREE.WebGLRenderer({ canvas, context });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  const { tree, star, glow } = makeTree();
  const snowCount = car ? 360 : 900;
  const snow = makeSnow(snowCount);
  const key = new THREE.DirectionalLight('#ffe1ac', 1.9);
  key.position.set(-3, 6, 5);
  scene.add(key, new THREE.HemisphereLight('#bad6fa', '#605044', 1.5), tree, snow);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float haze = pow(max(0.0, 1.0 - r), 3.0);
          float ember = exp(-90.0 * r * r);
          gl_FragColor = vec4(mix(vec3(0.27, 0.39, 0.54), vec3(0.68, 0.46, 0.23), ember), haze * 0.65);
        }
      `,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = -1;
  scene.add(floor);

  canvas.hidden = true;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '拖动或用左右方向键旋转树身');
  stage.prepend(canvas);
  const starScreen = new THREE.Vector3();

  let width = 0;
  let height = 0;
  let quality = 0;
  let raf = 0;
  let time = 0;
  let lastFrame = 0;
  let eligibleFrame = 0;
  let sampleStart = 0;
  let sampleFrames = 0;
  let pulse = -1;
  let paused = reduceMotion.matches;
  let lost = false;
  let dirty = true;
  let drag: { id: number; x: number } | undefined;
  let bloom: ReturnType<typeof makeBloom> | undefined;

  function resize() {
    width = Math.max(stage.clientWidth, 1);
    height = Math.max(stage.clientHeight, 1);
    const limit = car ? 1 : 1.65;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, limit) * [1, .77, .57][quality];
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    glow.uniforms.pixels.value = pixelRatio;
    snow.material.uniforms.pixels.value = pixelRatio;
    bloom?.resize(width, height);

    const aspect = width / height;
    const viewY = Math.max(7.5, 5.5 / aspect) / 2;
    camera.left = -viewY * aspect;
    camera.right = viewY * aspect;
    camera.top = viewY;
    camera.bottom = -viewY;
    camera.position.set(0, 5.04, 15);
    camera.lookAt(0, 2.96, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    starScreen.copy(star.position).project(camera);
    crown.style.left = `${(starScreen.x + 1) * 50}%`;
    crown.style.top = `${(1 - starScreen.y) * 50}%`;
    invalidate();
  }

  function schedule() {
    if (!raf && !document.hidden && !lost) raf = requestAnimationFrame(frame);
  }

  function invalidate() {
    dirty = true;
    schedule();
  }

  function resetClock() {
    lastFrame = 0;
    eligibleFrame = 0;
    sampleStart = 0;
    sampleFrames = 0;
  }

  function frame(now: number) {
    raf = 0;
    const active = !paused || pulse >= 0;
    if (!dirty && !active) return;

    const interval = car ? 1000 / 30 : 1000 / 60;
    if (now + 1 < eligibleFrame) {
      schedule();
      return;
    }
    dirty = false;
    eligibleFrame = eligibleFrame && Math.abs(now - eligibleFrame) < interval
      ? eligibleFrame + interval
      : now + interval;
    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, .1) : 0;
    lastFrame = now;

    if (!paused) {
      time += dt;
      if (!drag) tree.rotation.y += dt * .165;
    }
    star.rotation.y = -tree.rotation.y;
    glow.uniforms.time.value = time;
    snow.material.uniforms.time.value = time;
    if (pulse >= 0) {
      pulse += dt;
      glow.uniforms.wave.value = 6.5 - pulse * 3.3;
      if (pulse > 2.2) {
        pulse = -1;
        glow.uniforms.wave.value = -1;
      }
    }

    if (bloom) bloom.render();
    else renderer.render(scene, camera);

    if (!paused && !drag && quality < 2) {
      if (!sampleStart) sampleStart = now;
      sampleFrames++;
      if (now - sampleStart > 2400) {
        const fps = sampleFrames * 1000 / (now - sampleStart);
        if (fps < (car ? 24 : 38)) {
          quality++;
          snow.geometry.setDrawRange(0, Math.floor(snowCount * (1 - quality * .3)));
          bloom?.dispose();
          bloom = undefined;
          resize();
        }
        sampleStart = now;
        sampleFrames = 0;
      }
    }
    if (active) schedule();
  }

  function showScene(enabled: boolean) {
    canvas.hidden = !enabled;
    poster.hidden = enabled;
    crown.hidden = !enabled;
    controls.hidden = !enabled;
    hint.hidden = !enabled;
    status.textContent = enabled ? '' : '3D 已暂停，正在显示静态画面。';
  }

  function setPaused(value: boolean) {
    paused = value;
    motion.textContent = paused ? '播放' : '暂停';
    resetClock();
    invalidate();
  }

  function setImmersive(value: boolean) {
    root.toggleAttribute('data-immersive', value);
    immersive.setAttribute('aria-pressed', String(value));
    immersive.textContent = value ? '退出沉浸' : '沉浸';
    if (value) root.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  resize();
  renderer.render(scene, camera);
  showScene(true);
  setPaused(paused);
  new ResizeObserver(resize).observe(stage);

  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    tree.rotation.y += (event.clientX - drag.x) * .009;
    drag.x = event.clientX;
    invalidate();
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) {
      drag = undefined;
      sampleStart = 0;
      sampleFrames = 0;
    }
  });
  canvas.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    tree.rotation.y += event.key === 'ArrowRight' ? .15 : -.15;
    invalidate();
  });
  crown.addEventListener('click', () => {
    if (reduceMotion.matches) {
      glow.uniforms.wave.value = glow.uniforms.wave.value < 0 ? 6 : -1;
    } else {
      pulse = 0;
      if (paused) resetClock();
    }
    invalidate();
  });
  motion.addEventListener('click', () => setPaused(!paused));
  reduceMotion.addEventListener('change', event => setPaused(event.matches));
  immersive.addEventListener('click', () => setImmersive(!root.hasAttribute('data-immersive')));
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && root.hasAttribute('data-immersive')) setImmersive(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && root.hasAttribute('data-immersive')) setImmersive(false);
  });

  function stopFrame() {
    cancelAnimationFrame(raf);
    raf = 0;
    resetClock();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopFrame();
    else invalidate();
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    stopFrame();
    setImmersive(false);
    showScene(false);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    resize();
    showScene(true);
  });

  if (!car && new URLSearchParams(location.search).get('quality') === 'high') {
    import('./bloom').then(({ makeBloom }) => {
      if (quality || lost) return;
      bloom = makeBloom(renderer, scene, camera);
      resize();
    }).catch(() => {});
  }
}
