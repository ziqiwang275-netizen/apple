import { Color, Component, Node, sys, view } from 'cc';
import {
    BAG_TIERS,
    BAG_UPGRADE_COSTS,
    BLOODLINES,
    CHAPTERS,
    CODEX_MILESTONES,
    CONSUMABLES,
    FACILITY_UPGRADE_COSTS,
    GODFORGE_TABLE,
    LOOT_ITEMS,
    RARITY_COLORS,
    SAFEBOX_TIERS,
    SMELT_BIG_RED_COUNT,
    SMELT_BIG_RED_GOLD,
    WEAPONS,
    getChapterById,
    getChapterExclusiveBigReds,
    getLootById,
    getWeaponById,
    getWeaponUpgradeCost,
} from '../config/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { SpriteLoader } from '../core/SpriteLoader';
import { EpicFusionCinematic } from './EpicFusionCinematic';
import { createButton, createLabel, createModalBackdrop, createUINode, drawBox, formatGold } from './UIHelper';

type AcademyTab = 'lobby' | 'forge' | 'warehouse' | 'alchemy';

export class AcademyUI extends Component {
    private _tab: AcademyTab = 'lobby';
    private _selectedWeaponId = 'sword_dragon';
    private _nightmareMode = false;
    private _backdrop!: Node;
    private _lobbyArt!: Node;
    private _root!: Node;
    private _modalRoot!: Node;
    private _onStartBattle!: (chapterId: number, isNightmare: boolean, isCoop: boolean) => void;
    private _onToast!: (msg: string) => void;

    public initAcademy(
        onStartBattle: (chapterId: number, isNightmare: boolean, isCoop: boolean) => void,
        onToast: (msg: string) => void,
    ): void {
        this._onStartBattle = onStartBattle;
        this._onToast = onToast;
        this._selectedWeaponId = SaveManager.inst.data.mainWeaponId;

        this._backdrop = createUINode('Bg', this.node, 720, 1280);
        drawBox(this._backdrop, '#0b0812', 255, undefined, 0, 0);
        this._lobbyArt = SpriteLoader.createSpriteNode('lobby_bg', this._backdrop, 720, 1280);
        this._root = createUINode('AcademyRoot', this.node, 720, 1280, 0, 0);
        this._modalRoot = createUINode('AcademyModals', this.node, 720, 1280, 0, 0);
        this.fitViewport();
        this.render();
    }

    protected onEnable(): void {
        view.on('design-resolution-changed', this.fitViewport, this);
    }

    protected onDisable(): void {
        view.off('design-resolution-changed', this.fitViewport, this);
    }

    private fitViewport(): void {
        // 学院底图为 9:16，按屏幕等比居中铺满。内容独立放在设备安全区内。
        const { width, height } = view.getVisibleSize();
        const cover = Math.max(width / 720, height / 1280);
        this._backdrop.setScale(cover, cover, 1);
        const safe = sys.getSafeAreaRect(false);
        const scale = Math.min(1, safe.width / 720, safe.height / 1280);
        this._root.setScale(scale, scale, 1);
        this._root.setPosition(safe.x + (safe.width - width) / 2, safe.y + (safe.height - height) / 2);
    }

    public render(): void {
        this._root.removeAllChildren();
        const save = SaveManager.inst.data;
        this._lobbyArt.active = this._tab === 'lobby';

        // 顶栏资产
        const topBar = createUINode('TopBar', this._root, 700, 86, 0, 588);
        drawBox(topBar, '#151024', 245, '#d4af37', 2, 14);
        const bl = BLOODLINES.find(b => b.id === save.selectedBloodlineId) || BLOODLINES[0];
        const activeTitle = SaveManager.inst.getActiveTitle();
        createLabel(
            activeTitle ? `${activeTitle.badge} ${activeTitle.title}` : `🧙 ${bl.name}`,
            topBar,
            20,
            activeTitle ? activeTitle.colorHex : bl.colorHex,
            220,
            36,
            -228,
            0,
            'left',
            true,
        );
        createLabel(`💰 ${formatGold(save.gold)}`, topBar, 24, '#fde047', 190, 36, -15, 0, 'center', true);
        createLabel(`💎 ${save.diamond}`, topBar, 24, '#38bdf8', 140, 36, 155, 0, 'center', true);
        createButton('奖学金', topBar, 104, 60, 285, 0, () => {
            const res = SaveManager.inst.claimScholarship();
            this._onToast(res.msg);
            this.render();
        }, '#064e3b', '#34d399', '#ecfdf5', 17);

        // 主体内容
        if (this._tab === 'lobby') this.renderLobby();
        else if (this._tab === 'forge') this.renderForge();
        else if (this._tab === 'warehouse') this.renderWarehouse();
        else if (this._tab === 'alchemy') this.renderAlchemy();

        // 底部 4 大主导航栏
        const navBar = createUINode('NavBar', this._root, 700, 96, 0, -582);
        drawBox(navBar, '#140f21', 250, '#4c1d95', 2, 16);
        const tabs: { key: AcademyTab; label: string }[] = [
            { key: 'lobby', label: '🏰 魔法学院' },
            { key: 'forge', label: '🔥 圣物熔炉' },
            { key: 'warehouse', label: '🎒 仓库鉴定' },
            { key: 'alchemy', label: '⚗️ 炼金设施' },
        ];
        tabs.forEach((t, i) => {
            const active = this._tab === t.key;
            createButton(
                t.label,
                navBar,
                162,
                68,
                -255 + i * 170,
                0,
                () => {
                    this._tab = t.key;
                    this.render();
                },
                active ? '#4c1d95' : '#1e1b2e',
                active ? '#fbbf24' : '#3f3f46',
                active ? '#fef08a' : '#a1a1aa',
                19,
            );
        });
    }

