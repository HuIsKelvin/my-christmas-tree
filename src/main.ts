import { setupSettings } from './settings';

const stage = document.querySelector<HTMLElement>('.stage')!;
const status = document.querySelector<HTMLElement>('.status')!;
const canvas = document.createElement('canvas');

async function start() {
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  try {
    const context = canvas.getContext('webgl2', {
      alpha: true, antialias: document.documentElement.dataset.mode !== 'car', powerPreference: 'low-power',
    });
    if (!context) throw new Error('WebGL 2 is unavailable');
    const { mount } = await import('./scene');
    mount(stage, canvas, context);
  } catch {
    status.textContent = '当前浏览器显示静态画面。';
  }
}

setupSettings();
start();
