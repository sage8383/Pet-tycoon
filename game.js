import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ========== TELEGRAM ==========
const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }

// ========== КОНСТАНТЫ ==========
const WORLD = {
  WIDTH: 2400, HEIGHT: 1200,   // координаты X (длина), Z (глубина)
  BASE_ZONE_X: 0,
  LOCATIONS_START: 600,
  FINISH_X: 600,
  BASE_W: 4, BASE_D: 4,        // размер базы в 3D
  BASE_GAP: 2,
  FLOOR_H: 1.2,
  SLOTS_PER_FLOOR: 10,
};

const RARITIES = {
  common:    { name:'Обычный',    color:0xaaaaaa, incomeMult:1,  hatchTime:15,  bossSpeed:1.6 },
  rare:      { name:'Редкий',     color:0x4a9aff, incomeMult:2,  hatchTime:30,  bossSpeed:2.0 },
  epic:      { name:'Эпический',  color:0xb44aff, incomeMult:4,  hatchTime:60,  bossSpeed:2.6 },
  legendary: { name:'Легендарный',color:0xffaa00, incomeMult:8,  hatchTime:120, bossSpeed:3.4 },
  mythic:    { name:'Мифический', color:0xff4a4a, incomeMult:16, hatchTime:240, bossSpeed:4.5 },
};

const PET_NAMES = {
  common:    ['Котёнок','Щенок','Хомяк','Кролик'],
  rare:      ['Лисёнок','Панда','Пингвин','Коала'],
  epic:      ['Дракончик','Единорог','Феникс','Грифон'],
  legendary: ['Космо-Кот','Лунный Волк','Титан','Ангел'],
  mythic:    ['Бог Грома','Тёмный Лорд','Хранитель Времени','Дракон Хаоса'],
};

const LOCATIONS = [
  { id:0, name:'Лужайка', x:600,  rarity:'common',    bossSpeed:1.6 },
  { id:1, name:'Лес',     x:900,  rarity:'rare',      bossSpeed:2.0 },
  { id:2, name:'Пещера',  x:1200, rarity:'epic',      bossSpeed:2.6 },
  { id:3, name:'Вулкан',  x:1500, rarity:'legendary', bossSpeed:3.4 },
  { id:4, name:'Космос',  x:1800, rarity:'mythic',    bossSpeed:4.5 },
];

// ========== СОСТОЯНИЕ ==========
const state = {
  coins: 100, gems: 0,
  speedLevel: 1,
  bases: [],
  player: { x: 4, z: 6, y: 0, speed: 4, vy:0, vyVel:0, batCooldown:0, batSwing:0 },
  camera: { angle: 0, height: 6, dist: 10 },
  pets: [],
  runningBoss: null,
  carriedEgg: null,
  bots: [],
  time: 0,
  keys: {},
  joystick: { active:false, dx:0, dy:0, ox:0, oy:0 },
};

// ========== THREE.JS ==========
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb); // небо
scene.fog = new THREE.Fog(0x87ceeb, 40, 120);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 500);

// Свет
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 1.0);
scene.add(hemiLight);
const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
dirLight.position.set(20, 40, 20);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
dirLight.shadow.camera.left = -60;
dirLight.shadow.camera.right = 60;
dirLight.shadow.camera.top = 60;
dirLight.shadow.camera.bottom = -60;
scene.add(dirLight);

// Земля
const groundGeo = new THREE.PlaneGeometry(WORLD.WIDTH, WORLD.HEIGHT);
const groundMat = new THREE.MeshStandardMaterial({ color: 0x4a8a3a });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Тропинка локаций
const pathGeo = new THREE.PlaneGeometry(1800, 6);
const pathMat = new THREE.MeshStandardMaterial({ color: 0x8a7a5a });
const path = new THREE.Mesh(pathGeo, pathMat);
path.rotation.x = -Math.PI / 2;
path.position.set(1200, 0.01, 0);
path.receiveShadow = true;
scene.add(path);

// ========== ЗАГРУЗЧИК МОДЕЛЕЙ ==========
const loader = new GLTFLoader();

function loadModel(url) {
  return new Promise(resolve => {
    loader.load(url, gltf => resolve(gltf.scene), undefined, () => resolve(null));
  });
}

