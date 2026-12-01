window.onerror = function(m, s, l, c, e) { alert('ERR: ' + m + ' | Файл: ' + s + ' | Стр: ' + l); };

import { Input } from './game/input.js';
import { Renderer } from './game/render.js';
import { OfflineGame } from './offline.js';

const canvas = document.getElementById('c');
const input = new Input(canvas);
const renderer = new Renderer(canvas, input);

const tg = window.Telegram?.WebApp;
tg?.ready();
const tgUser = tg?.initDataUnsafe?.user;
const name = tgUser ? `${tgUser.first_name}` : 'Вы';

let mySkin = { type: 'solid', color: '#44ddff' };
let game = null;

const menuEl = document.getElementById('menu');
const hudEl = document.getElementById('hud');
const topEl = document.getElementById('top');
const deathEl = document.getElementById('death');

function startGame() {
  try {
    menuEl.classList.add('hidden');
    hudEl.classList.remove('hidden');
    topEl.classList.remove('hidden');
    deathEl.classList.add('hidden');
    hudEl.textContent = `Вы: ${name}`;

    game = new OfflineGame((snapshot) => {
      renderer.onSnapshot(snapshot);
      updateHUD(snapshot);
    });
    game.start(() => input.angle);
  } catch (e) {
    alert('Ошибка запуска:\n' + e.message);
    menuEl.classList.remove('hidden');
  }
}

function updateHUD(snap) {
  const me = snap.players.find(p => p.id === snap.me);
  if (me && !me.alive) {
    deathEl.classList.remove('hidden');
    document.getElementById('death-info').textContent = `Ваша масса: ${Math.floor(me.mass)}`;
    if (game) { game.stop(); game = null; }
  }

  const sorted = [...snap.players].sort((a, b) => b.mass - a.mass).slice(0, 5);
  topEl.innerHTML = sorted.map((p, i) => `${i+1}. ${p.name} — ${Math.floor(p.mass)}`).join('<br>');
}

document.getElementById('btn-offline').onclick = startGame;

document.getElementById('btn-skins').onclick = () => {
  const types = ['solid','rainbow','glow'];
  const i = (types.indexOf(mySkin.type) + 1) % types.length;
  mySkin = types[i] === 'rainbow' ? { type: 'rainbow' }
         : types[i] === 'glow' ? { type: 'glow', glowColor: '#ff44aa' }
         : { type: 'solid', color: `hsl(${Math.random()*360},85%,60%)` };
  alert('Текущий скин: ' + mySkin.type);
};

document.getElementById('btn-top').onclick = () => alert('Глобальный топ доступен только в онлайн-версии.');

document.getElementById('btn-respawn').onclick = () => {
  deathEl.classList.add('hidden');
  startGame();
};

document.getElementById('btn-menu').onclick = () => {
  deathEl.classList.add('hidden');
  menuEl.classList.remove('hidden');
  hudEl.classList.add('hidden');
  topEl.classList.add('hidden');
};

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  renderer.render(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
