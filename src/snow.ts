export function makeSnow() {
  const canvas = document.createElement('canvas');
  canvas.className = 'snow';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d')!;

  // Cache the soft flakes and the occasional six-armed crystal at full resolution.
  const sprites = [false, true].map(crystal => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const pen = sprite.getContext('2d')!;
    pen.translate(32, 32);
    const gradient = pen.createRadialGradient(0, 0, 0, 0, 0, 32);
    gradient.addColorStop(0, crystal ? '#ffffff73' : '#ffffff');
    gradient.addColorStop(.4, crystal ? '#bcdeff22' : '#deefffc0');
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
      const scale = Math.min(devicePixelRatio, 1.5);
      const nextCount = Math.ceil(Math.min(flakes.length, w * h / 1650) * [1, .75, .5][quality]);
      // Reuse the snow already painted behind the poster when WebGL starts.
      if (width === w && height === h && ratio === scale && count === nextCount) return;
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
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < count; i++) {
        const { x, y, depth, crystal } = flakes[i];
        const size = crystal ? 10 + depth * 10 : 2 + depth * 5;
        const phase = x * 60 + time * (.4 + depth * .45);
        const left = ((x * width + time * (6 + depth * 10) + Math.sin(phase) * 20 + 40) % (width + 48)) - 24;
        const top = (y * height + time * (19 + depth * 55)) % (height + 48) - 24;
        ctx.globalAlpha = .22 + depth * .37 + Math.cos(phase) * .07;
        if (crystal) {
          ctx.save();
          ctx.translate(left, top);
          ctx.rotate(phase * .45);
          ctx.drawImage(sprites[1], -size / 2, -size / 2, size, size);
          ctx.restore();
        } else {
          ctx.drawImage(sprites[0], left, top, size, size);
        }
      }
    },
  };
}
