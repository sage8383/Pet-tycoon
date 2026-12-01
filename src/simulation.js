
const WORLD = {
  width: 3000,
  height: 3000,
  maxFood: 600,
  baseSpeed: 160,
  turnRate: 6,
  headRadius: 12,
  segmentSpacing: 12
};

const TAU = Math.PI * 2;

export class Simulation {
  constructor() {
    this.worldW = WORLD.width;
    this.worldH = WORLD.height;
    this.players = new Map();
    this.food = new Map();
    this.nextFoodId = 1;
    this.maxFood = WORLD.maxFood;
    this._seedFood();
  }

  _seedFood() {
    while (this.food.size < this.maxFood) this._spawnFood();
  }

  _spawnFood(x = Math.random() * this.worldW,
             y = Math.random() * this.worldH, mass = 1) {
    const id = this.nextFoodId++;

    this.food.set(id, {
      id, x, y, mass,
      r: 4 + Math.min(mass, 10) * 0.8,
      color: `hsl(${Math.random() * 360},80%,60%)`
    });
  }

  _findSpawn() {
    for (let attempt = 0; attempt < 100; attempt++) {
      const x = 150 + Math.random() * (this.worldW - 300);
      const y = 150 + Math.random() * (this.worldH - 300);

      const safe = [...this.players.values()].every(p =>
        !p.alive || Math.hypot(p.x - x, p.y - y) > 450
      );

      if (safe) return { x, y };
    }

    // Запасной вариант: свободные угловые области карты.
    const corners = [
      { x: 250, y: 250 },
      { x: 2750, y: 250 },
      { x: 250, y: 2750 },
      { x: 2750, y: 2750 }
    ];

    corners.sort((a, b) => {
      const nearest = pos => Math.min(
        ...[...this.players.values()].filter(p => p.alive)
          .map(p => Math.hypot(p.x - pos.x, p.y - pos.y)),
        Infinity
      );

      return nearest(b) - nearest(a);
    });

    return corners[0];
  }

  addPlayer(id, name, skin) {
    const pos = this._findSpawn();
    const angle = Math.random() * TAU;

    const worm = {
      id,
      name,
      skin: skin || { type: 'solid', color: '#44ddff' },
      x: pos.x,
      y: pos.y,
      angle,
      targetAngle: angle,
      speed: WORLD.baseSpeed,
      mass: 20,
      points: [],
      alive: true,
      killer: null
    };

    this._rebuildBody(worm);
    this.players.set(id, worm);

    return worm;
  }

  removePlayer(id) {
    const w = this.players.get(id);
    if (!w) return;

    this.players.delete(id);
  }

  setTargetAngle(id, angle) {
    const w = this.players.get(id);
    if (w) w.targetAngle = angle;
  }

  _bodySegments(mass) {
    return Math.min(
      140,
      8 + Math.floor(Math.max(0, mass - 20) / 3)
    );
  }

  getBodyRadius(mass) {
    return 8 + Math.min(7, Math.sqrt(mass) * 0.35);
  }

  _rebuildBody(w) {
    const count = this._bodySegments(w.mass);
    const spacing = WORLD.segmentSpacing;
    const pts = w.points;

    if (pts.length === 0) {
      pts.push({ x: w.x, y: w.y });

      for (let i = 1; i < count; i++) {
        pts.push({
          x: w.x - Math.cos(w.angle) * spacing * i,
          y: w.y - Math.sin(w.angle) * spacing * i
        });
      }

      return;
    }

    // Обновляем голову.
    pts[0].x = w.x;
    pts[0].y = w.y;

    // Каждый следующий сегмент следует за предыдущим.
    for (let i = 1; i < Math.min(pts.length, count); i++) {
      const prev = pts[i - 1];
      const current = pts[i];

      const dx = current.x - prev.x;
      const dy = current.y - prev.y;
      const distance = Math.hypot(dx, dy);

      if (distance > spacing) {
        const ratio = spacing / distance;

        current.x = prev.x + dx * ratio;
        current.y = prev.y + dy * ratio;
      }
    }

    // Добавляем новые сегменты при росте.
    while (pts.length < count) {
      const last = pts[pts.length - 1];
      const prev = pts[pts.length - 2] || last;

      const dx = last.x - prev.x;
      const dy = last.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;

      pts.push({
        x: last.x + dx / len * spacing,
        y: last.y + dy / len * spacing
      });
    }

    while (pts.length > count) {
      pts.pop();
    }
  }

  tick(dt) {
    for (const w of this.players.values()) {
      if (!w.alive) continue;

      let diff = ((w.targetAngle - w.angle + Math.PI * 3) % TAU) - Math.PI;
      const maxTurn = WORLD.turnRate * dt;

      w.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));

      const speed = WORLD.baseSpeed *
        (1 - Math.min(w.mass, 400) / 1200);

      w.x += Math.cos(w.angle) * speed * dt;
      w.y += Math.sin(w.angle) * speed * dt;

      w.x = Math.max(0, Math.min(this.worldW, w.x));
      w.y = Math.max(0, Math.min(this.worldH, w.y));

      this._rebuildBody(w);
      this._eatFood(w);
    }

    this._checkCollisions();
  }

  _eatFood(w) {
    const eatR = this.getBodyRadius(w.mass) + 12;

    for (const [id, f] of this.food) {
      if (Math.hypot(f.x - w.x, f.y - w.y) < eatR + f.r) {
        this.food.delete(id);
        w.mass += f.mass;

        // Сразу обновляем длину после еды.
        this._rebuildBody(w);
        this._spawnFood();
      }
    }
  }

  _checkCollisions() {
    const alive = [...this.players.values()].filter(p => p.alive);

    for (const a of alive) {
      if (!a.alive) continue;

      for (const b of alive) {
        if (a === b) continue;

        for (let i = 2; i < b.points.length; i++) {
          const p = b.points[i];

          if (Math.hypot(p.x - a.x, p.y - a.y) <
              this.getBodyRadius(a.mass) + 3) {
            this._kill(a, b);
            break;
          }
        }
      }
    }
  }

  _kill(worm, killer) {
    if (!worm.alive) return;

    worm.alive = false;
    worm.killer = killer ? killer.name : null;

    // Превращаем тело в съедобные шарики.
    this._dropMass(worm);
  }

  _dropMass(worm) {
    const pts = worm.points;
    const pieces = Math.min(60, Math.max(8, Math.floor(worm.mass / 2)));
    const massPerPiece = Math.max(1, worm.mass / pieces);

    for (let i = 0; i < pieces; i++) {
      const index = Math.floor(
        i * (pts.length - 1) / Math.max(1, pieces - 1)
      );

      const point = pts[index] || { x: worm.x, y: worm.y };

      const angle = Math.random() * TAU;
      const distance = Math.random() * 25;

      this._spawnFood(
        Math.max(0, Math.min(this.worldW,
          point.x + Math.cos(angle) * distance)),
        Math.max(0, Math.min(this.worldH,
          point.y + Math.sin(angle) * distance)),
        massPerPiece
      );
    }
  }

  snapshot(forId) {
    return {
      t: Date.now(),
      me: forId,

      players: [...this.players.values()].map(p => ({
        id: p.id,
        name: p.name,
        x: p.x,
        y: p.y,
        angle: p.angle,
        mass: p.mass,
        alive: p.alive,
        skin: p.skin,
        pts: p.points.map(pt => [
          Math.round(pt.x),
          Math.round(pt.y)
        ])
      })),

      food: [...this.food.values()].map(f => [
        Math.round(f.x),
        Math.round(f.y),
        f.r,
        f.color
      ])
    };
  }
}
