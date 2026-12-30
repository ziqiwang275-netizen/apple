import { _decorator, Component, Label, Node, UITransform } from 'cc';
import { BattleController } from './battle/BattleController';
import { SaveManager } from './core/SaveManager';
import { SpriteLoader } from './core/SpriteLoader';
import { AcademyUI } from './ui/AcademyUI';
import { createLabel, createUINode, drawBox } from './ui/UIHelper';

const { ccclass } = _decorator;

@ccclass('GameApp')
export class GameApp extends Component {
    private _stageRoot!: Node;
    private _toastRoot!: Node;
    private _toastLabel!: Label;
    private _toastTimer = 0;
    private _forestBattle?: Node;

    onLoad(): void {
        // 初始化本地存档并预加载全套暗黑手绘贴图
        SaveManager.inst.load();
        SpriteLoader.preloadAll();

        this._stageRoot = createUINode('StageRoot', this.node, 720, 1280, 0, 0);

        // 全局顶部安全区飘字 Toast（彻底避让所有底部按钮、背包魔匣底栏、三选一与全图返回按钮！）
        this._toastRoot = createUINode('ToastRoot', this.node, 640, 62, 0, 588);
        drawBox(this._toastRoot, '#09070f', 240, '#fde047', 2, 14);
        this._toastLabel = createLabel('', this._toastRoot, 20, '#fef08a', 610, 56, 0, 0, 'center', true);
        this._toastRoot.active = false;

        this.enterAcademy();
    }

    update(dt: number): void {
        if (this._toastTimer > 0) {
            // 战斗提示也可能在打开地图或背包后才消失，及时让出按钮区。
            if (this._forestBattle?.isValid) this.placeBattleToast();
            this._toastTimer -= dt;
            if (this._toastTimer <= 0) {
                this._toastRoot.active = false;
            }
        }
    }

    private placeBattleToast(): void {
        const battle=this._forestBattle;
        if (!battle?.isValid || battle.getChildByName('ModalRoot')?.children.length) {
            this._toastRoot.setPosition(0,588);
            this._toastRoot.setScale(1,1);
            return;
        }
        // 与底部操作区共用安全区基准。长屏不再把战斗提示压到跳跃时的掉落物铭牌上。
        const dock=battle.getChildByPath('HudRoot/HudBottom');
        const k=dock?.scale.x ?? 1;
        // 提示下沿与背包、魔器和交互键顶端之间留出 10 个设计像素。
        const belt=dock?.getChildByName('WeaponsBar');
        const y=belt?belt.position.y+84:-337;
        this._toastRoot.setPosition(dock?.position.x ?? 0,(dock?.position.y ?? 0)+y*k);
        this._toastRoot.setScale(k,k);
    }

    public showToast(msg: string): void {
        this._toastLabel.string = msg;
        this._toastRoot.active = !!msg;
        this._toastTimer = msg ? 2.6 : 0;
        if (!msg) return;
        this.placeBattleToast();
        // 置顶确保不被弹窗遮挡
        this._toastRoot.setSiblingIndex(this.node.children.length - 1);
    }

    public enterAcademy(): void {
        // 快速结算返回时，上一局的战斗提示不应遮住学院资源栏。
        this.showToast('');
        this._forestBattle=undefined;
        this._toastRoot.setPosition(0,588);
        // 离局后销毁战斗页，让 BattleController.onDestroy 注销全局按键监听。
        this._stageRoot.destroyAllChildren();
        const node = createUINode('AcademyPage', this._stageRoot, 720, 1280, 0, 0);
        const ui = node.addComponent(AcademyUI);
        ui.initAcademy(
            (chapterId, isNightmare, isCoop) => this.enterBattle(chapterId, isNightmare, isCoop),
            msg => this.showToast(msg),
        );
    }

    public enterBattle(chapterId: number, isNightmare: boolean, isCoop: boolean): void {
        this.showToast('');
        // 回访时会重建学院，进局就销毁旧页并释放其文字和精灵节点。
        this._stageRoot.destroyAllChildren();
        const node = createUINode('BattlePage', this._stageRoot, 720, 1280, 0, 0);
        this._forestBattle=node;
        const battle = node.addComponent(BattleController);
        battle.initBattle(
            chapterId,
            isNightmare,
            isCoop,
            () => this.enterAcademy(),
            msg => this.showToast(msg),
        );
    }
}
