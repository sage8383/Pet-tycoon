'use strict';

// ============ TELEGRAM ============
const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }

// ============ КОНСТАНТЫ ============
const WORLD = {
  WIDTH: 2400,          // ширина мира (полоса локаций)
  HEIGHT: 1200,
  BASE_ZONE_X: 0,       // базы игроков слева
  LOCATIONS_START: 600, // локации начинаются после баз
  FINISH_X: 600,        // финиш у первой локации (после кражи)
  BASE_W: 80,
  BASE_H: 100,
  BASE_GAP: 12,
  FLOOR_H: 40,
  SLOT_SIZE: 18,
  SLOTS_PER_FLOOR: 10,
};

const RARITIES = {
  common:    { name:'Обычный',    color:'#aaa',    incomeMult:1,  hatchTime:15,  bossSpeed:1.6 },
  rare:      { name:'Редкий',     color:'#4a9aff', incomeMult:2,  hatchTime:30,  bossSpeed:2.0 },
  epic:      { name:'Эпический',  color:'#b44aff', incomeMult:4,  hatchTime:60,  bossSpeed:2.6 },
  legendary: { name:'Легендарный',color:'#ffaa00', incomeMult:8,  hatchTime:120, bossSpeed:3.4 },
  mythic:    { name:'Мифический', color:'#ff4a4a', incomeMult:16, hatchTime:240, bossSpeed:4.5 },
};

const PET_NAMES = {
  common:    ['Котёнок','Щенок','Хомяк','Кролик'],
  rare:      ['Лисёнок','Панда','Пингвин','Коала'],
  epic:      ['Дракончик','Единорог','Феникс','Грифон'],
  legendary: ['Космо-Кот','Лунный Волк','Титан','Ангел'],
  mythic:    ['Бог Грома','Тёмный Лорд','Хранитель Времени','Дракон Хаоса'],
};

const BASE_INCOME_PER_PET = 1; // монет/сек базово, умножается на множитель редкости

// ============ ЛОКАЦИИ ============
const LOCATIONS = [
  { id:0, name:'Лужайка',   x:600,  rarity:'common',    eggPrice:50,   bossSpeed:1.6 },
  { id:1, name:'Лес',       x:900,  rarity:'rare',      eggPrice:200,  bossSpeed:2.0 },
  { id:2, name:'Пещера',    x:1200, rarity:'epic',      eggPrice:800,  bossSpeed:2.6 },
  { id:3, name:'Вулкан',    x:1500, rarity:'legendary', eggPrice:3200, bossSpeed:3.4 },
  { id:4, name:'Космос',    x:1800, rarity:'mythic',    eggPrice:12000,bossSpeed:4.5 },
];

// ============ СОСТОЯНИЕ ИГРЫ ============
const state = {
  coins: 100,
  gems: 0,
  speedLevel: 1,           // уровень беговой дорожки
  speedMult: 1.0,
  bases: [],               // 6 баз
  player: { x: 300, y: 600, vx:0, vy:0, r:14, speed:2.2, batCooldown:0 },
  camera: { x:0, y:0 },
  pets: [],                // питомцы на базах {baseId, floor, slot, rarity, name, hatchEnd, income}
  runningBoss: null,       // {bossSpeed, catchDist, carryingEgg, fromLocation}
  carriedEgg: null,        // {rarity, name, hatchTime}
  bots: [],                // другие "игроки" (боты)
  time: 0,
  selectedBase: null,
  keys: {},
  joystick: { active:false, dx:0, dy:0, ox:0, oy:0 },
};

