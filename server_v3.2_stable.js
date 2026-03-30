#!/usr/bin/env node

/**
 * 喜刷刷局域网对战版 - 主服务器 (v2.0)
 * 作者：休塔尔克 (Guido 风格 + 战士气质)
 * 功能：武器系统、暴击、刷新重连、头像选择
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');

// 加载配置
const config = require('./config');

// 配置
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const LOGS_DIR = path.join(__dirname, 'logs');

// 确保目录存在
[DATA_DIR, LOGS_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// 初始化应用
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// 中间件
app.use(express.static(path.join(__dirname, 'client')));
app.use(express.json());

// 数据存储
const store = {
  users: new Map(),           // 在线用户
  socketToUser: new Map(),   // socket.id -> userId 映射
  matches: new Map(),        // 进行中的对战
  waitingQueue: [],          // 等待匹配队列
  leaderboard: [],           // 排行榜
  questionPool: [],          // 题目池
  reconnectTokens: new Map() // 重连 token -> userId
};

// 加载题库
function loadQuestionPool() {
  try {
    const wordsPath = path.join(__dirname, 'DM', 'words.js');
    if (fs.existsSync(wordsPath)) {
      const content = fs.readFileSync(wordsPath, 'utf-8');
      const match = content.match(/var questionData = "(.+)";/);
      if (match) {
        const base64Data = match[1];
        const jsonStr = Buffer.from(base64Data, 'base64').toString('utf-8');
        store.questionPool = JSON.parse(jsonStr);
        console.log(`题库加载完成: ${store.questionPool.length} 道题目`);
        return;
      }
    }
    console.log('题库文件不存在，使用默认题库');
    store.questionPool = [
      { q: "1+1=?", options: ["1", "2", "3", "4"], a: "B" },
      { q: "2+2=?", options: ["2", "3", "4", "5"], a: "C" },
      { q: "3+3=?", options: ["3", "4", "5", "6"], a: "D" }
    ];
  } catch (error) {
    console.error('题库加载失败:', error);
  }
}

// 用户管理类
class UserManager {
  static createUser(userId, username, avatar = '🧝🏻‍♀️') {
    return {
      id: userId,
      username: username,
      avatar: avatar,
      gold: config.game.initialGold,  // 初始金币
      medals: 0,                       // 勋章数量
      inventory: [],                    // 背包（道具+武器）
      equippedWeapon: null,             // 装备的武器
      status: 'idle',                  // idle, matching, playing
      role: null,                      // hero, monster
      currentMatch: null,
      stats: {
        wins: 0,
        losses: 0,
        draws: 0,
        totalGames: 0
      },
      createdAt: Date.now()
    };
  }

  static updateUser(user, updates) {
    return { ...user, ...updates };
  }

  static saveUser(user) {
    const usersFile = path.join(DATA_DIR, 'users.json');
    const users = Array.from(store.users.values());
    fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));
  }

  // 检查背包是否已满
  static isInventoryFull(user) {
    return user.inventory.length >= config.player.maxInventorySlots;
  }

  // 添加道具/武器到背包
  static addToInventory(user, item) {
    if (this.isInventoryFull(user)) {
      return { success: false, message: `因为背包没有空间，你扔掉了刚才获得的[${item.name}]` };
    }
    user.inventory.push(item);
    return { success: true };
  }
}

// 匹配系统
class MatchSystem {
  static createMatch(playerA, playerB) {
    const matchId = `match_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const roleA = Math.random() > 0.5 ? 'hero' : 'monster';
    const roleB = roleA === 'hero' ? 'monster' : 'hero';

    return {
      id: matchId,
      players: {
        A: { 
          ...playerA, 
          role: roleA, 
          hp: config.player.defaultHP,  // 血量 300
          selectedAnswer: null,
          lastActive: Date.now()
        },
        B: { 
          ...playerB, 
          role: roleB, 
          hp: config.player.defaultHP,
          selectedAnswer: null,
          lastActive: Date.now()
        }
      },
      status: 'waiting',
      currentQuestion: null,
      round: 1,
      startTime: Date.now(),
      lastActivity: Date.now(),
      timeout: config.game.matchTimeout,
      result: null
    };
  }

  static matchPlayers() {
    if (store.waitingQueue.length < 2) {
      return null;
    }

    const playerA = store.waitingQueue.shift();
    const playerB = store.waitingQueue.shift();

    const match = MatchSystem.createMatch(playerA, playerB);
    store.matches.set(match.id, match);

    // 更新玩家状态
    store.users.get(playerA.id).status = 'playing';
    store.users.get(playerA.id).currentMatch = match.id;
    store.users.get(playerA.id).role = match.players.A.role;
    
    store.users.get(playerB.id).status = 'playing';
    store.users.get(playerB.id).currentMatch = match.id;
    store.users.get(playerB.id).role = match.players.B.role;

    return match;
  }

  static endMatch(matchId, result) {
    const match = store.matches.get(matchId);
    if (!match) return;

    match.status = 'ended';
    match.result = result;

    const playerA = store.users.get(match.players.A.id);
    const playerB = store.users.get(match.players.B.id);

    // 计算最终血量并保存状态
    const finalHpA = match.players.A.hp;
    const finalHpB = match.players.B.hp;

    if (result.winner === 'A') {
      MatchSystem.awardPlayer(playerA, true);
      playerA.stats.wins++;
      playerB.stats.losses++;
    } else if (result.winner === 'B') {
      MatchSystem.awardPlayer(playerB, true);
      playerB.stats.wins++;
      playerA.stats.losses++;
    } else {
      playerA.stats.draws++;
      playerB.stats.draws++;
    }

    playerA.stats.totalGames++;
    playerB.stats.totalGames++;

    // 保存玩家状态（包含金币、道具、武器）
    if (playerA) {
      playerA.status = 'idle';
      playerA.currentMatch = null;
      playerA.hp = config.player.defaultHP; // 重置血量用于下一局
      UserManager.saveUser(playerA);
    }
    if (playerB) {
      playerB.status = 'idle';
      playerB.currentMatch = null;
      playerB.hp = config.player.defaultHP;
      UserManager.saveUser(playerB);
    }

    MatchSystem.updateLeaderboard();
    store.matches.delete(matchId);
  }

  static awardPlayer(player, isWinner) {
    if (isWinner) {
      const goldReward = Math.floor(Math.random() * 11) + 10;
      player.gold += goldReward;
      player.medals += 1;
    }
  }

  static updateLeaderboard() {
    const leaderboard = Array.from(store.users.values())
      .sort((a, b) => b.medals - a.medals || b.gold - a.gold)
      .map(user => ({
        id: user.id,
        username: user.username,
        avatar: user.avatar,
        medals: user.medals,
        gold: user.gold,
        stats: user.stats
      }));

    store.leaderboard = leaderboard;
    
    const leaderboardFile = path.join(DATA_DIR, 'leaderboard.json');
    fs.writeFileSync(leaderboardFile, JSON.stringify(leaderboard, null, 2));
  }
}

// 游戏逻辑类
class GameEngine {
  static generateQuestion() {
    if (store.questionPool.length === 0) {
      return {
        id: Date.now(),
        question: '题库为空',
        options: [{ tag: 'A', text: '无题目' }],
        correctAnswers: ['A'],
        type: 'single'
      };
    }
    
    const randomIndex = Math.floor(Math.random() * store.questionPool.length);
    const q = store.questionPool[randomIndex];
    
    return {
      id: Date.now(),
      question: q.q,
      options: q.options.map((text, i) => ({
        tag: String.fromCharCode(65 + i),
        text: text
      })),
      correctAnswers: [q.a],
      type: 'single'
    };
  }

  // 计算伤害（包含武器、暴击、浮动）
  static calculateDamage(player, baseDamage, equippedWeapon) {
    const weaponDamage = equippedWeapon ? equippedWeapon.damage : 0;
    
    // 基础伤害 + 武器伤害加成
    let damage = baseDamage + weaponDamage;
    
    // 暴击判定 (3% 概率)
    const isCrit = Math.random() < config.crit.baseCritRate;
    if (isCrit) {
      damage *= config.crit.critDamage; // 暴击伤害 120%
    }
    
    // 随机浮动 ±20%
    const fluctuation = 1 + (Math.random() * config.crit.damageFluctuation * 2 - config.crit.damageFluctuation);
    damage = damage * fluctuation;
    
    // 最小伤害为 1
    return Math.max(1, Math.floor(damage));
  }

  // 武器掉落判定
  static rollForWeaponDrop() {
    if (Math.random() > config.weaponDrop.baseChance) {
      return null; // 没有掉落
    }
    
    // 随机选择一种武器（按掉率权重）
    const weapons = config.weapons;
    const totalWeight = weapons.reduce((sum, w) => sum + w.dropRate, 0);
    let random = Math.random() * totalWeight;
    
    for (const weapon of weapons) {
      random -= weapon.dropRate;
      if (random <= 0) {
        return { ...weapon }; // 返回武器对象副本
      }
    }
    
    return null;
  }

  // 道具掉落判定
  static rollForItemDrop() {
    if (Math.random() > config.itemDrop.baseChance) {
      return null;
    }
    
    const itemTypes = ['heal', 'shield', 'doubleDmg', 'randomAnswer'];
    const randomType = itemTypes[Math.floor(Math.random() * itemTypes.length)];
    const itemConfig = config.items[randomType];
    
    return {
      type: randomType,
      emoji: itemConfig.emoji,
      name: itemConfig.name,
      count: 1
    };
  }

  static submitAnswer(matchId, playerId, answer) {
    const match = store.matches.get(matchId);
    if (!match) return false;

    const playerKey = playerId === match.players.A.id ? 'A' : 'B';
    match.players[playerKey].selectedAnswer = answer;
    match.players[playerKey].submitTime = Date.now();
    match.lastActivity = Date.now();

    if (match.players.A.selectedAnswer && match.players.B.selectedAnswer) {
      match.status = 'confirming';
      match.confirmCount = 0; // 重置确认计数器
      return this.evaluateAnswers(matchId);
    }

    return true;
  }

  static evaluateAnswers(matchId) {
    const match = store.matches.get(matchId);
    const question = match.currentQuestion;

    const playerA = match.players.A;
    const playerB = match.players.B;

    const isACorrect = this.checkAnswer(playerA.selectedAnswer, question.correctAnswers);
    const isBCorrect = this.checkAnswer(playerB.selectedAnswer, question.correctAnswers);

    const result = {
      A: { correct: isACorrect, damage: 0, weaponDrop: null },
      B: { correct: isBCorrect, damage: 0, weaponDrop: null }
    };

    let damageA = 0, damageB = 0;
    
    if (isACorrect && isBCorrect) {
      // 平手，不掉血
    } else if (isACorrect && !isBCorrect) {
      // A答对，B答错 - 计算A对B的伤害（使用A的武器）
      const playerAUser = store.users.get(playerA.id);
      let baseDmgB = this.calculateDamage(playerA, config.player.baseDamage, playerAUser?.equippedWeapon);
      // 双倍伤害道具
      if (playerA.doubleDamage) {
        baseDmgB *= 2;
      }
      damageB = baseDmgB;
      if (playerB.hasShield) {
        playerB.hasShield = false;
        damageB = 0;
      }
    } else if (!isACorrect && isBCorrect) {
      // B答对，A答错 - 计算B对A的伤害（使用B的武器）
      const playerBUser = store.users.get(playerB.id);
      let baseDmgA = this.calculateDamage(playerB, config.player.baseDamage, playerBUser?.equippedWeapon);
      // 双倍伤害道具
      if (playerB.doubleDamage) {
        baseDmgA *= 2;
      }
      damageA = baseDmgA;
      if (playerA.hasShield) {
        playerA.hasShield = false;
        damageA = 0;
      }
    } else {
      // 双方都答错，都掉血（基础伤害，不使用武器）
      damageA = config.player.baseDamage;
      damageB = config.player.baseDamage;
    }
    
    // 确保最低伤害为1
    damageA = Math.max(1, damageA);
    damageB = Math.max(1, damageB);

    result.A.damage = damageA;
    result.B.damage = damageB;
    playerA.hp -= damageA;
    playerB.hp -= damageB;
    
    playerA.doubleDamage = false;
    playerB.doubleDamage = false;

    playerA.hp = Math.max(0, playerA.hp);
    playerB.hp = Math.max(0, playerB.hp);
    
    // 检查武器掉落（答错的玩家）
    if (!isACorrect) {
      const droppedWeapon = this.rollForWeaponDrop();
      if (droppedWeapon) {
        result.A.weaponDrop = droppedWeapon;
      }
    }
    if (!isBCorrect) {
      const droppedWeapon = this.rollForWeaponDrop();
      if (droppedWeapon) {
        result.B.weaponDrop = droppedWeapon;
      }
    }
    
    // 检查道具掉落（答错的玩家）
    if (!isACorrect) {
      const droppedItem = this.rollForItemDrop();
      if (droppedItem) {
        result.A.itemDrop = droppedItem;
      }
    }
    if (!isBCorrect) {
      const droppedItem = this.rollForItemDrop();
      if (droppedItem) {
        result.B.itemDrop = droppedItem;
      }
    }
    
    const endResult = this.checkGameEnd(matchId);
    if (endResult) {
      match.status = 'ended';
      match.result = endResult;
      MatchSystem.endMatch(matchId, endResult);
    }

    return result;
  }

  static checkAnswer(selected, correct) {
    if (Array.isArray(selected)) {
      return selected.sort().join('') === correct.sort().join('');
    }
    return correct.includes(selected);
  }

  static nextRound(matchId) {
    const match = store.matches.get(matchId);
    if (!match) return null;

    match.round++;
    match.currentQuestion = this.generateQuestion();
    match.status = 'answering';
    match.players.A.selectedAnswer = null;
    match.players.B.selectedAnswer = null;
    match.lastActivity = Date.now();

    return match.currentQuestion;
  }

  static checkGameEnd(matchId) {
    const match = store.matches.get(matchId);
    if (!match) return null;

    const playerA = match.players.A;
    const playerB = match.players.B;

    let winner = null;
    let reason = '';

    if (playerA.hp <= 0 && playerB.hp <= 0) {
      winner = 'draw';
      reason = '双方同时血尽';
    } else if (playerA.hp <= 0) {
      winner = 'B';
      reason = 'A 血量耗尽';
    } else if (playerB.hp <= 0) {
      winner = 'A';
      reason = 'B 血量耗尽';
    }

    const inactiveTime = Date.now() - match.lastActivity;
    if (inactiveTime > match.timeout) {
      if (playerA.hp > 0 && playerB.hp > 0) {
        winner = 'draw';
        reason = '双方同时超时';
      }
    }

    if (winner) {
      return { winner, reason };
    }

    return null;
  }

  // 重连恢复
  static reconnectPlayer(userId, matchId) {
    const match = store.matches.get(matchId);
    if (!match) return null;
    
    const playerA = match.players.A;
    const playerB = match.players.B;
    
    if (playerA.id === userId) {
      return { match, playerKey: 'A', role: playerA.role };
    } else if (playerB.id === userId) {
      return { match, playerKey: 'B', role: playerB.role };
    }
    
    return null;
  }
}

// Socket.io 连接处理
io.on('connection', (socket) => {
  console.log('用户连接:', socket.id);

  // 用户登录
  socket.on('login', (data) => {
    const { userId, username, avatar } = data;
    
    // 检查用户名是否重复
    const existingUser = Array.from(store.users.values()).find(u => u.username === username);
    if (existingUser) {
      socket.emit('loginError', { message: '用户名已被使用，请使用其他名字' });
      return;
    }
    
    const user = UserManager.createUser(userId, username, avatar || config.avatars[0]);
    store.users.set(userId, user);
    store.socketToUser.set(socket.id, userId);
    store.waitingQueue = store.waitingQueue.filter(u => u.id !== userId);
    
    socket.userId = userId;
    
    // 生成重连 token
    const reconnectToken = `token_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    store.reconnectTokens.set(reconnectToken, userId);
    
    io.emit('onlineCount', {
      totalUsers: store.users.size,
      waitingCount: store.waitingQueue.length
    });

    socket.emit('loginSuccess', {
      userId: user.id,
      username: user.username,
      avatar: user.avatar,
      gold: user.gold,
      medals: user.medals,
      inventory: user.inventory,
      reconnectToken: reconnectToken
    });

    console.log(`用户登录：${username} (${userId}), avatar: ${user.avatar}`);
  });

  // 重连恢复对战
  socket.on('reconnectMatch', (data) => {
    const { userId, matchId } = data;
    const reconnect = GameEngine.reconnectPlayer(userId, matchId);
    
    if (reconnect) {
      const user = store.users.get(userId);
      const opponent = reconnect.playerKey === 'A' ? reconnect.match.players.B : reconnect.match.players.A;
      const opponentUser = store.users.get(opponent.id);
      
      socket.emit('reconnectSuccess', {
        matchId: matchId,
        role: reconnect.role,
        currentHp: reconnect.match.players[reconnect.playerKey].hp,
        opponentHp: opponent.hp,
        opponent: {
          id: opponent.id,
          username: opponentUser?.username || opponent.username,
          avatar: opponentUser?.avatar || '🧝🏻‍♀️'
        },
        round: reconnect.match.round,
        question: reconnect.match.currentQuestion,
        status: reconnect.match.status,
        inventory: user?.inventory || [],
        equippedWeapon: user?.equippedWeapon
      });
      
      console.log(`用户 ${userId} 重新连接到对战 ${matchId}`);
    } else {
      socket.emit('reconnectFailed', { message: '无法恢复对战' });
    }
  });

  // 开始匹配
  socket.on('startMatching', (userId) => {
    const user = store.users.get(userId);
    if (user && user.status === 'idle') {
      user.status = 'matching';
      store.waitingQueue.push(user);
      
      // 广播等待人数
      io.emit('onlineCount', {
        totalUsers: store.users.size,
        waitingCount: store.waitingQueue.length
      });
      
      const match = MatchSystem.matchPlayers();
      
      if (match) {
        const matchedPlayers = [match.players.A, match.players.B];
        
        matchedPlayers.forEach(player => {
          const socketId = Array.from(store.socketToUser.entries()).find(([sid, uid]) => uid === player.id)?.[0];
          if (socketId) {
            const opponent = matchedPlayers.find(p => p.id !== player.id);
            const opponentUser = store.users.get(opponent.id);
            const playerUser = store.users.get(player.id);
            io.to(socketId).emit('matchFound', {
              matchId: match.id,
              role: player.role,
              myName: player.username,
              opponent: {
                id: opponent.id,
                username: opponentUser?.username || opponent.username,
                avatar: opponentUser?.avatar || '🧝🏻‍♀️',
                role: opponent.role
              },
              inventory: playerUser?.inventory || []
            });
          }
        });

        const question = GameEngine.generateQuestion();
        match.currentQuestion = question;
        match.status = 'answering';

        matchedPlayers.forEach(player => {
          const socketId = Array.from(store.socketToUser.entries()).find(([sid, uid]) => uid === player.id)?.[0];
          if (socketId) {
            const playerUser = store.users.get(player.id);
            io.to(socketId).emit('newQuestion', {
              matchId: match.id,
              question: question,
              round: match.round,
              inventory: playerUser?.inventory || []
            });
          }
        });
      } else {
        const socketId = Array.from(store.socketToUser.entries()).find(([sid, uid]) => uid === userId)?.[0];
        if (socketId) {
          io.to(socketId).emit('matchingStatus', {
            waitingCount: store.waitingQueue.length
          });
        }
      }
    }
  });

  // 提交答案
  socket.on('submitAnswer', (data) => {
    const { matchId, playerId, answer } = data;
    
    const success = GameEngine.submitAnswer(matchId, playerId, answer);
    
    if (success) {
      const socketId = Array.from(store.socketToUser.entries()).find(([sid, uid]) => uid === playerId)?.[0];
      if (socketId) {
        io.to(socketId).emit('answerSubmitted', { matchId });
      }
      
      const match = store.matches.get(matchId);
      if (match && match.status === 'confirming') {
        const evaluation = GameEngine.evaluateAnswers(matchId);
        
        // 处理武器掉落
        if (evaluation.A.weaponDrop) {
          const userA = store.users.get(match.players.A.id);
          const result = UserManager.addToInventory(userA, evaluation.A.weaponDrop);
          evaluation.A.weaponDropMessage = result.success ? null : result.message;
        }
        if (evaluation.B.weaponDrop) {
          const userB = store.users.get(match.players.B.id);
          const result = UserManager.addToInventory(userB, evaluation.B.weaponDrop);
          evaluation.B.weaponDropMessage = result.success ? null : result.message;
        }
        
        // 处理道具掉落
        if (evaluation.A.itemDrop) {
          const userA = store.users.get(match.players.A.id);
          const result = UserManager.addToInventory(userA, evaluation.A.itemDrop);
          evaluation.A.itemDropMessage = result.success ? `获得${evaluation.A.itemDrop.name}` : result.message;
        }
        if (evaluation.B.itemDrop) {
          const userB = store.users.get(match.players.B.id);
          const result = UserManager.addToInventory(userB, evaluation.B.itemDrop);
          evaluation.B.itemDropMessage = result.success ? `获得${evaluation.B.itemDrop.name}` : result.message;
        }
        
        [match.players.A, match.players.B].forEach(player => {
          const socketId = Array.from(store.socketToUser.entries()).find(([sid, uid]) => uid === player.id)?.[0];
          if (socketId) {
            const playerKey = player.id === match.players.A.id ? 'A' : 'B';
            const opponentKey = playerKey === 'A' ? 'B' : 'A';
            const playerUser = store.users.get(player.id);
            console.log(`[roundResult] 发送给 ${playerUser?.username} (key=${playerKey}), inventory长度=${playerUser?.inventory?.length || 0}`);
            io.to(socketId).emit('roundResult', {
              matchId,
              result: evaluation,
              currentHp: {
                A: match.players.A.hp,
                B: match.players.B.hp
              },
              myDamage: evaluation[playerKey].damage,
              opponentDamage: evaluation[opponentKey].damage,
              inventory: store.users.get(player.id)?.inventory || [],
              correctAnswers: match.currentQuestion?.correctAnswers || [],
              question: match.currentQuestion
            });
          }
        });
      }
    }
  });

  // 确认进入下一题（等待双方确认后才进入下一题）
  socket.on('confirmNextRound', (data) => {
    const { matchId, playerId } = data;
    const match = store.matches.get(matchId);
    
    if (match && match.status === 'confirming') {
      const playerKey = playerId === match.players.A.id ? 'A' : 'B';
      if (!match.confirmedPlayers) {
        match.confirmedPlayers = new Set();
      }
      match.confirmedPlayers.add(playerKey);
      
      // 通知客户端等待对手
      const socketId = store.socketToUser.entries().find(([sid, uid]) => uid === playerId)?.[0];
      if (socketId) {
        io.to(socketId).emit('waitingOpponentConfirm', { message: '等待对手确认...' });
      }
      
      // 只有当双方都确认后才进入下一题
      if (match.confirmedPlayers.size >= 2) {
        match.confirmedPlayers = null;
        const question = GameEngine.nextRound(matchId);
      
      [match.players.A, match.players.B].forEach(player => {
        const socketId = Array.from(store.socketToUser.entries()).find(([sid, uid]) => uid === player.id)?.[0];
        if (socketId) {
          io.to(socketId).emit('newQuestion', {
            matchId,
            question,
            round: match.round
          });
        }
      });

      const endResult = GameEngine.checkGameEnd(matchId);
      if (endResult) {
        MatchSystem.endMatch(matchId, endResult);
        
        [match.players.A, match.players.B].forEach(player => {
          const socketId = Array.from(store.socketToUser.entries()).find(([sid, uid]) => uid === player.id)?.[0];
          if (socketId) {
            io.to(socketId).emit('gameEnded', {
              matchId,
              result: endResult,
              finalStats: {
                A: { 
                  username: store.users.get(match.players.A.id)?.username, 
                  hp: match.players.A.hp, 
                  gold: store.users.get(match.players.A.id)?.gold || 0, 
                  medals: store.users.get(match.players.A.id)?.medals || 0 
                },
                B: { 
                  username: store.users.get(match.players.B.id)?.username, 
                  hp: match.players.B.hp, 
                  gold: store.users.get(match.players.B.id)?.gold || 0, 
                  medals: store.users.get(match.players.B.id)?.medals || 0 
                }
              }
            });
          }
        });
      }
    }
  });

  // 认输
  socket.on('surrender', (data) => {
    const { matchId, playerId } = data;
    
    const match = store.matches.get(matchId);
    if (match) {
      const opponentId = playerId === match.players.A.id ? match.players.B.id : match.players.A.id;
      const winner = opponentId === match.players.A.id ? 'A' : 'B';
      
      const result = {
        winner,
        reason: `${store.users.get(playerId)?.username || '玩家'} 认输`
      };

      MatchSystem.endMatch(matchId, result);
      
      [match.players.A, match.players.B].forEach(player => {
        const socketId = Array.from(store.socketToUser.entries()).find(([sid, uid]) => uid === player.id)?.[0];
        if (socketId) {
          const playerServerKey = player.id === match.players.A.id ? 'A' : 'B';
          const isWinner = result.winner === playerServerKey || result.winner === 'draw';
          
          io.to(socketId).emit('gameEnded', {
            matchId,
            result,
            isWin: isWinner,
            finalStats: {
              A: { username: store.users.get(match.players.A.id)?.username, hp: match.players.A.hp, gold: store.users.get(match.players.A.id)?.gold || 0, medals: store.users.get(match.players.A.id)?.medals || 0 },
              B: { username: store.users.get(match.players.B.id)?.username, hp: match.players.B.hp, gold: store.users.get(match.players.B.id)?.gold || 0, medals: store.users.get(match.players.B.id)?.medals || 0 }
            },
            surrendered: playerId
          });
        }
      });
    }
  });

  // 装备武器
  socket.on('equipWeapon', (data) => {
    const { playerId, weaponIndex } = data;
    const user = store.users.get(playerId);
    
    if (!user || !user.inventory[weaponIndex]) {
      socket.emit('equipError', { message: '武器不存在' });
      return;
    }
    
    const weapon = user.inventory[weaponIndex];
    user.equippedWeapon = weapon;
    user.inventory.splice(weaponIndex, 1); // 移除武器
    
    socket.emit('weaponEquipped', {
      equippedWeapon: weapon,
      inventory: user.inventory
    });
    
    console.log(`用户 ${playerId} 装备了武器: ${weapon.emoji} ${weapon.name}`);
  });

  // 购买道具
  socket.on('buyItem', (data) => {
    const { playerId, itemType, price } = data;
    
    const user = store.users.get(playerId);
    if (!user) return;
    
    if (user.gold < price) {
      socket.emit('itemError', { message: '金币不足！' });
      return;
    }
    
    user.gold -= price;
    
    const itemConfig = config.items[itemType];
    const existingItem = user.inventory.find(i => i.type === itemType);
    if (existingItem) {
      existingItem.count++;
    } else {
      user.inventory.push({ type: itemType, count: 1, name: itemConfig.name, emoji: itemConfig.emoji });
    }
    
    socket.emit('itemPurchased', {
      itemType,
      gold: user.gold,
      inventory: user.inventory
    });
  });

  // 使用道具
  socket.on('useItem', (data) => {
    const { matchId, playerId, itemType } = data;
    
    const match = store.matches.get(matchId);
    if (!match) return;
    
    const playerKey = playerId === match.players.A.id ? 'A' : 'B';
    const player = match.players[playerKey];
    
    const user = store.users.get(playerId);
    const item = user?.inventory?.find(i => i.type === itemType && i.count > 0);
    if (!item) {
      socket.emit('itemError', { message: '没有这个道具' });
      return;
    }
    
    item.count--;
    
    if (itemType === 'heal') {
      const healAmount = config.items.heal.healAmount;
      player.hp = Math.min(config.player.defaultHP, player.hp + healAmount);
    } else if (itemType === 'shield') {
      player.hasShield = true;
    } else if (itemType === 'doubleDmg') {
      player.doubleDamage = true;
    }
    
    const updateData = {
      itemType,
      success: true,
      playerKey,
      playerHp: player.hp,
      hasShield: player.hasShield,
      doubleDamage: player.doubleDamage,
      inventory: user.inventory
    };
    socket.emit('itemUsed', updateData);
    
    const opponentKey = playerKey === 'A' ? 'B' : 'A';
    const opponentId = match.players[opponentKey].id;
    const opponentSocketId = Array.from(store.socketToUser.entries()).find(([sid, uid]) => uid === opponentId)?.[0];
    if (opponentSocketId) {
      io.to(opponentSocketId).emit('opponentItemUsed', {
        itemType,
        opponentHp: player.hp,
        opponentHasShield: player.hasShield,
        opponentDoubleDamage: player.doubleDamage
      });
    }
  });

  // 获取排行榜
  socket.on('getLeaderboard', () => {
    socket.emit('leaderboard', store.leaderboard);
  });

  // 获取配置（用于前端初始化）
  socket.on('getConfig', () => {
    socket.emit('configData', {
      avatars: config.avatars,
      weapons: config.weapons,
      items: config.items,
      player: config.player,
      crit: config.crit
    });
  });

  // 心跳检测
  socket.on('heartbeat', () => {
    socket.emit('heartbeatAck');
  });

  // 断开连接
  socket.on('disconnect', () => {
    if (socket.userId) {
      store.socketToUser.delete(socket.id);
    }
    
    const user = Array.from(store.users.values()).find(u => u.id === socket.userId);
    if (user) {
      console.log(`用户断开：${user.username}`);
      
      if (user.status === 'playing' && user.currentMatch) {
        const match = store.matches.get(user.currentMatch);
        if (match) {
          const opponentId = user.id === match.players.A.id ? match.players.B.id : match.players.A.id;
          const winner = opponentId === match.players.A.id ? 'A' : 'B';
          
          const result = {
            winner,
            reason: `${user.username} 退出登录`
          };

          MatchSystem.endMatch(user.currentMatch, result);
        }
      }
      
      store.users.delete(socket.userId);
      store.waitingQueue = store.waitingQueue.filter(u => u.id !== socket.userId);
      
      io.emit('onlineCount', {
        totalUsers: store.users.size,
        waitingCount: store.waitingQueue.length
      });
    }
  });
});

// API 路由
app.get('/api/status', (req, res) => {
  res.json({
    status: 'running',
    users: store.users.size,
    matches: store.matches.size,
    waiting: store.waitingQueue.length,
    timestamp: Date.now()
  });
});

app.get('/api/leaderboard', (req, res) => {
  res.json(store.leaderboard);
});

app.post('/api/reset', (req, res) => {
  store.users.clear();
  store.matches.clear();
  store.waitingQueue = [];
  store.leaderboard = [];
  
  console.log('系统数据已重置');
  res.json({ success: true, message: '系统数据已重置' });
});

// 错误处理
process.on('uncaughtException', (error) => {
  console.error('未捕获的异常:', error);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('未处理的 Promise 拒绝:', reason);
});

// 优雅关闭
process.on('SIGTERM', () => {
  console.log('收到 SIGTERM 信号，正在关闭...');
  server.close(() => {
    console.log('服务器已关闭');
    process.exit(0);
  });
});

// 加载排行榜
function loadLeaderboard() {
  try {
    const leaderboardFile = path.join(DATA_DIR, 'leaderboard.json');
    if (fs.existsSync(leaderboardFile)) {
      store.leaderboard = JSON.parse(fs.readFileSync(leaderboardFile, 'utf-8'));
      console.log(`排行榜加载完成: ${store.leaderboard.length} 条记录`);
    }
  } catch (error) {
    console.error('排行榜加载失败:', error);
  }
}

// 启动服务器
server.listen(PORT, () => {
  console.log('='.repeat(50));
  console.log('喜刷刷局域网对战版 - 服务器启动 (v3.2)');
  console.log('='.repeat(50));
  console.log(`服务端口：${PORT}`);
  console.log(`数据目录：${DATA_DIR}`);
  console.log(`日志目录：${LOGS_DIR}`);
  console.log(`默认血量：${config.player.defaultHP}`);
  console.log(`基础伤害：${config.player.baseDamage}`);
  console.log(`暴击率：${(config.crit.baseCritRate * 100)}%`);
  console.log('='.repeat(50));
  
  loadQuestionPool();
  loadLeaderboard();
});

module.exports = { app, io, store };