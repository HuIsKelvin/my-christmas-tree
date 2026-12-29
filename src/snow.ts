import { tiers } from './quality';

export function makeSnow() {
  const canvas = document.createElement('canvas');
  canvas.className = 'snow';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d')!;

  // Keep the sparse, defocused foreground on a low-resolution overlay.
  const front = canvas.cloneNode() as HTMLCanvasElement;
  const stage = document.querySelector<HTMLElement>('.stage')!;
  stage.after(front);
  const near = front.getContext('2d')!;
  let centerX = 0, centerY = 0, span = 0;

  // Cache the soft flakes and the occasional six-armed crystal at full resolution.
  const sprites = ['fine', 'crystal', 'warm', 'near'].map(kind => {
    const crystal = kind === 'crystal';
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const pen = sprite.getContext('2d')!;
    pen.translate(32, 32);
    const gradient = pen.createRadialGradient(0, 0, 0, 0, 0, 32);
    gradient.addColorStop(0, kind === 'warm' ? '#fff2c4' : crystal ? '#ffffff73' : '#ffffff');
    gradient.addColorStop(.4, kind === 'warm' ? '#efc477aa' : crystal ? '#bcdeff22' : '#deefffc0');
    if (kind === 'near') gradient.addColorStop(.65, '#bcdcff66');
    gradient.addColorStop(1, '#b7deff00');
    pen.fillStyle = gradient;
    pen.fillRect(-32, -32, 64, 64);
    if (crystal) {
      pen.strokeStyle = '#e1f4ff';
      pen.lineWidth = 3.5;
      pen.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        pen.rotate(Math.PI / 3);
        pen.moveTo(0, 0);
        pen.lineTo(0, 28);
        pen.moveTo(-7, 21);
        pen.lineTo(0, 14);
        pen.lineTo(7, 21);
      }
      pen.stroke();
    }
    return sprite;
  });

  const flakes = Array.from({ length: 720 }, (_, i) => ({
    x: Math.random(), y: Math.random(), depth: Math.random() ** 2, crystal: i % 22 === 0,
  }));
  let width = 0, height = 0, count = 0, ratio = 0;
  return {
    resize(quality: number, time: number) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      // The soft snow sprites do not need a full Retina backing store.
      const tier = tiers[quality];
      const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(tier.snowPixels / (w * h)));
      const nextCount = Math.ceil(Math.min(flakes.length, w * h / 1650) * tier.snow);
      const bounds = stage.getBoundingClientRect();
      const x = bounds.left + bounds.width / 2, y = bounds.top + bounds.height / 2;
      const size = Math.min(bounds.width, bounds.height);
      // Reuse the snow already painted behind the poster when WebGL starts.
      if (width === w && height === h && ratio === scale && count === nextCount && centerX === x && centerY === y && span === size) return;
      centerX = x;
      centerY = y;
      span = size;
      const foregroundScale = Math.min(.5, scale / 2);
      front.width = w * foregroundScale;
      front.height = h * foregroundScale;
      near.scale(foregroundScale, foregroundScale);
      width = w;
      height = h;
      ratio = scale;
      count = nextCount;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.scale(ratio, ratio);
      this.draw(time);
    },
    draw(time: number) {
      near.clearRect(0, 0, width, height);
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < count; i++) {
        const { x, y, depth, crystal } = flakes[i];
        const foreground = i % 43 === 9;
        const far = !crystal && depth < .32;
        const size = foreground ? 14 + depth * 24 : crystal ? 8 + depth * 9 : far ? 1.6 + depth * 4 : 3 + depth * 4;
        const phase = x * 60 + time * (.4 + depth * .45);
        const left = ((x * width + time * (6 + depth * 10) + Math.sin(phase) * 20 + 40) % (width + 48)) - 24;
        const top = (y * height + time * (foreground ? 38 + depth * 22 : 12 + depth * 52)) % (height + 48) - 24;
        const distance = far && !foreground ? 1 : Math.hypot(left - centerX, (top - centerY) * .74) / span;
        if (foreground) {
          near.globalAlpha = Math.min(.24, Math.max(0, distance - .26)) * (.76 + .24 * Math.sin(phase));
          near.drawImage(sprites[3], left, top, size, size);
          continue;
        }
        ctx.globalAlpha = .19 + depth * .34 + Math.cos(phase) * .07;
        if (crystal) {
          ctx.save();
          ctx.translate(left, top);
          ctx.rotate(phase * .45);
          ctx.drawImage(sprites[1], -size / 2, -size / 2, size, size);
          ctx.restore();
        } else {
          ctx.drawImage(sprites[0], left, top, size, size);
          if (!far && distance < .54) {
            ctx.globalAlpha *= 1 - distance / .54;
            ctx.drawImage(sprites[2], left, top, size, size);
          }
        }
      }
    },
  };
}
