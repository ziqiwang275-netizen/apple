// 0–3 为原四帧，4–5 是独立过渡姿势，6–7 仅用于终章展翼。脚底距格底 4 px。
export const frameSize=[144,176,160,256,256];
export const frameTop=[0,144,320,480,736];
type Profile = {
    widths:number[];
    step:number; // 走完一轮的世界距离
    // 振翅时长占比，分开下压和回收。三个分界后接第 4 帧。
    wing:number[];
    // 按本次蓄力总长归一，最后一帧留给出手。
    lift:number[];
    // 对应帧施法点相对脚点的世界坐标，正 X 向前。
    boss:number[][];
    variant:number[][];
    second?:number[][];
};
export const profiles:Record<number,Profile>={
    2:{widths:[63,100,81,140],step:36,wing:[.20,.43,.74],lift:[.17,.46,.72],
       boss:[[38,65],[39,65],[40,65],[42,56]],variant:[[22,24],[27,38],[25,63],[29,45]]},
    3:{widths:[62,98,86,139],step:39,wing:[.29,.48,.74],lift:[.18,.41,.72],
       boss:[[4,55],[4,55],[5,51],[2,29]],variant:[[24,26],[27,34],[26,22],[26,25]]},
    4:{widths:[64,97,81,138],step:34,wing:[.32,.54,.77],lift:[.14,.33,.64],
       boss:[[42,56],[42,84],[45,115],[49,94]],variant:[[26,18],[26,36],[23,61],[27,52]]},
    5:{widths:[63,98,83,151],step:32,wing:[.21,.40,.72],lift:[.2,.45,.78],
       boss:[[57,17],[58,23],[58,35],[59,11]],variant:[[17,28],[22,22],[25,14],[19,19]]},
    6:{widths:[65,99,82,143],step:35,wing:[.34,.52,.71],lift:[.19,.48,.76],
       boss:[[43,27],[43,51],[43,72],[53,52]],variant:[[29,35],[25,38],[19,29],[25,42]]},
    7:{widths:[65,101,87,146],step:41,wing:[.3,.49,.65],lift:[.13,.39,.74],
       boss:[[53,53],[53,65],[44,103],[51,57]],variant:[[23,16],[25,23],[26,41],[27,17]]},
    8:{widths:[64,99,77,138],step:33,wing:[.24,.56,.82],lift:[.22,.44,.69],
       boss:[[5,70],[7,75],[7,76],[7,78]],variant:[[2,41],[2,35],[3,28],[6,37]]},
    9:{widths:[64,99,81,150],step:38,wing:[.26,.5,.8],lift:[.23,.55,.82],
       boss:[[55,24],[50,73],[41,93],[52,57]],variant:[[17,37],[16,39],[14,44],[16,41]]},
    10:{widths:[64,96,83,147],step:40,wing:[.25,.46,.68],lift:[.15,.52,.73],
        boss:[[56,13],[57,77],[54,110],[55,18]],variant:[[29,7],[29,47],[26,62],[32,35]]},
    11:{widths:[64,97,83,137],step:32,wing:[.28,.52,.68],lift:[.2,.46,.75],
        boss:[[41,81],[37,91],[29,112],[39,90]],variant:[[25,30],[24,47],[21,55],[28,46]]},
    12:{widths:[63,99,85,136,170],step:37,wing:[.22,.45,.74],lift:[.13,.41,.76],
        boss:[[53,10],[43,77],[48,122],[54,19]],second:[[11,71],[10,71],[9,70],[29,59]],
        variant:[[31,7],[26,38],[28,57],[33,28]]},
};

