/**
 * 《森森不息》（Forest Shuffle / Mischwald）完整卡牌配置
 * - 原版基础 180 张（66 树 + 48 上下 + 44 左右 = 158 主牌 + 3 冬季卡）
 * - 扩展 1《阿尔卑斯》（Alpine）：+36 张（14 高山树 + 12 上下 + 10 左右）
 * - 扩展 2《林缘》（Woodland Edge）：+36 张（12 灌木 + 12 上下 + 12 左右）
 * - 扩展 3《探索》（Exploration）：+15 张精选 Promo 卡（P001~P028）+ 5 张非对称特殊洞穴
 */

const EXPANSIONS_META = {
  alpine: {
    id: 'alpine',
    name: '阿尔卑斯',
    en: 'Alpine',
    icon: '🏔️',
    cardCount: 36,
    summary: '+36 张高山牌：2 种高山树木（落叶松/石松）+ 15 种高山动植物，强化洞穴、蝴蝶与高海拔生态联动。'
  },
  woodland_edge: {
    id: 'woodland_edge',
    name: '林缘',
    en: 'Woodland Edge',
    icon: '🌾',
    cardCount: 36,
    summary: '+36 张林缘牌：全新「灌木」机制（4 槽位 + 常驻摸牌引擎）+ 16 种林缘生物，支持异株荨麻叠蝶与水䶄种苗。'
  },
  exploration: {
    id: 'exploration',
    name: '探索',
    en: 'Exploration',
    icon: '🧭',
    cardCount: 15,
    summary: '5 张非对称特殊洞穴（替换普通洞穴）+ 15 张稀有 Promo 卡（毛桦、小熊猫、驼鹿、圣诞树、北极狐等）。'
  }
};

const VALID_EXPANSION_IDS = ['alpine', 'woodland_edge', 'exploration'];

function normalizeExpansions(raw) {
  if (!Array.isArray(raw)) return [];
  const set = new Set();
  for (const item of raw) {
    if (VALID_EXPANSION_IDS.includes(item)) set.add(item);
  }
  return VALID_EXPANSION_IDS.filter((id) => set.has(id));
}

const CAVE_SPECIES = {
  default: {
    id: 'default',
    name: '森林洞穴',
    en: 'Cave',
    expansion: 'base',
    art: 'cave',
    desc: '普通洞穴：放入洞穴的每张冬储卡牌在终局计 1 分。'
  },
  bat_cave: {
    id: 'bat_cave',
    name: '蝙蝠洞',
    en: 'Bat Cave',
    expansion: 'exploration',
    art: 'bat_cave',
    desc: '每张冬储牌 1 分；终局时森林中每有 1 只蝙蝠，额外 +3 分！'
  },
  collectors_cave: {
    id: 'collectors_cave',
    name: '收藏家洞穴',
    en: "Collectors' Cave",
    expansion: 'exploration',
    art: 'collectors_cave',
    desc: '放入此洞穴的每张冬储卡牌终局改为计 2 分（而非 1 分）！'
  },
  lonely_cave: {
    id: 'lonely_cave',
    name: '孤寂洞穴',
    en: 'Lonely Cave',
    expansion: 'exploration',
    art: 'lonely_cave',
    desc: '终局时若洞穴完全为空（0 张牌），直接获得 +12 分（否则每张 1 分）。'
  },
  smugglers_cave: {
    id: 'smugglers_cave',
    name: '走私者洞穴',
    en: "Smugglers' Cave",
    expansion: 'exploration',
    art: 'smugglers_cave',
    desc: '每次激活同色支付奖励（Bonus）时，自动将 1 张支付牌直接收入洞穴！'
  },
  supply_cave: {
    id: 'supply_cave',
    name: '补给洞穴',
    en: 'Supply Cave',
    expansion: 'exploration',
    art: 'supply_cave',
    desc: '每回合限 1 次：每当你将至少 1 张牌放入洞穴时，立刻从牌库抽 1 张牌！'
  }
};

const EXPLORATION_CAVE_IDS = ['bat_cave', 'collectors_cave', 'lonely_cave', 'smugglers_cave', 'supply_cave'];

const TREE_SPECIES = {
  // ===== 基础版 8 树种（66 张） =====
  linden: {
    id: 'linden',
    name: '椴树',
    en: 'Linden',
    expansion: 'base',
    color: '#eab308',
    bgTint: '#fef9c3',
    cost: 1,
    count: 9,
    treeSymbol: 'linden',
    tags: ['tree'],
    effect: null,
    bonus: null,
    scoreText: '每棵 1 分；若你的椴树数量全场最多（含并列），每棵改为 3 分',
    effectText: '',
    bonusText: ''
  },
  oak: {
    id: 'oak',
    name: '橡树',
    en: 'Oak',
    expansion: 'base',
    color: '#92400e',
    bgTint: '#fef3c7',
    cost: 2,
    count: 7,
    treeSymbol: 'oak',
    tags: ['tree'],
    effect: null,
    bonus: { type: 'extra_turn' },
    scoreText: '若森林集齐至少 8 种不同树木，每棵橡树 10 分（否则 0 分）',
    effectText: '',
    bonusText: '同色支付奖励：本回合结束后立即进行一个额外回合'
  },
  silver_fir: {
    id: 'silver_fir',
    name: '银冷杉',
    en: 'Silver Fir',
    expansion: 'base',
    color: '#0284c7',
    bgTint: '#e0f2fe',
    cost: 2,
    count: 6,
    treeSymbol: 'silver_fir',
    tags: ['tree'],
    effect: null,
    bonus: { type: 'free_play', tag: 'pawed' },
    scoreText: '这棵银冷杉四周每附着 1 张卡牌得 2 分',
    effectText: '',
    bonusText: '同色支付奖励：免费打出 1 张手牌中的爪类动物（不触发效果与奖励）'
  },
  birch: {
    id: 'birch',
    name: '桦树',
    en: 'Birch',
    expansion: 'base',
    color: '#65a30d',
    bgTint: '#ecfccb',
    cost: 0,
    count: 10,
    treeSymbol: 'birch',
    tags: ['tree'],
    effect: { type: 'draw_deck', count: 1 },
    bonus: null,
    scoreText: '固定 1 分',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: ''
  },
  beech: {
    id: 'beech',
    name: '山毛榉',
    en: 'Beech',
    expansion: 'base',
    color: '#15803d',
    bgTint: '#dcfce7',
    cost: 1,
    count: 10,
    treeSymbol: 'beech',
    tags: ['tree'],
    effect: { type: 'draw_deck', count: 1 },
    bonus: null,
    scoreText: '若森林中有至少 4 棵山毛榉，每棵 5 分（否则 0 分）',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: ''
  },
  sycamore: {
    id: 'sycamore',
    name: '枫树',
    en: 'Sycamore',
    expansion: 'base',
    color: '#dc2626',
    bgTint: '#fee2e2',
    cost: 2,
    count: 6,
    treeSymbol: 'sycamore',
    tags: ['tree'],
    effect: null,
    bonus: null,
    scoreText: '森林中每有 1 棵树（含树苗，不含灌木）得 1 分',
    effectText: '',
    bonusText: ''
  },
  douglas_fir: {
    id: 'douglas_fir',
    name: '花旗松',
    en: 'Douglas Fir',
    expansion: 'base',
    color: '#7c3aed',
    bgTint: '#ede9fe',
    cost: 2,
    count: 7,
    treeSymbol: 'douglas_fir',
    tags: ['tree'],
    effect: null,
    bonus: { type: 'extra_turn' },
    scoreText: '固定 5 分',
    effectText: '',
    bonusText: '同色支付奖励：本回合结束后立即进行一个额外回合'
  },
  horse_chestnut: {
    id: 'horse_chestnut',
    name: '七叶树',
    en: 'Horse Chestnut',
    expansion: 'base',
    color: '#ea580c',
    bgTint: '#ffedd5',
    cost: 1,
    count: 11,
    treeSymbol: 'horse_chestnut',
    tags: ['tree'],
    effect: null,
    bonus: null,
    scoreText: '按总棵数成套计分：1/2/3/4/5/6/7+ 棵得 1/4/9/16/25/36/49 分',
    effectText: '',
    bonusText: ''
  },

  // ===== 阿尔卑斯扩展 2 树种（14 张） =====
  european_larch: {
    id: 'european_larch',
    name: '欧洲落叶松',
    en: 'European Larch',
    expansion: 'alpine',
    color: '#0ea5e9',
    bgTint: '#e0f2fe',
    cost: 1,
    count: 7,
    treeSymbol: 'european_larch',
    tags: ['tree', 'alpine'],
    effect: null,
    bonus: null,
    scoreText: '固定 3 分（计入高山标记与不同树种）',
    effectText: '',
    bonusText: ''
  },
  swiss_pine: {
    id: 'swiss_pine',
    name: '瑞士石松',
    en: 'Swiss Pine',
    expansion: 'alpine',
    color: '#0f766e',
    bgTint: '#ccfbf1',
    cost: 1,
    count: 7,
    treeSymbol: 'swiss_pine',
    tags: ['tree', 'alpine'],
    effect: null,
    bonus: null,
    scoreText: '森林中每有 1 张带「高山🏔️」标记的卡（含自身）得 1 分',
    effectText: '',
    bonusText: ''
  },

  // ===== 探索扩展 4 张稀有 Promo 树种 =====
  moor_birch: {
    id: 'moor_birch',
    name: '毛桦',
    en: 'Moor Birch (P001)',
    expansion: 'exploration',
    color: '#84cc16',
    bgTint: '#ecfccb',
    cost: 0,
    count: 1,
    treeSymbol: 'birch',
    tags: ['tree', 'exploration'],
    effect: { type: 'draw_deck', count: 1 },
    bonus: null,
    scoreText: '固定 1 分（计入不同树种）',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: ''
  },
  palm_tree: {
    id: 'palm_tree',
    name: '棕榈树',
    en: 'Palm Tree (P004)',
    expansion: 'exploration',
    color: '#10b981',
    bgTint: '#d1fae5',
    cost: 1,
    count: 1,
    treeSymbol: 'linden',
    tags: ['tree', 'exploration'],
    effect: { type: 'draw_deck', count: 1 },
    bonus: null,
    scoreText: '森林中每有 1 张鸟类卡得 1 分',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: ''
  },
  turkey_oak: {
    id: 'turkey_oak',
    name: '土耳其橡树',
    en: 'Turkey Oak (P014)',
    expansion: 'exploration',
    color: '#b45309',
    bgTint: '#fef3c7',
    cost: 2,
    count: 1,
    treeSymbol: 'oak',
    tags: ['tree', 'exploration'],
    effect: null,
    bonus: { type: 'extra_turn' },
    scoreText: '森林中每有 1 张偶蹄动物卡得 2 分',
    effectText: '',
    bonusText: '同色支付奖励：本回合结束后立即进行一个额外回合'
  },
  christmas_tree: {
    id: 'christmas_tree',
    name: '圣诞树',
    en: 'O Christmas Tree (P015)',
    expansion: 'exploration',
    color: '#047857',
    bgTint: '#d1fae5',
    cost: 2,
    count: 1,
    treeSymbol: 'silver_fir',
    tags: ['tree', 'exploration'],
    effect: null,
    bonus: null,
    scoreText: '这棵圣诞树四周每附着 1 张卡牌得 3 分',
    effectText: '',
    bonusText: ''
  }
};

