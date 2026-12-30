import { Graphics, Label, Node, Sprite, SpriteFrame, Texture2D } from 'cc';
import { chapterIcon } from '../ui/ChapterOneIcons';
import { createLabel, createUINode, hexColor } from '../ui/UIHelper';

type Actions = {
    moveLeft:(on:boolean)=>void; moveRight:(on:boolean)=>void;
    drop:()=>void; dash:()=>void; jump:()=>void; context:()=>void;
    drink:(index:number)=>void;
};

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

function enamel(root:Node, face:Node, name:string, w:number, h:number) {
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
    const id=w+'x'+h+(jump?'jump':context?'context':'');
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
        const r=Math.min(w,h)/2;
        const fill=(inset:number,dy:number,col:string,alpha=255)=>
            paint(inset,inset+3-dy,w-inset*2,h-inset*2,r-inset,col,alpha);
        fill(0,-3,'#090717',210);
        fill(1,0,jump?'#ffd589':'#c09362');
        fill(3.2,0,jump?'#602331':'#170e26');
        fill(6,1,jump?'#bc7141':context?'#864951':'#584462');
        fill(7.5,-1,jump?'#702e34':context?'#4b203a':'#241830');
        paint(11,13,w-22,h*.5-11,(h*.5-11)*.5,jump?'#ffab5c':'#d3b6df',jump?68:36);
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
    enamel(parent,face,name,w,h);
    const light=createUINode('Pressed',face,w,h);
    const glow=light.addComponent(Graphics);
    glow.fillColor=hexColor('#fff1b6',65);
    glow.roundRect(-w/2+3,-h/2+3,w-6,h-6,Math.min(w,h)/2-3);glow.fill();
    light.active=false;
    const press=(down:boolean)=>{
        light.active=down;
        face.setScale(down ? .94 : 1,down ? .94 : 1,1);
        hold?.(down);
    };
    hit.on(Node.EventType.TOUCH_START,()=>press(true));
    hit.on(Node.EventType.TOUCH_CANCEL,()=>press(false));
    hit.on(Node.EventType.TOUCH_END,ev=>{
        ev.propagationStopped=true;
        press(false);
        click?.();
    });
    return face;
}

function arrow(face:Node,angle:number,x=0) {
    const node=createUINode('Arrow',face,56,56,x,0);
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
    private dash:Node;
    private cooldown:Label;
    private air=-1;
    private tenths=-1;

    constructor(root:Node,items:string[],actions:Actions) {
        arrow(key(root,'BtnLeft',-283,-456,112,100,undefined,actions.moveLeft),0);
        arrow(key(root,'BtnRight',-155,-456,112,100,undefined,actions.moveRight),180);
        const drop=key(root,'BtnDrop',-219,-565,220,94,actions.drop);
        arrow(drop,90,-50);
        createLabel('下穿',drop,25,'#ffe1a8',90,44,27,0,'center',true);

        const roll=key(root,'BtnDash',35,-544,108,108,actions.dash);
        this.dash=createUINode('Roll',roll,70,70);
        this.dash.setScale(2.2,-2.2,1);
        const g=this.dash.addComponent(Graphics);
        g.fillColor=hexColor('#ffe0a1');
        for (const points of [[4,9,16,9,13,11],[0,14,11,14,9,16],[3,19,11,19,8,21],
            [8,27,15,19,12,17,19,9,23,13,22,16,30,14,20,20,18,18,15,22],
            [18,21,24,22,21,29,20,24,14,23]]) polygon(g,points.map(n=>n-16));
        g.circle(9,-10,3.6);g.fill();
        this.cooldown=createLabel('',roll,30,'#ffe7bd',90,46,0,0,'center',true);
        const jump=key(root,'BtnJump',160,-544,118,118,actions.jump);
        this.jump=createUINode('Leap',jump,80,80).addComponent(Graphics);
        // 主动键的图形和交互文字独立，长提示不会挤压跳跃区。
        const ctx=key(root,'CtxActionBtn',288,-544,116,108,actions.context);
        this.context=createLabel('',ctx,23,'#fff0c8',98,76,0,0,'center',true);
        for(let i=0;i<3;i++) {
            const slot=key(root,'ConsBtn_'+i,83+102*i,-418,88,88,()=>actions.drink(i));
            chapterIcon(slot,items[i],50,0,11);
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
            g.fillColor=hexColor(air===1?'#a0f7ff':'#ffedb1',air===2?115:255);
            polygon(g,[-30,-2,0,30,30,-2,0,13]);
            polygon(g,[-26,-26,0,4,26,-26,0,-13]);
            if(air===1) {
                g.lineWidth=3;g.strokeColor=hexColor('#89ebff');
                g.circle(0,0,54);g.stroke();
            }
        }
        const left=Math.max(0,Math.ceil(dashCd*10));
        if(left!==this.tenths) {
            this.tenths=left;
            this.dash.active=left===0;
            this.cooldown.string=left?(left/10).toFixed(1):'';
        }
    }
}