    // ==================== 1. 魔法学院大厅（《无限轮回》式暗黑手绘全屏舞台） ====================
    private renderLobby(): void {
        const save = SaveManager.inst.data;
        const ch = getChapterById(save.selectedChapterId);
        const mainW = getWeaponById(save.mainWeaponId);
        const gfTier = save.weaponGodForge[mainW.id] || 0;
        const isUnlocked = ch.id <= save.unlockedChapterMax;
        const isCleared = save.clearedChapters.indexOf(ch.id) !== -1;

        // 顶部透明标题与紧凑章节选择条
        const title = createLabel('《深渊秘境：暗黑史诗》', this._root, 34, '#fde047', 620, 56, 0, 504, 'center', true);
        title.enableOutline = true;
        title.outlineWidth = 3;
        title.outlineColor = new Color(17, 11, 26);
        const chPill = createUINode('ChapterPill', this._root, 526, 72, 0, 434);
        drawBox(chPill, '#120a1c', 225, ch.accentHex, 2.5, 28);
        createButton('◀', chPill, 72, 60, -214, 0, () => {
            save.selectedChapterId = ch.id > 1 ? ch.id - 1 : CHAPTERS.length;
            this._nightmareMode = false;
            SaveManager.inst.save();
            this.render();
        }, '#1e162e', ch.accentHex, '#fde047', 22);
        createLabel(
            `第 ${ch.id} 章 · ${ch.name}${isCleared ? ' ✅' : isUnlocked ? '' : ' 🔒'}`,
            chPill,
            24,
            ch.accentHex,
            350,
            40,
            0,
            0,
            'center',
            true,
        );
        createButton('▶', chPill, 72, 60, 214, 0, () => {
            save.selectedChapterId = ch.id < CHAPTERS.length ? ch.id + 1 : 1;
            this._nightmareMode = false;
            SaveManager.inst.save();
            this.render();
        }, '#1e162e', ch.accentHex, '#fde047', 22);

        const exclRedNames = getChapterExclusiveBigReds(ch.id).map(r => r.name).join(' / ');
        const chProg = SaveManager.inst.getChapterProgress(ch.id);
        const doneTrials = ((chProg.bestRunVal || 0) >= ch.conquestGoldGoal ? 1 : 0) + (chProg.bossKilled ? 1 : 0) + (chProg.redExtracted ? 1 : 0);
        const showTrials = isUnlocked && !isCleared;
        const info = createUINode('ChapterInfo', this._root, 650, showTrials ? 154 : 112, 0, showTrials ? 310 : 331);
        drawBox(info, '#100c1c', 218);
        const infoTop = showTrials ? 50 : 29;
        createLabel(`🔴 专属：${exclRedNames}   |   👹 ${ch.bossName}`, info, 22, '#ff99ad', 626, 34, 0, infoTop, 'center', true);
        if (showTrials) {
            createLabel(
                `单局带出 ${chProg.bestRunVal >= ch.conquestGoldGoal ? '✅' : (chProg.bestRunVal || 0).toLocaleString() + '/' + ch.conquestGoldGoal.toLocaleString()}   击败领主后撤离 ${chProg.bossKilled ? '✅' : '0/1'}   带出本章大红 ${chProg.redExtracted ? '✅' : '0/1'}`,
                info,
                21,
                '#fde68a',
                626,
                34,
                0,
                -51,
                'center',
                true,
            );
        }
        createButton(
            this._nightmareMode ? '🔥 噩梦难度 (红率×1.45)' : isCleared ? '🌑 普通难度 (点切噩梦)' : '🌑 普通难度 (首通开噩梦)',
            info,
            326,
            54,
            0,
            infoTop - 50,
            () => {
                if (!isCleared) {
                    this._onToast('普通难度完成三项试炼后解锁噩梦');
                    return;
                }
                this._nightmareMode = !this._nightmareMode;
                this.render();
            },
            this._nightmareMode ? '#7f1d1d' : '#1b1429',
            this._nightmareMode ? '#ff3b4e' : '#7c3aed',
            '#fef08a',
            20,
        );

        // 左侧垂直图标轨（展馆 / 血脉 / 魔匣）
        const totalRedCount = LOOT_ITEMS.filter(l => l.isBigRed).length;
        createButton(`🏆\n展馆${save.codexUnlocked.length}/${totalRedCount}`, this._root, 92, 92, -296, 175, () => this.openCodexModal(), '#160f24', '#fbbf24', '#fef08a', 17);
        createButton('🧬\n血脉', this._root, 92, 92, -296, 65, () => this.openBloodlineModal(), '#160f24', '#c084fc', '#f3e8ff', 17);
        const safeSz = SaveManager.inst.getSafeBoxSize();
        const safeLv = save.safeBoxLevel || 1;
        createButton(
            `🔒魔匣\n${safeSz.cols}×${safeSz.rows}\nLv.${safeLv}/5`,
            this._root,
            92,
            92,
            -296,
            -45,
            () => this.openSafeBoxModal(),
            safeLv >= 5 ? '#064e3b' : '#3b1566',
            '#fbbf24',
            '#fef08a',
            15,
        );

        // 右侧垂直图标轨（鉴定 / 神铸）
        createButton('🔍\n鉴定', this._root, 92, 92, 296, 175, () => {
            this._tab = 'warehouse';
            this.render();
        }, '#160f24', '#c084fc', '#f3e8ff', 17);
        createButton('🔥\n神铸', this._root, 92, 92, 296, 65, () => {
            this._tab = 'forge';
            this.render();
        }, '#3b0b1a', '#ff3b4e', '#fecdd3', 17);

        // 中央法阵石台手绘猎人 + 悬浮本命手绘魔器
        SpriteLoader.createSpriteNode('hero', this._root, 240, 344, -20, 36, undefined, 'contain');
        const wSizeMap: Record<string, [number, number]> = {
            sword_dragon: [102, 156],
            staff_arcane: [96, 168],
            bow_elf: [96, 148],
            whip_crimson: [94, 126],
            shield_holy: [92, 106],
            tome_necro: [78, 86],
            dagger_shadow: [70, 78],
            flask_thunder: [68, 76],
        };
        const [ww, wh] = wSizeMap[mainW.id] || [100, 130];
        SpriteLoader.createSpriteNode(mainW.id, this._root, ww, wh, 96, 46, undefined, 'contain');

        // 新手前 10 分钟引导卡片（仅在未完成且未跳过时显示）
        if (ch.id === 1 && (save.onboardingDismissed || (save.onboardingStep >= 6 && !save.reviewGuide))) {
            createButton('开启引导', this._root, 160, 56, 0, -192, () => {
                save.onboardingDismissed = false;
                save.reviewGuide = save.onboardingStep >= 4;
                SaveManager.inst.save();
                this.render();
            }, '#27272a', '#71717a', '#cbd5e1', 17);
        } else if (!save.onboardingDismissed && (ch.id === 1 || save.onboardingStep === 4 || save.onboardingStep === 5)) {
            const st = save.onboardingStep || 0;
            const obBox = createUINode('OnboardingBar', this._root, 640, 72, 0, -192);
            drawBox(obBox, '#211433', 245, st === 4 ? '#34d399' : '#fbbf24', 2, 12);
            if (st <= 3 || (st >= 6 && save.reviewGuide)) {
                createLabel(!save.tutorialHeartClaimed ? '寻找黄金圣匣，靠近自动开匣' : save.warehouse.red_tree_heart ? '树心已入库，携红试炼需成功撤离' : '搜集战利品，唤醒星门后撤离', obBox, 21, '#fde047', 484, 42, -58, 0, 'left', true);
                createButton('跳过', obBox, 104, 54, 252, 0, () => {
                    save.onboardingDismissed = true;
                    save.reviewGuide = false;
                    SaveManager.inst.save();
                    this.render();
                }, '#27272a', '#71717a', '#e2e8f0', 19);
            } else if (st === 4) {
                createLabel('🎓 强化武器或鉴定圣物，领 2,000 金', obBox, 20, '#6ee7b7', 470, 38, -68, 0, 'left', true);
                createButton('去强化', obBox, 108, 38, 246, 0, () => {
                    this._tab = 'forge';
                    this.render();
                }, '#065f46', '#34d399', '#ffffff', 16);
            } else {
                createLabel('🎓 新手引导完成，可领取奖励', obBox, 20, '#fde047', 470, 38, -68, 0, 'left', true);
                createButton('领💎50', obBox, 108, 38, 246, 0, () => {
                    const r = SaveManager.inst.advanceOnboarding(6);
                    if (r.rewardMsg) this._onToast(r.rewardMsg);
                    this.render();
                }, '#b45309', '#fde047', '#ffffff', 16);
            }
        }

        // 底部本命武器铭牌 + 巨型双出征 CTA
        createButton(
            gfTier > 0 ? `🔴 ${mainW.mythicName} · 神铸${gfTier}阶 (永不掉落)` : `本命：${mainW.name} Lv.${save.weaponLevels[mainW.id] || 1} · 点去神铸`,
            this._root,
            450,
            54,
            0,
            -266,
            () => {
                this._tab = 'forge';
                this.render();
            },
            gfTier > 0 ? '#4c0519' : '#140c21',
            gfTier > 0 ? '#ff3b4e' : '#d4af37',
            gfTier > 0 ? '#ff8095' : '#fde047',
            20,
        );

        createButton(
            isUnlocked ? (isCleared ? '⚔️ 开始探索 (已通关)' : `⚔️ 开始探索 (试炼 ${doneTrials}/3)`) : `🔒 完成第 ${ch.id - 1} 章三项试炼解锁`,
            this._root,
            375,
            96,
            -138,
            -352,
            () => this.tryEnterChapter(ch.id, false),
            isUnlocked ? '#b45309' : '#27272a',
            isUnlocked ? '#fde047' : '#52525b',
            '#ffffff',
            26,
        );

        createButton(
            '👥 双人开黑\n大红爆率+15%',
            this._root,
            245,
            96,
            195,
            -352,
            () => {
                if (!isUnlocked) {
                    this._onToast(`请先通关第 ${ch.id - 1} 章解锁该秘境`);
                    return;
                }
                this.openCoopInviteModal(ch.id);
            },
            isUnlocked ? '#6d28d9' : '#2e273d',
            isUnlocked ? '#e9d5ff' : '#64748b',
            isUnlocked ? '#ffffff' : '#cbd5e1',
            20,
        );

        const ticket = this._nightmareMode ? ch.ticketCost * 2 : ch.ticketCost;
        const goalTip = !isUnlocked ? `通关第 ${ch.id - 1} 章后解锁`
            : isCleared ? (ch.id < save.unlockedChapterMax ? '已通关 · 下一章已解锁' : '本章已通关')
            : '三项试炼可分局完成，成功撤离才计入';
        const entryTip = showTrials ? (ch.id < CHAPTERS.length ? '完成三项解锁下一章' : '完成三项通关') : '神铸永不掉落';
        const entryInfo = createUINode('EntryInfo', this._root, 650, 86, 0, -460);
        drawBox(entryInfo, '#100c1c', 218);
        createLabel(goalTip, entryInfo, 22, '#f4f4f5', 620, 34, 0, 17, 'center', true);
        createLabel(`门票：${ticket === 0 ? '免费' : formatGold(ticket) + '金'}    |    ${entryTip}`, entryInfo, 21, '#dbe2f1', 620, 32, 0, -17);
    }

