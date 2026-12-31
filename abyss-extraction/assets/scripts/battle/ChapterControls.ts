import { director, Director, EventTouch, Graphics, Label, Node, Rect, resources, Size, Sprite, SpriteFrame, Texture2D } from 'cc';
import { chapterIcon } from '../ui/ChapterOneIcons';
import { createLabel, createUINode, hexColor } from '../ui/UIHelper';

type Actions = {
    moveLeft:(on:boolean)=>void; moveRight:(on:boolean)=>void;
    drop:()=>void; dash:()=>void; jump:()=>void; context:()=>void;
    drink:(index:number)=>void;
};

// 沿用旧版 4×4 图集。原导入类型为 texture，按原始格距裁片，不依赖预览目录。
const motifs = {left:0,right:1,hand:2,dash:3,jump:4,pause:5,hunter:6,clock:7,seal:8,chest:9};
const artFrames = new Map<number,SpriteFrame>();
export function battleMotif(parent:Node,id:keyof typeof motifs,size:number,x=0,y=0,fallback?:Node) {
    const index=motifs[id];
    const node=createUINode('V3_'+id,parent,size,size,x,y);
    const sp=node.addComponent(Sprite);
    sp.sizeMode=Sprite.SizeMode.CUSTOM;
    const apply=(frame:SpriteFrame)=>{
        if(!sp.isValid)return;
        sp.spriteFrame=frame;
        if(fallback?.isValid)fallback.active=false;
    };
    const ready=artFrames.get(index);
    if(ready)apply(ready);
    else resources.load('sprites/battle_ui_v3/texture',Texture2D,(err,texture)=>{
        if(err || !texture || !sp.isValid)return;
        let frame=artFrames.get(index);
        if(!frame){
            frame=new SpriteFrame();
            frame.packable=false;
            frame.reset({texture,rect:new Rect(index%4*128+1,Math.floor(index/4)*128+1,126,126),originalSize:new Size(126,126)});
            artFrames.set(index,frame);
        }
        apply(frame);
    });
    return node;
}

// 进场和安全区变化时重绘，中央战斗区域不铺遮罩。
export function hudWash(parent:Node,top:boolean,width:number,inset:number) {
    const g=parent.getChildByName('HudWash')?.getComponent(Graphics) ?? createUINode('HudWash',parent,720,360).addComponent(Graphics);
    g.clear();
    const height=top?320:376;
    for(let i=0;i<64;i++){
        const k=i/64;
        g.fillColor=hexColor(top?'#0c0b1e':'#110c21',Math.round((top?232:216)*(1-k*k)));
        const extra=i===0?inset:0;
        g.rect(-width/2,top?640-(i+1)*height/64:-640+i*height/64-extra,width,height/64+extra);
        g.fill();
    }
}

// 沿用 Web 战斗键 32×32 的路径坐标。触摸区保持固定，仅内层随按压下沉。
function polygon(g:Graphics, points:number[]) {
    g.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2) g.lineTo(points[i],points[i+1]);
    g.close();
    g.fill();
}

// 将静态釉面在开局按两倍设计尺寸合成一次。移动、冷却和按压反馈仍由独立节点处理。
// 同一局的方向键和药瓶共用贴图，离开战斗一起释放；无浏览器画布时复用同一套绘制参数。
const faces=new WeakMap<Node,Map<string,SpriteFrame>>();

