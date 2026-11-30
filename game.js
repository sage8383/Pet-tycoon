import * as THREE from 'three';

// ========== КОНСТАНТЫ ==========
const WORLD = { WIDTH: 2400, LENGTH: 80 };
const RARITIES = {
  common:    { name:'Обычный',    color:0xaaaaaa, income:1, hatch:10, boss:1.5 },
  rare:      { name:'Редкий',     color:0x4a9aff, income:2, hatch:20, boss:2.0 },
  epic:      { name:'Эпический',  color:0xb44aff, income:4, hatch:30, boss:2.5 },
  legendary: { name:'Легендарный',color:0xffaa00, income:8, hatch:60, boss:3.2 },
  mythic:    { name:'Мифический', color:0xff4a4a, income:16, hatch:120, boss:4.0 },
};

const LOCATIONS = [
  { id:0, name:'Лужайка', x:20,  rarity:'common' },
  { id:1, name:'Лес',     x:40,  rarity:'rare' },
  { id:2, name:'Пещера',  x:60,  rarity:'epic' },
  { id:3, name:'Вулкан',  x:80,  rarity:'legendary' },
  { id:4, name:'Космос',  x:100, rarity:'mythic' },
];

// ========== СОСТОЯНИЕ ==========
const state = {
  coins: 100,
  player: { x: 2, z: 0, speed: 8, rot: 0, batCd: 0 },
  camYaw: Math.PI, camPitch: 0.5, camDist: 12,
  joystick: { active: false, dx: 0, dy: 0, id: null, ox: 0, oy: 0 },
  cameraTouch: { active: false, id: null, lx: 0, ly: 0 },
  carriedEgg: null,
  runningBoss: null,
  pets: [],
  time: 0,
};

// ========== THREE SETUP ==========
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 30, 120);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 500);
const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.0); scene.add(hemi);
const dir = new THREE.DirectionalLight(0xffffff, 1.2); dir.position.set(20, 40, 20); dir.castShadow = true; scene.add(dir);

// ========== ОКРУЖЕНИЕ ==========
// Пол
const floorGeo = new THREE.PlaneGeometry(WORLD.WIDTH, WORLD.LENGTH);
const floorMat = new THREE.MeshStandardMaterial({ color: 0x5a9a4a });
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

// Стены
const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
for (let x = 0; x < WORLD.WIDTH; x += 4) {
  const w1 = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.5), wallMat); w1.position.set(x + 2, 1.5, -WORLD.LENGTH/2); scene.add(w1);
  const w2 = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.5), wallMat); w2.position.set(x + 2, 1.5, WORLD.LENGTH/2); scene.add(w2);
}

// ========== R6 ПЕРСОНАЖ ==========
function createR6(color = 0x4aff4a) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color });
  const skin = new THREE.MeshStandardMaterial({ color: 0xffccaa });
  
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1, 1.5, 0.5), mat); torso.position.y = 2; torso.castShadow = true; g.add(torso);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), skin); head.position.y = 3.1; head.castShadow = true; g.add(head);
  
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), mat); armL.position.set(-0.8, 2, 0); armL.castShadow = true; g.add(armL);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), mat); armR.position.set(0.8, 2, 0); armR.castShadow = true; g.add(armR);
  
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), new THREE.MeshStandardMaterial({color:0x333333})); legL.position.set(-0.3, 0.7, 0); legL.castShadow = true; g.add(legL);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), new THREE.MeshStandardMaterial({color:0x333333})); legR.position.set(0.3, 0.7, 0); legR.castShadow = true; g.add(legR);
  
  g.userData = { armL, armR, legL, legR };
  return g;
}
const playerMesh = createR6(); scene.add(playerMesh);

// ========== БАЗЫ ==========
const bases = [];
for (let i = 0; i < 6; i++) {
  const baseGroup = new THREE.Group();
  baseGroup.position.set(-10 - i * 6, 0, 0);
  const floor1 = new THREE.Mesh(new THREE.BoxGeometry(5, 0.5, 5), new THREE.MeshStandardMaterial({ color: i===0 ? 0x3a7a3a : 0x555555 }));
  floor1.position.y = 0.25; floor1.receiveShadow = true; baseGroup.add(floor1);
  // Этажи
  const walls = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 0.2), new THREE.MeshStandardMaterial({ color: 0xaaaaaa }));
  walls.position.set(0, 1.5, -2.5); baseGroup.add(walls);
  scene.add(baseGroup);
  bases.push({ id: i, group: baseGroup, floors: 1 });
}

