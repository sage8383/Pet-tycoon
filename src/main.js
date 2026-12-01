
import { Input } from './game/input.js';
import { Renderer } from './game/render.js';
import { OfflineGame } from './offline.js';

const canvas = document.getElementById('c');
const input = new Input(canvas);
const renderer = new Renderer(canvas, input);

const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();

const tgUser = tg?.initDataUnsafe?.user;
const name = tgUser?.first_name || 'Вы';

let mySkin = {
  type: 'solid',
  color: '#44ddff',
  color2: '#ff44aa',
  glowColor: '#44ddff'
};

let game = null;
let deadShown = false;

const menuEl = document.getElementById('menu');
const hudEl = document.getElementById('hud');
const topEl = document.getElementById('top');
const deathEl = document.getElementById('death');
const skinEl = document.getElementById('skin-menu');

const skinType = document.getElementById('skin-type');
const color1 = document.getElementById('skin-color1');
const color2 = document.getElementById('skin-color2');
const preview = document.getElementById('skin-preview');
const previewCtx = preview.getContext('2d');

function startGame() {
  try {
    if (game) {
      game.stop();
      game = null;
    }

    deadShown = false;

    menuEl.classList.add('hidden');
    skinEl.classList.add('hidden');
    deathEl.classList.add('hidden');

    hudEl.classList.remove('hidden');
    topEl.classList.remove('hidden');

    hudEl.textContent = `Вы: ${name}`;

    game = new OfflineGame((snapshot) => {
      renderer.onSnapshot(snapshot);
      updateHUD(snapshot);
    }, { ...mySkin });

    game.start(() => input.angle);

  } catch (e) {
    alert('Ошибка запуска: ' + e.message);

    menuEl.classList.remove('hidden');
    hudEl.classList.add('hidden');
    topEl.classList.add('hidden');
  }
}

function updateHUD(snap) {
  const me = snap.players.find(p => p.id === snap.me);

  if (me) {
    hudEl.textContent =
      `Вы: ${name} | Масса: ${Math.floor(me.mass)}`;
  }

  if (me && !me.alive && !deadShown) {
    deadShown = true;

    deathEl.classList.remove('hidden');

    document.getElementById('death-info').textContent =
      `Ваша масса: ${Math.floor(me.mass)}`;
  }

  const sorted = [...snap.players]
    .sort((a, b) => b.mass - a.mass)
    .slice(0, 5);

  topEl.innerHTML = sorted
    .map((p, i) =>
      `${i + 1}. ${p.name} — ${Math.floor(p.mass)}`
    )
    .join('<br>');
}

// Главное меню.
document.getElementById('btn-offline').onclick = startGame;

document.getElementById('btn-skins').onclick = () => {
  menuEl.classList.add('hidden');
  skinEl.classList.remove('hidden');

  skinType.value = mySkin.type;
  color1.value = mySkin.color || '#44ddff';
  color2.value = mySkin.color2 || '#ff44aa';
};

document.getElementById('btn-top').onclick = () => {
  alert('Глобальный топ появится в онлайн-версии.');
};

// Меню смерти.
document.getElementById('btn-respawn').onclick = startGame;

document.getElementById('btn-menu').onclick = () => {
  if (game) {
    game.stop();
    game = null;
  }

  deathEl.classList.add('hidden');
  hudEl.classList.add('hidden');
  topEl.classList.add('hidden');
  menuEl.classList.remove('hidden');
};

// Редактор скинов.
function readSkin() {
  const type = skinType.value;
  const first = color1.value;
  const second = color2.value;

  return {
    type,
    color: first,
    color2: second,
    glowColor: first
  };
}

document.getElementById('skin-apply').onclick = () => {
  mySkin = readSkin();
  skinEl.classList.add('hidden');
  menuEl.classList.remove('hidden');
};

document.getElementById('skin-back').onclick = () => {
  skinEl.classList.add('hidden');
  menuEl.classList.remove('hidden');
};

skinType.onchange = () => {
  // Обновление предпросмотра происходит автоматически.
};

color1.oninput = () => {};
color2.oninput = () => {};

// Анимированный предпросмотр.
function drawSkinPreview(now) {
  const w = preview.width;
  const h = preview.height;

  previewCtx.clearRect(0, 0, w, h);

  const skin = readSkin();
  const segments = 22;
  const centerY = h / 2;

  previewCtx.lineCap = 'round';
  previewCtx.lineJoin = 'round';

  for (let i = segments - 1; i >= 0; i--) {
    const t = i / (segments - 1);

    const x = 18 + t * (w - 36);
    const y = centerY +
      Math.sin(now / 280 + i * 0.32) * 19;

    const radius = 10;

    let color = skin.color;

    if (skin.type === 'rainbow') {
      color = `hsl(${(now / 12 + i * 13) % 360},90%,60%)`;
    }

    if (skin.type === 'gradient') {
      const a = parseInt(skin.color.slice(1), 16);
      const b = parseInt(skin.color2.slice(1), 16);

      const ar = (a >> 16) & 255;
      const ag = (a >> 8) & 255;
      const ab = a & 255;

      const br = (b >> 16) & 255;
      const bg = (b >> 8) & 255;
      const bb = b & 255;

      const r = Math.round(ar + (br - ar) * t);
      const g = Math.round(ag + (bg - ag) * t);
      const bl = Math.round(ab + (bb - ab) * t);

      color = `rgb(${r},${g},${bl})`;
    }

    previewCtx.beginPath();
    previewCtx.arc(x, y, radius, 0, Math.PI * 2);

    if (skin.type === 'glow') {
      previewCtx.shadowColor = skin.glowColor;
      previewCtx.shadowBlur = 15;
    } else {
      previewCtx.shadowBlur = 0;
    }

    previewCtx.fillStyle = color;
    previewCtx.fill();
  }

  previewCtx.shadowBlur = 0;

  previewCtx.beginPath();
  previewCtx.arc(
    w - 18,
    centerY + Math.sin(now / 280 + segments * 0.32) * 19,
    3,
    0,
    Math.PI * 2
  );

  previewCtx.fillStyle = '#fff';
  previewCtx.fill();

  requestAnimationFrame(drawSkinPreview);
}

requestAnimationFrame(drawSkinPreview);

// Игровой цикл.
let last = performance.now();

function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  renderer.render(dt);

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
