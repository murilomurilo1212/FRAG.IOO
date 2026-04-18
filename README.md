# 🎮 FRAG.IO — Multiplayer FPS

FPS multiplayer estilo CS 1.6 rodando 100% no navegador com Node.js + Three.js + Socket.io.

---

## 🚀 Setup no GitHub Codespaces

### 1. Criar repositório e subir os arquivos

```
fps-game/
├── server.js
├── package.json
└── public/
    ├── index.html
    └── game.js
```

### 2. Abrir o Codespace

1. Acesse o repositório no GitHub
2. Clique em **Code → Codespaces → Create codespace on main**

### 3. Instalar dependências

No terminal do Codespace:

```bash
npm install
```

### 4. Iniciar o servidor

```bash
npm start
```

Ou para desenvolvimento com auto-reload:

```bash
npm run dev
```

### 5. Abrir o jogo

O Codespace vai mostrar um popup "Open in Browser" — clique nele.  
Ou vá em **Ports** e clique no link da porta `3000`.

Para jogar com amigos, torne a porta **pública**:
- Aba "Ports" → clique com botão direito na porta 3000 → **Port Visibility → Public**
- Compartilhe a URL com seus amigos

---

## 🎮 Controles

| Tecla | Ação |
|-------|------|
| W / A / S / D | Mover |
| Mouse | Mirar |
| Clique Esquerdo | Atirar |
| R | Recarregar |
| Click no canvas | Travar mouse |

---

## 🗺️ Mapa

- Arena 40x40 com cobertura central
- 4 caixas de cobertura nos cantos
- 4 paredes longas no centro de cada lado
- Iluminação azulada estilo industrial

---

## 🛠️ Tecnologias

- **Node.js** + **Express** → servidor HTTP
- **Socket.io** → multiplayer em tempo real (WebSocket)
- **Three.js r128** → renderização 3D
- **Canvas API** → texturas procedurais (sem arquivos externos)
- **Pointer Lock API** → controle do mouse

---

## ⚙️ Configurações de performance

No `server.js`, você pode ajustar:

```js
const TICK_RATE = 20;      // ms por tick (20 = 50Hz, 33 = 30Hz)
const BULLET_SPEED = 1.2;  // velocidade das balas
const PLAYER_SPEED = 0.12; // velocidade dos jogadores
```

No `game.js`:
```js
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); // reduzir para 1.0 em PCs fracos
```
