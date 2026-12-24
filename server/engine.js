/**
 * 《森森不息》（Forest Shuffle）完整原版规则引擎 + 三大官方扩展 + 计分系统 + 智能 AI
 * 支持自由勾选 0～3 个扩展包：阿尔卑斯（alpine）、林缘（woodland_edge）、探索（exploration）
 */
const {
  EXPANSIONS_META,
  normalizeExpansions,
  CAVE_SPECIES,
  EXPLORATION_CAVE_IDS,
  TREE_SPECIES,
  TREE_SPECIES_LIST,
  SHRUB_SPECIES,
  DWELLER_SPECIES,
  buildDeckForExpansions,
  makeWinterCard,
  cardHasTreeSymbol,
  cardHasAnyTag,
  getSetupRemovalCount,
  getStaticCatalog
} = require('./cards');

const HAND_LIMIT = 10;
const CLEARING_LIMIT = 10;
const SETUP_REMOVALS = { 2: 30, 3: 20, 4: 10, 5: 0 };
const HORSE_CHESTNUT_SCORES = [0, 1, 4, 9, 16, 25, 36, 49];
const BUTTERFLY_SET_SCORES = [0, 0, 3, 6, 12, 20, 35, 55, 80];
const FIREFLY_SCORES = [0, 0, 10, 15, 20];
const SALAMANDER_SCORES = [0, 5, 15, 25];
const DIGITALIS_SCORES = [0, 1, 3, 6, 10, 15];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pushLog(game, text, kind = 'info') {
  game.logSeq = (game.logSeq || 0) + 1;
  game.logs.push({ id: game.logSeq, text, kind, ts: Date.now() });
  if (game.logs.length > 120) game.logs.shift();
}

function setEvent(game, type, detail = {}) {
  game.eventSeq = (game.eventSeq || 0) + 1;
  game.lastEvent = { id: game.eventSeq, type, ...detail, ts: Date.now() };
}

function hasTreeInHand(hand) {
  return hand.some((c) => c.kind === 'tree');
}

function finalizeDeckWithWinter(game) {
  const remaining = shuffle(game.rawDeck);
  game.rawDeck = [];
  const total = remaining.length;
  const third = Math.floor(total / 3);
  const topPile = remaining.slice(0, total - 2 * third);
  const midPile = remaining.slice(total - 2 * third, total - third);
  const botPile = remaining.slice(total - third);

  const botWith2Winters = shuffle([...botPile, makeWinterCard(1), makeWinterCard(2)]);
  game.deck = [...topPile, ...midPile, makeWinterCard(3), ...botWith2Winters];
  game.phase = 'playing';
  pushLog(game, `🌲 牌库准备完毕（共 ${game.deck.length} 张，底部 1/3 藏有 3 张冬季卡），对局开始！`, 'system');
  setEvent(game, 'game_started', { activePlayerId: game.players[game.currentPlayerIndex].id });
}

function createGame(roomPlayers, options = {}) {
  if (!Array.isArray(roomPlayers) || roomPlayers.length < 2 || roomPlayers.length > 5) {
    throw new Error('《森森不息》需要 2～5 名玩家');
  }
  const n = roomPlayers.length;
  const expansions = normalizeExpansions(options.expansions || []);
  const ordered = options.keepOrder ? [...roomPlayers] : shuffle(roomPlayers);

  const fullDeck = shuffle(buildDeckForExpansions(expansions));
  const removeCount = getSetupRemovalCount(n, expansions);
  const removed = fullDeck.splice(0, removeCount);

  const useSpecialCaves = expansions.includes('exploration');
  const assignedCaves = useSpecialCaves ? shuffle(EXPLORATION_CAVE_IDS) : [];

  const players = ordered.map((rp, idx) => {
    const hand = fullDeck.splice(0, 6);
    const eligible = !hasTreeInHand(hand);
    return {
      id: rp.id,
      name: rp.name,
      opyUsername: rp.username || rp.opyUsername || '',
      isBot: Boolean(rp.isBot),
      avatarColor: rp.avatarColor || '#34d399',
      caveType: useSpecialCaves ? assignedCaves[idx % assignedCaves.length] : 'default',
      supplyCaveUsedTurn: -1,
      hand,
      forest: [],
      cave: [],
      mulliganEligible: eligible,
      mulliganDone: !eligible
    };
  });

  const game = {
    status: 'playing',
    phase: 'mulligan',
    expansions,
    playerCount: n,
    removedCount: removed.length,
    rawDeck: fullDeck,
    deck: [],
    clearing: [],
    winterCount: 0,
    round: 1,
    turnNumber: 1,
    currentPlayerIndex: 0,
    extraTurns: 0,
    uidSeq: 1,
    players,
    turnState: {
      mode: null,
      drawsLeft: 2,
      pending: []
    },
    logs: [],
    logSeq: 0,
    eventSeq: 0,
    lastEvent: null,
    rankings: null,
    createdAt: Date.now()
  };

  const expNames = expansions.length
    ? `【扩展：${expansions.map((id) => EXPANSIONS_META[id]?.name || id).join(' + ')}】`
    : '【纯原版基础】';

  pushLog(
    game,
    `🌿 新对局开始 ${expNames}！${n} 人局移除了 ${removed.length} 张底牌，每人发 6 张起始手牌。先手：${players[0].name}`,
    'system'
  );
  if (useSpecialCaves) {
    const caveDesc = players.map((p) => `${p.name}→${CAVE_SPECIES[p.caveType]?.name}`).join('，');
    pushLog(game, `🧭 探索非对称洞穴已分发：${caveDesc}`, 'system');
  }

  for (const p of game.players) {
    if (p.mulliganEligible && p.isBot) {
      performMulliganForPlayer(game, p, true);
    }
  }

  checkMulliganComplete(game);
  return game;
}

function performMulliganForPlayer(game, player, redraw) {
  player.mulliganDone = true;
  player.mulliganEligible = false;
  if (redraw) {
    // 官方规则：重抽时将原 6 张手牌洗回牌库并重新抽 6 张
    const returned = player.hand.splice(0, player.hand.length);
    game.rawDeck = shuffle([...game.rawDeck, ...returned]);
    player.hand = game.rawDeck.splice(0, 6);
    pushLog(game, `🔄 ${player.name} 起手无树木卡，将手牌洗回牌库并重抽 6 张新牌`, 'info');
  } else {
    pushLog(game, `✋ ${player.name} 选择保留当前起手手牌`, 'info');
  }
}

function checkMulliganComplete(game) {
  if (game.phase !== 'mulligan') return;
  const allDone = game.players.every((p) => p.mulliganDone);
  if (allDone) {
    finalizeDeckWithWinter(game);
  }
}

// ==================== 森林统计与计分引擎 ====================

function getAllDwellers(player) {
  const list = [];
  for (const tree of player.forest) {
    for (const dir of ['top', 'bottom', 'left', 'right']) {
      for (const dw of tree.slots[dir]) {
        list.push({ dw, tree, dir });
      }
    }
  }
  return list;
}

function getTrueTreeCount(player) {
  return player.forest.filter((t) => !t.isShrub).length;
}

function getDistinctTreeSpeciesCount(player) {
  const present = new Set();
  for (const tree of player.forest) {
    if (!tree.isSapling && !tree.isShrub && tree.species) {
      present.add(tree.species);
    }
  }
  return present.size;
}

function getTreeSpeciesCount(player, speciesId) {
  let count = 0;
  for (const tree of player.forest) {
    if (!tree.isSapling && !tree.isShrub && tree.species === speciesId) {
      count += 1;
      if (speciesId === 'beech' || speciesId === 'horse_chestnut' || speciesId === 'linden') {
        for (const dir of ['left', 'right']) {
          for (const dw of tree.slots[dir]) {
            if (dw.species === 'violet_carpenter_bee') {
              count += 1;
            }
          }
        }
      }
    }
  }
  return count;
}

function hasAtLeastEightTreeSpecies(player) {
  return getDistinctTreeSpeciesCount(player) >= 8;
}

function isFullyOccupiedTree(tree) {
  if (tree.isShrub) return false;
  return (
    tree.slots.top.length > 0 &&
    tree.slots.bottom.length > 0 &&
    tree.slots.left.length > 0 &&
    tree.slots.right.length > 0
  );
}

function countTreeAttachedTotal(tree) {
  return (
    tree.slots.top.length +
    tree.slots.bottom.length +
    tree.slots.left.length +
    tree.slots.right.length
  );
}

function countByTag(player, tag) {
  if (tag === 'tree') return getTrueTreeCount(player);
  if (tag === 'shrub') return player.forest.filter((t) => t.isShrub).length;
  let c = 0;
  for (const tree of player.forest) {
    if (!tree.isSapling && Array.isArray(tree.tags) && tree.tags.includes(tag)) {
      c += 1;
    }
  }
  for (const { dw } of getAllDwellers(player)) {
    if (dw.tags.includes(tag)) c += 1;
  }
  return c;
}

function countBySpecies(player, species) {
  let c = 0;
  for (const { dw } of getAllDwellers(player)) {
    if (dw.species === species) c += 1;
  }
  return c;
}

function countAllHares(player) {
  return countBySpecies(player, 'european_hare') + countBySpecies(player, 'mountain_hare');
}

function countByTreeSymbol(player, symbol) {
  let c = 0;
  for (const tree of player.forest) {
    if (!tree.isSapling && tree.treeSymbol === symbol) c += 1;
    for (const dir of ['top', 'bottom', 'left', 'right']) {
      for (const dw of tree.slots[dir]) {
        if (dw.treeSymbol === symbol) c += 1;
      }
    }
  }
  return c;
}