export function enamel(root:Node, face:Node, name:string, w:number, h:number) {
    let cache=faces.get(root);
    if(!cache) {
        const frames=new Map<string,SpriteFrame>();
        cache=frames;
        faces.set(root,frames);
        root.once(Node.EventType.NODE_DESTROYED,()=>{
            for(const frame of frames.values()) {
                frame.texture.destroy();
                frame.destroy();
            }
            frames.clear();
        });
    }
    const jump=name==='BtnJump', context=name==='CtxActionBtn';
    const id=name==='BagFloatBtn'?'bag':w+'x'+h+(jump?'jump':context?'context':'');
    let frame=cache.get(id);
    if(!frame) {
        const canvas=typeof document!=='undefined'?document.createElement('canvas'):null;
        if(canvas) {canvas.width=w*2;canvas.height=(h+6)*2;}
        const ctx=canvas?.getContext('2d');
        const g=ctx?null:face.addComponent(Graphics);
        if(ctx)ctx.scale(2,2);
        const paint=(x:number,y:number,width:number,height:number,r:number,col:string,alpha=255)=>{
            if(ctx) {
                ctx.fillStyle=col;ctx.globalAlpha=alpha/255;
                ctx.beginPath();
                ctx.moveTo(x+r,y);
                ctx.arcTo(x+width,y,x+width,y+height,r);
                ctx.arcTo(x+width,y+height,x,y+height,r);
                ctx.arcTo(x,y+height,x,y,r);
                ctx.arcTo(x,y,x+width,y,r);
                ctx.closePath();ctx.fill();
            } else if(g) {
                g.fillColor=hexColor(col,alpha);
                g.roundRect(x-w/2,(h+6)/2-y-height,width,height,r);g.fill();
            }
        };
        const r=context || name==='BagFloatBtn'?24:Math.min(w,h)/2;
        const fill=(inset:number,dy:number,col:string,alpha=255)=>
            paint(inset,inset+3-dy,w-inset*2,h-inset*2,r-inset,col,alpha);
        fill(0,-3,'#090717',210);
        fill(1,0,jump?'#ffd589':'#c09362');
        fill(3.2,0,jump?'#602331':'#170e26');
        fill(6,1,jump?'#bc7141':context?'#864951':'#584462');
        fill(7.5,-1,jump?'#702e34':context?'#4b203a':'#241830');
        if(ctx){
            const grad=ctx.createLinearGradient(0,8,0,h-7);
            grad.addColorStop(0,context?'#85485b':'#61415c');
            grad.addColorStop(.45,context?'#53263e':'#38203c');
            grad.addColorStop(1,'#20132a');
            ctx.fillStyle=grad;
            ctx.fill();
        }
        if(!ctx || !canvas)return;
        const texture=new Texture2D();
        texture.reset({width:canvas.width,height:canvas.height,format:Texture2D.PixelFormat.RGBA8888});
        texture.uploadData(new Uint8Array(ctx.getImageData(0,0,canvas.width,canvas.height).data.buffer));
        frame=new SpriteFrame();
        frame.packable=false;
        frame.texture=texture;
        cache.set(id,frame);
    }
    const skin=createUINode('Enamel',face,w,h+6).addComponent(Sprite);
    skin.sizeMode=Sprite.SizeMode.CUSTOM;
    skin.spriteFrame=frame;
}