// ============ ИНИЦИАЛИЗАЦИЯ ============
function initGame() {
  // Создаём 6 баз
  for (let i = 0; i < 6; i++) {
    state.bases.push({
      id: i,
      x: WORLD.BASE_ZONE_X + 40 + i * (WORLD.BASE_W + WORLD.BASE_GAP),
      y: WORLD.HEIGHT/2 - WORLD.BASE_H/2,
      floors: 1,             // куплено этажей
      maxFloors: 5,
      owner: i === 0 ? 'me' : `bot${i}`,
      trackLevel: 1,         // беговая дорожка базы
    });
  }

  // Боты (другие игроки) с яйцами на базе
  for (let i = 1; i < 6; i++) {
    const b = state.bases[i];
    state.bots.push({
      baseId: i,
      x: b.x + WORLD.BASE_W/2,
      y: b.y + WORLD.BASE_H + 30,
      patrolPhase: Math.random()*Math.PI*2,
    });
  }

  // Создаём стартовых питомцев у игрока (1 этаж, 2 слота заняты)
  addPetToBase(0, 0, 0, 'common');
  addPetToBase(0, 0, 1, 'common');

  state.player.x = state.bases[0].x + WORLD.BASE_W/2;
  state.player.y = state.bases[0].y + WORLD.BASE_H + 40;

  setupInput();
  renderLoop();
  gameLoop();
  incomeLoop();
}

function addPetToBase(baseId, floor, slot, rarity) {
  const r = RARITIES[rarity];
  const names = PET_NAMES[rarity];
  state.pets.push({
    id: Math.random().toString(36).slice(2),
    baseId, floor, slot,
    rarity,
    name: names[Math.floor(Math.random()*names.length)],
    hatchEnd: state.time + r.hatchTime,
    income: r.incomeMult * BASE_INCOME_PER_PET,
  });
}

// ============ ВВОД ============
function setupInput() {
  const canvas = document.getElementById('game-canvas');

  // Клавиатура
  window.addEventListener('keydown', e => { state.keys[e.key.toLowerCase()] = true; });
  window.addEventListener('keyup', e => { state.keys[e.key.toLowerCase()] = false; });

  // Joystick (тап с удержанием)
  let touchStart = null;
  canvas.addEventListener('touchstart', e => {
    const t = e.touches[0];
    touchStart = { x: t.clientX, y: t.clientY };
    state.joystick = { active:true, dx:0, dy:0, ox:t.clientX, oy:t.clientY };
  }, { passive:true });

  canvas.addEventListener('touchmove', e => {
    if (!state.joystick.active || !touchStart) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    const len = Math.hypot(dx, dy);
    const max = 50;
    if (len > 0) {
      const cl = Math.min(len, max) / max;
      state.joystick.dx = (dx/len) * cl;
      state.joystick.dy = (dy/len) * cl;
    }
  }, { passive:true });

  canvas.addEventListener('touchend', () => {
    state.joystick.active = false;
    state.joystick.dx = 0; state.joystick.dy = 0;
  });

  // Клик для взаимодействия
  canvas.addEventListener('click', onCanvasClick);

  // Кнопки
  document.getElementById('btn-track').onclick = openTrackMenu;
  document.getElementById('btn-floor').onclick = openFloorMenu;
  document.getElementById('btn-bat').onclick = swingBat;
  document.getElementById('btn-pets').onclick = openPetsMenu;
}

// ============ КЛИК ============
function onCanvasClick(e) {
  const rect = canvas().getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const wx = sx + state.camera.x;
  const wy = sy + state.camera.y;

  // Проверяем локации (яйца)
  for (const loc of LOCATIONS) {
    const eggX = loc.x;
    const eggY = WORLD.HEIGHT/2;
    if (Math.hypot(wx-eggX, wy-eggY) < 30) {
      showEggMenu(loc);
      return;
    }
  }

  // Проверяем питомцев на базах (панель)
  for (const p of state.pets) {
    const base = state.bases[p.baseId];
    const px = base.x + 6 + p.slot * (WORLD.SLOT_SIZE + 2);
    const py = base.y + WORLD.BASE_H - (p.floor+1) * WORLD.FLOOR_H + WORLD.FLOOR_H/2;
    if (Math.hypot(wx-px, wy-py) < 14) {
      showPetPanel(p);
      return;
    }
  }

  // Проверяем свою базу (дорожка)
  const myBase = state.bases[0];
  if (wx > myBase.x && wx < myBase.x+WORLD.BASE_W && wy > myBase.y && wy < myBase.y+WORLD.BASE_H) {
    openFloorMenu();
    return;
  }
}

