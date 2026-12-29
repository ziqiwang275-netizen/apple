import { Label, Node } from 'cc';
import {
    BloodlineCardConfig,
    GREED_PERKS,
    GreedPerkConfig,
    RARITY_COLORS,
    RARITY_NAMES,
    WeaponBranch,
    WeaponConfig,
    getLootById,
    getWeaponById,
} from '../config/GameConfig';
import { SpriteLoader } from '../core/SpriteLoader';
import { BagItemInstance, GridBag } from './GridBag';
import { createButton, createLabel, createModalBackdrop, createUINode, drawBox, formatGold } from '../ui/UIHelper';

export interface ThreeChoiceOption {
    key?: string;
    kind: 'new_weapon' | 'weapon_branch' | 'super_evolve' | 'mythic_red' | 'greed_perk' | 'bloodline_card';
    tagText: string;
    title: string;
    desc: string;
    icon?: string;
    borderHex: string;
    bgHex: string;
    weaponId?: string;
    branch?: WeaponBranch;
    perk?: GreedPerkConfig;
    blCard?: BloodlineCardConfig;
}

export class BattleOverlays {
    /** 局内【暗黑竖版三卡牌 · 三选一】弹窗 */
    public static showThreeChoiceModal(
        parent: Node,
        options: ThreeChoiceOption[],
        canRefresh: boolean,
        canTakeAll: boolean,
        onPick: (picked: ThreeChoiceOption[]) => void,
        onRefresh: () => void,
    ): Node {
        const modal = createModalBackdrop(parent, 'ThreeChoiceModal');
        const panel = createUINode('Panel', modal, 676, 720, 0, 15);
        drawBox(panel, '#130e1c', 252, '#d4af37', 3, 20);

        createLabel('✨ 秘法觉醒 · 三选一 ✨', panel, 32, '#fde047', 620, 46, 0, 305, 'center', true);
        createLabel('点击任意一张暗黑秘法卡牌立即生效', panel, 18, '#e2d9f3', 620, 28, 0, 265, 'center', true);

        const cardW = 198;
        const cardH = 428;
        const xs = [-212, 0, 212];

        options.slice(0, 3).forEach((opt, idx) => {
            const card = createUINode('TarotCard_' + idx, panel, cardW, cardH, xs[idx], 18);
            drawBox(card, opt.bgHex, 248, opt.borderHex, 3, 16);

            // 顶部稀有度缎带
            const ribbon = createUINode('Ribbon', card, cardW - 22, 34, 0, 182);
            drawBox(ribbon, opt.borderHex, 245, undefined, 0, 8);
            createLabel(opt.tagText, ribbon, 16, '#ffffff', cardW - 26, 28, 0, 0, 'center', true);

            // 圆形星环底座 + 手绘武器原画/词条徽记
            const artRing = createUINode('ArtRing', card, 114, 114, 0, 84);
            drawBox(artRing, '#0d0816', 235, opt.borderHex, 2.5, 57);
            if (opt.weaponId) {
                SpriteLoader.createSpriteNode(opt.weaponId, artRing, 90, 90, 0, 0);
            } else {
                createLabel(opt.icon || '✨', artRing, 46, '#fde047', 96, 80, 0, 0, 'center', true);
            }

            // 简洁卡牌标题
            createLabel(opt.title, card, 22, '#ffffff', cardW - 18, 58, 0, -24, 'center', true);

            // 底部暗纹数值区（1~2 行极简明了核心数值）
            const statBox = createUINode('StatBox', card, cardW - 22, 108, 0, -134);
            drawBox(statBox, '#0a0612', 220, '#3f3454', 1.5, 10);
            createLabel(opt.desc, statBox, 18, '#fae3a2', cardW - 32, 96, 0, 0, 'center', true);

            card.on(Node.EventType.TOUCH_START, () => card.setScale(0.96, 0.96, 1));
            card.on(Node.EventType.TOUCH_CANCEL, () => card.setScale(1, 1, 1));
            card.on(Node.EventType.TOUCH_END, (ev: any) => {
                if (ev) ev.propagationStopped = true;
                modal.destroy();
                onPick([opt]);
            });
        });

        // 底部功能按钮：刷新卡牌 & 我全都要
        createButton(
            canRefresh ? '🔄 刷新卡牌 (1/1)' : '🔄 已用完 (0/1)',
            panel,
            272,
            64,
            -152,
            -290,
            () => {
                if (!canRefresh) return;
                modal.destroy();
                onRefresh();
            },
            canRefresh ? '#1e293b' : '#27272a',
            canRefresh ? '#60a5fa' : '#52525b',
            canRefresh ? '#bae6fd' : '#71717a',
            22,
        );

        createButton(
            canTakeAll ? '🌟 我全都要！(1/1)' : '🌟 本局已全拿 (0/1)',
            panel,
            296,
            64,
            148,
            -290,
            () => {
                if (!canTakeAll) return;
                modal.destroy();
                onPick(options);
            },
            canTakeAll ? '#581c87' : '#27272a',
            canTakeAll ? '#facc15' : '#52525b',
            canTakeAll ? '#fef08a' : '#71717a',
            22,
        );

        return modal;
    }