// ========== ИНИЦИАЛИЗАЦИЯ ==========
async function init() {
  // Пробуем загрузить модель персонажа, если нет — делаем кубик
  const playerModel = await loadModel('models/player.glb');
  if (playerModel) {
    playerModel.scale.set(1, 1, 1);
    playerModel.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    state.player.mesh = playerModel;
    scene.add(playerModel);
  } else {
    // Заглушка — куб-персонаж
    const geo = new THREE.BoxGeometry(0.8, 1.6, 0.8);
    const mat = new THREE.MeshStandardMaterial({ color: 0x4aff4a });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.position.y = 0.8;
    const group = new THREE.Group();
    group.add(mesh);
    // Глаза
    const eyeGeo = new THREE.SphereGeometry(0.08, 8, 8);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.2, 1.1, 0.4);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.2, 1.1, 0.4);
    group.add(eyeL, eyeR);
    state.player.mesh = group;
    scene.add(group);
  }

  // Базы
  for (let i = 0; i < 6; i++) {
    const base = {
      id: i,
      x: 4 + i * (WORLD.BASE_W + WORLD.BASE_GAP),
      z: 8,
      floors: 1,
      maxFloors: 5,
      owner: i === 0 ? 'me' : `bot${i}`,
      trackLevel: 1,
      group: new THREE.Group(),
    };
    base.group.position.set(base.x, 0, base.z);
    scene.add(base.group);
    state.bases.push(base);
    buildBase(base);
  }

  // Локации
  for (const loc of LOCATIONS) {
    const eggGroup = new THREE.Group();
    eggGroup.position.set(loc.x, 1.2, 0);
    const eggGeo = new THREE.SphereGeometry(0.6, 16, 16);
    eggGeo.scale(1, 1.4, 1);
    const eggMat = new THREE.MeshStandardMaterial({ color: RARITIES[loc.rarity].color, emissive: RARITIES[loc.rarity].color, emissiveIntensity: 0.3 });
    const egg = new THREE.Mesh(eggGeo, eggMat);
    egg.castShadow = true;
    eggGroup.add(egg);
    // Подставка
    const standGeo = new THREE.CylinderGeometry(1.0, 1.2, 0.3, 16);
    const standMat = new THREE.MeshStandardMaterial({ color: 0x666666 });
    const stand = new THREE.Mesh(standGeo, standMat);
    stand.position.y = -1.2;
    stand.receiveShadow = true;
    eggGroup.add(stand);
    scene.add(eggGroup);
    loc.eggMesh = eggGroup;
  }

  // Финиш
  const finishGeo = new THREE.PlaneGeometry(3, 8);
  const finishMat = new THREE.MeshBasicMaterial({ color: 0xff4a4a, side: THREE.DoubleSide, transparent: true, opacity: 0.6 });
  const finishMesh = new THREE.Mesh(finishGeo, finishMat);
  finishMesh.rotation.x = -Math.PI / 2;
  finishMesh.position.set(WORLD.FINISH_X, 0.02, 0);
  scene.add(finishMesh);

  // Боты
  for (let i = 1; i < 6; i++) {
    const b = state.bases[i];
    const botGroup = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 1.4, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xff6a6a })
    );
    body.position.y = 0.7;
    body.castShadow = true;
    botGroup.add(body);
    botGroup.position.set(b.x, 0, b.z + 4);
    scene.add(botGroup);
    state.bots.push({
      baseId: i,
      mesh: botGroup,
      x: b.x, z: b.z + 4,
      patrolPhase: Math.random() * Math.PI * 2,
    });
  }

  // Камера
  camera.position.set(state.player.x - 6, 6, state.player.z + 8);
  camera.lookAt(state.player.x, 1, state.player.z);

  setupInput();
  updateHUD();
  toast('🎮 Добро пожаловать в Pet Tycoon 3D!');
  animate();
  incomeLoop();
  clock.start();
}