function scoreButterflySets(butterflies) {
  if (butterflies.length === 0) return { points: 0, sets: [] };
  const counts = {};
  for (const b of butterflies) {
    counts[b.species] = (counts[b.species] || 0) + 1;
  }
  const sets = [];
  let total = 0;
  while (true) {
    const keys = Object.keys(counts).filter((k) => counts[k] > 0);
    if (keys.length === 0) break;
    const size = Math.min(keys.length, BUTTERFLY_SET_SCORES.length - 1);
    const pts = BUTTERFLY_SET_SCORES[size] || 0;
    sets.push({ size, pts });
    total += pts;
    for (const k of keys) counts[k] -= 1;
  }
  return { points: total, sets };
}

function computePlayerScoreBreakdown(game, playerIndex) {
  const player = game.players[playerIndex];
  const dwellers = getAllDwellers(player);
  const totalTrees = getTrueTreeCount(player); // 含树苗，不含灌木
  const distinctTreeCount = getDistinctTreeSpeciesCount(player);
  const allEightTrees = hasAtLeastEightTreeSpecies(player);

  const myLindens = getTreeSpeciesCount(player, 'linden');
  const maxLindens = Math.max(...game.players.map((p) => getTreeSpeciesCount(p, 'linden')));
  const hasMostLindens = myLindens > 0 && myLindens >= maxLindens;

  const maxTrees = Math.max(...game.players.map((p) => getTrueTreeCount(p)));
  const hasMostTrees = totalTrees > 0 && totalTrees >= maxTrees;

  // 预计算常用数量
  const birdCount = countByTag(player, 'bird');
  const distinctBirdSpecies = new Set(dwellers.filter((x) => x.dw.tags.includes('bird')).map((x) => x.dw.species)).size;
  const insectCount = countByTag(player, 'insect');
  const plantCount = countByTag(player, 'plant');
  const distinctPlantSpecies = new Set(dwellers.filter((x) => x.dw.tags.includes('plant')).map((x) => x.dw.species)).size;
  const amphibianCount = countByTag(player, 'amphibian');
  const pawedCount = countByTag(player, 'pawed');
  const alpineCount = countByTag(player, 'alpine');
  const woodlandEdgeCount = countByTag(player, 'woodland_edge');
  const butterflies = dwellers.filter((x) => x.dw.tags.includes('butterfly')).map((x) => x.dw);
  const butterflyCount = butterflies.length;
  const gnatCount = countBySpecies(player, 'gnat');
  const batSpeciesSet = new Set(dwellers.filter((x) => x.dw.tags.includes('bat')).map((x) => x.dw.species));
  const batCount = countByTag(player, 'bat');
  const deerCount = countByTag(player, 'deer');
  const clovenCount = countByTag(player, 'cloven');
  const hareCount = countAllHares(player);
  const squeakerCount = countBySpecies(player, 'squeaker');
  const hasSqueaker = squeakerCount > 0;
  const hasRoeDeer = countBySpecies(player, 'roe_deer') > 0;
  const bottomCardCount = player.forest.reduce((acc, t) => acc + t.slots.bottom.length, 0);
  const fullTreeCount = player.forest.filter(isFullyOccupiedTree).length;
  const caveCardCount = player.cave.length;

  const items = [];
  let treesTotal = 0;
  let canopyTotal = 0;
  let groundTotal = 0;
  let sidesTotal = 0;

  // ---------- 1. 树木计分（灌木 0 分） ----------
  const beechEffCount = getTreeSpeciesCount(player, 'beech');
  const chestnutEffCount = getTreeSpeciesCount(player, 'horse_chestnut');

  const actualChestnuts = player.forest.filter((t) => !t.isSapling && !t.isShrub && t.species === 'horse_chestnut');
  if (actualChestnuts.length > 0) {
    const effIdx = Math.min(chestnutEffCount, HORSE_CHESTNUT_SCORES.length - 1);
    const pts = HORSE_CHESTNUT_SCORES[effIdx];
    treesTotal += pts;
    items.push({
      category: 'tree',
      name: `七叶树 ×${actualChestnuts.length}${chestnutEffCount > actualChestnuts.length ? ` (+${chestnutEffCount - actualChestnuts.length}紫木蜂)` : ''}`,
      points: pts
    });
  }

  for (const tree of player.forest) {
    if (tree.isSapling || tree.isShrub || tree.species === 'horse_chestnut') continue;
    let pts = 0;
    let note = '';
    switch (tree.species) {
      case 'birch':
      case 'moor_birch':
        pts = 1;
        break;
      case 'european_larch':
        pts = 3;
        break;
      case 'swiss_pine':
        pts = alpineCount;
        note = `${alpineCount}高山`;
        break;
      case 'palm_tree':
        pts = birdCount;
        note = `${birdCount}鸟类`;
        break;
      case 'turkey_oak':
        pts = clovenCount * 2;
        note = `${clovenCount}偶蹄`;
        break;
      case 'christmas_tree': {
        const attached = countTreeAttachedTotal(tree);
        pts = attached * 3;
        note = `${attached}张附着`;
        break;
      }
      case 'douglas_fir':
        pts = 5;
        break;
      case 'linden':
        pts = hasMostLindens ? 3 : 1;
        note = hasMostLindens ? '全场最多' : '';
        break;
      case 'beech':
        pts = beechEffCount >= 4 ? 5 : 0;
        note = beechEffCount >= 4 ? `达标(${beechEffCount}棵)` : `不足4棵(${beechEffCount})`;
        break;
      case 'oak':
        pts = allEightTrees ? 10 : 0;
        note = allEightTrees ? '集齐8树种' : '未齐8树种';
        break;
      case 'sycamore':
        pts = totalTrees;
        note = `${totalTrees}棵树`;
        break;
      case 'silver_fir': {
        const attached = countTreeAttachedTotal(tree);
        pts = attached * 2;
        note = `${attached}张附着`;
        break;
      }
      default:
        break;
    }
    treesTotal += pts;
    if (pts > 0) {
      items.push({ category: 'tree', name: tree.name + (note ? ` (${note})` : ''), points: pts });
    }
  }

  // ---------- 2. 集合类计分（蝴蝶 / 萤火虫 / 火蝾螈） ----------
  if (butterflies.length > 0) {
    const bf = scoreButterflySets(butterflies);
    canopyTotal += bf.points;
    if (bf.points > 0) {
      items.push({
        category: 'canopy',
        name: `蝴蝶套装 (${bf.sets.map((s) => `${s.size}种`).join('+')})`,
        points: bf.points
      });
    }
  }

  const fireflies = dwellers.filter((x) => x.dw.species === 'firefly' || x.dw.species === 'says_firefly');
  if (fireflies.length > 0) {
    const pts = FIREFLY_SCORES[Math.min(fireflies.length, 4)];
    groundTotal += pts;
    if (pts > 0) {
      items.push({ category: 'ground', name: `萤火虫 ×${fireflies.length}`, points: pts });
    }
  }

  const salamanders = dwellers.filter((x) => x.dw.species === 'fire_salamander');
  if (salamanders.length > 0) {
    const pts = SALAMANDER_SCORES[Math.min(salamanders.length, 3)];
    groundTotal += pts;
    if (pts > 0) {
      items.push({ category: 'ground', name: `火蝾螈 ×${salamanders.length}`, points: pts });
    }
  }

  // ---------- 3. 单卡生态计分 ----------
  for (const { dw, tree, dir } of dwellers) {
    if (
      dw.tags.includes('butterfly') ||
      dw.species === 'firefly' ||
      dw.species === 'says_firefly' ||
      dw.species === 'fire_salamander'
    ) {
      continue;
    }
    let pts = 0;
    let note = '';
    switch (dw.species) {
      // BASE TOP
      case 'bullfinch':
        pts = insectCount * 2;
        note = `${insectCount}昆虫`;
        break;
      case 'chaffinch':
        pts = (!tree.isSapling && !tree.isShrub && tree.species === 'beech') ? 5 : 0;
        break;
      case 'eurasian_jay':
        pts = 3;
        break;
      case 'goshawk':
        pts = birdCount * 3;
        note = `${birdCount}鸟类`;
        break;
      case 'great_spotted_woodpecker':
        pts = hasMostTrees ? 10 : 0;
        note = hasMostTrees ? '树木最多' : '';
        break;
      case 'tawny_owl':
        pts = 5;
        break;
      case 'red_squirrel':
        pts = (!tree.isSapling && !tree.isShrub && tree.species === 'oak') ? 5 : 0;
        break;

      // EXPANSION TOP
      case 'golden_eagle':
        pts = pawedCount + amphibianCount;
        note = `${pawedCount}爪+${amphibianCount}两栖`;
        break;
      case 'bearded_vulture':
        pts = caveCardCount;
        note = `${caveCardCount}洞穴牌`;
        break;
      case 'common_raven':
      case 'cardinal':
        pts = 5;
        break;
      case 'nightingale':
        pts = tree.isShrub ? 5 : 0;
        note = tree.isShrub ? '灌木顶' : '';
        break;
      case 'eurasian_magpie':
        pts = 3;
        break;
      case 'barn_owl':
        pts = batCount * 3;
        note = `${batCount}蝙蝠`;
        break;
      case 'whinchat':
      case 'mistletoe':
        pts = plantCount;
        note = `${plantCount}植物`;
        break;
      case 'robin':
        pts = insectCount;
        note = `${insectCount}昆虫`;
        break;
      case 'cuckoo':
        pts = 4;
        break;

      // BASE BOTTOM
      case 'blackberries':
        pts = plantCount * 2;
        note = `${plantCount}植物`;
        break;
      case 'tree_ferns':
        pts = amphibianCount * 6;
        note = `${amphibianCount}两栖`;
        break;
      case 'wild_strawberries':
        pts = allEightTrees ? 10 : 0;
        break;
      case 'moss':
        pts = totalTrees >= 10 ? 10 : 0;
        break;
      case 'wood_ant':
        pts = bottomCardCount * 2;
        note = `${bottomCardCount}底部卡`;
        break;
      case 'stag_beetle':
        pts = pawedCount * 1;
        note = `${pawedCount}爪类`;
        break;
      case 'pond_turtle':
        pts = 5;
        break;
      case 'tree_frog':
        pts = gnatCount * 5;
        note = `${gnatCount}蚊子`;
        break;
      case 'common_toad':
        pts = tree.slots.bottom.filter((x) => x.species === 'common_toad').length >= 2 ? 5 : 0;
        break;
      case 'hedgehog':
        pts = butterflyCount * 2;
        note = `${butterflyCount}蝴蝶`;
        break;

      // EXPANSION BOTTOM
      case 'alpine_newt':
        pts = insectCount * 2;
        note = `${insectCount}昆虫`;
        break;
      case 'gentian':
        pts = butterflyCount * 3;
        note = `${butterflyCount}蝴蝶`;
        break;
      case 'blueberry':
        pts = distinctBirdSpecies * 2;
        note = `${distinctBirdSpecies}种鸟`;
        break;
      case 'edelweiss':
      case 'wild_tulip':
        pts = 3;
        break;
      case 'digitalis':
        pts = DIGITALIS_SCORES[Math.min(distinctPlantSpecies, 5)];
        note = `${distinctPlantSpecies}种植物`;
        break;
      case 'stinging_nettle':
        pts = butterflyCount * 2;
        note = `${butterflyCount}蝴蝶`;
        break;
      case 'great_green_bush_cricket':
        pts = insectCount;
        note = `${insectCount}昆虫`;
        break;
      case 'marsh_cinquefoil':
        pts = amphibianCount * 2;
        note = `${amphibianCount}两栖`;
        break;

      // BASE LEFT / RIGHT
      case 'barbastelle_bat':
      case 'bechsteins_bat':
      case 'brown_long_eared_bat':
      case 'greater_horseshoe_bat':
      case 'savis_pipistrelle':
      case 'common_pipistrelle':
        pts = batSpeciesSet.size >= 3 ? 5 : 0;
        break;
      case 'red_deer':
        pts = (totalTrees + plantCount) * 1;
        note = `${totalTrees}树+${plantCount}植`;
        break;
      case 'roe_deer':
      case 'chamois': {
        const symCount = countByTreeSymbol(player, dw.treeSymbol);
        pts = symCount * 3;
        note = `${symCount}同叶`;
        break;
      }
      case 'fallow_deer':
        pts = clovenCount * 3;
        note = `${clovenCount}偶蹄`;
        break;
      case 'wild_boar':
        pts = hasSqueaker ? 10 : 0;
        break;
      case 'squeaker':
        pts = 1;
        break;
      case 'wolf':
        pts = deerCount * 5;
        note = `${deerCount}鹿类`;
        break;
      case 'red_fox':
      case 'arctic_fox':
        pts = hareCount * 2;
        note = `${hareCount}野兔`;
        break;
      case 'lynx':
        pts = hasRoeDeer ? 10 : 0;
        break;
      case 'european_badger':
        pts = 2;
        break;
      case 'beech_marten':
        pts = fullTreeCount * 5;
        note = `${fullTreeCount}满树`;
        break;
      case 'european_fat_dormouse': {
        const oppDir = dir === 'left' ? 'right' : 'left';
        const oppHasBat = tree.slots[oppDir].some((x) => x.tags.includes('bat'));
        pts = oppHasBat ? 15 : 0;
        break;
      }
      case 'european_hare':
      case 'mountain_hare':
        pts = hareCount;
        note = `共${hareCount}兔`;
        break;
      case 'gnat':
      case 'crane_fly':
        pts = batCount * 1;
        note = `${batCount}蝙蝠`;
        break;

      // EXPANSION LEFT / RIGHT
      case 'alpine_marmot':
        pts = distinctPlantSpecies * 3;
        note = `${distinctPlantSpecies}种植物`;
        break;
      case 'capercaillie':
      case 'bee_swarm':
        pts = plantCount;
        note = `${plantCount}植物`;
        break;
      case 'steinbock':
        pts = 10;
        break;
      case 'european_polecat': {
        const totalOnHost = countTreeAttachedTotal(tree);
        pts = totalOnHost === 1 ? 10 : 0;
        note = totalOnHost === 1 ? '独居' : '';
        break;
      }
      case 'european_wildcat':
        pts = woodlandEdgeCount;
        note = `${woodlandEdgeCount}林缘`;
        break;
      case 'european_bison': {
        const oakBeech = countByTreeSymbol(player, 'oak') + countByTreeSymbol(player, 'beech');
        pts = oakBeech * 2;
        note = `${oakBeech}橡/榉`;
        break;
      }
      case 'wild_boar_female':
        pts = squeakerCount * 10;
        note = `${squeakerCount}小野猪`;
        break;
      case 'leatherbug':
        pts = tree.isShrub ? 3 : 1;
        note = tree.isShrub ? '灌木侧' : '';
        break;
      case 'red_panda':
      case 'elk':
        pts = totalTrees * 2;
        note = `${totalTrees}棵树`;
        break;
      case 'white_stork':
        pts = amphibianCount * 3;
        note = `${amphibianCount}两栖`;
        break;
      case 'genet':
        pts = distinctTreeCount * 3;
        note = `${distinctTreeCount}种树`;
        break;
      case 'troll':
        pts = totalTrees + caveCardCount;
        note = `${totalTrees}树+${caveCardCount}洞`;
        break;
      case 'sable':
        pts = caveCardCount * 2;
        note = `${caveCardCount}洞穴牌`;
        break;
      default:
        pts = 0;
        break;
    }

    if (dir === 'top') canopyTotal += pts;
    else if (dir === 'bottom') groundTotal += pts;
    else sidesTotal += pts;

    if (pts > 0) {
      const cat = dir === 'top' ? 'canopy' : dir === 'bottom' ? 'ground' : 'sides';
      items.push({ category: cat, name: dw.name + (note ? ` (${note})` : ''), points: pts });
    }
  }

  // ---------- 4. 洞穴计分（支持探索扩展 5 种非对称特殊洞穴） ----------
  let caveTotal = caveCardCount;
  const caveMeta = CAVE_SPECIES[player.caveType] || CAVE_SPECIES.default;
  if (player.caveType === 'collectors_cave') {
    caveTotal = caveCardCount * 2;
    if (caveTotal > 0) {
      items.push({ category: 'cave', name: `收藏家洞穴 ×${caveCardCount} (×2分)`, points: caveTotal });
    }
  } else if (player.caveType === 'lonely_cave') {
    if (caveCardCount === 0) {
      caveTotal = 12;
      items.push({ category: 'cave', name: '孤寂洞穴 (空洞奖励)', points: 12 });
    } else {
      caveTotal = caveCardCount;
      items.push({ category: 'cave', name: `孤寂洞穴 ×${caveCardCount}`, points: caveTotal });
    }
  } else if (player.caveType === 'bat_cave') {
    const batBonus = batCount * 3;
    caveTotal = caveCardCount + batBonus;
    if (caveCardCount > 0) {
      items.push({ category: 'cave', name: `蝙蝠洞冬储 ×${caveCardCount}`, points: caveCardCount });
    }
    if (batBonus > 0) {
      items.push({ category: 'cave', name: `蝙蝠洞加成 (${batCount}蝙蝠)`, points: batBonus });
    }
  } else {
    if (caveTotal > 0) {
      items.push({ category: 'cave', name: `${caveMeta.name} ×${caveCardCount}`, points: caveTotal });
    }
  }

  const total = treesTotal + canopyTotal + groundTotal + sidesTotal + caveTotal;
  return {
    total,
    trees: treesTotal,
    canopy: canopyTotal,
    ground: groundTotal,
    sides: sidesTotal,
    cave: caveTotal,
    treeCount: totalTrees,
    shrubCount: player.forest.filter((t) => t.isShrub).length,
    dwellerCount: dwellers.length,
    items
  };
}

