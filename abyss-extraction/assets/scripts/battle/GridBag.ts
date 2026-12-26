import { LootConfig, getLootById } from '../config/GameConfig';

export interface BagItemInstance {
    uid: string;
    lootId: string;
    x: number;
    y: number;
    w: number;
    h: number;
    inSafeBox: boolean;
}

export class GridBag {
    public mainCols: number;
    public mainRows: number;
    public safeCols: number;
    public safeRows: number;
    public items: BagItemInstance[] = [];
    private _uidCounter = 1;

    constructor(mainCols: number, mainRows: number, safeCols: number, safeRows: number) {
        this.mainCols = mainCols;
        this.mainRows = mainRows;
        this.safeCols = safeCols;
        this.safeRows = safeRows;
    }

    /** 局内【虚空行囊】临时扩充一行 (+4/+5 格) */
    public expandOneRow(): void {
        this.mainRows += 1;
    }

    private isAreaFree(inSafe: boolean, x: number, y: number, w: number, h: number, ignoreUid?: string): boolean {
        const cols = inSafe ? this.safeCols : this.mainCols;
        const rows = inSafe ? this.safeRows : this.mainRows;
        if (x < 0 || y < 0 || x + w > cols || y + h > rows) return false;

        for (const it of this.items) {
            if (it.inSafeBox !== inSafe) continue;
            if (ignoreUid && it.uid === ignoreUid) continue;
            const overlap = !(x + w <= it.x || it.x + it.w <= x || y + h <= it.y || it.y + it.h <= y);
            if (overlap) return false;
        }
        return true;
    }

    private findSlot(inSafe: boolean, w: number, h: number, ignoreUid?: string): { x: number; y: number; w: number; h: number } | null {
        const cols = inSafe ? this.safeCols : this.mainCols;
        const rows = inSafe ? this.safeRows : this.mainRows;
        // 尝试原方向
        for (let y = 0; y <= rows - h; y++) {
            for (let x = 0; x <= cols - w; x++) {
                if (this.isAreaFree(inSafe, x, y, w, h, ignoreUid)) {
                    return { x, y, w, h };
                }
            }
        }
        // 尝试旋转 90°
        if (w !== h) {
            for (let y = 0; y <= rows - w; y++) {
                for (let x = 0; x <= cols - h; x++) {
                    if (this.isAreaFree(inSafe, x, y, h, w, ignoreUid)) {
                        return { x, y, w: h, h: w };
                    }
                }
            }
        }
        return null;
    }

    /** 尝试将战利品放入背包（大红或未鉴定圣物匣优先塞进安全魔匣，放不下再放主背包） */
    public tryAddLoot(lootId: string, preferSafeBox = false): BagItemInstance | null {
        const cfg: LootConfig = getLootById(lootId);
        if (preferSafeBox || cfg.isBigRed || cfg.isUnidentified) {
            const safeSlot = this.findSlot(true, cfg.w, cfg.h);
            if (safeSlot) {
                const inst: BagItemInstance = {
                    uid: 'it_' + this._uidCounter++,
                    lootId,
                    x: safeSlot.x,
                    y: safeSlot.y,
                    w: safeSlot.w,
                    h: safeSlot.h,
                    inSafeBox: true,
                };
                this.items.push(inst);
                return inst;
            }
        }
        let mainSlot = this.findSlot(false, cfg.w, cfg.h);
        if (!mainSlot && this.autoSortMain()) {
            mainSlot = this.findSlot(false, cfg.w, cfg.h);
        }
        if (mainSlot) {
            const inst: BagItemInstance = {
                uid: 'it_' + this._uidCounter++,
                lootId,
                x: mainSlot.x,
                y: mainSlot.y,
                w: mainSlot.w,
                h: mainSlot.h,
                inSafeBox: false,
            };
            this.items.push(inst);
            return inst;
        }
        // 如果主背包满了，顺便看看安全魔匣有没有空位
        if (!preferSafeBox && !cfg.isBigRed && !cfg.isUnidentified) {
            const safeSlot = this.findSlot(true, cfg.w, cfg.h);
            if (safeSlot) {
                const inst: BagItemInstance = {
                    uid: 'it_' + this._uidCounter++,
                    lootId,
                    x: safeSlot.x,
                    y: safeSlot.y,
                    w: safeSlot.w,
                    h: safeSlot.h,
                    inSafeBox: true,
                };
                this.items.push(inst);
                return inst;
            }
        }
        return null;
    }

