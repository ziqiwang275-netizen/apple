import { sys } from 'cc';
import { formatGold } from "../ui/UIHelper";
import {
    BAG_TIERS,
    BAG_UPGRADE_COSTS,
    BLOODLINES,
    CHAPTERS,
    CODEX_MILESTONES,
    CONSUMABLES,
    CodexMilestoneConfig,
    FACILITY_UPGRADE_COSTS,
    GODFORGE_TABLE,
    LOOT_ITEMS,
    SAFEBOX_TIERS,
    SMELT_BIG_RED_COUNT,
    SMELT_BIG_RED_GOLD,
    SafeBoxTierConfig,
    WEAPONS,
    getChapterExclusiveBigReds,
    getCodexMilestoneBonuses,
    getConsumableById,
    getLootById,
    getWeaponById,
    getWeaponLevelMult,
    getWeaponUpgradeCost,
} from '../config/GameConfig';

const SAVE_KEY = 'ABYSS_EXTRACTION_SAVE_V1';

export interface ChapterProgressData {
    goldAccum: number;
    bestRunVal: number;
    bossKilled: boolean;
    redExtracted: boolean;
    extracts: number;
}

export interface PlayerSaveData {
    gold: number;
    diamond: number;
    selectedChapterId: number;
    unlockedChapterMax: number;
    clearedChapters: number[];
    chapterProgress: Record<number, ChapterProgressData>;
    nightmareUnlocked: number[];

    // 血脉
    selectedBloodlineId: string;
    unlockedBloodlines: string[];

    // 武器永久资产（永不掉落！）
    unlockedWeapons: string[];
    weaponLevels: Record<string, number>;      // 基础等级 1-20
    weaponGodForge: Record<string, number>;    // 大红神铸阶数 0-5（永不掉落！）
    mainWeaponId: string;                      // 本命主武器
    subWeaponPool: string[];                   // 最多5把共鸣副武器

    // 仓库资产（带出的大红、古董、按来源章节绑定的未鉴定匣）
    warehouse: Record<string, number>;         // lootId -> count
    unidByChapter: Record<number, number>;     // chapterId -> count（严格锁定来源章节，绝不跨章开红！）
    consumables: Record<string, number>;       // consumableId -> count
    equippedConsumables: string[];             // 最多带3个进图

    // 图鉴（荣誉展馆与里程碑称号）
    codexUnlocked: string[];
    activeTitleId: string;

    // 魔法学院设施等级
    bagLevel: number;          // 1-5: 4x5 -> 5x5 -> 5x6 -> 6x6 -> 6x7
    safeBoxLevel: number;      // 1-5: 2x2 -> 3x2 -> 3x3 -> 4x3 -> 4x4 (闯关/升级双路径解锁)
    alchemyLevel: number;      // 1-5
    appraisalLevel: number;    // 1-5
    safeBoxUnlocked2x2: boolean; // 兼容旧存档字段

    // 新手教程与前 10 分钟流畅引导标记
    isFirstRun: boolean;
    tutorialHeartClaimed: boolean;
    reviewGuide: boolean;
    hasSeenBigRedTutorial: boolean;
    totalExtractions: number;
    onboardingStep: number;      // 0..6 (6=完成)
    onboardingDismissed: boolean;
}

export class SaveManager {
    private static _instance: SaveManager | null = null;
    public data: PlayerSaveData;

    public static get inst(): SaveManager {
        if (!this._instance) {
            this._instance = new SaveManager();
        }
        return this._instance;
    }

    private constructor() {
        this.data = this.load();
    }

    private createDefault(): PlayerSaveData {
        const defaultUnlocked = WEAPONS.filter(w => w.defaultUnlocked).map(w => w.id);
        const weaponLevels: Record<string, number> = {};
        const weaponGodForge: Record<string, number> = {};
        for (const w of WEAPONS) {
            weaponLevels[w.id] = 1;
            weaponGodForge[w.id] = 0;
        }
        return {
            gold: 3000,
            diamond: 120,
            selectedChapterId: 1,
            unlockedChapterMax: 1,
            clearedChapters: [],
            chapterProgress: {},
            nightmareUnlocked: [],
            selectedBloodlineId: 'bl_arcane',
            unlockedBloodlines: ['bl_arcane'],
            unlockedWeapons: defaultUnlocked,
            weaponLevels,
            weaponGodForge,
            mainWeaponId: 'sword_dragon',
            subWeaponPool: ['shield_holy', 'staff_arcane', 'bow_elf', 'whip_crimson', 'tome_necro'],
            warehouse: {},
            unidByChapter: {},
            consumables: {
                item_heal: 3,
                item_smoke: 2,
                item_ward: 2,
                item_escape: 0,
            },
            equippedConsumables: ['item_heal', 'item_smoke', 'item_ward'],
            codexUnlocked: [],
            activeTitleId: '',
            bagLevel: 1,
            safeBoxLevel: 1,
            alchemyLevel: 1,
            appraisalLevel: 1,
            safeBoxUnlocked2x2: true,
            isFirstRun: true,
            tutorialHeartClaimed: false,
            reviewGuide: false,
            hasSeenBigRedTutorial: false,
            totalExtractions: 0,
            onboardingStep: 0,
            onboardingDismissed: false,
        };
    }

