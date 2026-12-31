import { EffectAsset, Vec4, Graphics, Label, Material, Node, Rect, Size, Sprite, SpriteFrame, UITransform, resources } from 'cc';
import { createLabel, createUINode, drawBox, hexColor } from '../ui/UIHelper';
import { frameSize, frameTop, profiles, RealmMotion } from './RealmMotion';

// Web 主角 V2 和魔怪 V6 的透明动作采样。所有帧沿用同一个脚底锚点。
// 每把武器 24 帧（待机 4、跑 8、跳 4、出手 6、蓄势、倒地），末尾共用翻滚 8 帧。
const weapons = ['sword_dragon','bow_elf','staff_arcane','whip_crimson','tome_necro','shield_holy','dagger_shadow','flask_thunder'];
const rows: Record<string,number> = {normal:0,elite:1,variant:2,hunter:3,boss:4,ally:8};
// 每行动作的非透明像素并集，四边各留 1 px 采样余量。坐标相对原始帧左上角。
// 共用包围盒和脚底锚点，切换姿势不会抖动，也无需混合整张透明画布。
const foeBounds = [
    [79,115,68,60],[55,79,108,97],[80,104,66,74],[55,98,92,78],
    [52,67,123,109],[31,67,169,110],[52,31,128,146],[27,45,177,132],[73,90,101,86],
];
const heroBounds = [
    [23,22,131,94],[22,31,86,84],[25,31,84,84],[25,31,80,84],
    [25,31,74,84],[25,31,79,84],[25,31,74,84],[25,31,74,84],[32,42,83,73],
];
const props: Record<string,number[]> = {
    golden_reliquary:[26,829,163,104,75], cursed_reliquary:[195,815,148,118,68],
    moon_spring:[349,809,176,125,79], rune:[530,781,146,153,53],
    blood_seal:[684,781,222,154,85], trial_monolith:[913,758,202,177,88],
    gate:[1126,757,182,178,107], awake:[1319,757,182,178,107],
};
// 沿用交互物补图 V1 的部件遮罩，五格共用一张透明图集。尺寸沿用脚底锚点。
const relics:Record<string,number[]>={
    bookshelf:[0,64],coffin:[1,84],blood_altar:[2,76],runestone_pedestal:[3,50],arcane_shrine:[4,58],
};
type Pulse = {x:number;y:number;start:number;colour:string;radius:number};
type RealmFoe=Foe & {animPhase:number;stunTimer:number;phaseTransTimer:number;skillCd:number;hitFlash:number;
    flying:boolean;lungeTimer:number;x:number;y:number;sprNode:Node};
type Fall={node:Node; sprite:Sprite; start:number; x:number; y:number; angle:number; duration:number; air:boolean};
// 各章步频、翼拍频率、蓄力后倾、施法抬升、收势时间。只驱动图层，不回写角色或技能。
const motion=[
    [],[],[2.8,2.6,4,5,.22],[2.1,2.2,3,0,.32],[2.4,1.9,5,7,.28],
    [3.2,3.5,6,2,.18],[2.4,2.3,4,6,.30],[2.9,2.8,5,0,.24],
    [2.2,1.8,3,5,.28],[2.6,2.1,4,0,.30],[2.3,2.0,3,4,.26],
    [2.5,2.4,5,6,.23],[3.1,3.2,6,2,.21],
];
const realmLight=['','','#c395ff','#ffac45','#8affef','#ff7382','#79ffc8','#ffa04a','#ef83ff','#a0ecff','#ffe399','#9acfff','#ff4867'];
const inkTop=[0,0,0,176,432];
const strideTop=[0,304,144,480,736];
// 按章从新关键帧量取的局部光源（法书、熔炉、珠杖、剑尖等）。X 朝敌人正面。
const lordFocus=[[],[],[45,69],[8,51],[46,112],[56,28],[52,77],[40,101],[4,80],[40,96],[21,118],[44,106],[44,107]];
const variantFocus=[[],[],[27,52],[25,28],[23,56],[23,24],[20,25],[21,32],[2,37],[13,41],[25,30],[21,57],[31,28]];
export class ChapterOneArt {
    private sheets: SpriteFrame[] = [];
    private rim?: Material;
    private foeMaterial?: Material;
    private paintedMaterial?: Material;
    private strideMaterial?: Material;
    private outlined=false;
    private frames = new Map<string,SpriteFrame>();
    private disposed = false;
    private pulses: Pulse[] = [];
    private lastHit = -1;
    private blocked=new WeakMap<RealmFoe,number>();
    private strikes=new WeakMap<RealmFoe,number>();
    private windups=new WeakMap<RealmFoe,number>();
    private animation?:RealmMotion;
    private falls:Fall[]=[];

    release(e:RealmFoe) {
        if(this.chapter>1 && e.kind!=='hunter') this.strikes.set(e,this.clock);
    }

    // 只接管屏内已显示的精灵。实体、掉落和经验仍在击杀帧结算。
    fall(e:RealmFoe) {
        const node=e.sprNode;
        if(this.chapter===1 || e.kind==='hunter' || !node.active || !this.sheets[3]) return false;
        const sprite=node.getComponent(Sprite);
        if(!sprite || !sprite.spriteFrame || (sprite.spriteFrame.texture!==this.sheets[3].texture &&
            sprite.spriteFrame.texture!==this.sheets[4]?.texture && sprite.spriteFrame.texture!==this.sheets[5]?.texture &&
            sprite.spriteFrame.texture!==this.sheets[6]?.texture)) return false;
        if(this.falls.length>=8) this.falls.shift()!.node.destroy();
        this.falls.push({node,sprite,start:this.clock,x:e.x,y:e.y,angle:node.angle,
            duration:e.kind==='boss' ? .34 : e.flying ? .24 : .18,air:e.flying});
        return true;
    }

    drawFalls(ox:number,oy:number) {
        for(let i=this.falls.length-1;i>=0;i--) {
            const f=this.falls[i], t=(this.clock-f.start)/f.duration;
            if(t>=1) {f.node.destroy();this.falls.splice(i,1);continue;}
            const back=f.node.scale.x;
            const dy=f.air?6+10*t-32*t*t:4*t-12*t*t;
            f.node.setPosition(ox+f.x+back*12*t,oy-f.y+dy);
            f.node.angle=f.angle-back*(f.air?38:17)*t*t;
            f.sprite.color=hexColor(t<.17?'#ffdfc1':'#b58fa3',Math.round(212*(1-t*t)));
        }
    }

