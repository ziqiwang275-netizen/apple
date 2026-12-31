import { GameSfx } from '../core/GameSfx';
import { Color, Component, Graphics, Node, UITransform } from 'cc';
import { getLootById, LootConfig, WeaponConfig } from '../config/GameConfig';
import { chapterIcon } from './ChapterOneIcons';
import { cardLight, ink, riteBackdrop, setFace, wash } from './AcademyArt';
import { createLabel, createUINode, createViewportNode, hexColor } from './UIHelper';

export interface EpicFusionOptions {
    redCfg: LootConfig;
    weaponCfg?: WeaponConfig;
    materials?: string[];
    modeTitle: string;
    subTitle: string;
    accentHex?: string;
    onDone?: () => void;
}

interface ShardItem {
    a: number;
    spd: number;
    sz: number;
    col: Color;
}

// 前 34% 汇聚实际投入的圣物，随后展示魔核或觉醒武器。仅表现层读取材料。
export class EpicFusionCinematic extends Component {
    private _offering!: Node;
    private _bloom!: Node;
    private _skip!: Node;
    private _opts!: EpicFusionOptions;
    private _gfx!: Graphics;
    private _redNode!: Node;
    private _weaponNode!: Node;
    private _bannerNode!: Node;
    private _elapsed = 0;
    private _duration = 2.35;
    private _finished = false;
    private _shards: ShardItem[] = [];

    public static play(parent: Node, opts: EpicFusionOptions): Node {
        GameSfx.fusion();
        const root = createViewportNode('EpicFusionCinematic', parent);
        const comp = root.addComponent(EpicFusionCinematic);
        comp.init(opts);
        return root;
    }

    private init(opts: EpicFusionOptions): void {
        this._opts = opts;
        const accent = opts.accentHex || '#ff3352';

        // 吞噬底层点击，0.5s 后点击可跳过演出
        this.node.on(Node.EventType.TOUCH_START, (ev: any) => {
            if (ev && ev.propagationStopped !== undefined) ev.propagationStopped = true;
        });
        this.node.on(Node.EventType.TOUCH_END, (ev: any) => {
            if (ev && ev.propagationStopped !== undefined) ev.propagationStopped = true;
            if (this._elapsed > 0.5) this.finish();
        });

        riteBackdrop(this.node,116);
        this._bloom=createUINode('Pulse',this.node,720,720,0,116);
        cardLight(this._bloom,accent,786);
        cardLight(this._bloom,'#ffcd81',382);
        const gfxNode = createUINode('FxCanvas', this.node, 720, 1280, 0, 0);
        this._gfx = gfxNode.addComponent(Graphics);

        // 阶段1 大红圣物手绘原画节点
        const inputs=opts.materials?.length ? opts.materials : [opts.redCfg.id];
        this._redNode = createUINode('FusionMaterials',this.node,300,220,0,50);
        const size=inputs.length===1 ? 222 : 118;
        inputs.forEach((id,i)=>{
            const angle=Math.PI/2+i*Math.PI*2/inputs.length;
            const x=inputs.length===3 ? 83*Math.cos(angle) : (i-(inputs.length-1)/2)*116;
            const y=inputs.length===3 ? 78*Math.sin(angle) : 0;
            chapterIcon(this._redNode,id,size,x,y);
        });

        // 阶段2 展示实际产物。熔炼只产出魔核，不改变当前主武。
        this._weaponNode = chapterIcon(this.node,opts.weaponCfg?.id ?? opts.redCfg.id,opts.weaponCfg?334:258,0,116)!;
        this._weaponNode.active = false;

        const caption=(id:string,title:string,name:string)=>{
            const n=createUINode(id,this.node,660,200,0,-255);
            for(const side of [-1,1])wash(n,118,2,side*238,68,'line');
            ink(n,title,0,68,30,355,'#ffc8ad');
            ink(n,name,0,-3,46,627,'#ffe5a8');
            return n;
        };
        this._offering=caption('Offering','圣物共鸣',inputs.length===1?getLootById(inputs[0]).name:'大红圣物 × '+inputs.length);
        this._bannerNode=caption('Banner',opts.modeTitle.replace(/^🔥\s*/,''),opts.weaponCfg?.mythicName??opts.redCfg.name);
        setFace(createLabel(opts.subTitle,this._bannerNode,26,'#f8e8eb',600,105,0,-99));
        this._bannerNode.active=false;
        this._skip=ink(this.node,'轻触跳过',0,-Math.min(760,this.node.getComponent(UITransform)!.height*.44),24,360,'#c5b5ca','sans').node;
        this._skip.active=false;

        for (let i = 0; i < 36; i++) {
            const a = (i / 36) * Math.PI * 2 + Math.random() * 0.15;
            this._shards.push({
                a,
                spd: 220 + Math.random() * 440,
                sz: 8 + Math.random() * 14,
                col: hexColor(i % 3 === 0 ? '#fde047' : accent, 255),
            });
        }
    }