    public load(): PlayerSaveData {
        try {
            const raw = sys.localStorage.getItem(SAVE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                const merged: PlayerSaveData = Object.assign(this.createDefault(), parsed);
                // 兼容旧存档 item_torch -> item_ward
                if (merged.consumables && merged.consumables['item_torch']) {
                    merged.consumables['item_ward'] = (merged.consumables['item_ward'] || 0) + merged.consumables['item_torch'];
                    delete merged.consumables['item_torch'];
                }
                if (merged.equippedConsumables) {
                    merged.equippedConsumables = merged.equippedConsumables.map(id => (id === 'item_torch' ? 'item_ward' : id));
                }
                const chSafeLv = this.computeChapterSafeBoxLv(merged.clearedChapters || []);
                const legacyLv = !parsed.safeBoxLevel && parsed.safeBoxUnlocked2x2 ? 2 : 1;
                merged.safeBoxLevel = Math.min(SAFEBOX_TIERS.length, Math.max(merged.safeBoxLevel || 1, legacyLv, chSafeLv));
                merged.bagLevel = Math.min(BAG_TIERS.length, Math.max(1, merged.bagLevel || 1));
                if (!merged.chapterProgress) merged.chapterProgress = {};
                if (!merged.unidByChapter || typeof merged.unidByChapter !== 'object') merged.unidByChapter = {};
                const rawUnid = merged.warehouse['loot_unid_chest'] || 0;
                const sumByCh = Object.keys(merged.unidByChapter).reduce((s, k) => s + Math.max(0, Number(merged.unidByChapter[Number(k)]) || 0), 0);
                if (sumByCh === 0 && rawUnid > 0) {
                    const safeCh = Math.max(1, Math.min(merged.selectedChapterId || 1, merged.unlockedChapterMax || 1));
                    merged.unidByChapter[safeCh] = rawUnid;
                }
                merged.warehouse['loot_unid_chest'] = Object.keys(merged.unidByChapter).reduce((s, k) => s + Math.max(0, Number(merged.unidByChapter[Number(k)]) || 0), 0);
                for (const cid of (merged.clearedChapters || [])) {
                    const ch = CHAPTERS.find(c => c.id === cid);
                    if (ch) {
                        const curP = merged.chapterProgress[cid];
                        merged.chapterProgress[cid] = {
                            goldAccum: Math.max(curP?.goldAccum || 0, ch.conquestGoldGoal),
                            bestRunVal: Math.max(curP?.bestRunVal || 0, ch.conquestGoldGoal),
                            bossKilled: true,
                            redExtracted: true,
                            extracts: Math.max(curP?.extracts || 0, ch.conquestExtractGoal),
                        };
                    }
                }
                // 旧档从拾取教学和已拥有的树心恢复资格，不能用首局是否结算来推断。
                if (parsed && parsed.tutorialHeartClaimed === undefined) {
                    merged.tutorialHeartClaimed = !!(merged.hasSeenBigRedTutorial || merged.warehouse.red_tree_heart ||
                        merged.codexUnlocked.includes('red_tree_heart') || merged.weaponGodForge.bow_elf || merged.clearedChapters.includes(1));
                }
                if (parsed.onboardingStep === undefined && (merged.totalExtractions > 0 || !merged.isFirstRun)) {
                    merged.onboardingStep = 6;
                }
                return merged;
            }
        } catch (e) {
            console.warn('[SaveManager] Load failed, using default.', e);
        }
        return this.createDefault();
    }

    public save(): void {
        try {
            sys.localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
        } catch (e) {
            console.warn('[SaveManager] Save failed.', e);
        }
    }

    public resetSave(): void {
        this.data = this.createDefault();
        this.save();
    }

    public computeChapterSafeBoxLv(cleared: number[]): number {
        let lv = 1;
        for (const t of SAFEBOX_TIERS) {
            if (t.clearChapter > 0 && cleared.indexOf(t.clearChapter) !== -1) {
                lv = Math.max(lv, t.lv);
            }
        }
        return lv;
    }

