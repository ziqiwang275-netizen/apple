// 世界坐标向下为正。只在生成地牢、破墙时重建，不消耗关卡随机数。
// Creator 的场景裁切只影响显示，落脚线来自原始地牢。
export type TerrainKind = 'wall' | 'ceiling' | 'side' | 'floor' | 'bridge' | 'gallery' | 'canopy' | 'moss';
export type TerrainPiece = {
    kind: TerrainKind;
    image: string;
    u: number; v: number; sw: number; sh: number;
    x: number; y: number; w: number; h: number;
    turn: number; // 绕中心旋转的四分之一圈数
    line: number; // 实际碰撞边，独立于装饰余量
    tint: string;
    opacity?: number;
    flipX?: boolean;
    flipY?: boolean;
};

// 暗室与通道在显示副本上补成整墙，打破暗壁后重新从真实碰撞格取样。
export function terrainMask(grid: Uint8Array[],
    rooms: {tx:number;ty:number;tw:number;th:number;hidden?:boolean}[],
    walls: {tx0:number;ty0:number;tw:number;th:number;broken:boolean;secretRoomId:number}[]) {
    let view=grid;
    for(const cw of walls) {
        const room=rooms[cw.secretRoomId];
        if(cw.broken || !room?.hidden) continue;
        if(view===grid) view=grid.map(row=>row.slice());
        for(let y=room.ty; y<room.ty+room.th; y++) view[y].fill(1,room.tx,room.tx+room.tw);
        const right=room.tx>=cw.tx0+cw.tw;
        for(let y=cw.ty0; y<cw.ty0+cw.th; y++)
            view[y].fill(1,right?cw.tx0+cw.tw:room.tx+room.tw,right?room.tx:cw.tx0);
    }
    return view;
}

