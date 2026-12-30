import { Color, Vec4, EffectAsset, Graphics, Material, Texture2D, Node, Rect, Size, Sprite, SpriteFrame, UITransform, resources, view } from 'cc';
import { createUINode, hexColor } from '../ui/UIHelper';
import { TerrainPiece } from './TerrainLayout';

type Slot = { sprite: Sprite; size: UITransform; piece?: TerrainPiece };

/** 共享布局使用世界坐标；这里只做 Cocos 画布转换、裁剪和精灵复用。 */
export class TerrainRenderer {
    private root: Node;
    private scene?: Sprite;
    private windows?: Node;
    private windowSlots: Slot[] = [];
    private wallLight?: Material;
    private wallView=new Vec4();
    private skyLight?: Material;
    private windowLight?: Material;
    private floorLight?: Material;
    private shadeLayer?: Node;
    private shade?: SpriteFrame;
    private depth?: Sprite;
    private worldW=0;
    private worldH=0;
    private shadows: Slot[] = [];
    private atlas?: SpriteFrame;
    private kit?: SpriteFrame;
    private ledge?: SpriteFrame;
    private ledgeTint='#dedee6';
    private pieces: TerrainPiece[] = [];
    private pool: Slot[] = [];
    private frames = new Map<TerrainPiece,SpriteFrame>();
    private disposed = false;

    constructor(parent: Node, private readonly chapter: number) {
        this.root = createUINode('Terrain',parent,720,1280);
        const forest=this.chapter===1;
        if (forest) {
            resources.load('sprites/ch01_environment/spriteFrame',SpriteFrame,(err,sheet)=>{
                if (!err && !this.disposed) this.kit = sheet;
            });
            const bg = createUINode('MoonlitGallery',this.root,780,1386);
            const scene = this.scene = bg.addComponent(Sprite);
            scene.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('sprites/forest_scene/spriteFrame',SpriteFrame,(err,sheet)=>{
                if (!err && !this.disposed && bg.isValid) scene.spriteFrame = sheet;
            });
            this.windows = createUINode('GalleryWindows',this.root);
            resources.load('sprites/ch01_moonlight',EffectAsset,(err,asset)=>{
                if (err || this.disposed || !asset || !bg.isValid) return;
                this.skyLight = new Material();
                // forest_scene 原图完全不透明，整屏远景无需读取并混合底色。
                this.skyLight.initialize({effectAsset:asset,states:{blendState:{targets:[{blend:false}]}}});
                scene.customMaterial = this.skyLight;
                this.windowLight = new Material();
                this.windowLight.initialize({effectAsset:asset});
                this.windowLight.setProperty('galleryLayer',1);
                this.floorLight = new Material();
                this.floorLight.initialize({effectAsset:asset});
                this.floorLight.setProperty('galleryLayer',2);
                this.wallLight=new Material();
                this.wallLight.initialize({effectAsset:asset});
                this.wallLight.setProperty('galleryLayer',3);
                if(this.depth)this.wallLight.setProperty('wallDepth',this.depth.spriteFrame!.texture);
                for (const slot of this.pool) {
                    if (slot.piece?.kind==='wall') slot.sprite.customMaterial=this.wallLight;
                    if (slot.piece?.kind==='floor') slot.sprite.customMaterial=this.floorLight;
                }
                for (const slot of this.windowSlots) slot.sprite.customMaterial = this.windowLight;
            });
        } else {
            // 远景只取本章。独立于碰撞格与房间尺寸，边缘渐隐到天幕。
            const bg=createUINode('Landmark',this.root,640,640);
            const scene=this.scene=bg.addComponent(Sprite);
            scene.sizeMode=Sprite.SizeMode.CUSTOM;
            resources.load('sprites/realm_'+chapter+'/spriteFrame',SpriteFrame,(err,sheet)=>{
                if (!err && !this.disposed && bg.isValid) scene.spriteFrame=sheet;
            });
            // 贝壳、冰棱与白翼在浅色背景上容易和施法部位连成一片。
            if (chapter===4 || chapter===9 || chapter===10) this.ledgeTint='#b7c2cd';
            // 第 2 至 12 章共用一张托架图集，每行 480×96，上下各留 4px 采样间隔。
            resources.load('sprites/realm_ledges/spriteFrame',SpriteFrame,(err,sheet)=>{
                if (err || !sheet || this.disposed) return;
                const frame=new SpriteFrame();
                frame.packable=false;
                frame.reset({texture:sheet.texture,rect:new Rect(16,4+(chapter-2)*104,480,96),
                    originalSize:new Size(480,96)});
                this.ledge=frame;
            });
        }
        this.shadeLayer=createUINode('ContactShadows',this.root);
        this.shade=this.makeShade();
        const name = forest ? 'forest_terrain' : 'masonry_'+chapter;
        resources.load('sprites/'+name+'/spriteFrame',SpriteFrame,(err,sheet)=>{
            if (!err && !this.disposed) this.atlas = sheet;
        });
    }

