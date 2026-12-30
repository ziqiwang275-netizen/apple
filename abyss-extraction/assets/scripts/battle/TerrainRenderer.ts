import { Color, EffectAsset, Graphics, Material, Texture2D, Node, Rect, Size, Sprite, SpriteFrame, UITransform, resources, view } from 'cc';
import { createUINode, hexColor } from '../ui/UIHelper';
import { TerrainPiece } from './TerrainLayout';

type Slot = { sprite: Sprite; size: UITransform; piece?: TerrainPiece };

/** 共享布局使用世界坐标；这里只做 Cocos 画布转换、裁剪和精灵复用。 */
export class TerrainRenderer {
    private root: Node;
    private scene?: Sprite;
    private windows?: Node;
    private windowSlots: Slot[] = [];
    private skyLight?: Material;
    private windowLight?: Material;
    private floorLight?: Material;
    private shadeLayer?: Node;
    private shade?: SpriteFrame;
    private shadows: Slot[] = [];
    private atlas?: SpriteFrame;
    private kit?: SpriteFrame;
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
                for (const slot of this.pool) {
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

    setLayout(pieces: TerrainPiece[]) {
        for (const slot of [...this.pool,...this.windowSlots]) {
            slot.piece = undefined;
            slot.sprite.spriteFrame = null;
        }
        this.releaseFrames();
        this.pieces = pieces;
    }

    private releaseFrames() {
        for (const frame of this.frames.values()) frame.destroy();
        this.frames.clear();
    }

    dispose() {
        this.disposed = true;
        this.shade?.texture.destroy();
        this.shade?.destroy();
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

    private assign(index: number, p: TerrainPiece, sheet: SpriteFrame) {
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
        if (slot.piece!==p) {
            let frame=this.frames.get(p);
            if (!frame) {
                frame = new SpriteFrame();
                frame.packable = false;
                frame.reset({ texture:sheet.texture, rect:new Rect(p.u,p.v,p.sw,p.sh),
                    originalSize:new Size(p.sw,p.sh) });
                this.frames.set(p,frame);
            }
            if (!isWindow && this.floorLight) {
                const material = p.kind==='floor' ? this.floorLight : null;
                if (sprite.customMaterial!==material) sprite.customMaterial=material;
            }
            sprite.spriteFrame = frame;
            sprite.color = hexColor(p.tint,p.opacity);
            sprite.node.angle = -90*p.turn;
            sprite.node.setScale(p.flipX?-1:1,p.flipY?-1:1,1);
            slot.size.setContentSize(p.w,p.h);
            slot.piece=p;
        }
        return sprite.node;
    }

    draw(g: Graphics, originX: number, originY: number, camX:number, camY:number, bloodMoon:boolean, accent:string) {
        // 工程按宽适配，长屏上下可见范围会超出 720×1280 设计稿。
        const {width, height} = view.getVisibleSize();
        const zoom=this.root.parent?.scale.x || 1;
        if (this.scene && this.chapter===1) {
            const bg = this.scene.node;
            // 父节点已按战斗视野放大。远景按屏幕等比覆盖，只保留视差需要的余量。
            const scale = Math.max((width/zoom+50)/780, (height/zoom+104)/1386);
            if (Math.abs(bg.scale.x-scale)>1e-5) bg.setScale(scale,scale,1);
            bg.setPosition(-25*Math.sin(camX/460),-36+16*Math.sin(camY/370));
            this.scene.color = bloodMoon ? new Color(230,114,147) : new Color(166,188,203);
        } else if (this.scene) {
            const id=this.chapter, bg=this.scene.node;
            const scale=Math.max(1,(width/zoom+88)/640);
            // 各章主地标在原画中的纵向位置不同，始终在角色头顶上方留出负空间。
            const focal=[0,0,.27,.25,.33,.20,.39,.39,.32,.32,.28,.24,.22][id];
            bg.setScale(scale,scale,1);
            bg.setPosition(-39*Math.sin(camX/590),33+(focal-.5)*640*scale+21*Math.sin(camY/450));
            const value=[0,0,148,131,117,158,143,146,150,114,109,140,142][id];
            this.scene.color=bloodMoon?new Color(181,91,119):new Color(value,value,value+9);
        }
        const halfW=width/(2*zoom)+2, halfH=height/(2*zoom)+2;
        let count=0, shaded=0, windows=0;
        const ox=Math.round(originX), oy=Math.round(originY);
        for (const p of this.pieces) {
            const x=ox+p.x+p.w/2, y=oy-p.y-p.h/2;
            if (this.shade && this.atlas && (p.kind==='side'||p.kind==='ceiling') &&
                Math.abs(x)<halfW+(p.turn?p.h:p.w)/2+32 && Math.abs(y)<halfH+(p.turn?p.w:p.h)/2+32) {
                this.castShade(shaded++,p,ox,oy);
            }
            if(Math.abs(x)>halfW+(p.turn?p.h:p.w)/2 || Math.abs(y)>halfH+(p.turn?p.w:p.h)/2) continue;
            const detail=p.image==='ch01_environment';
            const sheet=detail?this.kit:this.atlas;
            if (detail && !this.atlas) continue;
            if(sheet) this.assign(p.kind==='gallery'?windows++:count++,p,sheet).setPosition(x,y);
            else if(p.kind==='wall'||p.kind==='bridge') {
                g.fillColor=hexColor(this.chapter===1?'#122b3d':'#201c29');
                const h=p.kind==='wall'?p.h:8;
                g.rect(ox+p.x,oy-(p.kind==='wall'?p.y:p.line)-h,p.w,h);
                g.fill();
            }
            if(p.kind==='floor'||p.kind==='bridge') {
                const thin=p.kind==='bridge';
                g.fillColor=hexColor(this.chapter===1?(thin?'#a1e9ea':'#e2efad'):accent,160);
                g.rect(ox+p.x,oy-p.line-(thin?1.4:2),p.w,thin?1.4:2);
                g.fill();
            }
        }
        for(let i=windows;i<this.windowSlots.length;i++) this.windowSlots[i].sprite.node.active=false;
        for(let i=shaded;i<this.shadows.length;i++) this.shadows[i].sprite.node.active=false;
        for(let i=count;i<this.pool.length;i++) this.pool[i].sprite.node.active=false;
    }
}
