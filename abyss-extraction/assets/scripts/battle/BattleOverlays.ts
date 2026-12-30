import { action, cardLight, crest, enamel, ink, nightPanel, workshopPanel } from '../ui/AcademyArt';
import { chapterIcon } from '../ui/ChapterOneIcons';
import { EventTouch, Game, game, Label, Node, view } from 'cc';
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
import { SaveManager } from '../core/SaveManager';
import { SpriteLoader } from '../core/SpriteLoader';
import { BagItemInstance, GridBag } from './GridBag';
import { createButton, createLabel, createModalBackdrop, createUINode, drawBox, formatGold, hexColor } from '../ui/UIHelper';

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
    /** 初选并排。长说明和极窄屏按行显示，整张卡共用一次选择事件。 */
    public static showThreeChoiceModal(
        parent:Node,options:ThreeChoiceOption[],canRefresh:boolean,canTakeAll:boolean,
        onPick:(picked:ThreeChoiceOption[])=>void,onRefresh:()=>void,
        initial:boolean,context:string,
    ):Node {
        const modal=createModalBackdrop(parent,'ThreeChoiceModal');
        const rows=!initial||view.getFrameSize().width<310;
        // 初选不显示刷新栏，收回空白，同时保留原有三张卡的触控位置。
        const offset=rows&&initial?56:0;
        const panel=createUINode('Panel',modal,676,rows?914-offset*2:690,0,offset);
        drawBox(panel,'#1b152c',254,'#c79963',3,24);
        workshopPanel(panel,'forge');
        const top=rows?383-offset:273;
        ink(panel,initial?'选择初始武器':'秘法觉醒',0,top,36,578);
        const subtitle=initial?(context==='迷雾精灵古树'?'选择一件魔器，自动攻击附近敌人':context):context+'　选择一项强化';
        ink(panel,subtitle,0,top-60,24,604,'#eadcf2','sans');
        let handled=false;
        const finish=(fn:()=>void)=>{
            if(handled)return;
            handled=true;
            modal.destroy();
            fn();
        };
        const relics:Record<string,number>={perk_radar:2,perk_greed:3,perk_extract:9,perk_glass_cannon:1,
            perk_hoarder_might:5,perk_vamp_pact:0,perk_crit_eye:4,perk_chain_lightning:3};
        options.slice(0,3).forEach((opt,i)=>{
            const card=action(panel,'TarotCard_'+i,rows?616:197,rows?185:470,
                rows?0:(i-1)*211,rows?184-i*201-offset:-63,()=>finish(()=>onPick([opt])));
            const rare=opt.kind==='super_evolve'||opt.kind==='mythic_red';
            drawBox(card,rare?opt.bgHex:'#31243f',249,initial?'#997787':opt.borderHex,rare?3:1.8,18);
            const x=rows?-237:0,y=rows?0:113;
            const art=createUINode('Emblem',card,128,128,x,y);
            cardLight(art,opt.borderHex,rows?140:194);
            const perk=opt.perk?.id||'';
            if(opt.weaponId)chapterIcon(art,opt.weaponId,rows?121:184);
            else if(perk in relics)crest(art,'relic_'+relics[perk],106);
            else chapterIcon(art,opt.blCard?'blood':perk==='perk_stealth'?'item_smoke':perk==='perk_void_bag'?'crate':'compass',100);
            const tag=opt.tagText.replace(/^⚡羁绊·/,'激活羁绊 · ').replace(/^🧬 */,'');
            const desc=opt.desc.replace(/^激活【.*?】\n/,'').replace(/^🔴/,'');
            if(rows)ink(card,tag,-6,55,21,315,opt.borderHex,'sans','left');
            ink(card,opt.title,rows?-6:0,rows?12:-5,rows?28:27,rows?315:182,'#ffe5ac','serif',rows?'left':'center');
            createLabel(desc,card,rows?22:24,'#ecdfef',rows?315:178,78,rows?-6:0,rows?-46:-80,rows?'left':'center',true);
            const pick=createUINode('Pick',card,rows?131:164,74,rows?222:0,rows?0:-172);
            enamel(pick,rows?131:164,74,true);
            ink(pick,tag==='首章推荐'?'推荐选择':'选择',0,0,25,126);
        });
        if(!initial){
            const tool=(id:string,label:string,x:number,available:boolean,fn:()=>void)=>{
                const n=action(panel,id,294,87,x,-361,()=>{if(available)finish(fn)});
                if(available)enamel(n,294,87);
                else drawBox(n,'#2b233a',255,'#58445d',2,24);
                ink(n,label,0,0,23,269,available?'#ffebcb':'#978fa8','sans');
            };
            tool('Refresh',canRefresh?'刷新卡牌 1/1':'刷新已用完 0/1',-156,canRefresh,onRefresh);
            tool('TakeAll',canTakeAll?'我全都要 1/1':'本局已全拿 0/1',156,canTakeAll,()=>onPick(options));
        }
        return modal;
    }

    /** 只有确认后才会消耗大红，取消返回原浮层。 */
    public static confirmFusion(parent: Node, lootId: string, wid: string, confirm: () => void): void {
        const modal = createItemModal(parent, 'FusionConfirmation');
        const panel = createUINode('Panel', modal, 620, 406, 0, 0);
        drawBox(panel, '#211222', 255, '#df8365', 3, 18);
        const weapon = getWeaponById(wid);
        const overload = SaveManager.inst.data.weaponGodForge[wid] > 0;
        createLabel('消耗 ' + getLootById(lootId).name + ' ×1', panel, 26, '#fde047', 580, 48, 0, 154, 'center', true);
        createLabel(weapon.name + (overload ? ' · 禁忌超载' : ' · 神话觉醒'), panel, 24, '#ff9c9c', 580, 44, 0, 97, 'center', true);
        createLabel(overload ? '强化攻击、攻速与撤离速度' : weapon.mythicSkillDesc, panel, 18, '#f4e3d6', 560, 72, 0, 33, 'center');
        createLabel('仅本局生效，消耗后无法找回。\n这件大红不计入携红撤离试炼。', panel, 20, '#ffdfbd', 560, 68, 0, -51, 'center');
        createButton('取消', panel, 240, 66, -135, -140, () => { modal.active = false; modal.destroy(); }, '#27272a', '#71717a', '#ffffff', 21);
        createButton('确认消耗', panel, 240, 66, 135, -140, () => {
            if (!modal.active) return;
            modal.active = false;
            modal.destroy();
            confirm();
        }, '#9f1239', '#ff4d6d', '#ffffff', 21);
    }

    /** 未装备月神弓时，仅解释本局升级是否还可能获得它。 */
    public static treeHeartFusionLimit(lootId: string, equippedCount: number): string {
        if (lootId !== 'red_tree_heart') return '';
        const save = SaveManager.inst.data;
        const wid = getLootById(lootId).fuseWeaponId!;
        if (!save.unlockedWeapons.includes(wid) || (save.mainWeaponId !== wid && !save.subWeaponPool.includes(wid)))
            return '月神弓不在本局卡池';
        return equippedCount >= 4 ? '武器槽已满' : '';
    }

    public static showBigRedTutorialModal(
        parent: Node,
        lootId: string,
        weaponId: string | null,
        protectedItem: boolean,
        targetWeaponName: string,
        onFuseNow: () => void,
        onKeepForGodForge: () => void,
        fusionLimit = '',
        forest = false,
    ): Node {
        const cfg = getLootById(lootId);
        const canFuseNow = !!weaponId;
        const modal = createItemModal(parent, 'BigRedTutorialModal');
        const panel = createUINode('Panel', modal, 670, 860, 0, 0);
        drawBox(panel, forest?'#25172c':'#1a0a12', 252, forest?'#dfad69':'#ff3b4e', 4, 22);

        createLabel(forest?'发现神话圣物':'🔴 发现暗黑神话大红！', panel, 32, forest?'#ffd0ad':'#ff4d6d', 620, 44, 0, 385, 'center', true);
        if (!forest || !chapterIcon(panel,cfg.id,92,-235,310))
            SpriteLoader.createSpriteNode(cfg.id, panel, 96, 96, -235, 318);
        createLabel(`【${cfg.name}】  估值：${formatGold(cfg.value)} 金币`, panel, 24, '#fde047', 480, 38, 45, 332, 'left', true);
        createLabel(protectedItem ? '已放入魔匣，阵亡保留' : '当前在背包，阵亡会掉落', panel, 19, '#d4d4d8', 480, 30, 45, 299, 'left');
        if (cfg.carryEffect) createLabel('携带 · ' + cfg.carryEffect, panel, 19, '#b8e8d3', 493, 28, 52, 266, 'left');

        // 左侧卡片：局内融合
        const leftCard = createUINode('LeftCard', panel, 295, 420, -158, 30);
        drawBox(leftCard, '#2d0c16', 245, '#ff4d6d', 3, 16);
        const missingBow = cfg.id === 'red_tree_heart' && !canFuseNow;
        const subtitle = fusionLimit ? '【本局无法融合】' : missingBow ? '【需先装备月神弓】' : '【当场觉醒 · 横扫全场】';
        createLabel(missingBow ? '融合条件' : forest?'局内融合':'🔥 选项一：局内融合', leftCard, 25, '#ff8095', 270, 38, 0, 168, 'center', true);
        createLabel(subtitle, leftCard, 19, '#fde047', 270, 30, 0, 128, 'center', true);
        createLabel(
            fusionLimit ? `对应武器\n【${targetWeaponName}】\n\n可查看武器效果\n\n不会消耗圣物` :
            `消耗【${cfg.name}】\n\n本局强化【${targetWeaponName}】\n\n解锁神话或超载形态\n\n仅本局生效`,
            leftCard,
            forest?21:18,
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
        createLabel(missingBow || forest ? '保留带出' : '⚒️ 选项二：带出神铸', rightCard, 25, '#fde047', 270, 38, 0, 168, 'center', true);
        createLabel(forest?'撤离后可用于神铸':'【永久神装 · 永不掉落】', rightCard, 19, '#34d399', 270, 30, 0, 128, 'center', true);
        createLabel(
            `携大红成功撤离\n才计入章节试炼\n\n魔匣内阵亡保留\n\n可在圣物熔炉神铸\n【${targetWeaponName}】\n\n解锁神话外观与词条`,
            rightCard,
            forest?21:18,
            '#f4f4f5',
            262,
            260,
            0,
            -28,
            'center',
        );

        const choiceHint = fusionLimit ? fusionLimit + '，可保留带回学院神铸'
            : canFuseNow ? '保留后，本局仍可在背包融合' : '尚未装备' + targetWeaponName + '，本局获得后可在背包融合';
        createLabel(choiceHint, panel, forest?20:18, forest?'#e9d6c2':'#a1a1aa', 620, 30, 0, -215, 'center');

        createButton(
            canFuseNow ? (forest?'立即融合':'🔥 立即局内融合！') : '查看对应武器',
            panel,
            285,
            72,
            -155,
            -295,
            () => {
                if (!weaponId) {
                    const detail = createModalBackdrop(parent, 'WeaponInfo');
                    const box = createUINode('Panel', detail, 570, 350, 0, 0);
                    drawBox(box, '#211222', 255, '#df8365', 3, 18);
                    const w = getWeaponById(cfg.fuseWeaponId!);
                    createLabel(w.name, box, 26, '#fde047', 520, 50, 0, 118, 'center', true);
                    createLabel(w.theme + '\n' + w.mythicSkillDesc, box, 19, '#f4e3d6', 510, 140, 0, 10, 'center');
                    createButton('返回选择', box, 240, 60, 0, -112, () => detail.destroy(), '#27272a', '#71717a', '#ffffff', 21);
                    return;
                }
                BattleOverlays.confirmFusion(parent, lootId, weaponId, () => {
                    modal.destroy();
                    onFuseNow();
                });
            },
            canFuseNow ? '#9f1239' : '#27272a',
            canFuseNow ? '#ff4d6d' : '#52525b',
            '#ffffff',
            22,
        );

        createButton(
            '保留圣物',
            panel,
            285,
            72,
            155,
            -295,
            () => {
                modal.destroy();
                onKeepForGodForge();
            },
            forest?'#90440e':'#1d4ed8',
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
        onPickupBigRed?: (inst: BagItemInstance) => boolean,
        chapterGoalValue = 0,
        bonusGold = 0,
        forest=false,
    ): Node {
        const modal = createItemModal(parent, 'BagModal');
        const handleRedPickup = (inst: BagItemInstance): boolean => {
            if (!onPickupBigRed?.(inst)) return false;
            modal.destroy();
            return true;
        };
        let selectedUid: string | null = bag.items.length > 0 ? bag.items[0].uid : null;
        let selectedGroundId: number | null = !selectedUid && nearbyGroundLoots.length > 0 ? nearbyGroundLoots[0].id : null;

        // R 在拖动时只旋转预览，松手才交给原放置规则；中断不会改变背包。
        let rotating:Node|null=null;
        const dragTarget=(node:Node|null)=>{rotating=node};
        modal.on('rotate-selected',()=>{
            if(rotating){rotating.emit('rotate-preview');return}
            if(!selectedUid)return;
            onToast(bag.rotateItem(selectedUid).msg);
            render();
        });
        const panel = createUINode('BagPanel', modal, 670, 1080, 0, 0);
        drawBox(panel, forest?'#1b172b':'#120f1c', 252, forest?'#d0a068':'#d4af37', 3, 20);

        if(forest)workshopPanel(panel,'appraisal');
        const contentRoot = createUINode('Content', panel, 650, 1060, 0, 0);

        const render = () => {
            rotating=null;
            if (forest) contentRoot.destroyAllChildren();
            else contentRoot.removeAllChildren();

            // 标题栏与智能工具栏（大红一键入匣含脚下大红 + 智能换高价 + 一键排序 + 估值预估）
            const vb = bag.getValueBreakdown();
            const nearGroundReds = nearbyGroundLoots.filter(gl => getLootById(gl.lootId).isBigRed);
            const redActionCount = vb.unprotectedRedCount + nearGroundReds.length;
            if (forest) {
                ink(contentRoot,'探险背包',-192,493,34,222,'#ffe2a0','serif','left');
                chapterIcon(contentRoot,'coin',41,34,494);
                createLabel(vb.totalVal.toLocaleString(),contentRoot,30,'#ffdd91',205,44,155,494,'right',true);
            } else createLabel(`🎒 总估值 💰${vb.totalVal.toLocaleString()}`, contentRoot, 22, '#fde047', 235, 34, -198, 496, 'left', true);
            createButton(
                forest?'大红入匣'+(redActionCount?' '+redActionCount:''):redActionCount > 0 ? `🔴大红入匣(${redActionCount})` : '🔴大红入匣',
                contentRoot,
                forest?194:134,
                forest?66:36,
                forest?-208:-4,
                forest?-114:496,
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
                            ? `🔴 已拾取脚下 ${groundRedCount} 件大红！${r.moved > 0 ? `（另保护包内 ${r.moved} 件）` : ''}`
                            : r.msg,
                    );
                    render();
                    if (bigRedPicked) handleRedPickup(bigRedPicked);
                },
                redActionCount > 0 ? '#9f1239' : forest?'#39273f':'#1f2937',
                redActionCount > 0 ? '#fde047' : forest?'#bd946d':'#52525b',
                '#ffffff',
                forest?22:15,
            );
            createButton(forest?'高价替换':'⚡智能换高价', contentRoot, forest?194:122, forest?66:36, forest?0:128, forest?-114:496, () => {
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
                    onToast(`智能换装完成：换入 ${swapped} 件，净增估值 +${formatGold(totalGain)}！`);
                    render();
                    if (bigRedPicked) handleRedPickup(bigRedPicked);
                } else {
                    onToast('当前背包估值已优于脚下所有战利品！');
                    render();
                }
            }, forest?'#452942':'#0f766e', forest?'#d4a66e':'#5eead4', forest?'#ffeac6':'#ecfdf5', forest?22:15);
            createButton(forest?'价值排序':'✨价值排序', contentRoot, forest?194:92, forest?66:36, forest?208:224, forest?-114:496, () => {
                const sr = bag.autoSortAll();
                onToast(sr.msg);
                render();
            }, forest?'#39273f':'#1e293b', forest?'#bd946d':'#60a5fa', forest?'#ffeac6':'#e0f2fe', forest?22:14);
            createButton(forest?'×':'✖', contentRoot, forest?48:44, forest?52:36, 294, 496, () => {
                modal.destroy();
                onClose();
            }, forest?'#312138':'#450a0a', forest?'#cc9f6e':'#f87171', '#fecaca', forest?29:18);

            // 详细价值预估条（魔匣保底 / 阵亡风险 / 章节解锁目标进度）
            const projected = vb.totalVal + bonusGold;
            const goalPct = chapterGoalValue > 0 ? Math.min(100, Math.floor((projected / chapterGoalValue) * 100)) : 0;
            const goalStr = chapterGoalValue > 0 ? (projected >= chapterGoalValue ? ` ｜ 估值已够，待撤离` : ` ｜ 单局带出${goalPct}%`) : '';
            if (forest) {
                const hint=goalPct===100?'估值已够，待撤离':'预计带出 '+projected.toLocaleString()+' / '+chapterGoalValue.toLocaleString();
                createLabel(hint,contentRoot,21,'#f1dfcb',326,34,-142,439,'left',true);
                const track=createUINode('Goal',contentRoot,198,12,141,439);
                const bar=drawBox(track,'#100d20',255,'#8e6b57',1,6);
                if(goalPct>0) {
                    bar.fillColor=hexColor(goalPct===100?'#6ce4be':'#efb657');
                    bar.roundRect(-98,-5,196*goalPct/100,10,Math.min(5,.98*goalPct));bar.fill();
                }
                createLabel(goalPct+'%',contentRoot,21,'#ffe7ba',68,34,278,439,'center',true);
            } else createLabel(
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
            const safeHeaderY = forest?386:436;
            // 首章与 Web 使用同一阅读顺序，主包在左，保底区在右。两区之间留出拖拽容差。
            const safeX=204,mainX=-111;
            const fuseReadyItem = bag.items.find(it => {
                const c = getLootById(it.lootId);
                return c.isBigRed && c.fuseWeaponId && (c.fuseWeaponId === 'ALL' ? equippedWeaponIds.length > 0 : equippedWeaponIds.indexOf(c.fuseWeaponId) !== -1);
            });
            if (forest) {
                chapterIcon(contentRoot,'safe',36,131,safeHeaderY);
                createLabel('魔匣  '+vb.usedSafe+'/'+vb.capSafe,contentRoot,22,'#98f4d5',170,34,238,safeHeaderY,'left',true);
            } else createLabel(`🔒 安全魔匣 (${bag.safeCols}×${bag.safeRows} · 拖入不掉)`, contentRoot, 18, '#34d399', fuseReadyItem ? 390 : 580, 26, fuseReadyItem ? -105 : -15, safeHeaderY, 'left', true);
            if (fuseReadyItem) {
                const fc = getLootById(fuseReadyItem.lootId);
                const fWid = fc.fuseWeaponId === 'ALL' ? equippedWeaponIds[0] : (fc.fuseWeaponId || equippedWeaponIds[0]);
                createButton(
                    forest?'立即融合':'🔥 大红立即融合',
                    contentRoot,
                    188,
                    forest?56:28,
                    205,
                    forest?-25:safeHeaderY,
                    () => {
                        selectedUid = fuseReadyItem.uid;
                        selectedGroundId = null;
                        BattleOverlays.confirmFusion(parent, fc.id, fWid, () => {
                            modal.destroy();
                            onFuseBigRed(fuseReadyItem, fWid);
                        });
                    },
                    '#9f1239',
                    '#fde047',
                    '#ffffff',
                    forest?21:14,
                );
            }

            const safeCell = forest?Math.min(94,Math.floor(198/bag.safeCols),Math.floor(230/bag.safeRows)):Math.min(58, Math.floor(540 / Math.max(bag.safeCols, 3)), Math.floor(175 / Math.max(bag.safeRows, 2)));
            const safeOriginX = (forest?safeX:0)-((bag.safeCols * safeCell) / 2);
            const safeTopY = safeHeaderY - (forest?26:18);
            drawGridSlots(contentRoot, bag.safeCols, bag.safeRows, safeOriginX, safeTopY, safeCell, '#0f291e', '#34d399');

            // 2. 主探险背包区域
            const mainHeaderY = forest?safeHeaderY:safeTopY - bag.safeRows * safeCell - 16;
            if (forest) {
                createLabel('背包',contentRoot,23,'#ffe3b7',160,36,-218,mainHeaderY,'left',true);
                createLabel(vb.usedMain+'/'+vb.capMain+' 格',contentRoot,21,'#eaddea',155,34,0,mainHeaderY,'right',true);
                const y=safeTopY-safeCell*bag.safeRows;
                createLabel('保底 '+formatGold(vb.safeVal)+' 金',contentRoot,21,'#95ebc9',225,33,safeX,y-22,'center',true);
                createLabel('阵亡不掉落',contentRoot,19,'#b7d4d3',208,30,safeX,y-53,'center');
                createLabel('阵亡损失 '+formatGold(vb.riskVal)+' 金',contentRoot,20,'#ffb5a6',225,31,safeX,y-89,'center',true);
            } else createLabel(`📦 探险背包 (${bag.mainCols}×${bag.mainRows} · 按住拖拽移动/替换)`, contentRoot, 18, '#cbd5e1', 580, 26, -15, mainHeaderY, 'left', true);

            const groundTrayCenterY = -224;
            const groundTrayTopY = groundTrayCenterY + 58;
            const availMainH = Math.max(170, mainHeaderY - 18 - (groundTrayTopY + 14));
            const mainCell = forest?Math.min(94,Math.floor(388/bag.mainCols),Math.floor(426/bag.mainRows)):Math.min(58, Math.floor(580 / Math.max(bag.mainCols, 4)), Math.floor(availMainH / Math.max(bag.mainRows, 5)));
            const mainOriginX = (forest?mainX:0)-((bag.mainCols * mainCell) / 2);
            const mainTopY = mainHeaderY - (forest?26:18);
            drawGridSlots(contentRoot, bag.mainCols, bag.mainRows, mainOriginX, mainTopY, mainCell, forest?'#2b233e':'#1c192b', forest?'#736080':'#475569');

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

            const handleDropBagItem = (it: BagItemInstance, px: number, py: number, rotated:boolean) => {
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
                        onToast(`已将【${getLootById(rem.lootId).name}】放到脚下地面（不会消失）`);
                    }
                    render();
                    return;
                }
                const target = hitGrid(px, py, rotated?it.h:it.w, rotated?it.w:it.h);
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
                    onToast(`已换入【${cfg.name}】，原【${droppedNames.join('、')}】已放到地面！`);
                } else {
                    onToast(targetSafe ? `已拖入安全魔匣【${cfg.name}】` : `已拾取【${cfg.name}】`);
                }
                if (cfg.isBigRed && handleRedPickup(res.added)) return;
                render();
            };

            for (const it of bag.items.filter(i => i.inSafeBox)) {
                drawBagItemTile(contentRoot, it, safeOriginX, safeTopY, safeCell, it.uid === selectedUid, () => {
                    selectedUid = it.uid;
                    selectedGroundId = null;
                    render();
                }, (px, py, rotated) => handleDropBagItem(it, px, py,rotated),forest,dragTarget);
            }
            for (const it of bag.items.filter(i => !i.inSafeBox)) {
                drawBagItemTile(contentRoot, it, mainOriginX, mainTopY, mainCell, it.uid === selectedUid, () => {
                    selectedUid = it.uid;
                    selectedGroundId = null;
                    render();
                }, (px, py, rotated) => handleDropBagItem(it, px, py,rotated),forest,dragTarget);
            }

            // 3. 附近地面战利品托盘（可拖入背包替换 / 背包物品拖至此区丢到地面）
            const groundBox = createUINode('GroundTray', contentRoot, 610, 114, 0, groundTrayCenterY);
            drawBox(groundBox, '#120d1d', 240, '#a17a3b', 2, 12);
            createLabel(
                forest?`附近地面 · ${nearbyGroundLoots.length} 件   ${nearbyGroundLoots.length>5?'显示前 5 件':''}`:
                `📍 附近地面战利品 (${nearbyGroundLoots.length}件) · 点击选中拾取/替换，或拖拽入包`,
                groundBox,
                forest?20:16,
                '#fde047',
                584,
                24,
                0,
                40,
                'left',
                true,
            );
            if (nearbyGroundLoots.length === 0) {
                createLabel('脚下暂无战利品 · 将背包物品拖到此处可放到地面', groundBox, forest?19:16, forest?'#c1b7cb':'#94a3b8', 560, 32, 0, -10, 'center');
            } else {
                const showList = nearbyGroundLoots.slice(0, 5);
                showList.forEach((gl, idx) => {
                    const cfg = getLootById(gl.lootId);
                    const rCol = RARITY_COLORS[cfg.rarity];
                    const chipX = -236 + idx * 118;
                    const chip = createUINode('GChip_' + gl.id, groundBox, 110, 68, chipX, -14);
                    drawBox(chip, cfg.isBigRed ? '#4f0a1c' : '#21192e', 245, gl.id === selectedGroundId ? '#ffffff' : rCol, gl.id === selectedGroundId ? 3 : 2, 8);
                    if(forest){
                        if(!chapterIcon(chip,cfg.id,29,-37,14))createLabel(cfg.iconText,chip,16,rCol,27,25,-37,14);
                        createLabel(cfg.name,chip,16,rCol,72,32,15,14,'center',true);
                    } else createLabel(`${cfg.iconText}${cfg.name.slice(0, 4)}`, chip, 14, rCol, 102, 24, 0, 14, 'center', true);
                    createLabel(forest?`${formatGold(cfg.value)} · ${cfg.w}×${cfg.h}`:`💰${formatGold(cfg.value)} ${cfg.w}×${cfg.h}`, chip, forest?16:12, '#fef08a', 102, 20, 0, -14, 'center');

                    let dragStartX = 0;
                    let dragStartY = 0;
                    let moved = false;
                    const origPos = chip.position.clone();
                    chip.on('rotate-preview',()=>{
                        if(moved && cfg.w!==cfg.h)chip.angle=chip.angle?0:90;
                    });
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
                            dragTarget(chip);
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
                            render();
                            return;
                        }
                        const loc = ev.getUILocation();
                        const px = chipX + (loc.x - dragStartX);
                        const py = groundTrayCenterY - 14 + (loc.y - dragStartY);
                        const target = hitGrid(px, py, chip.angle?cfg.h:cfg.w,chip.angle?cfg.w:cfg.h);
                        if (target) {
                            handlePlaceGround(gl, target.inSafe, target.gx, target.gy, target.uw, target.uh);
                        } else {
                            chip.setParent(groundBox);
                            chip.setPosition(origPos);
                            render();
                        }
                    };
                    chip.on(Node.EventType.TOUCH_END, endGroundDrag);
                    chip.on(Node.EventType.TOUCH_CANCEL, () => {
                        if (!moved) return;
                        dragTarget(null);
                        chip.angle=0;
                        moved = false;
                        chip.setParent(groundBox);
                        chip.setPosition(origPos);
                    });
                });
            }

            // 4. 底部选中物品详情与操作栏
            const detailBox = createUINode('DetailBox', contentRoot, 610, 175, 0, -398);
            drawBox(detailBox, '#1c1629', 245, '#85667c', 2, 14);
            const detailTitle=(cfg:ReturnType<typeof getLootById>,w:number,h:number,ground=false)=>{
                const color=RARITY_COLORS[cfg.rarity];
                const prefix=ground?'地面 · ':'';
                if(!chapterIcon(detailBox,cfg.id,38,-272,58))createLabel(cfg.iconText,detailBox,18,color,36,32,-272,58);
                createLabel(prefix+'['+RARITY_NAMES[cfg.rarity]+'] '+cfg.name+'  '+w+'×'+h,detailBox,22,
                    cfg.isBigRed?'#ffa2a4':color,390,34,-50,58,'left',true);
                crest(detailBox,'coin',30,171,58);
                ink(detailBox,formatGold(cfg.value),240,58,22,100,'#ffde96','sans','right');
            };

            const describe = (cfg: ReturnType<typeof getLootById>, ground = false) => {
                const effect = cfg.carryEffect;
                const tip = ground && !effect ? ' · 可拾取、替换或拖入背包' : '';
                createLabel(cfg.desc + tip, detailBox, 19, '#d4d4d8', 575, effect ? 27 : 40, 0, effect ? 27 : 14, 'left');
                if (effect) createLabel('携带 · ' + effect, detailBox, 21, '#b8e8d3', 575, 29, 0, -3, 'left', true);
            };
            const sel = selectedUid ? bag.items.find(i => i.uid === selectedUid) : null;
            const selGround = !sel && selectedGroundId !== null ? nearbyGroundLoots.find(g => g.id === selectedGroundId) : null;
            if (!sel && !selGround) {
                createLabel('按住物品拖拽即可移动、跨区、互换或丢到地面', detailBox, 19, '#94a3b8', 560, 40, 0, 0, 'center');
            } else if (sel) {
                const cfg = getLootById(sel.lootId);
                detailTitle(cfg,sel.w,sel.h);
                describe(cfg);

                createButton(
                    sel.inSafeBox ? '移出魔匣' : forest?'放入魔匣':'🔒 塞入魔匣',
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
                    '#233e39',
                    '#76b59e',
                    '#ecfdf5',
                    forest?20:17,
                );

                createButton(
                    forest?'旋转':'🔄 旋转',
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
                    sel.w !== sel.h ? '#39273f' : '#27272a',
                    sel.w !== sel.h ? '#bd946d' : '#52525b',
                    sel.w !== sel.h ? '#e0f2fe' : '#94a3b8',
                    forest?20:17,
                );

                createButton(
                    forest?'放到地面':'📤 丢到地面',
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
                            onToast(`已将【${cfg.name}】放到脚下地面（不会消失）`);
                        }
                        render();
                    },
                    '#432332',
                    '#c5857a',
                    '#ffc7b0',
                    forest?20:17,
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
                    const limit = matchWeaponId ? '' : BattleOverlays.treeHeartFusionLimit(cfg.id, equippedWeaponIds.length);
                    const labelText = matchWeaponId ? '局内融合觉醒' : limit ? '本局无法融合' : '需装备对应武器';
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
                                onToast(limit ? limit + '，可带回学院神铸' : `需先在局内三选一装备【${targetW}】，或带回学院永久神铸！`);
                                return;
                            }
                            BattleOverlays.confirmFusion(parent, cfg.id, matchWeaponId, () => {
                                modal.destroy();
                                onFuseBigRed(sel, matchWeaponId);
                            });
                        },
                        !matchWeaponId ? '#27272a' : '#9f1239',
                        !matchWeaponId ? '#52525b' : '#fde047',
                        '#ffffff',
                        forest?20:17,
                    );
                }
            } else if (selGround) {
                const cfg = getLootById(selGround.lootId);
                detailTitle(cfg,cfg.w,cfg.h,true);
                const plan = bag.findBestReplacement(selGround.lootId);
                const gainTag = plan
                    ? (plan.direct ? ` (+${formatGold(cfg.value)})` : plan.netGain >= 0 ? ` (+${formatGold(plan.netGain)})` : ` (-${formatGold(-plan.netGain)})`)
                    : '';
                describe(cfg, true);

                createButton('拾取入包', detailBox, 250, 48, -145, -46, () => {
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
                    onToast(`已拾取【${cfg.name}】`);
                    if (cfg.isBigRed && handleRedPickup(added)) return;
                    render();
                }, '#233e39', '#76b59e', '#ecfdf5', 20);

                createButton(`一键替换${gainTag}`, detailBox, 250, 48, 145, -46, () => {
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
                }, '#552d40', '#d4a66e', '#ffeac6', 20);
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
        forest?: {
            chapterId:number; credited:number; totalVal:number; redCount:number; unidCount:number;
            doneTrials:number; trialTip:string; best:number; goal:number; boss:boolean; red:boolean;
        },
    ): Node {
        const modal = createModalBackdrop(parent, 'SettlementModal');
        const panel = createUINode('SettlePanel', modal, 640, 740, 0, 0);
        if(forest){
            drawBox(panel,success?'#18182c':'#231328',253,success?'#e0b06b':'#c97971',3,21);
            nightPanel(panel);
            chapterIcon(panel,success?'compass':'boss',74,-130,297);
            ink(panel,success?'撤离成功':'撤离失败',30,300,40,280,success?'#ffe29e':'#ffada8');
        } else drawBox(panel, success ? '#0e1f1a' : '#210c12', 252, success ? '#fbbf24' : '#f43f5e', 4, 22);

        if(!forest)createLabel(
            success ? '🏆 撤离成功' : '💀 撤离失败',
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
        if(forest) {
            const {credited,totalVal,redCount,unidCount,best,goal,boss,red,doneTrials,trialTip}=forest;
            createLabel(summaryLines[0],panel,21,'#e4caaf',570,38,0,239,'center',true);
            const heading=createUINode('ValueSummary',panel,574,146,0,139);
            const frame=drawBox(heading,'#302237',248,'#bd9061',2,15);
            frame.fillColor=hexColor('#b08466',165);
            frame.rect(-1,-22,2,80);frame.fill();
            createLabel(success?'带出总值':'保留总值',heading,20,'#e9d8d3',250,30,-142,43,'center',true);
            createLabel('金币入账',heading,20,'#e9d8d3',250,30,142,43,'center',true);
            createLabel(totalVal.toLocaleString(),heading,34,'#fff2d0',264,46,-142,4,'center',true);
            chapterIcon(heading,'coin',37,44,5);
            createLabel('+'+credited.toLocaleString(),heading,32,'#ffd888',212,46,161,4,'center',true);
            crest(heading,'ruby',43,-199,-45);
            createLabel('大红 ×'+redCount,heading,22,redCount?'#ffb4a4':'#d0bec6',190,34,-77,-45,'left',true);
            chapterIcon(heading,'loot_unid_chest',42,56,-45);
            createLabel('待鉴定匣 ×'+unidCount,heading,22,unidCount?'#ffdfa1':'#d0bec6',184,34,174,-45,'left',true);
            createLabel('第'+forest.chapterId+'章试炼  '+doneTrials+'/3',panel,23,'#ffd58e',170,36,-199,38,'left',true);
            createLabel(trialTip,panel,20,'#e6d2c9',400,34,83,38,'right');
            const trial=(icon:string,name:string,value:string,done:boolean,y:number)=>{
                if(icon==='ruby')crest(panel,icon,32,-268,y);else chapterIcon(panel,icon,32,-268,y);
                createLabel(name,panel,21,'#f7e3d3',236,32,-127,y,'left',true);
                createLabel(value,panel,21,done?'#90efc7':'#eed2a5',304,32,130,y,'right',true);
            };
            trial('cup','单局最高带出',best.toLocaleString()+' / '+goal.toLocaleString(),best>=goal,0);
            trial('boss','击败领主后撤离',boss?'已达成':'待完成',boss,-36);
            trial('ruby','携本章大红撤离',red?'已达成':'待完成',red,-72);
            const extra=summaryLines.slice(3).map(line=>line.replace(/^(🎖️|🎓|⚡|🎉|🔒|🔓|🛡️) */u,'').replace('💎','钻石'));
            const lower=success||!canAdRescue?-248:-166;
            createLabel(extra.join('\n'),panel,20,'#ffdcac',566,-96-lower,0,(lower-96)/2,'center');
        } else createLabel(bodyText, panel, 24, '#f4f4f5', 570, 416, 0, 39, 'left');

        if (!success && canAdRescue) {
            createButton(
                '抢救最贵 1 件，不复活（激励）',
                panel,
                520,
                68,
                0,
                -210,
                () => {
                    modal.destroy();
                    onAdRescue();
                },
                forest?'#6c2c3d':'#581c87',
                '#fde047',
                '#fef08a',
                22,
            );
        }

        const back=action(panel,'BackToAcademy',442,86,0,-298,()=>{
            modal.destroy();
            onReturnAcademy();
        });
        enamel(back,442,86,true);
        ink(back,'返回魔法学院',0,0,28,409);
        return modal;
    }
}