    /** 在主背包和安全魔匣之间转移物品 */
    public toggleSafeBox(uid: string): { ok: boolean; msg: string } {
        const inst = this.items.find(i => i.uid === uid);
        if (!inst) return { ok: false, msg: '物品不存在' };
        const targetSafe = !inst.inSafeBox;
        const slot = this.findSlot(targetSafe, inst.w, inst.h, inst.uid);
        if (!slot) {
            if (targetSafe) {
                const fitsDims =
                    (inst.w <= this.safeCols && inst.h <= this.safeRows) ||
                    (inst.h <= this.safeCols && inst.w <= this.safeRows);
                if (!fitsDims) {
                    return {
                        ok: false,
                        msg: `物品尺寸(${inst.w}×${inst.h})超出当前安全魔匣(${this.safeCols}×${this.safeRows})`,
                    };
                }
                return {
                    ok: false,
                    msg: `安全魔匣(${this.safeCols}×${this.safeRows})剩余空间不足，请先移出其他物品`,
                };
            }
            return { ok: false, msg: '主背包空间不足！' };
        }
        inst.inSafeBox = targetSafe;
        inst.x = slot.x;
        inst.y = slot.y;
        inst.w = slot.w;
        inst.h = slot.h;
        return { ok: true, msg: targetSafe ? '已存入安全魔匣（阵亡永不掉落）' : '已移回探险背包' };
    }

    public removeItem(uid: string): BagItemInstance | null {
        const idx = this.items.findIndex(i => i.uid === uid);
        if (idx >= 0) {
            return this.items.splice(idx, 1)[0];
        }
        return null;
    }

    public getOverlaps(inSafe: boolean, x: number, y: number, w: number, h: number, ignoreUid?: string): BagItemInstance[] {
        return this.items.filter(it => {
            if (it.inSafeBox !== inSafe) return false;
            if (ignoreUid && it.uid === ignoreUid) return false;
            return !(x + w <= it.x || it.x + it.w <= x || y + h <= it.y || it.y + it.h <= y);
        });
    }

    public fitsInBox(inSafe: boolean, x: number, y: number, w: number, h: number): boolean {
        const cols = inSafe ? this.safeCols : this.mainCols;
        const rows = inSafe ? this.safeRows : this.mainRows;
        return x >= 0 && y >= 0 && x + w <= cols && y + h <= rows;
    }

    public rotateItem(uid: string): { ok: boolean; msg: string } {
        const it = this.items.find(i => i.uid === uid);
        if (!it) return { ok: false, msg: '物品不存在' };
        if (it.w === it.h) return { ok: false, msg: '正方形圣物无需旋转' };
        const nw = it.h;
        const nh = it.w;
        if (this.isAreaFree(it.inSafeBox, it.x, it.y, nw, nh, it.uid)) {
            it.w = nw;
            it.h = nh;
            return { ok: true, msg: '🔄 已旋转方向' };
        }
        const cols = it.inSafeBox ? this.safeCols : this.mainCols;
        const rows = it.inSafeBox ? this.safeRows : this.mainRows;
        for (let dy = 0; dy <= Math.max(rows, cols); dy++) {
            for (let ty = Math.max(0, it.y - dy); ty <= Math.min(rows - nh, it.y + dy); ty++) {
                for (let tx = Math.max(0, it.x - dy); tx <= Math.min(cols - nw, it.x + dy); tx++) {
                    if (this.isAreaFree(it.inSafeBox, tx, ty, nw, nh, it.uid)) {
                        it.x = tx;
                        it.y = ty;
                        it.w = nw;
                        it.h = nh;
                        return { ok: true, msg: '🔄 已旋转并自动微调位置' };
                    }
                }
            }
        }
        return { ok: false, msg: '当前剩余空间不足以旋转该物品' };
    }