// 手绘领主每帧的施法源，按脚底和正面方向量取。仅给光效定位，弹道仍由战斗控制器计算。
const paintedFocus:Record<number,number[][]>={
    2:[[38,62],[39,61],[44,64],[41,57],[42,62],[38,39]],
    3:[[10,50],[9,51],[10,50],[15,30],[3,46],[2,28]],
    4:[[41,51],[41,73],[42,102],[54,84],[32,75],[46,31]],
    5:[[53,15],[55,19],[63,18],[67,5],[56,24],[51,14]],
    6:[[46,28],[44,49],[47,76],[55,56],[47,60],[46,19]],
    7:[[56,52],[52,65],[38,101],[56,56],[48,71],[48,39]],
    8:[[1,64],[0,62],[0,63],[0,66],[-1,62],[-1,63]],
    9:[[57,21],[53,79],[46,103],[64,61],[54,82],[50,51]],
    10:[[62,9],[62,75],[60,120],[67,7],[43,73],[54,3]],
    11:[[44,80],[40,93],[28,111],[47,87],[44,86],[42,64]],
    12:[[52,12],[45,76],[47,125],[58,16],[42,84],[57,11]],
};
const paintedVariant:Record<number,number[][]>={
    2:[[22,23],[24,35],[22,59],[31,39],[22,46],[19,31]],
    3:[[24,23],[21,40],[28,21],[24,21],[25,25],[20,41]],
    4:[[23,15],[26,35],[22,56],[28,42],[23,37],[28,20]],
    5:[[17,10],[21,9],[23,8],[13,11],[13,15],[17,13]],
    6:[[28,34],[25,37],[20,25],[27,41],[21,46],[23,29]],
    7:[[24,15],[24,26],[27,37],[26,20],[26,30],[26,21]],
    8:[[2,36],[4,26],[5,23],[5,33],[6,23],[3,31]],
    9:[[14,38],[12,41],[10,47],[14,49],[16,41],[18,47]],
    10:[[30,3],[26,39],[27,55],[36,27],[33,7],[29,22]],
    11:[[23,30],[22,45],[22,56],[24,43],[18,40],[19,31]],
    12:[[32,4],[29,41],[26,56],[37,24],[24,46],[32,18]],
};
const wingedFocus=[[10,72],[7,70],[8,72],[34,67],[10,75],[4,73],[8,72],[21,70]];

type Actor={
    kind:string; phase:number; x:number; castKind?:string; castTimer:number; skillCd:number;
    hitFlash:number; lungeTimer:number; stunTimer:number; phaseTransTimer:number;
};
type Track={x:number; stride:number; moved:number; col:number; row:number; diveAt?:number; guardAt?:number; dashAt?:number};
// 一步的承重与腾空分开计时。硬甲停得久，蟹钳短促交替，披风和尾巴滞后半拍。
const contacts=[
    [],[],[.14,.29,.44,.62,.76],[.23,.39,.53,.75,.88],[.12,.25,.46,.59,.72],
    [.11,.23,.41,.61,.76],[.20,.34,.52,.69,.83],[.19,.36,.48,.68,.86],
    [.15,.32,.54,.68,.82],[.13,.29,.42,.62,.76],[.21,.33,.49,.70,.81],
    [.14,.27,.43,.59,.75],[.12,.26,.43,.64,.78],
];
const variantLift=[
    [],[],[.20,.53],[],[],[],[],[.14,.48],[.20,.64],[.24,.66],[.12,.43],[.20,.53],[.12,.43],
];
const stepOrder=[0,4,1,5,2,3];

function footstep(u:number,id:number) {
    const times=contacts[id];
    for(let i=0;i<times.length;i++)if(u<times[i])return stepOrder[i];
    return stepOrder[5];
}

function wings(u:number,limits:number[]) {
    const [a,b,c]=limits;
    if(u<a)return 0;
    if(u<b)return u<a+(b-a)*.53?4:1;
    if(u<c)return 2;
    return u<c+(1-c)*.57?3:5;
}

// 后期领主用本章手绘中间姿势。按起势、抬手、锁定的相对进度选帧，不靠累计帧数。
// 每对数值为从该时点起使用的列号。7、9 章龙喉先压低再上扬，8 章触手向瞳心收拢，
// 10、12 章剑尖先横收再举起，11 章法杖下沉后向上提。末行单独对应魔皇展翼。
const lordLift=[
    [0,0, .12,5, .28,1, .44,4, .63,2],
    [0,0, .15,1, .32,5, .53,4, .72,2],
    [0,0, .21,5, .41,1, .57,4, .76,2],
    [0,0, .10,5, .24,4, .43,1, .65,2],
    [0,0, .16,5, .31,4, .49,1, .69,2],
    [0,0, .12,1, .34,4, .57,2],
    [0,0, .11,4, .27,1, .44,5, .58,6, .77,2],
];

