
import { Simulation } from './simulation.js';
import { updateBot } from './ai.js';

export class OfflineGame {
  constructor(onSnapshot, skin) {
    this.sim = new Simulation();
    this.onSnapshot = onSnapshot;
    this.timer = null;
    this.myId = 'me';

    this.sim.addPlayer(
      this.myId,
      'Вы',
      skin || { type: 'solid', color: '#44ddff' }
    );

    const names = [
      'Bot1', 'Bot2', 'Bot3', 'Bot4', 'Bot5',
      'Bot6', 'Bot7', 'Bot8', 'Bot9'
    ];

    const colors = [
      '#ff5555', '#55ff55', '#ffff55',
      '#ff55ff', '#55ffff', '#ff8844',
      '#8844ff', '#44ff88', '#ff4488'
    ];

    names.forEach((name, i) => {
      const bot = this.sim.addPlayer(
        'bot' + i,
        name,
        { type: 'solid', color: colors[i] }
      );

      bot.mass = 20 + Math.random() * 80;
      this.sim._rebuildBody(bot);
    });
  }

  start(inputAngleFn) {
    this.stop();

    let last = performance.now();

    // Сразу отправляем начальное состояние.
    this.onSnapshot(this.sim.snapshot(this.myId));

    this.timer = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const me = this.sim.players.get(this.myId);

      if (me && me.alive) {
        this.sim.setTargetAngle(this.myId, inputAngleFn());
      }

      for (const p of this.sim.players.values()) {
        if (p.id !== this.myId && p.alive) {
          updateBot(p, this.sim);
        }
      }

      this.sim.tick(dt);

      // Отправляем снимок даже после смерти игрока.
      this.onSnapshot(this.sim.snapshot(this.myId));

    }, 1000 / 30);
  }

  stop() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
