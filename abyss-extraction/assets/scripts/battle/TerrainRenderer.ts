import { Color, Graphics, Node, Rect, Size, Sprite, SpriteFrame, UITransform, resources, view } from 'cc';
import { createUINode, hexColor } from '../ui/UIHelper';
import { TerrainPiece } from './TerrainLayout';

type Slot = { sprite: Sprite; size: UITransform; piece?: TerrainPiece };

/** 共享布局使用世界坐标；这里只做 Cocos 画布转换、裁剪和精灵复用。 */
export class TerrainRenderer {
    private root: Node;
    private scene?: Sprite;
    private atlas?: SpriteFrame;
    private pieces: TerrainPiece[] = [];
    private pool: Slot[] = [];
    private frames = new Map<TerrainPiece,SpriteFrame>();
    private disposed = false;

    constructor(parent: Node, private readonly forest: boolean) {
        this.root = createUINode('Terrain',parent,720,1280);
        if (forest) {
            const bg = createUINode('MoonlitGallery',this.root,780,1386);
            const scene = this.scene = bg.addComponent(Sprite);
            scene.sizeMode = Sprite.SizeMode.CUSTOM;
            resources.load('sprites/forest_scene/spriteFrame',SpriteFrame,(err,sheet)=>{
                if (!err && !this.disposed && bg.isValid) scene.spriteFrame = sheet;
            });
        }
        const name = forest ? 'forest_terrain' : 'ruin_stone';
        resources.load('sprites/'+name+'/spriteFrame',SpriteFrame,(err,sheet)=>{
            if (!err && !this.disposed) this.atlas = sheet;
        });
    }

    setLayout(pieces: TerrainPiece[]) {
        for (const slot of this.pool) {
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
        this.releaseFrames();
    }

    private assign(index: number, p: TerrainPiece) {
        let slot = this.pool[index];
        if (!slot) {
            const node = createUINode('TerrainPart',this.root);
            const sprite = node.addComponent(Sprite);
            sprite.sizeMode = Sprite.SizeMode.CUSTOM;
            slot = this.pool[index] = { sprite, size:node.getComponent(UITransform)! };
        }
        const sprite = slot.sprite;
        sprite.node.active = true;
        if (slot.piece!==p) {
            let frame=this.frames.get(p);
            if (!frame) {
                frame = new SpriteFrame();
                frame.packable = false;
                frame.reset({ texture:this.atlas!.texture, rect:new Rect(p.u,p.v,p.sw,p.sh),
                    originalSize:new Size(p.sw,p.sh) });
                this.frames.set(p,frame);
            }
            sprite.spriteFrame = frame;
            sprite.color = hexColor(p.tint);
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
        if (this.scene) {
            const bg = this.scene.node;
            // 等比覆盖可见区，并在两侧各留 25、上下各留 52 的视差余量。
            const scale = Math.max(1, (width+50)/780, (height+104)/1386);
            if (Math.abs(bg.scale.x-scale)>1e-5) bg.setScale(scale,scale,1);
            bg.setPosition(-25*Math.sin(camX/460),-36+16*Math.sin(camY/370));
            this.scene.color = bloodMoon ? new Color(230,114,147) : new Color(166,188,203);
        }
        let count=0;
        const ox=Math.round(originX), oy=Math.round(originY);
        for (const p of this.pieces) {
            const x=ox+p.x+p.w/2, y=oy-p.y-p.h/2;
            if(Math.abs(x)>(width+(p.turn?p.h:p.w))/2 || Math.abs(y)>(height+(p.turn?p.w:p.h))/2) continue;
            if(this.atlas) this.assign(count++,p).setPosition(x,y);
            else if(p.kind==='wall'||p.kind==='bridge') {
                g.fillColor=hexColor(this.forest?'#122b3d':'#201c29');
                const h=p.kind==='wall'?p.h:8;
                g.rect(ox+p.x,oy-(p.kind==='wall'?p.y:p.line)-h,p.w,h);
                g.fill();
            }
            if(p.kind==='floor'||p.kind==='bridge') {
                const thin=p.kind==='bridge';
                g.fillColor=hexColor(this.forest?(thin?'#a1e9ea':'#e2efad'):accent,160);
                g.rect(ox+p.x,oy-p.line-(thin?1.4:2),p.w,thin?1.4:2);
                g.fill();
            }
        }
        for(let i=count;i<this.pool.length;i++) this.pool[i].sprite.node.active=false;
    }
}