    // 闯关后同步检查是否免费晋升安全魔匣阶数
    public syncChapterSafeBoxUnlock(): SafeBoxTierConfig | null {
        const chLv = this.computeChapterSafeBoxLv(this.data.clearedChapters || []);
        if (chLv > (this.data.safeBoxLevel || 1)) {
            this.data.safeBoxLevel = chLv;
            this.data.safeBoxUnlocked2x2 = true;
            this.save();
            return SAFEBOX_TIERS[chLv - 1];
        }
        return null;
    }

    // 获取探险背包尺寸 (5阶: 4x5 ~ 6x7)
    public getBagSize(): { cols: number; rows: number } {
        const idx = Math.min(BAG_TIERS.length - 1, Math.max(0, (this.data.bagLevel || 1) - 1));
        return { cols: BAG_TIERS[idx].cols, rows: BAG_TIERS[idx].rows };
    }

    // 获取安全魔匣尺寸 (5阶: 2x2 ~ 4x4)
    public getSafeBoxSize(): { cols: number; rows: number } {
        const idx = Math.min(SAFEBOX_TIERS.length - 1, Math.max(0, (this.data.safeBoxLevel || 1) - 1));
        return { cols: SAFEBOX_TIERS[idx].cols, rows: SAFEBOX_TIERS[idx].rows };
    }

    public getChapterProgress(chapterId: number): ChapterProgressData {
        if (!this.data.chapterProgress) this.data.chapterProgress = {};
        if (!this.data.chapterProgress[chapterId]) {
            this.data.chapterProgress[chapterId] = { goldAccum: 0, bestRunVal: 0, bossKilled: false, redExtracted: false, extracts: 0 };
        }
        const p = this.data.chapterProgress[chapterId];
        if (p.bestRunVal === undefined) p.bestRunVal = 0;
        if (p.redExtracted === undefined) p.redExtracted = false;
        return p;
    }

    public isChapterConquered(chapterId: number): boolean {
        const ch = CHAPTERS.find(c => c.id === chapterId);
        if (!ch) return false;
        const p = this.getChapterProgress(chapterId);
        return (p.bestRunVal || 0) >= ch.conquestGoldGoal && !!p.bossKilled && !!p.redExtracted;
    }

    // 获取图鉴里程碑累计加成
    public getCodexBonuses() {
        return getCodexMilestoneBonuses((this.data.codexUnlocked || []).length);
    }

    // 获取当前佩戴的荣誉称号（若未手动选择则自动展示最高已解锁称号）
    public getActiveTitle(): CodexMilestoneConfig | null {
        const b = this.getCodexBonuses();
        if (b.unlocked.length === 0) return null;
        if (this.data.activeTitleId) {
            const found = b.unlocked.find(m => m.id === this.data.activeTitleId);
            if (found) return found;
        }
        return b.highest;
    }

    public equipCodexTitle(milestoneId: string): { ok: boolean; msg: string } {
        const b = this.getCodexBonuses();
        const found = b.unlocked.find(m => m.id === milestoneId);
        if (!found) return { ok: false, msg: '尚未解锁该图鉴里程碑称号！' };
        this.data.activeTitleId = found.id;
        this.save();
        return { ok: true, msg: `已佩戴荣誉称号：【${found.badge} ${found.title}】` };
    }

    // 新手前 10 分钟引导推进（含阶段激励奖励）
    public advanceOnboarding(targetStep: number): { advanced: boolean; rewardMsg: string } {
        if (this.data.onboardingDismissed || this.data.onboardingStep >= targetStep) {
            return { advanced: false, rewardMsg: '' };
        }
        this.data.onboardingStep = targetStep;
        let rewardMsg = '';
        if (targetStep === 2) {
            this.data.gold += 500;
            rewardMsg = '🎓 新手指引奖励：+500 金币！';
        } else if (targetStep === 4) {
            this.data.gold += 1500;
            rewardMsg = '🎓 首撤达成奖励：+1,500 金币！';
        } else if (targetStep === 5) {
            this.data.gold += 2000;
            this.data.consumables['item_heal'] = (this.data.consumables['item_heal'] || 0) + 2;
            rewardMsg = '🎓 学院成长奖励：+2,000 金币 + 精灵甘露×2！';
        } else if (targetStep >= 6) {
            this.data.diamond += 50;
            rewardMsg = '🎓 恭喜毕业！新手引导奖励 +50 钻石！';
        }
        this.save();
        return { advanced: true, rewardMsg };
    }