function computeRankings(game) {
  const rows = game.players.map((p, idx) => {
    const bd = computePlayerScoreBreakdown(game, idx);
    return {
      id: p.id,
      name: p.name,
      opyUsername: p.opyUsername || '',
      isBot: p.isBot,
      avatarColor: p.avatarColor,
      caveType: p.caveType,
      score: bd.total,
      breakdown: bd,
      treeCount: getTrueTreeCount(p),
      shrubCount: bd.shrubCount,
      caveCount: p.cave.length,
      isWinner: false
    };
  });
  rows.sort((a, b) => b.score - a.score || b.treeCount - a.treeCount);
  const topScore = rows[0]?.score ?? 0;
  for (const r of rows) {
    if (r.score === topScore) r.isWinner = true;
  }
  return rows;
}

function finishGame(game, reasonText) {
  if (game.status === 'finished') return;
  game.status = 'finished';
  game.phase = 'finished';
  game.turnState.pending = [];
  game.rankings = computeRankings(game);
  const winners = game.rankings.filter((r) => r.isWinner).map((r) => r.name).join(' & ');
  pushLog(
    game,
    `❄️ ${reasonText || '第 3 张冬季卡降临，森林步入冬眠！'} 🏆 恭喜 ${winners} 以 ${game.rankings[0].score} 分获胜！`,
    'win'
  );
  setEvent(game, 'game_finished', {
    winners: game.rankings.filter((r) => r.isWinner).map((r) => r.name),
    topScore: game.rankings[0].score
  });
}