// ========== ЛОКАЦИИ ==========
LOCATIONS.forEach(loc => {
  const g = new THREE.Group();
  g.position.set(loc.x, 0, 0);
  // Дорожка
  const track = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 6), new THREE.MeshStandardMaterial({ color: 0x333333 }));
  track.position.y = 0.1; track.receiveShadow = true; g.add(track);
  // Яйцо
  const egg = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 16), new THREE.MeshStandardMaterial({ color: RARITIES[loc.rarity].color, emissive: RARITIES[loc.rarity].color, emissiveIntensity: 0.5 }));
  egg.scale.set(1, 1.3, 1); egg.position.y = 1.5; egg.castShadow = true; g.add(egg);
  
  g.userData = { egg, loc };
  scene.add(g);
});

// ========== УПРАВЛЕНИЕ ==========
const joyZone = document.getElementById('joy-zone');
const joyStick = document.getElementById('joy-stick');
const camZone = document.getElementById('cam-zone');

// Джойстик (Левая сторона)
joyZone.addEventListener('touchstart', e => {
  e.preventDefault();
  const t = e.changedTouches[0];
  state.joystick.active = true; state.joystick.id = t.identifier;
  state.joystick.ox = joyZone.getBoundingClientRect().left + 65;
  state.joystick.oy = joyZone.getBoundingClientRect().top + 65;
  state.joystick.dx = 0; state.joystick.dy = 0;
}, { passive: false });

joyZone.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === state.joystick.id) {
      const dx = t.clientX - state.joystick.ox;
      const dy = t.clientY - state.joystick.oy;
      const dist = Math.hypot(dx, dy);
      const max = 40;
      const clamped = Math.min(dist, max);
      const angle = Math.atan2(dy, dx);
      state.joystick.dx = Math.cos(angle) * (clamped / max);
      state.joystick.dy = Math.sin(angle) * (clamped / max);
      
      // Визуал
      joyStick.style.transform = `translate(calc(-50% + ${state.joystick.dx * 40}px), calc(-50% + ${state.joystick.dy * 40}px))`;
    }
  }
}, { passive: false });

joyZone.addEventListener('touchend', e => {
  for (const t of e.changedTouches) {
    if (t.identifier === state.joystick.id) {
      state.joystick.active = false; state.joystick.id = null;
      state.joystick.dx = 0; state.joystick.dy = 0;
      joyStick.style.transform = 'translate(-50%, -50%)';
    }
  }
});

// Камера (Правая сторона)
camZone.addEventListener('touchstart', e => {
  e.preventDefault();
  const t = e.changedTouches[0];
  state.cameraTouch.active = true; state.cameraTouch.id = t.identifier;
  state.cameraTouch.lx = t.clientX; state.cameraTouch.ly = t.clientY;
}, { passive: false });

camZone.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === state.cameraTouch.id) {
      const dx = t.clientX - state.cameraTouch.lx;
      const dy = t.clientY - state.cameraTouch.ly;
      state.camYaw -= dx * 0.005;
      state.camPitch = Math.max(0.1, Math.min(1.5, state.camPitch - dy * 0.005));
      state.cameraTouch.lx = t.clientX; state.cameraTouch.ly = t.clientY;
    }
  }
}, { passive: false });

camZone.addEventListener('touchend', e => {
  for (const t of e.changedTouches) {
    if (t.identifier === state.cameraTouch.id) {
      state.cameraTouch.active = false; state.cameraTouch.id = null;
    }
  }
});

// ========== КЛИКИ И RAYCASTER ==========
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
window.addEventListener('click', e => {
  if (state.joystick.active || state.cameraTouch.active) return; // Игнорируем, если это свайп
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);
  
  // Проверяем яйца на локациях
  for (const g of scene.children) {
    if (g.userData && g.userData.loc) {
      if (raycaster.intersectObject(g.userData.egg, true).length > 0) {
        stealEgg(g.userData.loc); return;
      }
    }
  }
});