    /** 拖拽移动 / 跨区 / 原子化互换位置 */
    public placeOrSwapItem(
        uid: string,
        targetSafe: boolean,
        x: number,
        y: number,
        w: number,
        h: number,
        dryRun = false,
    ): { ok: boolean; state: 'ok' | 'swap' | 'bad'; overlapUids: string[]; msg: string } {
        const orig = this.items.find(i => i.uid === uid);
        if (!orig) return { ok: false, state: 'bad', overlapUids: [], msg: '物品不存在' };
        if (!this.fitsInBox(targetSafe, x, y, w, h)) {
            return {
                ok: false,
                state: 'bad',
                overlapUids: [],
                msg: targetSafe ? `超出安全魔匣(${this.safeCols}×${this.safeRows})尺寸范围` : '超出背包边界',
            };
        }
        const overlaps = this.getOverlaps(targetSafe, x, y, w, h, uid);
        const overlapUids = overlaps.map(o => o.uid);
        if (overlaps.length === 0) {
            if (!dryRun) {
                const movedBox = orig.inSafeBox !== targetSafe;
                orig.inSafeBox = targetSafe;
                orig.x = x;
                orig.y = y;
                orig.w = w;
                orig.h = h;
                return {
                    ok: true,
                    state: 'ok',
                    overlapUids: [],
                    msg: movedBox ? (targetSafe ? '🔒 已拖入安全魔匣（阵亡永不掉落）' : '📦 已移回探险背包') : '已移动位置',
                };
            }
            return { ok: true, state: 'ok', overlapUids: [], msg: '' };
        }
        const snapshot = this.items.map(it => ({ ...it }));
        const origBox = orig.inSafeBox;
        const origX = orig.x;
        const origY = orig.y;
        const displaced = overlaps.map(o => ({ ...o })).sort((a, b) => b.w * b.h - a.w * a.h);
        this.items = this.items.filter(i => i.uid !== uid && overlapUids.indexOf(i.uid) === -1);
        this.items.push({ ...orig, inSafeBox: targetSafe, x, y, w, h });

        let allPlaced = true;
        for (const d of displaced) {
            let placed: { inSafeBox: boolean; x: number; y: number; w: number; h: number } | null = null;
            if (this.isAreaFree(origBox, origX, origY, d.w, d.h)) {
                placed = { inSafeBox: origBox, x: origX, y: origY, w: d.w, h: d.h };
            } else if (d.w !== d.h && this.isAreaFree(origBox, origX, origY, d.h, d.w)) {
                placed = { inSafeBox: origBox, x: origX, y: origY, w: d.h, h: d.w };
            } else {
                const s1 = this.findSlot(origBox, d.w, d.h);
                if (s1) placed = { inSafeBox: origBox, ...s1 };
                else {
                    const s2 = this.findSlot(targetSafe, d.w, d.h);
                    if (s2) placed = { inSafeBox: targetSafe, ...s2 };
                }
            }
            if (placed) this.items.push({ ...d, ...placed });
            else {
                allPlaced = false;
                break;
            }
        }
        if (!allPlaced || dryRun) {
            this.items = snapshot;
            if (!allPlaced) return { ok: false, state: 'bad', overlapUids, msg: '空间不足，无法互换这两个物品' };
            return { ok: true, state: 'swap', overlapUids, msg: '' };
        }
        return { ok: true, state: 'swap', overlapUids, msg: '🔄 已与目标战利品互换位置' };
    }

    /** 将地面战利品直接放置/替换到指定格子，被顶替且放不下的物品原样返回供落回地面 */
    public placeGroundLootAt(
        lootId: string,
        targetSafe: boolean,
        x: number,
        y: number,
        w: number,
        h: number,
        dryRun = false,
    ): { ok: boolean; state: 'ok' | 'swap' | 'bad'; added?: BagItemInstance; droppedLootIds: string[]; msg: string } {
        if (!this.fitsInBox(targetSafe, x, y, w, h)) {
            return { ok: false, state: 'bad', droppedLootIds: [], msg: '超出容器边界' };
        }
        const overlaps = this.getOverlaps(targetSafe, x, y, w, h);
        const overlapUids = overlaps.map(o => o.uid);
        if (dryRun) {
            return { ok: true, state: overlaps.length > 0 ? 'swap' : 'ok', droppedLootIds: [], msg: '' };
        }
        const displaced = overlaps.map(o => ({ ...o }));
        this.items = this.items.filter(i => overlapUids.indexOf(i.uid) === -1);
        const added: BagItemInstance = { uid: 'it_' + this._uidCounter++, lootId, x, y, w, h, inSafeBox: targetSafe };
        this.items.push(added);

        const droppedLootIds: string[] = [];
        for (const d of displaced) {
            const reloc = targetSafe ? this.findSlot(false, d.w, d.h) : null;
            if (reloc) {
                this.items.push({ ...d, inSafeBox: false, ...reloc });
            } else {
                droppedLootIds.push(d.lootId);
            }
        }
        return { ok: true, state: overlaps.length > 0 ? 'swap' : 'ok', added, droppedLootIds, msg: '' };
    }

