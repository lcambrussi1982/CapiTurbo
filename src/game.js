(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const menu = document.getElementById('menu');
  const startBtn = document.getElementById('startBtn');
  const hud = document.getElementById('hud');
  const hudLevel = document.getElementById('hudLevel');
  const hudScore = document.getElementById('hudScore');
  const hudGems = document.getElementById('hudGems');
  const hudLives = document.getElementById('hudLives');
  const hudTime = document.getElementById('hudTime');
  const message = document.getElementById('message');

  const VIEW_W = 960;
  const VIEW_H = 540;
  const GRAVITY = 1820;
  const MAX_FALL = 1550;
  const EPS = 0.0001;

  const keys = new Set();
  let pressed = new Set();
  let gamepadPulse = 0;

  const game = {
    state: 'menu',
    levelIndex: 0,
    level: null,
    player: null,
    camera: { x: 0, y: 0 },
    score: 0,
    lives: 3,
    time: 0,
    totalTime: 0,
    messageTimer: 0,
    banner: '',
    particles: [],
    shake: 0,
    pauseFlash: 0,
  };

  const keyAlias = {
    left: 'MobileLeft',
    right: 'MobileRight',
    jump: 'MobileJump',
    dash: 'MobileDash',
    pause: 'MobilePause',
  };

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (min, max) => min + Math.random() * (max - min);

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function rectCircleOverlap(rect, circle) {
    const cx = clamp(circle.x, rect.x, rect.x + rect.w);
    const cy = clamp(circle.y, rect.y, rect.y + rect.h);
    const dx = circle.x - cx;
    const dy = circle.y - cy;
    return dx * dx + dy * dy <= circle.r * circle.r;
  }

  function addLineGems(arr, x1, y1, x2, y2, count) {
    for (let i = 0; i < count; i += 1) {
      const t = count === 1 ? 0 : i / (count - 1);
      arr.push({ x: lerp(x1, x2, t), y: lerp(y1, y2, t), r: 11, taken: false, bob: Math.random() * 10 });
    }
  }

  function addArcGems(arr, cx, cy, rx, ry, start, end, count) {
    for (let i = 0; i < count; i += 1) {
      const t = count === 1 ? 0 : i / (count - 1);
      const a = lerp(start, end, t);
      arr.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, r: 11, taken: false, bob: Math.random() * 10 });
    }
  }

  function makePlayer(x, y) {
    return {
      x,
      y,
      w: 40,
      h: 50,
      vx: 0,
      vy: 0,
      face: 1,
      onGround: false,
      wasGrounded: false,
      coyote: 0,
      jumpBuffer: 0,
      dashCooldown: 0,
      invuln: 0,
      gems: 0,
      rolling: false,
      checkpoint: { x, y },
      step: 0,
      goalTouched: false,
    };
  }

  function makeLevelOne() {
    const platforms = [
      { x: -200, y: 500, w: 1080, h: 180, kind: 'ground' },
      { x: 960, y: 505, w: 700, h: 180, kind: 'ground' },
      { x: 1790, y: 485, w: 680, h: 180, kind: 'ground' },
      { x: 2620, y: 515, w: 770, h: 180, kind: 'ground' },
      { x: 3510, y: 500, w: 680, h: 180, kind: 'ground' },
      { x: 4300, y: 485, w: 720, h: 180, kind: 'ground' },
      { x: 5120, y: 500, w: 1470, h: 180, kind: 'ground' },
      { x: 600, y: 386, w: 240, h: 28, kind: 'platform' },
      { x: 1140, y: 360, w: 220, h: 28, kind: 'platform' },
      { x: 1480, y: 315, w: 210, h: 28, kind: 'platform' },
      { x: 2110, y: 365, w: 280, h: 28, kind: 'platform' },
      { x: 2860, y: 380, w: 220, h: 28, kind: 'platform' },
      { x: 3220, y: 330, w: 270, h: 28, kind: 'platform' },
      { x: 3860, y: 365, w: 240, h: 28, kind: 'platform' },
      { x: 4540, y: 350, w: 260, h: 28, kind: 'platform' },
      { x: 5480, y: 355, w: 320, h: 28, kind: 'platform' },
    ];

    const gems = [];
    addLineGems(gems, 160, 440, 740, 440, 10);
    addArcGems(gems, 1140, 425, 180, 90, Math.PI * 1.1, Math.PI * 1.9, 12);
    addLineGems(gems, 1160, 320, 1660, 260, 9);
    addLineGems(gems, 1890, 430, 2350, 415, 8);
    addArcGems(gems, 2850, 455, 230, 105, Math.PI * 1.05, Math.PI * 1.95, 14);
    addLineGems(gems, 3280, 290, 3460, 290, 4);
    addLineGems(gems, 3650, 442, 4140, 430, 8);
    addArcGems(gems, 4645, 420, 215, 95, Math.PI * 1.05, Math.PI * 1.95, 13);
    addLineGems(gems, 5350, 440, 6120, 440, 12);

    return {
      name: 'Vale Neon',
      width: 6600,
      height: 700,
      start: { x: 82, y: 430 },
      platforms,
      gems,
      enemies: [
        { x: 780, y: 458, w: 42, h: 34, vx: 70, minX: 660, maxX: 850, alive: true, phase: 0 },
        { x: 2250, y: 443, w: 42, h: 34, vx: -80, minX: 1980, maxX: 2390, alive: true, phase: 1.4 },
        { x: 3740, y: 458, w: 42, h: 34, vx: 92, minX: 3590, maxX: 4140, alive: true, phase: 2.1 },
        { x: 5680, y: 458, w: 42, h: 34, vx: -110, minX: 5300, maxX: 6170, alive: true, phase: 0.5 },
      ],
      springs: [
        { x: 900, y: 470, w: 42, h: 30, power: -980 },
        { x: 2500, y: 455, w: 42, h: 30, power: -1100 },
        { x: 5070, y: 455, w: 42, h: 30, power: -1030 },
      ],
      boosts: [
        { x: 420, y: 470, w: 94, h: 30, dir: 1, power: 870 },
        { x: 1690, y: 455, w: 96, h: 30, dir: 1, power: 920 },
        { x: 4200, y: 455, w: 96, h: 30, dir: 1, power: 960 },
      ],
      spikes: [
        { x: 1710, y: 494, w: 66, h: 28 },
        { x: 3435, y: 504, w: 78, h: 30 },
        { x: 5020, y: 474, w: 76, h: 30 },
      ],
      checkpoints: [
        { x: 2730, y: 430, w: 38, h: 70, active: false },
        { x: 5205, y: 430, w: 38, h: 70, active: false },
      ],
      goal: { x: 6420, y: 392, w: 72, h: 108 },
      sky: 1,
    };
  }

  function makeLevelTwo() {
    const platforms = [
      { x: -200, y: 510, w: 900, h: 180, kind: 'ground' },
      { x: 780, y: 490, w: 480, h: 180, kind: 'ground' },
      { x: 1380, y: 520, w: 700, h: 180, kind: 'ground' },
      { x: 2220, y: 505, w: 550, h: 180, kind: 'ground' },
      { x: 2900, y: 520, w: 520, h: 180, kind: 'ground' },
      { x: 3580, y: 498, w: 530, h: 180, kind: 'ground' },
      { x: 4250, y: 515, w: 740, h: 180, kind: 'ground' },
      { x: 5120, y: 500, w: 930, h: 180, kind: 'ground' },
      { x: 6140, y: 510, w: 1330, h: 180, kind: 'ground' },
      { x: 520, y: 360, w: 220, h: 26, kind: 'platform' },
      { x: 870, y: 330, w: 230, h: 26, kind: 'platform' },
      { x: 1480, y: 370, w: 310, h: 26, kind: 'platform' },
      { x: 2020, y: 310, w: 220, h: 26, kind: 'platform' },
      { x: 2520, y: 360, w: 250, h: 26, kind: 'platform' },
      { x: 3270, y: 335, w: 220, h: 26, kind: 'platform' },
      { x: 3930, y: 345, w: 280, h: 26, kind: 'platform' },
      { x: 4630, y: 330, w: 260, h: 26, kind: 'platform' },
      { x: 5480, y: 365, w: 300, h: 26, kind: 'platform' },
      { x: 6500, y: 350, w: 300, h: 26, kind: 'platform' },
    ];

    const gems = [];
    addArcGems(gems, 650, 430, 225, 110, Math.PI * 1.05, Math.PI * 1.95, 15);
    addLineGems(gems, 890, 290, 1090, 290, 5);
    addLineGems(gems, 1460, 450, 1970, 410, 10);
    addArcGems(gems, 2310, 440, 230, 115, Math.PI * 1.05, Math.PI * 1.95, 14);
    addLineGems(gems, 2570, 320, 2760, 320, 5);
    addLineGems(gems, 3060, 455, 3400, 455, 7);
    addArcGems(gems, 3890, 435, 230, 100, Math.PI * 1.02, Math.PI * 1.98, 15);
    addLineGems(gems, 4650, 290, 4890, 290, 6);
    addLineGems(gems, 5300, 440, 5920, 432, 11);
    addArcGems(gems, 6540, 445, 220, 105, Math.PI * 1.05, Math.PI * 1.95, 14);

    return {
      name: 'Cidade Relâmpago',
      width: 7480,
      height: 720,
      start: { x: 78, y: 440 },
      platforms,
      gems,
      enemies: [
        { x: 960, y: 448, w: 42, h: 34, vx: 100, minX: 840, maxX: 1215, alive: true, phase: 0.2 },
        { x: 1740, y: 478, w: 42, h: 34, vx: -100, minX: 1450, maxX: 2005, alive: true, phase: 1.9 },
        { x: 3040, y: 478, w: 42, h: 34, vx: 90, minX: 2940, maxX: 3370, alive: true, phase: 2.8 },
        { x: 4370, y: 473, w: 42, h: 34, vx: 115, minX: 4295, maxX: 4950, alive: true, phase: 1.1 },
        { x: 6310, y: 468, w: 42, h: 34, vx: -125, minX: 6200, maxX: 7000, alive: true, phase: 0.7 },
      ],
      springs: [
        { x: 720, y: 460, w: 42, h: 30, power: -1120 },
        { x: 2100, y: 280, w: 42, h: 30, power: -990 },
        { x: 3515, y: 468, w: 42, h: 30, power: -1135 },
        { x: 6048, y: 470, w: 42, h: 30, power: -1050 },
      ],
      boosts: [
        { x: 340, y: 480, w: 98, h: 30, dir: 1, power: 910 },
        { x: 1270, y: 462, w: 98, h: 30, dir: 1, power: 960 },
        { x: 2780, y: 490, w: 98, h: 30, dir: 1, power: 990 },
        { x: 5000, y: 485, w: 98, h: 30, dir: 1, power: 1010 },
      ],
      spikes: [
        { x: 1300, y: 490, w: 80, h: 30 },
        { x: 2780, y: 490, w: 78, h: 30 },
        { x: 4120, y: 486, w: 90, h: 30 },
        { x: 6060, y: 480, w: 78, h: 30 },
      ],
      checkpoints: [
        { x: 2215, y: 435, w: 38, h: 70, active: false },
        { x: 5090, y: 430, w: 38, h: 70, active: false },
      ],
      goal: { x: 7240, y: 402, w: 72, h: 108 },
      sky: 2,
    };
  }

  const LEVEL_BUILDERS = [makeLevelOne, makeLevelTwo];

  function showMessage(text, seconds = 2.2) {
    game.banner = text;
    game.messageTimer = seconds;
    message.innerHTML = text;
    message.hidden = false;
  }

  function hideMessage() {
    game.messageTimer = 0;
    game.banner = '';
    message.hidden = true;
  }

  function startGame(levelIndex = 0) {
    game.state = 'playing';
    game.score = 0;
    game.lives = 3;
    game.totalTime = 0;
    game.levelIndex = levelIndex;
    game.particles = [];
    menu.style.display = 'none';
    hud.hidden = false;
    loadLevel(levelIndex);
    showMessage('Pegue brilhos, aperte <b>Shift/Z</b> para turbo e chegue ao portal!', 3.2);
  }

  function loadLevel(index) {
    game.levelIndex = index;
    game.level = LEVEL_BUILDERS[index]();
    game.player = makePlayer(game.level.start.x, game.level.start.y);
    game.camera.x = 0;
    game.camera.y = 0;
    game.time = 0;
    game.shake = 0;
    hideMessage();
    showMessage(`<b>${game.level.name}</b><br>Fase ${index + 1} de ${LEVEL_BUILDERS.length}`, 2.3);
  }

  function restartFromMenu() {
    menu.style.display = 'block';
    hud.hidden = true;
    hideMessage();
    game.state = 'menu';
  }

  function pauseGame() {
    if (game.state === 'playing') {
      game.state = 'paused';
      showMessage('<b>Pausado</b><br>Aperte P para voltar.', 999);
    } else if (game.state === 'paused') {
      game.state = 'playing';
      hideMessage();
    }
  }

  function inputLeft() {
    return keys.has('ArrowLeft') || keys.has('KeyA') || keys.has('MobileLeft');
  }

  function inputRight() {
    return keys.has('ArrowRight') || keys.has('KeyD') || keys.has('MobileRight');
  }

  function inputDown() {
    return keys.has('ArrowDown') || keys.has('KeyS');
  }

  function inputJumpHeld() {
    return keys.has('Space') || keys.has('ArrowUp') || keys.has('KeyW') || keys.has('MobileJump');
  }

  function inputJumpPressed() {
    return pressed.has('Space') || pressed.has('ArrowUp') || pressed.has('KeyW') || pressed.has('MobileJump');
  }

  function inputDashHeld() {
    return keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyZ') || keys.has('KeyX') || keys.has('MobileDash');
  }

  function inputDashPressed() {
    return pressed.has('ShiftLeft') || pressed.has('ShiftRight') || pressed.has('KeyZ') || pressed.has('KeyX') || pressed.has('MobileDash');
  }

  function emit(x, y, count, speed, life, type = 'spark') {
    for (let i = 0; i < count; i += 1) {
      const a = rand(0, Math.PI * 2);
      const s = rand(speed * 0.25, speed);
      game.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - rand(0, speed * 0.22),
        life: rand(life * 0.55, life),
        maxLife: life,
        size: rand(2, 7),
        type,
      });
    }
  }

  function loseLife(reason) {
    game.lives -= 1;
    game.shake = 0.28;
    const p = game.player;
    emit(p.x + p.w / 2, p.y + p.h / 2, 22, 260, 0.55, 'hit');

    if (game.lives <= 0) {
      game.state = 'gameover';
      showMessage(`<b>Fim de jogo</b><br>${reason}<br>Aperte R para tentar de novo.`, 999);
      return;
    }

    p.x = p.checkpoint.x;
    p.y = p.checkpoint.y;
    p.vx = 0;
    p.vy = 0;
    p.invuln = 1.7;
    p.onGround = false;
    p.jumpBuffer = 0;
    p.coyote = 0;
    showMessage(`${reason}<br>Você voltou ao último checkpoint.`, 1.8);
  }

  function damagePlayer() {
    const p = game.player;
    if (p.invuln > 0 || game.state !== 'playing') return;

    if (p.gems > 0) {
      const lost = Math.min(12, p.gems);
      p.gems -= lost;
      game.score = Math.max(0, game.score - lost * 15);
      p.invuln = 1.25;
      p.vy = -360;
      p.vx = -Math.sign(p.vx || p.face) * 260;
      game.shake = 0.18;
      emit(p.x + p.w / 2, p.y + p.h / 2, 18, 270, 0.65, 'gem');
      showMessage(`Você perdeu ${lost} brilhos!`, 1.1);
    } else {
      loseLife('Sem brilhos para proteger a capivara.');
    }
  }

  function nextLevelOrWin() {
    const p = game.player;
    if (p.goalTouched) return;
    p.goalTouched = true;

    const levelBonus = Math.max(500, Math.round(5000 - game.time * 38));
    game.score += levelBonus + p.gems * 25;
    emit(game.level.goal.x + game.level.goal.w / 2, game.level.goal.y + 45, 70, 360, 1.1, 'portal');

    if (game.levelIndex + 1 < LEVEL_BUILDERS.length) {
      showMessage(`<b>Fase completa!</b><br>Bônus: ${levelBonus} pontos`, 1.8);
      setTimeout(() => {
        if (game.state === 'playing') loadLevel(game.levelIndex + 1);
      }, 900);
      return;
    }

    game.state = 'won';
    showMessage(`<b>Você venceu!</b><br>Pontuação final: ${game.score}<br>Aperte R para jogar de novo.`, 999);
  }

  function collectGem(gem) {
    gem.taken = true;
    const p = game.player;
    p.gems += 1;
    game.score += 100;
    emit(gem.x, gem.y, 7, 125, 0.45, 'gem');
  }

  function updatePlayer(dt) {
    const level = game.level;
    const p = game.player;

    p.wasGrounded = p.onGround;
    p.step += dt * Math.max(1, Math.abs(p.vx) / 70);
    p.invuln = Math.max(0, p.invuln - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
    p.coyote = p.onGround ? 0.095 : Math.max(0, p.coyote - dt);

    if (inputJumpPressed()) p.jumpBuffer = 0.13;

    const left = inputLeft();
    const right = inputRight();
    const moving = left !== right;
    const intent = right ? 1 : left ? -1 : 0;

    if (moving) p.face = intent;

    const accel = p.onGround ? 2900 : 1850;
    const maxSpeed = inputDashHeld() ? 700 : 540;
    const rolling = (inputDown() || inputDashHeld()) && p.onGround && Math.abs(p.vx) > 120;
    p.rolling = rolling;

    if (moving) {
      p.vx += intent * accel * dt;
    } else if (p.onGround) {
      const friction = rolling ? 360 : 1850;
      if (Math.abs(p.vx) <= friction * dt) p.vx = 0;
      else p.vx -= Math.sign(p.vx) * friction * dt;
    } else {
      p.vx *= Math.pow(0.995, dt * 60);
    }

    if (inputDashPressed() && p.dashCooldown <= 0) {
      const dashDir = intent || p.face || 1;
      p.vx = dashDir * Math.max(Math.abs(p.vx), 840);
      p.dashCooldown = 0.72;
      p.rolling = true;
      game.shake = 0.08;
      emit(p.x + p.w / 2, p.y + p.h / 2, 18, 230, 0.42, 'dash');
    }

    p.vx = clamp(p.vx, -maxSpeed - 280, maxSpeed + 280);

    if (p.jumpBuffer > 0 && p.coyote > 0) {
      p.vy = -650 - Math.min(140, Math.abs(p.vx) * 0.12);
      p.onGround = false;
      p.coyote = 0;
      p.jumpBuffer = 0;
      emit(p.x + p.w / 2, p.y + p.h, 9, 120, 0.36, 'dust');
    }

    if (!inputJumpHeld() && p.vy < -180) p.vy += 1040 * dt;

    p.vy = clamp(p.vy + GRAVITY * dt, -1300, MAX_FALL);

    // Horizontal movement/collision.
    p.x += p.vx * dt;
    for (const platform of level.platforms) {
      if (!rectsOverlap(p, platform)) continue;
      if (p.vx > 0) p.x = platform.x - p.w - EPS;
      else if (p.vx < 0) p.x = platform.x + platform.w + EPS;
      p.vx = 0;
    }

    // Vertical movement/collision.
    p.y += p.vy * dt;
    p.onGround = false;
    for (const platform of level.platforms) {
      if (!rectsOverlap(p, platform)) continue;
      if (p.vy > 0) {
        p.y = platform.y - p.h - EPS;
        p.vy = 0;
        p.onGround = true;
      } else if (p.vy < 0) {
        p.y = platform.y + platform.h + EPS;
        p.vy = 0;
      }
    }

    if (p.onGround && !p.wasGrounded && Math.abs(p.vy) < 30) {
      emit(p.x + p.w / 2, p.y + p.h, 7, 70, 0.28, 'dust');
    }

    // Springs and boost pads.
    for (const spring of level.springs) {
      if (rectsOverlap(p, spring) && p.vy >= -50 && p.y + p.h - spring.y < 28) {
        p.y = spring.y - p.h - EPS;
        p.vy = spring.power;
        p.onGround = false;
        p.coyote = 0;
        game.shake = 0.1;
        emit(spring.x + spring.w / 2, spring.y, 18, 190, 0.45, 'spring');
      }
    }

    for (const boost of level.boosts) {
      if (rectsOverlap(p, boost) && p.y + p.h <= boost.y + boost.h + 12) {
        p.vx = boost.dir * Math.max(Math.abs(p.vx), boost.power);
        p.face = boost.dir;
        p.rolling = true;
        emit(boost.x + boost.w / 2, boost.y + boost.h / 2, 10, 170, 0.32, 'dash');
      }
    }

    // Collectibles.
    for (const gem of level.gems) {
      if (!gem.taken && rectCircleOverlap(p, { x: gem.x, y: gem.y + Math.sin(game.totalTime * 4 + gem.bob) * 3, r: gem.r })) {
        collectGem(gem);
      }
    }

    // Enemies.
    for (const enemy of level.enemies) {
      if (!enemy.alive) continue;
      if (!rectsOverlap(p, enemy)) continue;

      const stomp = p.vy > 120 && p.y + p.h - enemy.y < 22;
      const rollHit = p.rolling || Math.abs(p.vx) > 520;
      if (stomp || rollHit) {
        enemy.alive = false;
        p.vy = stomp ? -520 : -280;
        p.vx += Math.sign(p.vx || p.face) * 100;
        game.score += 350;
        emit(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, 24, 240, 0.65, 'bot');
      } else {
        damagePlayer();
      }
    }

    // Hazards.
    for (const spike of level.spikes) {
      const inner = { x: spike.x + 7, y: spike.y + 9, w: spike.w - 14, h: spike.h - 8 };
      if (rectsOverlap(p, inner)) damagePlayer();
    }

    // Checkpoints.
    for (const cp of level.checkpoints) {
      if (rectsOverlap(p, cp) && !cp.active) {
        cp.active = true;
        p.checkpoint = { x: cp.x - 15, y: cp.y - 54 };
        game.score += 250;
        emit(cp.x + cp.w / 2, cp.y + 10, 32, 190, 0.7, 'portal');
        showMessage('Checkpoint ativado!', 1.2);
      }
    }

    if (rectsOverlap(p, level.goal)) nextLevelOrWin();

    if (p.y > level.height + 220) loseLife('Você caiu do mapa.');

    p.x = clamp(p.x, -80, level.width - p.w + 150);
  }

  function updateEnemies(dt) {
    for (const enemy of game.level.enemies) {
      if (!enemy.alive) continue;
      enemy.x += enemy.vx * dt;
      if (enemy.x < enemy.minX) {
        enemy.x = enemy.minX;
        enemy.vx *= -1;
      } else if (enemy.x + enemy.w > enemy.maxX) {
        enemy.x = enemy.maxX - enemy.w;
        enemy.vx *= -1;
      }
      enemy.phase += dt * 4;
    }
  }

  function updateParticles(dt) {
    for (let i = game.particles.length - 1; i >= 0; i -= 1) {
      const part = game.particles[i];
      part.life -= dt;
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      part.vy += 480 * dt;
      part.vx *= Math.pow(0.94, dt * 60);
      if (part.life <= 0) game.particles.splice(i, 1);
    }
  }

  function updateCamera(dt) {
    const p = game.player;
    const targetX = clamp(p.x + p.w / 2 - VIEW_W * 0.36 - p.vx * 0.16, 0, Math.max(0, game.level.width - VIEW_W));
    const targetY = clamp(p.y + p.h / 2 - VIEW_H * 0.6, 0, Math.max(0, game.level.height - VIEW_H));
    game.camera.x = lerp(game.camera.x, targetX, 1 - Math.pow(0.0009, dt));
    game.camera.y = lerp(game.camera.y, targetY, 1 - Math.pow(0.004, dt));
  }

  function updateHud() {
    const level = game.level;
    const total = level ? level.gems.length : 0;
    const collected = level ? level.gems.filter((gem) => gem.taken).length : 0;
    hudLevel.textContent = `Fase ${game.levelIndex + 1}: ${level.name}`;
    hudScore.textContent = `Pontos: ${game.score}`;
    hudGems.textContent = `Brilhos: ${game.player.gems} (${collected}/${total})`;
    hudLives.textContent = `Vidas: ${game.lives}`;
    hudTime.textContent = `Tempo: ${game.time.toFixed(1)}s`;
  }

  function update(dt) {
    if (pressed.has('KeyP') || pressed.has('MobilePause')) pauseGame();

    if ((game.state === 'won' || game.state === 'gameover') && pressed.has('KeyR')) {
      startGame(0);
      return;
    }

    if (game.state === 'menu') return;
    if (pressed.has('KeyR') && game.state !== 'paused') {
      startGame(0);
      return;
    }

    game.pauseFlash = Math.max(0, game.pauseFlash - dt);
    game.totalTime += dt;
    game.shake = Math.max(0, game.shake - dt);

    if (game.messageTimer > 0 && game.messageTimer < 900) {
      game.messageTimer -= dt;
      if (game.messageTimer <= 0) hideMessage();
    }

    if (game.state !== 'playing') {
      updateParticles(dt);
      return;
    }

    game.time += dt;
    updateEnemies(dt);
    updatePlayer(dt);
    updateParticles(dt);
    updateCamera(dt);
    updateHud();
  }

  function drawRoundedRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawBackground() {
    const level = game.level;
    const cam = game.camera;
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    if (!level || level.sky === 1) {
      sky.addColorStop(0, '#111944');
      sky.addColorStop(0.45, '#172a59');
      sky.addColorStop(1, '#07101f');
    } else {
      sky.addColorStop(0, '#19153b');
      sky.addColorStop(0.5, '#25305f');
      sky.addColorStop(1, '#07111f');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    ctx.save();
    ctx.globalAlpha = 0.56;
    for (let i = 0; i < 90; i += 1) {
      const x = ((i * 173 + 60) % 2200) - (cam.x * 0.07 % 2200);
      const y = (i * 97) % 265 + 14;
      const r = 1 + ((i * 13) % 3) * 0.5;
      ctx.fillStyle = i % 3 === 0 ? '#72f7d0' : '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(-(cam.x * 0.18) % 720, 0);
    for (let x = -720; x < VIEW_W + 720; x += 240) {
      ctx.fillStyle = 'rgba(38, 76, 129, 0.48)';
      ctx.beginPath();
      ctx.moveTo(x, VIEW_H);
      ctx.lineTo(x + 170, 260 + Math.sin(x * 0.01) * 20);
      ctx.lineTo(x + 340, VIEW_H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(-(cam.x * 0.35) % 520, 0);
    for (let x = -520; x < VIEW_W + 520; x += 180) {
      const h = 80 + ((x + 1200) % 260);
      ctx.fillStyle = 'rgba(11, 20, 49, 0.68)';
      drawRoundedRect(x, VIEW_H - h, 92, h + 20, 10);
      ctx.fill();
      ctx.fillStyle = 'rgba(114, 247, 208, 0.16)';
      for (let wy = VIEW_H - h + 18; wy < VIEW_H - 15; wy += 26) {
        ctx.fillRect(x + 18, wy, 18, 4);
        ctx.fillRect(x + 55, wy, 18, 4);
      }
    }
    ctx.restore();

    // Decorative loop silhouettes: visual only, not copied artwork.
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = '#72f7d0';
    ctx.lineWidth = 16;
    for (let x = 740 - (cam.x * 0.52 % 1800); x < VIEW_W + 1200; x += 1800) {
      ctx.beginPath();
      ctx.arc(x, 380, 120, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function withCamera(drawFn) {
    const sx = game.shake > 0 ? rand(-7, 7) * (game.shake / 0.28) : 0;
    const sy = game.shake > 0 ? rand(-5, 5) * (game.shake / 0.28) : 0;
    ctx.save();
    ctx.translate(Math.round(-game.camera.x + sx), Math.round(-game.camera.y + sy));
    drawFn();
    ctx.restore();
  }

  function drawPlatforms() {
    const level = game.level;
    for (const platform of level.platforms) {
      const top = platform.kind === 'ground' ? '#2cf0bf' : '#ffd166';
      const face = platform.kind === 'ground' ? '#172952' : '#38265c';
      ctx.fillStyle = face;
      drawRoundedRect(platform.x, platform.y, platform.w, platform.h, platform.kind === 'ground' ? 18 : 10);
      ctx.fill();
      ctx.fillStyle = top;
      drawRoundedRect(platform.x, platform.y, platform.w, Math.min(18, platform.h), platform.kind === 'ground' ? 18 : 10);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(platform.x + 8, platform.y + 5, Math.max(0, platform.w - 16), 3);

      if (platform.kind === 'ground') {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = '#8da2ff';
        ctx.lineWidth = 2;
        for (let x = platform.x + 38; x < platform.x + platform.w; x += 88) {
          ctx.beginPath();
          ctx.moveTo(x, platform.y + 30);
          ctx.lineTo(x - 28, platform.y + platform.h - 18);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  function drawGems() {
    const time = game.totalTime;
    for (const gem of game.level.gems) {
      if (gem.taken) continue;
      const y = gem.y + Math.sin(time * 4 + gem.bob) * 3;
      const spin = Math.sin(time * 6 + gem.bob) * 0.35 + 0.65;
      ctx.save();
      ctx.translate(gem.x, y);
      ctx.scale(spin, 1);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.beginPath();
      ctx.arc(0, 0, gem.r + 6, 0, Math.PI * 2);
      ctx.fill();
      const grad = ctx.createRadialGradient(-3, -4, 2, 0, 0, gem.r + 2);
      grad.addColorStop(0, '#fff7b5');
      grad.addColorStop(0.5, '#ffd166');
      grad.addColorStop(1, '#ff8f3d');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -gem.r - 3);
      ctx.lineTo(gem.r, 0);
      ctx.lineTo(0, gem.r + 3);
      ctx.lineTo(-gem.r, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawSpringsAndBoosts() {
    for (const spring of game.level.springs) {
      ctx.fillStyle = '#ff6f91';
      drawRoundedRect(spring.x, spring.y + 10, spring.w, spring.h - 4, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(spring.x + 7, spring.y + 4 + Math.sin(game.totalTime * 10) * 2, spring.w - 14, 8);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(spring.x + 9, spring.y + spring.h - 6);
      ctx.lineTo(spring.x + 17, spring.y + 12);
      ctx.lineTo(spring.x + 25, spring.y + spring.h - 6);
      ctx.lineTo(spring.x + 33, spring.y + 12);
      ctx.stroke();
    }

    for (const boost of game.level.boosts) {
      const pulse = Math.sin(game.totalTime * 9) * 0.25 + 0.75;
      ctx.fillStyle = 'rgba(114, 247, 208, 0.28)';
      drawRoundedRect(boost.x - 10, boost.y - 4, boost.w + 20, boost.h + 10, 12);
      ctx.fill();
      ctx.fillStyle = '#72f7d0';
      drawRoundedRect(boost.x, boost.y, boost.w, boost.h, 11);
      ctx.fill();
      ctx.fillStyle = `rgba(6, 18, 34, ${pulse})`;
      for (let x = boost.x + 14; x < boost.x + boost.w - 16; x += 25) {
        ctx.beginPath();
        ctx.moveTo(x, boost.y + 7);
        ctx.lineTo(x + 16, boost.y + boost.h / 2);
        ctx.lineTo(x, boost.y + boost.h - 7);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawSpikes() {
    for (const spike of game.level.spikes) {
      ctx.fillStyle = 'rgba(255, 111, 145, 0.18)';
      ctx.fillRect(spike.x - 6, spike.y + spike.h - 4, spike.w + 12, 8);
      const teeth = Math.max(2, Math.floor(spike.w / 18));
      for (let i = 0; i < teeth; i += 1) {
        const x = spike.x + (i * spike.w) / teeth;
        const w = spike.w / teeth;
        ctx.fillStyle = '#dfe7ff';
        ctx.beginPath();
        ctx.moveTo(x, spike.y + spike.h);
        ctx.lineTo(x + w / 2, spike.y);
        ctx.lineTo(x + w, spike.y + spike.h);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ff6f91';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.32, spike.y + spike.h * 0.6);
        ctx.lineTo(x + w / 2, spike.y + 7);
        ctx.lineTo(x + w * 0.68, spike.y + spike.h * 0.6);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawCheckpointsAndGoal() {
    for (const cp of game.level.checkpoints) {
      ctx.fillStyle = cp.active ? '#72f7d0' : '#8da2ff';
      ctx.fillRect(cp.x + cp.w / 2 - 3, cp.y, 6, cp.h);
      ctx.beginPath();
      ctx.moveTo(cp.x + cp.w / 2, cp.y + 6);
      ctx.lineTo(cp.x + cp.w / 2 + 34, cp.y + 20);
      ctx.lineTo(cp.x + cp.w / 2, cp.y + 34);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const g = game.level.goal;
    const glow = 0.7 + Math.sin(game.totalTime * 5) * 0.2;
    ctx.save();
    ctx.translate(g.x + g.w / 2, g.y + g.h / 2);
    ctx.strokeStyle = `rgba(114, 247, 208, ${glow})`;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(0, 0, g.w * 0.48, g.h * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(141, 162, 255, ${glow * 0.8})`;
    ctx.lineWidth = 4;
    ctx.rotate(game.totalTime * 0.8);
    ctx.beginPath();
    ctx.ellipse(0, 0, g.w * 0.33, g.h * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawEnemies() {
    for (const enemy of game.level.enemies) {
      if (!enemy.alive) continue;
      const bob = Math.sin(enemy.phase) * 2;
      ctx.save();
      ctx.translate(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2 + bob);
      ctx.scale(enemy.vx < 0 ? -1 : 1, 1);
      ctx.fillStyle = 'rgba(255, 111, 145, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 5, enemy.w * 0.65, enemy.h * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff6f91';
      drawRoundedRect(-enemy.w / 2, -enemy.h / 2, enemy.w, enemy.h, 11);
      ctx.fill();
      ctx.fillStyle = '#101831';
      ctx.fillRect(-12, -6, 24, 10);
      ctx.fillStyle = '#72f7d0';
      ctx.fillRect(2, -4, 8, 6);
      ctx.strokeStyle = '#dfe7ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-enemy.w / 2 + 4, enemy.h / 2 - 2);
      ctx.lineTo(-enemy.w / 2 - 10, enemy.h / 2 + 8);
      ctx.moveTo(enemy.w / 2 - 4, enemy.h / 2 - 2);
      ctx.lineTo(enemy.w / 2 + 10, enemy.h / 2 + 8);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPlayer() {
    const p = game.player;
    const blink = p.invuln > 0 && Math.floor(game.totalTime * 18) % 2 === 0;
    if (blink) return;

    const speed = Math.abs(p.vx);
    ctx.save();
    ctx.translate(p.x + p.w / 2, p.y + p.h / 2);
    ctx.scale(p.face < 0 ? -1 : 1, 1);

    if (p.rolling || speed > 700) {
      const spin = game.totalTime * (p.vx >= 0 ? 18 : -18);
      ctx.rotate(spin);
      const grad = ctx.createRadialGradient(-5, -5, 3, 0, 0, 27);
      grad.addColorStop(0, '#f0c27b');
      grad.addColorStop(0.45, '#b57a4c');
      grad.addColorStop(1, '#6c442d');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0.4, Math.PI * 1.3);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const leg = Math.sin(p.step * 2.6) * Math.min(7, speed / 70);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 27, 28, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#3b261b';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 16);
    ctx.lineTo(-18 + leg, 27);
    ctx.moveTo(8, 16);
    ctx.lineTo(17 - leg, 27);
    ctx.stroke();

    ctx.fillStyle = '#72f7d0';
    drawRoundedRect(-26 + leg, 24, 21, 9, 6);
    ctx.fill();
    drawRoundedRect(7 - leg, 24, 21, 9, 6);
    ctx.fill();

    const body = ctx.createLinearGradient(-18, -22, 24, 24);
    body.addColorStop(0, '#d69b62');
    body.addColorStop(0.55, '#a96e46');
    body.addColorStop(1, '#6f472f');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(-2, 3, 25, 23, 0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#c98b58';
    ctx.beginPath();
    ctx.ellipse(14, -10, 18, 16, -0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#70432a';
    ctx.beginPath();
    ctx.arc(3, -22, 5, 0, Math.PI * 2);
    ctx.arc(19, -23, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(20, -12, 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3b261b';
    ctx.beginPath();
    ctx.ellipse(29, -8, 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#8da2ff';
    ctx.beginPath();
    ctx.moveTo(-20, -16);
    ctx.lineTo(-8, -27);
    ctx.lineTo(-2, -15);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawParticles() {
    for (const part of game.particles) {
      const a = clamp(part.life / part.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      if (part.type === 'hit') ctx.fillStyle = '#ff6f91';
      else if (part.type === 'gem') ctx.fillStyle = '#ffd166';
      else if (part.type === 'portal') ctx.fillStyle = '#8da2ff';
      else if (part.type === 'bot') ctx.fillStyle = '#ff6f91';
      else if (part.type === 'spring') ctx.fillStyle = '#ffffff';
      else if (part.type === 'dash') ctx.fillStyle = '#72f7d0';
      else ctx.fillStyle = '#dfe7ff';
      ctx.beginPath();
      ctx.arc(part.x, part.y, part.size * a, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawSpeedLines() {
    const p = game.player;
    const speed = Math.abs(p.vx);
    if (speed < 520 || game.state !== 'playing') return;
    const intensity = clamp((speed - 520) / 450, 0, 1);
    ctx.save();
    ctx.globalAlpha = 0.18 * intensity;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i += 1) {
      const y = (i * 43 + game.totalTime * 220) % VIEW_H;
      const x = (i * 91) % VIEW_W;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.sign(p.vx || 1) * (80 + speed * 0.08), y + 3);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMiniHelp() {
    if (game.state !== 'playing' && game.state !== 'paused') return;
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
    drawRoundedRect(VIEW_W - 273, VIEW_H - 54, 258, 38, 13);
    ctx.fill();
    ctx.fillStyle = '#dfe7ff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('R reinicia · P pausa · Shift/Z turbo', VIEW_W - 258, VIEW_H - 30);
    ctx.restore();
  }

  function render() {
    drawBackground();

    if (!game.level || !game.player) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.fillText('Clique em Começar jogo', 40, 60);
      return;
    }

    drawSpeedLines();

    withCamera(() => {
      drawGems();
      drawSpringsAndBoosts();
      drawSpikes();
      drawPlatforms();
      drawCheckpointsAndGoal();
      drawEnemies();
      drawParticles();
      drawPlayer();
    });

    if (game.state === 'paused') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    drawMiniHelp();
  }

  function frame(now) {
    const dt = Math.min(0.033, (now - (frame.last || now)) / 1000 || 0);
    frame.last = now;
    update(dt);
    render();
    pressed = new Set();
    requestAnimationFrame(frame);
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    pressed.clear();
  });

  for (const button of document.querySelectorAll('.mobile-controls button')) {
    const logical = button.dataset.key;
    const code = keyAlias[logical];
    const down = (event) => {
      event.preventDefault();
      keys.add(code);
      pressed.add(code);
      gamepadPulse = 0.08;
    };
    const up = (event) => {
      event.preventDefault();
      keys.delete(code);
    };
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('pointerleave', up);
  }

  startBtn.addEventListener('click', () => startGame(0));

  // Keep the first frame visually alive even before the game starts.
  game.level = makeLevelOne();
  game.player = makePlayer(game.level.start.x, game.level.start.y);
  updateHud();
  requestAnimationFrame(frame);
})();
