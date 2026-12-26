/**
 * 《森森不息》多人房间管理器（参考《璀璨宝石》实现，支持 2～5 人联机、一键人机开练、断线重连与 AI 托管）
 */
const http = require('http');
const { createGame, applyAction, buildClientView, decideBotAction } = require('./engine');
const { normalizeExpansions, EXPANSIONS_META } = require('./cards');

function reportOpenPlayYardMatch(payload) {
  const endpoint = process.env.OPY_INTERNAL_URL || 'http://127.0.0.1:8080/api/internal/match-result';
  if (!endpoint || process.env.OPY_DISABLE_REPORT === '1') return;
  try {
    const url = new URL(endpoint);
    const body = JSON.stringify(payload);
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port || 80,
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: 2500
      },
      (res) => {
        if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
          console.warn('[forest-shuffle-opy] match report HTTP', res.statusCode);
        }
        res.resume();
      }
    );
    req.on('error', (err) => {
      console.warn('[forest-shuffle-opy] match report failed:', err?.message || err);
    });
    req.on('timeout', () => req.destroy());
    req.write(body);
    req.end();
  } catch {
    // Non-blocking best-effort stats report
  }
}

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const AVATAR_COLORS = ['#34d399', '#f59e0b', '#38bdf8', '#fb7185', '#a78bfa'];
const BOT_NAMES = ['橡林守卫 Bot', '白桦旅人 Bot', '松鸦智者 Bot', '赤狐游侠 Bot', '灰林鸮 Bot'];
const MAX_PLAYERS = 5;

function sanitizeName(raw) {
  return String(raw || '').replace(/[\r\n\t<>]/g, '').trim().slice(0, 32);
}

class RoomManager {
  constructor(options = {}) {
    this.stats = options.stats;
    this.waitingGraceMs = options.waitingGraceMs ?? 45 * 1000;
    this.playingAutoBotMs = options.playingAutoBotMs ?? 60 * 1000;
    this.allOfflineDestroyMs = options.allOfflineDestroyMs ?? 3 * 60 * 1000;
    this.maxIdleMs = options.maxIdleMs ?? 4 * 60 * 60 * 1000;
    this.cleanupIntervalMs = options.cleanupIntervalMs ?? 60 * 1000;
    this.maxRooms = options.maxRooms ?? 100;
    this.botThinkMs = options.botThinkMs ?? 950;

    this.rooms = new Map();
    this.clientRoom = new Map();
    this.sockets = new Map();

    this.cleanupTimer = setInterval(() => this.cleanupStaleRooms(), this.cleanupIntervalMs);
    if (typeof this.cleanupTimer.unref === 'function') this.cleanupTimer.unref();
  }

  shutdown() {
    clearInterval(this.cleanupTimer);
    for (const code of [...this.rooms.keys()]) {
      this.destroyRoom(code, { broadcastLobby: false });
    }
  }