    guardFlash(e:RealmFoe) { this.blocked.set(e,this.clock+.12); }
    private guarding(e:RealmFoe) { return (this.blocked.get(e) ?? -1)>this.clock; }
    private attackTime = -1;
    private attackDir = 1;
    private dashX = 0;
    private walk = 0;
    private stride = 0;
    private lastStep = -1;
    clock = 0;

    constructor(private readonly chapter=1) {
        resources.load('sprites/ch01_hero_rim',EffectAsset,(err,asset)=>{
            if (err || this.disposed || !asset) return;
            const material=new Material();
            material.initialize({effectAsset:asset});
            this.rim=material;
            if(profiles[chapter]){
                this.foeMaterial=new Material();
                this.foeMaterial.initialize({effectAsset:asset});
                this.paintedMaterial=new Material();
                this.paintedMaterial.initialize({effectAsset:asset});
                this.strideMaterial=new Material();
                this.strideMaterial.initialize({effectAsset:asset});
                this.bindFoeLight();
            }
        });
        const sheets=['ch01_environment','ch01_hunter_motion','ch01_foes'];
        if (chapter>1) sheets.push('fauna_'+chapter);
        if(profiles[chapter]) {
            this.animation=new RealmMotion(chapter,profiles[chapter]);
            sheets.push('fauna_motion_'+chapter,'fauna_ink_'+chapter,'fauna_stride_'+chapter);
        }
        resources.load('sprites/field_relics/spriteFrame',SpriteFrame,(err,sf)=>{
            if(!err && sf && !this.disposed) { sf.addRef(); this.sheets[7]=sf; }
        });
        // 旧四帧只在手绘图集缺失时加载，避免每局重复解码两套动作。
        let fallback=false;
        const load=(i:number)=>{
            const name=sheets[i];
            resources.load('sprites/'+name+'/spriteFrame',SpriteFrame,(err,sf)=>{
                if(err || !sf) {
                    if(!this.disposed && i>=5 && !fallback) {
                        fallback=true;
                        load(4);
                    }
                    return;
                }
                if(i>=4) sf.addRef();
                if(!this.disposed){
                    this.sheets[i]=sf;
                    if(i>=4)this.bindFoeLight();
                }
                else if(i>=4) sf.decRef();
            });
        };
        sheets.forEach((_,i)=>{if(i!==4)load(i);});
    }

    private bindFoeLight() {
        if(this.sheets[5])this.paintedMaterial?.setProperty('paintedHeight',this.sheets[5].texture.height);
        if(this.sheets[6])this.strideMaterial?.setProperty('paintedHeight',this.sheets[6].texture.height);
        if(!this.foeMaterial || !this.sheets[4])return;
        const c=hexColor(realmLight[this.chapter]);
        this.foeMaterial.setProperty('foeLight',new Vec4(c.r/255,c.g/255,c.b/255,this.sheets[4].texture.height));
    }

    dispose() {
        this.disposed=true;
        this.rim?.destroy();
        this.foeMaterial?.destroy();
        this.paintedMaterial?.destroy();
        this.strideMaterial?.destroy();
        this.frames.forEach(frame=>frame.destroy());
        this.frames.clear();
        this.sheets[4]?.decRef();
        this.sheets[5]?.decRef();
        this.sheets[6]?.decRef();
        this.sheets[7]?.decRef();
    }

    private set(node: Node, sheet:number, u:number,v:number,w:number,h:number, width:number, footX:number,footY:number) {
        const src=this.sheets[sheet];
        if (!src || !node.isValid) return false;
        const key=sheet+':'+u+':'+v;
        let frame=this.frames.get(key);
        if (!frame) {
            frame=new SpriteFrame();
            frame.packable=false;
            frame.reset({texture:src.texture,rect:new Rect(u,v,w,h),originalSize:new Size(w,h)});
            this.frames.set(key,frame);
        }
        const sprite=node.getComponent(Sprite)!;
        if (sprite.spriteFrame!==frame) {
            sprite.spriteFrame=frame;
            const size=node.getComponent(UITransform)!;
            size.setContentSize(width,width*h/w);
            size.setAnchorPoint(footX/w,footY/h);
        }
        return true;
    }

    prop(node:Node,kind:string) {
        const relic=relics[kind];
        if(relic)return this.set(node,7,relic[0]*160,0,160,160,relic[1],80,7);
        const box=props[kind];
        if (!box) return false;
        const [x,y,w,h,width]=box;
        return this.set(node,0,x,y,w,h,width,w/2,4);
    }

    // 深渊契约只在后期出现。与血印、传送石碑分开，金色菱核沿碑身浮动。
    obelisk(g:Graphics,x:number,y:number) {
        const side=(d:number,fill:string)=>{
            g.fillColor=hexColor(fill);
            g.moveTo(x,y+70);g.lineTo(x+d*10,y+53);g.lineTo(x+d*13,y+5);
            g.lineTo(x,y+1);g.close();g.fill();
        };
        side(-1,'#78355d');side(1,'#331535');
        g.lineWidth=2;g.strokeColor=hexColor('#ff93b8');
        g.moveTo(x-13,y+5);g.lineTo(x-10,y+53);g.lineTo(x,y+70);
        g.lineTo(x+10,y+53);g.lineTo(x+13,y+5);g.stroke();
        const h=y+42+Math.sin(this.clock*5)*3;
        g.fillColor=hexColor('#fe4fa1',54);g.circle(x,h,16);g.fill();
        g.fillColor=hexColor('#ffe495');
        g.moveTo(x,h+9);g.lineTo(x+5,h);g.lineTo(x,h-9);g.lineTo(x-5,h);g.close();g.fill();
        g.fillColor=hexColor('#451932');g.roundRect(x-18,y,36,8,2);g.fill();
        g.lineWidth=2;g.strokeColor=hexColor('#c6886a');g.moveTo(x-17,y+8);g.lineTo(x+17,y+8);g.stroke();
    }

