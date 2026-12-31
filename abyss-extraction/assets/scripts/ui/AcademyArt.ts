import {Label, Graphics, Mask, ScrollView, Node, Rect, Size, Sprite, SpriteFrame, Texture2D, UIOpacity, TTFFont, UITransform, Vec2, resources} from 'cc';
import {createLabel, createUINode, drawBox, hexColor} from './UIHelper';
import {chapterIcon} from './ChapterOneIcons';

const frames=new Map<string,SpriteFrame>();
const fonts=new Map<string,TTFFont>();
const marks=['cup','blood','safe','lens','anvil','book','compass','fire','crate','flask','coin','diamond','duo','swords','ruby','boss'];

function picture(node:Node,frame:SpriteFrame) {
    const sprite=node.getComponent(Sprite)||node.addComponent(Sprite);
    sprite.sizeMode=Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame=frame;
}

export function crest(parent:Node,id:string,w:number,x=0,y=0,h=w) {
    let node=createUINode('Art_'+id,parent,w,h,x,y);
    const avatar=id==='avatar', smith=id==='anvil', honor=id.startsWith('honor_');
    const relic=id.startsWith('relic_');
    const cell=relic?Number(id.slice(6)):avatar?6:smith?0:honor?Number(id.slice(6)):marks.indexOf(id);
    const key=relic?'battle_inventory_v3':honor?'honors':avatar?'battle_ui_v3':smith?'smithing':cell<0?id:'academy_icons';
    if(avatar){
        const ring=node.addComponent(Graphics);
        ring.fillColor=hexColor('#341b34');ring.strokeColor=hexColor('#dfa85b');ring.lineWidth=2;
        ring.circle(0,0,w/2+1);ring.fill();ring.circle(0,0,w/2+1);ring.stroke();
        const clip=createUINode('Round',node,w,h);
        clip.addComponent(Mask).type=Mask.Type.GRAPHICS_ELLIPSE;
        node=createUINode('Portrait',clip,w,h);
    }
    const cached=frames.get(id);
    if(cached)picture(node,cached);
    else resources.load('sprites/'+key+'/texture',Texture2D,(err,src)=>{
        if(err||!src||!node.isValid)return;
        let frame=frames.get(id);
        if(!frame){
            if(cell<0){frame=new SpriteFrame();frame.packable=false;frame.texture=src}
            else{
                const cols=smith?2:honor?3:4, size=src.width/(avatar?4.6:cols);
                const x=avatar?(src.width-size)*.655:cell%cols*size;
                const y=avatar?(src.height-size)*.338:Math.floor(cell/cols)*size;
                frame=new SpriteFrame();
                frame.packable=false;
                frame.reset({texture:src,rect:new Rect(x,y,size,size),originalSize:new Size(size,size)});
            }
            frames.set(id,frame);
        }
        picture(node,frame);
    });
    return node;
}

export function ink(parent:Node,str:string,x:number,y:number,size:number,w:number,color='#fff0ce',face='serif',align:'left'|'center'|'right'='center'){
    const label=createLabel(str,parent,Math.round(size),color,w,Math.ceil(size*1.65),x,y,align,true);
    label.enableWrapText=false;
    label.enableShadow=true;
    label.shadowColor=hexColor('#100719',226);
    label.shadowBlur=Math.round(size*.12);
    label.shadowOffset=new Vec2(0,-Math.max(2,Math.round(size*.09)));
    return setFace(label,face);
}

// 多行正文和短标题共用工程字体，保留各自的行高、换行与字重。
export function setFace(label:Label,face='sans'){
    const font=fonts.get(face);
    if(font) label.font=font;
    else resources.load('fonts/'+face,TTFFont,(err,asset)=>{
        if(!err&&asset){fonts.set(face,asset);if(label.isValid)label.font=asset}
    });
    return label;
}

export function action(parent:Node,name:string,w:number,h:number,x:number,y:number,click:()=>void){
    const n=createUINode(name,parent,w,h,x,y);
    n.on(Node.EventType.TOUCH_START,()=>n.setScale(.96,.96,1));
    n.on(Node.EventType.TOUCH_CANCEL,()=>n.setScale(1,1,1));
    n.on(Node.EventType.TOUCH_END,()=>{n.setScale(1,1,1);if(n.activeInHierarchy)click()});
    return n;
}