  generateCode() {
    for (let tries = 0; tries < 50; tries++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `F${Date.now().toString().slice(-4)}`;
  }

  // ==================== 连接与断线管理 ====================
  resumeHumanMember(room, member, fallbackName) {
    this.clearMemberDisconnectTimer(room, member.id);
    this.clearAllOfflineTimer(room);

    const wasOffline = !member.online;
    member.online = true;
    room.lastActiveAt = Date.now();

    if (member.autoBot) {
      member.autoBot = false;
      member.name = member.baseName || member.name.replace(/\(AI托管中\)$/, '') || fallbackName;
      if (room.game) {
        const gp = room.game.players.find((p) => p.id === member.id);
        if (gp) {
          gp.isBot = false;
          gp.name = member.name;
        }
        const active = room.game.players[room.game.currentPlayerIndex];
        if (active && active.id === member.id) {
          this.clearBotTimer(room);
        }
      }
      this.pushChat(room, '系统', `${member.name} 已重连并接管控制权`);
    } else if (wasOffline) {
      this.pushChat(room, '系统', `${member.name} 已重新连接`);
    }
  }

  registerSocket(clientId, ws, identity = null) {
    const oldWs = this.sockets.get(clientId);
    if (oldWs && oldWs !== ws) {
      try {
        if (oldWs.readyState === 1) {
          oldWs.send(JSON.stringify({
            type: 'REPLACED',
            message: '你在其他标签页打开了游戏，当前连接已切换至新页面'
          }));
        }
        oldWs.close(4001, 'Replaced by newer connection');
      } catch {
        // ignore
      }
    }

    this.sockets.set(clientId, ws);
    const code = this.clientRoom.get(clientId);
    if (!code || !this.rooms.has(code)) {
      if (code) this.clientRoom.delete(clientId);
      return false;
    }

    const room = this.rooms.get(code);
    const member = room.players.find((p) => p.id === clientId && !p.isBot);
    if (!member) {
      this.clientRoom.delete(clientId);
      return false;
    }

    const syncedName = identity && identity.nickname ? sanitizeName(identity.nickname) : '';
    if (syncedName) {
      member.baseName = syncedName;
      if (!member.autoBot) {
        member.name = syncedName;
        if (room.game) {
          const gp = room.game.players.find((p) => p.id === member.id);
          if (gp) gp.name = syncedName;
        }
      }
    }
    if (identity && identity.userId) member.userId = identity.userId;
    if (identity && identity.username) member.username = identity.username;

    this.resumeHumanMember(room, member, syncedName || undefined);
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();

    if (room.status === 'playing') {
      this.scheduleBotIfNeeded(room);
    }
    return true;
  }

  handleDisconnect(clientId, ws) {
    if (this.sockets.get(clientId) !== ws) return;
    this.sockets.delete(clientId);

    const code = this.clientRoom.get(clientId);
    if (!code || !this.rooms.has(code)) return;

    const room = this.rooms.get(code);
    const member = room.players.find((p) => p.id === clientId && !p.isBot);
    if (!member) return;

    member.online = false;
    room.lastActiveAt = Date.now();
    this.clearMemberDisconnectTimer(room, clientId);

    if (room.status === 'waiting') {
      const timer = setTimeout(() => {
        room.disconnectTimers.delete(clientId);
        if (!this.rooms.has(code) || room.status !== 'waiting') return;
        const m = room.players.find((p) => p.id === clientId && !p.isBot);
        if (!m || m.online) return;
        this.leaveRoom(clientId, { reason: '断线超时已自动离房' });
      }, this.waitingGraceMs);
      room.disconnectTimers.set(clientId, timer);
    } else if (room.status === 'playing') {
      const timer = setTimeout(() => {
        room.disconnectTimers.delete(clientId);
        if (!this.rooms.has(code) || room.status !== 'playing') return;
        const m = room.players.find((p) => p.id === clientId && !p.isBot);
        if (!m || m.online || m.autoBot) return;

        m.autoBot = true;
        room.aiParticipated = true;
        m.baseName = m.baseName || m.name;
        m.name = `${m.baseName}(AI托管中)`;
        if (room.game) {
          const gp = room.game.players.find((p) => p.id === clientId);
          if (gp) {
            gp.isBot = true;
            gp.name = m.name;
          }
        }
        if (room.hostId === clientId) {
          const onlineHuman = room.players.find((p) => !p.isBot && p.online && p.id !== clientId);
          if (onlineHuman) room.hostId = onlineHuman.id;
        }
        this.pushChat(room, '系统', `${m.baseName} 离线超时，已由 AI 临时托管（重连可随时接回）`);
        this.broadcastRoom(room);
        this.scheduleBotIfNeeded(room);
      }, this.playingAutoBotMs);
      room.disconnectTimers.set(clientId, timer);
    }

    const anyOnlineHuman = room.players.some((p) => !p.isBot && p.online);
    if (!anyOnlineHuman && (room.status === 'playing' || room.status === 'finished')) {
      this.clearBotTimer(room);
      this.startAllOfflineDestroyTimer(room);
    }

    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
  }

  startAllOfflineDestroyTimer(room) {
    this.clearAllOfflineTimer(room);
    const code = room.code;
    room.allOfflineTimer = setTimeout(() => {
      room.allOfflineTimer = null;
      if (!this.rooms.has(code)) return;
      const anyOnlineHuman = room.players.some((p) => !p.isBot && p.online);
      if (!anyOnlineHuman) this.destroyRoom(code, { broadcastLobby: true });
    }, this.allOfflineDestroyMs);
  }

  clearAllOfflineTimer(room) {
    if (room.allOfflineTimer) {
      clearTimeout(room.allOfflineTimer);
      room.allOfflineTimer = null;
    }
  }

  clearMemberDisconnectTimer(room, clientId) {
    const t = room.disconnectTimers.get(clientId);
    if (t) {
      clearTimeout(t);
      room.disconnectTimers.delete(clientId);
    }
  }

  clearBotTimer(room) {
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
  }

  // ==================== 通信与大厅 ====================
  sendTo(clientId, payload) {
    const ws = this.sockets.get(clientId);
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  getPublicRoomList() {
    const list = [];
    for (const room of this.rooms.values()) {
      const humans = room.players.filter((p) => !p.isBot);
      const onlineHumans = humans.filter((p) => p.online).length;
      if (humans.length === 0) continue;
      if (room.status === 'waiting' && onlineHumans === 0) continue;
      list.push({
        code: room.code,
        hostName: room.players.find((p) => p.id === room.hostId)?.name || humans[0].name,
        status: room.status,
        playerCount: room.players.length,
        maxPlayers: MAX_PLAYERS,
        onlineHumans,
        expansions: room.expansions || []
      });
    }
    return list;
  }

  broadcastLobbyToAllFreeClients() {
    const rooms = this.getPublicRoomList();
    for (const [clientId, ws] of this.sockets.entries()) {
      if (!this.clientRoom.has(clientId) && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'LOBBY_LIST', rooms }));
      }
    }
  }

  broadcastRoom(room) {
    for (const p of room.players) {
      if (p.isBot) continue;
      this.sendTo(p.id, {
        type: 'ROOM_STATE',
        room: {
          code: room.code,
          hostId: room.hostId,
          status: room.status,
          maxPlayers: MAX_PLAYERS,
          expansions: room.expansions || [],
          players: room.players.map((m) => ({
            id: m.id,
            name: m.name,
            opyUsername: m.isBot ? '' : (m.username || ''),
            isBot: m.isBot,
            autoBot: Boolean(m.autoBot),
            online: m.online,
            avatarColor: m.avatarColor
          })),
          chat: room.chat.slice(-50)
        },
        game: room.game ? buildClientView(room.game, p.id) : null
      });
    }
  }

  pushChat(room, sender, text) {
    room.chat.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender,
      text: String(text || '').slice(0, 140),
      ts: Date.now()
    });
    if (room.chat.length > 80) room.chat.shift();
  }

  // ==================== 房间操作 ====================
  createRoom(clientId, rawName, rawExpansions = [], identity = null) {
    this.leaveRoom(clientId);

    if (this.rooms.size >= this.maxRooms) {
      this.cleanupStaleRooms();
      if (this.rooms.size >= this.maxRooms) {
        return { ok: false, error: '当前服务器房间数已达上限，请稍后再试' };
      }
    }

    const name = sanitizeName(identity?.nickname || rawName) || '守林人';
    const code = this.generateCode();
    const expansions = normalizeExpansions(rawExpansions);

    const room = {
      code,
      hostId: clientId,
      status: 'waiting',
      expansions,
      players: [
        {
          id: clientId,
          name,
          baseName: name,
          userId: identity?.userId || '',
          username: identity?.username || '',
          isBot: false,
          autoBot: false,
          online: true,
          avatarColor: AVATAR_COLORS[0]
        }
      ],
      game: null,
      chat: [],
      botTimer: null,
      allOfflineTimer: null,
      disconnectTimers: new Map(),
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
      statsRecorded: false
    };

    this.rooms.set(code, room);
    this.clientRoom.set(clientId, code);
    this.pushChat(room, '系统', `${name} 创建了林间对局室（房间码 ${code}）`);
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true, code };
  }

  quickPractice(clientId, rawName, botCount = 1, rawExpansions = [], identity = null) {
    const cr = this.createRoom(clientId, rawName, rawExpansions, identity);
    if (!cr.ok) return cr;
    const bots = Math.max(1, Math.min(4, Number(botCount) || 1));
    for (let i = 0; i < bots; i++) {
      this.addBot(clientId);
    }
    return this.startGame(clientId, rawExpansions);
  }

  setExpansions(clientId, rawExpansions) {
    const code = this.clientRoom.get(clientId);
    const room = code ? this.rooms.get(code) : null;
    if (!room) return { ok: false, error: '未加入房间' };
    if (room.hostId !== clientId) return { ok: false, error: '只有房主可以调整扩展包配置' };
    if (room.status !== 'waiting') return { ok: false, error: '对局进行中无法修改扩展包' };

    room.expansions = normalizeExpansions(rawExpansions);
    room.lastActiveAt = Date.now();
    const label = room.expansions.length
      ? room.expansions.map((id) => EXPANSIONS_META[id]?.name || id).join(' + ')
      : '纯原版基础';
    this.pushChat(room, '系统', `房主已调整扩展包配置：${label}`);
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true, expansions: room.expansions };
  }

  joinRoom(clientId, rawName, rawCode, identity = null) {
    const code = String(rawCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: `未找到房间 ${code}` };

    const effectiveName = sanitizeName(identity?.nickname || rawName);
    const existing = room.players.find((p) => p.id === clientId && !p.isBot);
    if (existing) {
      if (effectiveName) {
        existing.baseName = effectiveName;
        if (!existing.autoBot) {
          existing.name = effectiveName;
          if (room.game) {
            const gp = room.game.players.find((p) => p.id === existing.id);
            if (gp) gp.name = effectiveName;
          }
        }
      }
      if (identity?.userId) existing.userId = identity.userId;
      if (identity?.username) existing.username = identity.username;
      this.clientRoom.set(clientId, code);
      this.resumeHumanMember(room, existing, effectiveName || '守林人');
      this.broadcastRoom(room);
      this.broadcastLobbyToAllFreeClients();
      if (room.status === 'playing') this.scheduleBotIfNeeded(room);
      return { ok: true, code };
    }

    if (room.status !== 'waiting') {
      return { ok: false, error: '该房间对局已开始，无法加入' };
    }
    if (room.players.length >= MAX_PLAYERS) {
      return { ok: false, error: `房间已满（最多 ${MAX_PLAYERS} 人）` };
    }

    this.leaveRoom(clientId);
    const name = effectiveName || `林友${room.players.length + 1}`;
    const usedColors = new Set(room.players.map((p) => p.avatarColor));
    const color = AVATAR_COLORS.find((c) => !usedColors.has(c)) || AVATAR_COLORS[room.players.length % AVATAR_COLORS.length];

    room.players.push({
      id: clientId,
      name,
      baseName: name,
      userId: identity?.userId || '',
      username: identity?.username || '',
      isBot: false,
      autoBot: false,
      online: true,
      avatarColor: color
    });
    room.lastActiveAt = Date.now();
    this.clientRoom.set(clientId, code);
    this.pushChat(room, '系统', `${name} 加入了房间`);
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true, code };
  }

  leaveRoom(clientId, opts = {}) {
    const code = this.clientRoom.get(clientId);
    if (!code) return;
    this.clientRoom.delete(clientId);

    const room = this.rooms.get(code);
    if (!room) return;
    this.clearMemberDisconnectTimer(room, clientId);

    const idx = room.players.findIndex((p) => p.id === clientId);
    if (idx < 0) return;
    const member = room.players[idx];

    if (room.status === 'waiting') {
      room.players.splice(idx, 1);
      const remainingHumans = room.players.filter((p) => !p.isBot);
      if (remainingHumans.length === 0) {
        this.destroyRoom(code, { broadcastLobby: true });
        return;
      }
      if (room.hostId === clientId) {
        room.hostId = remainingHumans[0].id;
        this.pushChat(room, '系统', `房主已移交给 ${remainingHumans[0].name}`);
      }
      this.pushChat(room, '系统', `${member.name} ${opts.reason || '离开了房间'}`);
      this.broadcastRoom(room);
      this.broadcastLobbyToAllFreeClients();
      return;
    }

    // 对局进行中主动离开 -> AI 接管
    member.online = false;
    member.autoBot = true;
    room.aiParticipated = true;
    member.baseName = member.baseName || member.name;
    member.name = `${member.baseName}(AI托管中)`;
    if (room.game) {
      const gp = room.game.players.find((p) => p.id === clientId);
      if (gp) {
        gp.isBot = true;
        gp.name = member.name;
      }
    }
    const onlineHumans = room.players.filter((p) => !p.isBot && p.online && p.id !== clientId);
    if (onlineHumans.length === 0) {
      this.destroyRoom(code, { broadcastLobby: true });
      return;
    }
    if (room.hostId === clientId) room.hostId = onlineHumans[0].id;
    this.pushChat(room, '系统', `${member.baseName} 已离开，由 AI 接管继续完成对局`);
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    if (room.status === 'playing') this.scheduleBotIfNeeded(room);
  }

  addBot(clientId) {
    const code = this.clientRoom.get(clientId);
    const room = code ? this.rooms.get(code) : null;
    if (!room) return { ok: false, error: '未加入房间' };
    if (room.hostId !== clientId) return { ok: false, error: '只有房主可以添加 AI' };
    if (room.status !== 'waiting') return { ok: false, error: '对局已开始' };
    if (room.players.length >= MAX_PLAYERS) return { ok: false, error: `最多 ${MAX_PLAYERS} 名玩家` };

    const usedNames = new Set(room.players.map((p) => p.name));
    const botName = BOT_NAMES.find((n) => !usedNames.has(n)) || `森林 AI ${room.players.length + 1}`;
    const usedColors = new Set(room.players.map((p) => p.avatarColor));
    const color = AVATAR_COLORS.find((c) => !usedColors.has(c)) || AVATAR_COLORS[room.players.length % AVATAR_COLORS.length];

    room.players.push({
      id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: botName,
      baseName: botName,
      isBot: true,
      autoBot: false,
      online: true,
      avatarColor: color
    });
    room.lastActiveAt = Date.now();
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true };
  }

  removePlayer(clientId, targetId) {
    const code = this.clientRoom.get(clientId);
    const room = code ? this.rooms.get(code) : null;
    if (!room) return { ok: false, error: '未加入房间' };
    if (room.hostId !== clientId) return { ok: false, error: '只有房主可以移除玩家' };
    if (room.status !== 'waiting') return { ok: false, error: '对局已开始' };
    if (targetId === clientId) return { ok: false, error: '不能移除自己' };

    const idx = room.players.findIndex((p) => p.id === targetId);
    if (idx < 0) return { ok: false, error: '未找到该玩家' };
    const [removed] = room.players.splice(idx, 1);

    if (!removed.isBot) {
      this.clientRoom.delete(removed.id);
      this.clearMemberDisconnectTimer(room, removed.id);
      this.sendTo(removed.id, { type: 'KICKED', message: '你已被房主移出房间' });
      this.sendTo(removed.id, { type: 'LOBBY_LIST', rooms: this.getPublicRoomList(), resetRoom: true });
    }
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true };
  }

  startGame(clientId, rawExpansions) {
    const code = this.clientRoom.get(clientId);
    const room = code ? this.rooms.get(code) : null;
    if (!room) return { ok: false, error: '未加入房间' };
    if (room.hostId !== clientId) return { ok: false, error: '只有房主可以开始游戏' };
    if (room.status !== 'waiting') return { ok: false, error: '对局已在进行中' };
    if (room.players.length < 2) return { ok: false, error: '至少需要 2 名玩家（可先添加 AI 补位）' };

    if (Array.isArray(rawExpansions)) {
      room.expansions = normalizeExpansions(rawExpansions);
    }

    this.clearBotTimer(room);
    room.game = createGame(room.players, { expansions: room.expansions || [] });
    room.status = 'playing';
    room.statsRecorded = false;
    room.aiParticipated = room.players.some((p) => p.isBot);
    room.matchStartedAt = Date.now();
    room.lastActiveAt = Date.now();

    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    this.scheduleBotIfNeeded(room);
    return { ok: true };
  }

  returnToWaiting(clientId) {
    const code = this.clientRoom.get(clientId);
    const room = code ? this.rooms.get(code) : null;
    if (!room) return { ok: false, error: '未加入房间' };
    if (room.hostId !== clientId) return { ok: false, error: '只有房主可以发起再来一局' };

    this.clearBotTimer(room);
    room.status = 'waiting';
    room.game = null;
    room.statsRecorded = false;
    room.players = room.players.filter((p) => p.isBot || p.online);
    for (const p of room.players) {
      if (!p.isBot && p.autoBot) {
        p.autoBot = false;
        p.name = p.baseName || p.name;
      }
    }
    room.lastActiveAt = Date.now();
    this.pushChat(room, '系统', '已返回房间等待室，准备开启新一局');
    this.broadcastRoom(room);
    this.broadcastLobbyToAllFreeClients();
    return { ok: true };
  }

  handleGameAction(clientId, action) {
    const code = this.clientRoom.get(clientId);
    const room = code ? this.rooms.get(code) : null;
    if (!room || room.status !== 'playing' || !room.game) {
      return { ok: false, error: '对局未在进行中' };
    }

    const res = applyAction(room.game, clientId, action);
    if (!res.ok) return res;

    room.lastActiveAt = Date.now();
    this.checkFinishedAndRecord(room);
    this.broadcastRoom(room);
    this.scheduleBotIfNeeded(room);
    return { ok: true };
  }

  handleChat(clientId, text) {
    const code = this.clientRoom.get(clientId);
    const room = code ? this.rooms.get(code) : null;
    if (!room) return;
    const member = room.players.find((p) => p.id === clientId);
    const clean = String(text || '').replace(/[\r\n]/g, ' ').trim().slice(0, 120);
    if (!member || !clean) return;
    this.pushChat(room, member.name, clean);
    room.lastActiveAt = Date.now();
    this.broadcastRoom(room);
  }

  checkFinishedAndRecord(room) {
    if (room.game && room.game.status === 'finished') {
      room.status = 'finished';
      this.clearBotTimer(room);
      if (!room.statsRecorded) {
        room.statsRecorded = true;
        const memberById = new Map(room.players.map((m) => [m.id, m]));
        const hasAi = Boolean(room.aiParticipated) || room.players.some((p) => p.isBot || p.autoBot);
        const humanMembers = room.players.filter((p) => !p.isBot && !p.autoBot);

        // 本地榜单仅统计纯真人对局
        if (!hasAi && humanMembers.length >= 2) {
          const enriched = (room.game.rankings || []).map((r) => {
            const member = memberById.get(r.id);
            return {
              ...r,
              accountKey: member && member.userId ? `opy:${member.userId}` : '',
              username: member && member.username ? member.username : ''
            };
          });
          if (this.stats) {
            this.stats.recordGame(enriched);
          }
        }

        // OpenPlayYard 平台胜率：只要开局有 >=2 名已登录真人玩家，无论是否有 AI 补位或中途 AI 接管均按原真人账号记账
        const opyPlayers = [];
        for (const r of (room.game.rankings || [])) {
          const member = memberById.get(r.id);
          const uid = member?.userId ? String(member.userId).trim() : '';
          if (/^\d+$/.test(uid)) {
            opyPlayers.push({
              user_id: uid,
              is_winner: Boolean(r.isWinner),
              score: Number(r.score) || 0,
              is_bot: false
            });
          }
        }
        if (opyPlayers.length >= 2) {
          reportOpenPlayYardMatch({
            match_id: `forest-shuffle:${room.code}:${room.matchStartedAt || Date.now()}`,
            game_slug: 'forest-shuffle',
            has_ai: hasAi,
            players: opyPlayers
          });
        }
      }
      this.broadcastLobbyToAllFreeClients();
    }
  }

  scheduleBotIfNeeded(room) {
    this.clearBotTimer(room);
    if (!room || room.status !== 'playing' || !room.game || room.game.status !== 'playing') return;

    const anyOnlineHuman = room.players.some((p) => !p.isBot && p.online);
    if (!anyOnlineHuman) return;

    const game = room.game;
    if (game.phase === 'mulligan') {
      const pendingBot = game.players.find((p) => p.isBot && p.mulliganEligible && !p.mulliganDone);
      if (!pendingBot) return;
      room.botTimer = setTimeout(() => {
        room.botTimer = null;
        if (!this.rooms.has(room.code) || !room.game || room.game.phase !== 'mulligan') return;
        applyAction(room.game, pendingBot.id, { type: 'MULLIGAN', redraw: true });
        this.broadcastRoom(room);
        this.scheduleBotIfNeeded(room);
      }, 600);
      return;
    }

    const active = game.players[game.currentPlayerIndex];
    if (!active || !active.isBot) return;

    room.botTimer = setTimeout(() => {
      room.botTimer = null;
      if (!this.rooms.has(room.code) || room.status !== 'playing' || !room.game) return;
      const cur = room.game.players[room.game.currentPlayerIndex];
      if (!cur || !cur.isBot || room.game.status !== 'playing') return;

      const decision = decideBotAction(room.game);
      if (decision) {
        const res = applyAction(room.game, cur.id, decision);
        if (!res.ok) {
          // Fallback: draw from deck or skip pending
          if (room.game.turnState.pending.length > 0) {
            applyAction(room.game, cur.id, { type: 'SKIP_PENDING' });
          } else {
            applyAction(room.game, cur.id, { type: 'DRAW_CARD', source: 'deck' });
          }
        }
      }
      room.lastActiveAt = Date.now();
      this.checkFinishedAndRecord(room);
      this.broadcastRoom(room);
      this.scheduleBotIfNeeded(room);
    }, this.botThinkMs);
  }

  destroyRoom(code, opts = { broadcastLobby: true }) {
    const room = this.rooms.get(code);
    if (!room) return;
    this.clearBotTimer(room);
    this.clearAllOfflineTimer(room);
    for (const t of room.disconnectTimers.values()) clearTimeout(t);
    room.disconnectTimers.clear();
    for (const p of room.players) {
      if (!p.isBot && this.clientRoom.get(p.id) === code) {
        this.clientRoom.delete(p.id);
      }
    }
    this.rooms.delete(code);
    if (opts.broadcastLobby) this.broadcastLobbyToAllFreeClients();
  }

  cleanupStaleRooms() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      if (now - room.lastActiveAt > this.maxIdleMs) {
        this.destroyRoom(code, { broadcastLobby: true });
      }
    }
  }
}

module.exports = { RoomManager };
