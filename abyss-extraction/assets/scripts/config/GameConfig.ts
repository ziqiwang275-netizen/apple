// ============================================================================
// 《深渊秘境：暗黑史诗》核心静态配置表 (Cocos Creator 3.8.x)
// ============================================================================

export type LootRarity = 'white' | 'green' | 'blue' | 'purple' | 'gold' | 'red';

export type WeaponAttackType =
    | 'arcane_bolt'   // 秘法奥术杖：追踪飞弹
    | 'pierce_arrow'  // 精灵月神弓：穿透狙击
    | 'whip_arc'      // 猩红恶魔鞭：扇形横扫吸血
    | 'flame_cleave'  // 龙焰巨剑：重劈+扇形火浪
    | 'summon_skull'  // 死灵魔典：召唤骷髅/黑骑
    | 'orbit_shield'  // 圣殿审判盾：环绕旋转盾
    | 'shadow_dagger' // 暗影飞刃：高频飞刀
    | 'thunder_flask';// 炼金雷霆瓶：投掷感电雷池

export interface ChapterConfig {
    id: number;
    name: string;
    subtitle: string;
    ticketCost: number;
    durationSec: number;
    monsterMult: number;
    monsterDmgMult: number;
    bossName: string;
    bossHp: number;
    extractSec: number;
    bigRedChance: number;
    exclusiveBigRedIds: string[];
    unlockGoalValue: number;
    conquestGoldGoal: number;
    conquestExtractGoal: number;
    firstClearRewardGold: number;
    firstClearRewardDiamond: number;
    unlockWeaponId?: string;
    // 场景视觉暗黑配色
    floorNames: string[];
    wallHex: string;
    wardHex: string;
    bgHex: string;
    gridHex: string;
    accentHex: string;
    fogHex: string;
    specialEventName: string;
}

export interface WeaponBranch {
    id: string;
    name: string;
    desc: string;
    statKey: 'damage' | 'count' | 'speed' | 'range' | 'vamp' | 'area';
    statVal: number;
}

export interface WeaponConfig {
    id: string;
    name: string;
    theme: string;
    attackType: WeaponAttackType;
    baseDamage: number;
    cooldown: number;
    range: number;
    colorHex: string;
    unlockCostGold: number;
    defaultUnlocked: boolean;
    superName: string;
    superDesc: string;
    mythicName: string;
    mythicSkillName: string;
    mythicSkillDesc: string;
    bigRedId: string;
    branches: WeaponBranch[];
}

export interface LootConfig {
    id: string;
    name: string;
    rarity: LootRarity;
    w: number;
    h: number;
    value: number;
    chapterId: number; // 1..8 严格对应产出章节，0 表示通用未鉴定匣
    desc: string;
    isUnidentified?: boolean;
    isBigRed?: boolean;
    fuseWeaponId?: string; // 对应可融合/神铸的武器 ID，'ALL' 表示通用
    carryEffect?: string;  // 局内携带的负面/博弈提示
    iconText: string;
}

export interface GreedPerkConfig {
    id: string;
    name: string;
    icon?: string;
    shortDesc?: string;
    desc: string;
    rarity: 'purple' | 'gold';
    effectKey:
        | 'bag_expand'
        | 'chest_radar'
        | 'greed_luck'
        | 'fast_extract'
        | 'stealth'
        | 'glass_cannon'
        | 'hoarder_might'
        | 'time_thief'
        | 'vamp_pact'
        | 'crit_eye'
        | 'chain_lightning';
    maxStack?: number;
}

export interface WeaponSynergyConfig {
    id: string;
    name: string;
    icon: string;
    w1: string;
    w2: string;
    colorHex: string;
    desc: string;
}

export interface BloodlineCardConfig {
    id: string;
    blKey: string;
    name: string;
    icon: string;
    shortDesc: string;
    colorHex: string;
}

export interface ConsumableConfig {
    id: string;
    name: string;
    icon: string;
    costGold: number;
    alchemyReqLv: number;
    desc: string;
    cooldown: number;
}

export interface BloodlineConfig {
    id: string;
    name: string;
    desc: string;
    skillTag: string;
    colorHex: string;
    unlockDesc: string;
    unlockCostGold: number;
    bonusKey: 'exp' | 'extract_shield' | 'chest_speed' | 'greed_fortune' | 'elite_heal' | 'astral_extract';
}

export interface GodForgeTierConfig {
    tier: number;
    bigRedCost: number;
    goldCost: number;
    atkBonusPct: number;
    redCardWeightPct: number;
    perkDesc: string;
}

export const RARITY_COLORS: Record<LootRarity, string> = {
    white: '#d4d4d8',
    green: '#4ade80',
    blue: '#60a5fa',
    purple: '#c084fc',
    gold: '#fbbf24',
    red: '#ff3b4e',
};

export const RARITY_NAMES: Record<LootRarity, string> = {
    white: '普通',
    green: '精良',
    blue: '稀有',
    purple: '史诗',
    gold: '传说',
    red: '暗黑大红',
};