    // 计算武器永久攻击倍率（基础等级 Lv.1–20 复利+突破里程碑 + 神铸阶数 + 图鉴基础 & 里程碑加成）
    public getWeaponPowerMult(weaponId: string): number {
        const lv = this.data.weaponLevels[weaponId] || 1;
        const gf = this.data.weaponGodForge[weaponId] || 0;
        const gfBonus = gf > 0 ? GODFORGE_TABLE[gf - 1].atkBonusPct / 100 : 0;
        const codexBonus = this.data.codexUnlocked.length * 0.03;
        const msBonus = this.getCodexBonuses().atkPct;
        return getWeaponLevelMult(lv) * (1 + gfBonus + codexBonus + msBonus);
    }

    // 带出战利品结算（大红与未鉴定匣进仓库，普通古董自动变现或入库）
    public settleExtractedLoot(lootIds: string[], chapterId: number, bossKilled: boolean): {
        soldGold: number;
        storedBigReds: string[];
        storedUnidCount: number;
        firstClearTriggered: boolean;
        unlockedNextChapter: boolean;
    } {
        let soldGold = 0;
        const storedBigReds: string[] = [];
        let storedUnidCount = 0;
        let totalValue = 0;

        for (const id of lootIds) {
            const cfg = getLootById(id);
            totalValue += cfg.value;
            if (cfg.isBigRed) {
                this.data.warehouse[id] = (this.data.warehouse[id] || 0) + 1;
                storedBigReds.push(id);
                if (this.data.codexUnlocked.indexOf(id) === -1) {
                    this.data.codexUnlocked.push(id);
                }
            } else if (cfg.isUnidentified) {
                this.addUnidChest(chapterId, 1);
                storedUnidCount++;
            } else {
                soldGold += cfg.value;
            }
        }

        this.data.gold += soldGold;
        this.data.totalExtractions += 1;
        this.data.isFirstRun = false;

        // 硬核征服试炼推进判断（单局高额带出 + 斩杀领主存活撤离 + 携本关专属大红存活撤离）
        const ch = CHAPTERS.find(c => c.id === chapterId);
        const chProg = this.getChapterProgress(chapterId);
        if (soldGold > 0) chProg.goldAccum = (chProg.goldAccum || 0) + soldGold;
        chProg.bestRunVal = Math.max(chProg.bestRunVal || 0, totalValue);
        if (bossKilled) chProg.bossKilled = true;
        if (storedBigReds.some(rid => getLootById(rid).chapterId === chapterId)) chProg.redExtracted = true;
        chProg.extracts = (chProg.extracts || 0) + 1;

        let firstClearTriggered = false;
        let unlockedNextChapter = false;
        if (ch && this.isChapterConquered(chapterId)) {
            if (this.data.clearedChapters.indexOf(chapterId) === -1) {
                this.data.clearedChapters.push(chapterId);
                this.data.gold += ch.firstClearRewardGold;
                this.data.diamond += ch.firstClearRewardDiamond;
                if (ch.unlockWeaponId && this.data.unlockedWeapons.indexOf(ch.unlockWeaponId) === -1) {
                    this.data.unlockedWeapons.push(ch.unlockWeaponId);
                }
                firstClearTriggered = true;
            }
            if (this.data.unlockedChapterMax < Math.min(CHAPTERS.length, chapterId + 1)) {
                this.data.unlockedChapterMax = Math.min(CHAPTERS.length, chapterId + 1);
                unlockedNextChapter = true;
            }
        }

        this.save();
        return { soldGold, storedBigReds, storedUnidCount, firstClearTriggered, unlockedNextChapter };
    }

    // 圣物熔炉：大红永久【神铸】武器（永不掉落！）
    public godForgeWeapon(weaponId: string): { ok: boolean; msg: string } {
        const w = getWeaponById(weaponId);
        const curTier = this.data.weaponGodForge[weaponId] || 0;
        if (curTier >= GODFORGE_TABLE.length) {
            return { ok: false, msg: '该魔器已达满阶 5 阶神铸！' };
        }
        const cfg = GODFORGE_TABLE[curTier];
        if (this.data.gold < cfg.goldCost) {
            return { ok: false, msg: `金币不足，需要 ${cfg.goldCost.toLocaleString()} 金币` };
        }

        // 优先消耗专属大红，不足则尝试使用万能大红（山之心 / 创世魔核 / 第9–12章终局大红）
        const ownCount = this.data.warehouse[w.bigRedId] || 0;
        const uniIds = ['red_genesis_core', 'red_frost_crystal', 'red_fallen_halo', 'red_chrono_astrolabe', 'red_night_sovereign_seal'];
        const uniTotal = uniIds.reduce((s, id) => s + (this.data.warehouse[id] || 0), 0);
        const uniDwarf = curTier <= 1 ? (this.data.warehouse['red_dwarf_heart'] || 0) : 0;

        if (ownCount + uniTotal + uniDwarf < cfg.bigRedCost) {
            const redName = getLootById(w.bigRedId).name;
            return { ok: false, msg: `缺少对应大红【${redName}】x${cfg.bigRedCost}（请进秘境带出）` };
        }

        let need = cfg.bigRedCost;
        const takeOwn = Math.min(ownCount, need);
        this.data.warehouse[w.bigRedId] = ownCount - takeOwn;
        need -= takeOwn;

        if (need > 0 && uniDwarf > 0) {
            const takeD = Math.min(uniDwarf, need);
            this.data.warehouse['red_dwarf_heart'] = uniDwarf - takeD;
            need -= takeD;
        }
        for (const uid of uniIds) {
            if (need <= 0) break;
            const avail = this.data.warehouse[uid] || 0;
            if (avail > 0) {
                const takeU = Math.min(avail, need);
                this.data.warehouse[uid] = avail - takeU;
                need -= takeU;
            }
        }

        this.data.gold -= cfg.goldCost;
        this.data.weaponGodForge[weaponId] = curTier + 1;
        if (this.data.onboardingStep === 4) this.advanceOnboarding(5);
        this.save();
        return { ok: true, msg: `神铸成功！【${w.mythicName}】已晋升至 ${curTier + 1} 阶（账号永久保留，永不掉落）` };
    }

