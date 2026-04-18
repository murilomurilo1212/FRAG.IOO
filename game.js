// ═══════════════════════════════════════════════
//  FRAG.IO — Client Game Engine
// ═══════════════════════════════════════════════

const canvas = document.getElementById('gameCanvas');
const minimapCanvas = document.getElementById('minimapCanvas');
const mmCtx = minimapCanvas.getContext('2d');

// ─── Scene Setup ───
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = false;
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0a0c0f, 20, 60);
scene.background = new THREE.Color(0x0a0c0f);

const camera = new THREE.PerspectiveCamera(80, window.innerWidth / window.innerHeight, 0.05, 80);
camera.position.set(0, 1.7, 0);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

// ─── Lighting ───
const ambientLight = new THREE.AmbientLight(0x334455, 0.9);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0x7799cc, 0.7);
sunLight.position.set(10, 20, 10);
scene.add(sunLight);

// Some point lights for atmosphere
[[-12, -12], [12, -12], [-12, 12], [12, 12], [0, 0]].forEach(([x, z]) => {
  const pl = new THREE.PointLight(0x4fc3f7, 0.4, 18);
  pl.position.set(x, 3, z);
  scene.add(pl);
});

// ─── Texture Generator (procedural, no external files) ───
function makeTexture(fn, size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  fn(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Concrete floor
const floorTex = makeTexture((ctx, s) => {
  ctx.fillStyle = '#1a1e24';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 300; i++) {
    const x = Math.random() * s, y = Math.random() * s;
    const r = Math.random() * 2 + 0.5;
    const v = Math.floor(Math.random() * 30 + 15);
    ctx.fillStyle = `rgb(${v},${v+4},${v+8})`;
    ctx.fillRect(x, y, r, r);
  }
  // grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 0.5;
  for (let i = 0; i < s; i += 16) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
  }
}, 128);
floorTex.repeat.set(20, 20);

// Concrete wall
const wallTex = makeTexture((ctx, s) => {
  ctx.fillStyle = '#23282f';
  ctx.fillRect(0, 0, s, s);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = col * 32, y = row * 32;
      const v = Math.floor(Math.random() * 15 + 28);
      ctx.fillStyle = `rgb(${v},${v+2},${v+4})`;
      ctx.fillRect(x + 1, y + 1, 30, 30);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 1, y + 1, 30, 30);
      // noise
      for (let n = 0; n < 20; n++) {
        const nx = x + Math.random() * 32, ny = y + Math.random() * 32;
        const nv = Math.floor(Math.random() * 20 + 20);
        ctx.fillStyle = `rgba(${nv},${nv},${nv},0.4)`;
        ctx.fillRect(nx, ny, 2, 2);
      }
    }
  }
}, 128);
wallTex.repeat.set(4, 1.5);

// Metal/cover box
const boxTex = makeTexture((ctx, s) => {
  ctx.fillStyle = '#1c3040';
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#203545';
  for (let i = 0; i < s; i += 8) {
    ctx.fillRect(0, i, s, 4);
  }
  ctx.strokeStyle = 'rgba(79,195,247,0.15)';
  ctx.lineWidth = 1;
  ctx.strokeRect(2, 2, s-4, s-4);
  ctx.fillStyle = 'rgba(79,195,247,0.06)';
  ctx.fillRect(0, 0, s, 6);
  ctx.fillRect(0, s-6, s, 6);
}, 64);
boxTex.repeat.set(2, 1);

// Ceiling
const ceilTex = makeTexture((ctx, s) => {
  ctx.fillStyle = '#141820';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 100; i++) {
    const x = Math.random() * s, y = Math.random() * s;
    const v = Math.floor(Math.random() * 10 + 18);
    ctx.fillStyle = `rgb(${v},${v},${v+5})`;
    ctx.fillRect(x, y, 3, 3);
  }
}, 64);
ceilTex.repeat.set(15, 15);

// ─── Materials ───
const matFloor  = new THREE.MeshLambertMaterial({ map: floorTex });
const matWall   = new THREE.MeshLambertMaterial({ map: wallTex });
const matBox    = new THREE.MeshLambertMaterial({ map: boxTex });
const matCeiling= new THREE.MeshLambertMaterial({ map: ceilTex });