    private tryEnterChapter(chapterId: number, isCoop: boolean): void {
        const save = SaveManager.inst.data;
        if (chapterId > save.unlockedChapterMax) {
            this._onToast(`需先通关第 ${chapterId - 1} 章才能解锁此秘境！`);
            return;
        }
        const ch = getChapterById(chapterId);
        const ticket = this._nightmareMode ? ch.ticketCost * 2 : ch.ticketCost;
        if (save.gold < ticket) {
            this._onToast(`金币不足（门票需 ${formatGold(ticket)} 金币，可先去第1章免费摸金或领奖学金！）`);
            return;
        }
        save.gold -= ticket;
        SaveManager.inst.save();
        this._onStartBattle(chapterId, this._nightmareMode, isCoop);
    }

    // ==================== 2. 圣物熔炉（大红永久神铸 + 武库编组） ====================
    private renderForge(): void {
        const save = SaveManager.inst.data;
        const w = getWeaponById(this._selectedWeaponId);
        const unlocked = save.unlockedWeapons.indexOf(w.id) !== -1;
        const lv = save.weaponLevels[w.id] || 1;
        const gfTier = save.weaponGodForge[w.id] || 0;
        const redCfg = getLootById(w.bigRedId);
        const ownRed = save.warehouse[w.bigRedId] || 0;
        const uniCore = save.warehouse['red_genesis_core'] || 0;
        const smeltTotal = SaveManager.inst.getSmeltableBigRedCount();
        createLabel(`🔥 圣物熔炉 · 大红永久神铸（万能魔核:${uniCore}）`, this._root, 21, '#ff6b81', 470, 36, -90, 505, 'left', true);
        createButton(`⚗️ 三合一熔炼(${smeltTotal}/3)`, this._root, 180, 42, 240, 505, () => this.openSmeltModal(), smeltTotal >= 3 ? '#7f1d1d' : '#27272a', smeltTotal >= 3 ? '#fde047' : '#52525b', smeltTotal >= 3 ? '#fef08a' : '#a1a1aa', 16);

        // 顶部 8 把武器选择网格 (2行4列)
        WEAPONS.forEach((item, idx) => {
            const col = idx % 4;
            const row = Math.floor(idx / 4);
            const x = -243 + col * 162;
            const y = 430 - row * 72;
            const isSel = item.id === this._selectedWeaponId;
            const isUnl = save.unlockedWeapons.indexOf(item.id) !== -1;
            const tier = save.weaponGodForge[item.id] || 0;
            const label = `${tier > 0 ? '🔴' : ''}${item.name.slice(0, 4)}${!isUnl ? '🔒' : ''}`;
            createButton(
                label,
                this._root,
                152,
                58,
                x,
                y,
                () => {
                    this._selectedWeaponId = item.id;
                    this.render();
                },
                isSel ? '#4c1d95' : '#181426',
                isSel ? '#fde047' : tier > 0 ? '#ff3b4e' : '#3f3f46',
                isUnl ? '#ffffff' : '#71717a',
                18,
            );
        });

        // 武器神铸详情主面板（含暗黑手绘武器与专属大红原画）
        const detail = createUINode('ForgeDetail', this._root, 650, 620, 0, -50);
        drawBox(detail, '#161124', 248, gfTier > 0 ? '#ff3b4e' : w.colorHex, 3, 20);
        SpriteLoader.createSpriteNode(w.id, detail, 118, 118, -230, 210, undefined, 'contain');

        createLabel(
            gfTier > 0 ? `🔴 ${w.mythicName}  [神铸 ${gfTier}/5阶]` : `${w.name}  [Lv.${lv}]`,
            detail,
            28,
            gfTier > 0 ? '#ff6b81' : w.colorHex,
            450,
            42,
            65,
            258,
            'left',
            true,
        );
        createLabel(`题材：${w.theme}  |  永久战力：${(SaveManager.inst.getWeaponPowerMult(w.id) * 100).toFixed(0)}%`, detail, 19, '#fde047', 450, 30, 65, 215, 'left');
        createLabel(`常规超武【${w.superName}】：${w.superDesc}`, detail, 18, '#d4d4d8', 450, 48, 65, 165, 'left');

        // 大红神铸预览框（带手绘大红原画）
        const gfBox = createUINode('GFBox', detail, 600, 225, 0, 10);
        drawBox(gfBox, '#2a0b15', 240, '#ff3b4e', 2.5, 14);
        SpriteLoader.createSpriteNode(redCfg.id, gfBox, 86, 86, -242, 42);
        createLabel(`⚒️ 神铸大红：【${redCfg.name}】 (仓库:${ownRed} | 魔核:${uniCore})`, gfBox, 19, '#fde047', 475, 34, 48, 76, 'left', true);
        createLabel(`红色神话技能【${w.mythicSkillName}】：\n${w.mythicSkillDesc}`, gfBox, 18, '#fecdd3', 475, 68, 48, 18, 'left');

        if (gfTier < GODFORGE_TABLE.length) {
            const nextCfg = GODFORGE_TABLE[gfTier];
            createLabel(
                `下阶神铸(${gfTier + 1}阶)需求：大红 x${nextCfg.bigRedCost} + ${formatGold(nextCfg.goldCost)} 金币\n效果：永久攻击 +${nextCfg.atkBonusPct}% | ${nextCfg.perkDesc}`,
                gfBox,
                18,
                '#34d399',
                570,
                64,
                0,
                -60,
                'left',
            );
        } else {
            createLabel('✨ 该魔器已达成最高 5 阶神铸！终极暗黑神装！', gfBox, 20, '#fde047', 570, 40, 0, -60, 'center', true);
        }

        // 操作按钮区
        if (!unlocked) {
            createButton(`🔓 解锁武器 (${formatGold(w.unlockCostGold)} 金币)`, detail, 460, 68, 0, -210, () => {
                if (save.gold < w.unlockCostGold) {
                    this._onToast('金币不足！');
                    return;
                }
                save.gold -= w.unlockCostGold;
                save.unlockedWeapons.push(w.id);
                SaveManager.inst.save();
                this._onToast(`已永久解锁魔器【${w.name}】！`);
                this.render();
            }, '#b45309', '#fde047', '#ffffff', 24);
        } else {
            const isMain = save.mainWeaponId === w.id;
            const inSub = save.subWeaponPool.indexOf(w.id) !== -1;

            createButton(
                isMain ? '⭐ 已设本命主武' : '设为本命主武',
                detail,
                285,
                58,
                -152,
                -150,
                () => {
                    save.mainWeaponId = w.id;
                    SaveManager.inst.save();
                    this._onToast(`已将【${w.name}】设为开局本命主武器！`);
                    this.render();
                },
                isMain ? '#065f46' : '#1e293b',
                isMain ? '#34d399' : '#60a5fa',
                '#ffffff',
                20,
            );

            const upCost = lv < 20 ? getWeaponUpgradeCost(lv) : 0;
            const isNextMile = [5, 10, 15, 20].indexOf(lv + 1) !== -1;
            createButton(
                lv >= 20 ? '✨ 已满级 Lv.20' : `⬆ ${isNextMile ? '突破' : '强化'} Lv.${lv + 1} (${formatGold(upCost)})`,
                detail,
                285,
                58,
                152,
                -150,
                () => {
                    const r = SaveManager.inst.upgradeWeaponLevel(w.id);
                    this._onToast(r.msg);
                    this.render();
                },
                lv >= 20 ? '#27272a' : isNextMile ? '#7c2d12' : '#1e3a8a',
                lv >= 20 ? '#52525b' : isNextMile ? '#fbbf24' : '#60a5fa',
                lv >= 20 ? '#a1a1aa' : '#e0f2fe',
                19,
            );

            createButton(
                '🔥 大红立即神铸！',
                detail,
                340,
                68,
                -122,
                -232,
                () => {
                    const prevTier = save.weaponGodForge[w.id] || 0;
                    const r = SaveManager.inst.godForgeWeapon(w.id);
                    if (r.ok) {
                        const newTier = save.weaponGodForge[w.id] || prevTier + 1;
                        const tierCfg = GODFORGE_TABLE[Math.min(GODFORGE_TABLE.length - 1, newTier - 1)];
                        EpicFusionCinematic.play(this._modalRoot, {
                            redCfg,
                            weaponCfg: w,
                            modeTitle: `⚒️ 圣物熔炉 · 永久神铸 ${newTier} 阶达成！`,
                            subTitle: `永久攻击 +${tierCfg.atkBonusPct}% · 账号永久保留永不掉落`,
                            accentHex: '#e8b84b',
                            onDone: () => {
                                this._onToast(r.msg);
                                this.render();
                            },
                        });
                    } else {
                        this._onToast(r.msg);
                        this.render();
                    }
                },
                '#9f1239',
                '#fde047',
                '#ffffff',
                23,
            );

            createButton(
                gfTier > 0 ? '🔓 剥离(50💎)' : inSub ? '✅ 在副武卡池' : '+ 加入副武卡池',
                detail,
                225,
                68,
                182,
                -232,
                () => {
                    if (gfTier > 0) {
                        const r = SaveManager.inst.stripGodForge(w.id);
                        this._onToast(r.msg);
                    } else {
                        if (inSub) {
                            save.subWeaponPool = save.subWeaponPool.filter(x => x !== w.id);
                        } else if (save.subWeaponPool.length < 5) {
                            save.subWeaponPool.push(w.id);
                        } else {
                            this._onToast('副武器卡池最多选 5 把，请先取消其他副武器');
                        }
                        SaveManager.inst.save();
                    }
                    this.render();
                },
                '#27272a',
                '#a1a1aa',
                '#f4f4f5',
                19,
            );
        }
    }