    // 仅加载本章的动作补帧。迟到或加载失败时仍可使用原关键姿态。
    realmEnemy(node:Node, e:RealmFoe, distance:number, sx:number,sy:number,face:number) {
        const [stride,wing,lean,rise,recovery]=motion[this.chapter];
        const held=e.stunTimer>0 || e.phaseTransTimer>0;
        const active=!held && e.castTimer>0;
        const boss=e.kind==='boss', elite=e.kind==='elite', normal=e.kind==='normal';
        const beat=e.animPhase*(e.flying?wing:stride);
        const flap=Math.sin(beat);
        const elapsed=this.clock-(this.strikes.get(e)??-10);
        const release=held?1:Math.min(1,elapsed/recovery);
        const strike=Math.sin(Math.PI*Math.sqrt(release));
        if(active && !this.windups.has(e)) this.windups.set(e,e.castTimer);
        if(!active) this.windups.delete(e);
        const progress=active?Math.min(1,((this.windups.get(e)??0)-e.castTimer)*5):0;
        const brace=progress*progress*(3-2*progress)*Math.min(1,e.castTimer*7);
        const recoil=e.hitFlash>0?Math.sin(Math.PI*Math.min(1,e.hitFlash/.12)):0;
        const phase=Math.sin(Math.PI*Math.min(1,Math.max(0,e.phaseTransTimer/1.1)));
        let ready=false;
        const total=this.windups.get(e);
        const windTime=total?Math.max(0,1-e.castTimer/total):0;
        // 普通怪与变种怪共用步态图集，精英与领主沿用原手绘组。
        let sheet=boss || elite?5:6;
        const painted=!!this.sheets[sheet];
        const track=this.animation && (painted || (this.sheets[4] && this.sheets[3])) ?
            this.animation.sample(e,this.clock,beat,windTime,release,this.guarding(e),distance,painted && !!this.sheets[6]):undefined;
        const dive=e.lungeTimer>0 || (this.chapter===5 && e.kind==='variant' && distance<100 &&
            (!track || track.col===2));
        if(track) {
            const size=frameSize[track.row];
            // 步态图集上两排各有六帧，下三排补精英、领主和终章二阶段。
            if(track.col>=4)sheet=6;
            const top=!painted?frameTop[track.row]:sheet===5?inkTop[track.row]:strideTop[track.row];
            const col=track.col>=4 && (elite || boss)?track.col-4:track.col;
            ready=this.set(node,painted?sheet:4,size*col,top,size,size,
                this.animation!.profile.widths[track.row],size/2,4);
        } else if (boss) {
            const row=this.chapter===12 && e.phase>=2?672:384;
            const windup=active || e.phaseTransTimer>0 || release<.38;
            ready=this.set(node,3,windup?288:0,row,288,288,150,144,16);
        } else {
            const attack=normal ? flap<0 && distance>36 : elite ? flap<0 || distance<48 :
                active || (this.chapter===4 && e.skillCd>4.14) || this.guarding(e) || dive;
            const cell=(normal?0:elite?2:4)+((attack||release<.46)&&!held?1:0);
            ready=this.set(node,3,cell%3*192,Math.floor(cell/3)*192,192,192,
                normal?68:elite?100:80,96,elite && cell===3?20:12);
        }
        if(!ready) return false;
        const sprite=node.getComponent(Sprite)!;
        // 手绘组已画明暗和材质，避免再叠一次旧图集的补光。
        const material=painted?(sheet===5?this.paintedMaterial:this.strideMaterial)??null:track?this.foeMaterial??null:null;
        if(sprite.customMaterial!==material)sprite.customMaterial=material;
        // 翼拍与躯干的起伏错开四分之一周期。地面单位绕脚点转动，命中后回正。
        const walking=normal && !held && (!track || this.clock-track.moved<.09);
        const step=track?Math.sin(track.stride*2*Math.PI):flap;
        const swing=held?0:e.flying?Math.cos(beat)*3:walking?step*2:Math.sin(e.animPhase*.74)*.8;
        const lift=e.flying?6+flap*(dive?1:4):walking?Math.max(0,step)*2:0;
        const wind=brace*(boss?1:.68);
        const pitch=swing+lean*(wind-strike)+recoil*(boss?2:6)+phase*4-(dive?7:0);
        node.angle=face*(e.stunTimer>0?-6+recoil*3:pitch);
        node.setPosition(sx+face*(strike*4-wind*3-recoil*2),sy+lift+rise*(wind+phase));
        return true;
    }

