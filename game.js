window.onload = function() {
    if (typeof THREE === 'undefined') { alert("Ошибка 3D!"); return; }

    // ================= НАСТРОЙКИ И ДАННЫЕ =================
    const RARITY = {
        common:    { name:'Обычный',    color:0xaaaaaa, income:1, time:15, speed:1.5 },
        rare:      { name:'Редкий',     color:0x4a9aff, income:3, time:30, speed:2.0 },
        epic:      { name:'Эпический',  color:0xb44aff, income:8, time:60, speed:2.8 },
        legendary: { name:'Легендарный',color:0xffaa00, income:20,time:120,speed:3.5 },
        mythic:    { name:'Мифический', color:0xff4a4a, income:50,time:240,speed:4.5 }
    };
    const LOC_DATA = [
        { x: 30,  rarity: 'common',    name: 'Лужайка' },
        { x: 60,  rarity: 'rare',      name: 'Лес' },
        { x: 90,  rarity: 'epic',      name: 'Пещера' },
        { x: 120, rarity: 'legendary', name: 'Вулкан' },
        { x: 150, rarity: 'mythic',    name: 'Космос' }
    ];
    const FINISH_X = 20;
    const BASE_X = -15; // Базы игроков слева

    let coins = 100;
    let speedLevel = 1;
    let baseSpeed = 8;
    let isAfkRunning = false;

    // ================= СЦЕНА =================
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);
    scene.fog = new THREE.Fog(0x87ceeb, 50, 220);

    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);

    // Свет
    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(30, 50, 30);
    dirLight.castShadow = true;
    dirLight.shadow.camera.left = -100; dirLight.shadow.camera.right = 150;
    dirLight.shadow.camera.top = 100; dirLight.shadow.camera.bottom = -100;
    scene.add(dirLight);

    // ================= ОКРУЖЕНИЕ =================
    // Пол
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(300, 100), new THREE.MeshStandardMaterial({ color: 0x5a9a4a }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Стены (чтобы не выпасть)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x888888 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(300, 10, 2), wallMat);
    backWall.position.set(150, 5, -50); scene.add(backWall);
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(300, 10, 2), wallMat);
    frontWall.position.set(150, 5, 50); scene.add(frontWall);
    const endWall = new THREE.Mesh(new THREE.BoxGeometry(2, 10, 100), wallMat);
    endWall.position.set(300, 5, 0); scene.add(endWall);

    // Деревья и камни
    for (let i = 0; i < 30; i++) {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 2), new THREE.MeshStandardMaterial({ color: 0x5c4033 }));
        trunk.position.y = 1; trunk.castShadow = true;
        const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3, 8), new THREE.MeshStandardMaterial({ color: 0x2e8b57 }));
        leaves.position.y = 3; leaves.castShadow = true;
        tree.add(trunk, leaves);
        tree.position.set(Math.random() * 280 + 5, 0, Math.random() * 80 - 40);
        scene.add(tree);
    }

    // ================= ЛОКАЦИИ =================
    const locObjects = [];
    LOC_DATA.forEach((loc, index) => {
        const group = new THREE.Group();
        group.position.set(loc.x, 0, 0);
        
        // Пол локации
        const locFloor = new THREE.Mesh(new THREE.PlaneGeometry(20, 40), new THREE.MeshStandardMaterial({ color: RARITY[loc.rarity].color }));
        locFloor.rotation.x = -Math.PI / 2;
        locFloor.position.y = 0.05;
        locFloor.receiveShadow = true;
        group.add(locFloor);

        // Спавн яиц
        for (let i = 0; i < 4; i++) {
            const egg = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 16), new THREE.MeshStandardMaterial({ color: RARITY[loc.rarity].color, emissive: 0x222222 }));
            egg.scale.set(1, 1.3, 1);
            egg.position.set((Math.random() - 0.5) * 15, 1.5, (Math.random() - 0.5) * 30);
            egg.castShadow = true;
            egg.userData = { rarity: loc.rarity, isEgg: true, locIndex: index };
            group.add(egg);
            locObjects.push(egg);
        }
        scene.add(group);
    });

    // Финиш
    const finishLine = new THREE.Mesh(new THREE.PlaneGeometry(2, 40), new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.5 }));
    finishLine.rotation.x = -Math.PI / 2;
    finishLine.position.set(FINISH_X, 0.1, 0);
    scene.add(finishLine);

    // ================= БАЗЫ ИГРОКА =================
    const myBaseGroup = new THREE.Group();
    myBaseGroup.position.set(BASE_X, 0, 0);

    // Платформа
    const platform = new THREE.Mesh(new THREE.BoxGeometry(15, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x3a7a3a }));
    platform.position.y = 0.25; platform.receiveShadow = true; myBaseGroup.add(platform);

    // Стена сзади
    const baseWall = new THREE.Mesh(new THREE.BoxGeometry(15, 5, 0.5), new THREE.MeshStandardMaterial({ color: 0xaaaaaa }));
    baseWall.position.set(0, 2.5, -4); myBaseGroup.add(baseWall);

    // Беговая дорожка
    const track = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, 6), new THREE.MeshStandardMaterial({ color: 0x333333 }));
    track.position.set(-9, 0.1, 0);
    myBaseGroup.add(track);
    scene.add(myBaseGroup);

    // 10 слотов для яиц (заполняются по мере игры)
    const myPets = []; // массив для хранения питомцев { mesh, label, income, timeLeft }
    const myEggs = []; // украденные яйца в инвентаре

    // ================= R6 ПЕРСОНАЖ =================
    function createR6(color) {
        const g = new THREE.Group();
        const bodyMat = new THREE.MeshStandardMaterial({ color: color || 0x4aff4a });
        const skinMat = new THREE.MeshStandardMaterial({ color: 0xffccaa });
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x333333 });

        const torso = new THREE.Mesh(new THREE.BoxGeometry(1, 1.5, 0.5), bodyMat); torso.position.y = 2; torso.castShadow = true; g.add(torso);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), skinMat); head.position.y = 3.1; head.castShadow = true; g.add(head);
        const armL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), bodyMat); armL.position.set(-0.8, 2, 0); armL.castShadow = true; g.add(armL);
        const armR = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), bodyMat); armR.position.set(0.8, 2, 0); armR.castShadow = true; g.add(armR);
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), darkMat); legL.position.set(-0.3, 0.7, 0); legL.castShadow = true; g.add(legL);
        const legR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), darkMat); legR.position.set(0.3, 0.7, 0); legR.castShadow = true; g.add(legR);

        g.userData = { armL, armR, legL, legR };
        return g;
    }
    const player = createR6(0x4aff4a);
    player.position.set(0, 0, 0);
    scene.add(player);

    // Бита в руке (скрыта)
    const batMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 2, 8), new THREE.MeshStandardMaterial({ color: 0x8b4513 }));
    batMesh.position.set(0, -0.5, 0);
    batMesh.rotation.x = Math.PI / 2;
    batMesh.visible = false;
    player.userData.armR.add(batMesh);

    // ================= БОТЫ =================
    const bots = [];
    for (let i = 0; i < 4; i++) {
        const bot = createR6(0xff6666);
        bot.position.set(10 + Math.random() * 40, 0, (Math.random() - 0.5) * 30);
        scene.add(bot);
        bots.push({ mesh: bot, targetEgg: null, state: 'search', pos: {x: bot.position.x, z: bot.position.z}, rot: 0, carrying: false });
    }

    // ================= УПРАВЛЕНИЕ =================
    let pos = { x: 0, z: 0 };
    let rot = 0;
    let joyActive = false, joyDx = 0, joyDy = 0;
    let camYaw = -Math.PI / 2, camPitch = 0.5, camDist = 12;
    let hasBat = false;
    let batSwing = 0;
    let carryingEgg = null; // { rarity, type }
    let runningBoss = null; // { mesh, x, z, speed, locIndex }

    // Джойстик
    const joyZone = document.getElementById('joy-zone');
    const joyStick = document.getElementById('joy-stick');
    joyZone.addEventListener('touchstart', (e) => { e.preventDefault(); joyActive = true; updateJoy(e); }, { passive: false });
    joyZone.addEventListener('touchmove', (e) => { e.preventDefault(); updateJoy(e); }, { passive: false });
    joyZone.addEventListener('touchend', (e) => {
        e.preventDefault(); joyActive = false; joyDx = 0; joyDy = 0;
        joyStick.style.transform = 'translate(-50%, -50%)';
        player.userData.armL.rotation.x = 0; player.userData.armR.rotation.x = 0;
        player.userData.legL.rotation.x = 0; player.userData.legR.rotation.x = 0;
    });

    function updateJoy(e) {
        const touch = e.touches[0];
        const rect = joyZone.getBoundingClientRect();
        let x = touch.clientX - rect.left - 60;
        let y = touch.clientY - rect.top - 60;
        const dist = Math.sqrt(x * x + y * y);
        if (dist > 40) { x = (x / dist) * 40; y = (y / dist) * 40; }
        joyDx = x / 40; joyDy = y / 40;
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
            camYaw -= dx * 0.01;
            camPitch = Math.max(0.1, Math.min(1.2, camPitch - dy * 0.01));
            camTouch.lx = e.touches[0].clientX; camTouch.ly = e.touches[0].clientY;
        }
    }, { passive: false });
    document.body.addEventListener('touchend', () => { camTouch.active = false; });

    // Клики по 3D
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    document.body.addEventListener('click', (e) => {
        if (state.modalOpen) return;
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(scene.children, true);
        for (let i = 0; i < intersects.length; i++) {
            let obj = intersects[i].object;
            // Ищем яйцо
            if (obj.userData.isEgg) {
                stealEgg(obj.userData.rarity, obj.userData.locIndex, obj);
                break;
            }
        }
    });

    // ================= ЛОГИКА КРАЖИ =================
    function stealEgg(rarity, locIndex, eggMesh) {
        if (carryingEgg) { toast('У вас уже есть яйцо!'); return; }
        carryingEgg = { rarity: rarity, type: 'egg' };
        
        // Удаляем яйцо с локации
        if (eggMesh) {
            scene.remove(eggMesh);
            const idx = locObjects.indexOf(eggMesh);
            if (idx > -1) locObjects.splice(idx, 1);
        }

        // Спавн босса
        const boss = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.5, 1.5), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
        boss.position.set(LOC_DATA[locIndex].x, 1.25, 0);
        boss.castShadow = true;
        scene.add(boss);
        runningBoss = { mesh: boss, x: LOC_DATA[locIndex].x, z: 0, speed: RARITY[rarity].speed * 2.5 };

        updateInventoryUI();
        toast('🥷 Вы украли яйцо! Босс бежит за вами!');
    }

    // ================= ИНВЕНТАРЬ =================
    const slotEgg = document.getElementById('slot-egg');
    const badgeEgg = document.getElementById('badge-egg');
    const slotBat = document.getElementById('slot-bat');
    const actionBtn = document.getElementById('action-btn');

    function updateInventoryUI() {
        badgeEgg.innerText = carryingEgg ? '1' : '0';
        if (carryingEgg) badgeEgg.classList.remove('hidden');
        else badgeEgg.classList.add('hidden');
    }

    slotBat.onclick = () => {
        hasBat = !hasBat;
        batMesh.visible = hasBat;
        if (hasBat) {
            slotBat.classList.add('active');
            actionBtn.style.display = 'flex';
        } else {
            slotBat.classList.remove('active');
            actionBtn.style.display = 'none';
        }
    };

    actionBtn.onclick = () => {
        if (!hasBat || batSwing > 0) return;
        batSwing = 0.3;
        // Проверка на удар по ботам
        for (let b of bots) {
            const dx = b.pos.x - pos.x;
            const dz = b.pos.z - pos.z;
            if (Math.hypot(dx, dz) < 4 && b.carrying) {
                b.carrying = false;
                toast('🏏 Вы отобрали яйцо у бота!');
                return;
            }
        }
    };

    // ================= UI МЕНЮ =================
    window.openBaseMenu = function() {
        document.getElementById('modal').style.display = 'flex';
        let html = `<h2>🏢 Ваша база</h2>`;
        if (carryingEgg) {
            html += `<p style="color:#4aff4a;">У вас в инвентаре есть яйцо!</p>
                     <button onclick="placeEgg()">📥 Поставить яйцо на базу</button>`;
        } else {
            html += `<p style="color:#aaa;">Нет яиц в инвентаре</p>`;
        }
        html += `<button onclick="closeModal()" style="background:#333; margin-top:10px;">Закрыть</button>`;
        document.getElementById('modal-content').innerHTML = html;
    };

    window.placeEgg = function() {
        if (carryingEgg && myPets.length < 10) {
            const eggInfo = RARITY[carryingEgg.rarity];
            const index = myPets.length;
            const xPos = -6 + (index % 5) * 3;
            const zPos = -2 + Math.floor(index / 5) * 3;

            // Место в 3D
            const eggMesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 16), new THREE.MeshStandardMaterial({ color: eggInfo.color }));
            eggMesh.position.set(BASE_X + xPos, 0.8, zPos);
            eggMesh.castShadow = true;
            scene.add(eggMesh);

            myPets.push({ mesh: eggMesh, x: xPos, z: zPos, income: eggInfo.income, timeLeft: eggInfo.time, rarity: carryingEgg.rarity, hatched: false });
            carryingEgg = null;
            updateInventoryUI();
            closeModal();
            toast('Яйцо поставлено на базу!');
        } else if (myPets.length >= 10) {
            toast('Нет свободных мест!');
        }
    };

    window.closeModal = function() { document.getElementById('modal').style.display = 'none'; };

    document.getElementById('btn-base').onclick = openBaseMenu;
    
    document.getElementById('btn-track').onclick = () => {
        document.getElementById('modal').style.display = 'flex';
        document.getElementById('modal-content').innerHTML = `
            <h2>🏃 Беговая дорожка</h2>
            <p>Скорость: +${speedLevel}</p>
            <button onclick="upgradeTrack()">Прокачать за 150 💰</button>
            <button onclick="closeModal()" style="background:#333; margin-top:10px;">Закрыть</button>`;
    };
    
    window.upgradeTrack = function() {
        const cost = speedLevel * 150;
        if (coins >= cost) {
            coins -= cost;
            speedLevel++;
            toast('Скорость прокачана!');
            closeModal();
        } else {
            toast('Недостаточно монет!');
        }
    };

    // ================= ИГРОВОЙ ЦИКЛ =================
    const clock = new THREE.Clock();
    let time = 0;

    function animate() {
        requestAnimationFrame(animate);
        const dt = Math.min(clock.getDelta(), 0.1);
        time += dt;

        // 1. Игрок
        let currentSpeed = baseSpeed + (speedLevel > 1 ? speedLevel * 1.5 : 0);
        if (joyActive) {
            const angle = Math.atan2(joyDy, joyDx);
            const force = Math.hypot(joyDx, joyDy);
            rot = -angle;
            pos.x += Math.cos(angle) * currentSpeed * force * dt;
            pos.z += Math.sin(angle) * currentSpeed * force * dt;
            
            const t = time * 10;
            player.userData.armL.rotation.x = Math.sin(t) * 0.5 * force;
            player.userData.armR.rotation.x = -Math.sin(t) * 0.5 * force;
            player.userData.legL.rotation.x = -Math.sin(t) * 0.5 * force;
            player.userData.legR.rotation.x = Math.sin(t) * 0.5 * force;
        }

        // Ограничение мира
        pos.x = Math.max(-20, Math.min(280, pos.x));
        pos.z = Math.max(-48, Math.min(48, pos.z));
        player.position.set(pos.x, 0, pos.z);
        player.rotation.y = rot;

        // Анимация биты
        if (batSwing > 0) {
            batSwing -= dt;
            player.userData.armR.rotation.x = -Math.PI / 2 + Math.sin(time * 30) * 0.5;
        } else if (hasBat && !joyActive) {
            player.userData.armR.rotation.x = 0;
        }

        // 2. Босс
        if (runningBoss) {
            const b = runningBoss;
            const dx = pos.x - b.x, dz = pos.z - b.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.1) {
                b.x += (dx / d) * b.speed * dt;
                b.z += (dz / d) * b.speed * dt;
                b.mesh.position.set(b.x, 1.25, b.z);
            }
            if (d < 1.5) {
                carryingEgg = null;
                scene.remove(b.mesh);
                runningBoss = null;
                updateInventoryUI();
                toast('💀 Босс поймал вас!');
            }
            if (pos.x < FINISH_X && carryingEgg) {
                scene.remove(b.mesh);
                runningBoss = null;
                toast('✅ Вы дошли до финиша! Яйцо в безопасности (в инвентаре).');
                // Яйцо остается в инвентаре, игрок ставит его сам
            }
        }

        // 3. Боты
        bots.forEach(bot => {
            if (bot.state === 'search') {
                // Ищем ближайшее яйцо
                let closest = null, minDist = 100;
                locObjects.forEach(egg => {
                    const d = Math.hypot(egg.position.x - bot.pos.x, egg.position.z - bot.pos.z);
                    if (d < minDist) { minDist = d; closest = egg; }
                });
                if (closest) {
                    bot.targetEgg = closest;
                    bot.state = 'move';
                } else {
                    // Блуждание
                    bot.pos.x += (Math.random() - 0.5) * 2 * dt;
                    bot.pos.z += (Math.random() - 0.5) * 2 * dt;
                }
            } else if (bot.state === 'move' && bot.targetEgg) {
                const dx = bot.targetEgg.position.x - bot.pos.x;
                const dz = bot.targetEgg.position.z - bot.pos.z;
                const d = Math.hypot(dx, dz);
                if (d > 1) {
                    bot.pos.x += (dx / d) * 4 * dt;
                    bot.pos.z += (dz / d) * 4 * dt;
                    bot.rot = -Math.atan2(dz, dx);
                } else {
                    // Украл яйцо
                    scene.remove(bot.targetEgg);
                    const idx = locObjects.indexOf(bot.targetEgg);
                    if (idx > -1) locObjects.splice(idx, 1);
                    bot.carrying = true;
                    bot.targetEgg = null;
                    bot.state = 'return';
                }
            } else if (bot.state === 'return') {
                // Бежит на свою базу (условно к левому краю)
                const dx = -10 - bot.pos.x;
                const dz = 0 - bot.pos.z;
                const d = Math.hypot(dx, dz);
                if (d > 1) {
                    bot.pos.x += (dx / d) * 6 * dt;
                    bot.pos.z += (dz / d) * 6 * dt;
                    bot.rot = -Math.atan2(dz, dx);
                } else {
                    bot.carrying = false;
                    bot.state = 'search';
                }
            }
            bot.mesh.position.set(bot.pos.x, 0, bot.pos.z);
            bot.mesh.rotation.y = bot.rot;
            
            // Простая анимация ног
            const t = time * 10 + Math.random();
            bot.mesh.userData.legL.rotation.x = Math.sin(t) * 0.3;
            bot.mesh.userData.legR.rotation.x = -Math.sin(t) * 0.3;
        });

        // 4. Питомцы на базе
        myPets.forEach(p => {
            if (!p.hatched) {
                p.timeLeft -= dt;
                if (p.timeLeft <= 0) {
                    p.hatched = true;
                    p.mesh.scale.set(1.5, 1.5, 1.5);
                    // Меняем цвет на золотой
                    p.mesh.material.color.setHex(0xffaa00);
                    toast(`🐣 Питомец вылупился! +${p.income} монет/сек`);
                }
            }
        });

        // 5. Доход
        if (Math.floor(time) % 1 === 0) {
            let totalIncome = 0;
            myPets.forEach(p => { if (p.hatched) totalIncome += p.income; });
            coins += totalIncome;
            updateCoinUI();
        }

        // 6. Камера
        const targetCamX = pos.x - Math.sin(camYaw) * camDist * Math.cos(camPitch);
        const targetCamZ = pos.z - Math.cos(camYaw) * camDist * Math.cos(camPitch);
        const targetCamY = 2 + Math.sin(camPitch) * camDist;
        camera.position.lerp(new THREE.Vector3(targetCamX, targetCamY, targetCamZ), 0.1);
        camera.lookAt(pos.x, 2, pos.z);

        renderer.render(scene, camera);
    }
    animate();

    function updateCoinUI() {
        document.getElementById('coin-text').innerText = Math.floor(coins);
    }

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

    // Отслеживание открытия модалки (чтобы камера не крутилась, когда нажимаешь на кнопки)
    const observer = new MutationObserver(() => {
        state.modalOpen = document.getElementById('modal').style.display === 'flex';
    });
    observer.observe(document.getElementById('modal'), { attributes: true, attributeFilter: ['style'] });
    const state = { modalOpen: false };
};