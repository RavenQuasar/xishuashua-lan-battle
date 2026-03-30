/**
 * 游戏 UI 和逻辑控制 (v2.1)
 */

class GameUI {
    constructor() {
        this.currentUser = null;
        this.currentMatch = null;
        this.selectedAnswer = null;
        this.canSubmit = true;
        this.selectedAvatar = '🧝🏻‍♀️';
        this.equippedWeapon = null;
        this.opponentName = '';
        
        this.initEventListeners();
    }

    initEventListeners() {
        // 登录
        document.getElementById('login-btn').addEventListener('click', () => this.handleLogin());
        
        // 退出
        document.getElementById('logout-btn').addEventListener('click', () => this.handleLogout());
        
        // 开始匹配
        document.getElementById('start-match-btn').addEventListener('click', () => this.handleStartMatching());
        
        // 提交答案
        document.getElementById('submit-answer-btn').addEventListener('click', () => this.handleSubmitAnswer());
        
        // 确认下一轮
        document.getElementById('confirm-round-btn').addEventListener('click', () => this.handleConfirmNextRound());
        
        // 认输
        document.getElementById('surrender-btn').addEventListener('click', () => this.handleSurrender());
        
        // 返回大厅（结果页）
        document.getElementById('back-to-lobby-result-btn').addEventListener('click', () => this.handleBackToLobby());
        
        // 商店购买
        document.querySelectorAll('.btn-buy').forEach(btn => {
            btn.addEventListener('click', (e) => this.handleBuyItem(e));
        });
        
        // 战斗中使用道具
        document.querySelectorAll('.battle-items .item-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.handleUseItem(e));
        });
    }

    // 初始化头像选择（兼容老浏览器：emoji+文字双备选）
    initAvatarSelect(avatars) {
        const container = document.getElementById('avatar-select');
        container.innerHTML = '';
        
        const avatarTexts = {
            '🧝🏻‍♀️': '精灵', '🧙🏻‍♀️': '女巫', '🧙🏻': '法师', '🧙🏻‍♂️': '男巫', '🧌': '小怪',
            '🧛‍♀️': '吸血鬼', '🧛': '德古拉', '🧟‍♀️': '女尸', '🧟': '僵尸', '🥷🏻': '忍者',
            '🧚‍♀️': '仙子', '🐶': '狗', '🐱': '猫', '🐯': '虎', '🐸': '蛙'
        };
        
        avatars.forEach((avatar, index) => {
            const div = document.createElement('div');
            div.className = 'avatar-option' + (index === 0 ? ' selected' : '');
            // 尝试显示emoji，如果不支持则显示文字
            div.textContent = avatar;
            div.dataset.emoji = avatar;
            div.title = avatarTexts[avatar] || avatar;
            div.addEventListener('click', () => {
                document.querySelectorAll('.avatar-option').forEach(el => el.classList.remove('selected'));
                div.classList.add('selected');
                this.selectedAvatar = avatar;
            });
            container.appendChild(div);
        });
    }

    // 处理登录
    handleLogin() {
        const username = document.getElementById('username').value.trim();
        
        if (!username) {
            alert('请输入你的姓名！');
            return;
        }
        
        const userId = `user_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        
        socketManager.login(userId, username, this.selectedAvatar);
    }

    // 处理退出
    handleLogout() {
        socketManager.logout();
        this.showScreen('login-screen');
        document.getElementById('username').value = '';
    }

    // 开始匹配
    handleStartMatching() {
        if (!this.currentUser) return;
        socketManager.startMatching(this.currentUser.id);
    }

    // 提交答案
    handleSubmitAnswer() {
        if (!this.selectedAnswer || !this.canSubmit || !this.currentMatch) return;
        
        this.canSubmit = false;
        document.getElementById('submit-answer-btn').disabled = true;
        
        socketManager.submitAnswer(this.currentMatch.matchId, this.currentUser.id, this.selectedAnswer);
    }

    // 确认下一题
    handleConfirmNextRound() {
        if (!this.currentMatch) return;
        
        const btn = document.getElementById('confirm-round-btn');
        btn.disabled = true;
        btn.textContent = '等待对手...';
        
        socketManager.confirmNextRound(this.currentMatch.matchId, this.currentUser.id);
    }
    
    // 等待对手确认
    handleWaitingOpponentConfirm(data) {
        // 保持当前状态，等待对手确认
    }
    
    // 双方确认后进入下一题
    bothConfirmed() {
        document.getElementById('confirm-round-btn').style.display = 'none';
        document.getElementById('submit-answer-btn').style.display = 'inline-block';
        document.getElementById('submit-answer-btn').disabled = true;
    }

    // 认输
    handleSurrender() {
        if (!this.currentMatch) return;
        
        if (confirm('确定要认输吗？')) {
            socketManager.surrender(this.currentMatch.matchId, this.currentUser.id);
        }
    }

    // 返回大厅
    handleBackToLobby() {
        this.currentMatch = null;
        this.selectedAnswer = null;
        this.canSubmit = true;
        
        this.showScreen('lobby-screen');
        this.updateLobbyInventory();
        this.updateGoldDisplay();
    }

    // 购买道具
    handleBuyItem(event) {
        const btn = event.target;
        const itemType = btn.dataset.item;
        const price = parseInt(btn.dataset.price);
        
        if (!this.currentUser) return;
        
        socketManager.buyItem(this.currentUser.id, itemType, price);
    }

    // 使用道具
    handleUseItem(event) {
        const btn = event.target.closest('.item-btn');
        if (!btn) return;
        
        const itemType = btn.dataset.item;
        
        if (!this.currentMatch) {
            alert('请先开始匹配！');
            return;
        }
        
        socketManager.useItem(this.currentMatch.matchId, this.currentUser.id, itemType);
    }

    // 装备武器
    handleEquipWeapon(weaponIndex) {
        if (!this.currentUser) return;
        socketManager.equipWeapon(this.currentUser.id, weaponIndex);
    }

    // 显示屏幕
    showScreen(screenId) {
        document.querySelectorAll('.screen').forEach(screen => {
            screen.classList.remove('active');
        });
        document.getElementById(screenId).classList.add('active');
    }

    // 更新金币显示
    updateGoldDisplay() {
        if (this.currentUser) {
            document.getElementById('gold-count').textContent = this.currentUser.gold;
            document.getElementById('medal-count').textContent = this.currentUser.medals;
            document.getElementById('display-username').textContent = this.currentUser.username;
            document.getElementById('user-avatar').textContent = this.currentUser.avatar;
        }
    }

    // 更新商店道具数量显示
    updateShopItemCounts() {
        const items = this.currentUser?.inventory || [];
        
        document.querySelectorAll('.shop-item .item-count').forEach(span => {
            const itemType = span.dataset.item;
            const item = items.find(i => i.type === itemType);
            if (item && item.count > 0) {
                span.textContent = `x${item.count}`;
            } else {
                span.textContent = '';
            }
        });
    }

    // 更新大厅背包显示
    updateLobbyInventory() {
        const items = this.currentUser?.inventory || [];
        const inventoryEl = document.getElementById('lobby-inventory');
        if (!inventoryEl) return;
        
        inventoryEl.innerHTML = '';
        
        for (let i = 0; i < 4; i++) {
            const slot = document.createElement('div');
            slot.className = 'inventory-slot';
            
            if (items[i]) {
                const item = items[i];
                if (item.damage !== undefined) {
                    slot.textContent = item.emoji;
                    slot.title = `${item.name} (伤害+${item.damage})`;
                    slot.classList.add('weapon', 'occupied');
                    slot.addEventListener('click', () => this.handleEquipWeapon(i));
                } else if (item.count > 0) {
                    const icons = { heal: '🍎', shield: '🛡️', doubleDmg: '⚡', randomAnswer: '❓' };
                    slot.textContent = `${icons[item.type]}x${item.count}`;
                    slot.classList.add('occupied');
                }
            }
            
            inventoryEl.appendChild(slot);
        }
        
        const weaponEl = document.getElementById('equipped-weapon');
        if (this.equippedWeapon) {
            weaponEl.innerHTML = `⚔️ 装备中: ${this.equippedWeapon.emoji} ${this.equippedWeapon.name} (+${this.equippedWeapon.damage}伤害)`;
            weaponEl.style.display = 'block';
        } else {
            weaponEl.style.display = 'none';
        }
        
        const countEl = document.querySelector('.inventory-count');
        if (countEl) {
            countEl.textContent = `(${items.length}/4)`;
        }
    }

    // 更新道具显示（战斗中的道具栏 - 动态背包）
    updateItemsDisplay() {
        const items = this.currentUser?.inventory || [];
        const inventoryEl = document.getElementById('battle-inventory');
        if (!inventoryEl) return;
        
        inventoryEl.innerHTML = '';
        
        // 显示4格背包
        for (let i = 0; i < 4; i++) {
            const slot = document.createElement('div');
            slot.className = 'battle-inventory-slot';
            
            if (items[i]) {
                const item = items[i];
                if (item.damage !== undefined) {
                    // 武器
                    slot.textContent = item.emoji;
                    slot.title = `${item.name} (+${item.damage}伤害) 点击装备`;
                    slot.classList.add('weapon', 'has-item');
                    slot.dataset.index = i;
                    slot.addEventListener('click', () => this.handleEquipWeapon(i));
                } else if (item.count > 0) {
                    // 道具
                    const icons = { heal: '🍎', shield: '🛡️', doubleDmg: '⚡', randomAnswer: '❓' };
                    slot.textContent = icons[item.type] || '❓';
                    slot.title = this.getItemName(item.type);
                    slot.classList.add('has-item');
                    slot.dataset.type = item.type;
                    slot.addEventListener('click', () => this.handleUseItemInBattle(item.type));
                }
            }
            
            inventoryEl.appendChild(slot);
        }
        
        // 更新武器栏
        const weaponSlot = document.getElementById('battle-weapon-slot');
        if (this.equippedWeapon) {
            weaponSlot.textContent = this.equippedWeapon.emoji;
            weaponSlot.title = `${this.equippedWeapon.name} (+${this.equippedWeapon.damage})`;
            weaponSlot.classList.add('equipped');
        } else {
            weaponSlot.textContent = '';
            weaponSlot.title = '空';
            weaponSlot.classList.remove('equipped');
        }
    }
    
    // 获取道具名称
    getItemName(type) {
        const names = { heal: '回血', shield: '护盾', doubleDmg: '双倍伤害', randomAnswer: '随机答案' };
        return names[type] || type;
    }
    
    // 在战斗中使用道具
    handleUseItemInBattle(itemType) {
        if (!this.currentMatch) {
            alert('请先开始匹配！');
            return;
        }
        
        socketManager.useItem(this.currentMatch.matchId, this.currentUser.id, itemType);
    }

    // 设置当前用户
    setCurrentUser(userData) {
        this.currentUser = userData;
        this.equippedWeapon = userData.equippedWeapon || null;
        
        this.updateGoldDisplay();
        this.updateLobbyInventory();
        this.updateShopItemCounts();
        
        this.showScreen('lobby-screen');
    }

    // 开始匹配
    startMatching() {
        document.getElementById('match-status').style.display = 'none';
        document.getElementById('waiting-info').style.display = 'block';
    }

    // 匹配成功
    matchFound(data) {
        this.currentMatch = {
            matchId: data.matchId,
            role: data.role,
            myName: data.myName
        };
        
        this.opponentName = data.opponent.username;
        
        document.getElementById('my-avatar').textContent = this.currentUser.avatar;
        document.getElementById('my-name').textContent = data.myName;
        
        document.getElementById('opponent-avatar').textContent = data.opponent.avatar || '🧙🏻';
        document.getElementById('opponent-name').textContent = data.opponent.username;
        
        this.updateHp(300, 300);
        
        // 更新背包数据
        if (data.inventory) {
            this.currentUser.inventory = data.inventory;
        }
        
        // 显示武器栏（仅在右侧武器栏）
        const battleWeaponSlot = document.getElementById('battle-weapon-slot');
        if (this.equippedWeapon) {
            battleWeaponSlot.textContent = this.equippedWeapon.emoji;
            battleWeaponSlot.title = `${this.equippedWeapon.name} (+${this.equippedWeapon.damage})`;
            battleWeaponSlot.classList.add('equipped');
        } else {
            battleWeaponSlot.textContent = '';
            battleWeaponSlot.title = '空';
            battleWeaponSlot.classList.remove('equipped');
        }

        // 更新背包显示
        this.updateItemsDisplay();
        
        this.showScreen('battle-screen');
        document.getElementById('waiting-info').style.display = 'none';
        document.getElementById('match-status').style.display = 'block';
        document.getElementById('battle-message').style.display = 'none';
    }

    // 收到新题目
    newQuestion(data) {
        this.currentMatch.matchId = data.matchId;
        this.selectedAnswer = null;
        this.canSubmit = true;
        
        document.getElementById('round-number').textContent = data.round;
        document.getElementById('battle-message').style.display = 'none';
        
        document.getElementById('submit-answer-btn').style.display = 'inline-block';
        document.getElementById('submit-answer-btn').disabled = true;
        document.getElementById('confirm-round-btn').style.display = 'none';
        document.getElementById('waiting-opponent').style.display = 'none';
        
        document.getElementById('question-text').textContent = data.question.question;
        
        const optionsContainer = document.getElementById('answer-options');
        optionsContainer.innerHTML = '';
        
        data.question.options.forEach(option => {
            const btn = document.createElement('button');
            btn.className = 'answer-option';
            btn.textContent = `${option.tag}. ${option.text}`;
            btn.dataset.answer = option.tag;
            btn.addEventListener('click', () => this.selectAnswer(option.tag, btn));
            optionsContainer.appendChild(btn);
        });
        
        // 更新背包数据
        if (data.inventory) {
            this.currentUser.inventory = data.inventory;
        }
        
        this.updateItemsDisplay();
    }

    // 选择答案（支持多选题）
    selectAnswer(answer, btn) {
        if (!this.canSubmit || !this.currentMatch) return;
        
        // 检查是否是新的题目（需要清除之前的选择）
        if (!this.lastQuestionId || this.lastQuestionId !== this.currentMatch.currentQuestionId) {
            this.selectedAnswers = []; // 重置多选答案
            this.lastQuestionId = this.currentMatch.currentQuestionId;
        }
        
        const answerIndex = this.selectedAnswers.indexOf(answer);
        if (answerIndex > -1) {
            // 已选择，取消选择
            this.selectedAnswers.splice(answerIndex, 1);
            btn.classList.remove('selected');
        } else {
            // 新选择
            this.selectedAnswers.push(answer);
            btn.classList.add('selected');
        }
        
        // 更新提交按钮状态
        this.selectedAnswer = this.selectedAnswers.sort().join('');
        document.getElementById('submit-answer-btn').disabled = this.selectedAnswers.length === 0;
    }

    // 答案提交成功（增加倒计时显示）
    answerSubmitted() {
        // 锁定选项，不能修改
        this.canSubmit = false;
        document.querySelectorAll('.answer-option').forEach(btn => {
            btn.disabled = true;
            btn.style.cursor = 'not-allowed';
        });
        
        // 显示"等待对方"
        document.getElementById('submit-answer-btn').style.display = 'none';
        document.getElementById('waiting-opponent').style.display = 'inline-block';
        
        // 显示倒计时（对方有15秒答题时间）
        this.startCountdown(15);
    }
    
    // 倒计时功能
    startCountdown(seconds) {
        const timerEl = document.getElementById('countdown-timer');
        const secondsEl = document.getElementById('countdown-seconds');
        
        timerEl.style.display = 'inline-block';
        let remaining = seconds;
        secondsEl.textContent = remaining;
        
        if (this.countdownInterval) {
            clearInterval(this.countdownInterval);
        }
        
        this.countdownInterval = setInterval(() => {
            remaining--;
            secondsEl.textContent = remaining;
            
            if (remaining <= 0) {
                clearInterval(this.countdownInterval);
                timerEl.style.display = 'none';
            }
        }, 1000);
    }
    
    // 停止倒计时
    stopCountdown() {
        if (this.countdownInterval) {
            clearInterval(this.countdownInterval);
            this.countdownInterval = null;
        }
        document.getElementById('countdown-timer').style.display = 'none';
    }

    // 回合结果（修复：显示正确答案，等待双方确认）
    roundResult(data) {
        // 停止倒计时
        this.stopCountdown();
        
        const result = data.result;
        const myKey = this.currentMatch.role === 'hero' ? 'A' : 'B';
        const opponentKey = myKey === 'A' ? 'B' : 'A';
        
        // 更新血量
        this.updateHp(data.currentHp.A, data.currentHp.B);
        
        // 更新背包（如果有掉落）
        if (data.inventory && this.currentUser) {
            this.currentUser.inventory = data.inventory;
            this.updateLobbyInventory();
            this.updateItemsDisplay();
        }
        
        // 使用服务器传来的伤害值
        const myCorrect = result[myKey].correct;
        const opponentCorrect = result[opponentKey].correct;
        const myDamage = data.myDamage || 0;
        const opponentDamage = data.opponentDamage || 0;
        
        const messageEl = document.getElementById('battle-message');
        
        // 显示正确答案
        const correctAnswers = data.correctAnswers || [];
        const correctText = correctAnswers.join(', ');
        
        if (myCorrect && opponentCorrect) {
            messageEl.textContent = `都答对了，你们打了个平手。正确答案：${correctText}`;
            messageEl.className = 'battle-message info';
        } else if (myCorrect && !opponentCorrect) {
            messageEl.textContent = `答对！正确答案：${correctText}。你对${this.opponentName}造成${myDamage}点伤害`;
            messageEl.className = 'battle-message success';
        } else if (!myCorrect && opponentCorrect) {
            messageEl.textContent = `答错！正确答案：${correctText}。你受到${opponentDamage}点伤害`;
            messageEl.className = 'battle-message danger';
        } else {
            messageEl.textContent = `都答错了，正确答案：${correctText}。你受到${opponentDamage}点伤害`;
            messageEl.className = 'battle-message danger';
        }
        
        messageEl.style.display = 'block';
        
        // 隐藏提交按钮和等待提示，显示"等待下一题"按钮
        document.getElementById('submit-answer-btn').style.display = 'none';
        document.getElementById('waiting-opponent').style.display = 'none';
        document.getElementById('confirm-round-btn').textContent = '等待对手...';
        document.getElementById('confirm-round-btn').disabled = true;
        document.getElementById('confirm-round-btn').style.display = 'inline-block';
        
    // 武器掉落提示并更新背包
    console.log('[掉落] myKey=' + myKey + ', weaponDrop=' + (result[myKey].weaponDrop ? result[myKey].weaponDrop.name : 'null'));
    if (result[myKey].weaponDrop) {
            const msg = result[myKey].weaponDropMessage;
            if (msg) {
                setTimeout(() => alert(msg), 500);
            } else {
                const weapon = result[myKey].weaponDrop;
                setTimeout(() => alert(`获得武器: ${weapon.emoji} ${weapon.name} (+${weapon.damage}伤害)`), 500);
            }
        }
        
        // 道具掉落提示并更新背包
        if (result[myKey].itemDrop) {
            const item = result[myKey].itemDrop;
            const itemMsg = result[myKey].itemDropMessage || `获得道具: ${item.name}`;
            setTimeout(() => alert(itemMsg), 500);
        }
        
        // 更新背包
        if (result[myKey].weaponDrop || result[myKey].itemDrop) {
            // 确保先用服务器发来的最新inventory更新
            if (data.inventory && this.currentUser) {
                this.currentUser.inventory = data.inventory;
            }
            this.updateLobbyInventory();
        }
        
        // 更新道具显示
        this.updateItemsDisplay();
    }

    // 显示等待对手
    showWaitingOpponent() {
        document.getElementById('submit-answer-btn').style.display = 'none';
        document.getElementById('waiting-opponent').style.display = 'inline-block';
    }

    // 更新血量显示
    updateHp(myHp, opponentHp) {
        const maxHp = 300;
        
        document.getElementById('my-hp').textContent = myHp;
        document.getElementById('my-hp-fill').style.width = `${(myHp / maxHp) * 100}%`;
        
        document.getElementById('opponent-hp').textContent = opponentHp;
        document.getElementById('opponent-hp-fill').style.width = `${(opponentHp / maxHp) * 100}%`;
    }

    // 道具使用成功
    itemUsed(data) {
        if (data.success) {
            // 更新背包
            this.currentUser.inventory = data.inventory;
            this.updateItemsDisplay();
            this.updateLobbyInventory();
            
            // 更新我的状态
            document.getElementById('my-shield').style.display = data.hasShield ? 'inline' : 'none';
            document.getElementById('my-double').style.display = data.doubleDamage ? 'inline' : 'none';
            
            // 如果使用了回血道具，更新血量显示
            if (data.itemType === 'heal') {
                this.updateHp(data.playerHp, null);
            }
        }
    }

    // 对手使用道具
    opponentItemUsed(data) {
        document.getElementById('opponent-shield').style.display = data.opponentHasShield ? 'inline' : 'none';
        document.getElementById('opponent-double').style.display = data.opponentDoubleDamage ? 'inline' : 'none';
    }

    // 武器装备成功
    weaponEquipped(data) {
        this.equippedWeapon = data.equippedWeapon;
        
        // 更新背包数据
        if (data.inventory && this.currentUser) {
            this.currentUser.inventory = data.inventory;
        }
        
        // 更新武器栏显示
        const weaponSlot = document.getElementById('battle-weapon-slot');
        if (this.equippedWeapon) {
            weaponSlot.textContent = this.equippedWeapon.emoji;
            weaponSlot.title = `${this.equippedWeapon.name} (+${this.equippedWeapon.damage})`;
            weaponSlot.classList.add('equipped');
        } else {
            weaponSlot.textContent = '';
            weaponSlot.classList.remove('equipped');
        }
        
        this.updateLobbyInventory();
        this.updateItemsDisplay();
        alert(`已装备: ${data.equippedWeapon.emoji} ${data.equippedWeapon.name}`);
    }

    // 游戏结束（修复：正确保存金币、勋章、道具）
    gameEnded(data) {
        const isWin = data.result.winner === (this.currentMatch.role === 'hero' ? 'A' : 'B') || data.result.winner === 'draw';
        
        const titleEl = document.getElementById('result-title');
        const emojiEl = document.getElementById('result-emoji');
        
        if (data.result.winner === 'draw') {
            titleEl.textContent = '平局';
            emojiEl.textContent = '🤝';
        } else if (isWin) {
            titleEl.textContent = '胜利！🎉';
            emojiEl.textContent = '🏆';
        } else {
            titleEl.textContent = '失败';
            emojiEl.textContent = '💪';
        }
        
        const myStats = this.currentMatch.role === 'hero' ? data.finalStats.A : data.finalStats.B;
        const opponentStats = this.currentMatch.role === 'hero' ? data.finalStats.B : data.finalStats.A;
        
        document.getElementById('result-my-hp').textContent = Math.max(0, myStats.hp);
        document.getElementById('result-reason').textContent = data.result.reason || '游戏结束';
        document.getElementById('result-gold').textContent = myStats.gold;
        document.getElementById('result-medals').textContent = myStats.medals;
        
        this.showScreen('result-screen');
        
        // 更新当前用户状态（从服务器获取最新数据）
        this.currentUser.gold = myStats.gold;
        this.currentUser.medals = myStats.medals;
        
        // 清除本地保存的对战信息
        localStorage.removeItem('xishuashua_currentMatchId');
    }

    // 重连成功
    reconnectSuccess(data) {
        this.currentMatch = {
            matchId: data.matchId,
            role: data.role
        };
        
        this.opponentName = data.opponent.username;
        
        document.getElementById('my-avatar').textContent = this.currentUser.avatar;
        document.getElementById('my-name').textContent = this.currentUser.username;
        document.getElementById('my-role').textContent = data.role === 'hero' ? '英雄' : '怪物';
        
        document.getElementById('opponent-avatar').textContent = data.opponent.avatar;
        document.getElementById('opponent-name').textContent = data.opponent.username;
        
        this.updateHp(data.currentHp, data.opponentHp);
        
        if (data.status === 'answering' && data.question) {
            this.newQuestion({
                matchId: data.matchId,
                round: data.round,
                question: data.question
            });
        } else if (data.status === 'confirming') {
            document.getElementById('submit-answer-btn').style.display = 'none';
            document.getElementById('confirm-round-btn').style.display = 'inline-block';
        }
        
        this.showScreen('battle-screen');
    }

    // 更新在线人数
    updateOnlineCount(data) {
        document.getElementById('online-count').textContent = `在线玩家：${data.totalUsers}`;
        document.getElementById('waiting-count').textContent = data.waitingCount;
    }

    // 道具购买成功
    itemPurchased(data) {
        this.currentUser.gold = data.gold;
        this.updateGoldDisplay();
        
        this.currentUser.inventory = data.inventory;
        this.updateLobbyInventory();
        this.updateShopItemCounts();
    }

    // 显示错误
    showError(message) {
        alert(message);
    }

    // 初始化配置（修复：自动填充保存的用户名和头像）
    initConfig(configData) {
        this.initAvatarSelect(configData.avatars);
        this.config = configData;
        
        // 自动填充保存的用户名和头像
        const savedUsername = localStorage.getItem('xishuashua_username');
        const savedAvatar = localStorage.getItem('xishuashua_avatar');
        
        if (savedUsername) {
            document.getElementById('username').value = savedUsername;
        }
        
        // 如果有保存的头像，自动选中
        if (savedAvatar) {
            const options = document.querySelectorAll('.avatar-option');
            options.forEach(opt => {
                if (opt.dataset.emoji === savedAvatar || opt.textContent === savedAvatar) {
                    opt.classList.add('selected');
                    this.selectedAvatar = savedAvatar;
                } else {
                    opt.classList.remove('selected');
                }
            });
        }
    }
}

const gameUI = new GameUI();