    // 光只附在当前手绘帧的喉、瞳、剑尖、杖头或胸核。外围红线仍专门表示实际危险区。
    private lordFlare(g:Graphics,id:number,winged:boolean,x:number,y:number,face:number,
        r:number,colour:string,power:number,flash:boolean) {
        const glow=flash?power:1;
        const edge=r*(flash?1.5-.38*power:1.27-.31*power);
        g.fillColor=hexColor(colour,Math.round(65*glow));
        g.circle(x,y,r*.82);g.fill();
        g.strokeColor=hexColor(colour,Math.round(232*glow));g.lineWidth=2.6;
        if(id===7) {
            // 三缕短烬向龙喉收束。
            for(let i=-1;i<=1;i++){
                const u=x+face*edge*(1.12-.26*i*i),v=y+edge*i*.72;
                g.moveTo(u,v);g.quadraticCurveTo(u-face*r*.25,v-r*.24,x+face*r*.35,y+i*r*.20);
            }
            g.stroke();
        } else if(id===8) {
            // 触手收紧时露出竖瞳。
            g.ellipse(x,y,edge,edge*(.32+.38*power));g.stroke();
            g.fillColor=hexColor('#ffe3ab',Math.round(248*glow));
            g.ellipse(x,y,r*.17,r*.53);g.fill();return;
        } else if(id===9) {
            for(let i=0;i<6;i++){
                const a=i*Math.PI/3,dx=Math.cos(a),dy=Math.sin(a);
                g.moveTo(x+dx*r*.26,y+dy*r*.26);g.lineTo(x+dx*edge,y+dy*edge);
            }
            g.stroke();
        } else if(id===10) {
            // 白金十字剑光。
            g.moveTo(x-edge,y);g.lineTo(x+edge,y);
            g.moveTo(x,y-edge*.65);g.lineTo(x,y+edge*1.34);g.stroke();
        } else if(id===11) {
            const a=face*(power*2.6-.9);
            g.ellipse(x,y,edge*1.27,edge*.54);
            g.moveTo(x,y);g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);g.stroke();
        } else {
            // 血月留一个缺口，展翼时成双弧。限制覆盖面积，保留胸甲轮廓。
            const a=face>0?Math.PI:0;
            g.arc(x,y,edge,a-1.24,a+1.24,false);g.stroke();
            if(winged){g.arc(x,y,edge,a+Math.PI-1.24,a+Math.PI+1.24,false);g.stroke()}
        }
        g.fillColor=hexColor(colour,Math.round(188*glow));g.circle(x,y,r*.47);g.fill();
        g.fillColor=hexColor('#fff6d3',Math.round(245*glow));g.circle(x,y,r*.23);g.fill();
    }

    // 只在真实蓄力、转阶段和受击期间强调施法部位，不挪动预警中心或弹体。
    realmLight(g:Graphics,e:RealmFoe,face:number) {
        const boss=e.kind==='boss', id=this.chapter;
        const transition=boss && e.phaseTransTimer>0;
        const block=!boss && this.guarding(e);
        const heal=!boss && id===4 && e.skillCd>4.14;
        const age=this.clock-(this.strikes.get(e)??-10);
        const flash=age<Math.min(.14,motion[id][4]*.38) && !transition && e.castTimer<=0;
        if(e.stunTimer>0 || !(transition || block || heal || flash || e.castTimer>0)) return;
        const [dx,dy]=this.animation?.focus(e,!!this.sheets[boss?5:6]) ??
            (boss && id===12 && e.phase>=2?[0,68]:boss?lordFocus[id]:variantFocus[id]);
        const {x,y}=e.sprNode.position, a=e.sprNode.angle*Math.PI/180;
        const localX=face*(block && id===10?-23:dx);
        const u=x+localX*Math.cos(a)-dy*Math.sin(a), v=y+dy*Math.cos(a)+localX*Math.sin(a);
        const colour=block?'#ffda82':realmLight[id];
        const power=transition?Math.sin(Math.PI*e.phaseTransTimer/1.1):flash?1-age/.14:
            block ? .8 : heal?(e.skillCd-4.14)/.36:1-Math.min(.9,e.castTimer);
        if(boss && id>=7){
            const duration=Math.min(.14,motion[id][4]*.38);
            const amount=transition?power:flash?1-age/duration:
                1-e.castTimer/(this.windups.get(e) || e.castTimer);
            this.lordFlare(g,id,id===12 && e.phase>=2,u,v,face,13+7*amount,colour,amount,flash);
            return;
        }
        const radius=(boss?13:7)*(1+power*.6);
        g.fillColor=hexColor(colour,64);g.circle(u,v,radius);g.fill();
        g.fillColor=hexColor(colour,145);g.circle(u,v,radius*.54);g.fill();
        g.fillColor=hexColor('#fff6d3',225);g.circle(u,v,radius*.24);g.fill();
        if(flash) return;
        // 治疗珠、星环、结晶与熔炉的光向内聚集。格挡火星向盾外散开。
        g.strokeColor=hexColor(colour,195);g.lineWidth=boss?2.3:1.7;
        if(id===4 || id===11 || (id===2 && boss)){
            g.ellipse(u,v,radius*1.55,radius*(.31+power*.4));g.stroke();
        } else {
            const count=id===7 || id===12?3:4;
            for(let i=0;i<count;i++){
                const a=block?(i-1.5)*.57:(id===7 || id===12)?(i-1)*.55:
                    i*Math.PI*.5+(id===9?0:this.clock*2);
                const ax=face*Math.cos(a),ay=Math.sin(a);
                g.moveTo(u+ax*radius*.74,v+ay*radius*.74);
                g.lineTo(u+ax*radius*1.43,v+ay*radius*1.43);
            }
            g.stroke();
        }
    }

    enemy(node:Node,kind:string,anim:number,phase=1,charge=0) {
        const row=kind==='boss'?(charge>0?6:4)+(phase===2?1:0):rows[kind];
        if (row===undefined) return false;
        const i=charge>0 ? Math.min(7,Math.floor(8*charge)) : Math.floor(anim*(row===2||row===4||row===5 ? .67 : 2.2))%8;
        const [x,y,w,h]=foeBounds[row];
        const scale=(kind==='normal'?268:kind==='boss'?240:224)/224;
        return this.set(node,2,i*224+x,row*184+y,w,h,w*scale,112-x,y+h-175);
    }

    attack(dir:number) { this.attackTime=this.clock; this.attackDir=dir; }
    hurt() { this.lastHit=this.clock; }
    dash(x:number) { this.dashX=x; }
    burst(x:number,y:number,colour:string,radius:number) {
        if (this.pulses.length>=16) this.pulses.shift();
        this.pulses.push({x,y,colour,radius,start:this.clock});
    }
    slash(g:Graphics,x:number,y:number,dir:number,r:number,full:boolean,col:string,life:number) {
        // 向外收尖的刀弧。环形技沿同一个半径绘制两侧。
        const a=Math.max(0,Math.min(1,life));
        for (const side of full ? [-1,1] : [dir]) {
            for (let i=0;i<16;i++) {
                const u=i*Math.PI/16;
                const v=(i+1)*Math.PI/16;
                const w=Math.sin(u)*a;
                g.strokeColor=hexColor(col,Math.round(202*a));
                g.lineWidth=1+w*12;
                g.moveTo(x+side*r*Math.sin(u),y+34*Math.cos(u));
                g.lineTo(x+side*r*Math.sin(v),y+34*Math.cos(v));g.stroke();
                g.strokeColor=hexColor('#fff2c6',Math.round(235*a));
                g.lineWidth=.7+2*w;
                g.moveTo(x+side*r*Math.sin(u),y+34*Math.cos(u));
                g.lineTo(x+side*r*Math.sin(v),y+34*Math.cos(v));g.stroke();
            }
        }
    }

    // 狭长刃尖随真实速度转向，与敌方圆形弹头区分。尾迹收尖，不铺满相邻两刃的空隙。
    shadowBlade(g:Graphics,x:number,y:number,vx:number,vy:number,r:number,col:string) {
        const scale=r/Math.max(1,Math.hypot(vx,vy)),dx=vx*scale,dy=vy*scale;
        g.fillColor=hexColor(col,154);
        g.moveTo(x-dy*.62,y+dx*.62);g.lineTo(x-dx*3.3,y-dy*3.3);
        g.lineTo(x+dy*.62,y-dx*.62);g.lineTo(x+dx,y+dy);g.close();g.fill();
        g.fillColor=hexColor('#f1dcff',235);
        g.moveTo(x+dx,y+dy);g.lineTo(x-dy*.62,y+dx*.62);
        g.lineTo(x-dx*1.3,y-dy*1.3);g.lineTo(x,y);g.close();g.fill();
    }

    bolt(g:Graphics,x:number,y:number,vx:number,vy:number,r:number,col:string,hostile:boolean) {
        const speed=Math.max(1,Math.hypot(vx,vy));
        const dx=vx/speed,dy=vy/speed;
        const blade=this.chapter>1 && hostile && (col==='#facc15'||col==='#ff2a55');
        const crystal=this.chapter>1 && hostile && col==='#38bdf8';
        const tail=Math.min(36,speed*(blade ? .047 : .085));
        if (blade) {
            g.strokeColor=hexColor(col,235);g.lineWidth=3;
            g.moveTo(x-dy*r*1.55-dx*r,y+dx*r*1.55-dy*r);
            g.lineTo(x+dx*r,y+dy*r);
            g.lineTo(x+dy*r*1.55-dx*r,y-dx*r*1.55-dy*r);g.stroke();
        }
        if (crystal) {
            g.fillColor=hexColor('#a1f5ff');
            g.moveTo(x+dx*r*1.4,y+dy*r*1.4);g.lineTo(x-dy*r,y+dx*r);
            g.lineTo(x-dx*r*2.3,y-dy*r*2.3);g.lineTo(x+dy*r,y-dx*r);
            g.close();g.fill();
        }
        g.fillColor=hexColor(col,106);
        g.moveTo(x-dy*r,y+dx*r);g.lineTo(x-dx*tail,y-dy*tail);g.lineTo(x+dy*r,y-dx*r);g.close();g.fill();
        g.fillColor=hexColor(col,245);g.circle(x,y,r);g.fill();
        if (hostile) {
            g.strokeColor=hexColor('#ffafa3',225);g.lineWidth=1.6;g.circle(x,y,r+1);g.stroke();
        }
        g.fillColor=hexColor(hostile?'#ffe4d6':'#fff8d5',246);g.circle(x+dx*r*.22,y+dy*r*.22,r*.49);g.fill();
    }

    particles(g:Graphics, X:(x:number)=>number,Y:(y:number)=>number) {
        for (let i=this.pulses.length-1;i>=0;i--) {
            const p=this.pulses[i], t=(this.clock-p.start)/.32;
            if (t>=1) { this.pulses.splice(i,1);continue; }
            const x=X(p.x),y=Y(p.y), r=p.radius*(1-(1-t)**3);
            for (let j=0;j<8;j++) {
                const angle=(j+.35)*Math.PI/8, dx=Math.cos(angle)*r,dy=Math.sin(angle)*r;
                g.strokeColor=hexColor(j%2?p.colour:'#ffe6ad',Math.round(225*(1-t)));
                g.lineWidth=1.2+(1-t)*1.6;
                g.moveTo(x+dx*.67,y+dy*.5);g.lineTo(x+dx,y+dy*.82);g.stroke();
            }
        }
    }

    hero(node:Node, weapon:string, g:Graphics, x:number,y:number,wx:number, direction:number,
         step:number,ground:boolean,vy:number, dash:number,astral:boolean,hidden:boolean,dead:boolean,occupied:boolean) {
        const id=weapons.indexOf(weapon);
        if (id<0 || !this.sheets[1]) return false;
        const t=this.clock, age=t-this.attackTime;
        if (step!==this.walk) { this.stride+=Math.abs(step-this.walk); this.lastStep=t;this.walk=step; }
        let i=id*24,dir=direction;
        if (dead) i+=23;
        else if (dash>0) {
            i=192+Math.max(0,Math.min(7,Math.floor(8*(1-dash/(astral ? .3 : .26)))));
            const trail=Math.min(70,Math.abs(wx-this.dashX));
            for (let j=0;j<3 && trail>5;j++) {
                g.strokeColor=hexColor(astral?'#89f3ff':'#d2b9ff',180-j*42);
                g.lineWidth=3-j*.7;g.moveTo(x-dir*trail*(1-.12*j),y+5+j*9);
                g.lineTo(x-dir*8,y+7+j*8);g.stroke();
            }
        } else if (age<.39) {
            dir=age<.11?this.attackDir:direction;
            i+=16+(age<.038?0:age<.089?1:age<.16?2:age<.24?3:age<.32?4:5);
        } else if (!ground) i+=12+(vy<-230?0:vy<0?1:vy<300?2:3);
        else if (t-this.lastStep<.055) i+=4+Math.floor(this.stride*8/6.6)%8;
        else i+=Math.floor(t/.7)%4;
        const [u,v,w,h]=heroBounds[Math.floor(i/24)];
        // 裁片增加透明采样余量，脚点与每个像素的实际显示大小不变。
        this.set(node,1,i%12*168+u-2,Math.floor(i/12)*120+v-2,w+4,h+4,(w+4)*186/168,62-u,v+h+2-111);
        const sprite=node.getComponent(Sprite)!;
        // 在选武器时随主角首次绘制预热，混战中不再切换材质或编译管线。
        if (this.rim) {
            if (sprite.customMaterial!==this.rim) sprite.customMaterial=this.rim;
            // 贴身时保留轮廓。潜行只改变透明度，避免被领主的深色剪影吞没。
            const enabled=(occupied || (hidden && this.chapter>1)) && !dead;
            if(this.outlined!==enabled) {
                this.outlined=enabled;
                this.rim.setProperty('rimEnabled',enabled?1:0);
            }
        }
        node.setPosition(x,y);
        node.setScale(dir,1,1);
        const hurt=t-this.lastHit;
        const overlapInk=hidden && occupied && this.chapter>1;
        sprite.color=hexColor(hurt<.15?'#ff9e92':overlapInk?'#dfe5ff':'#ffffff',
            hidden?(overlapInk?219:occupied || this.chapter>1?176:130):255);
        if (ground) {
            g.fillColor=hexColor('#100b1a',145);g.ellipse(x,y+1,24,4);g.fill();
        }
        if (hurt<.2) {
            g.strokeColor=hexColor('#ff9577',Math.round(240*(1-hurt/.2)));
            g.lineWidth=2; g.arc(x,y+36,28+hurt*70,.2,Math.PI-.2,false);g.stroke();
        }
        return true;
    }
}