// ========== БАЗА ==========
function buildBase(base) {
  // Очищаем группу
  while (base.group.children.length) base.group.remove(base.group.children[0]);

  // Этажи
  for (let f = 0; f < base.floors; f++) {
    const floorColor = base.owner === 'me' ? 0x3a7a3a : 0x3a3a4a;
    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(WORLD.BASE_W, WORLD.FLOOR_H * 0.9, WORLD.BASE_D),
      new THREE.MeshStandardMaterial({ color: floorColor })
    );
    floorMesh.position.set(0, WORLD.FLOOR_H * f + WORLD.FLOOR_H / 2, 0);
    floorMesh.castShadow = true;
    floorMesh.receiveShadow = true;
    base.group.add(floorMesh);
  }

  // Слоты на верхнем этаже (для визуала)
  const topFloorY = (base.floors - 1) * WORLD.FLOOR_H + WORLD.FLOOR_H;
  for (let s = 0; s < WORLD.SLOTS_PER_FLOOR; s++) {
    const px = -WORLD.BASE_W/2 + 0.5 + s * 0.4;
    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 0.1, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x222222 })
    );
    slot.position.set(px, topFloorY - 0.05, WORLD.BASE_D/2 - 0.3);
    base.group.add(slot);
  }

  // Подпись над базой
  const canvasText = document.createElement('canvas');
  canvasText.width = 256; canvasText.height = 64;
  const ctx = canvasText.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = base.owner === 'me' ? '#6aff6a' : '#ffaa6a';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(base.owner === 'me' ? 'ВЫ' : 'БОТ', 128, 46);
  const tex = new THREE.CanvasTexture(canvasText);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  sprite.scale.set(2, 0.5, 1);
  sprite.position.set(0, base.floors * WORLD.FLOOR_H + 0.8, 0);
  base.group.add(sprite);
}

// ========== ПИТОМЕЦ (3D-шарик) ==========
function spawnPetMesh(pet) {
  const base = state.bases[pet.baseId];
  const geo = new THREE.SphereGeometry(0.15, 12, 12);
  const mat = new THREE.MeshStandardMaterial({ color: RARITIES[pet.rarity].color });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  const floorY = pet.floor * WORLD.FLOOR_H + WORLD.FLOOR_H - 0.15;
  const slotX = -WORLD.BASE_W/2 + 0.5 + pet.slot * 0.4;
  mesh.position.set(base.x + slotX, floorY, base.z + WORLD.BASE_D/2 - 0.3);
  scene.add(mesh);
  pet.mesh = mesh;
}

// ========== ВВОД ==========
function setupInput() {
  window.addEventListener('keydown', e => { state.keys[e.key.toLowerCase()] = true; });
  window.addEventListener('keyup', e => { state.keys[e.key.toLowerCase()] = false; });

  canvas.addEventListener('touchstart', e => {
    const t = e.touches[0];
    state.joystick = { active: true, dx: 0, dy: 0, ox: t.clientX, oy: t.clientY };
  }, { passive: true });
  canvas.addEventListener('touchmove', e => {
    if (!state.joystick.active) return;
    const t = e.touches[0];
    const dx = t.clientX - state.joystick.ox;
    const dy = t.clientY - state.joystick.oy;
    const len = Math.hypot(dx, dy);
    const max = 60;
    if (len > 0) {
      const cl = Math.min(len, max) / max;
      state.joystick.dx = (dx / len) * cl;
      state.joystick.dy = (dy / len) * cl;
    }
  }, { passive: true });
  canvas.addEventListener('touchend', () => {
    state.joystick.active = false;
    state.joystick.dx = 0; state.joystick.dy = 0;
  });

  // Мышь (десктоп)
  canvas.addEventListener('mousedown', () => { state.joystick.active = true; });
  canvas.addEventListener('mousemove', e => {
    if (!state.joystick.active) return;
    const dx = e.movementX || 0;
    state.player.facing = (state.player.facing || 0) - dx * 0.01;
  });
  canvas.addEventListener('mouseup', () => { state.joystick.active = false; });

  // Кнопки
  document.getElementById('btn-track').onclick = openTrackMenu;
  document.getElementById('btn-floor').onclick = openFloorMenu;
  document.getElementById('btn-bat').onclick = swingBat;
  document.getElementById('btn-pets').onclick = openPetsMenu;

  // Клик по 3D-объектам (Raycaster)
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  canvas.addEventListener('click', e => {
    if (state.joystick.active) return;
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    // Локации
    for (const loc of LOCATIONS) {
      if (raycaster.intersectObject(loc.eggMesh, true).length > 0) {
        showEggMenu(loc); return;
      }
    }
  });
}