function lordWind(id:number, winged:boolean, kind:string|undefined, wind:number) {
    if(kind==='lunge') {
        // 突袭以向前蓄势为主，保留最高点给站定施法。俯冲姿势只在实际位移时用。
        if(winged)return wind<.23?4:wind<.52?1:5;
        if(id===7 || id===9)return wind<.20?1:wind<.43?0:5;
        if(id===8)return wind<.26?1:wind<.62?5:4;
        if(id===11)return wind<.32?4:5;
        return wind<.22?0:wind<.47?4:1;
    }
    const sequence=lordLift[winged?6:id-7];
    // 召仆长举，弹幕短蓄，震荡波最后才到最高点。
    const t=wind*(kind==='summon'?1.46:kind==='barrage'?1.17:1);
    let i=sequence.length-2;
    while(i>0 && t<sequence[i])i-=2;
    return sequence[i+1];
}

function lordReturn(id:number, winged:boolean, summon:boolean, release:number) {
    if(winged)return summon?(release<.33?2:release<.67?6:5):(release<.36?3:release<.72?7:5);
    if(summon)return release<.30?2:release<.65?4:1;
    if(id===7)return release<.54?3:5;
    if(id===8)return release<.36?3:release<.72?5:1;
    if(id===9)return release<.42?3:release<.78?5:0;
    if(id===11)return release<.34?3:release<.68?5:4;
    return release<(id===10?.56:.63)?3:5;
}

export class RealmMotion {
    private tracks=new WeakMap<Actor,Track>();
    constructor(private id:number,readonly profile:Profile) {}

    focus(e:Actor,painted=false) {
        const track=this.tracks.get(e);
        if(!track) return;
        if(painted && track.row===2)return paintedVariant[this.id][track.col];
        if(painted && track.row>=3)return (track.row===4?wingedFocus:paintedFocus[this.id])[track.col];
        const p=this.profile;
        return (track.row===4?p.second:track.row===3?p.boss:p.variant)?.[track.col];
    }

