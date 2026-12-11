import * as THREE from 'three';
import { makeTree, minSceneWidth } from './tree';
import type { makeBloom } from './bloom';

export function mount(stage: HTMLElement, canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
  const root = document.documentElement;
  const car = root.dataset.mode === 'car';
  const poster = stage.querySelector<HTMLImageElement>('.poster')!;
  const crown = stage.querySelector<HTMLButtonElement>('.star')!;
  const hint = document.querySelector<HTMLElement>('.hint')!;
  const status = document.querySelector<HTMLElement>('.status')!;
  const motion = document.querySelector<HTMLButtonElement>('#motion')!;
  const speedInput = document.querySelector<HTMLInputElement>('#speed')!;
  const immersive = document.querySelector<HTMLButtonElement>('#immersive')!;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const renderer = new THREE.WebGLRenderer({ canvas, context });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  const { tree, ring, glow, crown: crownPosition, setQuality } = makeTree(car);
  const meteor = stage.querySelector<HTMLElement>('.meteor')!;
  const ignite = document.querySelector<HTMLButtonElement>('#ignite')!;
  scene.add(tree, ring);

  canvas.hidden = true;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '左右拖动旋转，向下拖动俯视。也可使用方向键。');
  stage.prepend(canvas);
  const starScreen = new THREE.Vector3();
  const viewCenter = 2.96;
  const viewDistance = Math.hypot(3.2, 15);
  let elevation = Math.atan2(3.2, 15);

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
  let meteorStart = 5;
  let meteorX = .9;
  let meteorY = .11;
  let paused = reduceMotion.matches;
  let speed = speedInput.valueAsNumber;
  let lost = false;
  let dirty = true;
  let drag: { id: number; x: number; y: number } | undefined;
  let bloom: ReturnType<typeof makeBloom> | undefined;

  function resize() {
    width = Math.max(stage.clientWidth, 1);
    height = Math.max(stage.clientHeight, 1);
    const limit = car ? 1 : 1.65;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, limit) * [1, .77, .57][quality];
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    bloom?.resize(width, height);

    const aspect = width / height;
    const viewY = Math.max(7.55, minSceneWidth / aspect) / 2;
    camera.left = -viewY * aspect;
    camera.right = viewY * aspect;
    camera.top = viewY;
    camera.bottom = -viewY;
    camera.updateProjectionMatrix();
    updateView();
    invalidate();
  }

  function updateView() {
    camera.position.set(0, viewCenter + viewDistance * Math.sin(elevation), viewDistance * Math.cos(elevation));
    // A fixed pitch keeps the camera upright at a vertical viewing angle.
    camera.rotation.x = -elevation;
    camera.updateMatrixWorld();
    starScreen.copy(crownPosition).project(camera);
    crown.style.left = `${(starScreen.x + 1) * 50}%`;
    crown.style.top = `${(1 - starScreen.y) * 50}%`;
  }

  function rotateView(yaw: number, pitch: number) {
    tree.rotation.y += yaw;
    const nextElevation = THREE.MathUtils.clamp(elevation + pitch, 0, Math.PI / 2);
    if (elevation !== nextElevation) {
      elevation = nextElevation;
      updateView();
    }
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
    const step = dt * speed;

    if (!paused) {
      time += step;
      if (!drag) tree.rotation.y += step * .165;
    }
    glow.uniforms.time.value = time;
    if (pulse >= 0) {
      pulse += step;
      glow.uniforms.wave.value = 6.5 - pulse * 3.3;
      if (pulse > 2.2) {
        pulse = -1;
        glow.uniforms.wave.value = -1;
      }
    }

    const progress = (time - meteorStart) / 1.3;
    if (!reduceMotion.matches && progress >= 0 && progress < 1) {
      const distance = Math.min(width * .46, height * .65);
      meteor.style.opacity = String(Math.sin(progress * Math.PI) ** .85);
      meteor.style.transform = `translate3d(${width * meteorX}px, ${height * meteorY}px, 0) rotate(-30deg) translateX(${-distance * progress}px)`;
    } else {
      if (meteor.style.opacity !== '0') meteor.style.opacity = '0';
      if (progress >= 1) {
        meteorStart += 11 + 8 * Math.random();
        meteorX = .47 + .48 * Math.random();
        meteorY = .06 + .15 * Math.random();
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
          setQuality(quality);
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
    motion.hidden = !enabled;
    immersive.hidden = !enabled;
    speedInput.disabled = !enabled;
    hint.hidden = !enabled;
    ignite.hidden = !enabled;
    status.textContent = enabled ? '' : '3D 已暂停，正在显示静态画面。';
  }

  function setPaused(value: boolean) {
    paused = value;
    motion.textContent = paused ? '继续播放' : '暂停动画';
    resetClock();
    invalidate();
  }

  function setImmersive(value: boolean) {
    root.toggleAttribute('data-immersive', value);
    immersive.setAttribute('aria-pressed', String(value));
    immersive.textContent = value ? '退出沉浸' : '沉浸欣赏';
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
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    rotateView((event.clientX - drag.x) * .009, (event.clientY - drag.y) * .007);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) {
      drag = undefined;
      sampleStart = 0;
      sampleFrames = 0;
    }
  });
  canvas.addEventListener('keydown', event => {
    switch (event.key) {
      case 'ArrowLeft': rotateView(-.15, 0); break;
      case 'ArrowRight': rotateView(.15, 0); break;
      case 'ArrowUp': rotateView(0, .15); break;
      case 'ArrowDown': rotateView(0, -.15); break;
      default: return;
    }
    event.preventDefault();
  });
  function lightTree() {
    if (reduceMotion.matches) {
      glow.uniforms.lit.value = 1 - glow.uniforms.lit.value;
    } else {
      pulse = 0;
      if (paused) resetClock();
    }
    invalidate();
  }
  crown.addEventListener('click', lightTree);
  ignite.addEventListener('click', lightTree);
  speedInput.addEventListener('input', () => { speed = speedInput.valueAsNumber; });
  motion.addEventListener('click', () => setPaused(!paused));
  reduceMotion.addEventListener('change', event => {
    pulse = -1;
    glow.uniforms.wave.value = -1;
    glow.uniforms.lit.value = 0;
    setPaused(event.matches);
  });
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