    /** 首次拾取大红【强制双选引导教程弹窗】 */
    public static showBigRedTutorialModal(
        parent: Node,
        lootId: string,
        canFuseNow: boolean,
        targetWeaponName: string,
        onFuseNow: () => void,
        onKeepForGodForge: () => void,
    ): Node {
        const cfg = getLootById(lootId);
        const modal = createModalBackdrop(parent, 'BigRedTutorialModal');
        const panel = createUINode('Panel', modal, 670, 860, 0, 0);
        drawBox(panel, '#1a0a12', 252, '#ff3b4e', 4, 22);

        createLabel('🔴 发现暗黑神话大红！', panel, 32, '#ff4d6d', 620, 44, 0, 385, 'center', true);
        SpriteLoader.createSpriteNode(cfg.id, panel, 96, 96, -235, 318);
        createLabel(`【${cfg.name}】  估值：${formatGold(cfg.value)} 金币`, panel, 24, '#fde047', 480, 38, 45, 332, 'left', true);
        createLabel('大红不再只是图鉴展品！你可以自由决定它的命运：', panel, 19, '#d4d4d8', 480, 34, 45, 290, 'left');

        // 左侧卡片：局内融合
        const leftCard = createUINode('LeftCard', panel, 295, 420, -158, 30);
        drawBox(leftCard, '#2d0c16', 245, '#ff4d6d', 3, 16);
        createLabel('🔥 选项一：局内融合', leftCard, 25, '#ff8095', 270, 38, 0, 168, 'center', true);
        createLabel('【当场觉醒 · 横扫全场】', leftCard, 19, '#fde047', 270, 30, 0, 128, 'center', true);
        createLabel(
            `当场吞噬【${cfg.name}】\n\n让【${targetWeaponName}】\n本局瞬间进化为\n暗黑神话禁忌形态！\n\n战力暴涨 200%+\n轻松强杀 Boss 与猎人！\n\n(注意：大红本局消耗)`,
            leftCard,
            18,
            '#f4f4f5',
            262,
            260,
            0,
            -28,
            'center',
        );

        // 右侧卡片：带出神铸
        const rightCard = createUINode('RightCard', panel, 295, 420, 158, 30);
        drawBox(rightCard, '#12182b', 245, '#fbbf24', 3, 16);
        createLabel('⚒️ 选项二：带出神铸', rightCard, 25, '#fde047', 270, 38, 0, 168, 'center', true);
        createLabel('【永久神装 · 永不掉落】', rightCard, 19, '#34d399', 270, 30, 0, 128, 'center', true);
        createLabel(
            `装入背包或安全魔匣\n成功撤离带回魔法学院\n\n在【圣物熔炉】永久神铸\n【${targetWeaponName}】\n\n永久解锁神话外观\n与局内红色神话词条！\n\n(账号永久保留，永不掉)`,
            rightCard,
            18,
            '#f4f4f5',
            262,
            260,
            0,
            -28,
            'center',
        );

        createLabel('提示：随时打开右侧背包也可对大红执行局内融合', panel, 18, '#a1a1aa', 620, 30, 0, -215, 'center');

        createButton(
            canFuseNow ? '🔥 立即局内融合！' : '当前未装备对应武器',
            panel,
            285,
            72,
            -155,
            -295,
            () => {
                if (!canFuseNow) return;
                modal.destroy();
                onFuseNow();
            },
            canFuseNow ? '#9f1239' : '#27272a',
            canFuseNow ? '#ff4d6d' : '#52525b',
            '#ffffff',
            22,
        );

        createButton(
            '⚒️ 收入背包，带出神铸',
            panel,
            285,
            72,
            155,
            -295,
            () => {
                modal.destroy();
                onKeepForGodForge();
            },
            '#1d4ed8',
            '#fbbf24',
            '#fef08a',
            22,
        );

        return modal;
    }

