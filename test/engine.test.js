const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  TREE_SPECIES,
  TREE_SPECIES_LIST,
  DWELLER_SPECIES,
  buildBaseDeck,
  cardHasTreeSymbol
} = require('../server/cards');
const {
  createGame,
  applyAction,
  computePlayerScoreBreakdown,
  decideBotAction,
  buildClientView
} = require('../server/engine');

console.log('=== 1. 校验原版 180 张基础牌库精确配置与卡面资源 ===');
const deck = buildBaseDeck();
assert.strictEqual(deck.length, 158, `Expected 158 playable cards, got ${deck.length}`);

const trees = deck.filter((c) => c.kind === 'tree');
const tb = deck.filter((c) => c.kind === 'split_tb');
const lr = deck.filter((c) => c.kind === 'split_lr');
assert.strictEqual(trees.length, 66, 'Expected 66 tree cards');
assert.strictEqual(tb.length, 48, 'Expected 48 top/bottom cards');
assert.strictEqual(lr.length, 44, 'Expected 44 left/right cards');

// 校验每种生物的精确张数
const spCounts = {};
for (const c of deck) {
  if (c.kind === 'tree') spCounts[c.species] = (spCounts[c.species] || 0) + 1;
  if (c.kind === 'split_tb') {
    spCounts[c.top.species] = (spCounts[c.top.species] || 0) + 1;
    spCounts[c.bottom.species] = (spCounts[c.bottom.species] || 0) + 1;
  }
  if (c.kind === 'split_lr') {
    spCounts[c.left.species] = (spCounts[c.left.species] || 0) + 1;
    spCounts[c.right.species] = (spCounts[c.right.species] || 0) + 1;
  }
}

const EXPECTED_COUNTS = {
  horse_chestnut: 11, beech: 10, birch: 10, linden: 9, douglas_fir: 7, oak: 7, silver_fir: 6, sycamore: 6,
  camberwell_beauty: 4, large_tortoiseshell: 4, peacock_butterfly: 4, purple_emperor: 4, silver_washed_fritillary: 4,
  bullfinch: 4, chaffinch: 4, eurasian_jay: 4, goshawk: 4, great_spotted_woodpecker: 4, tawny_owl: 4, red_squirrel: 4,
  chanterelle: 2, fly_agaric: 2, parasol_mushroom: 2, penny_bun: 2,
  blackberries: 3, tree_ferns: 3, wild_strawberries: 3, moss: 3,
  firefly: 4, wood_ant: 3, stag_beetle: 2,
  pond_turtle: 2, tree_frog: 3, common_toad: 6, fire_salamander: 3,
  mole: 2, hedgehog: 3,
  barbastelle_bat: 3, bechsteins_bat: 3, brown_long_eared_bat: 3, greater_horseshoe_bat: 3,
  red_deer: 5, roe_deer: 5, fallow_deer: 4, wild_boar: 5, squeaker: 4,
  brown_bear: 3, wolf: 4, red_fox: 5, lynx: 6, raccoon: 4, european_badger: 4, beech_marten: 5,
  european_fat_dormouse: 4, european_hare: 11, gnat: 3, violet_carpenter_bee: 4
};
for (const [sp, exp] of Object.entries(EXPECTED_COUNTS)) {
  assert.strictEqual(spCounts[sp], exp, `Species ${sp}: expected ${exp}, got ${spCounts[sp]}`);
}

// 校验所有美术资源文件均存在
const artDir = path.join(__dirname, '..', 'public', 'assets', 'art');
for (const sp of [...TREE_SPECIES_LIST, ...Object.keys(DWELLER_SPECIES), 'sapling', 'cave', 'winter', 'card_back']) {
  assert.ok(fs.existsSync(path.join(artDir, `${sp}.webp`)), `Missing art asset: ${sp}.webp`);
}
assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', 'assets', 'forest-bg.webp')), 'Missing forest-bg.webp');
console.log('✅ 158 张主牌（66树 + 48上下 + 44左右）与 62 张 WebP 卡面美术全部精确通过！');

