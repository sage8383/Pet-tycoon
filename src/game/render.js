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
    this.canvas.width = innerWidth * devicePixelRatio;
    this.canvas.height = innerHeight * devicePixelRatio;
    this.canvas.style.width = innerWidth + 'px';
    this.canvas.style.height = innerHeight + 'px';
    this.ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  }
  onSnapshot(snap) { this.snap = snap; }
  render(dt) {
    if (!this.snap) return;
    const ctx = this.ctx;
    const W = innerWidth, H = innerHeight;
    ctx.clearRect(0, 0, W, H);

    const me = this.snap.players.find(p => p.id === this.snap.me) || this.snap.players[0];
    if (me) {
      this.cam.x += (me.x - W / 2 - this.cam.x) * Math.min(1, dt * 6);
      this.cam.y += (me.y - H / 2 - this.cam.y) * Math.min(1, dt * 6);
    }

    this._drawGrid(ctx, W, H);
    for (const [x, y, r, color] of this.snap.food) {
      if (x < this.cam.x - 30 || x > this.cam.x + W + 30) continue;
      if (y < this.cam.y - 30 || y > this.cam.y + H + 30) continue;
      ctx.beginPath();
      ctx.arc(x - this.cam.x, y - this.cam.y, r, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
    }
    const others = this.snap.players.filter(p => p.id !== this.snap.me);
    const ordered = [...others, me].filter(Boolean);
    for (const p of ordered) this._drawWorm(ctx, p);
    this.input.render(ctx);
  }
  _drawGrid(ctx, W, H) {
    const step = 100;
    const ox = -this.cam.x % step, oy = -this.cam.y % step;
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = ox; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = oy; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
  }
  _wormColor(skin, i, total) {
    if (skin.type === 'rainbow') return `hsl(${(i * 6 + performance.now() / 15) % 360},90%,60%)`;
    if (skin.type === 'gradient') {
      const t = i / Math.max(1, total);
      return `hsl(${(skin.hueA + (skin.hueB - skin.hueA) * t + 360) % 360},85%,62%)`;
    }
    return skin.color || '#44ddff';
  }
  _drawWorm(ctx, p) {
    const cx = this.cam.x, cy = this.cam.y;
    const pts = p.pts;
    if (!pts || pts.length === 0) return;
    const r = 8 + Math.min(18, Math.sqrt(p.mass));
    if (!p.alive) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (p.skin?.type === 'glow') {
      ctx.shadowColor = p.skin.glowColor || '#44ddff';
      ctx.shadowBlur = 20;
    } else ctx.shadowBlur = 0;
    for (let i = pts.length - 1; i >= 0; i--) {
      const [x, y] = pts[i];
      const sx = x - cx, sy = y - cy;
      if (sx < -50 || sx > innerWidth + 50 || sy < -50 || sy > innerHeight + 50) continue;
      const rr = r * (1 - i / (pts.length * 1.4));
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(3, rr), 0, Math.PI * 2);
      ctx.fillStyle = this._wormColor(p.skin || {}, i, pts.length);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    const [hx, hy] = pts[0];
    ctx.fillStyle = '#000';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.name, hx - cx, hy - cy - r - 8);
  }
}