    // ==================== 3. 仓库与圣物鉴定室 ====================
    private renderWarehouse(): void {
        const save = SaveManager.inst.data;

        // 圣物鉴定室卡片（严格按来源章节独立鉴定，绝不跨章开红！）
        const totalUnid = SaveManager.inst.getUnidTotal();
        const chChests = CHAPTERS
            .map(c => ({ ch: c, cnt: (save.unidByChapter && save.unidByChapter[c.id]) || 0 }))
            .filter(x => x.cnt > 0 && x.ch.id <= save.unlockedChapterMax);
        const activeEntry = chChests.find(x => x.ch.id === save.selectedChapterId) || chChests[0] || null;
        const appRatePct = (4 + (save.appraisalLevel - 1) * 1.5).toFixed(1);
        const appBox = createUINode('AppraisalBox', this._root, 650, 178, 0, 430);
        drawBox(appBox, '#1c1230', 248, '#c084fc', 3, 18);
        if (activeEntry) {
            const exclNames = getChapterExclusiveBigReds(activeEntry.ch.id).map(r => r.name).join(' / ');
            createLabel(`🔍 圣物鉴定室 Lv.${save.appraisalLevel}（严格第${activeEntry.ch.id}章匣 · 红率 ${appRatePct}%）`, appBox, 19, '#e9d5ff', 620, 30, 0, 58, 'center', true);
            createLabel(`第${activeEntry.ch.id}章圣物匣：${activeEntry.cnt} 个（仅产：${exclNames}）`, appBox, 18, '#fde047', 620, 28, 0, 18, 'center', true);
            if (activeEntry.cnt > 1) {
                createButton(
                    '✨ 鉴定 1 个',
                    appBox,
                    250,
                    54,
                    -138,
                    -40,
                    () => {
                        const r = SaveManager.inst.appraiseOneChest(activeEntry.ch.id);
                        this._onToast(r.msg);
                        this.render();
                    },
                    '#6b21a8',
                    '#fde047',
                    '#ffffff',
                    19,
                );
                createButton(
                    `⚡ 全部鉴定 (${activeEntry.cnt}个)`,
                    appBox,
                    290,
                    54,
                    142,
                    -40,
                    () => {
                        const r = SaveManager.inst.appraiseAllChests(activeEntry.ch.id);
                        this._onToast(r.msg);
                        this.render();
                    },
                    '#b45309',
                    '#fde047',
                    '#ffffff',
                    19,
                );
            } else {
                createButton(
                    `✨ 鉴定 1 个第${activeEntry.ch.id}章圣物匣！`,
                    appBox,
                    420,
                    54,
                    0,
                    -40,
                    () => {
                        const r = SaveManager.inst.appraiseOneChest(activeEntry.ch.id);
                        this._onToast(r.msg);
                        this.render();
                    },
                    '#6b21a8',
                    '#fde047',
                    '#ffffff',
                    20,
                );
            }
        } else {
            createLabel(`🔍 圣物鉴定室 Lv.${save.appraisalLevel}（严格绑定来源章节 · 红率 ${appRatePct}%）`, appBox, 19, '#e9d5ff', 620, 30, 0, 58, 'center', true);
            createLabel(`待鉴定圣物匣总计：${totalUnid} 个（每关圣匣仅产本关专属大红）`, appBox, 18, '#fde047', 620, 28, 0, 18, 'center', true);
            createButton(
                '前往各章节秘境开启圣匣获取',
                appBox,
                400,
                54,
                0,
                -40,
                () => this._onToast('请进秘境获取该章圣物匣，每关圣匣严格锁定本关专属大红！'),
                '#27272a',
                '#52525b',
                '#cbd5e1',
                19,
            );
        }

        // 重复大红【三合一熔炼炉】卡片 -> 创世原初魔核（万能神铸）
        const smeltAvail = SaveManager.inst.getSmeltableBigRedCount();
        const coreCnt = save.warehouse['red_genesis_core'] || 0;
        const smeltBox = createUINode('SmeltBox', this._root, 650, 118, 0, 272);
        drawBox(smeltBox, '#2c0b18', 248, '#ff3b4e', 2.5, 16);
        SpriteLoader.createSpriteNode('red_genesis_core', smeltBox, 72, 72, -268, 0);
        createLabel(`🔥 大红三合一熔炼 · 万能神铸核 (现存:${coreCnt})`, smeltBox, 19, '#ff8095', 360, 30, -35, 28, 'left', true);
        createLabel(`任意 ${SMELT_BIG_RED_COUNT} 件非魔核大红 + ${formatGold(SMELT_BIG_RED_GOLD)}金 → 创世原初魔核 ×1\n可熔炼大红：${smeltAvail} / ${SMELT_BIG_RED_COUNT}（优先消耗重复藏品）`, smeltBox, 15, '#fecdd3', 380, 46, -25, -18, 'left');
        createButton(
            smeltAvail >= SMELT_BIG_RED_COUNT ? '⚗️ 熔炼魔核' : `缺 ${SMELT_BIG_RED_COUNT - smeltAvail} 大红`,
            smeltBox,
            148,
            64,
            234,
            0,
            () => this.openSmeltModal(),
            smeltAvail >= SMELT_BIG_RED_COUNT ? '#9f1239' : '#27272a',
            smeltAvail >= SMELT_BIG_RED_COUNT ? '#fde047' : '#52525b',
            '#ffffff',
            18,
        );

        // 大红仓库列表
        createLabel('🔴 我的顶级大红收藏（可去圣物熔炉神铸，也可黑市变现）', this._root, 20, '#ff6b81', 640, 30, 0, 188, 'left', true);

        const reds = LOOT_ITEMS.filter(l => l.isBigRed && (save.warehouse[l.id] || 0) > 0);
        if (reds.length === 0) {
            const empty = createUINode('Empty', this._root, 650, 190, 0, 50);
            drawBox(empty, '#14111f', 220, '#3f3f46', 2, 14);
            createLabel('仓库里还没有带出的大红\n快去暗黑秘境摸大红，或者鉴定未鉴定圣物匣吧！', empty, 22, '#94a3b8', 580, 100, 0, 0, 'center');
        } else {
            reds.slice(0, 5).forEach((item, i) => {
                const y = 122 - i * 96;
                const row = createUINode('RedRow_' + i, this._root, 650, 86, 0, y);
                drawBox(row, '#290c16', 240, '#ff3b4e', 2, 12);
                const cnt = save.warehouse[item.id] || 0;
                SpriteLoader.createSpriteNode(item.id, row, 64, 64, -276, 0);
                createLabel(`${item.name}  x${cnt}`, row, 22, '#ff8095', 260, 34, -102, 18, 'left', true);
                createLabel(`黑市估值：💰 ${formatGold(item.value)}`, row, 18, '#fde047', 260, 28, -102, -18, 'left');

                createButton('🔥 去神铸', row, 130, 54, 105, 0, () => {
                    if (item.fuseWeaponId && item.fuseWeaponId !== 'ALL') {
                        this._selectedWeaponId = item.fuseWeaponId;
                    }
                    this._tab = 'forge';
                    this.render();
                }, '#9f1239', '#fde047', '#ffffff', 18);

                createButton('💰 卖黑市', row, 130, 54, 245, 0, () => {
                    const r = SaveManager.inst.sellWarehouseItem(item.id);
                    this._onToast(r.msg);
                    this.render();
                }, '#334155', '#fbbf24', '#fef08a', 18);
            });
        }
    }