// -------------------- 8 大暗黑史诗秘境章节 --------------------
export const CHAPTERS: ChapterConfig[] = [
    {
        id: 1,
        name: '迷雾精灵古树',
        subtitle: '手绘翡翠世界树 · 0门票免费摸金',
        ticketCost: 0,
        durationSec: 315,
        monsterMult: 1.20,
        monsterDmgMult: 1.22,
        bossName: '枯萎德鲁伊',
        bossHp: 2400,
        extractSec: 6.5,
        bigRedChance: 0.022,
        exclusiveBigRedIds: ['red_tree_heart'],
        unlockGoalValue: 45000,
        conquestGoldGoal: 45000,
        conquestExtractGoal: 1,
        firstClearRewardGold: 10000,
        firstClearRewardDiamond: 60,
        unlockWeaponId: 'whip_crimson',
        floorNames: ['第1域·树根圣所', '第2域·月光林廊', '第3域·翡翠秘殿', '第4域·古藤禁庭', '第5域·古树王冠'],
        wallHex: '#131e18',
        wardHex: '#4ad69b',
        bgHex: '#101f19',
        gridHex: '#183026',
        accentHex: '#34d399',
        fogHex: '#06100c',
        specialEventName: '月光泉涌：场地中央泉水可缓慢回血',
    },
    {
        id: 2,
        name: '沦陷魔法学院',
        subtitle: '手绘禁忌奥术塔 · 监控魔眼与传送书柜',
        ticketCost: 2200,
        durationSec: 330,
        monsterMult: 2.05,
        monsterDmgMult: 1.58,
        bossName: '堕落首席导师',
        bossHp: 4800,
        extractSec: 7.0,
        bigRedChance: 0.027,
        exclusiveBigRedIds: ['red_forbidden_tome', 'red_philosopher_stone'],
        unlockGoalValue: 78000,
        conquestGoldGoal: 78000,
        conquestExtractGoal: 1,
        firstClearRewardGold: 18000,
        firstClearRewardDiamond: 85,
        unlockWeaponId: 'flask_thunder',
        floorNames: ['第1域·学院正厅', '第2域·炼金密阁', '第3域·禁忌书库', '第4域·秘法回廊', '第5域·星象塔顶'],
        wallHex: '#161326',
        wardHex: '#8b96ff',
        bgHex: '#221d3b',
        gridHex: '#211f3d',
        accentHex: '#8b96ff',
        fogHex: '#080714',
        specialEventName: '奥术警报：每 60 秒刷新魔法哨卫',
    },
    {
        id: 3,
        name: '矮人焦土矿窟',
        subtitle: '手绘熔岩符文殿 · 龙息火口与晶脉',
        ticketCost: 4200,
        durationSec: 345,
        monsterMult: 3.30,
        monsterDmgMult: 2.00,
        bossName: '失控黑铁巨像',
        bossHp: 9000,
        extractSec: 7.5,
        bigRedChance: 0.032,
        exclusiveBigRedIds: ['red_dwarf_heart'],
        unlockGoalValue: 125000,
        conquestGoldGoal: 125000,
        conquestExtractGoal: 1,
        firstClearRewardGold: 32000,
        firstClearRewardDiamond: 115,
        unlockWeaponId: 'shield_holy',
        floorNames: ['第1域·石门前厅', '第2域·符文锻殿', '第3域·秘银晶窟', '第4域·地心熔道', '第5域·矮人王库'],
        wallHex: '#21150e',
        wardHex: '#f5a536',
        bgHex: '#332116',
        gridHex: '#332118',
        accentHex: '#f5a536',
        fogHex: '#120a07',
        specialEventName: '矿脉坍塌：爆出额外高价值宝石',
    },
    {
        id: 4,
        name: '沉没海妖神殿',
        subtitle: '手绘幽蓝海底殿 · 潮汐结界秘境',
        ticketCost: 7200,
        durationSec: 360,
        monsterMult: 5.05,
        monsterDmgMult: 2.48,
        bossName: '深海海妖女皇',
        bossHp: 15500,
        extractSec: 8.0,
        bigRedChance: 0.038,
        exclusiveBigRedIds: ['red_tide_tear'],
        unlockGoalValue: 185000,
        conquestGoldGoal: 185000,
        conquestExtractGoal: 1,
        firstClearRewardGold: 50000,
        firstClearRewardDiamond: 145,
        unlockWeaponId: 'dagger_shadow',
        floorNames: ['第1域·沉船神廊', '第2域·珊瑚圣厅', '第3域·娜迦祭殿', '第4域·深渊海渊', '第5域·海皇寝宫'],
        wallHex: '#0c1a26',
        wardHex: '#45c4ff',
        bgHex: '#13293d',
        gridHex: '#142c42',
        accentHex: '#45c4ff',
        fogHex: '#050d14',
        specialEventName: '深海暗潮：周期减速并暴露沉船金箱',
    },
    {
        id: 5,
        name: '猩红恶魔城',
        subtitle: '手绘哥特血月古堡 · 血祭坛与圣棺',
        ticketCost: 11500,
        durationSec: 375,
        monsterMult: 7.50,
        monsterDmgMult: 3.02,
        bossName: '猩红公爵',
        bossHp: 26000,
        extractSec: 8.5,
        bigRedChance: 0.045,
        exclusiveBigRedIds: ['red_dracula_grail', 'red_seraph_wing'],
        unlockGoalValue: 260000,
        conquestGoldGoal: 260000,
        conquestExtractGoal: 1,
        firstClearRewardGold: 78000,
        firstClearRewardDiamond: 180,
        unlockWeaponId: 'tome_necro',
        floorNames: ['第1域·古堡前殿', '第2域·猩红宴厅', '第3域·哥特礼拜堂', '第4域·血月画廊', '第5域·血月钟楼'],
        wallHex: '#210c14',
        wardHex: '#ff6b84',
        bgHex: '#33131f',
        gridHex: '#381520',
        accentHex: '#f54967',
        fogHex: '#120408',
        specialEventName: '血月时刻：倒计时过半时怪物狂暴、堕落猎人锁定追踪',
    },
    {
        id: 6,
        name: '寂静亡灵墓园',
        subtitle: '手绘幽冥地宫 · 招魂圣棺摸金',
        ticketCost: 17500,
        durationSec: 390,
        monsterMult: 10.9,
        monsterDmgMult: 3.62,
        bossName: '巫妖王残魂',
        bossHp: 41500,
        extractSec: 9.0,
        bigRedChance: 0.052,
        exclusiveBigRedIds: ['red_abyss_crown'],
        unlockGoalValue: 360000,
        conquestGoldGoal: 360000,
        conquestExtractGoal: 1,
        firstClearRewardGold: 120000,
        firstClearRewardDiamond: 220,
        floorNames: ['第1域·守墓石室', '第2域·骸骨回廊', '第3域·招魂墓殿', '第4域·冥河祭坛', '第5域·巫妖王寝'],
        wallHex: '#13161f',
        wardHex: '#c79eff',
        bgHex: '#1f2433',
        gridHex: '#202630',
        accentHex: '#b18cff',
        fogHex: '#07090d',
        specialEventName: '招魂铃响：视野收缩，开棺概率爆出双倍紫金',
    },
    {
        id: 7,
        name: '陨落龙族遗迹',
        subtitle: '手绘熔岩龙巢 · 勇闯黄金龙窟',
        ticketCost: 25000,
        durationSec: 405,
        monsterMult: 15.4,
        monsterDmgMult: 4.30,
        bossName: '黑曜幼龙',
        bossHp: 63500,
        extractSec: 9.5,
        bigRedChance: 0.060,
        exclusiveBigRedIds: ['red_dragon_egg'],
        unlockGoalValue: 500000,
        conquestGoldGoal: 500000,
        conquestExtractGoal: 1,
        firstClearRewardGold: 180000,
        firstClearRewardDiamond: 280,
        floorNames: ['第1域·龙骨入口', '第2域·熔岩铸殿', '第3域·龙裔试炼厅', '第4域·黑曜藏宝廊', '第5域·黄金龙窟'],
        wallHex: '#241009',
        wardHex: '#fc9949',
        bgHex: '#381a10',
        gridHex: '#3d1c12',
        accentHex: '#fc9949',
        fogHex: '#140804',
        specialEventName: '龙威压制：黄金龙窟持续灼烧，击杀黑曜幼龙高概率出龙蛋',
    },
    {
        id: 8,
        name: '旧神深渊王座',
        subtitle: '手绘暗黑星界 · 原初魔核终局',
        ticketCost: 36000,
        durationSec: 430,
        monsterMult: 21.6,
        monsterDmgMult: 5.08,
        bossName: '旧神化身·吞噬者',
        bossHp: 94000,
        extractSec: 10.0,
        bigRedChance: 0.070,
        exclusiveBigRedIds: ['red_genesis_core'],
        unlockGoalValue: 700000,
        conquestGoldGoal: 700000,
        conquestExtractGoal: 1,
        firstClearRewardGold: 300000,
        firstClearRewardDiamond: 450,
        floorNames: ['第1域·星界裂隙', '第2域·扭曲回廊', '第3域·古神圣殿', '第4域·虚空祭台', '第5域·深渊王座'],
        wallHex: '#130821',
        wardHex: '#ea82fa',
        bgHex: '#200f38',
        gridHex: '#210f38',
        accentHex: '#ea82fa',
        fogHex: '#07020d',
        specialEventName: '虚空轮回：终局高阶秘藏，随机刷新往章精英投影',
    },
    {
        id: 9,
        name: '永冻霜龙圣域',
        subtitle: '冰霜哥特尖塔 · 寒霜光柱与暴风雪',
        ticketCost: 50000,
        durationSec: 445,
        monsterMult: 29.5,
        monsterDmgMult: 5.88,
        bossName: '冰霜古龙王',
        bossHp: 134000,
        extractSec: 10.5,
        bigRedChance: 0.078,
        exclusiveBigRedIds: ['red_frost_crystal'],
        unlockGoalValue: 950000,
        conquestGoldGoal: 950000,
        conquestExtractGoal: 1,
        firstClearRewardGold: 440000,
        firstClearRewardDiamond: 560,
        floorNames: ['第1域·霜门前庭', '第2域·冰晶回廊', '第3域·霜龙骸殿', '第4域·极寒尖塔', '第5域·古龙冰座'],
        wallHex: '#091421',
        wardHex: '#7dd3fc',
        bgHex: '#102338',
        gridHex: '#152e4a',
        accentHex: '#38bdf8',
        fogHex: '#040b14',
        specialEventName: '极寒暴风雪：周期霜风袭来，击杀冰域魔怪掉金 +35%',
    },
    {
        id: 10,
        name: '黑曜天使审判庭',
        subtitle: '堕落圣堂 · 圣光裁决与虚空漩涡',
        ticketCost: 68000,
        durationSec: 460,
        monsterMult: 39.5,
        monsterDmgMult: 6.75,
        bossName: '堕落六翼炽天使',
        bossHp: 188000,
        extractSec: 11.0,
        bigRedChance: 0.086,
        exclusiveBigRedIds: ['red_fallen_halo'],
        unlockGoalValue: 1280000,
        conquestGoldGoal: 1280000,
        conquestExtractGoal: 1,
        firstClearRewardGold: 620000,
        firstClearRewardDiamond: 720,
        floorNames: ['第1域·黑曜圣门', '第2域·赎罪长廊', '第3域·审判礼堂', '第4域·断翼高台', '第5域·堕天圣坛'],
        wallHex: '#1c1509',
        wardHex: '#fde047',
        bgHex: '#2e2310',
        gridHex: '#362a14',
        accentHex: '#facc15',
        fogHex: '#100c05',
        specialEventName: '天罚圣光雨：周期降下预警光柱，躲避并汲取圣光魔尘',
    },
    {
        id: 11,
        name: '时空星象迷宫',
        subtitle: '崩碎星界学院 · 低重力星潮与双陷阱',
        ticketCost: 92000,
        durationSec: 475,
        monsterMult: 52.5,
        monsterDmgMult: 7.70,
        bossName: '时空大魔导师',
        bossHp: 260000,
        extractSec: 11.5,
        bigRedChance: 0.094,
        exclusiveBigRedIds: ['red_chrono_astrolabe'],
        unlockGoalValue: 1750000,
        conquestGoldGoal: 1750000,
        conquestExtractGoal: 1,
        firstClearRewardGold: 880000,
        firstClearRewardDiamond: 900,
        floorNames: ['第1域·崩碎塔基', '第2域·逆时回廊', '第3域·万象星厅', '第4域·虚空观测台', '第5域·时空穹顶'],
        wallHex: '#120a24',
        wardHex: '#d8b4fe',
        bgHex: '#1f123d',
        gridHex: '#25174a',
        accentHex: '#c084fc',
        fogHex: '#080414',
        specialEventName: '低重力星潮：周期重力降至 0.62×，腾跃翻越星界殿堂',
    },
    {
        id: 12,
        name: '原初暗夜魔城',
        subtitle: '终焉血月魔堡 · 万魔殿堂与永夜血蚀',
        ticketCost: 125000,
        durationSec: 490,
        monsterMult: 69.0,
        monsterDmgMult: 8.80,
        bossName: '暗夜始祖·永夜魔皇',
        bossHp: 365000,
        extractSec: 12.0,
        bigRedChance: 0.105,
        exclusiveBigRedIds: ['red_night_sovereign_seal'],
        unlockGoalValue: 2400000,
        conquestGoldGoal: 2400000,
        conquestExtractGoal: 1,
        firstClearRewardGold: 1400000,
        firstClearRewardDiamond: 1400,
        floorNames: ['第1域·始祖城门', '第2域·暗夜血廊', '第3域·万魔圣殿', '第4域·永夜钟楼', '第5域·魔皇王座'],
        wallHex: '#1f060e',
        wardHex: '#ff5c7c',
        bgHex: '#330a18',
        gridHex: '#3d0d1d',
        accentHex: '#ff2a55',
        fogHex: '#120208',
        specialEventName: '永夜血蚀：周期全图魔怪狂暴提速，玩家全武器增伤 +25%',
    },
];

