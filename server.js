const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingTimeout: 20000,
  pingInterval: 5000
});

app.use(express.static(path.join(__dirname, 'public')));

// ──────────────── Game Constants ────────────────
const TICK_RATE = 20; // ms per tick (50 Hz)
const MAP_SIZE = 40;
const PLAYER_SPEED = 0.12;
const PLAYER_HEIGHT = 1.7;
const BULLET_SPEED = 1.2;
const BULLET_MAX_DIST = 60;
const BULLET_DAMAGE = 25;
const PLAYER_MAX_HP = 100;
const RESPAWN_TIME = 3000;

// ──────────────── Map / Obstacles ────────────────
const WALLS = [
  // Outer walls
  { x: 0, z: -MAP_SIZE/2, w: MAP_SIZE, h: 1, type: 'wall' },
  { x: 0, z:  MAP_SIZE/2, w: MAP_SIZE, h: 1, type: 'wall' },
  { x: -MAP_SIZE/2, z: 0, w: 1, h: MAP_SIZE, type: 'wall' },
  { x:  MAP_SIZE/2, z: 0, w: 1, h: MAP_SIZE, type: 'wall' },
  // Inner cover boxes
  { x: -8, z: -8, w: 3, h: 3, type: 'box' },
  { x:  8, z: -8, w: 3, h: 3, type: 'box' },
  { x: -8, z:  8, w: 3, h: 3, type: 'box' },
  { x:  8, z:  8, w: 3, h: 3, type: 'box' },
  { x:  0, z:  0, w: 4, h: 4, type: 'box' },
  { x: -15, z: 0, w: 2, h: 8, type: 'box' },
  { x:  15, z: 0, w: 2, h: 8, type: 'box' },
  { x:  0, z:-15, w: 8, h: 2, type: 'box' },
  { x:  0, z: 15, w: 8, h: 2, type: 'box' },
];

// ──────────────── Game State ────────────────
const rooms = {}; // roomId -> { players, bullets, scores }

function createRoom(id) {
  return {
    id,
    players: {},
    bullets: [],
    scores: {},
    bulletId: 0,
  };
}

function getOrCreateRoom(roomId) {
  if (!rooms[roomId]) rooms[roomId] = createRoom(roomId);
  return rooms[roomId];
}

function randomSpawn() {
  const spawns = [
    { x: -16, z: -16 }, { x: 16, z: -16 },
    { x: -16, z:  16 }, { x: 16, z:  16 },
    { x:   0, z: -18 }, { x:  0, z:  18 },
    { x: -18, z:   0 }, { x: 18, z:   0 },
  ];
  return spawns[Math.floor(Math.random() * spawns.length)];
}

function rectOverlap(ax, az, aw, ah, bx, bz, bw, bh) {
  return Math.abs(ax - bx) < (aw + bw) / 2 &&
         Math.abs(az - bz) < (ah + bh) / 2;
}

function isColliding(x, z, r = 0.4) {
  for (const w of WALLS) {
    if (rectOverlap(x, z, r * 2, r * 2, w.x, w.z, w.w, w.h)) return true;
  }
  return false;
}

function bulletHitsWall(bx, bz) {
  for (const w of WALLS) {
    if (rectOverlap(bx, bz, 0.1, 0.1, w.x, w.z, w.w, w.h)) return true;
  }
  return false;
}