// 屏幕内的血条、预警、拾取文字共用避让区域，实体自身的位置和大小始终不动。
export class ForestLabels {
    private boxes: {x:number;y:number;w:number;h:number}[]=[];
    private anchors = new WeakMap<Node,{x:number;y:number}>();
    private plates: {box:Node; text:Label; key:string}[]=[];
    private signs: {box:Node; text:Label; key:string}[]=[];
    private signCount=0;
    private placed=0;
    private lordX?:number;
    private heroX=0;
    private heroY=0;
    private right=0;
    private top=0;

    begin(right:number,top:number,px:number,py:number) {
        this.boxes.length=0;
        this.lordX=undefined;
        this.placed=0;
        this.signCount=0;
        this.right=right;
        this.top=top;
        this.heroX=px;
        this.heroY=py;
        this.reserve(px,py+43,82,97);
    }

    // 单挑也保护龙首、剑尖与胸核。给上方血条留出原来的高度。
    reserveLord(x:number,y:number) {
        this.lordX=x;
        this.reserve(x,y+72,168,144);
    }

    reserve(x:number,y:number,w:number,h:number) {
        this.boxes.push({x,y,w,h});
    }

    private fits(x:number,y:number,w:number,h:number) {
        if (Math.abs(x)+w/2>this.right || Math.abs(y)+h/2>this.top) return false;
        return !this.boxes.some(p=>Math.abs(x-p.x)<(w+p.w)/2+2 && Math.abs(y-p.y)<(h+p.h)/2+2);
    }