// ─── Build Map ───
let serverWalls = [];
let MAP_SIZE = 40;

function buildMap(walls, mapSize) {
  MAP_SIZE = mapSize;
  serverWalls = walls;

  // Floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(mapSize, mapSize),
    matFloor
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // Ceiling
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(mapSize, mapSize),
    matCeiling
  );
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 3.5;
  scene.add(ceil);

  // Walls & obstacles
  for (const w of walls) {
    const geo = new THREE.BoxGeometry(w.w, 3.5, w.h);
    const mat = w.type === 'box' ? matBox : matWall;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(w.x, 1.75, w.z);
    scene.add(mesh);
  }
}

// ─── Player Meshes ───
const playerMeshes = {};

function playerColor(team) {
  return team === 'CT' ? 0x4fc3f7 : 0xff7043;
}

function createPlayerMesh(id, team) {
  const group = new THREE.Group();

  // Body
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 1.1, 0.35),
    new THREE.MeshLambertMaterial({ color: playerColor(team) })
  );
  body.position.y = 0.55;
  group.add(body);

  // Head
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.42, 0.42),
    new THREE.MeshLambertMaterial({ color: 0xffd580 })
  );
  head.position.y = 1.36;
  group.add(head);

  // Legs
  [-0.16, 0.16].forEach((ox) => {
    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.6, 0.28),
      new THREE.MeshLambertMaterial({ color: 0x263238 })
    );
    leg.position.set(ox, 0, 0);
    leg.position.y = -0.0;
    group.add(leg);
  });

  // Gun
  const gun = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.1, 0.55),
    new THREE.MeshLambertMaterial({ color: 0x212121 })
  );
  gun.position.set(0.38, 0.9, -0.2);
  group.add(gun);

  // Name tag (sprite)
  const tagCanvas = document.createElement('canvas');
  tagCanvas.width = 256; tagCanvas.height = 64;
  const tc = tagCanvas.getContext('2d');
  tc.fillStyle = team === 'CT' ? '#4fc3f7' : '#ff7043';
  tc.font = 'bold 28px monospace';
  tc.textAlign = 'center';
  tc.fillText(id.substring(0, 12), 128, 44);
  const tagTex = new THREE.CanvasTexture(tagCanvas);
  const tagMat = new THREE.SpriteMaterial({ map: tagTex, transparent: true });
  const tag = new THREE.Sprite(tagMat);
  tag.scale.set(1.2, 0.3, 1);
  tag.position.y = 2.1;
  group.add(tag);

  scene.add(group);
  playerMeshes[id] = group;
  return group;
}

function removePlayerMesh(id) {
  if (playerMeshes[id]) {
    scene.remove(playerMeshes[id]);
    delete playerMeshes[id];
  }
}

// ─── Weapon View Model ───
const weaponGroup = new THREE.Group();
const weaponBody = new THREE.Mesh(
  new THREE.BoxGeometry(0.06, 0.08, 0.45),
  new THREE.MeshLambertMaterial({ color: 0x111111 })
);
const weaponBarrel = new THREE.Mesh(
  new THREE.BoxGeometry(0.04, 0.04, 0.3),
  new THREE.MeshLambertMaterial({ color: 0x1a1a1a })
);
weaponBarrel.position.z = -0.35;
weaponBarrel.position.y = 0.01;
const weaponStock = new THREE.Mesh(
  new THREE.BoxGeometry(0.06, 0.1, 0.15),
  new THREE.MeshLambertMaterial({ color: 0x3e2723 })
);
weaponStock.position.z = 0.3;
weaponGroup.add(weaponBody, weaponBarrel, weaponStock);
weaponGroup.position.set(0.2, -0.18, -0.38);
camera.add(weaponGroup);
scene.add(camera);

// ─── Bullet Visuals ───
const bulletMeshes = {};

