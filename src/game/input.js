
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.angle = 0;
    this.active = false;
    this.origin = { x: 0, y: 0 };
    this.radius = 60;
    this.pointerId = null;

    this._bind();
  }

  _bind() {
    const c = this.canvas;

    // Запрещаем браузеру перехватывать жесты игрового поля
    c.style.touchAction = 'none';

    const down = (e) => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        e.preventDefault();
      }

      this.active = true;
      this.pointerId = e.pointerId;
      this.origin = this._pt(e);

      // Сохраняем управление, даже если палец немного вышел за canvas
      try {
        c.setPointerCapture(e.pointerId);
      } catch (_) {}
    };

    const move = (e) => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        e.preventDefault();
      }

      const p = this._pt(e);

      if (this.active && e.pointerId === this.pointerId) {
        const dx = p.x - this.origin.x;
        const dy = p.y - this.origin.y;

        if (Math.hypot(dx, dy) > 6) {
          this.angle = Math.atan2(dy, dx);
        }
      } else if (e.pointerType === 'mouse') {
        const cx = innerWidth / 2;
        const cy = innerHeight / 2;

        this.angle = Math.atan2(
          p.y - cy,
          p.x - cx
        );
      }
    };

    const up = (e) => {
      if (
        this.pointerId !== null &&
        e.pointerId !== this.pointerId
      ) {
        return;
      }

      this.active = false;
      this.pointerId = null;
    };

    c.addEventListener('pointerdown', down, {
      passive: false
    });

    c.addEventListener('pointermove', move, {
      passive: false
    });

    c.addEventListener('pointerup', up);

    c.addEventListener('pointercancel', up);

    c.addEventListener('lostpointercapture', up);

    // Дополнительная защита от прокрутки на старых браузерах
    c.addEventListener('touchstart', (e) => {
      e.preventDefault();
    }, {
      passive: false
    });

    c.addEventListener('touchmove', (e) => {
      e.preventDefault();
    }, {
      passive: false
    });
  }

  _pt(e) {
    const r = this.canvas.getBoundingClientRect();

    return {
      x: e.clientX - r.left,
      y: e.clientY - r.top
    };
  }

  render(ctx) {
    if (!this.active) return;

    ctx.save();

    ctx.globalAlpha = 0.35;
    ctx.beginPath();

    ctx.arc(
      this.origin.x,
      this.origin.y,
      this.radius,
      0,
      Math.PI * 2
    );

    ctx.fillStyle = '#fff';
    ctx.fill();

    ctx.globalAlpha = 0.8;
    ctx.beginPath();

    ctx.arc(
      this.origin.x + Math.cos(this.angle) * 30,
      this.origin.y + Math.sin(this.angle) * 30,
      22,
      0,
      Math.PI * 2
    );

    ctx.fillStyle = '#44ddff';
    ctx.fill();

    ctx.restore();
  }
}