// 只生成可复用的局部材质，标题、数字、装饰及按钮事件均由场景节点承载。
function paint(n:Node,key:string,w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void) {
    let f=frames.get(key);
    if(!f){
        if(typeof document==='undefined')return false;
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        const c=canvas.getContext('2d');if(!c)return false;
        draw(c);
        const t=new Texture2D();
        t.reset({width:w,height:h,format:Texture2D.PixelFormat.RGBA8888});
        t.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE,Texture2D.WrapMode.CLAMP_TO_EDGE);
        t.uploadData(new Uint8Array(c.getImageData(0,0,w,h).data.buffer));
        f=new SpriteFrame();f.packable=false;f.texture=t;frames.set(key,f);
    }
    picture(n,f);
    return true;
}

export function enamel(parent:Node,w:number,h:number,gold=false) {
    const n=createUINode('Enamel',parent,w,h+12,0,-5);
    const W=gold?460:300,H=gold?132:108;
    if(!paint(n,gold?'amber':'plum',W,H,c=>{
        const rim=(r:number,dy:number,fill:string|CanvasGradient)=>{
            c.beginPath();c.roundRect(r,r+dy,W-2*r,H-10-2*r,Math.min(53-r,(H-10)/2-r));c.fillStyle=fill;c.fill();
        };
        rim(0,9,'#100b1d');rim(0,6,gold?'#7b320f':'#47212b');
        rim(0,0,gold?'#ffcf78':'#d6a06c');rim(4,0,gold?'#873a16':'#4d2534');
        if(gold)rim(7,0,'#ffdf8e');
        const g=c.createLinearGradient(0,0,0,H-10);
        [gold?'#8a370d':'#623447',gold?'#df7923':'#78435b',gold?'#bc4c10':'#52253d',gold?'#64200c':'#2b1228'].forEach((v,i)=>g.addColorStop(i/3,v));
        rim(gold?9:7,0,g);
        c.save();c.clip();
        const light=c.createRadialGradient(W/2,H*.39,0,W/2,H*.39,W*.55);
        light.addColorStop(0,gold?'#ffbd534f':'#ffc6ac15');light.addColorStop(1,'#2a091733');c.fillStyle=light;c.fillRect(0,0,W,H);c.restore();
    }))drawBox(n,gold?'#bb5617':'#603048',255,'#efbb73',4,h/2);
}

// 与学院的暗梅色按钮共用铜边，正文下方保持低对比。按尺寸缓存底板。
export function academyPanel(panel:Node) {
    const {width:w,height:h}=panel.getComponent(UITransform)!;
    const surface=createUINode('Binding',panel,w,h);
    if(!paint(surface,'binding'+w+'x'+h,w,h,c=>{
        const fill=c.createLinearGradient(0,0,w*.7,h*.85);
        fill.addColorStop(0,'#382843');fill.addColorStop(.44,'#251b34');fill.addColorStop(1,'#171225');
        const rim=c.createLinearGradient(0,0,w,h);
        rim.addColorStop(0,'#ffe4a5');rim.addColorStop(.45,'#a1694c');rim.addColorStop(1,'#704346');
        for(const inset of [2,9]){
            c.beginPath();c.roundRect(inset,inset,w-inset*2,h-inset*2,30-inset);
            if(inset===2){c.fillStyle=fill;c.fill()}
            c.lineWidth=inset===2?3:1.5;c.strokeStyle=inset===2?rim:'#91654f';c.stroke();
        }
    }))drawBox(surface,'#211931',255,'#bd905d',2,28);
}

export function wash(p:Node,w:number,h:number,x:number,y:number,id:'footer'|'active'|'shade'|'nav'|'line'|'spark'|'lantern'|'garnet'){
    const n=createUINode(id,p,w,h,x,y);
    paint(n,'wash'+id,128,128,c=>{
        const radial=id==='lantern'||id==='garnet'||id==='active'||id==='spark'||id==='shade';
        const g=radial?c.createRadialGradient(64,id==='active'?0:64,0,64,id==='active'?0:64,64):
            c.createLinearGradient(0,0,id==='line'?128:0,id==='line'?0:128);
        const cols={lantern:['#ffbd5266','#e7942524','#d8821300'],garnet:['#ff597750','#e6224920','#e62e4900'],footer:['#17132b00','#17132be6','#19152c','#19152c'],nav:['#19152c','#100e21'],active:['#efa44d52','#efa44d00'],
            line:['#ffd37b00','#ffd37b','#ffd37b00'],spark:['#ffdfa768','#ffa94437','#ffaf4600'],shade:['#0b061597','#0b061500']}[id];
        cols.forEach((s,i)=>g.addColorStop(i/(cols.length-1),s));
        c.fillStyle=g;c.fillRect(0,0,128,128);
    });
    return n;
}