function createBulletMesh(id, x, z) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 4, 4),
    new THREE.MeshBasicMaterial({ color: 0xffee00 })
  );
  mesh.position.set(x, 1.5, z);
  scene.add(mesh);
  bulletMeshes[id] = mesh;
}

function removeBulletMesh(id) {
  if (bulletMeshes[id]) {
    scene.remove(bulletMeshes[id]);
    delete bulletMeshes[id];
  }
}

// ─── Muzzle Flash ───
const muzzleLight = new THREE.PointLight(0xffcc44, 0, 3);
scene.add(muzzleLight);
let muzzleTimer = 0;

function triggerMuzzleFlash() {
  muzzleLight.intensity = 2.5;
  muzzleLight.position.copy(camera.position);
  muzzleTimer = 80;
}

// ─── Particle System (impact sparks) ───
const particlePool = [];
for (let i = 0; i < 40; i++) {
  const p = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 3, 3),
    new THREE.MeshBasicMaterial({ color: 0xff9900 })
  );
  p.visible = false;
  p.userData = { vx: 0, vy: 0, vz: 0, life: 0 };
  scene.add(p);
  particlePool.push(p);
}
let particleIdx = 0;

function spawnParticles(x, y, z) {
  for (let i = 0; i < 6; i++) {
    const p = particlePool[particleIdx % particlePool.length];
    particleIdx++;
    p.position.set(x, y, z);
    p.userData.vx = (Math.random() - 0.5) * 0.15;
    p.userData.vy = Math.random() * 0.1;
    p.userData.vz = (Math.random() - 0.5) * 0.15;
    p.userData.life = 300;
    p.visible = true;
  }
}

// ─── Sky Box / Background gradient ───
const skyGeo = new THREE.BoxGeometry(70, 70, 70);
const skyMat = new THREE.MeshBasicMaterial({
  color: 0x07090d, side: THREE.BackSide
});
const skyBox = new THREE.Mesh(skyGeo, skyMat);
scene.add(skyBox);

// ═══════════════════════════════════════════════
//  GAME STATE
// ═══════════════════════════════════════════════
const socket = io();

let myId = null;
let myTeam = 'CT';
let myName = 'Player';
let roomId = 'lobby';
let isDead = false;
let myHP = 100;

// Input
const keys = {};
const mouse = { dx: 0, dy: 0, buttons: 0 };
let yaw = 0, pitch = 0;
let isLocked = false;

// Weapon
let ammo = 30, ammoReserve = 90;
let isReloading = false;
let reloadTimer = 0;
let shootCooldown = 0;
let recoilY = 0;
let weaponBob = 0;

// Remote players cache
const remotePlayers = {};

// ─── Pointer Lock ───
canvas.addEventListener('click', () => {
  if (!myId) return;
  canvas.requestPointerLock();
});
document.addEventListener('pointerlockchange', () => {
  isLocked = document.pointerLockElement === canvas;
  document.getElementById('lockMsg').classList.toggle('hidden', isLocked);
});
document.addEventListener('mousemove', (e) => {
  if (!isLocked) return;
  mouse.dx += e.movementX;
  mouse.dy += e.movementY;
});
document.addEventListener('mousedown', (e) => {
  if (e.button === 0) mouse.buttons |= 1;
});
document.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouse.buttons &= ~1;
});
document.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyR' && !isReloading && ammo < 30 && ammoReserve > 0) startReload();
});
document.addEventListener('keyup', (e) => { keys[e.code] = false; });

// ─── Lobby ───
let selectedTeam = 'CT';

window.selectTeam = (t) => {
  selectedTeam = t;
  document.getElementById('ctBtn').classList.toggle('active', t === 'CT');
  document.getElementById('tBtn').classList.toggle('active', t === 'T');
};

window.joinGame = () => {
  const name = document.getElementById('nameInput').value.trim() || 'Player';
  const room = document.getElementById('roomInput').value.trim() || 'lobby';
  myName = name; myTeam = selectedTeam; roomId = room;
  socket.emit('join', { roomId: room, name, team: selectedTeam });
};

