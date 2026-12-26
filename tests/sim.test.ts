import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NavGrid, type P2 } from '../src/sim/navgrid.ts';
import { goTo, makeAgent, stepAgents, setPose } from '../src/sim/agents.ts';

/** Sân 20x20, có 1 bức tường chắn giữa (chừa khe hở), 1 cột tròn và 1 nền cao có bậc thềm. */
function yard(): NavGrid {
  const g = new NavGrid(-10, -10, 10, 10, 0.25);
  g.floorRect(5, -5, 3, 3, 1.0); // nền cao 1m ở góc
  g.ramp(5, -1.2, 1, 0.8, 1.0, 0); // bậc thềm phía +z của nền, từ 1m xuống 0
  g.rect(-3, 0, 7, 0.15); // tường từ x=-10..4 (sát mép trái), khe hở duy nhất x>4
  g.circle(-5, 5, 0.5);
  g.finalize(0.3);
  return g;
}

const segmentClear = (g: NavGrid, a: P2, b: P2) => g.lineOfSight(a, b);

test('A*: đi vòng qua khe hở của tường, mọi đoạn đều không xuyên vật cản', () => {
  const g = yard();
  const from = { x: -6, z: -4 };
  const to = { x: -6, z: 4 };
  const path = g.findPath(from, to)!;
  assert.ok(path, 'phải tìm được đường');
  let prev = from;
  for (const p of path) {
    assert.ok(segmentClear(g, prev, p), `đoạn ${JSON.stringify(prev)}→${JSON.stringify(p)} xuyên vật cản`);
    prev = p;
  }
  assert.ok(path.some((p) => p.x > 4), 'phải đi qua khe hở bên phải');
});

test('Không leo thẳng lên nền cao — phải đi bằng bậc thềm', () => {
  const g = yard();
  // từ phía -x của nền, đích nằm trên nền
  const path = g.findPath({ x: 0, z: -5 }, { x: 5, z: -5 })!;
  assert.ok(path);
  let prev = { x: 0, z: -5 };
  for (const p of path) {
    assert.ok(g.lineOfSight(prev, p));
    prev = p;
  }
  // phải ghé vùng bậc thềm (z > -2)
  assert.ok(path.some((p) => p.z > -2.2), 'đường phải đi qua bậc thềm');
  assert.equal(g.canStep(1.9, -5, 2.1, -5), false, 'mép nền cao 1m không bước qua được');
});

test('Vật cản được phình theo bán kính người (thân người không chạm cột)', () => {
  const g = yard();
  assert.equal(g.walkable(-5, 5.7), false, 'cách tâm cột 0.7m < 0.5+0.3 ⇒ chặn');
  assert.equal(g.walkable(-5, 6.0), true);
});

test('Mô phỏng: người đi tới đích, không bao giờ đứng trong ô bị chặn, không chồng lên nhau', () => {
  const g = yard();
  const agents = Array.from({ length: 8 }, (_, i) => makeAgent('a' + i, 'npc', -7 + i * 0.7, -6));
  agents.forEach((a, i) => goTo(a, g, { x: -6 + (i % 4) * 0.8, z: 6 + Math.floor(i / 4) * 0.8 }));
  let minSep = Infinity;
  for (let step = 0; step < 60 * 60; step++) {
    stepAgents(agents, g, 1 / 60);
    for (const a of agents) assert.ok(g.walkable(a.x, a.z) || a.snap || a.leaving, `${a.id} lọt vào vật cản tại ${a.x.toFixed(2)},${a.z.toFixed(2)}`);
    if (step > 600)
      for (let i = 0; i < agents.length; i++)
        for (let j = i + 1; j < agents.length; j++) minSep = Math.min(minSep, Math.hypot(agents[i].x - agents[j].x, agents[i].z - agents[j].z));
  }
  const arrived = agents.filter((a) => a.pose === 'idle' && a.z > 4).length;
  assert.ok(arrived >= 7, `chỉ ${arrived}/8 người tới nơi`);
  assert.ok(minSep > 0.4, `hai người chồng lên nhau (cách ${minSep.toFixed(2)}m)`);
});