// 工坊沿用原画比例。短屏裁掉上方拱顶，保留铁砧、匣锁与炉口。
export function workshopScene(p:Node,tab:'forge'|'warehouse'|'alchemy',extra:number) {
    const forge=tab==='forge';
    const bottom=forge?266:334;
    const h=535+extra-bottom;
    const clip=createUINode('WorkshopView',p,720,h,0,bottom+h/2);
    clip.addComponent(Mask);
    const offset=(480-h)*(forge ? .26 : tab==='warehouse' ? .035 : -.04);
    crest(clip,'room_'+(tab==='warehouse'?'appraisal':tab),720,0,offset,480);
    const edge=(upper:boolean)=>{
        const height=upper?100:forge?102:66;
        const n=createUINode('Fade',clip,720,height,0,(upper?1:-1)*(h-height)/2);
        paint(n,upper?'WorkshopTop':'WorkshopBottom',4,96,c=>{
            const g=c.createLinearGradient(0,upper?0:96,0,upper?96:0);
            g.addColorStop(0,'#17132b');g.addColorStop(.46,'#17132bbd');g.addColorStop(1,'#17132b00');
            c.fillStyle=g;c.fillRect(0,0,4,96);
        });
    };
    edge(true);edge(false);
}

// 武器卡和背包只透出对应房间的上半部，底部淡出，避免背景穿入文字和物品格。
export function workshopPanel(panel:Node,room:'forge'|'appraisal') {
    const {width,height}=panel.getComponent(UITransform)!;
    const w=width-14,h=Math.min(w*2/3,room==='forge'?410:175);
    const clip=createUINode('RoomInset',panel,w,h,0,(height-h)/2-7);
    clip.addComponent(Mask);
    crest(clip,'room_'+room,w,0,h/2-w/3,w*2/3);
    const shade=createUINode('Fade',clip,w,h);
    const bag=room==='appraisal';
    if(!paint(shade,'Inset_'+room,4,128,c=>{
        const g=c.createLinearGradient(0,0,0,128);
        const base=bag?'#1b172b':'#1b152c';
        g.addColorStop(0,base+'55');g.addColorStop(.48,base+'ae');g.addColorStop(1,base);
        c.fillStyle=g;c.fillRect(0,0,4,128);
    }))drawBox(shade,'#1b152c',180);
}

// 熔炉原画按 3:2 居中放大，上下渐隐到演出背景，避免横向硬边。
export function riteBackdrop(parent:Node,y:number) {
    const w=1320,h=880;
    drawBox(createUINode('Night',parent,2048,3072),'#120d21',255);
    crest(parent,'room_forge',w,0,y,h);
    const shade=createUINode('RiteShade',parent,w,h,0,y);
    if(!paint(shade,'RiteShade',4,192,c=>{
        const g=c.createLinearGradient(0,0,0,192);
        g.addColorStop(0,'#120d21');g.addColorStop(.34,'#190c2375');
        g.addColorStop(.62,'#1b0c23ab');g.addColorStop(1,'#120d21');
        c.fillStyle=g;c.fillRect(0,0,4,192);
    }))drawBox(shade,'#120d21',190);
}

export function cardLight(parent:Node,tint:string,diameter:number) {
    const n=createUINode('Bloom',parent,diameter,diameter);
    paint(n,'Card_'+tint,128,128,c=>{
        const g=c.createRadialGradient(64,64,0,64,64,64);
        g.addColorStop(0,tint+'66');g.addColorStop(1,tint+'00');
        c.fillStyle=g;c.fillRect(0,0,128,128);
    });
}