// -------------------- 8 把核心魔幻武器 --------------------
export const WEAPONS: WeaponConfig[] = [
    {
        id: 'sword_dragon',
        name: '龙焰巨剑',
        theme: '龙族遗迹',
        attackType: 'flame_cleave',
        baseDamage: 54,
        cooldown: 0.88,
        range: 122,
        colorHex: '#fb923c',
        unlockCostGold: 0,
        defaultUnlocked: true,
        superName: '焚世黑龙大剑',
        superDesc: '扩大斩击范围，向四周横扫',
        mythicName: '黑龙灭世·焚天剑',
        mythicSkillName: '黑龙幼龙孵化',
        mythicSkillDesc: '每攻击 5 次向两侧释放穿墙龙焰，造成 150% 伤害',
        bigRedId: 'red_dragon_egg',
        branches: [
            { id: 'sw_dmg', name: '龙炎淬刃', desc: '龙焰巨剑伤害 +35%', statKey: 'damage', statVal: 0.35 },
            { id: 'sw_area', name: '烈焰火浪', desc: '斩击范围 +30%', statKey: 'range', statVal: 0.30 },
            { id: 'sw_spd', name: '狂龙连斩', desc: '挥砍攻速 +25%', statKey: 'speed', statVal: 0.25 },
        ],
    },
    {
        id: 'staff_arcane',
        name: '秘法奥术杖',
        theme: '魔法学院',
        attackType: 'arcane_bolt',
        baseDamage: 35,
        cooldown: 0.56,
        range: 195,
        colorHex: '#818cf8',
        unlockCostGold: 0,
        defaultUnlocked: true,
        superName: '星陨禁咒权杖',
        superDesc: '增加飞弹数量，飞弹可穿墙贯穿多个目标',
        mythicName: '虚空禁忌·终焉杖',
        mythicSkillName: '虚空黑洞裂隙',
        mythicSkillDesc: '飞弹命中时牵引落点周围的敌人',
        bigRedId: 'red_forbidden_tome',
        branches: [
            { id: 'st_cnt', name: '奥术分裂', desc: '奥术飞弹数量 +1', statKey: 'count', statVal: 1 },
            { id: 'st_dmg', name: '秘法增幅', desc: '飞弹伤害 +35%', statKey: 'damage', statVal: 0.35 },
            { id: 'st_spd', name: '极速吟唱', desc: '施法攻速 +25%', statKey: 'speed', statVal: 0.25 },
        ],
    },
    {
        id: 'bow_elf',
        name: '精灵月神弓',
        theme: '精灵森林',
        attackType: 'pierce_arrow',
        baseDamage: 54,
        cooldown: 0.88,
        range: 220,
        colorHex: '#34d399',
        unlockCostGold: 0,
        defaultUnlocked: true,
        superName: '古树穿心圣弓',
        superDesc: '额外射出一支穿透箭，提升伤害与射程',
        mythicName: '世界树·翡翠神弓',
        mythicSkillName: '翡翠荆棘灵花',
        mythicSkillDesc: '箭矢每次命中回复 16 生命',
        bigRedId: 'red_tree_heart',
        branches: [
            { id: 'bw_cnt', name: '齐射箭雨', desc: '额外射出 +1 支穿透箭', statKey: 'count', statVal: 1 },
            { id: 'bw_dmg', name: '穿心毒锋', desc: '箭矢伤害 +40%', statKey: 'damage', statVal: 0.40 },
            { id: 'bw_spd', name: '疾风拉弦', desc: '射速 +25%', statKey: 'speed', statVal: 0.25 },
        ],
    },
    {
        id: 'whip_crimson',
        name: '猩红恶魔鞭',
        theme: '恶魔城',
        attackType: 'whip_arc',
        baseDamage: 44,
        cooldown: 0.74,
        range: 142,
        colorHex: '#f43f5e',
        unlockCostGold: 6000,
        defaultUnlocked: true,
        superName: '德古拉血月长鞭',
        superDesc: '360° 血刃风暴横扫，附带强力击退与吸血',
        mythicName: '血月原罪·猩红鞭',
        mythicSkillName: '血月原罪爆破',
        mythicSkillDesc: '每个目标基础吸血升至 12，击杀触发猩红血爆',
        bigRedId: 'red_dracula_grail',
        branches: [
            { id: 'wh_vamp', name: '嗜血倒刺', desc: '吸血 +3（至多3个目标），伤害 +20%', statKey: 'vamp', statVal: 3 },
            { id: 'wh_rng', name: '双面鞭影', desc: '鞭击范围 +35%', statKey: 'range', statVal: 0.35 },
            { id: 'wh_spd', name: '猩红狂舞', desc: '挥鞭攻速 +25%', statKey: 'speed', statVal: 0.25 },
        ],
    },
    {
        id: 'tome_necro',
        name: '死灵魔典',
        theme: '亡灵墓园',
        attackType: 'summon_skull',
        baseDamage: 36,
        cooldown: 1.18,
        range: 200,
        colorHex: '#a78bfa',
        unlockCostGold: 12000,
        defaultUnlocked: true,
        superName: '深渊亡灵天灾',
        superDesc: '亡灵上限 +2，游魂自主追击附近敌人',
        mythicName: '冥界主宰·天灾典',
        mythicSkillName: '暗黑骑士奴役',
        mythicSkillDesc: '常驻亡灵化为范围斩击冥界死骑且上限再 +1',
        bigRedId: 'red_abyss_crown',
        branches: [
            { id: 'nc_cnt', name: '招魂扩编', desc: '常驻亡灵上限 +1', statKey: 'count', statVal: 1 },
            { id: 'nc_dmg', name: '深渊怨念', desc: '亡灵伤害 +40%', statKey: 'damage', statVal: 0.40 },
            { id: 'nc_spd', name: '急速通灵', desc: '亡灵攻速 +25%', statKey: 'speed', statVal: 0.25 },
        ],
    },
    {
        id: 'shield_holy',
        name: '圣殿审判盾',
        theme: '暗黑圣光',
        attackType: 'orbit_shield',
        baseDamage: 25,
        cooldown: 0.40,
        range: 88,
        colorHex: '#fde047',
        unlockCostGold: 10000,
        defaultUnlocked: true,
        superName: '炽天使圣光壁垒',
        superDesc: '密不透风的圣光盾环，撤离读条保命神技',
        mythicName: '神罚降临·天使光翼',
        mythicSkillName: '炽天使锁血复活',
        mythicSkillDesc: '每局首次受到致命伤时复活，恢复 45% 生命',
        bigRedId: 'red_seraph_wing',
        branches: [
            { id: 'sh_cnt', name: '圣盾增幅', desc: '环绕圣盾数量 +1', statKey: 'count', statVal: 1 },
            { id: 'sh_dmg', name: '审判灼烧', desc: '碰撞伤害 +35%', statKey: 'damage', statVal: 0.35 },
            { id: 'sh_rng', name: '圣光护界', desc: '环绕半径 +25%', statKey: 'range', statVal: 0.25 },
        ],
    },
    {
        id: 'dagger_shadow',
        name: '暗影飞刃',
        theme: '暗影刺客',
        attackType: 'shadow_dagger',
        baseDamage: 19,
        cooldown: 0.36,
        range: 175,
        colorHex: '#cbd5e1',
        unlockCostGold: 15000,
        defaultUnlocked: false,
        superName: '千影瞬杀飞刃',
        superDesc: '额外投出一把飞刃，可穿墙贯穿多个目标',
        mythicName: '潮汐夜刃·幻影杀',
        mythicSkillName: '千影连环暴击',
        mythicSkillDesc: '飞刃必定暴击（1.75 倍），移速 +15%',
        bigRedId: 'red_tide_tear',
        branches: [
            { id: 'dg_cnt', name: '双影投掷', desc: '单次投掷飞刃 +1', statKey: 'count', statVal: 1 },
            { id: 'dg_dmg', name: '致命剧毒', desc: '飞刃伤害 +35%', statKey: 'damage', statVal: 0.35 },
            { id: 'dg_spd', name: '幻影疾手', desc: '投掷攻速 +28%', statKey: 'speed', statVal: 0.28 },
        ],
    },
    {
        id: 'flask_thunder',
        name: '炼金雷霆瓶',
        theme: '魔法学院',
        attackType: 'thunder_flask',
        baseDamage: 38,
        cooldown: 1.25,
        range: 180,
        colorHex: '#38bdf8',
        unlockCostGold: 8000,
        defaultUnlocked: false,
        superName: '天罚雷暴圣瓶',
        superDesc: '额外抛投一瓶雷药，扩大持续雷池范围',
        mythicName: '真理之炼·炼金圣瓶',
        mythicSkillName: '真理·点石成金',
        mythicSkillDesc: '雷池击杀小怪额外爆出金币，清怪同时发大财',
        bigRedId: 'red_philosopher_stone',
        branches: [
            { id: 'fl_area', name: '高压雷域', desc: '雷池范围 +35%', statKey: 'range', statVal: 0.35 },
            { id: 'fl_dmg', name: '天雷过载', desc: '雷击伤害 +38%', statKey: 'damage', statVal: 0.38 },
            { id: 'fl_cnt', name: '双瓶连投', desc: '额外抛投 +1 瓶雷药', statKey: 'count', statVal: 1 },
        ],
    },
];

