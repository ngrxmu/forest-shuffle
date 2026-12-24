/**
 * 《森森不息》统一卡牌与生态图标渲染工具（主牌桌 + 新手教程 + 图鉴共用）
 * 支持原版基础 + 阿尔卑斯 / 林缘（灌木） / 探索（特殊洞穴 & Promo）
 */
(function () {
  const TREE_META = {
    linden:         { name: '椴树',       short: '椴', color: '#eab308', text: '#422006' },
    oak:            { name: '橡树',       short: '橡', color: '#92400e', text: '#fffbeb' },
    silver_fir:     { name: '银冷杉',     short: '杉', color: '#0284c7', text: '#f0f9ff' },
    birch:          { name: '桦树',       short: '桦', color: '#65a30d', text: '#f7fee7' },
    beech:          { name: '山毛榉',     short: '榉', color: '#15803d', text: '#f0fdf4' },
    sycamore:       { name: '枫树',       short: '枫', color: '#dc2626', text: '#fef2f2' },
    douglas_fir:    { name: '花旗松',     short: '松', color: '#7c3aed', text: '#f5f3ff' },
    horse_chestnut: { name: '七叶树',     short: '栗', color: '#ea580c', text: '#fff7ed' },
    // 阿尔卑斯扩展树种
    european_larch: { name: '欧洲落叶松', short: '落', color: '#0ea5e9', text: '#f0f9ff' },
    swiss_pine:     { name: '瑞士石松',   short: '石', color: '#0f766e', text: '#f0fdfa' },
    // 探索扩展 Promo 树种
    moor_birch:     { name: '毛桦',       short: '桦', color: '#84cc16', text: '#1a2e05' },
    palm_tree:      { name: '棕榈树',     short: '棕', color: '#10b981', text: '#ecfdf5' },
    turkey_oak:     { name: '土耳其橡树', short: '橡', color: '#b45309', text: '#fffbeb' },
    christmas_tree: { name: '圣诞树',     short: '圣', color: '#047857', text: '#ecfdf5' }
  };

  const SHRUB_META = {
    blackthorn:   { name: '黑刺李', color: '#be185d' },
    common_hazel: { name: '欧榛',   color: '#a16207' },
    elderberry:   { name: '接骨木', color: '#6d28d9' }
  };

  const EXPANSION_META = {
    alpine:        { name: '阿尔卑斯', icon: '🏔️', color: '#0284c7' },
    woodland_edge: { name: '林缘',     icon: '🌾', color: '#d97706' },
    exploration:   { name: '探索',     icon: '🧭', color: '#9333ea' }
  };

  const TAG_META = {
    tree:          { name: '树木', icon: '🌳' },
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

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function artUrl(species) {
    return `assets/art/${species || 'sapling'}.webp`;
  }

  function leafBadgeHTML(treeSymbol, compact = false) {
    const meta = TREE_META[treeSymbol];
    if (!meta) return '';
    return `<span class="leaf-badge${compact ? ' compact' : ''}" style="--leaf-bg:${meta.color};--leaf-fg:${meta.text}" title="${meta.name}叶色">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5C4.2 3.2 2.5 6.8 3.6 10.6c.7 2.2 2.4 3.4 4.4 3.7 2-.3 3.7-1.5 4.4-3.7C13.5 6.8 11.8 3.2 8 1.5z" fill="currentColor"/><path d="M8 4v10.5" stroke="rgba(0,0,0,0.28)" stroke-width="1.2" stroke-linecap="round"/></svg>
      <span>${compact ? meta.short : meta.name}</span>
    </span>`;
  }

  function expansionBadgeHTML(expansion, compact = false) {
    const m = EXPANSION_META[expansion];
    if (!m) return '';
    return `<span class="exp-badge${compact ? ' compact' : ''}" style="--exp-c:${m.color}" title="${m.name}扩展包">${m.icon}${compact ? '' : ` ${m.name}`}</span>`;
  }

  function tagsHTML(tags, compact = false) {
    if (!Array.isArray(tags) || tags.length === 0) return '';
    return tags
      .map((t) => {
        const m = TAG_META[t];
        if (!m) return '';
        return `<span class="tag-pill${compact ? ' compact' : ''}" title="${m.name}">${m.icon}${compact ? '' : ` ${m.name}`}</span>`;
      })
      .join('');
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

  function shortAbilityBadge(obj) {
    const parts = [];
    if (obj.effectText) parts.push('<span class="ab-dot effect" title="打出效果">⚡</span>');
    if (obj.bonusText) parts.push('<span class="ab-dot bonus" title="同色奖励">🌟</span>');
    return parts.join('');
  }

  /**
   * 渲染手牌 / 林间空地中的一张完整卡牌（树木卡、灌木卡、上下双面卡、左右双面卡）
   */
  function renderCardHTML(card, opts = {}) {
    const {
      extraClass = '',
      selected = false,
      matchBonus = false,
      disabled = false,
      compact = false,
      dataAttr = '',
      ribbonText = null
    } = opts;

    const cls = [
      'fs-card',
      `kind-${card.kind}`,
      compact ? 'is-compact' : '',
      selected ? 'is-selected' : '',
      matchBonus ? 'is-bonus-match' : '',
      disabled ? 'is-disabled' : '',
      extraClass
    ].filter(Boolean).join(' ');

    const bonusTag = ribbonText
      ? `<span class="pay-match-ribbon">${esc(ribbonText)}</span>`
      : matchBonus
        ? '<span class="pay-match-ribbon">✨ 同色</span>'
        : '';

    if (card.kind === 'tree' || card.kind === 'shrub') {
      const isShrub = card.kind === 'shrub';
      const accent = isShrub
        ? (SHRUB_META[card.species]?.color || '#be185d')
        : (TREE_META[card.species]?.color || TREE_META[card.treeSymbol]?.color || '#15803d');
      return `
        <div class="${cls}" style="--card-accent:${accent}" data-card-id="${esc(card.id)}" ${dataAttr}>
          ${bonusTag}
          <div class="card-tree-art" style="background-image:url('${artUrl(card.species)}')">
            <div class="card-top-bar">
              <span class="cost-pill" title="出牌费用">${card.cost}</span>
              ${leafBadgeHTML(card.treeSymbol, true)}
            </div>
            <div class="card-ab-corner">
              ${expansionBadgeHTML(card.expansion, true)}
              ${shortAbilityBadge(card)}
            </div>
          </div>
          <div class="card-tree-foot">
            <div class="card-title-row">
              <strong>${esc(card.name)}</strong>
              <span class="kind-chip${isShrub ? ' is-shrub-chip' : ''}">${isShrub ? '🪴灌木' : '🌳树'}</span>
            </div>
            ${compact ? '' : `<div class="card-mini-desc">${esc(isShrub ? card.effectText : card.scoreText)}</div>`}
          </div>
        </div>
      `;
    }

    if (card.kind === 'split_tb') {
      const top = card.top;
      const bot = card.bottom;
      return `
        <div class="${cls}" data-card-id="${esc(card.id)}" ${dataAttr}>
          ${bonusTag}
          <div class="split-half half-top" style="background-image:url('${artUrl(top.species)}')">
            <div class="half-overlay">
              <div class="half-head">
                <span class="cost-pill sm">${top.cost}</span>
                ${leafBadgeHTML(top.treeSymbol, true)}
                ${shortAbilityBadge(top)}
              </div>
              <div class="half-foot">
                <span class="half-name">⬆️ ${esc(top.name)}</span>
                <span class="half-tags">${tagsHTML(top.tags, true)}</span>
              </div>
            </div>
          </div>
          <div class="split-divider-h"></div>
          <div class="split-half half-bottom" style="background-image:url('${artUrl(bot.species)}')">
            <div class="half-overlay">
              <div class="half-head">
                <span class="cost-pill sm">${bot.cost}</span>
                ${leafBadgeHTML(bot.treeSymbol, true)}
                ${shortAbilityBadge(bot)}
              </div>
              <div class="half-foot">
                <span class="half-name">⬇️ ${esc(bot.name)}</span>
                <span class="half-tags">${tagsHTML(bot.tags, true)}</span>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (card.kind === 'split_lr') {
      const left = card.left;
      const right = card.right;
      return `
        <div class="${cls}" data-card-id="${esc(card.id)}" ${dataAttr}>
          ${bonusTag}
          <div class="split-lr-wrap">
            <div class="split-half half-left" style="background-image:url('${artUrl(left.species)}')">
              <div class="half-overlay">
                <div class="half-head">
                  <span class="cost-pill sm">${left.cost}</span>
                  ${leafBadgeHTML(left.treeSymbol, true)}
                </div>
                <div class="half-foot vert">
                  <span class="half-tags">${tagsHTML(left.tags, true)} ${shortAbilityBadge(left)}</span>
                  <span class="half-name">⬅️ ${esc(left.name)}</span>
                </div>
              </div>
            </div>
            <div class="split-divider-v"></div>
            <div class="split-half half-right" style="background-image:url('${artUrl(right.species)}')">
              <div class="half-overlay">
                <div class="half-head">
                  <span class="cost-pill sm">${right.cost}</span>
                  ${leafBadgeHTML(right.treeSymbol, true)}
                </div>
                <div class="half-foot vert">
                  <span class="half-tags">${tagsHTML(right.tags, true)} ${shortAbilityBadge(right)}</span>
                  <span class="half-name">${esc(right.name)} ➡️</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    return '';
  }

  /**
   * 渲染森林中一棵树或灌木及其上下左右槽位
   */
  function renderTreeClusterHTML(tree, opts = {}) {
    const { targetSlotDir = null, selectableTree = false, selectedTreeUid = null } = opts;
    const isShrub = Boolean(tree.isShrub);
    const accent = tree.isSapling
      ? '#65a30d'
      : isShrub
        ? (SHRUB_META[tree.species]?.color || '#be185d')
        : (TREE_META[tree.species]?.color || '#15803d');

    const isFull =
      !isShrub &&
      tree.slots.top.length > 0 &&
      tree.slots.bottom.length > 0 &&
      tree.slots.left.length > 0 &&
      tree.slots.right.length > 0;

    function renderSlot(dir, label) {
      const list = tree.slots[dir] || [];
      const isTarget = selectableTree && targetSlotDir === dir;
      const isSelected = isTarget && selectedTreeUid === tree.uid;

      if (list.length === 0) {
        if (isTarget) {
          return `<button type="button" class="forest-slot slot-${dir} is-drop-target${isSelected ? ' is-chosen' : ''}" data-tree-uid="${esc(tree.uid)}" data-slot-dir="${dir}">
            <span>+ ${label}</span>
          </button>`;
        }
        return `<div class="forest-slot slot-${dir} is-empty"></div>`;
      }

      const first = list[0];
      const stackBadge = list.length > 1 ? `<span class="slot-stack-badge">×${list.length}</span>` : '';
      const canStackMore = isTarget;
      return `
        <button type="button" class="forest-slot slot-${dir} has-dweller${canStackMore ? ' is-drop-target' : ''}${isSelected ? ' is-chosen' : ''}"
          data-tree-uid="${esc(tree.uid)}" data-slot-dir="${dir}" data-inspect-species="${esc(first.species)}" data-inspect-sym="${esc(first.treeSymbol)}">
          <div class="dweller-chip" style="background-image:url('${artUrl(first.species)}')">
            ${stackBadge}
            <div class="dweller-chip-bar">
              ${leafBadgeHTML(first.treeSymbol, true)}
              <span class="dweller-chip-name">${esc(first.name)}</span>
            </div>
          </div>
          ${canStackMore ? '<span class="stack-add-pill">+ 叠放</span>' : ''}
        </button>
      `;
    }

    const inspectAttr = isShrub
      ? `data-inspect-shrub="${esc(tree.species)}"`
      : `data-inspect-tree="${esc(tree.isSapling ? 'sapling' : tree.species)}"`;

    return `
      <div class="tree-cluster${isFull ? ' is-full-tree' : ''}${isShrub ? ' is-shrub-cluster' : ''}" data-tree-uid="${esc(tree.uid)}">
        ${renderSlot('top', isShrub ? '灌木顶' : '树顶')}
        <div class="tree-mid-row">
          ${renderSlot('left', '左侧')}
          <button type="button" class="tree-center-card${tree.isSapling ? ' is-sapling' : ''}${isShrub ? ' is-shrub' : ''}"
            style="--tree-accent:${accent};background-image:url('${artUrl(tree.isSapling ? 'sapling' : tree.species)}')"
            ${inspectAttr}
            title="${esc(tree.name)}">
            <div class="tree-center-top">
              ${tree.isSapling
                ? '<span class="sapling-pill">🌱 树苗</span>'
                : isShrub
                  ? `<span class="shrub-pill">🪴 灌木</span>`
                  : leafBadgeHTML(tree.treeSymbol, true)}
              ${isFull ? '<span class="full-tree-star" title="四面已满">★</span>' : ''}
            </div>
            <div class="tree-center-foot">${esc(tree.name)}</div>
          </button>
          ${renderSlot('right', '右侧')}
        </div>
        ${renderSlot('bottom', isShrub ? '灌木底' : '树底')}
      </div>
    `;
  }

  window.ForestCardUI = {
    TREE_META,
    SHRUB_META,
    EXPANSION_META,
    TAG_META,
    esc,
    artUrl,
    leafBadgeHTML,
    expansionBadgeHTML,
    tagsHTML,
    cardHasTreeSymbol,
    renderCardHTML,
    renderTreeClusterHTML
  };
})();
