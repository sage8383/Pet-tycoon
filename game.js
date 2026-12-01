window.onload = function() {
    if (typeof THREE === 'undefined') { alert("Ошибка 3D!"); return; }

    // ================= НАСТРОЙКИ =================
    const RARITY = {
        common:    { name:'Обычный',    color:0xaaaaaa, income:1, time:10, speed:1.5 },
        rare:      { name:'Редкий',     color:0x4a9aff, income:3, time:20, speed:2.0 },
        epic:      { name:'Эпический',  color:0xb44aff, income:8, time:30, speed:2.5 },
        legendary: { name:'Легендарный',color:0xffaa00, income:20,time:60, speed:3.2 },
        mythic:    { name:'Мифический', color:0xff4a4a, income:50,time:120,speed:4.0 }
    };
    const LOC_DATA = [
        { x: 30,  rarity: 'common',    name: 'Лужайка' },
        { x: 60,  rarity: 'rare',      name: 'Лес' },
        { x: 90,  rarity: 'epic',      name: 'Пещера' },
        { x: 120, rarity: 'legendary', name: 'Вулкан' },
        { x: 150, rarity: 'mythic',    name: 'Космос' }
    ];
    const FINISH_X = 20;
    const BASE_X = -15;

    let coins = 0;
    let baseSpeed = 8;
    let isJoystickActive = false;
    let joyDx = 0, joyDy = 0;
    let camYaw = Math.PI, camPitch = 0.6, camDist = 12;
    
    let carryingEgg = null; 
    let hasBat = false;
    let batSwingTimer = 0;
    let runningBoss = null;
    let myPets = []; // { mesh, name, rarity, income, timeLeft, hatched, x, z }

    // ================= СЦЕНА =================
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.Fog(0x87ceeb, 60, 250);

    const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 1000);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);

    // Свет
    scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(50, 80, 20);
    dirLight.castShadow = true;
    dirLight.shadow.camera.left = -100; dirLight.shadow.camera.right = 200;
    dirLight.shadow.camera.top = 100; dirLight.shadow.camera.bottom = -100;
    dirLight.shadow.mapSize.width = 2048; dirLight.shadow.mapSize.height = 2048;
    scene.add(dirLight);

    // ================= МИР =================
    // Трава
    const grassTex = createTexture('grass');
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(300, 100), new THREE.MeshStandardMaterial({ map: grassTex }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Стены
    const wallTex = createTexture('brick');
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(300, 15, 2), wallMat);
    backWall.position.set(150, 7.5, -50); backWall.receiveShadow = true; scene.add(backWall);
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(300, 15, 2), wallMat);
    frontWall.position.set(150, 7.5, 50); frontWall.receiveShadow = true; scene.add(frontWall);
    const endWall = new THREE.Mesh(new THREE.BoxGeometry(2, 15, 100), wallMat);
    endWall.position.set(300, 7.5, 0); endWall.receiveShadow = true; scene.add(endWall);

    // Деревья
    for (let i = 0; i < 40; i++) {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 2.5), new THREE.MeshStandardMaterial({ color: 0x5c4033 }));
        trunk.position.y = 1.25; trunk.castShadow = true;
        const leaves = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ color: 0x2e8b57 }));
        leaves.position.y = 3.5; leaves.castShadow = true;
        tree.add(trunk, leaves);
        tree.position.set(Math.random() * 280 + 5, 0, Math.random() * 90 - 45);
        scene.add(tree);
    }

    // ================= ЛОКАЦИИ =================
    const locEggs = []; // Массив для кражи
    LOC_DATA.forEach((loc, index) => {
        const group = new THREE.Group();
        group.position.set(loc.x, 0, 0);
        
        // Пол локации (цветной)
        const locFloor = new THREE.Mesh(new THREE.PlaneGeometry(20, 40), new THREE.MeshStandardMaterial({ color: RARITY[loc.rarity].color }));
        locFloor.rotation.x = -Math.PI / 2; locFloor.position.y = 0.05; locFloor.receiveShadow = true;
        group.add(locFloor);

        // Ворота
        const gateL = new THREE.Mesh(new THREE.BoxGeometry(1, 6, 1), new THREE.MeshStandardMaterial({ color: 0x8b4513 }));
        gateL.position.set(-10, 3, -10); group.add(gateL);
        const gateR = new THREE.Mesh(new THREE.BoxGeometry(1, 6, 1), new THREE.MeshStandardMaterial({ color: 0x8b4513 }));
        gateR.position.set(-10, 3, 10); group.add(gateR);

        // Яйца (4 штуки на локацию)
        for (let i = 0; i < 4; i++) {
            const eggGroup = new THREE.Group();
            // Само яйцо (сфера)
            const egg = new THREE.Mesh(new THREE.SphereGeometry(1.2, 16, 16), new THREE.MeshStandardMaterial({ color: RARITY[loc.rarity].color, emissive: RARITY[loc.rarity].color, emissiveIntensity: 0.2 }));
            egg.scale.set(1, 1.3, 1);
            egg.castShadow = true;
            eggGroup.add(egg);
            // Подставка
            const stand = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.2, 16), new THREE.MeshStandardMaterial({ color: 0x333333 }));
            stand.position.y = -1.8; stand.receiveShadow = true;
            eggGroup.add(stand);

            eggGroup.position.set((Math.random() - 0.5) * 14, 2, (Math.random() - 0.5) * 30);
            eggGroup.userData = { isEgg: true, rarity: loc.rarity, locIndex: index, baseY: 2, phase: Math.random() * 10 };
            group.add(eggGroup);
            locEggs.push(eggGroup);
        }
        scene.add(group);
    });

    // Финиш
    const finishLine = new THREE.Mesh(new THREE.PlaneGeometry(2, 40), new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.5 }));
    finishLine.rotation.x = -Math.PI / 2;
    finishLine.position.set(FINISH_X, 0.1, 0);
    scene.add(finishLine);

    // ================= БАЗА ИГРОКА =================
    const myBase = new THREE.Group();
    myBase.position.set(BASE_X, 0, 0);
    
    const bPlatform = new THREE.Mesh(new THREE.BoxGeometry(16, 1, 10), new THREE.MeshStandardMaterial({ color: 0x555555 }));
    bPlatform.position.y = 0.5; bPlatform.receiveShadow = true; myBase.add(bPlatform);
    
    const bFloor = new THREE.Mesh(new THREE.PlaneGeometry(15, 9), new THREE.MeshStandardMaterial({ color: 0x4a8a3a }));
    bFloor.rotation.x = -Math.PI / 2; bFloor.position.y = 1.05; bFloor.receiveShadow = true; myBase.add(bFloor);

    // Стена базы
    const bWall = new THREE.Mesh(new THREE.BoxGeometry(16, 6, 1), wallMat);
    bWall.position.set(0, 3, -5); myBase.add(bWall);

    // Беговая дорожка
    const track = new THREE.Mesh(new THREE.BoxGeometry(4, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    track.position.set(-10, 0.25, 0); myBase.add(track);
    
    scene.add(myBase);

    // ================= ПЕРСОНАЖ (R6) =================
    function createR6(isPlayer) {
        const g = new THREE.Group();
        const skinMat = new THREE.MeshStandardMaterial({ color: 0xffccaa });
        const shirtMat = new THREE.MeshStandardMaterial({ color: isPlayer ? 0xffaa00 : 0xff3333 });
        const pantsMat = new THREE.MeshStandardMaterial({ color: 0x333333 });

        // Тело
        const torso = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.5, 0.6), shirtMat); torso.position.y = 2; torso.castShadow = true; g.add(torso);
        // Голова
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), skinMat); head.position.y = 3.1; head.castShadow = true; g.add(head);
        // Лицо (глаза и улыбка) - используем текстуру
        const faceTex = createTexture('face');
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map: faceTex, transparent: true }));
        face.position.set(0, 3.1, 0.41); g.add(face);
        
        // Руки и ноги
        const armL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), shirtMat); armL.position.set(-0.8, 2, 0); armL.castShadow = true; g.add(armL);
        const armR = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), shirtMat); armR.position.set(0.8, 2, 0); armR.castShadow = true; g.add(armR);
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), pantsMat); legL.position.set(-0.3, 0.7, 0); legL.castShadow = true; g.add(legL);
        const legR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), pantsMat); legR.position.set(0.3, 0.7, 0); legR.castShadow = true; g.add(legR);

        g.userData = { armL, armR, legL, legR, head };
        return g;
    }
    const player = createR6(true);
    player.position.set(BASE_X + 5, 1.05, 0); // Стоим на базе
    scene.add(player);

    // Бита
    const batMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 2.5, 8), new THREE.MeshStandardMaterial({ color: 0xd2b48c }));
    batMesh.position.set(0, -0.8, 0);
    batMesh.rotation.x = Math.PI / 2;
    batMesh.visible = false;
    player.userData.armR.add(batMesh);

    // ================= УПРАВЛЕНИЕ =================
    let playerPos = { x: BASE_X + 5, z: 0 };
    let playerRot = 0;

    // Джойстик
    const joyZone = document.getElementById('joy-zone');
    const joyStick = document.getElementById('joy-stick');
    
    joyZone.addEventListener('touchstart', (e) => { e.preventDefault(); isJoystickActive = true; updateJoy(e); }, { passive: false });
    joyZone.addEventListener('touchmove', (e) => { e.preventDefault(); updateJoy(e); }, { passive: false });
    joyZone.addEventListener('touchend', (e) => {
        e.preventDefault(); isJoystickActive = false; joyDx = 0; joyDy = 0;
        joyStick.style.transform = 'translate(-50%, -50%)';
        // Сброс анимации
        player.userData.armL.rotation.x = 0; player.userData.armR.rotation.x = 0;
        player.userData.legL.rotation.x = 0; player.userData.legR.rotation.x = 0;
    });

    function updateJoy(e) {
        const touch = e.touches[0];
        const rect = joyZone.getBoundingClientRect();
        let x = touch.clientX - rect.left - 60;
        let y = touch.clientY - rect.top - 60;
        const dist = Math.sqrt(x * x + y * y);
        if (dist > 45) { x = (x / dist) * 45; y = (y / dist) * 45; }
        // ИСПРАВЛЕНИЕ ИНВЕРСИИ: 
        // В 3D-мире Z положительный идет на нас, а камера смотрит в Z-. 
        // Поэтому Y джойстика (вниз) должен увеличивать Z (движение на нас).
        joyDx = x / 45; 
        joyDy = y / 45; 
        joyStick.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
    }

    // Камера
    let camTouch = { active: false, lx: 0, ly: 0 };
    document.body.addEventListener('touchstart', (e) => {
        if (e.target.id !== 'joy-zone' && e.target.id !== 'joy-stick' && e.target.id !== 'modal') {
            camTouch.active = true; camTouch.lx = e.touches[0].clientX; camTouch.ly = e.touches[0].clientY;
        }
    }, { passive: false });
    document.body.addEventListener('touchmove', (e) => {
        if (camTouch.active) {
            const dx = e.touches[0].clientX - camTouch.lx;
            const dy = e.touches[0].clientY - camTouch.ly;
            camYaw -= dx * 0.008;
            camPitch = Math.max(0.1, Math.min(1.4, camPitch - dy * 0.008));
            camTouch.lx = e.touches[0].clientX; camTouch.ly = e.touches[0].clientY;
        }
    }, { passive: false });
    document.body.addEventListener('touchend', () => { camTouch.active = false; });

    // Клики по 3D
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    document.body.addEventListener('click', (e) => {
        if (document.getElementById('modal').style.display === 'flex') return;
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(scene.children, true);
        for (let i = 0; i < intersects.length; i++) {
            let obj = intersects[i].object;
            while (obj && !obj.userData.isEgg && obj.parent) obj = obj.parent; // Ищем корень группы
            if (obj && obj.userData.isEgg) {
                stealEgg(obj);
                break;
            }
        }
    });

    // ================= ЛОГИКА =================
    function stealEgg(eggObj) {
        if (carryingEgg) { toast('У вас уже есть яйцо!'); return; }
        
        carryingEgg = { rarity: eggObj.userData.rarity };
        scene.remove(eggObj);
        const idx = locEggs.indexOf(eggObj);
        if (idx > -1) locEggs.splice(idx, 1);

        // Босс (Цербер)
        const bossGroup = new THREE.Group();
        const bossBody = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 4), new THREE.MeshStandardMaterial({ color: 0x222222 }));
        bossBody.position.y = 1.5; bossBody.castShadow = true; bossGroup.add(bossBody);
        // 3 головы
        for(let i=-1; i<=1; i++) {
            const head = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x333333 }));
            head.position.set(i*1.2, 3, 1.5); bossGroup.add(head);
            // Глаза
            const eye = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
            eye.position.set(i*1.2, 3.2, 2.1); bossGroup.add(eye);
        }
        bossGroup.position.set(LOC_DATA[eggObj.userData.locIndex].x, 0, 0);
        scene.add(bossGroup);
        
        runningBoss = { mesh: bossGroup, x: bossGroup.position.x, z: 0, speed: RARITY[carryingEgg.rarity].speed * 2.5 };
        
        updateUI();
        document.getElementById('toast').innerText = "Бегите!!";
        document.getElementById('toast').style.color = "red";
        setTimeout(() => { document.getElementById('toast').innerText = ""; }, 2000);
    }

    // ================= ИНВЕНТАРЬ И МЕНЮ =================
    const slotBat = document.getElementById('slot-bat');
    const slotEgg = document.getElementById('slot-egg');
    const badgeEgg = document.getElementById('badge-egg');
    const actionBtn = document.getElementById('action-btn');
    const modal = document.getElementById('modal');
    const modalContent = document.getElementById('modal-content');

    function updateUI() {
        if (carryingEgg) { badgeEgg.style.display = 'flex'; badgeEgg.innerText = '1'; }
        else { badgeEgg.style.display = 'none'; }
    }

    slotBat.onclick = () => {
        hasBat = !hasBat;
        batMesh.visible = hasBat;
        if (hasBat) { slotBat.classList.add('active'); actionBtn.style.display = 'flex'; }
        else { slotBat.classList.remove('active'); actionBtn.style.display = 'none'; }
    };

    slotEgg.onclick = () => { if (carryingEgg) openBaseMenu(); };

    document.getElementById('shop-btn').onclick = () => { openBaseMenu(); };

    actionBtn.onclick = () => {
        if (!hasBat || batSwingTimer > 0) return;
        batSwingTimer = 0.4;
        // Анимация удара (рывок рукой)
        player.userData.armR.rotation.x = -Math.PI; 
        // Проверка врагов рядом (заглушка)
        toast('Бам!');
    };

    function openBaseMenu() {
        modal.style.display = 'flex';
        let html = `<h2>🏢 Ваша база</h2>`;
        
        if (carryingEgg) {
            html += `<p style="color:#4aff4a; font-weight:bold;">Вы принесли яйцо (${RARITY[carryingEgg.rarity].name})</p>
                     <button onclick="placeEgg()">📥 Поставить на базу</button>`;
        } else {
            html += `<p style="color:#aaa;">Яиц нет. Идите воровать!</p>`;
        }

        // Список петов
        if (myPets.length > 0) {
            html += `<h3>Ваши петы:</h3>`;
            myPets.forEach((p, i) => {
                html += `<div class="pet-item">
                    <span style="color:#${RARITY[p.rarity].color.toString(16).padStart(6,'0')}">${p.name}</span>
                    <span>${p.hatched ? `+${p.income}$/с` : `⏳${Math.ceil(p.timeLeft)}с`}</span>
                </div>`;
            });
        } else {
             html += `<p style="color:#aaa;">На базе пусто</p>`;
        }

        html += `<button onclick="closeModal()" style="background:#333; margin-top:20px;">Закрыть</button>`;
        modalContent.innerHTML = html;
    }

    window.placeEgg = function() {
        if (!carryingEgg) return;
        if (myPets.length >= 10) { toast('Нет мест!'); return; }

        const r = RARITY[carryingEgg.rarity];
        const index = myPets.length;
        const xPos = -6 + (index % 5) * 3;
        const zPos = -2 + Math.floor(index / 5) * 3;

        // Место в 3D
        const eggMesh = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 16), new THREE.MeshStandardMaterial({ color: r.color }));
        eggMesh.position.set(BASE_X + xPos, 1.8, zPos);
        eggMesh.castShadow = true;
        scene.add(eggMesh);

        // Текст над петом (создаем спрайт)
        const canvas = document.createElement('canvas');
        canvas.width = 256; canvas.height = 128;
        const ctx = canvas.getContext('2d');
        const tex = new THREE.CanvasTexture(canvas);

        const petObj = { 
            mesh: eggMesh, 
            canvas: canvas, ctx: ctx, tex: tex,
            x: xPos, z: zPos, 
            income: r.income, 
            timeLeft: r.time, 
            rarity: carryingEgg.rarity, 
            name: "Питомец", 
            hatched: false 
        };
        myPets.push(petObj);
        
        // Спрайт
        const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.scale.set(4, 2, 1);
        sprite.position.set(BASE_X + xPos, 3.5, zPos);
        scene.add(sprite);
        petObj.sprite = sprite;

        carryingEgg = null;
        updateUI();
        closeModal();
        toast('Яйцо на базе!');
    };

    window.closeModal = function() { modal.style.display = 'none'; };

    // ================= ИГРОВОЙ ЦИКЛ =================
    const clock = new THREE.Clock();
    let time = 0;
    let incomeTimer = 0;

    function animate() {
        requestAnimationFrame(animate);
        const dt = Math.min(clock.getDelta(), 0.1);
        time += dt;

        // 1. Движение игрока
        let currentSpeed = baseSpeed;
        if (isJoystickActive) {
            // Угол движения (направление на экране)
            const moveAngle = Math.atan2(joyDy, joyDx); 
            const force = Math.hypot(joyDx, joyDy);
            
            // Поворот камеры (относительно мира)
            // Чтобы двигаться туда, куда ведет палец, мы должны учитывать поворот камеры.
            // camYaw = Math.PI (камера смотрит в -Z)
            // Направление вперед на экране (dy < 0) должно давать +Z? Нет, в THREE -Z это вперед.
            
            // Исправленная логика: учитываем поворот камеры.
            // camYaw показывает, куда смотрит камера.
            const worldAngle = moveAngle + camYaw; 

            playerPos.x += Math.sin(worldAngle) * currentSpeed * force * dt;
            playerPos.z += Math.cos(worldAngle) * currentSpeed * force * dt;

            // Поворот персонажа
            playerRot = -worldAngle; // В THREE модель смотрит по оси Z
            player.rotation.y = playerRot;
            
            // Анимация
            const t = time * 12;
            player.userData.armL.rotation.x = Math.sin(t) * 0.6 * force;
            player.userData.armR.rotation.x = -Math.sin(t) * 0.6 * force;
            player.userData.legL.rotation.x = -Math.sin(t) * 0.6 * force;
            player.userData.legR.rotation.x = Math.sin(t) * 0.6 * force;
            
            // Камера плавно следует за игроком
            // Сдвиг камеры назад и вверх
        } else {
            player.userData.armL.rotation.x = 0;
            player.userData.armR.rotation.x = 0;
            player.userData.legL.rotation.x = 0;
            player.userData.legR.rotation.x = 0;
        }

        // Ограничение мира
        playerPos.x = Math.max(-20, Math.min(280, playerPos.x));
        playerPos.z = Math.max(-48, Math.min(48, playerPos.z));
        player.position.x = playerPos.x;
        player.position.z = playerPos.z;

        // Анимация биты
        if (batSwingTimer > 0) {
            batSwingTimer -= dt;
            if (batSwingTimer > 0.2) player.userData.armR.rotation.x = -Math.PI * 0.8;
            else player.userData.armR.rotation.x = Math.sin(batSwingTimer * 10) * 0.5;
        } else if (hasBat && !isJoystickActive) {
            player.userData.armR.rotation.x = 0;
        }

        // 2. Анимация яиц (парение)
        locEggs.forEach(egg => {
            egg.position.y = egg.userData.baseY + Math.sin(time * 2 + egg.userData.phase) * 0.3;
            egg.rotation.y += dt;
        });

        // 3. Босс
        if (runningBoss) {
            const b = runningBoss;
            const dx = playerPos.x - b.x, dz = playerPos.z - b.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.1) {
                b.x += (dx / d) * b.speed * dt;
                b.z += (dz / d) * b.speed * dt;
                b.mesh.position.set(b.x, 0, b.z);
            }
            if (d < 2) {
                carryingEgg = null;
                scene.remove(b.mesh);
                runningBoss = null;
                updateUI();
                toast('💀 Босс отобрал яйцо!');
            }
            if (playerPos.x < FINISH_X && carryingEgg) {
                scene.remove(b.mesh);
                runningBoss = null;
                toast('✅ Вы ушли от погони!');
            }
        }

        // 4. Петы (Таймеры и доход)
        let totalIncome = 0;
        myPets.forEach(p => {
            if (!p.hatched) {
                p.timeLeft -= dt;
                // Рисуем текст
                p.ctx.clearRect(0, 0, 256, 128);
                p.ctx.fillStyle = "rgba(0,0,0,0.5)";
                p.ctx.fillRect(0, 20, 256, 80);
                p.ctx.font = "bold 24px Arial";
                p.ctx.textAlign = "center";
                p.ctx.fillStyle = "#fff";
                p.ctx.fillText(p.name, 128, 50);
                p.ctx.font = "20px Arial";
                p.ctx.fillStyle = "#" + RARITY[p.rarity].color.toString(16).padStart(6,'0');
                p.ctx.fillText(RARITY[p.rarity].name, 128, 75);
                p.ctx.fillStyle = "#ffff00";
                p.ctx.fillText("⏳ " + Math.ceil(p.timeLeft) + "с", 128, 100);
                p.tex.needsUpdate = true;

                if (p.timeLeft <= 0) {
                    p.hatched = true;
                    p.mesh.scale.set(2, 2, 2);
                    // Изменяем цвет на золотой
                    p.mesh.material.color.setHex(0xffaa00);
                }
            } else {
                totalIncome += p.income;
                // Текст для вылупившегося
                p.ctx.clearRect(0, 0, 256, 128);
                p.ctx.fillStyle = "rgba(0,0,0,0.5)";
                p.ctx.fillRect(0, 20, 256, 80);
                p.ctx.font = "bold 24px Arial";
                p.ctx.textAlign = "center";
                p.ctx.fillStyle = "#fff";
                p.ctx.fillText(p.name, 128, 50);
                p.ctx.font = "20px Arial";
                p.ctx.fillStyle = "#" + RARITY[p.rarity].color.toString(16).padStart(6,'0');
                p.ctx.fillText(RARITY[p.rarity].name, 128, 75);
                p.ctx.fillStyle = "#4aff4a";
                p.ctx.fillText("+" + p.income + "$/с", 128, 100);
                p.tex.needsUpdate = true;
                
                // Анимация
                p.mesh.rotation.y += dt;
            }
            p.sprite.position.y = p.mesh.position.y + 2;
        });

        // Начисление монет раз в секунду
        incomeTimer += dt;
        if (incomeTimer >= 1) {
            coins += totalIncome;
            document.getElementById('coin-text').innerText = Math.floor(coins);
            incomeTimer -= 1;
        }

        // 5. Камера (от третьего лица)
        // Камера вращается вокруг игрока
        const targetCamX = playerPos.x + Math.sin(camYaw) * camDist * Math.cos(camPitch);
        const targetCamZ = playerPos.z + Math.cos(camYaw) * camDist * Math.cos(camPitch);
        const targetCamY = 2 + Math.sin(camPitch) * camDist;

        camera.position.lerp(new THREE.Vector3(targetCamX, targetCamY, targetCamZ), 0.15);
        camera.lookAt(playerPos.x, 2, playerPos.z);

        renderer.render(scene, camera);
    }
    animate();

    function toast(msg) {
        const t = document.getElementById('toast');
        t.innerText = msg;
        setTimeout(() => t.innerText = '', 2500);
    }

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // ================= ГЕНЕРАТОР ТЕКСТУР =================
    function createTexture(type) {
        const canvas = document.createElement('canvas');
        canvas.width = 128; canvas.height = 128;
        const ctx = canvas.getContext('2d');

        if (type === 'grass') {
            ctx.fillStyle = '#4a8a3a'; ctx.fillRect(0, 0, 128, 128);
            for(let i=0; i<200; i++) {
                ctx.fillStyle = Math.random() > 0.5 ? '#5a9a4a' : '#3a7a2a';
                ctx.fillRect(Math.random()*128, Math.random()*128, 4, 4);
            }
        } else if (type === 'brick') {
            ctx.fillStyle = '#8b5a2b'; ctx.fillRect(0, 0, 128, 128);
            ctx.fillStyle = '#654321';
            for(let y=0; y<128; y+=32) {
                for(let x=0; x<128; x+=64) {
                    ctx.fillRect(x + (y%64===0?0:32), y, 60, 28);
                }
            }
        } else if (type === 'face') {
            ctx.clearRect(0,0,128,128);
            ctx.fillStyle = '#000';
            // Глаза
            ctx.fillRect(30, 40, 15, 25);
            ctx.fillRect(83, 40, 15, 25);
            // Улыбка
            ctx.beginPath();
            ctx.arc(64, 70, 25, 0, Math.PI, false);
            ctx.lineWidth = 6; ctx.strokeStyle = '#000'; ctx.stroke();
        }
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
        if (type !== 'face') tex.repeat.set(20, 20);
        return tex;
    }
};