// -------------------- 严格「一图一池」战利品与单章独占大红配置 --------------------
export const LOOT_ITEMS: LootConfig[] = [
    // 第 1 章 · 迷雾精灵森林专属
    { id: 'loot_coin_pouch', name: '精灵古银币', rarity: 'white', w: 1, h: 1, value: 350, chapterId: 1, desc: '【第1章专属】古树石龛遗落的银币', iconText: '币' },
    { id: 'loot_moon_herb', name: '月光灵草', rarity: 'green', w: 1, h: 1, value: 850, chapterId: 1, desc: '【第1章专属】月光泉畔生长的草药', iconText: '草' },
    { id: 'loot_elf_branch', name: '翡翠灵枝', rarity: 'blue', w: 1, h: 2, value: 2400, chapterId: 1, desc: '【第1章专属】蕴含生命露珠的世界树枝', iconText: '枝' },
    { id: 'loot_tree_amber', name: '古树琥珀', rarity: 'purple', w: 2, h: 2, value: 7200, chapterId: 1, desc: '【第1章专属】封存千年灵蝶的翡翠琥珀', iconText: '珀' },
    { id: 'loot_elf_crown', name: '精灵王冠', rarity: 'gold', w: 2, h: 2, value: 18000, chapterId: 1, desc: '【第1章专属】镶嵌翠钻的古代精灵王冠', iconText: '冠' },

    // 第 2 章 · 沦陷魔法学院专属
    { id: 'loot_mana_shard', name: '秘法魔晶', rarity: 'white', w: 1, h: 1, value: 550, chapterId: 2, desc: '【第2章专属】微弱发光的学院奥术结晶', iconText: '晶' },
    { id: 'loot_watch', name: '星象怀表', rarity: 'green', w: 1, h: 1, value: 1300, chapterId: 2, desc: '【第2章专属】大法师遗落的镀金怀表', iconText: '表' },
    { id: 'loot_hourglass', name: '时光星沙漏', rarity: 'blue', w: 1, h: 2, value: 3600, chapterId: 2, desc: '【第2章专属】内含星辰流沙的学院魔导器', iconText: '漏' },
    { id: 'loot_scale', name: '真理炼金秤', rarity: 'purple', w: 2, h: 2, value: 11000, chapterId: 2, desc: '【第2章专属】称量贤者之石的黄金天平', iconText: '秤' },
    { id: 'loot_star_orrery', name: '大法师星仪', rarity: 'gold', w: 2, h: 2, value: 27000, chapterId: 2, desc: '【第2章专属】悬浮旋转的学院星象天球仪', iconText: '仪' },

    // 第 3 章 · 矮人焦土矿窟专属
    { id: 'loot_iron_ingot', name: '黑铁矿锭', rarity: 'white', w: 1, h: 1, value: 800, chapterId: 3, desc: '【第3章专属】高炉锻打出的致密黑铁锭', iconText: '铁' },
    { id: 'loot_rune_hammer', name: '秘银符锤', rarity: 'green', w: 1, h: 1, value: 1900, chapterId: 3, desc: '【第3章专属】刻满矮人铭文的锻造小锤', iconText: '锤' },
    { id: 'loot_lava_crystal', name: '熔岩火晶', rarity: 'blue', w: 1, h: 2, value: 5200, chapterId: 3, desc: '【第3章专属】滚烫灼手的地心火晶柱', iconText: '火' },
    { id: 'loot_dwarf_goblet', name: '矮人秘银樽', rarity: 'purple', w: 2, h: 2, value: 16000, chapterId: 3, desc: '【第3章专属】矮人王族宴会秘银酒樽', iconText: '樽' },
    { id: 'loot_forge_crown', name: '炎炉王冠', rarity: 'gold', w: 2, h: 2, value: 39000, chapterId: 3, desc: '【第3章专属】嵌满红宝石的矮人熔炉王冠', iconText: '冠' },

    // 第 4 章 · 沉没海妖神殿专属
    { id: 'loot_sea_shell', name: '幽蓝海贝', rarity: 'white', w: 1, h: 1, value: 1100, chapterId: 4, desc: '【第4章专属】深海神廊拾获的磷光贝壳', iconText: '贝' },
    { id: 'loot_coral_talisman', name: '珊瑚秘符', rarity: 'green', w: 1, h: 1, value: 2600, chapterId: 4, desc: '【第4章专属】海妖祭司雕琢的深海珊瑚符', iconText: '符' },
    { id: 'loot_pearl_box', name: '沉船珍珠匣', rarity: 'blue', w: 1, h: 2, value: 7200, chapterId: 4, desc: '【第4章专属】封满深海黑珍珠的沉船银匣', iconText: '珠' },
    { id: 'loot_naga_scepter', name: '娜迦祭祀杖', rarity: 'purple', w: 2, h: 2, value: 22000, chapterId: 4, desc: '【第4章专属】能唤起深海暗潮的三叉礼杖', iconText: '叉' },
    { id: 'loot_siren_tiara', name: '海妖潮汐冠', rarity: 'gold', w: 2, h: 2, value: 54000, chapterId: 4, desc: '【第4章专属】海妖女皇佩戴的蓝钻冠冕', iconText: '冕' },

    // 第 5 章 · 猩红恶魔城专属
    { id: 'loot_blood_coin', name: '古堡血币', rarity: 'white', w: 1, h: 1, value: 1500, chapterId: 5, desc: '【第5章专属】印有血族徽记的暗银古币', iconText: '血' },
    { id: 'loot_bat_ring', name: '蝙蝠银戒', rarity: 'green', w: 1, h: 1, value: 3600, chapterId: 5, desc: '【第5章专属】恶魔城贵族佩戴的猩红戒', iconText: '戒' },
    { id: 'loot_candlestick', name: '秘银圣烛台', rarity: 'blue', w: 1, h: 2, value: 9800, chapterId: 5, desc: '【第5章专属】哥特礼拜堂的雕花银烛台', iconText: '烛' },
    { id: 'loot_count_mirror', name: '绯红伯爵镜', rarity: 'purple', w: 2, h: 2, value: 30000, chapterId: 5, desc: '【第5章专属】映不出影子的血族古银镜', iconText: '镜' },
    { id: 'loot_blood_scepter', name: '血月权杖', rarity: 'gold', w: 2, h: 2, value: 74000, chapterId: 5, desc: '【第5章专属】猩红公爵统治古堡的权杖', iconText: '杖' },

    // 第 6 章 · 寂静亡灵墓园专属
    { id: 'loot_bone_coin', name: '冥界骨币', rarity: 'white', w: 1, h: 1, value: 2000, chapterId: 6, desc: '【第6章专属】渡过冥河所需的冥府古币', iconText: '骨' },
    { id: 'loot_soul_lantern', name: '幽魂提灯', rarity: 'green', w: 1, h: 1, value: 4800, chapterId: 6, desc: '【第6章专属】燃着碧绿鬼火的守墓提灯', iconText: '灯' },
    { id: 'loot_necro_bell', name: '招魂铜铃', rarity: 'blue', w: 1, h: 2, value: 13200, chapterId: 6, desc: '【第6章专属】轻摇即可震慑亡灵的古铜铃', iconText: '铃' },
    { id: 'loot_pharaoh_mask', name: '死灵法老面具', rarity: 'purple', w: 2, h: 2, value: 40000, chapterId: 6, desc: '【第6章专属】纯金嵌黑曜石的冥界葬仪面具', iconText: '面' },
    { id: 'loot_lich_phylactery', name: '巫妖命匣', rarity: 'gold', w: 2, h: 2, value: 98000, chapterId: 6, desc: '【第6章专属】封印着巫妖残魂的紫晶命匣', iconText: '匣' },

    // 第 7 章 · 陨落龙族遗迹专属
    { id: 'loot_dragon_tooth', name: '焦黑龙齿', rarity: 'white', w: 1, h: 1, value: 2600, chapterId: 7, desc: '【第7章专属】龙骨入口拾获的远古龙牙', iconText: '齿' },
    { id: 'loot_dragon_agate', name: '龙血玛瑙', rarity: 'green', w: 1, h: 1, value: 6400, chapterId: 7, desc: '【第7章专属】浸染古龙之血的炽红玛瑙', iconText: '瑙' },
    { id: 'loot_dragon_horn', name: '龙炎号角', rarity: 'blue', w: 1, h: 2, value: 17500, chapterId: 7, desc: '【第7章专属】雕有龙翼纹章的远古战角', iconText: '角' },
    { id: 'loot_obsidian_buckler', name: '黑曜龙纹盾', rarity: 'purple', w: 2, h: 2, value: 54000, chapterId: 7, desc: '【第7章专属】龙裔骑士遗留的黑曜礼盾', iconText: '盾' },
    { id: 'loot_dragon_scale', name: '龙王逆鳞', rarity: 'gold', w: 1, h: 2, value: 130000, chapterId: 7, desc: '【第7章专属】滚烫坚硬的黑龙护心逆鳞', iconText: '鳞' },

    // 第 8 章 · 旧神深渊王座专属
    { id: 'loot_void_shard', name: '虚空碎片', rarity: 'white', w: 1, h: 1, value: 3500, chapterId: 8, desc: '【第8章专属】星界裂隙剥落的虚空结晶', iconText: '虚' },
    { id: 'loot_astral_eye', name: '星界眼石', rarity: 'green', w: 1, h: 1, value: 8500, chapterId: 8, desc: '【第8章专属】凝视虚空的奇异紫晶魔眼', iconText: '眼' },
    { id: 'loot_eldritch_idol', name: '旧神触须雕像', rarity: 'blue', w: 1, h: 2, value: 23000, chapterId: 8, desc: '【第8章专属】刻满不可名状符文的古神像', iconText: '像' },
    { id: 'loot_abyss_cube', name: '星渊魔方', rarity: 'purple', w: 2, h: 2, value: 72000, chapterId: 8, desc: '【第8章专属】折叠着深渊维度的神秘魔方', iconText: '方' },
    { id: 'loot_throne_seal', name: '深渊王座圣印', rarity: 'gold', w: 2, h: 2, value: 175000, chapterId: 8, desc: '【第8章专属】深渊主宰的至高紫金王印', iconText: '印' },

    // 第 9 章 · 永冻霜龙圣域专属
    { id: 'loot_frost_coin', name: '霜纹银币', rarity: 'white', w: 1, h: 1, value: 4600, chapterId: 9, desc: '【第9章专属】冰封古殿遗落的霜纹银币', iconText: '霜' },
    { id: 'loot_ice_prism', name: '寒晶棱镜', rarity: 'green', w: 1, h: 1, value: 11000, chapterId: 9, desc: '【第9章专属】折射极光的永冻冰晶棱镜', iconText: '棱' },
    { id: 'loot_frost_chalice', name: '冰霜龙角杯', rarity: 'blue', w: 1, h: 2, value: 30000, chapterId: 9, desc: '【第9章专属】霜龙骸角雕琢的圣域礼杯', iconText: '角' },
    { id: 'loot_aurora_crown', name: '极光霜冠', rarity: 'purple', w: 2, h: 2, value: 94000, chapterId: 9, desc: '【第9章专属】萦绕冰蓝极光的寒域冠冕', iconText: '极' },
    { id: 'loot_permafrost_codex', name: '永冻圣典', rarity: 'gold', w: 2, h: 2, value: 230000, chapterId: 9, desc: '【第9章专属】封存古龙霜语的寒玉法典', iconText: '冻' },

    // 第 10 章 · 黑曜天使审判庭专属
    { id: 'loot_obsidian_sigil', name: '黑曜圣徽', rarity: 'white', w: 1, h: 1, value: 6200, chapterId: 10, desc: '【第10章专属】堕落圣堂骑士佩戴的黑曜徽章', iconText: '徽' },
    { id: 'loot_judgment_quill', name: '审判羽毛笔', rarity: 'green', w: 1, h: 1, value: 15000, chapterId: 10, desc: '【第10章专属】沾染暗金圣墨的天使羽笔', iconText: '羽' },
    { id: 'loot_gilded_scales', name: '鎏金天平剑', rarity: 'blue', w: 1, h: 2, value: 40000, chapterId: 10, desc: '【第10章专属】裁决罪孽的黑金圣礼剑', iconText: '裁' },
    { id: 'loot_seraph_reliquary', name: '炽天圣辉匣', rarity: 'purple', w: 2, h: 2, value: 125000, chapterId: 10, desc: '【第10章专属】封印堕落圣火的暗金圣匣', iconText: '辉' },
    { id: 'loot_obsidian_diadem', name: '黑曜圣裁王冠', rarity: 'gold', w: 2, h: 2, value: 305000, chapterId: 10, desc: '【第10章专属】六翼堕天使的至高黑金王冠', iconText: '裁' },

    // 第 11 章 · 时空星象迷宫专属
    { id: 'loot_star_dust', name: '星砂碎片', rarity: 'white', w: 1, h: 1, value: 8200, chapterId: 11, desc: '【第11章专属】时空裂缝凝结的闪烁星砂', iconText: '砂' },
    { id: 'loot_astral_key', name: '秘法星钥', rarity: 'green', w: 1, h: 1, value: 20000, chapterId: 11, desc: '【第11章专属】开启崩碎星廊的紫金魔钥', iconText: '钥' },
    { id: 'loot_prism_orrery', name: '折光星象仪', rarity: 'blue', w: 1, h: 2, value: 54000, chapterId: 11, desc: '【第11章专属】倒转星轨的学院禁忌魔仪', iconText: '轨' },
    { id: 'loot_chrono_sundial', name: '星渊日晷', rarity: 'purple', w: 2, h: 2, value: 168000, chapterId: 11, desc: '【第11章专属】可滞缓时间的暗紫星象日晷', iconText: '晷' },
    { id: 'loot_celestial_orb', name: '万象星穹法球', rarity: 'gold', w: 2, h: 2, value: 410000, chapterId: 11, desc: '【第11章专属】封存整座星海的时空秘宝球', iconText: '穹' },

    // 第 12 章 · 原初暗夜魔城专属
    { id: 'loot_progenitor_crest', name: '始祖血徽', rarity: 'white', w: 1, h: 1, value: 11000, chapterId: 12, desc: '【第12章专属】原初血族亲卫的猩红纹章', iconText: '祖' },
    { id: 'loot_eternal_lantern', name: '永夜魔晶灯', rarity: 'green', w: 1, h: 1, value: 27000, chapterId: 12, desc: '【第12章专属】燃着暗红不灭焰的魔城古灯', iconText: '夜' },
    { id: 'loot_sovereign_goblet', name: '魔皇绯红爵', rarity: 'blue', w: 1, h: 2, value: 72000, chapterId: 12, desc: '【第12章专属】永夜魔皇宴席的猩红玉爵', iconText: '爵' },
    { id: 'loot_night_harp', name: '暗夜圣骨琴', rarity: 'purple', w: 2, h: 2, value: 225000, chapterId: 12, desc: '【第12章专属】奏响血月挽歌的魔城古竖琴', iconText: '琴' },
    { id: 'loot_night_scepter', name: '原初永夜权杖', rarity: 'gold', w: 2, h: 2, value: 550000, chapterId: 12, desc: '【第12章专属】统御暗夜万魔的终焉王杖', iconText: '皇' },

    // 章节绑定未鉴定匣（在圣物鉴定室严格按产出章节独立开池，绝不跨章掉出其他关卡大红！）
    { id: 'loot_unid_chest', name: '未鉴定圣物匣', rarity: 'purple', w: 2, h: 2, value: 10000, chapterId: 0, desc: '带回魔法学院鉴定，严格绑定产出关卡，仅可开出该关专属古董与本关独占大红！', isUnidentified: true, iconText: '匣' },

    // 顶级暗黑神话【大红】（严格单章独占！）
    {
        id: 'red_tree_heart',
        name: '生命古树之心',
        rarity: 'red',
        w: 2,
        h: 2,
        value: 95000,
        chapterId: 1,
        desc: '【第1章独占大红】可融合/神铸[精灵月神弓]',
        isBigRed: true,
        fuseWeaponId: 'bow_elf',
        carryEffect: '每秒回复 8 生命 · 移速 -5%',
        iconText: '树心',
    },
    {
        id: 'red_forbidden_tome',
        name: '禁咒魔导书',
        rarity: 'red',
        w: 1,
        h: 3,
        value: 130000,
        chapterId: 2,
        desc: '【第2章独占大红】可融合/神铸[秘法奥术杖]',
        isBigRed: true,
        fuseWeaponId: 'staff_arcane',
        carryEffect: '击杀经验 +25% · 怪物移速系数 +0.10',
        iconText: '禁书',
    },
    {
        id: 'red_philosopher_stone',
        name: '贤者之石',
        rarity: 'red',
        w: 1,
        h: 2,
        value: 145000,
        chapterId: 2,
        desc: '【第2章独占大红】可融合/神铸[炼金雷霆瓶]',
        isBigRed: true,
        fuseWeaponId: 'flask_thunder',
        carryEffect: '每次击杀额外获得 60 × 当前章节数 金币',
        iconText: '贤石',
    },
    {
        id: 'red_dwarf_heart',
        name: '山之心·矮人王钻',
        rarity: 'red',
        w: 2,
        h: 2,
        value: 180000,
        chapterId: 3,
        desc: '【第3章独占大红】可通用神铸任意 1–2 阶武器或天价变现',
        isBigRed: true,
        fuseWeaponId: 'ALL',
        carryEffect: '每次击杀额外获得 60 × 当前章节数 金币',
        iconText: '山心',
    },
    {
        id: 'red_tide_tear',
        name: '潮汐之泪·海皇珠',
        rarity: 'red',
        w: 2,
        h: 2,
        value: 220000,
        chapterId: 4,
        desc: '【第4章独占大红】可融合/神铸[暗影飞刃]',
        isBigRed: true,
        fuseWeaponId: 'dagger_shadow',
        carryEffect: '受到伤害 -14%（血咒除外）',
        iconText: '海珠',
    },
    {
        id: 'red_dracula_grail',
        name: '德古拉圣杯',
        rarity: 'red',
        w: 2,
        h: 2,
        value: 265000,
        chapterId: 5,
        desc: '【第5章独占大红】可融合/神铸[猩红恶魔鞭]',
        isBigRed: true,
        fuseWeaponId: 'whip_crimson',
        carryEffect: '击杀经验 +25% · 怪物移速系数 +0.10',
        iconText: '圣杯',
    },
    {
        id: 'red_seraph_wing',
        name: '炽天使断翼',
        rarity: 'red',
        w: 2,
        h: 3,
        value: 290000,
        chapterId: 5,
        desc: '【第5章独占大红】可融合/神铸[圣殿审判盾]',
        isBigRed: true,
        fuseWeaponId: 'shield_holy',
        carryEffect: '受到伤害 -14%（血咒除外）',
        iconText: '圣翼',
    },
    {
        id: 'red_abyss_crown',
        name: '深渊冥王冠',
        rarity: 'red',
        w: 2,
        h: 2,
        value: 340000,
        chapterId: 6,
        desc: '【第6章独占大红】可融合/神铸[死灵魔典]',
        isBigRed: true,
        fuseWeaponId: 'tome_necro',
        carryEffect: '击杀经验 +25% · 怪物移速系数 +0.10',
        iconText: '冥冠',
    },
    {
        id: 'red_dragon_egg',
        name: '远古龙蛋',
        rarity: 'red',
        w: 2,
        h: 2,
        value: 440000,
        chapterId: 7,
        desc: '【第7章独占大红】可融合/神铸[龙焰巨剑]',
        isBigRed: true,
        fuseWeaponId: 'sword_dragon',
        carryEffect: '开箱幸运 +0.20 · 怪物移速系数 +0.12',
        iconText: '龙蛋',
    },
    {
        id: 'red_genesis_core',
        name: '创世原初魔核',
        rarity: 'red',
        w: 2,
        h: 2,
        value: 650000,
        chapterId: 8,
        desc: '【第8章独占大红】终极万能神铸任意魔器！',
        isBigRed: true,
        fuseWeaponId: 'ALL',
        carryEffect: '每次击杀额外获得 60 × 当前章节数 金币',
        iconText: '魔核',
    },
    {
        id: 'red_frost_crystal',
        name: '永冻冰龙逆晶',
        rarity: 'red',
        w: 2,
        h: 2,
        value: 820000,
        chapterId: 9,
        desc: '【第9章独占大红】终局万能神铸任意魔器！',
        isBigRed: true,
        fuseWeaponId: 'ALL',
        carryEffect: '受到伤害 -14%（血咒除外）',
        iconText: '冰晶',
    },
    {
        id: 'red_fallen_halo',
        name: '堕落炽天圣环',
        rarity: 'red',
        w: 2,
        h: 2,
        value: 1050000,
        chapterId: 10,
        desc: '【第10章独占大红】终局万能神铸任意魔器！',
        isBigRed: true,
        fuseWeaponId: 'ALL',
        carryEffect: '开箱幸运 +0.18 · 怪物移速系数 +0.12',
        iconText: '圣环',
    },
    {
        id: 'red_chrono_astrolabe',
        name: '时空星盘',
        rarity: 'red',
        w: 2,
        h: 2,
        value: 1350000,
        chapterId: 11,
        desc: '【第11章独占大红】终局万能神铸任意魔器！',
        isBigRed: true,
        fuseWeaponId: 'ALL',
        carryEffect: '移动速度 +10%',
        iconText: '星盘',
    },
    {
        id: 'red_night_sovereign_seal',
        name: '永夜魔皇玉玺',
        rarity: 'red',
        w: 2,
        h: 3,
        value: 1800000,
        chapterId: 12,
        desc: '【第12章独占大红】终焉至宝 · 万能神铸任意魔器！',
        isBigRed: true,
        fuseWeaponId: 'ALL',
        carryEffect: '每次击杀额外获得 60 × 当前章节数 金币',
        iconText: '玉玺',
    },
];