// ─── Socket Events ───
socket.on('joined', (data) => {
  myId = data.id;
  camera.position.set(data.x, 1.7, data.z);
  buildMap(data.walls, data.mapSize);

  // Load existing players
  for (const [id, p] of Object.entries(data.players)) {
    if (id !== myId) {
      remotePlayers[id] = p;
      createPlayerMesh(id, p.team);
    }
  }

  updateScoreboard(data.scores, data.players);
  document.getElementById('lobby').classList.add('hidden');
  document.getElementById('lockMsg').classList.remove('hidden');
});

socket.on('playerJoined', ({ id, name, team, x, z }) => {
  if (id === myId) return;
  remotePlayers[id] = { name, team, x, z, yaw: 0, hp: 100, dead: false };
  createPlayerMesh(id, team);
  addKillFeed(`${name} <span style="color:#546e7a">joined</span>`, '');
});

socket.on('playerLeft', ({ id }) => {
  removePlayerMesh(id);
  delete remotePlayers[id];
});

socket.on('state', (state) => {
  // Update remote players
  for (const [id, p] of Object.entries(state.players)) {
    if (id === myId) continue;
    if (!remotePlayers[id]) {
      remotePlayers[id] = p;
      createPlayerMesh(id, p.team);
    } else {
      Object.assign(remotePlayers[id], p);
    }
    if (playerMeshes[id]) {
      playerMeshes[id].position.set(p.x, 0, p.z);
      playerMeshes[id].rotation.y = p.yaw;
      playerMeshes[id].visible = !p.dead;
    }
  }

  // Sync bullets
  const serverBulletIds = new Set(state.bullets.map(b => b.id));
  for (const bid in bulletMeshes) {
    if (!serverBulletIds.has(parseInt(bid))) removeBulletMesh(bid);
  }
  for (const b of state.bullets) {
    if (bulletMeshes[b.id]) {
      bulletMeshes[b.id].position.set(b.x, 1.5, b.z);
    } else {
      createBulletMesh(b.id, b.x, b.z);
    }
  }
});

socket.on('playerHit', ({ id, hp, killerId }) => {
  if (id === myId) {
    myHP = hp;
    updateHPBar();
    flashHit();
  }
  if (remotePlayers[id]) remotePlayers[id].hp = hp;
});

socket.on('playerDied', ({ id, killerId, scores }) => {
  const victim = id === myId ? myName : (remotePlayers[id]?.name || id.slice(0, 6));
  const killer = killerId === myId ? myName : (remotePlayers[killerId]?.name || killerId.slice(0, 6));
  const vTeam = id === myId ? myTeam : (remotePlayers[id]?.team || 'CT');
  const kTeam = killerId === myId ? myTeam : (remotePlayers[killerId]?.team || 'CT');
  addKillFeed(
    `<span class="k${kTeam.toLowerCase()}">${killer}</span> ☠ <span class="k${vTeam.toLowerCase()}">${victim}</span>`,
    ''
  );

  if (id === myId) {
    isDead = true;
    myHP = 0;
    updateHPBar();
    document.getElementById('deathOverlay').classList.add('visible');
  }

  const allPlayers = { ...remotePlayers };
  if (myId) allPlayers[myId] = { name: myName, team: myTeam };
  updateScoreboard(scores, allPlayers);
});

socket.on('playerRespawned', ({ id, x, z, hp }) => {
  if (id === myId) {
    isDead = false;
    myHP = hp;
    camera.position.set(x, 1.7, z);
    updateHPBar();
    document.getElementById('deathOverlay').classList.remove('visible');
  }
  if (remotePlayers[id]) {
    remotePlayers[id].x = x;
    remotePlayers[id].z = z;
    remotePlayers[id].hp = hp;
    remotePlayers[id].dead = false;
  }
});

// ─── Shoot ───
function shoot() {
  if (!myId || isDead || isReloading) return;
  if (ammo <= 0) { startReload(); return; }
  ammo--;
  updateAmmoDisplay();
  shootCooldown = 120;
  recoilY -= 0.025;
  triggerMuzzleFlash();
  document.getElementById('crosshair').classList.add('spread');
  setTimeout(() => document.getElementById('crosshair').classList.remove('spread'), 120);

  const dir = new THREE.Vector3(0, 0, -1);
  dir.applyQuaternion(camera.quaternion);
  socket.emit('shoot', {
    dx: dir.x, dz: dir.z,
    fromX: camera.position.x,
    fromZ: camera.position.z
  });
}