    // ==================== 4. 炼金工坊与学院设施升级 ====================
    private renderAlchemy(): void {
        const save = SaveManager.inst.data;
        createLabel('⚗️ 魔法学院 · 炼金补给与设施升级', this._root, 24, '#38bdf8', 640, 36, 0, 505, 'center', true);

        // 4 个快捷道具购买与切换携带上阵
        CONSUMABLES.forEach((c, i) => {
            const y = 425 - i * 94;
            const eq = save.equippedConsumables.indexOf(c.id) !== -1;
            const row = createUINode('Cons_' + i, this._root, 650, 82, 0, y);
            drawBox(row, '#161426', 240, eq ? '#34d399' : '#475569', 2, 12);
            const cnt = save.consumables[c.id] || 0;
            createLabel(`[${c.icon}] ${c.name} (库存 x${cnt})`, row, 21, '#fef08a', 330, 32, -140, 16, 'left', true);
            createLabel(c.desc, row, 16, '#cbd5e1', 350, 28, -130, -18, 'left');
            createButton(eq ? '✅携带' : '装备', row, 92, 50, 108, 0, () => {
                const r = SaveManager.inst.equipConsumable(c.id);
                this._onToast(r.msg);
                this.render();
            }, eq ? '#065f46' : '#1e293b', eq ? '#34d399' : '#64748b', '#ecfdf5', 16);
            createButton(`合成 ${formatGold(c.costGold)}`, row, 146, 50, 236, 0, () => {
                const r = SaveManager.inst.buyConsumable(c.id);
                this._onToast(r.msg);
                this.render();
            }, '#0f766e', '#fde047', '#ecfdf5', 17);
        });

        // 4 大学院基础设施升级（含 5 阶安全魔匣与 5 阶探险背包）
        const bagSz = SaveManager.inst.getBagSize();
        const safeSz = SaveManager.inst.getSafeBoxSize();
        const nextBag = save.bagLevel < BAG_TIERS.length ? BAG_TIERS[save.bagLevel] : null;
        const nextSafe = (save.safeBoxLevel || 1) < SAFEBOX_TIERS.length ? SAFEBOX_TIERS[save.safeBoxLevel || 1] : null;
        const alchCost = save.alchemyLevel < 5 ? FACILITY_UPGRADE_COSTS[save.alchemyLevel] : 0;
        const appCost = save.appraisalLevel < 5 ? FACILITY_UPGRADE_COSTS[save.appraisalLevel] : 0;

        const facs = [
            {
                title: `🔒 安全魔匣 Lv.${save.safeBoxLevel || 1}/5 (${safeSz.cols}×${safeSz.rows}=${safeSz.cols * safeSz.rows}格)`,
                desc: nextSafe ? `下阶 ${nextSafe.cols}×${nextSafe.rows}：首通第${nextSafe.clearChapter}章免费 或 升级` : '已满阶 16 格古神保险魔匣！',
                btn: nextSafe ? '扩容详情' : '已满级',
                cb: () => { this.openSafeBoxModal(); return { ok: true, msg: '' }; },
            },
            {
                title: `🎒 探险背包 Lv.${save.bagLevel}/5 (${bagSz.cols}×${bagSz.rows}=${bagSz.cols * bagSz.rows}格)`,
                desc: nextBag ? `下阶升级至 ${nextBag.cols}×${nextBag.rows} (${nextBag.cols * nextBag.rows}格)` : '已满级 42 格深渊行囊！',
                btn: nextBag ? `升级 ${formatGold(nextBag.costGold)}金` : '已满级',
                cb: () => SaveManager.inst.upgradeBag(),
            },
            {
                title: `⚗️ 炼金工坊 Lv.${save.alchemyLevel}/5`,
                desc: save.alchemyLevel >= 5
                    ? '已满级：解锁全部暗黑魔药与【归途卷轴】终极合成'
                    : save.alchemyLevel >= 2
                    ? '已解锁【归途卷轴】· 继续升级强化学院秘术'
                    : 'Lv.2 解锁终极底牌【归途卷轴】合成',
                btn: alchCost > 0 ? `升级 ${formatGold(alchCost)}金` : '已满级',
                cb: () => SaveManager.inst.upgradeFacility('alchemy'),
            },
            {
                title: `🔍 圣物鉴定室 Lv.${save.appraisalLevel}/5`,
                desc: `大红率 ${(4 + (save.appraisalLevel - 1) * 1.5).toFixed(1)}% · 古董鉴定估值 +${(save.appraisalLevel - 1) * 8}%`,
                btn: appCost > 0 ? `升级 ${formatGold(appCost)}金` : '已满级',
                cb: () => SaveManager.inst.upgradeFacility('appraisal'),
            },
        ];

        facs.forEach((f, i) => {
            const y = 32 - i * 96;
            const row = createUINode('Fac_' + i, this._root, 650, 84, 0, y);
            drawBox(row, '#1c152e', 245, i === 0 ? '#34d399' : '#d4af37', 2, 14);
            createLabel(f.title, row, 21, i === 0 ? '#6ee7b7' : '#fde047', 420, 32, -95, 18, 'left', true);
            createLabel(f.desc, row, 16, '#d4d4d8', 420, 26, -95, -16, 'left');
            createButton(f.btn, row, 165, 52, 225, 0, () => {
                const r = f.cb();
                if (r.msg) {
                    this._onToast(r.msg);
                    this.render();
                }
            }, i === 0 ? '#065f46' : '#b45309', '#fde047', '#ffffff', 17);
        });
    }