// -------------------- 搜打撤专属“贪婪/战术三选一”词条（11张） --------------------
export const GREED_PERKS: GreedPerkConfig[] = [
    { id: 'perk_void_bag', name: '虚空行囊', icon: '🎒', shortDesc: '背包 +1 行\n多装大红', desc: '本局背包临时扩充 +1 行（多装一个大红！）', rarity: 'purple', effectKey: 'bag_expand' },
    { id: 'perk_radar', name: '结界宗师', icon: '🔮', shortDesc: '修复量翻倍\n注魔回血12%', desc: '符文结界修复量翻倍且附带强力反伤，注魔同时回复 12% 生命', rarity: 'purple', effectKey: 'chest_radar' },
    { id: 'perk_greed', name: '贪婪契约', icon: '💎', shortDesc: '幸运值 +0.35\n怪速 +15%', desc: '幸运值 +0.35，开箱和精英掉红率提高，怪物移速系数 +0.15', rarity: 'gold', effectKey: 'greed_luck' },
    { id: 'perk_extract', name: '星门共鸣', icon: '🌌', shortDesc: '星门读条速度\n+100% 基础值', desc: '星门读条速度增加 100% 基础值，携红伏击最短 6.5 秒', rarity: 'gold', effectKey: 'fast_extract' },
    { id: 'perk_stealth', name: '暗影疾步', icon: '💨', shortDesc: '移速 +18%\n免疫荆棘减速', desc: '移速 +18% 且免疫地面荆棘减速', rarity: 'purple', effectKey: 'stealth' },
    { id: 'perk_glass_cannon', name: '玻璃大炮', icon: '💀', shortDesc: '全伤 +42%\n生命上限 -20%', desc: '高风险爆发：全武器伤害 +42%，最大生命降低 20%', rarity: 'gold', effectKey: 'glass_cannon', maxStack: 1 },
    { id: 'perk_hoarder_might', name: '嗜宝狂魔', icon: '💰', shortDesc: '每占6格背包\n+7%攻 / +3%速', desc: '背包越满越强：每占用 6 格提供 +7% 伤害与 +3% 移速', rarity: 'gold', effectKey: 'hoarder_might', maxStack: 2 },
    { id: 'perk_time_thief', name: '时间窃贼', icon: '⏳', shortDesc: '杀精英/猎人\n延长时长 +18s', desc: '斩杀精英/猎人/Boss 额外延长局内探索时间 +18 秒', rarity: 'purple', effectKey: 'time_thief', maxStack: 2 },
    { id: 'perk_vamp_pact', name: '血族契约', icon: '🩸', shortDesc: '击杀回 2.5% 血\n血祭仅耗 15%', desc: '每次击杀回复 2.5% 最大生命，血祭坛献祭消耗降至 15%', rarity: 'purple', effectKey: 'vamp_pact', maxStack: 1 },
    { id: 'perk_crit_eye', name: '猎魔弱点眼', icon: '🎯', shortDesc: '暴击率 +22%\n暴伤 1.85×', desc: '洞悉魔怪弱点：全武器获得 22% 暴击率（1.85× 暴伤）', rarity: 'gold', effectKey: 'crit_eye', maxStack: 2 },
    { id: 'perk_chain_lightning', name: '连锁电弧', icon: '⚡', shortDesc: '25%命中弹射\n连锁雷弧2怪', desc: '武器命中 25% 概率释放连锁电弧弹射周围 2 名魔怪', rarity: 'purple', effectKey: 'chain_lightning', maxStack: 2 },
];