// 保持 TREE_SPECIES_LIST 为基础版 8 树种，确保与现有测试完全兼容
const TREE_SPECIES_LIST = [
  'linden', 'oak', 'silver_fir', 'birch',
  'beech', 'sycamore', 'douglas_fir', 'horse_chestnut'
];
const ALL_TREE_SPECIES_LIST = Object.keys(TREE_SPECIES);

// ===== 林缘扩展：3 种灌木（各 4 张 = 12 张） =====
const SHRUB_SPECIES = {
  blackthorn: {
    id: 'blackthorn',
    name: '黑刺李',
    en: 'Blackthorn',
    expansion: 'woodland_edge',
    color: '#be185d',
    bgTint: '#fce7f3',
    cost: 2,
    count: 4,
    leafSymbols: ['beech', 'birch', 'oak', 'linden'],
    tags: ['shrub', 'woodland_edge'],
    effect: { type: 'passive_shrub', triggerTag: 'butterfly' },
    bonus: { type: 'free_play', tag: 'butterfly' },
    scoreText: '0 分（灌木不算树木；提供 4 个槽位与常驻摸牌引擎）',
    effectText: '常驻效果：每当你打出蝴蝶卡时（含本次奖励），从牌库抽 1 张牌',
    bonusText: '同色支付奖励：免费打出 1 张手牌中的蝴蝶（不触发效果与奖励）'
  },
  common_hazel: {
    id: 'common_hazel',
    name: '欧榛',
    en: 'Common Hazel',
    expansion: 'woodland_edge',
    color: '#a16207',
    bgTint: '#fef9c3',
    cost: 2,
    count: 4,
    leafSymbols: ['beech', 'horse_chestnut', 'linden', 'silver_fir'],
    tags: ['shrub', 'woodland_edge'],
    effect: { type: 'passive_shrub', triggerTag: 'bat' },
    bonus: { type: 'free_play', tag: 'bat' },
    scoreText: '0 分（灌木不算树木；提供 4 个槽位与常驻摸牌引擎）',
    effectText: '常驻效果：每当你打出蝙蝠卡时（含本次奖励），从牌库抽 1 张牌',
    bonusText: '同色支付奖励：免费打出 1 张手牌中的蝙蝠（不触发效果与奖励）'
  },
  elderberry: {
    id: 'elderberry',
    name: '接骨木',
    en: 'Elderberry',
    expansion: 'woodland_edge',
    color: '#6d28d9',
    bgTint: '#ede9fe',
    cost: 2,
    count: 4,
    leafSymbols: ['birch', 'oak', 'sycamore', 'douglas_fir'],
    tags: ['shrub', 'woodland_edge'],
    effect: { type: 'passive_shrub', triggerTag: 'plant' },
    bonus: { type: 'free_play', tag: 'plant' },
    scoreText: '0 分（灌木不算树木；提供 4 个槽位与常驻摸牌引擎）',
    effectText: '常驻效果：每当你打出植物卡时（含本次奖励），从牌库抽 1 张牌',
    bonusText: '同色支付奖励：免费打出 1 张手牌中的植物（不触发效果与奖励）'
  }
};
const SHRUB_SPECIES_LIST = Object.keys(SHRUB_SPECIES);

const TAG_META = {
  tree:          { name: '树木', icon: '🌲' },
  shrub:         { name: '灌木', icon: '🪴' },
  bird:          { name: '鸟类', icon: '🐦' },
  butterfly:     { name: '蝴蝶', icon: '🦋' },
  insect:        { name: '昆虫', icon: '🐞' },
  mushroom:      { name: '蘑菇', icon: '🍄' },
  plant:         { name: '植物', icon: '🌿' },
  amphibian:     { name: '两栖', icon: '🐸' },
  bat:           { name: '蝙蝠', icon: '🦇' },
  deer:          { name: '鹿类', icon: '🦌' },
  cloven:        { name: '偶蹄', icon: '🐗' },
  pawed:         { name: '爪类', icon: '🐾' },
  alpine:        { name: '高山', icon: '🏔️' },
  woodland_edge: { name: '林缘', icon: '🌾' },
  exploration:   { name: '探索', icon: '🧭' }
};

/**
 * 全部非树木生态物种定义（基础 49 种 + 阿尔卑斯 15 种 + 林缘 16 种 + 探索 Promo 16 种）
 */