test('Bước cuối lên bồ đoàn (snap) rồi ngồi; người khác né người đang ngồi', () => {
  const g = new NavGrid(-5, -5, 5, 5, 0.25);
  g.circle(0, 0, 0.34); // bồ đoàn
  g.finalize(0.3);
  const sitter = makeAgent('s', 'npc', 0, -2);
  goTo(sitter, g, { x: 0, z: -0.9 }, { snap: { x: 0, z: 0, y: 0 }, yaw: 0, onArrive: (a) => setPose(a, 'sit') });
  for (let i = 0; i < 600; i++) stepAgents([sitter], g, 1 / 60);
  assert.equal(sitter.pose, 'sit');
  assert.ok(Math.hypot(sitter.x, sitter.z) < 0.05, 'ngồi đúng giữa bồ đoàn');

  const walker = makeAgent('w', 'npc', 0, -3);
  goTo(walker, g, { x: 0, z: 3 });
  let closest = Infinity;
  for (let i = 0; i < 900; i++) {
    stepAgents([sitter, walker], g, 1 / 60);
    closest = Math.min(closest, Math.hypot(walker.x, walker.z));
  }
  assert.ok(closest >= 0.6, `đi đè qua người đang ngồi (cách ${closest.toFixed(2)}m)`);
  assert.ok(walker.z > 2.5, 'vẫn tới được đích');
  assert.ok(Math.hypot(sitter.x, sitter.z) < 0.05, 'người ngồi không bị đẩy');
});

test('Đám đông: khách vào chùa, giữ chỗ không trùng, ngồi đúng bồ đoàn, rồi ra về', async () => {
  const { Crowd } = await import('../src/sim/crowd.ts');
  const { createRng } = await import('../src/lib/rng.ts');
  const g = new NavGrid(-15, -15, 15, 25, 0.25);
  g.rect(0, -6, 1.6, 0.6); // bàn lễ
  const spots: import('../src/sim/navrec.ts').Spot[] = [
    { kind: 'gate', x: 0, z: 20, yaw: Math.PI },
    { kind: 'view', x: 8, z: 10, yaw: 0 },
    { kind: 'entry', x: 0, z: 4, yaw: Math.PI },
    { kind: 'offer', x: 0, z: -4.5, yaw: Math.PI },
    { kind: 'pray', x: -1, z: -4.5, yaw: Math.PI },
    { kind: 'donate', x: 3, z: -4.5, yaw: Math.PI },
  ];
  for (let i = 0; i < 4; i++) {
    const cx = i % 2 ? 1.3 : -1.3;
    const cz = -2 + Math.floor(i / 2) * 1.6;
    g.circle(cx, cz, 0.34);
    spots.push({ kind: 'cushion', x: cx, z: cz + 0.8, yaw: Math.PI, snap: { x: cx, z: cz, y: 0 } });
  }
  g.finalize(0.3);
  let spawned = 0;
  let left = 0;
  let incense = 0;
  const crowd = new Crowd(g, spots, createRng(7), 6, { spawn: () => spawned++, despawn: () => left++, act: (_a, w) => w === 'incense' && incense++ });
  crowd.populate();
  let sat = 0;
  for (let step = 0; step < 60 * 400; step++) {
    crowd.update(1 / 60);
    const holders = spots.filter((s) => s.taken).map((s) => s.taken);
    assert.equal(new Set(holders).size, holders.length, 'một người giữ 2 chỗ');
    for (const a of crowd.agents) {
      if (a.pose === 'sit') {
        sat++;
        assert.ok(spots.some((s) => s.snap && Math.hypot(s.snap.x - a.x, s.snap.z - a.z) < 0.06), 'ngồi lệch bồ đoàn');
      } else if (a.pose === 'walk' && !a.snap && !a.leaving) assert.ok(g.walkable(a.x, a.z), `${a.id} đi vào vật cản`);
    }
  }
  assert.ok(spawned >= 6, 'có khách vào');
  assert.ok(left >= 1, 'có khách ra về');
  assert.ok(incense >= 2, 'khách có dâng hương');
  assert.ok(sat > 0, 'có người ngồi thiền');
});

test('Va chạm: người đứng yên trước bàn thờ không bị người đi tới đẩy đi', () => {
  const g = new NavGrid(-6, -6, 6, 6, 0.25);
  g.finalize(0.3);
  const me = makeAgent('me', 'player', 0, 0);
  setPose(me, 'idle');
  const others = Array.from({ length: 4 }, (_, i) => makeAgent('n' + i, 'npc', -0.6 + i * 0.4, -4));
  // ai cũng muốn đi thẳng qua đúng chỗ người chơi đang đứng
  others.forEach((a, i) => goTo(a, g, { x: -0.3 + i * 0.2, z: 4 }));
  const all = [me, ...others];
  for (let k = 0; k < 60 * 20; k++) stepAgents(all, g, 1 / 60);
  assert.ok(Math.hypot(me.x, me.z) < 0.05, `người đứng yên bị đẩy ${Math.hypot(me.x, me.z).toFixed(2)} m`);
  for (const a of others) assert.ok(a.z > 3, `${a.id} không đi vòng qua được (z=${a.z.toFixed(2)})`);
  // và không ai chồng lên ai
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) assert.ok(Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z) >= all[i].r + all[j].r - 0.02);
});