// -------------------- 双魔器羁绊共鸣（4组） --------------------
export const WEAPON_SYNERGIES: WeaponSynergyConfig[] = [
    { id: 'syn_magma_storm', name: '熔岩雷暴', icon: '🔥⚡', w1: 'sword_dragon', w2: 'flask_thunder', colorHex: '#fb923c', desc: '剑击引爆附近雷池，追加 55% 伤害' },
    { id: 'syn_venom_rain', name: '毒影箭雨', icon: '🏹🔪', w1: 'bow_elf', w2: 'dagger_shadow', colorHex: '#34d399', desc: '箭矢首次命中后射出 2 把追踪影刃' },
    { id: 'syn_blood_legion', name: '嗜血亡灵潮', icon: '🩸💀', w1: 'whip_crimson', w2: 'tome_necro', colorHex: '#f43f5e', desc: '鞭吸血 +50%，游魂提速、增伤 35%' },
    { id: 'syn_holy_orbit', name: '圣法星环', icon: '🪄🛡️', w1: 'staff_arcane', w2: 'shield_holy', colorHex: '#818cf8', desc: '盾击发射追踪星弹' },
];

// -------------------- 血脉专属局内进阶三选一卡（12张） --------------------
export const BLOODLINE_CARDS: BloodlineCardConfig[] = [
    { id: 'blc_arcane_1', blKey: 'exp', name: '奥术连星·过载', icon: '✨', shortDesc: '每3次主动攻击\n齐射升至5发!', colorHex: '#60a5fa' },
    { id: 'blc_arcane_2', blKey: 'exp', name: '魔导共鸣场', icon: '🔮', shortDesc: '全武器攻速 +15%\n升级震退伤翻倍', colorHex: '#60a5fa' },
    { id: 'blc_paladin_1', blKey: 'extract_shield', name: '炽光双盾', icon: '🛡️', shortDesc: '圣光盾充能7.5s\n震爆命中回血10%', colorHex: '#fbbf24' },
    { id: 'blc_paladin_2', blKey: 'extract_shield', name: '审判圣域', icon: '☀️', shortDesc: '震爆半径升至230\n晕眩魔怪1.4s', colorHex: '#fbbf24' },
    { id: 'blc_shadow_1', blKey: 'chest_speed', name: '千刃影舞', icon: '🗡️', shortDesc: '翻滚甩8把影刃\n隐身延至2.6s', colorHex: '#c084fc' },
    { id: 'blc_shadow_2', blKey: 'chest_speed', name: '幽冥掠夺者', icon: '💨', shortDesc: '影步疾风+35%伤\n开箱额外+25魔尘', colorHex: '#c084fc' },
    { id: 'blc_alch_1', blKey: 'greed_fortune', name: '炼金催化池', icon: '⚗️', shortDesc: '酸池触发升70%\n范围+40%伤翻倍', colorHex: '#34d399' },
    { id: 'blc_alch_2', blKey: 'greed_fortune', name: '贤者点石术', icon: '💎', shortDesc: '大红率再+25%\n精英必多掉1宝', colorHex: '#34d399' },
    { id: 'blc_crimson_1', blKey: 'elite_heal', name: '狂血沸腾', icon: '🩸', shortDesc: '血怒上限升8层\n满层+48%全伤!', colorHex: '#f43f5e' },
    { id: 'blc_crimson_2', blKey: 'elite_heal', name: '猩红双月斩', icon: '🌙', shortDesc: '每2杀前后双血波\n并回复6%生命', colorHex: '#f43f5e' },
    { id: 'blc_astral_1', blKey: 'astral_extract', name: '双星陨落', icon: '🌠', shortDesc: '二段跳双连陨星\n范围与伤害+40%', colorHex: '#22d3ee' },
    { id: 'blc_astral_2', blKey: 'astral_extract', name: '时空裂隙主宰', icon: '🌀', shortDesc: '瞬步冷却-25%\n星裂4s持续聚怪', colorHex: '#22d3ee' },
];

