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
            this._toastTimer -= dt;
            if (this._toastTimer <= 0) {
                this._toastRoot.active = false;
            }
        }
    }

    public showToast(msg: string): void {
        this._toastLabel.string = msg;
        this._toastRoot.active = !!msg;
        this._toastTimer = msg ? 2.6 : 0;
        if (!msg) return;
        // 置顶确保不被弹窗遮挡
        this._toastRoot.setSiblingIndex(this.node.children.length - 1);
    }

    public enterAcademy(): void {
        // 快速结算返回时，上一局的战斗提示不应遮住学院资源栏。
        this.showToast('');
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
        // 回访时会重建学院，进局就销毁旧页并释放其文字和精灵节点。
        this._stageRoot.destroyAllChildren();
        const node = createUINode('BattlePage', this._stageRoot, 720, 1280, 0, 0);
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