// 每章共用普通、血封两张彩窗。固定纹样不占用战斗随机数。
// 远景只画一张可平移的灰阶剪影，透出章节原有天空色。不占用关卡随机序列。
export function distantSpires(parent:Node) {
    const n=createUINode('DistantSpires',parent,1024,1536);
    const ok=paint(n,'distant-spires',512,768,c=>{
        c.scale(0.5,0.5);
        const mist=c.createLinearGradient(0,0,0,1536);
        mist.addColorStop(0,'#080719a8');mist.addColorStop(.39,'#c2b6ff19');
        mist.addColorStop(.75,'#14102b50');mist.addColorStop(1,'#050611de');
        c.fillStyle=mist;c.fillRect(0,0,1024,1536);
        for(let i=0;i<164;i++){
            const x=(47*i)%1024,y=180+(i*151)%864;
            c.fillStyle=i%5?'#ffe9b42e':'#ffe1e95e';c.fillRect(x,y,i%3+1,i%3+1);
        }
        for(let z=0;z<3;z++){
            const pitch=64+z*64;
            for(let i=-1;i<1024/pitch+1;i++){
                const x=i*pitch+z*33;
                const y=430+z*88+Math.sin(i*3.5+z)*118;
                const half=18+z*16;
                const silhouette=['#1210254c','#0e0b2070','#090a1b9c'][z];
                c.fillStyle=silhouette;
                c.beginPath();c.moveTo(x-half,1536);c.lineTo(x-half,y);
                c.lineTo(x-half-5,y-4);c.lineTo(x-half+4,y-13);
                c.lineTo(x,y-half*3.4);c.lineTo(x+half-4,y-13);
                c.lineTo(x+half+5,y-4);c.lineTo(x+half,y);c.lineTo(x+half,1536);c.fill();
                c.fillRect(x-1,y-half*3.4-21,2,25);c.fillRect(x-half-5,y+7,half*2+10,6);
                for(let j=-1;j<=1;j++){
                    const xx=x+half*j*.55;
                    c.fillStyle=(i+j)%4===0?'#ffc18540':silhouette;
                    c.beginPath();c.moveTo(xx-3,y+38);c.lineTo(xx,y+28);
                    c.lineTo(xx+3,y+38);c.lineTo(xx+3,y+62);c.lineTo(xx-3,y+62);c.fill();
                }
                if(z===1) {
                    c.fillStyle=silhouette;
                    c.fillRect(x+half,y+110,pitch-half,20);
                }
            }
        }
    });
    if(ok)return n;
    n.destroy();
    return undefined;
}

// 保持窗心、灯与平台的位置。窗沿的轮廓来自各章已有的藏品和场景主题。
function windowTrim(c:CanvasRenderingContext2D,id:number,tint:string) {
    const path=(points:number[],fill:string,stroke:string,width=1)=>{
        c.beginPath();c.moveTo(points[0],points[1]);
        for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
        if(fill){c.fillStyle=fill;c.fill()}
        if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
    };
    const ring=(x:number,y:number,rx:number,ry:number,color:string,angle=0)=>{
        c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);c.lineWidth=1.15;c.strokeStyle=color;c.stroke();
    };
    const shade='#0b0919',rim=tint+'75',lit='#efc68388';
    c.save();c.lineJoin='round';
    for(const side of [1,-1]){
        c.save();c.scale(side,1);
        path([0,8,15,18,27,33,32,47,32,104,38,109,38,113,26,113,27,45,21,30,10,18,0,10],shade+'b8',rim);
        path([26,46,35,46,34,52,27,53],shade,lit);
        if(id===2||id===11){
            // 星环与垂坠的刻度。
            ring(0,46,46,18,id===11?lit:rim,side*.56);
            path([38,36,38,77,35,82,38,89,41,82,38,77],'',lit);
            if(id===11)ring(0,46,46,45,rim);
        }else if(id===3){
            for(let j=0;j<6;j++){
                const y=13+j*9;
                ring(42,y,j%2?1.4:3.6,6,'#100e1a');
                ring(41.4,y-1,j%2?1:3,5,rim);
            }
            path([32,34,41,24,51,24,46,31,52,38,42,43,32,41],shade,lit);
            path([5,110,20,110,23,115,38,117,39,124],'','#f398477a',1.6);
        }else if(id===4){
            for(let j=0;j<4;j++){
                const x=34+j*5;
                c.beginPath();c.moveTo(x,108);c.bezierCurveTo(x-16,81,x+13,76,x+1,53+j*8);
                c.quadraticCurveTo(x+8,83,x,108);c.fillStyle=shade+'ca';c.fill();
                ring(x+4,43+j*11,1.6+j%2,1.6+j%2,rim);
            }
            path([0,12,0,3,6,14,18,9,12,19],shade,lit);
        }else if(id===5||id===12){
            path([25,20,52,8,51,62,46,54,40,78,35,64,33,36],'#4f1026',shade,2);
            path([31,22,48,14,43,60,32,31],'#260d21',lit);
            path([34,25,45,21,40,34],'',rim,2);
            if(id===12){
                path([29,25,42,5,42,17,55,9,50,24,42,23,34,31],shade,lit);
                ring(0,31,34,29,'#ff917477');
            }
        }else if(id===6){
            path([36,107,36,78,31,78,31,71,36,71,36,60,43,60,43,71,50,71,50,78,43,78,43,107],shade,rim);
            for(let j=0;j<4;j++)ring(38+j*3,43-j*5,3-j*.6,4-j*.7,rim);
        }else if(id===7||id===10){
            for(let j=0;j<4;j++){
                const y=21+j*15,x=56-j*4;
                if(id===7)path([23,y+9,x,y-14,x-4,y+5,34,y+23,26,y+17],shade,rim);
                else path([25,y+5,x,y-19,x-6,y+2,28,y+21],'#332842',lit);
            }
            if(id===10)ring(0,28,42,10,lit);
        }else if(id===8){
            for(let j=0;j<3;j++){
                c.beginPath();c.moveTo(31+j*6,107);c.bezierCurveTo(6+j*20,83,68-j*5,67,41-j*3,53);
                c.strokeStyle=shade;c.lineWidth=6-j;c.stroke();c.strokeStyle=rim;c.lineWidth=.8;c.stroke();
            }
            path([0,9,14,8,32,19,12,15,0,19],shade,rim);
        }else if(id===9){
            for(let j=0;j<5;j++){
                const x=24+j*6,y=25-j*5;
                path([x,y,x+4,y+21+(j%3)*10,x+8,y-5],'#78dfff48','#b7f5ff86');
            }
            path([23,106,35,79,40,102,54,91,43,114],'#59b3e149',rim);
        }
        c.restore();
    }
    c.restore();
}

