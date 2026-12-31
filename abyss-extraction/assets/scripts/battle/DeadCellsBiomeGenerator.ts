// ============================================================================
// 《死亡细胞》风格 2D 非线性程序化地牢生成器 (Cocos Creator 3.8.x)
// - 每局生成 16~18 座形态各异的连通区域：起始圣所 / 高挑主殿 / 长廊 / 竖井 / 藏宝阁 / 古神封印密藏×2 / Boss 祭殿
// - 自动雕刻水平通道、垂直交错跳台竖井、环路捷径、传送石碑（4~5座）与稀缺结界
// ============================================================================

export const DC_TILE = 40;
export const DC_MACRO_COLS = 9;
export const DC_MACRO_ROWS = 5;
export const DC_CELL_W = 12;
export const DC_CELL_H = 11;
export const DC_MAP_W = DC_MACRO_COLS * DC_CELL_W + 4; // 112
export const DC_MAP_H = DC_MACRO_ROWS * DC_CELL_H + 4; // 59
export const DC_WORLD_W = DC_MAP_W * DC_TILE;
export const DC_WORLD_H = DC_MAP_H * DC_TILE;

export type RoomRole = 'start' | 'hall' | 'corridor' | 'shaft' | 'treasure' | 'arena' | 'vault' | 'boss' | 'secret';

export interface BiomeRoom {
    id: number;
    gx: number;
    gy: number;
    depth: number;
    neighbors: number[];
    role: RoomRole;
    visited: boolean;
    hidden?: boolean;
    spanX?: number;
    expandLeft?: boolean;
    tx: number;
    ty: number;
    tw: number;
    th: number;
    floorTy: number;
    floorY: number;
    cx: number;
    cy: number;
    name: string;
    ledges: { x: number; y: number }[];
}

export interface BiomeCorridor {
    x0: number;
    y0: number;
    w: number;
    h: number;
    aId: number;
    bId: number;
}

export interface BiomeRune {
    id: number;
    x: number;
    y: number;
    roomId: number;
    name: string;
    active: boolean;
}

export interface BiomeWardSeed {
    x: number;
    y: number;
    h: number;
    w?: number;
    horizontal?: boolean;
    sealed: boolean;
    roomA: number;
    roomB: number;
}

export interface BiomeCrackedWallSeed {
    tx0: number;
    ty0: number;
    tw: number;
    th: number;
    x: number;
    y: number;
    h: number;
    hp: number;
    secretRoomId: number;
    parentRoomId: number;
}

export interface BiomePropSeed {
    x: number;
    y: number;
    kind: 'golden_reliquary' | 'cursed_reliquary' | 'abyss_obelisk' | 'blood_seal' | 'trial_monolith' | 'coffin' | 'bookshelf' | 'moon_spring' | 'blood_altar' | 'runestone_pedestal' | 'arcane_shrine';
    dur: number;
    roomId: number;
    guaranteedFirstRun?: boolean;
    highRed?: boolean;
}

export interface BiomeTrapSeed {
    kind: 'dragon_vent' | 'watcher_eye' | 'thorns' | 'frost_beam' | 'void_vortex';
    x: number;
    y: number;
    ceilY?: number;
    cycle?: number;
    phase?: number;
    angle?: number;
    roomId: number;
}

export interface BiomeEnemySeed {
    kind: 'normal' | 'elite';
    x: number;
    y: number;
}

export interface BiomeExtractGate {
    x: number;
    y: number;
    roomId: number;
    name: string;
}

export interface GeneratedBiome {
    grid: Uint8Array[];
    rooms: BiomeRoom[];
    corridors: BiomeCorridor[];
    runes: BiomeRune[];
    extractGates: BiomeExtractGate[];
    wards: BiomeWardSeed[];
    crackedWalls: BiomeCrackedWallSeed[];
    props: BiomePropSeed[];
    traps: BiomeTrapSeed[];
    enemies: BiomeEnemySeed[];
    starGateX: number;
    starGateY: number;
    spawnX: number;
    spawnY: number;
    bossRoom: BiomeRoom;
}

