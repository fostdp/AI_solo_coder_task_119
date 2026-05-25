const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const PORT = 3001;

const PLAYERS_FILE = './players.json';
const CLASSIC_SCORES_FILE = './classic_scores.json';
const DAILY_SCORES_FILE = './daily_scores.json';

const SKINS = {
  players: [
    { id: 'default', name: '经典棋子', color: '#2C3E50', cost: 0, unlocked: true },
    { id: 'red', name: '火焰棋子', color: '#E74C3C', cost: 50, unlocked: false },
    { id: 'blue', name: '冰霜棋子', color: '#3498DB', cost: 50, unlocked: false },
    { id: 'green', name: '自然棋子', color: '#27AE60', cost: 50, unlocked: false },
    { id: 'gold', name: '黄金棋子', color: '#F39C12', cost: 100, unlocked: false },
    { id: 'purple', name: '神秘棋子', color: '#9B59B6', cost: 100, unlocked: false },
    { id: 'rainbow', name: '彩虹棋子', color: 'rainbow', cost: 200, unlocked: false },
    { id: 'ninja', name: '忍者棋子', color: '#1a1a2e', cost: 150, unlocked: false }
  ],
  platforms: [
    { id: 'default', name: '经典平台', colors: ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F'], cost: 0, unlocked: true },
    { id: 'ocean', name: '海洋平台', colors: ['#0077B6', '#00B4D8', '#90E0EF', '#48CAE4', '#023E8A'], cost: 80, unlocked: false },
    { id: 'forest', name: '森林平台', colors: ['#2D6A4F', '#40916C', '#52B788', '#74C69D', '#95D5B2'], cost: 80, unlocked: false },
    { id: 'sunset', name: '日落平台', colors: ['#FF6B35', '#F7C59F', '#EFEFD0', '#2EC4B6', '#CB997E'], cost: 100, unlocked: false },
    { id: 'neon', name: '霓虹平台', colors: ['#FF006E', '#8338EC', '#3A86FF', '#FB5607', '#FFBE0B'], cost: 150, unlocked: false },
    { id: 'mono', name: '黑白平台', colors: ['#000000', '#333333', '#666666', '#999999', '#CCCCCC'], cost: 100, unlocked: false }
  ]
};

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function loadJSON(file) {
  try {
    if (fs.existsSync(file)) {
      const data = fs.readFileSync(file, 'utf8');
      return JSON.parse(data);
    }
  } catch (e) {
    console.error(`读取文件失败 ${file}:`, e);
  }
  return [];
}

function saveJSON(file, data) {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error(`保存文件失败 ${file}:`, e);
  }
}

function getOrCreatePlayer(playerName) {
  const players = loadJSON(PLAYERS_FILE);
  let player = players.find(p => p.name.toLowerCase() === playerName.toLowerCase());
  
  if (!player) {
    player = {
      id: Date.now(),
      name: playerName,
      totalScore: 0,
      unlockedSkins: {
        players: ['default'],
        platforms: ['default']
      },
      selectedSkin: {
        player: 'default',
        platform: 'default'
      },
      createdAt: new Date().toISOString()
    };
    players.push(player);
    saveJSON(PLAYERS_FILE, players);
  }
  
  return player;
}

function updatePlayer(playerName, updates) {
  const players = loadJSON(PLAYERS_FILE);
  const index = players.findIndex(p => p.name.toLowerCase() === playerName.toLowerCase());
  
  if (index !== -1) {
    players[index] = { ...players[index], ...updates };
    saveJSON(PLAYERS_FILE, players);
    return players[index];
  }
  return null;
}

function getDailySeed() {
  const today = new Date();
  const dateStr = today.getFullYear() + '-' + 
                   String(today.getMonth() + 1).padStart(2, '0') + '-' + 
                   String(today.getDate()).padStart(2, '0');
  return crypto.createHash('md5').update(dateStr + 'jump_game_salt').digest('hex');
}

function getTodayDateStr() {
  const today = new Date();
  return today.getFullYear() + '-' + 
         String(today.getMonth() + 1).padStart(2, '0') + '-' + 
         String(today.getDate()).padStart(2, '0');
}

app.get('/api/skins', (req, res) => {
  res.json(SKINS);
});

app.get('/api/player/:name', (req, res) => {
  const playerName = decodeURIComponent(req.params.name);
  const player = getOrCreatePlayer(playerName);
  res.json(player);
});

app.post('/api/player/buy-skin', (req, res) => {
  const { playerName, skinType, skinId } = req.body;
  
  if (!playerName || !skinType || !skinId) {
    return res.status(400).json({ error: '缺失必要参数' });
  }
  
  const skinList = skinType === 'player' ? SKINS.players : SKINS.platforms;
  const skin = skinList.find(s => s.id === skinId);
  
  if (!skin) {
    return res.status(404).json({ error: '皮肤不存在' });
  }
  
  const players = loadJSON(PLAYERS_FILE);
  let player = players.find(p => p.name.toLowerCase() === playerName.toLowerCase());
  
  if (!player) {
    return res.status(404).json({ error: '玩家不存在' });
  }
  
  if (player.unlockedSkins[skinType === 'player' ? 'players' : 'platforms'].includes(skinId)) {
    return res.status(400).json({ error: '已经拥有该皮肤' });
  }
  
  if (player.totalScore < skin.cost) {
    return res.status(400).json({ error: '分数不足', need: skin.cost, have: player.totalScore });
  }
  
  player.totalScore -= skin.cost;
  player.unlockedSkins[skinType === 'player' ? 'players' : 'platforms'].push(skinId);
  
  saveJSON(PLAYERS_FILE, players);
  res.json({ success: true, player });
});

