/**
 * 喜刷刷配置文件
 * 可根据需要调整各项参数
 */

module.exports = {
  // 玩家属性
  player: {
    defaultHP: 300,           // 默认血量
    baseDamage: 5,            // 基础伤害
    maxInventorySlots: 4,     // 背包最大格子数（大厅）
  },

  // 暴击系统
  crit: {
    baseCritRate: 0.03,       // 暴击概率 3%
    critDamage: 1.2,          // 暴击伤害 120%
    damageFluctuation: 0.2,   // 伤害浮动 20%
  },

  // 可选头像
  avatars: [
    '🧝🏻‍♀️', '🧙🏻‍♀️', '🧙🏻', '🧙🏻‍♂️', '🧌', 
    '🧛‍♀️', '🧛', '🧟‍♀️', '🧟', '🥷🏻', 
    '🧚‍♀️', '🐶', '🐱', '🐯', '🐸'
  ],

  // 武器系统
  weapons: [
    { id: 'spoon',     emoji: '🥄', name: '勺子',  damage: 5,  dropRate: 0.80 },
    { id: 'ball',      emoji: '⚽',  name: '足球',  damage: 6,  dropRate: 0.70 },
    { id: 'crutch',    emoji: '🩼', name: '拐杖',  damage: 7,  dropRate: 0.60 },
    { id: 'wrench',    emoji: '🔧', name: '扳手',  damage: 8,  dropRate: 0.55 },
    { id: 'hammer',    emoji: '🔨', name: '锤子',  damage: 9,  dropRate: 0.50 },
    { id: 'pickaxe',   emoji: '⛏️', name: '镐',    damage: 10, dropRate: 0.45 },
    { id: 'shovel',    emoji: '🪏', name: '铲子',  damage: 11, dropRate: 0.40 },
    { id: 'chisel',    emoji: '🪚', name: '凿子',  damage: 12, dropRate: 0.35 },
    { id: 'knife',     emoji: '🔪', name: '刀',    damage: 13, dropRate: 0.30 },
    { id: 'sword',     emoji: '🗡️', name: '剑',    damage: 15, dropRate: 0.25 },
    { id: 'broom',     emoji: '🧹', name: '扫帚',  damage: 18, dropRate: 0.22 },
    { id: 'spear',     emoji: '⚔️', name: '矛',    damage: 20, dropRate: 0.20 },
  ],

  // 武器掉落概率
  weaponDrop: {
    baseChance: 0.20,         // 基础掉落概率 20%
  },

  // 道具掉落概率（答题后）
  itemDrop: {
    baseChance: 0.10,         // 基础掉落概率 10%
  },

  // 道具商店
  items: {
    heal: { name: '回血苹果', emoji: '🍎', price: 5, healAmount: 50 },
    shield: { name: '护盾', emoji: '🛡️', price: 10, blockDamage: true },
    doubleDmg: { name: '双倍伤害', emoji: '⚡', price: 10, duration: 1 },
    randomAnswer: { name: '随机答案', emoji: '❓', price: 15 },
  },

  // 游戏设置
  game: {
    matchTimeout: 90000,      // 对战超时 90秒
    questionTime: 30,         // 答题时间 30秒
    initialGold: 10,          // 初始金币
  }
};