function startReload() {
  if (isReloading || ammoReserve <= 0 || ammo >= 30) return;
  isReloading = true;
  reloadTimer = 2200;
  document.getElementById('ammoCurrent').textContent = 'R...';
}

// ─── HUD Updates ───
function updateHPBar() {
  const pct = Math.max(0, myHP) / 100;
  const fill = document.getElementById('hpFill');
  const num = document.getElementById('hpNum');
  fill.style.width = (pct * 100) + '%';
  fill.style.background = pct > 0.4 ? 'var(--hp-full)' : 'var(--hp-low)';
  num.textContent = Math.max(0, myHP);
}

function updateAmmoDisplay() {
  document.getElementById('ammoCurrent').textContent = ammo;
  document.getElementById('ammoReserve').textContent = '/ ' + ammoReserve;
}

function flashHit() {
  const el = document.getElementById('hitFlash');
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 120);
}

function addKillFeed(msg) {
  const kf = document.getElementById('killfeed');
  const entry = document.createElement('div');
  entry.className = 'kf-entry';
  entry.innerHTML = msg;
  kf.appendChild(entry);
  setTimeout(() => entry.remove(), 5000);
  while (kf.children.length > 5) kf.removeChild(kf.firstChild);
}

function updateScoreboard(scores, players) {
  const list = document.getElementById('scoreList');
  list.innerHTML = '';
  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  for (const [id, kills] of sorted) {
    const p = players?.[id];
    const name = p?.name || id.slice(0, 8);
    const team = p?.team || 'CT';
    const row = document.createElement('div');
    row.className = 'score-row' + (id === myId ? ' me' : '');
    row.innerHTML = `<span class="sname" style="color:${team==='CT'?'var(--ct)':'var(--t)'}">${name}</span><span class="sk">${kills}</span>`;
    list.appendChild(row);
  }
}

// ─── Minimap ───
function drawMinimap() {
  const s = 120;
  const scale = s / MAP_SIZE;
  mmCtx.clearRect(0, 0, s, s);
  mmCtx.fillStyle = 'rgba(0,0,0,0.6)';
  mmCtx.fillRect(0, 0, s, s);

  // walls
  mmCtx.fillStyle = '#2a3540';
  for (const w of serverWalls) {
    const wx = (w.x + MAP_SIZE / 2) * scale - (w.w * scale) / 2;
    const wz = (w.z + MAP_SIZE / 2) * scale - (w.h * scale) / 2;
    mmCtx.fillRect(wx, wz, w.w * scale, w.h * scale);
  }

  // remote players
  for (const [id, p] of Object.entries(remotePlayers)) {
    if (p.dead) continue;
    const px = (p.x + MAP_SIZE / 2) * scale;
    const pz = (p.z + MAP_SIZE / 2) * scale;
    mmCtx.beginPath();
    mmCtx.arc(px, pz, 3, 0, Math.PI * 2);
    mmCtx.fillStyle = p.team === 'CT' ? '#4fc3f7' : '#ff7043';
    mmCtx.fill();
  }

  // me
  if (myId && camera.position) {
    const mx = (camera.position.x + MAP_SIZE / 2) * scale;
    const mz = (camera.position.z + MAP_SIZE / 2) * scale;
    mmCtx.beginPath();
    mmCtx.arc(mx, mz, 4, 0, Math.PI * 2);
    mmCtx.fillStyle = '#ffffff';
    mmCtx.fill();
    // direction
    mmCtx.beginPath();
    mmCtx.moveTo(mx, mz);
    mmCtx.lineTo(
      mx + Math.sin(yaw) * -8,
      mz + Math.cos(yaw) * -8
    );
    mmCtx.strokeStyle = '#ffffff';
    mmCtx.lineWidth = 1.5;
    mmCtx.stroke();
  }
}