// -------------------- 快捷栏战术道具 --------------------
export const CONSUMABLES: ConsumableConfig[] = [
    { id: 'item_heal', name: '精灵甘露', icon: '药', costGold: 2800, alchemyReqLv: 1, desc: '立刻回复 40% 最大生命值', cooldown: 7 },
    { id: 'item_smoke', name: '暗影隐雾', icon: '烟', costGold: 4500, alchemyReqLv: 1, desc: '释放 5 秒隐雾，隐身加速并无视监控魔眼', cooldown: 14 },
    { id: 'item_ward', name: '结界圣石', icon: '石', costGold: 3500, alchemyReqLv: 1, desc: '立刻获 +120 魔尘并注满附近符文结界', cooldown: 12 },
    { id: 'item_escape', name: '归途卷轴', icon: '卷', costGold: 45000, alchemyReqLv: 2, desc: '原地读条 2.5 秒召唤星门立刻撤离！', cooldown: 30 },
];

// -------------------- 猎人血脉天赋（6 大均衡流派 + 专属局内技） --------------------
export const BLOODLINES: BloodlineConfig[] = [
    { id: 'bl_arcane', name: '见习奥术师', desc: '局内经验 +28%，全武器攻速 +8%', skillTag: '✨ 局内技：每5次主动攻击齐射3发星弹，升级回15%血并震伤击退近敌', colorHex: '#60a5fa', unlockDesc: '初始解锁', unlockCostGold: 0, bonusKey: 'exp' },
    { id: 'bl_paladin', name: '圣殿守卫', desc: '生命上限 +15%，符文结界上限 +45%，星门撤离减伤 30%', skillTag: '🛡️ 局内技：每12s生成圣光护盾完全格挡下次伤害并触发神圣震爆（撤离圈×2速）', colorHex: '#fbbf24', unlockDesc: '5,000 金币解锁', unlockCostGold: 5000, bonusKey: 'extract_shield' },
    { id: 'bl_shadow', name: '暗影潜行者', desc: '搜寻圣匣速度 +30%，移速 +8%，暗影翻滚冷却 -15%', skillTag: '🗡️ 局内技：翻滚触发1.8s隐身+四向影刃；开箱立刻刷新翻滚并加速2.5s', colorHex: '#c084fc', unlockDesc: '12,000 金币解锁', unlockCostGold: 12000, bonusKey: 'chest_speed' },
    { id: 'bl_alchemist', name: '秘宝炼金师', desc: '大红基础爆率 +12%，击杀掉金与魔尘获取 +25%', skillTag: '⚗️ 局内技：击杀概率爆点金酸池（灼烧+双倍掉金）+ 隔墙秘宝雷达透视', colorHex: '#34d399', unlockDesc: '18,000 金币解锁', unlockCostGold: 18000, bonusKey: 'greed_fortune' },
    { id: 'bl_crimson', name: '猩红猎手', desc: '全武器伤害 +12%，击杀精英/猎人/Boss 回复 18% 生命', skillTag: '🩸 局内技：击杀叠5层血怒（满层+30%攻/+20%速/+25%攻速），每3杀劈猩红血波', colorHex: '#f43f5e', unlockDesc: '25,000 金币解锁', unlockCostGold: 25000, bonusKey: 'elite_heal' },
    { id: 'bl_astral', name: '星界行者', desc: '星门撤离速度 +22%，免疫荆棘和光柱减速，开局自带 1 枚秘境符石', skillTag: '🌠 局内技：二段跳天降陨星砸晕魔怪；瞬步在起点留下减速星裂', colorHex: '#22d3ee', unlockDesc: '32,000 金币解锁', unlockCostGold: 32000, bonusKey: 'astral_extract' },
];

// -------------------- 大红【神铸】1–5 阶配置 --------------------
export const GODFORGE_TABLE: GodForgeTierConfig[] = [
    { tier: 1, bigRedCost: 1, goldCost: 20000, atkBonusPct: 22, redCardWeightPct: 18, perkDesc: '解锁暗黑神话外观 + 局内专属红色神话词条' },
    { tier: 2, bigRedCost: 1, goldCost: 55000, atkBonusPct: 40, redCardWeightPct: 26, perkDesc: '红色神话词条触发倍率提升 25%（1–2阶可用山之心通用神铸）' },
    { tier: 3, bigRedCost: 2, goldCost: 135000, atkBonusPct: 62, redCardWeightPct: 36, perkDesc: '局内进图武器默认自带 +1 级（更快出超武）' },
    { tier: 4, bigRedCost: 2, goldCost: 300000, atkBonusPct: 88, redCardWeightPct: 48, perkDesc: '红色词条冷却缩减 25%' },
    { tier: 5, bigRedCost: 3, goldCost: 650000, atkBonusPct: 120, redCardWeightPct: 62, perkDesc: '满阶暗黑神装 + 局内超载持续时间翻倍' },
];

export interface BagTierConfig {
    lv: number;
    cols: number;
    rows: number;
    costGold: number;
    name: string;
}

export interface SafeBoxTierConfig {
    lv: number;
    cols: number;
    rows: number;
    clearChapter: number;
    costGold: number;
    costDia: number;
    desc: string;
}

export const BAG_TIERS: BagTierConfig[] = [
    { lv: 1, cols: 4, rows: 5, costGold: 0, name: '初始行囊' },
    { lv: 2, cols: 5, rows: 5, costGold: 45000, name: '秘银行囊' },
    { lv: 3, cols: 5, rows: 6, costGold: 150000, name: '星界行囊' },
    { lv: 4, cols: 6, rows: 6, costGold: 420000, name: '虚空行囊' },
    { lv: 5, cols: 6, rows: 7, costGold: 1100000, name: '深渊至尊行囊' },
];

export const SAFEBOX_TIERS: SafeBoxTierConfig[] = [
    { lv: 1, cols: 2, rows: 2, clearChapter: 0, costGold: 0, costDia: 0, desc: '初始即可稳装 1 件 2×2 顶级大红' },
    { lv: 2, cols: 3, rows: 2, clearChapter: 2, costGold: 75000, costDia: 80, desc: '可装入 1×3 禁咒魔导书 + 额外古董' },
    { lv: 3, cols: 3, rows: 3, clearChapter: 4, costGold: 220000, costDia: 120, desc: '可装入 2×3 炽天使断翼或双大红' },
    { lv: 4, cols: 4, rows: 3, clearChapter: 6, costGold: 580000, costDia: 180, desc: '12 格豪华保险匣，稳保多件大红' },
    { lv: 5, cols: 4, rows: 4, clearChapter: 8, costGold: 1450000, costDia: 260, desc: '16 格古神终极保险匣，同时稳保 4 件大红' },
];

export const BAG_UPGRADE_COSTS = BAG_TIERS.map(t => t.costGold);
export const FACILITY_UPGRADE_COSTS = [0, 30000, 100000, 320000, 900000];

export interface ChapterVariantConfig {
    chapterId: number;
    id: 'vine_spitter' | 'blink_mage' | 'iron_guard' | 'tide_priest' | 'blood_bat' | 'soul_bomber' | 'lava_drake' | 'void_weaver' | 'frost_wraith' | 'fallen_templar' | 'chrono_acolyte' | 'night_lord_guard';
    name: string;
    badge: string;
    colorHex: string;
    flying: boolean;
    hpMult: number;
    spdMult: number;
    dmgMult: number;
    skillCd: number;
    desc: string;
}