    protected update(dt: number): void {
        if (this._finished) return;
        this._elapsed += dt;
        const t = Math.min(1, this._elapsed / this._duration);
        this.renderFrame(t);
        if (t >= 1) this.finish();
    }

    private renderFrame(t: number): void {
        const g = this._gfx;
        g.clear();
        const cy=116;
        const pull=Math.min(1,t/.34),reveal=Math.max(0,Math.min(1,(t-.34)/.25));
        const burst=Math.sin(Math.PI*reveal),rise=1-(1-reveal)**3;
        const r=236*(1-.21*pull+.21*rise+.07*burst);
        const glow=1+.1*pull+.36*burst;
        this._bloom.setScale(glow,glow,1);
        this._skip.active=this._elapsed>.5;
        this._offering.active=t<.34;
        this._redNode.active=t<.34;
        this._weaponNode.active=t>=.34;
        this._bannerNode.active=t>.40;
        if(t<.34){
            const shake=pull*6;
            this._redNode.setPosition((Math.random()-.5)*shake,cy+(Math.random()-.5)*shake,0);
            const s=1+.06*pull-.53*pull**5;
            this._redNode.setScale(s,s,1);
        }else{
            const s=.60+.40*rise+.055*burst;
            this._weaponNode.setScale(s,s,1);
            this._weaponNode.angle=-9*(1-rise);
            this._bannerNode.setPosition(0,-255-24*(1-rise),0);
        }

        // 细金环与十二刻度围绕实物，闪光只在法阵内展开。
        const ring=(radius:number,width:number,alpha:number)=>{
            g.strokeColor=hexColor('#ffcf87',alpha);g.lineWidth=width;
            g.circle(0,cy,radius);g.stroke();
        };
        ring(r*1.03,1.5,107);ring(r,2.8,227);ring(r*.82,1.5,115);
        if(burst>0)ring(r*(1+.39*reveal),4,Math.round(197*burst));
        const rotation=.22*pull-.44*rise-.09*t;
        for(let k=0;k<12;k++){
            const a=rotation+k*Math.PI/6,dx=Math.cos(a),dy=Math.sin(a);
            g.strokeColor=hexColor('#ffce8a',182);g.lineWidth=2;
            g.arc(0,cy,r*.9,a+.04,a+Math.PI/6-.04,false);g.stroke();
            g.fillColor=hexColor('#ffe6b3');
            g.moveTo(dx*r*.855,cy+dy*r*.855);
            g.lineTo(dx*r*.9-4*dy,cy+dy*r*.9+4*dx);
            g.lineTo(dx*r*.945,cy+dy*r*.945);
            g.lineTo(dx*r*.9+4*dy,cy+dy*r*.9-4*dx);
            g.close();g.fill();
        }
        for(let k=0;k<4;k++){
            const x=Math.cos(k*Math.PI/2)*r,y=cy+Math.sin(k*Math.PI/2)*r;
            g.fillColor=hexColor('#863438');g.strokeColor=hexColor('#ffe1a2');g.lineWidth=3;
            for(let j=0;j<8;j++){
                const a=j*Math.PI/4,d=j%2?9:28;
                const u=x+Math.cos(a)*d,v=y+Math.sin(a)*d;
                if(j)g.lineTo(u,v);else g.moveTo(u,v);
            }
            g.close();g.fill();g.stroke();
            g.fillColor=hexColor('#fff4cb');g.circle(x,y,4);g.fill();
        }
        if(t>=.34){
            const p=(t-.34)/.66;
            for(const sh of this._shards){
                const d=121+sh.spd*p,x=Math.cos(sh.a),y=Math.sin(sh.a);
                const alpha=Math.max(0,Math.round((1-p*1.16)*235));
                if(!alpha)break;
                g.strokeColor=new Color(sh.col.r,sh.col.g,sh.col.b,alpha);
                g.lineWidth=2.8;g.moveTo(x*d,cy+y*d);
                g.lineTo(x*(d+sh.sz),cy+y*(d+sh.sz));g.stroke();
            }
        }
    }

    private finish(): void {
        if (this._finished) return;
        this._finished = true;
        const cb = this._opts.onDone;
        this.node.destroy();
        if (cb) cb();
    }
}
