const canvas = document.getElementById('arena');
const ctx = canvas.getContext('2d');

const hpValue = document.getElementById('hpValue');
const ammoValue = document.getElementById('ammoValue');
const aliveValue = document.getElementById('aliveValue');
const zoneValue = document.getElementById('zoneValue');
const message = document.getElementById('message');
const restartBtn = document.getElementById('restartBtn');

const WORLD = { width: canvas.width, height: canvas.height };
const keys = new Set();
const mouse = { x: WORLD.width / 2, y: WORLD.height / 2, firing: false };

function random(min, max) {
  return Math.random() * (max - min) + min;
}

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function createState() {
  const player = {
    x: WORLD.width / 2,
    y: WORLD.height / 2,
    hp: 100,
    ammo: 30,
    radius: 12,
    speed: 180,
    reloadAt: 0,
    shootAt: 0,
    dashAt: 0,
    alive: true,
    kills: 0,
  };

  const bots = Array.from({ length: 19 }, () => ({
    x: random(30, WORLD.width - 30),
    y: random(30, WORLD.height - 30),
    hp: 80,
    radius: 10,
    speed: random(95, 130),
    fireRate: random(0.45, 0.8),
    nextFire: random(0.1, 1),
    alive: true,
    angle: random(0, Math.PI * 2),
  }));

  return {
    player,
    bots,
    bullets: [],
    elapsed: 0,
    zoneRadius: 320,
    zoneLevel: 1,
    done: false,
    winner: '',
  };
}

let state = createState();

function spawnBullet(x, y, angle, speed, damage, owner) {
  state.bullets.push({
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    damage,
    owner,
    life: 1.5,
  });
}

function handleInput(dt) {
  const p = state.player;
  if (!p.alive) return;

  let dx = 0;
  let dy = 0;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;

  if (dx || dy) {
    const m = Math.hypot(dx, dy);
    dx /= m;
    dy /= m;
  }

  let speed = p.speed;
  if (keys.has('shift') && state.elapsed > p.dashAt) {
    p.dashAt = state.elapsed + 2;
    speed *= 2.2;
  }

  p.x = Math.max(p.radius, Math.min(WORLD.width - p.radius, p.x + dx * speed * dt));
  p.y = Math.max(p.radius, Math.min(WORLD.height - p.radius, p.y + dy * speed * dt));

  if (mouse.firing && state.elapsed > p.shootAt && p.ammo > 0) {
    const angle = Math.atan2(mouse.y - p.y, mouse.x - p.x);
    p.shootAt = state.elapsed + 0.14;
    p.ammo -= 1;
    spawnBullet(p.x, p.y, angle, 430, 30, 'player');
  }

  if (p.ammo === 0 && state.elapsed > p.reloadAt) {
    p.reloadAt = state.elapsed + 1.6;
    setTimeout(() => {
      if (state.player.alive && state.player.ammo === 0) {
        state.player.ammo = 30;
      }
    }, 1600);
  }
}

function updateBots(dt) {
  const p = state.player;

  for (const bot of state.bots) {
    if (!bot.alive) continue;

    const d = dist(bot, p);
    if (p.alive) {
      const angleToPlayer = Math.atan2(p.y - bot.y, p.x - bot.x);
      bot.x += Math.cos(angleToPlayer) * bot.speed * dt;
      bot.y += Math.sin(angleToPlayer) * bot.speed * dt;

      if (d < 280 && state.elapsed > bot.nextFire) {
        bot.nextFire = state.elapsed + bot.fireRate;
        spawnBullet(bot.x, bot.y, angleToPlayer + random(-0.15, 0.15), 320, 10, 'bot');
      }
    }

    bot.x = Math.max(bot.radius, Math.min(WORLD.width - bot.radius, bot.x));
    bot.y = Math.max(bot.radius, Math.min(WORLD.height - bot.radius, bot.y));
  }
}