// ========== МЕНЮ ==========
function closeModal() { document.getElementById('modal').classList.add('hidden'); }

function showEggMenu(loc) {
  const r = RARITIES[loc.rarity];
  const content = document.getElementById('modal-content');
  content.innerHTML = `
    <h2>🥚 ${loc.name}</h2>
    <div class="row"><span>Редкость:</span><span style="color:#${r.color.toString(16).padStart(6,'0')}">${r.name}</span></div>
    <div class="row"><span>Доход:</span><span>${r.incomeMult}/сек</span></div>
    <div class="row"><span>Скорость босса:</span><span>${loc.bossSpeed}x</span></div>
    <div class="row"><span>Ваша скорость:</span><span>${state.player.speed.toFixed(1)}</span></div>
    <button id="steal-btn">🥷 Украсть яйцо</button>
    <button id="cancel-btn" style="background:#333;">Закрыть</button>`;
  document.getElementById('modal').classList.remove('hidden');
  document.getElementById('steal-btn').onclick = () => { stealEgg(loc); closeModal(); };
  document.getElementById('cancel-btn').onclick = closeModal;
}

function stealEgg(loc) {
  const r = RARITIES[loc.rarity];
  state.carriedEgg = { rarity: loc.rarity, name: PET_NAMES[loc.rarity][0], hatchTime: r.hatchTime };
  // Босс — красный куб
  const bossGroup = new THREE.Group();
  const bossMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 2, 1.2),
    new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0x550000 })
  );
  bossMesh.position.y = 1;
  bossMesh.castShadow = true;
  bossGroup.add(bossMesh);
  bossGroup.position.set(loc.x, 0, 0);
  scene.add(bossGroup);
  state.runningBoss = { mesh: bossGroup, x: loc.x, z: 0, speed: loc.bossSpeed * 2.5, catchDist: 1.5 };
  toast(`🥷 Вы украли яйцо! Босс бежит за вами! К финишу!`);
}

function openTrackMenu() {
  const base = state.bases[0];
  const cost = base.trackLevel * 150;
  const content = document.getElementById('modal-content');
  content.innerHTML = `
    <h2>🏃 Беговая дорожка</h2>
    <div class="row"><span>Уровень:</span><span>${base.trackLevel}</span></div>
    <div class="row"><span>Скорость:</span><span>${state.player.speed.toFixed(2)}</span></div>
    <div class="row"><span>Цена:</span><span>${cost} 💰</span></div>
    <button id="upgrade" ${state.coins < cost ? 'disabled' : ''}>Улучшить за ${cost}</button>
    <button id="cancel-btn" style="background:#333;">Закрыть</button>`;
  document.getElementById('modal').classList.remove('hidden');
  document.getElementById('upgrade').onclick = () => {
    if (state.coins < cost) return;
    state.coins -= cost; base.trackLevel++; state.player.speed += 0.5;
    closeModal(); updateHUD(); toast('🏃 Скорость прокачана!');
  };
  document.getElementById('cancel-btn').onclick = closeModal;
}

function openFloorMenu() {
  const base = state.bases[0];
  const cost = base.floors * 500;
  const maxed = base.floors >= base.maxFloors;
  const content = document.getElementById('modal-content');
  content.innerHTML = `
    <h2>🏢 Моя база</h2>
    <div class="row"><span>Этажей:</span><span>${base.floors}/${base.maxFloors}</span></div>
    <div class="row"><span>Доход/сек:</span><span>${getBaseIncome(0)} 💰</span></div>
    ${maxed ? '<p style="color:#888;text-align:center;">Максимум</p>' :
      `<button id="upgrade" ${state.coins < cost ? 'disabled' : ''}>Купить этаж за ${cost}</button>`}
    <button id="cancel-btn" style="background:#333;">Закрыть</button>`;
  document.getElementById('modal').classList.remove('hidden');
  if (!maxed) {
    document.getElementById('upgrade').onclick = () => {
      if (state.coins < cost) return;
      state.coins -= cost; base.floors++; buildBase(base);
      closeModal(); updateHUD(); toast('🏢 Куплен этаж!');
    };
  }
  document.getElementById('cancel-btn').onclick = closeModal;
}

