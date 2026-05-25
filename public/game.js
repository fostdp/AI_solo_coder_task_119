const CONFIG = {
  PLATFORM_MIN_WIDTH: 60,
  PLATFORM_MAX_WIDTH: 120,
  PLATFORM_HEIGHT: 40,
  PLATFORM_MIN_DISTANCE: 80,
  PLATFORM_MAX_DISTANCE: 200,
  PLAYER_WIDTH: 30,
  PLAYER_HEIGHT: 50,
  GRAVITY: 0.4,
  MAX_CHARGE_TIME: 2000,
  MAX_JUMP_VX: 10,
  MAX_JUMP_VY: 12,
  PERFECT_RADIUS: 15,
  SQUASH_FACTOR: 0.6,
  BOUNCE_FACTOR: 1.3
};

const SKINS = {
  players: [
    { id: 'default', name: '经典棋子', color: '#2C3E50', cost: 0 },
    { id: 'red', name: '火焰棋子', color: '#E74C3C', cost: 50 },
    { id: 'blue', name: '冰霜棋子', color: '#3498DB', cost: 50 },
    { id: 'green', name: '自然棋子', color: '#27AE60', cost: 50 },
    { id: 'gold', name: '黄金棋子', color: '#F39C12', cost: 100 },
    { id: 'purple', name: '神秘棋子', color: '#9B59B6', cost: 100 },
    { id: 'rainbow', name: '彩虹棋子', color: 'rainbow', cost: 200 },
    { id: 'ninja', name: '忍者棋子', color: '#1a1a2e', cost: 150 }
  ],
  platforms: [
    { id: 'default', name: '经典平台', colors: ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F'], cost: 0 },
    { id: 'ocean', name: '海洋平台', colors: ['#0077B6', '#00B4D8', '#90E0EF', '#48CAE4', '#023E8A'], cost: 80 },
    { id: 'forest', name: '森林平台', colors: ['#2D6A4F', '#40916C', '#52B788', '#74C69D', '#95D5B2'], cost: 80 },
    { id: 'sunset', name: '日落平台', colors: ['#FF6B35', '#F7C59F', '#EFEFD0', '#2EC4B6', '#CB997E'], cost: 100 },
    { id: 'neon', name: '霓虹平台', colors: ['#FF006E', '#8338EC', '#3A86FF', '#FB5607', '#FFBE0B'], cost: 150 },
    { id: 'mono', name: '黑白平台', colors: ['#000000', '#333333', '#666666', '#999999', '#CCCCCC'], cost: 100 }
  ]
};

class SeededRandom {
  constructor(seed) {
    this.seed = this.hashCode(seed);
  }
  
  hashCode(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash);
  }
  
  next() {
    this.seed = (this.seed * 9301 + 49297) % 233280;
    return this.seed / 233280;
  }
  
  nextInt(min, max) {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }
}

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.resize();
    
    this.state = 'menu';
    this.mode = 'classic';
    this.score = 0;
    this.perfectCombo = 0;
    this.maxPerfectCombo = 0;
    
    this.currentPlayer = '玩家1';
    this.playerData = null;
    this.selectedPlayerSkin = 'default';
    this.selectedPlatformSkin = 'default';
    
    this.twoPlayerMode = {
      enabled: false,
      player1: { name: '玩家1', score: 0, failed: false },
      player2: { name: '玩家2', score: 0, failed: false },
      currentTurn: 1
    };
    
    this.dailySeed = null;
    this.random = null;
    
    this.platforms = [];
    this.currentPlatformIndex = 0;
    this.player = null;
    
    this.isCharging = false;
    this.chargeStartTime = 0;
    this.chargePower = 0;
    
    this.camera = { x: 0, y: 0 };
    this.targetCamera = { x: 0, y: 0 };
    
    this.animationId = null;
    
    this.init();
  }
  
  async init() {
    await this.loadDailySeed();
    this.initEvents();
    this.initUI();
  }
  
  async loadDailySeed() {
    try {
      const response = await fetch('/api/daily-seed');
      const data = await response.json();
      this.dailySeed = data.seed;
    } catch (e) {
      console.error('获取每日种子失败:', e);
      this.dailySeed = 'default_seed_' + Date.now();
    }
  }
  
  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }
  
  initEvents() {
    window.addEventListener('resize', () => this.resize());
    
    const startCharging = (e) => {
      if (this.state !== 'playing' || this.player?.isJumping) return;
      if (e.cancelable) e.preventDefault();
      this.startCharging();
    };
    
    const stopCharging = (e) => {
      if (this.state !== 'playing' || !this.isCharging) return;
      if (e.cancelable) e.preventDefault();
      this.stopCharging();
    };
    
    this.canvas.addEventListener('mousedown', startCharging);
    this.canvas.addEventListener('mouseup', stopCharging);
    this.canvas.addEventListener('mouseleave', stopCharging);
    this.canvas.addEventListener('touchstart', startCharging, { passive: false });
    this.canvas.addEventListener('touchend', stopCharging, { passive: false });
    this.canvas.addEventListener('touchmove', (e) => {
      if (this.state === 'playing' && e.cancelable) e.preventDefault();
    }, { passive: false });
  }
  
  initUI() {
    document.getElementById('btn-classic').addEventListener('click', () => this.startGameMode('classic'));
    document.getElementById('btn-daily').addEventListener('click', () => this.startGameMode('daily'));
    document.getElementById('btn-twoplayer').addEventListener('click', () => this.showTwoPlayerSetup());
    document.getElementById('btn-shop').addEventListener('click', () => this.showShop());
    document.getElementById('btn-leaderboard').addEventListener('click', () => this.showLeaderboard());
    
    document.getElementById('btn-start-2p').addEventListener('click', () => this.startTwoPlayerMode());
    document.getElementById('btn-back-2p').addEventListener('click', () => this.showMainMenu());
    
    document.getElementById('btn-restart').addEventListener('click', () => this.restartGame());
    document.getElementById('btn-gameover-menu').addEventListener('click', () => this.showMainMenu());
    document.getElementById('btn-gameover-shop').addEventListener('click', () => this.showShop());
    document.getElementById('btn-gameover-leaderboard').addEventListener('click', () => this.showLeaderboard());
    
    document.getElementById('btn-shop-back').addEventListener('click', () => this.returnFromShop());
    document.getElementById('btn-leaderboard-back').addEventListener('click', () => this.returnFromLeaderboard());
    
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => this.switchShopTab(btn.dataset.tab));
    });
    
    document.querySelectorAll('.lb-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => this.switchLeaderboardTab(btn.dataset.type));
    });
  }
  
  async loadPlayerData(playerName) {
    try {
      const response = await fetch(`/api/player/${encodeURIComponent(playerName)}`);
      this.playerData = await response.json();
      this.selectedPlayerSkin = this.playerData.selectedSkin?.player || 'default';
      this.selectedPlatformSkin = this.playerData.selectedSkin?.platform || 'default';
      this.updateTotalScoreDisplay();
    } catch (e) {
      console.error('加载玩家数据失败:', e);
      this.playerData = { totalScore: 0, unlockedSkins: { players: ['default'], platforms: ['default'] } };
    }
  }
  
  updateTotalScoreDisplay() {
    if (this.playerData) {
      document.getElementById('total-score-display').textContent = `💰 ${this.playerData.totalScore}`;
      document.getElementById('player-name-display').textContent = this.currentPlayer;
    }
  }
  
  startGameMode(mode) {
    this.mode = mode;
    this.twoPlayerMode.enabled = false;
    
    const nameInput = document.getElementById('player-name-main');
    this.currentPlayer = nameInput.value.trim() || '玩家1';
    
    this.hideAllScreens();
    this.loadPlayerData(this.currentPlayer).then(() => {
      this.startGame();
    });
  }
  
  showTwoPlayerSetup() {
    this.hideAllScreens();
    document.getElementById('two-player-setup').classList.add('active');
  }
  
  startTwoPlayerMode() {
    const p1Name = document.getElementById('player1-name').value.trim() || '玩家1';
    const p2Name = document.getElementById('player2-name').value.trim() || '玩家2';
    
    this.mode = 'classic';
    this.twoPlayerMode.enabled = true;
    this.twoPlayerMode.player1 = { name: p1Name, score: 0, failed: false };
    this.twoPlayerMode.player2 = { name: p2Name, score: 0, failed: false };
    this.twoPlayerMode.currentTurn = 1;
    
    this.currentPlayer = p1Name;
    
    this.hideAllScreens();
    this.startGame();
  }
  
  startGame() {
    this.score = 0;
    this.perfectCombo = 0;
    this.maxPerfectCombo = 0;
    this.state = 'playing';
    
    document.getElementById('score-display').style.display = 'block';
    document.getElementById('combo-display').style.display = 'block';
    document.getElementById('power-bar-container').style.display = 'block';
    document.getElementById('player-info').style.display = 'flex';
    
    if (this.twoPlayerMode.enabled) {
      document.getElementById('two-player-scores').classList.remove('hidden');
      document.getElementById('p1-score').textContent = '0';
      document.getElementById('p2-score').textContent = '0';
      this.currentPlayer = this.twoPlayerMode.currentTurn === 1 ? 
        this.twoPlayerMode.player1.name : this.twoPlayerMode.player2.name;
    } else {
      document.getElementById('two-player-scores').classList.add('hidden');
    }
    
    document.getElementById('mode-label').classList.remove('hidden');
    document.getElementById('mode-text').textContent = 
      this.mode === 'daily' ? '📅 每日挑战' : 
      (this.twoPlayerMode.enabled ? '👥 双人对战' : '🎮 经典模式');
    
    this.updateScoreDisplay();
    
    if (this.mode === 'daily') {
      this.random = new SeededRandom(this.dailySeed);
    } else {
      this.random = null;
    }
    
    this.generateInitialPlatforms();
    this.createPlayer();
    
    this.camera = { x: 0, y: 0 };
    this.targetCamera = { x: 0, y: 0 };
    
    if (this.twoPlayerMode.enabled) {
      this.showTurnIndicator();
    }
    
    this.animate();
  }
  
  showTurnIndicator() {
    const indicator = document.getElementById('turn-display');
    const text = document.getElementById('current-turn');
    text.textContent = `${this.currentPlayer} 回合`;
    indicator.classList.remove('hidden');
    
    setTimeout(() => {
      indicator.classList.add('hidden');
    }, 2000);
  }
  
  getRandom() {
    if (this.random) {
      return this.random.next();
    }
    return Math.random();
  }
  
  getRandomInt(min, max) {
    if (this.random) {
      return this.random.nextInt(min, max);
    }
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }
  
  generateInitialPlatforms() {
    this.platforms = [];
    this.currentPlatformIndex = 0;
    
    const firstPlatform = this.createPlatform(
      this.canvas.width / 3,
      this.canvas.height / 2,
      CONFIG.PLATFORM_MAX_WIDTH
    );
    this.platforms.push(firstPlatform);
    
    for (let i = 0; i < 5; i++) {
      this.generateNextPlatform();
    }
  }
  
  createPlatform(x, y, width) {
    const skin = SKINS.platforms.find(s => s.id === this.selectedPlatformSkin) || SKINS.platforms[0];
    const colors = skin.colors;
    const colorIndex = this.platforms.length % colors.length;
    
    return {
      x: x,
      y: y,
      width: width,
      height: CONFIG.PLATFORM_HEIGHT,
      color: colors[colorIndex],
      skinId: this.selectedPlatformSkin
    };
  }
  
  generateNextPlatform() {
    const lastPlatform = this.platforms[this.platforms.length - 1];
    const direction = this.getRandom() > 0.5 ? 1 : -1;
    
    const gap = CONFIG.PLATFORM_MIN_DISTANCE + 
      this.getRandom() * (CONFIG.PLATFORM_MAX_DISTANCE - CONFIG.PLATFORM_MIN_DISTANCE);
    
    const width = CONFIG.PLATFORM_MIN_WIDTH + 
      this.getRandom() * (CONFIG.PLATFORM_MAX_WIDTH - CONFIG.PLATFORM_MIN_WIDTH);
    const yOffset = (this.getRandom() - 0.5) * 80;
    
    let newX;
    if (direction > 0) {
      newX = lastPlatform.x + lastPlatform.width + gap;
    } else {
      newX = lastPlatform.x - gap - width;
    }
    
    const newPlatform = this.createPlatform(
      newX,
      Math.max(150, Math.min(this.canvas.height - 200, lastPlatform.y + yOffset)),
      width
    );
    
    this.platforms.push(newPlatform);
  }
  
  createPlayer() {
    const platform = this.platforms[this.currentPlatformIndex];
    this.player = {
      x: platform.x + platform.width / 2,
      y: platform.y,
      vx: 0,
      vy: 0,
      width: CONFIG.PLAYER_WIDTH,
      height: CONFIG.PLAYER_HEIGHT,
      squashY: 1,
      squashX: 1,
      isJumping: false,
      rotation: 0
    };
  }
  
  startCharging() {
    if (this.player.isJumping) return;
    
    this.isCharging = true;
    this.chargeStartTime = Date.now();
    this.chargePower = 0;
    
    document.getElementById('power-bar-container').classList.add('active');
  }
  
  stopCharging() {
    if (!this.isCharging) return;
    
    this.isCharging = false;
    document.getElementById('power-bar-container').classList.remove('active');
    
    const powerPercent = Math.min(this.chargePower / 100, 1);
    
    if (powerPercent > 0.1) {
      this.jump(powerPercent);
    }
  }
  
  jump(powerPercent) {
    this.player.isJumping = true;
    
    const nextPlatform = this.platforms[this.currentPlatformIndex + 1];
    const dx = nextPlatform.x + nextPlatform.width / 2 - this.player.x;
    
    const direction = dx > 0 ? 1 : -1;
    this.player.vx = powerPercent * CONFIG.MAX_JUMP_VX * direction;
    this.player.vy = -powerPercent * CONFIG.MAX_JUMP_VY;
    
    this.player.squashX = CONFIG.SQUASH_FACTOR;
    this.player.squashY = CONFIG.BOUNCE_FACTOR;
    
    setTimeout(() => {
      this.player.squashX = 1;
      this.player.squashY = 1;
    }, 200);
  }
  
  update() {
    if (this.state !== 'playing') return;
    
    if (this.isCharging) {
      const elapsed = Date.now() - this.chargeStartTime;
      this.chargePower = Math.min((elapsed / CONFIG.MAX_CHARGE_TIME) * 100, 100);
      document.getElementById('power-bar').style.width = this.chargePower + '%';
      
      const squashAmount = 0.7 + (this.chargePower / 100) * 0.3;
      this.player.squashY = squashAmount;
      this.player.squashX = 2 - squashAmount;
    }
    
    if (this.player.isJumping) {
      this.player.x += this.player.vx;
      this.player.y += this.player.vy;
      this.player.vy += CONFIG.GRAVITY;
      this.player.rotation += 0.1;
      
      this.checkLanding();
    }
    
    this.updateCamera();
  }
  
  checkLanding() {
    const nextPlatform = this.platforms[this.currentPlatformIndex + 1];
    
    if (this.player.vy > 0 && 
        this.player.y >= nextPlatform.y - this.player.height) {
      
      const platformLeft = nextPlatform.x;
      const platformRight = nextPlatform.x + nextPlatform.width;
      const platformCenter = nextPlatform.x + nextPlatform.width / 2;
      
      const distanceFromCenter = Math.abs(this.player.x - platformCenter);
      
      if (this.player.x >= platformLeft && this.player.x <= platformRight) {
        this.landOnPlatform(nextPlatform, distanceFromCenter);
      } else {
        this.fall();
      }
    }
  }
  
  landOnPlatform(platform, distanceFromCenter) {
    this.player.isJumping = false;
    this.player.rotation = 0;
    this.player.y = platform.y - this.player.height;
    this.player.x = Math.max(platform.x + this.player.width / 2, 
      Math.min(platform.x + platform.width - this.player.width / 2, this.player.x));
    
    this.player.squashY = CONFIG.SQUASH_FACTOR;
    this.player.squashX = CONFIG.BOUNCE_FACTOR;
    
    setTimeout(() => {
      this.player.squashX = 1;
      this.player.squashY = 1;
    }, 300);
    
    this.currentPlatformIndex++;
    
    if (distanceFromCenter <= CONFIG.PERFECT_RADIUS) {
      this.score += 2;
      this.perfectCombo++;
      this.maxPerfectCombo = Math.max(this.maxPerfectCombo, this.perfectCombo);
      this.showPerfectEffect();
    } else {
      this.score += 1;
      this.perfectCombo = 0;
    }
    
    if (this.twoPlayerMode.enabled) {
      if (this.twoPlayerMode.currentTurn === 1) {
        this.twoPlayerMode.player1.score = this.score;
        document.getElementById('p1-score').textContent = this.score;
      } else {
        this.twoPlayerMode.player2.score = this.score;
        document.getElementById('p2-score').textContent = this.score;
      }
    }
    
    this.updateScoreDisplay();
    this.generateNextPlatform();
    
    while (this.currentPlatformIndex > 2) {
      this.platforms.shift();
      this.currentPlatformIndex--;
    }
  }
  
  fall() {
    this.player.isJumping = false;
    
    if (this.twoPlayerMode.enabled) {
      this.handleTwoPlayerFall();
    } else {
      this.gameOver();
    }
  }
  
  handleTwoPlayerFall() {
    if (this.twoPlayerMode.currentTurn === 1) {
      this.twoPlayerMode.player1.failed = true;
      
      if (!this.twoPlayerMode.player2.failed) {
        this.twoPlayerMode.currentTurn = 2;
        this.switchTwoPlayerTurn();
      } else {
        this.gameOver();
      }
    } else {
      this.twoPlayerMode.player2.failed = true;
      
      if (!this.twoPlayerMode.player1.failed) {
        this.twoPlayerMode.currentTurn = 1;
        this.switchTwoPlayerTurn();
      } else {
        this.gameOver();
      }
    }
  }
  
  switchTwoPlayerTurn() {
    this.score = 0;
    this.perfectCombo = 0;
    this.currentPlayer = this.twoPlayerMode.currentTurn === 1 ? 
      this.twoPlayerMode.player1.name : this.twoPlayerMode.player2.name;
    
    if (this.mode === 'daily') {
      this.random = new SeededRandom(this.dailySeed);
    }
    
    this.generateInitialPlatforms();
    this.createPlayer();
    this.camera = { x: 0, y: 0 };
    this.targetCamera = { x: 0, y: 0 };
    
    this.updateScoreDisplay();
    this.showTurnIndicator();
  }
  
  updateCamera() {
    const currentPlatform = this.platforms[this.currentPlatformIndex];
    const targetX = this.player.x - this.canvas.width / 3;
    const targetY = currentPlatform.y - this.canvas.height / 2;
    
    this.targetCamera.x = targetX;
    this.targetCamera.y = targetY;
    
    this.camera.x += (this.targetCamera.x - this.camera.x) * 0.08;
    this.camera.y += (this.targetCamera.y - this.camera.y) * 0.08;
  }
  
  showPerfectEffect() {
    const effect = document.createElement('div');
    effect.style.cssText = `
      position: absolute;
      top: 40%;
      left: 50%;
      transform: translate(-50%, -50%);
      font-size: 48px;
      font-weight: bold;
      color: #FFD700;
      text-shadow: 0 0 20px rgba(255, 215, 0, 0.8);
      z-index: 20;
      animation: perfectPop 0.8s ease-out forwards;
      pointer-events: none;
    `;
    effect.textContent = `完美! x${this.perfectCombo}`;
    
    const style = document.createElement('style');
    style.textContent = `
      @keyframes perfectPop {
        0% { transform: translate(-50%, -50%) scale(0.5); opacity: 0; }
        30% { transform: translate(-50%, -50%) scale(1.2); opacity: 1; }
        100% { transform: translate(-50%, -100%) scale(1); opacity: 0; }
      }
    `;
    document.head.appendChild(style);
    document.getElementById('game-container').appendChild(effect);
    
    setTimeout(() => {
      effect.remove();
    }, 800);
  }
  
  updateScoreDisplay() {
    document.getElementById('score').textContent = this.score;
    document.getElementById('combo').textContent = `连击: ${this.perfectCombo}`;
  }
  
  async gameOver() {
    this.state = 'gameover';
    
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    
    let isNewRecord = false;
    
    if (!this.twoPlayerMode.enabled) {
      try {
        const endpoint = this.mode === 'daily' ? '/api/score/daily' : '/api/score/classic';
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerName: this.currentPlayer,
            score: this.score,
            perfectCombo: this.maxPerfectCombo
          })
        });
        const data = await response.json();
        isNewRecord = data.isNewRecord || false;
        
        if (data.totalScore !== undefined && this.playerData) {
          this.playerData.totalScore = data.totalScore;
          this.updateTotalScoreDisplay();
        }
      } catch (e) {
        console.error('保存分数失败:', e);
      }
    }
    
    document.getElementById('final-score').textContent = this.score;
    document.getElementById('final-combo').textContent = this.maxPerfectCombo;
    
    const newRecordItem = document.getElementById('new-record-item');
    if (isNewRecord && this.mode === 'daily') {
      newRecordItem.style.display = 'flex';
    } else {
      newRecordItem.style.display = 'none';
    }
    
    if (this.twoPlayerMode.enabled) {
      document.getElementById('game-over-title').textContent = '对战结束';
      document.getElementById('two-player-result').classList.remove('hidden');
      
      document.getElementById('final-p1-name').textContent = this.twoPlayerMode.player1.name;
      document.getElementById('final-p1-score').textContent = this.twoPlayerMode.player1.score;
      document.getElementById('final-p2-name').textContent = this.twoPlayerMode.player2.name;
      document.getElementById('final-p2-score').textContent = this.twoPlayerMode.player2.score;
      
      const p1Score = this.twoPlayerMode.player1.score;
      const p2Score = this.twoPlayerMode.player2.score;
      
      if (p1Score > p2Score) {
        document.getElementById('winner-text').textContent = `${this.twoPlayerMode.player1.name} 获胜!`;
      } else if (p2Score > p1Score) {
        document.getElementById('winner-text').textContent = `${this.twoPlayerMode.player2.name} 获胜!`;
      } else {
        document.getElementById('winner-text').textContent = '平局!';
      }
      
      document.querySelector('.result-stats').style.display = 'none';
    } else {
      document.getElementById('game-over-title').textContent = '游戏结束';
      document.getElementById('two-player-result').classList.add('hidden');
      document.querySelector('.result-stats').style.display = 'flex';
    }
    
    this.hideAllScreens();
    document.getElementById('game-over-screen').classList.add('active');
  }
  
  hideAllScreens() {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  }
  
  showMainMenu() {
    this.state = 'menu';
    this.twoPlayerMode.enabled = false;
    
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    
    document.getElementById('score-display').style.display = 'none';
    document.getElementById('combo-display').style.display = 'none';
    document.getElementById('power-bar-container').style.display = 'none';
    document.getElementById('player-info').style.display = 'none';
    document.getElementById('two-player-scores').classList.add('hidden');
    document.getElementById('mode-label').classList.add('hidden');
    
    this.hideAllScreens();
    document.getElementById('main-menu').classList.add('active');
  }
  
  restartGame() {
    this.hideAllScreens();
    
    if (this.twoPlayerMode.enabled) {
      this.twoPlayerMode.player1.score = 0;
      this.twoPlayerMode.player1.failed = false;
      this.twoPlayerMode.player2.score = 0;
      this.twoPlayerMode.player2.failed = false;
      this.twoPlayerMode.currentTurn = 1;
    }
    
    this.startGame();
  }
  
  async showShop() {
    this.previousScreen = this.state;
    
    const nameInput = document.getElementById('player-name-main');
    const playerName = nameInput.value.trim() || '玩家1';
    await this.loadPlayerData(playerName);
    
    document.getElementById('shop-coins-display').textContent = `💰 ${this.playerData?.totalScore || 0}`;
    
    this.renderShopItems('players');
    this.renderShopItems('platforms');
    
    this.hideAllScreens();
    document.getElementById('shop-screen').classList.add('active');
  }
  
  returnFromShop() {
    this.hideAllScreens();
    if (this.previousScreen === 'gameover') {
      document.getElementById('game-over-screen').classList.add('active');
    } else {
      document.getElementById('main-menu').classList.add('active');
    }
  }
  
  switchShopTab(tab) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    document.querySelectorAll('.tab-panel').forEach(panel => {
      panel.classList.toggle('active', panel.id === `tab-${tab}`);
    });
  }
  
  renderShopItems(type) {
    const container = document.getElementById(`tab-${type}`);
    const items = SKINS[type];
    
    container.innerHTML = '';
    
    items.forEach(item => {
      const isOwned = this.playerData?.unlockedSkins?.[type]?.includes(item.id);
      const isSelected = type === 'players' ? 
        (this.selectedPlayerSkin === item.id) : 
        (this.selectedPlatformSkin === item.id);
      
      const div = document.createElement('div');
      div.className = `skin-item${isSelected ? ' selected' : ''}`;
      
      let previewHtml = '';
      if (type === 'players') {
        const color = item.color === 'rainbow' ? 
          'linear-gradient(45deg, #FF0000, #FF7F00, #FFFF00, #00FF00, #0000FF, #8B00FF)' : 
          item.color;
        previewHtml = `<div class="skin-preview player" style="background: ${color}"></div>`;
      } else {
        const colorDivs = item.colors.slice(0, 4).map(c => 
          `<div class="platform-color" style="background: ${c}"></div>`
        ).join('');
        previewHtml = `<div class="skin-preview platform">${colorDivs}</div>`;
      }
      
      let statusClass = 'locked';
      let statusText = '🔒 未解锁';
      
      if (isOwned) {
        if (isSelected) {
          statusClass = 'selected';
          statusText = '✓ 使用中';
        } else {
          statusClass = 'owned';
          statusText = '已拥有';
        }
      }
      
      div.innerHTML = `
        ${previewHtml}
        <span class="skin-name">${item.name}</span>
        <span class="skin-cost ${item.cost === 0 ? 'free' : ''}">${item.cost === 0 ? '免费' : `💰 ${item.cost}`}</span>
        <span class="skin-status ${statusClass}">${statusText}</span>
      `;
      
      div.addEventListener('click', () => this.handleSkinClick(type, item, isOwned, isSelected));
      
      container.appendChild(div);
    });
  }
  
  async handleSkinClick(type, item, isOwned, isSelected) {
    if (isSelected) return;
    
    if (isOwned) {
      try {
        await fetch('/api/player/select-skin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerName: this.currentPlayer,
            skinType: type,
            skinId: item.id
          })
        });
        
        if (type === 'players') {
          this.selectedPlayerSkin = item.id;
        } else {
          this.selectedPlatformSkin = item.id;
        }
        
        this.renderShopItems(type);
      } catch (e) {
        console.error('选择皮肤失败:', e);
      }
    } else {
      if (this.playerData.totalScore >= item.cost) {
        try {
          const response = await fetch('/api/player/buy-skin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              playerName: this.currentPlayer,
              skinType: type,
              skinId: item.id
            })
          });
          
          if (response.ok) {
            const data = await response.json();
            this.playerData = data.player;
            document.getElementById('shop-coins-display').textContent = `💰 ${this.playerData.totalScore}`;
            this.renderShopItems(type);
          } else {
            const error = await response.json();
            alert(error.error || '购买失败');
          }
        } catch (e) {
          console.error('购买皮肤失败:', e);
          alert('购买失败');
        }
      } else {
        alert(`分数不足！需要 ${item.cost} 分，当前 ${this.playerData.totalScore} 分`);
      }
    }
  }
  
  async showLeaderboard() {
    this.previousScreen = this.state;
    this.hideAllScreens();
    document.getElementById('leaderboard-screen').classList.add('active');
    
    await this.loadLeaderboard('classic');
  }
  
  returnFromLeaderboard() {
    this.hideAllScreens();
    if (this.previousScreen === 'gameover') {
      document.getElementById('game-over-screen').classList.add('active');
    } else {
      document.getElementById('main-menu').classList.add('active');
    }
  }
  
  switchLeaderboardTab(type) {
    document.querySelectorAll('.lb-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.type === type);
    });
    this.loadLeaderboard(type);
  }
  
  async loadLeaderboard(type) {
    const dateInfo = document.getElementById('daily-date-info');
    const list = document.getElementById('leaderboard-list');
    
    try {
      let data;
      
      if (type === 'daily') {
        dateInfo.style.display = 'block';
        const seedResponse = await fetch('/api/daily-seed');
        const seedData = await seedResponse.json();
        document.getElementById('daily-date').textContent = `今日: ${seedData.date}`;
        
        const response = await fetch('/api/leaderboard/daily');
        const result = await response.json();
        data = result.scores || [];
      } else {
        dateInfo.style.display = 'none';
        const response = await fetch('/api/leaderboard/classic');
        data = await response.json();
      }
      
      if (data.length === 0) {
        list.innerHTML = '<div class="empty-leaderboard">暂无记录，快来挑战吧！</div>';
        return;
      }
      
      list.innerHTML = '';
      
      data.forEach((item, index) => {
        const div = document.createElement('div');
        div.className = 'leaderboard-item';
        
        let rankClass = '';
        let rankText = index + 1;
        if (index === 0) { rankClass = 'rank-1'; rankText = '🥇'; }
        else if (index === 1) { rankClass = 'rank-2'; rankText = '🥈'; }
        else if (index === 2) { rankClass = 'rank-3'; rankText = '🥉'; }
        
        div.innerHTML = `
          <span class="rank ${rankClass}">${rankText}</span>
          <span class="player-name">${item.player_name}</span>
          <div class="score-info">
            <div class="score">${item.score} 分</div>
            <div class="combo">完美: ${item.perfect_combo}</div>
          </div>
        `;
        list.appendChild(div);
      });
    } catch (e) {
      console.error('加载排行榜失败:', e);
      list.innerHTML = '<div class="empty-leaderboard">加载失败，请稍后重试</div>';
    }
  }
  
  render() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    this.drawBackground();
    
    this.ctx.save();
    this.ctx.translate(-this.camera.x, -this.camera.y);
    
    this.platforms.forEach(platform => this.drawPlatform(platform));
    
    if (this.player) {
      this.drawPlayer();
    }
    
    this.ctx.restore();
  }
  
  drawBackground() {
    const gradient = this.ctx.createLinearGradient(0, 0, 0, this.canvas.height);
    gradient.addColorStop(0, '#87CEEB');
    gradient.addColorStop(1, '#E0F4FF');
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    this.drawCloud(100 - (this.camera.x * 0.1) % 600, 80, 60);
    this.drawCloud(300 - (this.camera.x * 0.1) % 600, 150, 80);
    this.drawCloud(500 - (this.camera.x * 0.1) % 600, 100, 50);
  }
  
  drawCloud(x, y, size) {
    this.ctx.beginPath();
    this.ctx.arc(x, y, size * 0.5, 0, Math.PI * 2);
    this.ctx.arc(x + size * 0.4, y - size * 0.2, size * 0.4, 0, Math.PI * 2);
    this.ctx.arc(x + size * 0.8, y, size * 0.5, 0, Math.PI * 2);
    this.ctx.arc(x + size * 0.4, y + size * 0.1, size * 0.35, 0, Math.PI * 2);
    this.ctx.fill();
  }
  
  drawPlatform(platform) {
    this.ctx.save();
    
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    this.ctx.fillRect(
      platform.x + 5, 
      platform.y + 5, 
      platform.width, 
      platform.height
    );
    
    const gradient = this.ctx.createLinearGradient(
      platform.x, platform.y, 
      platform.x, platform.y + platform.height
    );
    gradient.addColorStop(0, platform.color);
    gradient.addColorStop(1, this.darkenColor(platform.color, 30));
    this.ctx.fillStyle = gradient;
    
    this.ctx.beginPath();
    this.ctx.moveTo(platform.x + 10, platform.y);
    this.ctx.lineTo(platform.x + platform.width - 10, platform.y);
    this.ctx.quadraticCurveTo(platform.x + platform.width, platform.y, platform.x + platform.width, platform.y + 10);
    this.ctx.lineTo(platform.x + platform.width, platform.y + platform.height - 10);
    this.ctx.quadraticCurveTo(platform.x + platform.width, platform.y + platform.height, platform.x + platform.width - 10, platform.y + platform.height);
    this.ctx.lineTo(platform.x + 10, platform.y + platform.height);
    this.ctx.quadraticCurveTo(platform.x, platform.y + platform.height, platform.x, platform.y + platform.height - 10);
    this.ctx.lineTo(platform.x, platform.y + 10);
    this.ctx.quadraticCurveTo(platform.x, platform.y, platform.x + 10, platform.y);
    this.ctx.fill();
    
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    this.ctx.fillRect(platform.x + 5, platform.y + 3, platform.width - 10, 8);
    
    this.ctx.restore();
  }
  
  darkenColor(color, amount) {
    if (color.startsWith('#')) {
      const hex = color.replace('#', '');
      const r = Math.max(0, parseInt(hex.substr(0, 2), 16) - amount);
      const g = Math.max(0, parseInt(hex.substr(2, 2), 16) - amount);
      const b = Math.max(0, parseInt(hex.substr(4, 2), 16) - amount);
      return `rgb(${r}, ${g}, ${b})`;
    }
    return color;
  }
  
  getPlayerColor() {
    const skin = SKINS.players.find(s => s.id === this.selectedPlayerSkin) || SKINS.players[0];
    return skin.color;
  }
  
  drawPlayer() {
    this.ctx.save();
    this.ctx.translate(this.player.x, this.player.y);
    
    if (this.player.isJumping) {
      this.ctx.rotate(this.player.rotation);
    }
    
    this.ctx.scale(this.player.squashX, this.player.squashY);
    
    const width = this.player.width;
    const height = this.player.height;
    const color = this.getPlayerColor();
    
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    this.ctx.beginPath();
    this.ctx.ellipse(3, height * 0.1, width * 0.4, height * 0.35, 0, 0, Math.PI * 2);
    this.ctx.fill();
    
    let fillStyle;
    if (color === 'rainbow') {
      const gradient = this.ctx.createLinearGradient(-width / 2, -height, width / 2, 0);
      gradient.addColorStop(0, '#FF0000');
      gradient.addColorStop(0.17, '#FF7F00');
      gradient.addColorStop(0.33, '#FFFF00');
      gradient.addColorStop(0.5, '#00FF00');
      gradient.addColorStop(0.67, '#0000FF');
      gradient.addColorStop(0.83, '#4B0082');
      gradient.addColorStop(1, '#8B00FF');
      fillStyle = gradient;
    } else {
      const bodyGradient = this.ctx.createLinearGradient(-width / 2, 0, width / 2, 0);
      bodyGradient.addColorStop(0, this.darkenColor(color, 20));
      bodyGradient.addColorStop(0.5, color);
      bodyGradient.addColorStop(1, this.darkenColor(color, 20));
      fillStyle = bodyGradient;
    }
    
    this.ctx.fillStyle = fillStyle;
    this.ctx.beginPath();
    this.ctx.ellipse(0, -height * 0.2, width * 0.4, height * 0.35, 0, 0, Math.PI * 2);
    this.ctx.fill();
    
    this.ctx.fillStyle = '#FFFFFF';
    this.ctx.beginPath();
    this.ctx.ellipse(-width * 0.15, -height * 0.3, width * 0.08, width * 0.08, 0, 0, Math.PI * 2);
    this.ctx.ellipse(width * 0.15, -height * 0.3, width * 0.08, width * 0.08, 0, 0, Math.PI * 2);
    this.ctx.fill();
    
    this.ctx.fillStyle = color === 'rainbow' ? '#000' : this.darkenColor(color, 50);
    this.ctx.beginPath();
    this.ctx.ellipse(-width * 0.12, -height * 0.3, width * 0.04, width * 0.04, 0, 0, Math.PI * 2);
    this.ctx.ellipse(width * 0.18, -height * 0.3, width * 0.04, width * 0.04, 0, 0, Math.PI * 2);
    this.ctx.fill();
    
    this.ctx.restore();
  }
  
  animate() {
    this.update();
    this.render();
    
    if (this.state === 'playing') {
      this.animationId = requestAnimationFrame(() => this.animate());
    }
  }
}

window.addEventListener('load', () => {
  new Game();
});