app.post('/api/player/select-skin', (req, res) => {
  const { playerName, skinType, skinId } = req.body;
  
  if (!playerName || !skinType || !skinId) {
    return res.status(400).json({ error: '缺失必要参数' });
  }
  
  const players = loadJSON(PLAYERS_FILE);
  let player = players.find(p => p.name.toLowerCase() === playerName.toLowerCase());
  
  if (!player) {
    return res.status(404).json({ error: '玩家不存在' });
  }
  
  const skinKey = skinType === 'player' ? 'players' : 'platforms';
  if (!player.unlockedSkins[skinKey].includes(skinId)) {
    return res.status(400).json({ error: '未解锁该皮肤' });
  }
  
  player.selectedSkin[skinType] = skinId;
  saveJSON(PLAYERS_FILE, players);
  res.json({ success: true, player });
});

app.post('/api/score/classic', (req, res) => {
  const { playerName, score, perfectCombo } = req.body;
  
  if (!playerName || score === undefined || perfectCombo === undefined) {
    return res.status(400).json({ error: '缺失必要参数' });
  }

  const scores = loadJSON(CLASSIC_SCORES_FILE);
  const newScore = {
    id: Date.now(),
    player_name: playerName,
    score: score,
    perfect_combo: perfectCombo,
    mode: 'classic',
    created_at: new Date().toISOString()
  };
  
  scores.push(newScore);
  saveJSON(CLASSIC_SCORES_FILE, scores);
  
  const players = loadJSON(PLAYERS_FILE);
  let player = players.find(p => p.name.toLowerCase() === playerName.toLowerCase());
  if (player) {
    player.totalScore += score;
    saveJSON(PLAYERS_FILE, players);
  }
  
  res.json({ id: newScore.id, success: true, totalScore: player ? player.totalScore : score });
});

app.post('/api/score/daily', (req, res) => {
  const { playerName, score, perfectCombo } = req.body;
  
  if (!playerName || score === undefined || perfectCombo === undefined) {
    return res.status(400).json({ error: '缺失必要参数' });
  }

  const today = getTodayDateStr();
  const dailyScores = loadJSON(DAILY_SCORES_FILE);
  
  let todayData = dailyScores.find(d => d.date === today);
  if (!todayData) {
    todayData = { date: today, scores: [] };
    dailyScores.push(todayData);
  }
  
  const existingIndex = todayData.scores.findIndex(
    s => s.player_name.toLowerCase() === playerName.toLowerCase()
  );
  
  const newScore = {
    id: Date.now(),
    player_name: playerName,
    score: score,
    perfect_combo: perfectCombo,
    created_at: new Date().toISOString()
  };
  
  if (existingIndex !== -1) {
    if (score > todayData.scores[existingIndex].score) {
      todayData.scores[existingIndex] = newScore;
    }
  } else {
    todayData.scores.push(newScore);
  }
  
  saveJSON(DAILY_SCORES_FILE, dailyScores);
  
  const players = loadJSON(PLAYERS_FILE);
  let player = players.find(p => p.name.toLowerCase() === playerName.toLowerCase());
  if (player) {
    player.totalScore += score;
    saveJSON(PLAYERS_FILE, players);
  }
  
  res.json({ id: newScore.id, success: true, isNewRecord: existingIndex === -1 || score > todayData.scores[existingIndex]?.score, totalScore: player ? player.totalScore : score });
});

app.get('/api/leaderboard/classic', (req, res) => {
  const limit = parseInt(req.query.limit) || 10;
  
  const scores = loadJSON(CLASSIC_SCORES_FILE);
  scores.sort((a, b) => b.score - a.score);
  const leaderboard = scores.slice(0, limit);
  
  res.json(leaderboard);
});

app.get('/api/leaderboard/daily', (req, res) => {
  const limit = parseInt(req.query.limit) || 10;
  const today = getTodayDateStr();
  
  const dailyScores = loadJSON(DAILY_SCORES_FILE);
  let todayData = dailyScores.find(d => d.date === today);
  
  if (!todayData) {
    return res.json([]);
  }
  
  todayData.scores.sort((a, b) => b.score - a.score);
  const leaderboard = todayData.scores.slice(0, limit);
  
  res.json({ date: today, scores: leaderboard });
});

app.get('/api/daily-seed', (req, res) => {
  res.json({ 
    seed: getDailySeed(), 
    date: getTodayDateStr() 
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
  console.log(`每日种子: ${getDailySeed()}`);
});