function key(parent:Node,name:string,x:number,y:number,w:number,h:number,
    click?:()=>void,hold?:(on:boolean)=>void) {
    const hit=createUINode(name,parent,w,h,x,y);
    const face=createUINode('Face',hit,w,h);
    const base=createUINode('Base',face,w,h);
    enamel(parent,base,name,w,h);
    if(name==='BtnLeft'||name==='BtnRight'||name==='BtnDash'||name==='BtnJump'){
        battleMotif(face,name==='BtnLeft'?'left':name==='BtnRight'?'right':name==='BtnDash'?'dash':'jump',w,0,0,base);
    }
    const light=createUINode('Pressed',face,w,h);
    const glow=light.addComponent(Graphics);
    glow.fillColor=hexColor('#fff1b6',65);
    glow.roundRect(-w/2+3,-h/2+3,w-6,h-6,Math.min(w,h)/2-3);glow.fill();
    light.active=false;
    // 跳、闪、下穿可能在同一帧内按下又松开。仅保留短暂的接触光，动作和持键不延时。
    const immediate=name==='BtnJump'||name==='BtnDash'||name==='BtnDrop';
    let owner:number|undefined;
    let firstDraw:number|undefined;
    let glowing=false;
    const stopGlow=()=>{
        director.off(Director.EVENT_BEFORE_DRAW,checkGlow);
        firstDraw=undefined;
        glowing=false;
    };
    const checkGlow=()=>{
        const now=performance.now();
        if(firstDraw===undefined)firstDraw=now;
        if(now-firstDraw<65)return;
        stopGlow();
        if(owner===undefined)light.active=false;
    };
    if(immediate) {
        hit.on(Node.EventType.NODE_DESTROYED,stopGlow);
        // 冷却遮罩覆盖按钮中心，细亮边留在遮罩外沿。
        glow.strokeColor=hexColor('#ffe19e',208);glow.lineWidth=3;
        glow.roundRect(-w/2+2,-h/2+2,w-4,h-4,Math.min(w,h)/2-2);glow.stroke();
    }
    const press=(down:boolean)=>{
        if(immediate && down) {
            stopGlow();
            glowing=true;
            director.on(Director.EVENT_BEFORE_DRAW,checkGlow);
        }
        if(down || !immediate)light.active=down;
        face.setScale(down ? .94 : 1,down ? .94 : 1,1);
        hold?.(down);
    };
    // 动作键在按下时消费。物品和交互仍需在原键上松手确认。
    const release=(cancel=true)=>{
        if(immediate && (cancel || !glowing)) {
            stopGlow();
            light.active=false;
        }
        if(owner===undefined)return;
        owner=undefined;
        press(false);
    };
    hit.on('interrupt-press',release);
    hit.on(Node.EventType.TOUCH_START,(ev:EventTouch)=>{
        if(owner!==undefined)return;
        owner=ev.getID();
        press(true);
        if(immediate)click?.();
    });
    hit.on(Node.EventType.TOUCH_CANCEL,(ev:EventTouch)=>{
        if(owner===ev.getID())release();
    });
    hit.on(Node.EventType.TOUCH_END,(ev:EventTouch)=>{
        ev.propagationStopped=true;
        if(owner===undefined||owner!==ev.getID())return;
        release(false);
        if(!immediate)click?.();
    });
    return face;
}

function arrow(face:Node,angle:number,x=0) {
    const node=createUINode('Arrow',face.getChildByName('Base')!,56,56,x,0);
    node.angle=angle;
    const g=node.addComponent(Graphics);
    g.fillColor=hexColor('#ffdf98');
    polygon(g,[-20,0,16,24,7,0,16,-24]);
}

export class ChapterControls {
    readonly consumables:Label[]=[];
    private readonly itemStates:{ring:Graphics; seconds:Label; count:number; left:number; urgent:boolean}[]=[];
    readonly context:Label;
    private jump:Graphics;
    private dash:Graphics;
    private cooldown:Label;
    private air=-1;
    private tenths=-1;
    private dashDuration=0;

    // 以本次翻滚的实际冷却为准，血脉减免和即时重置不沿用上一次的长度。
    beginRoll(seconds:number) {
        this.dashDuration=seconds;
        this.tenths=-1;
    }