// ============ МЕНЮ ЯЙЦА (кража) ============
function showEggMenu(loc) {
  const r = RARITIES[loc.rarity];
  const modal = document.getElementById('modal');
  const content = document.getElementById('modal-content');
  content.innerHTML = `
    <h2>🥚 ${loc.name}</h2>
    <div class="row"><span>Редкость:</span><span class="rarity-${loc.rarity}">${r.name}</span></div>
    <div class="row"><span>Доход с питомца:</span><span>${r.incomeMult}/сек</span></div>
    <div class="row"><span>Скорость босса:</span><span>${loc.bossSpeed}x</span></div>
    <div class="row"><span>Ваша скорость:</span><span>${state.player.speed.toFixed(1)}</span></div>
    <button id="steal-btn">🥷 Украсть яйцо</button>
    <button id="cancel-btn" style="background:#333;">Закрыть</button>
  `;
  modal.classList.remove('hidden');
  document.getElementById('steal-btn').onclick = () => { stealEgg(loc); closeModal(); };
  document.getElementById('cancel-btn').onclick = closeModal;
}

function stealEgg(loc) {
  const r = RARITIES[loc.rarity];
  state.carriedEgg = {
    rarity: loc.rarity,
    name: PET_NAMES[loc.rarity][Math.floor(Math.random()*PET_NAMES[loc.rarity].length)],
    hatchTime: r.hatchTime,
    fromLocation: loc.id,
  };
  // Запускаем босса
  state.runningBoss = {
    bossSpeed: loc.bossSpeed,
    x: loc.x,
    y: WORLD.HEIGHT/2,
    target: state.player,
    catchDist: 20,
    fromLoc: loc.name,
  };
  toast(`🥷 Вы украли яйцо! Босс ${loc.name} бежит за вами! Бегите к финишу (${WORLD.FINISH_X})!`);
}

function closeModal() {
  document.getElementById('modal').classList.add('hidden');
}

// ============ ПИТОМЕЦ (панель) ============
function showPetPanel(p) {
  const panel = document.getElementById('pet-panel');
  const content = document.getElementById('pet-panel-content');
  const r = RARITIES[p.rarity];
  const now = state.time;
  const remaining = Math.max(0, p.hatchEnd - now);
  const hatched = remaining <= 0;
  content.innerHTML = `
    <div class="rarity rarity-${p.rarity}">${r.name}</div>
    <div class="name">${p.name}</div>
    <div class="income">💰 ${p.income} монет/сек</div>
    ${hatched ? '<div class="timer">✅ Вылупился</div>' : `<div class="timer">⏳ ${Math.ceil(remaining)} сек</div>`}
  `;
  panel.classList.remove('hidden');
  clearTimeout(showPetPanel._t);
  showPetPanel._t = setTimeout(() => panel.classList.add('hidden'), 2500);
}

// ============ БЕГОВАЯ ДОРОЖКА ============
function openTrackMenu() {
  const base = state.bases[0];
  const cost = base.trackLevel * 150;
  const modal = document.getElementById('modal');
  const content = document.getElementById('modal-content');
  content.innerHTML = `
    <h2>🏃 Беговая дорожка</h2>
    <div class="row"><span>Уровень:</span><span>${base.trackLevel}</span></div>
    <div class="row"><span>Скорость:</span><span>${state.player.speed.toFixed(2)}</span></div>
    <div class="row"><span>След. уровень:</span><span>${(state.player.speed + 0.3).toFixed(2)}</span></div>
    <div class="row"><span>Цена:</span><span>${cost} 💰</span></div>
    <button id="upgrade-track" ${state.coins < cost ? 'disabled':''}>Улучшить за ${cost}</button>
    <button id="cancel-btn" style="background:#333;">Закрыть</button>
  `;
  modal.classList.remove('hidden');
  document.getElementById('upgrade-track').onclick = () => {
    if (state.coins < cost) return;
    state.coins -= cost;
    base.trackLevel++;
    state.player.speed += 0.3;
    closeModal();
    updateHUD();
    toast(`🏃 Скорость прокачана! Теперь ${state.player.speed.toFixed(2)}`);
  };
  document.getElementById('cancel-btn').onclick = closeModal;
}

