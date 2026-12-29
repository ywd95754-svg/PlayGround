(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('world');
  const ctx = canvas.getContext('2d');
  const ui = {
    start: $('start-screen'), shop: $('shop-screen'), pause: $('pause-screen'),
    map: $('map-screen'), end: $('end-screen'), zone: $('zone-name'), clock: $('clock'),
    hint: $('interaction-hint'), toast: $('toast')
  };
  const W = 2600, H = 1900, TAU = Math.PI * 2;
  const diffInfo = {
    scout: { label: 'SCOUT', hp: .72, damage: .65, speed: .82, count: .78 },
    survivor: { label: 'SURVIVOR', hp: 1, damage: 1, speed: 1, count: 1 },
    nightmare: { label: 'NIGHTMARE', hp: 1.65, damage: 1.65, speed: 1.16, count: 1.3 }
  };
  const guns = [
    { name: 'SERVICE PISTOL', type: 'SEMI-AUTO · 9MM', price: 0, damage: 28, rate: .28, mag: 12, reserve: 48, range: 520, spread: .045, color: '#f0d477' },
    { name: 'FRONTIER SMG', type: 'FULL AUTO · .45 ACP', price: 270, damage: 15, rate: .105, mag: 30, reserve: 90, range: 440, spread: .105, color: '#eaa15a' },
    { name: 'PUMP SHOTGUN', type: 'PUMP · 12 GAUGE', price: 390, damage: 13, rate: .72, mag: 6, reserve: 30, range: 300, spread: .32, pellets: 7, color: '#f4bc68' },
    { name: 'HUNTER RIFLE', type: 'BOLT ACTION · .308', price: 520, damage: 76, rate: .85, mag: 5, reserve: 25, range: 780, spread: .018, color: '#e9df9e' }
  ];
  const upgrades = [
    { id: 'armor', name: 'REINFORCED LINER', type: 'PLAYER UPGRADE', price: 180, detail: 'Take 15% less damage', once: true },
    { id: 'vitality', name: 'FIELD MEDKIT', type: 'PLAYER UPGRADE', price: 140, detail: '+35 maximum health', once: true },
    { id: 'damage', name: 'HARDENED ROUNDS', type: 'WEAPON UPGRADE', price: 220, detail: '+20% weapon damage', once: true },
    { id: 'speed', name: 'TRAIL RUNNERS', type: 'PLAYER UPGRADE', price: 160, detail: '+12% movement speed', once: true },
    { id: 'ammo', name: 'AMMO CRATE', type: 'SUPPLY', price: 55, detail: 'Refill all weapon reserves', once: false }
  ];
  const regions = [
    { name: 'CAMP HAVEN', x: 290, y: 310, r: 350, color: '#586448' },
    { name: 'DUSTLANDS', x: 970, y: 510, r: 560, color: '#9a7951' },
    { name: 'IRON RIDGE', x: 1930, y: 410, r: 570, color: '#777668' },
    { name: 'MIREWOOD', x: 570, y: 1430, r: 560, color: '#506752' },
    { name: 'OLD TOWN', x: 1880, y: 1440, r: 620, color: '#77715d' }
  ];
  let vw = innerWidth, vh = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  let camera = { x: 0, y: 0 }, player, enemies = [], bullets = [], enemyShots = [], pickups = [], props = [];
  let keys = {}, pointer = { x: vw / 2, y: vh / 2, down: false }, touch = { x: 0, y: 0, fire: false }, joyPointer = null;
  let running = false, paused = false, dead = false, difficulty = 'scout', selectedDifficulty = 'scout';
  let kills = 0, cash = 350, xp = 0, level = 1, elapsed = 0, last = 0, spawnTimer = 0, shotTimer = 0, reloadTimer = 0, toastTimer = 0, selectedTab = 'buy';
  let owned = [true, false, false, false], currentGun = 0, ammo = [], upgradesOwned = {}, damageBonus = 1, armorBonus = 1, speedBonus = 1, maxHealth = 100;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function resize() {
    vw = innerWidth; vh = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  addEventListener('resize', resize); resize();
  function makeWorld() {
    props = [];
    for (let i = 0; i < 250; i++) {
      let x = rand(40, W - 40), y = rand(40, H - 40);
      if (Math.hypot(x - 290, y - 310) < 190) continue;
      let region = regions.reduce((a, b) => Math.hypot(x - b.x, y - b.y) < Math.hypot(x - a.x, y - a.y) ? b : a);
      props.push({ x, y, size: rand(9, 25), type: region.name === 'MIREWOOD' ? 'tree' : Math.random() < .6 ? 'rock' : 'scrub', tone: Math.floor(rand(0, 3)) });
    }
  }
  makeWorld();
  function newGame() {
    difficulty = selectedDifficulty; const di = diffInfo[difficulty];
    player = { x: 290, y: 310, r: 14, health: 100, stamina: 100, angle: 0, hurt: 0, invuln: 0 };
    enemies = []; bullets = []; enemyShots = []; pickups = []; kills = 0; cash = 350; xp = 0; level = 1; elapsed = 0; spawnTimer = 1.4; shotTimer = 0; reloadTimer = 0;
    owned = [true, false, false, false]; currentGun = 0; ammo = guns.map(g => ({ clip: g.mag, reserve: g.reserve })); upgradesOwned = {}; maxHealth = 100; damageBonus = 1; armorBonus = 1; speedBonus = 1;
    running = true; paused = false; dead = false; ui.start.classList.remove('visible'); ui.end.classList.remove('visible'); ui.pause.classList.remove('visible'); ui.shop.classList.remove('visible'); ui.map.classList.remove('visible');
    for (let i = 0; i < Math.round(7 * di.count); i++) spawnEnemy(true);
    updateHud(); toast('CLEAR THE OUTPOST · ELIMINATE 8 HOSTILES');
  }
  function spawnEnemy(initial = false) {
    const angle = rand(0, TAU), radius = initial ? rand(310, 700) : rand(480, 760);
    const x = clamp(player.x + Math.cos(angle) * radius, 45, W - 45), y = clamp(player.y + Math.sin(angle) * radius, 45, H - 45);
    const roll = Math.random(); let type = roll < .46 ? 'raider' : roll < .73 ? 'crawler' : roll < .9 ? 'brute' : 'spitter';
    const data = { raider: [40, 48, 17, 18, '#c2704d'], crawler: [26, 73, 13, 12, '#a8a35d'], brute: [120, 27, 24, 31, '#8a574b'], spitter: [58, 35, 16, 15, '#70a078'] }[type];
    const di = diffInfo[difficulty]; enemies.push({ x, y, type, hp: data[0] * di.hp, maxHp: data[0] * di.hp, speed: data[1] * di.speed, r: data[2], damage: data[3] * di.damage, color: data[4], attack: rand(.4, 1.5), ranged: type === 'spitter', hit: 0, wander: rand(0, TAU), seed: Math.random() * TAU });
  }
  function regionAt(x, y) {
    return regions.reduce((a, b) => Math.hypot(x - b.x, y - b.y) < Math.hypot(x - a.x, y - a.y) ? b : a).name;
  }
  function showEnd(victory) {
    running = false; paused = false; dead = !victory; ui.end.classList.add('visible');
    $('end-kicker').textContent = victory ? 'CONTRACT COMPLETE / EXPEDITION REPORT' : 'SIGNAL LOST / EXPEDITION REPORT';
    $('end-title').innerHTML = victory ? 'FRONTIER <em>SECURED</em>' : 'THE FRONTIER <em>CLAIMS YOU</em>';
    $('end-copy').textContent = victory ? 'The outpost is clear. For now, the road is yours.' : 'You fought hard. The wilds remain unforgiving.';
    $('end-kills').textContent = kills; $('end-money').textContent = cash; $('end-difficulty').textContent = diffInfo[difficulty].label;
  }
  function toast(text) { ui.toast.textContent = text; ui.toast.classList.add('show'); toastTimer = 2.8; }
  function updateHud() {
    if (!player) return;
    $('health-fill').style.width = `${100 * player.health / maxHealth}%`; $('health-text').textContent = Math.ceil(player.health);
    $('stamina-fill').style.width = `${Math.ceil(player.stamina)}%`; $('stamina-text').textContent = Math.ceil(player.stamina);
    $('money').textContent = cash; $('kills-count').textContent = `${Math.min(kills, 8)} / 8`; $('mission-progress').style.width = `${Math.min(100, kills / 8 * 100)}%`;
    $('level').textContent = String(level).padStart(2, '0'); $('xp-fill').style.width = `${xp}%`; $('xp-label').textContent = `${xp} / 100 XP`;
    const g = guns[currentGun], a = ammo[currentGun]; $('weapon-name').textContent = g.name; $('weapon-type').textContent = g.type;
    $('ammo-count').innerHTML = `${a.clip}<span>/</span>${a.reserve}`; $('weapon-number').textContent = String(currentGun + 1).padStart(2, '0');
    ui.zone.textContent = regionAt(player.x, player.y); $('clock').textContent = `DAY 01 · ${String(8 + Math.floor(elapsed / 90)).padStart(2, '0')}:${String(Math.floor(elapsed * 2 % 60)).padStart(2, '0')}`;
  }
  function reload() {
    if (!running || paused || reloadTimer > 0) return;
    const a = ammo[currentGun], g = guns[currentGun]; if (a.clip === g.mag || a.reserve <= 0) return;
    reloadTimer = currentGun === 2 ? 1.25 : currentGun === 3 ? 1.7 : 1.1; $('reload-indicator').classList.add('visible');
  }
  function shoot() {
    if (shotTimer > 0 || reloadTimer > 0) return;
    const g = guns[currentGun], a = ammo[currentGun]; if (!a.clip) { reload(); return; }
    a.clip--; shotTimer = g.rate; const ang = player.angle, count = g.pellets || 1;
    for (let i = 0; i < count; i++) {
      const theta = ang + rand(-g.spread, g.spread), muzzle = player.r + 10;
      bullets.push({ x: player.x + Math.cos(theta) * muzzle, y: player.y + Math.sin(theta) * muzzle, vx: Math.cos(theta) * 780, vy: Math.sin(theta) * 780, damage: g.damage * damageBonus, life: g.range / 780, color: g.color });
    }
    player.stamina = Math.max(0, player.stamina - .15); updateHud();
  }
  function damagePlayer(amount) {
    if (player.invuln > 0) return;
    player.health = Math.max(0, player.health - amount * armorBonus); player.hurt = .2; player.invuln = .24;
    if (player.health <= 0) showEnd(false); updateHud();
  }
  function update(dt) {
    if (toastTimer > 0 && (toastTimer -= dt) <= 0) ui.toast.classList.remove('show');
    if (!running || paused) return;
    elapsed += dt; shotTimer = Math.max(0, shotTimer - dt); player.hurt = Math.max(0, player.hurt - dt); player.invuln = Math.max(0, player.invuln - dt);
    if (reloadTimer > 0 && (reloadTimer -= dt) <= 0) { const g = guns[currentGun], a = ammo[currentGun], n = Math.min(g.mag - a.clip, a.reserve); a.clip += n; a.reserve -= n; $('reload-indicator').classList.remove('visible'); updateHud(); }
    const mouseWorld = { x: camera.x + pointer.x, y: camera.y + pointer.y };
    player.angle = Math.atan2(mouseWorld.y - player.y, mouseWorld.x - player.x);
    let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + touch.x;
    let my = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + touch.y;
    const mag = Math.hypot(mx, my); if (mag > 1) { mx /= mag; my /= mag; }
    const sprint = (keys.ShiftLeft || keys.ShiftRight) && player.stamina > 1 && mag > 0;
    const baseSpeed = (sprint ? 245 : 170) * speedBonus; player.x = clamp(player.x + mx * baseSpeed * dt, 28, W - 28); player.y = clamp(player.y + my * baseSpeed * dt, 28, H - 28);
    player.stamina = clamp(player.stamina + (sprint ? -32 : 20) * dt, 0, 100);
    const fire = pointer.down || touch.fire || keys.Space; if (fire) shoot();
    spawnTimer -= dt; const maxEnemies = Math.round(12 * diffInfo[difficulty].count);
    if (spawnTimer <= 0 && enemies.length < maxEnemies) { spawnEnemy(); spawnTimer = rand(1.7, 3.2); }
    for (const e of enemies) {
      e.attack -= dt; e.hit = Math.max(0, e.hit - dt); const dx = player.x - e.x, dy = player.y - e.y, d = Math.max(1, Math.hypot(dx, dy));
      if (e.ranged) {
        if (d > 260) { e.x += dx / d * e.speed * dt; e.y += dy / d * e.speed * dt; }
        if (d < 560 && e.attack <= 0) { enemyShots.push({ x: e.x, y: e.y, vx: dx / d * 260, vy: dy / d * 260, life: 3, damage: e.damage, color: '#a4d48a' }); e.attack = 1.6; }
      } else if (d > e.r + player.r + 4) {
        const wiggle = Math.sin(elapsed * 2 + e.seed) * .17; e.x += (dx / d + wiggle) * e.speed * dt; e.y += (dy / d - wiggle) * e.speed * dt;
      } else if (e.attack <= 0) { damagePlayer(e.damage); e.attack = e.type === 'brute' ? 1.25 : .85; }
    }
    for (const b of bullets) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; for (const e of enemies) if (b.life > 0 && Math.hypot(b.x - e.x, b.y - e.y) < e.r + 4) { e.hp -= b.damage; e.hit = .12; b.life = 0; if (e.hp <= 0) { e.dead = true; kills++; cash += e.type === 'brute' ? 32 : 20; xp += 25; if (xp >= 100) { xp -= 100; level++; maxHealth += 5; player.health = Math.min(maxHealth, player.health + 20); toast(`LEVEL UP · RANGER LEVEL ${level}`); } if (Math.random() < .23) pickups.push({ x: e.x, y: e.y, type: Math.random() < .55 ? 'scrap' : 'med', life: 25 }); } break; } }
    enemies = enemies.filter(e => !e.dead); bullets = bullets.filter(b => b.life > 0 && b.x > 0 && b.x < W && b.y > 0 && b.y < H);
    for (const b of enemyShots) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; if (Math.hypot(b.x - player.x, b.y - player.y) < player.r + 5) { damagePlayer(b.damage); b.life = 0; } }
    enemyShots = enemyShots.filter(b => b.life > 0);
    for (const p of pickups) { p.life -= dt; if (Math.hypot(p.x - player.x, p.y - player.y) < 27) { if (p.type === 'scrap') { cash += 35; toast('+35 SCRAP'); } else { player.health = Math.min(maxHealth, player.health + 25); toast('FIELD MEDKIT · +25 HEALTH'); } p.life = 0; updateHud(); } }
    pickups = pickups.filter(p => p.life > 0);
    const traderNear = Math.hypot(player.x - 290, player.y - 310) < 95; ui.hint.classList.toggle('visible', traderNear);
    camera.x = clamp(player.x - vw / 2, 0, Math.max(0, W - vw)); camera.y = clamp(player.y - vh / 2, 0, Math.max(0, H - vh));
    updateHud();
    if (kills >= 8) { cash += 250; updateHud(); showEnd(true); }
  }
  function draw() {
    ctx.clearRect(0, 0, vw, vh); ctx.save(); ctx.translate(-camera.x, -camera.y);
    const palette = { 'CAMP HAVEN': '#536348', DUSTLANDS: '#8b704b', 'IRON RIDGE': '#68695f', MIREWOOD: '#435f4b', 'OLD TOWN': '#726b55' };
    ctx.fillStyle = '#72694e'; ctx.fillRect(0, 0, W, H);
    for (const r of regions) { ctx.fillStyle = palette[r.name]; ctx.globalAlpha = .68; ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r * 1.1, r.r * .76, -.18, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    // Dust tracks and subtle ground grain
    ctx.strokeStyle = '#d3bd8a18'; ctx.lineWidth = 34; ctx.beginPath(); ctx.moveTo(290, 310); ctx.bezierCurveTo(650, 400, 900, 600, 1270, 790); ctx.bezierCurveTo(1580, 1000, 1770, 1240, 1880, 1440); ctx.stroke();
    ctx.strokeStyle = '#dfd1a51b'; ctx.lineWidth = 2;
    for (let i = 0; i < 220; i++) { const x = (i * 197 + 41) % W, y = (i * 311 + 77) % H; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 5 + i % 9, y - 2); ctx.stroke(); }
    for (const p of props) drawProp(p);
    drawCamp();
    for (const p of pickups) { ctx.fillStyle = p.type === 'med' ? '#d8755b' : '#e3d17a'; ctx.beginPath(); ctx.arc(p.x, p.y, 7 + Math.sin(elapsed * 6) * 1.5, 0, TAU); ctx.fill(); ctx.strokeStyle = '#fff8'; ctx.stroke(); }
    for (const b of bullets) { ctx.fillStyle = b.color; ctx.shadowColor = b.color; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, TAU); ctx.fill(); ctx.shadowBlur = 0; }
    for (const b of enemyShots) { ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, TAU); ctx.fill(); }
    for (const e of enemies) drawEnemy(e);
    if (player) drawPlayer();
    ctx.restore(); drawMinimap();
  }
  function drawProp(p) {
    ctx.save(); ctx.translate(p.x, p.y); const shades = ['#313b2c', '#404735', '#625a41']; ctx.fillStyle = shades[p.tone];
    if (p.type === 'tree') { ctx.fillRect(-3, 2, 6, p.size); ctx.beginPath(); ctx.arc(0, 0, p.size, 0, TAU); ctx.fill(); ctx.fillStyle = '#60734d'; ctx.beginPath(); ctx.arc(-p.size * .25, -p.size * .23, p.size * .56, 0, TAU); ctx.fill(); }
    else if (p.type === 'rock') { ctx.beginPath(); ctx.moveTo(-p.size, 3); ctx.lineTo(-p.size * .55, -p.size * .65); ctx.lineTo(p.size * .5, -p.size); ctx.lineTo(p.size, 0); ctx.lineTo(p.size * .65, p.size * .5); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#b1a17c30'; ctx.fillRect(-p.size * .4, -p.size * .4, p.size * .8, 2); }
    else { ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * .48, .3, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  function drawCamp() {
    ctx.fillStyle = '#171d17aa'; ctx.beginPath(); ctx.arc(290, 310, 116, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c9d07788'; ctx.setLineDash([6, 8]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(290, 310, 112, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    // trader shelter
    ctx.fillStyle = '#473b2b'; ctx.fillRect(240, 280, 82, 50); ctx.fillStyle = '#9b7650'; ctx.beginPath(); ctx.moveTo(230, 284); ctx.lineTo(279, 250); ctx.lineTo(334, 284); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e0cf94'; ctx.fillRect(265, 300, 17, 30); ctx.fillStyle = '#d4e66a'; ctx.beginPath(); ctx.arc(290, 271, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e4dfc8'; ctx.font = 'bold 12px Arial'; ctx.textAlign = 'center'; ctx.fillText('CAMP HAVEN', 290, 222);
    ctx.fillStyle = '#d4e66a'; ctx.font = '10px monospace'; ctx.fillText('TRADER  ·  E', 290, 240);
  }
  function drawPlayer() {
    ctx.save(); ctx.translate(player.x, player.y); ctx.rotate(player.angle);
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.ellipse(0, 8, 13, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = player.hurt > 0 ? '#fff' : '#c6b78a'; ctx.beginPath(); ctx.arc(0, 0, player.r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#44583e'; ctx.beginPath(); ctx.arc(-2, -2, 10, 0, TAU); ctx.fill();
    ctx.fillStyle = '#24271e'; ctx.fillRect(3, -4, 17, 7); ctx.fillStyle = '#c9b477'; ctx.fillRect(14, -2, 11, 3);
    ctx.restore();
    ctx.fillStyle = '#151a14'; ctx.fillRect(player.x - 18, player.y - 28, 36, 4); ctx.fillStyle = '#d4e66a'; ctx.fillRect(player.x - 18, player.y - 28, 36 * player.health / maxHealth, 4);
  }
  function drawEnemy(e) {
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(Math.atan2(player.y - e.y, player.x - e.x));
    ctx.fillStyle = '#1119'; ctx.beginPath(); ctx.ellipse(0, 7, e.r + 3, e.r * .56, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = e.hit > 0 ? '#fff' : e.color; ctx.beginPath(); ctx.arc(0, 0, e.r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#28251e'; ctx.fillRect(3, -e.r * .42, e.r + (e.ranged ? 12 : 4), 5); ctx.fillStyle = '#d9d4a9'; ctx.fillRect(e.r * .38, -5, 3, 3); ctx.fillRect(e.r * .38, 2, 3, 3);
    ctx.restore();
    if (e.hp < e.maxHp) { ctx.fillStyle = '#161a15'; ctx.fillRect(e.x - e.r, e.y - e.r - 9, e.r * 2, 3); ctx.fillStyle = '#d46b4f'; ctx.fillRect(e.x - e.r, e.y - e.r - 9, e.r * 2 * e.hp / e.maxHp, 3); }
  }
  function drawMinimap() {
    if (!player) return;
    const x = vw - 188, y = 82, w = 166, h = 108; ctx.save(); ctx.fillStyle = '#0c120dcc'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = '#d4e66a88'; ctx.strokeRect(x, y, w, h);
    for (const r of regions) { ctx.fillStyle = ({ 'CAMP HAVEN': '#99a46c', DUSTLANDS: '#a98b5f', 'IRON RIDGE': '#85877c', MIREWOOD: '#55765a', 'OLD TOWN': '#93866b' })[r.name]; ctx.globalAlpha = .66; ctx.beginPath(); ctx.arc(x + r.x / W * w, y + r.y / H * h, Math.max(5, r.r / W * w * .4), 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    for (const e of enemies) { ctx.fillStyle = '#dc7657'; ctx.fillRect(x + e.x / W * w - 1, y + e.y / H * h - 1, 3, 3); }
    ctx.fillStyle = '#e5f67c'; ctx.beginPath(); ctx.arc(x + player.x / W * w, y + player.y / H * h, 3, 0, TAU); ctx.fill(); ctx.fillStyle = '#b9bca9'; ctx.font = '8px monospace'; ctx.fillText('SECTOR 09', x + 7, y + h - 7); ctx.restore();
  }
  function togglePause() { if (!running || dead) return; paused = !paused; ui.pause.classList.toggle('visible', paused); $('pause-difficulty').textContent = diffInfo[difficulty].label; $('pause-kills').textContent = kills; $('pause-scrap').textContent = cash; }
  function closeModals() { if (ui.shop.classList.contains('visible')) { ui.shop.classList.remove('visible'); paused = false; return; } if (ui.map.classList.contains('visible')) { ui.map.classList.remove('visible'); paused = false; return; } if (ui.pause.classList.contains('visible')) togglePause(); }
  function openShop() { if (!running || paused) return; if (Math.hypot(player.x - 290, player.y - 310) > 125) { toast('TRADER IS AT CAMP HAVEN · FOLLOW THE MAP'); return; } paused = true; ui.shop.classList.add('visible'); selectedTab = 'buy'; document.querySelectorAll('[data-shop-tab]').forEach((b, i) => b.classList.toggle('selected', i === 0)); drawShop(); }
  function drawShop() {
    const list = $('shop-list'); list.innerHTML = ''; document.querySelectorAll('.shop-money').forEach(e => e.textContent = cash);
    const entries = selectedTab === 'buy' ? [
      ...guns.slice(1).map((g, i) => ({ kind: 'gun', index: i + 1, name: g.name, type: g.type, detail: `${g.damage} DMG · ${g.mag} ROUND MAGAZINE`, price: g.price, owned: owned[i + 1] })),
      ...upgrades.map(u => ({ kind: 'upgrade', id: u.id, name: u.name, type: u.type, detail: u.detail, price: u.price, owned: !!upgradesOwned[u.id], once: u.once }))
    ] : [
      ...guns.slice(1).map((g, i) => ({ kind: 'sellgun', index: i + 1, name: g.name, type: 'WEAPON BUYBACK', detail: owned[i + 1] ? 'Sell owned weapon for half its value' : 'Not in your pack', price: Math.floor(g.price * .5), owned: !owned[i + 1] })),
      { kind: 'sellammo', name: 'SPARE AMMO', type: 'SUPPLY BUYBACK', detail: 'Trade 20 reserve rounds for scrap', price: 18, owned: ammo.every((a, i) => !owned[i] || a.reserve < 20) }
    ];
    for (const item of entries) {
      const row = document.createElement('article'); row.className = 'shop-item';
      const icon = document.createElement('div'); icon.className = 'item-icon'; icon.textContent = item.kind.includes('gun') ? '⌁' : item.kind === 'upgrade' ? '✧' : '▣';
      const copy = document.createElement('div'); copy.className = 'item-copy'; copy.innerHTML = `<b>${item.name}</b><small>${item.type}</small><p>${item.detail}</p>`;
      const button = document.createElement('button'); button.className = 'item-action';
      const blocked = item.owned || cash < item.price; button.disabled = blocked;
      button.innerHTML = item.owned ? (selectedTab === 'buy' ? 'OWNED' : 'UNAVAILABLE') : `<span class="item-price">¢ ${item.price}</span><small>${selectedTab === 'buy' ? 'ACQUIRE' : 'SELL'}</small>`;
      button.addEventListener('click', () => {
        if (item.kind === 'gun') { cash -= item.price; owned[item.index] = true; ammo[item.index].reserve += guns[item.index].reserve; toast(`${item.name} ADDED TO PACK`); }
        else if (item.kind === 'upgrade') {
          cash -= item.price; upgradesOwned[item.id] = true;
          if (item.id === 'armor') armorBonus = .85; if (item.id === 'vitality') { maxHealth += 35; player.health += 35; } if (item.id === 'damage') damageBonus = 1.2; if (item.id === 'speed') speedBonus = 1.12;
          if (item.id === 'ammo') ammo.forEach((a, i) => { a.reserve += guns[i].reserve; }); toast(`${item.name} ACQUIRED`);
        } else if (item.kind === 'sellgun') { cash += item.price; owned[item.index] = false; if (currentGun === item.index) equip(0); toast(`SOLD FOR ${item.price} SCRAP`); }
        else if (item.kind === 'sellammo') { let remaining = 20; for (let i = 0; i < ammo.length && remaining; i++) { let n = Math.min(remaining, ammo[i].reserve); ammo[i].reserve -= n; remaining -= n; } cash += item.price; toast(`SOLD SPARE AMMO · +${item.price} SCRAP`); }
        updateHud(); drawShop();
      });
      row.append(icon, copy, button); list.append(row);
    }
  }
  function equip(i) { if (!owned[i]) { toast('WEAPON NOT OWNED · VISIT THE ARMORY'); return; } currentGun = i; reloadTimer = 0; $('reload-indicator').classList.remove('visible'); updateHud(); }
  function handleKey(e) {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys[e.code] = true; if (e.repeat) return;
    if (e.code === 'Escape') { if (ui.shop.classList.contains('visible') || ui.map.classList.contains('visible')) closeModals(); else togglePause(); }
    if (e.code === 'KeyE' && running && !paused) openShop(); if (e.code === 'KeyR') reload();
    if (e.code === 'KeyM' && running && !dead) { paused = !paused; ui.map.classList.toggle('visible', paused); }
    if (e.code === 'Digit1') equip(0); if (e.code === 'Digit2') equip(1); if (e.code === 'Digit3') equip(2); if (e.code === 'Digit4') equip(3);
    if (e.code === 'KeyI' && running && !paused) openShop();
    if (e.code === 'KeyJ') toast('CONTRACT: CLEAR 8 HOSTILES · REWARD 250 SCRAP');
    if (e.code === 'KeyU') { if (running && !paused) openShop(); else toast('UPGRADES AVAILABLE AT CAMP HAVEN'); }
  }
  addEventListener('keydown', handleKey); addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { keys = {}; pointer.down = false; touch.fire = false; });
  addEventListener('pointermove', e => { pointer.x = e.clientX; pointer.y = e.clientY; });
  canvas.addEventListener('pointerdown', e => { if (e.button === 0) pointer.down = true; canvas.setPointerCapture?.(e.pointerId); });
  addEventListener('pointerup', e => { if (e.button === 0) pointer.down = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  document.querySelectorAll('.difficulty').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('.difficulty').forEach(b => b.classList.remove('selected'));
    button.classList.add('selected'); selectedDifficulty = button.dataset.difficulty;
  }));
  $('start-btn').addEventListener('click', newGame);
  $('again-btn').addEventListener('click', () => { ui.end.classList.remove('visible'); newGame(); });
  $('pause-btn').addEventListener('click', togglePause); $('resume-btn').addEventListener('click', togglePause);
  $('map-btn').addEventListener('click', () => { if (!running || dead) return; paused = !paused; ui.map.classList.toggle('visible', paused); });
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', closeModals));
  document.querySelectorAll('.modal-screen').forEach(screen => screen.addEventListener('click', e => { if (e.target === screen) closeModals(); }));
  document.querySelectorAll('[data-shop-tab]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-shop-tab]').forEach(b => b.classList.remove('selected'));
    button.classList.add('selected'); selectedTab = button.dataset.shopTab; drawShop();
  }));
  document.querySelectorAll('.rail-button').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('.rail-button').forEach(b => b.classList.remove('active')); button.classList.add('active');
    if (button.dataset.panel === 'gear') openShop();
    else if (button.dataset.panel === 'missions') toast('CONTRACT: CLEAR 8 HOSTILES · REWARD 250 SCRAP');
    else if (running) openShop(); else toast('UPGRADES AVAILABLE AT CAMP HAVEN');
  }));
  const joy = $('joystick'), stick = joy.querySelector('.stick');
  function joystickMove(e) {
    const r = joy.getBoundingClientRect(), dx0 = e.clientX - (r.left + r.width / 2), dy0 = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx0, dy0), scale = len > 32 ? 32 / len : 1, dx = dx0 * scale, dy = dy0 * scale;
    touch.x = dx / 32; touch.y = dy / 32; stick.style.left = `calc(50% + ${dx}px)`; stick.style.top = `calc(50% + ${dy}px)`;
  }
  joy.addEventListener('pointerdown', e => { joyPointer = e.pointerId; joy.setPointerCapture(e.pointerId); joystickMove(e); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === joyPointer) joystickMove(e); });
  function joyEnd() { joyPointer = null; touch.x = 0; touch.y = 0; stick.style.left = '50%'; stick.style.top = '50%'; }
  joy.addEventListener('pointerup', joyEnd); joy.addEventListener('pointercancel', joyEnd);
  $('touch-fire').addEventListener('pointerdown', e => { e.preventDefault(); touch.fire = true; e.currentTarget.setPointerCapture(e.pointerId); });
  $('touch-fire').addEventListener('pointerup', () => touch.fire = false); $('touch-fire').addEventListener('pointercancel', () => touch.fire = false);
  $('touch-reload').addEventListener('pointerdown', e => { e.preventDefault(); reload(); });
  function frame(t) { const dt = Math.min(.035, (t - last) / 1000 || 0); last = t; update(dt); draw(); requestAnimationFrame(frame); }
  requestAnimationFrame(frame);
})();