    /** 一键整理：原子化按大红优先 + 面积 + 估值重排安全魔匣与主背包（失败自动回滚，绝不吞道具） */
    public autoSortMain(): boolean {
        const snapshot = this.items.map(it => ({ ...it }));
        const mainItems = this.items.filter(i => !i.inSafeBox);
        const safeItems = this.items.filter(i => i.inSafeBox);
        const cmp = (a: BagItemInstance, b: BagItemInstance) => {
            const ca = getLootById(a.lootId);
            const cb = getLootById(b.lootId);
            return (cb.isBigRed ? 1 : 0) - (ca.isBigRed ? 1 : 0) || b.w * b.h - a.w * a.h || cb.value - ca.value;
        };
        mainItems.sort(cmp);
        this.items = [...safeItems];
        for (const it of mainItems) {
            const slot = this.findSlot(false, it.w, it.h);
            if (slot) {
                it.x = slot.x;
                it.y = slot.y;
                it.w = slot.w;
                it.h = slot.h;
                this.items.push(it);
            } else {
                this.items = snapshot;
                return false;
            }
        }
        return true;
    }

    /** 一键价值晋升排序（优先将大红 -> 未鉴定匣 -> 高价古董护入安全魔匣，其余无损紧凑排入主背包！） */
    public autoSortAll(): { ok: boolean; promoted: number; safeVal: number; msg: string } {
        const snapshot = this.items.map(it => ({ ...it }));
        const prevSafeIds = new Set(snapshot.filter(i => i.inSafeBox).map(i => i.uid));
        const prevSafeVal = snapshot.filter(i => i.inSafeBox).reduce((s, i) => s + getLootById(i.lootId).value, 0);
        const tierOf = (c: LootConfig) => (c.isBigRed ? 3 : c.isUnidentified ? 2 : 1);
        const safeCmp = (a: BagItemInstance, b: BagItemInstance) => {
            const ca = getLootById(a.lootId);
            const cb = getLootById(b.lootId);
            return tierOf(cb) - tierOf(ca) || cb.value - ca.value || (b.w * b.h) - (a.w * a.h);
        };
        const packCmp = (a: BagItemInstance, b: BagItemInstance) => {
            const ca = getLootById(a.lootId);
            const cb = getLootById(b.lootId);
            return (b.w * b.h) - (a.w * a.h) || tierOf(cb) - tierOf(ca) || cb.value - ca.value;
        };
        const mainCap = this.mainCols * this.mainRows;
        const ordered = snapshot.map(it => ({ ...it })).sort(safeCmp);

        this.items = [];
        const chosenSafe: BagItemInstance[] = [];
        const remaining: BagItemInstance[] = [];
        for (const it of ordered) {
            const slot = this.findSlot(true, it.w, it.h);
            if (slot) {
                const placed: BagItemInstance = { ...it, ...slot, inSafeBox: true };
                this.items.push(placed);
                chosenSafe.push(placed);
            } else {
                remaining.push(it);
            }
        }

        let globalOk = false;
        while (true) {
            this.items = chosenSafe.map(x => ({ ...x }));
            const remArea = remaining.reduce((s, it) => s + it.w * it.h, 0);
            let fitAll = remArea <= mainCap;
            if (fitAll) {
                const toPack = remaining.slice().sort(packCmp);
                for (const it of toPack) {
                    const ms = this.findSlot(false, it.w, it.h);
                    if (!ms) { fitAll = false; break; }
                    this.items.push({ ...it, ...ms, inSafeBox: false });
                }
            }
            if (fitAll) { globalOk = true; break; }
            if (chosenSafe.length === 0) break;
            const popped = chosenSafe.pop();
            if (popped) remaining.push(popped);
        }

        if (globalOk) {
            const promoted = this.items.filter(i => i.inSafeBox && !prevSafeIds.has(i.uid)).length;
            const newSafeVal = this.items.filter(i => i.inSafeBox).reduce((s, i) => s + getLootById(i.lootId).value, 0);
            const msg = (promoted > 0 || newSafeVal > prevSafeVal)
                ? `✨ 价值晋升排序：已优先护入 ${Math.max(1, promoted)} 件贵重宝物进魔匣！`
                : '✨ 安全魔匣与背包已按价值紧凑排序！';
            return { ok: true, promoted, safeVal: newSafeVal, msg };
        }

        // 极端满格碎片兜底：退回双区各自紧凑排序，确保零丢件
        const safeItems = snapshot.filter(i => i.inSafeBox).sort(packCmp);
        const mainItems = snapshot.filter(i => !i.inSafeBox).sort(packCmp);
        this.items = [];
        for (const it of safeItems) {
            const slot = this.findSlot(true, it.w, it.h);
            if (!slot) { this.items = snapshot; return { ok: false, promoted: 0, safeVal: prevSafeVal, msg: '背包已是最优排布' }; }
            this.items.push({ ...it, ...slot, inSafeBox: true });
        }
        for (const it of mainItems) {
            const slot = this.findSlot(false, it.w, it.h);
            if (!slot) { this.items = snapshot; return { ok: false, promoted: 0, safeVal: prevSafeVal, msg: '背包已是最优排布' }; }
            this.items.push({ ...it, ...slot, inSafeBox: false });
        }
        return { ok: true, promoted: 0, safeVal: prevSafeVal, msg: '✨ 安全魔匣与背包已按价值紧凑排序' };
    }