export function chapelWindow(parent:Node,x:number,y:number,chapter:number,accent:string,sealed:boolean) {
    const node=createUINode('Lancet',parent,120,156,x,y);
    const tint=sealed?'#ee4d6b':accent;
    const ok=paint(node,'lancet'+chapter+tint,240,312,c=>{
        c.scale(2,2);c.translate(60,0);
        const glow=c.createRadialGradient(0,64,10,0,64,60);
        glow.addColorStop(0,tint+'51');glow.addColorStop(1,tint+'00');
        c.fillStyle=glow;c.fillRect(-60,4,120,120);
        windowTrim(c,chapter,tint);
        c.beginPath();c.moveTo(-23,105);c.lineTo(-23,51);
        c.bezierCurveTo(-23,33,-12,23,0,14);
        c.bezierCurveTo(12,23,23,33,23,51);c.lineTo(23,105);c.closePath();
        c.lineJoin='round';
        for(const [width,col] of [[12,'#09091b91'],[9,'#363249'],[7,'#201a31'],[4,'#090817']] as const){
            c.strokeStyle=col;c.lineWidth=width;c.stroke();
        }
        c.save();c.clip();
        const sky=c.createLinearGradient(0,15,0,104);
        sky.addColorStop(0,'#191227');sky.addColorStop(.56,tint+'95');sky.addColorStop(1,'#161128');
        c.fillStyle=sky;c.fillRect(-24,14,48,93);
        for(let i=0;i<7;i++){
            const left=-25+i*8,top=74+12*Math.sin(i*4+chapter);
            c.fillStyle='#120f25a6';c.fillRect(left,top,8,42);
            c.beginPath();c.moveTo(left,top);c.lineTo(left+4,top-12);c.lineTo(left+8,top);c.fill();
            c.fillStyle='#ffe8af7a';c.fillRect(left+3,top+3,1,3);
        }
        c.strokeStyle='#130e25';c.lineWidth=2;c.beginPath();
        for(const side of [-1,1]){
            c.moveTo(side*9,105);c.lineTo(side*9,72);c.quadraticCurveTo(side*10,61,side*23,53);
            c.moveTo(side*23,80);c.lineTo(side*9,70);c.lineTo(0,80);c.lineTo(0,105);
        }
        c.stroke();c.translate(0,45);
        const ring=(r:number)=>{c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke()};
        ring(17);c.strokeStyle='#ffdea985';c.lineWidth=.85;ring(15);
        c.strokeStyle='#ffebbdac';c.lineWidth=1.3;
        const points=[0,0,8,4,3,5,4,3,8,6,6,12,5][chapter]||6;
        for(let j=0;j<points;j++){
            c.rotate(Math.PI*2/points);
            c.beginPath();c.moveTo(0,1);c.lineTo(-3,6);c.lineTo(0,14);c.lineTo(3,6);c.closePath();
            c.fillStyle=j%2?tint+'a3':'#170c2980';c.fill();c.stroke();
        }
        c.fillStyle='#fff1b9';c.beginPath();c.arc(0,0,2.5,0,Math.PI*2);c.fill();
        c.restore();
        c.fillStyle='#100d20';c.fillRect(-31,104,62,6);c.fillRect(-27,110,54,3);
        c.fillStyle=tint+'60';c.fillRect(-30,104,60,1);
        const ray=c.createLinearGradient(0,68,0,155);
        ray.addColorStop(0,tint+'1c');ray.addColorStop(1,tint+'00');
        c.fillStyle=ray;c.beginPath();c.moveTo(-18,67);c.lineTo(20,67);c.lineTo(53,155);c.lineTo(-7,155);c.fill();
    });
    if(!ok){
        const g=node.addComponent(Graphics);
        g.fillColor=hexColor(tint,55);g.strokeColor=hexColor('#100c1f');g.lineWidth=2;
        g.roundRect(-20,-28,40,76,17);g.fill();g.roundRect(-20,-28,40,76,17);g.stroke();
    }
}


