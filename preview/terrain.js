// Generated from assets/scripts/battle/TerrainLayout.ts (ES2020, no module exports)
function terrainMask(grid, rooms, walls) {
    let view = grid;
    for (const cw of walls) {
        const room = rooms[cw.secretRoomId];
        if (cw.broken || !room?.hidden)
            continue;
        if (view === grid)
            view = grid.map(row => row.slice());
        for (let y = room.ty; y < room.ty + room.th; y++)
            view[y].fill(1, room.tx, room.tx + room.tw);
        const right = room.tx >= cw.tx0 + cw.tw;
        for (let y = cw.ty0; y < cw.ty0 + cw.th; y++)
            view[y].fill(1, right ? cw.tx0 + cw.tw : room.tx + room.tw, right ? room.tx : cw.tx0);
    }
    return view;
}
function buildTerrain(grid, unit, chapter, accent) {
    const rows = grid.length, cols = grid[0].length, forest = chapter === 1;
    const stone = forest ? 'forest_terrain' : 'ruin_stone';
    const wall = [], edges = [], tops = [];
    const solid = (x, y) => {
        const t = grid[y]?.[x] ?? 1;
        return t === 1 || t === 3;
    };
    const hash = (x, y) => {
        const n = Math.imul(x + 37, 73856093) ^ Math.imul(y + 13, 19349663);
        return (n ^ n >>> 13) >>> 0;
    };
    function shade(base, amount) {
        const rgb = parseInt(accent.slice(1), 16);
        return '#' + [16, 8, 0].map(s => Math.round(base + amount * (rgb >> s & 255)).toString(16).padStart(2, '0')).join('');
    }
    const wallTint = forest ? '#98a6be' : shade(34, .40);
    const topTint = forest ? '#ffffff' : shade(105, .55);
    const faceTint = forest ? '#f2f7ff' : shade(72, .56);
    const tw = forest ? 12 : 10, th = forest ? 7 : 5;
    const tx = (i) => 10 + Math.round(i * 1234 / tw);
    const ty = (i) => 12 + Math.round(i * (forest ? 646 : 620) / th);
    const previous = new Map();
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols;) {
            if (!solid(x, y)) {
                x++;
                continue;
            }
            const left = x;
            do {
                x++;
            } while (x < cols && x % tw && solid(x, y));
            const w = (x - left) * unit, u = tx(left % tw), v = ty(y % th);
            const last = previous.get(left);
            if (last && y % th && last.w === w && last.y + last.h === y * unit) {
                last.h += unit;
                last.sh = ty(y % th + 1) - last.v;
            }
            else {
                const p = { kind: 'wall', image: stone, u, v, sw: tx(left % tw + x - left) - u, sh: ty(y % th + 1) - v,
                    x: left * unit, y: y * unit, w, h: unit, turn: 0, line: 0, tint: wallTint };
                wall.push(p);
                previous.set(left, p);
            }
        }
    }
    if (forest)
        for (const p of wall) {
            if (Math.floor(p.x / (tw * unit)) % 2) {
                p.flipX = true;
                p.u = 1254 - p.u - p.sw;
            }
            if (Math.floor(p.y / (th * unit)) % 2) {
                p.flipY = true;
                p.v = 670 - p.v - p.sh;
            }
        }
    function runs(length, enabled, draw) {
        for (let i = 0; i < length;) {
            if (!enabled(i)) {
                i++;
                continue;
            }
            const a = i++;
            while (i < length && enabled(i))
                i++;
            const count = Math.ceil((i - a) / 12);
            for (let j = 0; j < count; j++)
                draw(a + Math.round((i - a) * j / count), a + Math.round((i - a) * (j + 1) / count));
        }
    }
    for (let y = 0; y < rows; y++) {
        const line = y * unit;
        runs(cols, x => solid(x, y) && !solid(x, y + 1), (a, b) => {
            const w = (b - a) * unit, r = hash(a, y);
            if (!forest || b - a < 3)
                return;
            for (let i = a; i < b; i++)
                if (grid[y + 2]?.[i])
                    return;
            const sw = Math.min(1220, w * 4);
            edges.push({ kind: 'ceiling', image: stone, u: 16 + r % (1221 - sw), v: 1111, sw, sh: 128,
                x: a * unit, y: line + unit - 4, w, h: 14 + r % 10, line: line + unit, turn: 0, tint: '#8295ab' });
        });
        runs(cols, x => grid[y][x] === 2, (a, b) => {
            const w = (b - a) * unit, r = hash(a, y), x = a * unit;
            const height = forest ? 16 + r % 3 : 17;
            const step = { kind: 'bridge', image: stone, u: 0, v: forest ? 959 : 1118, sw: 0,
                sh: forest ? 88 : 98, x, y: line - (forest ? 3 : 1), w, h: height, line, turn: 0, tint: topTint };
            const cap = forest ? 12 : 10;
            const sw = Math.min(1090, Math.round((w - cap * 2) * 4.2));
            tops.push({ ...step, u: forest ? 5 : 36, sw: 64, w: cap }, { ...step, u: forest && sw < 550 && (r & 1) ? 350 : 80 + r % (1091 - sw), sw, x: x + cap, w: w - cap * 2 }, { ...step, u: forest ? 1186 : 1154, sw: 64, x: x + w - cap, w: cap });
        });
        runs(cols, x => solid(x, y) && !solid(x, y - 1), (a, b) => {
            const r = hash(a, y), w = (b - a) * unit;
            let deep = true;
            for (let i = a; i < b; i++)
                if (!solid(i, y + 1))
                    deep = false;
            const sw = Math.min(1230, Math.round(w * 3.45));
            const h = forest ? (deep ? 46 : 36) : (deep && b - a >= 5 ? 62 : 26);
            const above = forest ? Math.round(h * 38 / 165) : 1;
            tops.push({ kind: 'floor', image: stone, u: 12 + r % (1231 - sw), v: forest ? 701 : 715,
                sw, sh: forest ? 203 : h === 62 ? 337 : 99, x: a * unit, y: line - above, w, h: h + above,
                line, turn: 0, tint: faceTint, flipX: !!(r & 1) });
        });
    }
    for (let x = 0; x < cols; x++)
        for (const side of [-1, 1]) {
            runs(rows, y => solid(x, y) && !solid(x + side, y), (a, b) => {
                const line = (side < 0 ? x : x + 1) * unit, r = hash(x, a);
                const margin = solid(x, a - 1) ? 0 : 5;
                const w = (b - a) * unit - margin, sw = Math.min(1200, w * 5);
                const h = forest ? 13 + r % 6 : 8;
                const cx = line - side * (forest ? 3 : 4);
                edges.push({ kind: 'side', image: stone, u: 15 + r % (1222 - sw), v: forest ? 1111 : 720,
                    sw, sh: forest ? 102 : 52, x: cx - w / 2, y: ((a + b) * unit + margin - h) / 2,
                    w, h, turn: -side, line, tint: forest ? '#9aacc0' : wallTint });
            });
        }
    return wall.concat(tops, edges);
}
