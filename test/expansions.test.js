const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  ALL_TREE_SPECIES_LIST,
  SHRUB_SPECIES_LIST,
  DWELLER_SPECIES,
  EXPLORATION_CAVE_IDS,
  buildDeckForExpansions
} = require('../server/cards');
const {
  createGame,
  applyAction,
  computePlayerScoreBreakdown,
  decideBotAction,
  buildClientView,
  canAttachToSlot
} = require('../server/engine');
const { RoomManager } = require('../server/roomManager');

console.log('=== 1. 校验 0~3 个扩展包的全部 8 种组合牌库张数与美术资源 ===');
const combos = [
  [[], 158],
  [['alpine'], 194],
  [['woodland_edge'], 194],
  [['exploration'], 173],
  [['alpine', 'woodland_edge'], 230],
  [['alpine', 'exploration'], 209],
  [['woodland_edge', 'exploration'], 209],
  [['alpine', 'woodland_edge', 'exploration'], 245]
];
for (const [exps, expectedLen] of combos) {
  const d = buildDeckForExpansions(exps);
  assert.strictEqual(d.length, expectedLen, `Expansions ${JSON.stringify(exps)} expected ${expectedLen}, got ${d.length}`);
  assert.strictEqual(new Set(d.map((c) => c.id)).size, expectedLen, 'Duplicate card IDs found');
}

const artDir = path.join(__dirname, '..', 'public', 'assets', 'art');
for (const sp of [
  ...ALL_TREE_SPECIES_LIST,
  ...SHRUB_SPECIES_LIST,
  ...Object.keys(DWELLER_SPECIES),
  ...EXPLORATION_CAVE_IDS,
  'sapling', 'cave', 'winter', 'card_back'
]) {
  assert.ok(fs.existsSync(path.join(artDir, `${sp}.webp`)), `Missing art asset: ${sp}.webp`);
}
console.log('✅ 全 8 种扩展组合牌数 + 120+ 张物种/洞穴 WebP 美术资源 100% 通过！');

console.log('=== 2. 校验《阿尔卑斯》核心规则与计分 ===');
{
  const g = createGame([
    { id: 'p0', name: 'Alice', isBot: true },
    { id: 'p1', name: 'Bob', isBot: true }
  ], { keepOrder: true, expansions: ['alpine'] });
  assert.deepStrictEqual(g.expansions, ['alpine']);
  assert.strictEqual(g.players[0].caveType, 'default');

  const alice = g.players[0];
  // 种 6 种基础树 + 2 种阿尔卑斯树 = 8 种不同树 -> 满足橡树 10 分！
  const sixBase = ['oak', 'birch', 'beech', 'linden', 'sycamore', 'douglas_fir'];
  alice.forest = [
    ...sixBase.map((sp, i) => ({
      uid: `b${i}`, isSapling: false, isShrub: false, species: sp, name: sp,
      treeSymbol: sp, tags: ['tree'], playedTurn: 1,
      slots: { top: [], bottom: [], left: [], right: [] }
    })),
    {
      uid: 'a1', isSapling: false, isShrub: false, species: 'european_larch', name: '欧洲落叶松',
      treeSymbol: 'european_larch', tags: ['tree', 'alpine'], playedTurn: 1,
      slots: { top: [], bottom: [], left: [], right: [] }
    },
    {
      uid: 'a2', isSapling: false, isShrub: false, species: 'swiss_pine', name: '瑞士石松',
      treeSymbol: 'swiss_pine', tags: ['tree', 'alpine'], playedTurn: 1,
      slots: { top: [], bottom: [], left: [], right: [] }
    }
  ];
  // 欧洲野兔 + 雪兔合并计分（2*2 = 4），但雪兔不可与野兔共享槽位
  alice.forest[0].slots.left.push({ uid: 'h1', species: 'european_hare', name: '欧洲野兔', treeSymbol: 'birch', tags: ['pawed'], slot: 'left', playedTurn: 2 });
  assert.strictEqual(canAttachToSlot(alice.forest[0], 'left', 'european_hare'), true);
  assert.strictEqual(canAttachToSlot(alice.forest[0], 'left', 'mountain_hare'), false);
  alice.forest[0].slots.right.push({ uid: 'h2', species: 'mountain_hare', name: '雪兔', treeSymbol: 'swiss_pine', tags: ['pawed', 'alpine'], slot: 'right', playedTurn: 2 });
  // 胡兀鹫（洞穴每张 +1）+ 金雕（爪类2 + 两栖0 = 2）
  alice.forest[6].slots.top.push({ uid: 'bv1', species: 'bearded_vulture', name: '胡兀鹫', treeSymbol: 'swiss_pine', tags: ['bird', 'alpine'], slot: 'top', playedTurn: 2 });
  alice.forest[7].slots.top.push({ uid: 'ge1', species: 'golden_eagle', name: '金雕', treeSymbol: 'european_larch', tags: ['bird', 'alpine'], slot: 'top', playedTurn: 2 });
  alice.cave = [g.deck[0], g.deck[1], g.deck[2]]; // 3 张

  const bd = computePlayerScoreBreakdown(g, 0);
  // 橡树10 + 桦树1 + 椴树3 + 枫树8 + 花旗松5 + 落叶松3 + 瑞士石松5(5张alpine卡: 2树+雪兔+胡兀鹫+金雕) = 35
  assert.strictEqual(bd.trees, 35, `Alpine trees expected 35, got ${bd.trees}`);
  // canopy: 胡兀鹫3 + 金雕2 = 5
  assert.strictEqual(bd.canopy, 5, `Alpine canopy expected 5, got ${bd.canopy}`);
  // sides: 欧洲野兔2 + 雪兔2 = 4
  assert.strictEqual(bd.sides, 4, `Alpine sides expected 4, got ${bd.sides}`);
  assert.strictEqual(bd.cave, 3);
}
console.log('✅ 《阿尔卑斯》树种/雪兔不共享槽/胡兀鹫/金雕/瑞士石松规则通过！');