// ============ ЭТАЖИ ============
function openFloorMenu() {
  const base = state.bases[0];
  const cost = base.floors * 500;
  const maxed = base.floors >= base.maxFloors;
  const modal = document.getElementById('modal');
  const content = document.getElementById('modal-content');
  const used = state.pets.filter(p => p.baseId === 0).length;
  const capacity = base.floors * WORLD.SLOTS_PER_FLOOR;
  content.innerHTML = `
    <h2>🏢 Моя база</h2>
    <div class="row"><span>Этажей:</span><span>${base.floors}/${base.maxFloors}</span></div>
    <div class="row"><span>Питомцев:</span><span>${used}/${capacity}</span></div>
    <div class="row"><span>Доход/сек:</span><span>${getBaseIncome(0)} 💰</span></div>
    ${maxed ? '<p style="color:#888;text-align:center;margin-top:8px;">Максимум этажей</p>'
      : `<button id="upgrade-floor" ${state.coins < cost ? 'disabled':''}>Купить этаж за ${cost}</button>`}
    <button id="cancel-btn" style="background:#333;">Закрыть</button>
  `;
  modal.classList.remove('hidden');
  if (!maxed) {
    document.getElementById('upgrade-floor').onclick = () => {
      if (state.coins < cost) return;
      state.coins -= cost;
      base.floors++;
      closeModal();
      updateHUD();
      toast(`🏢 Куплен этаж! Теперь ${base.floors} этажей`);
    };
  }
  document.getElementById('cancel-btn').onclick = closeModal;
}

function getBaseIncome(baseId) {
  return state.pets
    .filter(p => p.baseId === baseId && p.hatchEnd <= state.time)
    .reduce((s,p) => s + p.income, 0);
}

// ============ БИТА ============
function swingBat() {
  if (state.player.batCooldown > 0) return;
  state.player.batCooldown = 0.8;
  // Анимация — рисуем дугу
  state.batSwing = 0.3;

  // Проверяем ботов рядом
  for (const bot of state.bots) {
    const d = Math.hypot(bot.x - state.player.x, bot.y - state.player.y);
    if (d < 60 && state.carriedEgg) {
      // бот теряет яйцо (но у ботов нет яиц в этой версии — просто отбираем у них)
      state.carriedEgg = null;
      toast('🏏 Вы ударили бота и отобрали яйцо!');
      return;
    }
  }
  toast('🏏 Взмах битой!');
}

// ============ ПИТОМЦЫ (меню) ============
function openPetsMenu() {
  const myPets = state.pets.filter(p => p.baseId === 0);
  const modal = document.getElementById('modal');
  const content = document.getElementById('modal-content');
  let html = `<h2>🐾 Мои питомцы (${myPets.length})</h2>`;
  if (myPets.length === 0) html += '<p style="color:#888;">Пусто</p>';
  for (const p of myPets) {
    const r = RARITIES[p.rarity];
    const remaining = Math.max(0, p.hatchEnd - state.time);
    html += `<div class="row">
      <span class="rarity-${p.rarity}">${p.name}</span>
      <span>${p.income}/сек ${remaining>0?`⏳${Math.ceil(remaining)}s`:'✅'}</span>
    </div>`;
  }
  html += `<button id="cancel-btn" style="background:#333;margin-top:12px;">Закрыть</button>`;
  content.innerHTML = html;
  modal.classList.remove('hidden');
  document.getElementById('cancel-btn').onclick = closeModal;
}