    // 无损剥离神铸（全额返还 1..curTier 累计消耗的全部专属大红，降至 0 阶）
    public stripGodForge(weaponId: string): { ok: boolean; msg: string } {
        const curTier = this.data.weaponGodForge[weaponId] || 0;
        if (curTier <= 0) return { ok: false, msg: '该武器尚未神铸' };
        if (this.data.diamond < 50) return { ok: false, msg: '钻石不足（需 50 钻石）' };
        const w = getWeaponById(weaponId);
        let totalReds = 0;
        for (let i = 0; i < curTier; i++) totalReds += GODFORGE_TABLE[i].bigRedCost;
        this.data.diamond -= 50;
        this.data.weaponGodForge[weaponId] = 0;
        this.data.warehouse[w.bigRedId] = (this.data.warehouse[w.bigRedId] || 0) + totalReds;
        this.save();
        return { ok: true, msg: `已无损剥离，全额退回【${getLootById(w.bigRedId).name}】x${totalReds}` };
    }

    public getUnidTotal(): number {
        if (!this.data.unidByChapter) this.data.unidByChapter = {};
        const tot = Object.keys(this.data.unidByChapter).reduce((s, k) => s + Math.max(0, Number(this.data.unidByChapter[Number(k)]) || 0), 0);
        this.data.warehouse['loot_unid_chest'] = tot;
        return tot;
    }

    public addUnidChest(chapterId: number, delta = 1): number {
        if (!this.data.unidByChapter) this.data.unidByChapter = {};
        const cid = Math.max(1, Math.min(CHAPTERS.length, Math.floor(chapterId || 1)));
        const next = Math.max(0, (this.data.unidByChapter[cid] || 0) + delta);
        if (next > 0) this.data.unidByChapter[cid] = next;
        else delete this.data.unidByChapter[cid];
        return this.getUnidTotal();
    }

    // 圣物鉴定室：严格按来源章节定向鉴定 1 个未鉴定圣物匣（绝不跨章产出后面关卡大红！）
    public appraiseOneChest(chapterId?: number): { ok: boolean; lootId?: string; msg: string } {
        const cid = Math.floor(chapterId || Math.min(this.data.selectedChapterId, this.data.unlockedChapterMax));
        if (cid > this.data.unlockedChapterMax) return { ok: false, msg: '尚未解锁该章节，无法鉴定！' };
        if ((this.data.unidByChapter[cid] || 0) <= 0) return { ok: false, msg: `仓库里没有第${cid}章未鉴定圣物匣` };
        this.addUnidChest(cid, -1);

        const ch = CHAPTERS.find(c => c.id === cid) || CHAPTERS[0];
        const redChance = 0.04 + (this.data.appraisalLevel - 1) * 0.015;
        const exclReds = getChapterExclusiveBigReds(ch.id);
        let pickedId = 'loot_elf_crown';
        if (Math.random() < redChance && exclReds.length > 0) {
            pickedId = exclReds[Math.floor(Math.random() * exclReds.length)].id;
            this.data.warehouse[pickedId] = (this.data.warehouse[pickedId] || 0) + 1;
            if (this.data.codexUnlocked.indexOf(pickedId) === -1) {
                this.data.codexUnlocked.push(pickedId);
            }
        } else {
            const golds = LOOT_ITEMS.filter(l => !l.isBigRed && !l.isUnidentified && l.chapterId === ch.id && (l.rarity === 'gold' || l.rarity === 'purple'));
            const item = golds[Math.floor(Math.random() * golds.length)] || LOOT_ITEMS.find(l => l.chapterId === ch.id) || LOOT_ITEMS[0];
            pickedId = item.id;
            const bonus = 1 + (this.data.appraisalLevel - 1) * 0.08;
            this.data.gold += Math.round(item.value * bonus);
        }
        if (this.data.onboardingStep === 4) this.advanceOnboarding(5);
        this.save();
        const res = getLootById(pickedId);
        return {
            ok: true,
            lootId: pickedId,
            msg: res.isBigRed
                ? `红光炸裂！鉴定出第${ch.id}章专属大红【${res.name}】（已存入仓库，可用于神铸！）`
                : `鉴定出第${ch.id}章【${res.name}】，已折算金币入账！`,
        };
    }

