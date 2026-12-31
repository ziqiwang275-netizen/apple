// 世界坐标向下为正。只在生成地牢、破墙时重建，不消耗关卡随机数。
// Creator 的场景裁切只影响显示，落脚线来自原始地牢。
export type TerrainKind = 'wall' | 'ceiling' | 'side' | 'floor' | 'bridge' | 'gallery' | 'canopy' | 'moss' | 'corbel' | 'haunch';
export type TerrainPiece = {
    kind: TerrainKind;
    image: string;
    u: number; v: number; sw: number; sh: number;
    x: number; y: number; w: number; h: number;
    turn: number; // 绕中心旋转的四分之一圈数
    line: number; // 实际碰撞边，独立于装饰余量
    tint: string;
    opacity?: number;
    leftCap?: number;
    rightCap?: number;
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
    const topTint = forest ? '#ffffff' : shade(180, .29);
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

    // 边界外只做显示延伸，避免长屏从最后一排实墙下看到天空。
    if (!forest) {
        for(let y=-th*5;y<rows+th*5;y+=th) {
            for(let x=-tw*2;x<cols+tw*2;x+=tw) {
                const top=x<0||x>=cols ? y : Math.max(y,rows);
                if(y>=0 && top>=y+th) continue;
                const start=y<0?y:top, v=ty(start-y);
                wall.push({kind:'wall',image:stone,u:tx(0),v,sw:500,sh:ty(th)-v,
                    x:x*unit,y:start*unit,w:tw*unit,h:(y+th-start)*unit,turn:0,line:0,tint:wallTint});
            }
        }
    }
    // 横向镜像连续取样。鳞片、拱顶等有上下方向，保留其朝向。
    for (const p of wall) {
        if (Math.floor(p.x/(tw*unit))%2) { p.flipX=true; p.u=(forest?1254:504)-p.u-p.sw; }
        if (forest && Math.floor(p.y/(th*unit))%2) { p.flipY=true; p.v=670-p.v-p.sh; }
    }

    // 每条暴露边只处理一次。转角处止于相邻实体，长边等分，避免末端多出一截碎片。
    function runs(length: number, enabled: (i:number)=>boolean, draw: (a:number,b:number)=>void, span=12) {
        for (let i=0; i<length;) {
            if (!enabled(i)) { i++; continue; }
            const a=i++;
            while (i<length && enabled(i)) i++;
            const count=Math.ceil((i-a)/span);
            for(let j=0; j<count; j++) draw(a+Math.round((i-a)*j/count),a+Math.round((i-a)*(j+1)/count));
        }
    }
    for (let y=0; y<rows; y++) {
        const line=y*unit;
        runs(cols,x=>solid(x,y) && !solid(x,y+1),(a,b)=>{
            const w=(b-a)*unit, r=hash(a,y);
            // 短边、矮通道不挂藤。整段只放一处下垂轮廓。
            if (!forest) {
                // 檐口取背光面，避免把天花底边误读成平台。只在宽厅封闭内角接半拱。
                const rim=line+unit;
                edges.push({kind:'ceiling',image:stone,u:104,v:270,sw:296,sh:14,
                    x:a*unit,y:rim-6,w,h:6,line:rim,turn:0,tint:wallTint,opacity:155});
                if(b-a>=5)for(const right of [false,true]){
                    const ix=right?b-1:a;
                    const wallX=ix+(right?1:-1);
                    if(grid[y+1]?.[ix+(right?-1:1)]!==0||!solid(wallX,y+1)||!solid(wallX,y+2)||
                        grid[y+2]?.[ix]!==0||grid[y+1]?.[ix]!==0)continue;
                    // 借原石托的斜切下沿连接立面，收在角内，不占用井口和薄台。
                    edges.push({kind:'haunch',image:stone,u:252,v:282,sw:186,sh:115,
                        x:right?b*unit-46:a*unit-3,y:rim-5,w:49,h:39,line:rim,
                        turn:0,flipX:right,tint:wallTint});
                }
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
            const step={kind:'bridge' as const,image:stone,x,w,line,turn:0,tint:topTint};
            const left=solid(a-1,y),right=solid(b,y);
            if (forest) {
                // 悬空端保留原画收尖，靠墙一侧从完整石腹接入，不在墙脚留凹口。
                const trim=118+r%140;
                const u=left?trim:8, end=right?1254-trim:1248;
                tops.push({...step,u,v:959,sw:end-u,sh:88,y:line-3,h:16+r%3,flipX:left===right && !!(r&1)});
                return;
            }
            // 保留手绘端头与斜切侧面，薄台下方不挂整枚承重纹章。
            // 窄台沿用同一轮廓，宽台仅延长两只端头之间的素面。
            const u=left?104:56,end=right?400:448;
            tops.push({...step,u,v:254,sw:end-u,sh:58,y:line-1,h:19,
                leftCap:left?0:48,rightCap:right?0:48});
        });
        runs(cols,x=>solid(x,y) && !solid(x,y-1),(a,b)=>{
            const r=hash(a,y), w=(b-a)*unit;
            let deep=true;
            for(let i=a;i<b;i++) if(!solid(i,y+1)) deep=false;
            if (!forest) {
                // 石沿连续通过长廊，托架完整收尖。浅墙压低台腹，不让图案悬到通道里。
                const x=a*unit, width=Math.min(156,w);
                const h=Math.min(deep?49:27,Math.round(width*.33));
                tops.push({kind:'corbel',image:stone,u:64,v:279,sw:376,sh:119,
                    x:x+(w-width)/2,y:line+8,w:width,h,line,turn:0,tint:faceTint});
                tops.push({kind:'floor',image:stone,u:100,v:254,sw:304,
                    sh:28,x,y:line-1,w,h:12,line,turn:0,tint:topTint});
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
        },forest?12:17);
    }
    for(let x=0;x<cols;x++) for(const side of [-1,1]) {
        runs(rows,y=>solid(x,y) && !solid(x+side,y),(a,b)=>{
            const line=(side<0?x:x+1)*unit, r=hash(x,a);
            // 外角让开顶面，内角收到下一层地面。不在通道里伸出假台阶。
            const margin=solid(x,a-1)?0:forest?5:10;
            const w=(b-a)*unit-margin, sw=Math.min(1200,w*5);
            const h=forest?13+r%6:8;
            const cx=line-side*(forest?3:4);
            edges.push({kind:'side',image:stone,u:forest?15+r%(1222-sw):103,v:forest?1111:270,
                sw:forest?sw:294,sh:forest?102:15,x:cx-w/2,y:((a+b)*unit+margin-h)/2,
                w,h,turn:-side,line,tint:forest?'#9aacc0':wallTint,opacity:forest?255:146});
        });
    }
    return middle.concat(wall,tops,edges,details);
}