// ============ HUD ============
function updateHUD() {
  document.getElementById('coins').textContent = Math.floor(state.coins);
  document.getElementById('gems').textContent = state.gems;
  document.getElementById('speed').textContent = state.player.speed.toFixed(2) + 'x';
  const base = state.bases[0];
  document.getElementById('floor-info').textContent = `🏢 Этаж ${base.floors}/${base.maxFloors}`;
}

// ============ TOAST ============
let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2500);
}

// ============ ИГРОВОЙ ЦИКЛ ============
function gameLoop() {
  const dt = 1/60;

  // Движение игрока
  let mx = 0, my = 0;
  if (state.keys['w'] || state.keys['arrowup']) my -= 1;
  if (state.keys['s'] || state.keys['arrowdown']) my += 1;
  if (state.keys['a'] || state.keys['arrowleft']) mx -= 1;
  if (state.keys['d'] || state.keys['arrowright']) mx += 1;

  if (state.joystick.active) {
    mx += state.joystick.dx;
    my += state.joystick.dy;
  }

  const len = Math.hypot(mx, my);
  if (len > 0) {
    mx /= len; my /= len;
    const spd = state.player.speed * 1.6;
    state.player.x += mx * spd;
    state.player.y += my * spd;
  }

  // Границы мира
  state.player.x = Math.max(20, Math.min(WORLD.WIDTH - 20, state.player.x));
  state.player.y = Math.max(20, Math.min(WORLD.HEIGHT - 20, state.player.y));

  // Кулдаун биты
  if (state.player.batCooldown > 0) state.player.batCooldown -= dt;
  if (state.batSwing > 0) state.batSwing -= dt;

  // Босс
  if (state.runningBoss) {
    const boss = state.runningBoss;
    const dx = state.player.x - boss.x;
    const dy = state.player.y - boss.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.1) {
      boss.x += (dx/d) * boss.bossSpeed * 2.2;
      boss.y += (dy/d) * boss.bossSpeed * 2.2;
    }
    // Поймал?
    if (d < boss.catchDist) {
      state.carriedEgg = null;
      state.runningBoss = null;
      toast('💀 Босс поймал вас! Яйцо отобрано.');
    }
    // Финиш
    if (state.player.x <= WORLD.FINISH_X + 30 && state.carriedEgg) {
      const egg = state.carriedEgg;
      state.carriedEgg = null;
      state.runningBoss = null;
      // Добавляем питомца на базу
      const base = state.bases[0];
      const occupied = state.pets.filter(p => p.baseId === 0);
      const cap = base.floors * WORLD.SLOTS_PER_FLOOR;
      if (occupied.length < cap) {
        const floor = Math.floor(occupied.length / WORLD.SLOTS_PER_FLOOR);
        const slot = occupied.length % WORLD.SLOTS_PER_FLOOR;
        addPetToBase(0, floor, slot, egg.rarity);
        toast(`✅ Финиш! Вы принесли яйцо ${egg.name} (${RARITIES[egg.rarity].name})!`);
      } else {
        toast('⚠️ Нет места на базе! Купите этаж.');
      }
    }
  }

  // Боты патрулируют
  for (const bot of state.bots) {
    bot.patrolPhase += dt;
    const b = state.bases[bot.baseId];
    bot.x = b.x + WORLD.BASE_W/2 + Math.sin(bot.patrolPhase) * 30;
    bot.y = b.y + WORLD.BASE_H + 30 + Math.cos(bot.patrolPhase*1.3) * 20;
  }

  // Камера
  const canvasEl = canvas();
  state.camera.x = state.player.x - canvasEl.clientWidth/2;
  state.camera.y = state.player.y - canvasEl.clientHeight/2;
  state.camera.x = Math.max(0, Math.min(WORLD.WIDTH - canvasEl.clientWidth, state.camera.x));
  state.camera.y = Math.max(0, Math.min(WORLD.HEIGHT - canvasEl.clientHeight, state.camera.y));

  requestAnimationFrame(gameLoop);
}