// ========== ИГРОВАЯ ЛОГИКА ==========
function stealEgg(loc) {
  if (state.carriedEgg) { toast('У вас уже есть яйцо!'); return; }
  const r = RARITIES[loc.rarity];
  state.carriedEgg = { rarity: loc.rarity, name: 'Питомец', hatch: r.hatch };
  
  // Спавн босса (красный куб)
  const boss = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.5, 1.5), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
  boss.position.set(loc.x, 1.25, 0); boss.castShadow = true; scene.add(boss);
  state.runningBoss = { mesh: boss, x: loc.x, z: 0, speed: r.boss * 1.5 };
  
  document.getElementById('inv-egg').textContent = '🥚';
  document.getElementById('inv-egg').classList.add('active');
  toast('🥷 Вы украли яйцо! Босс бежит за вами!');
}

function update(dt) {
  // Движение игрока
  if (state.joystick.active) {
    const angle = Math.atan2(state.joystick.dy, state.joystick.dx);
    const force = Math.hypot(state.joystick.dx, state.joystick.dy);
    // Поворачиваем игрока в сторону движения
    state.player.rot = -angle; 
    const speed = state.player.speed * force;
    state.player.x += Math.cos(angle) * speed * dt;
    state.player.z += Math.sin(angle) * speed * dt;
    
    // Анимация ходьбы
    const t = state.time * 10;
    playerMesh.userData.armL.rotation.x = Math.sin(t) * 0.5 * force;
    playerMesh.userData.armR.rotation.x = -Math.sin(t) * 0.5 * force;
    playerMesh.userData.legL.rotation.x = -Math.sin(t) * 0.5 * force;
    playerMesh.userData.legR.rotation.x = Math.sin(t) * 0.5 * force;
  } else {
    // Покой
    playerMesh.userData.armL.rotation.x = 0;
    playerMesh.userData.armR.rotation.x = 0;
    playerMesh.userData.legL.rotation.x = 0;
    playerMesh.userData.legR.rotation.x = 0;
  }
  
  // Применяем позицию
  playerMesh.position.set(state.player.x, 0, state.player.z);
  playerMesh.rotation.y = state.player.rot;
  
  // Границы
  state.player.x = Math.max(-15, Math.min(WORLD.WIDTH - 5, state.player.x));
  state.player.z = Math.max(-WORLD.LENGTH/2 + 1, Math.min(WORLD.LENGTH/2 - 1, state.player.z));

  // Босс
  if (state.runningBoss) {
    const b = state.runningBoss;
    const dx = state.player.x - b.x; const dz = state.player.z - b.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.1) {
      b.x += (dx / d) * b.speed * dt;
      b.z += (dz / d) * b.speed * dt;
      b.mesh.position.set(b.x, 1.25, b.z);
    }
    if (d < 1.5) {
      state.carriedEgg = null; state.runningBoss = null; scene.remove(b.mesh);
      document.getElementById('inv-egg').classList.remove('active');
      toast('💀 Босс поймал вас!');
    }
    if (state.player.x < 0) { // Финиш
      toast(`✅ Яйцо доставлено!`);
      state.carriedEgg = null; state.runningBoss = null; scene.remove(b.mesh);
      document.getElementById('inv-egg').classList.remove('active');
    }
  }
  
  // Камера
  const targetX = state.player.x;
  const targetZ = state.player.z;
  const camX = targetX + Math.sin(state.camYaw) * state.camDist * Math.cos(state.camPitch);
  const camZ = targetZ + Math.cos(state.camYaw) * state.camDist * Math.cos(state.camPitch);
  const camY = 2 + state.camDist * Math.sin(state.camPitch);
  
  camera.position.lerp(new THREE.Vector3(camX, camY, camZ), 0.1);
  camera.lookAt(targetX, 2, targetZ);
}

// ========== ЦИКЛ ==========
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);
  state.time += dt;
  update(dt);
  renderer.render(scene, camera);
}

// ========== UI ==========
document.getElementById('btn-floor').onclick = () => {
  const content = document.getElementById('modal-content');
  content.innerHTML = `<h2>🏢 База</h2><p>Этажей: 1</p><button id="c">Закрыть</button>`;
  document.getElementById('modal').classList.remove('hidden');
  document.getElementById('c').onclick = () => document.getElementById('modal').classList.add('hidden');
};
document.getElementById('btn-track').onclick = () => toast('Дорожка в разработке');
document.getElementById('btn-pets').onclick = () => toast('Питомцы в разработке');

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), 2000);
}

animate();
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});