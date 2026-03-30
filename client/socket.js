/**
 * Socket.io 通信管理 (v2.0)
 */

class SocketManager {
    constructor() {
        this.socket = null;
        this.isConnected = false;
        
        this.init();
    }

    init() {
        this.socket = io();
        
        this.socket.on('connect', () => {
            this.isConnected = true;
            console.log('已连接到服务器');
            
            // 请求配置数据
            this.getConfig();
        });

        this.socket.on('disconnect', () => {
            this.isConnected = false;
            console.log('与服务器断开连接，正在尝试重连...');
            
            // 保存当前状态用于重连
            const savedUserId = localStorage.getItem('xishuashua_userId');
            const savedMatchId = localStorage.getItem('xishuashua_currentMatchId');
            
            if (savedUserId && savedMatchId) {
                // 3秒后尝试重连
                setTimeout(() => {
                    console.log('尝试恢复连接...');
                    this.reconnectMatch(savedUserId, savedMatchId);
                }, 3000);
            } else {
                // 没有match信息，显示断线提示
                alert('网络连接已断开，请刷新页面重新登录');
            }
        });

        // 登录相关
        this.socket.on('loginSuccess', (data) => this.handleLoginSuccess(data));
        this.socket.on('loginError', (data) => this.handleLoginError(data));

        // 匹配相关
        this.socket.on('matchingStatus', (data) => this.handleMatchingStatus(data));
        this.socket.on('matchFound', (data) => this.handleMatchFound(data));

        // 游戏相关
        this.socket.on('newQuestion', (data) => this.handleNewQuestion(data));
        this.socket.on('answerSubmitted', (data) => this.handleAnswerSubmitted(data));
        this.socket.on('roundResult', (data) => this.handleRoundResult(data));
        this.socket.on('waitingOpponentConfirm', (data) => this.handleWaitingOpponentConfirm(data));
        this.socket.on('gameEnded', (data) => this.handleGameEnded(data));

        // 道具相关
        this.socket.on('itemPurchased', (data) => this.handleItemPurchased(data));
        this.socket.on('itemUsed', (data) => this.handleItemUsed(data));
        this.socket.on('opponentItemUsed', (data) => this.handleOpponentItemUsed(data));
        this.socket.on('itemError', (data) => this.handleItemError(data));

        // 武器相关
        this.socket.on('weaponEquipped', (data) => this.handleWeaponEquipped(data));
        this.socket.on('equipError', (data) => this.handleEquipError(data));

        // 重连相关
        this.socket.on('reconnectSuccess', (data) => this.handleReconnectSuccess(data));
        this.socket.on('reconnectFailed', (data) => this.handleReconnectFailed(data));

        // 排行榜
        this.socket.on('leaderboard', (data) => this.handleLeaderboard(data));

        // 配置
        this.socket.on('configData', (data) => this.handleConfigData(data));

        // 在线人数
        this.socket.on('onlineCount', (data) => this.handleOnlineCount(data));
    }

    // 登录
    login(userId, username, avatar) {
        this.socket.emit('login', { userId, username, avatar });
    }

    // 登出
    logout() {
        this.socket.disconnect();
        this.socket = io();
        this.init();
    }

    // 开始匹配
    startMatching(userId) {
        this.socket.emit('startMatching', userId);
    }

    // 提交答案
    submitAnswer(matchId, playerId, answer) {
        this.socket.emit('submitAnswer', { matchId, playerId, answer });
    }

    // 确认下一题
    confirmNextRound(matchId, playerId) {
        this.socket.emit('confirmNextRound', { matchId, playerId });
    }

    // 认输
    surrender(matchId, playerId) {
        this.socket.emit('surrender', { matchId, playerId });
    }

    // 购买道具
    buyItem(playerId, itemType, price) {
        this.socket.emit('buyItem', { playerId, itemType, price });
    }

    // 使用道具
    useItem(matchId, playerId, itemType) {
        this.socket.emit('useItem', { matchId, playerId, itemType });
    }

    // 装备武器
    equipWeapon(playerId, weaponIndex) {
        this.socket.emit('equipWeapon', { playerId, weaponIndex });
    }