    // 一键全部鉴定指定来源章节的全部未鉴定圣物匣（绝不跨章！）
    public appraiseAllChests(chapterId?: number): { ok: boolean; count: number; totalGold: number; redNames: string[]; msg: string } {
        const cid = Math.floor(chapterId || Math.min(this.data.selectedChapterId, this.data.unlockedChapterMax));
        if (cid > this.data.unlockedChapterMax) return { ok: false, count: 0, totalGold: 0, redNames: [], msg: '尚未解锁该章节，无法鉴定！' };
        const total = this.data.unidByChapter[cid] || 0;
        if (total <= 0) return { ok: false, count: 0, totalGold: 0, redNames: [], msg: `仓库里没有第${cid}章未鉴定圣物匣` };
        const ch = CHAPTERS.find(c => c.id === cid) || CHAPTERS[0];
        const redChance = 0.04 + (this.data.appraisalLevel - 1) * 0.015;
        const exclReds = getChapterExclusiveBigReds(ch.id);
        const golds = LOOT_ITEMS.filter(l => !l.isBigRed && !l.isUnidentified && l.chapterId === ch.id && (l.rarity === 'gold' || l.rarity === 'purple'));
        const fallback = LOOT_ITEMS.find(l => l.chapterId === ch.id) || LOOT_ITEMS[0];
        const bonus = 1 + (this.data.appraisalLevel - 1) * 0.08;
        let totalGold = 0;
        const redNames: string[] = [];
        this.addUnidChest(cid, -total);
        for (let i = 0; i < total; i++) {
            if (Math.random() < redChance && exclReds.length > 0) {
                const picked = exclReds[Math.floor(Math.random() * exclReds.length)];
                this.data.warehouse[picked.id] = (this.data.warehouse[picked.id] || 0) + 1;
                if (this.data.codexUnlocked.indexOf(picked.id) === -1) this.data.codexUnlocked.push(picked.id);
                redNames.push(picked.name);
            } else {
                const item = golds.length > 0 ? golds[Math.floor(Math.random() * golds.length)] : fallback;
                totalGold += Math.round(item.value * bonus);
            }
        }
        this.data.gold += totalGold;
        if (this.data.onboardingStep === 4) this.advanceOnboarding(5);
        this.save();
        const msg = redNames.length > 0
            ? `🔴 批量鉴定第${ch.id}章 ${total} 匣爆出 ${redNames.length} 件本关专属大红【${redNames.slice(0, 2).join('、')}${redNames.length > 2 ? '等' : ''}】+ 💰${formatGold(totalGold)}！`
            : `✨ 一键鉴定第${ch.id}章 ${total} 个圣物匣，共折算 💰 ${formatGold(totalGold)}！`;
        return { ok: true, count: total, totalGold, redNames, msg };
    }

    // 统计仓库中可参与三合一熔炼的非创世魔核大红总数
    public getSmeltableBigRedCount(): number {
        return LOOT_ITEMS.filter(l => l.isBigRed && l.id !== 'red_genesis_core')
            .reduce((sum, l) => sum + (this.data.warehouse[l.id] || 0), 0);
    }