// ==================== 抽牌、洞穴与冬季卡处理 ====================

function drawOneFromDeck(game) {
  while (game.deck.length > 0) {
    const card = game.deck.shift();
    if (card.kind === 'winter') {
      game.winterCount += 1;
      pushLog(game, `❄️ 翻出第 ${game.winterCount}/3 张「寒冬降临」冬季卡！`, 'winter');
      setEvent(game, 'winter_revealed', { winterCount: game.winterCount });
      if (game.winterCount >= 3) {
        finishGame(game, '第 3 张冬季卡降临，游戏立刻结束！');
        return { card: null, ended: true };
      }
      continue;
    }
    return { card, ended: false };
  }
  finishGame(game, '牌库已全部抽空，提前进入终局结算！');
  return { card: null, ended: true };
}

function drawCardsToHand(game, player, count, reason = '') {
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (player.hand.length >= HAND_LIMIT) break;
    const res = drawOneFromDeck(game);
    if (res.ended) return { drawn, ended: true };
    if (res.card) {
      player.hand.push(res.card);
      drawn += 1;
    }
  }
  if (drawn > 0 && reason) {
    pushLog(game, `🍃 ${player.name} 因「${reason}」从牌库抽了 ${drawn} 张牌`, 'effect');
  }
  return { drawn, ended: false };
}

function addCardsToCave(game, player, cards, sourceName = '') {
  if (!Array.isArray(cards) || cards.length === 0) return { ended: false };
  player.cave.push(...cards);
  setEvent(game, 'cave_gain', { playerId: player.id, count: cards.length, sourceName });
  // 探索扩展：补给洞穴每回合限 1 次，放牌进洞穴立刻抽 1 张牌
  if (player.caveType === 'supply_cave' && player.supplyCaveUsedTurn !== game.turnNumber) {
    player.supplyCaveUsedTurn = game.turnNumber;
    const dr = drawCardsToHand(game, player, 1, '补给洞穴');
    if (dr.ended) return { ended: true };
  }
  return { ended: false };
}

// ==================== 槽位合法性检查 ====================

function canAttachToSlot(tree, dir, species) {
  const arr = tree.slots[dir];
  if (!arr) return false;
  if (arr.length === 0) return true;
  if (species === 'common_toad' && dir === 'bottom') {
    return arr.length < 2 && arr.every((x) => x.species === 'common_toad');
  }
  if (species === 'european_hare' && (dir === 'left' || dir === 'right')) {
    return arr.every((x) => x.species === 'european_hare');
  }
  // 林缘扩展：异株荨麻允许本树/灌木顶部无限叠放蝴蝶
  if (dir === 'top' && DWELLER_SPECIES[species]?.tags?.includes('butterfly')) {
    const hasNettle = tree.slots.bottom.some((x) => x.species === 'stinging_nettle');
    if (hasNettle && arr.every((x) => x.tags.includes('butterfly'))) {
      return true;
    }
  }
  return false;
}

function getPlayableHalvesForFilter(player, tag, speciesFilter) {
  const options = [];
  for (const card of player.hand) {
    if (card.kind === 'split_tb') {
      for (const halfKey of ['top', 'bottom']) {
        const h = card[halfKey];
        const okTag = !tag || h.tags.includes(tag);
        const okSp = !speciesFilter || h.species === speciesFilter;
        if (okTag && okSp) {
          const validTrees = player.forest.filter((t) => canAttachToSlot(t, halfKey, h.species));
          if (validTrees.length > 0) {
            options.push({ cardId: card.id, half: halfKey, species: h.species, validTreeUids: validTrees.map((t) => t.uid) });
          }
        }
      }
    } else if (card.kind === 'split_lr') {
      for (const halfKey of ['left', 'right']) {
        const h = card[halfKey];
        const okTag = !tag || h.tags.includes(tag);
        const okSp = !speciesFilter || h.species === speciesFilter;
        if (okTag && okSp) {
          const validTrees = player.forest.filter((t) => canAttachToSlot(t, halfKey, h.species));
          if (validTrees.length > 0) {
            options.push({ cardId: card.id, half: halfKey, species: h.species, validTreeUids: validTrees.map((t) => t.uid) });
          }
        }
      }
    }
  }
  return options;
}

function triggerPassiveMushrooms(game, player, triggerType, excludeUid = null) {
  const mushrooms = getAllDwellers(player).filter(({ dw }) => {
    if (excludeUid && dw.uid === excludeUid) return false;
    const sp = DWELLER_SPECIES[dw.species];
    return sp?.effect?.type === 'passive_mushroom' && sp.effect.trigger === triggerType;
  });
  for (const { dw } of mushrooms) {
    const res = drawCardsToHand(game, player, 1, dw.name);
    if (res.ended) return true;
  }
  return false;
}

function triggerPassiveShrubs(game, player, dwellerTags) {
  if (!Array.isArray(dwellerTags) || dwellerTags.length === 0) return false;
  const shrubs = player.forest.filter((t) => {
    if (!t.isShrub) return false;
    const sp = SHRUB_SPECIES[t.species];
    return sp?.effect?.type === 'passive_shrub' && dwellerTags.includes(sp.effect.triggerTag);
  });
  for (const sh of shrubs) {
    const res = drawCardsToHand(game, player, 1, sh.name);
    if (res.ended) return true;
  }
  return false;
}

function triggerSmugglersCaveOnBonus(game, player, paymentCards) {
  if (player.caveType !== 'smugglers_cave' || !paymentCards || paymentCards.length === 0) {
    return false;
  }
  const target = paymentCards[paymentCards.length - 1];
  const idx = game.clearing.findIndex((c) => c.id === target.id);
  if (idx >= 0) {
    const [stolen] = game.clearing.splice(idx, 1);
    pushLog(game, `🧭 ${player.name} 的「走私者洞穴」触发：将 1 张支付牌悄悄藏入洞穴！`, 'bonus');
    const cr = addCardsToCave(game, player, [stolen], '走私者洞穴');
    if (cr.ended) return true;
  }
  return false;
}

function endTurn(game) {
  if (game.status === 'finished') return;

  if (game.clearing.length >= CLEARING_LIMIT) {
    const sweptCount = game.clearing.length;
    game.removedCount += sweptCount;
    game.clearing = [];
    pushLog(game, `🍂 林间空地达到 ${sweptCount} 张，落叶清扫！所有空地牌已移出游戏`, 'clearing');
    setEvent(game, 'clearing_swept', { sweptCount });
  }

  game.turnNumber += 1;
  game.turnState = { mode: null, drawsLeft: 2, pending: [] };

  if (game.extraTurns > 0) {
    game.extraTurns -= 1;
    const cur = game.players[game.currentPlayerIndex];
    pushLog(game, `✨ ${cur.name} 获得一个额外回合！`, 'bonus');
    setEvent(game, 'extra_turn', { playerId: cur.id, playerName: cur.name });
  } else {
    const nextIdx = (game.currentPlayerIndex + 1) % game.players.length;
    if (nextIdx === 0) game.round += 1;
    game.currentPlayerIndex = nextIdx;
  }
}

function advanceAfterPendingCheck(game) {
  if (game.status === 'finished') return;
  const player = game.players[game.currentPlayerIndex];

  while (game.turnState.pending.length > 0) {
    const head = game.turnState.pending[0];
    if (head.type === 'free_play') {
      const opts = getPlayableHalvesForFilter(player, head.tag, head.species);
      if (opts.length === 0) {
        game.turnState.pending.shift();
        continue;
      }
    } else if (head.type === 'raccoon_cave' || head.type === 'mole_play' || head.type === 'water_vole') {
      if (player.hand.length === 0) {
        game.turnState.pending.shift();
        continue;
      }
    } else if (head.type === 'clearing_to_cave' || head.type === 'magpie_pick') {
      if (game.clearing.length === 0) {
        game.turnState.pending.shift();
        continue;
      }
    } else if (head.type === 'take_clearing') {
      if (game.clearing.length === 0 || player.hand.length >= HAND_LIMIT) {
        game.turnState.pending.shift();
        continue;
      }
    }
    break;
  }

  if (game.turnState.pending.length === 0) {
    endTurn(game);
  }
}

// ==================== 核心操作处理器 ====================