    // 月廊为全不透明底图，加载完成前仍需房间底色兜底。
    get hasBackdrop() { return !!this.scene?.spriteFrame; }

    setLayout(pieces: TerrainPiece[], grid: Uint8Array[], unit: number) {
        for (const slot of [...this.pool,...this.windowSlots]) {
            slot.piece = undefined;
            slot.sprite.spriteFrame = null;
        }
        this.releaseFrames();
        this.pieces = pieces;
        this.worldW=grid[0].length*unit;
        this.worldH=grid.length*unit;
        this.bakeDepth(grid,unit);
    }

    // 在遮蔽暗室后的副本上计算距通道的距离。每格两个采样点，线性混合，
    // 只在建图和破墙时更新同一张遮光图，不逐帧扫描，也不向玩家透露密室。
    private bakeDepth(grid: Uint8Array[],unit:number) {
        const pad=40, w=grid[0].length*2+2*pad, h=grid.length*2+2*pad;
        const dist=new Uint8Array(w*h).fill(9);
        for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
            const cell=grid[Math.floor((y-pad)/2)]?.[Math.floor((x-pad)/2)];
            const i=y*w+x;
            if(cell!==undefined && cell!==1 && cell!==3) dist[i]=0;
            else dist[i]=Math.min(9,x?dist[i-1]+1:9,y?dist[i-w]+1:9);
        }
        const data=new Uint8Array(w*h*4);
        // 林廊用距离场透出月光；石墙的深处则逐渐收进暗部，压低镜像重复。
        const falloff=this.chapter===1?[0,0,32,77,111,138,159,173,183,191]
            :[0,0,48,94,133,166,192,211,224,232];
        const stoneTint=hexColor(this.pieces.find(p=>p.kind==='wall')?.tint??'#747891');
        for(let y=h-1;y>=0;y--) for(let x=w-1;x>=0;x--) {
            const i=y*w+x;
            dist[i]=Math.min(dist[i],x+1<w?dist[i+1]+1:9,y+1<h?dist[i+w]+1:9);
            // 只在贴着开口的石面留一层环境反光，随距离衰减，墙深处归于同一底色。
            const bounce=this.chapter===1?0:Math.max(0,4-dist[i])*.115;
            data[i*4]=6+stoneTint.r*bounce;
            data[i*4+1]=5+stoneTint.g*bounce;
            data[i*4+2]=17+stoneTint.b*bounce;
            data[i*4+3]=falloff[dist[i]];
        }
        if(!this.depth) {
            const node=createUINode('StoneDepth',this.root,w*unit/2,h*unit/2);
            const texture=new Texture2D();
            texture.reset({width:w,height:h,format:Texture2D.PixelFormat.RGBA8888});
            texture.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE,Texture2D.WrapMode.CLAMP_TO_EDGE);
            const frame=new SpriteFrame();
            frame.packable=false;
            frame.texture=texture;
            this.depth=node.addComponent(Sprite);
            this.depth.sizeMode=Sprite.SizeMode.CUSTOM;
            this.depth.spriteFrame=frame;
            if(this.wallLight)this.wallLight.setProperty('wallDepth',texture);
        }
        (this.depth.spriteFrame!.texture as Texture2D).uploadData(data);
    }

    private releaseFrames() {
        for (const frame of this.frames.values()) frame.destroy();
        this.frames.clear();
    }

    dispose() {
        this.disposed = true;
        this.ledge?.destroy();
        this.shade?.texture.destroy();
        this.shade?.destroy();
        this.depth?.spriteFrame?.texture.destroy();
        this.depth?.spriteFrame?.destroy();
        this.wallLight?.destroy();
        this.skyLight?.destroy();
        this.windowLight?.destroy();
        this.floorLight?.destroy();
        this.releaseFrames();
    }

    // 沿用 Web 的 32×128 半圆端点阴影。每局只生成一次，九宫格只拉伸中段。
    private makeShade() {
        const data = new Uint8Array(32*128*4);
        for (let y=0; y<128; y++) {
            const dy=Math.max(0,32-y-.5,y+.5-96);
            for(let x=0;x<32;x++) {
                const i=(y*32+x)*4;
                data[i]=3; data[i+1]=9; data[i+2]=22;
                data[i+3]=Math.round(130*Math.max(0,1-Math.hypot(x+.5,dy)/32));
            }
        }
        const texture=new Texture2D();
        texture.reset({width:32,height:128,format:Texture2D.PixelFormat.RGBA8888});
        // 竖井阴影两端明暗相反，重复寻址会把内侧的暗线采到透明端。
        texture.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE,Texture2D.WrapMode.CLAMP_TO_EDGE);
        texture.uploadData(data);
        const frame=new SpriteFrame();
        frame.packable=false;
        frame.texture=texture;
        frame.insetTop=frame.insetBottom=32;
        return frame;
    }

    private castShade(index:number,p:TerrainPiece,ox:number,oy:number) {
        let slot=this.shadows[index];
        if(!slot) {
            const node=createUINode('Shade',this.shadeLayer!);
            const sprite=node.addComponent(Sprite);
            sprite.sizeMode=Sprite.SizeMode.CUSTOM;
            sprite.type=Sprite.Type.SLICED;
            sprite.spriteFrame=this.shade!;
            slot=this.shadows[index]={sprite,size:node.getComponent(UITransform)!};
        }
        const node=slot.sprite.node;
        node.active=true;
        const side=p.kind==='side';
        if(slot.piece!==p) {
            slot.size.setContentSize(32,p.w+64);
            node.angle=side?0:-90;
            node.setScale(side?-p.turn:1,1,1);
            slot.piece=p;
        }
        node.setPosition(ox+(side?p.line-p.turn*16:p.x+p.w/2),oy-(side?p.y+p.h/2:p.line+16));
    }

    private assign(index: number, p: TerrainPiece, sheet: SpriteFrame, height:number, ledge?:SpriteFrame) {
        // 拱窗在阴影下，岩面在阴影上。分池复用避免换房后重排地形绘制顺序。
        const isWindow=p.kind==='gallery';
        const pool=isWindow?this.windowSlots:this.pool;
        let slot = pool[index];
        if (!slot) {
            const node = createUINode('TerrainPart',isWindow?this.windows!:this.root);
            const sprite = node.addComponent(Sprite);
            sprite.sizeMode = Sprite.SizeMode.CUSTOM;
            if (isWindow && this.windowLight) sprite.customMaterial=this.windowLight;
            slot = pool[index] = { sprite, size:node.getComponent(UITransform)! };
        }
        const sprite = slot.sprite;
        sprite.node.active = true;
        if (slot.piece!==p || (ledge && sprite.spriteFrame!==ledge)) {
            let frame=ledge ?? this.frames.get(p);
            if (!frame) {
                frame = new SpriteFrame();
                frame.packable = false;
                frame.reset({ texture:sheet.texture, rect:new Rect(p.u,p.v,p.sw,p.sh),
                    originalSize:new Size(p.sw,p.sh) });
                if(p.leftCap)frame.insetLeft=p.leftCap;
                if(p.rightCap)frame.insetRight=p.rightCap;
                this.frames.set(p,frame);
            }
            if (!isWindow && this.floorLight) {
                const material = p.kind==='floor' ? this.floorLight : p.kind==='wall'?this.wallLight!:null;
                if (sprite.customMaterial!==material) sprite.customMaterial=material;
            }
            // 同一片保留左右端头。按画面高度缩回原比例，整座薄台只有一个精灵。
            const sliced=!ledge && !!(p.leftCap||p.rightCap);
            const scale=sliced?p.h/p.sh:1;
            sprite.type=sliced?Sprite.Type.SLICED:Sprite.Type.SIMPLE;
            sprite.spriteFrame = frame;
            sprite.color = hexColor(ledge ? (p.kind==='bridge'?this.ledgeTint:'#b6b5c2') : p.tint,p.opacity);
            sprite.node.angle = -90*p.turn;
            sprite.node.setScale(p.flipX?-scale:scale,p.flipY?-scale:scale,1);
            slot.size.setContentSize(p.w/scale,height/scale);
            slot.piece=p;
        }
        return sprite.node;
    }

    draw(g: Graphics, originX: number, originY: number, camX:number, camY:number, bloodMoon:boolean, accent:string,
        cue?:Graphics, footX=0, footY=0) {
        // 工程按宽适配，长屏上下可见范围会超出 720×1280 设计稿。
        const {width, height} = view.getVisibleSize();
        const zoom=this.root.parent?.scale.x || 1;
        if (this.scene && this.chapter===1) {
            const bg = this.scene.node;
            // 父节点已按战斗视野放大。远景按屏幕等比覆盖，只保留视差需要的余量。
            const scale = Math.max((width/zoom+50)/780, (height/zoom+104)/1386);
            if (Math.abs(bg.scale.x-scale)>1e-5) bg.setScale(scale,scale,1);
            const room=Math.max(0,(780*scale-width/zoom)*.5);
            bg.setPosition(Math.min(room,room*.65-8*Math.sin(camX/460)),28+14*Math.sin(camY/370));
            this.scene.color = bloodMoon ? new Color(230,114,147) : new Color(202,220,231);
        } else if (this.scene) {
            const id=this.chapter, bg=this.scene.node;
            const scale=Math.max(1,(width/zoom+88)/640);
            // 各章主地标在原画中的纵向位置不同，始终在角色头顶上方留出负空间。
            const focal=[0,0,.27,.25,.33,.20,.39,.39,.32,.32,.28,.24,.22][id];
            bg.setScale(scale,scale,1);
            // 地标随镜头单向缓移，穿过相邻房间时不会突然逆行。
            const dx=39*Math.tanh((this.worldW*.5-camX)/1350);
            const dy=21*Math.tanh((camY-this.worldH*.5)/880);
            bg.setPosition(dx,33+(focal-.5)*640*scale+dy);
            const value=[0,0,148,131,117,158,143,146,150,114,109,140,142][id];
            this.scene.color=bloodMoon?new Color(181,91,119):new Color(value,value,value+9);
        }
        const halfW=width/(2*zoom)+2, halfH=height/(2*zoom)+2;
        let count=0, shaded=0, windows=0;
        const ox=Math.round(originX), oy=Math.round(originY);
        if(this.chapter===1 && this.depth) {
            // 复用隐藏暗室后的距离场。以相同的取整原点对齐镜头，消除跨格拼缝。
            this.depth.node.active=false;
            const {width:w,height:h}=this.depth.node.getComponent(UITransform)!;
            this.wallView.set(((w-this.worldW)/2-ox)/w,((h-this.worldH)/2+oy)/h,width/(2*zoom*w),-height/(2*zoom*h));
            this.wallLight?.setProperty('wallView',this.wallView);
        } else if(this.depth) {
            this.depth.node.setPosition(ox+this.worldW/2,oy-this.worldH/2);
            this.depth.node.active=!!this.atlas;
        }
        for (const p of this.pieces) {
            // 完整纹样只给 5–7 格的独立主台和地面托架。短台留白，长廊与靠墙台保留原接缝。
            const free=p.kind==='bridge' && p.leftCap && p.rightCap && p.w>=200 && p.w<=280;
            const ledge=free || (p.kind==='corbel' && p.w>=120) ? this.ledge : undefined;
            const h=ledge && free ? 26 : p.h;
            const x=ox+p.x+p.w/2, y=oy-(ledge?p.line-1:p.y)-h/2;
            if (this.shade && this.atlas && (p.kind==='side'||p.kind==='ceiling') &&
                Math.abs(x)<halfW+(p.turn?h:p.w)/2+32 && Math.abs(y)<halfH+(p.turn?p.w:h)/2+32) {
                this.castShade(shaded++,p,ox,oy);
            }
            if(Math.abs(x)>halfW+(p.turn?h:p.w)/2 || Math.abs(y)>halfH+(p.turn?p.w:h)/2) continue;
            const detail=p.image==='ch01_environment';
            const sheet=detail?this.kit:this.atlas;
            if (detail && !this.atlas) continue;
            if(sheet) this.assign(p.kind==='gallery'?windows++:count++,p,sheet,h,ledge).setPosition(x,y);
            else if(p.kind==='wall'||p.kind==='bridge') {
                g.fillColor=hexColor(this.chapter===1?'#122b3d':'#201c29');
                const h=p.kind==='wall'?p.h:8;
                g.rect(ox+p.x,oy-(p.kind==='wall'?p.y:p.line)-h,p.w,h);
                g.fill();
            }
            if(p.kind==='floor'||p.kind==='bridge') {
                const thin=p.kind==='bridge';
                // 混战时将脚下已有的顶边移到怪物前面。只取布局中的连续段，不跨空洞、不预测落点。
                const nearby=cue && p.line>=footY && p.line<=footY+112 &&
                    p.x<=footX+128 && p.x+p.w>=footX-128;
                const edge=nearby?cue:g;
                const thickness=nearby?2.6:thin?1.4:2;
                edge.fillColor=nearby ? hexColor(thin?'#bde9f5':'#ffe4ae',218) :
                    hexColor(this.chapter===1?(thin?'#a1e9ea':'#e2efad'):accent,160);
                edge.rect(ox+p.x,oy-p.line-thickness,p.w,thickness);
                edge.fill();
            }
        }
        if(this.depth?.node.active && this.depth.node.getSiblingIndex()!==this.root.children.length-1)
            this.depth.node.setSiblingIndex(this.root.children.length-1);
        for(let i=windows;i<this.windowSlots.length;i++) this.windowSlots[i].sprite.node.active=false;
        for(let i=shaded;i<this.shadows.length;i++) this.shadows[i].sprite.node.active=false;
        for(let i=count;i<this.pool.length;i++) this.pool[i].sprite.node.active=false;
    }
}