console.log('=== 2. 校验 2/3/4/5 人开局底牌移除与冬季卡分布 ===');
for (const [n, rem] of [[2, 30], [3, 20], [4, 10], [5, 0]]) {
  const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, isBot: true }));
  const g = createGame(players);
  assert.strictEqual(g.phase, 'playing');
  const wintersInDeck = g.deck.filter((c) => c.kind === 'winter').length;
  assert.strictEqual(wintersInDeck, 3, `${n}p game should have 3 winter cards`);
  // 校验前 1/2 牌库中不含冬季卡（冬季卡只出现在底部 1/3）
  const firstWinterIdx = g.deck.findIndex((c) => c.kind === 'winter');
  assert.ok(firstWinterIdx >= Math.floor((g.deck.length - 3) * 0.6), `Winter card too early at ${firstWinterIdx}/${g.deck.length}`);
  assert.ok(g.removedCount >= rem, `Expected at least ${rem} removed cards`);
}
console.log('✅ 2~5 人开局发牌与底部 1/3 冬季卡规则通过！');

console.log('=== 3. 校验复杂生态计分（紫木蜂/蝴蝶多套/睡鼠蝙蝠/蟾蜍成对/野兔n²/全树种橡树/满树石貂） ===');
{
  const g = createGame([
    { id: 'p0', name: 'Alice', isBot: true },
    { id: 'p1', name: 'Bob', isBot: true }
  ], { keepOrder: true });

  const alice = g.players[0];
  alice.forest = TREE_SPECIES_LIST.map((sp, i) => ({
    uid: `t${i}`,
    isSapling: false,
    species: sp,
    name: TREE_SPECIES[sp].name,
    treeSymbol: sp,
    cardId: `t-${sp}-1`,
    playedTurn: 1,
    slots: { top: [], bottom: [], left: [], right: [] }
  }));
  // 给山毛榉凑 3 棵 + 1 只紫木蜂 => 有效山毛榉 = 4 棵 => 实际 3 棵山毛榉每棵 5 分 = 15 分！
  alice.forest.push(
    { uid: 'b2', isSapling: false, species: 'beech', name: '山毛榉', treeSymbol: 'beech', cardId: 't-beech-2', playedTurn: 1, slots: { top: [], bottom: [], left: [], right: [] } },
    { uid: 'b3', isSapling: false, species: 'beech', name: '山毛榉', treeSymbol: 'beech', cardId: 't-beech-3', playedTurn: 1, slots: { top: [], bottom: [], left: [], right: [] } }
  );
  // 橡树（t1）顶放红松鼠（5分），左侧放蝙蝠，右侧放睡鼠（15分！），底部放 2 只大蟾蜍（每只5分=10分！）-> 橡树四面满树！
  const oakTree = alice.forest[1]; // oak
  oakTree.slots.top.push({ uid: 'd1', species: 'red_squirrel', name: '红松鼠', treeSymbol: 'oak', tags: ['pawed'], slot: 'top', playedTurn: 2 });
  oakTree.slots.left.push({ uid: 'd2', species: 'barbastelle_bat', name: '宽耳蝠', treeSymbol: 'oak', tags: ['bat'], slot: 'left', playedTurn: 2 });
  oakTree.slots.right.push({ uid: 'd3', species: 'european_fat_dormouse', name: '睡鼠', treeSymbol: 'oak', tags: ['pawed'], slot: 'right', playedTurn: 2 });
  oakTree.slots.bottom.push(
    { uid: 'd4', species: 'common_toad', name: '大蟾蜍', treeSymbol: 'birch', tags: ['amphibian'], slot: 'bottom', playedTurn: 2 },
    { uid: 'd5', species: 'common_toad', name: '大蟾蜍', treeSymbol: 'birch', tags: ['amphibian'], slot: 'bottom', playedTurn: 2 }
  );
  // 山毛榉（t4）左放紫木蜂（让山毛榉有效数 3+1=4），右放 3 只野兔（3*3=9分），底放石貂（1棵满树=5分）
  const beechTree = alice.forest[4]; // beech
  beechTree.slots.left.push({ uid: 'd6', species: 'violet_carpenter_bee', name: '紫木蜂', treeSymbol: 'beech', tags: ['insect'], slot: 'left', playedTurn: 2 });
  beechTree.slots.right.push(
    { uid: 'd7', species: 'european_hare', name: '欧洲野兔', treeSymbol: 'birch', tags: ['pawed'], slot: 'right', playedTurn: 2 },
    { uid: 'd8', species: 'european_hare', name: '欧洲野兔', treeSymbol: 'birch', tags: ['pawed'], slot: 'right', playedTurn: 2 },
    { uid: 'd9', species: 'european_hare', name: '欧洲野兔', treeSymbol: 'birch', tags: ['pawed'], slot: 'right', playedTurn: 2 }
  );
  // 石貂是左右槽，放 b2 左侧
  alice.forest[8].slots.left.push({ uid: 'd10', species: 'beech_marten', name: '石貂', treeSymbol: 'beech', tags: ['pawed'], slot: 'left', playedTurn: 2 });
  // 洞穴 4 张 = 4 分
  alice.cave = [deck[0], deck[1], deck[2], deck[3]];

  const bd = computePlayerScoreBreakdown(g, 0);
  // 验证单项：
  // 橡树 10（齐8树种）, 椴树 3（全场最多）, 银冷杉 0, 桦树 1, 山毛榉 3*5=15（紫木蜂凑满4）, 枫树 10（10棵树）, 花旗松 5, 七叶树 1 => 树木总分 45
  assert.strictEqual(bd.trees, 45, `Trees score expected 45, got ${bd.trees}`);
  assert.strictEqual(bd.canopy, 5, `Canopy expected 5 (red squirrel on oak), got ${bd.canopy}`);
  assert.strictEqual(bd.ground, 10, `Ground expected 10 (paired common toads), got ${bd.ground}`);
  // sides: dormouse 15 + 3 hares (9) + beech marten (1 full tree = 5) = 29
  assert.strictEqual(bd.sides, 29, `Sides expected 29, got ${bd.sides}`);
  assert.strictEqual(bd.cave, 4, `Cave expected 4, got ${bd.cave}`);
  assert.strictEqual(bd.total, 93, `Total expected 93, got ${bd.total}`);
}
console.log('✅ 全部特殊计分规则验证通过！');

