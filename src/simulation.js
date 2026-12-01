const WORLD = {
  width: 3000,
  height: 3000,
  maxFood: 600,
  baseSpeed: 160,
  turnRate: 6.0,
  headRadius: 12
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

  _spawnFood(x = Math.random() * this.worldW, y = Math.random() * this.worldH, mass = 1) {
    const id = this.nextFoodId++;
    this.food.set(id, {
      id, x, y,
      r: 4 + Math.min(mass, 10) * 0.8,
      mass,
      color: `hsl(${Math.random() * 360},80%,60%)`
    });
  }

  addPlayer(id, name, skin) {
    const angle = Math.random() * TAU;
    const startMass = 20;
    const worm = {
      id, name,
      skin: skin || { type: 'solid', color: '#44ddff' },
      x: this.worldW / 2 + (Math.random() - 0.5) * 400,
      y: this.worldH / 2 + (Math.random() - 0.5) * 400,
      angle,
      targetAngle: angle,
      speed: WORLD.baseSpeed,
      mass: startMass,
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
    this._dropMass(w.x, w.y, w.mass);
    this.players.delete(id);
  }

  setTargetAngle(id, angle) {
    const w = this.players.get(id);
    if (w) w.targetAngle = angle;
  }

  tick(dt) {
    for (const w of this.players.values()) {
      if (!w.alive) continue;
      let diff = ((w.targetAngle - w.angle + Math.PI * 3) % TAU) - Math.PI;
      const maxTurn = WORLD.turnRate * dt;
      w.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));

      const speed = WORLD.baseSpeed * (1 - Math.min(w.mass, 400) / 1200);
      w.x += Math.cos(w.angle) * speed * dt;
      w.y += Math.sin(w.angle) * speed * dt;

      w.x = Math.max(0, Math.min(this.worldW, w.x));
      w.y = Math.max(0, Math.min(this.worldH, w.y));

      this._rebuildBody(w);
      this._eatFood(w);
    }
    this._checkCollisions();
  }

  _bodySegments(mass) {
    return Math.min(140, 8 + Math.floor(mass / 2));
  }

  _rebuildBody(w) {
    const segs = this._bodySegments(w.mass);
    const spacing = 10;
    const pts = w.points;
    if (pts.length === 0) {
      pts.push({ x: w.x, y: w.y });
    } else {
      pts[0].x = w.x; pts[0].y = w.y;
    }
    while (pts.length < segs) {
      const last = pts[pts.length - 1];
      const prev = pts[pts.length - 2] || { x: last.x - Math.cos(w.angle) * spacing, y: last.y - Math.sin(w.angle) * spacing };
      const dx = last.x - prev.x, dy = last.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      pts.push({ x: last.x + (dx / len) * spacing, y: last.y + (dy / len) * spacing });
    }
    while (pts.length > segs) pts.pop();
  }

  _eatFood(w) {
    const eatR = 22 + Math.sqrt(w.mass);
    for (const [id, f] of this.food) {
      if (Math.hypot(f.x - w.x, f.y - w.y) < eatR) {
        this.food.delete(id);
        w.mass += f.mass;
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
          if (Math.hypot(p.x - a.x, p.y - a.y) < WORLD.headRadius) {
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
    this._dropMass(worm.x, worm.y, worm.mass);
  }

  _dropMass(x, y, mass) {
    const pieces = Math.min(40, Math.max(3, Math.floor(mass / 2)));
    for (let i = 0; i < pieces; i++) {
      const a = Math.random() * TAU;
      const d = Math.random() * 60;
      this._spawnFood(
        Math.max(0, Math.min(this.worldW, x + Math.cos(a) * d)),
        Math.max(0, Math.min(this.worldH, y + Math.sin(a) * d)),
        Math.max(1, mass / pieces)
      );
    }
  }

  snapshot(forId) {
    return {
      t: Date.now(),
      me: forId,
      players: [...this.players.values()].map(p => ({
        id: p.id, name: p.name, x: p.x, y: p.y, angle: p.angle,
        mass: p.mass, alive: p.alive, skin: p.skin,
        pts: p.points.filter((_, i) => i % 2 === 0).map(pt => [Math.round(pt.x), Math.round(pt.y)])
      })),
      food: [...this.food.values()].map(f => [Math.round(f.x), Math.round(f.y), f.r, f.color])
    };
  }
}
