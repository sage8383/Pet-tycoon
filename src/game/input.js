export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.angle = 0;
    this.active = false;
    this.origin = { x: 0, y: 0 };
    this.radius = 60;
    this._bind();
  }
  _bind() {
    const c = this.canvas;
    const down = (e) => { this.active = true; this.origin = this._pt(e); };
    const move = (e) => {
      const p = this._pt(e);
      if (this.active) {
        const dx = p.x - this.origin.x, dy = p.y - this.origin.y;
        if (Math.hypot(dx, dy) > 6) this.angle = Math.atan2(dy, dx);
      } else if (e.pointerType === 'mouse') {
        const cx = innerWidth / 2, cy = innerHeight / 2;
        this.angle = Math.atan2(p.y - cy, p.x - cx);
      }
    };
    const up = () => { this.active = false; };
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
  }
  _pt(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  render(ctx) {
    if (!this.active) return;
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(this.origin.x, this.origin.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(this.origin.x + Math.cos(this.angle) * 30,
            this.origin.y + Math.sin(this.angle) * 30, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#44ddff'; ctx.fill();
    ctx.restore();
  }
}