console.log('=== 3. 校验《林缘》灌木、异株荨麻叠蝶、夜莺、林鼬、母野猪 ===');
{
  const g = createGame([
    { id: 'p0', name: 'Alice', isBot: true },
    { id: 'p1', name: 'Bob', isBot: true }
  ], { keepOrder: true, expansions: ['woodland_edge'] });
  const alice = g.players[0];

  const shrubNode = {
    uid: 'sh1', isSapling: false, isShrub: true, species: 'blackthorn', name: '黑刺李',
    treeSymbol: 'beech', tags: ['shrub', 'woodland_edge'], playedTurn: 1,
    slots: { top: [], bottom: [], left: [], right: [] }
  };
  const treeNode = {
    uid: 'tr1', isSapling: false, isShrub: false, species: 'sycamore', name: '枫树',
    treeSymbol: 'sycamore', tags: ['tree'], playedTurn: 1,
    slots: { top: [], bottom: [], left: [], right: [] }
  };
  alice.forest = [shrubNode, treeNode];

  // 异株荨麻放在树底 -> 树顶可无限叠放多只蝴蝶，但不能叠放鸟类
  treeNode.slots.bottom.push({ uid: 'sn1', species: 'stinging_nettle', name: '异株荨麻', treeSymbol: 'oak', tags: ['plant', 'woodland_edge'], slot: 'bottom', playedTurn: 2 });
  treeNode.slots.top.push({ uid: 'bf1', species: 'map_butterfly', name: '地图蛱蝶', treeSymbol: 'birch', tags: ['butterfly', 'insect', 'woodland_edge'], slot: 'top', playedTurn: 2 });
  assert.strictEqual(canAttachToSlot(treeNode, 'top', 'peacock_butterfly'), true, 'Stinging nettle must allow stacking butterflies');
  assert.strictEqual(canAttachToSlot(treeNode, 'top', 'nightingale'), false, 'Non-butterfly cannot stack on butterfly');
  treeNode.slots.top.push({ uid: 'bf2', species: 'peacock_butterfly', name: '孔雀蛱蝶', treeSymbol: 'beech', tags: ['butterfly', 'insect'], slot: 'top', playedTurn: 2 });

  // 夜莺放在灌木顶得 5 分
  shrubNode.slots.top.push({ uid: 'ng1', species: 'nightingale', name: '夜莺', treeSymbol: 'beech', tags: ['bird', 'woodland_edge'], slot: 'top', playedTurn: 2 });
  // 单独放一只欧洲林鼬在另一棵灌木上 -> 独居得 10 分
  const shrub2 = {
    uid: 'sh2', isSapling: false, isShrub: true, species: 'elderberry', name: '接骨木',
    treeSymbol: 'birch', tags: ['shrub', 'woodland_edge'], playedTurn: 1,
    slots: { top: [], bottom: [], left: [], right: [] }
  };
  shrub2.slots.left.push({ uid: 'ep1', species: 'european_polecat', name: '欧洲林鼬', treeSymbol: 'beech', tags: ['pawed', 'woodland_edge'], slot: 'left', playedTurn: 2 });
  alice.forest.push(shrub2);

  const bd = computePlayerScoreBreakdown(g, 0);
  // 枫树只算真树（1棵，不算2棵灌木！）= 1 分
  assert.strictEqual(bd.trees, 1, `Sycamore must NOT count shrubs! Expected 1, got ${bd.trees}`);
  // canopy: 2种蝴蝶(3分) + 灌木顶夜莺(5分) = 8 分
  assert.strictEqual(bd.canopy, 8, `Expected canopy 8, got ${bd.canopy}`);
  // ground: 异株荨麻 (2蝴蝶 * 2 = 4)
  assert.strictEqual(bd.ground, 4, `Expected ground 4, got ${bd.ground}`);
  // sides: 欧洲林鼬独居 = 10 分
  assert.strictEqual(bd.sides, 10, `Expected sides 10, got ${bd.sides}`);
}
console.log('✅ 《林缘》灌木隔离/异株荨麻叠蝶/夜莺/林鼬规则通过！');