    // 优先用平台下方的负空间，避开脚底、目标提示、伤害数字与血条。
    loot(parent:Node,x:number,y:number,text:string,col:string) {
        const w=178, h=25;
        const cx=Math.min(this.right-w/2,Math.max(w/2-this.right,x));
        for(let i=0;i<3;i++) {
            const cy=y-19-i*29;
            if(!this.fits(cx,cy,w,h)) continue;
            let slot=this.plates[this.placed];
            if(!slot){
                const box=createUINode('LootPlate',parent,w,h);
                slot={box,text:createLabel('',box,16,'#ffdfa1',w-9,h,0,0,'center',true),key:''};
                this.plates.push(slot);
            }
            if(slot.key!==text+col) {
                slot.key=text+col;
                drawBox(slot.box,'#140e21',230,col,1.3,9);
                slot.text.string=text;
                slot.text.color=hexColor(col);
            }
            slot.box.active=true;
            slot.box.setPosition(cx,cy);
            this.reserve(cx,cy,w,h);
            this.placed++;
            return;
        }
    }

    // 地标只占用战斗数字、血条和战利品标签留下的空位。
    landmark(parent:Node,x:number,y:number,text:string,col:string,shaft=false) {
        if(this.signCount>=(shaft ? 4 : 3) || Math.abs(x)>this.right-12) return;
        const w=18+text.length*18, h=28;
        let cx=Math.min(this.right-w/2,Math.max(-this.right+w/2,x));
        for(const cy of [y,y+31]) {
            if(!this.fits(cx,cy,w,h)) {
                if (shaft) return;
                const side=this.heroX+(x<this.heroX?-1:1)*(45+w/2);
                if(Math.abs(side-x)>50 || !this.fits(side,cy,w,h)) continue;
                cx=side;
            }
            let slot=this.signs[this.signCount];
            if(!slot) {
                const box=createUINode('Landmark',parent,w,h);
                slot={box,text:createLabel('',box,17,col,w-8,h,0,0,'center',true),key:''};
                slot.text.enableOutline=true;
                slot.text.outlineWidth=2;
                slot.text.outlineColor=hexColor('#081329',240);
                this.signs.push(slot);
            }
            if(slot.key!==text+col){
                slot.box.getComponent(UITransform)!.setContentSize(w,h);
                slot.text.node.getComponent(UITransform)!.setContentSize(w-8,h);
                slot.text.string=text;
                slot.text.color=hexColor(col);
                drawBox(slot.box,'#071325',96,undefined,0,10);
                slot.key=text+col;
            }
            slot.box.active=true;
            slot.box.setPosition(cx,cy);
            this.reserve(cx,cy,w,h);
            this.signCount++;
            return;
        }
    }

    end() {
        for(let i=this.signCount;i<this.signs.length;i++)this.signs[i].box.active=false;
        for(let i=this.placed;i<this.plates.length;i++) this.plates[i].box.active=false;
    }

    // 仅给血条排序，不能调整怪物数组本身（索敌和伤害结算依赖原顺序）。
    private bars: {foe:Foe;x:number;y:number;rank:number}[]=[];
    private used=0;

    queueHealth(foe:Foe,x:number,y:number) {
        const rank=foe.kind==='boss'?0:foe.castTimer>0?1:foe.hp<foe.maxHp?2:
            foe.kind==='elite'||foe.kind==='hunter'?3:4;
        const item=this.bars[this.used];
        if (!item) this.bars.push({foe,x,y,rank});
        else { item.foe=foe; item.x=x; item.y=y; item.rank=rank; }
        this.used++;
    }

    drawHealth(g:Graphics,crowded:boolean) {
        // 每侧只给一条重叠的次要血条留位。领主、施法者、护盾和猎人不占这个名额。
        let left=false,right=false;
        for(let rank=0;rank<5;rank++) {
            for(let i=0;i<this.used;i++){
                const b=this.bars[i];
                if(b.rank!==rank) continue;
                const near=crowded && rank>=2 && !b.foe.shield && b.foe.kind!=='hunter' &&
                    Math.abs(b.x-this.heroX)<118 && Math.abs(b.y-this.heroY-66)<95;
                const onLeft=b.x<this.heroX;
                if(near && (onLeft?left:right))continue;
                if(this.health(g,b.x,b.y,b.foe) && near) {
                    if(onLeft)left=true;
                    else right=true;
                }
            }
        }
        this.bars.length=this.used;
        this.used=0;
    }