export function buildTerrain(grid: Uint8Array[], unit: number, chapter: number, accent: string,
    rooms: {tx:number;ty:number;tw:number;th:number;role:string;hidden?:boolean}[] = []): TerrainPiece[] {
    const rows = grid.length, cols = grid[0].length, forest = chapter === 1;
    const stone=forest?'forest_terrain':'masonry_'+chapter;
    const wall: TerrainPiece[] = [], edges: TerrainPiece[] = [], tops: TerrainPiece[] = [];
    const solid = (x: number, y: number) => {
        const t = grid[y]?.[x] ?? 1;
        return t === 1 || t === 3;
    };
    const hash = (x: number, y: number) => {
        const n = Math.imul(x + 37, 73856093) ^ Math.imul(y + 13, 19349663);
        return (n ^ n >>> 13) >>> 0;
    };
    function shade(base: number, amount: number) {
        const rgb = parseInt(accent.slice(1), 16);
        return '#' + [16,8,0].map(s => Math.round(base + amount * (rgb >> s & 255)).toString(16).padStart(2,'0')).join('');
    }
    // 林廊的窗洞在岩面后，树冠压住接缝。以房间和格坐标分配，不占用游戏随机数。
    const middle: TerrainPiece[] = [], details: TerrainPiece[] = [];
    const kit = 'ch01_environment';
    if (forest) for (const room of rooms) {
        if (room.hidden) continue;
        const {tx,ty,tw,th,role}=room;
        const x=tx*unit, y=ty*unit, w=tw*unit, h=th*unit, r=hash(tx,ty);
        const hall=role==='start'||role==='boss'||role==='arena'||role==='vault';
        if (hall || (role!=='shaft' && r%3===0)) {
            const wide=w>620, span=wide?w/2:w;
            for(let i=0;i<(wide?2:1);i++) {
                middle.push({kind:'gallery',image:kit,u:742,v:111,sw:234,sh:168,
                    x:x+span*i-4,y:y-12,w:span+8,h:h+27,line:y,turn:0,
                    tint:'#bbd6e5',opacity:hall?136:93,flipX:!!((r+i)&1)});
            }
        }
    }
    // 地图边界外延续同一块岩面，长屏和贴边出生房不出现一线天空。
    if (forest) {
        const width=cols*unit, height=rows*unit;
        for (const [x,y,w,h] of [[-480,-800,480,height+1600],[width,-800,480,height+1600],
            [0,-800,width,800],[0,height,width,800]]) {
            for (let j=y;j<y+h;j+=280) for(let i=x;i<x+w;i+=480) {
                const dw=Math.min(480,x+w-i), dh=Math.min(280,y+h-j);
                wall.push({kind:'wall',image:stone,u:10,v:12,sw:Math.round(1234*dw/480),sh:Math.round(646*dh/280),
                    x:i,y:j,w:dw,h:dh,turn:0,line:0,tint:'#788da6'});
            }
        }
    }
    const wallTint = forest ? '#788da6' : ['','','#8888a0','#a09a98','#638295','#988593','#626b79','#a48b82','#9b88a7','#526784','#978e82','#7f8cb0','#9e767d'][chapter];
    const topTint = forest ? '#ffffff' : shade(164, .35);
    const faceTint = forest ? '#f2f7ff' : shade(130, .43);

    // 以世界坐标连续取样，先合并横向实体，再合并同宽的行。材质跨过格缝和房间。
    const tw=forest?12:8, th=forest?7:4;
    const tx=(i:number) => forest ? 10+Math.round(i*1234/tw) : 2+Math.round(i*500/tw);
    const ty=(i:number) => forest ? 12+Math.round(i*646/th) : 1+Math.round(i*246/th);
    const previous = new Map<number,TerrainPiece>();
    for (let y=0; y<rows; y++) {
        for (let x=0; x<cols;) {
            if (!solid(x,y)) { x++; continue; }
            const left = x;
            do { x++; } while (x<cols && x%tw && solid(x,y));
            const w = (x-left)*unit, u = tx(left%tw), v = ty(y%th);
            const last = previous.get(left);
            if (last && y%th && last.w===w && last.y+last.h===y*unit) {
                last.h += unit;
                last.sh = ty(y%th+1)-last.v;
            } else {
                const p: TerrainPiece = {kind:'wall',image:stone,u,v,sw:tx(left%tw+x-left)-u,sh:ty(y%th+1)-v,
                    x:left*unit,y:y*unit,w,h:unit,turn:0,line:0,tint:wallTint};
                wall.push(p);
                previous.set(left,p);
            }
        }
    }

    // 镜像接续岩层，让穿过大块实墙的树根在边界连续。
    for (const p of wall) {
        if (Math.floor(p.x/(tw*unit))%2) { p.flipX=true; p.u=(forest?1254:504)-p.u-p.sw; }
        if (forest && Math.floor(p.y/(th*unit))%2) { p.flipY=true; p.v=670-p.v-p.sh; }
    }

    // 每条暴露边只处理一次。转角处止于相邻实体，长边等分，避免末端多出一截碎片。
    function runs(length: number, enabled: (i:number)=>boolean, draw: (a:number,b:number)=>void) {
        for (let i=0; i<length;) {
            if (!enabled(i)) { i++; continue; }
            const a=i++;
            while (i<length && enabled(i)) i++;
            const count=Math.ceil((i-a)/12);
            for(let j=0; j<count; j++) draw(a+Math.round((i-a)*j/count),a+Math.round((i-a)*(j+1)/count));
        }
    }
    for (let y=0; y<rows; y++) {
        const line=y*unit;
        runs(cols,x=>solid(x,y) && !solid(x,y+1),(a,b)=>{
            const w=(b-a)*unit, r=hash(a,y);
            // 短边、矮通道不挂藤。整段只放一处下垂轮廓。
            if (!forest) {
                edges.push({kind:'ceiling',image:stone,u:102,v:260,sw:295,sh:15,
                    x:a*unit,y:line+unit-4,w,h:4,line:line+unit,turn:0,tint:wallTint,opacity:97});
                return;
            }
            if (b-a<3) return;
            for(let i=a; i<b; i++) if(grid[y+2]?.[i]) return;
            if (w>=180) {
                const length=Math.min(w,210+r%115);
                middle.push({kind:'canopy',image:kit,u:1265,v:111,sw:233,sh:91,
                    x:a*unit+(r&1?w-length:0),y:line+unit-14,w:length,h:Math.min(84,length*.32),
                    line:line+unit,turn:0,tint:'#91b7c3',flipX:!!(r&1)});
            }
            const sw=Math.min(1220,w*4);
            edges.push({kind:'ceiling',image:stone,u:16+r%(1221-sw),v:1111,sw,sh:128,
                x:a*unit,y:line+unit-4,w,h:14+r%10,line:line+unit,turn:0,tint:'#8295ab'});
        });
        runs(cols,x=>grid[y][x]===2,(a,b)=>{
            const w=(b-a)*unit, r=hash(a,y), x=a*unit;
            // 透空跳台仅保留薄面和两端。接入井口时露出端点，不与实心地板连成一条线。
            const height=forest ? 16+r%3 : 17;
            const step: TerrainPiece={kind:'bridge',image:stone,u:0,v:forest?959:253,sw:0,
                sh:forest?88:47,x,y:line-(forest?3:1),w,h:height,line,turn:0,tint:topTint};
            if (forest) {
                // 林廊薄台沿用整块原画，端头和台腹连续，避免随机裁口处产生直角断层。
                tops.push({...step,u:5,sw:1245,flipX:!!(r&1)});
                return;
            }
            // 单向台只取端头和薄唇，保留通透下沿。
            tops.push({...step,u:56,sw:392});
        });
        runs(cols,x=>solid(x,y) && !solid(x,y-1),(a,b)=>{
            const r=hash(a,y), w=(b-a)*unit;
            let deep=true;
            for(let i=a;i<b;i++) if(!solid(i,y+1)) deep=false;
            if (!forest) {
                // 厚平台按长度裁取，窄转角不挤压整幅托架。
                const sw=Math.min(392,Math.round(w*2.75));
                const height=Math.min(deep?54:32,Math.round(w*.34));
                tops.push({kind:'floor',image:stone,u:252-Math.floor(sw/2),v:253,sw,
                    sh:deep?144:82,x:a*unit,y:line-1,w,h:height+1,line,turn:0,tint:faceTint});
                return;
            }
            const sw=Math.min(1230,Math.round(w*3.45));
            const h=deep?46:36;
            const above=Math.round(h*38/165);
            // 石台保留原落脚线，取古廊台面的苔藓与垂藤。薄台不加厚托架。
            {
                const crop=Math.min(368,Math.round(w*1.45));
                details.push({kind:'moss',image:kit,u:1119+r%(369-crop),v:390,sw:crop,sh:deep?73:36,
                    x:a*unit,y:line-7,w,h:deep?42:20,line,turn:0,tint:'#c1dcc8',opacity:213,flipX:!!(r&2)});
            }
            tops.push({kind:'floor',image:stone,u:12+r%(1231-sw),v:701,
                sw,sh:203,x:a*unit,y:line-above,w,h:h+above,
                line,turn:0,tint:faceTint,flipX:!!(r&1)});
        });
    }
    for(let x=0;x<cols;x++) for(const side of [-1,1]) {
        runs(rows,y=>solid(x,y) && !solid(x+side,y),(a,b)=>{
            const line=(side<0?x:x+1)*unit, r=hash(x,a);
            // 外角让开顶面，内角收到下一层地面。不在通道里伸出假台阶。
            const margin=solid(x,a-1)?0:5;
            const w=(b-a)*unit-margin, sw=Math.min(1200,w*5);
            const h=forest?13+r%6:5;
            const cx=line-side*(forest?3:2.5);
            edges.push({kind:'side',image:stone,u:forest?15+r%(1222-sw):103,v:forest?1111:260,
                sw:forest?sw:294,sh:forest?102:15,x:cx-w/2,y:((a+b)*unit+margin-h)/2,
                w,h,turn:-side,line,tint:forest?'#9aacc0':wallTint,opacity:forest?255:119});
        });
    }
    return middle.concat(wall,tops,edges,details);
}