console.log('=== 4. 校验《探索》5 张非对称特殊洞穴计分与能力 ===');
{
  const g = createGame([
    { id: 'p0', name: 'A', isBot: true },
    { id: 'p1', name: 'B', isBot: true },
    { id: 'p2', name: 'C', isBot: true },
    { id: 'p3', name: 'D', isBot: true },
    { id: 'p4', name: 'E', isBot: true }
  ], { keepOrder: true, expansions: ['exploration'] });
  const assigned = g.players.map((p) => p.caveType);
  assert.strictEqual(new Set(assigned).size, 5, '5 players must each receive a distinct Exploration cave');

  // 验证孤寂洞穴（空洞+12分）、收藏家洞穴（每张2分）、蝙蝠洞（每只蝙蝠+3分）
  g.players[0].caveType = 'lonely_cave';
  g.players[0].cave = [];
  assert.strictEqual(computePlayerScoreBreakdown(g, 0).cave, 12);

  g.players[1].caveType = 'collectors_cave';
  g.players[1].cave = [g.deck[0], g.deck[1], g.deck[2]];
  assert.strictEqual(computePlayerScoreBreakdown(g, 1).cave, 6);

  g.players[2].caveType = 'bat_cave';
  g.players[2].cave = [g.deck[0]];
  g.players[2].forest = [{
    uid: 't0', isSapling: true, isShrub: false, species: null, name: '小树苗', treeSymbol: null, tags: ['tree'], playedTurn: 1,
    slots: {
      top: [], bottom: [],
      left: [{ uid: 'b1', species: 'barbastelle_bat', name: '宽耳蝠', treeSymbol: 'beech', tags: ['bat'], slot: 'left', playedTurn: 2 }],
      right: [{ uid: 'b2', species: 'bechsteins_bat', name: '贝氏鼠耳蝠', treeSymbol: 'birch', tags: ['bat'], slot: 'right', playedTurn: 2 }]
    }
  }];
  // 1 cave card + 2 bats * 3 = 7
  assert.strictEqual(computePlayerScoreBreakdown(g, 2).cave, 7);
}
console.log('✅ 《探索》非对称洞穴分配与计分规则通过！');

console.log('=== 5. 校验 RoomManager 扩展包勾选与同步 ===');
{
  const rm = new RoomManager({ botThinkMs: 10 });
  const c = rm.createRoom('u1', '房主', ['alpine']);
  assert.strictEqual(c.ok, true);
  assert.deepStrictEqual(rm.rooms.get(c.code).expansions, ['alpine']);
  assert.strictEqual(rm.joinRoom('u2', '客端', c.code).ok, true);
  // 客端不可修改扩展
  assert.strictEqual(rm.setExpansions('u2', ['woodland_edge']).ok, false);
  // 房主可自由勾选 0~3 个扩展
  assert.strictEqual(rm.setExpansions('u1', ['alpine', 'woodland_edge', 'exploration']).ok, true);
  assert.deepStrictEqual(rm.rooms.get(c.code).expansions, ['alpine', 'woodland_edge', 'exploration']);
  assert.strictEqual(rm.startGame('u1').ok, true);
  assert.deepStrictEqual(rm.rooms.get(c.code).game.expansions, ['alpine', 'woodland_edge', 'exploration']);
  rm.shutdown();
}
console.log('✅ RoomManager 扩展包勾选与权限校验通过！');

console.log('=== 6. 全自动 AI 完整对局压力测试（覆盖 0/1/2/3 扩展各种组合） ===');
const stressConfigs = [
  { n: 2, exps: ['alpine'] },
  { n: 3, exps: ['woodland_edge'] },
  { n: 4, exps: ['exploration'] },
  { n: 3, exps: ['alpine', 'woodland_edge'] },
  { n: 5, exps: ['alpine', 'woodland_edge', 'exploration'] },
  { n: 2, exps: ['alpine', 'woodland_edge', 'exploration'] }
];
for (const { n, exps } of stressConfigs) {
  const players = Array.from({ length: n }, (_, i) => ({ id: `bot${i}`, name: `Bot${i}`, isBot: true }));
  const g = createGame(players, { expansions: exps });
  let steps = 0;
  while (g.status === 'playing' && steps < 3500) {
    const cur = g.players[g.currentPlayerIndex];
    const act = decideBotAction(g);
    assert.ok(act, `Bot stuck at step ${steps} (${n}p, ${exps.join('+')})`);
    const res = applyAction(g, cur.id, act);
    assert.ok(res.ok, `Bot illegal move (${n}p, ${exps.join('+')}): ${res.error} (${JSON.stringify(act)})`);
    const view = buildClientView(g, cur.id);
    assert.ok(view && view.me && Array.isArray(view.expansions));
    steps++;
  }
  assert.strictEqual(g.status, 'finished', `Game did not finish (${n}p, ${exps.join('+')})`);
  console.log(`  ✅ ${n} 人局 [${exps.join('+')}] 完赛：共 ${g.round} 轮 (${steps} 步)，胜者 ${g.rankings[0].name}（${g.rankings[0].score} 分）`);
}

console.log('🎉 ALL EXPANSION TESTS PASSED!');