/** 中断时撤销按压和拖动，屏蔽恢复后迟到的移动、抬指事件。 */
function createItemModal(parent: Node, name: string): Node {
    const modal = createModalBackdrop(parent, name);
    const presses = new Map<number, Node>();
    const capture = (event: EventTouch) => {
        const id = event.getID();
        if (event.type === Node.EventType.TOUCH_START) {
            presses.set(id, event.target as Node);
        } else if (presses.get(id) !== event.target) {
            event.propagationStopped = true;
        } else if (event.type !== Node.EventType.TOUCH_MOVE) {
            presses.delete(id);
        }
    };
    const interrupt = () => {
        for (const target of presses.values()) {
            if (target.isValid) target.emit(Node.EventType.TOUCH_CANCEL);
        }
        presses.clear();
    };
    for (const type of [Node.EventType.TOUCH_START, Node.EventType.TOUCH_MOVE, Node.EventType.TOUCH_END, Node.EventType.TOUCH_CANCEL]) {
        modal.on(type, capture, modal, true);
    }
    modal.on(Node.EventType.SIZE_CHANGED, interrupt);
    game.on(Game.EVENT_HIDE, interrupt);
    modal.once(Node.EventType.NODE_DESTROYED, () => game.off(Game.EVENT_HIDE, interrupt));
    return modal;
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
    onDragEnd: (localX: number, localY: number, rotated:boolean) => void,
    forest:boolean,
    dragTarget:(node:Node|null)=>void,
) {
    const cfg = getLootById(it.lootId);
    const w = it.w * cell - 6;
    const h = it.h * cell - 6;
    const cx = originX + (it.x + it.w / 2) * cell;
    const cy = topY - (it.y + it.h / 2) * cell;
    const rCol = RARITY_COLORS[cfg.rarity];

    const tile = createUINode('Item_' + it.uid, parent, w, h, cx, cy);
    drawBox(tile, cfg.isBigRed ? '#4c0519' : '#262138', 245, isSelected ? '#ffffff' : rCol, isSelected ? 3.5 : 2, 8);
    if (forest) {
        if (!chapterIcon(tile,cfg.id,Math.min(w-4,h-19),0,9))
            createLabel(cfg.iconText,tile,18,rCol,w-6,26,0,8,'center',true);
        if(cfg.isBigRed||cfg.rarity==='gold') {
            createLabel(cfg.isBigRed?'✦':'◆',tile,17,'#ffe5ad',24,24,-w/2+11,h/2-11,'center',true);
        }
    } else if (cfg.isBigRed) {
        const iconSz = Math.max(30, Math.min(w, h) - 22);
        SpriteLoader.createSpriteNode(cfg.id, tile, iconSz, iconSz, 0, 8);
    } else {
        createLabel(cfg.iconText, tile, it.w >= 2 ? 22 : 18, rCol, w - 6, 26, 0, h >= 80 ? 10 : 5, 'center', true);
    }
    createLabel(formatGold(cfg.value), tile, forest?19:13, '#fef08a', w - 4, forest?26:18, 0, -h / 2 + (forest?14:10), 'center');

    tile.on('rotate-preview',()=>{
        if(moved && it.w!==it.h)tile.angle=tile.angle?0:90;
    });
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
            dragTarget(tile);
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
        onDragEnd(cx + (loc.x - startX), cy + (loc.y - startY),!!tile.angle);
    };
    tile.on(Node.EventType.TOUCH_END, finishDrag);
    tile.on(Node.EventType.TOUCH_CANCEL, () => {
        moved = false;
        dragTarget(null);
        tile.angle=0;
        tile.setPosition(cx, cy, 0);
    });
}