    private health(g:Graphics,x:number,y:number,e:Foe) {
        const kind=e.kind,ratio=Math.max(0,Math.min(1,e.hp/e.maxHp));
        const shield=e.maxShield>0?e.shield/e.maxShield:0;
        const boss=kind==='boss', elite=kind==='elite'||kind==='hunter', plant=kind==='variant';
        const w=boss?92:elite?57:plant?44:38;
        const h=shield>0 || kind==='elite'?16:11;
        const bound=this.right-w/2-3;
        const anchor=Math.max(-bound,Math.min(bound,x));
        if (Math.abs(x-anchor)>w/2+3) return;
        // 跳过怪群时，优先把被主角挡住的受伤血条让到同侧肩外，保留指向本体的短线。
        const behind=Math.abs(y-this.heroY-43)<56 && Math.abs(x-this.heroX)<45+w/2;
        const beside=behind && (ratio<1 || elite || e.castTimer>0);
        const attempts=boss||shield>0?7:ratio<1||e.castTimer>0?5:elite?3:2;
        for(let i=0;i<attempts;i++) {
            let cx=anchor;
            const cy=y+i*14;
            if (!this.fits(cx,cy,w+4,h)) {
                if (!beside || i>1) continue;
                cx=this.heroX+(x<this.heroX?-1:1)*(47+w/2);
                if (!this.fits(cx,cy,w+4,h)) continue;
                const dir=cx<x?1:-1;
                g.strokeColor=hexColor('#e9c189',210);g.lineWidth=1.6;
                g.moveTo(cx+dir*w*.32,cy);g.lineTo(cx+dir*(w*.5+8),cy-11);g.stroke();
            }
            this.reserve(cx,cy,w+4,h);
            const left=cx-w/2;
            g.fillColor=hexColor('#170d1d');g.roundRect(left-2,cy-5,w+4,10,5);g.fill();
            if(boss||elite) {
                g.strokeColor=hexColor('#ffc478',225);g.lineWidth=1.2;
                g.roundRect(left-1,cy-4,w+2,8,4);g.stroke();
            }
            if(kind==='elite') {
                // 徽记收在血条左端，避免压到双翼。
                const u=left+3;
                g.fillColor=hexColor('#371d13');g.moveTo(u-7,cy);g.lineTo(u,cy+9);
                g.lineTo(u+7,cy);g.lineTo(u,cy-9);g.close();g.fill();
                g.fillColor=hexColor('#ffce58');g.moveTo(u-5,cy);g.lineTo(u,cy+7);
                g.lineTo(u+5,cy);g.lineTo(u,cy-7);g.close();g.fill();
            }
            if(ratio>0) {
                g.fillColor=hexColor(plant?'#44cc9a':'#ed465a');
                const inset=kind==='elite'?9:0;
                g.rect(left+inset,cy-2.5,(w-inset)*ratio,5);g.fill();
                g.fillColor=hexColor(plant?'#abffe0':'#ffc197');
                g.rect(left+inset,cy+1,(w-inset)*ratio,1.5);g.fill();
            }
            if (shield>0) {
                g.fillColor=hexColor('#6edeff');g.rect(left,cy+6,w*shield,3);g.fill();
            }
            return true;
        }
        return false;
    }

    float(node:Node,x:number,y:number,w:number) {
        const prev=this.anchors.get(node);
        const lord=this.lordX;
        const shoulder=88+w/2;
        const near=lord!==undefined && Math.abs(lord-x)<shoulder;
        const place=(dx:number,dy:number)=>{
            const tx=Math.min(this.right-w/2,Math.max(-this.right+w/2,x+dx)),ty=y+dy;
            if (Math.abs(tx-x)>(near?shoulder+8:65) || !this.fits(tx,ty,w,22)) return false;
            this.reserve(tx,ty,w,22);
            node.setPosition(tx,ty);
            this.anchors.set(node,{x:dx,y:dy});
            return true;
        };
        if (prev && place(prev.x,prev.y)) return true;
        for(let dy=10;dy<=162;dy+=25) {
            if (place(0,dy) || place(46,dy) || place(-46,dy)) return true;
            // 上下层交错时，优先靠近来源的一侧，文字不越过屏边。
            if(near && lord!==undefined) {
                const side=x<lord?-shoulder:shoulder;
                if(place(lord+side-x,dy) || place(lord-side-x,dy))return true;
            }
        }
        return false;
    }
}

// 只读施法状态。世界 Y 向下，显示层 Y 向上，所有位置都以脚点为原点。
type Foe = {
    kind:string; phase:number; castKind?:string; castTimer:number; closeWindup?:number; size:number;
    hp:number; maxHp:number; shield:number; maxShield:number;
};

export class ForestWarnings {
    private panel: Node;
    private label: Label;
    private bar: Graphics;

    constructor(hud:Node) {
        this.panel=createUINode('CastWarning',hud,440,46,0,284);
        drawBox(this.panel,'#300f20',248,'#fc905c',2,12);
        this.label=createLabel('',this.panel,23,'#fff0bd',420,34,0,3,'center',true);
        this.bar=createUINode('Windup',this.panel,416,5,0,-18).addComponent(Graphics);
        this.panel.active=false;
    }

    private visible=false;

    setOffset(y:number) { this.panel.setPosition(0,284+y); }
    begin() { this.visible=false; }
    end() { this.panel.active=this.visible; }

    // 短引线只示意当前出手方向。以实际发射点为准，玩家换侧时同步转向。
    variant(g:Graphics,e:RealmFoe,x:number,y:number,px:number,py:number,chapter:number,solid:(x:number,y:number)=>boolean) {
        const ice=e.castKind==='frost_nova', blade=e.castKind==='holy_wave';
        if(!ice&&!blade&&e.castKind!=='breath')return;
        const t=1-Math.min(1,e.castTimer/(blade ? .50 : .48));
        const aim=ice?0:blade?(px>=x?0:Math.PI):Math.atan2(py-y,px-x);
        const tint=ice?'#81ecff':blade?'#ffe288':chapter===12?'#ff6b7e':'#ffac64';
        const n=ice?4:blade?1:3;
        const originX=blade?x+(px>=x?16:-16):x, originY=y+24;
        for(let i=0;i<n;i++){
            const angle=aim+(ice?i*Math.PI/2:blade?0:(i-1)*.24);
            const dx=Math.cos(angle),dy=Math.sin(angle);
            // 只裁显示。实墙截断敌弹，薄台不截断；近身时让出猎人轮廓。
            let reach=(ice?37:blade?66:55)+t*27;
            const startX=e.x+(originX-x),startY=e.y-24;
            for(let d=4;d<=reach+4;d+=4){
                const hx=originX+dx*d-px,hy=originY+dy*d-py;
                if(solid(startX+dx*d,startY-dy*d)||(Math.abs(hx)<23&&hy>0&&hy<82)){
                    reach=d-5;
                    break;
                }
            }
            if(reach<14)continue;
            const endX=originX+reach*dx,endY=originY+reach*dy;
            // 深色短描边保证亮冰面上可读，箭尖始终指向弹体移动方向。
            for(let pass=0;pass<2;pass++){
                g.lineWidth=pass?2.4:5;
                g.strokeColor=hexColor(pass?tint:'#180d25',pass?244:206);
                const start=Math.min(19,reach-10);
                g.moveTo(originX+dx*start,originY+dy*start);g.lineTo(endX,endY);
                g.moveTo(endX-8*dx-5*dy,endY-8*dy+5*dx);
                g.lineTo(endX,endY);
                g.lineTo(endX-8*dx+5*dy,endY-8*dy-5*dx);
                g.stroke();
            }
        }
    }