// ─── Collision (client-side) ───
function checkCollision(nx, nz) {
  const r = 0.4;
  for (const w of serverWalls) {
    if (
      Math.abs(nx - w.x) < (r * 2 + w.w) / 2 &&
      Math.abs(nz - w.z) < (r * 2 + w.h) / 2
    ) return true;
  }
  return false;
}

// ─── Main Loop ───
let lastSend = 0;
let lastTime = performance.now();

function gameLoop(now) {
  requestAnimationFrame(gameLoop);
  const dt = Math.min(now - lastTime, 50);
  lastTime = now;

  if (!myId) { renderer.render(scene, camera); return; }

  // ── Mouse look ──
  if (isLocked) {
    yaw   -= mouse.dx * 0.0022;
    pitch -= mouse.dy * 0.0022;
    pitch  = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, pitch));
    mouse.dx = 0; mouse.dy = 0;
  }

  // ── Shoot ──
  if (shootCooldown > 0) shootCooldown -= dt;
  if ((mouse.buttons & 1) && shootCooldown <= 0 && !isDead && isLocked) shoot();

  // ── Reload timer ──
  if (isReloading) {
    reloadTimer -= dt;
    if (reloadTimer <= 0) {
      isReloading = false;
      const need = 30 - ammo;
      const take = Math.min(need, ammoReserve);
      ammo += take;
      ammoReserve -= take;
      updateAmmoDisplay();
    }
  }

  // ── Movement ──
  if (!isDead) {
    const speed = 0.12 * dt / 16;
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

    let mx = 0, mz = 0;
    if (keys['KeyW'] || keys['ArrowUp'])    { mx += fwd.x * speed; mz += fwd.z * speed; }
    if (keys['KeyS'] || keys['ArrowDown'])  { mx -= fwd.x * speed; mz -= fwd.z * speed; }
    if (keys['KeyA'] || keys['ArrowLeft'])  { mx -= right.x * speed; mz -= right.z * speed; }
    if (keys['KeyD'] || keys['ArrowRight']) { mx += right.x * speed; mz += right.z * speed; }

    const nx = camera.position.x + mx;
    const nz = camera.position.z + mz;

    if (!checkCollision(nx, camera.position.z)) camera.position.x = nx;
    if (!checkCollision(camera.position.x, nz)) camera.position.z = nz;

    // Bob
    const moving = mx !== 0 || mz !== 0;
    weaponBob += moving ? dt * 0.006 : 0;
    weaponGroup.position.y = -0.18 + Math.sin(weaponBob) * (moving ? 0.015 : 0);
    weaponGroup.position.x =  0.2 + Math.sin(weaponBob * 0.5) * (moving ? 0.008 : 0);

    // Recoil recovery
    if (recoilY < 0) recoilY += 0.003 * dt;
    if (recoilY > 0) recoilY = 0;
  }

  // ── Camera rotation ──
  camera.rotation.order = 'YXZ';
  camera.rotation.y = yaw;
  camera.rotation.x = pitch + recoilY;
  camera.position.y = 1.7;

  // ── Muzzle flash ──
  if (muzzleTimer > 0) {
    muzzleTimer -= dt;
    muzzleLight.position.copy(camera.position);
    if (muzzleTimer <= 0) muzzleLight.intensity = 0;
  }

  // ── Update particles ──
  for (const p of particlePool) {
    if (!p.visible) continue;
    p.position.x += p.userData.vx;
    p.position.y += p.userData.vy;
    p.position.z += p.userData.vz;
    p.userData.vy -= 0.004;
    p.userData.life -= dt;
    if (p.userData.life <= 0) p.visible = false;
  }

  // ── Send state to server ~~
  if (now - lastSend > 33) { // ~30Hz send rate
    lastSend = now;
    if (!isDead) {
      socket.emit('move', {
        x: camera.position.x,
        z: camera.position.z,
        yaw
      });
    }
  }

  // ── Minimap ──
  drawMinimap();

  renderer.render(scene, camera);
}

requestAnimationFrame(gameLoop);