function openPetsMenu() {
  const myPets = state.pets.filter(p => p.baseId === 0);
  let html = `<h2>🐾 Питомцы (${myPets.length})</h2>`;
  if (!myPets.length) html += '<p style="color:#888;">Пусто</p>';
  for (const p of myPets) {
    const r = RARITIES[p.rarity];
    const rem = Math.max(0, p.hatchEnd - state.time);
    html += `<div class="row"><span style="color:#${r.color.toString(16).padStart(6,'0')}">${p.name}</span><span>${p.income}/с ${rem > 0 ? '⏳' + Math.ceil(rem) + 'с' : '✅'}</span></div>`;
  }
  html += `<button id="cancel-btn" style="background:#333;margin-top:12px;">Закрыть</button>`;
  document.getElementById('modal-content').innerHTML = html;
  document.getElementById('modal').classList.remove('hidden');
  document.getElementById('cancel-btn').onclick = closeModal;
}

function swingBat() {
  if (state.player.batCooldown > 0) return;
  state.player.batCooldown = 0.8;
  state.player.batSwing = 0.3;
  for (const bot of state.bots) {
    const d = Math.hypot(bot.x - state.player.x, bot.z - state.player.z);
    if (d < 3 && state.carriedEgg) {
      state.carriedEgg = null;
      toast('🏏 Вы ударили бота и отобрали яйцо!');
      return;
    }
  }
  toast('🏏 Взмах!');
}

function getBaseIncome(id) {
  return state.pets.filter(p => p.baseId === id && p.hatchEnd <= state.time).reduce((s, p) => s + p.income, 0);
}

function updateHUD() {
  document.getElementById('coins').textContent = Math.floor(state.coins);
  document.getElementById('gems').textContent = state.gems;
  document.getElementById('speed').textContent = state.player.speed.toFixed(2) + 'x';
  document.getElementById('floor-info').textContent = `🏢 Этаж ${state.bases[0].floors}/${state.bases[0].maxFloors}`;
}

let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2500);
}

// ========== АНИМАЦИЯ ==========
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);
  update(dt);
  renderer.render(scene, camera);
}