export const SMELT_BIG_RED_COUNT = 3;
export const SMELT_BIG_RED_GOLD = 60000;

export interface CodexMilestoneConfig {
    id: string;
    count: number;
    title: string;
    badge: string;
    colorHex: string;
    bonusDesc: string;
    hpPct: number;
    atkPct: number;
    redRatePct: number;
    extractSpdPct: number;
}

export const CODEX_MILESTONES: CodexMilestoneConfig[] = [
    { id: 'ms_1',  count: 1,  title: '初见猩红',        badge: '🩸', colorHex: '#fb7185', bonusDesc: '最大生命 +5%',             hpPct: 0.05, atkPct: 0,    redRatePct: 0,    extractSpdPct: 0    },
    { id: 'ms_3',  count: 3,  title: '秘境收藏家',      badge: '🏛️', colorHex: '#c084fc', bonusDesc: '全武器攻击 +5%',           hpPct: 0,    atkPct: 0.05, redRatePct: 0,    extractSpdPct: 0    },
    { id: 'ms_5',  count: 5,  title: '暗黑猎红者',      badge: '🔥', colorHex: '#f59e0b', bonusDesc: '大红爆率 +6%',             hpPct: 0,    atkPct: 0,    redRatePct: 0.06, extractSpdPct: 0    },
    { id: 'ms_7',  count: 7,  title: '星门征服者',      badge: '🌌', colorHex: '#38bdf8', bonusDesc: '撤离读条速度 +12%',        hpPct: 0,    atkPct: 0,    redRatePct: 0,    extractSpdPct: 0.12 },
    { id: 'ms_10', count: 10, title: '深渊至尊大收藏家', badge: '👑', colorHex: '#fde047', bonusDesc: '最大生命 +10% · 全攻 +10%', hpPct: 0.10, atkPct: 0.10, redRatePct: 0,    extractSpdPct: 0    },
    { id: 'ms_14', count: 14, title: '万界深渊主宰',     badge: '🌟', colorHex: '#f472b6', bonusDesc: '血+12% · 攻+12% · 红率+8%', hpPct: 0.12, atkPct: 0.12, redRatePct: 0.08, extractSpdPct: 0    },
];

export function getCodexMilestoneBonuses(unlockedCount: number): {
    hpPct: number;
    atkPct: number;
    redRatePct: number;
    extractSpdPct: number;
    unlocked: CodexMilestoneConfig[];
    highest: CodexMilestoneConfig | null;
} {
    let hpPct = 0, atkPct = 0, redRatePct = 0, extractSpdPct = 0;
    const unlocked: CodexMilestoneConfig[] = [];
    for (const m of CODEX_MILESTONES) {
        if (unlockedCount >= m.count) {
            hpPct += m.hpPct;
            atkPct += m.atkPct;
            redRatePct += m.redRatePct;
            extractSpdPct += m.extractSpdPct;
            unlocked.push(m);
        }
    }
    return {
        hpPct,
        atkPct,
        redRatePct,
        extractSpdPct,
        unlocked,
        highest: unlocked.length > 0 ? unlocked[unlocked.length - 1] : null,
    };
}

export const CHAPTER_VARIANTS: ChapterVariantConfig[] = [
    { chapterId: 1, id: 'vine_spitter', name: '枯藤毒芽', badge: '🌿', colorHex: '#4ade80', flying: false, hpMult: 1.35, spdMult: 0.88, dmgMult: 0.92, skillCd: 3.4, desc: '远距喷吐缓速毒孢弹' },
    { chapterId: 2, id: 'blink_mage', name: '瞬影奥术师', badge: '🔮', colorHex: '#a78bfa', flying: false, hpMult: 1.30, spdMult: 0.95, dmgMult: 1.00, skillCd: 4.0, desc: '法阵预警闪现突袭并射出奥术球' },
    { chapterId: 3, id: 'iron_guard', name: '黑铁盾卫', badge: '🛡️', colorHex: '#f59e0b', flying: false, hpMult: 1.65, spdMult: 0.78, dmgMult: 1.08, skillCd: 99, desc: '正面符文巨盾减伤 55%，绕背或雷池破防' },
    { chapterId: 4, id: 'tide_priest', name: '潮汐祭司', badge: '🌊', colorHex: '#38bdf8', flying: false, hpMult: 1.40, spdMult: 0.85, dmgMult: 0.90, skillCd: 4.5, desc: '周期为周围魔怪回复 12% 生命' },
    { chapterId: 5, id: 'blood_bat', name: '猩红蝠影', badge: '🦇', colorHex: '#fb7185', flying: true, hpMult: 1.25, spdMult: 1.32, dmgMult: 1.02, skillCd: 99, desc: '高速低空俯冲掠袭，命中吸取 20% 生命' },
    { chapterId: 6, id: 'soul_bomber', name: '冥火自爆骸', badge: '💀', colorHex: '#34d399', flying: false, hpMult: 1.28, spdMult: 1.24, dmgMult: 1.22, skillCd: 99, desc: '近身或阵亡引发红圈冥火自爆，波及周围敌怪' },
    { chapterId: 7, id: 'lava_drake', name: '熔岩吐息蜥', badge: '🔥', colorHex: '#fb923c', flying: false, hpMult: 1.50, spdMult: 0.90, dmgMult: 1.05, skillCd: 3.8, desc: '喷吐三连发扇形龙炎火球，压迫平面走位' },
    { chapterId: 8, id: 'void_weaver', name: '虚空裂隙使', badge: '👁️', colorHex: '#e879f9', flying: true, hpMult: 1.55, spdMult: 1.05, dmgMult: 1.12, skillCd: 3.6, desc: '星界闪现并齐射十字虚空弹幕' },
    { chapterId: 9, id: 'frost_wraith', name: '寒霜怨灵', badge: '❄️', colorHex: '#38bdf8', flying: true, hpMult: 1.58, spdMult: 1.06, dmgMult: 1.10, skillCd: 3.5, desc: '悬浮释放四向冰霜新星弹，命中冻结减速' },
    { chapterId: 10, id: 'fallen_templar', name: '堕落审判骑士', badge: '⚔️', colorHex: '#facc15', flying: false, hpMult: 1.80, spdMult: 0.88, dmgMult: 1.16, skillCd: 4.0, desc: '开启暗金圣盾减伤并斩出审判剑气波' },
    { chapterId: 11, id: 'chrono_acolyte', name: '时空咒术师', badge: '⏳', colorHex: '#c084fc', flying: true, hpMult: 1.62, spdMult: 1.10, dmgMult: 1.15, skillCd: 3.4, desc: '时空跃迁并释放追踪缓速星界魔球' },
    { chapterId: 12, id: 'night_lord_guard', name: '永夜血骑士', badge: '👑', colorHex: '#ff2a55', flying: false, hpMult: 1.85, spdMult: 1.20, dmgMult: 1.22, skillCd: 3.3, desc: '高速突袭挥出猩红三连斩波，命中强力吸血' },
];

export function getChapterVariant(chapterId: number): ChapterVariantConfig {
    return CHAPTER_VARIANTS.find(v => v.chapterId === chapterId) || CHAPTER_VARIANTS[0];
}

export function getWeaponById(id: string): WeaponConfig {
    return WEAPONS.find(w => w.id === id) || WEAPONS[0];
}

export function getLootById(id: string): LootConfig {
    return LOOT_ITEMS.find(l => l.id === id) || LOOT_ITEMS[0];
}

export function getChapterById(id: number): ChapterConfig {
    return CHAPTERS.find(c => c.id === id) || CHAPTERS[0];
}

export function getConsumableById(id: string): ConsumableConfig {
    return CONSUMABLES.find(c => c.id === id) || CONSUMABLES[0];
}

export function getChapterRegularLoots(chapterId: number): LootConfig[] {
    return LOOT_ITEMS.filter(l => !l.isBigRed && !l.isUnidentified && l.chapterId === chapterId);
}

export function getChapterExclusiveBigReds(chapterId: number): LootConfig[] {
    const ch = getChapterById(chapterId);
    const strict = LOOT_ITEMS.filter(l => l.isBigRed && l.chapterId === ch.id && ch.exclusiveBigRedIds.indexOf(l.id) !== -1);
    return strict.length > 0 ? strict : LOOT_ITEMS.filter(l => l.isBigRed && l.chapterId === ch.id);
}

export function getWeaponLevelMult(lv: number): number {
    const clamped = Math.max(1, Math.min(20, Math.floor(lv || 1)));
    const base = Math.pow(1.072, clamped - 1);
    const mile = 1 + (clamped >= 5 ? 0.05 : 0) + (clamped >= 10 ? 0.07 : 0) + (clamped >= 15 ? 0.09 : 0) + (clamped >= 20 ? 0.12 : 0);
    return base * mile;
}

export function getWeaponUpgradeCost(lv: number): number {
    const clamped = Math.max(1, Math.min(19, Math.floor(lv || 1)));
    return Math.round((4500 * Math.pow(1.285, clamped - 1)) / 100) * 100;
}

export function getChapterLootByRarity(chapterId: number, rarity: LootRarity): string {
    const pool = getChapterRegularLoots(chapterId).filter(l => l.rarity === rarity);
    if (pool.length > 0) return pool[Math.floor(Math.random() * pool.length)].id;
    const fb = getChapterRegularLoots(chapterId);
    return (fb[fb.length - 1] || LOOT_ITEMS[0]).id;
}