function executePlayCard(game, player, payload, opts = {}) {
  const { isFree = false, isMoleChain = false } = opts;
  const { cardId, playKind, asSapling, half, treeUid, paymentIds = [] } = payload;

  const cardIdx = player.hand.findIndex((c) => c.id === cardId);
  if (cardIdx < 0) return { ok: false, error: '手牌中未找到该卡牌' };
  const card = player.hand[cardIdx];

  // 1) 种树、种灌木或倒扣为树苗
  if (playKind === 'tree' || playKind === 'shrub' || asSapling) {
    if (isFree) return { ok: false, error: '免费打出奖励只能打出指定生态生物' };
    const isShrubPlay = !asSapling && card.kind === 'shrub';
    if (!asSapling && card.kind !== 'tree' && card.kind !== 'shrub') {
      return { ok: false, error: '该卡不是树木或灌木卡（可选择倒扣作为树苗）' };
    }
    const cost = asSapling ? 0 : card.cost;
    const payRes = validatePayments(player, cardId, paymentIds, cost);
    if (!payRes.ok) return payRes;

    removeCardIdsFromHand(player, [cardId, ...paymentIds]);
    for (const pc of payRes.paymentCards) game.clearing.push(pc);

    const treeNode = {
      uid: `${isShrubPlay ? 'sh' : 'tr'}-${game.uidSeq++}`,
      isSapling: Boolean(asSapling),
      isShrub: Boolean(isShrubPlay),
      species: asSapling ? null : card.species,
      name: asSapling ? '小树苗' : card.name,
      treeSymbol: asSapling ? null : card.treeSymbol,
      tags: asSapling ? ['tree'] : [...(card.tags || ['tree'])],
      expansion: asSapling ? 'base' : (card.expansion || 'base'),
      cardId: card.id,
      playedTurn: game.turnNumber,
      slots: { top: [], bottom: [], left: [], right: [] }
    };
    player.forest.push(treeNode);

    pushLog(
      game,
      asSapling
        ? `🌱 ${player.name} 倒扣 1 张手牌种下了一棵「小树苗」`
        : isShrubPlay
          ? `🪴 ${player.name} 支付 ${cost} 张牌种下了林缘灌木「${card.name}」`
          : `🌳 ${player.name} 支付 ${cost} 张牌种下了「${card.name}」`,
      'play'
    );
    setEvent(game, 'play_tree', {
      playerId: player.id,
      species: treeNode.species || 'sapling',
      name: treeNode.name,
      treeUid: treeNode.uid,
      isShrub: treeNode.isShrub
    });

    // 官方规则：仅种植树木或树苗时，从牌库顶翻 1 张牌进入林间空地（灌木不翻牌）
    if (!isShrubPlay) {
      const flip = drawOneFromDeck(game);
      if (flip.ended) return { ok: true };
      if (flip.card) {
        game.clearing.push(flip.card);
      }
      if (triggerPassiveMushrooms(game, player, 'play_tree')) return { ok: true };
    }

    if (!asSapling && card.tags?.includes('alpine')) {
      if (triggerPassiveMushrooms(game, player, 'play_alpine')) return { ok: true };
    }

    if (!asSapling) {
      if (card.effect?.type === 'draw_deck') {
        const dr = drawCardsToHand(game, player, card.effect.count, card.name);
        if (dr.ended) return { ok: true };
      }

      const bonusMatched =
        card.bonus &&
        cost > 0 &&
        payRes.paymentCards.every((pc) => cardHasTreeSymbol(pc, card.treeSymbol));

      if (bonusMatched) {
        if (triggerSmugglersCaveOnBonus(game, player, payRes.paymentCards)) return { ok: true };
        const ended = applyBonus(game, player, card.bonus, card.name, card.treeSymbol);
        if (ended) return { ok: true };
      }
    }

    if (!isMoleChain) {
      advanceAfterPendingCheck(game);
    }
    return { ok: true };
  }

  // 2) 打出双面生态卡（top/bottom 或 left/right）
  if (card.kind !== 'split_tb' && card.kind !== 'split_lr') {
    return { ok: false, error: '该卡为树木/灌木卡，请直接种植' };
  }
  const validHalves = card.kind === 'split_tb' ? ['top', 'bottom'] : ['left', 'right'];
  if (!validHalves.includes(half)) {
    return { ok: false, error: '无效的半面选择' };
  }
  const halfData = card[half];
  const tree = player.forest.find((t) => t.uid === treeUid);
  if (!tree) return { ok: false, error: '请先选择一棵已种植的树木或灌木' };
  if (!canAttachToSlot(tree, half, halfData.species)) {
    return { ok: false, error: '该槽位已被占用或不符合叠放规则' };
  }

  const cost = isFree ? 0 : halfData.cost;
  const payRes = validatePayments(player, cardId, isFree ? [] : paymentIds, cost);
  if (!payRes.ok) return payRes;

  removeCardIdsFromHand(player, isFree ? [cardId] : [cardId, ...paymentIds]);
  for (const pc of payRes.paymentCards) game.clearing.push(pc);

  const dwellerNode = {
    uid: `dw-${game.uidSeq++}`,
    cardId: card.id,
    species: halfData.species,
    name: halfData.name,
    expansion: halfData.expansion || 'base',
    treeSymbol: halfData.treeSymbol,
    tags: [...halfData.tags],
    position: halfData.position,
    slot: half,
    playedTurn: game.turnNumber,
    playedFree: isFree
  };
  tree.slots[half].push(dwellerNode);

  const dirCN = { top: '顶部', bottom: '底部', left: '左侧', right: '右侧' }[half];
  pushLog(
    game,
    isFree
      ? `✨ ${player.name} 免费在「${tree.name}」${dirCN}放下了「${halfData.name}」`
      : `🐾 ${player.name} 支付 ${cost} 张牌，在「${tree.name}」${dirCN}放下了「${halfData.name}」`,
    'play'
  );
  setEvent(game, 'play_dweller', {
    playerId: player.id,
    species: halfData.species,
    name: halfData.name,
    treeUid: tree.uid,
    slot: half,
    treeSymbol: halfData.treeSymbol
  });

  // 常驻灌木触发（含免费打出时也触发）
  if (triggerPassiveShrubs(game, player, halfData.tags)) return { ok: true };

  // 常驻蘑菇触发（在支付费用之后、效果与奖励之前；不触发刚刚打出的蘑菇自身）
  if (half === 'top') {
    if (triggerPassiveMushrooms(game, player, 'play_top', dwellerNode.uid)) return { ok: true };
  } else if (half === 'bottom') {
    if (triggerPassiveMushrooms(game, player, 'play_bottom', dwellerNode.uid)) return { ok: true };
  }
  if (halfData.tags.includes('pawed')) {
    if (triggerPassiveMushrooms(game, player, 'play_pawed', dwellerNode.uid)) return { ok: true };
  }
  if (halfData.tags.includes('alpine')) {
    if (triggerPassiveMushrooms(game, player, 'play_alpine', dwellerNode.uid)) return { ok: true };
  }

  // 免费打出的卡不触发自身效果与奖励
  if (!isFree) {
    if (halfData.effect) {
      const ended = applyEffect(game, player, halfData.effect, halfData.name);
      if (ended) return { ok: true };
    }

    const bonusMatched =
      halfData.bonus &&
      cost > 0 &&
      payRes.paymentCards.every((pc) => cardHasTreeSymbol(pc, halfData.treeSymbol));

    if (bonusMatched) {
      if (triggerSmugglersCaveOnBonus(game, player, payRes.paymentCards)) return { ok: true };
      const ended = applyBonus(game, player, halfData.bonus, halfData.name, halfData.treeSymbol);
      if (ended) return { ok: true };
    }
  }

  if (!isMoleChain && !isFree) {
    advanceAfterPendingCheck(game);
  }
  return { ok: true };
}

function applyEffect(game, player, effect, sourceName) {
  switch (effect.type) {
    case 'draw_deck': {
      const r = drawCardsToHand(game, player, effect.count, sourceName);
      return r.ended;
    }
    case 'extra_turn':
      game.extraTurns += 1;
      pushLog(game, `⚡ 「${sourceName}」效果触发：${player.name} 获得额外回合！`, 'bonus');
      return false;
    case 'extra_turn_if_tag': {
      if (countByTag(player, effect.tag) > 0) {
        game.extraTurns += 1;
        pushLog(game, `⚡ 「${sourceName}」效果触发：森林已有对应物种，${player.name} 获得额外回合！`, 'bonus');
      }
      return false;
    }
    case 'clearing_to_cave': {
      const cnt = game.clearing.length;
      if (cnt > 0) {
        const swept = [...game.clearing];
        game.clearing = [];
        pushLog(game, `🐻 「${sourceName}」横扫林间空地！将 ${cnt} 张牌全部收入洞穴`, 'effect');
        const cr = addCardsToCave(game, player, swept, sourceName);
        if (cr.ended) return true;
      }
      return false;
    }
    case 'clearing_tags_to_cave': {
      const matched = [];
      const kept = [];
      for (const c of game.clearing) {
        if (cardHasAnyTag(c, effect.tags)) matched.push(c);
        else kept.push(c);
      }
      if (matched.length > 0) {
        game.clearing = kept;
        pushLog(game, `🐝 「${sourceName}」收走了空地中 ${matched.length} 张昆虫/植物/蘑菇牌收入洞穴！`, 'effect');
        const cr = addCardsToCave(game, player, matched, sourceName);
        if (cr.ended) return true;
      }
      return false;
    }
    case 'clearing_pick_to_cave': {
      if (game.clearing.length > 0) {
        game.turnState.pending.push({
          type: 'clearing_to_cave',
          max: effect.max || 2,
          sourceName
        });
      }
      return false;
    }
    case 'magpie_clearing': {
      if (game.clearing.length > 0) {
        game.turnState.pending.push({
          type: 'magpie_pick',
          sourceName
        });
      }
      return false;
    }
    case 'take_clearing_one': {
      if (game.clearing.length > 0 && player.hand.length < HAND_LIMIT) {
        game.turnState.pending.push({
          type: 'take_clearing',
          max: 1,
          sourceName
        });
      }
      return false;
    }
    case 'draw_per_tag': {
      const n = countByTag(player, effect.tag);
      if (n > 0) {
        const r = drawCardsToHand(game, player, n, `${sourceName} (${n}张)`);
        return r.ended;
      }
      return false;
    }
    case 'draw_per_species': {
      const n = countBySpecies(player, effect.species);
      if (n > 0) {
        const r = drawCardsToHand(game, player, n, `${sourceName} (${n}只)`);
        return r.ended;
      }
      return false;
    }
    case 'draw_per_hares': {
      const n = countAllHares(player);
      if (n > 0) {
        const r = drawCardsToHand(game, player, n, `${sourceName} (${n}只野兔)`);
        return r.ended;
      }
      return false;
    }
    case 'raccoon_cave': {
      if (player.hand.length > 0) {
        game.turnState.pending.push({
          type: 'raccoon_cave',
          sourceName
        });
      }
      return false;
    }
    case 'water_vole_saplings': {
      if (player.hand.length > 0) {
        game.turnState.pending.push({
          type: 'water_vole',
          sourceName
        });
      }
      return false;
    }
    case 'free_play': {
      game.turnState.pending.push({
        type: 'free_play',
        tag: effect.tag || null,
        species: effect.species || null,
        multi: false,
        sourceName
      });
      return false;
    }
    case 'free_play_many': {
      game.turnState.pending.push({
        type: 'free_play',
        tag: effect.tag || null,
        species: effect.species || null,
        multi: true,
        sourceName
      });
      return false;
    }
    case 'mole_chain': {
      game.turnState.pending.push({
        type: 'mole_play',
        sourceName
      });
      return false;
    }
    default:
      return false;
  }
}

