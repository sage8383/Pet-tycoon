
export class Renderer {
  constructor(canvas, input) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = input;
    this.cam = { x: 0, y: 0 };
    this.snap = null;

    this._resize();
    addEventListener('resize', () => this._resize());
  }

  _resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);

    this.canvas.width = innerWidth * dpr;
    this.canvas.height = innerHeight * dpr;
    this.canvas.style.width = innerWidth + 'px';
    this.canvas.style.height = innerHeight + 'px';

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  onSnapshot(snap) {
    this.snap = snap;
  }

  render(dt) {
    const ctx = this.ctx;
    const W = innerWidth;
    const H = innerHeight;

    ctx.clearRect(0, 0, W, H);

    if (!this.snap) return;

    const me = this.snap.players.find(p => p.id === this.snap.me);

    if (me) {
      this.cam.x += (me.x - W / 2 - this.cam.x) *
        Math.min(1, dt * 6);

      this.cam.y += (me.y - H / 2 - this.cam.y) *
        Math.min(1, dt * 6);
    }

    this._drawGrid(ctx, W, H);

    for (const [x, y, r, color] of this.snap.food) {
      if (x < this.cam.x - 30 || x > this.cam.x + W + 30) continue;
      if (y < this.cam.y - 30 || y > this.cam.y + H + 30) continue;

      ctx.beginPath();
      ctx.arc(x - this.cam.x, y - this.cam.y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }

    const ordered = this.snap.players
      .filter(p => p.id !== this.snap.me)
      .concat(me ? [me] : []);

    for (const p of ordered) {
      this._drawWorm(ctx, p);
    }

    this.input.render(ctx);
  }

  _drawGrid(ctx, W, H) {
    const step = 100;
    const ox = -this.cam.x % step;
    const oy = -this.cam.y % step;

    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let x = ox; x < W; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }

    for (let y = oy; y < H; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }

    ctx.stroke();
  }

  _mixColor(a, b, t) {
    const parse = color => {
      const value = color.replace('#', '');
      return [
        parseInt(value.slice(0, 2), 16),
        parseInt(value.slice(2, 4), 16),
        parseInt(value.slice(4, 6), 16)
      ];
    };

    const A = parse(a);
    const B = parse(b);

    return '#' + A.map((v, i) =>
      Math.round(v + (B[i] - v) * t)
        .toString(16).padStart(2, '0')
    ).join('');
  }

  _wormColor(skin, i, total) {
    if (skin.type === 'rainbow') {
      return `hsl(${(i * 8 + performance.now() / 15) % 360},90%,60%)`;
    }

    if (skin.type === 'gradient') {
      const t = i / Math.max(1, total - 1);
      return this._mixColor(
        skin.color || '#44ddff',
        skin.color2 || '#ff44aa',
        t
      );
    }

    return skin.color || '#44ddff';
  }

  _drawWorm(ctx, p) {
    if (!p.alive || !p.pts || !p.pts.length) return;

    const radius = 8 + Math.min(7, Math.sqrt(p.mass) * 0.35);
    const skin = p.skin || {};
    const cx = this.cam.x;
    const cy = this.cam.y;

    ctx.save();

    if (skin.type === 'glow') {
      ctx.shadowColor = skin.glowColor || skin.color || '#44ddff';
      ctx.shadowBlur = 18;
    }

    // Все сегменты одинакового радиуса.
    for (let i = p.pts.length - 1; i >= 0; i--) {
      const [x, y] = p.pts[i];
      const sx = x - cx;
      const sy = y - cy;

      if (sx < -radius - 30 || sx > innerWidth + radius + 30 ||
          sy < -radius - 30 || sy > innerHeight + radius + 30) {
        continue;
      }

      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.fillStyle = this._wormColor(skin, i, p.pts.length);
      ctx.fill();
    }

    ctx.shadowBlur = 0;

    const [hx, hy] = p.pts[0];

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.name, hx - cx, hy - cy - radius - 10);

    // Глаза.
    const angle = p.angle || 0;
    const side = radius * 0.45;

    for (const sign of [-1, 1]) {
      const ex = hx - cx + Math.cos(angle) * radius * 0.45
        + Math.cos(angle + Math.PI / 2) * side * sign;

      const ey = hy - cy + Math.sin(angle) * radius * 0.45
        + Math.sin(angle + Math.PI / 2) * side * sign;

      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(2, radius * 0.19), 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(
        ex + Math.cos(angle) * 1.5,
        ey + Math.sin(angle) * 1.5,
        Math.max(1, radius * 0.09),
        0,
        Math.PI * 2
      );
      ctx.fillStyle = '#111';
      ctx.fill();
    }

    ctx.restore();
  }
}
