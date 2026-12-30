import { GameSfx } from '../core/GameSfx';
import { Color, Component, Graphics, Node, UITransform } from 'cc';
import { LootConfig, WeaponConfig } from '../config/GameConfig';
import { chapterIcon } from './ChapterOneIcons';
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

/**
 * 《深渊秘境：暗黑史诗》全屏【大红融合 / 永久神铸】暗黑手绘史诗演出组件
 * 阶段1 (0~0.34)：旋转六芒星献祭法阵 + 大红圣物原画震颤聚能 + 金色闪电裂纹
 * 阶段2 (0.34~1.0)：圣物碎裂冲击波 + 巨型暗黑双翼展开 + 手绘神话武器爆发登场 + 书法觉醒横幅
 */
export class EpicFusionCinematic extends Component {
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

        const gfxNode = createUINode('FxCanvas', this.node, 720, 1280, 0, 0);
        this._gfx = gfxNode.addComponent(Graphics);

        // 阶段1 大红圣物手绘原画节点
        const inputs=opts.materials?.length ? opts.materials : [opts.redCfg.id];
        this._redNode = createUINode('FusionMaterials',this.node,300,220,0,50);
        const size=inputs.length===1 ? 156 : 108;
        inputs.forEach((id,i)=>{
            const angle=Math.PI/2+i*Math.PI*2/inputs.length;
            const x=inputs.length===3 ? 83*Math.cos(angle) : (i-(inputs.length-1)/2)*116;
            const y=inputs.length===3 ? 78*Math.sin(angle) : 0;
            chapterIcon(this._redNode,id,size,x,y);
        });

        // 阶段2 展示实际产物。熔炼只产出魔核，不改变当前主武。
        this._weaponNode = chapterIcon(this.node,opts.weaponCfg?.id ?? opts.redCfg.id,220,0,60)!;
        this._weaponNode.active = false;

        // 底部觉醒横幅
        this._bannerNode = createUINode('Banner', this.node, 660, 168, 0, -255);
        createLabel(opts.modeTitle, this._bannerNode, 24, '#ff6b81', 620, 36, 0, 50, 'center', true);
        createLabel(`【${opts.weaponCfg?.mythicName ?? opts.redCfg.name}】`, this._bannerNode, 40, '#fde047', 620, 54, 0, 2, 'center', true);
        createLabel(opts.subTitle, this._bannerNode, 21, '#f4f4f5', 620, 44, 0, -48, 'center');
        this._bannerNode.active = false;

        createLabel('点击屏幕可跳过演出', this.node, 18, '#a1a1aa', 360, 28, 0, -595, 'center');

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
        const cy = 50;

        // 深邃暗黑背景 + 猩红脉冲核心
        const { width, height } = this.node.getComponent(UITransform)!;
        g.fillColor = hexColor('#07030a', 248);
        g.rect(-width / 2, -height / 2, width, height);
        g.fill();

        g.fillColor = hexColor(t < 0.34 ? '#9f1239' : '#e11d48', t < 0.34 ? 95 : 135);
        g.circle(0, cy, t < 0.34 ? 260 : 340);
        g.fill();