    sample(e:Actor,clock:number,beat:number,wind:number,release:number,blocked:boolean,distance:number,detail:boolean) {
        let t=this.tracks.get(e);
        if(!t) {
            t={x:e.x,stride:beat/(2*Math.PI)%1,moved:-1,col:0,row:0};
            this.tracks.set(e,t);
        }
        const dx=Math.abs(e.x-t.x);
        t.x=e.x;
        const p=this.profile;
        const cycle=beat/(2*Math.PI)%1;
        const stunned=e.stunTimer>0, hit=e.hitFlash>.055;
        if(e.kind==='normal') {
            t.row=0;
            // 以真实位移推进交替支撑脚，堵墙和暂停时停步，击退或传送不补跑。
            if(dx>.01 && dx<12) { t.moved=clock; t.stride=(t.stride+dx/p.step)%1; }
            t.col=stunned||hit?3:release<.44?2:clock-t.moved>.09?0:footstep(t.stride,this.id);
        } else if(e.kind==='elite') {
            t.row=1;
            t.col=stunned||hit?3:release<.32?2:wings(cycle,p.wing);
        } else if(e.kind==='variant') {
            t.row=2;
            if(stunned) t.col=0;
            else if(this.id===3) {
                // 盾卫格挡瞬间举盾，先退肘再回到护胸。保持近身时压低盾心。
                if(blocked)t.guardAt=clock;
                const since=clock-(t.guardAt??-1);
                t.col=blocked?1:since<.10?5:release<.42?2:release<.83?4:distance<95?3:0;
            } else if(this.id===4) {
                // 治疗是瞬发，生效后珠杖才沿弧线放下。
                const age=4.5-e.skillCd;
                t.col=age<.085?2:age<.155?3:age<.216?4:age<.28?1:age<.37?5:0;
            } else if(this.id===5) {
                if(distance>118) t.diveAt=undefined;
                if(distance<100 && t.diveAt===undefined) t.diveAt=clock;
                const age=clock-(t.diveAt??clock);
                const stroke=t.diveAt===undefined?cycle:Math.max(0,age-.13)/.29%1;
                t.col=release<.4 || hit?3:t.diveAt!==undefined && age<.13?2:
                    stroke<.17?0:stroke<.34?4:stroke<.51?1:stroke<.68?2:stroke<.84?5:3;
            } else if(this.id===6) {
                // 由提灯到抱紧。自爆后实体已移除，不绘制虚构的收招。
                t.col=e.castTimer>0 ? (wind<.12?0:wind<.30?4:wind<.51?1:wind<.71?5:2) : hit?3:0;
            } else if(this.id===10 && blocked && e.castTimer<=0) t.col=1;
            else if(e.castTimer>0) {
                const [start,peak]=variantLift[this.id];
                if(this.id===7)t.col=wind<start?0:wind<.31?5:wind<peak?1:wind<.67?4:2;
                else if(this.id===2 || this.id===8 || this.id===12)
                    t.col=wind<start?0:wind<(start+peak)*.5?1:wind<peak?4:2;
                else t.col=wind<start?0:wind<(start+peak)*.5?4:wind<peak?1:2;
            } else if(this.id===7)t.col=release<.42?3:release<.85?1:0;
            else t.col=release<.42?3:release<.85?5:0;
        } else {
            t.row=e.phase>=2 && p.second?4:3;
            if(stunned) {
                // 巨像失衡时双拳撑地，施法者和持剑者垂下武器。恢复前先收回待机。
                const slump=this.id===3 || this.id===4 || this.id===6 || this.id===10 ||
                    this.id===11 || (this.id===12 && t.row===3);
                t.col=slump && e.stunTimer>.16?5:0;
                t.dashAt=undefined;
            } else if(e.phaseTransTimer>0) {
                // 终章先收剑换翼，再张开双翼，光源始终跟随本阶段的胸核。
                const left=e.phaseTransTimer;
                t.col=t.row===4?(left>.95?0:left>.81?4:left>.65?1:left>.48?5:left>.28?2:left>.16?6:1):
                    left>.86?4:left>.67?1:left>.18?2:5;
            } else if(e.castTimer>0) {
                const [begin,high,hold]=p.lift;
                // 从反向蓄势到锁定，收势只在控制器确认出手后播放。
                if(this.id>=7)t.col=lordWind(this.id,t.row===4,e.castKind,wind);
                else if(e.castKind==='lunge') t.col=wind<begin?0:wind<high?4:1;
                else if(e.castKind==='summon') t.col=wind<.16?4:wind<.34?1:2;
                else if(e.castKind==='barrage') t.col=wind<.10?0:wind<.25?4:wind<high?1:2;
                // 震荡波抬到最高后锁住剪影，真正释放再落拳、挥剑或收杖。
                // 珠杖、提灯的第 4 帧在半举之后。
                else if(this.id===4 || this.id===5 || this.id===6)
                    t.col=wind<begin?0:wind<high?1:wind<(high+hold)*.5?4:2;
                else t.col=wind<begin?0:wind<(begin+high)*.5?4:wind<high?1:2;
            } else if(e.lungeTimer>0) {
                t.dashAt=clock;
                t.col=3;
            } else if(clock-(t.dashAt??-1)<.105) t.col=5;
            else if(this.id>=7 && release<1)t.col=lordReturn(this.id,t.row===4,e.castKind==='summon',release);
            else if(e.castKind==='summon' && release<1) t.col=release<.4?2:release<.72?1:5;
            else if(release<1) t.col=release<.47?3:release<.88?5:0;
            else t.col=0;
        }
        if(!detail && t.col>=4)t.col=t.col===4?1:t.col===6?2:0;
        return t;
    }
}