    // 重复/多余大红三合一熔炼 -> 创世原初魔核 x1（万能神铸任意魔器 1–5 阶）
    public smeltBigRedsToCore(selectedIds?: string[]): { ok: boolean; consumedNames?: string[]; msg: string } {
        if (this.data.gold < SMELT_BIG_RED_GOLD) {
            return { ok: false, msg: `催化金币不足（需要 ${SMELT_BIG_RED_GOLD.toLocaleString()} 金币）` };
        }
        const picks: string[] = [];
        if (selectedIds && selectedIds.length === SMELT_BIG_RED_COUNT) {
            const tempCount: Record<string, number> = {};
            for (const id of selectedIds) {
                const cfg = getLootById(id);
                if (!cfg.isBigRed || id === 'red_genesis_core') {
                    return { ok: false, msg: '仅可投入非创世魔核的顶级大红进行熔炼！' };
                }
                tempCount[id] = (tempCount[id] || 0) + 1;
                if ((this.data.warehouse[id] || 0) < tempCount[id]) {
                    return { ok: false, msg: `仓库中【${cfg.name}】数量不足` };
                }
                picks.push(id);
            }
        } else {
            // 智能自动精选：优先消耗重复大红（保留至少 1 件唯一藏品），不足时按章节由低到高补足
            const eligibles = LOOT_ITEMS.filter(l => l.isBigRed && l.id !== 'red_genesis_core' && (this.data.warehouse[l.id] || 0) > 0)
                .sort((a, b) => a.value - b.value);
            const remain: Record<string, number> = {};
            eligibles.forEach(l => { remain[l.id] = this.data.warehouse[l.id] || 0; });
            // 第一轮：优先取数量 > 1 的溢出重复件
            for (const l of eligibles) {
                while (remain[l.id] > 1 && picks.length < SMELT_BIG_RED_COUNT) {
                    picks.push(l.id);
                    remain[l.id] -= 1;
                }
            }
            // 第二轮：若仍不足 3 件，再取剩余低价件
            for (const l of eligibles) {
                while (remain[l.id] > 0 && picks.length < SMELT_BIG_RED_COUNT) {
                    picks.push(l.id);
                    remain[l.id] -= 1;
                }
            }
            if (picks.length < SMELT_BIG_RED_COUNT) {
                return { ok: false, msg: `可熔炼大红不足 ${SMELT_BIG_RED_COUNT} 件（当前 ${picks.length}/${SMELT_BIG_RED_COUNT}）` };
            }
        }

        const consumedNames: string[] = [];
        for (const id of picks) {
            this.data.warehouse[id] = Math.max(0, (this.data.warehouse[id] || 0) - 1);
            consumedNames.push(getLootById(id).name);
        }
        this.data.gold -= SMELT_BIG_RED_GOLD;
        this.data.warehouse['red_genesis_core'] = (this.data.warehouse['red_genesis_core'] || 0) + 1;
        this.save();
        return {
            ok: true,
            consumedNames,
            msg: `🔥 熔炼成功！消耗 3 件大红凝炼出【创世原初魔核】x1（可万能神铸任意魔器 1–5 阶）！`,
        };
    }

    // 出售仓库中的大红变现
    public sellWarehouseItem(lootId: string): { ok: boolean; msg: string } {
        const cnt = this.data.warehouse[lootId] || 0;
        if (cnt <= 0) return { ok: false, msg: '数量不足' };
        const cfg = getLootById(lootId);
        this.data.warehouse[lootId] = cnt - 1;
        this.data.gold += cfg.value;
        this.save();
        return { ok: true, msg: `出售【${cfg.name}】获得 ${cfg.value.toLocaleString()} 金币` };
    }

    // 武器基础强化（Lv.1–20 渐进费用，Lv.5/10/15/20 突破强化）
    public upgradeWeaponLevel(weaponId: string): { ok: boolean; msg: string } {
        const lv = this.data.weaponLevels[weaponId] || 1;
        if (lv >= 20) return { ok: false, msg: '已达最大等级 Lv.20' };
        const cost = getWeaponUpgradeCost(lv);
        if (this.data.gold < cost) return { ok: false, msg: `需要 ${cost.toLocaleString()} 金币` };
        this.data.gold -= cost;
        this.data.weaponLevels[weaponId] = lv + 1;
        const ob = this.data.onboardingStep === 4 ? this.advanceOnboarding(5) : { rewardMsg: '' };
        this.save();
        const isMile = [5, 10, 15, 20].indexOf(lv + 1) !== -1;
        return { ok: true, msg: `${getWeaponById(weaponId).name} 强化至 Lv.${lv + 1}${isMile ? ' ✨突破强化!' : ''}${ob.rewardMsg ? ' · ' + ob.rewardMsg : ''}` };
    }

    // 购买快捷消耗品（购买归途卷轴时自动装备到第3槽）
    public buyConsumable(id: string): { ok: boolean; msg: string } {
        const cfg = getConsumableById(id);
        if (this.data.alchemyLevel < cfg.alchemyReqLv) {
            return { ok: false, msg: `需要炼金工坊 Lv.${cfg.alchemyReqLv}` };
        }
        if (this.data.gold < cfg.costGold) {
            return { ok: false, msg: `需要 ${cfg.costGold} 金币` };
        }
        this.data.gold -= cfg.costGold;
        this.data.consumables[id] = (this.data.consumables[id] || 0) + 1;
        if (id === 'item_escape' && this.data.equippedConsumables.indexOf(id) === -1) {
            this.data.equippedConsumables[2] = id;
            this.save();
            return { ok: true, msg: `合成【${cfg.name}】x1 并自动装备至3号槽！` };
        }
        this.save();
        return { ok: true, msg: `合成【${cfg.name}】x1 成功` };
    }