function update(dt) {
  // Движение
  let mx = 0, mz = 0;
  if (state.keys['w'] || state.keys['arrowup']) mz -= 1;
  if (state.keys['s'] || state.keys['arrowdown']) mz += 1;
  if (state.keys['a'] || state.keys['arrowleft']) mx -= 1;
  if (state.keys['d'] || state.keys['arrowright']) mx += 1;
  if (state.joystick.active) { mx += state.joystick.dx; mz += state.joystick.dy; }

  const len = Math.hypot(mx, mz);
  if (len > 0) {
    mx /= len; mz /= len;
    state.player.x += mx * state.player.speed * dt * 2.5;
    state.player.z += mz * state.player.speed * dt * 2.5;
  }

  // Границы
  state.player.x = Math.max(-5, Math.min(WORLD.WIDTH - 5, state.player.x));
  state.player.z = Math.max(-15, Math.min(15, state.player.z));

  // Обновляем меш игрока
  if (state.player.mesh) {
    state.player.mesh.position.set(state.player.x, 0, state.player.z);
    if (len > 0) {
      const angle = Math.atan2(mx, mz);
      state.player.mesh.rotation.y = angle;
    }
  }

  // Кулдаун биты
  if (state.player.batCooldown > 0) state.player.batCooldown -= dt;
  if (state.player.batSwing > 0) state.player.batSwing -= dt;

  // Босс
  if (state.runningBoss) {
    const boss = state.runningBoss;
    const dx = state.player.x - boss.x;
    const dz = state.player.z - boss.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.1) {
      boss.x += (dx / d) * boss.speed * dt;
      boss.z += (dz / d) * boss.speed * dt;
      boss.mesh.position.set(boss.x, 0, boss.z);
    }
    if (d < boss.catchDist) {
      state.carriedEgg = null; state.runningBoss = null;
      scene.remove(boss.mesh);
      toast('💀 Босс поймал вас! Яйцо отобрано.');
    }
    if (state.player.x <= WORLD.FINISH_X && state.carriedEgg) {
      const egg = state.carriedEgg;
      state.carriedEgg = null; state.runningBoss = null;
      scene.remove(boss.mesh);
      const base = state.bases[0];
      const occupied = state.pets.filter(p => p.baseId === 0);
      if (occupied.length < base.floors * WORLD.SLOTS_PER_FLOOR) {
        const floor = Math.floor(occupied.length / WORLD.SLOTS_PER_FLOOR);
        const slot = occupied.length % WORLD.SLOTS_PER_FLOOR;
        addPetToBase(0, floor, slot, egg.rarity);
        toast(`✅ Финиш! Яйцо ${egg.name} доставлено!`);
      } else {
        toast('⚠️ Нет места! Купите этаж.');
      }
    }
  }

  // Боты
  for (const bot of state.bots) {
    bot.patrolPhase += dt;
    bot.x = state.bases[bot.baseId].x + Math.sin(bot.patrolPhase) * 1.5;
    bot.z = state.bases[bot.baseId].z + 4 + Math.cos(bot.patrolPhase * 1.3) * 1;
    bot.mesh.position.set(bot.x, 0, bot.z);
    bot.mesh.rotation.y = Math.atan2(bot.x - state.bases[bot.baseId].x, bot.z - state.bases[bot.baseId].z);
  }

  // Камера (следует за игроком)
  const camDist = state.camera.dist;
  const camHeight = state.camera.height;
  const targetX = state.player.x;
  const targetZ = state.player.z;
  camera.position.x += (targetX - camera.position.x) * 0.1;
  camera.position.z += (targetZ + camDist - camera.position.z) * 0.1;
  camera.position.y += (camHeight - camera.position.y) * 0.1;
  camera.lookAt(targetX, 1, targetZ);

  // Анимация яиц (парение)
  for (const loc of LOCATIONS) {
    if (loc.eggMesh) {
      loc.eggMesh.position.y = 1.2 + Math.sin(state.time * 2 + loc.id) * 0.2;
      loc.eggMesh.rotation.y += dt * 0.8;
    }
  }

  // Мини-карта
  renderMinimap();
}

function addPetToBase(baseId, floor, slot, rarity) {
  const r = RARITIES[rarity];
  const names = PET_NAMES[rarity];
  const pet = {
    id: Math.random().toString(36).slice(2),
    baseId, floor, slot, rarity,
    name: names[Math.floor(Math.random() * names.length)],
    hatchEnd: state.time + r.hatchTime,
    income: r.incomeMult,
  };
  state.pets.push(pet);
  spawnPetMesh(pet);
}

// ========== ДОХОД ==========
function incomeLoop() {
  setInterval(() => {
    state.time += 1;
    let total = 0;
    for (const p of state.pets) if (p.hatchEnd <= state.time) total += p.income;
    state.coins += total;
    updateHUD();
  }, 1000);
}

// ========== МИНИ-КАРТА ==========
function renderMinimap() {
  const c = document.getElementById('minimap-canvas');
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 220, 100);
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, 220, 100);
  const sx = 220 / WORLD.WIDTH;
  const sz = 100 / 40;
  // Локации
  for (const loc of LOCATIONS) {
    ctx.fillStyle = '#' + RARITIES[loc.rarity].color.toString(16).padStart(6, '0');
    ctx.beginPath();
    ctx.arc(loc.x * sx, 50, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Базы
  for (const b of state.bases) {
    ctx.fillStyle = b.owner === 'me' ? '#4aff4a' : '#ff6a6a';
    ctx.fillRect(b.x * sx, 44, 3, 4);
  }
  // Игрок
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(state.player.x * sx, 50 + state.player.z * (100 / 80), 2, 0, Math.PI * 2);
  ctx.fill();
  // Босс
  if (state.runningBoss) {
    ctx.fillStyle = '#ff2a2a';
    ctx.beginPath();
    ctx.arc(state.runningBoss.x * sx, 50 + state.runningBoss.z * (100 / 80), 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ========== ЗАПУСК ==========
init();

// Ресайз
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});