    private openSafeBoxModal(): void {
        const save = SaveManager.inst.data;
        const curLv = save.safeBoxLevel || 1;
        const curT = SAFEBOX_TIERS[curLv - 1];
        const nextT = curLv < SAFEBOX_TIERS.length ? SAFEBOX_TIERS[curLv] : null;
        const modal = createModalBackdrop(this._modalRoot, 'SafeBoxModal');
        const panel = createUINode('Panel', modal, 620, 680, 0, 0);
        drawBox(panel, '#151024', 252, '#34d399', 3, 20);
        createLabel(`🔒 安全魔匣 · 保险格扩容 (Lv.${curLv}/5)`, panel, 28, '#6ee7b7', 560, 42, 0, 290, 'center', true);
        createLabel(`当前容量：${curT.cols}×${curT.rows} (${curT.cols * curT.rows}格 · 阵亡永不掉落)`, panel, 21, '#fde047', 560, 34, 0, 244, 'center', true);

        SAFEBOX_TIERS.forEach((t, idx) => {
            const done = curLv >= t.lv;
            const y = 176 - idx * 54;
            const row = createUINode('ST_' + idx, panel, 550, 46, 0, y);
            drawBox(row, done ? '#0f291e' : '#1d162c', 235, done ? '#34d399' : '#475569', 1.5, 10);
            createLabel(`${done ? '✅' : '🔒'} Lv.${t.lv}  ${t.cols}×${t.rows} (${t.cols * t.rows}格)`, row, 19, done ? '#6ee7b7' : '#e4e4e7', 260, 32, -130, 0, 'left', true);
            createLabel(t.clearChapter === 0 ? '初始免费' : `首通第${t.clearChapter}章免费 / 升级`, row, 17, done ? '#fde047' : '#a1a1aa', 260, 32, 130, 0, 'right');
        });

        if (nextT) {
            createLabel(`下阶 ${nextT.cols}×${nextT.rows}：${nextT.desc}\n首通第 ${nextT.clearChapter} 章自动免费解锁，或立刻花费资源提前升级：`, panel, 18, '#e9d5ff', 560, 56, 0, -124, 'center');
            createButton(`💰 ${formatGold(nextT.costGold)}金 升级`, panel, 260, 62, -142, -206, () => {
                const r = SaveManager.inst.upgradeSafeBox('gold');
                this._onToast(r.msg);
                modal.destroy();
                this.render();
            }, '#b45309', '#fde047', '#ffffff', 20);
            createButton(`💎 ${nextT.costDia}钻 直升`, panel, 260, 62, 142, -206, () => {
                const r = SaveManager.inst.upgradeSafeBox('diamond');
                this._onToast(r.msg);
                modal.destroy();
                this.render();
            }, '#6b21a8', '#c084fc', '#ffffff', 20);
        } else {
            createLabel('✨ 已达满阶 4×4 (16格) 古神保险魔匣！', panel, 22, '#6ee7b7', 560, 42, 0, -180, 'center', true);
        }

        createButton('关闭', panel, 220, 54, 0, -292, () => modal.destroy(), '#27272a', '#94a3b8', '#ffffff', 20);
    }