    // 切换局内携带的 3 格消耗品
    public equipConsumable(id: string): { ok: boolean; msg: string } {
        if (this.data.equippedConsumables.indexOf(id) !== -1) {
            return { ok: false, msg: '该道具已在局内快捷栏中' };
        }
        this.data.equippedConsumables = [this.data.equippedConsumables[1], this.data.equippedConsumables[2], id];
        this.save();
        return { ok: true, msg: `已将【${getConsumableById(id).name}】装备上阵！` };
    }

    // 升级背包 (5阶: 4x5 -> 5x5 -> 5x6 -> 6x6 -> 6x7)
    public upgradeBag(): { ok: boolean; msg: string } {
        if (this.data.bagLevel >= BAG_TIERS.length) return { ok: false, msg: '探险背包已达满级 6×7 (42格)' };
        const nextT = BAG_TIERS[this.data.bagLevel];
        if (this.data.gold < nextT.costGold) return { ok: false, msg: `需要 ${nextT.costGold.toLocaleString()} 金币` };
        this.data.gold -= nextT.costGold;
        this.data.bagLevel += 1;
        this.save();
        return { ok: true, msg: `背包升级至 Lv.${nextT.lv} (${nextT.cols}×${nextT.rows} · ${nextT.cols * nextT.rows}格)！` };
    }

    // 升级炼金工坊/鉴定室
    public upgradeFacility(type: 'alchemy' | 'appraisal'): { ok: boolean; msg: string } {
        const cur = type === 'alchemy' ? this.data.alchemyLevel : this.data.appraisalLevel;
        if (cur >= 5) return { ok: false, msg: '已达最高等级 Lv.5' };
        const cost = FACILITY_UPGRADE_COSTS[cur];
        if (this.data.gold < cost) return { ok: false, msg: `需要 ${cost.toLocaleString()} 金币` };
        this.data.gold -= cost;
        if (type === 'alchemy') this.data.alchemyLevel += 1;
        else this.data.appraisalLevel += 1;
        this.save();
        return { ok: true, msg: `升级成功！当前 Lv.${cur + 1}` };
    }

    // 破产保护：仅当金币低于 1,500 时可领取学院奖学金（防止无限刷金币）
    public claimScholarship(): { ok: boolean; msg: string } {
        if (this.data.gold >= 1500) {
            return { ok: false, msg: '仅当金币低于 1,500 时可领破产奖学金（第1章0门票免费摸金！）' };
        }
        this.data.gold += 2000;
        this.data.consumables['item_heal'] = (this.data.consumables['item_heal'] || 0) + 2;
        this.data.consumables['item_ward'] = (this.data.consumables['item_ward'] || 0) + 1;
        this.save();
        return { ok: true, msg: '已领取【学院破产奖学金】：2,000 金币 + 甘露x2 + 结界圣石x1' };
    }

    // 升级安全魔匣（支持金币或钻石提前扩容，也可通过首通第2/4/6/8章免费解锁！）
    public upgradeSafeBox(payType: 'gold' | 'diamond' = 'diamond'): { ok: boolean; msg: string } {
        const curLv = this.data.safeBoxLevel || 1;
        if (curLv >= SAFEBOX_TIERS.length) return { ok: false, msg: '安全魔匣已达满阶 4×4 (16格)！' };
        const nextT = SAFEBOX_TIERS[curLv];
        if (payType === 'gold') {
            if (this.data.gold < nextT.costGold) return { ok: false, msg: `金币不足（需 ${nextT.costGold.toLocaleString()} 金币）` };
            this.data.gold -= nextT.costGold;
        } else {
            if (this.data.diamond < nextT.costDia) return { ok: false, msg: `钻石不足（需 ${nextT.costDia} 钻石）` };
            this.data.diamond -= nextT.costDia;
        }
        this.data.safeBoxLevel = curLv + 1;
        this.data.safeBoxUnlocked2x2 = true;
        this.save();
        return { ok: true, msg: `【安全魔匣】扩容至 Lv.${nextT.lv} (${nextT.cols}×${nextT.rows} · ${nextT.cols * nextT.rows}格)！` };
    }

    public unlockSafeBox2x2(): { ok: boolean; msg: string } {
        return this.upgradeSafeBox('diamond');
    }
}