    draw(back:Graphics,front:Graphics,e:Foe,x:number,y:number,px:number,py:number,halfW:number,slots:number,chapter:number,crowded=false) {
        const kind=e.castKind;
        if (e.castTimer<=0 || e.kind!=='boss' || !kind) return;
        const p2=e.phase>=2;
        const wave=kind==='shockwave', dash=kind==='lunge', fan=kind==='barrage';
        if(!wave && !dash && !fan && kind!=='summon') return;
        const duration=e.closeWindup ?? (wave ? (p2 ? .90 : 1.12) : dash ? (p2 ? .60 : .72) : fan ? (p2 ? .72 : .82) : .85);
        const t=Math.max(0,Math.min(1,1-e.castTimer/duration));
        const seven=p2 && chapter>=7;
        const name=wave?'震荡波':dash?'血月突袭':fan?(seven?'七连弹幕':p2?'五连弹幕':'三连弹幕'):'召唤魔仆';
        const action=fan?'避开弹道':kind==='summon'?(slots>0?'留意落点':'召唤中'):'跳跃或翻滚';
        const side=x < -halfW?'左侧 · ':x>halfW?'右侧 · ':'';
        this.visible=true;
        this.label.string=side+name+'  ·  '+action;
        this.bar.clear();
        this.bar.fillColor=hexColor('#673346');
        this.bar.rect(-208,-2,416,4);this.bar.fill();
        if(t>0) {
            this.bar.fillColor=hexColor(t>.75?'#fff1b2':'#ff8556');
            this.bar.rect(-208,-2,416*t,4);this.bar.fill();
        }
        const edgeLayer=crowded?front:back;
        if (wave) {
            // 对应震荡波命中时的 abs(px-x)<rad、abs(py-y)<58。
            const r=p2?305:275;
            back.fillColor=hexColor('#ff2043',44+Math.round(t*59));
            back.rect(x-r,y-58,r*2,116);back.fill();
            edgeLayer.strokeColor=hexColor('#ff6b5e',crowded?170:255);edgeLayer.lineWidth=2.5;
            edgeLayer.rect(x-r,y-58,r*2,116);edgeLayer.stroke();
            for (const sign of [-1,1]) {
                const edge=y+58*sign;
                back.fillColor=hexColor('#ffb15a',102);
                back.rect(x-r,edge-sign*6,2*r,sign*6);back.fill();
                back.fillColor=hexColor('#ffdfa0');
                back.rect(x-r*t,edge-sign*2,2*r*t,sign*2);back.fill();
                front.fillColor=hexColor('#ffdfa0');
                for(let i=1;i<7;i+=crowded?2:1) {
                    const u=x+i*r/7;
                    for (const at of [u,2*x-u]) {
                        if(crowded && Math.abs(at-x)<70) continue;
                        if(Math.abs(at-px)<37 && edge>py-6 && edge<py+90) continue;
                        front.moveTo(at-6,edge);front.lineTo(at,edge-sign*7);
                        front.lineTo(at+6,edge);front.close();front.fill();
                    }
                }
            }
        } else if (dash) {
            // 方向锁定在出手瞬间。箭头仅示意冲刺轨迹，墙体和命中仍由战斗层处理。
            const dir=px>=x?1:-1, dist=p2?780*.34:660*.30;
            const left=dir>0?x:x-dist, h=e.size+22;
            back.fillColor=hexColor('#f73051',70+Math.round(t*43));
            back.rect(left,y-h,dist,h*2);back.fill();
            back.strokeColor=hexColor('#ff8973');back.lineWidth=2;
            back.rect(left,y-h,dist,h*2);back.stroke();
            front.strokeColor=hexColor('#ffe29c');front.lineWidth=3.8;
            for(let i=0;i<5;i++) {
                const u=x+dir*dist*(i+.25+.45*t)/5;
                front.moveTo(u-dir*7,y-6);front.lineTo(u,y-14);front.lineTo(u-dir*7,y-22);
            }
            front.stroke();
        } else if(fan) {
            const n=seven?3:p2?2:1, step=p2 ? .19 : .24;
            const angle=Math.atan2(py+26-(y+38),px-x);
            for(let i=-n;i<=n;i++) {
                const a=angle+i*step, dx=Math.cos(a),dy=Math.sin(a);
                const len=78+42*t;
                // 近身七连在窄屏易与红色敌群融在一起。仅在混战时加宽引线，
                // 仍使用怪群上方、猎人下方的预警层，实际弹体在最前层。
                front.strokeColor=hexColor(crowded?'#310b22':'#4b0925',crowded?218:205);front.lineWidth=crowded?5.4:4;
                front.moveTo(x+dx*14,y+38+dy*14);front.lineTo(x+dx*len,y+38+dy*len);front.stroke();
                front.strokeColor=hexColor(crowded?'#ffd58d':'#ffad82');front.lineWidth=crowded?2.8:1.8;
                front.moveTo(x+dx*14,y+38+dy*14);front.lineTo(x+dx*len,y+38+dy*len);front.stroke();
                front.fillColor=hexColor('#fff0b0');front.circle(x+dx*len,y+38+dy*len,3.4);front.fill();
            }
        } else {
            for(let i=0;i<Math.min(2,slots);i++){
                const u=x+(i?90:-90);
                front.strokeColor=hexColor('#efafff');front.lineWidth=2.2;
                front.ellipse(u,y,28,8);front.stroke();
                front.fillColor=hexColor('#cc6cf2',110);
                front.ellipse(u,y,24*t,7*t);front.fill();
                for(const dx of [-14,0,14]) {
                    const d=dx===0?45:30;
                    front.moveTo(u+dx,y+10);front.lineTo(u+dx,y+10+d*t);front.stroke();
                }
            }
        }
    }
}
