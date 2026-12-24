/**
 * 《森森不息》（Forest Shuffle）联机客户端主控逻辑
 */
(function () {
  const UI = window.ForestCardUI;
  const AudioFX = window.ForestAudio;
  const Vfx = window.ForestVfx;

  const $ = (id) => document.getElementById(id);

  // ==================== 客户端持久身份与全局状态 ====================
  function getClientId() {
    let cid = localStorage.getItem('fs_client_id');
    if (!cid) {
      cid = 'fs-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem('fs_client_id', cid);
    }
    return cid;
  }

  const state = {
    clientId: getClientId(),
    platformAuth: null,
    ws: null,
    connected: false,
    reconnectTimer: null,
    pingTimer: null,
    rooms: [],
    room: null,
    game: null,
    catalog: null,
    viewedPlayerId: null,
    handSort: 'kind', // 'kind' | 'color' | 'cost'
    lastEventId: 0,
    lastActivePlayerId: null,
    victoryDismissed: false,
    drawerOpen: false,
    drawerTab: 'log',
    lastChatCount: 0,
    pendingRoomJoinFromUrl: null,
    lobbyExpansions: [],
    // 交互出牌状态机
    // null | { step: 'slot'|'pay', playKind: 'tree'|'shrub'|'dweller', asSapling, card, half, halfData, treeUid, paymentIds: [], isFree }
    // 或 { step: 'raccoon'|'water_vole'|'clearing_to_cave', cardIds: [] }
    // 或 { step: 'magpie', handCardId: null, caveCardId: null }
    draft: null
  };

  let tutorialApi = null;

  // ==================== 工具函数 ====================
  function showToast(msg, isErr = false) {
    const box = $('toastContainer');
    const div = document.createElement('div');
    div.className = 'toast' + (isErr ? ' error' : '');
    div.textContent = msg;
    box.appendChild(div);
    setTimeout(() => div.remove(), 3200);
  }

  let bannerTimer = null;
  function showBanner(msg, isWinter = false) {
    const el = $('bannerOverlay');
    el.textContent = msg;
    el.className = 'banner-overlay show' + (isWinter ? ' winter' : '');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function setConnStatus(ok, text) {
    [$('connBadge'), $('waitingConnBadge')].forEach((b) => {
      if (!b) return;
      b.classList.toggle('ok', ok);
      b.classList.toggle('err', !ok && text.includes('断开'));
      const t = b.querySelector('.text');
      if (t) t.textContent = text;
    });
  }

  function getSavedNickname() {
    return localStorage.getItem('fs_nickname') || '';
  }

  function saveNickname(name) {
    const clean = String(name || '').trim().slice(0, 32);
    if (clean) localStorage.setItem('fs_nickname', clean);
    return clean;
  }

  function syncAccountUI() {
    const input = $('nicknameInput');
    const badge = $('accountSyncBadge');
    const synced = Boolean(state.platformAuth && state.platformAuth.nickname);
    if (input) {
      input.readOnly = synced;
      input.classList.toggle('synced-readonly', synced);
      if (synced) {
        input.value = state.platformAuth.nickname;
      }
    }
    if (badge) {
      if (synced) {
        const suffix = state.platformAuth.username ? ` · @${state.platformAuth.username}` : '';
        badge.textContent = `已同步 OpenPlayYard 账号${suffix}`;
        badge.classList.remove('hidden');
      } else {
        badge.textContent = '';
        badge.classList.add('hidden');
      }
    }
  }

  function applyPlatformAuth(auth) {
    if (!auth || !auth.nickname) return;
    const cleanNick = String(auth.nickname).trim().slice(0, 32);
    if (!cleanNick) return;
    state.platformAuth = {
      provider: auth.provider || 'openplayyard',
      id: auth.id || '',
      username: auth.username || '',
      nickname: cleanNick,
      role: auth.role || 'player'
    };
    if (auth.clientId) {
      state.clientId = auth.clientId;
    }
    syncAccountUI();
  }

  function getActivePlayerName() {
    if (state.platformAuth && state.platformAuth.nickname) {
      return state.platformAuth.nickname;
    }
    return saveNickname($('nicknameInput')?.value) || '守林人';
  }

  async function hydratePlatformProfile() {
    try {
      const res = await fetch('api/me', { credentials: 'same-origin', cache: 'no-store' });
      if (res.status === 401) {
        const nextUrl = encodeURIComponent(location.pathname + location.search);
        location.href = `/?next=${nextUrl}`;
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.authenticated && data.user) {
        applyPlatformAuth({
          provider: data.provider || 'openplayyard',
          id: data.user.id,
          username: data.user.username,
          nickname: data.user.nickname || data.user.username || '守林人',
          role: data.user.role,
          clientId: data.user.clientId
        });
      }
    } catch {
      // Ignore transient network failures; WS WELCOME will also sync identity
    }
  }

  function copyInviteLink() {
    if (!state.room) return;
    const url = `${location.origin}${location.pathname}?room=${state.room.code}`;
    navigator.clipboard?.writeText(url)
      .then(() => showToast(`已复制房间 ${state.room.code} 邀请链接！`))
      .catch(() => showToast(`房间码：${state.room.code}（可手动分享链接）`));
  }

  function send(payload) {
    if (state.ws && state.ws.readyState === 1) {
      state.ws.send(JSON.stringify(payload));
    } else {
      showToast('连接尚未就绪，请稍候...', true);
    }
  }

  function canAttachClient(tree, dir, species) {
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
    const spMeta = state.catalog?.dwellers?.[species];
    if (dir === 'top' && spMeta?.tags?.includes('butterfly')) {
      const hasNettle = tree.slots.bottom.some((x) => x.species === 'stinging_nettle');
      if (hasNettle && arr.every((x) => x.tags.includes('butterfly'))) {
        return true;
      }
    }
    return false;
  }

  // ==================== WebSocket 连接 ====================
  function connectWS() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const basePath = location.pathname.endsWith('/') ? location.pathname : `${location.pathname}/`;
    const wsUrl = `${proto}//${location.host}${basePath}ws`;

    setConnStatus(false, '连接服务器中...');
    const ws = new WebSocket(wsUrl);
    state.ws = ws;

    ws.onopen = () => {
      state.connected = true;
      setConnStatus(true, '联机正常');
      ws.send(JSON.stringify({ type: 'HELLO', clientId: state.clientId }));

      clearInterval(state.pingTimer);
      state.pingTimer = setInterval(() => {
        if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'PING', ts: Date.now() }));
      }, 20000);
    };

    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      handleServerMessage(msg);
    };

    ws.onclose = () => {
      state.connected = false;
      clearInterval(state.pingTimer);
      setConnStatus(false, '连接断开，重连中...');
      clearTimeout(state.reconnectTimer);
      state.reconnectTimer = setTimeout(connectWS, 2200);
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  function handleServerMessage(msg) {
    switch (msg.type) {
      case 'PONG':
        break;
      case 'WELCOME':
        if (msg.clientId) {
          state.clientId = msg.clientId;
        }
        if (msg.authProvider && msg.nickname) {
          applyPlatformAuth({
            provider: msg.authProvider,
            username: msg.username || '',
            nickname: msg.nickname,
            role: msg.role || 'player',
            clientId: msg.clientId
          });
        }
        break;
      case 'LOBBY_LIST':
        state.rooms = msg.rooms || [];
        if (msg.resetRoom) {
          state.room = null;
          state.game = null;
          state.draft = null;
          renderViewVisibility();
        }
        renderLobbyRooms();
        if (state.pendingRoomJoinFromUrl && !state.room) {
          const code = state.pendingRoomJoinFromUrl;
          state.pendingRoomJoinFromUrl = null;
          $('roomCodeInput').value = code;
          const saved = state.platformAuth?.nickname || getSavedNickname();
          if (saved) {
            send({ type: 'JOIN_ROOM', name: saved, code });
          } else {
            showToast(`已填入邀请房间码 ${code}，输入昵称点击加入即可！`);
          }
        }
        break;

      case 'LEFT_ROOM':
        state.room = null;
        state.game = null;
        state.draft = null;
        state.rooms = msg.rooms || [];
        renderViewVisibility();
        renderLobbyRooms();
        break;

      case 'KICKED':
        showToast(msg.message || '你已被移出房间', true);
        break;

      case 'REPLACED':
        showToast(msg.message || '连接已在其他页面接管', true);
        break;

      case 'ERROR':
        showToast(msg.message || '操作失败', true);
        break;

      case 'ROOM_STATE': {
        const prevStatus = state.room?.status;
        state.room = msg.room;
        state.game = msg.game;
        if (msg.game?.catalog) state.catalog = msg.game.catalog;

        // 开局自动关闭教学对话框
        if (prevStatus === 'waiting' && state.room.status === 'playing') {
          tutorialApi?.close();
          state.victoryDismissed = false;
          state.viewedPlayerId = state.clientId;
          state.draft = null;
        }

        // 如果切回等待室
        if (state.room.status === 'waiting') {
          state.draft = null;
          state.victoryDismissed = false;
        }

        // 校验本地出牌草稿是否仍有效
        if (state.draft && state.game) {
          const pending = state.game.turnState?.pending;
          const isMyTurn = state.game.activePlayerId === state.clientId;
          if (!isMyTurn || state.game.status !== 'playing') {
            state.draft = null;
          } else if (state.draft.step === 'raccoon' && pending?.type !== 'raccoon_cave') {
            state.draft = null;
          } else if (state.draft.step === 'water_vole' && pending?.type !== 'water_vole') {
            state.draft = null;
          } else if (state.draft.step === 'clearing_to_cave' && pending?.type !== 'clearing_to_cave') {
            state.draft = null;
          } else if (state.draft.step === 'magpie' && pending?.type !== 'magpie_pick') {
            state.draft = null;
          } else if (state.draft.card) {
            const stillHave = state.game.me?.hand?.some((c) => c.id === state.draft.card.id);
            if (!stillHave) state.draft = null;
          }
        }

        // 若进入多选挂起状态，自动初始化本地选择状态
        if (
          state.game &&
          state.game.status === 'playing' &&
          state.game.activePlayerId === state.clientId
        ) {
          const pType = state.game.turnState?.pending?.type;
          if (pType === 'raccoon_cave' && state.draft?.step !== 'raccoon') {
            state.draft = { step: 'raccoon', cardIds: [] };
          } else if (pType === 'water_vole' && state.draft?.step !== 'water_vole') {
            state.draft = { step: 'water_vole', cardIds: [] };
          } else if (pType === 'clearing_to_cave' && state.draft?.step !== 'clearing_to_cave') {
            state.draft = { step: 'clearing_to_cave', cardIds: [] };
          } else if (pType === 'magpie_pick' && state.draft?.step !== 'magpie') {
            state.draft = { step: 'magpie', handCardId: null, caveCardId: null };
          }
        }

        handleGameAudioAndVfx(msg.game);
        renderViewVisibility();
        if (state.room.status === 'waiting') renderWaitingRoom();
        else renderGame();
        break;
      }

      default:
        break;
    }
  }

  function handleGameAudioAndVfx(game) {
    if (!game) {
      Vfx.setWinterLevel(0);
      $('winterFrostVeil').className = 'winter-frost-veil';
      return;
    }

    // 寒冬视觉氛围渐变
    Vfx.setWinterLevel(game.winterCount || 0);
    $('winterFrostVeil').className = 'winter-frost-veil' + (game.winterCount > 0 ? ` w${Math.min(3, game.winterCount)}` : '');

    // 新事件音效与特效
    const ev = game.lastEvent;
    if (ev && ev.id && ev.id !== state.lastEventId) {
      state.lastEventId = ev.id;
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight * 0.42;

      switch (ev.type) {
        case 'play_tree':
          AudioFX.playPlantTree();
          Vfx.burst(cx, cy, 'leaf', 22);
          break;
        case 'play_dweller':
          AudioFX.playPlayDweller();
          Vfx.burst(cx, cy, 'forest', 18);
          break;
        case 'bonus_triggered':
          AudioFX.playBonus();
          Vfx.burst(cx, cy, 'gold', 30);
          showBanner(`🌟 同色奖励激活！${ev.sourceName}`);
          break;
        case 'extra_turn':
          AudioFX.playExtraTurn();
          showBanner(`⚡ ${ev.playerName} 获得额外回合！`);
          break;
        case 'cave_gain':
          AudioFX.playCave();
          Vfx.burst(cx, cy, 'autumn', 20);
          break;
        case 'clearing_swept':
          AudioFX.playSweep();
          Vfx.burst(cx, window.innerHeight * 0.22, 'autumn', 26);
          showBanner(`🍂 林间空地满 10 张落叶清扫（已移出 ${ev.sweptCount} 张）`);
          break;
        case 'winter_revealed':
          AudioFX.playWinter();
          Vfx.winterFlurry();
          showBanner(`❄️ 翻出第 ${ev.winterCount}/3 张「寒冬降临」冬季卡！`, true);
          break;
        case 'draw_deck':
        case 'draw_clearing':
          AudioFX.playDraw();
          break;
        case 'game_finished':
          AudioFX.playWin();
          Vfx.celebrate();
          break;
        default:
          break;
      }
    }

    // 轮到你提示音
    if (
      game.status === 'playing' &&
      game.phase === 'playing' &&
      game.activePlayerId === state.clientId &&
      state.lastActivePlayerId !== state.clientId
    ) {
      AudioFX.playYourTurn();
    }
    state.lastActivePlayerId = game.activePlayerId;
  }

  // ==================== 视图切换 ====================
  function renderViewVisibility() {
    const lobby = $('lobbyView');
    const waiting = $('waitingView');
    const game = $('gameView');

    if (!state.room) {
      lobby.classList.remove('hidden');
      waiting.classList.add('hidden');
      game.classList.add('hidden');
      $('victoryModal').classList.add('hidden');
    } else if (state.room.status === 'waiting') {
      lobby.classList.add('hidden');
      waiting.classList.remove('hidden');
      game.classList.add('hidden');
      $('victoryModal').classList.add('hidden');
    } else {
      lobby.classList.add('hidden');
      waiting.classList.add('hidden');
      game.classList.remove('hidden');
    }
  }

  // ==================== 大厅渲染 ====================
  function renderLobbyRooms() {
    const box = $('roomListBox');
    if (!state.rooms.length) {
      box.innerHTML = '<div class="empty-hint">暂无公开房间。创建房间后可把邀请链接发给好友，或直接点「一键人机开练」。</div>';
      return;
    }
    box.innerHTML = state.rooms.map((r) => {
      const statusText = r.status === 'waiting' ? '等待入座' : r.status === 'playing' ? '对局中' : '已结束';
      const canJoin = r.status === 'waiting' && r.playerCount < r.maxPlayers;
      const expTag = (r.expansions && r.expansions.length)
        ? ` · ${r.expansions.map((e) => UI.EXPANSION_META[e]?.icon + UI.EXPANSION_META[e]?.name).join(' ')}`
        : ' · 纯基础版';
      return `
        <div class="room-item">
          <div>
            <div class="room-item-title">🌲 房间 ${UI.esc(r.code)} · ${UI.esc(r.hostName)}</div>
            <div class="room-item-meta">${statusText} · ${r.playerCount}/${r.maxPlayers} 人${UI.esc(expTag)}</div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-join-code="${UI.esc(r.code)}" ${canJoin ? '' : 'disabled'}>
            ${canJoin ? '加入' : statusText}
          </button>
        </div>
      `;
    }).join('');

    box.querySelectorAll('[data-join-code]').forEach((btn) => {
      btn.onclick = () => {
        const name = getActivePlayerName();
        send({ type: 'JOIN_ROOM', name, code: btn.dataset.joinCode });
      };
    });
  }

  function calcRemovalPreview(n, exps) {
    const baseRem = { 2: 30, 3: 20, 4: 10, 5: 0 }[n] ?? 0;
    if (!exps || exps.length === 0) return { total: 158, remove: baseRem };
    let total = 158;
    let extra = 0;
    for (const e of exps) {
      if (e === 'alpine' || e === 'woodland_edge') {
        total += 36;
        extra += ({ 2: 25, 3: 20, 4: 15, 5: 10 }[n] ?? 10);
      } else if (e === 'exploration') {
        total += 15;
        extra += ({ 2: 10, 3: 8, 4: 5, 5: 0 }[n] ?? 0);
      }
    }
    return { total, remove: baseRem + extra };
  }

  // ==================== 等待室渲染 ====================
  function renderWaitingRoom() {
    const r = state.room;
    if (!r) return;
    const isHost = r.hostId === state.clientId;
    const count = r.players.length;
    const exps = r.expansions || [];
    const preview = calcRemovalPreview(Math.max(2, count), exps);

    $('waitingRoomCode').textContent = r.code;
    $('waitingPlayerCount').textContent = String(count);
    $('waitingSetupInfo').textContent = count >= 2
      ? `当前 ${count} 人局配置：主牌库 ${preview.total} 张，开局移除 ${preview.remove} 张底牌，每人发 6 张起手牌（无树可免费重抽一次）。`
      : '2～5 人原版规则：支持自由勾选 0～3 个官方扩展包，请等待好友或添加森林 AI 补位。';

    const expBadge = $('waitingExpBadge');
    if (expBadge) {
      expBadge.textContent = exps.length
        ? `已启用 ${exps.length} 个扩展（共 ${preview.total} 张主牌${exps.includes('exploration') ? ' + 5 特殊洞穴' : ''}）`
        : '纯原版基础（158 张主牌）';
    }
    const expGrid = $('waitingExpGrid');
    if (expGrid) {
      expGrid.querySelectorAll('.exp-option').forEach((label) => {
        const expId = label.dataset.exp;
        const cb = label.querySelector('input[type="checkbox"]');
        const checked = exps.includes(expId);
        cb.checked = checked;
        cb.disabled = !isHost;
        label.classList.toggle('is-checked', checked);
        label.classList.toggle('is-readonly', !isHost);
      });
    }

    const seatsHTML = [];
    for (let i = 0; i < r.maxPlayers; i++) {
      const p = r.players[i];
      if (!p) {
        seatsHTML.push(`<div class="seat-card empty">空位 #${i + 1}</div>`);
      } else {
        const isMe = p.id === state.clientId;
        const badges = [];
        if (p.id === r.hostId) badges.push('👑 房主');
        if (p.isBot) badges.push('🤖 AI');
        if (isMe) badges.push('你');
        if (!p.isBot && !p.online) badges.push('离线');
        const opyAttr = !p.isBot && p.opyUsername
          ? ` data-opy-username="${UI.esc(p.opyUsername)}" data-opy-name="${UI.esc(p.name)}" title="点击查看 ${UI.esc(p.name)} 的各游戏胜率"`
          : '';
        seatsHTML.push(`
          <div class="seat-card${opyAttr ? ' opy-ps-clickable' : ''}"${opyAttr}>
            <div class="seat-avatar" style="background:${p.avatarColor}">${UI.esc(p.name.slice(0, 1))}</div>
            <div style="min-width:0;flex:1">
              <div class="seat-name">${UI.esc(p.name)}${opyAttr ? ' <span class="opy-stat-hint">📊</span>' : ''}</div>
              <div class="seat-tags">${badges.join(' · ') || '已就座'}</div>
            </div>
            ${isHost && !isMe ? `<button type="button" class="seat-remove" data-opy-ignore="1" data-remove="${UI.esc(p.id)}" title="移出">✕</button>` : ''}
          </div>
        `);
      }
    }
    $('waitingSeats').innerHTML = seatsHTML.join('');
    $('waitingSeats').querySelectorAll('[data-remove]').forEach((b) => {
      b.onclick = () => send({ type: 'REMOVE_PLAYER', targetId: b.dataset.remove });
    });

    $('waitingHostBar').classList.toggle('hidden', !isHost);
    $('waitingGuestHint').classList.toggle('hidden', isHost);
    $('addBotBtn').disabled = count >= r.maxPlayers;
    $('startGameBtn').disabled = count < 2;

    renderChatList($('waitingChatList'), r.chat);
  }

  function renderChatList(container, chat) {
    if (!container) return;
    container.innerHTML = (chat || []).map((c) => {
      const isSys = c.sender === '系统';
      return `<div class="chat-msg${isSys ? ' sys' : ''}"><strong>${UI.esc(c.sender)}</strong>${UI.esc(c.text)}</div>`;
    }).join('');
    container.scrollTop = container.scrollHeight;
  }

  // ==================== 正式对局渲染 ====================
  function renderGame() {
    const g = state.game;
    const r = state.room;
    if (!g || !r) return;

    const me = g.me;
    const isMyTurn = g.status === 'playing' && g.phase === 'playing' && g.activePlayerId === state.clientId;
    const activePlayer = g.players[g.currentPlayerIndex];
    const pending = g.turnState?.pending;

    // 顶栏
    $('gameRoomCode').textContent = r.code;
    const activeExpBox = $('activeExpPills');
    if (activeExpBox) {
      const gExps = g.expansions || [];
      if (gExps.length > 0) {
        activeExpBox.classList.remove('hidden');
        activeExpBox.innerHTML = gExps
          .map((id) => {
            const m = UI.EXPANSION_META[id];
            return m ? `<span class="active-exp-pill" title="${m.name}扩展已启用">${m.icon}</span>` : '';
          })
          .join('');
      } else {
        activeExpBox.classList.add('hidden');
        activeExpBox.innerHTML = '';
      }
    }
    $('winterCountText').textContent = `${g.winterCount}/3`;
    $('winterTracker').classList.toggle('danger', g.winterCount >= 2);
    $('roundBadge').textContent = `第 ${g.round} 轮`;

    const turnBar = $('turnStatusBar');
    turnBar.classList.toggle('my-turn', isMyTurn);
    $('extraTurnTag').classList.toggle('hidden', !(g.extraTurns > 0));

    if (g.status === 'finished') {
      $('turnStatusText').textContent = '❄️ 寒冬已至 · 对局结束';
    } else if (g.phase === 'mulligan') {
      $('turnStatusText').textContent = '🔄 起手无树重抽确认中...';
    } else if (isMyTurn) {
      if (pending?.type === 'free_play') {
        const spName = pending.species ? g.catalog?.dwellers?.[pending.species]?.name : null;
        const tagName = spName || g.catalog?.tags?.[pending.tag]?.name || '生物';
        $('turnStatusText').textContent = `🌟 免费打出${tagName}`;
      } else if (pending?.type === 'raccoon_cave') {
        $('turnStatusText').textContent = '🦝 浣熊：选择藏入洞穴的手牌';
      } else if (pending?.type === 'clearing_to_cave') {
        $('turnStatusText').textContent = `🦅 ${pending.sourceName}：从空地选牌入洞穴`;
      } else if (pending?.type === 'take_clearing') {
        $('turnStatusText').textContent = `🐈 ${pending.sourceName}：从空地拾取 1 张牌`;
      } else if (pending?.type === 'magpie_pick') {
        $('turnStatusText').textContent = '🐦 欧亚喜鹊：从空地选牌入手/入洞';
      } else if (pending?.type === 'water_vole') {
        $('turnStatusText').textContent = '🦫 水䶄：选牌免费种小树苗';
      } else if (pending?.type === 'mole_play') {
        $('turnStatusText').textContent = '🦔 鼹鼠连打中';
      } else if (g.turnState.mode === 'draw') {
        $('turnStatusText').textContent = `轮到你 · 还需抽 ${g.turnState.drawsLeft} 张牌`;
      } else {
        $('turnStatusText').textContent = '轮到你行动（抽 2 张牌 / 打出 1 张牌）';
      }
    } else {
      $('turnStatusText').textContent = `等待 ${activePlayer?.name || ''} 行动...`;
    }

    // 牌库 & 林间空地 & 洞穴
    const canDraw = isMyTurn && !pending && !state.draft && me && me.hand.length < 10 && g.turnState.mode !== 'play';
    $('deckCountText').textContent = String(g.deckCount);
    const deckBtn = $('deckDrawBtn');
    deckBtn.classList.toggle('can-draw', canDraw && g.deckCount > 0);
    deckBtn.disabled = !(canDraw && g.deckCount > 0);
    $('deckDrawHint').classList.toggle('hidden', !(canDraw && g.deckCount > 0));

    const clLen = g.clearing.length;
    const meter = $('clearingMeter');
    meter.textContent = `${clLen} / 10`;
    meter.className = 'clearing-meter' + (clLen >= 8 ? ' crit' : clLen >= 6 ? ' warn' : '');
    $('clearingWarn').classList.toggle('hidden', clLen < 7);

    const clBox = $('clearingCards');
    const isClearingCavePick = isMyTurn && state.draft?.step === 'clearing_to_cave';
    const isTakeClearingPick = isMyTurn && pending?.type === 'take_clearing';
    const isMagpiePick = isMyTurn && state.draft?.step === 'magpie';

    if (clLen === 0) {
      clBox.innerHTML = '<div class="clearing-empty">林间空地暂无卡牌（种树或出牌支付费用后会落到这里）</div>';
    } else {
      clBox.innerHTML = g.clearing.map((c) => {
        let selected = false;
        let ribbonText = null;
        let extraClass = '';
        if (isClearingCavePick) {
          extraClass = 'is-clearing-pick';
          selected = state.draft.cardIds.includes(c.id);
          if (selected) ribbonText = '🕳 入洞';
        } else if (isTakeClearingPick) {
          extraClass = 'is-clearing-pick';
        } else if (isMagpiePick) {
          extraClass = 'is-clearing-pick';
          if (state.draft.handCardId === c.id) { selected = true; ribbonText = '✋ 入手牌'; }
          else if (state.draft.caveCardId === c.id) { selected = true; ribbonText = '🕳 进洞穴'; }
        }
        return UI.renderCardHTML(c, { compact: true, selected, ribbonText, extraClass });
      }).join('');
      clBox.querySelectorAll('.fs-card').forEach((el) => {
        el.onclick = () => {
          const card = g.clearing.find((x) => x.id === el.dataset.cardId);
          if (!card) return;
          AudioFX.playClick();
          if (isClearingCavePick) {
            const maxPick = pending?.max || 2;
            const idx = state.draft.cardIds.indexOf(card.id);
            if (idx >= 0) state.draft.cardIds.splice(idx, 1);
            else if (state.draft.cardIds.length < maxPick) state.draft.cardIds.push(card.id);
            else showToast(`最多只能选 ${maxPick} 张空地牌`);
            renderGame();
            return;
          }
          if (isTakeClearingPick) {
            send({ type: 'GAME_ACTION', action: { type: 'RESOLVE_TAKE_CLEARING', cardId: card.id } });
            return;
          }
          if (isMagpiePick) {
            // 循环点击：未选 -> 入手牌（若未设且手牌<10）-> 进洞穴（若未设）-> 取消
            if (state.draft.handCardId === card.id) {
              state.draft.handCardId = null;
              if (!state.draft.caveCardId) state.draft.caveCardId = card.id;
            } else if (state.draft.caveCardId === card.id) {
              state.draft.caveCardId = null;
            } else if (!state.draft.handCardId && (me?.hand?.length || 0) < 10) {
              state.draft.handCardId = card.id;
            } else if (!state.draft.caveCardId) {
              state.draft.caveCardId = card.id;
            } else {
              state.draft.caveCardId = card.id;
            }
            renderGame();
            return;
          }
          openCardSheet(card, { context: 'clearing', canTake: canDraw });
        };
      });
    }

    const myCaveMeta = g.catalog?.caves?.[me?.caveType || 'default'] || { name: '洞穴', art: 'cave', desc: '' };
    const isSpecialCave = me?.caveType && me.caveType !== 'default';
    $('myCaveCount').textContent = String(me?.caveCount ?? 0);
    if ($('myCaveLabel')) $('myCaveLabel').textContent = isSpecialCave ? myCaveMeta.name : '洞穴';
    if ($('myCaveArt')) $('myCaveArt').style.backgroundImage = `url('${UI.artUrl(myCaveMeta.art || 'cave')}')`;
    $('myCaveBtn').classList.toggle('is-special-cave', Boolean(isSpecialCave));
    $('myCaveBtn').title = `${myCaveMeta.name}：${myCaveMeta.desc || '每张 1 分'}`;

    // 玩家切换栏
    if (!state.viewedPlayerId || !g.players.some((p) => p.id === state.viewedPlayerId)) {
      state.viewedPlayerId = state.clientId;
    }
    // 如果自己正在选树槽位，强制切回自己的森林
    if (state.draft?.step === 'slot' || (isMyTurn && pending?.type === 'free_play')) {
      state.viewedPlayerId = state.clientId;
    }

    $('playersStrip').innerHTML = g.players.map((p, idx) => {
      const isViewed = p.id === state.viewedPlayerId;
      const isActive = idx === g.currentPlayerIndex && g.status === 'playing';
      const isMe = p.id === state.clientId;
      const statsPill = !p.isBot && p.opyUsername
        ? `<span class="ptab-stats-pill opy-ps-clickable" data-opy-username="${UI.esc(p.opyUsername)}" data-opy-name="${UI.esc(p.name)}" title="查看 ${UI.esc(p.name)} 各游戏胜率">📊</span>`
        : '';
      return `
        <button type="button" class="player-tab${isViewed ? ' is-viewed' : ''}${isActive ? ' is-active' : ''}" data-view-pid="${UI.esc(p.id)}">
          <div class="ptab-avatar" style="background:${p.avatarColor}">${UI.esc(p.name.slice(0, 1))}</div>
          <div class="ptab-info">
            <div class="ptab-name">${UI.esc(p.name)}${isMe ? ' (你)' : ''}${statsPill}</div>
            <div class="ptab-nums">
              <span>🌳 ${p.forest.length}</span>
              <span>🃏 ${p.handCount}</span>
              <span>🕳 ${p.caveCount}</span>
            </div>
          </div>
          <div class="ptab-score">${p.score}</div>
        </button>
      `;
    }).join('');
    $('playersStrip').querySelectorAll('[data-view-pid]').forEach((btn) => {
      btn.onclick = (e) => {
        if (e.target.closest('[data-opy-username]')) return;
        state.viewedPlayerId = btn.dataset.viewPid;
        AudioFX.playClick();
        renderGame();
      };
    });

    // 森林主画布
    const viewed = g.players.find((p) => p.id === state.viewedPlayerId) || me || g.players[0];
    const viewingMe = viewed.id === state.clientId;
    $('viewedOwnerDot').style.background = viewed.avatarColor;
    $('viewedOwnerName').textContent = viewingMe ? `${viewed.name} 的森林（你的领地）` : `${viewed.name} 的森林`;
    const treeCnt = viewed.scoreBreakdown?.treeCount ?? viewed.forest.length;
    const shrubCnt = viewed.scoreBreakdown?.shrubCount ?? 0;
    const viewedCave = g.catalog?.caves?.[viewed.caveType || 'default'];
    const caveNameTag = viewed.caveType && viewed.caveType !== 'default' && viewedCave ? `（${viewedCave.name}）` : '';
    $('viewedOwnerStats').textContent = `🌳 ${treeCnt} 棵树${shrubCnt > 0 ? ` · 🪴 ${shrubCnt} 灌木` : ''} · 🦋 ${viewed.scoreBreakdown.dwellerCount} 个生灵 · 🕳 ${viewed.caveCount} 洞穴${caveNameTag} · 当前预估 ${viewed.score} 分`;
    $('backToMyForestBtn').classList.toggle('hidden', viewingMe);

    renderActionPromptBar(g, isMyTurn);
    renderForestGrid(viewed, viewingMe);
    renderHandDock(g, isMyTurn);

    // 抽屉日志与聊天
    renderGameLogs(g.logs);
    renderChatList($('gameChatList'), r.chat);
    if (!state.drawerOpen && r.chat.length > state.lastChatCount) {
      $('chatUnreadDot').classList.remove('hidden');
    }
    state.lastChatCount = r.chat.length;

    // 终局弹窗
    if (g.status === 'finished' && !state.victoryDismissed) {
      renderVictoryModal(g, r);
    }
  }

  function renderActionPromptBar(g, isMyTurn) {
    const bar = $('actionPromptBar');
    const me = g.me;
    const pending = g.turnState?.pending;

    // 1) 开局无树重抽
    if (g.phase === 'mulligan' && me?.mulliganEligible && !me.mulliganDone) {
      bar.classList.remove('hidden');
      bar.innerHTML = `
        <span>🌱 你的 6 张起手手牌中没有树木卡！是否免费丢弃全部手牌并重抽 6 张新牌？（仅限一次）</span>
        <div class="prompt-btns">
          <button type="button" class="btn btn-gold btn-sm" id="mulliganRedrawBtn">🔄 重抽 6 张</button>
          <button type="button" class="btn btn-ghost btn-sm" id="mulliganKeepBtn">✋ 保留手牌</button>
        </div>
      `;
      $('mulliganRedrawBtn').onclick = () => send({ type: 'GAME_ACTION', action: { type: 'MULLIGAN', redraw: true } });
      $('mulliganKeepBtn').onclick = () => send({ type: 'GAME_ACTION', action: { type: 'MULLIGAN', redraw: false } });
      return;
    }

    // 2) 本地草稿引导（选槽位或选支付牌）
    if (state.draft) {
      bar.classList.remove('hidden');
      if (state.draft.step === 'slot') {
        const dirCN = { top: '树顶', bottom: '树底', left: '左侧', right: '右侧' }[state.draft.half];
        bar.innerHTML = `
          <span>🎯 请在下方森林中点击闪烁的【${dirCN}】槽位，放置「${UI.esc(state.draft.halfData.name)}」</span>
          <div class="prompt-btns">
            <button type="button" class="btn btn-ghost btn-sm" id="promptCancelDraft">取消</button>
          </div>
        `;
        $('promptCancelDraft').onclick = () => { state.draft = null; renderGame(); };
        return;
      }
      if (state.draft.step === 'pay') {
        const targetObj = (state.draft.playKind === 'tree' || state.draft.playKind === 'shrub') ? state.draft.card : state.draft.halfData;
        const cost = state.draft.asSapling ? 0 : targetObj.cost;
        const symName = UI.TREE_META[targetObj.treeSymbol]?.name || '';
        const hasBonus = !state.draft.asSapling && Boolean(targetObj.bonus);
        bar.innerHTML = `
          <span>💳 请在手牌中点选 <strong>${cost}</strong> 张牌弃入空地以打出「${UI.esc(targetObj.name)}」${hasBonus ? `（全部选用带「✨同色·${symName}」标记的牌可触发额外奖励！）` : ''}</span>
        `;
        return;
      }
      if (state.draft.step === 'raccoon') {
        const cnt = state.draft.cardIds.length;
        bar.innerHTML = `
          <span>🦝 浣熊效果：点选下方手牌藏入洞穴（并从牌库补抽等量新牌）。已选 ${cnt} 张</span>
          <div class="prompt-btns">
            <button type="button" class="btn btn-gold btn-sm" id="confirmRaccoonBtn">确认藏牌 (${cnt})</button>
            <button type="button" class="btn btn-ghost btn-sm" id="skipRaccoonBtn">不藏，跳过</button>
          </div>
        `;
        $('confirmRaccoonBtn').onclick = () => {
          send({ type: 'GAME_ACTION', action: { type: 'RESOLVE_RACCOON', cardIds: state.draft.cardIds } });
          state.draft = null;
        };
        $('skipRaccoonBtn').onclick = () => {
          send({ type: 'GAME_ACTION', action: { type: 'SKIP_PENDING' } });
          state.draft = null;
        };
        return;
      }
      if (state.draft.step === 'water_vole') {
        const cnt = state.draft.cardIds.length;
        bar.innerHTML = `
          <span>🦫 水䶄效果：点选下方任意张手牌，免费倒扣种为小树苗！已选 ${cnt} 张</span>
          <div class="prompt-btns">
            <button type="button" class="btn btn-gold btn-sm" id="confirmVoleBtn">确认种苗 (${cnt})</button>
            <button type="button" class="btn btn-ghost btn-sm" id="skipVoleBtn">跳过</button>
          </div>
        `;
        $('confirmVoleBtn').onclick = () => {
          send({ type: 'GAME_ACTION', action: { type: 'RESOLVE_WATER_VOLE', cardIds: state.draft.cardIds } });
          state.draft = null;
        };
        $('skipVoleBtn').onclick = () => {
          send({ type: 'GAME_ACTION', action: { type: 'SKIP_PENDING' } });
          state.draft = null;
        };
        return;
      }
      if (state.draft.step === 'clearing_to_cave') {
        const cnt = state.draft.cardIds.length;
        const max = pending?.max || 2;
        bar.innerHTML = `
          <span>🦅 ${UI.esc(pending?.sourceName || '胡兀鹫')}效果：点击上方林间空地中的 0~${max} 张牌收入洞穴！已选 ${cnt}/${max} 张</span>
          <div class="prompt-btns">
            <button type="button" class="btn btn-gold btn-sm" id="confirmClearCaveBtn">确认入洞 (${cnt})</button>
            <button type="button" class="btn btn-ghost btn-sm" id="skipClearCaveBtn">跳过</button>
          </div>
        `;
        $('confirmClearCaveBtn').onclick = () => {
          send({ type: 'GAME_ACTION', action: { type: 'RESOLVE_CLEARING_CAVE', cardIds: state.draft.cardIds } });
          state.draft = null;
        };
        $('skipClearCaveBtn').onclick = () => {
          send({ type: 'GAME_ACTION', action: { type: 'SKIP_PENDING' } });
          state.draft = null;
        };
        return;
      }
      if (state.draft.step === 'magpie') {
        const hasHand = Boolean(state.draft.handCardId);
        const hasCave = Boolean(state.draft.caveCardId);
        bar.innerHTML = `
          <span>🐦 欧亚喜鹊：点击上方空地卡牌分配「✋ 入手牌(${hasHand ? 1 : 0}/1)」和「🕳 进洞穴(${hasCave ? 1 : 0}/1)」（再点可切换）</span>
          <div class="prompt-btns">
            <button type="button" class="btn btn-gold btn-sm" id="confirmMagpieBtn">确认执行</button>
            <button type="button" class="btn btn-ghost btn-sm" id="skipMagpieBtn">跳过</button>
          </div>
        `;
        $('confirmMagpieBtn').onclick = () => {
          send({ type: 'GAME_ACTION', action: { type: 'RESOLVE_MAGPIE', handCardId: state.draft.handCardId, caveCardId: state.draft.caveCardId } });
          state.draft = null;
        };
        $('skipMagpieBtn').onclick = () => {
          send({ type: 'GAME_ACTION', action: { type: 'SKIP_PENDING' } });
          state.draft = null;
        };
        return;
      }
    }

    // 3) 服务端挂起步骤（免费打出 / 鼹鼠连打 / 拿空地牌）
    if (isMyTurn && pending) {
      bar.classList.remove('hidden');
      if (pending.type === 'take_clearing') {
        bar.innerHTML = `
          <span>🐈 「${UI.esc(pending.sourceName)}」效果：点击上方林间空地中的 1 张牌直接加入手牌！</span>
          <div class="prompt-btns">
            <button type="button" class="btn btn-ghost btn-sm" id="skipTakeClearingBtn">跳过</button>
          </div>
        `;
        $('skipTakeClearingBtn').onclick = () => send({ type: 'GAME_ACTION', action: { type: 'SKIP_PENDING' } });
        return;
      }
      if (pending.type === 'free_play') {
        const spName = pending.species ? g.catalog?.dwellers?.[pending.species]?.name : null;
        const tagName = spName || g.catalog?.tags?.[pending.tag]?.name || '指定生物';
        bar.innerHTML = `
          <span>🌟 「${UI.esc(pending.sourceName)}」触发：可从手牌免费打出${pending.multi ? '任意数量' : ' 1 张'}「${tagName}」（不触发效果与奖励）！点击高亮手牌即可打出</span>
          <div class="prompt-btns">
            <button type="button" class="btn btn-ghost btn-sm" id="skipPendingBtn">${pending.multi ? '结束放置' : '跳过免费打出'}</button>
          </div>
        `;
        $('skipPendingBtn').onclick = () => send({ type: 'GAME_ACTION', action: { type: 'SKIP_PENDING' } });
        return;
      }
      if (pending.type === 'mole_play') {
        bar.innerHTML = `
          <span>🦔 鼹鼠爆发连打中：你可以继续正常支付费用打出任意张手牌，或结束连打！</span>
          <div class="prompt-btns">
            <button type="button" class="btn btn-gold btn-sm" id="skipMoleBtn">结束连打</button>
          </div>
        `;
        $('skipMoleBtn').onclick = () => send({ type: 'GAME_ACTION', action: { type: 'SKIP_PENDING' } });
        return;
      }
    }

    // 4) 抽第 2 张牌提示
    if (isMyTurn && g.turnState.mode === 'draw') {
      bar.classList.remove('hidden');
      bar.innerHTML = `<span>🃏 抽牌行动进行中：还可再抽 <strong>${g.turnState.drawsLeft}</strong> 张牌（请点击左上角「牌库」或「林间空地」中的任意卡牌）</span>`;
      return;
    }

    bar.classList.add('hidden');
  }

  function renderForestGrid(viewedPlayer, viewingMe) {
    const grid = $('forestGrid');
    if (!viewedPlayer.forest.length) {
      grid.innerHTML = viewingMe
        ? '<div class="forest-empty">🌱 你的森林还是一片空地！点击下方手牌种下第一棵树木（或将任意卡 0 费倒扣种作小树苗），再把动植物塞在树木四周吧。</div>'
        : `<div class="forest-empty">${UI.esc(viewedPlayer.name)} 尚未种下树木。</div>`;
      return;
    }

    const isSlotPicking = viewingMe && state.draft?.step === 'slot';
    const targetDir = isSlotPicking ? state.draft.half : null;
    const species = isSlotPicking ? state.draft.halfData.species : null;

    grid.innerHTML = viewedPlayer.forest.map((tree) => {
      const ok = isSlotPicking && canAttachClient(tree, targetDir, species);
      return UI.renderTreeClusterHTML(tree, {
        targetSlotDir: ok ? targetDir : null,
        selectableTree: ok,
        selectedTreeUid: state.draft?.treeUid || null
      });
    }).join('');

    // 绑定目标槽位点击
    if (isSlotPicking) {
      grid.querySelectorAll('.is-drop-target').forEach((btn) => {
        btn.onclick = () => {
          const treeUid = btn.dataset.treeUid;
          AudioFX.playClick();
          selectTreeSlotForDraft(treeUid);
        };
      });
    } else {
      // 点击查看已放置的树或生物详情
      grid.querySelectorAll('[data-inspect-tree]').forEach((btn) => {
        btn.onclick = () => {
          const sp = btn.dataset.inspectTree;
          if (sp === 'sapling') {
            showInfoModal('🌱 小树苗', '<p>由任意手牌 0 费倒扣种下。本身 0 分且无树种属性，但提供上下左右 4 个栖息槽位，并计入森林树木总数（如枫树、苔藓、大斑啄木鸟、马鹿）。</p>');
            return;
          }
          const meta = state.catalog?.trees?.[sp];
          if (meta) openSpeciesInfoModal(sp, meta, true);
        };
      });
      grid.querySelectorAll('[data-inspect-shrub]').forEach((btn) => {
        btn.onclick = () => {
          const sp = btn.dataset.inspectShrub;
          const meta = state.catalog?.shrubs?.[sp];
          if (meta) openSpeciesInfoModal(sp, meta, false, true);
        };
      });
      grid.querySelectorAll('[data-inspect-species]').forEach((btn) => {
        btn.onclick = () => {
          const sp = btn.dataset.inspectSpecies;
          const sym = btn.dataset.inspectSym;
          const meta = state.catalog?.dwellers?.[sp];
          if (meta) openSpeciesInfoModal(sp, { ...meta, treeSymbol: sym }, false);
        };
      });
    }
  }

  function selectTreeSlotForDraft(treeUid) {
    if (!state.draft) return;
    state.draft.treeUid = treeUid;
    if (state.draft.isFree) {
      send({
        type: 'GAME_ACTION',
        action: {
          type: 'RESOLVE_FREE_PLAY',
          cardId: state.draft.card.id,
          half: state.draft.half,
          treeUid
        }
      });
      state.draft = null;
      return;
    }

    const cost = state.draft.halfData.cost;
    if (cost === 0) {
      submitDraftPlay();
    } else {
      state.draft.step = 'pay';
      state.draft.paymentIds = [];
      renderGame();
    }
  }

  function submitDraftPlay() {
    if (!state.draft) return;
    const d = state.draft;
    send({
      type: 'GAME_ACTION',
      action: {
        type: 'PLAY_CARD',
        playKind: d.playKind,
        asSapling: Boolean(d.asSapling),
        cardId: d.card.id,
        half: d.half || undefined,
        treeUid: d.treeUid || undefined,
        paymentIds: d.paymentIds || []
      }
    });
    state.draft = null;
  }

  // ==================== 手牌坞渲染 ====================
  function sortHandCards(cards) {
    const arr = [...cards];
    if (state.handSort === 'kind') {
      const order = { tree: 0, shrub: 1, split_tb: 2, split_lr: 3 };
      arr.sort((a, b) => ((order[a.kind] ?? 9) - (order[b.kind] ?? 9)) || a.seq - b.seq);
    } else if (state.handSort === 'color') {
      const getSym = (c) => (c.kind === 'tree' || c.kind === 'shrub') ? c.treeSymbol : (c.top?.treeSymbol || c.left?.treeSymbol || '');
      arr.sort((a, b) => getSym(a).localeCompare(getSym(b)) || a.seq - b.seq);
    } else if (state.handSort === 'cost') {
      const getCost = (c) => (c.kind === 'tree' || c.kind === 'shrub') ? c.cost : Math.min(c.top?.cost ?? c.left?.cost ?? 0, c.bottom?.cost ?? c.right?.cost ?? 0);
      arr.sort((a, b) => getCost(a) - getCost(b) || a.seq - b.seq);
    }
    return arr;
  }

  function renderHandDock(g, isMyTurn) {
    const me = g.me;
    if (!me || !me.hand) return;

    const pill = $('handCountPill');
    pill.textContent = `${me.hand.length} / 10`;
    pill.classList.toggle('full', me.hand.length >= 10);

    const pending = g.turnState?.pending;
    const isPayMode = state.draft?.step === 'pay';
    const isRaccoonMode = state.draft?.step === 'raccoon';
    const isWaterVoleMode = state.draft?.step === 'water_vole';
    const isHandMultiPick = isRaccoonMode || isWaterVoleMode;
    const isFreePlayMode = isMyTurn && pending?.type === 'free_play' && !state.draft;
    const freePlayCardIds = isFreePlayMode ? new Set((pending.options || []).map((o) => o.cardId)) : null;

    // 付款控制条
    const payGroup = $('paymentActionGroup');
    const sortCtrl = $('sortControls');
    if (isPayMode) {
      payGroup.classList.remove('hidden');
      sortCtrl.classList.add('hidden');
      const targetObj = (state.draft.playKind === 'tree' || state.draft.playKind === 'shrub') ? state.draft.card : state.draft.halfData;
      const need = targetObj.cost;
      const picked = state.draft.paymentIds.length;
      const allMatch =
        targetObj.bonus &&
        need > 0 &&
        picked === need &&
        state.draft.paymentIds.every((id) => UI.cardHasTreeSymbol(me.hand.find((c) => c.id === id), targetObj.treeSymbol));

      const symName = targetObj.treeSymbol ? (state.catalog?.trees?.[targetObj.treeSymbol]?.name || '') : '';
      const bonusHint = targetObj.bonus && need > 0 && symName
        ? `（全选「${symName}」色可激活奖励）`
        : '';
      $('paymentStatusText').textContent = allMatch
        ? `已选 ${picked}/${need} · ✨ 同色奖励已激活！`
        : `已选 ${picked}/${need} 张支付牌${bonusHint}`;
      $('paymentStatusText').classList.toggle('is-bonus-ready', Boolean(allMatch));
      $('confirmPlayBtn').disabled = picked !== need;
      $('handHintInline').textContent = `点选手牌作为费用支付`;
    } else {
      payGroup.classList.add('hidden');
      sortCtrl.classList.remove('hidden');
      $('handHintInline').textContent = isRaccoonMode
        ? '点击手牌加入/移出洞穴藏牌清单'
        : isWaterVoleMode
          ? '点击手牌选择要免费倒扣种成小树苗的卡牌'
          : isFreePlayMode
            ? '点击金色高亮手牌免费打出'
            : isMyTurn
              ? '点击卡牌查看详情或打出'
              : '可随时点击手牌预览策略';
    }

    const sorted = sortHandCards(me.hand);
    const box = $('handCards');
    const targetObj = isPayMode ? ((state.draft.playKind === 'tree' || state.draft.playKind === 'shrub') ? state.draft.card : state.draft.halfData) : null;

    box.innerHTML = sorted.map((card) => {
      let selected = false;
      let matchBonus = false;
      let disabled = false;

      if (isPayMode) {
        if (card.id === state.draft.card.id) {
          disabled = true;
        } else {
          selected = state.draft.paymentIds.includes(card.id);
          if (targetObj?.bonus && UI.cardHasTreeSymbol(card, targetObj.treeSymbol)) {
            matchBonus = true;
          }
        }
      } else if (isHandMultiPick) {
        selected = state.draft.cardIds.includes(card.id);
      } else if (isFreePlayMode) {
        if (freePlayCardIds.has(card.id)) matchBonus = true;
        else disabled = true;
      } else if (state.draft?.card?.id === card.id) {
        selected = true;
      }

      return UI.renderCardHTML(card, { selected, matchBonus, disabled });
    }).join('');

    box.querySelectorAll('.fs-card').forEach((el) => {
      el.onclick = () => {
        const card = me.hand.find((c) => c.id === el.dataset.cardId);
        if (!card) return;

        // 付款选牌模式
        if (isPayMode) {
          if (card.id === state.draft.card.id) return;
          const need = targetObj.cost;
          const idx = state.draft.paymentIds.indexOf(card.id);
          if (idx >= 0) {
            state.draft.paymentIds.splice(idx, 1);
          } else if (state.draft.paymentIds.length < need) {
            state.draft.paymentIds.push(card.id);
          } else {
            showToast(`只需选择 ${need} 张支付牌，可先取消已选牌`);
            return;
          }
          AudioFX.playClick();
          renderGame();
          return;
        }

        // 浣熊藏牌 / 水䶄种苗多选模式
        if (isHandMultiPick) {
          const idx = state.draft.cardIds.indexOf(card.id);
          if (idx >= 0) state.draft.cardIds.splice(idx, 1);
          else state.draft.cardIds.push(card.id);
          AudioFX.playClick();
          renderGame();
          return;
        }

        // 免费打出模式
        if (isFreePlayMode) {
          if (!freePlayCardIds.has(card.id)) return;
          AudioFX.playClick();
          openCardSheet(card, { context: 'free_play', pending });
          return;
        }

        // 正常查看 / 出牌
        AudioFX.playClick();
        const canPlayNow =
          isMyTurn &&
          (!pending || pending.type === 'mole_play') &&
          g.turnState.mode !== 'draw';
        openCardSheet(card, { context: 'hand', canPlay: canPlayNow });
      };
    });
  }

  // ==================== 卡牌操作与详情面板 ====================
  function openCardSheet(card, opts = {}) {
    const modal = $('cardSheetModal');
    const body = $('cardSheetBody');
    const me = state.game?.me;
    const handCount = me?.hand?.length || 0;

    $('cardSheetTitle').textContent = card.kind === 'tree'
      ? `🌳 ${card.name}（树木卡）`
      : card.kind === 'shrub'
        ? `🪴 ${card.name}（林缘灌木）`
        : card.kind === 'split_tb'
          ? `🃏 上下双面卡：${card.top.name} / ${card.bottom.name}`
          : `🃏 左右双面卡：${card.left.name} / ${card.right.name}`;

    // 1) 树木卡或灌木卡
    if (card.kind === 'tree' || card.kind === 'shrub') {
      const isShrub = card.kind === 'shrub';
      const canAfford = handCount - 1 >= card.cost;
      const matchingCnt = me?.hand
        ? me.hand.filter((c) => c.id !== card.id && UI.cardHasTreeSymbol(c, card.treeSymbol)).length
        : 0;
      const symName = UI.TREE_META[card.treeSymbol]?.name || '';

      body.innerHTML = `
        <div class="sheet-options-grid">
          <div class="sheet-option-card">
            <div class="sheet-opt-art" style="background-image:url('${UI.artUrl(card.species)}')">
              <span class="cost-pill">${card.cost} 费</span>
              ${UI.leafBadgeHTML(card.treeSymbol)}
            </div>
            <div class="sheet-opt-body">
              <div class="sheet-opt-title"><span>${UI.esc(card.name)} ${UI.expansionBadgeHTML(card.expansion)}</span><span style="font-size:12px;color:#b7ccb8">${UI.esc(card.en)}</span></div>
              <div class="sheet-detail-line">⭐ 计分：${UI.esc(card.scoreText)}</div>
              ${card.effectText ? `<div class="sheet-detail-line effect">⚡ ${UI.esc(card.effectText)}</div>` : ''}
              ${card.bonusText ? `<div class="sheet-detail-line bonus">🌟 ${UI.esc(card.bonusText)}</div>` : ''}
              ${opts.context === 'hand' && card.bonus && card.cost > 0
                ? `<div class="sheet-bonus-tip">${matchingCnt >= card.cost ? `✨ 手牌中有 ${matchingCnt} 张「${symName}」叶色牌，可激活同色奖励！` : `手牌中目前仅 ${matchingCnt}/${card.cost} 张「${symName}」叶色牌`}</div>`
                : ''}
              <div class="sheet-opt-actions">
                ${opts.context === 'hand' && opts.canPlay
                  ? `<button type="button" class="btn btn-gold" id="sheetPlayTreeBtn" ${canAfford ? '' : 'disabled'}>${canAfford ? `${isShrub ? '🪴 种植灌木' : '🌳 种植'}${card.name}（付 ${card.cost} 张牌）` : `手牌不足（需弃 ${card.cost} 张）`}</button>`
                  : ''}
                ${opts.context === 'clearing' && opts.canTake
                  ? `<button type="button" class="btn btn-gold" id="sheetTakeClearingBtn">✋ 从空地拾取此牌</button>`
                  : ''}
              </div>
            </div>
          </div>
        </div>
        ${opts.context === 'hand' && opts.canPlay ? renderSaplingFooterHTML() : ''}
      `;

      const playBtn = $('sheetPlayTreeBtn');
      if (playBtn) {
        playBtn.onclick = () => {
          closeCardSheet();
          if (card.cost === 0) {
            state.draft = { step: 'pay', playKind: card.kind, asSapling: false, card, paymentIds: [] };
            submitDraftPlay();
          } else {
            state.draft = { step: 'pay', playKind: card.kind, asSapling: false, card, paymentIds: [] };
            renderGame();
          }
        };
      }
      bindSheetCommonButtons(card, opts);
      modal.classList.remove('hidden');
      return;
    }

    // 2) 双面卡（上下 / 左右）
    const halves = card.kind === 'split_tb'
      ? [{ key: 'top', label: '树顶', data: card.top }, { key: 'bottom', label: '树底', data: card.bottom }]
      : [{ key: 'left', label: '左侧', data: card.left }, { key: 'right', label: '右侧', data: card.right }];

    body.innerHTML = `
      <div class="sheet-options-grid">
        ${halves.map(({ key, label, data }) => {
          const validTrees = me?.forest ? me.forest.filter((t) => canAttachClient(t, key, data.species)) : [];
          const isFree = opts.context === 'free_play';
          const matchesFreeTag =
            !isFree ||
            ((!opts.pending?.tag || data.tags.includes(opts.pending.tag)) &&
              (!opts.pending?.species || data.species === opts.pending.species));
          const cost = isFree ? 0 : data.cost;
          const canAfford = handCount - 1 >= cost;
          const canDo = (opts.canPlay || isFree) && matchesFreeTag && validTrees.length > 0 && canAfford;

          const matchingCnt = me?.hand
            ? me.hand.filter((c) => c.id !== card.id && UI.cardHasTreeSymbol(c, data.treeSymbol)).length
            : 0;
          const symName = UI.TREE_META[data.treeSymbol]?.name || '';

          let btnLabel = isFree
            ? `✨ 免费放置到${label}（${data.name}）`
            : `🐾 打出「${data.name}」到${label}（付 ${cost} 张）`;
          if (!matchesFreeTag) btnLabel = '不符合免费打出物种要求';
          else if (validTrees.length === 0) btnLabel = `森林暂无可用的【${label}】空槽位`;
          else if (!canAfford) btnLabel = `手牌不足（需弃 ${cost} 张）`;

          return `
            <div class="sheet-option-card">
              <div class="sheet-opt-art" style="background-image:url('${UI.artUrl(data.species)}')">
                <span class="cost-pill">${isFree ? '免费' : `${data.cost} 费`}</span>
                ${UI.leafBadgeHTML(data.treeSymbol)}
              </div>
              <div class="sheet-opt-body">
                <div class="sheet-opt-title">
                  <span>${UI.esc(data.name)}</span>
                  <span style="font-size:12px;color:#bef264">${label}</span>
                </div>
                <div>${UI.tagsHTML(data.tags)}</div>
                <div class="sheet-detail-line">⭐ 计分：${UI.esc(data.scoreText)}</div>
                ${data.effectText ? `<div class="sheet-detail-line effect">⚡ ${UI.esc(data.effectText)}</div>` : ''}
                ${data.bonusText ? `<div class="sheet-detail-line bonus">🌟 ${UI.esc(data.bonusText)}</div>` : ''}
                ${!isFree && opts.context === 'hand' && data.bonus && data.cost > 0
                  ? `<div class="sheet-bonus-tip">${matchingCnt >= data.cost ? `✨ 手牌中有 ${matchingCnt} 张「${symName}」叶色牌，可激活同色奖励！` : `手牌中目前仅 ${matchingCnt}/${data.cost} 张「${symName}」叶色牌`}</div>`
                  : ''}
                <div class="sheet-opt-actions">
                  ${(opts.context === 'hand' && opts.canPlay) || isFree
                    ? `<button type="button" class="btn btn-gold" data-play-half="${key}" ${canDo ? '' : 'disabled'}>${UI.esc(btnLabel)}</button>`
                    : ''}
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      ${opts.context === 'clearing' && opts.canTake
        ? `<div class="sheet-sapling-row"><span>消耗 1 次抽牌机会，将此双面牌收入手牌</span><button type="button" class="btn btn-gold" id="sheetTakeClearingBtn">✋ 从空地拾取此牌</button></div>`
        : ''}
      ${opts.context === 'hand' && opts.canPlay ? renderSaplingFooterHTML() : ''}
    `;

    body.querySelectorAll('[data-play-half]').forEach((btn) => {
      btn.onclick = () => {
        const half = btn.dataset.playHalf;
        const halfData = card[half];
        const isFree = opts.context === 'free_play';
        const validTrees = me.forest.filter((t) => canAttachClient(t, half, halfData.species));
        closeCardSheet();

        state.viewedPlayerId = state.clientId;
        state.draft = {
          step: 'slot',
          playKind: 'dweller',
          asSapling: false,
          card,
          half,
          halfData,
          treeUid: null,
          paymentIds: [],
          isFree
        };

        // 如果只有 1 棵合法树木，直接自动选中该树，省一步点击！
        if (validTrees.length === 1) {
          selectTreeSlotForDraft(validTrees[0].uid);
        } else {
          renderGame();
        }
      };
    });

    bindSheetCommonButtons(card, opts);
    modal.classList.remove('hidden');
  }

  function renderSaplingFooterHTML() {
    return `
      <div class="sheet-sapling-row">
        <span style="font-size:12.5px;color:#b7ccb8">🌱 缺树位？任意手牌均可 0 费倒扣种成「小树苗」（提供 4 个槽位）</span>
        <button type="button" class="btn btn-emerald-ghost btn-sm" id="sheetSaplingBtn">🌱 倒扣种作树苗（0费）</button>
      </div>
    `;
  }

  function bindSheetCommonButtons(card, opts) {
    const takeBtn = $('sheetTakeClearingBtn');
    if (takeBtn) {
      takeBtn.onclick = () => {
        closeCardSheet();
        send({ type: 'GAME_ACTION', action: { type: 'DRAW_CARD', source: 'clearing', cardId: card.id } });
      };
    }
    const saplingBtn = $('sheetSaplingBtn');
    if (saplingBtn) {
      saplingBtn.onclick = () => {
        closeCardSheet();
        state.draft = { step: 'pay', playKind: 'tree', asSapling: true, card, paymentIds: [] };
        submitDraftPlay();
      };
    }
  }

  function closeCardSheet() {
    $('cardSheetModal').classList.add('hidden');
  }

  // ==================== 详情 / 计分 / 洞穴 / 图鉴 / 终局弹窗 ====================
  function showInfoModal(title, html) {
    $('infoModalTitle').textContent = title;
    $('infoModalBody').innerHTML = html;
    $('infoModal').classList.remove('hidden');
  }

  function openSpeciesInfoModal(species, meta, isTree, isShrub = false) {
    const html = `
      <div class="ency-card" style="background:rgba(255,255,255,0.06)">
        <img src="${UI.artUrl(species)}" alt="${UI.esc(meta.name)}" style="width:96px;height:96px" />
        <div class="ency-info" style="font-size:13.5px;display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <strong style="font-size:17px">${UI.esc(meta.name)}</strong>
            <span>${UI.esc(meta.en || '')}</span>
            ${UI.expansionBadgeHTML(meta.expansion)}
            ${meta.treeSymbol ? UI.leafBadgeHTML(meta.treeSymbol) : ''}
          </div>
          <div>${isShrub ? '🪴 林缘灌木卡' : isTree ? '🌳 树木卡' : UI.tagsHTML(meta.tags)} · 费用 ${meta.cost}</div>
          <div style="color:#fef9c3">⭐ 计分：${UI.esc(meta.scoreText)}</div>
          ${meta.effectText ? `<div style="color:#a7f3d0">⚡ ${UI.esc(meta.effectText)}</div>` : ''}
          ${meta.bonusText ? `<div style="color:#fde68a">🌟 ${UI.esc(meta.bonusText)}</div>` : ''}
        </div>
      </div>
    `;
    showInfoModal(`${meta.name} · 物种详情`, html);
  }

  function openScoreBreakdownModal() {
    const g = state.game;
    if (!g) return;
    const html = g.players.map((p) => {
      const bd = p.scoreBreakdown;
      return `
        <div class="rank-card" style="margin-bottom:10px">
          <div class="rank-top">
            <div style="display:flex;align-items:center;gap:8px"${!p.isBot && p.opyUsername ? ` class="opy-ps-clickable" data-opy-username="${UI.esc(p.opyUsername)}" data-opy-name="${UI.esc(p.name)}" title="点击查看各游戏胜率"` : ''}>
              <span class="seat-avatar" style="width:28px;height:28px;font-size:12px;background:${p.avatarColor}">${UI.esc(p.name.slice(0, 1))}</span>
              <strong>${UI.esc(p.name)}${!p.isBot && p.opyUsername ? ' <span class="opy-stat-hint">📊</span>' : ''}</strong>
            </div>
            <span class="rank-score-big">${bd.total} 分</span>
          </div>
          <div class="rank-cats">
            <span>🌳 树木 ${bd.trees}</span>
            <span>🦅 树顶 ${bd.canopy}</span>
            <span>🍄 树底 ${bd.ground}</span>
            <span>🦌 树侧 ${bd.sides}</span>
            <span>🕳 洞穴 ${bd.cave}</span>
          </div>
          <div class="rank-items">
            ${bd.items.length
              ? bd.items.map((it) => `<span class="rank-item-chip">${UI.esc(it.name)} +${it.points}</span>`).join('')
              : '<span style="font-size:12px;color:#84a088">暂无得分项</span>'}
          </div>
        </div>
      `;
    }).join('');
    showInfoModal('📊 全场实时生态计分明细', html);
  }

  function openCaveModal() {
    const me = state.game?.me;
    if (!me) return;
    const cards = me.cave || [];
    const caveMeta = state.game?.catalog?.caves?.[me.caveType || 'default'] || { name: '森林洞穴', art: 'cave', desc: '每张洞穴牌终局稳得 1 分！' };
    const caveScore = me.scoreBreakdown?.cave ?? cards.length;
    const headerCard = `
      <div class="ency-card" style="background:rgba(255,255,255,0.06);margin-bottom:12px">
        <img src="${UI.artUrl(caveMeta.art || 'cave')}" alt="${UI.esc(caveMeta.name)}" style="width:82px;height:82px" />
        <div class="ency-info">
          <strong style="font-size:16px">${UI.esc(caveMeta.name)}</strong> ${UI.expansionBadgeHTML(caveMeta.expansion)}
          <div style="margin-top:4px;color:#fde68a">${UI.esc(caveMeta.desc)}</div>
          <div style="margin-top:4px;color:#bef264">当前已存 <strong>${cards.length}</strong> 张牌 · 预估洞穴得分 <strong>+${caveScore}</strong> 分</div>
        </div>
      </div>
    `;
    const bodyHtml = cards.length === 0
      ? '<p style="color:#b7ccb8">你的洞穴目前空空如也。使用「棕熊 / 浣熊 / 胡兀鹫 / 欧亚喜鹊 / 蜂群」等效果可将卡牌收入洞穴。</p>'
      : `<div class="hand-cards" style="flex-wrap:wrap">${cards.map((c) => UI.renderCardHTML(c, { compact: true })).join('')}</div>`;
    showInfoModal(`🕳 ${caveMeta.name}（+${caveScore} 分）`, headerCard + bodyHtml);
  }

  function renderVictoryModal(g, r) {
    const modal = $('victoryModal');
    const rankings = g.rankings || [];
    const winners = rankings.filter((x) => x.isWinner).map((x) => x.name).join(' & ');
    $('victoryHeadline').textContent = `🏆 恭喜 ${winners} 夺得森林桂冠！`;
    $('victorySubline').textContent = `共经历 ${g.round} 轮生态演化 · 最高得分 ${rankings[0]?.score ?? 0} 分`;

    $('victoryRankings').innerHTML = rankings.map((rk, i) => `
      <div class="rank-card${rk.isWinner ? ' winner' : ''}">
        <div class="rank-top">
          <div style="display:flex;align-items:center;gap:10px"${!rk.isBot && rk.opyUsername ? ` class="opy-ps-clickable" data-opy-username="${UI.esc(rk.opyUsername)}" data-opy-name="${UI.esc(rk.name)}" title="点击查看各游戏胜率"` : ''}>
            <strong style="font-size:18px;color:#fde68a">#${i + 1}</strong>
            <span class="seat-avatar" style="width:32px;height:32px;background:${rk.avatarColor}">${UI.esc(rk.name.slice(0, 1))}</span>
            <div>
              <strong>${UI.esc(rk.name)}${!rk.isBot && rk.opyUsername ? ' <span class="opy-stat-hint">📊</span>' : ''}</strong>
              <div style="font-size:12px;color:#b7ccb8">🌳 ${rk.treeCount} 棵树 · 🕳 ${rk.caveCount} 洞穴</div>
            </div>
          </div>
          <div class="rank-score-big">${rk.score} 分</div>
        </div>
        <div class="rank-cats">
          <span>🌳 树木 ${rk.breakdown.trees}</span>
          <span>🦅 树顶 ${rk.breakdown.canopy}</span>
          <span>🍄 树底 ${rk.breakdown.ground}</span>
          <span>🦌 树侧 ${rk.breakdown.sides}</span>
          <span>🕳 洞穴 ${rk.breakdown.cave}</span>
        </div>
        <div class="rank-items">
          ${rk.breakdown.items.map((it) => `<span class="rank-item-chip">${UI.esc(it.name)} +${it.points}</span>`).join('')}
        </div>
      </div>
    `).join('');

    $('playAgainBtn').classList.toggle('hidden', r.hostId !== state.clientId);
    modal.classList.remove('hidden');
  }

  function renderGameLogs(logs) {
    const list = $('gameLogList');
    list.innerHTML = (logs || []).map((l) => `<div class="log-entry ${l.kind || ''}">${UI.esc(l.text)}</div>`).join('');
    list.scrollTop = list.scrollHeight;
  }

  // ==================== 规则与 57 物种图鉴 ====================
  async function ensureCatalog() {
    if (state.catalog) return state.catalog;
    try {
      const res = await fetch('api/catalog');
      state.catalog = await res.json();
    } catch {}
    return state.catalog;
  }

  async function renderRulesTab(tab) {
    document.querySelectorAll('.rules-tab').forEach((b) => b.classList.toggle('active', b.dataset.rtab === tab));
    const box = $('rulesContent');

    if (tab === 'overview') {
      box.innerHTML = `
        <div class="rule-section">
          <h4>🌲 游戏配置（100% 还原原版 180 张基础包）</h4>
          <ul>
            <li>牌库由 <strong>66 张树木卡</strong>（8 树种）+ <strong>48 张上下双面生态卡</strong> + <strong>44 张左右双面生态卡</strong> = 158 张主牌构成。</li>
            <li>按人数随机移除底牌：<strong>2人 -30张 / 3人 -20张 / 4人 -10张 / 5人 -0张</strong>。</li>
            <li>每人发 6 张起手牌（若起手无树木卡，可免费重抽一次）。随后将剩余牌库均分 3 叠，把 2 张冬季卡洗入最底叠，第 3 张冬季卡盖在最底叠顶上。</li>
          </ul>
        </div>
        <div class="rule-section">
          <h4>🎯 回合流程（二选一）</h4>
          <ul>
            <li><strong>抽牌：</strong>从牌库顶或公共「林间空地」任选抽 <strong>2 张牌</strong>（手牌上限 10 张；若已有 9 张只能抽 1 张）。</li>
            <li><strong>打出一张牌：</strong>弃掉费用等量的手牌到「林间空地」，种下 1 棵树（种树会自动从牌库顶翻 1 张牌进空地！），或将双面生态牌的其中一半塞到树木对应的空槽位。</li>
            <li><strong>小树苗：</strong>任意手牌可 0 费倒扣种为小树苗，提供上下左右 4 个槽位。</li>
          </ul>
        </div>
        <div class="rule-section">
          <h4>🌟 同色支付奖励（Bonus）与常驻蘑菇</h4>
          <ul>
            <li>打出费用 ≥1 且带有奖励的牌时，若<strong>所有</strong>用来支付的手牌都携带该牌的树叶符号（双面牌任一面符合即算），立刻激活额外奖励！</li>
            <li>免费打出的牌不触发自身的打出效果与同色奖励。</li>
            <li>蘑菇卡（鸡油菌/毒蝇伞/高大环柄菇/牛肝菌）从打出后的下回合起，每次满足条件自动抽 1 张牌。</li>
          </ul>
        </div>
        <div class="rule-section">
          <h4>🍂 林间空地与 ❄️ 寒冬终局</h4>
          <ul>
            <li>回合结束时，若林间空地有 <strong>10 张或以上</strong>卡牌，所有空地牌立即移出游戏。</li>
            <li>翻出第 1、2 张冬季卡时立刻补抽替代牌；一旦翻出<strong>第 3 张冬季卡，游戏立即结束</strong>并结算森林 + 洞穴（每张 1 分）总分，最高分获胜！</li>
          </ul>
        </div>
        <div class="rule-section">
          <h4>📦 三大官方扩展包（开局可自由勾选 0～3 个）</h4>
          <ul>
            <li><strong>🏔️ 阿尔卑斯（+36 张）：</strong>新增欧洲落叶松、瑞士石松 2 种高山树 + 金雕、胡兀鹫、渡鸦、高山蝾螈、雪兔、羱羊等 15 种高山物种；集齐任意 8 种不同树即可触发橡树/野草莓。</li>
            <li><strong>🌾 林缘（+36 张）：</strong>新增 12 张「灌木」（黑刺李/欧榛/接骨木，不算树木、不翻空地牌，自带 4 槽位与打出蝴蝶/蝙蝠/植物时常驻摸牌引擎）+ 异株荨麻（顶部无限叠蝶）、水䶄（批量免费种树苗）、夜莺、仓鸮、林鼬、野猫、母野猪等 16 种生物。</li>
            <li><strong>🧭 探索（5 特殊洞穴 + 15 Promo）：</strong>每人开局随机分配 1 张非对称特殊洞穴（蝙蝠洞/收藏家/孤寂/走私者/补给洞穴），并将毛桦、棕榈树、土耳其橡树、圣诞树、小熊猫、驼鹿、北极狐、钩粉蝶等 15 张稀有 Promo 卡洗入牌库。</li>
          </ul>
        </div>
      `;
      return;
    }

    const cat = await ensureCatalog();
    if (!cat) {
      box.innerHTML = '<p>图鉴加载中，请稍候...</p>';
      return;
    }

    if (tab === 'trees') {
      box.innerHTML = `<div class="encyclopedia-grid">${cat.treeOrder.map((id) => {
        const t = cat.trees[id];
        return `
          <div class="ency-card">
            <img src="${UI.artUrl(id)}" alt="${UI.esc(t.name)}" />
            <div class="ency-info">
              <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
                <strong>${UI.esc(t.name)}</strong>
                ${UI.leafBadgeHTML(t.treeSymbol || id, true)}
                ${UI.expansionBadgeHTML(t.expansion, true)}
                <span>费用 ${t.cost} · ×${t.count}</span>
              </div>
              <div style="margin-top:4px;color:#fef9c3">⭐ ${UI.esc(t.scoreText)}</div>
              ${t.effectText ? `<div style="color:#a7f3d0">⚡ ${UI.esc(t.effectText)}</div>` : ''}
              ${t.bonusText ? `<div style="color:#fde68a">🌟 ${UI.esc(t.bonusText)}</div>` : ''}
            </div>
          </div>
        `;
      }).join('')}</div>`;
      return;
    }

    if (tab === 'shrubs_caves') {
      const shrubsHtml = (cat.shrubOrder || []).map((id) => {
        const s = cat.shrubs[id];
        return `
          <div class="ency-card">
            <img src="${UI.artUrl(id)}" alt="${UI.esc(s.name)}" />
            <div class="ency-info">
              <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
                <strong>${UI.esc(s.name)}</strong>
                ${UI.expansionBadgeHTML(s.expansion, true)}
                <span>🪴 灌木 · 费用 ${s.cost} · ×${s.count}</span>
              </div>
              <div style="margin-top:4px;color:#a7f3d0">⚡ ${UI.esc(s.effectText)}</div>
              <div style="color:#fde68a">🌟 ${UI.esc(s.bonusText)}</div>
            </div>
          </div>
        `;
      }).join('');
      const cavesHtml = Object.values(cat.caves || {}).filter((c) => c.id !== 'default').map((c) => `
        <div class="ency-card">
          <img src="${UI.artUrl(c.art)}" alt="${UI.esc(c.name)}" />
          <div class="ency-info">
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
              <strong>${UI.esc(c.name)}</strong>
              ${UI.expansionBadgeHTML(c.expansion, true)}
              <span>🕳 特殊洞穴</span>
            </div>
            <div style="margin-top:4px;color:#fef9c3">⭐ ${UI.esc(c.desc)}</div>
          </div>
        </div>
      `).join('');
      box.innerHTML = `<div class="encyclopedia-grid">${shrubsHtml}${cavesHtml}</div>`;
      return;
    }

    const posMap = { canopy: 'top', ground: 'bottom', sides: 'side' };
    const pos = posMap[tab];
    const list = Object.values(cat.dwellers).filter((d) => d.position === pos);
    box.innerHTML = `<div class="encyclopedia-grid">${list.map((d) => `
      <div class="ency-card">
        <img src="${UI.artUrl(d.id)}" alt="${UI.esc(d.name)}" />
        <div class="ency-info">
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
            <strong>${UI.esc(d.name)}</strong>
            ${UI.expansionBadgeHTML(d.expansion, true)}
            <span>${UI.tagsHTML(d.tags, true)}</span>
            <span>费用 ${d.cost}</span>
          </div>
          <div style="margin-top:4px;color:#fef9c3">⭐ ${UI.esc(d.scoreText)}</div>
          ${d.effectText ? `<div style="color:#a7f3d0">⚡ ${UI.esc(d.effectText)}</div>` : ''}
          ${d.bonusText ? `<div style="color:#fde68a">🌟 ${UI.esc(d.bonusText)}</div>` : ''}
        </div>
      </div>
    `).join('')}</div>`;
  }

  async function openStatsModal() {
    $('statsModal').classList.remove('hidden');
    $('statsBody').innerHTML = '<p style="color:#b7ccb8">正在加载战绩...</p>';
    try {
      const res = await fetch('api/stats');
      const data = await res.json();
      const rows = data.players || [];
      if (!rows.length) {
        $('statsBody').innerHTML = '<p style="color:#b7ccb8;text-align:center;padding:24px 0">暂无完赛记录，快开启第一局《森森不息》吧！</p>';
        return;
      }
      $('statsBody').innerHTML = `
        <table class="stats-table">
          <thead><tr><th>#</th><th>守林人</th><th>胜场 / 总场</th><th>胜率</th><th>历史最高分</th></tr></thead>
          <tbody>
            ${rows.slice(0, 20).map((p, i) => `
              <tr>
                <td>${i + 1}</td>
                <td><strong>${UI.esc(p.name)}</strong></td>
                <td>${p.wins} / ${p.games}</td>
                <td>${p.winRate}%</td>
                <td style="color:#fde047;font-weight:700">${p.bestScore} 分</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } catch {
      $('statsBody').innerHTML = '<p style="color:#fca5a5">暂时无法获取战绩数据</p>';
    }
  }

  // ==================== 事件绑定与初始化 ====================
  function bindEvents() {
    $('nicknameInput').value = state.platformAuth?.nickname || getSavedNickname();
    syncAccountUI();

    let isEmbedded = false;
    try {
      isEmbedded = window.self !== window.top;
    } catch {
      isEmbedded = true;
    }
    if (isEmbedded) {
      const backLink = $('backHubLink');
      if (backLink) {
        backLink.addEventListener('click', (ev) => {
          ev.preventDefault();
          try {
            window.parent.postMessage({ type: 'opy:close-arcade' }, window.location.origin);
          } catch {}
        });
      }
    }

    function readLobbyExpansions() {
      const box = $('lobbyExpBar');
      if (!box) return [];
      return [...box.querySelectorAll('input[type="checkbox"]:checked')].map((cb) => cb.value);
    }

    $('lobbyExpBar')?.addEventListener('change', () => {
      state.lobbyExpansions = readLobbyExpansions();
      AudioFX.playClick();
    });

    $('waitingExpGrid')?.addEventListener('change', () => {
      if (!state.room || state.room.hostId !== state.clientId) return;
      const selected = [...$('waitingExpGrid').querySelectorAll('input[type="checkbox"]:checked')].map((cb) => cb.value);
      AudioFX.playClick();
      send({ type: 'SET_EXPANSIONS', expansions: selected });
    });

    $('createRoomBtn').onclick = () => {
      AudioFX.playClick();
      const name = getActivePlayerName();
      send({ type: 'CREATE_ROOM', name, expansions: readLobbyExpansions() });
    };

    $('quickPracticeBtn').onclick = () => {
      AudioFX.playClick();
      const name = getActivePlayerName();
      send({ type: 'QUICK_PRACTICE', name, botCount: 1, expansions: readLobbyExpansions() });
    };

    $('joinRoomBtn').onclick = () => {
      AudioFX.playClick();
      const code = $('roomCodeInput').value.trim().toUpperCase();
      if (!code) { showToast('请先输入 4 位房间码', true); return; }
      const name = getActivePlayerName();
      send({ type: 'JOIN_ROOM', name, code });
    };

    $('refreshRoomsBtn').onclick = () => {
      AudioFX.playClick();
      send({ type: 'LIST_ROOMS' });
    };

    $('leaveWaitingBtn').onclick = () => {
      AudioFX.playClick();
      send({ type: 'LEAVE_ROOM' });
    };

    $('waitingCodePill').onclick = copyInviteLink;
    $('copyInviteBtn').onclick = copyInviteLink;
    $('gameRoomCodeBtn').onclick = copyInviteLink;

    $('addBotBtn').onclick = () => {
      AudioFX.playClick();
      send({ type: 'ADD_BOT' });
    };

    $('startGameBtn').onclick = () => {
      AudioFX.playClick();
      send({ type: 'START_GAME' });
    };

    $('waitingChatForm').onsubmit = (e) => {
      e.preventDefault();
      const inp = $('waitingChatInput');
      if (!inp.value.trim()) return;
      send({ type: 'CHAT', text: inp.value.trim() });
      inp.value = '';
    };

    $('gameChatForm').onsubmit = (e) => {
      e.preventDefault();
      const inp = $('gameChatInput');
      if (!inp.value.trim()) return;
      send({ type: 'CHAT', text: inp.value.trim() });
      inp.value = '';
    };

    // 牌库抽牌
    $('deckDrawBtn').onclick = () => {
      send({ type: 'GAME_ACTION', action: { type: 'DRAW_CARD', source: 'deck' } });
    };

    $('myCaveBtn').onclick = () => { AudioFX.playClick(); openCaveModal(); };
    $('turnStatusBar').onclick = () => { AudioFX.playClick(); openScoreBreakdownModal(); };
    $('openScoreDetailBtn').onclick = () => { AudioFX.playClick(); openScoreBreakdownModal(); };

    $('backToMyForestBtn').onclick = () => {
      state.viewedPlayerId = state.clientId;
      AudioFX.playClick();
      renderGame();
    };

    $('confirmPlayBtn').onclick = () => {
      AudioFX.playClick();
      submitDraftPlay();
    };
    $('cancelPlayBtn').onclick = () => {
      AudioFX.playClick();
      state.draft = null;
      renderGame();
    };

    document.querySelectorAll('.sort-btn').forEach((btn) => {
      btn.onclick = () => {
        state.handSort = btn.dataset.sort;
        document.querySelectorAll('.sort-btn').forEach((b) => b.classList.toggle('active', b === btn));
        AudioFX.playClick();
        renderGame();
      };
    });

    // 音效开关
    const updateSoundIcon = () => {
      $('soundToggleBtn').textContent = AudioFX.muted ? '🔇' : '🔊';
    };
    updateSoundIcon();
    $('soundToggleBtn').onclick = () => {
      AudioFX.toggle();
      updateSoundIcon();
      if (!AudioFX.muted) AudioFX.playClick();
    };

    // 离开对局
    $('leaveGameBtn').onclick = () => {
      if (state.game?.status === 'playing' && !confirm('对局正在进行中，确定要退出吗？（退出后将由 AI 接管）')) return;
      send({ type: 'LEAVE_ROOM' });
    };

    // 终局弹窗按钮
    $('playAgainBtn').onclick = () => {
      state.victoryDismissed = true;
      $('victoryModal').classList.add('hidden');
      send({ type: 'RETURN_TO_WAITING' });
    };
    $('closeVictoryBtn').onclick = () => {
      state.victoryDismissed = true;
      $('victoryModal').classList.add('hidden');
    };
    $('victoryLeaveBtn').onclick = () => {
      $('victoryModal').classList.add('hidden');
      send({ type: 'LEAVE_ROOM' });
    };

    // 弹窗关闭
    $('closeCardSheetBtn').onclick = closeCardSheet;
    $('cardSheetModal').onclick = (e) => { if (e.target === $('cardSheetModal')) closeCardSheet(); };
    $('closeInfoModalBtn').onclick = () => $('infoModal').classList.add('hidden');
    $('infoModal').onclick = (e) => { if (e.target === $('infoModal')) $('infoModal').classList.add('hidden'); };

    // 规则与图鉴
    const openRules = () => {
      AudioFX.playClick();
      $('rulesModal').classList.remove('hidden');
      renderRulesTab('overview');
    };
    $('openRulesFromLobby').onclick = openRules;
    $('openRulesBtn').onclick = openRules;
    $('closeRulesBtn').onclick = () => $('rulesModal').classList.add('hidden');
    $('rulesModal').onclick = (e) => { if (e.target === $('rulesModal')) $('rulesModal').classList.add('hidden'); };
    document.querySelectorAll('.rules-tab').forEach((btn) => {
      btn.onclick = () => { AudioFX.playClick(); renderRulesTab(btn.dataset.rtab); };
    });

    // 胜率榜
    document.querySelectorAll('[data-open-stats]').forEach((b) => b.addEventListener('click', openStatsModal));
    $('closeStatsBtn').onclick = () => $('statsModal').classList.add('hidden');
    $('statsModal').onclick = (e) => { if (e.target === $('statsModal')) $('statsModal').classList.add('hidden'); };

    // 抽屉
    $('toggleDrawerBtn').onclick = () => {
      state.drawerOpen = !state.drawerOpen;
      $('sideDrawer').classList.toggle('hidden', !state.drawerOpen);
      if (state.drawerOpen) $('chatUnreadDot').classList.add('hidden');
      AudioFX.playClick();
    };
    $('closeDrawerBtn').onclick = () => {
      state.drawerOpen = false;
      $('sideDrawer').classList.add('hidden');
    };
    document.querySelectorAll('.drawer-tab').forEach((btn) => {
      btn.onclick = () => {
        state.drawerTab = btn.dataset.dtab;
        document.querySelectorAll('.drawer-tab').forEach((b) => b.classList.toggle('active', b === btn));
        $('drawerLogPane').classList.toggle('hidden', state.drawerTab !== 'log');
        $('drawerChatPane').classList.toggle('hidden', state.drawerTab !== 'chat');
      };
    });

    // 快捷键支持：Esc 取消出牌/关闭弹层，Enter 确认付款出牌
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.key === 'Escape') {
        if (!$('cardSheetModal').classList.contains('hidden')) { closeCardSheet(); return; }
        if (!$('infoModal').classList.contains('hidden')) { $('infoModal').classList.add('hidden'); return; }
        if (!$('rulesModal').classList.contains('hidden')) { $('rulesModal').classList.add('hidden'); return; }
        if (!$('statsModal').classList.contains('hidden')) { $('statsModal').classList.add('hidden'); return; }
        if (state.draft && state.draft.step === 'pay') {
          state.draft = null;
          renderGame();
        }
      } else if (e.key === 'Enter' && state.draft?.step === 'pay' && !$('confirmPlayBtn').disabled) {
        AudioFX.playClick();
        submitDraftPlay();
      }
    });
  }

  function init() {
    Vfx.init();
    bindEvents();

    // 初始化交互新手教程
    tutorialApi = window.initForestTutorial({
      onStartPractice: () => {
        const name = getActivePlayerName();
        send({ type: 'QUICK_PRACTICE', name, botCount: 1 });
      }
    });

    // 检查邀请链接 ?room=XXXX
    const params = new URLSearchParams(location.search);
    const roomParam = (params.get('room') || '').trim().toUpperCase();
    if (roomParam) {
      state.pendingRoomJoinFromUrl = roomParam;
      $('roomCodeInput').value = roomParam;
    }

    hydratePlatformProfile();
    ensureCatalog();
    connectWS();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