    private openSmeltModal(): void {
        const save = SaveManager.inst.data;
        const eligibles = LOOT_ITEMS.filter(l => l.isBigRed && l.id !== 'red_genesis_core' && (save.warehouse[l.id] || 0) > 0);
        const totalAvail = SaveManager.inst.getSmeltableBigRedCount();
        const modal = createModalBackdrop(this._modalRoot, 'SmeltModal');
        const panel = createUINode('SmeltPanel', modal, 620, 690, 0, 0);
        drawBox(panel, '#190b17', 252, '#ff3b4e', 3, 20);

        createLabel('🔥 暗黑圣物熔炼炉 · 三合一凝炼', panel, 28, '#fde047', 560, 42, 0, 296, 'center', true);
        SpriteLoader.createSpriteNode('red_genesis_core', panel, 92, 92, 0, 212);
        createLabel(
            `消耗任意 ${SMELT_BIG_RED_COUNT} 件非魔核大红 + ${formatGold(SMELT_BIG_RED_GOLD)} 金币\n凝炼 1 颗【创世原初魔核】（可万能神铸任意魔器 1–5 阶！）`,
            panel,
            18,
            '#fecdd3',
            560,
            52,
            0,
            132,
            'center',
        );
        createLabel('注：熔炼产出仅用于神铸，荣誉展馆【创世原初魔核】仍需第8章亲手带出点亮', panel, 14, '#a69b8d', 560, 26, 0, 88, 'center');

        if (eligibles.length === 0) {
            createLabel('仓库暂无可熔炼的大红圣物，快去秘境摸红吧！', panel, 20, '#94a3b8', 540, 60, 0, -20, 'center');
        } else {
            eligibles.slice(0, 4).forEach((item, idx) => {
                const y = 32 - idx * 54;
                const row = createUINode('SmRow_' + idx, panel, 540, 46, 0, y);
                drawBox(row, '#28101c', 235, '#9f1239', 1.5, 10);
                const cnt = save.warehouse[item.id] || 0;
                createLabel(`${item.name} (库存 x${cnt})`, row, 18, '#ff8095', 320, 30, -90, 0, 'left', true);
                createLabel(cnt > 1 ? `溢出 +${cnt - 1} (优先熔炼)` : '唯一藏品', row, 15, cnt > 1 ? '#6ee7b7' : '#a1a1aa', 180, 26, 165, 0, 'right');
            });
        }

        const canSmelt = totalAvail >= SMELT_BIG_RED_COUNT && save.gold >= SMELT_BIG_RED_GOLD;
        createButton(
            canSmelt
                ? `🔥 智能三合一熔炼 (${formatGold(SMELT_BIG_RED_GOLD)}金)`
                : totalAvail < SMELT_BIG_RED_COUNT
                    ? `可熔炼大红不足 (${totalAvail}/${SMELT_BIG_RED_COUNT})`
                    : `金币不足 (${formatGold(SMELT_BIG_RED_GOLD)}金)`,
            panel,
            460,
            66,
            0,
            -218,
            () => {
                const r = SaveManager.inst.smeltBigRedsToCore();
                if (!r.ok) {
                    this._onToast(r.msg);
                    return;
                }
                modal.destroy();
                const coreCfg = getLootById('red_genesis_core');
                const mainW = getWeaponById(save.mainWeaponId);
                EpicFusionCinematic.play(this._modalRoot, {
                    redCfg: coreCfg,
                    weaponCfg: mainW,
                    modeTitle: '🔥 三圣归元 · 创世原初魔核凝炼成功！',
                    subTitle: `消耗：${(r.consumedNames || []).join(' + ')}`,
                    accentHex: '#e879f9',
                    onDone: () => {
                        this._onToast(r.msg);
                        this.render();
                    },
                });
            },
            canSmelt ? '#9f1239' : '#27272a',
            canSmelt ? '#fde047' : '#52525b',
            canSmelt ? '#ffffff' : '#94a3b8',
            21,
        );
        createButton('关闭', panel, 220, 52, 0, -294, () => modal.destroy(), '#27272a', '#94a3b8', '#ffffff', 19);
    }

    // ==================== 弹窗：双人开黑 / 荣誉展馆 / 血脉切换 ====================
    private openCoopInviteModal(chapterId: number): void {
        const modal = createModalBackdrop(this._modalRoot, 'CoopModal');
        const panel = createUINode('CoopPanel', modal, 610, 520, 0, 0);
        drawBox(panel, '#19102b', 252, '#c084fc', 3, 20);
        createLabel('👥 双人好友合作开黑（裂变特权）', panel, 28, '#e9d5ff', 560, 44, 0, 200, 'center', true);
        createLabel(
            `• 仅限单人或双人合作（无多人混战与外挂）\n• 双人组队大红爆率额外 +15%，撤离读条快 30%\n• 倒地 20 秒内队友可救援，危急时支持【托孤带红】\n\n（MVP 本地版可点击下方体验双人爆率增益模式，\n接入微信/抖音小游戏 SDK 后一键转发拉好友进房）`,
            panel,
            20,
            '#e4e4e7',
            540,
            230,
            0,
            40,
            'left',
        );
        createButton('🚀 开启双人增益试玩！', panel, 320, 66, -110, -175, () => {
            modal.destroy();
            this.tryEnterChapter(chapterId, true);
        }, '#6b21a8', '#fde047', '#ffffff', 22);
        createButton('关闭', panel, 150, 66, 175, -175, () => modal.destroy(), '#27272a', '#71717a', '#e4e4e7', 22);
    }

