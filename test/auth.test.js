const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { WebSocket } = require('ws');
const { createServer, extractProxyAuth } = require('../server/index');
const { WinStats } = require('../server/winStats');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function connectWs(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers });
    const inbox = [];
    ws.on('message', (raw) => {
      inbox.push(JSON.parse(raw.toString('utf8')));
    });
    ws.on('open', () => resolve({ ws, inbox }));
    ws.on('error', reject);
  });
}

async function run() {
  console.log('=== 1. 校验 OpenPlayYard 代理鉴权头解析与确定性 clientId ===');
  const nick = '南宫小瑞_OpenPlayYard_森森不息';
  const authHeaders = {
    'X-OPY-User-Id': '42',
    'X-OPY-Username': 'ngr',
    'X-OPY-Nickname': encodeURIComponent(nick),
    'X-OPY-Role': 'admin'
  };
  const parsed = extractProxyAuth({
    headers: {
      'x-opy-user-id': '42',
      'x-opy-username': 'ngr',
      'x-opy-nickname': encodeURIComponent(nick),
      'x-opy-role': 'admin'
    }
  });
  assert.ok(parsed);
  assert.strictEqual(parsed.provider, 'openplayyard');
  assert.strictEqual(parsed.userId, '42');
  assert.strictEqual(parsed.username, 'ngr');
  assert.strictEqual(parsed.nickname, nick);
  assert.strictEqual(parsed.role, 'admin');
  assert.strictEqual(parsed.clientId.length, 32);

  console.log('=== 2. 校验 TRUST_PROXY_AUTH=1 下 /api/me、WS 身份绑定与跨设备重连 ===');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'forest-shuffle-auth-test-'));
  const statsPath = path.join(tmpDir, 'win-stats.json');
  const srv = createServer({
    trustProxyAuth: true,
    heartbeatIntervalMs: 0,
    statsFilePath: statsPath,
    roomManagerOptions: { cleanupIntervalMs: 600000, botThinkMs: 20 }
  });

  try {
    const addr = await srv.start(0, '127.0.0.1');
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    // /api/me returns OpenPlayYard identity
    const meRes = await fetch(`${baseUrl}/api/me`, { headers: authHeaders });
    assert.strictEqual(meRes.status, 200);
    const meJson = await meRes.json();
    assert.deepStrictEqual(meJson, {
      ok: true,
      authenticated: true,
      provider: 'openplayyard',
      user: {
        id: '42',
        username: 'ngr',
        nickname: nick,
        role: 'admin',
        clientId: parsed.clientId
      }
    });

    // WS ignores client-forged clientId and name, binds to OpenPlayYard identity
    const c1 = await connectWs(wsUrl, authHeaders);
    c1.ws.send(JSON.stringify({ type: 'HELLO', clientId: 'fake-client-1' }));
    await sleep(40);

    assert.strictEqual(c1.inbox[0].type, 'WELCOME');
    assert.strictEqual(c1.inbox[0].clientId, parsed.clientId);
    assert.strictEqual(c1.inbox[0].authProvider, 'openplayyard');
    assert.strictEqual(c1.inbox[0].username, 'ngr');
    assert.strictEqual(c1.inbox[0].nickname, nick);
    assert.strictEqual(c1.inbox[1].type, 'LOBBY_LIST');

    c1.ws.send(JSON.stringify({ type: 'CREATE_ROOM', name: '伪造昵称', expansions: [] }));
    await sleep(40);
    const roomMsg = c1.inbox.find((m) => m.type === 'ROOM_STATE');
    assert.ok(roomMsg, 'Expected ROOM_STATE after CREATE_ROOM');
    assert.strictEqual(roomMsg.room.hostId, parsed.clientId);
    assert.strictEqual(roomMsg.room.players[0].name, nick);
    assert.strictEqual(roomMsg.room.players[0].opyUsername, 'ngr');
    assert.strictEqual('userId' in roomMsg.room.players[0], false, 'Private userId must not leak in room broadcasts');
    const roomCode = roomMsg.room.code;

    // Second device with same OpenPlayYard account (different forged clientId) reclaims seat
    const c2 = await connectWs(wsUrl, authHeaders);
    c2.ws.send(JSON.stringify({ type: 'HELLO', clientId: 'fake-client-2' }));
    await sleep(50);

    assert.strictEqual(c2.inbox[0].type, 'WELCOME');
    assert.strictEqual(c2.inbox[0].clientId, parsed.clientId);
    const rejoinedRoom = c2.inbox.find((m) => m.type === 'ROOM_STATE');
    assert.ok(rejoinedRoom, 'Second connection with same OPY user should rejoin room');
    assert.strictEqual(rejoinedRoom.room.code, roomCode);
    assert.ok(c1.inbox.some((m) => m.type === 'REPLACED'), 'Old connection should receive REPLACED');

    c2.ws.close();
    await sleep(20);
  } finally {
    await srv.close();
  }

  console.log('=== 3. 校验 WinStats 按 OpenPlayYard 账号聚合与兼容旧格式 ===');
  const wsStats = new WinStats(statsPath);
  wsStats.recordGame([
    { name: '旧昵称', accountKey: 'opy:42', username: 'ngr', isBot: false, isWinner: true, score: 120 },
    { name: 'AI Bot', isBot: true, isWinner: false, score: 90 }
  ]);
  wsStats.recordGame([
    { name: '新昵称', accountKey: 'opy:42', username: 'ngr', isBot: false, isWinner: false, score: 155 }
  ]);
  const rows = wsStats.read();
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].name, '新昵称');
  assert.strictEqual(rows[0].username, 'ngr');
  assert.strictEqual(rows[0].wins, 1);
  assert.strictEqual(rows[0].games, 2);
  assert.strictEqual(rows[0].bestScore, 155);
  assert.strictEqual(rows[0].winRate, 50);

  fs.rmSync(tmpDir, { recursive: true, force: true });

  console.log('=== 4. 校验起手重抽洗回牌库（不永久移除）与仅统计纯真人对局 ===');
  const { createGame, applyAction } = require('../server/engine');
  const gMulligan = createGame([
    { id: 'u1', name: 'P1', username: 'p1', isBot: false },
    { id: 'u2', name: 'P2', username: 'p2', isBot: false }
  ], { keepOrder: true });
  // 强制模拟 P1 起手无树重抽
  gMulligan.phase = 'mulligan';
  gMulligan.rawDeck = gMulligan.deck.filter((c) => c.kind !== 'winter');
  gMulligan.deck = [];
  gMulligan.players[0].mulliganEligible = true;
  gMulligan.players[0].mulliganDone = false;
  gMulligan.players[1].mulliganEligible = false;
  gMulligan.players[1].mulliganDone = true;
  const removedBefore = gMulligan.removedCount;
  const rawBefore = gMulligan.rawDeck.length;
  const mRes = applyAction(gMulligan, 'u1', { type: 'MULLIGAN', redraw: true });
  assert.strictEqual(mRes.ok, true);
  assert.strictEqual(gMulligan.removedCount, removedBefore, 'Mulligan must return cards to deck, not remove them');
  assert.strictEqual(gMulligan.deck.length, rawBefore + 3, 'Finalized deck must preserve returned cards + 3 winter cards');

  console.log('🎉 ALL OPENPLAYYARD AUTH TESTS PASSED!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