function applyBonus(game, player, bonus, sourceName, treeSymbol) {
  const symName = TREE_SPECIES[treeSymbol]?.name || '';
  setEvent(game, 'bonus_triggered', { playerId: player.id, sourceName, treeSymbol });
  switch (bonus.type) {
    case 'draw_deck': {
      pushLog(game, `🌟 ${player.name} 全「${symName}」色支付激活「${sourceName}」奖励！`, 'bonus');
      const r = drawCardsToHand(game, player, bonus.count, `${sourceName}奖励`);
      return r.ended;
    }
    case 'extra_turn':
      game.extraTurns += 1;
      pushLog(game, `🌟 ${player.name} 全「${symName}」色支付激活「${sourceName}」奖励：获得额外回合！`, 'bonus');
      return false;
    case 'draw_and_extra_turn': {
      game.extraTurns += 1;
      pushLog(game, `🌟 ${player.name} 全「${symName}」色支付激活「${sourceName}」奖励：抽 1 张牌 + 额外回合！`, 'bonus');
      const r = drawCardsToHand(game, player, bonus.count || 1, `${sourceName}奖励`);
      return r.ended;
    }
    case 'free_play': {
      pushLog(game, `🌟 ${player.name} 全「${symName}」色支付激活「${sourceName}」奖励：可免费打出 1 张手牌！`, 'bonus');
      game.turnState.pending.push({
        type: 'free_play',
        tag: bonus.tag || null,
        species: bonus.species || null,
        multi: false,
        sourceName
      });
      return false;
    }
    case 'take_clearing_tag': {
      const taken = [];
      const kept = [];
      for (const c of game.clearing) {
        if (cardHasAnyTag(c, [bonus.tag]) && player.hand.length + taken.length < HAND_LIMIT) {
          taken.push(c);
        } else {
          kept.push(c);
        }
      }
      game.clearing = kept;
      player.hand.push(...taken);
      pushLog(game, `🌟 ${player.name} 全「${symName}」色支付激活「${sourceName}」奖励：从空地拿回 ${taken.length} 张牌！`, 'bonus');
      return false;
    }
    default:
      return false;
  }
}

function validatePayments(player, playedCardId, paymentIds, requiredCost) {
  if (!Array.isArray(paymentIds) || paymentIds.length !== requiredCost) {
    return { ok: false, error: `需要支付恰好 ${requiredCost} 张手牌` };
  }
  const unique = new Set(paymentIds);
  if (unique.size !== paymentIds.length) return { ok: false, error: '支付卡牌存在重复' };
  if (unique.has(playedCardId)) return { ok: false, error: '不能用正在打出的卡本身支付费用' };
  const paymentCards = [];
  for (const pid of paymentIds) {
    const found = player.hand.find((c) => c.id === pid);
    if (!found) return { ok: false, error: '支付的卡牌不在手牌中' };
    paymentCards.push(found);
  }
  return { ok: true, paymentCards };
}

function removeCardIdsFromHand(player, ids) {
  const idSet = new Set(ids);
  player.hand = player.hand.filter((c) => !idSet.has(c.id));
}

function applyAction(game, playerId, action) {
  if (!game || game.status !== 'playing') {
    return { ok: false, error: '当前对局未在进行中' };
  }

  if (game.phase === 'mulligan') {
    if (action.type !== 'MULLIGAN') {
      return { ok: false, error: '请先完成起手重抽确认' };
    }
    const p = game.players.find((pl) => pl.id === playerId);
    if (!p || !p.mulliganEligible || p.mulliganDone) {
      return { ok: false, error: '你无需重抽起手手牌' };
    }
    performMulliganForPlayer(game, p, Boolean(action.redraw));
    checkMulliganComplete(game);
    return { ok: true };
  }

  const active = game.players[game.currentPlayerIndex];
  if (!active || active.id !== playerId) {
    return { ok: false, error: '还没轮到你的回合' };
  }

  const pending = game.turnState.pending[0] || null;

  // 2) 处理挂起子步骤
  if (pending) {
    if (action.type === 'SKIP_PENDING') {
      game.turnState.pending.shift();
      advanceAfterPendingCheck(game);
      return { ok: true };
    }

    if (pending.type === 'free_play') {
      if (action.type !== 'RESOLVE_FREE_PLAY') {
        return { ok: false, error: '请先选择要免费打出的卡牌，或点击跳过' };
      }
      const card = active.hand.find((c) => c.id === action.cardId);
      if (!card) return { ok: false, error: '未找到手牌' };
      const halfData = card[action.half];
      if (
        !halfData ||
        (pending.tag && !halfData.tags.includes(pending.tag)) ||
        (pending.species && halfData.species !== pending.species)
      ) {
        return { ok: false, error: '该卡牌不符合免费打出的物种要求' };
      }
      const r = executePlayCard(
        game,
        active,
        { cardId: action.cardId, playKind: 'dweller', half: action.half, treeUid: action.treeUid },
        { isFree: true }
      );
      if (!r.ok) return r;
      if (game.status === 'finished') return { ok: true };
      if (!pending.multi) {
        game.turnState.pending.shift();
      }
      advanceAfterPendingCheck(game);
      return { ok: true };
    }

    if (pending.type === 'raccoon_cave') {
      if (action.type !== 'RESOLVE_RACCOON') {
        return { ok: false, error: '请选择要藏入洞穴的手牌（可 0 张）' };
      }
      const ids = Array.isArray(action.cardIds) ? [...new Set(action.cardIds)] : [];
      const chosen = [];
      for (const id of ids) {
        const c = active.hand.find((h) => h.id === id);
        if (!c) return { ok: false, error: '选择的牌不在手牌中' };
        chosen.push(c);
      }
      if (chosen.length > 0) {
        removeCardIdsFromHand(active, ids);
        pushLog(game, `🦝 ${active.name} 用浣熊藏了 ${chosen.length} 张牌入洞穴，并补抽等量新牌`, 'effect');
        const cr = addCardsToCave(game, active, chosen, '浣熊');
        if (cr.ended) return { ok: true };
        const dr = drawCardsToHand(game, active, chosen.length, '');
        if (dr.ended) return { ok: true };
      }
      game.turnState.pending.shift();
      advanceAfterPendingCheck(game);
      return { ok: true };
    }

    if (pending.type === 'clearing_to_cave') {
      if (action.type !== 'RESOLVE_CLEARING_CAVE') {
        return { ok: false, error: `请从空地选择至多 ${pending.max} 张牌收入洞穴，或跳过` };
      }
      const ids = Array.isArray(action.cardIds) ? [...new Set(action.cardIds)] : [];
      if (ids.length > (pending.max || 2)) {
        return { ok: false, error: `最多只能选择 ${pending.max || 2} 张空地牌` };
      }
      const chosen = [];
      for (const id of ids) {
        const c = game.clearing.find((cl) => cl.id === id);
        if (!c) return { ok: false, error: '选择的卡牌不在空地中' };
        chosen.push(c);
      }
      if (chosen.length > 0) {
        const idSet = new Set(ids);
        game.clearing = game.clearing.filter((c) => !idSet.has(c.id));
        pushLog(game, `🦅 ${active.name} 用「${pending.sourceName}」将空地 ${chosen.length} 张牌收入洞穴`, 'effect');
        const cr = addCardsToCave(game, active, chosen, pending.sourceName);
        if (cr.ended) return { ok: true };
      }
      game.turnState.pending.shift();
      advanceAfterPendingCheck(game);
      return { ok: true };
    }

    if (pending.type === 'take_clearing') {
      if (action.type !== 'RESOLVE_TAKE_CLEARING') {
        return { ok: false, error: '请从空地选择 1 张牌加入手牌，或跳过' };
      }
      const cardId = action.cardId;
      if (cardId) {
        const idx = game.clearing.findIndex((c) => c.id === cardId);
        if (idx < 0) return { ok: false, error: '空地中未找到该牌' };
        if (active.hand.length < HAND_LIMIT) {
          const [taken] = game.clearing.splice(idx, 1);
          active.hand.push(taken);
          pushLog(game, `🐈 ${active.name} 用「${pending.sourceName}」从空地拾取了 1 张牌`, 'effect');
        }
      }
      game.turnState.pending.shift();
      advanceAfterPendingCheck(game);
      return { ok: true };
    }

    if (pending.type === 'magpie_pick') {
      if (action.type !== 'RESOLVE_MAGPIE') {
        return { ok: false, error: '请为欧亚喜鹊选择空地牌，或跳过' };
      }
      const { handCardId, caveCardId } = action;
      if (handCardId && caveCardId && handCardId === caveCardId) {
        return { ok: false, error: '不能将同一张空地牌既入手牌又入洞穴' };
      }
      if (handCardId && active.hand.length < HAND_LIMIT) {
        const idx = game.clearing.findIndex((c) => c.id === handCardId);
        if (idx < 0) return { ok: false, error: '选择加入手牌的卡不在空地中' };
        const [taken] = game.clearing.splice(idx, 1);
        active.hand.push(taken);
        pushLog(game, `🐦 ${active.name} 用欧亚喜鹊从空地拾取了 1 张牌到手牌`, 'effect');
      }
      if (caveCardId) {
        const idx = game.clearing.findIndex((c) => c.id === caveCardId);
        if (idx < 0) return { ok: false, error: '选择放入洞穴的卡不在空地中' };
        const [tucked] = game.clearing.splice(idx, 1);
        pushLog(game, `🐦 ${active.name} 用欧亚喜鹊将空地 1 张牌藏入洞穴`, 'effect');
        const cr = addCardsToCave(game, active, [tucked], '欧亚喜鹊');
        if (cr.ended) return { ok: true };
      }
      game.turnState.pending.shift();
      advanceAfterPendingCheck(game);
      return { ok: true };
    }

    if (pending.type === 'water_vole') {
      if (action.type !== 'RESOLVE_WATER_VOLE') {
        return { ok: false, error: '请选择要免费倒扣种为小树苗的手牌，或跳过' };
      }
      const ids = Array.isArray(action.cardIds) ? [...new Set(action.cardIds)] : [];
      for (const id of ids) {
        if (!active.hand.some((c) => c.id === id)) {
          return { ok: false, error: '选择的卡牌不在手牌中' };
        }
      }
      if (ids.length > 0) {
        removeCardIdsFromHand(active, ids);
        for (const id of ids) {
          active.forest.push({
            uid: `tr-${game.uidSeq++}`,
            isSapling: true,
            isShrub: false,
            species: null,
            name: '小树苗',
            treeSymbol: null,
            tags: ['tree'],
            expansion: 'base',
            cardId: id,
            playedTurn: game.turnNumber,
            slots: { top: [], bottom: [], left: [], right: [] }
          });
          const flip = drawOneFromDeck(game);
          if (flip.ended) return { ok: true };
          if (flip.card) game.clearing.push(flip.card);
        }
        pushLog(game, `🦫 ${active.name} 用水䶄免费种下了 ${ids.length} 棵小树苗！`, 'effect');
        setEvent(game, 'play_tree', { playerId: active.id, species: 'sapling', name: '小树苗' });
      }
      game.turnState.pending.shift();
      advanceAfterPendingCheck(game);
      return { ok: true };
    }

    if (pending.type === 'mole_play') {
      if (action.type !== 'PLAY_CARD') {
        return { ok: false, error: '鼹鼠爆发中：请继续打出手牌，或点击「结束连打」' };
      }
      const prevLen = game.turnState.pending.length;
      const r = executePlayCard(game, active, action, { isMoleChain: true });
      if (!r.ok) return r;
      if (game.status === 'finished') return { ok: true };
      // 若在鼹鼠连打中打出的牌触发了新的挂起子步骤，将其提到 mole_play 之前优先结算
      if (game.turnState.pending.length > prevLen) {
        const newlyAdded = game.turnState.pending.splice(prevLen);
        game.turnState.pending.unshift(...newlyAdded);
      }
      if (active.hand.length === 0) {
        const moleIdx = game.turnState.pending.findIndex((item) => item.type === 'mole_play');
        if (moleIdx >= 0) game.turnState.pending.splice(moleIdx, 1);
      }
      advanceAfterPendingCheck(game);
      return { ok: true };
    }
  }

  // 3) 正常回合行动：二选一
  if (action.type === 'DRAW_CARD') {
    if (game.turnState.mode === 'play') {
      return { ok: false, error: '本回合已选择打牌' };
    }
    if (active.hand.length >= HAND_LIMIT) {
      return { ok: false, error: '手牌已达 10 张上限，无法继续抽牌，请打出一张牌' };
    }
    if (game.turnState.drawsLeft <= 0) {
      return { ok: false, error: '本回合抽牌次数已用完' };
    }

    if (action.source === 'clearing') {
      const idx = game.clearing.findIndex((c) => c.id === action.cardId);
      if (idx < 0) return { ok: false, error: '林间空地中未找到该牌' };
      const [taken] = game.clearing.splice(idx, 1);
      active.hand.push(taken);
      pushLog(game, `✋ ${active.name} 从林间空地拾取了一张卡牌`, 'draw');
      setEvent(game, 'draw_clearing', { playerId: active.id, cardId: taken.id });
    } else if (action.source === 'deck') {
      const res = drawOneFromDeck(game);
      if (res.ended) return { ok: true };
      if (res.card) {
        active.hand.push(res.card);
        pushLog(game, `🃏 ${active.name} 从牌库顶抽了 1 张牌`, 'draw');
        setEvent(game, 'draw_deck', { playerId: active.id });
      }
    } else {
      return { ok: false, error: '无效的抽牌来源' };
    }

    game.turnState.mode = 'draw';
    game.turnState.drawsLeft -= 1;

    if (
      game.turnState.drawsLeft <= 0 ||
      active.hand.length >= HAND_LIMIT ||
      (game.deck.length === 0 && game.clearing.length === 0)
    ) {
      endTurn(game);
    }
    return { ok: true };
  }

  if (action.type === 'PLAY_CARD') {
    if (game.turnState.mode === 'draw') {
      return { ok: false, error: '本回合已开始抽牌，请完成抽牌' };
    }
    game.turnState.mode = 'play';
    const r = executePlayCard(game, active, action, {});
    if (!r.ok) {
      game.turnState.mode = null;
      return r;
    }
    return { ok: true };
  }

  return { ok: false, error: '未知操作类型' };
}

