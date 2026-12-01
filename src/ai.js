export function updateBot(bot, sim) {
  let bestFood = null, bestD = Infinity;
  for (const f of sim.food.values()) {
    const d = Math.hypot(f.x - bot.x, f.y - bot.y);
    if (d < bestD) { bestD = d; bestFood = f; }
  }
  let danger = null;
  for (const p of sim.players.values()) {
    if (p.id === bot.id || !p.alive) continue;
    for (let i = 2; i < p.points.length; i++) {
      const pt = p.points[i];
      if (Math.hypot(pt.x - bot.x, pt.y - bot.y) < 90) { danger = pt; break; }
    }
  }
  let targetAngle;
  if (danger) {
    targetAngle = Math.atan2(bot.y - danger.y, bot.x - danger.x);
  } else if (bestFood) {
    targetAngle = Math.atan2(bestFood.y - bot.y, bestFood.x - bot.x);
  } else {
    targetAngle = Math.random() * Math.PI * 2;
  }
  bot.targetAngle = targetAngle;
}
