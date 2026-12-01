window.onload = function() {
    const tg = window.Telegram?.WebApp;
    if (tg) { tg.ready(); tg.expand(); }

    // ================= ДАННЫЕ И СОХРАНЕНИЯ =================
    const DEFAULT_STATE = {
        coins: 100,
        gems: 0,
        speedLevel: 1,
        maxSlots: 10,
        inventoryEggs: [], // Яйца в инвентаре (для установки)
        basePets: [], // Установленные петы { id, rarity, income, x, z }
        rebirths: 0
    };
    let state = { ...DEFAULT_STATE };

    async function loadData() {
        if (tg && tg.CloudStorage) {
            tg.CloudStorage.getItem('save_data', (err, res) => {
                if (!err && res) try { state = JSON.parse(res); } catch(e){}
                else {
                    const local = localStorage.getItem('save_data');
                    if (local) try { state = JSON.parse(local); } catch(e){}
                }
                initGame();
            });
        } else {
            const local = localStorage.getItem('save_data');
            if (local) try { state = JSON.parse(local); } catch(e){}
            initGame();
        }
    }

    function saveData() {
        const str = JSON.stringify(state);
        if (tg && tg.CloudStorage) tg.CloudStorage.setItem('save_data', str);
        localStorage.setItem('save_data', str);
    }

    // ================= КОНФИГУРАЦИЯ =================
    const RARITY = {
        common:    { name:'Обычный',    color:0xaaaaaa, income:1, time:10, speed:1.5, hp: 100 },
        rare:      { name:'Редкий',     color:0x4a9aff, income:3, time:20, speed:2.0, hp: 250 },
        epic:      { name:'Эпический',  color:0xb44aff, income:8, time:30, speed:2.5, hp: 500 },
        legendary: { name:'Легендарный',color:0xffaa00, income:20,time:60, speed:3.2, hp: 1000 },
        mythic:    { name:'Мифический', color:0xff4a4a, income:50,time:120,speed:4.0, hp: 2500 }
    };
    
    const LOC_DATA = [
        { x: 40,  rarity: 'common',    name: 'Лужайка' },
        { x: 80,  rarity: 'rare',      name: 'Лес' },
        { x: 120, rarity: 'epic',      name: 'Пещера' },
        { x: 160, rarity: 'legendary', name: 'Вулкан' },
        { x: 200, rarity: 'mythic',    name: 'Космос' }
    ];
    
    const BASE_X = -20; // Координаты баз
    const FINISH_X = 25;

    // ================= ПЕРЕМЕННЫЕ 3D =================
    let scene, camera, renderer, player, batMesh;
    let playerPos = { x: -15, z: 0 };
    let camYaw = Math.PI, camPitch = 0.6, camDist = 14;
    let isJoystickActive = false, joyDx = 0, joyDy = 0;
    let myPetsMeshes = [];
    let bots = []; // Тестовые боты с базами
    let locEggs = []; // Яйца на локациях
    let boss = null; // Текущий босс
    let isBatSwinging = false;

    // UI элементы
    const coinText = document.getElementById('coin-text');
    const speedText = document.getElementById('speed-text');
    const gemText = document.getElementById('gem-text');
    const modal = document.getElementById('modal');
    const modalContent = document.getElementById('modal-content');
    const modalTitle = document.getElementById('modal-title');
    const bossHpBar = document.getElementById('boss-health-bar');
    const bossHpFill = document.getElementById('boss-hp-fill');
    const bossNameText = document.getElementById('boss-name');
    const slotEgg = document.getElementById('slot-egg');
    const badgeEgg = document.getElementById('badge-egg');

    // ================= ИНИЦИАЛИЗАЦИЯ 3D =================
    function initGame() {
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x87ceeb);
        scene.fog = new THREE.Fog(0x87ceeb, 80, 300);

        camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 1000);
        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        document.body.appendChild(renderer.domElement);

        // Свет
        scene.add(new THREE.AmbientLight(0xffffff, 0.7));
        const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
        dirLight.position.set(50, 100, 20);
        dirLight.castShadow = true;
        dirLight.shadow.camera.left = -150; dirLight.shadow.camera.right = 250;
        dirLight.shadow.camera.top = 150; dirLight.shadow.camera.bottom = -150;
        scene.add(dirLight);

        createWorld();
        restorePets();
        setupUI();
        updateUI();
        animate();
        setInterval(gameLoop, 1000); // Логика экономики (раз в секунду)
    }

    // ================= МИР =================
    function createWorld() {
        // Трава
        const grassTex = createTexture('grass');
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 120), new THREE.MeshStandardMaterial({ map: grassTex }));
        floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

        // Стены
        const wallMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b });
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(400, 20, 2), wallMat);
        backWall.position.set(200, 10, -60); backWall.receiveShadow = true; scene.add(backWall);
        const frontWall = new THREE.Mesh(new THREE.BoxGeometry(400, 20, 2), wallMat);
        frontWall.position.set(200, 10, 60); frontWall.receiveShadow = true; scene.add(frontWall);

        // Базы (Наша + Боты)
        createBase(BASE_X, 0, true, "ВЫ");
        for(let i=1; i<=3; i++) {
            let botBase = createBase(BASE_X, i * 20 - 20, false, "БОТ " + i);
            bots.push({ base: botBase, pos: { x: BASE_X, z: i*20-20 }, timer: 0, carrying: null });
        }

        // Локации
        LOC_DATA.forEach((loc, index) => {
            const group = new THREE.Group();
            group.position.set(loc.x, 0, 0);
            
            const locFloor = new THREE.Mesh(new THREE.PlaneGeometry(25, 50), new THREE.MeshStandardMaterial({ color: RARITY[loc.rarity].color }));
            locFloor.rotation.x = -Math.PI / 2; locFloor.position.y = 0.05; locFloor.receiveShadow = true;
            group.add(locFloor);

            // 4 яйца на локацию
            for (let i = 0; i < 4; i++) {
                const eggGroup = new THREE.Group();
                const egg = new THREE.Mesh(new THREE.SphereGeometry(1.2, 16, 16), new THREE.MeshStandardMaterial({ color: RARITY[loc.rarity].color, emissive: RARITY[loc.rarity].color, emissiveIntensity: 0.3 }));
                egg.scale.set(1, 1.4, 1);
                egg.castShadow = true;
                eggGroup.add(egg);
                
                eggGroup.position.set((Math.random() - 0.5) * 15, 1.8, (Math.random() - 0.5) * 35);
                eggGroup.userData = { isEgg: true, rarity: loc.rarity, locIndex: index, baseY: 1.8, phase: Math.random() * 10 };
                group.add(eggGroup);
                locEggs.push(eggGroup);
            }
            scene.add(group);
        });

        // Финиш
        const finishLine = new THREE.Mesh(new THREE.PlaneGeometry(2, 50), new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.5 }));
        finishLine.rotation.x = -Math.PI / 2;
        finishLine.position.set(FINISH_X, 0.1, 0);
        scene.add(finishLine);

        // Игрок
        player = createR6(true);
        player.position.set(playerPos.x, 1, playerPos.z);
        scene.add(player);

        // Бита
        batMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 2.5, 8), new THREE.MeshStandardMaterial({ color: 0xd2b48c }));
        batMesh.position.set(0, -0.8, 0); batMesh.rotation.x = Math.PI / 2; batMesh.visible = false;
        player.userData.armR.add(batMesh);

        // Деревья
        for (let i = 0; i < 40; i++) {
            const tree = new THREE.Group();
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 2.5), new THREE.MeshStandardMaterial({ color: 0x5c4033 }));
            trunk.position.y = 1.25; trunk.castShadow = true;
            const leaves = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.5, 2.5), new THREE.MeshStandardMaterial({ color: 0x2e8b57 }));
            leaves.position.y = 3.5; leaves.castShadow = true;
            tree.add(trunk, leaves);
            tree.position.set(Math.random() * 380 + 10, 0, Math.random() * 100 - 50);
            scene.add(tree);
        }
    }

    function createBase(x, z, isMine, labelText) {
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        
        const platform = new THREE.Mesh(new THREE.BoxGeometry(18, 1, 12), new THREE.MeshStandardMaterial({ color: isMine ? 0x3a7a3a : 0x555555 }));
        platform.position.y = 0.5; platform.receiveShadow = true; g.add(platform);

        const wall = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 1), new THREE.MeshStandardMaterial({ color: 0xaaaaaa }));
        wall.position.set(0, 4, -6); wall.castShadow = true; g.add(wall);

        // Табличка
        const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 64;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0,0,256,64);
        ctx.fillStyle = isMine ? '#4aff4a' : '#ff6666'; ctx.font = 'bold 32px Arial'; ctx.textAlign = 'center';
        ctx.fillText(labelText, 128, 45);
        const tex = new THREE.CanvasTexture(canvas);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
        sprite.scale.set(6, 1.5, 1); sprite.position.set(0, 9, 0);
        g.add(sprite);

        scene.add(g);
        return g;
    }

    // ================= ПЕТЫ =================
    function restorePets() {
        state.basePets.forEach(petData => spawnPetMesh(petData));
    }

    function spawnPetMesh(petData) {
        const r = RARITY[petData.rarity];
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), new THREE.MeshStandardMaterial({ color: r.color }));
        mesh.position.set(BASE_X + petData.x, 1.5, petData.z);
        mesh.castShadow = true;
        
        // Табличка над петом
        const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 128;
        const ctx = canvas.getContext('2d');
        const tex = new THREE.CanvasTexture(canvas);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
        sprite.scale.set(5, 2.5, 1); sprite.position.set(0, 2, 0);
        mesh.add(sprite);
        
        updatePetLabel(ctx, tex, petData);
        
        scene.add(mesh);
        myPetsMeshes.push({ mesh, data: petData, ctx, tex });
    }

    function updatePetLabel(ctx, tex, pet) {
        ctx.clearRect(0,0,256,128);
        ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(20,20,216,80);
        ctx.fillStyle = "#fff"; ctx.font = "bold 22px Arial"; ctx.textAlign = "center";
        ctx.fillText(pet.name, 128, 45);
        ctx.fillStyle = "#" + RARITY[pet.rarity].color.toString(16).padStart(6,'0'); ctx.font = "18px Arial";
        ctx.fillText(RARITY[pet.rarity].name, 128, 70);
        ctx.fillStyle = "#4aff4a"; ctx.font = "bold 20px Arial";
        ctx.fillText("+" + pet.income + "$/с", 128, 95);
        tex.needsUpdate = true;
    }

    // ================= UI И МАГАЗИНЫ =================
    function setupUI() {
        document.getElementById('btn-shop').onclick = () => {
            modalTitle.innerText = "🛒 Магазин";
            let html = '';
            const speedCost = state.speedLevel * 150;
            html += `<div class="shop-item">
                <div class="shop-item-info"><h3>Ускорение (Ур. ${state.speedLevel})</h3><p>+2 к скорости бега</p></div>
                <button class="buy-btn" onclick="buySpeed()" ${state.coins < speedCost ? 'disabled' : ''}>${speedCost} 💰</button>
            </div>`;
            const slotCost = state.maxSlots * 500;
            html += `<div class="shop-item">
                <div class="shop-item-info"><h3>Слоты базы (${state.basePets.length}/${state.maxSlots})</h3><p>+1 место для пета</p></div>
                <button class="buy-btn" onclick="buySlot()" ${state.coins < slotCost ? 'disabled' : ''}>${slotCost} 💰</button>
            </div>`;
            modalContent.innerHTML = html;
            modal.style.display = 'flex';
        };

        document.getElementById('btn-inv').onclick = () => {
            modalTitle.innerText = "🎒 Инвентарь";
            let html = `<h3 style="color:#fff; margin-bottom:10px;">Яйца (${state.inventoryEggs.length}):</h3>`;
            if (state.inventoryEggs.length === 0) html += `<p style="color:#aaa;">Пусто</p>`;
            state.inventoryEggs.forEach((egg, i) => {
                html += `<div class="shop-item">
                    <div class="shop-item-info"><h3>Яйцо (${RARITY[egg.rarity].name})</h3><p>Доход: ${RARITY[egg.rarity].income}$/с</p></div>
                    <button class="buy-btn" style="background:#4aff4a;color:#000;" onclick="placeEggFromInv(${i})">Поставить</button>
                </div>`;
            });
            modalContent.innerHTML = html;
            modal.style.display = 'flex';
        };

        document.getElementById('btn-rebirth').onclick = () => {
            modalTitle.innerText = "💎 Rebirth";
            modalContent.innerHTML = `<p style="color:#fff; text-align:center;">Требуется: 10,000 💰<br>Награда: +1 💎 (Множитель x2)</p>
            <button class="buy-btn" style="width:100%; margin-top:20px;" ${state.coins < 10000 ? 'disabled' : ''} onclick="doRebirth()">Переродиться</button>`;
            modal.style.display = 'flex';
        };

        document.getElementById('modal-close').onclick = () => modal.style.display = 'none';

        // Слот биты
        const slotBat = document.getElementById('slot-bat');
        slotBat.onclick = () => {
            hasBat = !hasBat;
            batMesh.visible = hasBat;
            slotBat.classList.toggle('active');
            document.getElementById('action-btn').style.display = hasBat ? 'flex' : 'none';
        };

        // Бита (Удар)
        document.getElementById('action-btn').onclick = () => {
            if (isBatSwinging) return;
            isBatSwinging = true;
            player.userData.armR.rotation.x = -Math.PI / 2;
            setTimeout(() => { player.userData.armR.rotation.x = 0; isBatSwinging = false; }, 300);
            
            // Проверка удара по боссу
            if (boss) {
                const dist = Math.hypot(boss.mesh.position.x - playerPos.x, boss.mesh.position.z - playerPos.z);
                if (dist < 5) {
                    boss.hp -= 20 * state.speedLevel;
                    if (boss.hp <= 0) {
                        toast("💀 Босс повержен!");
                        scene.remove(boss.mesh);
                        boss = null;
                        bossHpBar.classList.add('hidden');
                        state.coins += 500;
                        state.gems += 1;
                        updateUI(); saveData();
                    } else {
                        bossHpFill.style.width = (boss.hp / boss.maxHp * 100) + '%';
                    }
                }
            }
        };
    }

    // Глобальные функции UI
    window.buySpeed = () => {
        const cost = state.speedLevel * 150;
        if (state.coins >= cost) {
            state.coins -= cost; state.speedLevel++; saveData(); updateUI(); setupUI();
            toast("Скорость прокачана!");
        }
    };
    window.buySlot = () => {
        const cost = state.maxSlots * 500;
        if (state.coins >= cost) {
            state.coins -= cost; state.maxSlots++; saveData(); updateUI(); setupUI();
            toast("Куплен слот!");
        }
    };
    window.placeEggFromInv = (index) => {
        if (state.basePets.length >= state.maxSlots) { toast("Нет мест!"); return; }
        const egg = state.inventoryEggs[index];
        const idx = state.basePets.length;
        const xPos = -6 + (idx % 5) * 3;
        const zPos = -3 + Math.floor(idx / 5) * 3;
        
        const petData = { id: Date.now(), rarity: egg.rarity, name: "Питомец", income: RARITY[egg.rarity].income, x: xPos, z: zPos };
        state.basePets.push(petData);
        state.inventoryEggs.splice(index, 1);
        
        spawnPetMesh(petData);
        saveData(); modal.style.display = 'none'; toast("Установлен!");
    };
    window.doRebirth = () => {
        if (state.coins >= 10000) {
            state.coins = 100; state.basePets = []; state.inventoryEggs = []; state.rebirths++; state.gems++;
            // Удаляем меши
            myPetsMeshes.forEach(p => scene.remove(p.mesh));
            myPetsMeshes = [];
            saveData(); modal.style.display = 'none'; updateUI(); setupUI();
            toast("🌟 Rebirth успешен!");
        }
    };

    // ================= ИГРОВАЯ ЛОГИКА =================
    function gameLoop() {
        if (!scene) return;
        // Доход
        let income = 0;
        state.basePets.forEach(p => income += p.income);
        if (income > 0) { state.coins += income; updateUI(); saveData(); }

        // Боты (Кража у ботов)
        bots.forEach(bot => {
            bot.timer += 1;
            if (bot.timer > 10 && !bot.carrying) {
                // Бот идет воровать (телепорт к случайному яйцу)
                if (locEggs.length > 0) {
                    const target = locEggs[Math.floor(Math.random() * locEggs.length)];
                    scene.remove(target);
                    locEggs.splice(locEggs.indexOf(target), 1);
                    bot.carrying = target.userData.rarity;
                    bot.timer = 0;
                }
            } else if (bot.carrying && bot.timer > 5) {
                // Бот принес яйцо на базу
                const idx = state.basePets.length; // Боты добавляют себе, но мы просто сбрасываем
                bot.carrying = null;
                bot.timer = 0;
            }
        });
    }

    // ================= АНИМАЦИЯ =================
    const clock = new THREE.Clock();
    let time = 0;
    function animate() {
        requestAnimationFrame(animate);
        const dt = Math.min(clock.getDelta(), 0.1);
        time += dt;

        // Движение
        if (isJoystickActive) {
            const angle = Math.atan2(joyDy, joyDx) + camYaw;
            const speed = 8 + (state.speedLevel * 2);
            playerPos.x += Math.sin(angle) * speed * dt;
            playerPos.z += Math.cos(angle) * speed * dt;
            
            player.rotation.y = -angle;
            const t = time * 12;
            player.userData.armL.rotation.x = Math.sin(t) * 0.6;
            player.userData.armR.rotation.x = -Math.sin(t) * 0.6;
            player.userData.legL.rotation.x = -Math.sin(t) * 0.6;
            player.userData.legR.rotation.x = Math.sin(t) * 0.6;
        } else {
            player.userData.armL.rotation.x = 0; player.userData.armR.rotation.x = 0;
            player.userData.legL.rotation.x = 0; player.userData.legR.rotation.x = 0;
        }

        playerPos.x = Math.max(-35, Math.min(230, playerPos.x));
        playerPos.z = Math.max(-55, Math.min(55, playerPos.z));
        player.position.set(playerPos.x, 1, playerPos.z);

        // Анимация яиц
        locEggs.forEach(egg => {
            egg.position.y = egg.userData.baseY + Math.sin(time * 2 + egg.userData.phase) * 0.3;
            egg.rotation.y += dt;
        });

        // Погоня босса
        if (boss) {
            const dx = playerPos.x - boss.mesh.position.x;
            const dz = playerPos.z - boss.mesh.position.z;
            const d = Math.hypot(dx, dz);
            if (d > 1.5) {
                boss.mesh.position.x += (dx / d) * 6 * dt;
                boss.mesh.position.z += (dz / d) * 6 * dt;
            } else {
                // Поймал
                toast("Босс отобрал яйцо!");
                state.inventoryEggs.pop(); // Теряем последнее яйцо
                scene.remove(boss.mesh); boss = null; bossHpBar.classList.add('hidden');
                updateUI(); saveData();
            }
        }

        // Камера
        const targetCamX = playerPos.x + Math.sin(camYaw) * camDist * Math.cos(camPitch);
        const targetCamZ = playerPos.z + Math.cos(camYaw) * camDist * Math.cos(camPitch);
        camera.position.lerp(new THREE.Vector3(targetCamX, 2 + Math.sin(camPitch) * camDist, targetCamZ), 0.1);
        camera.lookAt(playerPos.x, 2, playerPos.z);

        renderer.render(scene, camera);
    }

    function updateUI() {
        coinText.innerText = Math.floor(state.coins);
        speedText.innerText = 8 + (state.speedLevel * 2);
        gemText.innerText = state.gems;
        if (state.inventoryEggs.length > 0) { badgeEgg.style.display = 'flex'; badgeEgg.innerText = state.inventoryEggs.length; }
        else { badgeEgg.style.display = 'none'; }
    }

    function toast(msg) {
        const t = document.getElementById('toast');
        t.innerText = msg; t.style.opacity = '1';
        setTimeout(() => t.style.opacity = '0', 2000);
    }

    // ================= ВВОД (Исправленный) =================
    const joyZone = document.getElementById('joy-zone');
    const joyStick = document.getElementById('joy-stick');
    joyZone.addEventListener('touchstart', (e) => { e.preventDefault(); isJoystickActive = true; updateJoy(e); }, { passive: false });
    joyZone.addEventListener('touchmove', (e) => { e.preventDefault(); updateJoy(e); }, { passive: false });
    joyZone.addEventListener('touchend', (e) => {
        e.preventDefault(); isJoystickActive = false; joyDx = 0; joyDy = 0;
        joyStick.style.transform = 'translate(-50%, -50%)';
    });

    function updateJoy(e) {
        const touch = e.touches[0];
        const rect = joyZone.getBoundingClientRect();
        let x = touch.clientX - rect.left - 65; let y = touch.clientY - rect.top - 65;
        const dist = Math.sqrt(x * x + y * y);
        if (dist > 45) { x = (x / dist) * 45; y = (y / dist) * 45; }
        joyDx = x / 45; joyDy = y / 45;
        joyStick.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
    }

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

    // Клик по яйцу (Кража на локации)
    const raycaster = new THREE.Raycaster(); const mouse = new THREE.Vector2();
    document.body.addEventListener('click', (e) => {
        if (modal.style.display === 'flex') return;
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(scene.children, true);
        for (let i = 0; i < intersects.length; i++) {
            let obj = intersects[i].object;
            while (obj && !obj.userData.isEgg && obj.parent) obj = obj.parent;
            if (obj && obj.userData.isEgg) {
                stealEgg(obj); break;
            }
        }
    });

    function stealEgg(eggObj) {
        if (boss) { toast("Сначала убейте/убегите от босса!"); return; }
        
        // Забираем яйцо
        scene.remove(eggObj);
        const idx = locEggs.indexOf(eggObj); if (idx > -1) locEggs.splice(idx, 1);
        state.inventoryEggs.push({ rarity: eggObj.userData.rarity });
        updateUI(); saveData();
        
        // Спавн Босса
        const r = RARITY[eggObj.userData.rarity];
        const bossGroup = new THREE.Group();
        const bossBody = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 4), new THREE.MeshStandardMaterial({ color: 0x222222 }));
        bossBody.position.y = 2; bossBody.castShadow = true; bossGroup.add(bossBody);
        
        bossGroup.position.set(LOC_DATA[eggObj.userData.locIndex].x, 0, 0);
        scene.add(bossGroup);
        
        boss = { mesh: bossGroup, hp: r.hp, maxHp: r.hp, name: r.name + " Босс" };
        bossHpBar.classList.remove('hidden');
        bossNameText.innerText = boss.name;
        bossHpFill.style.width = '100%';
        toast("КРАЖА! Босс бежит за вами!");
    }

    function createR6(isPlayer) {
        const g = new THREE.Group();
        const skinMat = new THREE.MeshStandardMaterial({ color: 0xffccaa });
        const shirtMat = new THREE.MeshStandardMaterial({ color: isPlayer ? 0xffaa00 : 0xff3333 });
        const pantsMat = new THREE.MeshStandardMaterial({ color: 0x333333 });
        const torso = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.5, 0.6), shirtMat); torso.position.y = 2; torso.castShadow = true; g.add(torso);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), skinMat); head.position.y = 3.1; head.castShadow = true; g.add(head);
        const armL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), shirtMat); armL.position.set(-0.8, 2, 0); armL.castShadow = true; g.add(armL);
        const armR = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), shirtMat); armR.position.set(0.8, 2, 0); armR.castShadow = true; g.add(armR);
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), pantsMat); legL.position.set(-0.3, 0.7, 0); legL.castShadow = true; g.add(legL);
        const legR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), pantsMat); legR.position.set(0.3, 0.7, 0); legR.castShadow = true; g.add(legR);
        g.userData = { armL, armR, legL, legR };
        return g;
    }

    function createTexture(type) {
        const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
        const ctx = canvas.getContext('2d');
        if (type === 'grass') {
            ctx.fillStyle = '#4a8a3a'; ctx.fillRect(0, 0, 128, 128);
            for(let i=0; i<200; i++) { ctx.fillStyle = Math.random() > 0.5 ? '#5a9a4a' : '#3a7a2a'; ctx.fillRect(Math.random()*128, Math.random()*128, 4, 4); }
        }
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(20, 20);
        return tex;
    }

    loadData();
};