export function stage(p:Node,W:number,H:number,weapon:string) {
    const plane=createUINode('Terrace',p,W,H);
    const bg=chapterIcon(plane,'terrace',W)!;
    bg.getComponent(UITransform)!.setContentSize(W,H);
    const arch=createUINode('Arch',plane,941,1672);
    arch.setScale(W/941,H/1672,1);
    const stencil=arch.addComponent(Mask);stencil.type=Mask.Type.GRAPHICS_STENCIL;
    const cut=arch.getComponent(Graphics)!;
    cut.clear();
    cut.moveTo(-312,-213);cut.lineTo(-312,-186);cut.lineTo(-334,-149);cut.lineTo(-334,259);
    cut.lineTo(-315,323);cut.lineTo(-325,330);
    cut.bezierCurveTo(-297,468,-165,587,0,587);cut.bezierCurveTo(166,587,291,470,315,326);
    cut.lineTo(307,303);cut.lineTo(326,260);cut.lineTo(326,-149);cut.lineTo(303,-188);cut.lineTo(303,-213);cut.close();cut.fill();
    const valley=crest(arch,'valley',824,-2,184,840);
    const moon=createUINode('Moon',arch,180,180,108,383);
    moon.setScale(1,W*1672/(H*941),1);
    wash(moon,180,180,0,0,'spark');
    const arc=moon.addComponent(Graphics);arc.fillColor=hexColor('#fff3d6');
    arc.moveTo(11.7,33);arc.bezierCurveTo(60,10,22,-56,-22,-28);arc.bezierCurveTo(15,-38,32,7,11.7,33);arc.fill();
    const fog=[0,1].map(i=>{
        const band=createUINode('Mist',arch,980,i?250:183,0,i?65:259);
        paint(band,'mist',384,96,c=>{
            for(let k=0;k<64;k++){
                const x=k*6,y=48+9*Math.sin(k*Math.PI/8)+8*Math.cos(3.7*k),r=18+10*Math.cos(k*2.1);
                const g=c.createRadialGradient(x,y,0,x,y,r);
                g.addColorStop(0,'#dad4ff32');g.addColorStop(1,'#dad4ff00');
                c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
            }
        });
        return band;
    });
    const lamp=wash(plane,W*.32,W*.32,-W*.38,H*.275,'spark');
    const particles=createUINode('Embers',plane,W,H).addComponent(Graphics);
    const sword=weapon==='sword_dragon', scale=Math.min(W/151,H/230)/4.35;
    const x=W*(sword?-.073:-.01)+(sword?64:4)*scale;
    const actor=chapterIcon(plane,weapon,512*scale,x,-H*.18,true)!;
    actor.getComponent(UITransform)!.setAnchorPoint(.5,47/416);

    let last=-1;
    return (t:number)=>{
        if(t-last<1/30)return;
        last=t;
        actor.setScale(1,1+.005*Math.sin(t*2.6),1);
        valley.setPosition(-2+Math.sin(t*.18)*13,184-2*Math.cos(t*.21));
        moon.setPosition(108+3*Math.sin(t*.18),383-3*Math.sin(t*.13));
        fog.forEach((f,i)=>f.setPosition(76*Math.sin(t*(i?.29:.16)),(i?65:259)+11*Math.sin(t*.25)));
        const light=.93+.1*Math.sin(t*3.6)+.06*Math.cos(t*7.4);
        lamp.setScale(light,light,1);
        const g=particles;g.clear();
        for(let i=1;i<=36;i++){
            const a=i*2.399,phase=(i*.72653+t*.049)%1;
            const px=W*((Math.cos(i*39.455)*.5))* .63+W*.016*Math.sin(a+t*.7);
            const py=H*(-.18+.47*phase);
            const opacity=Math.round((.65+.32*Math.sin(t*2+a))*Math.sin(phase*Math.PI)*255);
            g.fillColor=hexColor('#bab9ff',opacity*.19);g.circle(px,py,4+i%3);g.fill();
            g.fillColor=hexColor('#fff5e9',opacity);g.circle(px,py,1+i%3*.62);g.fill();
        }
        g.strokeColor=hexColor('#ffd58e',140);g.lineWidth=1.5;
        for(let i=0;i<=28;i++){
            const a=t*.5+i*.042;
            const x=W*.325*Math.cos(a),y=H*(-.181+.027*Math.sin(a));
            if(!i)g.moveTo(x,y);else g.lineTo(x,y);
        }
        g.stroke();
    };
}