        if (t < 0.34) {
            const p = t / 0.34;
            const shake = p * 14;
            const ox = (Math.random() - 0.5) * shake;
            const oy = (Math.random() - 0.5) * shake;

            this._redNode.active = true;
            this._weaponNode.active = false;
            this._bannerNode.active = false;
            this._redNode.setPosition(ox, cy + oy, 0);
            const s = 0.88 + p * 0.32;
            this._redNode.setScale(s, s, 1);

            // 旋转六芒星献祭法阵
            const rad = 210 - p * 60;
            g.strokeColor = hexColor('#e8b84b', 235);
            g.lineWidth = 4;
            g.circle(ox, cy + oy, rad);
            g.stroke();

            g.strokeColor = hexColor('#ff3352', 230);
            g.lineWidth = 3;
            const rot = p * 3.5;
            for (let k = 0; k < 6; k++) {
                const a1 = rot + (k * Math.PI) / 3;
                const a2 = rot + ((k + 2) * Math.PI) / 3;
                g.moveTo(ox + Math.cos(a1) * rad * 0.92, cy + oy + Math.sin(a1) * rad * 0.92);
                g.lineTo(ox + Math.cos(a2) * rad * 0.92, cy + oy + Math.sin(a2) * rad * 0.92);
            }
            g.stroke();

            // 裂纹闪电
            g.strokeColor = hexColor('#fde047', 240);
            g.lineWidth = 4;
            for (let c = 0; c < 4; c++) {
                const ca = c * 1.57 + 0.4;
                g.moveTo(ox, cy + oy);
                g.lineTo(ox + Math.cos(ca) * 52 * p, cy + oy + Math.sin(ca) * 52 * p);
                g.lineTo(ox + Math.cos(ca + 0.3) * 105 * p, cy + oy + Math.sin(ca + 0.3) * 105 * p);
            }
            g.stroke();
        } else {
            const p = (t - 0.34) / 0.66;
            const flash = Math.max(0, 1 - p * 4.5);

            this._redNode.active = false;
            this._weaponNode.active = true;
            const wScale = Math.min(1.15, 0.45 + p * 2.2);
            this._weaponNode.setScale(wScale, wScale, 1);
            this._weaponNode.angle = -14 + Math.sin(p * 12) * 3;
            this._weaponNode.setPosition(0, cy + 10, 0);

            this._bannerNode.active = p > 0.16;

            // 双环冲击波
            const a1 = Math.max(0, Math.round((1 - p * 1.35) * 255));
            g.strokeColor = hexColor('#ff4d6d', a1);
            g.lineWidth = Math.max(1, 14 * (1 - p));
            g.circle(0, cy, 70 + p * 560);
            g.stroke();

            const a2 = Math.max(0, Math.round((1 - p * 1.15) * 255));
            g.strokeColor = hexColor('#fde047', a2);
            g.lineWidth = Math.max(1, 7 * (1 - p));
            g.circle(0, cy, 40 + p * 420);
            g.stroke();

            // 巨型暗黑血翼展开
            const span = Math.min(1, p * 3.0);
            g.fillColor = hexColor('#be1234', 110);
            g.strokeColor = hexColor('#ff4d6d', 240);
            g.lineWidth = 4;
            [-1, 1].forEach(side => {
                g.moveTo(0, cy);
                g.lineTo(side * 285 * span, cy + 145 * span);
                g.lineTo(side * 235 * span, cy - 35 * span);
                g.lineTo(side * 145 * span, cy - 105 * span);
                g.lineTo(0, cy - 45 * span);
                g.close();
            });
            g.fill();
            g.stroke();

            // 中央金红圆环底座
            g.fillColor = hexColor('#1b0710', 235);
            g.strokeColor = hexColor('#fde047', 255);
            g.lineWidth = 6;
            g.circle(0, cy + 10, 118);
            g.fill();
            g.stroke();

            // 飞溅碎片
            for (const sh of this._shards) {
                const dist = sh.spd * p;
                const sa = Math.max(0, Math.round((1 - p * 1.1) * 255));
                g.fillColor = new Color(sh.col.r, sh.col.g, sh.col.b, sa);
                g.rect(Math.cos(sh.a) * dist - sh.sz / 2, cy + Math.sin(sh.a) * dist - sh.sz / 2, sh.sz, sh.sz * 0.65);
                g.fill();
            }

            // 卷轴横幅背景
            if (p > 0.16) {
                const slide = Math.min(1, (p - 0.16) * 4.5);
                const bw = 660 * slide;
                g.fillColor = hexColor('#120414', 236);
                g.strokeColor = hexColor('#e8b84b', 255);
                g.lineWidth = 4;
                g.roundRect(-bw / 2, -338, bw, 168, 16);
                g.fill();
                g.stroke();
            }

            if (flash > 0) {
                g.fillColor = new Color(255, 240, 220, Math.round(flash * 210));
                g.rect(-width / 2, -height / 2, width, height);
                g.fill();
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