    /** 局内【网格背包 & 安全魔匣 & 拖拽替换 & 附近地面战利品】悬浮层 */
    public static showBagModal(
        parent: Node,
        bag: GridBag,
        equippedWeaponIds: string[],
        onClose: () => void,
        onFuseBigRed: (inst: BagItemInstance, weaponId: string) => void,
        onToast: (msg: string) => void,
        nearbyGroundLoots: Array<{ id: number; lootId: string; noAuto?: boolean }> = [],
        onDropToGround?: (lootId: string) => { id: number; lootId: string; noAuto?: boolean },
        onConsumeGroundLoot?: (groundId: number) => void,
        onPickupBigRed?: (inst: BagItemInstance) => void,
        chapterGoalValue = 0,
        bonusGold = 0,
    ): Node {
        const modal = createModalBackdrop(parent, 'BagModal');
        let selectedUid: string | null = bag.items.length > 0 ? bag.items[0].uid : null;
        let selectedGroundId: number | null = !selectedUid && nearbyGroundLoots.length > 0 ? nearbyGroundLoots[0].id : null;
        let confirmFuseUid: string | null = null;

        const panel = createUINode('BagPanel', modal, 670, 1080, 0, 0);
        drawBox(panel, '#120f1c', 252, '#d4af37', 3, 20);

        const contentRoot = createUINode('Content', panel, 650, 1060, 0, 0);

        const render = () => {
            contentRoot.removeAllChildren();

            // 标题栏与智能工具栏（大红一键入匣含脚下大红 + 智能换高价 + 一键排序 + 估值预估）
            const vb = bag.getValueBreakdown();
            const nearGroundReds = nearbyGroundLoots.filter(gl => getLootById(gl.lootId).isBigRed);
            const redActionCount = vb.unprotectedRedCount + nearGroundReds.length;
            createLabel(`🎒 总估值 💰${formatGold(vb.totalVal)}`, contentRoot, 22, '#fde047', 235, 34, -198, 496, 'left', true);
            createButton(
                redActionCount > 0 ? `🔴大红入匣(${redActionCount})` : '🔴大红入匣',
                contentRoot,
                134,
                36,
                -4,
                496,
                () => {
                    let groundRedCount = 0;
                    let bigRedPicked: BagItemInstance | null = null;
                    for (const gl of nearbyGroundLoots.filter(x => getLootById(x.lootId).isBigRed)) {
                        const plan = bag.findBestReplacement(gl.lootId);
                        if (!plan) continue;
                        const res = bag.placeGroundLootAt(gl.lootId, plan.inSafe, plan.x, plan.y, plan.w, plan.h, false);
                        if (!res.ok || !res.added) continue;
                        const idx = nearbyGroundLoots.findIndex(x => x.id === gl.id);
                        if (idx >= 0) nearbyGroundLoots.splice(idx, 1);
                        if (onConsumeGroundLoot) onConsumeGroundLoot(gl.id);
                        for (const did of res.droppedLootIds) {
                            const dropped = onDropToGround ? onDropToGround(did) : null;
                            if (dropped) nearbyGroundLoots.push(dropped);
                        }
                        groundRedCount++;
                        bigRedPicked = res.added;
                    }
                    const r = bag.packBigRedsToSafeBox();
                    onToast(
                        groundRedCount > 0
                            ? `🔴 已将脚下 ${groundRedCount} 件大红吸入并护入安全魔匣！${r.moved > 0 ? `（另保护包内 ${r.moved} 件）` : ''}`
                            : r.msg,
                    );
                    render();
                    if (bigRedPicked && onPickupBigRed) onPickupBigRed(bigRedPicked);
                },
                redActionCount > 0 ? '#9f1239' : '#1f2937',
                redActionCount > 0 ? '#fde047' : '#52525b',
                '#ffffff',
                15,
            );
            createButton('⚡智能换高价', contentRoot, 122, 36, 128, 496, () => {
                let swapped = 0;
                let totalGain = 0;
                let bigRedPicked: BagItemInstance | null = null;
                const sorted = nearbyGroundLoots
                    .slice()
                    .sort((a, b) => (getLootById(b.lootId).isBigRed ? 1 : 0) - (getLootById(a.lootId).isBigRed ? 1 : 0) || getLootById(b.lootId).value - getLootById(a.lootId).value);
                for (const gl of sorted) {
                    const cfg = getLootById(gl.lootId);
                    const plan = bag.findBestReplacement(gl.lootId);
                    if (!plan || (!plan.direct && plan.netGain <= 0 && !cfg.isBigRed)) continue;
                    const res = bag.placeGroundLootAt(gl.lootId, plan.inSafe, plan.x, plan.y, plan.w, plan.h, false);
                    if (!res.ok || !res.added) continue;
                    const idx = nearbyGroundLoots.findIndex(x => x.id === gl.id);
                    if (idx >= 0) nearbyGroundLoots.splice(idx, 1);
                    if (onConsumeGroundLoot) onConsumeGroundLoot(gl.id);
                    for (const did of res.droppedLootIds) {
                        const dropped = onDropToGround ? onDropToGround(did) : null;
                        if (dropped) nearbyGroundLoots.push(dropped);
                    }
                    swapped++;
                    totalGain += plan.netGain;
                    if (cfg.isBigRed) bigRedPicked = res.added;
                }
                if (swapped > 0) {
                    bag.packBigRedsToSafeBox();
                    onToast(`⚡ 智能换装完成：换入 ${swapped} 件，净增估值 +💰${formatGold(totalGain)}！`);
                    render();
                    if (bigRedPicked && onPickupBigRed) onPickupBigRed(bigRedPicked);
                } else {
                    onToast('当前背包估值已优于脚下所有战利品！');
                    render();
                }
            }, '#0f766e', '#5eead4', '#ecfdf5', 15);
            createButton('✨价值排序', contentRoot, 92, 36, 224, 496, () => {
                const sr = bag.autoSortAll();
                onToast(sr.msg);
                render();
            }, '#1e293b', '#60a5fa', '#e0f2fe', 14);
            createButton('✖', contentRoot, 44, 36, 294, 496, () => {
                modal.destroy();
                onClose();
            }, '#450a0a', '#f87171', '#fecaca', 18);

            // 详细价值预估条（魔匣保底 / 阵亡风险 / 章节解锁目标进度）
            const projected = vb.totalVal + bonusGold;
            const goalPct = chapterGoalValue > 0 ? Math.min(100, Math.floor((projected / chapterGoalValue) * 100)) : 0;
            const goalStr = chapterGoalValue > 0 ? (projected >= chapterGoalValue ? ` ｜ 撤离后达标` : ` ｜ 单局带出${goalPct}%`) : '';
            createLabel(
                `🔒魔匣保底 💰${formatGold(vb.safeVal)} (${vb.usedSafe}/${vb.capSafe}格)  ｜  ⚠️风险 💰${formatGold(vb.riskVal)} (${vb.usedMain}/${vb.capMain}格)${goalStr}`,
                contentRoot,
                14,
                '#6ee7b7',
                620,
                22,
                0,
                464,
                'center',
                true,
            );

            // 1. 安全魔匣区域（若背包/魔匣存在可融合大红，右侧直显【🔥立即融合】快捷入口！）
            const safeHeaderY = 436;
            const fuseReadyItem = bag.items.find(it => {
                const c = getLootById(it.lootId);
                return c.isBigRed && c.fuseWeaponId && (c.fuseWeaponId === 'ALL' ? equippedWeaponIds.length > 0 : equippedWeaponIds.indexOf(c.fuseWeaponId) !== -1);
            });
            createLabel(`🔒 安全魔匣 (${bag.safeCols}×${bag.safeRows} · 拖入不掉)`, contentRoot, 18, '#34d399', fuseReadyItem ? 390 : 580, 26, fuseReadyItem ? -105 : -15, safeHeaderY, 'left', true);
            if (fuseReadyItem) {
                const fc = getLootById(fuseReadyItem.lootId);
                const fWid = fc.fuseWeaponId === 'ALL' ? equippedWeaponIds[0] : (fc.fuseWeaponId || equippedWeaponIds[0]);
                const isFConf = confirmFuseUid === fuseReadyItem.uid;
                createButton(
                    isFConf ? '⚠️ 确认融合觉醒' : '🔥 大红立即融合',
                    contentRoot,
                    188,
                    28,
                    205,
                    safeHeaderY,
                    () => {
                        selectedUid = fuseReadyItem.uid;
                        selectedGroundId = null;
                        if (!isFConf) {
                            confirmFuseUid = fuseReadyItem.uid;
                            onToast(`防误触：再次点击确认吞噬【${fc.name}】觉醒神话武器！`);
                            render();
                            return;
                        }
                        modal.destroy();
                        onFuseBigRed(fuseReadyItem, fWid);
                    },
                    isFConf ? '#dc2626' : '#9f1239',
                    '#fde047',
                    '#ffffff',
                    14,
                );
            }

            const safeCell = Math.min(58, Math.floor(540 / Math.max(bag.safeCols, 3)), Math.floor(175 / Math.max(bag.safeRows, 2)));
            const safeOriginX = -((bag.safeCols * safeCell) / 2);
            const safeTopY = safeHeaderY - 18;
            drawGridSlots(contentRoot, bag.safeCols, bag.safeRows, safeOriginX, safeTopY, safeCell, '#0f291e', '#34d399');

            // 2. 主探险背包区域
            const mainHeaderY = safeTopY - bag.safeRows * safeCell - 16;
            createLabel(`📦 探险背包 (${bag.mainCols}×${bag.mainRows} · 按住拖拽移动/替换)`, contentRoot, 18, '#cbd5e1', 580, 26, -15, mainHeaderY, 'left', true);

            const groundTrayCenterY = -224;
            const groundTrayTopY = groundTrayCenterY + 58;
            const availMainH = Math.max(170, mainHeaderY - 18 - (groundTrayTopY + 14));
            const mainCell = Math.min(58, Math.floor(580 / Math.max(bag.mainCols, 4)), Math.floor(availMainH / Math.max(bag.mainRows, 5)));
            const mainOriginX = -((bag.mainCols * mainCell) / 2);
            const mainTopY = mainHeaderY - 18;
            drawGridSlots(contentRoot, bag.mainCols, bag.mainRows, mainOriginX, mainTopY, mainCell, '#1c192b', '#475569');

            const hitGrid = (px: number, py: number, w: number, h: number) => {
                const checkBox = (inSafe: boolean, ox: number, ty: number, cols: number, rows: number, cell: number) => {
                    const bx0 = ox - 12;
                    const bx1 = ox + cols * cell + 12;
                    const by1 = ty + 12;
                    const by0 = ty - rows * cell - 12;
                    if (px >= bx0 && px <= bx1 && py >= by0 && py <= by1) {
                        let uw = w;
                        let uh = h;
                        if ((uw > cols || uh > rows) && uh <= cols && uw <= rows) {
                            const t = uw; uw = uh; uh = t;
                        }
                        const gx = Math.max(0, Math.min(cols - uw, Math.round((px - ox) / cell - uw / 2)));
                        const gy = Math.max(0, Math.min(rows - uh, Math.round((ty - py) / cell - uh / 2)));
                        return { inSafe, gx, gy, uw, uh };
                    }
                    return null;
                };
                return (
                    checkBox(true, safeOriginX, safeTopY, bag.safeCols, bag.safeRows, safeCell) ||
                    checkBox(false, mainOriginX, mainTopY, bag.mainCols, bag.mainRows, mainCell)
                );
            };

            const handleDropBagItem = (it: BagItemInstance, px: number, py: number) => {
                // 拖至附近地面区域：丢弃到地面且不消失
                if (py <= groundTrayTopY + 10 && py >= groundTrayCenterY - 72) {
                    const rem = bag.removeItem(it.uid);
                    if (rem) {
                        const gl = onDropToGround ? onDropToGround(rem.lootId) : null;
                        if (gl) {
                            nearbyGroundLoots.unshift(gl);
                            selectedGroundId = gl.id;
                        }
                        selectedUid = null;
                        onToast(`📤 已将【${getLootById(rem.lootId).name}】放到脚下地面（不会消失）`);
                    }
                    render();
                    return;
                }
                const target = hitGrid(px, py, it.w, it.h);
                if (target) {
                    const res = bag.placeOrSwapItem(it.uid, target.inSafe, target.gx, target.gy, target.uw, target.uh, false);
                    onToast(res.msg);
                    selectedUid = it.uid;
                    selectedGroundId = null;
                }
                render();
            };

            const handlePlaceGround = (gl: { id: number; lootId: string }, targetSafe: boolean, gx: number, gy: number, uw: number, uh: number) => {
                const res = bag.placeGroundLootAt(gl.lootId, targetSafe, gx, gy, uw, uh, false);
                if (!res.ok || !res.added) {
                    onToast(res.msg || '无法放置到此位置');
                    render();
                    return;
                }
                const gIdx = nearbyGroundLoots.findIndex(x => x.id === gl.id);
                if (gIdx >= 0) nearbyGroundLoots.splice(gIdx, 1);
                if (onConsumeGroundLoot) onConsumeGroundLoot(gl.id);

                const droppedNames: string[] = [];
                for (const did of res.droppedLootIds) {
                    const dropped = onDropToGround ? onDropToGround(did) : null;
                    if (dropped) nearbyGroundLoots.push(dropped);
                    droppedNames.push(getLootById(did).name);
                }
                const cfg = getLootById(gl.lootId);
                selectedUid = res.added.uid;
                selectedGroundId = null;
                if (droppedNames.length > 0) {
                    onToast(`🔄 已换入【${cfg.name}】，原【${droppedNames.join('、')}】已放到地面！`);
                } else {
                    onToast(targetSafe ? `🔒 已拖入安全魔匣【${cfg.name}】` : `📥 已拾取【${cfg.name}】`);
                }
                if (cfg.isBigRed && onPickupBigRed) {
                    modal.destroy();
                    onPickupBigRed(res.added);
                    return;
                }
                render();
            };

            for (const it of bag.items.filter(i => i.inSafeBox)) {
                drawBagItemTile(contentRoot, it, safeOriginX, safeTopY, safeCell, it.uid === selectedUid, () => {
                    selectedUid = it.uid;
                    selectedGroundId = null;
                    confirmFuseUid = null;
                    render();
                }, (px, py) => handleDropBagItem(it, px, py));
            }
            for (const it of bag.items.filter(i => !i.inSafeBox)) {
                drawBagItemTile(contentRoot, it, mainOriginX, mainTopY, mainCell, it.uid === selectedUid, () => {
                    selectedUid = it.uid;
                    selectedGroundId = null;
                    confirmFuseUid = null;
                    render();
                }, (px, py) => handleDropBagItem(it, px, py));
            }

            // 3. 附近地面战利品托盘（可拖入背包替换 / 背包物品拖至此区丢到地面）
            const groundBox = createUINode('GroundTray', contentRoot, 610, 114, 0, groundTrayCenterY);
            drawBox(groundBox, '#120d1d', 240, '#a17a3b', 2, 12);
            createLabel(
                `📍 附近地面战利品 (${nearbyGroundLoots.length}件) · 点击选中拾取/替换，或拖拽入包`,
                groundBox,
                16,
                '#fde047',
                584,
                24,
                0,
                40,
                'left',
                true,
            );
            if (nearbyGroundLoots.length === 0) {
                createLabel('脚下暂无战利品 · 将背包物品拖到此处可放到地面', groundBox, 16, '#94a3b8', 560, 32, 0, -10, 'center');
            } else {
                const showList = nearbyGroundLoots.slice(0, 5);
                showList.forEach((gl, idx) => {
                    const cfg = getLootById(gl.lootId);
                    const rCol = RARITY_COLORS[cfg.rarity];
                    const chipX = -236 + idx * 118;
                    const chip = createUINode('GChip_' + gl.id, groundBox, 110, 68, chipX, -14);
                    drawBox(chip, cfg.isBigRed ? '#4f0a1c' : '#21192e', 245, gl.id === selectedGroundId ? '#ffffff' : rCol, gl.id === selectedGroundId ? 3 : 2, 8);
                    createLabel(`${cfg.iconText}${cfg.name.slice(0, 4)}`, chip, 14, rCol, 102, 24, 0, 14, 'center', true);
                    createLabel(`💰${formatGold(cfg.value)} ${cfg.w}×${cfg.h}`, chip, 12, '#fef08a', 102, 20, 0, -14, 'center');

                    let dragStartX = 0;
                    let dragStartY = 0;
                    let moved = false;
                    const origPos = chip.position.clone();
                    chip.on(Node.EventType.TOUCH_START, (ev: any) => {
                        if (ev) ev.propagationStopped = true;
                        const loc = ev.getUILocation();
                        dragStartX = loc.x;
                        dragStartY = loc.y;
                        moved = false;
                    });
                    chip.on(Node.EventType.TOUCH_MOVE, (ev: any) => {
                        if (ev) ev.propagationStopped = true;
                        const loc = ev.getUILocation();
                        if (!moved && Math.hypot(loc.x - dragStartX, loc.y - dragStartY) > 10) {
                            moved = true;
                            chip.setParent(contentRoot);
                            chip.setSiblingIndex(contentRoot.children.length - 1);
                        }
                        if (moved) {
                            chip.setPosition(chipX + (loc.x - dragStartX), groundTrayCenterY - 14 + (loc.y - dragStartY), 0);
                        }
                    });
                    const endGroundDrag = (ev: any) => {
                        if (ev) ev.propagationStopped = true;
                        if (!moved) {
                            selectedGroundId = gl.id;
                            selectedUid = null;
                            confirmFuseUid = null;
                            render();
                            return;
                        }
                        const loc = ev.getUILocation();
                        const px = chipX + (loc.x - dragStartX);
                        const py = groundTrayCenterY - 14 + (loc.y - dragStartY);
                        const target = hitGrid(px, py, cfg.w, cfg.h);
                        if (target) {
                            handlePlaceGround(gl, target.inSafe, target.gx, target.gy, target.uw, target.uh);
                        } else {
                            chip.setParent(groundBox);
                            chip.setPosition(origPos);
                            render();
                        }
                    };
                    chip.on(Node.EventType.TOUCH_END, endGroundDrag);
                    chip.on(Node.EventType.TOUCH_CANCEL, endGroundDrag);
                });
            }

            // 4. 底部选中物品详情与操作栏
            const detailBox = createUINode('DetailBox', contentRoot, 610, 175, 0, -398);
            drawBox(detailBox, '#1c1629', 245, '#64748b', 2, 14);

            const sel = selectedUid ? bag.items.find(i => i.uid === selectedUid) : null;
            const selGround = !sel && selectedGroundId !== null ? nearbyGroundLoots.find(g => g.id === selectedGroundId) : null;
            if (!sel && !selGround) {
                createLabel('按住物品拖拽即可移动、跨区、互换或丢到地面', detailBox, 19, '#94a3b8', 560, 40, 0, 0, 'center');
            } else if (sel) {
                const cfg = getLootById(sel.lootId);
                const rCol = RARITY_COLORS[cfg.rarity];
                createLabel(`[${RARITY_NAMES[cfg.rarity]}] ${cfg.name}  (${sel.w}×${sel.h})`, detailBox, 23, rCol, 380, 32, -100, 58, 'left', true);
                createLabel(`💰 ${formatGold(cfg.value)}`, detailBox, 23, '#fde047', 180, 32, 195, 58, 'right', true);
                createLabel(cfg.carryEffect ? `${cfg.desc} | ${cfg.carryEffect}` : cfg.desc, detailBox, 17, '#d4d4d8', 575, 38, 0, 18, 'left');

                createButton(
                    sel.inSafeBox ? '移出魔匣' : '🔒 塞入魔匣',
                    detailBox,
                    148,
                    48,
                    -216,
                    -46,
                    () => {
                        const r = bag.toggleSafeBox(sel.uid);
                        onToast(r.msg);
                        render();
                    },
                    '#064e3b',
                    '#34d399',
                    '#ecfdf5',
                    17,
                );

                createButton(
                    '🔄 旋转',
                    detailBox,
                    96,
                    48,
                    -86,
                    -46,
                    () => {
                        if (sel.w === sel.h) {
                            onToast('正方形占格物品无需旋转');
                            return;
                        }
                        onToast(bag.rotateItem(sel.uid).msg);
                        render();
                    },
                    sel.w !== sel.h ? '#1e293b' : '#27272a',
                    sel.w !== sel.h ? '#60a5fa' : '#52525b',
                    sel.w !== sel.h ? '#e0f2fe' : '#94a3b8',
                    17,
                );

                createButton(
                    '📤 丢到地面',
                    detailBox,
                    124,
                    48,
                    32,
                    -46,
                    () => {
                        const rem = bag.removeItem(sel.uid);
                        if (rem) {
                            const dropped = onDropToGround ? onDropToGround(rem.lootId) : null;
                            if (dropped) {
                                nearbyGroundLoots.unshift(dropped);
                                selectedGroundId = dropped.id;
                            }
                            selectedUid = null;
                            onToast(`📤 已将【${cfg.name}】放到脚下地面（不会消失）`);
                        }
                        render();
                    },
                    '#422006',
                    '#fbbf24',
                    '#fef08a',
                    17,
                );

                let matchWeaponId: string | null = null;
                if (cfg.isBigRed && cfg.fuseWeaponId) {
                    if (cfg.fuseWeaponId === 'ALL' && equippedWeaponIds.length > 0) {
                        matchWeaponId = equippedWeaponIds[0];
                    } else if (equippedWeaponIds.indexOf(cfg.fuseWeaponId) !== -1) {
                        matchWeaponId = cfg.fuseWeaponId;
                    }
                }

                if (cfg.isBigRed) {
                    const isConfirm = confirmFuseUid === sel.uid;
                    const labelText = !matchWeaponId
                        ? '需装备对应武器'
                        : isConfirm
                        ? '⚠️ 再次确认吞噬！'
                        : '🔥 局内融合觉醒';
                    createButton(
                        labelText,
                        detailBox,
                        196,
                        48,
                        196,
                        -46,
                        () => {
                            if (!matchWeaponId) {
                                const targetW = cfg.fuseWeaponId && cfg.fuseWeaponId !== 'ALL' ? getWeaponById(cfg.fuseWeaponId).name : '任意武器';
                                onToast(`需先在局内三选一装备【${targetW}】，或带回学院永久神铸！`);
                                return;
                            }
                            if (!isConfirm) {
                                confirmFuseUid = sel.uid;
                                onToast('防误触：再次点击确认当场吞噬大红觉醒神话武器！');
                                render();
                                return;
                            }
                            modal.destroy();
                            onFuseBigRed(sel, matchWeaponId);
                        },
                        !matchWeaponId ? '#27272a' : isConfirm ? '#dc2626' : '#9f1239',
                        !matchWeaponId ? '#52525b' : '#fde047',
                        '#ffffff',
                        17,
                    );
                }
            } else if (selGround) {
                const cfg = getLootById(selGround.lootId);
                const rCol = RARITY_COLORS[cfg.rarity];
                createLabel(`📍地面 [${RARITY_NAMES[cfg.rarity]}] ${cfg.name} (${cfg.w}×${cfg.h})`, detailBox, 22, rCol, 410, 32, -85, 58, 'left', true);
                createLabel(`💰 ${formatGold(cfg.value)}`, detailBox, 22, '#fde047', 160, 32, 205, 58, 'right', true);
                const plan = bag.findBestReplacement(selGround.lootId);
                const gainTag = plan
                    ? (plan.direct ? ` (+💰${formatGold(cfg.value)})` : plan.netGain >= 0 ? ` (+💰${formatGold(plan.netGain)})` : ` (-💰${formatGold(-plan.netGain)})`)
                    : '';
                createLabel(`${cfg.desc} · 点击下方按钮一键拾取/替换，或按住拖拽入包！`, detailBox, 16, '#d4d4d8', 575, 38, 0, 18, 'left');

                createButton('📥 拾取入包', detailBox, 250, 48, -145, -46, () => {
                    const added = bag.tryAddLoot(selGround.lootId);
                    if (!added) {
                        onToast('背包已满！请拖入背包格子或点右侧「一键替换」');
                        return;
                    }
                    const gIdx = nearbyGroundLoots.findIndex(x => x.id === selGround.id);
                    if (gIdx >= 0) nearbyGroundLoots.splice(gIdx, 1);
                    if (onConsumeGroundLoot) onConsumeGroundLoot(selGround.id);
                    selectedUid = added.uid;
                    selectedGroundId = null;
                    onToast(`📥 已拾取【${cfg.name}】`);
                    if (cfg.isBigRed && onPickupBigRed) {
                        modal.destroy();
                        onPickupBigRed(added);
                        return;
                    }
                    render();
                }, '#064e3b', '#34d399', '#ecfdf5', 18);

                createButton(`🔄 一键替换${gainTag}`, detailBox, 250, 48, 145, -46, () => {
                    let best: { inSafe: boolean; x: number; y: number; w: number; h: number; val: number } | null = null;
                    const scan = (inSafe: boolean, w: number, h: number) => {
                        const cols = inSafe ? bag.safeCols : bag.mainCols;
                        const rows = inSafe ? bag.safeRows : bag.mainRows;
                        for (let y = 0; y <= rows - h; y++) {
                            for (let x = 0; x <= cols - w; x++) {
                                const ovs = bag.getOverlaps(inSafe, x, y, w, h);
                                if (!ovs.length || ovs.some(o => getLootById(o.lootId).isBigRed)) continue;
                                const val = ovs.reduce((s, o) => s + getLootById(o.lootId).value, 0);
                                if (!best || val < best.val) best = { inSafe, x, y, w, h, val };
                            }
                        }
                    };
                    scan(false, cfg.w, cfg.h);
                    if (cfg.w !== cfg.h) scan(false, cfg.h, cfg.w);
                    if (!best) {
                        onToast('背包内均为大红或尺寸不符，请手动拖拽替换！');
                        return;
                    }
                    handlePlaceGround(selGround, best.inSafe, best.x, best.y, best.w, best.h);
                }, '#b45309', '#fbbf24', '#ffffff', 18);
            }
        };

        render();
        return modal;
    }

