window.onload = function() {
    if (typeof THREE === 'undefined') { alert("ОШИБКА: Three.js не загрузился!"); return; }

    try {
        var tg = window.Telegram ? window.Telegram.WebApp : null;
        if (tg) { tg.ready(); tg.expand(); }

        var state = { coins: 100, gems: 0, speedLevel: 1, maxSlots: 10, inventoryEggs: [], basePets: [], rebirths: 0 };
        try {
            var saved = localStorage.getItem('petTycoonSave');
            if (saved) state = JSON.parse(saved);
        } catch (e) {}

        function saveData() { try { localStorage.setItem('petTycoonSave', JSON.stringify(state)); } catch (e) {} }

        var RARITY = {
            common:    { name:'Обычный',    color:0xaaaaaa, income:1, time:10, speed:1.5, hp: 100 },
            rare:      { name:'Редкий',     color:0x4a9aff, income:3, time:20, speed:2.0, hp: 250 },
            epic:      { name:'Эпический',  color:0xb44aff, income:8, time:30, speed:2.5, hp: 500 },
            legendary: { name:'Легендарный',color:0xffaa00, income:20,time:60, speed:3.2, hp: 1000 },
            mythic:    { name:'Мифический', color:0xff4a4a, income:50,time:120,speed:4.0, hp: 2500 }
        };
        
        var LOC_DATA = [
            { x: 40,  rarity: 'common',    name: 'Лужайка',   floorColor: 0x4a8a3a },
            { x: 80,  rarity: 'rare',      name: 'Лес',       floorColor: 0x2e8b57 },
            { x: 120, rarity: 'epic',      name: 'Пещера',    floorColor: 0x555555 },
            { x: 160, rarity: 'legendary', name: 'Вулкан',    floorColor: 0x8b4513 },
            { x: 200, rarity: 'mythic',    name: 'Космос',    floorColor: 0x1a1a2e }
        ];
        
        var BASE_X = -20;
        var FINISH_X = 25;

        var scene, camera, renderer, player, batMesh;
        var playerPos = { x: -15, z: 0 };
        var camYaw = Math.PI, camPitch = 0.6, camDist = 14;
        var isJoystickActive = false, joyDx = 0, joyDy = 0;
        var myPetsMeshes = [];
        var locEggs = [];
        var boss = null;
        var isBatSwinging = false;
        var hasBat = false;
        var lastTime = Date.now(); 

        var coinText = document.getElementById('coin-text');
        var speedText = document.getElementById('speed-text');
        var gemText = document.getElementById('gem-text');
        var modal = document.getElementById('modal');
        var modalContent = document.getElementById('modal-content');
        var modalTitle = document.getElementById('modal-title');
        var bossHpBar = document.getElementById('boss-health-bar');
        var bossHpFill = document.getElementById('boss-hp-fill');
        var bossNameText = document.getElementById('boss-name');
        var badgeEgg = document.getElementById('badge-egg');

        // ================= ГРАФИЧЕСКАЯ ИНИЦИАЛИЗАЦИЯ =================
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x87ceeb);
        scene.fog = new THREE.Fog(0x87ceeb, 80, 300);

        camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 1000);
        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap; // Мягкие тени
        document.body.appendChild(renderer.domElement);

        // Улучшенное освещение
        scene.add(new THREE.AmbientLight(0xffffff, 0.5));
        var hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
        scene.add(hemiLight);
        var dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
        dirLight.position.set(50, 100, 20);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 2048; dirLight.shadow.mapSize.height = 2048;
        dirLight.shadow.camera.left = -100; dirLight.shadow.camera.right = 100;
        dirLight.shadow.camera.top = 100; dirLight.shadow.camera.bottom = -100;
        scene.add(dirLight);

        // ================= ГРАФИЧЕСКАЯ ПЕРЕРАБОТКА МИРА =================
        createWorld();
        restorePets();
        setupUI();
        updateUI();
        
        animate();
        setInterval(gameLoop, 1000);

        function createWorld() {
            // 1. Пол с текстурой травы
            var grassTex = createTexture('grass');
            var floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 120), new THREE.MeshStandardMaterial({ map: grassTex }));
            floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

            // 2. Дороги (каменные)
            var roadTex = createTexture('road');
            for(var i=0; i<5; i++) {
                var road = new THREE.Mesh(new THREE.PlaneGeometry(30, 10), new THREE.MeshStandardMaterial({ map: roadTex }));
                road.rotation.x = -Math.PI / 2; road.position.set(LOC_DATA[i].x, 0.02, 0);
                road.receiveShadow = true;
                scene.add(road);
            }

            // 3. Стены по периметру
            createWalls();

            // 4. Базы
            createBase(BASE_X, 0, true, "ВЫ");
            for(var i=1; i<=3; i++) createBase(BASE_X, i * 20 - 20, false, "БОТ " + i);

            // 5. Локации и яйца
            LOC_DATA.forEach(function(loc, index) {
                var group = new THREE.Group();
                group.position.set(loc.x, 0, 0);
                
                // Пол локации (цветной)
                var locFloor = new THREE.Mesh(new THREE.PlaneGeometry(25, 50), new THREE.MeshStandardMaterial({ color: loc.floorColor }));
                locFloor.rotation.x = -Math.PI / 2; locFloor.position.y = 0.05; locFloor.receiveShadow = true;
                group.add(locFloor);

                // Декорации вокруг локации
                for (var d = 0; d < 6; d++) {
                    var decoType = Math.random();
                    if (decoType < 0.5) {
                        // Дерево
                        var tree = createTree();
                        tree.position.set(loc.x + (Math.random()-0.5)*20, 0, (Math.random()-0.5)*40);
                        scene.add(tree);
                    } else {
                        // Камень
                        var rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 + Math.random()), new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.8 }));
                        rock.position.set(loc.x + (Math.random()-0.5)*20, 0.5, (Math.random()-0.5)*40);
                        rock.castShadow = true;
                        scene.add(rock);
                    }
                }

                // Яйца
                for (var i = 0; i < 4; i++) {
                    var eggGroup = new THREE.Group();
                    var egg = new THREE.Mesh(new THREE.SphereGeometry(1.2, 16, 16), new THREE.MeshStandardMaterial({ color: RARITY[loc.rarity].color, emissive: RARITY[loc.rarity].color, emissiveIntensity: 0.3 }));
                    egg.scale.set(1, 1.4, 1); egg.castShadow = true;
                    eggGroup.add(egg);
                    eggGroup.position.set((Math.random() - 0.5) * 15, 1.8, (Math.random() - 0.5) * 35);
                    eggGroup.userData = { isEgg: true, rarity: loc.rarity, locIndex: index, baseY: 1.8, phase: Math.random() * 10 };
                    group.add(eggGroup);
                    locEggs.push(eggGroup);
                }
                scene.add(group);
            });

            // Финиш
            var finishLine = new THREE.Mesh(new THREE.PlaneGeometry(2, 50), new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.5 }));
            finishLine.rotation.x = -Math.PI / 2; finishLine.position.set(FINISH_X, 0.1, 0); scene.add(finishLine);

            // Игрок
            player = createR6(true);
            player.position.set(playerPos.x, 1, playerPos.z);
            scene.add(player);

            batMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 2.5, 8), new THREE.MeshStandardMaterial({ color: 0xd2b48c }));
            batMesh.position.set(0, -0.8, 0); batMesh.rotation.x = Math.PI / 2; batMesh.visible = false;
            player.userData.armR.add(batMesh);

            // Деревья и кусты по всей карте
            for (var j = 0; j < 40; j++) {
                var tree = createTree();
                tree.position.set(Math.random() * 380 + 10, 0, Math.random() * 100 - 50);
                scene.add(tree);
            }
        }

        // ================= ФУНКЦИИ ДЕКОРАЦИЙ =================
        function createTree() {
            var tree = new THREE.Group();
            var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 2.5), new THREE.MeshStandardMaterial({ color: 0x5c4033 }));
            trunk.position.y = 1.25; trunk.castShadow = true;
            var leaves = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3, 8), new THREE.MeshStandardMaterial({ color: 0x2e8b57 }));
            leaves.position.y = 3.5; leaves.castShadow = true;
            tree.add(trunk, leaves);
            return tree;
        }

        function createWalls() {
            var wallMat = new THREE.MeshStandardMaterial({ color: 0x888888 });
            var wallGeo = new THREE.BoxGeometry(400, 15, 2);
            
            var backWall = new THREE.Mesh(wallGeo, wallMat);
            backWall.position.set(200, 7.5, -60); backWall.receiveShadow = true; scene.add(backWall);
            
            var frontWall = new THREE.Mesh(wallGeo, wallMat);
            frontWall.position.set(200, 7.5, 60); frontWall.receiveShadow = true; scene.add(frontWall);
            
            var endWall = new THREE.Mesh(new THREE.BoxGeometry(2, 15, 120), wallMat);
            endWall.position.set(400, 7.5, 0); endWall.receiveShadow = true; scene.add(endWall);

            // Угловые башни
            var towerMat = new THREE.MeshStandardMaterial({ color: 0x555555 });
            var towerGeo = new THREE.CylinderGeometry(4, 4, 20, 8);
            var positions = [[0,-60],[400,-60],[0,60],[400,60]];
            positions.forEach(function(p) {
                var tower = new THREE.Mesh(towerGeo, towerMat);
                tower.position.set(p[0], 10, p[1]);
                tower.castShadow = true; scene.add(tower);
                var top = new THREE.Mesh(new THREE.ConeGeometry(5, 5, 8), new THREE.MeshStandardMaterial({ color: 0x8b4513 }));
                top.position.set(p[0], 22, p[1]); scene.add(top);
            });
        }

        function createBase(x, z, isMine, labelText) {
            var g = new THREE.Group(); g.position.set(x, 0, z);
            var platform = new THREE.Mesh(new THREE.BoxGeometry(18, 1, 12), new THREE.MeshStandardMaterial({ color: isMine ? 0x3a7a3a : 0x555555 }));
            platform.position.y = 0.5; platform.receiveShadow = true; g.add(platform);
            var wall = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 1), new THREE.MeshStandardMaterial({ color: 0xaaaaaa }));
            wall.position.set(0, 4, -6); g.add(wall);
            // Флаги
            var flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4), new THREE.MeshStandardMaterial({ color: 0xffffff }));
            flagPole.position.set(8, 2, -6); g.add(flagPole);
            var flag = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshBasicMaterial({ color: isMine ? 0x4aff4a : 0xff4a4a, side: THREE.DoubleSide }));
            flag.position.set(7, 3.5, -6); g.add(flag);
            scene.add(g);
        }

        // ================= ТЕКСТУРЫ =================
        function createTexture(type) {
            var canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
            var ctx = canvas.getContext('2d');
            if (type === 'grass') {
                ctx.fillStyle = '#4a8a3a'; ctx.fillRect(0, 0, 128, 128);
                for(var i=0; i<200; i++) { ctx.fillStyle = Math.random() > 0.5 ? '#5a9a4a' : '#3a7a2a'; ctx.fillRect(Math.random()*128, Math.random()*128, 4, 4); }
            } else if (type === 'road') {
                ctx.fillStyle = '#666666'; ctx.fillRect(0, 0, 128, 128);
                ctx.fillStyle = '#555555'; for(var i=0; i<128; i+=32) ctx.fillRect(i, 0, 2, 128);
            }
            var tex = new THREE.CanvasTexture(canvas);
            tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(20, 20);
            return tex;
        }

        // ================= ПЕТЫ =================
        function restorePets() { state.basePets.forEach(function(petData) { spawnPetMesh(petData); }); }

        function spawnPetMesh(petData) {
            var r = RARITY[petData.rarity];
            var mesh = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), new THREE.MeshStandardMaterial({ color: r.color, emissive: r.color, emissiveIntensity: 0.2 }));
            mesh.position.set(BASE_X + petData.x, 1.5, petData.z);
            mesh.castShadow = true;
            
            var canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 128;
            var ctx = canvas.getContext('2d');
            var tex = new THREE.CanvasTexture(canvas);
            var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
            sprite.scale.set(5, 2.5, 1); sprite.position.set(0, 2, 0);
            mesh.add(sprite);
            
            updatePetLabel(ctx, tex, petData);
            scene.add(mesh);
            myPetsMeshes.push({ mesh: mesh, data: petData, ctx: ctx, tex: tex });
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

        // ================= UI И ЛОГИКА (без изменений) =================
        function setupUI() {
            document.getElementById('btn-shop').onclick = function() {
                modalTitle.innerText = "🛒 Магазин";
                var html = '';
                var speedCost = state.speedLevel * 150;
                html += '<div class="shop-item"><div class="shop-item-info"><h3>Ускорение (Ур. '+state.speedLevel+')</h3><p>+2 к скорости</p></div><button class="buy-btn" onclick="window.buySpeed()" '+(state.coins < speedCost ? 'disabled' : '')+'>'+speedCost+' 💰</button></div>';
                var slotCost = state.maxSlots * 500;
                html += '<div class="shop-item"><div class="shop-item-info"><h3>Слоты ('+state.basePets.length+'/'+state.maxSlots+')</h3><p>+1 место</p></div><button class="buy-btn" onclick="window.buySlot()" '+(state.coins < slotCost ? 'disabled' : '')+'>'+slotCost+' 💰</button></div>';
                modalContent.innerHTML = html;
                modal.style.display = 'flex';
            };

            document.getElementById('btn-inv').onclick = function() {
                modalTitle.innerText = "🎒 Инвентарь";
                var html = '<h3 style="color:#fff; margin-bottom:10px;">Яйца ('+state.inventoryEggs.length+'):</h3>';
                if (state.inventoryEggs.length === 0) html += '<p style="color:#aaa;">Пусто</p>';
                state.inventoryEggs.forEach(function(egg, i) {
                    html += '<div class="shop-item"><div class="shop-item-info"><h3>Яйцо ('+RARITY[egg.rarity].name+')</h3><p>Доход: '+RARITY[egg.rarity].income+'$/с</p></div><button class="buy-btn" style="background:#4aff4a;color:#000;" onclick="window.placeEggFromInv('+i+')">Поставить</button></div>';
                });
                modalContent.innerHTML = html;
                modal.style.display = 'flex';
            };

            document.getElementById('btn-rebirth').onclick = function() {
                modalTitle.innerText = "💎 Rebirth";
                modalContent.innerHTML = '<p style="color:#fff; text-align:center;">Стоимость: 10,000 💰<br>Награда: +1 💎</p><button class="buy-btn" style="width:100%; margin-top:20px;" '+(state.coins < 10000 ? 'disabled' : '')+' onclick="window.doRebirth()">Переродиться</button>';
                modal.style.display = 'flex';
            };

            document.getElementById('modal-close').onclick = function() { modal.style.display = 'none'; };

            var slotBat = document.getElementById('slot-bat');
            slotBat.onclick = function() {
                hasBat = !hasBat;
                batMesh.visible = hasBat;
                slotBat.classList.toggle('active');
                document.getElementById('action-btn').style.display = hasBat ? 'flex' : 'none';
            };

            document.getElementById('action-btn').onclick = function() {
                if (isBatSwinging) return;
                isBatSwinging = true;
                player.userData.armR.rotation.x = -Math.PI / 2;
                setTimeout(function() { player.userData.armR.rotation.x = 0; isBatSwinging = false; }, 300);
                if (boss) {
                    var dist = Math.hypot(boss.mesh.position.x - playerPos.x, boss.mesh.position.z - playerPos.z);
                    if (dist < 6) {
                        boss.hp -= 20 * state.speedLevel;
                        if (boss.hp <= 0) {
                            toast("💀 Босс повержен!");
                            scene.remove(boss.mesh); boss = null; bossHpBar.classList.add('hidden');
                            state.coins += 500; state.gems += 1; updateUI(); saveData();
                        } else {
                            bossHpFill.style.width = (boss.hp / boss.maxHp * 100) + '%';
                        }
                    }
                }
            };
        }

        window.buySpeed = function() {
            var cost = state.speedLevel * 150;
            if (state.coins >= cost) { state.coins -= cost; state.speedLevel++; saveData(); updateUI(); setupUI(); toast("Скорость прокачана!"); }
        };
        window.buySlot = function() {
            var cost = state.maxSlots * 500;
            if (state.coins >= cost) { state.coins -= cost; state.maxSlots++; saveData(); updateUI(); setupUI(); toast("Куплен слот!"); }
        };
        window.placeEggFromInv = function(index) {
            if (state.basePets.length >= state.maxSlots) { toast("Нет мест!"); return; }
            var egg = state.inventoryEggs[index];
            var idx = state.basePets.length;
            var xPos = -6 + (idx % 5) * 3;
            var zPos = -3 + Math.floor(idx / 5) * 3;
            var petData = { id: Date.now(), rarity: egg.rarity, name: "Питомец", income: RARITY[egg.rarity].income, x: xPos, z: zPos };
            state.basePets.push(petData); state.inventoryEggs.splice(index, 1);
            spawnPetMesh(petData); saveData(); modal.style.display = 'none'; toast("Установлен!");
        };
        window.doRebirth = function() {
            if (state.coins >= 10000) {
                state.coins = 100; state.basePets = []; state.inventoryEggs = []; state.rebirths++; state.gems++;
                myPetsMeshes.forEach(function(p) { scene.remove(p.mesh); }); myPetsMeshes = [];
                saveData(); modal.style.display = 'none'; updateUI(); setupUI(); toast("🌟 Rebirth успешен!");
            }
        };

        function gameLoop() {
            var income = 0; state.basePets.forEach(function(p) { income += p.income; });
            if (income > 0) { state.coins += income; updateUI(); saveData(); }
        }

        // ================= АНИМАЦИЯ =================
        function animate() {
            requestAnimationFrame(animate);
            var now = Date.now();
            var dt = (now - lastTime) / 1000; 
            lastTime = now;
            if (dt > 0.1) dt = 0.1;

            if (isJoystickActive) {
                var angle = Math.atan2(joyDy, joyDx) + camYaw;
                var speed = 8 + (state.speedLevel * 2);
                playerPos.x += Math.sin(angle) * speed * dt;
                playerPos.z += Math.cos(angle) * speed * dt;
                player.rotation.y = -angle;
                var t = now / 100; 
                player.userData.armL.rotation.x = Math.sin(t) * 0.6;
                player.userData.armR.rotation.x = -Math.sin(t) * 0.6;
                player.userData.legL.rotation.x = -Math.sin(t) * 0.6;
                player.userData.legR.rotation.x = Math.sin(t) * 0.6;
            } else {
                player.userData.armL.rotation.x = 0; player.userData.armR.rotation.x = 0;
                player.userData.legL.rotation.x = 0; player.userData.legR.rotation.x = 0;
            }

            playerPos.x = Math.max(-35, Math.min(380, playerPos.x));
            playerPos.z = Math.max(-55, Math.min(55, playerPos.z));
            player.position.set(playerPos.x, 1, playerPos.z);

            locEggs.forEach(function(egg) {
                egg.position.y = egg.userData.baseY + Math.sin(now / 500 + egg.userData.phase) * 0.3;
                egg.rotation.y += dt;
            });

            if (boss) {
                var dx = playerPos.x - boss.mesh.position.x;
                var dz = playerPos.z - boss.mesh.position.z;
                var d = Math.hypot(dx, dz);
                if (d > 1.5) {
                    boss.mesh.position.x += (dx / d) * 6 * dt;
                    boss.mesh.position.z += (dz / d) * 6 * dt;
                } else {
                    toast("Босс отобрал яйцо!");
                    state.inventoryEggs.pop(); scene.remove(boss.mesh); boss = null; bossHpBar.classList.add('hidden');
                    updateUI(); saveData();
                }
            }

            var targetCamX = playerPos.x + Math.sin(camYaw) * camDist * Math.cos(camPitch);
            var targetCamZ = playerPos.z + Math.cos(camYaw) * camDist * Math.cos(camPitch);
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
            var t = document.getElementById('toast');
            t.innerText = msg; t.style.opacity = '1';
            setTimeout(function() { t.style.opacity = '0'; }, 2000);
        }

        // ================= ВВОД =================
        var joyZone = document.getElementById('joy-zone');
        var joyStick = document.getElementById('joy-stick');
        joyZone.addEventListener('touchstart', function(e) { e.preventDefault(); isJoystickActive = true; updateJoy(e); }, { passive: false });
        joyZone.addEventListener('touchmove', function(e) { e.preventDefault(); updateJoy(e); }, { passive: false });
        joyZone.addEventListener('touchend', function(e) {
            e.preventDefault(); isJoystickActive = false; joyDx = 0; joyDy = 0;
            joyStick.style.transform = 'translate(-50%, -50%)';
        });

        function updateJoy(e) {
            var touch = e.touches[0];
            var rect = joyZone.getBoundingClientRect();
            var x = touch.clientX - rect.left - 65; var y = touch.clientY - rect.top - 65;
            var dist = Math.sqrt(x * x + y * y);
            if (dist > 45) { x = (x / dist) * 45; y = (y / dist) * 45; }
            joyDx = x / 45; joyDy = y / 45;
            joyStick.style.transform = 'translate(calc(-50% + ' + x + 'px), calc(-50% + ' + y + 'px))';
        }

        var camTouch = { active: false, lx: 0, ly: 0 };
        document.body.addEventListener('touchstart', function(e) {
            if (e.target.id !== 'joy-zone' && e.target.id !== 'joy-stick' && e.target.id !== 'modal') {
                camTouch.active = true; camTouch.lx = e.touches[0].clientX; camTouch.ly = e.touches[0].clientY;
            }
        }, { passive: false });
        document.body.addEventListener('touchmove', function(e) {
            if (camTouch.active) {
                var dx = e.touches[0].clientX - camTouch.lx;
                var dy = e.touches[0].clientY - camTouch.ly;
                camYaw -= dx * 0.008;
                camPitch = Math.max(0.1, Math.min(1.4, camPitch - dy * 0.008));
                camTouch.lx = e.touches[0].clientX; camTouch.ly = e.touches[0].clientY;
            }
        }, { passive: false });
        document.body.addEventListener('touchend', function() { camTouch.active = false; });

        var raycaster = new THREE.Raycaster(); var mouse = new THREE.Vector2();
        document.body.addEventListener('click', function(e) {
            if (modal.style.display === 'flex') return;
            mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
            mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
            raycaster.setFromCamera(mouse, camera);
            var intersects = raycaster.intersectObjects(scene.children, true);
            for (var i = 0; i < intersects.length; i++) {
                var obj = intersects[i].object;
                while (obj && !obj.userData.isEgg && obj.parent) obj = obj.parent;
                if (obj && obj.userData.isEgg) { stealEgg(obj); break; }
            }
        });

        function stealEgg(eggObj) {
            if (boss) { toast("Сначала спасайтесь от босса!"); return; }
            scene.remove(eggObj);
            var idx = locEggs.indexOf(eggObj); if (idx > -1) locEggs.splice(idx, 1);
            state.inventoryEggs.push({ rarity: eggObj.userData.rarity });
            updateUI(); saveData();
            
            var r = RARITY[eggObj.userData.rarity];
            var bossGroup = new THREE.Group();
            var bossBody = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 4), new THREE.MeshStandardMaterial({ color: 0x222222 }));
            bossBody.position.y = 2; bossGroup.add(bossBody);
            // Глаза босса
            var eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
            eyeL.position.set(-0.8, 3, 2); bossGroup.add(eyeL);
            var eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
            eyeR.position.set(0.8, 3, 2); bossGroup.add(eyeR);

            bossGroup.position.set(LOC_DATA[eggObj.userData.locIndex].x, 0, 0);
            scene.add(bossGroup);
            
            boss = { mesh: bossGroup, hp: r.hp, maxHp: r.hp, name: r.name + " Босс" };
            bossHpBar.classList.remove('hidden');
            bossNameText.innerText = boss.name;
            bossHpFill.style.width = '100%';
            toast("КРАЖА! Босс бежит за вами!");
        }

        function createR6(isPlayer) {
            var g = new THREE.Group();
            var skinMat = new THREE.MeshStandardMaterial({ color: 0xffccaa });
            var shirtMat = new THREE.MeshStandardMaterial({ color: isPlayer ? 0xffaa00 : 0xff3333 });
            var pantsMat = new THREE.MeshStandardMaterial({ color: 0x333333 });
            var torso = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.5, 0.6), shirtMat); torso.position.y = 2; g.add(torso);
            var head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), skinMat); head.position.y = 3.1; g.add(head);
            var armL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), shirtMat); armL.position.set(-0.8, 2, 0); g.add(armL);
            var armR = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), shirtMat); armR.position.set(0.8, 2, 0); g.add(armR);
            var legL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), pantsMat); legL.position.set(-0.3, 0.7, 0); g.add(legL);
            var legR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), pantsMat); legR.position.set(0.3, 0.7, 0); g.add(legR);
            g.userData = { armL: armL, armR: armR, legL: legL, legR: legR };
            return g;
        }

        window.addEventListener('resize', function() {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        });

    } catch (globalError) {
        console.error(globalError);
        alert("Критическая ошибка: " + globalError.message);
    }
};