// ============ ДОХОД ============
function incomeLoop() {
  setInterval(() => {
    state.time += 1;
    let total = 0;
    for (const p of state.pets) {
      if (p.hatchEnd <= state.time) total += p.income;
    }
    state.coins += total;
    updateHUD();
  }, 1000);
}

// ============ РЕНДЕР ============
function canvas() { return document.getElementById('game-canvas'); }

function renderLoop() {
  const c = canvas();
  const dpr = window.devicePixelRatio || 1;
  if (c.width !== c.clientWidth * dpr || c.height !== c.clientHeight * dpr) {
    c.width = c.clientWidth * dpr;
    c.height = c.clientHeight * dpr;
  }
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, c.clientWidth, c.clientHeight);

  // Фон
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, c.clientWidth, c.clientHeight);

  ctx.save();
  ctx.translate(-state.camera.x, -state.camera.y);

  // Земля
  ctx.fillStyle = '#2a2a4a';
  ctx.fillRect(0, WORLD.HEIGHT/2 - 200, WORLD.WIDTH, 400);

  // Полоса локаций
  ctx.fillStyle = '#3a3a5a';
  ctx.fillRect(WORLD.LOCATIONS_START - 30, WORLD.HEIGHT/2 - 40, WORLD.WIDTH, 80);

  // Финиш
  ctx.strokeStyle = '#ff4a4a';
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(WORLD.FINISH_X, WORLD.HEIGHT/2 - 100);
  ctx.lineTo(WORLD.FINISH_X, WORLD.HEIGHT/2 + 100);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ff4a4a';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('🏁 ФИНИШ', WORLD.FINISH_X - 40, WORLD.HEIGHT/2 - 110);

  // Локации
  for (const loc of LOCATIONS) {
    const r = RARITIES[loc.rarity];
    // яйцо
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.ellipse(loc.x, WORLD.HEIGHT/2, 16, 20, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.stroke();
    // подпись
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(loc.name, loc.x, WORLD.HEIGHT/2 - 30);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = r.color;
    ctx.fillText(r.name, loc.x, WORLD.HEIGHT/2 + 35);
    ctx.textAlign = 'left';
  }

  // Базы
  for (const base of state.bases) {
    drawBase(ctx, base);
  }

  // Питомцы
  for (const p of state.pets) {
    drawPet(ctx, p);
  }

  // Боты
  for (const bot of state.bots) {
    ctx.fillStyle = '#ff6a6a';
    ctx.beginPath();
    ctx.arc(bot.x, bot.y, 12, 0, Math.PI*2);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Игрок', bot.x, bot.y - 16);
    ctx.textAlign = 'left';
  }

  // Босс
  if (state.runningBoss) {
    const boss = state.runningBoss;
    ctx.fillStyle = '#ff2a2a';
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, 18, 0, Math.PI*2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('👹 БОСС', boss.x, boss.y - 28);
    ctx.textAlign = 'left';
  }

  // Игрок
  ctx.save();
  ctx.translate(state.player.x, state.player.y);
  // тень
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 14, 6, 0, 0, Math.PI*2);
  ctx.fill();
  // тело
  ctx.fillStyle = '#4aff4a';
  ctx.beginPath();
  ctx.arc(0, 0, state.player.r, 0, Math.PI*2);
  ctx.fill();
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2;
  ctx.stroke();
  // глаза
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(-5, -4, 2.5, 0, Math.PI*2);
  ctx.arc(5, -4, 2.5, 0, Math.PI*2);
  ctx.fill();
  // яйцо в руках
  if (state.carriedEgg) {
    ctx.fillStyle = RARITIES[state.carriedEgg.rarity].color;
    ctx.beginPath();
    ctx.ellipse(0, -20, 8, 11, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // бита (анимация)
  if (state.batSwing > 0) {
    ctx.save();
    ctx.rotate((0.3 - state.batSwing) * 10);
    ctx.fillStyle = '#c08040';
    ctx.fillRect(14, -3, 26, 6);
    ctx.restore();
  }
  ctx.restore();

  ctx.restore();

  // Minimap
  renderMinimap();

  requestAnimationFrame(renderLoop);
}

function drawBase(ctx, base) {
  const isMine = base.owner === 'me';

  // Этажи
  for (let f = 0; f < base.floors; f++) {
    const fy = base.y + WORLD.BASE_H - (f+1) * WORLD.FLOOR_H;
    ctx.fillStyle = isMine ? '#3a5a3a' : '#3a3a4a';
    ctx.fillRect(base.x, fy, WORLD.BASE_W, WORLD.FLOOR_H - 2);
    ctx.strokeStyle = isMine ? '#6aff6a' : '#666';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(base.x, fy, WORLD.BASE_W, WORLD.FLOOR_H - 2);

    // Слоты
    for (let s = 0; s < WORLD.SLOTS_PER_FLOOR; s++) {
      const sx = base.x + 4 + s * (WORLD.SLOT_SIZE + 2);
      const sy = fy + 4;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(sx, sy, WORLD.SLOT_SIZE, WORLD.SLOT_SIZE);
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx, sy, WORLD.SLOT_SIZE, WORLD.SLOT_SIZE);
    }
  }

  // Подпись
  ctx.fillStyle = isMine ? '#6aff6a' : '#ffaa6a';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(isMine ? 'ВЫ' : 'Игрок', base.x + WORLD.BASE_W/2, base.y + WORLD.BASE_H + 16);
  ctx.textAlign = 'left';
}

