import { makeSnow } from './snow';
import { setupSettings } from './settings';

const stage = document.querySelector<HTMLElement>('.stage')!;
const status = document.querySelector<HTMLElement>('.status')!;
const canvas = document.createElement('canvas');

async function start() {
  const snow = makeSnow();
  snow.resize(0, 0);
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  try {
    const context = canvas.getContext('webgl2', {
      alpha: true, antialias: true, powerPreference: 'low-power',
    });
    if (!context) throw new Error('WebGL 2 is unavailable');
    const { mount } = await import('./scene');
    await mount(stage, canvas, context, snow);
  } catch {
    status.textContent = '静态画面';
    window.addEventListener('resize', () => snow.resize(0, 0));
  }
}

setupSettings();
start();