export function generateDeadCellsBiome(bossName: string, isFirstRun: boolean, chapterId = 1): GeneratedBiome {
    const ch = Math.max(1, Math.min(12, chapterId || 1));
    const targetRooms = ch <= 2 ? 15 : ch <= 5 ? 17 : ch <= 8 ? 19 : 21;
    const targetVaults = ch <= 2 ? 1 : 2;
    const grid: Uint8Array[] = Array.from({ length: DC_MAP_H }, () => new Uint8Array(DC_MAP_W).fill(1));
    const rooms: BiomeRoom[] = [];
    const edges: [number, number][] = [];
    const corridors: BiomeCorridor[] = [];
    const runes: BiomeRune[] = [];
    const wards: BiomeWardSeed[] = [];
    const crackedWalls: BiomeCrackedWallSeed[] = [];
    const props: BiomePropSeed[] = [];
    const traps: BiomeTrapSeed[] = [];
    const enemies: BiomeEnemySeed[] = [];

    const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const carveRect = (x0: number, y0: number, w: number, h: number, val = 0) => {
        for (let y = Math.max(2, y0); y < Math.min(DC_MAP_H - 2, y0 + h); y++) {
            for (let x = Math.max(2, x0); x < Math.min(DC_MAP_W - 2, x0 + w); x++) {
                grid[y][x] = val;
            }
        }
    };
    const placePlat = (x0: number, y: number, w: number) => {
        if (y <= 2 || y >= DC_MAP_H - 2) return;
        for (let x = Math.max(2, x0); x < Math.min(DC_MAP_W - 2, x0 + w); x++) {
            if (grid[y][x] === 0) grid[y][x] = 2;
        }
    };

    const nodeMap = new Map<string, BiomeRoom>();
    const occupiedCells = new Set<string>();
    const keyOf = (gx: number, gy: number) => `${gx},${gy}`;
    const addNode = (gx: number, gy: number, depth: number): BiomeRoom => {
        const k = keyOf(gx, gy);
        const existing = nodeMap.get(k);
        if (existing) return existing;
        const nd: BiomeRoom = {
            id: rooms.length,
            gx,
            gy,
            depth,
            neighbors: [],
            role: 'hall',
            visited: false,
            spanX: 1,
            expandLeft: false,
            tx: 0,
            ty: 0,
            tw: 8,
            th: 6,
            floorTy: 0,
            floorY: 0,
            cx: 0,
            cy: 0,
            name: '',
            ledges: [],
        };
        rooms.push(nd);
        nodeMap.set(k, nd);
        occupiedCells.add(k);
        return nd;
    };
    const linkNodes = (a: BiomeRoom, b: BiomeRoom) => {
        if (a.neighbors.indexOf(b.id) === -1) a.neighbors.push(b.id);
        if (b.neighbors.indexOf(a.id) === -1) b.neighbors.push(a.id);
        edges.push([a.id, b.id]);
    };

    let cur = addNode(0, 2, 0);
    cur.role = 'start';
    cur.visited = true;

    for (let step = 0; step < 9 && cur.gx < DC_MACRO_COLS - 2; step++) {
        const cands: [number, number][] = [];
        if (cur.gx + 1 < DC_MACRO_COLS - 1 && !occupiedCells.has(keyOf(cur.gx + 1, cur.gy))) {
            cands.push([cur.gx + 1, cur.gy], [cur.gx + 1, cur.gy]);
        }
        if (cur.gy - 1 >= 0 && !occupiedCells.has(keyOf(cur.gx, cur.gy - 1))) cands.push([cur.gx, cur.gy - 1]);
        if (cur.gy + 1 < DC_MACRO_ROWS && !occupiedCells.has(keyOf(cur.gx, cur.gy + 1))) cands.push([cur.gx, cur.gy + 1]);
        if (cands.length === 0) break;
        const [nx, ny] = pick(cands);
        const nxt = addNode(nx, ny, cur.depth + 1);
        linkNodes(cur, nxt);
        cur = nxt;
    }
    const bossRoom = cur;
    bossRoom.role = 'boss';
    if (bossRoom.gx + 1 < DC_MACRO_COLS && !occupiedCells.has(keyOf(bossRoom.gx + 1, bossRoom.gy))) {
        bossRoom.spanX = 2;
        bossRoom.expandLeft = false;
        occupiedCells.add(keyOf(bossRoom.gx + 1, bossRoom.gy));
    }

    let guard = 0;
    while (rooms.length < targetRooms && guard++ < 220) {
        const base = pick(rooms.filter(n => n.role !== 'boss'));
        const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        dirs.sort(() => Math.random() - 0.5);
        for (const [dx, dy] of dirs) {
            const nx = base.gx + dx;
            const ny = base.gy + dy;
            if (nx < 0 || nx >= DC_MACRO_COLS || ny < 0 || ny >= DC_MACRO_ROWS) continue;
            if (occupiedCells.has(keyOf(nx, ny))) continue;
            const nd = addNode(nx, ny, base.depth + 1);
            linkNodes(base, nd);
            break;
        }
    }

    let loopsAdded = 0;
    for (const a of rooms) {
        if (loopsAdded >= 3) break;
        if (a.role === 'boss' || a.role === 'start' || (a.spanX || 1) > 1) continue;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
            const b = nodeMap.get(keyOf(a.gx + dx, a.gy + dy));
            if (b && b.role !== 'boss' && (b.spanX || 1) === 1 && a.neighbors.indexOf(b.id) === -1 && Math.random() < 0.35) {
                linkNodes(a, b);
                loopsAdded++;
                break;
            }
        }
    }

    const leaves = rooms.filter(n => n.role !== 'start' && n.role !== 'boss' && n.neighbors.length === 1).sort((a, b) => b.depth - a.depth);
    const vaultNodes: BiomeRoom[] = [];
    for (const lf of leaves) {
        if (vaultNodes.length < targetVaults) { lf.role = 'vault'; vaultNodes.push(lf); }
    }
    if (vaultNodes.length < targetVaults) {
        for (const n of rooms.filter(x => x.role === 'hall').sort((a, b) => b.depth - a.depth)) {
            if (vaultNodes.length < targetVaults && n.neighbors.length <= 2) { n.role = 'vault'; vaultNodes.push(n); }
        }
    }

    const normalRooms = rooms.filter(n => n.role === 'hall');
    normalRooms.forEach((n, idx) => {
        const hasVert = n.neighbors.some(nid => rooms[nid].gy !== n.gy);
        const hasHoriz = n.neighbors.some(nid => rooms[nid].gx !== n.gx);
        if (hasVert && !hasHoriz) n.role = 'shaft';
        else if (idx % 3 === 1 && !hasVert) n.role = 'corridor';
        else if (idx % 4 === 2) n.role = 'treasure';
        else n.role = 'hall';
    });

    // 提前选定 2 座深层【血封角斗厅】(role='arena')，优先挑选旁侧有空宏格的房间扩展为双格宽挑战厅
    const arenaPool = rooms
        .filter(n => (n.role === 'hall' || n.role === 'treasure') && n.depth >= 2)
        .sort((a, b) => {
            const aFree = ((a.gx + 1 < DC_MACRO_COLS && !occupiedCells.has(keyOf(a.gx + 1, a.gy))) || (a.gx - 1 >= 0 && !occupiedCells.has(keyOf(a.gx - 1, a.gy)))) ? 1 : 0;
            const bFree = ((b.gx + 1 < DC_MACRO_COLS && !occupiedCells.has(keyOf(b.gx + 1, b.gy))) || (b.gx - 1 >= 0 && !occupiedCells.has(keyOf(b.gx - 1, b.gy)))) ? 1 : 0;
            if (bFree !== aFree) return bFree - aFree;
            return b.depth - a.depth;
        });
    const arenaRooms: BiomeRoom[] = [];
    for (const cand of arenaPool) {
        if (arenaRooms.length >= 2) break;
        if (arenaRooms.some(ar => Math.abs(ar.gx - cand.gx) + Math.abs(ar.gy - cand.gy) < 2)) continue;
        cand.role = 'arena';
        if (cand.gx + 1 < DC_MACRO_COLS && !occupiedCells.has(keyOf(cand.gx + 1, cand.gy))) {
            cand.spanX = 2; cand.expandLeft = false;
            occupiedCells.add(keyOf(cand.gx + 1, cand.gy));
        } else if (cand.gx - 1 >= 0 && !occupiedCells.has(keyOf(cand.gx - 1, cand.gy))) {
            cand.spanX = 2; cand.expandLeft = true;
            occupiedCells.add(keyOf(cand.gx - 1, cand.gy));
        }
        arenaRooms.push(cand);
    }
    for (const cand of arenaPool) {
        if (arenaRooms.length >= 2) break;
        if (arenaRooms.indexOf(cand) !== -1) continue;
        cand.role = 'arena';
        if (cand.gx + 1 < DC_MACRO_COLS && !occupiedCells.has(keyOf(cand.gx + 1, cand.gy))) {
            cand.spanX = 2; cand.expandLeft = false;
            occupiedCells.add(keyOf(cand.gx + 1, cand.gy));
        } else if (cand.gx - 1 >= 0 && !occupiedCells.has(keyOf(cand.gx - 1, cand.gy))) {
            cand.spanX = 2; cand.expandLeft = true;
            occupiedCells.add(keyOf(cand.gx - 1, cand.gy));
        }
        arenaRooms.push(cand);
    }

        const roleTitles: Record<RoomRole, string> = {
            start: '归途星门圣所',
            boss: `${bossName}祭殿`,
            arena: '血封角斗厅',
            vault: '古神封印密藏',
            shaft: '深渊竖井',
            corridor: '幽暗长廊',
            treasure: '秘宝藏阁',
            hall: '穹顶主殿',
            secret: '秘隐暗室',
        };

    for (const n of rooms) {
        const baseTx = 2 + n.gx * DC_CELL_W;
        const baseTy = 2 + n.gy * DC_CELL_H;
        let tw = 10;
        let th = 7;
        if (n.role === 'start') { tw = 10; th = 6; }
        else if (n.role === 'boss') { tw = n.spanX === 2 ? 21 : 11; th = 10; }
        else if (n.role === 'arena') { tw = n.spanX === 2 ? 19 : 11; th = 9; }
        else if (n.role === 'vault') { tw = 9; th = 6; }
        else if (n.role === 'shaft') { tw = 6; th = 9; }
        else if (n.role === 'corridor') { tw = 11; th = 5; }
        else if (n.role === 'treasure') { tw = 9; th = 7; }
        else { tw = 9 + Math.floor(Math.random() * 3); th = 7 + Math.floor(Math.random() * 2); }

        const tx = n.spanX === 2
            ? (n.expandLeft ? (2 + (n.gx - 1) * DC_CELL_W) + (2 * DC_CELL_W - 1 - tw) : baseTx + 1)
            : baseTx + Math.floor((DC_CELL_W - tw) / 2);
        const ty = baseTy + Math.floor((DC_CELL_H - th) / 2);
        carveRect(tx, ty, tw, th, 0);

        n.tx = tx;
        n.ty = ty;
        n.tw = tw;
        n.th = th;
        n.floorTy = ty + th;
        n.floorY = n.floorTy * DC_TILE;
        n.cx = (tx + tw / 2) * DC_TILE;
        n.cy = (ty + th / 2) * DC_TILE;
        n.name = roleTitles[n.role];

        if (n.role === 'hall' || n.role === 'treasure') {
            const y1 = n.floorTy - 2;
            placePlat(tx + 1, y1, 3);
            placePlat(tx + tw - 4, y1, 3);
            n.ledges.push({ x: (tx + 2.5) * DC_TILE, y: y1 * DC_TILE }, { x: (tx + tw - 2.5) * DC_TILE, y: y1 * DC_TILE });
            if (th >= 7) {
                const y2 = n.floorTy - 4;
                placePlat(tx + Math.floor(tw / 2) - 2, y2, 4);
                n.ledges.push({ x: (tx + tw / 2) * DC_TILE, y: y2 * DC_TILE });
            }
        } else if (n.role === 'boss') {
            const y1 = n.floorTy - 2;
            const y2 = n.floorTy - 4;
            const y3 = n.floorTy - 6;
            if (tw >= 16) {
                placePlat(tx + 1, y1, 4);
                placePlat(tx + Math.floor(tw / 2) - 2, y1, 5);
                placePlat(tx + tw - 5, y1, 4);
                placePlat(tx + 4, y2, 4);
                placePlat(tx + tw - 8, y2, 4);
                placePlat(tx + Math.floor(tw / 2) - 2, y3, 5);
                n.ledges.push(
                    { x: (tx + 3) * DC_TILE, y: y1 * DC_TILE },
                    { x: (tx + tw / 2) * DC_TILE, y: y1 * DC_TILE },
                    { x: (tx + tw - 3) * DC_TILE, y: y1 * DC_TILE },
                    { x: (tx + 6) * DC_TILE, y: y2 * DC_TILE },
                    { x: (tx + tw - 6) * DC_TILE, y: y2 * DC_TILE },
                );
            } else {
                placePlat(tx + 1, y1, 3);
                placePlat(tx + tw - 4, y1, 3);
                placePlat(tx + Math.floor(tw / 2) - 2, y2, 4);
                placePlat(tx + Math.floor(tw / 2) - 1, y3, 3);
                n.ledges.push({ x: (tx + 2.5) * DC_TILE, y: y1 * DC_TILE }, { x: (tx + tw - 2.5) * DC_TILE, y: y1 * DC_TILE });
            }
        } else if (n.role === 'arena') {
            const y1 = n.floorTy - 2;
            const y2 = n.floorTy - 4;
            const y3 = n.floorTy - 6;
            if (tw >= 16) {
                placePlat(tx + 1, y1, 4);
                placePlat(tx + Math.floor(tw / 2) - 2, y1, 4);
                placePlat(tx + tw - 5, y1, 4);
                placePlat(tx + 4, y2, 4);
                placePlat(tx + tw - 8, y2, 4);
                placePlat(tx + Math.floor(tw / 2) - 2, y3, 4);
                n.ledges.push(
                    { x: (tx + 3) * DC_TILE, y: y1 * DC_TILE },
                    { x: (tx + tw - 3) * DC_TILE, y: y1 * DC_TILE },
                    { x: (tx + 6) * DC_TILE, y: y2 * DC_TILE },
                    { x: (tx + tw - 6) * DC_TILE, y: y2 * DC_TILE },
                );
            } else {
                placePlat(tx + 1, y1, 3);
                placePlat(tx + tw - 4, y1, 3);
                placePlat(tx + Math.floor(tw / 2) - 2, y2, 4);
                placePlat(tx + Math.floor(tw / 2) - 1, y3, 3);
                n.ledges.push({ x: (tx + 2.5) * DC_TILE, y: y1 * DC_TILE }, { x: (tx + tw - 2.5) * DC_TILE, y: y1 * DC_TILE });
            }
        } else if (n.role === 'shaft') {
            let side = 0;
            for (let py = n.floorTy - 2; py >= ty + 2; py -= 2) {
                placePlat(side % 2 === 0 ? tx + 1 : tx + tw - 3, py, 2);
                side++;
            }
        }
    }

    const wardCandidates: BiomeWardSeed[] = [];
    for (const [aid, bid] of edges) {
        const a = rooms[aid];
        const b = rooms[bid];
        if (a.gy === b.gy) {
            const L = a.gx < b.gx ? a : b;
            const R = a.gx < b.gx ? b : a;
            const startX = L.tx + L.tw;
            const endX = R.tx;
            const tunFloorTy = Math.min(L.floorTy, R.floorTy);
            const tunTopTy = Math.max(Math.min(L.ty, R.ty) + 1, tunFloorTy - 3);
            carveRect(startX - 1, tunTopTy, (endX - startX) + 2, tunFloorTy - tunTopTy, 0);
            corridors.push({ x0: startX - 1, y0: tunTopTy, w: (endX - startX) + 2, h: tunFloorTy - tunTopTy, aId: L.id, bId: R.id });
            if (L.floorTy > tunFloorTy) {
                for (let py = L.floorTy - 2; py >= tunFloorTy; py -= 2) placePlat(L.tx + L.tw - 2, py, 2);
            }
            if (R.floorTy > tunFloorTy) {
                for (let py = R.floorTy - 2; py >= tunFloorTy; py -= 2) placePlat(R.tx, py, 2);
            }
            const midX = ((startX + endX) / 2) * DC_TILE;
            const midY = tunFloorTy * DC_TILE;
            const wh = (tunFloorTy - tunTopTy) * DC_TILE;
            if (L.role === 'vault' || R.role === 'vault') {
                wards.push({ x: midX, y: midY, h: wh, sealed: true, roomA: L.id, roomB: R.id });
            } else {
                wardCandidates.push({ x: midX, y: midY, h: wh, sealed: false, roomA: L.id, roomB: R.id });
            }
        } else {
            const U = a.gy < b.gy ? a : b;
            const D = a.gy < b.gy ? b : a;
            const overlapL = Math.max(U.tx + 1, D.tx + 1);
            const overlapR = Math.min(U.tx + U.tw - 3, D.tx + D.tw - 3);
            const sx = overlapL <= overlapR ? Math.floor((overlapL + overlapR) / 2) : Math.floor(U.tx + U.tw / 2 - 1);
            const topY = U.floorTy - 1;
            const botY = D.floorTy;
            carveRect(sx, topY, 3, botY - topY, 0);
            corridors.push({ x0: sx, y0: topY, w: 3, h: botY - topY, aId: U.id, bId: D.id });
            placePlat(sx, U.floorTy, 3);
            if (U.role === 'vault' || D.role === 'vault') {
                wards.push({
                    x: (sx + 1.5) * DC_TILE,
                    y: U.floorTy * DC_TILE,
                    w: 3 * DC_TILE,
                    h: 22,
                    horizontal: true,
                    sealed: true,
                    roomA: U.id,
                    roomB: D.id,
                });
            }
            for (let py = D.floorTy - 2; py > U.floorTy; py -= 2) {
                placePlat(sx, py, 3);
            }
        }
    }

    wardCandidates.sort(() => Math.random() - 0.5);
    const wardCnt = Math.min(wardCandidates.length, 5 + (Math.random() < 0.5 ? 1 : 0));
    for (let i = 0; i < wardCnt; i++) wards.push(wardCandidates[i]);

    // 隐藏裂纹石壁 + 秘隐暗室（1~2 座）+ 诅咒圣匣
    const targetSecrets = ch >= 3 ? 2 : 1;
    const secretParents = rooms
        .filter(n => n.role !== 'start' && n.role !== 'boss' && n.role !== 'vault' && n.role !== 'arena' && (n.spanX || 1) === 1 && n.depth >= 1)
        .sort(() => Math.random() - 0.5);
    let cursedPlaced = false;
    for (const parent of secretParents) {
        if (crackedWalls.length >= targetSecrets) break;
        const hDirs = [1, -1].sort(() => Math.random() - 0.5);
        for (const dx of hDirs) {
            const nx = parent.gx + dx;
            const ny = parent.gy;
            if (nx < 0 || nx >= DC_MACRO_COLS || occupiedCells.has(keyOf(nx, ny))) continue;
            const sec = addNode(nx, ny, parent.depth + 1);
            sec.role = 'secret';
            sec.hidden = true;
            sec.tw = 6;
            sec.th = 5;
            const baseTx = 2 + nx * DC_CELL_W;
            const baseTy = 2 + ny * DC_CELL_H;
            sec.tx = baseTx + Math.floor((DC_CELL_W - sec.tw) / 2);
            // 与父房间地面尽量齐平，确保轰开裂纹暗壁后拥有完整 3 格(120px)净空无阻通行！
            sec.floorTy = clamp(parent.floorTy, baseTy + sec.th, baseTy + DC_CELL_H - 1);
            sec.ty = sec.floorTy - sec.th;
            sec.floorY = sec.floorTy * DC_TILE;
            sec.cx = (sec.tx + sec.tw / 2) * DC_TILE;
            sec.cy = (sec.ty + sec.th / 2) * DC_TILE;
            sec.name = '秘隐暗室';
            carveRect(sec.tx, sec.ty, sec.tw, sec.th, 0);
            linkNodes(parent, sec);

            const L = parent.gx < sec.gx ? parent : sec;
            const R = parent.gx < sec.gx ? sec : parent;
            const startX = L.tx + L.tw;
            const endX = R.tx;
            const tunFloorTy = Math.min(L.floorTy, R.floorTy);
            const tunH = 3;
            const tunTopTy = Math.max(2, tunFloorTy - tunH);
            carveRect(startX - 2, tunTopTy, (endX - startX) + 4, tunH, 0);
            corridors.push({ x0: startX - 1, y0: tunTopTy, w: (endX - startX) + 2, h: tunH, aId: L.id, bId: R.id });
            if (L.floorTy > tunFloorTy) {
                for (let py = L.floorTy - 2; py >= tunFloorTy; py -= 2) placePlat(L.tx + L.tw - 2, py, 2);
            }
            if (R.floorTy > tunFloorTy) {
                for (let py = R.floorTy - 2; py >= tunFloorTy; py -= 2) placePlat(R.tx, py, 2);
            }
            // 在走廊正中砌入 2 格宽【裂纹符文石壁】(grid=3)，击碎后开启暗室！
            const wallTx = Math.max(startX, Math.floor((startX + endX) / 2) - 1);
            const wallTw = Math.min(2, Math.max(1, endX - wallTx));
            carveRect(wallTx, tunTopTy, wallTw, tunH, 3);
            crackedWalls.push({
                tx0: wallTx,
                ty0: tunTopTy,
                tw: wallTw,
                th: tunH,
                x: (wallTx + wallTw / 2) * DC_TILE,
                y: tunFloorTy * DC_TILE,
                h: tunH * DC_TILE,
                hp: 3,
                secretRoomId: sec.id,
                parentRoomId: parent.id,
            });
            if (!cursedPlaced) {
                props.push({ x: (sec.tx + 2.0) * DC_TILE, y: sec.floorY, kind: 'cursed_reliquary', dur: 1.0, highRed: true, roomId: sec.id });
                props.push({ x: (sec.tx + sec.tw - 2.0) * DC_TILE, y: sec.floorY, kind: 'golden_reliquary', dur: 0.85, highRed: true, roomId: sec.id });
                cursedPlaced = true;
            } else {
                props.push({ x: (sec.tx + 2.0) * DC_TILE, y: sec.floorY, kind: 'golden_reliquary', dur: 0.85, highRed: true, roomId: sec.id });
                props.push({ x: (sec.tx + sec.tw - 2.0) * DC_TILE, y: sec.floorY, kind: 'arcane_shrine', dur: 0.75, roomId: sec.id });
            }
            break;
        }
    }

    const startRm = rooms[0];
    const starGateX = (startRm.tx + 2) * DC_TILE;
    const starGateY = startRm.floorY;
    const spawnX = (startRm.tx + 4.5) * DC_TILE;
    const spawnY = startRm.floorY;

    const extractGates: BiomeExtractGate[] = [
        { x: starGateX, y: starGateY, roomId: startRm.id, name: '入口撤离点' },
    ];
    const midExCands = rooms.filter(n => n.role !== 'start' && n.role !== 'boss' && n.role !== 'vault' && n.depth >= 3).sort((a, b) => b.depth - a.depth);
    if (midExCands.length > 0) {
        const midExRm = midExCands[Math.floor(Math.random() * Math.min(3, midExCands.length))];
        extractGates.push({ x: (midExRm.tx + 2) * DC_TILE, y: midExRm.floorY, roomId: midExRm.id, name: '深殿撤离点' });
    }
    extractGates.push({ x: (bossRoom.tx + bossRoom.tw - 2) * DC_TILE, y: bossRoom.floorY, roomId: bossRoom.id, name: '王座撤离点' });

    props.push({ x: (startRm.tx + 6.8) * DC_TILE, y: startRm.floorY, kind: 'moon_spring', dur: 999, roomId: startRm.id });
    runes.push({ id: 1, x: (startRm.tx + 3.4) * DC_TILE, y: startRm.floorY, roomId: startRm.id, name: '归途入口石碑', active: true });

    const runeSpots = rooms.filter(n => n.role !== 'start' && n.role !== 'boss' && n.role !== 'vault' && n.depth >= 2).sort((a, b) => a.depth - b.depth);
    const pickedRunes: BiomeRoom[] = [];
    for (const cand of runeSpots) {
        if (pickedRunes.length >= 4) break;
        if (pickedRunes.every(r => Math.abs(r.gx - cand.gx) + Math.abs(r.gy - cand.gy) >= 2)) pickedRunes.push(cand);
    }
    const runeTitles = ['西翼回廊石碑', '幽暗中枢石碑', '深殿祭坛石碑', '王座前哨石碑'];
    pickedRunes.forEach((rm, idx) => {
        runes.push({ id: idx + 2, x: rm.cx, y: rm.floorY, roomId: rm.id, name: runeTitles[idx % runeTitles.length], active: false });
    });

    const safeXInRoom = (rm: BiomeRoom, preferX: number): number => {
        const minX = (rm.tx + 1.35) * DC_TILE;
        const maxX = (rm.tx + rm.tw - 1.35) * DC_TILE;
        const pref = clamp(preferX, minX, maxX);
        const minClearance = (candX: number): number => {
            let minD = 9999;
            for (const r of runes) if (r.roomId === rm.id) minD = Math.min(minD, Math.abs(r.x - candX) - 68);
            for (const g of extractGates) if (g.roomId === rm.id) minD = Math.min(minD, Math.abs(g.x - candX) - 82);
            for (const p of props) if (p.roomId === rm.id && Math.abs(p.y - rm.floorY) < 40) minD = Math.min(minD, Math.abs(p.x - candX) - 68);
            for (const w of wards) if (Math.abs(w.y - rm.floorY) < 80) minD = Math.min(minD, Math.abs(w.x - candX) - 62);
            return minD;
        };
        if (minClearance(pref) >= 0) return pref;
        let bestOkX: number | null = null;
        let bestOkDist = 1e9;
        let bestAnyX = pref;
        let bestAnyClear = minClearance(pref);
        for (let cx = minX; cx <= maxX; cx += 20) {
            const clr = minClearance(cx);
            if (clr >= 0) {
                const dPref = Math.abs(cx - pref);
                if (dPref < bestOkDist) { bestOkDist = dPref; bestOkX = cx; }
            } else if (clr > bestAnyClear) {
                bestAnyClear = clr; bestAnyX = cx;
            }
        }
        return bestOkX !== null ? bestOkX : bestAnyX;
    };

    const nearStartRm = rooms[startRm.neighbors[0]] || startRm;
    props.push({ x: safeXInRoom(nearStartRm, nearStartRm.cx), y: nearStartRm.floorY, kind: 'golden_reliquary', dur: 0.75, guaranteedFirstRun: isFirstRun, roomId: nearStartRm.id });

    const explorable = rooms.filter(n => n.role !== 'start' && n.role !== 'boss' && n.role !== 'vault' && n.role !== 'secret').sort(() => Math.random() - 0.5);
    if (!cursedPlaced && explorable.length > 0) {
        const fallbackRm = explorable.find(r => r.depth >= 2) || explorable[0];
        props.push({ x: safeXInRoom(fallbackRm, fallbackRm.cx + 50), y: fallbackRm.floorY, kind: 'cursed_reliquary', dur: 1.0, highRed: true, roomId: fallbackRm.id });
        cursedPlaced = true;
    }
    let altarsLeft = ch <= 2 ? 1 : 2;
    let shrinesLeft = ch >= 5 ? 2 : 1;
    let obelisksLeft = ch >= 9 ? 1 : 0;
    let runesLeft = targetVaults + 1;
    let springLeft = 1;
    let extraGoldQuota = ch <= 1 ? 1 : ch <= 3 ? 2 : ch <= 5 ? 3 : ch <= 8 ? 4 : 5;
    const ledgeChance = ch <= 2 ? 0.35 : ch <= 5 ? 0.50 : 0.65;
    const trapChance = ch <= 2 ? 0.50 : ch <= 5 ? 0.65 : ch <= 8 ? 0.78 : 0.86;

    // #2 王座深渊血印钥匙：分布在深层不同分支房间的 2~3 座【深渊血印】，全部破除立刻唤醒领主 Boss！
    const targetSeals = ch <= 4 ? 2 : 3;
    const sealCands = explorable.filter(r => r.role !== 'arena' && r.depth >= 2).sort((a, b) => b.depth - a.depth);
    const sealRooms: BiomeRoom[] = [];
    for (const cand of sealCands) {
        if (sealRooms.length >= targetSeals) break;
        if (sealRooms.every(sr => Math.abs(sr.gx - cand.gx) + Math.abs(sr.gy - cand.gy) >= 2)) sealRooms.push(cand);
    }
    for (const cand of sealCands) {
        if (sealRooms.length >= targetSeals) break;
        if (sealRooms.indexOf(cand) === -1) sealRooms.push(cand);
    }
    for (const srm of sealRooms) {
        const sx = safeXInRoom(srm, srm.cx);
        props.push({ x: sx, y: srm.floorY, kind: 'blood_seal', dur: 999, roomId: srm.id });
        enemies.push({ kind: 'elite', x: clamp(sx + 56, (srm.tx + 1.5) * DC_TILE, (srm.tx + srm.tw - 1.5) * DC_TILE), y: srm.floorY });
    }

    // #3 血封角斗厅：在专属扩宽的【血封角斗厅】放置 2 座【猩红试炼碑】，按 E 触发 28 秒三波封室血战赢高红金箱 + 三选一！
    const trialRooms = arenaRooms.length > 0
        ? arenaRooms
        : explorable.filter(r => (r.role === 'hall' || r.role === 'treasure') && r.depth >= 2 && sealRooms.indexOf(r) === -1).slice(0, 2);
    for (const trm of trialRooms) {
        props.push({ x: safeXInRoom(trm, trm.cx), y: trm.floorY, kind: 'trial_monolith', dur: 999, roomId: trm.id });
    }

    for (const rm of rooms) {
        if (rm.role === 'start' || rm.role === 'boss' || rm.role === 'secret') continue;
        if (rm.role === 'vault') {
            props.push({ x: (rm.tx + 2.5) * DC_TILE, y: rm.floorY, kind: 'golden_reliquary', dur: 1.0, highRed: true, roomId: rm.id });
            props.push({ x: (rm.tx + rm.tw - 2.5) * DC_TILE, y: rm.floorY, kind: 'golden_reliquary', dur: 1.0, highRed: true, roomId: rm.id });
            continue;
        }
        const idx = explorable.indexOf(rm);
        if (idx >= 0) {
            if (runesLeft > 0 && rm.depth >= 2) {
                const ledge = rm.ledges.length > 0 ? pick(rm.ledges) : { x: safeXInRoom(rm, rm.cx + 40), y: rm.floorY };
                props.push({ x: ledge.x, y: ledge.y, kind: 'runestone_pedestal', dur: 0.6, roomId: rm.id });
                runesLeft--;
            } else if (obelisksLeft > 0 && rm.depth >= 2) {
                props.push({ x: safeXInRoom(rm, rm.cx + 36), y: rm.floorY, kind: 'abyss_obelisk', dur: 999, roomId: rm.id });
                obelisksLeft--;
            } else if (altarsLeft > 0 && rm.depth >= 2) {
                props.push({ x: safeXInRoom(rm, rm.cx - 40), y: rm.floorY, kind: 'blood_altar', dur: 999, roomId: rm.id });
                altarsLeft--;
            } else if (shrinesLeft > 0 && rm.depth >= 3) {
                const ledge = rm.ledges.length > 0 ? pick(rm.ledges) : { x: safeXInRoom(rm, rm.cx), y: rm.floorY };
                props.push({ x: ledge.x, y: ledge.y, kind: 'arcane_shrine', dur: 0.85, roomId: rm.id });
                shrinesLeft--;
            } else if (springLeft > 0 && rm.depth >= 4) {
                props.push({ x: safeXInRoom(rm, rm.cx), y: rm.floorY, kind: 'moon_spring', dur: 999, roomId: rm.id });
                springLeft--;
            }
        }
        if (rm.id !== nearStartRm.id) {
            let kind: 'golden_reliquary' | 'bookshelf' | 'coffin';
            if (rm.role === 'treasure' && extraGoldQuota > 0) {
                kind = 'golden_reliquary';
                extraGoldQuota--;
            } else {
                kind = rm.id % 2 === 0 ? 'bookshelf' : 'coffin';
            }
            const dur = kind === 'golden_reliquary' ? 0.92 : kind === 'bookshelf' ? 0.55 : 0.75;
            props.push({ x: safeXInRoom(rm, rm.cx + (Math.random() - 0.5) * 80), y: rm.floorY, kind, dur, roomId: rm.id });
        }
        if (rm.ledges.length > 0 && Math.random() < ledgeChance) {
            const topLedge = rm.ledges[rm.ledges.length - 1];
            if (!props.some(p => Math.hypot(p.x - topLedge.x, p.y - topLedge.y) < 48)) {
                const useGold = extraGoldQuota > 0 && Math.random() < 0.45;
                if (useGold) extraGoldQuota--;
                props.push({ x: topLedge.x, y: topLedge.y, kind: useGold ? 'golden_reliquary' : 'coffin', dur: useGold ? 0.92 : 0.75, roomId: rm.id });
            }
        }
        if (rm.role !== 'shaft' && rm.role !== 'arena' && Math.random() < trapChance) {
            const txPos = safeXInRoom(rm, (rm.tx + 2 + Math.random() * Math.max(1, rm.tw - 4)) * DC_TILE);
            const trapPool: BiomeTrapSeed['kind'][] =
                ch === 9 ? ['frost_beam', 'frost_beam', 'thorns', 'watcher_eye']
                : ch === 10 ? ['frost_beam', 'void_vortex', 'watcher_eye', 'dragon_vent']
                : ch === 11 ? ['void_vortex', 'void_vortex', 'frost_beam', 'watcher_eye']
                : ch >= 12 ? ['void_vortex', 'frost_beam', 'dragon_vent', 'thorns']
                : ['thorns', 'dragon_vent', 'watcher_eye'];
            const tKind = pick(trapPool);
            if (tKind === 'watcher_eye') traps.push({ kind: 'watcher_eye', x: txPos, y: rm.floorY, ceilY: (rm.ty + 0.6) * DC_TILE, angle: Math.random() * 1.2, roomId: rm.id });
            else if (tKind === 'dragon_vent') traps.push({ kind: 'dragon_vent', x: txPos, y: rm.floorY, cycle: 4.0 + Math.random() * 0.8, phase: Math.random() * 2, roomId: rm.id });
            else if (tKind === 'frost_beam') traps.push({ kind: 'frost_beam', x: txPos, y: rm.floorY, ceilY: (rm.ty + 0.5) * DC_TILE, cycle: 4.2 + Math.random() * 0.8, phase: Math.random() * 2, roomId: rm.id });
            else if (tKind === 'void_vortex') traps.push({ kind: 'void_vortex', x: txPos, y: rm.floorY - 76, cycle: 5.0 + Math.random() * 0.8, phase: Math.random() * 2, roomId: rm.id });
            else traps.push({ kind: 'thorns', x: txPos, y: rm.floorY, roomId: rm.id });
        }
        if (rm.depth >= 1) {
            let cnt = 1;
            if (ch >= 6) cnt = (rm.role === 'treasure' || rm.depth >= 5) ? 3 : 2;
            else if (ch >= 3) cnt = (rm.role === 'treasure' || rm.depth >= 4) ? 2 : (Math.random() < 0.4 ? 2 : 1);
            else cnt = (rm.role === 'treasure' || rm.depth >= 4) ? 2 : 1;
            const elChance = ch <= 2 ? 0.40 : ch <= 5 ? 0.50 : 0.62;
            for (let k = 0; k < cnt; k++) {
                const isEl = rm.depth >= (ch >= 6 ? 3 : 4) && k === 0 && Math.random() < elChance;
                enemies.push({ kind: isEl ? 'elite' : 'normal', x: (rm.tx + 2 + Math.random() * Math.max(1, rm.tw - 4)) * DC_TILE, y: rm.floorY });
            }
        }
    }

    return { grid, rooms, corridors, runes, extractGates, wards, crackedWalls, props, traps, enemies, starGateX, starGateY, spawnX, spawnY, bossRoom };
}