// ──────────────── Game Tick ────────────────
setInterval(() => {
  for (const roomId in rooms) {
    const room = rooms[roomId];
    const playerIds = Object.keys(room.players);
    if (playerIds.length === 0) {
      delete rooms[roomId];
      continue;
    }

    // Update bullets
    const toRemove = [];
    for (const b of room.bullets) {
      b.x += b.dx * BULLET_SPEED;
      b.z += b.dz * BULLET_SPEED;
      b.dist += BULLET_SPEED;

      if (b.dist > BULLET_MAX_DIST || bulletHitsWall(b.x, b.z)) {
        toRemove.push(b.id);
        continue;
      }

      // Check hit
      for (const pid of playerIds) {
        if (pid === b.ownerId) continue;
        const p = room.players[pid];
        if (!p || p.dead) continue;
        const dx = p.x - b.x;
        const dz = p.z - b.z;
        if (Math.sqrt(dx * dx + dz * dz) < 0.6) {
          p.hp -= BULLET_DAMAGE;
          toRemove.push(b.id);
          if (p.hp <= 0) {
            p.hp = 0;
            p.dead = true;
            const killer = room.players[b.ownerId];
            if (killer) {
              room.scores[b.ownerId] = (room.scores[b.ownerId] || 0) + 1;
            }
            io.to(roomId).emit('playerDied', {
              id: pid,
              killerId: b.ownerId,
              scores: room.scores
            });
            // Respawn
            setTimeout(() => {
              if (room.players[pid]) {
                const sp = randomSpawn();
                room.players[pid].x = sp.x;
                room.players[pid].z = sp.z;
                room.players[pid].hp = PLAYER_MAX_HP;
                room.players[pid].dead = false;
                io.to(roomId).emit('playerRespawned', {
                  id: pid,
                  x: sp.x,
                  z: sp.z,
                  hp: PLAYER_MAX_HP
                });
              }
            }, RESPAWN_TIME);
          } else {
            io.to(roomId).emit('playerHit', { id: pid, hp: p.hp, killerId: b.ownerId });
          }
          break;
        }
      }
    }
    room.bullets = room.bullets.filter(b => !toRemove.includes(b.id));

    // Broadcast game state
    const state = {
      players: {},
      bullets: room.bullets.map(b => ({ id: b.id, x: b.x, z: b.z })),
    };
    for (const pid of playerIds) {
      const p = room.players[pid];
      state.players[pid] = {
        x: p.x, z: p.z, y: PLAYER_HEIGHT,
        yaw: p.yaw, hp: p.hp, dead: p.dead,
        name: p.name, team: p.team
      };
    }
    io.to(roomId).emit('state', state);
  }
}, TICK_RATE);

// ──────────────── Socket Events ────────────────
io.on('connection', (socket) => {
  let currentRoom = null;
  let playerId = socket.id;

  socket.on('join', ({ roomId, name, team }) => {
    if (currentRoom) return;
    currentRoom = roomId || 'lobby';
    const room = getOrCreateRoom(currentRoom);
    socket.join(currentRoom);

    const sp = randomSpawn();
    room.players[playerId] = {
      x: sp.x, z: sp.z,
      yaw: 0, hp: PLAYER_MAX_HP,
      dead: false, name: name || 'Player',
      team: team || 'CT'
    };
    room.scores[playerId] = 0;

    socket.emit('joined', {
      id: playerId,
      x: sp.x, z: sp.z,
      walls: WALLS,
      mapSize: MAP_SIZE,
      scores: room.scores,
      players: Object.fromEntries(
        Object.entries(room.players).map(([k, v]) => [k, {
          name: v.name, team: v.team, hp: v.hp, dead: v.dead,
          x: v.x, z: v.z, yaw: v.yaw
        }])
      )
    });

    socket.to(currentRoom).emit('playerJoined', {
      id: playerId,
      name: room.players[playerId].name,
      team: room.players[playerId].team,
      x: sp.x, z: sp.z
    });
  });

  socket.on('move', ({ x, z, yaw }) => {
    if (!currentRoom || !rooms[currentRoom]) return;
    const p = rooms[currentRoom].players[playerId];
    if (!p || p.dead) return;
    // Server-side collision
    if (!isColliding(x, z)) {
      p.x = x; p.z = z;
    }
    p.yaw = yaw;
  });

  socket.on('shoot', ({ dx, dz, fromX, fromZ }) => {
    if (!currentRoom || !rooms[currentRoom]) return;
    const room = rooms[currentRoom];
    const p = room.players[playerId];
    if (!p || p.dead) return;
    room.bullets.push({
      id: ++room.bulletId,
      x: fromX, z: fromZ,
      dx, dz,
      ownerId: playerId,
      dist: 0
    });
    socket.to(currentRoom).emit('shot', { id: room.bulletId, x: fromX, z: fromZ, dx, dz, ownerId: playerId });
  });

  socket.on('disconnect', () => {
    if (!currentRoom || !rooms[currentRoom]) return;
    delete rooms[currentRoom].players[playerId];
    delete rooms[currentRoom].scores[playerId];
    io.to(currentRoom).emit('playerLeft', { id: playerId });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`🎮 FPS Server running on port ${PORT}`));