    /** 一键将主背包中的大红优先塞入安全魔匣（自动腾挪非大红低价品至主背包，绝不吞道具） */
    public packBigRedsToSafeBox(): { moved: number; msg: string } {
        const unprotectedReds = this.items
            .filter(it => !it.inSafeBox && getLootById(it.lootId).isBigRed)
            .sort((a, b) => getLootById(b.lootId).value - getLootById(a.lootId).value);
        if (unprotectedReds.length === 0) {
            const already = this.items.filter(it => it.inSafeBox && getLootById(it.lootId).isBigRed).length;
            return { moved: 0, msg: already > 0 ? '所有大红已在安全魔匣保护中！' : '背包里当前没有大红圣物' };
        }
        let moved = 0;
        for (const red of unprotectedReds) {
            const live = this.items.find(i => i.uid === red.uid);
            if (!live || live.inSafeBox) continue;
            // 1. 直接放进魔匣空位
            const direct = this.findSlot(true, live.w, live.h, live.uid);
            if (direct) {
                live.inSafeBox = true;
                live.x = direct.x; live.y = direct.y; live.w = direct.w; live.h = direct.h;
                moved++;
                continue;
            }
            // 2. 尝试腾挪魔匣内非大红物品回主背包（先整理腾空）
            const snap = this.items.map(it => ({ ...it }));
            const nonRedSafe = this.items
                .filter(i => i.inSafeBox && !getLootById(i.lootId).isBigRed)
                .sort((a, b) => getLootById(a.lootId).value - getLootById(b.lootId).value);
            if (nonRedSafe.length === 0) continue;
            // 暂时移出该大红与可腾挪的魔匣普通品
            let placed = false;
            const toEvict: BagItemInstance[] = [];
            for (const sItem of nonRedSafe) {
                toEvict.push(sItem);
                this.items = snap.map(it => ({ ...it })).filter(i => i.uid !== live.uid && !toEvict.some(e => e.uid === i.uid));
                const slot = this.findSlot(true, live.w, live.h);
                if (!slot) continue;
                this.items.push({ ...live, inSafeBox: true, ...slot });
                this.autoSortMain();
                let evictOk = true;
                for (const ev of toEvict) {
                    let ms = this.findSlot(false, ev.w, ev.h);
                    if (!ms && this.autoSortMain()) ms = this.findSlot(false, ev.w, ev.h);
                    if (ms) this.items.push({ ...ev, inSafeBox: false, ...ms });
                    else { evictOk = false; break; }
                }
                if (evictOk) {
                    placed = true;
                    moved++;
                    break;
                }
            }
            if (!placed) this.items = snap;
        }
        if (moved > 0) {
            return { moved, msg: `🔴 已一键将 ${moved} 件大红存入安全魔匣（阵亡永不掉落）！` };
        }
        return { moved: 0, msg: `安全魔匣(${this.safeCols}×${this.safeRows})已满大红或空间不足，请先清理或扩容魔匣` };
    }