    constructor(root:Node,items:string[],actions:Actions) {
        arrow(key(root,'BtnLeft',-291,-468,108,96,undefined,actions.moveLeft),0);
        arrow(key(root,'BtnRight',-172,-468,108,96,undefined,actions.moveRight),180);
        const drop=key(root,'BtnDrop',-231,-579,164,86,actions.drop);
        arrow(drop,90,-38);
        createLabel('下穿',drop,25,'#ffe1a8',90,44,27,0,'center',true);

        const roll=key(root,'BtnDash',158,-468,102,102,actions.dash);
        this.dash=createUINode('Roll',roll,102,102).addComponent(Graphics);
        createLabel('闪',roll.getChildByName('Base')!,32,'#ffdf98',80,48);
        this.cooldown=createLabel('',roll,30,'#ffe7bd',90,46,0,0,'center',true);
        const jump=key(root,'BtnJump',287,-468,118,118,actions.jump);
        createLabel('跳',jump.getChildByName('Base')!,32,'#ffdf98',80,48);
        this.jump=createUINode('Leap',jump,80,80).addComponent(Graphics);
        // 主动键的图形和交互文字独立，长提示不会挤压跳跃区。
        const ctx=key(root,'CtxActionBtn',248,-354,196,86,actions.context);
        battleMotif(ctx,'hand',52,-61,0);
        this.context=createLabel('',ctx,24,'#fff0c8',120,74,23,0,'center',true);
        for(let i=0;i<3;i++) {
            const slot=key(root,'ConsBtn_'+i,(i-1)*96,-579,88,88,()=>actions.drink(i));
            chapterIcon(slot,items[i],56,0,11);
            const ring=createUINode('ItemState',slot,88,88).addComponent(Graphics);
            const seconds=createLabel('',slot,23,'#fff4cc',78,32,0,11,'center',true);
            this.itemStates.push({ring,seconds,count:-1,left:-1,urgent:false});
            this.consumables.push(createLabel('',slot,21,'#fff0bf',72,29,0,-22,'center',true));
        }
        this.update(true,2,0);
    }

    // 数量始终占下排。倒计时使用原冷却时钟，暂停或状态未变时不重绘。
    updateItem(index:number,count:number,cd:number,duration:number,lowHealth:boolean) {
        const s=this.itemStates[index];
        const left=Math.max(0,Math.ceil(cd));
        const urgent=lowHealth && count>0 && !left;
        if(s.count===count && s.left===left && s.urgent===urgent)return;
        s.count=count;s.left=left;s.urgent=urgent;
        const qty=this.consumables[index];
        qty.string='×'+count;
        qty.color=hexColor(count===0?'#ffaaa4':urgent?'#9affe1':'#fff0bf');
        s.seconds.string=left?left+'秒':'';
        const g=s.ring;
        g.clear();
        if(left || !count){
            g.fillColor=hexColor('#110d20',left?197:144);
            g.circle(0,0,40);g.fill();
        }
        if(left || urgent){
            g.strokeColor=hexColor(urgent?'#79f7c7':'#ffca80');
            g.lineWidth=urgent?4:3;
            if(urgent)g.circle(0,0,41);
            else g.arc(0,0,41,Math.PI/2,Math.PI/2-Math.PI*2*Math.min(1,left/duration),false);
            g.stroke();
        }
    }

    update(ground:boolean,jumps:number,dashCd:number) {
        const air=ground?0:jumps>0?1:2;
        if(air!==this.air) {
            this.air=air;
            const g=this.jump;
            g.clear();
            if(air===2){
                g.fillColor=hexColor('#0c091f',145);
                g.circle(0,0,54);g.fill();
            }
            if(air===1) {
                g.lineWidth=3;g.strokeColor=hexColor('#89ebff');
                g.circle(0,0,54);g.stroke();
            }
        }
        const left=Math.max(0,Math.ceil(dashCd*10));
        if(left!==this.tenths) {
            this.tenths=left;
            this.dash.clear();
            if(left){
                this.dash.fillColor=hexColor('#110d20',204);
                this.dash.circle(0,0,46);this.dash.fill();
                const progress=this.dashDuration>0?1-dashCd/this.dashDuration:0;
                if(progress>0) {
                    this.dash.strokeColor=hexColor('#ffcf88');
                    this.dash.lineWidth=4;
                    this.dash.arc(0,0,46,Math.PI/2,Math.PI/2-Math.PI*2*progress,false);
                    this.dash.stroke();
                }
            }
            this.cooldown.string=left?(left/10).toFixed(1):'';
        }
    }
}