    private openCodexModal(): void {
        const save = SaveManager.inst.data;
        const modal = createModalBackdrop(this._modalRoot, 'CodexModal');
        const panel = createUINode('CodexPanel', modal, 660, 1020, 0, 0);
        drawBox(panel, '#140f21', 252, '#fbbf24', 3, 20);
        const allReds = LOOT_ITEMS.filter(l => l.isBigRed);
        const msBonuses = SaveManager.inst.getCodexBonuses();
        const curTitle = SaveManager.inst.getActiveTitle();
        createLabel(`🏆 魔法学院·荣誉展馆 (${save.codexUnlocked.length}/${allReds.length})`, panel, 26, '#fde047', 600, 40, 0, 462, 'center', true);
        createLabel(
            `基础攻+${save.codexUnlocked.length * 3}% ｜ 里程碑：生命+${Math.round(msBonuses.hpPct * 100)}% 攻+${Math.round(msBonuses.atkPct * 100)}% 红率+${Math.round(msBonuses.redRatePct * 100)}% 撤速+${Math.round(msBonuses.extractSpdPct * 100)}%`,
            panel,
            15,
            '#34d399',
            620,
            26,
            0,
            426,
            'center',
        );

        // 图鉴里程碑与专属称号栏
        createLabel('🎖️ 收集里程碑 · 永久加成 & 专属称号', panel, 18, '#fbbf24', 600, 26, 0, 388, 'left', true);
        CODEX_MILESTONES.forEach((m, idx) => {
            const reached = save.codexUnlocked.length >= m.count;
            const equipped = curTitle && curTitle.id === m.id;
            const y = 342 - idx * 54;
            const row = createUINode('MS_' + idx, panel, 600, 46, 0, y);
            drawBox(row, reached ? '#261438' : '#18181b', 235, equipped ? '#fde047' : reached ? m.colorHex : '#3f3f46', equipped ? 2.5 : 1.5, 10);
            createLabel(`${m.badge} ${m.title} (${m.count}红)`, row, 17, reached ? m.colorHex : '#71717a', 230, 30, -172, 0, 'left', true);
            createLabel(m.bonusDesc, row, 15, reached ? '#e4e4e7' : '#52525b', 220, 28, 35, 0, 'center');
            createButton(
                equipped ? '✅佩戴中' : reached ? '佩戴称号' : `差${m.count - save.codexUnlocked.length}红`,
                row,
                112,
                34,
                228,
                0,
                () => {
                    if (!reached) {
                        this._onToast(`收集满 ${m.count} 件大红即可解锁【${m.title}】与永久加成！`);
                        return;
                    }
                    const r = SaveManager.inst.equipCodexTitle(m.id);
                    this._onToast(r.msg);
                    modal.destroy();
                    this.render();
                    this.openCodexModal();
                },
                equipped ? '#065f46' : reached ? '#4c1d95' : '#27272a',
                equipped ? '#34d399' : reached ? '#fde047' : '#52525b',
                '#ffffff',
                14,
            );
        });

        // 14 件专属大红陈列柜（紧凑两列排布）
        allReds.forEach((r, i) => {
            const col = i % 2;
            const row = Math.floor(i / 2);
            const x = col === 0 ? -152 : 152;
            const y = 30 - row * 64;
            const box = createUINode('C_' + i, panel, 288, 56, x, y);
            const lit = save.codexUnlocked.indexOf(r.id) !== -1;
            drawBox(box, lit ? '#3b0a1a' : '#18181b', 240, lit ? '#ff3b4e' : '#3f3f46', 2, 10);
            SpriteLoader.createSpriteNode(r.id, box, 42, 42, -110, 0, lit ? Color.WHITE : new Color(45, 45, 55, 190));
            createLabel(r.name, box, 15, lit ? '#ff8095' : '#71717a', 200, 22, 30, 10, 'left', true);
            createLabel(lit ? `🔒 仅第${r.chapterId}章 · ${formatGold(r.value)}` : `🔒 仅第${r.chapterId}章掉落`, box, 12, lit ? '#fde047' : '#fda4af', 200, 18, 30, -13, 'left');
        });

        createButton('关闭展馆', panel, 240, 56, 0, -456, () => modal.destroy(), '#334155', '#fbbf24', '#ffffff', 20);
    }

    private openBloodlineModal(): void {
        const save = SaveManager.inst.data;
        const modal = createModalBackdrop(this._modalRoot, 'BloodlineModal');
        const panel = createUINode('BLPanel', modal, 660, 920, 0, 0);
        drawBox(panel, '#151024', 252, '#c084fc', 3, 20);
        createLabel('🧬 猎人血脉天赋（6 大职业流派 · 专属局内技）', panel, 24, '#e9d5ff', 610, 42, 0, 418, 'center', true);

        BLOODLINES.forEach((bl, i) => {
            const y = 316 - i * 120;
            const unl = save.unlockedBloodlines.indexOf(bl.id) !== -1;
            const active = save.selectedBloodlineId === bl.id;
            const row = createUINode('BL_' + i, panel, 610, 108, 0, y);
            drawBox(row, active ? '#2e1065' : '#1c182c', 245, active ? '#fde047' : bl.colorHex, 2, 14);
            createLabel(bl.name, row, 21, bl.colorHex, 410, 28, -82, 32, 'left', true);
            createLabel(bl.desc, row, 14, '#e4e4e7', 420, 26, -77, 4, 'left');
            createLabel(bl.skillTag, row, 13, '#fef08a', 425, 34, -75, -28, 'left', true);
            createButton(
                active ? '使用中' : unl ? '切换' : `${formatGold(bl.unlockCostGold)}金`,
                row,
                126,
                52,
                222,
                0,
                () => {
                    if (!unl) {
                        if (save.gold < bl.unlockCostGold) {
                            this._onToast('金币不足！');
                            return;
                        }
                        save.gold -= bl.unlockCostGold;
                        save.unlockedBloodlines.push(bl.id);
                    }
                    save.selectedBloodlineId = bl.id;
                    SaveManager.inst.save();
                    this._onToast(`已切换血脉：【${bl.name}】`);
                    modal.destroy();
                    this.render();
                },
                active ? '#065f46' : '#4c1d95',
                '#fde047',
                '#ffffff',
                17,
            );
        });

        createButton('关闭', panel, 220, 52, 0, -408, () => modal.destroy(), '#27272a', '#94a3b8', '#ffffff', 20);
    }
}