// ==================== 客户端视角裁剪 ====================

function buildClientView(game, viewerId) {
  if (!game) return null;
  const activePlayer = game.players[game.currentPlayerIndex];

  const playersView = game.players.map((p, idx) => {
    const isMe = p.id === viewerId;
    const scoreBreakdown = computePlayerScoreBreakdown(game, idx);
    return {
      id: p.id,
      name: p.name,
      opyUsername: p.opyUsername || '',
      isBot: p.isBot,
      avatarColor: p.avatarColor,
      caveType: p.caveType || 'default',
      handCount: p.hand.length,
      hand: isMe ? p.hand : null,
      forest: p.forest,
      caveCount: p.cave.length,
      cave: (isMe || game.status === 'finished') ? p.cave : null,
      score: scoreBreakdown.total,
      scoreBreakdown,
      mulliganEligible: isMe ? p.mulliganEligible : false,
      mulliganDone: p.mulliganDone
    };
  });

  const me = playersView.find((p) => p.id === viewerId) || null;
  const pending = game.turnState.pending[0] || null;
  let pendingInfo = null;
  if (pending && activePlayer?.id === viewerId) {
    pendingInfo = { ...pending };
    if (pending.type === 'free_play') {
      pendingInfo.options = getPlayableHalvesForFilter(
        game.players[game.currentPlayerIndex],
        pending.tag,
        pending.species
      );
    }
  } else if (pending) {
    pendingInfo = { type: pending.type, sourceName: pending.sourceName, tag: pending.tag, species: pending.species };
  }

  return {
    status: game.status,
    phase: game.phase,
    expansions: game.expansions || [],
    playerCount: game.playerCount,
    removedCount: game.removedCount,
    deckCount: game.deck.length,
    clearing: game.clearing,
    winterCount: game.winterCount,
    round: game.round,
    turnNumber: game.turnNumber,
    currentPlayerIndex: game.currentPlayerIndex,
    activePlayerId: activePlayer?.id || null,
    extraTurns: game.extraTurns,
    turnState: {
      mode: game.turnState.mode,
      drawsLeft: game.turnState.drawsLeft,
      pending: pendingInfo
    },
    players: playersView,
    me,
    logs: game.logs.slice(-50),
    lastEvent: game.lastEvent,
    rankings: game.rankings,
    catalog: getStaticCatalog()
  };
}

// ==================== 智能 AI 决策 ====================

function pickPaymentCards(hand, excludeId, cost, preferSymbol) {
  if (cost <= 0) return [];
  const candidates = hand.filter((c) => c.id !== excludeId);
  if (candidates.length < cost) return null;

  const matching = preferSymbol ? candidates.filter((c) => cardHasTreeSymbol(c, preferSymbol)) : [];
  const sortByDiscardValue = (arr) =>
    [...arr].sort((a, b) => {
      const va = a.kind === 'tree' || a.kind === 'shrub' ? (a.cost === 0 ? 5 : 4) : 2;
      const vb = b.kind === 'tree' || b.kind === 'shrub' ? (b.cost === 0 ? 5 : 4) : 2;
      return va - vb;
    });

  if (preferSymbol && matching.length >= cost) {
    return sortByDiscardValue(matching).slice(0, cost).map((c) => c.id);
  }
  return sortByDiscardValue(candidates).slice(0, cost).map((c) => c.id);
}

