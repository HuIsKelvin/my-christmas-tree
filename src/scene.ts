import * as THREE from 'three';
import { initialTier, mode, tiers } from './quality';
import { makeGifts } from './gifts';
import { makeTree, minSceneWidth } from './tree';
import type { makeSnow } from './snow';
import type { makeBloom } from './bloom';

export async function mount(
  stage: HTMLElement, canvas: HTMLCanvasElement, context: WebGL2RenderingContext, snow: ReturnType<typeof makeSnow>,
) {
  const root = document.documentElement;
  const poster = stage.querySelector<HTMLImageElement>('.poster')!;
  const crown = stage.querySelector<HTMLButtonElement>('.star')!;
  const status = document.querySelector<HTMLElement>('.status')!;
  const motion = document.querySelector<HTMLButtonElement>('#motion')!;
  const speedInput = document.querySelector<HTMLInputElement>('#speed')!;
  const immersive = document.querySelector<HTMLButtonElement>('#immersive')!;
  const toolbar = immersive.closest('footer')!;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const renderer = new THREE.WebGLRenderer({ canvas, context });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  const { tree, ring, glow, flash, crown: crownPosition, setQuality } = makeTree();
  const ignite = document.querySelector<HTMLButtonElement>('#ignite')!;
  scene.add(tree, ring, makeGifts(flash));

  canvas.hidden = true;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '左右拖动旋转，向下拖动俯视，双指捏合或张开缩放。也可用方向键调整视角，加减键缩放，0 键复原大小。');
  stage.prepend(canvas);
  const starScreen = new THREE.Vector3();
  const viewCenter = 3.04;
  const viewDistance = Math.hypot(3.2, 15);
  let elevation = Math.atan2(3.2, 15);

  let width = 0;
  let height = 0;
  let quality = initialTier;
  setQuality(quality);
  let raf = 0;
  let time = 0;
  let lastFrame = 0;
  let eligibleFrame = 0;
  let nextSnowFrame = 0;
  let sampleStart = 0;
  let sampleFrames = 0;
  let pulse = -1;
  let paused = reduceMotion.matches;
  let speed = speedInput.valueAsNumber;
  let lost = false;
  let dirty = true;
  const pointers: PointerEvent[] = [];
  let tapStart: PointerEvent | undefined;
  let exitTimer: number | undefined;
  let pinchDistance = 0;
  let bloom: ReturnType<typeof makeBloom> | undefined;

  function resize() {
    width = Math.max(stage.clientWidth, 1);
    height = Math.max(stage.clientHeight, 1);
    const tier = tiers[quality];
    const pixelBudget = Math.sqrt(tier.pixels / (width * height));
    const pixelRatio = Math.min(Math.min(window.devicePixelRatio || 1, 1.65) * tier.scale, pixelBudget);
    renderer.setDrawingBufferSize(width, height, pixelRatio);
    bloom?.resize(width, height);
    snow.resize(quality, time);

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
    const sin = Math.sin(elevation), cos = Math.cos(elevation);
    // At intermediate pitches the front rim projects below the default frame.
    // Shift along camera-up only, leaving the user's zoom and initial framing intact.
    const offset = Math.max(0, viewCenter * cos + ring.geometry.parameters.outerRadius * sin - camera.top);
    camera.position.set(0, viewCenter + viewDistance * sin - offset * cos, viewDistance * cos + offset * sin);
    // A fixed pitch keeps the camera upright at a vertical viewing angle.
    camera.rotation.x = -elevation;
    camera.updateMatrixWorld();
    starScreen.copy(crownPosition).project(camera);
    crown.style.visibility = Math.abs(starScreen.y) > 1 ? 'hidden' : '';
    crown.style.left = `${(starScreen.x + 1) * 50}%`;
    crown.style.top = `${(1 - starScreen.y) * 50}%`;
  }

  function setZoom(value: number) {
    const zoom = THREE.MathUtils.clamp(value, .65, 1.6);
    if (camera.zoom === zoom) return;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    updateView();
    invalidate();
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
    nextSnowFrame = 0;
    sampleStart = 0;
    sampleFrames = 0;
  }

  function updatePulse() {
    const ramp = (from: number, to: number) => THREE.MathUtils.smoothstep(pulse, from, to);
    const { charge, burst, rise, wave } = glow.uniforms;
    charge.value = ramp(0, .4) - ramp(.4, .8);
    burst.value = ramp(.4, .63) - ramp(.63, 1.04);
    // Reach the lower branches at 2.4s, then let the bright arc orbit the base.
    wave.value = pulse < 0 ? -1 : pulse < .8 ? 7.3 - 1.18 * ramp(.55, .8)
      : Math.max(-1, 6.12 - (pulse - .8) * 3.35);
    flash.value = ramp(2.25, 2.65) - ramp(2.65, 3.45);
    rise.value = ramp(2.85, 4);
  }

  function frame(now: number) {
    raf = 0;
    const active = !paused || pulse >= 0;
    if (!dirty && !active) return;

    const tier = tiers[quality];
    const interval = 1000 / tier.fps;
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
      // Keep the slow snow layers independent of the interactive tree's frame rate.
      if (now + 1 >= nextSnowFrame) {
        snow.draw(time);
        const snowInterval = 1000 / tier.snowFps;
        nextSnowFrame = now - nextSnowFrame < snowInterval
          ? nextSnowFrame + snowInterval
          : now + snowInterval;
      }
      if (pointers.length === 0) tree.rotation.y += step * .165;
    }
    glow.uniforms.time.value = time;
    if (pulse >= 0) {
      pulse += step;
      if (pulse >= 4) pulse = -1;
      updatePulse();
    }

    if (bloom) bloom.render();
    else renderer.render(scene, camera);

    if (!paused && pointers.length === 0 && quality < tiers.length - 1) {
      if (!sampleStart) sampleStart = now;
      else sampleFrames++;
      const elapsed = now - sampleStart;
      // Check against this tier's own target, so a stable 30 Hz stays at 30 Hz.
      if (elapsed >= 1500) {
        if (sampleFrames * 1000 / elapsed < tier.dropBelow) {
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
    ignite.hidden = !enabled;
    status.textContent = enabled ? '' : '3D 已暂停';
  }

  function setPaused(value: boolean) {
    paused = value;
    motion.toggleAttribute('data-paused', paused);
    motion.textContent = paused ? '继续' : '暂停';
    resetClock();
    invalidate();
  }

  function showToolbar(hideAfter = 0) {
    window.clearTimeout(exitTimer);
    toolbar.hidden = false;
    if (hideAfter) {
      exitTimer = window.setTimeout(() => { toolbar.hidden = true; }, hideAfter);
    }
  }

  function setImmersive(value: boolean) {
    root.toggleAttribute('data-immersive', value);
    showToolbar(value ? 5000 : 0);
    immersive.setAttribute('aria-pressed', String(value));
    immersive.textContent = value ? '退出沉浸' : '沉浸';
    if (value) root.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  // Keep the poster visible while the GPU compiles the scene shaders.
  await renderer.compileAsync(scene, camera);
  resize();
  renderer.render(scene, camera);
  showScene(true);
  setPaused(paused);
  function resizeIfNeeded() {
    // The first observer notification normally repeats the size used for the first frame.
    if (stage.clientWidth !== width || stage.clientHeight !== height) resize();
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(resizeIfNeeded).observe(stage);
  else window.addEventListener('resize', resizeIfNeeded);

  function fingerDistance() {
    const [a, b] = pointers;
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }

  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.length >= 2 || lost) return;
    pointers.push(event);
    tapStart = pointers.length === 1 && root.hasAttribute('data-immersive') ? event : undefined;
    if (pointers.length === 2) {
      pinchDistance = Math.max(1, fingerDistance()) / camera.zoom;
      // A pinch starting on the crown should not also trigger its click.
      canvas.setPointerCapture(pointers[0].pointerId);
    } else if (event.target === crown) {
      crown.setPointerCapture(event.pointerId);
      return;
    }
    canvas.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    const index = pointers.findIndex(p => p.pointerId === event.pointerId);
    if (index < 0) return;
    const previous = pointers[index];
    pointers[index] = event;
    if (tapStart && Math.hypot(event.clientX - tapStart.clientX, event.clientY - tapStart.clientY) > 6) {
      tapStart = undefined;
    }
    if (pointers.length === 2) {
      setZoom(fingerDistance() / pinchDistance);
    } else if (event.target !== crown) {
      rotateView((event.clientX - previous.clientX) * .009, (event.clientY - previous.clientY) * .007);
    }
  });
  function endPointer(event: PointerEvent) {
    const index = pointers.findIndex(p => p.pointerId === event.pointerId);
    if (index < 0) return;
    pointers.splice(index, 1);
    if (tapStart && event.type === 'pointerup' && root.hasAttribute('data-immersive')) showToolbar(30000);
    tapStart = undefined;
    if (!pointers.length) {
      sampleStart = 0;
      sampleFrames = 0;
    }
  }
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', endPointer);
  stage.addEventListener('wheel', event => {
    if (!event.ctrlKey || lost) return;
    event.preventDefault();
    setZoom(camera.zoom * Math.exp(-event.deltaY * .01));
  }, { passive: false });
  canvas.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case '+': case '=': setZoom(camera.zoom + .1); break;
      case '-': setZoom(camera.zoom - .1); break;
      case '0': setZoom(1); break;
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
    } else if (pulse < 0) {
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
    updatePulse();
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
    pointers.length = 0;
    tapStart = undefined;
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
    // Avoid allocating the same expensive post-processing buffers after a loss.
    bloom?.dispose();
    bloom = undefined;
    quality = Math.max(quality, 1);
    setQuality(quality);
    resize();
    showScene(true);
  });

  if (mode === 'high') {
    import('./bloom').then(({ makeBloom }) => {
      if (quality || lost) return;
      bloom = makeBloom(renderer, scene, camera);
      resize();
    }).catch(() => {});
  }
}