function updateBullets(dt) {
  const p = state.player;
  for (const b of state.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;

    if (b.owner === 'player') {
      for (const bot of state.bots) {
        if (!bot.alive) continue;
        if (dist(b, bot) < bot.radius + 3) {
          bot.hp -= b.damage;
          b.life = 0;
          if (bot.hp <= 0) {
            bot.alive = false;
            state.player.kills += 1;
          }
        }
      }
    } else if (p.alive && dist(b, p) < p.radius + 3) {
      p.hp -= b.damage;
      b.life = 0;
      if (p.hp <= 0) {
        p.hp = 0;
        p.alive = false;
      }
    }
  }

  state.bullets = state.bullets.filter(
    (b) => b.life > 0 && b.x >= 0 && b.x <= WORLD.width && b.y >= 0 && b.y <= WORLD.height,
  );
}

function updateZone(dt) {
  if (state.zoneRadius > 90) {
    state.zoneRadius -= dt * 6;
    state.zoneLevel = Math.max(1, Math.round((320 - state.zoneRadius) / 35) + 1);
  }

  const center = { x: WORLD.width / 2, y: WORLD.height / 2 };
  const p = state.player;

  if (p.alive && dist(p, center) > state.zoneRadius) {
    p.hp = Math.max(0, p.hp - dt * 9);
    if (p.hp === 0) p.alive = false;
  }

  for (const bot of state.bots) {
    if (!bot.alive) continue;
    if (dist(bot, center) > state.zoneRadius) {
      bot.hp -= dt * 11;
      if (bot.hp <= 0) bot.alive = false;
    }
  }
}

function updateGame(dt) {
  if (state.done) return;

  state.elapsed += dt;
  handleInput(dt);
  updateBots(dt);
  updateBullets(dt);
  updateZone(dt);

  const livingBots = state.bots.filter((bot) => bot.alive).length;
  const alive = livingBots + (state.player.alive ? 1 : 0);

  hpValue.textContent = Math.ceil(state.player.hp);
  ammoValue.textContent = state.player.ammo;
  aliveValue.textContent = alive;
  zoneValue.textContent = state.zoneLevel;

  if (!state.player.alive) {
    state.done = true;
    state.winner = 'Defeat';
  } else if (livingBots === 0) {
    state.done = true;
    state.winner = 'Victory';
  }

  if (state.done) {
    message.textContent = `${state.winner}! Kills: ${state.player.kills}`;
    restartBtn.hidden = false;
  } else {
    message.textContent = `Survive the zone · ${livingBots} enemies left`;
  }
}

function draw() {
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);

  const centerX = WORLD.width / 2;
  const centerY = WORLD.height / 2;

  // danger outside zone
  ctx.fillStyle = 'rgba(255, 60, 96, 0.12)';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(centerX, centerY, state.zoneRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // zone ring
  ctx.strokeStyle = 'rgba(110, 240, 208, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(centerX, centerY, state.zoneRadius, 0, Math.PI * 2);
  ctx.stroke();

  // player
  const p = state.player;
  if (p.alive) {
    const angle = Math.atan2(mouse.y - p.y, mouse.x - p.x);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    ctx.fillStyle = '#5fffd4';
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f2930';
    ctx.fillRect(0, -3, 14, 6);
    ctx.restore();
  }

  // bots
  for (const bot of state.bots) {
    if (!bot.alive) continue;
    ctx.fillStyle = '#ff5b78';
    ctx.beginPath();
    ctx.arc(bot.x, bot.y, bot.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // bullets
  ctx.fillStyle = '#fefefe';
  for (const b of state.bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  updateGame(dt);
  draw();
  requestAnimationFrame(loop);
}

window.addEventListener('keydown', (e) => keys.add(e.key.toLowerCase()));
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - rect.left) / rect.width) * WORLD.width;
  mouse.y = ((e.clientY - rect.top) / rect.height) * WORLD.height;
});
canvas.addEventListener('mousedown', () => (mouse.firing = true));
canvas.addEventListener('mouseup', () => (mouse.firing = false));
canvas.addEventListener('mouseleave', () => (mouse.firing = false));

restartBtn.addEventListener('click', () => {
  state = createState();
  restartBtn.hidden = true;
  message.textContent = 'New match started.';
});

message.textContent = 'Drop in and survive.';
requestAnimationFrame(loop);