const DWELLER_SPECIES = {
  // ================= BASE TOP (12 species) =================
  camberwell_beauty: {
    id: 'camberwell_beauty', name: '黄缘蛱蝶', en: 'Camberwell Beauty', expansion: 'base',
    position: 'top', cost: 0, tags: ['butterfly', 'insect'],
    effect: null, bonus: null,
    scoreText: '蝴蝶套装：集齐不同种蝴蝶得 0/3/6/12/20/35/55/80 分',
    effectText: '', bonusText: ''
  },
  large_tortoiseshell: {
    id: 'large_tortoiseshell', name: '榆蛱蝶', en: 'Large Tortoiseshell', expansion: 'base',
    position: 'top', cost: 0, tags: ['butterfly', 'insect'],
    effect: null, bonus: null,
    scoreText: '蝴蝶套装：集齐不同种蝴蝶得 0/3/6/12/20/35/55/80 分',
    effectText: '', bonusText: ''
  },
  peacock_butterfly: {
    id: 'peacock_butterfly', name: '孔雀蛱蝶', en: 'Peacock Butterfly', expansion: 'base',
    position: 'top', cost: 0, tags: ['butterfly', 'insect'],
    effect: null, bonus: null,
    scoreText: '蝴蝶套装：集齐不同种蝴蝶得 0/3/6/12/20/35/55/80 分',
    effectText: '', bonusText: ''
  },
  purple_emperor: {
    id: 'purple_emperor', name: '紫闪蛱蝶', en: 'Purple Emperor', expansion: 'base',
    position: 'top', cost: 0, tags: ['butterfly', 'insect'],
    effect: null, bonus: null,
    scoreText: '蝴蝶套装：集齐不同种蝴蝶得 0/3/6/12/20/35/55/80 分',
    effectText: '', bonusText: ''
  },
  silver_washed_fritillary: {
    id: 'silver_washed_fritillary', name: '绿豹蛱蝶', en: 'Silver-Washed Fritillary', expansion: 'base',
    position: 'top', cost: 0, tags: ['butterfly', 'insect'],
    effect: null, bonus: null,
    scoreText: '蝴蝶套装：集齐不同种蝴蝶得 0/3/6/12/20/35/55/80 分',
    effectText: '', bonusText: ''
  },
  bullfinch: {
    id: 'bullfinch', name: '红腹灰雀', en: 'Bullfinch', expansion: 'base',
    position: 'top', cost: 1, tags: ['bird'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 张昆虫卡（含蝴蝶）得 2 分',
    effectText: '', bonusText: ''
  },
  chaffinch: {
    id: 'chaffinch', name: '苍头燕雀', en: 'Chaffinch', expansion: 'base',
    position: 'top', cost: 1, tags: ['bird'],
    effect: null, bonus: null,
    scoreText: '若栖息在山毛榉树顶，得 5 分（否则 0 分）',
    effectText: '', bonusText: ''
  },
  eurasian_jay: {
    id: 'eurasian_jay', name: '松鸦', en: 'Eurasian Jay', expansion: 'base',
    position: 'top', cost: 1, tags: ['bird'],
    effect: { type: 'extra_turn' }, bonus: null,
    scoreText: '固定 3 分',
    effectText: '效果：本回合结束后立即进行一个额外回合',
    bonusText: ''
  },
  goshawk: {
    id: 'goshawk', name: '苍鹰', en: 'Goshawk', expansion: 'base',
    position: 'top', cost: 2, tags: ['bird'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 张鸟类卡（含自身）得 3 分',
    effectText: '', bonusText: ''
  },
  great_spotted_woodpecker: {
    id: 'great_spotted_woodpecker', name: '大斑啄木鸟', en: 'Great Spotted Woodpecker', expansion: 'base',
    position: 'top', cost: 1, tags: ['bird'],
    effect: { type: 'draw_deck', count: 1 }, bonus: null,
    scoreText: '若你的树木总数（含树苗，不含灌木）全场最多（含并列），得 10 分',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: ''
  },
  tawny_owl: {
    id: 'tawny_owl', name: '灰林鸮', en: 'Tawny Owl', expansion: 'base',
    position: 'top', cost: 2, tags: ['bird'],
    effect: { type: 'draw_deck', count: 1 },
    bonus: { type: 'draw_deck', count: 2 },
    scoreText: '固定 5 分',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: '同色支付奖励：再从牌库顶抽 2 张牌'
  },
  red_squirrel: {
    id: 'red_squirrel', name: '红松鼠', en: 'Red Squirrel', expansion: 'base',
    position: 'top', cost: 0, tags: ['pawed'],
    effect: null, bonus: null,
    scoreText: '若栖息在橡树树顶，得 5 分（否则 0 分）',
    effectText: '', bonusText: ''
  },

  // ================= BASE BOTTOM (17 species) =================
  chanterelle: {
    id: 'chanterelle', name: '鸡油菌', en: 'Chanterelle', expansion: 'base',
    position: 'bottom', cost: 2, tags: ['mushroom'],
    effect: { type: 'passive_mushroom', trigger: 'play_tree' }, bonus: null,
    scoreText: '0 分（常驻过牌引擎）',
    effectText: '常驻效果：从下回合起，每当你打出树木卡时从牌库抽 1 张牌',
    bonusText: ''
  },
  fly_agaric: {
    id: 'fly_agaric', name: '毒蝇伞', en: 'Fly Agaric', expansion: 'base',
    position: 'bottom', cost: 2, tags: ['mushroom'],
    effect: { type: 'passive_mushroom', trigger: 'play_pawed' }, bonus: null,
    scoreText: '0 分（常驻过牌引擎）',
    effectText: '常驻效果：从下回合起，每当你打出爪类动物时从牌库抽 1 张牌',
    bonusText: ''
  },
  parasol_mushroom: {
    id: 'parasol_mushroom', name: '高大环柄菇', en: 'Parasol Mushroom', expansion: 'base',
    position: 'bottom', cost: 2, tags: ['mushroom'],
    effect: { type: 'passive_mushroom', trigger: 'play_bottom' }, bonus: null,
    scoreText: '0 分（常驻过牌引擎）',
    effectText: '常驻效果：从下回合起，每当你将牌放到树下时从牌库抽 1 张牌',
    bonusText: ''
  },
  penny_bun: {
    id: 'penny_bun', name: '牛肝菌', en: 'Penny Bun', expansion: 'base',
    position: 'bottom', cost: 2, tags: ['mushroom'],
    effect: { type: 'passive_mushroom', trigger: 'play_top' }, bonus: null,
    scoreText: '0 分（常驻过牌引擎）',
    effectText: '常驻效果：从下回合起，每当你将牌放到树顶时从牌库抽 1 张牌',
    bonusText: ''
  },
  blackberries: {
    id: 'blackberries', name: '黑莓', en: 'Blackberries', expansion: 'base',
    position: 'bottom', cost: 0, tags: ['plant'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 张植物卡（含自身）得 2 分',
    effectText: '', bonusText: ''
  },
  tree_ferns: {
    id: 'tree_ferns', name: '树蕨', en: 'Tree Ferns', expansion: 'base',
    position: 'bottom', cost: 1, tags: ['plant'],
    effect: { type: 'draw_deck', count: 1 }, bonus: null,
    scoreText: '森林中每有 1 张两栖动物卡得 6 分',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: ''
  },
  wild_strawberries: {
    id: 'wild_strawberries', name: '野草莓', en: 'Wild Strawberries', expansion: 'base',
    position: 'bottom', cost: 0, tags: ['plant'],
    effect: null, bonus: null,
    scoreText: '若森林集齐至少 8 种不同树木，得 10 分（否则 0 分）',
    effectText: '', bonusText: ''
  },
  moss: {
    id: 'moss', name: '苔藓', en: 'Moss', expansion: 'base',
    position: 'bottom', cost: 0, tags: ['plant'],
    effect: null, bonus: null,
    scoreText: '若森林中至少有 10 棵树（含树苗，不含灌木），得 10 分（否则 0 分）',
    effectText: '', bonusText: ''
  },
  firefly: {
    id: 'firefly', name: '萤火虫', en: 'Firefly', expansion: 'base',
    position: 'bottom', cost: 0, tags: ['insect'],
    effect: null, bonus: null,
    scoreText: '成套计分：拥有 1/2/3/4+ 只共得 0/10/15/20 分',
    effectText: '', bonusText: ''
  },
  wood_ant: {
    id: 'wood_ant', name: '红林蚁', en: 'Wood Ant', expansion: 'base',
    position: 'bottom', cost: 1, tags: ['insect'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 张位于树底槽位的卡（含自身）得 2 分',
    effectText: '', bonusText: ''
  },
  stag_beetle: {
    id: 'stag_beetle', name: '锹形虫', en: 'Stag Beetle', expansion: 'base',
    position: 'bottom', cost: 2, tags: ['insect'],
    effect: null,
    bonus: { type: 'free_play', tag: 'bird' },
    scoreText: '森林中每有 1 张爪类动物卡得 1 分',
    effectText: '',
    bonusText: '同色支付奖励：免费打出 1 张手牌中的鸟类（不触发效果与奖励）'
  },
  pond_turtle: {
    id: 'pond_turtle', name: '欧洲泽龟', en: 'Pond Turtle', expansion: 'base',
    position: 'bottom', cost: 2, tags: ['amphibian'],
    effect: { type: 'draw_deck', count: 1 }, bonus: null,
    scoreText: '固定 5 分',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: ''
  },
  tree_frog: {
    id: 'tree_frog', name: '树蛙', en: 'Tree Frog', expansion: 'base',
    position: 'bottom', cost: 0, tags: ['amphibian'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 只蚊子得 5 分',
    effectText: '', bonusText: ''
  },
  common_toad: {
    id: 'common_toad', name: '大蟾蜍', en: 'Common Toad', expansion: 'base',
    position: 'bottom', cost: 0, tags: ['amphibian'],
    effect: { type: 'share_slot', max: 2 }, bonus: null,
    scoreText: '最多 2 只可共用同一底部槽位；成对共用槽位时每只 5 分，单只 0 分',
    effectText: '常驻：最多 2 只大蟾蜍可挤在同一个底部槽位',
    bonusText: ''
  },
  fire_salamander: {
    id: 'fire_salamander', name: '火蝾螈', en: 'Fire Salamander', expansion: 'base',
    position: 'bottom', cost: 1, tags: ['amphibian'],
    effect: null,
    bonus: { type: 'free_play', tag: 'pawed' },
    scoreText: '成套计分：拥有 1/2/3+ 只共得 5/15/25 分',
    effectText: '',
    bonusText: '同色支付奖励：免费打出 1 张手牌中的爪类动物（不触发效果与奖励）'
  },
  mole: {
    id: 'mole', name: '鼹鼠', en: 'Mole', expansion: 'base',
    position: 'bottom', cost: 2, tags: ['pawed'],
    effect: { type: 'mole_chain' }, bonus: null,
    scoreText: '0 分（强力爆发连打）',
    effectText: '效果：立即从手牌支付费用连续打出任意张额外卡牌',
    bonusText: ''
  },
  hedgehog: {
    id: 'hedgehog', name: '刺猬', en: 'Hedgehog', expansion: 'base',
    position: 'bottom', cost: 1, tags: ['pawed'],
    effect: null,
    bonus: { type: 'draw_deck', count: 1 },
    scoreText: '森林中每有 1 张蝴蝶卡得 2 分',
    effectText: '',
    bonusText: '同色支付奖励：从牌库顶抽 1 张牌'
  },

  // ================= BASE LEFT / RIGHT (20 species) =================
  barbastelle_bat: {
    id: 'barbastelle_bat', name: '宽耳蝠', en: 'Barbastelle Bat', expansion: 'base',
    position: 'side', cost: 1, tags: ['bat'],
    effect: null, bonus: null,
    scoreText: '若森林中有至少 3 种不同蝙蝠，每只蝙蝠 5 分（否则 0 分）',
    effectText: '', bonusText: ''
  },
  bechsteins_bat: {
    id: 'bechsteins_bat', name: '贝氏鼠耳蝠', en: "Bechstein's Bat", expansion: 'base',
    position: 'side', cost: 1, tags: ['bat'],
    effect: null, bonus: null,
    scoreText: '若森林中有至少 3 种不同蝙蝠，每只蝙蝠 5 分（否则 0 分）',
    effectText: '', bonusText: ''
  },
  brown_long_eared_bat: {
    id: 'brown_long_eared_bat', name: '褐长耳蝠', en: 'Brown Long-Eared Bat', expansion: 'base',
    position: 'side', cost: 1, tags: ['bat'],
    effect: null, bonus: null,
    scoreText: '若森林中有至少 3 种不同蝙蝠，每只蝙蝠 5 分（否则 0 分）',
    effectText: '', bonusText: ''
  },
  greater_horseshoe_bat: {
    id: 'greater_horseshoe_bat', name: '大菊头蝠', en: 'Greater Horseshoe Bat', expansion: 'base',
    position: 'side', cost: 1, tags: ['bat'],
    effect: null, bonus: null,
    scoreText: '若森林中有至少 3 种不同蝙蝠，每只蝙蝠 5 分（否则 0 分）',
    effectText: '', bonusText: ''
  },
  red_deer: {
    id: 'red_deer', name: '马鹿', en: 'Red Deer', expansion: 'base',
    position: 'side', cost: 2, tags: ['deer', 'cloven'],
    effect: null,
    bonus: { type: 'free_play', tag: 'deer' },
    scoreText: '森林中每有 1 棵树（含树苗，不含灌木）或 1 张植物卡得 1 分',
    effectText: '',
    bonusText: '同色支付奖励：免费打出 1 张手牌中的鹿类（不触发效果与奖励）'
  },
  roe_deer: {
    id: 'roe_deer', name: '西方狍', en: 'Roe Deer', expansion: 'base',
    position: 'side', cost: 2, tags: ['deer', 'cloven'],
    effect: null,
    bonus: { type: 'draw_deck', count: 1 },
    scoreText: '森林中每有 1 张与本卡树叶符号相同的牌（含自身）得 3 分',
    effectText: '',
    bonusText: '同色支付奖励：从牌库顶抽 1 张牌'
  },
  fallow_deer: {
    id: 'fallow_deer', name: '黇鹿', en: 'Fallow Deer', expansion: 'base',
    position: 'side', cost: 2, tags: ['deer', 'cloven'],
    effect: null,
    bonus: { type: 'draw_deck', count: 2 },
    scoreText: '森林中每有 1 张偶蹄动物卡（含自身）得 3 分',
    effectText: '',
    bonusText: '同色支付奖励：从牌库顶抽 2 张牌'
  },
  wild_boar: {
    id: 'wild_boar', name: '野猪', en: 'Wild Boar', expansion: 'base',
    position: 'side', cost: 2, tags: ['cloven'],
    effect: null, bonus: null,
    scoreText: '若森林中有至少 1 只小野猪，每只野猪 10 分（否则 0 分）',
    effectText: '', bonusText: ''
  },
  squeaker: {
    id: 'squeaker', name: '小野猪', en: 'Squeaker', expansion: 'base',
    position: 'side', cost: 1, tags: ['cloven'],
    effect: null, bonus: null,
    scoreText: '固定 1 分（用于激活野猪 / 母野猪得分）',
    effectText: '', bonusText: ''
  },
  brown_bear: {
    id: 'brown_bear', name: '棕熊', en: 'Brown Bear', expansion: 'base',
    position: 'side', cost: 3, tags: ['pawed'],
    effect: { type: 'clearing_to_cave' },
    bonus: { type: 'draw_and_extra_turn', count: 1 },
    scoreText: '0 分（将空地全收进洞穴）',
    effectText: '效果：将林间空地的所有卡牌（含本次支付）收入你的洞穴',
    bonusText: '同色支付奖励：从牌库抽 1 张牌，并获得一个额外回合'
  },
  wolf: {
    id: 'wolf', name: '狼', en: 'Wolf', expansion: 'base',
    position: 'side', cost: 3, tags: ['pawed'],
    effect: { type: 'draw_per_tag', tag: 'deer' },
    bonus: { type: 'extra_turn' },
    scoreText: '森林中每有 1 张鹿类卡得 5 分',
    effectText: '效果：森林中每有 1 张鹿类卡，从牌库抽 1 张牌（受 10 张手牌上限约束）',
    bonusText: '同色支付奖励：本回合结束后立即进行一个额外回合'
  },
  red_fox: {
    id: 'red_fox', name: '赤狐', en: 'Red Fox', expansion: 'base',
    position: 'side', cost: 2, tags: ['pawed'],
    effect: { type: 'draw_per_hares' },
    bonus: null,
    scoreText: '森林中每有 1 只野兔（欧洲野兔/雪兔）得 2 分',
    effectText: '效果：森林中每有 1 只野兔，从牌库抽 1 张牌（受手牌上限约束）',
    bonusText: ''
  },
  lynx: {
    id: 'lynx', name: '欧亚猞猁', en: 'Lynx', expansion: 'base',
    position: 'side', cost: 1, tags: ['pawed'],
    effect: null, bonus: null,
    scoreText: '若森林中有至少 1 只西方狍，每只猞猁 10 分（否则 0 分）',
    effectText: '', bonusText: ''
  },
  raccoon: {
    id: 'raccoon', name: '浣熊', en: 'Raccoon', expansion: 'base',
    position: 'side', cost: 1, tags: ['pawed'],
    effect: { type: 'raccoon_cave' },
    bonus: null,
    scoreText: '0 分（藏手牌入洞穴并补抽等量新牌）',
    effectText: '效果：任选任意张剩余手牌藏入洞穴，并从牌库补抽等量新牌',
    bonusText: ''
  },
  european_badger: {
    id: 'european_badger', name: '狗獾', en: 'European Badger', expansion: 'base',
    position: 'side', cost: 1, tags: ['pawed'],
    effect: null,
    bonus: { type: 'free_play', tag: 'pawed' },
    scoreText: '固定 2 分',
    effectText: '',
    bonusText: '同色支付奖励：免费打出 1 张手牌中的爪类动物（不触发效果与奖励）'
  },
  beech_marten: {
    id: 'beech_marten', name: '石貂', en: 'Beech Marten', expansion: 'base',
    position: 'side', cost: 1, tags: ['pawed'],
    effect: { type: 'draw_deck', count: 1 },
    bonus: null,
    scoreText: '森林中每有 1 棵四面全部占满的树（不含灌木），得 5 分',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: ''
  },
  european_fat_dormouse: {
    id: 'european_fat_dormouse', name: '睡鼠', en: 'European Fat Dormouse', expansion: 'base',
    position: 'side', cost: 1, tags: ['pawed'],
    effect: null, bonus: null,
    scoreText: '若同一棵树的对面槽位有蝙蝠，得 15 分（否则 0 分）',
    effectText: '', bonusText: ''
  },
  european_hare: {
    id: 'european_hare', name: '欧洲野兔', en: 'European Hare', expansion: 'base',
    position: 'side', cost: 0, tags: ['pawed'],
    effect: { type: 'share_slot', max: 99 },
    bonus: null,
    scoreText: '任意数量野兔可共用同一侧槽位；每只野兔得「总野兔数」分（n²）',
    effectText: '常驻：任意多只欧洲野兔可挤在同一个左右槽位',
    bonusText: ''
  },
  gnat: {
    id: 'gnat', name: '蚊子', en: 'Gnat', expansion: 'base',
    position: 'side', cost: 0, tags: ['insect'],
    effect: { type: 'free_play_many', tag: 'bat' },
    bonus: null,
    scoreText: '森林中每有 1 只蝙蝠得 1 分',
    effectText: '效果：立即免费打出手中任意数量的蝙蝠（不触发效果与奖励）',
    bonusText: ''
  },
  violet_carpenter_bee: {
    id: 'violet_carpenter_bee', name: '紫木蜂', en: 'Violet Carpenter Bee', expansion: 'base',
    position: 'side', cost: 1, tags: ['insect'],
    effect: { type: 'boost_tree_species' },
    bonus: null,
    scoreText: '0 分；附着在山毛榉/七叶树/椴树上时，使该树种计分棵数 +1',
    effectText: '常驻：附着于山毛榉/七叶树/椴树时，该树种计分统计棵数 +1',
    bonusText: ''
  },

  // ================= 扩展 1：阿尔卑斯 (15 new species) =================
  phoebus_apollo: {
    id: 'phoebus_apollo', name: '太阳绢蝶', en: 'Phoebus Apollo', expansion: 'alpine',
    position: 'top', cost: 0, tags: ['butterfly', 'insect', 'alpine'],
    effect: null, bonus: null,
    scoreText: '蝴蝶套装：集齐 1~8 种不同蝴蝶得 0/3/6/12/20/35/55/80 分',
    effectText: '', bonusText: ''
  },
  golden_eagle: {
    id: 'golden_eagle', name: '金雕', en: 'Golden Eagle', expansion: 'alpine',
    position: 'top', cost: 1, tags: ['bird', 'alpine'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 张爪类动物得 1 分，每有 1 张两栖动物得 1 分',
    effectText: '', bonusText: ''
  },
  bearded_vulture: {
    id: 'bearded_vulture', name: '胡兀鹫', en: 'Bearded Vulture', expansion: 'alpine',
    position: 'top', cost: 1, tags: ['bird', 'alpine'],
    effect: { type: 'clearing_pick_to_cave', max: 2 }, bonus: null,
    scoreText: '洞穴中每有 1 张牌，本卡额外得 1 分',
    effectText: '效果：从林间空地任选 0~2 张牌放入你的洞穴',
    bonusText: ''
  },
  common_raven: {
    id: 'common_raven', name: '渡鸦', en: 'Common Raven', expansion: 'alpine',
    position: 'top', cost: 1, tags: ['bird', 'alpine'],
    effect: { type: 'draw_deck', count: 1 }, bonus: null,
    scoreText: '固定 5 分',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: ''
  },
  alpine_newt: {
    id: 'alpine_newt', name: '高山蝾螈', en: 'Alpine Newt', expansion: 'alpine',
    position: 'bottom', cost: 1, tags: ['amphibian', 'alpine'],
    effect: null,
    bonus: { type: 'free_play', tag: 'insect' },
    scoreText: '森林中每有 1 张昆虫卡得 2 分',
    effectText: '',
    bonusText: '同色支付奖励：免费打出 1 张手牌中的昆虫（不触发效果与奖励）'
  },
  gentian: {
    id: 'gentian', name: '龙胆', en: 'Gentian', expansion: 'alpine',
    position: 'bottom', cost: 0, tags: ['plant', 'alpine'],
    effect: { type: 'free_play', tag: 'butterfly' }, bonus: null,
    scoreText: '森林中每有 1 张蝴蝶卡得 3 分',
    effectText: '效果：免费打出 1 张手牌中的蝴蝶（不触发效果与奖励）',
    bonusText: ''
  },
  black_trumpet: {
    id: 'black_trumpet', name: '黑喇叭菇', en: 'Black Trumpet', expansion: 'alpine',
    position: 'bottom', cost: 2, tags: ['mushroom', 'alpine'],
    effect: { type: 'passive_mushroom', trigger: 'play_alpine' }, bonus: null,
    scoreText: '0 分（常驻高山过牌引擎）',
    effectText: '常驻效果：从下回合起，每当你打出带「高山🏔️」标记的卡时抽 1 张牌',
    bonusText: ''
  },
  blueberry: {
    id: 'blueberry', name: '蓝莓', en: 'Blueberry', expansion: 'alpine',
    position: 'bottom', cost: 1, tags: ['plant', 'alpine'],
    effect: { type: 'free_play', tag: 'bird' }, bonus: null,
    scoreText: '森林中每有 1 种不同鸟类得 2 分',
    effectText: '效果：免费打出 1 张手牌中的鸟类（不触发效果与奖励）',
    bonusText: ''
  },
  edelweiss: {
    id: 'edelweiss', name: '雪绒花', en: 'Edelweiss', expansion: 'alpine',
    position: 'bottom', cost: 1, tags: ['plant', 'alpine'],
    effect: { type: 'draw_deck', count: 1 },
    bonus: { type: 'draw_deck', count: 1 },
    scoreText: '固定 3 分',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: '同色支付奖励：再从牌库顶抽 1 张牌'
  },
  alpine_marmot: {
    id: 'alpine_marmot', name: '阿尔卑斯旱獭', en: 'Alpine Marmot', expansion: 'alpine',
    position: 'side', cost: 1, tags: ['pawed', 'alpine'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 种不同植物得 3 分',
    effectText: '', bonusText: ''
  },
  capercaillie: {
    id: 'capercaillie', name: '松鸡', en: 'Capercaillie', expansion: 'alpine',
    position: 'side', cost: 1, tags: ['bird', 'alpine'],
    effect: { type: 'free_play', tag: 'plant' }, bonus: null,
    scoreText: '森林中每有 1 张植物卡得 1 分',
    effectText: '效果：免费打出 1 张手牌中的植物（不触发效果与奖励）',
    bonusText: ''
  },
  chamois: {
    id: 'chamois', name: '臆羚', en: 'Chamois', expansion: 'alpine',
    position: 'side', cost: 1, tags: ['cloven', 'alpine'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 张与本卡树叶符号相同的牌（含自身）得 3 分',
    effectText: '', bonusText: ''
  },
  mountain_hare: {
    id: 'mountain_hare', name: '雪兔', en: 'Mountain Hare', expansion: 'alpine',
    position: 'side', cost: 0, tags: ['pawed', 'alpine'],
    effect: null, bonus: null,
    scoreText: '与欧洲野兔合并计分（每只得总野兔数分），但不可共享槽位',
    effectText: '', bonusText: ''
  },
  steinbock: {
    id: 'steinbock', name: '羱羊', en: 'Steinbock', expansion: 'alpine',
    position: 'side', cost: 3, tags: ['cloven', 'alpine'],
    effect: { type: 'extra_turn' }, bonus: null,
    scoreText: '固定 10 分',
    effectText: '效果：本回合结束后立即进行一个额外回合',
    bonusText: ''
  },
  savis_pipistrelle: {
    id: 'savis_pipistrelle', name: '萨氏伏翼', en: "Savi's Pipistrelle", expansion: 'alpine',
    position: 'side', cost: 1, tags: ['bat', 'alpine'],
    effect: null, bonus: null,
    scoreText: '若森林中有至少 3 种不同蝙蝠，每只蝙蝠 5 分（否则 0 分）',
    effectText: '', bonusText: ''
  },

  // ================= 扩展 2：林缘 (16 new species) =================
  map_butterfly: {
    id: 'map_butterfly', name: '地图蛱蝶', en: 'Map Butterfly', expansion: 'woodland_edge',
    position: 'top', cost: 0, tags: ['butterfly', 'insect', 'woodland_edge'],
    effect: null, bonus: null,
    scoreText: '蝴蝶套装：集齐 1~8 种不同蝴蝶得 0/3/6/12/20/35/55/80 分',
    effectText: '', bonusText: ''
  },
  nightingale: {
    id: 'nightingale', name: '夜莺', en: 'Nightingale', expansion: 'woodland_edge',
    position: 'top', cost: 1, tags: ['bird', 'woodland_edge'],
    effect: null, bonus: null,
    scoreText: '若栖息在「灌木」顶部，得 5 分（树顶 0 分）',
    effectText: '', bonusText: ''
  },
  eurasian_magpie: {
    id: 'eurasian_magpie', name: '欧亚喜鹊', en: 'Eurasian Magpie', expansion: 'woodland_edge',
    position: 'top', cost: 1, tags: ['bird', 'woodland_edge'],
    effect: { type: 'magpie_clearing' }, bonus: null,
    scoreText: '固定 3 分',
    effectText: '效果：从林间空地选 1 张牌加入手牌，再选 1 张牌放入洞穴（均可跳过）',
    bonusText: ''
  },
  barn_owl: {
    id: 'barn_owl', name: '仓鸮', en: 'Barn Owl', expansion: 'woodland_edge',
    position: 'top', cost: 2, tags: ['bird', 'woodland_edge'],
    effect: { type: 'extra_turn_if_tag', tag: 'bat' }, bonus: null,
    scoreText: '森林中每有 1 只蝙蝠得 3 分',
    effectText: '效果：若你森林中已有至少 1 只蝙蝠，立即获得 1 个额外回合',
    bonusText: ''
  },
  digitalis: {
    id: 'digitalis', name: '毛地黄', en: 'Digitalis', expansion: 'woodland_edge',
    position: 'bottom', cost: 0, tags: ['plant', 'woodland_edge'],
    effect: null, bonus: null,
    scoreText: '按森林中不同植物种数（1/2/3/4/5+ 种）得 1/3/6/10/15 分',
    effectText: '', bonusText: ''
  },
  stinging_nettle: {
    id: 'stinging_nettle', name: '异株荨麻', en: 'Stinging Nettle', expansion: 'woodland_edge',
    position: 'bottom', cost: 0, tags: ['plant', 'woodland_edge'],
    effect: { type: 'nettle_butterfly_stack' }, bonus: null,
    scoreText: '森林中每有 1 张蝴蝶卡得 2 分',
    effectText: '常驻：本树/灌木顶部槽位可无限叠放任意数量的蝴蝶',
    bonusText: ''
  },
  great_green_bush_cricket: {
    id: 'great_green_bush_cricket', name: '绿螽斯', en: 'Great Green Bush-Cricket', expansion: 'woodland_edge',
    position: 'bottom', cost: 1, tags: ['insect', 'woodland_edge'],
    effect: { type: 'free_play', tag: 'insect' }, bonus: null,
    scoreText: '森林中每有 1 张昆虫卡（含自身）得 1 分',
    effectText: '效果：免费打出 1 张手牌中的昆虫（不触发效果与奖励）',
    bonusText: ''
  },
  water_vole: {
    id: 'water_vole', name: '水䶄', en: 'Water Vole', expansion: 'woodland_edge',
    position: 'bottom', cost: 2, tags: ['pawed', 'woodland_edge'],
    effect: { type: 'water_vole_saplings' }, bonus: null,
    scoreText: '0 分（一口气铺满多棵小树苗！）',
    effectText: '效果：将手牌中任意数量的卡牌免费倒扣种为小树苗',
    bonusText: ''
  },
  bee_swarm: {
    id: 'bee_swarm', name: '蜂群', en: 'Bee Swarm', expansion: 'woodland_edge',
    position: 'side', cost: 1, tags: ['insect', 'woodland_edge'],
    effect: { type: 'clearing_tags_to_cave', tags: ['insect', 'plant', 'mushroom'] }, bonus: null,
    scoreText: '森林中每有 1 张植物卡得 1 分',
    effectText: '效果：将林间空地中所有含昆虫/植物/蘑菇的牌收入洞穴',
    bonusText: ''
  },
  crane_fly: {
    id: 'crane_fly', name: '大蚊', en: 'Crane Fly', expansion: 'woodland_edge',
    position: 'side', cost: 1, tags: ['insect', 'woodland_edge'],
    effect: { type: 'free_play_many', tag: 'bat' },
    bonus: { type: 'take_clearing_tag', tag: 'bat' },
    scoreText: '森林中每有 1 只蝙蝠得 1 分',
    effectText: '效果：免费打出手中任意数量的蝙蝠（不触发效果与奖励）',
    bonusText: '同色支付奖励：拿走林间空地中所有含蝙蝠的牌加入手牌'
  },
  european_polecat: {
    id: 'european_polecat', name: '欧洲林鼬', en: 'European Polecat', expansion: 'woodland_edge',
    position: 'side', cost: 2, tags: ['pawed', 'woodland_edge'],
    effect: null, bonus: null,
    scoreText: '若所在树/灌木上仅有它这一张附着卡，得 10 分（否则 0 分）',
    effectText: '', bonusText: ''
  },
  european_wildcat: {
    id: 'european_wildcat', name: '欧洲野猫', en: 'European Wildcat', expansion: 'woodland_edge',
    position: 'side', cost: 1, tags: ['pawed', 'woodland_edge'],
    effect: { type: 'take_clearing_one' }, bonus: null,
    scoreText: '森林中每有 1 张带「林缘🌾」标记的卡（含自身）得 1 分',
    effectText: '效果：从林间空地拿取 1 张牌加入手牌（受 10 张上限约束）',
    bonusText: ''
  },
  european_bison: {
    id: 'european_bison', name: '欧洲野牛', en: 'European Bison', expansion: 'woodland_edge',
    position: 'side', cost: 3, tags: ['cloven', 'woodland_edge'],
    effect: { type: 'extra_turn' }, bonus: null,
    scoreText: '森林中每有 1 张橡树或山毛榉叶色牌（含自身）得 2 分',
    effectText: '效果：本回合结束后立即进行一个额外回合',
    bonusText: ''
  },
  wild_boar_female: {
    id: 'wild_boar_female', name: '母野猪', en: 'Wild Boar (Female)', expansion: 'woodland_edge',
    position: 'side', cost: 2, tags: ['cloven', 'woodland_edge'],
    effect: { type: 'free_play', species: 'squeaker' }, bonus: null,
    scoreText: '森林中每有 1 只小野猪得 10 分',
    effectText: '效果：免费打出 1 张手牌中的小野猪（不触发效果与奖励）',
    bonusText: ''
  },
  common_pipistrelle: {
    id: 'common_pipistrelle', name: '伏翼蝙蝠', en: 'Common Pipistrelle', expansion: 'woodland_edge',
    position: 'side', cost: 1, tags: ['bat', 'woodland_edge'],
    effect: null, bonus: null,
    scoreText: '若森林中有至少 3 种不同蝙蝠，每只蝙蝠 5 分（否则 0 分）',
    effectText: '', bonusText: ''
  },
  leatherbug: {
    id: 'leatherbug', name: '酸模缘蝽', en: 'Leatherbug', expansion: 'woodland_edge',
    position: 'side', cost: 0, tags: ['insect', 'woodland_edge'],
    effect: null, bonus: null,
    scoreText: '若栖息在灌木侧槽得 3 分，在树木侧槽得 1 分',
    effectText: '', bonusText: ''
  },

  // ================= 扩展 3：探索 Promo (16 new species) =================
  whinchat: {
    id: 'whinchat', name: '草原石䳭', en: 'Whinchat (P002)', expansion: 'exploration',
    position: 'top', cost: 1, tags: ['bird', 'exploration'],
    effect: { type: 'draw_deck', count: 1 }, bonus: null,
    scoreText: '森林中每有 1 张植物卡得 1 分',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: ''
  },
  red_panda: {
    id: 'red_panda', name: '小熊猫', en: 'Red Panda (P005)', expansion: 'exploration',
    position: 'side', cost: 2, tags: ['pawed', 'exploration'],
    effect: { type: 'draw_deck', count: 1 }, bonus: null,
    scoreText: '森林中每有 1 棵树（含树苗，不含灌木）得 2 分',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: ''
  },
  robin: {
    id: 'robin', name: '欧亚鸲', en: 'Robin (P006)', expansion: 'exploration',
    position: 'top', cost: 1, tags: ['bird', 'exploration'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 张昆虫卡得 1 分',
    effectText: '', bonusText: ''
  },
  white_stork: {
    id: 'white_stork', name: '白鹳', en: 'White Stork (P007)', expansion: 'exploration',
    position: 'side', cost: 2, tags: ['bird', 'exploration'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 张两栖动物卡得 3 分',
    effectText: '', bonusText: ''
  },
  cardinal: {
    id: 'cardinal', name: '红衣主教鸟', en: 'Cardinal (P008)', expansion: 'exploration',
    position: 'top', cost: 1, tags: ['bird', 'exploration'],
    effect: null, bonus: null,
    scoreText: '固定 5 分',
    effectText: '', bonusText: ''
  },
  says_firefly: {
    id: 'says_firefly', name: '萨氏萤火虫', en: "Say's Firefly (P008)", expansion: 'exploration',
    position: 'bottom', cost: 0, tags: ['insect', 'exploration'],
    effect: null, bonus: null,
    scoreText: '与基础萤火虫合并成套计分（1/2/3/4+ 只共得 0/10/15/20 分）',
    effectText: '', bonusText: ''
  },
  genet: {
    id: 'genet', name: '小斑獛', en: 'Genet (P009)', expansion: 'exploration',
    position: 'side', cost: 1, tags: ['pawed', 'exploration'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 种不同树木得 3 分',
    effectText: '', bonusText: ''
  },
  cuckoo: {
    id: 'cuckoo', name: '杜鹃', en: 'Cuckoo (P010)', expansion: 'exploration',
    position: 'top', cost: 1, tags: ['bird', 'exploration'],
    effect: { type: 'free_play', tag: 'bird' }, bonus: null,
    scoreText: '固定 4 分',
    effectText: '效果：免费打出 1 张手牌中的鸟类（不触发效果与奖励）',
    bonusText: ''
  },
  elk: {
    id: 'elk', name: '驼鹿', en: 'Elk (P011)', expansion: 'exploration',
    position: 'side', cost: 3, tags: ['deer', 'cloven', 'exploration'],
    effect: { type: 'draw_deck', count: 2 }, bonus: null,
    scoreText: '森林中每有 1 棵树（含树苗，不含灌木）得 2 分',
    effectText: '效果：从牌库顶抽 2 张牌',
    bonusText: ''
  },
  troll: {
    id: 'troll', name: '森林巨魔', en: 'Troll (P011)', expansion: 'exploration',
    position: 'side', cost: 3, tags: ['pawed', 'exploration'],
    effect: { type: 'draw_deck', count: 1 }, bonus: null,
    scoreText: '森林中每有 1 棵树（含树苗，不含灌木）得 1 分；且洞穴每张牌额外 +1 分',
    effectText: '效果：从牌库顶抽 1 张牌',
    bonusText: ''
  },
  mistletoe: {
    id: 'mistletoe', name: '槲寄生', en: 'Mistletoe (P012)', expansion: 'exploration',
    position: 'top', cost: 0, tags: ['plant', 'exploration'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 张植物卡（含自身）得 1 分',
    effectText: '', bonusText: ''
  },
  wild_tulip: {
    id: 'wild_tulip', name: '野郁金香', en: 'Wild Tulip (P012)', expansion: 'exploration',
    position: 'bottom', cost: 0, tags: ['plant', 'exploration'],
    effect: null, bonus: null,
    scoreText: '固定 3 分',
    effectText: '', bonusText: ''
  },
  arctic_fox: {
    id: 'arctic_fox', name: '北极狐', en: 'Arctic Fox (P016)', expansion: 'exploration',
    position: 'side', cost: 2, tags: ['pawed', 'exploration'],
    effect: { type: 'draw_per_hares' }, bonus: null,
    scoreText: '森林中每有 1 只野兔（欧洲野兔/雪兔）得 2 分',
    effectText: '效果：森林中每有 1 只野兔，从牌库抽 1 张牌',
    bonusText: ''
  },
  sable: {
    id: 'sable', name: '紫貂', en: 'Sable (P016)', expansion: 'exploration',
    position: 'side', cost: 1, tags: ['pawed', 'exploration'],
    effect: null, bonus: null,
    scoreText: '洞穴中每有 1 张牌，本卡额外得 2 分',
    effectText: '', bonusText: ''
  },
  brimstone: {
    id: 'brimstone', name: '钩粉蝶', en: 'Brimstone (P028)', expansion: 'exploration',
    position: 'top', cost: 0, tags: ['butterfly', 'insect', 'exploration'],
    effect: null, bonus: null,
    scoreText: '蝴蝶套装：集齐 1~8 种不同蝴蝶得 0/3/6/12/20/35/55/80 分',
    effectText: '', bonusText: ''
  },
  marsh_cinquefoil: {
    id: 'marsh_cinquefoil', name: '沼委陵菜', en: 'Marsh Cinquefoil (P028)', expansion: 'exploration',
    position: 'bottom', cost: 0, tags: ['plant', 'exploration'],
    effect: null, bonus: null,
    scoreText: '森林中每有 1 张两栖动物卡得 2 分',
    effectText: '', bonusText: ''
  }
};

// ================= 基础版 48 张上下 + 44 张左右双面卡 =================
const TOP_BOTTOM_PAIRINGS = [
  ['camberwell_beauty', 'linden',         'chanterelle',       'beech'],
  ['camberwell_beauty', 'oak',            'fly_agaric',        'birch'],
  ['camberwell_beauty', 'birch',          'blackberries',      'sycamore'],
  ['camberwell_beauty', 'beech',          'moss',              'silver_fir'],

  ['large_tortoiseshell', 'horse_chestnut','chanterelle',      'oak'],
  ['large_tortoiseshell', 'sycamore',     'parasol_mushroom',  'douglas_fir'],
  ['large_tortoiseshell', 'douglas_fir',  'blackberries',      'linden'],
  ['large_tortoiseshell', 'silver_fir',   'wild_strawberries', 'beech'],

  ['peacock_butterfly', 'linden',         'fly_agaric',        'horse_chestnut'],
  ['peacock_butterfly', 'beech',          'penny_bun',         'oak'],
  ['peacock_butterfly', 'birch',          'tree_ferns',        'silver_fir'],
  ['peacock_butterfly', 'horse_chestnut', 'moss',              'birch'],

  ['purple_emperor', 'oak',               'parasol_mushroom',  'linden'],
  ['purple_emperor', 'douglas_fir',       'penny_bun',         'sycamore'],
  ['purple_emperor', 'sycamore',          'tree_ferns',        'beech'],
  ['purple_emperor', 'silver_fir',        'wild_strawberries', 'horse_chestnut'],

  ['silver_washed_fritillary', 'birch',   'blackberries',      'douglas_fir'],
  ['silver_washed_fritillary', 'beech',   'tree_ferns',        'linden'],
  ['silver_washed_fritillary', 'linden',  'wild_strawberries', 'oak'],
  ['silver_washed_fritillary', 'horse_chestnut', 'moss',       'birch'],

  ['bullfinch', 'beech',                  'firefly',           'linden'],
  ['bullfinch', 'birch',                  'wood_ant',          'douglas_fir'],
  ['bullfinch', 'linden',                 'common_toad',       'birch'],
  ['bullfinch', 'horse_chestnut',         'fire_salamander',   'beech'],

  ['chaffinch', 'beech',                  'firefly',           'oak'],
  ['chaffinch', 'birch',                  'wood_ant',          'silver_fir'],
  ['chaffinch', 'sycamore',               'common_toad',       'linden'],
  ['chaffinch', 'horse_chestnut',         'hedgehog',          'beech'],

  ['eurasian_jay', 'oak',                 'firefly',           'birch'],
  ['eurasian_jay', 'horse_chestnut',      'stag_beetle',       'oak'],
  ['eurasian_jay', 'linden',              'tree_frog',         'silver_fir'],
  ['eurasian_jay', 'douglas_fir',         'common_toad',       'horse_chestnut'],

  ['goshawk', 'douglas_fir',              'firefly',           'sycamore'],
  ['goshawk', 'silver_fir',               'pond_turtle',       'linden'],
  ['goshawk', 'oak',                      'common_toad',       'beech'],
  ['goshawk', 'beech',                    'mole',              'horse_chestnut'],

  ['great_spotted_woodpecker', 'birch',   'wood_ant',          'beech'],
  ['great_spotted_woodpecker', 'beech',   'tree_frog',         'birch'],
  ['great_spotted_woodpecker', 'linden',  'fire_salamander',   'sycamore'],
  ['great_spotted_woodpecker', 'silver_fir','hedgehog',        'linden'],

  ['tawny_owl', 'oak',                    'stag_beetle',       'horse_chestnut'],
  ['tawny_owl', 'beech',                  'pond_turtle',       'birch'],
  ['tawny_owl', 'douglas_fir',            'common_toad',       'oak'],
  ['tawny_owl', 'sycamore',               'mole',              'beech'],

  ['red_squirrel', 'oak',                 'tree_frog',         'douglas_fir'],
  ['red_squirrel', 'beech',               'common_toad',       'horse_chestnut'],
  ['red_squirrel', 'linden',              'fire_salamander',   'oak'],
  ['red_squirrel', 'birch',               'hedgehog',          'birch']
];

const LEFT_RIGHT_PAIRINGS = [
  ['barbastelle_bat',       'beech',          'european_hare',         'birch'],
  ['barbastelle_bat',       'oak',            'red_fox',               'horse_chestnut'],
  ['barbastelle_bat',       'linden',         'wild_boar',             'beech'],

  ['bechsteins_bat',        'birch',          'european_hare',         'linden'],
  ['bechsteins_bat',        'silver_fir',     'lynx',                  'douglas_fir'],
  ['bechsteins_bat',        'horse_chestnut', 'beech_marten',          'beech'],

  ['brown_long_eared_bat',  'douglas_fir',    'european_hare',         'horse_chestnut'],
  ['brown_long_eared_bat',  'beech',          'red_deer',              'oak'],
  ['brown_long_eared_bat',  'sycamore',       'squeaker',              'birch'],

  ['greater_horseshoe_bat', 'oak',            'european_hare',         'beech'],
  ['greater_horseshoe_bat', 'linden',         'roe_deer',              'birch'],
  ['greater_horseshoe_bat', 'horse_chestnut', 'european_badger',       'linden'],

  ['red_deer',              'beech',          'brown_bear',            'horse_chestnut'],
  ['red_deer',              'birch',          'wolf',                  'douglas_fir'],
  ['red_deer',              'linden',         'european_hare',         'oak'],
  ['red_deer',              'horse_chestnut', 'gnat',                  'birch'],

  ['roe_deer',              'beech',          'red_fox',               'birch'],
  ['roe_deer',              'linden',         'lynx',                  'silver_fir'],
  ['roe_deer',              'horse_chestnut', 'beech_marten',          'oak'],
  ['roe_deer',              'silver_fir',     'european_hare',         'sycamore'],

  ['fallow_deer',           'oak',            'wolf',                  'beech'],
  ['fallow_deer',           'linden',         'red_fox',               'linden'],
  ['fallow_deer',           'beech',          'raccoon',               'birch'],
  ['fallow_deer',           'horse_chestnut', 'european_fat_dormouse', 'oak'],

  ['wild_boar',             'oak',            'european_hare',         'beech'],
  ['wild_boar',             'horse_chestnut', 'lynx',                  'beech'],
  ['wild_boar',             'linden',         'beech_marten',          'linden'],
  ['wild_boar',             'sycamore',       'violet_carpenter_bee',  'beech'],

  ['squeaker',              'beech',          'brown_bear',            'oak'],
  ['squeaker',              'horse_chestnut', 'wolf',                  'silver_fir'],
  ['squeaker',              'linden',         'european_badger',       'beech'],

  ['brown_bear',            'douglas_fir',    'european_hare',         'linden'],
  ['wolf',                  'sycamore',       'european_hare',         'birch'],
  ['red_fox',               'beech',          'european_fat_dormouse', 'beech'],
  ['red_fox',               'oak',            'violet_carpenter_bee',  'horse_chestnut'],

  ['lynx',                  'birch',          'raccoon',               'horse_chestnut'],
  ['lynx',                  'oak',            'european_fat_dormouse', 'linden'],
  ['lynx',                  'horse_chestnut', 'gnat',                  'beech'],

  ['raccoon',               'beech',          'european_badger',       'birch'],
  ['raccoon',               'linden',         'beech_marten',          'horse_chestnut'],
  ['european_badger',       'oak',            'european_hare',         'douglas_fir'],
  ['beech_marten',          'silver_fir',     'violet_carpenter_bee',  'linden'],
  ['european_fat_dormouse', 'horse_chestnut', 'gnat',                  'linden'],
  ['european_hare',         'horse_chestnut', 'violet_carpenter_bee',  'beech']
];

// ================= 扩展 1：阿尔卑斯 12 上下 + 10 左右 (+ 14 树 = 36 张) =================
const ALPINE_TB_PAIRINGS = [
  ['phoebus_apollo',  'european_larch', 'black_trumpet', 'swiss_pine'],
  ['phoebus_apollo',  'swiss_pine',     'blueberry',     'european_larch'],
  ['phoebus_apollo',  'silver_fir',     'gentian',       'birch'],
  ['phoebus_apollo',  'douglas_fir',    'alpine_newt',   'european_larch'],

  ['golden_eagle',    'european_larch', 'alpine_newt',   'swiss_pine'],
  ['golden_eagle',    'swiss_pine',     'edelweiss',     'beech'],
  ['golden_eagle',    'douglas_fir',    'gentian',       'european_larch'],

  ['bearded_vulture', 'swiss_pine',     'black_trumpet', 'european_larch'],
  ['bearded_vulture', 'european_larch', 'blueberry',     'silver_fir'],
  ['bearded_vulture', 'oak',            'alpine_newt',   'birch'],

  ['common_raven',    'european_larch', 'edelweiss',     'swiss_pine'],
  ['common_raven',    'swiss_pine',     'gentian',       'linden']
];

const ALPINE_LR_PAIRINGS = [
  ['alpine_marmot', 'european_larch', 'capercaillie',      'swiss_pine'],
  ['alpine_marmot', 'swiss_pine',     'chamois',           'european_larch'],
  ['alpine_marmot', 'beech',          'mountain_hare',     'swiss_pine'],
  ['alpine_marmot', 'linden',         'steinbock',         'european_larch'],

  ['capercaillie',  'european_larch', 'savis_pipistrelle', 'swiss_pine'],
  ['capercaillie',  'birch',          'chamois',           'swiss_pine'],
  ['capercaillie',  'oak',            'mountain_hare',     'european_larch'],

  ['chamois',       'douglas_fir',    'steinbock',         'swiss_pine'],
  ['mountain_hare', 'silver_fir',     'savis_pipistrelle', 'european_larch'],
  ['steinbock',     'european_larch', 'savis_pipistrelle', 'beech']
];

// ================= 扩展 2：林缘 12 上下 + 12 左右 (+ 12 灌木 = 36 张) =================
const WOODLAND_TB_PAIRINGS = [
  ['map_butterfly',   'birch',          'digitalis',                'beech'],
  ['map_butterfly',   'linden',         'stinging_nettle',          'oak'],
  ['map_butterfly',   'beech',          'great_green_bush_cricket', 'birch'],
  ['map_butterfly',   'horse_chestnut', 'water_vole',               'linden'],

  ['nightingale',     'beech',          'digitalis',                'birch'],
  ['nightingale',     'oak',            'stinging_nettle',          'linden'],
  ['nightingale',     'birch',          'great_green_bush_cricket', 'oak'],

  ['eurasian_magpie', 'linden',         'digitalis',                'sycamore'],
  ['eurasian_magpie', 'sycamore',       'stinging_nettle',          'beech'],
  ['eurasian_magpie', 'douglas_fir',    'water_vole',               'horse_chestnut'],

  ['barn_owl',        'oak',            'digitalis',                'silver_fir'],
  ['barn_owl',        'silver_fir',     'great_green_bush_cricket', 'douglas_fir']
];

const WOODLAND_LR_PAIRINGS = [
  ['bee_swarm',        'birch',          'european_polecat',   'beech'],
  ['bee_swarm',        'linden',         'european_wildcat',   'oak'],
  ['bee_swarm',        'beech',          'common_pipistrelle', 'birch'],

  ['crane_fly',        'oak',            'european_bison',     'beech'],
  ['crane_fly',        'birch',          'wild_boar_female',   'oak'],
  ['crane_fly',        'linden',         'leatherbug',         'sycamore'],

  ['european_polecat', 'horse_chestnut', 'european_wildcat',   'linden'],
  ['european_polecat', 'sycamore',       'european_bison',     'oak'],

  ['european_wildcat', 'beech',          'wild_boar_female',   'horse_chestnut'],
  ['european_bison',   'beech',          'common_pipistrelle', 'linden'],
  ['wild_boar_female', 'birch',          'leatherbug',         'beech'],
  ['common_pipistrelle','douglas_fir',   'leatherbug',         'silver_fir']
];

// ================= 扩展 3：探索 15 张精选 Promo 卡（4 树 + 6 上下 + 5 左右） =================
const EXPLORATION_TREE_IDS = ['moor_birch', 'palm_tree', 'turkey_oak', 'christmas_tree'];

const EXPLORATION_TB_PAIRINGS = [
  ['whinchat',  'birch',    'fire_salamander',  'beech'],          // P002
  ['robin',     'oak',      'water_vole',       'linden'],         // P006
  ['cardinal',  'sycamore', 'says_firefly',     'birch'],          // P008
  ['cuckoo',    'beech',    'chanterelle',      'horse_chestnut'], // P010
  ['mistletoe', 'oak',      'wild_tulip',       'linden'],         // P012
  ['brimstone', 'birch',    'marsh_cinquefoil', 'silver_fir']      // P028
];

const EXPLORATION_LR_PAIRINGS = [
  ['gnat',           'birch',          'red_panda',       'sycamore'], // P005
  ['european_bison', 'oak',            'white_stork',     'linden'],   // P007
  ['genet',          'horse_chestnut', 'european_badger', 'beech'],    // P009
  ['elk',            'douglas_fir',    'troll',           'oak'],      // P011
  ['arctic_fox',     'silver_fir',     'sable',           'beech']     // P016
];

function buildHalf(speciesId, treeSymbol, slot) {
  const sp = DWELLER_SPECIES[speciesId];
  if (!sp) throw new Error(`Unknown dweller species: ${speciesId}`);
  if (!TREE_SPECIES[treeSymbol]) throw new Error(`Unknown tree symbol: ${treeSymbol}`);
  return {
    species: sp.id,
    name: sp.name,
    en: sp.en,
    expansion: sp.expansion || 'base',
    position: sp.position, // 'top' | 'bottom' | 'side'
    slot,                  // 'top' | 'bottom' | 'left' | 'right'
    cost: sp.cost,
    treeSymbol,
    tags: [...sp.tags],
    effect: sp.effect ? { ...sp.effect } : null,
    bonus: sp.bonus ? { ...sp.bonus } : null,
    scoreText: sp.scoreText,
    effectText: sp.effectText,
    bonusText: sp.bonusText
  };
}

function makeTreeCard(speciesId, copyIndex, seq) {
  const sp = TREE_SPECIES[speciesId];
  return {
    id: `t-${speciesId}-${copyIndex}`,
    seq,
    kind: 'tree',
    expansion: sp.expansion || 'base',
    species: sp.id,
    name: sp.name,
    en: sp.en,
    cost: sp.cost,
    treeSymbol: sp.treeSymbol || sp.id,
    tags: [...(sp.tags || ['tree'])],
    effect: sp.effect ? { ...sp.effect } : null,
    bonus: sp.bonus ? { ...sp.bonus } : null,
    scoreText: sp.scoreText,
    effectText: sp.effectText,
    bonusText: sp.bonusText
  };
}

function makeShrubCard(speciesId, copyIndex, seq) {
  const sp = SHRUB_SPECIES[speciesId];
  const leafSym = sp.leafSymbols[(copyIndex - 1) % sp.leafSymbols.length];
  return {
    id: `sh-${speciesId}-${copyIndex}`,
    seq,
    kind: 'shrub',
    expansion: sp.expansion || 'woodland_edge',
    species: sp.id,
    name: sp.name,
    en: sp.en,
    cost: sp.cost,
    treeSymbol: leafSym,
    tags: [...(sp.tags || ['shrub'])],
    effect: sp.effect ? { ...sp.effect } : null,
    bonus: sp.bonus ? { ...sp.bonus } : null,
    scoreText: sp.scoreText,
    effectText: sp.effectText,
    bonusText: sp.bonusText
  };
}

function buildBaseDeck() {
  const cards = [];
  let seq = 1;

  for (const speciesId of TREE_SPECIES_LIST) {
    const sp = TREE_SPECIES[speciesId];
    for (let i = 0; i < sp.count; i++) {
      cards.push(makeTreeCard(speciesId, i + 1, seq++));
    }
  }

  TOP_BOTTOM_PAIRINGS.forEach(([topSp, topSym, botSp, botSym], idx) => {
    cards.push({
      id: `tb-${idx + 1}`,
      seq: seq++,
      kind: 'split_tb',
      expansion: 'base',
      top: buildHalf(topSp, topSym, 'top'),
      bottom: buildHalf(botSp, botSym, 'bottom')
    });
  });

  LEFT_RIGHT_PAIRINGS.forEach(([leftSp, leftSym, rightSp, rightSym], idx) => {
    cards.push({
      id: `lr-${idx + 1}`,
      seq: seq++,
      kind: 'split_lr',
      expansion: 'base',
      left: buildHalf(leftSp, leftSym, 'left'),
      right: buildHalf(rightSp, rightSym, 'right')
    });
  });

  return cards;
}

function buildDeckForExpansions(rawExpansions = []) {
  const expansions = normalizeExpansions(rawExpansions);
  const cards = buildBaseDeck();
  let seq = cards.length + 1;

  if (expansions.includes('alpine')) {
    for (const speciesId of ['european_larch', 'swiss_pine']) {
      const sp = TREE_SPECIES[speciesId];
      for (let i = 0; i < sp.count; i++) {
        cards.push(makeTreeCard(speciesId, i + 1, seq++));
      }
    }
    ALPINE_TB_PAIRINGS.forEach(([topSp, topSym, botSp, botSym], idx) => {
      cards.push({
        id: `alp-tb-${idx + 1}`,
        seq: seq++,
        kind: 'split_tb',
        expansion: 'alpine',
        top: buildHalf(topSp, topSym, 'top'),
        bottom: buildHalf(botSp, botSym, 'bottom')
      });
    });
    ALPINE_LR_PAIRINGS.forEach(([leftSp, leftSym, rightSp, rightSym], idx) => {
      cards.push({
        id: `alp-lr-${idx + 1}`,
        seq: seq++,
        kind: 'split_lr',
        expansion: 'alpine',
        left: buildHalf(leftSp, leftSym, 'left'),
        right: buildHalf(rightSp, rightSym, 'right')
      });
    });
  }

  if (expansions.includes('woodland_edge')) {
    for (const speciesId of SHRUB_SPECIES_LIST) {
      const sp = SHRUB_SPECIES[speciesId];
      for (let i = 0; i < sp.count; i++) {
        cards.push(makeShrubCard(speciesId, i + 1, seq++));
      }
    }
    WOODLAND_TB_PAIRINGS.forEach(([topSp, topSym, botSp, botSym], idx) => {
      cards.push({
        id: `we-tb-${idx + 1}`,
        seq: seq++,
        kind: 'split_tb',
        expansion: 'woodland_edge',
        top: buildHalf(topSp, topSym, 'top'),
        bottom: buildHalf(botSp, botSym, 'bottom')
      });
    });
    WOODLAND_LR_PAIRINGS.forEach(([leftSp, leftSym, rightSp, rightSym], idx) => {
      cards.push({
        id: `we-lr-${idx + 1}`,
        seq: seq++,
        kind: 'split_lr',
        expansion: 'woodland_edge',
        left: buildHalf(leftSp, leftSym, 'left'),
        right: buildHalf(rightSp, rightSym, 'right')
      });
    });
  }

  if (expansions.includes('exploration')) {
    for (const speciesId of EXPLORATION_TREE_IDS) {
      cards.push(makeTreeCard(speciesId, 1, seq++));
    }
    EXPLORATION_TB_PAIRINGS.forEach(([topSp, topSym, botSp, botSym], idx) => {
      cards.push({
        id: `exp-tb-${idx + 1}`,
        seq: seq++,
        kind: 'split_tb',
        expansion: 'exploration',
        top: buildHalf(topSp, topSym, 'top'),
        bottom: buildHalf(botSp, botSym, 'bottom')
      });
    });
    EXPLORATION_LR_PAIRINGS.forEach(([leftSp, leftSym, rightSp, rightSym], idx) => {
      cards.push({
        id: `exp-lr-${idx + 1}`,
        seq: seq++,
        kind: 'split_lr',
        expansion: 'exploration',
        left: buildHalf(leftSp, leftSym, 'left'),
        right: buildHalf(rightSp, rightSym, 'right')
      });
    });
  }

  return cards;
}

function makeWinterCard(index) {
  return {
    id: `winter-${index}`,
    kind: 'winter',
    name: '寒冬降临',
    en: 'Winter is Coming',
    index
  };
}

function cardHasTreeSymbol(card, treeSymbol) {
  if (!card || !treeSymbol) return false;
  if (card.kind === 'tree' || card.kind === 'shrub') return card.treeSymbol === treeSymbol;
  if (card.kind === 'split_tb') {
    return card.top.treeSymbol === treeSymbol || card.bottom.treeSymbol === treeSymbol;
  }
  if (card.kind === 'split_lr') {
    return card.left.treeSymbol === treeSymbol || card.right.treeSymbol === treeSymbol;
  }
  return false;
}

function getCardTreeSymbols(card) {
  if (!card) return [];
  if (card.kind === 'tree' || card.kind === 'shrub') return [card.treeSymbol];
  if (card.kind === 'split_tb') {
    return card.top.treeSymbol === card.bottom.treeSymbol
      ? [card.top.treeSymbol]
      : [card.top.treeSymbol, card.bottom.treeSymbol];
  }
  if (card.kind === 'split_lr') {
    return card.left.treeSymbol === card.right.treeSymbol
      ? [card.left.treeSymbol]
      : [card.left.treeSymbol, card.right.treeSymbol];
  }
  return [];
}

function cardHasAnyTag(card, tags) {
  if (!card || !Array.isArray(tags) || tags.length === 0) return false;
  const check = (arr) => Array.isArray(arr) && tags.some((t) => arr.includes(t));
  if (card.kind === 'tree' || card.kind === 'shrub') return check(card.tags);
  if (card.kind === 'split_tb') return check(card.top.tags) || check(card.bottom.tags);
  if (card.kind === 'split_lr') return check(card.left.tags) || check(card.right.tags);
  return false;
}

function getSetupRemovalCount(playerCount, rawExpansions = []) {
  const baseRem = { 2: 30, 3: 20, 4: 10, 5: 0 }[playerCount] ?? 0;
  const exps = normalizeExpansions(rawExpansions);
  if (exps.length === 0) return baseRem;
  let extra = 0;
  for (const e of exps) {
    if (e === 'alpine' || e === 'woodland_edge') {
      extra += ({ 2: 25, 3: 20, 4: 15, 5: 10 }[playerCount] ?? 10);
    } else if (e === 'exploration') {
      extra += ({ 2: 10, 3: 8, 4: 5, 5: 0 }[playerCount] ?? 0);
    }
  }
  return baseRem + extra;
}

function getStaticCatalog() {
  return {
    expansions: EXPANSIONS_META,
    expansionOrder: VALID_EXPANSION_IDS,
    caves: CAVE_SPECIES,
    trees: TREE_SPECIES,
    treeOrder: ALL_TREE_SPECIES_LIST,
    baseTreeOrder: TREE_SPECIES_LIST,
    shrubs: SHRUB_SPECIES,
    shrubOrder: SHRUB_SPECIES_LIST,
    dwellers: DWELLER_SPECIES,
    tags: TAG_META,
    setupRemovals: { 2: 30, 3: 20, 4: 10, 5: 0 },
    handLimit: 10,
    clearingLimit: 10,
    winterTotal: 3
  };
}

module.exports = {
  EXPANSIONS_META,
  VALID_EXPANSION_IDS,
  normalizeExpansions,
  CAVE_SPECIES,
  EXPLORATION_CAVE_IDS,
  TREE_SPECIES,
  TREE_SPECIES_LIST,
  ALL_TREE_SPECIES_LIST,
  SHRUB_SPECIES,
  SHRUB_SPECIES_LIST,
  DWELLER_SPECIES,
  TAG_META,
  buildBaseDeck,
  buildDeckForExpansions,
  makeWinterCard,
  cardHasTreeSymbol,
  getCardTreeSymbols,
  cardHasAnyTag,
  getSetupRemovalCount,
  getStaticCatalog
};