    /** 局内结算弹窗（撤离成功 / 阵亡保底） */
    public static showSettlementModal(
        parent: Node,
        success: boolean,
        summaryLines: string[],
        canAdRescue: boolean,
        onAdRescue: () => void,
        onReturnAcademy: () => void,
    ): Node {
        const modal = createModalBackdrop(parent, 'SettlementModal');
        const panel = createUINode('SettlePanel', modal, 640, 740, 0, 0);
        drawBox(panel, success ? '#0e1f1a' : '#210c12', 252, success ? '#fbbf24' : '#f43f5e', 4, 22);

        createLabel(
            success ? '🏆 撤离成功 · 满载而归！' : '💀 撤离失败 · 迷失深渊',
            panel,
            36,
            success ? '#fde047' : '#fb7185',
            580,
            52,
            0,
            300,
            'center',
            true,
        );

        const bodyText = summaryLines.join('\n');
        createLabel(bodyText, panel, 22, '#f4f4f5', 560, 410, 0, 35, 'left');

        if (!success && canAdRescue) {
            createButton(
                '✨ 圣光抢救：保住 1 件最贵物品 (激励)',
                panel,
                520,
                68,
                0,
                -210,
                () => {
                    modal.destroy();
                    onAdRescue();
                },
                '#581c87',
                '#fde047',
                '#fef08a',
                22,
            );
        }

        createButton(
            '🏰 返回秘法学院',
            panel,
            420,
            72,
            0,
            -298,
            () => {
                modal.destroy();
                onReturnAcademy();
            },
            success ? '#b45309' : '#334155',
            '#fbbf24',
            '#ffffff',
            25,
        );

        return modal;
    }
}