function decideBotAction(game) {
  if (!game || game.status !== 'playing') return null;

  if (game.phase === 'mulligan') {
    const pendingBot = game.players.find((p) => p.isBot && p.mulliganEligible && !p.mulliganDone);
    if (pendingBot) return { playerId: pendingBot.id, action: { type: 'MULLIGAN', redraw: true } };
    return null;
  }

  const bot = game.players[game.currentPlayerIndex];
  if (!bot || !bot.isBot) return null;
  const pending = game.turnState.pending[0] || null;

  if (pending) {
    if (pending.type === 'free_play') {
      const opts = getPlayableHalvesForFilter(bot, pending.tag, pending.species);
      if (opts.length > 0) {
        const pick = opts[0];
        return {
          type: 'RESOLVE_FREE_PLAY',
          cardId: pick.cardId,
          half: pick.half,
          treeUid: pick.validTreeUids[0]
        };
      }
      return { type: 'SKIP_PENDING' };
    }
    if (pending.type === 'raccoon_cave') {
      if (bot.caveType === 'lonely_cave' && bot.cave.length === 0) {
        return { type: 'RESOLVE_RACCOON', cardIds: [] };
      }
      const toHide = bot.hand.filter((c) => c.kind !== 'tree').slice(0, Math.min(2, bot.hand.length)).map((c) => c.id);
      return { type: 'RESOLVE_RACCOON', cardIds: toHide };
    }
    if (pending.type === 'clearing_to_cave') {
      if (bot.caveType === 'lonely_cave' && bot.cave.length === 0) {
        return { type: 'RESOLVE_CLEARING_CAVE', cardIds: [] };
      }
      const ids = game.clearing.slice(0, Math.min(pending.max || 2, game.clearing.length)).map((c) => c.id);
      return { type: 'RESOLVE_CLEARING_CAVE', cardIds: ids };
    }
    if (pending.type === 'take_clearing') {
      if (game.clearing.length > 0 && bot.hand.length < HAND_LIMIT) {
        return { type: 'RESOLVE_TAKE_CLEARING', cardId: game.clearing[0].id };
      }
      return { type: 'SKIP_PENDING' };
    }
    if (pending.type === 'magpie_pick') {
      const handCardId = game.clearing[0] && bot.hand.length < HAND_LIMIT ? game.clearing[0].id : null;
      const avoidCave = bot.caveType === 'lonely_cave' && bot.cave.length === 0;
      const caveCardId = !avoidCave && game.clearing[1] ? game.clearing[1].id : null;
      return { type: 'RESOLVE_MAGPIE', handCardId, caveCardId };
    }
    if (pending.type === 'water_vole') {
      const toPlant = bot.hand.filter((c) => c.kind !== 'tree').slice(0, 2).map((c) => c.id);
      return { type: 'RESOLVE_WATER_VOLE', cardIds: toPlant };
    }
    if (pending.type === 'mole_play') {
      const zeroMove = findBestPlayMove(game, bot, { maxCost: 0 });
      if (zeroMove) return zeroMove.action;
      return { type: 'SKIP_PENDING' };
    }
  }

  if (game.turnState.mode === 'draw') {
    return chooseBestDraw(game, bot);
  }

  const bestPlay = findBestPlayMove(game, bot);

  if (bot.hand.length >= HAND_LIMIT) {
    if (bestPlay) return bestPlay.action;
    return {
      type: 'PLAY_CARD',
      playKind: 'tree',
      asSapling: true,
      cardId: bot.hand[0].id,
      paymentIds: []
    };
  }

  if (bot.forest.length === 0 && bestPlay) {
    return bestPlay.action;
  }

  if (bestPlay && (bestPlay.score >= 5 || bot.hand.length >= 7)) {
    return bestPlay.action;
  }

  return chooseBestDraw(game, bot);
}

function chooseBestDraw(game, bot) {
  if (game.clearing.length > 0) {
    const needTree = bot.forest.length < 3 && !bot.hand.some((c) => c.kind === 'tree');
    if (needTree) {
      const clearingTree = game.clearing.find((c) => c.kind === 'tree');
      if (clearingTree) return { type: 'DRAW_CARD', source: 'clearing', cardId: clearingTree.id };
    }
    const niceCard = game.clearing.find(
      (c) =>
        (c.kind === 'tree' && c.cost <= 1) ||
        c.kind === 'shrub' ||
        (c.kind === 'split_lr' && (c.left.species === 'european_hare' || c.right.species === 'european_hare')) ||
        (c.kind === 'split_tb' && c.top.tags.includes('butterfly'))
    );
    if (niceCard && Math.random() < 0.65) {
      return { type: 'DRAW_CARD', source: 'clearing', cardId: niceCard.id };
    }
  }
  if (game.deck.length > 0) {
    return { type: 'DRAW_CARD', source: 'deck' };
  }
  if (game.clearing.length > 0) {
    return { type: 'DRAW_CARD', source: 'clearing', cardId: game.clearing[0].id };
  }
  return null;
}

function findBestPlayMove(game, bot, opts = {}) {
  const maxCost = opts.maxCost ?? 99;
  const moves = [];

  for (const card of bot.hand) {
    // 方案 A：种真树或林缘灌木
    if ((card.kind === 'tree' || card.kind === 'shrub') && card.cost <= maxCost && bot.hand.length - 1 >= card.cost) {
      const preferSym = card.bonus ? card.treeSymbol : null;
      const paymentIds = pickPaymentCards(bot.hand, card.id, card.cost, preferSym);
      if (paymentIds) {
        const bonusHit =
          card.bonus &&
          card.cost > 0 &&
          paymentIds.every((id) => cardHasTreeSymbol(bot.hand.find((c) => c.id === id), card.treeSymbol));
        let score = (card.kind === 'shrub' ? 5.5 : 6) - card.cost * 1.4;
        if (bot.forest.length < 4) score += 4;
        if (card.effect?.type === 'draw_deck') score += 3;
        if (card.kind === 'shrub' && game.winterCount === 0) score += 3.5;
        if (bonusHit) score += 6;
        if (card.species === 'horse_chestnut' || card.species === 'beech' || card.species === 'swiss_pine') score += 2;
        moves.push({
          score,
          action: { type: 'PLAY_CARD', playKind: card.kind, asSapling: false, cardId: card.id, paymentIds }
        });
      }
    }

    // 方案 B：生态卡半面
    if (card.kind === 'split_tb' || card.kind === 'split_lr') {
      const halves = card.kind === 'split_tb' ? ['top', 'bottom'] : ['left', 'right'];
      for (const hKey of halves) {
        const h = card[hKey];
        if (h.cost > maxCost || bot.hand.length - 1 < h.cost) continue;
        const validTrees = bot.forest.filter((t) => canAttachToSlot(t, hKey, h.species));
        if (validTrees.length === 0) continue;

        const preferSym = h.bonus ? h.treeSymbol : null;
        const paymentIds = pickPaymentCards(bot.hand, card.id, h.cost, preferSym);
        if (!paymentIds) continue;

        const bonusHit =
          h.bonus &&
          h.cost > 0 &&
          paymentIds.every((id) => cardHasTreeSymbol(bot.hand.find((c) => c.id === id), h.treeSymbol));

        let bestTree = validTrees[0];
        let treeBonus = 0;
        for (const t of validTrees) {
          let tb = 0;
          if (t.species === 'silver_fir' || t.species === 'christmas_tree') tb += 3;
          if (h.species === 'red_squirrel' && t.species === 'oak') tb += 7;
          if (h.species === 'chaffinch' && t.species === 'beech') tb += 7;
          if (h.species === 'nightingale' && t.isShrub) tb += 8;
          if (h.species === 'leatherbug' && t.isShrub) tb += 3;
          if (h.species === 'european_polecat' && countTreeAttachedTotal(t) === 0) tb += 9;
          if (h.species === 'violet_carpenter_bee' && ['beech', 'horse_chestnut', 'linden'].includes(t.species)) tb += 5;
          if (h.species === 'european_fat_dormouse') {
            const opp = hKey === 'left' ? 'right' : 'left';
            if (t.slots[opp].some((x) => x.tags.includes('bat'))) tb += 14;
          }
          if (h.species === 'common_toad' && t.slots.bottom.length === 1) tb += 9;
          if (tb > treeBonus) {
            treeBonus = tb;
            bestTree = t;
          }
        }

        let score = 4 + treeBonus - h.cost * 1.5;
        if (h.effect?.type === 'draw_deck') score += 3;
        if (h.effect?.type === 'extra_turn') score += 6;
        if (h.effect?.type === 'extra_turn_if_tag' && countByTag(bot, h.effect.tag) > 0) score += 7;
        if (h.effect?.type === 'clearing_to_cave') score += game.clearing.length * 1.5;
        if (h.effect?.type === 'passive_mushroom' && game.winterCount === 0) score += 5;
        if (h.species === 'european_hare' || h.species === 'mountain_hare') score += 3 + countAllHares(bot) * 2;
        if (h.tags.includes('butterfly')) score += 4;
        if (h.species === 'goshawk') score += countByTag(bot, 'bird') * 2.5;
        if (h.species === 'wolf') score += countByTag(bot, 'deer') * 4;
        if (h.species === 'red_fox' || h.species === 'arctic_fox') score += countAllHares(bot) * 2.5;
        if (h.species === 'wild_boar_female') score += countBySpecies(bot, 'squeaker') * 6;
        if (h.species === 'barn_owl') score += countByTag(bot, 'bat') * 3;
        if (bonusHit) score += 6;

        moves.push({
          score,
          action: {
            type: 'PLAY_CARD',
            playKind: 'dweller',
            cardId: card.id,
            half: hKey,
            treeUid: bestTree.uid,
            paymentIds
          }
        });
      }
    }
  }

  if (bot.forest.length === 0 && moves.length === 0 && bot.hand.length > 0) {
    moves.push({
      score: 5,
      action: { type: 'PLAY_CARD', playKind: 'tree', asSapling: true, cardId: bot.hand[0].id, paymentIds: [] }
    });
  }

  moves.sort((a, b) => b.score - a.score);
  return moves[0] || null;
}

module.exports = {
  HAND_LIMIT,
  CLEARING_LIMIT,
  SETUP_REMOVALS,
  createGame,
  applyAction,
  buildClientView,
  computePlayerScoreBreakdown,
  computeRankings,
  decideBotAction,
  canAttachToSlot
};