// 复用 Creator 已加载的书名字体绘制专属渐变字样，其余文字始终由 Label 绑定数据。
export function heading(p:Node,y:number,size:number){
    const n=createUINode('GameTitle',p,size*4.08,size*1.31,0,y);
    const title='深渊秘境';
    const apply=(font:TTFFont)=>{
        if(!n.isValid)return;
        if(!paint(n,'game-title',636,204,c=>{
            c.font='900 148px "' + font._nativeAsset + '",serif';
            c.textAlign='center';c.textBaseline='middle';
            const fill=c.createLinearGradient(0,30,0,181);
            fill.addColorStop(0,'#fffbd9');fill.addColorStop(.47,'#ffdf9f');
            fill.addColorStop(.78,'#ea9e4b');fill.addColorStop(1,'#ffe8b2');
            c.fillStyle=fill;c.shadowColor='#160820';c.shadowOffsetY=8;c.shadowBlur=10;
            for(let i=0;i<4;i++)c.fillText(title[i],81+i*158,110);
        }))ink(n,title,0,0,size,506,'#ffce80');
    };
    resources.load('fonts/serif',TTFFont,(err,font)=>{
        if(err||!font){if(n.isValid)ink(n,title,0,0,size,506,'#ffce80');return}
        apply(font);
    });
}

// 所有来源章节和仓库藏品均可滚动访问，滚动时由 ScrollView 取消子按钮点击。
export function scrollRows(parent:Node,name:string,width:number,height:number,y:number,total:number) {
    const viewport=createUINode(name,parent,width,height,0,y);
    viewport.addComponent(Mask);
    const scroll=viewport.addComponent(ScrollView);
    scroll.horizontal=false;
    scroll.vertical=total>height;
    scroll.cancelInnerEvents=true;
    const body=createUINode('Rows',viewport,width,Math.max(height,total),0,height/2);
    body.getComponent(UITransform)!.setAnchorPoint(.5,1);
    scroll.content=body;
    return body;
}

// 弹窗只裁切学院夜景底图，标题、按钮和数据仍由独立节点承载。
export function nightPanel(panel:Node){
    const {width,height}=panel.getComponent(UITransform)!;
    const win=createUINode('TerraceClip',panel,width-10,height-10);
    win.addComponent(Mask);
    const art=chapterIcon(win,'terrace',width,0,-height*.12);
    if(art)art.addComponent(UIOpacity).opacity=54;
    wash(win,width,height*.76,0,-height*.12,'footer');
}