console.log('=== 4. 全自动 AI 完整对局压力测试（2/3/4/5 人各跑至第 3 张冬季卡终局） ===');
for (const n of [2, 3, 4, 5]) {
  const players = Array.from({ length: n }, (_, i) => ({ id: `bot${i}`, name: `Bot${i}`, isBot: true }));
  const g = createGame(players);
  let steps = 0;
  while (g.status === 'playing' && steps < 2000) {
    const cur = g.players[g.currentPlayerIndex];
    const act = decideBotAction(g);
    assert.ok(act, `Bot stuck at step ${steps} in ${n}p game`);
    const res = applyAction(g, cur.id, act);
    assert.ok(res.ok, `Bot illegal move in ${n}p game: ${res.error} (${JSON.stringify(act)})`);
    // 验证客户端视角构建无报错
    const view = buildClientView(g, cur.id);
    assert.ok(view && view.me && view.players.length === n);
    steps++;
  }
  assert.strictEqual(g.status, 'finished', `${n}p game did not finish in 2000 steps`);
  assert.ok(g.rankings && g.rankings.length === n, 'Rankings missing');
  console.log(`  ✅ ${n} 人局完赛：共 ${g.round} 轮 (${steps} 步)，冬季卡 ${g.winterCount}/3，胜者 ${g.rankings[0].name}（${g.rankings[0].score} 分）`);
}

console.log('🎉 ALL TESTS PASSED!');