    /** 查找用地面物品替换背包低价品的最优方案（含净赚差价预估） */
    public findBestReplacement(lootId: string): {
        direct: boolean;
        inSafe: boolean;
        x: number;
        y: number;
        w: number;
        h: number;
        lostVal: number;
        netGain: number;
    } | null {
        const cfg = getLootById(lootId);
        if (cfg.isBigRed) {
            const ss = this.findSlot(true, cfg.w, cfg.h);
            if (ss) return { direct: true, inSafe: true, ...ss, lostVal: 0, netGain: cfg.value };
        }
        const ms = this.findSlot(false, cfg.w, cfg.h);
        if (ms) return { direct: true, inSafe: false, ...ms, lostVal: 0, netGain: cfg.value };
        const ss2 = this.findSlot(true, cfg.w, cfg.h);
        if (ss2) return { direct: true, inSafe: true, ...ss2, lostVal: 0, netGain: cfg.value };

        let best: { inSafe: boolean; x: number; y: number; w: number; h: number; lostVal: number } | null = null;
        const scan = (inSafe: boolean, w: number, h: number) => {
            const cols = inSafe ? this.safeCols : this.mainCols;
            const rows = inSafe ? this.safeRows : this.mainRows;
            for (let y = 0; y <= rows - h; y++) {
                for (let x = 0; x <= cols - w; x++) {
                    const ovs = this.getOverlaps(inSafe, x, y, w, h);
                    if (ovs.length === 0) continue;
                    if (ovs.some(o => getLootById(o.lootId).isBigRed)) continue;
                    const lostVal = ovs.reduce((s, o) => s + getLootById(o.lootId).value, 0);
                    if (!best || lostVal < best.lostVal) best = { inSafe, x, y, w, h, lostVal };
                }
            }
        };
        scan(false, cfg.w, cfg.h);
        if (cfg.w !== cfg.h) scan(false, cfg.h, cfg.w);
        if (!best) {
            scan(true, cfg.w, cfg.h);
            if (cfg.w !== cfg.h) scan(true, cfg.h, cfg.w);
        }
        if (!best) return null;
        return { direct: false, ...best, netGain: cfg.value - best.lostVal };
    }

    /** 详细估值预估明细（总估值 / 魔匣保底 / 风险估值 / 格数占用 / 大红计数） */
    public getValueBreakdown(): {
        totalVal: number;
        safeVal: number;
        riskVal: number;
        bigRedCount: number;
        unprotectedRedCount: number;
        usedMain: number;
        capMain: number;
        usedSafe: number;
        capSafe: number;
    } {
        let totalVal = 0, safeVal = 0, bigRedCount = 0, unprotectedRedCount = 0, usedMain = 0, usedSafe = 0;
        for (const it of this.items) {
            const cfg = getLootById(it.lootId);
            totalVal += cfg.value;
            if (it.inSafeBox) {
                safeVal += cfg.value;
                usedSafe += it.w * it.h;
            } else {
                usedMain += it.w * it.h;
                if (cfg.isBigRed) unprotectedRedCount++;
            }
            if (cfg.isBigRed) bigRedCount++;
        }
        return {
            totalVal,
            safeVal,
            riskVal: totalVal - safeVal,
            bigRedCount,
            unprotectedRedCount,
            usedMain,
            capMain: this.mainCols * this.mainRows,
            usedSafe,
            capSafe: this.safeCols * this.safeRows,
        };
    }

    public getTotalValue(): number {
        let sum = 0;
        for (const it of this.items) {
            sum += getLootById(it.lootId).value;
        }
        return sum;
    }

    public getAllLootIds(): string[] {
        return this.items.map(i => i.lootId);
    }

    public getSafeBoxLootIds(): string[] {
        return this.items.filter(i => i.inSafeBox).map(i => i.lootId);
    }

    public getBigReds(): BagItemInstance[] {
        return this.items.filter(i => getLootById(i.lootId).isBigRed);
    }

    /** 查找是否存在可以与当前已装备武器进行【局内融合】的大红 */
    public findFusableBigReds(equippedWeaponIds: string[]): BagItemInstance[] {
        return this.items.filter(it => {
            const cfg = getLootById(it.lootId);
            if (!cfg.isBigRed || !cfg.fuseWeaponId) return false;
            if (cfg.fuseWeaponId === 'ALL') return equippedWeaponIds.length > 0;
            return equippedWeaponIds.indexOf(cfg.fuseWeaponId) !== -1;
        });
    }
}