function drawPet(ctx, p) {
  const base = state.bases[p.baseId];
  const fy = base.y + WORLD.BASE_H - (p.floor+1) * WORLD.FLOOR_H;
  const px = base.x + 4 + p.slot * (WORLD.SLOT_SIZE + 2) + WORLD.SLOT_SIZE/2;
  const py = fy + 4 + WORLD.SLOT_SIZE/2;
  const r = RARITIES[p.rarity];
  const hatched = p.hatchEnd <= state.time;

  // фон по редкости
  ctx.fillStyle = r.color;
  ctx.globalAlpha = hatched ? 1 : 0.4;
  ctx.beginPath();
  ctx.arc(px, py, 7, 0, Math.PI*2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // обводка
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (!hatched) {
    // яйцо
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(px, py, 4, 5, 0, 0, Math.PI*2);
    ctx.fill();
  } else {
    // глазки
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(px-2, py-1, 1, 0, Math.PI*2);
    ctx.arc(px+2, py-1, 1, 0, Math.PI*2);
    ctx.fill();
  }
}

function renderMinimap() {
  const c = document.getElementById('minimap-canvas');
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 200, 80);
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, 200, 80);

  const sx = 200 / WORLD.WIDTH;
  const sy = 80 / WORLD.HEIGHT;

  // локации
  for (const loc of LOCATIONS) {
    ctx.fillStyle = RARITIES[loc.rarity].color;
    ctx.beginPath();
    ctx.arc(loc.x*sx, WORLD.HEIGHT/2*sy, 3, 0, Math.PI*2);
    ctx.fill();
  }
  // базы
  for (const b of state.bases) {
    ctx.fillStyle = b.owner === 'me' ? '#4aff4a' : '#ff6a6a';
    ctx.fillRect(b.x*sx, b.y*sy, Math.max(3, WORLD.BASE_W*sx), 4);
  }
  // игрок
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(state.player.x*sx, state.player.y*sy, 2, 0, Math.PI*2);
  ctx.fill();
  // босс
  if (state.runningBoss) {
    ctx.fillStyle = '#ff2a2a';
    ctx.beginPath();
    ctx.arc(state.runningBoss.x*sx, state.runningBoss.y*sy, 3, 0, Math.PI*2);
    ctx.fill();
  }
}

// ============ СТАРТ ============
window.addEventListener('load', () => {
  initGame();
  updateHUD();
  toast('🎮 Добро пожаловать в Pet Tycoon!');
});
