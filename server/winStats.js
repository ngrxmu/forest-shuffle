const fs = require('fs');
const path = require('path');

function resolveDefaultStatsPath() {
  const dataDir =
    process.env.FOREST_SHUFFLE_DATA_DIR ||
    process.env.STATE_DIRECTORY ||
    path.join(__dirname, '..', 'data');
  return path.join(dataDir, 'win-stats.json');
}

class WinStats {
  constructor(filePath) {
    this.filePath = filePath || resolveDefaultStatsPath();
  }

  ensureDir() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
  }

  read() {
    try {
      if (!fs.existsSync(this.filePath)) return [];
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      const map = raw && typeof raw === 'object' ? raw : {};
      return Object.entries(map)
        .map(([key, rec]) => {
          const wins = Number(rec.wins) || 0;
          const games = Number(rec.games) || 0;
          const bestScore = Number(rec.bestScore) || 0;
          const displayName = (typeof rec.name === 'string' && rec.name.trim()) ? rec.name.trim() : key;
          return {
            name: displayName,
            username: typeof rec.username === 'string' ? rec.username : '',
            wins,
            games,
            bestScore,
            winRate: games > 0 ? Math.round((wins / games) * 100) : 0
          };
        })
        .sort((a, b) => b.wins - a.wins || b.bestScore - a.bestScore || a.name.localeCompare(b.name));
    } catch {
      return [];
    }
  }

  recordGame(rankings) {
    if (!Array.isArray(rankings) || rankings.length === 0) return;
    try {
      this.ensureDir();
      let map = {};
      if (fs.existsSync(this.filePath)) {
        try {
          map = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) || {};
        } catch {
          map = {};
        }
      }
      for (const r of rankings) {
        if (r.isBot) continue;
        const displayName = String(r.name || '').replace(/\(AI托管中\)$/, '').trim();
        const key = (typeof r.accountKey === 'string' && r.accountKey.trim())
          ? r.accountKey.trim()
          : displayName;
        if (!key || !displayName) continue;
        if (!map[key]) {
          map[key] = { name: displayName, username: r.username || '', wins: 0, games: 0, bestScore: 0 };
        } else {
          map[key].name = displayName;
          if (r.username) map[key].username = r.username;
        }
        map[key].games += 1;
        if (r.isWinner) map[key].wins += 1;
        if ((r.score || 0) > (map[key].bestScore || 0)) {
          map[key].bestScore = r.score || 0;
        }
      }
      fs.writeFileSync(this.filePath, JSON.stringify(map, null, 2), 'utf8');
    } catch (err) {
      console.error('[ForestShuffle] Failed to save win stats:', err.message);
    }
  }
}

module.exports = { WinStats, resolveDefaultStatsPath };