    // 重连到对战
    reconnectMatch(userId, matchId) {
        this.socket.emit('reconnectMatch', { userId, matchId });
    }

    // 获取配置
    getConfig() {
        this.socket.emit('getConfig');
    }

    // 获取排行榜
    getLeaderboard() {
        this.socket.emit('getLeaderboard');
    }

    // ==================== 事件处理 ====================

    handleLoginSuccess(data) {
        console.log('登录成功:', data);
        
        // 保存用户信息到 localStorage（用于重连和记住用户名）
        localStorage.setItem('xishuashua_userId', data.userId);
        localStorage.setItem('xishuashua_reconnectToken', data.reconnectToken);
        localStorage.setItem('xishuashua_username', data.username);
        localStorage.setItem('xishuashua_avatar', data.avatar);
        
        gameUI.setCurrentUser({
            id: data.userId,
            username: data.username,
            avatar: data.avatar,
            gold: data.gold,
            medals: data.medals,
            inventory: data.inventory,
            equippedWeapon: null
        });

        // 尝试恢复之前的对战
        const savedMatchId = localStorage.getItem('xishuashua_currentMatch');
        if (savedMatchId) {
            this.reconnectMatch(data.userId, savedMatchId);
        }

        // 获取排行榜
        this.getLeaderboard();
    }

    handleLoginError(data) {
        alert(data.message);
    }

    handleMatchingStatus(data) {
        gameUI.startMatching();
    }

    handleMatchFound(data) {
        console.log('匹配成功:', data);
        
        // 保存当前对战ID
        localStorage.setItem('xishuashua_currentMatch', data.matchId);
        
        gameUI.matchFound(data);
    }

    handleNewQuestion(data) {
        gameUI.newQuestion(data);
    }

    handleAnswerSubmitted(data) {
        gameUI.answerSubmitted();
    }

    handleRoundResult(data) {
        gameUI.roundResult(data);
    }
    
    handleWaitingOpponentConfirm(data) {
        gameUI.handleWaitingOpponentConfirm(data);
    }

    handleGameEnded(data) {
        console.log('游戏结束:', data);
        
        // 清除保存的对战ID
        localStorage.removeItem('xishuashua_currentMatch');
        
        gameUI.gameEnded(data);
    }

    handleItemPurchased(data) {
        gameUI.itemPurchased(data);
    }

    handleItemUsed(data) {
        gameUI.itemUsed(data);
    }

    handleOpponentItemUsed(data) {
        gameUI.opponentItemUsed(data);
    }

    handleItemError(data) {
        gameUI.showError(data.message);
    }

    handleWeaponEquipped(data) {
        gameUI.weaponEquipped(data);
    }

    handleEquipError(data) {
        gameUI.showError(data.message);
    }

    handleReconnectSuccess(data) {
        console.log('重连成功:', data);
        gameUI.reconnectSuccess(data);
    }

    handleReconnectFailed(data) {
        console.log('重连失败:', data.message);
        // 清除保存的状态
        localStorage.removeItem('xishuashua_currentMatch');
    }

    handleLeaderboard(data) {
        this.updateLeaderboardDisplay(data);
    }

    handleConfigData(data) {
        gameUI.initConfig(data);
    }

    handleOnlineCount(data) {
        gameUI.updateOnlineCount(data);
    }

    // 更新排行榜显示
    updateLeaderboardDisplay(data) {
        const container = document.getElementById('leaderboard-list');
        if (!container) return;

        container.innerHTML = '';
        
        const top10 = data.slice(0, 10);
        
        top10.forEach((user, index) => {
            const div = document.createElement('div');
            div.className = 'leaderboard-item';
            div.innerHTML = `
                <span class="rank">${index + 1}</span>
                <span class="avatar">${user.avatar || '🧝🏻‍♀️'}</span>
                <span class="name">${user.username}</span>
                <span class="medals">🏆 ${user.medals}</span>
                <span class="gold">💰 ${user.gold}</span>
            `;
            container.appendChild(div);
        });
    }
}

// Socket 管理器实例
const socketManager = new SocketManager();