function drawGridSlots(parent: Node, cols: number, rows: number, originX: number, topY: number, cell: number, fillHex: string, strokeHex: string) {
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const cx = originX + c * cell + cell / 2;
            const cy = topY - r * cell - cell / 2;
            const slot = createUINode(`Slot_${c}_${r}`, parent, cell - 4, cell - 4, cx, cy);
            drawBox(slot, fillHex, 200, strokeHex, 1.5, 6);
        }
    }
}

function drawBagItemTile(
    parent: Node,
    it: BagItemInstance,
    originX: number,
    topY: number,
    cell: number,
    isSelected: boolean,
    onSelect: () => void,
    onDragEnd?: (localX: number, localY: number) => void,
) {
    const cfg = getLootById(it.lootId);
    const w = it.w * cell - 6;
    const h = it.h * cell - 6;
    const cx = originX + (it.x + it.w / 2) * cell;
    const cy = topY - (it.y + it.h / 2) * cell;
    const rCol = RARITY_COLORS[cfg.rarity];

    const tile = createUINode('Item_' + it.uid, parent, w, h, cx, cy);
    drawBox(tile, cfg.isBigRed ? '#4c0519' : '#262138', 245, isSelected ? '#ffffff' : rCol, isSelected ? 3.5 : 2, 8);
    if (cfg.isBigRed) {
        const iconSz = Math.max(30, Math.min(w, h) - 22);
        SpriteLoader.createSpriteNode(cfg.id, tile, iconSz, iconSz, 0, 8);
    } else {
        createLabel(cfg.iconText, tile, it.w >= 2 ? 22 : 18, rCol, w - 6, 26, 0, h >= 80 ? 10 : 5, 'center', true);
    }
    createLabel(formatGold(cfg.value), tile, 13, '#fef08a', w - 4, 18, 0, -h / 2 + 10, 'center');

    let startX = 0;
    let startY = 0;
    let moved = false;
    tile.on(Node.EventType.TOUCH_START, (ev: any) => {
        if (ev) ev.propagationStopped = true;
        const loc = ev.getUILocation();
        startX = loc.x;
        startY = loc.y;
        moved = false;
    });
    tile.on(Node.EventType.TOUCH_MOVE, (ev: any) => {
        if (ev) ev.propagationStopped = true;
        const loc = ev.getUILocation();
        if (!moved && Math.hypot(loc.x - startX, loc.y - startY) > 10) {
            moved = true;
            tile.setSiblingIndex(parent.children.length - 1);
        }
        if (moved) {
            tile.setPosition(cx + (loc.x - startX), cy + (loc.y - startY), 0);
        }
    });
    const finishDrag = (ev: any) => {
        if (ev) ev.propagationStopped = true;
        if (!moved) {
            onSelect();
            return;
        }
        const loc = ev.getUILocation();
        if (onDragEnd) onDragEnd(cx + (loc.x - startX), cy + (loc.y - startY));
    };
    tile.on(Node.EventType.TOUCH_END, finishDrag);
    tile.on(Node.EventType.TOUCH_CANCEL, finishDrag);
}
