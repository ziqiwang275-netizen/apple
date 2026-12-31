import { GameSfx } from '../core/GameSfx';
import {action, chapelWindow, crest, distantSpires, enamel, ink, nightPanel, scrollRows, wash} from '../ui/AcademyArt';
import {
    Color,
    UITransform,
    Component,
    EventKeyboard,
    Graphics,
    Input,
    KeyCode,
    Label,
    Node,
    Sprite,
    input, sys, view, game, Game,
} from 'cc';
import {
    BLOODLINES,
    BLOODLINE_CARDS,
    CHAPTERS,
    ChapterConfig,
    GREED_PERKS,
    RARITY_COLORS,
    WEAPON_SYNERGIES,
    WeaponConfig,
    WeaponSynergyConfig,
    getChapterById,
    getChapterExclusiveBigReds,
    getChapterLootByRarity,
    getChapterVariant,
    getConsumableById,
    getLootById,
    getWeaponById,
} from '../config/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { SpriteLoader } from '../core/SpriteLoader';
import { EpicFusionCinematic } from '../ui/EpicFusionCinematic';
import { createButton, createLabel, createModalBackdrop, createUINode, drawBox, formatGold, hexColor } from '../ui/UIHelper';
import { ChapterControls, battleMotif, enamel as keyEnamel, hudWash } from './ChapterControls';
import { watchChapterFrames } from './ChapterFrameSync';
import { BattleOverlays, ThreeChoiceOption } from './BattleOverlays';
import {
    BiomeCorridor,
    BiomeExtractGate,
    BiomeRoom,
    BiomeRune,
    DC_MAP_H,
    DC_MAP_W,
    DC_TILE,
    DC_WORLD_H,
    DC_WORLD_W,
    generateDeadCellsBiome,
} from './DeadCellsBiomeGenerator';
import { BagItemInstance, GridBag } from './GridBag';
import { buildTerrain, terrainMask } from './TerrainLayout';
import { chapterIcon } from '../ui/ChapterOneIcons';
import { ChapterOneArt, ForestLabels, ForestWarnings } from './ChapterOneArt';
import { TerrainRenderer } from './TerrainRenderer';

const SCROLL_SECONDS = 2.5;
const GRAV = 1280;
// 完美窗按真实接触时间判定。局部减速不影响角色、技能前摇或关卡时钟。
const PERFECT_WINDOW = 0.12;
const BULLET_SCALE = 0.28;
// 连击记忆覆盖一次千刃影舞和输入帧误差。停手 1.6 秒后不再推进反制。
const SHADOW_CHAIN_WINDOW = 2.75;
const SHADOW_PRESSURE_TIME = 1.6;
const SHADOW_RECOVERY = 0.5;
const JUMP_V = -525;

const WEAPON_TAGLINES: Record<string, string> = {
    sword_dragon: '近战重劈\n广角火浪',
    staff_arcane: '远程高频\n奥术飞弹',
    bow_elf: '远程狙击\n穿墙贯穿',
    whip_crimson: '近身横扫\n击退吸血',
    tome_necro: '常驻亡灵\n自主追杀',
    shield_holy: '圣盾环绕\n贴身护体',
    dagger_shadow: '极速飞刃\n25%暴击',
    flask_thunder: '投掷雷池\n持续群伤',
};

interface RuntimeWeapon {
    id: string;
    cfg: WeaponConfig;
    level: number;
    isSuper: boolean;
    isMythicAwakened: boolean;
    isOverloaded: boolean;
    damageMult: number;
    rangeMult: number;
    speedMult: number;
    extraCount: number;
    vampPerHit: number;
    timer: number;
    attackCounter: number;
}

interface RuneWardEntity {
    id: number;
    x: number;
    y: number;
    h: number;
    w?: number;
    horizontal?: boolean;
    hp: number;
    maxHp: number;
    sealed: boolean;
    shattered: boolean;
    hitFlash: number;
    roomA: number;
    roomB: number;
}

interface CrackedWallEntity {
    id: number;
    tx0: number;
    ty0: number;
    tw: number;
    th: number;
    x: number;
    y: number;
    h: number;
    hp: number;
    maxHp: number;
    broken: boolean;
    hitFlash: number;
    hitCd: number;
    secretRoomId: number;
    parentRoomId: number;
}

interface PropEntity {
    id: number;
    x: number;
    y: number;
    roomId: number;
    kind: 'golden_reliquary' | 'cursed_reliquary' | 'abyss_obelisk' | 'blood_seal' | 'trial_monolith' | 'coffin' | 'bookshelf' | 'moon_spring' | 'blood_altar' | 'runestone_pedestal' | 'arcane_shrine';
    opened: boolean;
    prog: number;
    dur: number;
    guaranteedFirstRun?: boolean;
    highRed?: boolean;
    healMax?: number;
    healLeft?: number;
    sprNode?: Node;
}

interface TrapEntity {
    id: number;
    kind: 'dragon_vent' | 'watcher_eye' | 'thorns' | 'frost_beam' | 'void_vortex';
    x: number;
    y: number;
    ceilY: number;
    roomId: number;
    cycle: number;
    phase: number;
    angle: number;
    alertCd: number;
    state: 'idle' | 'arming' | 'sprung';
    timer: number;
}

interface EnemyEntity {
    id: number;
    kind: 'normal' | 'variant' | 'elite' | 'hunter' | 'boss';
    variantId?: string;
    name: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    onGround: boolean;
    flying: boolean;
    hp: number;
    maxHp: number;
    speed: number;
    size: number;
    damage: number;
    wardDamage: number;
    colorHex: string;
    faceDir: number;
    hitFlash: number;
    hitWardCd: number;
    jumpCd: number;
    animPhase: number;
    skillCd: number;
    castTimer: number;
    // 只记录潜行中的连续进攻。出招时另存落点，后续攻击不能移动预警。
    shadowHits?: { time: number; sustained: boolean; x: number; y: number };
    // 只记已释放的招式。被打断的预警不推进近身轮换。
    lastBossMove?: EnemyEntity['castKind'];
    closeWindup?: number;
    counterAim?: { x: number; y: number };
    castKind?: 'shockwave' | 'barrage' | 'summon' | 'lunge' | 'blink' | 'explode' | 'breath' | 'frost_nova' | 'holy_wave';
    lungeTimer: number;
    lungeDir: number;
    slowTimer: number;
    phase: number;
    shield: number;
    maxShield: number;
    stunTimer: number;
    phaseTransTimer: number;
    summonCount: number;
    sprNode: Node;
}

// 混战只调整绘制层级。保留实体数组顺序、实际脚点、朝向与判定中心。
class MeleeView {
    private nearby:EnemyEntity[]=[];
    private subdued=new Set<EnemyEntity>();
    private static depth(e:EnemyEntity) {
        if(e.castTimer>0 || e.lungeTimer>0 || e.phaseTransTimer>0)return e.kind==='boss'?4:5;
        return e.kind==='boss'?3:e.kind==='variant'?2:e.kind==='normal'?0:1;
    }
    private static compare(a:EnemyEntity,b:EnemyEntity) {
        return MeleeView.depth(a)-MeleeView.depth(b) || a.id-b.id;
    }

    arrange(enemies:EnemyEntity[],px:number,py:number) {
        const group=this.nearby;
        const wasCrowded=this.crowded;
        this.subdued.clear();
        group.length=0;
        let close=0,casting=false;
        for(const e of enemies) {
            const dx=Math.abs(e.x-px),dy=Math.abs(e.y-py);
            if(dx<78 && dy<84)close++;
            if(dx>150 || dy>118)continue;
            if(MeleeView.depth(e)>=4)casting=true;
            group.push(e);
        }
        if(close<3 && !(close>0 && casting && group.length>=2)) {
            group.length=0;
            // 拉开距离后恢复出生顺序，避免上一次起手的怪物一直压在其他精灵前面。
            if(wasCrowded)this.order(enemies);
            return close;
        }
        // 同一层按出生序，避免换向或位置交叉时来回闪。只移动顺序错误的节点。
        group.sort(MeleeView.compare);
        this.order(group);
        for(const e of group) {
            if(MeleeView.depth(e)>=3)continue;
            // 外侧没有叠住的怪物保留本色，避免整群在密度阈值处一起闪暗。
            if((Math.abs(e.x-px)<54 && Math.abs(e.y-py)<70) ||
                group.some(other=>other!==e && Math.abs(other.x-e.x)<other.size+e.size+14 &&
                    Math.abs(other.y-e.y)<56))this.subdued.add(e);
        }
        return close;
    }

    private order(group:readonly EnemyEntity[]) {
        for(let i=1;i<group.length;i++) {
            const node=group[i].sprNode,prev=group[i-1].sprNode.getSiblingIndex();
            if(node.getSiblingIndex()<prev)node.setSiblingIndex(prev);
        }
    }

    get crowded() { return this.nearby.length>0; }
    quiet(e:EnemyEntity) {
        return this.subdued.has(e);
    }
}

interface EnemyProjectileEntity {
    x: number;
    y: number;
    vx: number;
    vy: number;
    damage: number;
    radius: number;
    life: number;
    colorHex: string;
    srcName: string;
    slowSec?: number;
}

interface CoopAllyState {
    x: number;
    y: number;
    vy: number;
    onGround: boolean;
    faceDir: number;
    walkPhase: number;
    atkCd: number;
    wardCd: number;
    reviveUsed: boolean;
    sprNode: Node;
}

interface ProjectileEntity {
    x: number;
    y: number;
    vx: number;
    vy: number;
    damage: number;
    radius: number;
    life: number;
    colorHex: string;
    pierce: number;
    isPool?: boolean;
    shadowBlade?: boolean; // 只区分影刃的画法
    tickAcc?: number;
    homing?: boolean;
    ghostWall?: boolean;
    healOnHit?: number;
    pullOnHit?: boolean;
    venomSplit?: boolean;
    astralRift?: boolean;
    pullEnemies?: boolean;
    srcTag?: string;
    hitIds: number[];
}

interface GroundLootEntity {
    id: number;
    x: number;
    y: number;
    lootId: string;
    bobPhase: number;
    red?: boolean;
    noAuto?: boolean;
    sprNode?: Node;
}

interface SlashVfx {
    x: number;
    y: number;
    radius: number;
    dir: number;
    full: boolean;
    colorHex: string;
    life: number;
    maxLife: number;
}

interface FloatingText {
    burst?: {key:string;count:number;label:Label};
    width?: number;
    priority?: number;
    node: Node;
    wx: number;
    wy: number;
    life: number;
}

/**
 * 《深渊秘境：暗黑史诗》死亡细胞风格 2D 非线性程序化地牢 + 平台动作搜打撤引擎 (Cocos Creator 3.8.x)
 */
export class BattleController extends Component {
    private _chapter!: ChapterConfig;
    private _isNightmare = false;
    private _isCoopPreview = false;
    private _onExitBattle: () => void = () => {};
    private _onToast: (msg: string) => void = () => {};

    private _worldGfx!: Graphics;
    private _forestArt?: ChapterOneArt;
    private _stopFrameWatch?: () => void;
    private _labels?: ForestLabels;
    private _warnings?: ForestWarnings;
    private _worldLayer?: Node;
    private _distantSpires?: Node;
    private _weaponBarKey = '';
    private _controls?: ChapterControls;
    private _xpFill?: Node;
    private _objectiveTag?: Label;
    private _runeNodes: Node[] = [];
    private _terrain!: TerrainRenderer;
    private _surfaceGfx!: Graphics;
    private _spriteLayer!: Node;
    private _cueGfx!: Graphics;
    private _fxGfx!: Graphics;
    private _minimapGfx!: Graphics;
    private _hudTop!: Node;
    private _hudBottom!: Node;
    private _health?: Graphics;
    private _extractionBar?: Graphics;
    private _nextMapPaint = 0;
    private _lifePainted = -1;
    private _hudRoot!: Node;
    private _modalRoot!: Node;

    private _starGateNodes: Node[] = [];
    private _extractGates: BiomeExtractGate[] = [];
    private _extractCompassLabel!: Label;
    private _heroNode!: Node;
    private _heroWeaponNode!: Node;
    private _heroWeaponKey = 'sword_dragon';
    private _ally: CoopAllyState | null = null;
    private _curseLabel!: Label;
    private _bossBarBox!: Node;
    private _bossBarLabel!: Label;
    private _bossBarGfx!: Graphics;

    private _timerLabel!: Label;
    private _hpLabel!: Label;
    private _lvLabel!: Label;
    private _areaLabel?: Label;
    private _bagValLabel!: Label;
    private _bagTitle!: Label;
    private _bagFullHint=false;
    private _bagBtnNode!: Node;
    private _statusBanner!: Label;
    private _skipGuide!: Node;
    private _weaponsBar!: Node;
    private _contextBtnLabel!: Label;
    private _consumableLabels: Label[] = [];

    // 2D 平台动作物理状态（Y 轴向下，渲染时转换至 Cocos Y 向上坐标系）
    private _px = 200;
    private _py = 400;
    private _vy = 0;
    private _onGround = false;
    private _jumpsLeft = 2;
    private _coyote = 0;
    private _jumpBuf = 0;
    private _dropTimer = 0;
    private _faceDir = 1;
    private _walkPhase = 0;
    private _swingAnim = 0;
    private _camX = 200;
    private _camY = 400;
    private _hp = 1000;
    private _maxHp = 1000;
    private _baseSpeed = 168;
    private _xp = 0;
    private _xpNeed = 65;
    private _level = 1;
    private _manaDust = 60;
    private _runestones = 0;
    private _bonusGold = 0;
    private _fullBagToastCd = 0;
    private _invulnTimer = 0;
    private _stealthTimer = 0;
    private _smokeTimer = 0;
    private _slowTimer = 0;
    private _escapeScrollTimer = 0;
    private _dashCd = 0;
    private _dashTimer = 0;
    private _shieldReviveUsed = false;
    private _shakeTimer = 0;
    private _hitStopTimer = 0;
    private _curseKillsLeft = 0;
    private _curseBuffTimer = 0;
    private _codexRedRatePct = 0;
    private _biomeEventTimer = 28;
    private _biomeEventActive = 0;
    private _biomeEventKind: '' | 'blizzard' | 'holy_rain' | 'low_grav' | 'blood_eclipse' = '';
    private _holyRainTick = 0;

    private _bag!: GridBag;
    private _weapons: RuntimeWeapon[] = [];
    private _perkStacks: Record<string, number> = {};
    private _greedLuckBonus = 0;
    private _chestSpeedMult = 1.0;
    private _wardMult = 1.0;
    private _wardThorns = 14;
    private _extractSpeedMult = 1.0;
    private _monsterSpeedMult = 1.0;
    private _immuneSlow = false;
    private _bloodlineKey = 'exp';
    private _bloodlineColor = '#60a5fa';
    private _bloodlineAtkSpd = 1.0;
    private _bloodlineDmgMult = 1.0;
    private _bloodlineGoldDustMult = 1.0;
    private _dashCdBase = 1.65;
    private _blArcaneHits = 0;
    private _blPaladinShield = false;
    private _blPaladinCd = 0;
    private _blShadowHaste = 0;
    private _blRadarTimer = 2.0;
    private _blFuryStacks = 0;
    private _blFuryTimer = 0;
    private _blCrimsonKills = 0;
    private _blCards: Record<string, boolean> = {};
    private _activeSynergies: WeaponSynergyConfig[] = [];
    private _announcedSynergies: Record<string, boolean> = {};
    private _synOrbitCd = 0;
    private _lastChoiceKeys: string[] = [];
    private _bulletTime = 0;
    private _perfectDodgeCd = 0;
    private _nextCritTimer = 0;
    private _perkGlassDmg = 1;
    private _perkCritChance = 0;
    private _perkChainLv = 0;
    private _perkTimeThief = 0;
    private _perkVampPact = false;
    private _perkHoarderLv = 0;
    private _wardHeal = false;
    private _bloodlineHudLabel!: Label;
    private _hasRefresh = true;
    private _hasTakeAll = true;
    private _guide = { startX:0, moved:false, jumped:false, dropped:false, fused:false };
    private _bossKilled = false;
    private _adRescueUsed = false;

    // 死亡细胞非线性地牢数据
    private _nextId = 1;
    private _grid: Uint8Array[] = [];
    private _rooms: BiomeRoom[] = [];
    private _interiors=new Map<number,Node>();
    private _corridors: BiomeCorridor[] = [];
    private _runes: BiomeRune[] = [];
    private _bossRoom!: BiomeRoom;
    private _currentRoomName = '';
    private _currentRoomDepth = 0;
    private _gateCharged = false;
    private _wildRunesLit = 0;
    private _bossSealsTotal = 2;
    private _bossSealsBroken = 0;
    private _gateHintCd = 0;
    private _arenaTrial: { roomId: number; propId: number; x: number; y: number; timer: number; duration: number; wave: number } | null = null;
    private _wards: RuneWardEntity[] = [];
    private _crackedWalls: CrackedWallEntity[] = [];
    private _props: PropEntity[] = [];
    private _traps: TrapEntity[] = [];
    private _enemies: EnemyEntity[] = [];
    private _melee=new MeleeView();
    private _projectiles: ProjectileEntity[] = [];
    private _enemyProjs: EnemyProjectileEntity[] = [];
    private _minions: { id: number; slot: number; x: number; y: number; atkCd: number; anim: number; strikeFlash: number; faceDir: number }[] = [];
    private _groundLoots: GroundLootEntity[] = [];
    private _slashes: SlashVfx[] = [];
    private _floats: FloatingText[] = [];

    private _starGateX = 120;
    private _starGateY = 400;
    private _extractProgress = 0;
    private _ambush = {
        active: false,
        gateIdx: -1,
        gateX: 0,
        gateY: 0,
        gateName: '',
        duration: 10,
        wavesSpawned: 0,
        clearedGateIdxs: [] as number[],
    };
    private _remainSec = 240;
    private _spawnTimer = 4.2;
    private _lastWaveStage = 1;
    private _hunterSpawned = false;
    private _bossSpawned = false;
    private _bloodMoonTriggered = false;
    private _orbitAngle = 0;
    private _timeAcc = 0;

    private _paused = false;
    private _ended = false;
    private _moveLeft = false;
    private _moveRight = false;
    private _keysPressed: Record<number, boolean> = {};
    private _consumableCds: number[] = [0, 0, 0];

    public initBattle(
        chapterId: number,
        isNightmare: boolean,
        isCoopPreview: boolean,
        onExit: () => void,
        onToast: (msg: string) => void,
    ): void {
        this.node.on(Node.EventType.TOUCH_START,GameSfx.unlock,this,true);
        this._chapter = getChapterById(chapterId);
        this._isNightmare = isNightmare;
        this._isCoopPreview = isCoopPreview;
        this._onExitBattle = onExit;
        this._onToast = onToast;

        if (SaveManager.inst.data.onboardingStep === 0) SaveManager.inst.advanceOnboarding(1);
        this._remainSec = this._chapter.durationSec;
        const msBonuses = SaveManager.inst.getCodexBonuses();
        this._codexRedRatePct = msBonuses.redRatePct;
        this._extractSpeedMult = (isCoopPreview ? 1.3 : 1.0) * (1 + msBonuses.extractSpdPct);

        const save = SaveManager.inst.data;
        const bl = BLOODLINES.find(b => b.id === save.selectedBloodlineId);
        this._bloodlineKey = bl ? bl.bonusKey : 'exp';
        this._bloodlineColor = bl ? bl.colorHex : '#60a5fa';
        this._blPaladinShield = this._bloodlineKey === 'extract_shield';
        this._gateCharged = !!save.isFirstRun;
        const totalGf = Object.values(save.weaponGodForge || {}).reduce((s, v) => s + (v || 0), 0);
        const mainLv = save.weaponLevels[save.mainWeaponId] || 1;
        const blHpMult = bl && bl.bonusKey === 'extract_shield' ? 1.15 : 1.0;
        this._maxHp = Math.round((820 + (this._chapter.id - 1) * 125 + (mainLv - 1) * 12 + save.codexUnlocked.length * 32 + totalGf * 28) * (1 + msBonuses.hpPct) * blHpMult);
        this._hp = this._maxHp;
        this._wardMult = 1 + (this._chapter.id - 1) * 0.28;
        this._wardThorns = Math.round(14 * (1 + (this._chapter.id - 1) * 0.35));

        if (bl && bl.bonusKey === 'exp') {
            this._bloodlineAtkSpd = 1.08;
        }
        if (bl && bl.bonusKey === 'chest_speed') {
            this._chestSpeedMult += 0.30;
            this._baseSpeed = 181;
            this._dashCdBase = 1.40;
        }
        if (bl && bl.bonusKey === 'extract_shield') {
            this._wardMult *= 1.45;
        }
        if (bl && bl.bonusKey === 'greed_fortune') {
            this._codexRedRatePct += 0.12;
            this._bloodlineGoldDustMult = 1.25;
        }
        if (bl && bl.bonusKey === 'elite_heal') {
            this._bloodlineDmgMult = 1.12;
        }
        if (bl && bl.bonusKey === 'astral_extract') {
            this._extractSpeedMult *= 1.22;
            this._immuneSlow = true;
            this._runestones = 1;
        }

        const bagSz = SaveManager.inst.getBagSize();
        const safeSz = SaveManager.inst.getSafeBoxSize();
        this._bag = new GridBag(bagSz.cols, bagSz.rows, safeSz.cols, safeSz.rows);

        this.buildLayers();
        this.buildBiomeDungeon();
        this.rebuildTerrain();
        this.bindInputs();
        this._hudRoot.active=false;
        this.openInitialWeaponChoice();
    }

    private tileAt(tx: number, ty: number): number {
        if (tx < 0 || ty < 0 || tx >= DC_MAP_W || ty >= DC_MAP_H) return 1;
        return this._grid[ty][tx];
    }
    private isSolid(tx: number, ty: number): boolean {
        const t = this.tileAt(tx, ty);
        return t === 1 || t === 3;
    }
    private readonly blocksCue=(x:number,y:number)=>this.isSolid(Math.floor(x/DC_TILE),Math.floor(y/DC_TILE));

    private isPlat(tx: number, ty: number): boolean {
        return this.tileAt(tx, ty) === 2;
    }
    private roomAtPos(x: number, y: number): BiomeRoom {
        const tx = x / DC_TILE;
        const ty = y / DC_TILE;
        for (const rm of this._rooms) {
            if (tx >= rm.tx && tx <= rm.tx + rm.tw && ty >= rm.ty && ty <= rm.ty + rm.th) return rm;
        }
        let best = this._rooms[0];
        let bd = 1e9;
        for (const rm of this._rooms) {
            const d = Math.hypot(rm.cx - x, rm.cy - y);
            if (d < bd) { bd = d; best = rm; }
        }
        return best;
    }

    private buildLayers(): void {
        // 统一缩放地形、实体、战斗特效和飘字，保持实际坐标、判定与 HUD 独立。
        // 通用角色动作、界面和指引沿用首章实现。地形、首章领主及新手保底仍按章节选择。
        const stage=createUINode(this._chapter.id===1?'ForestView':'DungeonView',this.node,720,1280);
        this._worldLayer=stage;
        stage.setScale(1.38,1.38,1);
        this._forestArt=new ChapterOneArt(this._chapter.id);
        this._stopFrameWatch=watchChapterFrames();
        this._labels=new ForestLabels();
        if(this._chapter.id!==1){
            const sky=createUINode('RuinSky',stage,720,1280);
            const color=sky.addComponent(Graphics);
            color.fillColor=hexColor(this._chapter.wallHex);
            color.rect(-1100,-1550,2200,3100);color.fill();
            this._distantSpires=distantSpires(stage);
        }
        const worldNode = createUINode('SanctumWorld', stage, 720, 1280, 0, 0);
        this._worldGfx = worldNode.addComponent(Graphics);
        this._terrain = new TerrainRenderer(stage,this._chapter.id);
        this._surfaceGfx = createUINode('Surface',stage,720,1280).addComponent(Graphics);

        this._spriteLayer = createUINode('SpriteEntityLayer', stage, 720, 1280, 0, 0);
        // 沿用同一画布。混战时把已有的前摇和台沿放在怪物之上、主角之下。
        this._cueGfx=createUINode('MeleeCues',this._spriteLayer,720,1280).addComponent(Graphics);

        const fxNode = createUINode('BattleFxLayer', stage, 720, 1280, 0, 0);
        this._fxGfx = fxNode.addComponent(Graphics);

        this._heroNode = SpriteLoader.createSpriteNode('hero', this._spriteLayer, 86, 108, 0, 0);
        this._heroWeaponKey = SaveManager.inst.data.mainWeaponId;
        this._heroWeaponNode = SpriteLoader.createSpriteNode(this._heroWeaponKey, this._heroNode, 56, 78, 22, 10);

        if (this._isCoopPreview) {
            const allyNode = SpriteLoader.createSpriteNode('hero', this._spriteLayer, 78, 98, -9999, -9999, new Color(185, 235, 255, 240));
            this._ally = { x: 160, y: 400, vy: 0, onGround: false, faceDir: 1, walkPhase: 0, atkCd: 0.4, wardCd: 4, reviveUsed: false, sprNode: allyNode };
        }

        if (this._worldLayer) {
            const tag=createUINode('Objective',this._worldLayer,106,24);
            drawBox(tag,'#1a101e',235,'#be8857',1.3,8);
            this._objectiveTag=createLabel('',tag,16,'#ffdc9c',102,24,0,0,'center',true);
            tag.active=false;
        }
        this._hudRoot = createUINode('HudRoot', this.node, 720, 1280, 0, 0);
        this._modalRoot = createUINode('ModalRoot', this.node, 720, 1280, 0, 0);

        const forest=!!this._forestArt;
        this._hudTop=createUINode('HudTop',this._hudRoot,720,1280);
        this._hudBottom=createUINode('HudBottom',this._hudRoot,720,1280);
        if (forest) {
            this.fitHud();
            view.on('design-resolution-changed',this.fitHud,this);
        }
        const topPanel = createUINode('TopPanel', this._hudTop, 700, 134, 0, 568);
        if(!forest)drawBox(topPanel, '#110d1a', 238, '#d4af37', 2, 16);
        if (forest) {
            battleMotif(topPanel,'hunter',88,-302,20);
            const medal=createUINode('Rank',topPanel,76,26,-302,-16);
            drawBox(medal,'#180e20',248,'#bb905d',2,10);
            battleMotif(topPanel,'clock',43,39,19);
            this._areaLabel=ink(topPanel,'',-111,-61,29,465,'#ffe1a4','serif','left');
            this._health=createUINode('Life',topPanel,242,36,-131,31).addComponent(Graphics);
            const xp=createUINode('Experience',topPanel,238,11,-131,1);
            drawBox(xp,'#0d0b18',253,'#96744c',1.5,4);
            this._xpFill=createUINode('Fill',xp,236,6,-118,0);
            const bar=this._xpFill.addComponent(Graphics);
            bar.fillColor=hexColor('#26bec6');bar.rect(0,-3,236,6);bar.fill();
            bar.fillColor=hexColor('#a8fff1');bar.rect(0,1,236,2);bar.fill();
        }

        this._timerLabel = createLabel('🌑W1·潜行 04:00', topPanel, forest?28:22, forest?'#ffde9d':'#f43f5e', forest?184:220, forest?44:32, forest?160:-225, forest?19:44, 'left', true);
        this._lvLabel = createLabel('Lv.1 · 归途星门圣所', topPanel, forest?22:20, forest?'#ffebcc':'#fde047', forest?72:250, forest?30:32, forest?-302:0, forest?-16:44, 'center', true);
        this._hpLabel = createLabel('❤️ 1000/1000', topPanel, forest?24:21, '#fb7185', 200, forest?36:32, forest?-131:232, forest?31:44, 'right', true);
        this._weaponsBar = createUINode('WeaponsBar', forest?this._hudBottom:topPanel, forest?306:660, forest?86:44, forest?-20:0, forest?-354:-24);

        const bannerBg = createUINode('BannerBg', this._hudTop, forest?470:420, forest?52:38, forest?-110:0, forest?458:476);
        if(!forest)drawBox(bannerBg, '#160d24', 220, '#8b5cf6', 1.5, 19);
        if (forest) {
            this._extractionBar=createUINode('GuardProgress',bannerBg,510,6,0,-23).addComponent(Graphics);
            this._extractionBar.node.setScale(.88,1,1);
        }
        this._statusBanner=forest?ink(bannerBg,'',0,0,24,456,'#ffedcf','sans','left')
            :createLabel('',bannerBg,18,'#e9d5ff',400,32,0,0,'center',true);

        this._skipGuide = createButton('跳过', bannerBg, forest?92:76, forest?54:34, forest?190:162, 0, () => {
            const save = SaveManager.inst.data;
            save.onboardingDismissed = true;
            save.reviewGuide = false;
            SaveManager.inst.save();
            this.refreshHud();
        }, '#27272a', '#71717a', forest?'#e4d9eb':'#cbd5e1', forest?21:16);
        if(forest)drawBox(this._skipGuide,'#322039',226,'#b38a64',1.5,14);
        this._skipGuide.active = false;

        const pause=createButton(forest?'Ⅱ':'⏸ 暂停', this._hudTop, forest?86:106, forest?86:40, forest?303:-290, forest?589:476,
            ()=>this.openPauseModal(),'#1e1b2e',forest?'#bb9366':'#64748b','#e2e8f0',forest?30:18);
        if(forest) {
            pause.getComponent(Graphics)!.enabled=false;
            battleMotif(pause,'pause',70,0,0,pause.children[0]);
        }

        this._bagBtnNode = createUINode('BagFloatBtn', forest?this._hudBottom:this._hudTop, forest?168:148, 86, forest?-262:275, forest?-354:420);
        if (forest) {
            keyEnamel(this._hudBottom,this._bagBtnNode,'BagFloatBtn',168,86);
            battleMotif(this._bagBtnNode,'chest',56,-47,8);
        } else drawBox(this._bagBtnNode,'#231636',242,'#fbbf24',2.5,14);
        this._bagTitle=createLabel(forest?'背包':'🎒 背包(B)', this._bagBtnNode, forest?23:18, '#ffebbc', forest?94:136, 32, forest?25:0, forest?15:20, 'center', true);
        this._bagValLabel=createLabel('',this._bagBtnNode,forest?22:20,forest?'#ffdc86':'#fde047',136,32,0,forest?-17:-14,'center',true);
        this._bagBtnNode.on(Node.EventType.TOUCH_END, (ev: any) => {
            if (ev) ev.propagationStopped = true;
            this.openBagModal();
        });

        // 死亡细胞式可点击地牢小地图
        const mmBox = createUINode('MiniMapBox', this._hudTop, 186, 126, forest?252:256, forest?466:302);
        drawBox(mmBox, '#171329', 219, '#b08a63', 2, 15);
        const mmDraw = createUINode('MiniMapGfx', mmBox, 170, 96, 0, 10);
        this._minimapGfx = mmDraw.addComponent(Graphics);
        createLabel(forest?'秘境地图':'🗺️ 秘境地图 (M)', mmBox, forest?20:13, '#f7d277', 170, forest?28:20, 0, forest?-47:-50, 'center', true);
        mmBox.on(Node.EventType.TOUCH_END, (ev: any) => {
            if (ev) ev.propagationStopped = true;
            this.openDungeonMapModal();
        });

        const compBox = createUINode('ExtractCompass', this._hudTop, forest?470:356, forest?54:38, forest?-110:-168, forest?401:426);
        if(!forest)drawBox(compBox, '#082a20', 238, '#34d399', 2, 10);
        this._extractCompassLabel=forest?ink(compBox,'',0,0,23,464,'#a7f3d0','sans','left')
            :createLabel('',compBox,15,'#a7f3d0',340,30,0,0,'left',true);
        compBox.on(Node.EventType.TOUCH_END, (ev: any) => {
            if (ev) ev.propagationStopped = true;
            this.openDungeonMapModal();
        });

        const blBadgeBox = createUINode('BloodlineBadge', forest?this._hudBottom:this._hudTop, forest?206:356, forest?110:32, forest?-6:-168, forest?-468:386);
        if(!forest)drawBox(blBadgeBox, '#140c24', 236, this._bloodlineColor, 1.5, 9);
        this._bloodlineHudLabel = createLabel('血脉天赋', blBadgeBox, forest?22:14, this._bloodlineColor, forest?200:340, forest?100:26, 0, 0, forest?'center':'left', true);

        const curseBox = createUINode('CurseBadge', this._hudTop, forest?648:310, 36, forest?0:-190, 348);
        drawBox(curseBox, '#3b0917', 225, '#ff4d6d', 1.5, 10);
        this._curseLabel = createLabel('', curseBox, forest?20:15, '#fecdd3', forest?630:294, 30, 0, 0, forest?'center':'left', true);
        curseBox.active = false;

        this._bossBarBox = createUINode('BossBarBox', this._hudTop, forest?656:440, 56, forest?0:-70, forest?342:294);
        drawBox(this._bossBarBox, '#1a0814', 225, forest?undefined:'#fb923c', 2, 12);
        this._bossBarLabel=forest?ink(this._bossBarBox,'',0,12,24,640,'#ffdfa4')
            :createLabel('',this._bossBarBox,16,'#fde047',420,24,0,14,'center',true);
        const bossBarDraw = createUINode('BossBarGfx', this._bossBarBox, 412, 16, 0, -12);
        if(forest)bossBarDraw.setScale(1.52,.8,1);
        this._bossBarGfx = bossBarDraw.addComponent(Graphics);
        this._bossBarBox.active = false;
        if(forest) this._warnings=new ForestWarnings(this._hudTop);

        if (forest) {
            this._controls = new ChapterControls(this._hudBottom,SaveManager.inst.data.equippedConsumables,{
                moveLeft:on=>{this._moveLeft=on;}, moveRight:on=>{this._moveRight=on;},
                jump:()=>this.tryJump(), dash:()=>this.tryDash(), drop:()=>this.tryDropThrough(),
                context:()=>this.tryContextInteract(), drink:i=>this.useConsumable(i),
            });
            this._consumableLabels=this._controls.consumables;
            this._contextBtnLabel=this._controls.context;
            return;
        }

        // 底部左侧：左右奔跑 + 下穿平台 (S)
        const leftBtn = createUINode('BtnLeft', this._hudBottom, 104, 86, -278, -482);
        drawBox(leftBtn, '#1e182e', 235, forest?'#d3a76e':'#a78bfa', 2.5, forest?34:16);
        createLabel('◀', leftBtn, 36, '#fde047', 90, 60, 0, 0, 'center', true);
        leftBtn.on(Node.EventType.TOUCH_START, () => { this._moveLeft = true; });
        leftBtn.on(Node.EventType.TOUCH_END, () => { this._moveLeft = false; });
        leftBtn.on(Node.EventType.TOUCH_CANCEL, () => { this._moveLeft = false; });

        const rightBtn = createUINode('BtnRight', this._hudBottom, 104, 86, -158, -482);
        drawBox(rightBtn, '#1e182e', 235, forest?'#d3a76e':'#a78bfa', 2.5, forest?34:16);
        createLabel('▶', rightBtn, 36, '#fde047', 90, 60, 0, 0, 'center', true);
        rightBtn.on(Node.EventType.TOUCH_START, () => { this._moveRight = true; });
        rightBtn.on(Node.EventType.TOUCH_END, () => { this._moveRight = false; });
        rightBtn.on(Node.EventType.TOUCH_CANCEL, () => { this._moveRight = false; });

        createButton(forest?'▼   下穿':'▼ 下穿平台 (S)', this._hudBottom, 224, forest?80:54, -218, forest?-574:-568, () => this.tryDropThrough(), forest?'#241931':'#311552', forest?'#cea069':'#c084fc', '#f3e8ff', 19);

        // 底部右侧：3 个快捷魔药 + 翻滚 + 二段跳 + 交互
        const eqCons = SaveManager.inst.data.equippedConsumables;
        this._consumableLabels = [];
        for (let i = 0; i < 3; i++) {
            const cid = eqCons[i];
            const cfg = getConsumableById(cid);
            const btn = createUINode('ConsBtn_' + i, this._hudBottom, 76, 76, 108 + i * 88, -422);
            drawBox(btn, '#181426', 235, '#94a3b8', 2, 38);
            if(forest) chapterIcon(btn,cid,46,0,9);
            const lb = createLabel(`${cfg.icon}\nx${SaveManager.inst.data.consumables[cid] || 0}`, btn, forest?19:16, '#fef08a', 68, forest?26:62, 0, forest?-21:0, 'center', true);
            this._consumableLabels.push(lb);
            const idx = i;
            btn.on(Node.EventType.TOUCH_END, (ev: any) => {
                if (ev) ev.propagationStopped = true;
                this.useConsumable(idx);
            });
        }

        createButton(forest?'翻滚':'⚡\n翻滚\nSpace', this._hudBottom, 102, 102, 62, -545, () => this.tryDash(), forest?'#302039':'#122c4a', forest?'#d3a76e':'#38bdf8', forest?'#fff0cb':'#e0f2fe', forest?25:17);
        createButton(forest?'跳跃':'🦘\n二段跳\n(W键)', this._hudBottom, 114, 114, 178, -545, () => this.tryJump(), forest?'#362743':'#0b3d2e', forest?'#e3b675':'#4ade80', forest?'#ffecbe':'#ecfdf5', forest?26:18);

        const ctxBtn = createUINode('CtxActionBtn', this._hudBottom, 112, 112, 294, -545);
        drawBox(ctxBtn, forest?'#442039':'#4c1d95', 245, forest?'#ecc586':'#d8b4fe', 3, 56);
        this._contextBtnLabel = createLabel('🔮\n交互\n(E键)', ctxBtn, forest?21:18, '#f3e8ff', 100, 96, 0, 0, 'center', true);
        ctxBtn.on(Node.EventType.TOUCH_END, (ev: any) => {
            if (ev) ev.propagationStopped = true;
            this.tryContextInteract();
        });
    }

    private fitHud() {
        const {width,height}=view.getVisibleSize();
        const safe=sys.getSafeAreaRect(false);
        const k=Math.min(1,safe.width/720,safe.height/1280);
        const cx=safe.x+(safe.width-width)/2;
        // 仅移动界面，保持世界摄像机、实体比例和触控事件不变。
        this._hudTop.setScale(k,k);
        this._hudBottom.setScale(k,k);
        this._hudTop.setPosition(cx,safe.y+safe.height-height/2-640*k);
        this._hudBottom.setPosition(cx,safe.y-height/2+640*k);
        // 按钮留在安全区，底色延伸至屏幕边缘。
        if (k>0) {
            const span=(width+2*Math.abs(cx))/k;
            hudWash(this._hudTop,true,span,Math.max(0,height-safe.y-safe.height)/k);
            hudWash(this._hudBottom,false,span,Math.max(0,safe.y)/k);
        }
    }

    private buildBiomeDungeon(): void {
        const gen = generateDeadCellsBiome(this._chapter.bossName, this._chapter.id === 1 && !SaveManager.inst.data.tutorialHeartClaimed, this._chapter.id);
        this._grid = gen.grid;
        this._rooms = gen.rooms;
        // 仅填写展示名。保留房间 ID、生成顺序及特殊房间的原名。
        const roles:Record<string,string>={hall:'主殿',corridor:'长廊',shaft:'竖井',treasure:'藏阁'};
        const zones=this._chapter.floorNames;
        for(const room of this._rooms){
            if(!roles[room.role])continue;
            const zone=zones[Math.min(zones.length-1,Math.floor(room.gx/2))].replace(/^第[0-9]+域·/,'');
            room.name=zone.slice(0,2)+'·'+roles[room.role];
        }
        this._corridors = gen.corridors;
        this._runes = gen.runes;
        if (this._forestArt) this._runeNodes=this._runes.map(()=>{
            const node=createUINode('RuneStone',this._spriteLayer);
            node.addComponent(Sprite).sizeMode=Sprite.SizeMode.CUSTOM;
            node.setSiblingIndex(0);
            return node;
        });
        this._extractGates = gen.extractGates;
        this._starGateNodes = this._extractGates.map(() => {
            const n = SpriteLoader.createSpriteNode('prop_star_gate', this._spriteLayer, 108, 118, -9999, -9999);
            n.setSiblingIndex(0);
            return n;
        });
        this._bossRoom = gen.bossRoom;
        this._starGateX = gen.starGateX;
        this._starGateY = gen.starGateY;
        this._px = gen.spawnX;
        this._guide.startX = this._px;
        this._py = gen.spawnY;
        this._camX = this._px;
        this._camY = this._py - 60;
        this._currentRoomName = this._rooms[0]?.name || this._chapter.name;
        if (this._ally) {
            this._ally.x = this._px - 44;
            this._ally.y = this._py;
        }

        for (const ws of gen.wards) {
            const maxHp = Math.round((ws.sealed ? 540 : 250) * this._wardMult);
            this._wards.push({
                id: this._nextId++,
                x: ws.x,
                y: ws.y,
                h: ws.h,
                w: ws.w,
                horizontal: ws.horizontal,
                hp: ws.sealed ? maxHp : Math.round(maxHp * 0.65),
                maxHp,
                sealed: ws.sealed,
                shattered: false,
                hitFlash: 0,
                roomA: ws.roomA,
                roomB: ws.roomB,
            });
        }
        for (const cw of gen.crackedWalls) {
            this._crackedWalls.push({
                id: this._nextId++,
                tx0: cw.tx0,
                ty0: cw.ty0,
                tw: cw.tw,
                th: cw.th,
                x: cw.x,
                y: cw.y,
                h: cw.h,
                hp: cw.hp,
                maxHp: cw.hp,
                broken: false,
                hitFlash: 0,
                hitCd: 0,
                secretRoomId: cw.secretRoomId,
                parentRoomId: cw.parentRoomId,
            });
        }
        for (const ps of gen.props) {
            this.addProp({
                id: this._nextId++,
                x: ps.x,
                y: ps.y,
                roomId: ps.roomId,
                kind: ps.kind,
                opened: false,
                prog: 0,
                dur: ps.dur,
                guaranteedFirstRun: ps.guaranteedFirstRun,
                highRed: ps.highRed,
            });
        }
        this._bossSealsTotal = this._props.filter(p => p.kind === 'blood_seal').length;
        this._bossSealsBroken = 0;
        for (const ts of gen.traps) {
            this._traps.push({
                id: this._nextId++,
                kind: ts.kind,
                x: ts.x,
                y: ts.y,
                ceilY: ts.ceilY || ts.y - 160,
                roomId: ts.roomId,
                cycle: ts.cycle || 4.2,
                phase: ts.phase || 0,
                angle: ts.angle || 0,
                alertCd: 0,
                state: 'idle',
                timer: 0,
            });
        }
        for (const es of gen.enemies) {
            const kind: EnemyEntity['kind'] = es.kind === 'normal' && Math.random() < 0.40 ? 'variant' : es.kind;
            this.spawnEnemyAt(kind, es.x, es.y);
        }
    }

    private addProp(p: PropEntity): void {
        let sprKey: string | null = null;
        let w = 64;
        let h = 64;
        if (p.kind === 'moon_spring') { sprKey = 'prop_moon_spring'; w = 78; h = 68; }
        else if (p.kind === 'bookshelf') { sprKey = 'prop_bookshelf'; w = 64; h = 76; }
        else if (p.kind === 'blood_altar') { sprKey = 'prop_blood_altar'; w = 80; h = 80; }
        else if (p.kind === 'golden_reliquary' || p.kind === 'cursed_reliquary' || p.kind === 'coffin') { sprKey = 'prop_chest'; w = 68; h = 58; }

        if (this._forestArt && (p.kind==='blood_seal'||p.kind==='trial_monolith'||
            p.kind==='runestone_pedestal'||p.kind==='arcane_shrine'||p.kind==='bookshelf'||
            p.kind==='blood_altar'||p.kind==='coffin')) {
            p.sprNode=createUINode(p.kind,this._spriteLayer);
            p.sprNode.addComponent(Sprite).sizeMode=Sprite.SizeMode.CUSTOM;
            p.sprNode.setSiblingIndex(0);
        } else if (sprKey) {
            p.sprNode = SpriteLoader.createSpriteNode(sprKey, this._spriteLayer, w, h, -9999, -9999);
            p.sprNode.setSiblingIndex(0);
        }
        this._props.push(p);
    }

    private bindInputs(): void {
        this._modalRoot.on(Node.EventType.CHILD_ADDED,this.interruptTouches,this);
        game.on(Game.EVENT_HIDE,this.interruptInput,this);
        if(typeof window!=='undefined')window.addEventListener('blur',this.interruptInput);
        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
    }

    private interruptTouches():void {
        for(const button of this._hudBottom.children)button.emit('interrupt-press');
        this._moveLeft=this._moveRight=false;
    }

    private interruptInput=()=>{
        this.interruptTouches();
        this._keysPressed={};
        this._jumpBuf=0;
    };

    protected onDestroy(): void {
        game.off(Game.EVENT_HIDE,this.interruptInput,this);
        if(typeof window!=='undefined')window.removeEventListener('blur',this.interruptInput);
        view.off('design-resolution-changed',this.fitHud,this);
        this._stopFrameWatch?.();
        this._forestArt?.dispose();
        this._terrain?.dispose();
        input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
    }

    private onKeyDown(ev: EventKeyboard): void {
        const repeat = !!this._keysPressed[ev.keyCode];
        this._keysPressed[ev.keyCode] = true;
        if (this._modalRoot && this._modalRoot.children.length > 0) {
            if (!repeat && ev.keyCode === KeyCode.KEY_R) {
                const top=this._modalRoot.children[this._modalRoot.children.length-1];
                if(top.name==='BagModal')top.emit('rotate-selected');
                return;
            }
            if (!repeat && (ev.keyCode === KeyCode.ESCAPE || ev.keyCode === KeyCode.KEY_M || ev.keyCode === KeyCode.KEY_B)) {
                const top = this._modalRoot.children[this._modalRoot.children.length - 1];
                if (ev.keyCode === KeyCode.ESCAPE && top && (top.name === 'FusionConfirmation' || top.name === 'WeaponInfo')) {
                    top.active = false;
                    top.destroy();
                    return;
                }
                if (top && (top.name === 'DungeonMapModal' || top.name === 'BagModal' || top.name === 'PauseModal')) {
                    if (ev.keyCode === KeyCode.ESCAPE || (ev.keyCode === KeyCode.KEY_M && top.name === 'DungeonMapModal') || (ev.keyCode === KeyCode.KEY_B && top.name === 'BagModal')) {
                        top.destroy();
                        this._paused = false;
                        this._invulnTimer = Math.max(this._invulnTimer, 0.75);
                    }
                }
            }
            return;
        }
        if (!repeat && (ev.keyCode === KeyCode.KEY_W || ev.keyCode === KeyCode.ARROW_UP || ev.keyCode === KeyCode.KEY_K)) this.tryJump();
        if (!repeat && (ev.keyCode === KeyCode.KEY_S || ev.keyCode === KeyCode.ARROW_DOWN)) this.tryDropThrough();
        if (!repeat && ev.keyCode === KeyCode.KEY_E) this.tryContextInteract(true);
        if (!repeat && (ev.keyCode === KeyCode.SPACE || ev.keyCode === KeyCode.SHIFT_LEFT)) this.tryDash();
        if (!repeat && ev.keyCode === KeyCode.KEY_M) this.openDungeonMapModal();
        if (!repeat && ev.keyCode === KeyCode.KEY_B) this.openBagModal();
        if (!repeat && ev.keyCode === KeyCode.ESCAPE) this.openPauseModal();
        if (!repeat && ev.keyCode === KeyCode.DIGIT_1) this.useConsumable(0);
        if (!repeat && ev.keyCode === KeyCode.DIGIT_2) this.useConsumable(1);
        if (!repeat && ev.keyCode === KeyCode.DIGIT_3) this.useConsumable(2);
    }

    private onKeyUp(ev: EventKeyboard): void {
        this._keysPressed[ev.keyCode] = false;
    }

    // ==================== 2D 平台碰撞与动作 ====================
    private moveEntityX(ent: { x: number; y: number }, dx: number, halfW: number, h: number, blockByNormalWard: boolean): RuneWardEntity | 'wall' | null {
        const nx = Math.max(DC_TILE * 2 + halfW, Math.min(DC_WORLD_W - DC_TILE * 2 - halfW, ent.x + dx));
        for (const w of this._wards) {
            if (w.shattered || w.horizontal) continue;
            if (!blockByNormalWard && !w.sealed) continue;
            if (ent.y > w.y - w.h + 6 && ent.y - h < w.y - 4) {
                if ((ent.x < w.x && nx + halfW >= w.x - 10) || (ent.x > w.x && nx - halfW <= w.x + 10)) {
                    ent.x = ent.x < w.x ? w.x - 10 - halfW : w.x + 10 + halfW;
                    return w;
                }
            }
        }
        const topTy = Math.floor((ent.y - h + 6) / DC_TILE);
        const botTy = Math.floor((ent.y - 4) / DC_TILE);
        if (dx > 0) {
            const rTx = Math.floor((nx + halfW) / DC_TILE);
            for (let ty = topTy; ty <= botTy; ty++) {
                if (this.isSolid(rTx, ty)) { ent.x = rTx * DC_TILE - halfW - 0.1; return 'wall'; }
            }
        } else if (dx < 0) {
            const lTx = Math.floor((nx - halfW) / DC_TILE);
            for (let ty = topTy; ty <= botTy; ty++) {
                if (this.isSolid(lTx, ty)) { ent.x = (lTx + 1) * DC_TILE + halfW + 0.1; return 'wall'; }
            }
        }
        ent.x = nx;
        return null;
    }

    private moveEntityY(ent: { x: number; y: number; vy: number; onGround: boolean }, dy: number, halfW: number, h: number, ignorePlat: boolean): void {
        const prevY = ent.y;
        ent.y = Math.max(DC_TILE * 2 + h, Math.min(DC_WORLD_H - DC_TILE * 2, ent.y + dy));
        ent.onGround = false;
        // 水平古神血印封印（封堵垂直竖井密藏入口，破封前禁止上下穿越）
        for (const w of this._wards) {
            if (!w.horizontal || w.shattered || !w.sealed) continue;
            const halfSpan = (w.w || 120) * 0.5;
            if (ent.x + halfW > w.x - halfSpan && ent.x - halfW < w.x + halfSpan) {
                if (dy >= 0 && prevY <= w.y + 10 && ent.y >= w.y) {
                    ent.y = w.y;
                    ent.vy = 0;
                    ent.onGround = true;
                    return;
                }
                if (dy < 0 && prevY - h >= w.y - 10 && ent.y - h <= w.y) {
                    ent.y = w.y + h;
                    ent.vy = 0;
                    return;
                }
            }
        }
        const lTx = Math.floor((ent.x - halfW + 2) / DC_TILE);
        const rTx = Math.floor((ent.x + halfW - 2) / DC_TILE);
        if (dy >= 0) {
            const footTy = Math.floor(ent.y / DC_TILE);
            for (let tx = lTx; tx <= rTx; tx++) {
                const t = this.tileAt(tx, footTy);
                if (this.isSolid(tx, footTy) || (t === 2 && !ignorePlat && prevY <= footTy * DC_TILE + 9)) {
                    ent.y = footTy * DC_TILE;
                    ent.vy = 0;
                    ent.onGround = true;
                    return;
                }
            }
        } else {
            const headTy = Math.floor((ent.y - h) / DC_TILE);
            for (let tx = lTx; tx <= rTx; tx++) {
                if (this.isSolid(tx, headTy)) {
                    ent.y = (headTy + 1) * DC_TILE + h;
                    ent.vy = 0;
                    return;
                }
            }
        }
    }

    private tryJump(): void {
        if (this._paused || this._ended) return;
        this._jumpBuf = 0.13;
        this.executeJumpIfReady();
    }

    private executeJumpIfReady(): void {
        if (this._jumpBuf <= 0) return;
        if (this._onGround || this._coyote > 0) {
            this._forestArt?.burst(this._px,this._py,'#c3f3cb',26);
            this._guide.jumped = true;
            this._vy = JUMP_V;
            this._onGround = false;
            this._coyote = 0;
            this._jumpsLeft = 1;
            this._jumpBuf = 0;
        } else if (this._jumpsLeft > 0) {
            this._forestArt?.burst(this._px,this._py,'#81dcff',37);
            this._vy = JUMP_V * 0.93;
            this._jumpsLeft = 0;
            this._jumpBuf = 0;
            if (this._bloodlineKey === 'astral_extract') {
                const mainW = this._weapons[0];
                const dualStar = !!this._blCards['blc_astral_1'];
                const starDmg = Math.round((mainW ? mainW.cfg.baseDamage * mainW.damageMult : 48) * (dualStar ? 1.88 : 1.35));
                const starRad = dualStar ? 168 : 120;
                let sx = this._px + this._faceDir * 36;
                let sy = this._py;
                const vis = this._enemies
                    .filter(e => this.isInBattleView(e.x, e.y - 24, 6) && Math.hypot(e.x - this._px, e.y - this._py) < 260)
                    .sort((a, b) => Math.hypot(a.x - this._px, a.y - this._py) - Math.hypot(b.x - this._px, b.y - this._py));
                if (vis[0]) { sx = vis[0].x; sy = vis[0].y; }
                const targets = [{ x: sx, y: sy }];
                if (dualStar) targets.push(vis[1] ? { x: vis[1].x, y: vis[1].y } : { x: sx + this._faceDir * 72, y: sy });
                targets.forEach(t => {
                    this._slashes.push({ x: t.x, y: t.y - 28, radius: starRad, dir: 1, full: true, colorHex: '#22d3ee', life: 0.42, maxLife: 0.42 });
                    for (const e of [...this._enemies]) {
                        if (Math.hypot(e.x - t.x, (e.y - 24) - (t.y - 24)) <= starRad + e.size) {
                            this.damageEnemy(e, starDmg, '#22d3ee', 'astral_starfall', t.x);
                            if (e.kind !== 'boss') e.stunTimer = Math.max(e.stunTimer || 0, 0.9);
                            else e.slowTimer = Math.max(e.slowTimer || 0, 1.5);
                        }
                    }
                });
                this._shakeTimer = Math.max(this._shakeTimer, 0.16);
                this.spawnFloatingText(sx, sy - 76, dualStar ? '🌠双星陨落!' : '🌠星落陨击!', '#67e8f9');
            } else {
                this.spawnFloatingText(this._px, this._py - 56, '✦二段跳', this._chapter.accentHex);
            }
        }
    }

    private tryDropThrough(): void {
        if (this._paused || this._ended) return;
        this._dropTimer = 0.24;
        if (this._onGround) {
            const underSeal = this._wards.find(w => w.horizontal && w.sealed && !w.shattered && Math.abs(this._px - w.x) < (w.w || 120) * 0.5 + 12 && Math.abs(this._py - w.y) <= 14);
            if (underSeal) {
                this._onToast('密藏已封印 · 使用秘境符石解封后下穿');
                return;
            }
            const footTy = Math.floor(this._py / DC_TILE);
            const probes = [0, -10, 10, -18, 18];
            const hitOff = probes.find(dx => this.isPlat(Math.floor((this._px + dx) / DC_TILE), footTy));
            if (hitOff !== undefined) {
                if (hitOff !== 0) this._px += hitOff * 0.45;
                this._guide.dropped = true;
                this._py += 4;
                this._onGround = false;
                this._vy = Math.max(this._vy, 110);
            }
        } else {
            this._vy = Math.max(this._vy, 420);
        }
    }

    private incomingShot(p: EnemyProjectileEntity): boolean {
        if (p.life <= 0 || p.damage <= 0) return false;
        // 与敌弹碰撞使用同一个人物中心和半径。求轨迹第一次进入碰撞圆的时刻。
        const dx = p.x - this._px, dy = p.y - (this._py - 26);
        const speed2 = p.vx * p.vx + p.vy * p.vy;
        const closing = -(dx * p.vx + dy * p.vy);
        if (closing <= 0) return false;
        const gap = dx * dx + dy * dy - (p.radius + 14) ** 2;
        const disc = closing * closing - speed2 * gap;
        if (disc < 0) return false;
        const hit = Math.max(0, (closing - Math.sqrt(disc)) / speed2);
        if (hit > PERFECT_WINDOW || hit > p.life) return false;
        const steps = Math.max(1, Math.ceil(Math.sqrt(speed2) * hit / (DC_TILE * .25)));
        for (let i = 0; i <= steps; i++) {
            const t = hit * i / steps;
            if (this.blocksCue(p.x + p.vx * t, p.y + p.vy * t)) return false;
        }
        return true;
    }

    private incomingMelee(e: EnemyEntity): boolean {
        if (e.hp <= 0 || e.stunTimer > 0 || e.phaseTransTimer > 0 || e.damage <= 0) return false;
        const dx = this._px - e.x, dy = this._py - e.y;
        if (e.kind === 'boss' && e.lungeTimer > 0) {
            const forward = dx * e.lungeDir;
            const travel = (e.phase >= 2 ? 780 : 660) * Math.min(PERFECT_WINDOW, e.lungeTimer);
            return forward >= 0 && Math.hypot(Math.max(0, forward - travel), dy) < e.size + 22
                && !this.blocksCue(e.x + e.lungeDir * Math.min(forward, travel), e.y - 22);
        }
        if (e.castTimer > 0) {
            if (e.castTimer > PERFECT_WINDOW) return false;
            if (e.castKind === 'shockwave') return Math.abs(dx) < (e.phase >= 2 ? 305 : 275) && Math.abs(dy) < 58;
            if (e.castKind === 'explode') return this._stealthTimer <= 0 && Math.hypot(dx, dy) < 98;
            return false;
        }
        return this._stealthTimer <= 0 && Math.hypot(dx, dy) < e.size + 16;
    }

    private tryDash(): void {
        if (this._paused || this._ended) return;
        if (this._dashCd > 0) {
            this._onToast(`暗影翻滚冷却中 (${(Math.ceil(this._dashCd*10)/10).toFixed(1)}s)`);
            return;
        }
        const isAstral = this._bloodlineKey === 'astral_extract';
        const isShadow = this._bloodlineKey === 'chest_speed';
        const threat = this._perfectDodgeCd <= 0 && this._invulnTimer <= 0 &&
            (this._enemyProjs.some(p => this.incomingShot(p)) || this._enemies.some(e => this.incomingMelee(e)));
        if (threat) {
            this._bulletTime = 0.65;
            this._perfectDodgeCd = 4.0;
            this._nextCritTimer = 3.5;
            this._shakeTimer = Math.max(this._shakeTimer, 0.14);
            if (this._blPaladinCd > 0) this._blPaladinCd *= 0.5;
            if (this._bloodlineKey === 'exp') this._blArcaneHits = Math.min(4, this._blArcaneHits + 3);
            if (this._bloodlineKey === 'elite_heal') {
                this._blFuryStacks = Math.min(this._blCards['blc_crimson_1'] ? 8 : 5, this._blFuryStacks + 1);
                this._blFuryTimer = this._blCards['blc_crimson_1'] ? 12.0 : 8.0;
            }
            this._slashes.push({ x: this._px, y: this._py - 28, radius: 120, dir: 1, full: true, colorHex: '#fde047', life: 0.35, maxLife: 0.35 });
            this.spawnFloatingText(this._px, this._py - 84, '⚡完美闪避·子弹时间!', '#fde047');
        }
        this._forestArt?.dash(this._px);
        this._dashTimer = isAstral ? 0.30 : 0.26;
        this._invulnTimer = Math.max(this._invulnTimer, isAstral ? 0.50 : 0.38);
        this._dashCd = Math.max(0.45, this._dashCdBase - (threat ? 0.45 : 0));
        this._controls?.beginRoll(this._dashCd);
        this._vy = Math.min(this._vy, 0);
        if (isShadow) {
            const extShadow = !!this._blCards['blc_shadow_1'];
            this._stealthTimer = Math.max(this._stealthTimer, extShadow ? 2.6 : 1.8);
            const mainW = this._weapons[0];
            const bladeDmg = Math.round((mainW ? mainW.cfg.baseDamage * mainW.damageMult : 44) * (extShadow ? 1.15 : 0.95));
            const angles = extShadow ? [0, 0.35, -0.35, Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI + 0.35, Math.PI - 0.35] : [-0.18, 0.18, Math.PI - 0.18, Math.PI + 0.18];
            angles.forEach(ang => {
                this._projectiles.push({ x: this._px, y: this._py - 28, vx: Math.cos(ang) * 470, vy: Math.sin(ang) * 470, damage: bladeDmg, shadowBlade:true, radius: 8, life: 0.58, colorHex: '#c084fc', pierce: 3, ghostWall: false, hitIds: [] });
            });
            this.spawnFloatingText(this._px, this._py - 62, extShadow ? '🗡️千刃影舞·隐身!' : '🗡️影刃突袭·隐身!', '#d8b4fe');
        } else if (isAstral) {
            const riftMaster = !!this._blCards['blc_astral_2'];
            const mainW = this._weapons[0];
            const riftDmg = Math.round((mainW ? mainW.cfg.baseDamage * mainW.damageMult : 44) * (riftMaster ? 0.45 : 0.32));
            this._projectiles.push({ x: this._px, y: this._py - 6, vx: 0, vy: 0, damage: riftDmg, radius: riftMaster ? 115 : 88, life: riftMaster ? 4.0 : 2.5, tickAcc: 0, colorHex: '#22d3ee', pierce: 99, isPool: true, astralRift: true, pullEnemies: riftMaster, hitIds: [] });
            this.spawnFloatingText(this._px, this._py - 62, '🌠星界瞬步·星裂!', '#67e8f9');
        } else if (!threat) {
            this.spawnFloatingText(this._px, this._py - 58, '⚡暗影翻滚!', '#38bdf8');
        }
        const cw = this.findNearCrackedWall(98);
        if (cw) this.hitCrackedWall(cw, 2);
    }

    // ==================== 武器三选一 ====================
    private openInitialWeaponChoice(): void {
        this._paused = true;
        const save = SaveManager.inst.data;
        const pool: string[] = [save.mainWeaponId];
        for (const wid of save.subWeaponPool) {
            if (pool.indexOf(wid) === -1 && save.unlockedWeapons.indexOf(wid) !== -1) pool.push(wid);
            if (pool.length >= 3) break;
        }
        for (const id of save.unlockedWeapons) if (pool.length < 3 && !pool.includes(id)) pool.push(id);
        // 仅替换首章默认初选顺序，不改副武池和升级抽卡权重。
        const recommended = this._chapter.id === 1 && !save.tutorialHeartClaimed && save.mainWeaponId === 'sword_dragon' &&
            save.subWeaponPool.join(',') === 'shield_holy,staff_arcane,bow_elf,whip_crimson,tome_necro' &&
            ['sword_dragon','bow_elf','staff_arcane'].every(id => save.unlockedWeapons.includes(id));
        if (recommended) pool.splice(0, 3, 'sword_dragon', 'bow_elf', 'staff_arcane');
        const opts: ThreeChoiceOption[] = pool.slice(0, 3).map(wid => {
            const w = getWeaponById(wid);
            const gf = save.weaponGodForge[wid] || 0;
            return {
                kind: 'new_weapon',
                tagText: recommended && wid === 'bow_elf' ? '首章推荐' : gf > 0 ? `神铸 ${gf}阶` : '初始魔器',
                title: w.name,
                desc: recommended && wid === 'bow_elf' ? '远程穿透\n可融合树心' : gf > 0 ? `🔴神铸加成\n战力+${Math.round(SaveManager.inst.getWeaponPowerMult(wid) * 100 - 100)}%` : (WEAPON_TAGLINES[wid] || w.theme),
                borderHex: gf > 0 ? '#ff3b4e' : w.colorHex,
                bgHex: gf > 0 ? '#300b17' : '#1b142c',
                weaponId: wid,
            };
        });
        BattleOverlays.showThreeChoiceModal(
            this._modalRoot,
            opts,
            false,
            false,
            picked => {
                picked.forEach(p => this.applyChoiceOption(p));
                this._hudRoot.active=true;
                this._paused = false;
                this.refreshHud();
            },
            () => {},
            true,this._chapter.name,
        );
    }

    // 同一帧多次升级时依次发放选择，避免叠窗、提前恢复或重复全拿。
    private _pendingChoices = 0;
    private _choosing = false;
    private triggerLevelUpChoice(): void {
        if (this._ended) return;
        if (this._choosing) { this._pendingChoices++; return; }
        this._choosing = true;
        GameSfx.levelUp();
        this._paused = true;
        const opts = this.generateThreeOptions();
        BattleOverlays.showThreeChoiceModal(
            this._modalRoot,
            opts,
            this._hasRefresh,
            this._hasTakeAll,
            picked => {
                if (picked.length > 1) this._hasTakeAll = false;
                const synergyCount=this._activeSynergies.length;
                picked.forEach(o => this.applyChoiceOption(o));
                const evolved=picked.find(o=>o.kind==='mythic_red') || picked.find(o=>o.kind==='super_evolve');
                this.showGrowth(picked,evolved);
                this._choosing = false;
                if (this._pendingChoices > 0) {
                    this._pendingChoices--;
                    this.triggerLevelUpChoice();
                    return;
                }
                this._paused = false;
                this._invulnTimer = Math.max(this._invulnTimer, 0.85);
                this.refreshHud();
                if(evolved){
                    this._onToast((picked.length>1?'全取 · ':'')+(evolved.kind==='mythic_red'?'神话觉醒 · ':'超武觉醒 · ')+evolved.title);
                }else if(synergyCount===this._activeSynergies.length){
                    const opt=picked[0];
                    if(picked.length>1)this._onToast('已获得全部 '+picked.length+' 项强化');
                    else if(opt.kind==='new_weapon')this._onToast('新魔器 · '+opt.title);
                    else if(opt.kind==='weapon_branch')this._onToast(opt.title+' · '+opt.tagText);
                }
            },
            () => {
                this._hasRefresh = false;
                this._choosing = false;
                this.triggerLevelUpChoice();
            },
            false,'Lv.'+this._level,
        );
    }

    private _growthSlots: {index:number;start:number;duration:number;color:string}[]=[];

    private showGrowth(picked:ThreeChoiceOption[],evolved?:ThreeChoiceOption):void {
        const art=this._forestArt;
        if (!art) return;
        const color=evolved ? (evolved.kind==='super_evolve'?'#ffbe50':'#ff6985') : picked[0].borderHex;
        art.burst(this._px,this._py-34,color,evolved?94:65);
        this._weapons.forEach((w,index)=>{
            if(!picked.some(o=>o.weaponId===w.id))return;
            this._growthSlots=this._growthSlots.filter(p=>p.index!==index);
            this._growthSlots.push({index,start:art.clock,duration:evolved ? .83 : .52,color});
        });
    }

    private hasSynergy(id: string): boolean {
        return this._activeSynergies.some(s => s.id === id);
    }

    private checkNewSynergies(): void {
        const ids = this._weapons.map(w => w.id);
        this._activeSynergies = WEAPON_SYNERGIES.filter(s => ids.indexOf(s.w1) !== -1 && ids.indexOf(s.w2) !== -1);
        for (const s of this._activeSynergies) {
            if (!this._announcedSynergies[s.id]) {
                this._announcedSynergies[s.id] = true;
                this._shakeTimer = 0.25;
                this._slashes.push({ x: this._px, y: this._py - 28, radius: 170, dir: 1, full: true, colorHex: s.colorHex, life: 0.45, maxLife: 0.45 });
                this.spawnFloatingText(this._px, this._py - 92, `${s.icon} 羁绊激活：${s.name}!`, '#fde047');
                this._onToast(s.name+' · '+s.desc);
            }
        }
    }

    private getHoarderBonus(): { dmg: number; spd: number } {
        if (!this._perkHoarderLv) return { dmg: 1, spd: 1 };
        let used = 0;
        for (const it of this._bag.items) used += it.w * it.h;
        const tiers = Math.floor(used / 6) * this._perkHoarderLv;
        return { dmg: 1 + tiers * 0.07, spd: 1 + tiers * 0.03 };
    }

    private generateThreeOptions(): ThreeChoiceOption[] {
        const cands: ThreeChoiceOption[] = [];
        const save = SaveManager.inst.data;
        const ownedIds = this._weapons.map(w => w.id);
        for (const rw of this._weapons) {
            const gf = save.weaponGodForge[rw.id] || 0;
            if (gf > 0 && !rw.isMythicAwakened) {
                cands.push({ key: `mythic_${rw.id}`, kind: 'mythic_red', tagText: '红 · 神话', title: rw.cfg.mythicSkillName, desc: '攻击+100%\n神话技觉醒', borderHex: '#ff3b4e', bgHex: '#3b0918', weaponId: rw.id });
            }
            if (!rw.isSuper && rw.level >= 3) {
                const extra = rw.id === 'tome_necro' ? '亡灵+2' : rw.id === 'shield_holy' ? '盾环强化'
                    : (rw.id === 'sword_dragon' || rw.id === 'whip_crimson') ? '环扫' : '+1弹';
                cands.push({ key: `super_${rw.id}`, kind: 'super_evolve', tagText: '金 · 超武', title: rw.cfg.superName, desc: '攻击+70%\n范围+25% ' + extra, borderHex: '#fbbf24', bgHex: '#2e1d0b', weaponId: rw.id });
            } else {
                const brPool = rw.cfg.branches.filter(b => this._lastChoiceKeys.indexOf(`br_${rw.id}_${b.statKey}`) === -1);
                const br = (brPool.length ? brPool : rw.cfg.branches)[Math.floor(Math.random() * (brPool.length ? brPool.length : rw.cfg.branches.length))];
                cands.push({ key: `br_${rw.id}_${br.statKey}`, kind: 'weapon_branch', tagText: `Lv.${rw.level + 1} 强化`, title: `${rw.cfg.name.slice(0, 2)}·${br.name}`, desc: br.desc, borderHex: '#60a5fa', bgHex: '#171f36', weaponId: rw.id, branch: br });
            }
        }
        if (this._weapons.length < 4) {
            const avail = [save.mainWeaponId, ...save.subWeaponPool].filter(id => ownedIds.indexOf(id) === -1 && save.unlockedWeapons.indexOf(id) !== -1);
            for (const wid of avail) {
                const w = getWeaponById(wid);
                const matchSyn = WEAPON_SYNERGIES.find(s => (s.w1 === wid && ownedIds.indexOf(s.w2) !== -1) || (s.w2 === wid && ownedIds.indexOf(s.w1) !== -1));
                cands.push({
                    key: `new_${wid}`,
                    kind: 'new_weapon',
                    tagText: matchSyn ? `⚡羁绊·${matchSyn.name}` : '新魔器',
                    title: w.name,
                    desc: matchSyn ? `激活【${matchSyn.icon}${matchSyn.name}】\n${(WEAPON_TAGLINES[wid] || w.theme).replace('\n', '·')}` : (WEAPON_TAGLINES[wid] || w.theme),
                    borderHex: matchSyn ? '#fde047' : w.colorHex,
                    bgHex: matchSyn ? '#3d2208' : '#1b152c',
                    weaponId: wid,
                });
            }
        }
        const availBl = BLOODLINE_CARDS.filter(c => c.blKey === this._bloodlineKey && !this._blCards[c.id]);
        if (availBl.length > 0) {
            const bc = availBl[Math.floor(Math.random() * availBl.length)];
            cands.push({ key: `blc_${bc.id}`, kind: 'bloodline_card', tagText: '🧬 血脉进阶', title: bc.name, desc: bc.shortDesc, icon: bc.icon, borderHex: bc.colorHex, bgHex: '#25123d', blCard: bc });
        }
        const eligiblePerks = GREED_PERKS.filter(pk => !pk.maxStack || (this._perkStacks[pk.id] || 0) < pk.maxStack).sort(() => Math.random() - 0.5);
        for (let i = 0; i < Math.min(2, eligiblePerks.length); i++) {
            const pk = eligiblePerks[i];
            const pkLv = this._perkStacks[pk.id] || 0;
            cands.push({
                key: `pk_${pk.id}`,
                kind: 'greed_perk',
                tagText: (pk.rarity === 'gold' ? '金·秘境' : '紫·战术') + (pkLv > 0 ? ` Lv.${pkLv + 1}` : ''),
                title: pk.name,
                desc: pk.shortDesc || pk.desc,
                icon: pk.icon || '✨',
                borderHex: pk.rarity === 'gold' ? '#fbbf24' : '#c084fc',
                bgHex: '#241436',
                perk: pk,
            });
        }
        const seen: Record<string, boolean> = {};
        const pool = cands.filter(c => { const k = c.key || c.title; if (seen[k]) return false; seen[k] = true; return true; });
        const picked: ThreeChoiceOption[] = [];
        const takeOne = (pred: (c: ThreeChoiceOption) => boolean) => {
            const idx = pool.findIndex(pred);
            if (idx >= 0) { picked.push(pool[idx]); pool.splice(idx, 1); return true; }
            return false;
        };
        const blOwnedCnt = Object.keys(this._blCards).length;
        if (this._level >= 2 && (blOwnedCnt === 0 || Math.random() < 0.45)) takeOne(c => c.kind === 'bloodline_card' && this._lastChoiceKeys.indexOf(c.key || '') === -1);
        if (Math.random() < 0.65) takeOne(c => c.kind === 'new_weapon' && c.tagText.indexOf('⚡羁绊') === 0 && this._lastChoiceKeys.indexOf(c.key || '') === -1);
        const fresh = pool.filter(c => this._lastChoiceKeys.indexOf(c.key || '') === -1).sort(() => Math.random() - 0.5);
        const stale = pool.filter(c => this._lastChoiceKeys.indexOf(c.key || '') !== -1).sort(() => Math.random() - 0.5);
        for (const c of fresh.concat(stale)) { if (picked.length < 3) picked.push(c); }
        while (picked.length < 3 && this._weapons.length > 0) {
            const rw = this._weapons[picked.length % this._weapons.length];
            const br = rw.cfg.branches[picked.length % rw.cfg.branches.length];
            picked.push({ key: `fb_${rw.id}_${picked.length}`, kind: 'weapon_branch', tagText: `Lv.${rw.level + 1} 强化`, title: `${rw.cfg.name.slice(0, 2)}·${br.name}`, desc: br.desc, borderHex: '#60a5fa', bgHex: '#171f36', weaponId: rw.id, branch: br });
        }
        this._lastChoiceKeys = picked.map(c => c.key || '');
        return picked;
    }

    private applyChoiceOption(opt: ThreeChoiceOption): void {
        if (opt.kind === 'new_weapon' && opt.weaponId) {
            if (this._weapons.length >= 4 || this._weapons.some(w => w.id === opt.weaponId)) {
                const rw = this._weapons[0];
                if (rw) { rw.level += 1; rw.damageMult += 0.35; }
                return;
            }
            const cfg = getWeaponById(opt.weaponId);
            const gf = SaveManager.inst.data.weaponGodForge[opt.weaponId] || 0;
            this._weapons.push({
                id: opt.weaponId,
                cfg,
                level: gf >= 3 ? 2 : 1,
                isSuper: false,
                isMythicAwakened: false,
                isOverloaded: false,
                damageMult: SaveManager.inst.getWeaponPowerMult(opt.weaponId),
                rangeMult: 1,
                speedMult: 1,
                extraCount: 0,
                vampPerHit: 0,
                timer: 0.1,
                attackCounter: 0,
            });
            this.syncMainWeaponSprite();
            this.checkNewSynergies();
        } else if (opt.kind === 'bloodline_card' && opt.blCard) {
            const bc = opt.blCard;
            this._blCards[bc.id] = true;
            if (bc.id === 'blc_arcane_2') this._bloodlineAtkSpd += 0.15;
            if (bc.id === 'blc_alch_2') this._codexRedRatePct += 0.25;
            if (bc.id === 'blc_astral_2') this._dashCdBase = +(this._dashCdBase * 0.75).toFixed(2);
            this._onToast(`🧬 血脉进阶觉醒【${bc.name}】！`);
        } else if (opt.kind === 'weapon_branch' && opt.weaponId && opt.branch) {
            const rw = this._weapons.find(w => w.id === opt.weaponId);
            if (rw) {
                rw.level += 1;
                if (opt.branch.statKey === 'damage') rw.damageMult += opt.branch.statVal;
                if (opt.branch.statKey === 'range') rw.rangeMult += opt.branch.statVal;
                if (opt.branch.statKey === 'speed') rw.speedMult += opt.branch.statVal;
                if (opt.branch.statKey === 'count') rw.extraCount += opt.branch.statVal;
                if (opt.branch.statKey === 'vamp') { rw.vampPerHit += opt.branch.statVal; rw.damageMult += 0.2; }
            }
        } else if (opt.kind === 'super_evolve' && opt.weaponId) {
            const rw = this._weapons.find(w => w.id === opt.weaponId);
            if (rw) { rw.isSuper = true; rw.damageMult += 0.7; rw.rangeMult += 0.25; rw.extraCount += 1; this._onToast(`⚡ 超武觉醒：【${rw.cfg.superName}】！`); }
        } else if (opt.kind === 'mythic_red' && opt.weaponId) {
            const rw = this._weapons.find(w => w.id === opt.weaponId);
            if (rw) { rw.isMythicAwakened = true; rw.isSuper = true; rw.damageMult += 1.0; this._onToast(`🔴 神话觉醒：【${rw.cfg.mythicName}】！`); }
        } else if (opt.kind === 'greed_perk' && opt.perk) {
            const k = opt.perk.effectKey;
            this._perkStacks[opt.perk.id] = (this._perkStacks[opt.perk.id] || 0) + 1;
            if (k === 'bag_expand') { this._bag.expandOneRow(); this._onToast('虚空行囊：本局背包扩充 +1 行！'); }
            else if (k === 'chest_radar') { this._wardMult *= 2.0; this._wardThorns = 38; this._wardHeal = true; this._onToast('结界宗师：修复量翻倍，注魔回复 12% 生命'); }
            else if (k === 'greed_luck') { this._greedLuckBonus += 0.35; this._monsterSpeedMult += 0.15; this._onToast('贪婪契约：幸运 +0.35，怪物加速'); }
            else if (k === 'fast_extract') { this._extractSpeedMult += 1.0; this._onToast('星门共鸣：星门读条速度增加 100% 基础值'); }
            else if (k === 'stealth') { this._baseSpeed *= 1.18; this._immuneSlow = true; this._onToast('暗影疾步：移速大幅提升且免疫荆棘减速！'); }
            else if (k === 'glass_cannon') { this._perkGlassDmg *= 1.42; this._maxHp = Math.max(300, Math.round(this._maxHp * 0.80)); this._hp = Math.min(this._hp, this._maxHp); this._onToast('💀 玻璃大炮：全伤害+42%，最大生命-20%！'); }
            else if (k === 'hoarder_might') { this._perkHoarderLv += 1; this._onToast('💰 嗜宝狂魔：背包越满战力与移速越强！'); }
            else if (k === 'time_thief') { this._perkTimeThief += 18; this._onToast('⏳ 时间窃贼：斩杀精英/猎人/Boss 延长时长+18s！'); }
            else if (k === 'vamp_pact') { this._perkVampPact = true; this._onToast('🩸 血族契约：击杀回2.5%血，血祭坛仅耗15%生命！'); }
            else if (k === 'crit_eye') { this._perkCritChance += 0.22; this._onToast('🎯 猎魔弱点眼：暴击率+22%（1.85×暴伤）！'); }
            else if (k === 'chain_lightning') { this._perkChainLv += 1; this._onToast('⚡ 连锁电弧：命中触发弹射雷弧！'); }
        }
    }

    private syncMainWeaponSprite(): void {
        if (this._weapons.length === 0) return;
        const wid = this._weapons[0].id;
        if (wid === this._heroWeaponKey) return;
        this._heroWeaponKey = wid;
        SpriteLoader.loadFrame(wid, sf => {
            if (!sf || !this._heroWeaponNode.isValid) return;
            const sp = this._heroWeaponNode.getComponent(Sprite);
            if (sp) sp.spriteFrame = sf;
        });
    }

    // ==================== 传送石碑、地牢全图与交互 ====================
    private findNearWard(maxDist = 86): RuneWardEntity | null {
        let best: RuneWardEntity | null = null;
        let bd = maxDist;
        for (const w of this._wards) {
            if (w.horizontal && w.shattered) continue;
            const d = w.horizontal
                ? Math.hypot(Math.max(0, Math.abs(this._px - w.x) - (w.w || 120) * 0.5), w.y - (this._py - 20))
                : Math.hypot(w.x - this._px, (w.y - 36) - (this._py - 24));
            if (d < bd) { bd = d; best = w; }
        }
        return best;
    }

    private isVaultSealed(roomId: number): boolean {
        const rm = this._rooms[roomId];
        if (!rm || rm.role !== 'vault') return false;
        return this._wards.some(w => w.sealed && !w.shattered && (w.roomA === roomId || w.roomB === roomId));
    }

    private isPathBlockedBySealedWard(x1: number, y1: number, x2: number, y2: number): boolean {
        for (const w of this._wards) {
            if (!w.sealed || w.shattered) continue;
            if (w.horizontal) {
                const halfSpan = (w.w || 120) * 0.5 + 16;
                if ((y1 - w.y) * (y2 - w.y) <= 0 && Math.max(x1, x2) >= w.x - halfSpan && Math.min(x1, x2) <= w.x + halfSpan) return true;
            } else {
                if ((x1 - w.x) * (x2 - w.x) <= 0 && Math.max(y1, y2) >= w.y - w.h - 12 && Math.min(y1, y2) <= w.y + 12) return true;
            }
        }
        return false;
    }

    private findNearProp(kind: PropEntity['kind'], maxDist = 76): PropEntity | null {
        return this._props.find(p => !p.opened && p.kind === kind && Math.hypot(p.x - this._px, p.y - this._py) < maxDist) || null;
    }

    private activateRune(rune: BiomeRune): void {
        if (rune.active) return;
        rune.active = true;
        GameSfx.warp();
        if (rune.roomId !== 0) this._wildRunesLit++;
        const progress = this._gateCharged ? '' : ` · 充能 ${this._wildRunesLit}/2`;
        this._onToast(`已激活【${rune.name}】${progress}`);
        if (this._wildRunesLit >= 2 && !this._gateCharged) this.awakenExtractGates('点亮2座野外传送石碑');
    }

    private findNearRune(maxDist = 72): BiomeRune | null {
        return this._runes.find(r => Math.hypot(r.x - this._px, r.y - this._py) < maxDist) || null;
    }

    private findNearCrackedWall(maxDist = 96): CrackedWallEntity | null {
        let best: CrackedWallEntity | null = null;
        let bd = maxDist;
        for (const cw of this._crackedWalls) {
            if (cw.broken) continue;
            const d = Math.hypot(cw.x - this._px, (cw.y - cw.h * 0.5) - (this._py - 24));
            if (d < bd) { bd = d; best = cw; }
        }
        return best;
    }

    private hitCrackedWall(cw: CrackedWallEntity, dmg = 1): boolean {
        if (!cw || cw.broken || cw.hitCd > 0) return false;
        cw.hp -= dmg;
        cw.hitFlash = 0.22;
        cw.hitCd = 0.22;
        this._shakeTimer = Math.max(this._shakeTimer, 0.14);
        if (cw.hp <= 0) {
            cw.broken = true;
            for (let ty = cw.ty0; ty < cw.ty0 + cw.th; ty++) {
                for (let tx = cw.tx0; tx < cw.tx0 + cw.tw; tx++) {
                    if (this._grid[ty] && this._grid[ty][tx] === 3) this._grid[ty][tx] = 0;
                }
            }
            const secRm = this._rooms.find(r => r.id === cw.secretRoomId);
            if (secRm) secRm.hidden = false;
            this.rebuildTerrain();
            this._shakeTimer = 0.35;
            this.spawnFloatingText(cw.x, cw.y - 84, '💥 秘隐暗室开启!', '#fde047');
            this._onToast('💥 轰开隐藏裂纹石壁！发现【秘隐暗室】与珍稀圣匣！');
        } else {
            this.spawnFloatingText(cw.x, cw.y - 74, `⚡石壁裂开(${cw.maxHp - cw.hp}/${cw.maxHp})`, '#e9d5ff');
        }
        return true;
    }

    private openDungeonMapModal(fromRune = false): void {
        if (this._ended || this._modalRoot.children.length > 0) return;
        this._paused = true;
        const modal = createModalBackdrop(this._modalRoot, 'DungeonMapModal');
        const panel = createUINode('MapPanel', modal, 648, 1050);
        drawBox(panel, '#171225', 253, '#c69763', 3, 22);
        nightPanel(panel);
        const resume = () => { modal.destroy(); this._paused = false; };
        const visited = this._rooms.filter(r => r.visited).length;
        crest(panel,'compass',74,-251,451);
        ink(panel,fromRune?'传送石碑':'地牢地图',-10,474,33,358);
        ink(panel,this._chapter.name+' · 探索 '+visited+'/'+this._rooms.length,-10,425,21,401,'#e8cfb1','sans');
        createButton('×',panel,75,75,253,453,resume,'#372039','#b88868','#ffe1bf',34);
        const missed=this.nearestDroppedRed();
        const text=missed ? getLootById(missed.lootId).name+'还在地上 · 拾取并撤离才计入试炼' : this._bossKilled?'领主已败，成功撤离才计入试炼':this._bossSpawned?'领主已醒，前往王座挑战 · 击败后撤离':'破除血印可唤醒领主，符石用于解封密藏';
        ink(panel,text,0,372,23,592,'#ffdf9f','sans');
        const chart=createUINode('FullMapBg',panel,592,324,0,182);
        drawBox(chart,'#080611',255,'#724a40',2,12);
        const gfx=createUINode('FullMapGfx',chart,566,298).addComponent(Graphics);
        this.drawDungeonMapToGfx(gfx,566,298,true);
        const drops=this._groundLoots.map(g=>({g,item:getLootById(g.lootId)}))
            .sort((a,b)=>Number(!!b.item.isBigRed)-Number(!!a.item.isBigRed)||b.item.value-a.item.value);
        const listed=drops.slice(0,8);
        ['你的位置',this._gateCharged?'星门已唤醒':'星门休眠','血印 '+this._bossSealsBroken+'/'+this._bossSealsTotal,
            '传送石碑','试炼厅','遗落 '+drops.length+' 件'].forEach((t,i)=>{
            const x=i%3*196-196,y=i<3?-10:-51;
            const color=['#8df4a9','#7ceaca','#ffb764','#90c7ff','#ff9cb1','#ffdc89'][i];
            createLabel(['●','◎','◆','◆','■','◆'][i],panel,20,color,36,36,x-76,y);
            ink(panel,t,x+14,y,21,155,color,'sans');
        });
        const runes=this._runes.filter(r=>r.active);
        const rows=Math.ceil(runes.length/2);
        const list=scrollRows(panel,'Destinations',602,320,-240,68+rows*84+(listed.length?70+listed.length*93:56));
        ink(list,'传送石碑   ·   已激活 '+runes.length+'/'+this._runes.length,0,-28,24,560,'#a2d2ff');
        const nearby=(r:BiomeRune)=>Math.hypot(r.x-this._px,r.y-this._py)<90;
        runes.forEach((r,i)=>{
            const near=nearby(r);
            const button=action(list,'Warp_'+r.id,282,74,i%2?148:-148,-100-Math.floor(i/2)*84,()=>{
                if(near||!modal.isValid||this._ended)return;
                this._px=r.x; this._py=r.y; GameSfx.warp(); this._vy=0; this._onGround=true; this._jumpsLeft=2;
                if(this._ally){this._ally.x=this._px-36;this._ally.y=this._py;this._ally.vy=0}
                this._invulnTimer=Math.max(this._invulnTimer,1.0);
                resume();
                this._onToast('已传送至'+r.name);
            });
            drawBox(button,near?'#272332':'#233451',248,near?'#595062':'#bc945f',2,12);
            ink(button,r.name,0,15,22,267,near?'#d7c9c3':'#ffdfa8','sans');
            ink(button,(near?'当前所在':'传送')+(r.roomId===0?' · 星门旁':''),0,-17,19,260,'#bcbcdf','sans');
        });
        const y=-90-rows*84;
        if(listed.length){
            ink(list,'地面战利品  ·  '+(drops.length>8?'仅列前 8 件，共':'共')+drops.length+' 件',0,y,23,568);
            listed.forEach(({g,item},i)=>{
                const row=createUINode('Lost_'+item.id,list,580,84,0,y-73-i*93);
                drawBox(row,'#2d2038',236,'#634353',1,10);
                if(!chapterIcon(row,item.id,64,-243,0))ink(row,item.iconText,-243,0,21,76,RARITY_COLORS[item.rarity],'sans');
                ink(row,item.name,-62,17,23,278,RARITY_COLORS[item.rarity],'sans','left');
                const meters=Math.max(1,Math.round(Math.hypot(g.x-this._px,g.y-this._py)/24));
                ink(row,this.roomAtPos(g.x,g.y).name+' · '+meters+' 米',-44,-18,20,314,'#e2cee1','sans','left');
                chapterIcon(row,'coin',30,115,0);
                ink(row,item.value.toLocaleString(),202,0,22,143,'#ffce7e','sans','right');
            });
        }else if(runes.every(nearby)){
            ink(list,'靠近其他石碑即可激活传送',0,y,21,570,'#d2c7e1','sans');
        }
        const back=action(panel,'ResumeMap',434,84,0,-459,resume);
        enamel(back,434,84,true);
        ink(back,'继续探索',0,0,30,351);
    }

    private tryContextInteract(fromKeyboard = false): void {
        if (this._paused || this._ended) return;

        const cw = this.findNearCrackedWall(98);
        if (cw) {
            this.hitCrackedWall(cw, 2);
            return;
        }

        const seal = this.findNearProp('blood_seal', 76);
        if (seal) {
            seal.opened = true;
            this._bossSealsBroken += 1; GameSfx.shoot();
            this._manaDust += Math.round(45 * this._bloodlineGoldDustMult);
            this._shakeTimer = 0.32;
            const srm = this._rooms[seal.roomId];
            this.dropLoot(seal.x, seal.y, this.rollRegularLoot(true, false, srm ? srm.depth : 4));
            this._slashes.push({ x: seal.x, y: seal.y - 30, radius: 140, dir: 1, full: true, colorHex: '#fb923c', life: 0.4, maxLife: 0.4 });
            this.spawnFloatingText(seal.x, seal.y - 80, `🔑血印破除 (${this._bossSealsBroken}/${this._bossSealsTotal})`, '#fde047');
            if (this._bossSealsBroken >= this._bossSealsTotal) {
                this.awakenChapterBoss('全部深渊血印已破除');
            } else {
                this.spawnEnemyAt('variant', seal.x + (this._px >= seal.x ? -85 : 85), seal.y);
                this._onToast(`血印 ${this._bossSealsBroken}/${this._bossSealsTotal} · 再破 ${this._bossSealsTotal - this._bossSealsBroken} 枚唤醒领主`);
            }
            return;
        }

        const trial = !this._arenaTrial ? this.findNearProp('trial_monolith', 76) : null;
        if (trial) {
            this.startArenaTrial(trial);
            return;
        }

        const rune = this.findNearRune(72);
        if (rune) {
            this.activateRune(rune);
            this.openDungeonMapModal(true);
            return;
        }

        const obelisk = this.findNearProp('abyss_obelisk', 82);
        if (obelisk) {
            obelisk.opened = true;
            this._greedLuckBonus += 0.45;
            this._remainSec = Math.max(45, this._remainSec - 35);
            this._shakeTimer = 0.35;
            this.dropLoot(obelisk.x, obelisk.y, 'loot_unid_chest');
            const hX = Math.max(DC_TILE * 2 + 40, Math.min(DC_WORLD_W - DC_TILE * 2 - 40, obelisk.x + (this._px >= obelisk.x ? -130 : 130)));
            this.spawnEnemyAt('hunter', hX, obelisk.y);
            this.spawnFloatingText(obelisk.x, obelisk.y - 78, '🎲深渊契约：幸运+0.45!', '#f472b6');
            this._onToast('契约 · 幸运 +0.45、宝匣 +1，时间 −35 秒，猎人来袭');
            return;
        }

        const altar = this.findNearProp('blood_altar', 76);
        if (altar) {
            const costRatio = this._perkVampPact ? 0.15 : 0.25;
            if (this._hp <= this._maxHp * (costRatio + 0.05)) {
                this._onToast('生命过低，无法进行猩红血祭！');
                return;
            }
            this._hp -= this._maxHp * costRatio;
            altar.opened = true;
            if (altar.sprNode && altar.sprNode.isValid) altar.sprNode.active = false;
            this._shakeTimer = 0.3;
            this.spawnFloatingText(altar.x, altar.y - 68, '🩸血祭回应！', '#ff3b4e');
            const altarRedRate = (0.045 + this._chapter.id * 0.006) * (this._isNightmare ? 1.45 : 1) * (this._isCoopPreview ? 1.15 : 1) * (1 + this._codexRedRatePct);
            this.dropLoot(altar.x, altar.y, Math.random() < altarRedRate ? this.pickChapterBigRed() : getChapterLootByRarity(this._chapter.id, 'gold'));
            this.refreshHud();
            this._onToast(`血祭 · 消耗 ${Math.round(costRatio * 100)}% 生命，获得秘宝与一次三选一`);
            this.triggerLevelUpChoice();
            return;
        }

        const ward = this.findNearWard(86);
        if (ward) {
            if (ward.sealed) {
                if (this._runestones > 0) {
                    this._runestones -= 1;
                    ward.sealed = false;
                    if (ward.horizontal) ward.shattered = true;
                    this._onToast('已消耗 1 枚符石 · 密藏解封');
                } else {
                    this._onToast('🩸 古神封印无法强穿，请先寻找【秘境符石】！');
                }
                return;
            }
            if (ward.hp < ward.maxHp || ward.shattered) {
                if (this._manaDust < 15) {
                    this._onToast('奥术魔尘不足 15');
                    return;
                }
                this._manaDust -= 15;
                ward.shattered = false;
                const gain = Math.min(ward.maxHp - ward.hp, Math.round(115 * this._wardMult));
                ward.hp = Math.min(ward.maxHp, ward.hp + gain); GameSfx.wardCast();
                this.spawnFloatingText(ward.x, ward.y - 76, `🔮结界+${Math.round(gain)}`, '#d8b4fe');
                if (this._wardHeal && this._hp < this._maxHp) {
                    const heal = Math.min(this._maxHp - this._hp, this._maxHp * 0.12);
                    this._hp += heal;
                    if (Math.round(heal)) this.spawnFloatingText(this._px, this._py - 110, '注魔回血 +' + Math.round(heal), '#86efac');
                }
                this.refreshHud();
                return;
            }
            this._onToast('符文结界已满溢，撞击的魔怪将受到奥术反伤！');
            return;
        }

        if (!fromKeyboard) {
            this.openBagModal();
        }
    }

    private openPauseModal(): void {
        if (this._ended || this._modalRoot.children.length > 0) return;
        this._paused = true;
        const modal = createModalBackdrop(this._modalRoot, 'PauseModal');
        const panel = createUINode('PausePanel',modal,614,688);
        drawBox(panel,'#191429',254,'#c79963',3,22);
        nightPanel(panel);
        ink(panel,'暂停探索',0,268,39,300);
        const sound=action(panel,'Sound',132,76,214,268,()=>{
            GameSfx.toggle();
            soundText.string=GameSfx.enabled?'音效 开':'音效 关';
            if(GameSfx.enabled)GameSfx.loot();
        });
        drawBox(sound,'#34223b',245,'#ad865b',2,19);
        const soundText=ink(sound,GameSfx.enabled?'音效 开':'音效 关',0,0,22,119,'#ffdc9b','sans');
        const depth=this.getDepthTier(this._currentRoomDepth);
        const tier=depth.tier>1?' · '+depth.tag.replace(/^[🔥💎]/u,''):'';
        ink(panel,this._chapter.name+' · '+this._currentRoomName+tier,0,202,23,562,'#dbc5ad','sans');
        // 先脱离弹窗层，切换地图或背包不恢复战斗。
        const open=(id:string,title:string,hint:string,x:number,show:()=>void)=>{
            const link=action(panel,id,252,196,x,59,()=>{
                modal.removeFromParent();
                modal.destroy();
                show();
            });
            drawBox(link,'#32233c',247,'#ab825b',2,15);
            crest(link,id,86,0,43);
            ink(link,title,0,-21,27,228);
            ink(link,hint,0,-63,20,238,'#f1c686','sans');
        };
        open('compass','地牢地图','查看路线与传送',-135,()=>this.openDungeonMapModal());
        open('safe','探险背包','估值 '+this._bag.getTotalValue().toLocaleString()+' 金',135,()=>this.openBagModal());
        const back=action(panel,'ResumePause',482,94,0,-112,()=>{modal.destroy();this._paused=false});
        enamel(back,482,94,true);
        ink(back,'继续探索',0,0,32,402);
        createButton('放弃本局',panel,298,71,0,-227,()=>{
            modal.destroy();
            this.finishBattle(false,'主动放弃探索');
        },'#3b1c2f','#9d5b61','#ffc4b8',24);
        const safe=this._bag.items.filter(i=>i.inSafeBox).length;
        ink(panel,'放弃不计试炼 · 魔匣保留 '+safe+' 件，遗失 '+(this._bag.items.length-safe)+' 件',0,-299,22,568,'#e3c7bc','sans');
    }

    private canPickUpFromBag(gl: GroundLootEntity): boolean {
        return Math.abs(gl.x - this._px) <= 135 && Math.abs(gl.y - this._py) <= 52 &&
            !this.isPathBlockedBySealedWard(this._px, this._py - 24, gl.x, gl.y - 16) &&
            this.hasLineOfSight(this._px, this._py - 24, gl.x, gl.y - 16);
    }

    private openBagModal(): void {
        if (this._ended || this._modalRoot.children.length > 0) return;
        this._paused = true;
        if (SaveManager.inst.data.onboardingStep === 2) {
            const ob = SaveManager.inst.advanceOnboarding(3);
            if (ob.rewardMsg) this._onToast(ob.rewardMsg);
        }
        const nearby = this._groundLoots
            .filter(gl => this.canPickUpFromBag(gl))
            .sort((a, b) => getLootById(b.lootId).value - getLootById(a.lootId).value)
            .map(gl => ({ id: gl.id, lootId: gl.lootId, noAuto: gl.noAuto }));
        BattleOverlays.showBagModal(
            this._modalRoot,
            this._bag,
            this._weapons.map(w => w.id),
            () => {
                this._paused = false;
                this._invulnTimer = Math.max(this._invulnTimer, 0.85);
                this._fullBagToastCd = 0;
                this.refreshHud();
            },
            (inst, wid) => this.executeInMatchFusion(inst, wid),
            msg => this._onToast(msg),
            nearby,
            lootId => {
                const gl = this.dropLoot(this._px + (Math.random() - 0.5) * 32, this._py, lootId, true);
                this.refreshHud();
                return { id: gl.id, lootId: gl.lootId, noAuto: gl.noAuto };
            },
            groundId => {
                const idx = this._groundLoots.findIndex(g => g.id === groundId);
                if (idx >= 0) {
                    const gl = this._groundLoots[idx];
                    if (gl.sprNode && gl.sprNode.isValid) gl.sprNode.destroy();
                    this._groundLoots.splice(idx, 1);
                }
                this.refreshHud();
            },
            inst => {
                // 首章仅在首拾双选接管时退出背包，重复拾取和跳过引导都继续暂停。
                if (this.onPickupBigRed(inst)) return true;
                if (this._chapter.id === 1) return false;
                this._paused = false;
                return true;
            },
            this._chapter.conquestGoldGoal,
            this._bonusGold,
            !!this._forestArt,
        );
    }

    /** 返回本次拾取是否打开了首拾双选。 */
    private onPickupBigRed(picked: BagItemInstance): boolean {
        // 一键入匣可能重排并重建物品对象，以 UID 读取最终保护位置。
        const inst = this._bag.items.find(item => item.uid === picked.uid);
        if (!inst) return false;
        GameSfx.bigRed();
        const cfg = getLootById(inst.lootId);
        const eqIds = this._weapons.map(w => w.id);
        let matchWid: string | null = null;
        if (cfg.fuseWeaponId === 'ALL' && eqIds.length > 0) matchWid = eqIds[0];
        else if (cfg.fuseWeaponId && eqIds.indexOf(cfg.fuseWeaponId) !== -1) matchWid = cfg.fuseWeaponId;

        const targetName =
            cfg.fuseWeaponId && cfg.fuseWeaponId !== 'ALL'
                ? getWeaponById(cfg.fuseWeaponId).name
                : this._weapons[0]?.cfg.name || '任意魔器';

        const save = SaveManager.inst.data;
        if (cfg.id === 'red_tree_heart' && !save.tutorialHeartClaimed) {
            save.tutorialHeartClaimed = true;
            SaveManager.inst.save();
        }
        const limit = matchWid ? '' : BattleOverlays.treeHeartFusionLimit(cfg.id, eqIds.length);
        const hint = (inst.inSafeBox ? '魔匣已保护' : '背包内未保护') + ' · ' +
            (matchWid ? '可在背包融合' : limit || '装备' + targetName + '后可融合');
        if (!save.hasSeenBigRedTutorial && !save.onboardingDismissed) {
            save.hasSeenBigRedTutorial = true;
            SaveManager.inst.save();
            this._paused = true;
            BattleOverlays.showBigRedTutorialModal(
                this._modalRoot, inst.lootId, matchWid, inst.inSafeBox, targetName,
                () => { if (matchWid) this.executeInMatchFusion(inst, matchWid); },
                () => {
                    this._paused = false;
                    this._onToast(hint);
                },
                limit, !!this._forestArt,
            );
            return true;
        }
        this._onToast(hint);
        return false;
    }

    private executeInMatchFusion(inst: BagItemInstance, weaponId: string): void {
        const redCfg = getLootById(inst.lootId);
        const rw = this._weapons.find(w => w.id === weaponId);
        if (!rw || !this._bag.items.includes(inst)) { this._paused = false; return; }
        this._paused = true;
        this._guide.fused = true;
        this._bag.removeItem(inst.uid);
        const hadGodForge = (SaveManager.inst.data.weaponGodForge[weaponId] || 0) > 0;
        rw.isSuper = true;
        rw.isMythicAwakened = true;
        if (hadGodForge) {
            rw.isOverloaded = true; rw.damageMult += 2.3; rw.speedMult += 0.6; rw.extraCount += 2; this._extractSpeedMult += 1.5;
        } else {
            rw.damageMult += 1.7; rw.speedMult += 0.35; rw.extraCount += 1;
        }

        EpicFusionCinematic.play(this._modalRoot, {
            redCfg,
            weaponCfg: rw.cfg,
            modeTitle: hadGodForge ? '🔥 禁忌超载 · 灭世形态降临！' : '🔥 战地献祭 · 暗黑神话觉醒！',
            subTitle: rw.cfg.mythicSkillDesc,
            accentHex: '#ff3352',
            onDone: () => {
                this._paused = false;
                this._shakeTimer = 0.55;
                this._slashes.push({ x: this._px, y: this._py - 28, radius: 340, dir: this._faceDir, full: true, colorHex: '#ff3b4e', life: 0.6, maxLife: 0.6 });
                for (const e of [...this._enemies]) {
                    if (Math.hypot(e.x - this._px, e.y - this._py) <= 340) this.damageEnemy(e, 850, '#ff3b4e');
                }
                this._onToast(hadGodForge ? `🔥 禁忌超载！【${rw.cfg.mythicName}】横扫全殿！` : `🔥 融合觉醒！【${rw.cfg.mythicName}】战力暴涨！`);
                this.refreshHud();
            },
        });
    }

    private useConsumable(slotIndex: number): void {
        if (this._paused || this._ended) return;
        const cid = SaveManager.inst.data.equippedConsumables[slotIndex];
        if (!cid) return;
        if (this._consumableCds[slotIndex] > 0) { this._onToast(`冷却中 (${(Math.ceil(this._consumableCds[slotIndex]*10)/10).toFixed(1)}s)`); return; }
        const own = SaveManager.inst.data.consumables[cid] || 0;
        if (own <= 0) { this._onToast('库存不足，请回学院炼金工坊合成'); return; }
        const cfg = getConsumableById(cid);
        SaveManager.inst.data.consumables[cid] = own - 1;
        SaveManager.inst.save();
        this._consumableCds[slotIndex] = cfg.cooldown;

        if (cid === 'item_heal') { this._hp = Math.min(this._maxHp, this._hp + this._maxHp * 0.4); this._onToast('🧪 精灵甘露：生命恢复 40%！'); }
        else if (cid === 'item_smoke') { this._smokeTimer = this._stealthTimer = 5.0; this._onToast('💨 暗影隐雾：5秒隐身加速，免疫监控魔眼！'); }
        else if (cid === 'item_ward' || cid === 'item_torch') {
            this._manaDust += 120; GameSfx.wardCast();
            const nw = this.findNearWard(160);
            if (nw && !nw.sealed) { nw.shattered = false; nw.hp = nw.maxHp; }
            this._onToast('🔮 结界圣石：奥术魔尘 +120 并注满附近符文结界！');
        } else if (cid === 'item_escape') {
            this._escapeScrollTimer = SCROLL_SECONDS;
            this._onToast('归途卷轴 · 存活 2.5 秒后撤离');
        }
        this.refreshHud();
    }

    // ==================== 核心帧循环 ====================
    protected update(dt: number): void {
        if (this._ended) return;
        this._timeAcc += dt;
        if (!this._paused) {
            if (this._hitStopTimer > 0) this._hitStopTimer -= dt;
            else this.stepBattle(Math.min(0.05, dt));
        }
        this.renderBiomeWorld();
        // 只对 HUD 缩略图限频，打开地图时仍即时重绘。
        if (!this._forestArt || this._timeAcc>=this._nextMapPaint) {
            this.drawDungeonMapToGfx(this._minimapGfx, 170, 96, false);
            this._nextMapPaint=this._timeAcc+1/15;
        }
    }

    private getBigRedCarryState() {
        const st = { count: 0, regen: 0, spdMult: 1, monSpdAdd: 0, luckAdd: 0, xpMult: 1, killGold: 0, dmgMult: 1, labels: [] as string[] };
        const seen: Record<string, boolean> = {};
        for (const it of this._bag.items) {
            const c = getLootById(it.lootId);
            if (!c.isBigRed || seen[c.id]) continue;
            seen[c.id] = true;
            st.count += 1;
            if (c.id === 'red_tree_heart') { st.regen += 8; st.spdMult *= 0.95; st.labels.push('树心 +8血/秒 移速-5%'); }
            else if (c.id === 'red_dragon_egg') { st.monSpdAdd += 0.12; st.luckAdd += 0.2; st.labels.push('龙蛋 开箱增运/怪加速'); }
            else if (c.id === 'red_forbidden_tome' || c.id === 'red_abyss_crown' || c.id === 'red_dracula_grail') { st.monSpdAdd += 0.1; st.xpMult += 0.25; st.labels.push('经验+25%/怪加速'); }
            else if (c.id === 'red_philosopher_stone' || c.id === 'red_dwarf_heart' || c.id === 'red_genesis_core' || c.id === 'red_night_sovereign_seal') { st.killGold += Math.round(60 * this._chapter.id); st.labels.push('击杀加金'); }
            else if (c.id === 'red_tide_tear' || c.id === 'red_seraph_wing' || c.id === 'red_frost_crystal') { st.dmgMult *= 0.86; st.labels.push('神佑减伤14%'); }
            else if (c.id === 'red_fallen_halo') { st.monSpdAdd += 0.12; st.luckAdd += 0.18; st.labels.push('圣环 开箱增运/怪加速'); }
            else if (c.id === 'red_chrono_astrolabe') { st.spdMult *= 1.10; st.labels.push('星盘+10%速'); }
        }
        return st;
    }

    private getTimeWaveInfo() {
        const p = Math.max(0, Math.min(1, 1 - this._remainSec / Math.max(1, this._chapter.durationSec)));
        const stage = p < 0.25 ? 1 : p < 0.55 ? 2 : p < 0.80 ? 3 : 4;
        const names = ['潜行', '警戒', '苏醒', '狂潮'];
        const icons = ['🌑', '⚠️', '🔥', '🔴'];
        return {
            p, stage, name: names[stage - 1], icon: icons[stage - 1],
            hpScale: 0.95 + p * 1.55 + p * p * 1.05,
            dmgScale: 1.00 + p * 0.85,
            spdScale: 1.04 + p * 0.40,
            spawnCd: Math.max(2.2, 5.2 - p * 3.0),
            nearCap: Math.round(5 + p * 7),
            maxMob: Math.round(25 + this._chapter.id + p * 13),
            eliteRate: 0.16 + p * 0.34,
        };
    }

    private getDepthTier(depth = 0) {
        if (depth >= 6) return { tier: 3, tag: '🔥极深禁域(红×1.8/金×1.5)', shortTag: '🔥极深', redMult: 1.80, goldMult: 1.50 };
        if (depth >= 3) return { tier: 2, tag: '💎中层富矿(金×1.1)', shortTag: '💎中层', redMult: 1.00, goldMult: 1.10 };
        return { tier: 1, tag: '🌑浅层外域', shortTag: '🌑浅层', redMult: 0.55, goldMult: 0.85 };
    }

    private awakenExtractGates(reason: string): void {
        if (this._gateCharged) return;
        this._gateCharged = true;
        this.spawnFloatingText(this._px, this._py - 88, '🌌 归途星门已唤醒!', '#34d399');
        this._onToast(`${reason} · 星门已唤醒`);
    }

    private awakenChapterBoss(reason: string): void {
        if (this._bossSpawned || !this._bossRoom) return;
        this._bossSpawned = true;
        this._bossRoom.visited = true;
        this.spawnEnemyAt('boss', this._bossRoom.cx, this._bossRoom.floorY);
        this._shakeTimer = 0.35;
        this._onToast(`${reason} · 领主现身${this._bossRoom.name}`);
    }

    private spawnArenaWave(rm: BiomeRoom, waveIdx: number): void {
        const spawnIn = (kind: EnemyEntity['kind'], frac: number) => {
            const sx = (rm.tx + 1.3 + frac * Math.max(1, rm.tw - 2.6)) * DC_TILE;
            this.spawnEnemyAt(kind, sx, rm.floorY);
        };
        if (waveIdx === 1) {
            spawnIn('normal', 0.18); spawnIn('variant', 0.50); spawnIn('normal', 0.82);
        } else if (waveIdx === 2) {
            spawnIn('variant', 0.20); spawnIn('normal', 0.52); spawnIn('variant', 0.82);
            this.spawnFloatingText(rm.cx, rm.floorY - 90, '⚔️ 角斗厅第 2 波!', '#fb923c');
        } else if (waveIdx === 3) {
            spawnIn('elite', 0.25); spawnIn('variant', 0.78);
            this.spawnFloatingText(rm.cx, rm.floorY - 90, '🔥 角斗厅最终波·精英现身!', '#ff3352');
        }
        this._shakeTimer = 0.18;
    }

    private startArenaTrial(pr: PropEntity): void {
        if (this._arenaTrial) return;
        const rm = this._rooms[pr.roomId];
        if (!rm) return;
        pr.opened = true;
        this._arenaTrial = { roomId: rm.id, propId: pr.id, x: pr.x, y: pr.y, timer: 28, duration: 28, wave: 1 };
        this._shakeTimer = 0.3;
        this.spawnArenaWave(rm, 1);
        this.spawnFloatingText(pr.x, pr.y - 82, '⚔️ 血封角斗厅开启!', '#ff4d6d');
        this._onToast('⚔️ 血封角斗厅已封锁！坚守 28 秒（或清光 3 波魔怪）赢取高红圣匣 + 三选一！');
    }

    private completeArenaTrial(): void {
        if (!this._arenaTrial) return;
        const tr = this._arenaTrial;
        this._arenaTrial = null;
        this._manaDust += Math.round(100 * this._bloodlineGoldDustMult);
        this.addProp({ id: this._nextId++, x: tr.x, y: tr.y, roomId: tr.roomId, kind: 'golden_reliquary', opened: false, prog: 0, dur: 0.45, highRed: true });
        this._shakeTimer = 0.28;
        this._slashes.push({ x: tr.x, y: tr.y - 30, radius: 190, dir: 1, full: true, colorHex: '#fde047', life: 0.45, maxLife: 0.45 });
        this.spawnFloatingText(tr.x, tr.y - 90, '🏆 角斗厅胜利·高红圣匣降临!', '#fde047');
        this.awakenExtractGates('血封角斗厅通关');
        this._onToast('🏆 血封角斗厅胜利！+100 魔尘、高红黄金圣匣降临，并获 1 次三选一！');
        this.triggerLevelUpChoice();
    }

    private stepBattle(dt: number): void {
        if (this._forestArt) this._forestArt.clock+=dt;
        this._remainSec -= dt;
        this._orbitAngle += dt * 4.2;
        if (this._invulnTimer > 0) this._invulnTimer -= dt;
        if (this._stealthTimer > 0) this._stealthTimer -= dt;
        if (this._smokeTimer > 0) this._smokeTimer -= dt;
        if (this._slowTimer > 0) this._slowTimer -= dt;
        if (this._curseBuffTimer > 0) this._curseBuffTimer -= dt;
        if (this._dashCd > 0) this._dashCd -= dt;
        for (const cw of this._crackedWalls) {
            if (cw.hitFlash > 0) cw.hitFlash -= dt;
            if (cw.hitCd > 0) cw.hitCd -= dt;
        }
        if (this._dashTimer > 0) this._dashTimer -= dt;
        if (this._swingAnim > 0) this._swingAnim -= dt;
        if (this._shakeTimer > 0) this._shakeTimer -= dt;
        if (this._fullBagToastCd > 0) this._fullBagToastCd -= dt;
        if (this._coyote > 0) this._coyote -= dt;
        if (this._jumpBuf > 0) this._jumpBuf -= dt;
        if (this._dropTimer > 0) this._dropTimer -= dt;
        // 按本步实际覆盖时长折算，避免 20/30/60 帧结束边界整帧跳变。
        const enemyDt = dt - Math.min(dt, this._bulletTime) * (1 - BULLET_SCALE);
        this._bulletTime = Math.max(0, this._bulletTime - dt);
        if (this._perfectDodgeCd > 0) this._perfectDodgeCd -= dt;
        if (this._nextCritTimer > 0) this._nextCritTimer -= dt;
        if (this._synOrbitCd > 0) this._synOrbitCd -= dt;
        if (this._gateHintCd > 0) this._gateHintCd -= dt;
        if (this._blShadowHaste > 0) this._blShadowHaste -= dt;
        if (this._blFuryTimer > 0) {
            this._blFuryTimer -= dt;
            if (this._blFuryTimer <= 0) this._blFuryStacks = 0;
        }
        if (this._bloodlineKey === 'extract_shield' && !this._blPaladinShield) {
            const chgRate = (this._extractProgress > 0 || this._ambush.active) ? 2.0 : 1.0;
            this._blPaladinCd -= dt * chgRate;
            if (this._blPaladinCd <= 0) {
                this._blPaladinShield = true; this._blPaladinCd = 0;
                this.spawnFloatingText(this._px, this._py - 68, '🛡️圣光护盾就绪!', '#fde047');
            }
        }
        if (this._bloodlineKey === 'greed_fortune') {
            this._blRadarTimer -= dt;
            if (this._blRadarTimer <= 0) {
                this._blRadarTimer = 10.0;
                this._slashes.push({ x: this._px, y: this._py - 28, radius: 210, dir: 1, full: true, colorHex: '#34d399', life: 0.5, maxLife: 0.5 });
                this.spawnFloatingText(this._px, this._py - 70, '⚗️秘宝雷达共鸣!', '#6ee7b7');
            }
        }
        for (let i = 0; i < 3; i++) if (this._consumableCds[i] > 0) this._consumableCds[i] -= dt;

        if (this._escapeScrollTimer > 0) {
            this._escapeScrollTimer -= dt;
            if (this._escapeScrollTimer <= 0) {
                this.finishBattle(true, '归途卷轴 · 安全撤离');
                return;
            }
        }

        const wv = this.getTimeWaveInfo();
        if (wv.stage > this._lastWaveStage) {
            this._lastWaveStage = wv.stage;
            if (wv.stage === 2) {
                this._onToast('⚠️ 第2波·警戒期：魔怪血量与攻势开始攀升！');
                if (!this._gateCharged) this.awakenExtractGates('进入第2波警戒期');
            }
            else if (wv.stage === 3) this._onToast('🔥 第3波·深渊苏醒：石像鬼精英高频出没！');
            else if (wv.stage === 4) {
                this._bloodMoonTriggered = true;
                this._monsterSpeedMult += 0.16;
                this._onToast('🔴 终末【血月狂潮】！速用传送石碑归星门！');
            }
        }
        if (!this._hunterSpawned && wv.p >= 0.36) {
            this._hunterSpawned = true;
            const hRm = this._rooms.find(r => r.visited && r.role !== 'start' && Math.hypot(r.cx - this._px, r.cy - this._py) > 360) || this._rooms[Math.min(this._rooms.length - 1, 3)];
            this.spawnEnemyAt('hunter', hRm.cx, hRm.floorY);
            this._onToast('⚠️ 【猩红堕落猎人】已侵入地牢！');
        }
        if (!this._bossSpawned && wv.p >= 0.68 && this._bossRoom) {
            this.awakenChapterBoss('深渊裂隙共鸣强行破印');
        }
        if (this._remainSec <= 0) {
            this.finishBattle(false, '深渊裂隙坍缩，未能及时返回归途星门！');
            return;
        }

        // 2D 平台动作物理
        let dir = 0;
        if (this._moveLeft || this._keysPressed[KeyCode.KEY_A] || this._keysPressed[KeyCode.ARROW_LEFT]) dir -= 1;
        if (this._moveRight || this._keysPressed[KeyCode.KEY_D] || this._keysPressed[KeyCode.ARROW_RIGHT]) dir += 1;
        if (dir !== 0) {
            this._faceDir = dir;
            if (this._onGround) this._walkPhase += dt * 11;
        }

        // 第 9–12 章专属周期【暗黑秘境异象】（每 42s 触发 10s）
        if (this._chapter.id >= 9) {
            if (this._biomeEventActive > 0) {
                this._biomeEventActive -= dt;
                if (this._biomeEventKind === 'holy_rain') {
                    this._holyRainTick -= dt;
                    if (this._holyRainTick <= 0) {
                        this._holyRainTick = 1.8;
                        const rx = this._px + (Math.random() - 0.5) * 260;
                        this._slashes.push({ x: rx, y: this._py - 32, radius: 46, dir: 1, full: true, colorHex: '#facc15', life: 0.45, maxLife: 0.45 });
                        if (Math.abs(this._px - rx) < 38) {
                            this.damagePlayer(Math.round(85 * (1 + (this._chapter.id - 8) * 0.15)), '天罚圣光雨');
                        } else {
                            this._manaDust += 20;
                            this.spawnFloatingText(this._px, this._py - 68, '✨闪避圣光 +20魔尘', '#fde047');
                        }
                    }
                }
                if (this._biomeEventActive <= 0) {
                    this._biomeEventKind = '';
                    this._onToast('🌌 秘境异象暂歇，深渊重归寂静...');
                }
            } else {
                this._biomeEventTimer -= dt;
                if (this._biomeEventTimer <= 0) {
                    this._biomeEventTimer = 42;
                    this._biomeEventActive = 10;
                    this._holyRainTick = 0.8;
                    if (this._chapter.id === 9) { this._biomeEventKind = 'blizzard'; this._onToast('❄️ 【极寒暴风雪】降临 10s！地面略滑，击杀魔怪掉金 +35%！'); }
                    else if (this._chapter.id === 10) { this._biomeEventKind = 'holy_rain'; this._onToast('☀️ 【天罚圣光雨】降临 10s！走位躲避光柱可汲取魔尘！'); }
                    else if (this._chapter.id === 11) { this._biomeEventKind = 'low_grav'; this._onToast('🌌 【低重力星潮】降临 10s！重力降至 0.62×，尽情飞跃殿堂！'); }
                    else { this._biomeEventKind = 'blood_eclipse'; this._onToast('🌑 【永夜血蚀】降临 10s！全图怪狂暴，玩家全武器增伤 +25%！'); }
                }
            }
        }

        const carry = this.getBigRedCarryState();
        if (carry.regen > 0 && this._hp < this._maxHp) this._hp = Math.min(this._maxHp, this._hp + carry.regen * dt);
        const daggerBoost = this._weapons.some(w => w.id === 'dagger_shadow' && w.isMythicAwakened) ? 1.15 : 1;
        const curseSpdBoost = this._curseBuffTimer > 0 ? 1.12 : 1;
        const blizzardMult = this._biomeEventKind === 'blizzard' && this._onGround ? 0.84 : 1;
        const shadowHasteMult = this._blShadowHaste > 0 ? 1.25 : 1;
        const furySpdMult = 1 + this._blFuryStacks * 0.04;
        const hoarderB = this.getHoarderBonus();
        const dashSpdMult = this._dashTimer > 0 ? (this._bloodlineKey === 'astral_extract' ? 3.05 : 2.35) : 1;
        const spd = this._baseSpeed * carry.spdMult * daggerBoost * curseSpdBoost * blizzardMult * shadowHasteMult * furySpdMult * hoarderB.spd * ((this._slowTimer > 0 && !this._immuneSlow) ? 0.58 : 1) * (this._stealthTimer > 0 ? 1.28 : 1) * dashSpdMult;

        const pEnt = { x: this._px, y: this._py, vy: this._vy, onGround: this._onGround };
        if (dir !== 0 || this._dashTimer > 0) {
            this.moveEntityX(pEnt, (this._dashTimer > 0 ? this._faceDir : dir) * spd * dt, 13, 48, false);
        }
        const effGrav = this._biomeEventKind === 'low_grav' ? GRAV * 0.62 : GRAV;
        pEnt.vy = this._dashTimer > 0 ? 0 : Math.min(720, pEnt.vy + effGrav * dt);
        const ignorePlat = this._dropTimer > 0 || !!this._keysPressed[KeyCode.KEY_S] || !!this._keysPressed[KeyCode.ARROW_DOWN];
        this.moveEntityY(pEnt, pEnt.vy * dt, 13, 48, ignorePlat);
        if (!this._onGround && pEnt.onGround && this._vy>150) this._forestArt?.burst(pEnt.x,pEnt.y,'#e3c38e',19);
        this._px = pEnt.x; this._py = pEnt.y; this._vy = pEnt.vy; this._onGround = pEnt.onGround;
        if (this._arenaTrial) {
            const trRm = this._rooms[this._arenaTrial.roomId];
            if (trRm) {
                const minX = (trRm.tx + 0.45) * DC_TILE;
                const maxX = (trRm.tx + trRm.tw - 0.45) * DC_TILE;
                const minY = (trRm.ty + 1.2) * DC_TILE;
                const maxY = trRm.floorY;
                this._px = Math.max(minX, Math.min(maxX, this._px));
                this._py = Math.max(minY, Math.min(maxY, this._py));
                this._arenaTrial.timer -= dt;
                const elapsed = this._arenaTrial.duration - this._arenaTrial.timer;
                if (this._arenaTrial.wave < 2 && elapsed >= 9) { this._arenaTrial.wave = 2; this.spawnArenaWave(trRm, 2); }
                if (this._arenaTrial.wave < 3 && elapsed >= 18) { this._arenaTrial.wave = 3; this.spawnArenaWave(trRm, 3); }
                const aliveInRoom = this._enemies.some(e => e.x >= minX - 20 && e.x <= maxX + 20 && e.y >= minY - 20 && e.y <= maxY + 30);
                if (this._arenaTrial.timer <= 0 || (this._arenaTrial.wave >= 3 && !aliveInRoom)) {
                    this.completeArenaTrial();
                }
            }
        }
        if (this._onGround) { this._coyote = 0.12; this._jumpsLeft = 2; }
        if (this._jumpBuf > 0) this.executeJumpIfReady();

        const curRm = this.roomAtPos(this._px, this._py);
        if (curRm) { curRm.visited = true; this._currentRoomName = curRm.name; this._currentRoomDepth = curRm.depth || 0; }
        for (const rm of this._rooms) {
            if (!rm.visited && this._px >= rm.tx * DC_TILE - 70 && this._px <= (rm.tx + rm.tw) * DC_TILE + 70 && this._py >= rm.ty * DC_TILE - 70 && this._py <= (rm.ty + rm.th) * DC_TILE + 70) {
                rm.visited = true;
            }
        }
        for (const r of this._runes) {
            if (!r.active && Math.hypot(r.x - this._px, r.y - this._py) < 62) {
                this.activateRune(r);
            }
        }

        this._camX += (this._px + this._faceDir * 28 - this._camX) * Math.min(1, dt * 7.5);
        this._camY += (this._py - 46 - this._camY) * Math.min(1, dt * 6.5);

        this.updateTraps(dt);
        if (this._ended) return;
        this.updateAlly(dt);
        this.updateWeapons(dt);
        this.updateProjectiles(dt, enemyDt);
        this.updateEnemies(dt, enemyDt);
        if (this._ended) return;
        this.updatePropsAndLoots(dt);

        // 全图 3 处撤离点（携大红触发 8–12 秒星门伏击战！）
        const spawnAmbushWave = (waveIdx: number) => {
            const gx = this._ambush.gateX;
            const gy = this._ambush.gateY;
            const spawnNear = (kind: EnemyEntity['kind'], offX: number) => {
                let sx = Math.max(DC_TILE * 2 + 20, Math.min(DC_WORLD_W - DC_TILE * 2 - 20, gx + offX));
                if (this.isSolid(Math.floor(sx / DC_TILE), Math.floor((gy - 24) / DC_TILE))) sx = gx - offX * 0.6;
                this.spawnEnemyAt(kind, sx, gy);
            };
            if (waveIdx === 1) {
                spawnNear('normal', -155); spawnNear('normal', -115); spawnNear('variant', 155);
                this.spawnFloatingText(gx, gy - 118, '🚨 伏击第1波袭来!', '#ff4d6d');
            } else if (waveIdx === 2) {
                spawnNear('variant', -170); spawnNear('variant', 120); spawnNear('elite', 165);
                this.spawnFloatingText(gx, gy - 118, '🔥 伏击第2波·精英现身!', '#fb923c');
            } else if (waveIdx === 3) {
                spawnNear(this._chapter.id >= 2 ? 'hunter' : 'elite', -160); spawnNear('variant', 160); spawnNear('normal', 110);
                this.spawnFloatingText(gx, gy - 118, '🔴 最终截杀·守住星门!', '#ff3352');
            }
            this._shakeTimer = 0.22;
        };

        const gateIdx = this._extractGates.findIndex(g => Math.abs(this._px - g.x) < 58 && Math.abs(this._py - g.y) <= 36);
        const nearGate = gateIdx >= 0 ? this._extractGates[gateIdx] : null;
        const startGateAmbush = (idx: number, gate: BiomeExtractGate) => {
            const baseDur = Math.min(14, Math.max(9, 9 + Math.floor(this._chapter.id * 0.6) + (carry.count > 1 ? 1 : 0)));
            const effDur = Math.max(6.5, baseDur / this._extractSpeedMult);
            this._ambush = {
                active: true,
                gateIdx: idx,
                gateX: gate.x,
                gateY: gate.y,
                gateName: gate.name,
                duration: effDur,
                wavesSpawned: 0,
                clearedGateIdxs: this._ambush.clearedGateIdxs,
            };
            this._extractProgress = 0.05;
            this._shakeTimer = 0.42;
            this._slashes.push({ x: gate.x, y: gate.y - 36, radius: 140, dir: 1, full: true, colorHex: '#ff3352', life: 0.5, maxLife: 0.5 });
            this._onToast(`携红伏击 · 在${gate.name}守住红圈 ${effDur.toFixed(1)} 秒`);
        };

        // 若已触发一处星门后改去其他任意撤离点，立刻解除原星门锁定并无缝切换至当前星门！
        if (this._ambush.active && nearGate && gateIdx !== this._ambush.gateIdx && this._gateCharged && this._bag.items.length > 0) {
            if (carry.count > 0 && this._ambush.clearedGateIdxs.indexOf(gateIdx) === -1) {
                startGateAmbush(gateIdx, nearGate);
            } else {
                this._ambush.active = false;
                this._ambush.gateIdx = -1;
                this._extractProgress = 0;
                this._onToast(`🌌 已切换至【${nearGate.name}】开启撤离读条！`);
            }
        }

        if (this._ambush.active) {
            const distToAmbush = Math.hypot(this._px - this._ambush.gateX, this._py - this._ambush.gateY);
            const inZone = distToAmbush <= 122;
            if (inZone) {
                this._extractProgress += dt;
                const ratio = this._extractProgress / this._ambush.duration;
                if (this._ambush.wavesSpawned < 1 && ratio >= 0.04) { this._ambush.wavesSpawned = 1; spawnAmbushWave(1); }
                if (this._ambush.wavesSpawned < 2 && ratio >= 0.36) { this._ambush.wavesSpawned = 2; spawnAmbushWave(2); }
                if (this._ambush.wavesSpawned < 3 && ratio >= 0.70) { this._ambush.wavesSpawned = 3; spawnAmbushWave(3); }
                if (this._extractProgress >= this._ambush.duration) {
                    this._ambush.active = false;
                    this._ambush.clearedGateIdxs.push(this._ambush.gateIdx);
                    const ambushBonus = Math.round(this._bag.getTotalValue() * 0.15);
                    this._bonusGold += ambushBonus;
                    this.finishBattle(true, `击退伏击 · 含守门赏金 +${ambushBonus.toLocaleString()} 金`);
                    return;
                }
            } else {
                this._extractProgress = Math.max(0, this._extractProgress - dt * 0.45);
                if (this._extractProgress <= 0 && distToAmbush > 220) {
                    const prevName = this._ambush.gateName;
                    this._ambush.active = false;
                    this._ambush.gateIdx = -1;
                    this._onToast(`已离开${prevName} · 可前往其他星门`);
                }
            }
        } else {
            if (nearGate && !this._gateCharged) {
                this._extractProgress = 0;
                if (this._gateHintCd <= 0) {
                    this._gateHintCd = 3.2;
                    this._onToast(`唤醒星门 · 野外石碑 ${this._wildRunesLit}/2、击败精英或坚持到第 2 波`);
                }
            } else if (nearGate && this._bag.items.length > 0) {
                if (carry.count > 0 && this._ambush.clearedGateIdxs.indexOf(gateIdx) === -1) {
                    startGateAmbush(gateIdx, nearGate);
                } else {
                    const need = this._chapter.extractSec / this._extractSpeedMult;
                    this._extractProgress += dt;
                    if (this._extractProgress >= need) {
                        this.finishBattle(true, `${nearGate.name} · 星门撤离`);
                        return;
                    }
                }
            } else {
                this._extractProgress = Math.max(0, this._extractProgress - dt * 1.5);
            }
        }

        this.refreshHud();
    }

    private updateTraps(dt: number): void {
        const trapScale = 1 + (this._chapter.id - 1) * 0.22;
        for (const tr of this._traps) {
            if (tr.kind === 'dragon_vent') {
                tr.phase = (tr.phase + dt) % tr.cycle;
                if (tr.phase > tr.cycle - 1.25) {
                    if (Math.abs(this._px - tr.x) < 26 && this._py <= tr.y + 8 && this._py >= tr.y - 120) {
                        this.damagePlayer(Math.round(96 * trapScale), '龙息熔岩喷口');
                    }
                    for (const e of [...this._enemies]) {
                        if (Math.abs(e.x - tr.x) < 30 && Math.abs(e.y - tr.y) < 95 && Math.random() < 0.25) {
                            this.damageEnemy(e, Math.max(30, e.maxHp * 0.08), '#fb923c', 'environment');
                        }
                    }
                }
            } else if (tr.kind === 'watcher_eye') {
                tr.angle = Math.sin(this._timeAcc * 0.9 + tr.id) * 0.72;
                if (tr.alertCd > 0) tr.alertCd -= dt;
                if (this._stealthTimer <= 0 && tr.alertCd <= 0 && this._py <= tr.y + 12 && this._py >= tr.ceilY) {
                    const beamX = tr.x + Math.sin(tr.angle) * 95;
                    if (Math.abs(this._px - beamX) < 34) {
                        tr.alertCd = 7.5; GameSfx.trapWarn();
                        this._onToast('👁️ 被【奥术监控魔眼】发现！招来秘境守卫！');
                        this.spawnEnemyAt('normal', tr.x + (this._px > tr.x ? -120 : 120), tr.y);
                    }
                }
            } else if (tr.kind === 'frost_beam') {
                tr.phase = (tr.phase + dt) % tr.cycle;
                if (tr.phase > tr.cycle - 1.15) {
                    if (Math.abs(this._px - tr.x) < 22 && this._py <= tr.y + 8 && this._py >= tr.ceilY) {
                        this.damagePlayer(Math.round(92 * trapScale), '寒霜符文光柱');
                        this._slowTimer = Math.max(this._slowTimer, 2.2);
                    }
                }
            } else if (tr.kind === 'void_vortex') {
                tr.phase = (tr.phase + dt) % tr.cycle;
                if (tr.phase > tr.cycle - 2.2) {
                    const pdx = tr.x - this._px;
                    const pdy = tr.y - (this._py - 24);
                    const pdist = Math.hypot(pdx, pdy);
                    if (pdist < 155 && this._dashTimer <= 0) {
                        const pull = (1 - pdist / 155) * 145 * dt;
                        this._px += (pdx / Math.max(1, pdist)) * pull;
                        this._vy += (pdy / Math.max(1, pdist)) * pull * 1.4;
                        if (pdist < 30) this.damagePlayer(Math.round(88 * trapScale), '虚空重力漩涡');
                    }
                    for (const e of [...this._enemies]) {
                        const edx = tr.x - e.x;
                        const edy = tr.y - (e.y - 22);
                        const ed = Math.hypot(edx, edy);
                        if (ed < 155) e.x += (edx / Math.max(1, ed)) * 85 * dt;
                    }
                }
            } else if (tr.kind === 'thorns') {
                if (tr.state === 'idle') {
                    const pStep = Math.abs(this._px - tr.x) < 28 && Math.abs(this._py - tr.y) < 18;
                    const eStep = this._enemies.some(e => Math.abs(e.x - tr.x) < 26 && Math.abs(e.y - tr.y) < 18);
                    if (pStep || eStep) { tr.state = 'arming'; tr.timer = 0.55; GameSfx.trapWarn(); }
                } else if (tr.state === 'arming') {
                    tr.timer -= dt;
                    if (tr.timer <= 0) {
                        tr.state = 'sprung'; tr.timer = 1.6;
                        if (Math.abs(this._px - tr.x) < 32 && Math.abs(this._py - tr.y) < 28) {
                            this.damagePlayer(Math.round(80 * trapScale), '诅咒剧毒荆棘');
                            this._slowTimer = 2.4;
                        }
                        for (const e of [...this._enemies]) {
                            if (Math.abs(e.x - tr.x) < 34 && Math.abs(e.y - tr.y) < 28) this.damageEnemy(e, Math.max(95, e.maxHp * 0.22), '#a78bfa', 'environment');
                        }
                    }
                } else if (tr.state === 'sprung') {
                    tr.timer -= dt;
                    if (tr.timer <= 0) tr.state = 'idle';
                }
            }
        }
    }

    private isInBattleView(wx: number, wy: number, pad = 14): boolean {
        const sx = wx - this._camX;
        const sy = -(wy - this._camY) - 60;
        return Math.abs(sx) <= 340 - pad && sy >= -450 + pad && sy <= 430 - pad;
    }

    private hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
        const dist = Math.hypot(x2 - x1, y2 - y1);
        const steps = Math.max(1, Math.ceil(dist / 16));
        for (let i = 1; i < steps; i++) {
            const t = i / steps;
            if (this.isSolid(Math.floor((x1 + (x2 - x1) * t) / DC_TILE), Math.floor((y1 + (y2 - y1) * t) / DC_TILE))) return false;
        }
        return true;
    }

    private canTargetEnemy(e: EnemyEntity, allowWallPierce = false, fromX = this._px, fromY = this._py - 26): boolean {
        if (!this.isInBattleView(e.x, e.y - 24, 14)) return false;
        const erm = this.roomAtPos(e.x, e.y);
        if (erm && (!erm.visited || erm.hidden)) return false;
        if (!allowWallPierce && !this.hasLineOfSight(fromX, fromY, e.x, e.y - 24)) return false;
        return true;
    }

    private updateWeapons(dt: number): void {
        const furyAtkSpd = 1 + this._blFuryStacks * 0.05;
        const furyDmgMult = 1 + this._blFuryStacks * 0.06;
        const hoarderB = this.getHoarderBonus();
        const shadowAtkBoost = this._blShadowHaste > 0 && this._blCards['blc_shadow_2'] ? 1.35 : 1;
        const globalDmgMult = this._bloodlineDmgMult * furyDmgMult * this._perkGlassDmg * hoarderB.dmg * shadowAtkBoost;
        for (const rw of this._weapons) {
            rw.timer -= dt * rw.speedMult * this._bloodlineAtkSpd * furyAtkSpd;
            if (rw.timer > 0) continue;
            const rawRng = rw.cfg.range * rw.rangeMult;
            const rng = rw.cfg.attackType === 'orbit_shield' ? Math.min(rawRng, 140) : Math.min(rawRng, 250);
            if (rw.cfg.attackType === 'orbit_shield') {
                rw.timer = rw.cfg.cooldown;
                const shieldMult = 1 + rw.extraCount * 0.32 + (rw.isSuper ? 0.30 : 0);
                for (const e of [...this._enemies]) {
                    if (!this.isInBattleView(e.x, e.y - 24, 8)) continue;
                    if (Math.hypot(e.x - this._px, (e.y - 24) - (this._py - 24)) <= rng + e.size) {
                        this.damageEnemy(e, rw.cfg.baseDamage * rw.damageMult * shieldMult * globalDmgMult, rw.cfg.colorHex);
                        if (this.hasSynergy('syn_holy_orbit') && this._synOrbitCd <= 0) {
                            this._synOrbitCd = 0.55;
                            const staffW = this._weapons.find(w => w.id === 'staff_arcane');
                            const sDmg = Math.round((staffW ? staffW.cfg.baseDamage * staffW.damageMult : 36) * 0.65 * globalDmgMult);
                            const ang = Math.atan2((e.y - 24) - (this._py - 26), e.x - this._px);
                            this._projectiles.push({ x: this._px, y: this._py - 26, vx: Math.cos(ang) * 420, vy: Math.sin(ang) * 420, damage: sDmg, radius: 8, life: 0.72, colorHex: '#818cf8', pierce: 2, homing: true, hitIds: [] });
                        }
                    }
                }
                continue;
            }
            if (rw.cfg.attackType === 'summon_skull') {
                const cap = 2 + rw.extraCount + (rw.isSuper ? 1 : 0) + (rw.isMythicAwakened ? 1 : 0);
                if (this._minions.length < cap) {
                    rw.timer = rw.cfg.cooldown * 0.75;
                    const slot = this._minions.length;
                    this._minions.push({
                        id: this._nextId++, slot,
                        x: this._px - this._faceDir * 24 + (Math.random() - 0.5) * 28,
                        y: this._py - 42 + (Math.random() - 0.5) * 18,
                        atkCd: 0.2, anim: Math.random() * 6, strikeFlash: 0, faceDir: this._faceDir,
                    });
                    this._slashes.push({ x: this._px, y: this._py - 36, radius: 46, dir: 1, full: true, colorHex: rw.isMythicAwakened ? '#ff3b4e' : '#a78bfa', life: 0.25, maxLife: 0.25 });
                }
                continue;
            }
            const allowPierce = rw.cfg.attackType === 'pierce_arrow' || rw.isSuper;
            const isMelee = rw.cfg.attackType === 'flame_cleave' || rw.cfg.attackType === 'whip_arc';
            let best: EnemyEntity | null = null;
            let bd = isMelee ? rng + 12 : rng;
            for (const e of this._enemies) {
                if (!this.canTargetEnemy(e, allowPierce)) continue;
                const d = Math.hypot(e.x - this._px, (e.y - 24) - (this._py - 24));
                if (d < bd) { bd = d; best = e; }
            }
            if (!best) continue;

            rw.timer = rw.cfg.cooldown;
            rw.attackCounter += 1; GameSfx.shoot();
            this._swingAnim = 0.22;
            const dx = best.x - this._px;
            const dy = (best.y - 24) - (this._py - 26);
            const dist2 = Math.max(1, Math.hypot(dx, dy));
            const ux = dx / dist2;
            const uy = dy / dist2;
            const shootDir = dx >= 0 ? 1 : -1;
            if (rw===this._weapons[0]) this._forestArt?.attack(shootDir);
            this._faceDir = shootDir;
            const eclipseBoost = this._biomeEventKind === 'blood_eclipse' ? 1.25 : 1;
            const dmg = rw.cfg.baseDamage * rw.damageMult * (this._curseBuffTimer > 0 ? 1.22 : 1) * eclipseBoost * globalDmgMult;
            const shots = 1 + rw.extraCount;
            if (this._bloodlineKey === 'exp') {
                const arcOver = !!this._blCards['blc_arcane_1'];
                this._blArcaneHits += 1;
                if (this._blArcaneHits >= (arcOver ? 3 : 5)) {
                    this._blArcaneHits = 0;
                    const starDmg = Math.round(dmg * 0.48);
                    const baseA = Math.atan2(uy, ux);
                    const offs = arcOver ? [-0.42, -0.21, 0, 0.21, 0.42] : [-0.28, 0, 0.28];
                    offs.forEach(off => {
                        this._projectiles.push({ x: this._px + ux * 10, y: this._py - 30, vx: Math.cos(baseA + off) * 380, vy: Math.sin(baseA + off) * 380, damage: starDmg, radius: 8, life: 0.78, colorHex: '#60a5fa', pierce: 2, homing: true, ghostWall: false, hitIds: [] });
                    });
                    this.spawnFloatingText(this._px, this._py - 68, arcOver ? '✨奥术星弹×5!' : '✨奥术星弹×3!', '#93c5fd');
                }
            }

            if (rw.cfg.attackType === 'flame_cleave' || rw.cfg.attackType === 'whip_arc') {
                this._slashes.push({ x: this._px, y: this._py - 28, radius: rng, dir: shootDir, full: rw.isSuper, colorHex: rw.isMythicAwakened ? '#ff3b4e' : rw.cfg.colorHex, life: 0.22, maxLife: 0.22 });
                const nearCw = this.findNearCrackedWall(rng + 20);
                if (nearCw) this.hitCrackedWall(nearCw, 1);
                let hitN = 0;
                const srcTag = rw.cfg.attackType === 'whip_arc' && rw.isMythicAwakened ? 'mythic_whip' : '';
                for (const e of [...this._enemies]) {
                    if (!this.isInBattleView(e.x, e.y - 24, 6)) continue;
                    const edx = e.x - this._px;
                    const edy = (e.y - 24) - (this._py - 26);
                    if (Math.hypot(edx, edy) <= rng + e.size && (rw.isSuper || edx * shootDir >= -24) && (rw.isSuper || this.hasLineOfSight(this._px, this._py - 26, e.x, e.y - 24))) {
                        this.damageEnemy(e, dmg, rw.isMythicAwakened ? '#ff3b4e' : rw.cfg.colorHex, srcTag, this._px);
                        hitN += 1;
                        this.moveEntityX(e, shootDir * 14, e.size * 0.7, 42, true);
                    }
                }
                if (hitN > 0 && (rw.vampPerHit > 0 || rw.cfg.attackType === 'whip_arc')) {
                    const synVamp = rw.cfg.attackType === 'whip_arc' && this.hasSynergy('syn_blood_legion') ? 1.5 : 1.0;
                    const before = this._hp;
                    this._hp = Math.min(this._maxHp, this._hp + Math.round((rw.vampPerHit + (rw.isMythicAwakened ? 12 : 3)) * Math.min(3, hitN) * synVamp));
                    const healed = Math.round(this._hp - before);
                    if (healed > 0) this.spawnFloatingText(this._px, this._py - 72, '吸血 +' + healed, '#86efac');
                }
                if (rw.id === 'sword_dragon' && hitN > 0 && this.hasSynergy('syn_magma_storm')) {
                    const nearPool = this._projectiles.find(pp => pp.isPool && Math.hypot(pp.x - this._px, pp.y - this._py) < rng + pp.radius + 40);
                    if (nearPool) {
                        this._slashes.push({ x: nearPool.x, y: nearPool.y - 16, radius: 135, dir: 1, full: true, colorHex: '#fb923c', life: 0.34, maxLife: 0.34 });
                        for (const o of [...this._enemies]) {
                            if (Math.hypot(o.x - nearPool.x, (o.y - 20) - nearPool.y) < 135) this.damageEnemy(o, Math.round(dmg * 0.55), '#fb923c', 'syn_magma');
                        }
                        this.spawnFloatingText(nearPool.x, nearPool.y - 60, '🔥熔岩雷暴!', '#fde047');
                    }
                }
                if (rw.id === 'sword_dragon' && rw.isMythicAwakened && rw.attackCounter % 5 === 0) {
                    [-1, 1].forEach(d => {
                        this._projectiles.push({ x: this._px, y: this._py - 28, vx: d * 390, vy: 0, damage: dmg * 1.5, radius: 18, life: 1.4, colorHex: '#ff3b4e', pierce: 8, ghostWall: true, hitIds: [] });
                    });
                    this.spawnFloatingText(this._px, this._py - 74, '🐉 黑龙横扫！', '#ff3b4e');
                }
            } else if (rw.cfg.attackType === 'thunder_flask') {
                for (let i = 0; i < shots; i++) {
                    this._projectiles.push({ x: best.x + (Math.random() - 0.5) * 34, y: best.y - 8, vx: 0, vy: 0, damage: dmg * 0.42, radius: 66 * rw.rangeMult, life: 1.65, tickAcc: 0, colorHex: rw.isMythicAwakened ? '#fde047' : '#38bdf8', pierce: 99, isPool: true, srcTag: rw.isMythicAwakened ? 'mythic_flask' : '', hitIds: [] });
                }
            } else {
                const spdP = rw.cfg.attackType === 'pierce_arrow' ? 560 : 460;
                for (let i = 0; i < shots; i++) {
                    const isCrit = rw.cfg.attackType === 'shadow_dagger' && (rw.isMythicAwakened || Math.random() < 0.25);
                    const critMult = rw.isMythicAwakened ? 1.75 : 2.0;
                    const ang = Math.atan2(uy, ux) + (i - (shots - 1) / 2) * 0.1;
                    this._projectiles.push({
                        x: this._px + ux * 14, y: this._py - 28 + uy * 14, vx: Math.cos(ang) * spdP, vy: Math.sin(ang) * spdP,
                        damage: isCrit ? dmg * critMult : dmg, radius: rw.isMythicAwakened ? 11 : 7, life: 0.65,
                        colorHex: isCrit ? '#fde047' : rw.isMythicAwakened ? '#ff3b4e' : rw.cfg.colorHex,
                        pierce: rw.cfg.attackType === 'pierce_arrow' || rw.isSuper ? 6 : rw.cfg.attackType === 'arcane_bolt' ? 2 : 1,
                        ghostWall: rw.cfg.attackType === 'pierce_arrow' || rw.isSuper,
                        healOnHit: rw.id === 'bow_elf' && rw.isMythicAwakened ? 16 : 0,
                        pullOnHit: rw.id === 'staff_arcane' && rw.isMythicAwakened,
                        venomSplit: rw.id === 'bow_elf' && this.hasSynergy('syn_venom_rain'),
                        hitIds: [],
                    });
                }
            }
        }
        // 常驻亡灵大军（死灵魔典）AI：持续在场自主索敌追杀，无敌怪时环绕守护主角！
        const necroW = this._weapons.find(w => w.cfg.attackType === 'summon_skull');
        if (necroW && this._minions.length > 0) {
            const synBlood = this.hasSynergy('syn_blood_legion');
            const eclipseBoost = this._biomeEventKind === 'blood_eclipse' ? 1.25 : 1;
            const mDmg = Math.round(necroW.cfg.baseDamage * necroW.damageMult * 0.65 * (this._curseBuffTimer > 0 ? 1.22 : 1) * eclipseBoost * globalDmgMult * (synBlood ? 1.35 : 1));
            const mCol = synBlood ? '#f43f5e' : necroW.isMythicAwakened ? '#ff3b4e' : necroW.cfg.colorHex;
            const mSpd = (necroW.isMythicAwakened ? 290 : 255) * (synBlood ? 1.22 : 1);
            const mAtkInt = Math.max(0.32, (0.72 / Math.max(0.5, necroW.speedMult)) * (synBlood ? 0.80 : 1));
            for (let mi = 0; mi < this._minions.length; mi++) {
                const m = this._minions[mi];
                m.anim += dt * 5;
                if (m.atkCd > 0) m.atkCd -= dt;
                if (m.strikeFlash > 0) m.strikeFlash -= dt;
                if (Math.hypot(m.x - this._px, m.y - (this._py - 28)) > 520) {
                    m.x = this._px - this._faceDir * 28 + (Math.random() - 0.5) * 32;
                    m.y = this._py - 42 + (Math.random() - 0.5) * 20;
                }
                let tgt: EnemyEntity | null = null;
                let bestD = 380;
                for (const e of this._enemies) {
                    if (!this.isInBattleView(e.x, e.y - 24, 40)) continue;
                    const dP = Math.hypot(e.x - this._px, (e.y - 24) - (this._py - 24));
                    const dM = Math.hypot(e.x - m.x, (e.y - 24) - m.y);
                    if (dP < 420 && dM < bestD) { bestD = dM; tgt = e; }
                }
                if (tgt) {
                    const dx = tgt.x - m.x;
                    const dy = (tgt.y - 26) - m.y;
                    const dd = Math.max(1, Math.hypot(dx, dy));
                    if (Math.abs(dx) > 4) m.faceDir = dx >= 0 ? 1 : -1;
                    if (dd > tgt.size + 14) {
                        m.x += (dx / dd) * mSpd * dt;
                        m.y += (dy / dd) * mSpd * dt;
                    }
                    if (dd <= tgt.size + 30 && m.atkCd <= 0) {
                        m.atkCd = mAtkInt;
                        m.strikeFlash = 0.22;
                        this.damageEnemy(tgt, mDmg, mCol, 'necro_minion', m.x);
                        this._slashes.push({ x: tgt.x, y: tgt.y - 24, radius: necroW.isMythicAwakened ? 54 : 30, dir: m.faceDir, full: necroW.isMythicAwakened, colorHex: mCol, life: 0.18, maxLife: 0.18 });
                        if (necroW.isMythicAwakened) {
                            for (const o of [...this._enemies]) {
                                if (o.id !== tgt.id && Math.hypot(o.x - tgt.x, o.y - tgt.y) < 56) {
                                    this.damageEnemy(o, Math.round(mDmg * 0.65), mCol, 'necro_minion', m.x);
                                }
                            }
                        }
                    }
                } else {
                    const ang = this._orbitAngle * 0.75 + mi * ((Math.PI * 2) / Math.max(1, this._minions.length));
                    const hx = this._px - this._faceDir * 26 + Math.cos(ang) * 34;
                    const hy = this._py - 44 + Math.sin(ang * 1.3) * 14;
                    m.x += (hx - m.x) * Math.min(1, dt * 6);
                    m.y += (hy - m.y) * Math.min(1, dt * 6);
                    m.faceDir = this._faceDir;
                }
            }
        }
    }

    private updateProjectiles(dt: number, enemyDt = dt): void {
        for (let i = this._projectiles.length - 1; i >= 0; i--) {
            const p = this._projectiles[i];
            p.life -= dt;
            if (p.homing) {
                let tgt: EnemyEntity | null = null;
                let bd = 170;
                for (const e of this._enemies) {
                    if (p.hitIds.indexOf(e.id) === -1 && this.isInBattleView(e.x, e.y - 24, 14)) {
                        const d = Math.hypot(e.x - p.x, (e.y - 24) - p.y);
                        if (d < bd) { bd = d; tgt = e; }
                    }
                }
                if (tgt) {
                    const ddx = tgt.x - p.x;
                    const ddy = (tgt.y - 24) - p.y;
                    const dd = Math.max(1, Math.hypot(ddx, ddy));
                    const sp = Math.hypot(p.vx, p.vy) || 340;
                    p.vx += ((ddx / dd) * sp - p.vx) * Math.min(1, dt * 8);
                    p.vy += ((ddy / dd) * sp - p.vy) * Math.min(1, dt * 8);
                }
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (!p.isPool && !this.isInBattleView(p.x, p.y, -16)) {
                p.life = 0;
                this._projectiles.splice(i, 1);
                continue;
            }
            const pTile = this.tileAt(Math.floor(p.x / DC_TILE), Math.floor(p.y / DC_TILE));
            if (!p.isPool && pTile === 3) {
                const hitCw = this._crackedWalls.find(c => !c.broken && Math.hypot(c.x - p.x, (c.y - c.h * 0.5) - p.y) < 75);
                if (hitCw) this.hitCrackedWall(hitCw, 1);
                if (!p.ghostWall) p.life = 0;
            } else if (!p.isPool && !p.ghostWall && pTile === 1) {
                p.life = 0;
            } else if (p.isPool) {
                p.tickAcc = (p.tickAcc || 0) + dt;
                if (p.tickAcc >= 0.33) {
                    p.tickAcc -= 0.33;
                    for (const e of [...this._enemies]) {
                        if (Math.hypot(e.x - p.x, (e.y - 20) - p.y) <= p.radius + e.size) {
                            e.slowTimer = Math.max(e.slowTimer, p.astralRift ? 1.4 : 0.75);
                            if (p.pullEnemies) e.x += (p.x - e.x) * 0.22;
                            this.damageEnemy(e, p.damage, p.colorHex, p.srcTag || '');
                        }
                    }
                }
            } else {
                for (const e of [...this._enemies]) {
                    if (p.hitIds.indexOf(e.id) !== -1 || !this.isInBattleView(e.x, e.y - 24, 4)) continue;
                    if (Math.hypot(e.x - p.x, (e.y - 24) - p.y) <= p.radius + e.size) {
                        p.hitIds.push(e.id);
                        this.damageEnemy(e, p.damage, p.colorHex, p.srcTag || '', p.x - p.vx * 0.05);
                        if (p.healOnHit) this._hp = Math.min(this._maxHp, this._hp + p.healOnHit);
                        if (p.pullOnHit) {
                            for (const o of this._enemies) {
                                if (Math.hypot(o.x - p.x, o.y - p.y) < 120) o.x += (p.x - o.x) * 0.32;
                            }
                        }
                        if (p.venomSplit) {
                            p.venomSplit = false;
                            [-0.65, 0.65].forEach(off => {
                                const ba = Math.atan2(p.vy || 0, p.vx || 1) + off;
                                this._projectiles.push({ x: e.x, y: e.y - 24, vx: Math.cos(ba) * 430, vy: Math.sin(ba) * 430, damage: Math.round(p.damage * 0.48), radius: 6, life: 0.52, colorHex: '#34d399', pierce: 1, homing: true, hitIds: [e.id] });
                            });
                        }
                        p.pierce -= 1;
                        if (p.pierce <= 0) { p.life = 0; break; }
                    }
                }
            }
            if (p.life <= 0 || p.x < 0 || p.x > DC_WORLD_W || p.y < 0 || p.y > DC_WORLD_H) this._projectiles.splice(i, 1);
        }

        for (let i = this._enemyProjs.length - 1; i >= 0; i--) {
            const ep = this._enemyProjs[i];
            ep.life -= enemyDt;
            ep.x += ep.vx * enemyDt;
            ep.y += ep.vy * enemyDt;
            if (this.isSolid(Math.floor(ep.x / DC_TILE), Math.floor(ep.y / DC_TILE))) {
                ep.life = 0;
            } else if (Math.hypot(this._px - ep.x, (this._py - 26) - ep.y) <= ep.radius + 14) {
                this.damagePlayer(ep.damage, ep.srcName);
                if (ep.slowSec && ep.slowSec > 0) this._slowTimer = Math.max(this._slowTimer, ep.slowSec);
                ep.life = 0;
                if (this._ended) return;
            }
            if (ep.life <= 0 || ep.x < 0 || ep.x > DC_WORLD_W || ep.y < 0 || ep.y > DC_WORLD_H) {
                this._enemyProjs.splice(i, 1);
            }
        }

        for (let i = this._slashes.length - 1; i >= 0; i--) {
            this._slashes[i].life -= dt;
            if (this._slashes[i].life <= 0) this._slashes.splice(i, 1);
        }
        for (let i = this._floats.length - 1; i >= 0; i--) {
            const fl = this._floats[i];
            fl.life -= dt;
            fl.wy -= 32 * dt;
            if (fl.life <= 0) { fl.node.destroy(); this._floats.splice(i, 1); }
        }
        for (const w of this._wards) if (w.hitFlash > 0) w.hitFlash -= dt;
    }

    private updateAlly(dt: number): void {
        const al = this._ally;
        if (!al) return;
        if (Math.hypot(al.x - this._px, al.y - this._py) > 280) {
            al.x = this._px - this._faceDir * 36; al.y = this._py; al.vy = 0;
        } else {
            const dx = this._px - this._faceDir * 44 - al.x;
            if (Math.abs(dx) > 14) {
                const hit = this.moveEntityX(al, (dx >= 0 ? 1 : -1) * 165 * dt, 12, 46, false);
                al.faceDir = dx >= 0 ? 1 : -1;
                al.walkPhase += dt * 10;
                if (hit === 'wall' && al.onGround) al.vy = JUMP_V * 0.96;
            }
            if (this._py < al.y - 52 && al.onGround) al.vy = JUMP_V * 0.96;
            al.vy = Math.min(700, al.vy + GRAV * dt);
            this.moveEntityY(al, al.vy * dt, 12, 46, this._py > al.y + 48);
        }
        al.atkCd -= dt;
        al.wardCd -= dt;
        if (al.atkCd <= 0) {
            let best: EnemyEntity | null = null;
            let bd = 200;
            for (const e of this._enemies) {
                if (!this.canTargetEnemy(e, false, al.x, al.y - 26)) continue;
                const d = Math.hypot(e.x - al.x, e.y - al.y);
                if (d < bd) { bd = d; best = e; }
            }
            if (best) {
                al.atkCd = 0.72;
                const ddx = best.x - al.x;
                const ddy = (best.y - 24) - (al.y - 26);
                const dd = Math.max(1, Math.hypot(ddx, ddy));
                al.faceDir = ddx >= 0 ? 1 : -1;
                this._projectiles.push({ x: al.x + (ddx / dd) * 12, y: al.y - 26, vx: (ddx / dd) * 470, vy: (ddy / dd) * 470, damage: Math.round(30 * (1 + (this._chapter.id - 1) * 0.45)), radius: 7, life: 1.05, colorHex: '#38bdf8', pierce: 2, srcTag: 'ally', hitIds: [] });
            }
        }
        if (al.wardCd <= 0) {
            const dw = this._wards.find(w => !w.sealed && (w.shattered || w.hp < w.maxHp * 0.7) && Math.hypot(w.x - al.x, w.y - al.y) < 130);
            if (dw) {
                al.wardCd = 10; dw.shattered = false; dw.hp = Math.min(dw.maxHp, dw.hp + Math.round(90 * this._wardMult));
                this.spawnFloatingText(dw.x, dw.y - 84, '猎手注魔', '#38bdf8');
            }
        }
    }

    private hasLungeRoom(e: EnemyEntity, dir: number): boolean {
        // 检查起步段和领主碰撞体的前沿。实际位移仍交给原碰撞逻辑。
        const edge = e.x + dir * e.size * .7;
        for (let step = 0; step <= 80; step += DC_TILE / 2) {
            const x = edge + dir * step;
            if (this.blocksCue(x, e.y - 38) || this.blocksCue(x, e.y - 4)) return false;
        }
        return true;
    }

    // 仅替换原本必定重复的近身震荡波。重叠时避免贴脸扇射，隔层时不向空处突袭。
    private closeFollowUp(e: EnemyEntity, x: number, y: number): 'lunge' | 'breakout' | 'barrage' | undefined {
        if (e.lastBossMove !== 'shockwave') return;
        const dx = x - e.x, dy = y - e.y;
        if (Math.abs(dy) < 58) {
            const dir = dx >= 0 ? 1 : -1;
            if (this.hasLungeRoom(e, dir)) return 'lunge';
            // 墙角贴身时才允许向空侧脱离，给玩家留出背后的安全区。
            if (Math.hypot(dx, dy) < e.size + 22 && this.hasLungeRoom(e, -dir)) return 'breakout';
        }
        if (Math.hypot(dx, dy + 12) >= 64 && this.hasLineOfSight(e.x, e.y - 38, x, y - 26)) return 'barrage';
    }

    private updateEnemies(dt: number, enemyDt = dt): void {
        const carry = this.getBigRedCarryState();
        const wv = this.getTimeWaveInfo();
        const effMonSpd = this._monsterSpeedMult + carry.monSpdAdd + (this._biomeEventKind === 'blood_eclipse' ? 0.15 : 0);
        const activeNearCount = this._enemies.filter(e => Math.hypot(e.x - this._px, e.y - this._py) < 780).length;
        this._spawnTimer -= dt;
        if (this._spawnTimer <= 0 && activeNearCount < wv.nearCap && this._enemies.length < wv.maxMob) {
            this._spawnTimer = wv.spawnCd;
            const nearRooms = this._rooms.filter(r => r.role !== 'start' && Math.hypot(r.cx - this._px, r.cy - this._py) > 280 && Math.hypot(r.cx - this._px, r.cy - this._py) < 860);
            const spRm = nearRooms.length > 0 ? nearRooms[Math.floor(Math.random() * nearRooms.length)] : this._rooms[Math.min(this._rooms.length - 1, 2)];
            if (spRm) {
                const rRoll = Math.random();
                const spawnKind: EnemyEntity['kind'] = rRoll < wv.eliteRate ? 'elite' : rRoll < wv.eliteRate + 0.38 ? 'variant' : 'normal';
                this.spawnEnemyAt(spawnKind, spRm.cx + (Math.random() - 0.5) * 100, spRm.floorY);
            }
        }

        for (const e of [...this._enemies]) {
            e.animPhase += dt * 6;
            if (e.hitFlash > 0) e.hitFlash -= dt;
            if (e.hitWardCd > 0) e.hitWardCd -= dt;
            if (e.jumpCd > 0) e.jumpCd -= dt;
            if (e.slowTimer > 0) e.slowTimer -= dt;
            if (e.shadowHits) {
                e.shadowHits.time += dt;
                if (e.shadowHits.time > SHADOW_CHAIN_WINDOW || this._smokeTimer > 0) e.shadowHits = undefined;
            }
            if (e.phaseTransTimer > 0) {
                e.phaseTransTimer -= dt;
                continue;
            }
            if (e.stunTimer > 0) {
                e.stunTimer -= dt;
                continue;
            }
            const dist = Math.hypot(this._px - e.x, this._py - e.y);
            if (dist > (e.kind === 'boss' ? 980 : 640) && e.kind !== 'hunter') continue;
            if (this._stealthTimer <= 0 && !e.counterAim && Math.abs(this._px - e.x) > 8) e.faceDir = this._px >= e.x ? 1 : -1;

            // Boss P1/P2 多技能状态机（震荡波 / 3→5→7连扇形弹幕 / 血月突袭 / P2 召仆 + 魔能护盾）
            if (e.kind === 'boss') {
                if (e.lungeTimer > 0) {
                    e.lungeTimer -= dt;
                    const lSpd = e.phase >= 2 ? 780 : 660;
                    this.moveEntityX(e, e.lungeDir * lSpd * dt, e.size * 0.7, 44, true);
                    e.vy = Math.min(700, e.vy + GRAV * dt);
                    this.moveEntityY(e, e.vy * dt, e.size * 0.7, 44, false);
                    if (Math.hypot(this._px - e.x, (this._py - 24) - (e.y - 24)) < e.size + 22) {
                        this.damagePlayer(Math.round(e.damage * (e.phase >= 2 ? 1.34 : 1.22)), `${e.name}·血月突袭`);
                        if (this._ended) return;
                    }
                    continue;
                }
                if (e.castTimer > 0) {
                    e.castTimer -= dt;
                    if (e.castTimer <= 0) {
                        this._forestArt?.release(e);
                        const isP2 = e.phase >= 2;
                        e.skillCd = isP2 ? Math.max(2.2, 3.0 - this._chapter.id * 0.05) : Math.max(3.0, 4.1 - this._chapter.id * 0.06);
                        if (e.castKind === 'lunge') {
                            e.lungeDir = (e.counterAim?.x ?? this._px) >= e.x ? 1 : -1;
                            e.faceDir = e.lungeDir;
                            e.lungeTimer = isP2 ? 0.34 : 0.30;
                            this._slashes.push({ x: e.x, y: e.y - 36, radius: 125, dir: e.lungeDir, full: false, colorHex: '#ff2a4b', life: 0.35, maxLife: 0.35 });
                            this._shakeTimer = 0.24;
                        } else if (e.castKind === 'barrage') {
                            const cnt = isP2 ? (this._chapter.id >= 7 ? 7 : 5) : 3;
                            const baseAng = Math.atan2((e.counterAim?.y ?? this._py) - 26 - (e.y - 38), (e.counterAim?.x ?? this._px) - e.x);
                            const projSpd = isP2 ? 330 : 285;
                            for (let b = 0; b < cnt; b++) {
                                const ang = baseAng + (b - (cnt - 1) / 2) * (isP2 ? 0.19 : 0.24);
                                this._enemyProjs.push({
                                    x: e.x, y: e.y - 38, vx: Math.cos(ang) * projSpd, vy: Math.sin(ang) * projSpd,
                                    damage: Math.round(e.damage * (isP2 ? 0.88 : 0.80)), radius: 9, life: 2.4,
                                    colorHex: isP2 ? '#ff3b4e' : '#e879f9', srcName: `${e.name}·魔能弹幕`,
                                });
                            }
                            this._shakeTimer = 0.2;
                        } else if (e.castKind === 'summon') {
                            e.summonCount += 1;
                            const canAdd = Math.max(0, Math.min(2, wv.maxMob - this._enemies.length));
                            for (let s = 0; s < canAdd; s++) {
                                this.spawnEnemyAt('variant', e.x + (s === 0 ? -90 : 90), e.y);
                            }
                            this._slashes.push({ x: e.x, y: e.y - 30, radius: 150, dir: 1, full: true, colorHex: '#c084fc', life: 0.4, maxLife: 0.4 });
                            this._onToast(canAdd ? `魔仆现身 × ${canAdd}` : '召唤结束 · 未出现新的魔仆');
                        } else {
                            const rad = isP2 ? 305 : 275;
                            this._shakeTimer = 0.35;
                            this._slashes.push({ x: e.x, y: e.y - 26, radius: rad, dir: 1, full: true, colorHex: '#ff2a4b', life: 0.42, maxLife: 0.42 });
                            if (Math.abs(this._px - e.x) < rad && Math.abs(this._py - e.y) < 58) {
                                this.damagePlayer(Math.round(e.damage * (isP2 ? 1.38 : 1.28)), `${e.name}·深渊震荡波`);
                            }
                        }
                        e.lastBossMove = e.castKind;
                        e.counterAim = undefined;
                    }
                    continue;
                } else {
                    // 潜行仍能脱战。只在持续进攻时半速恢复一招，不补发、不追踪。
                    const hidden = this._stealthTimer > 0;
                    const trace = hidden && e.shadowHits?.sustained && e.shadowHits.time <= SHADOW_PRESSURE_TIME
                        ? e.shadowHits : undefined;
                    if (hidden && (!trace || this._smokeTimer > 0 || dist >= 540)) continue;
                    e.skillCd -= dt * (hidden ? SHADOW_RECOVERY : 1);
                    if (e.skillCd <= 0 && dist < 540) {
                        e.counterAim = trace ? { x: trace.x, y: trace.y } : undefined;
                        if (trace) e.faceDir = trace.x >= e.x ? 1 : -1;
                        const range = trace ? Math.hypot(trace.x - e.x, trace.y - e.y) : dist;
                        const isP2 = e.phase >= 2;
                        const summon = isP2 && e.summonCount < 2 && this._enemies.length < wv.maxMob - 1 && Math.random() < 0.32;
                        const follow = !summon && range <= 175
                            ? this.closeFollowUp(e, trace?.x ?? this._px, trace?.y ?? this._py) : undefined;
                        // 换招仍留足原震荡波的闪避时间。近身起手就定向，穿身不会令预警反转。
                        e.closeWindup = follow ? (isP2 ? 0.90 : 1.12) : undefined;
                        if (follow === 'breakout') {
                            // 将瞄点放在开阔一侧。朝向、箭头和出手共用它，之后不再跟随角色。
                            const dir = (trace?.x ?? this._px) >= e.x ? -1 : 1;
                            e.counterAim = { x: e.x + dir * 80, y: e.y };
                        } else if (follow && !trace) e.counterAim = { x: this._px, y: this._py };
                        if (summon) {
                            e.castKind = 'summon';
                            e.castTimer = 0.85; GameSfx.trapWarn();
                            this.spawnFloatingText(e.x, e.y - 108, '👹深渊召仆!', '#e879f9');
                        } else if (follow === 'lunge' || follow === 'breakout' || (range >= 180 && range <= 480 && Math.random() < (isP2 ? 0.42 : 0.32))) {
                            e.castKind = 'lunge';
                            e.castTimer = e.closeWindup ?? (isP2 ? 0.60 : 0.72);
                            e.faceDir = (e.counterAim?.x ?? this._px) >= e.x ? 1 : -1;
                            this.spawnFloatingText(e.x, e.y - 108, '⚡血月突袭!跳/翻滚躲避', '#ff3b4e');
                        } else if (follow === 'barrage' || range > 290 || (range > 175 && Math.random() < 0.58)) {
                            e.castKind = 'barrage';
                            e.castTimer = e.closeWindup ?? (isP2 ? 0.72 : 0.82);
                            this.spawnFloatingText(e.x, e.y - 108, isP2 ? (this._chapter.id >= 7 ? '🔥七连魔能弹幕!' : '🔥五连魔能弹幕!') : '🔮魔能弹幕!', '#ff8095');
                        } else {
                            e.castKind = 'shockwave';
                            e.castTimer = isP2 ? 0.90 : 1.12;
                            this.spawnFloatingText(e.x, e.y - 108, '⚠️震荡波!跳跃/翻滚躲避', '#fde047');
                        }
                        continue;
                    }
                }
            }

            // 8 大章节专属怪物变体技能 AI
            if (e.kind === 'variant' && this._stealthTimer <= 0) {
                if (e.castTimer > 0) {
                    e.castTimer -= dt;
                    if (e.castTimer <= 0) {
                        this._forestArt?.release(e);
                        if (e.castKind === 'explode') {
                            this._slashes.push({ x: e.x, y: e.y - 24, radius: 98, dir: 1, full: true, colorHex: '#34d399', life: 0.35, maxLife: 0.35 });
                            this._shakeTimer = 0.25;
                            if (Math.hypot(this._px - e.x, (this._py - 24) - (e.y - 24)) < 98) {
                                this.damagePlayer(Math.round(e.damage * 1.3), `${e.name}·冥火自爆`);
                            }
                            for (const o of [...this._enemies]) {
                                if (o.id !== e.id && Math.hypot(o.x - e.x, o.y - e.y) < 115) {
                                    this.damageEnemy(o, Math.round(o.maxHp * 0.32), '#34d399', 'environment');
                                }
                            }
                            this.damageEnemy(e, e.hp + 999, '#34d399');
                            continue;
                        } else if (e.castKind === 'blink') {
                            const txPos = this._px + (this._px > e.x ? 96 : -96);
                            if (!this.isSolid(Math.floor(txPos / DC_TILE), Math.floor((this._py - 24) / DC_TILE))) {
                                e.x = txPos; e.y = this._py;
                            }
                            const ang = Math.atan2((this._py - 24) - (e.y - 24), this._px - e.x);
                            if (e.variantId === 'void_weaver') {
                                [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach(off => {
                                    this._enemyProjs.push({ x: e.x, y: e.y - 24, vx: Math.cos(ang + off) * 245, vy: Math.sin(ang + off) * 245, damage: Math.round(e.damage * 0.85), radius: 7, life: 2.0, colorHex: '#e879f9', srcName: e.name });
                                });
                            } else {
                                this._enemyProjs.push({ x: e.x, y: e.y - 24, vx: Math.cos(ang) * 270, vy: Math.sin(ang) * 270, damage: Math.round(e.damage * 0.90), radius: 7, life: 2.0, colorHex: '#a78bfa', srcName: e.name });
                            }
                        } else if (e.castKind === 'breath') {
                            const baseAng = Math.atan2((this._py - 24) - (e.y - 24), this._px - e.x);
                            [-0.24, 0, 0.24].forEach(off => {
                                this._enemyProjs.push({ x: e.x, y: e.y - 24, vx: Math.cos(baseAng + off) * 260, vy: Math.sin(baseAng + off) * 260, damage: Math.round(e.damage * 0.82), radius: 7, life: 1.9, colorHex: e.variantId === 'night_lord_guard' ? '#ff2a55' : '#fb923c', srcName: e.name });
                            });
                        } else if (e.castKind === 'frost_nova') {
                            [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach(ang => {
                                this._enemyProjs.push({ x: e.x, y: e.y - 24, vx: Math.cos(ang) * 235, vy: Math.sin(ang) * 235, damage: Math.round(e.damage * 0.82), radius: 7, life: 2.0, colorHex: '#38bdf8', srcName: e.name, slowSec: 2.4 });
                            });
                        } else if (e.castKind === 'holy_wave') {
                            const dirW = this._px >= e.x ? 1 : -1;
                            this._enemyProjs.push({ x: e.x + dirW * 16, y: e.y - 24, vx: dirW * 310, vy: 0, damage: Math.round(e.damage * 0.95), radius: 10, life: 1.8, colorHex: '#facc15', srcName: e.name });
                        }
                    }
                    continue;
                } else {
                    e.skillCd -= dt;
                    if (e.variantId === 'soul_bomber' && dist < 82) {
                        e.castKind = 'explode'; e.castTimer = 0.78; GameSfx.trapWarn();
                        this.spawnFloatingText(e.x, e.y - 64, '💀冥火自爆!', '#34d399');
                        continue;
                    } else if (e.skillCd <= 0 && dist < 360) {
                        if (e.variantId === 'vine_spitter') {
                            e.skillCd = 3.4;
                            const ang = Math.atan2((this._py - 24) - (e.y - 24), this._px - e.x);
                            this._enemyProjs.push({ x: e.x, y: e.y - 24, vx: Math.cos(ang) * 220, vy: Math.sin(ang) * 220, damage: Math.round(e.damage * 0.85), radius: 7, life: 2.2, colorHex: '#4ade80', srcName: e.name, slowSec: 1.8 });
                        } else if (e.variantId === 'blink_mage' || e.variantId === 'void_weaver' || e.variantId === 'chrono_acolyte') {
                            e.skillCd = e.variantId === 'chrono_acolyte' ? 3.4 : e.variantId === 'void_weaver' ? 3.6 : 4.2;
                            e.castKind = 'blink'; e.castTimer = 0.52; GameSfx.trapWarn();
                            this.spawnFloatingText(e.x, e.y - 64, e.variantId === 'chrono_acolyte' ? '⏳时空跃迁!' : e.variantId === 'void_weaver' ? '👁️虚空跃迁!' : '🔮奥术闪现!', e.colorHex);
                            continue;
                        } else if (e.variantId === 'frost_wraith') {
                            e.skillCd = 3.5; e.castKind = 'frost_nova'; e.castTimer = 0.48; GameSfx.trapWarn();
                            this.spawnFloatingText(e.x, e.y - 64, '❄️冰霜新星!', '#38bdf8');
                            continue;
                        } else if (e.variantId === 'fallen_templar') {
                            e.skillCd = 4.0; e.castKind = 'holy_wave'; e.castTimer = 0.50; GameSfx.trapWarn();
                            this.spawnFloatingText(e.x, e.y - 64, '⚔️审判剑气!', '#facc15');
                            continue;
                        } else if (e.variantId === 'tide_priest') {
                            this._forestArt?.release(e);
                            e.skillCd = 4.5;
                            this._slashes.push({ x: e.x, y: e.y - 24, radius: 190, dir: 1, full: true, colorHex: '#38bdf8', life: 0.35, maxLife: 0.35 });
                            let healed = 0;
                            for (const ally of this._enemies) {
                                if (Math.hypot(ally.x - e.x, ally.y - e.y) < 220 && ally.hp < ally.maxHp) {
                                    ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * 0.12);
                                    healed++;
                                }
                            }
                            if (healed > 0) this.spawnFloatingText(e.x, e.y - 64, '🌊潮汐治愈!', '#38bdf8');
                        } else if (e.variantId === 'lava_drake' || e.variantId === 'night_lord_guard') {
                            e.skillCd = e.variantId === 'night_lord_guard' ? 3.3 : 3.8;
                            e.castKind = 'breath'; e.castTimer = 0.48; GameSfx.trapWarn();
                            this.spawnFloatingText(e.x, e.y - 64, e.variantId === 'night_lord_guard' ? '👑猩红三连斩!' : '🔥龙炎喷吐!', e.colorHex);
                            continue;
                        }
                    }
                }
            }

            if (this._stealthTimer <= 0) {
                const dx = this._px - e.x;
                const dy = this._py - e.y;
                const slowFactor = e.slowTimer > 0 ? 0.75 : 1.0;
                const moveSpd = e.speed * effMonSpd * slowFactor * (dt > 0 ? enemyDt / dt : 1);
                if (e.flying) {
                    const dd = Math.max(1, Math.hypot(dx, dy));
                    const hit = this.moveEntityX(e, (dx / dd) * moveSpd * dt, e.size * 0.7, 44, true);
                    if (hit && typeof hit === 'object') {
                        if (e.hitWardCd <= 0) {
                            e.hitWardCd = 0.85; hit.hp -= e.wardDamage; hit.hitFlash = 0.18; GameSfx.wardHit();
                            this.damageEnemy(e, this._wardThorns, this._chapter.wardHex);
                            if (hit.hp <= 0) { hit.hp = 0; hit.shattered = true; this._onToast('⚡ 一道符文结界崩碎了！'); }
                        }
                    } else {
                        const ny = e.y + (dy / dd) * moveSpd * 0.8 * dt;
                        if (!this.isSolid(Math.floor(e.x / DC_TILE), Math.floor((ny - 22) / DC_TILE))) e.y = ny;
                    }
                } else {
                    const dirToP = dx >= 0 ? 1 : -1;
                    const hit = Math.abs(dx) > e.size + 10 ? this.moveEntityX(e, dirToP * moveSpd * dt, e.size * 0.7, 44, true) : null;
                    if (hit && typeof hit === 'object') {
                        if (e.hitWardCd <= 0) {
                            e.hitWardCd = 0.85; hit.hp -= e.wardDamage; hit.hitFlash = 0.18; GameSfx.wardHit();
                            this.damageEnemy(e, this._wardThorns, this._chapter.wardHex);
                            if (hit.hp <= 0) { hit.hp = 0; hit.shattered = true; this._onToast('⚡ 一道符文结界崩碎了！'); }
                        }
                    } else if ((hit === 'wall' || dy < -52) && e.onGround && e.jumpCd <= 0) {
                        e.vy = JUMP_V * 0.92; e.jumpCd = 1.1;
                    }
                    e.vy = Math.min(700, e.vy + GRAV * dt);
                    this.moveEntityY(e, e.vy * dt, e.size * 0.7, 44, dy > 56 && e.kind === 'hunter');
                }

                if (Math.hypot(this._px - e.x, (this._py - 24) - (e.y - 24)) < e.size + 16) {
                    const prevInv = this._invulnTimer;
                    this.damagePlayer(e.damage, e.name);
                    if (prevInv <= 0 && !this._ended) {
                        this._forestArt?.release(e);
                        if (this._chapter.id>1 && (e.kind==='normal'||e.kind==='elite'||e.variantId==='blood_bat')) {
                            this._forestArt?.burst(this._px,this._py-22,e.kind==='elite'?'#ffba56':'#ff6090',e.kind==='elite'?32:22);
                        }
                        if (e.variantId === 'blood_bat' || e.variantId === 'night_lord_guard') {
                            e.hp = Math.min(e.maxHp, e.hp + e.maxHp * (e.variantId === 'night_lord_guard' ? 0.25 : 0.20));
                            this.spawnFloatingText(e.x, e.y - 54, '🩸嗜血回血!', '#fb7185');
                        }
                        this.moveEntityX(e, (e.x >= this._px ? 1 : -1) * 28, e.size * 0.7, 44, true);
                    }
                    if (this._ended) return;
                }
            }
        }
    }

    private updatePropsAndLoots(dt: number): void {
        for (const pr of this._props) {
            if (pr.opened) continue;
            const pd = Math.hypot(pr.x - this._px, pr.y - this._py);
            if (pr.kind === 'moon_spring') {
                if (pr.healMax === undefined) { pr.healMax = Math.round(this._maxHp * 0.65); pr.healLeft = pr.healMax; }
                if (pd < 52 && this._hp < this._maxHp && (pr.healLeft || 0) > 0) {
                    const gain = Math.min(34 * dt, this._maxHp - this._hp, pr.healLeft || 0);
                    this._hp += gain;
                    pr.healLeft = Math.max(0, (pr.healLeft || 0) - gain);
                    if (pr.healLeft <= 0) {
                        pr.opened = true;
                        if (pr.sprNode && pr.sprNode.isValid) pr.sprNode.active = false;
                        this._onToast('💧 【精灵月光泉】灵泉已枯竭！');
                    }
                }
                continue;
            }
            if (pr.kind === 'blood_altar' || pr.kind === 'abyss_obelisk' || pr.kind === 'blood_seal' || pr.kind === 'trial_monolith') continue;

            if (pd < 46) {
                if (this.isVaultSealed(pr.roomId) || this.isPathBlockedBySealedWard(this._px, this._py - 24, pr.x, pr.y - 20) || !this.hasLineOfSight(this._px, this._py - 24, pr.x, pr.y - 20)) {
                    pr.prog = 0;
                    continue;
                }
                pr.prog += dt * this._chestSpeedMult;
                if (pr.prog >= pr.dur) {
                    pr.opened = true;
                    if (pr.sprNode && pr.sprNode.isValid) pr.sprNode.active = false;
                    if (this._bloodlineKey === 'chest_speed') {
                        this._blShadowHaste = 2.5; this._dashCd = 0;
                        const plunder = this._blCards['blc_shadow_2'];
                        if (plunder) this._manaDust += 25;
                        this.spawnFloatingText(this._px, this._py - 68, plunder ? '影步疾风 · +25魔尘' : '💨影步疾风·翻滚刷新!', '#d8b4fe');
                    }
                    if (SaveManager.inst.data.onboardingStep === 1 && pr.kind === 'golden_reliquary') {
                        const ob = SaveManager.inst.advanceOnboarding(2);
                        if (ob.rewardMsg) this._onToast(ob.rewardMsg);
                    }
                    this._manaDust += Math.round((pr.kind === 'bookshelf' ? 35 : pr.kind === 'cursed_reliquary' ? 45 : pr.kind === 'golden_reliquary' ? 30 : 22) * this._bloodlineGoldDustMult);
                    if (pr.kind === 'arcane_shrine') {
                        this._onToast('✨ 星象祭坛共鸣：触发三选一！');
                        this.triggerLevelUpChoice();
                    } else if (pr.kind === 'runestone_pedestal') {
                        this._runestones += 1;
                        this._onToast('秘境符石 +1 · 可用于解封密藏');
                    } else if (pr.kind === 'cursed_reliquary') {
                        const carry = this.getBigRedCarryState();
                        const reqKills = this._chapter.id <= 2 ? 5 : this._chapter.id <= 5 ? 7 : 9;
                        this._curseKillsLeft += reqKills;
                        this._shakeTimer = 0.36;
                        const cursedRedRate = (0.09 + this._chapter.id * 0.018) * (this._isNightmare ? 1.45 : 1) * (this._isCoopPreview ? 1.15 : 1) * (1 + this._codexRedRatePct) + (this._greedLuckBonus + carry.luckAdd) * 0.06;
                        this.dropLoot(pr.x - 22, pr.y, getChapterLootByRarity(this._chapter.id, 'gold'));
                        if (Math.random() < cursedRedRate) this.dropLoot(pr.x, pr.y, this.pickChapterBigRed());
                        else this.dropLoot(pr.x, pr.y, 'loot_unid_chest');
                        this.dropLoot(pr.x + 24, pr.y, this.rollRegularLoot(true, false));
                        this.spawnFloatingText(pr.x, pr.y - 84, `☠️深渊血咒·杀${reqKills}怪解咒!`, '#ff3b4e');
                        this._onToast(`☠️ 开启【诅咒圣匣】！爆出本章重宝！深渊血咒降临：需无伤击杀 ${this._curseKillsLeft} 只魔怪解咒！`);
                    } else if (pr.guaranteedFirstRun && !SaveManager.inst.data.tutorialHeartClaimed) {
                        this.dropLoot(pr.x, pr.y, this.pickChapterBigRed());
                        this.dropLoot(pr.x + 26, pr.y, getChapterLootByRarity(this._chapter.id, 'gold'));
                    } else {
                        const carry = this.getBigRedCarryState();
                        const isGold = pr.kind === 'golden_reliquary';
                        const isBook = pr.kind === 'bookshelf';
                        const isCoffin = pr.kind === 'coffin';
                        const prRm = this._rooms[pr.roomId];
                        const prDepth = prRm ? (prRm.depth || 0) : this._currentRoomDepth;
                        const dTier = this.getDepthTier(prDepth);
                        if (isBook) {
                            this._xp += 8;
                            if (Math.random() < 0.15 && this._hp < this._maxHp) {
                                const heal = Math.round(this._maxHp * 0.18);
                                this._hp = Math.min(this._maxHp, this._hp + heal);
                                this.spawnFloatingText(pr.x, pr.y - 68, `💚月华灵露+${heal}`, '#4ade80');
                            }
                        }
                        const baseRed = pr.highRed ? (0.036 + this._chapter.id * 0.007) : isGold ? (this._chapter.bigRedChance * 0.65) : (this._chapter.bigRedChance * 0.10);
                        const pRed = baseRed * dTier.redMult * (this._isNightmare ? 1.45 : 1) * (this._isCoopPreview ? 1.15 : 1) * (1 + this._codexRedRatePct) + (this._greedLuckBonus + carry.luckAdd) * (isGold ? 0.035 : 0.008);
                        if (Math.random() < pRed) {
                            this.dropLoot(pr.x, pr.y, this.pickChapterBigRed());
                        } else if (isCoffin && Math.random() < (prDepth >= 6 ? 0.22 : 0.12)) {
                            this.dropLoot(pr.x, pr.y, 'loot_unid_chest');
                        } else {
                            this.dropLoot(pr.x, pr.y, this.rollRegularLoot(isGold, isCoffin, prDepth));
                        }
                        if (isGold && (pr.highRed || prDepth >= 6 || Math.random() < 0.55)) {
                            this.dropLoot(pr.x + 24, pr.y, Math.random() < 0.45 ? 'loot_unid_chest' : this.rollRegularLoot(true, false, prDepth));
                        }
                    }
                }
            } else {
                pr.prog = Math.max(0, pr.prog - dt);
            }
        }

        for (let i = this._groundLoots.length - 1; i >= 0; i--) {
            if (this._paused) break; // 升级和首拾双选分帧处理。
            const gl = this._groundLoots[i];
            gl.bobPhase += dt * 4;
            if (gl.noAuto) continue;
            if (Math.hypot(gl.x - this._px, gl.y - this._py) < 40) {
                if (this.isPathBlockedBySealedWard(this._px, this._py - 24, gl.x, gl.y - 16) || !this.hasLineOfSight(this._px, this._py - 24, gl.x, gl.y - 16)) continue;
                const added = this._bag.tryAddLoot(gl.lootId);
                if (added) {
                    const cfg = getLootById(gl.lootId);
                    if (gl.sprNode && gl.sprNode.isValid) gl.sprNode.destroy();
                    this._groundLoots.splice(i, 1);
                    this.spawnFloatingText(this._px, this._py - 64, `+${cfg.name}`, RARITY_COLORS[cfg.rarity]);
                    if (cfg.isBigRed) this.onPickupBigRed(added); else GameSfx.loot();
                } else if (this._fullBagToastCd <= 0) {
                    this._fullBagToastCd = 2.8;
                    if (!this._forestArt) this._onToast('🎒 背包已满！按 B 打开背包，直接拖入地面战利品替换！');
                    else if (!this._bagFullHint) this._onToast('背包空间不足 · 打开背包可用高价替换');
                }
            }
        }
    }

    private spawnEnemyAt(kind: EnemyEntity['kind'], x: number, y: number): void {
        const wv = this.getTimeWaveInfo();
        const m = this._chapter.monsterMult * (this._isNightmare ? 1.80 : 1) * (this._isCoopPreview ? 1.32 : 1);
        const dm = (this._chapter.monsterDmgMult || Math.sqrt(this._chapter.monsterMult)) * (this._isNightmare ? 1.40 : 1) * (this._isCoopPreview ? 1.12 : 1);
        const hpW = kind === 'boss' || kind === 'hunter' ? 0.96 + wv.p * 0.30 : wv.hpScale;
        const dmgW = kind === 'boss' || kind === 'hunter' ? 0.98 + wv.p * 0.28 : wv.dmgScale;
        let hp = 128 * m * hpW;
        let speed = 78 * wv.spdScale;
        let dmg = 78 * dm * dmgW;
        let wardDmg = Math.round(32 * (0.90 + wv.p * 0.60));
        let name = '深渊魔怪';
        let col = '#8d8aa6';
        let size = 18;
        let flying = false;
        let sprKey = 'enemy_normal';
        let sprW = 64;
        let sprH = 74;
        let variantId: string | undefined;
        let skillCd = kind === 'boss' ? 3.2 : 999;

        if (kind === 'variant') {
            const v = getChapterVariant(this._chapter.id);
            variantId = v.id;
            hp = 128 * m * hpW * v.hpMult;
            speed = 78 * wv.spdScale * v.spdMult;
            dmg = 78 * dm * dmgW * v.dmgMult;
            wardDmg = Math.round(38 * (0.90 + wv.p * 0.60));
            name = `${v.badge}${v.name}`;
            col = v.colorHex;
            size = 20;
            flying = v.flying;
            skillCd = v.skillCd * (0.58 + Math.random() * 0.35);
            sprKey = v.flying ? 'enemy_elite' : 'enemy_normal';
            sprW = 72; sprH = 82;
        } else if (kind === 'elite') {
            hp = 500 * m * hpW; speed = 86 * wv.spdScale; dmg = 112 * dm * dmgW; wardDmg = Math.round(58 * (0.90 + wv.p * 0.60));
            name = '石像鬼守卫'; col = '#9c6cd9'; size = 24; flying = true; sprKey = 'enemy_elite'; sprW = 86; sprH = 98;
        } else if (kind === 'hunter') {
            hp = 860 * m * hpW; speed = 108 * wv.spdScale; dmg = 136 * dm * dmgW; wardDmg = 82;
            name = '堕落猎人'; col = '#d92b4b'; size = 22; sprKey = 'enemy_hunter'; sprW = 80; sprH = 96;
        } else if (kind === 'boss') {
            hp = this._chapter.bossHp * (this._isNightmare ? 1.80 : 1) * (this._isCoopPreview ? 1.28 : 1) * hpW;
            speed = 88 * Math.min(1.24, wv.spdScale); dmg = 165 * dm * dmgW; wardDmg = 120;
            name = this._chapter.bossName; col = '#e07a32'; size = 32; sprKey = 'enemy_boss'; sprW = 132; sprH = 142;
        }

        const sprNode = SpriteLoader.createSpriteNode(sprKey, this._spriteLayer, sprW, sprH, -9999, -9999);
        this._enemies.push({
            id: this._nextId++, kind, variantId, name, x, y, vx: 0, vy: 0, onGround: false, flying,
            hp, maxHp: hp, speed, size, damage: dmg, wardDamage: wardDmg, colorHex: col, faceDir: -1,
            hitFlash: 0, hitWardCd: 0, jumpCd: 0, animPhase: Math.random() * 6,
            skillCd, castTimer: 0, lungeTimer: 0, lungeDir: 1, slowTimer: 0, phase: 1, shield: 0, maxShield: 0, stunTimer: 0, phaseTransTimer: 0, summonCount: 0, sprNode,
        });
    }

    private damagePlayer(dmg: number, source: string): void {
        if (this._ended || this._invulnTimer > 0) return;
        const bl = BLOODLINES.find(b => b.id === SaveManager.inst.data.selectedBloodlineId);
        const carry = this.getBigRedCarryState();
        const isCursed = this._curseKillsLeft > 0;
        if (!isCursed && this._bloodlineKey === 'extract_shield' && this._blPaladinShield) {
            const fastShield = !!this._blCards['blc_paladin_1'];
            const bigNova = !!this._blCards['blc_paladin_2'];
            this._blPaladinShield = false; this._blPaladinCd = fastShield ? 7.5 : 12.0; this._invulnTimer = 0.85; this._shakeTimer = 0.26;
            const nRad = bigNova ? 230 : 158;
            this._slashes.push({ x: this._px, y: this._py - 28, radius: nRad, dir: 1, full: true, colorHex: '#fbbf24', life: 0.42, maxLife: 0.42 });
            const mainW = this._weapons[0];
            const novaDmg = Math.round((mainW ? mainW.cfg.baseDamage * mainW.damageMult : 50) * 1.65);
            let hitAny = false;
            for (const e of [...this._enemies]) {
                if (Math.hypot(e.x - this._px, (e.y - 24) - (this._py - 24)) <= nRad + e.size) {
                    this.damageEnemy(e, novaDmg, '#fbbf24', 'paladin_nova', this._px);
                    this.moveEntityX(e, (e.x >= this._px ? 1 : -1) * 58, e.size * 0.7, 44, true);
                    if (bigNova && e.kind !== 'boss') e.stunTimer = Math.max(e.stunTimer || 0, 1.4);
                    hitAny = true;
                }
            }
            if (fastShield && hitAny) this._hp = Math.min(this._maxHp, this._hp + Math.round(this._maxHp * 0.10));
            this.spawnFloatingText(this._px, this._py - 72, '🛡️圣光格挡·神圣震爆!', '#fde047');
            return;
        }
        const taken = isCursed ? this._maxHp * 9 : dmg * carry.dmgMult * (this._extractProgress > 0 && bl && bl.bonusKey === 'extract_shield' ? 0.70 : 1);
        this._forestArt?.hurt();
        this._hp -= taken; GameSfx.hit();
        this._invulnTimer = 0.48;
        this._shakeTimer = isCursed ? 0.42 : 0.18;
        this.spawnFloatingText(this._px, this._py - 60, isCursed ? '☠️血咒致命!' : `-${Math.round(taken)}`, '#ff4d6d');

        if (this._hp <= 0 && this._ally && !this._ally.reviveUsed) {
            this._ally.reviveUsed = true; this._ally.x = this._px - 28; this._ally.y = this._py;
            this._hp = this._maxHp * 0.5; this._invulnTimer = 2.6; this._shakeTimer = 0.35;
            if (isCursed) this._curseKillsLeft = 0;
            this._slashes.push({ x: this._px, y: this._py - 28, radius: 190, dir: 1, full: true, colorHex: '#38bdf8', life: 0.45, maxLife: 0.45 });
            for (const e of this._enemies) {
                if (Math.hypot(e.x - this._px, e.y - this._py) < 190) e.x += (e.x >= this._px ? 1 : -1) * 90;
            }
            this._onToast(isCursed ? '银月猎手 · 拼死驱散血咒并拉起你！' : '银月猎手 · 极限拉起！回复 50% 生命并震退四周魔怪！');
            return;
        }
        if (this._hp <= 0 && this._weapons.some(w => w.id === 'shield_holy' && w.isMythicAwakened) && !this._shieldReviveUsed) {
            this._shieldReviveUsed = true; this._hp = this._maxHp * 0.45; this._invulnTimer = 2.5;
            if (isCursed) this._curseKillsLeft = 0;
            this._onToast(isCursed ? '😇 炽天使光翼触发：净化深渊血咒并锁血复活！' : '😇 炽天使光翼触发：圣光锁血复活！');
        }
        if (this._hp <= 0) this.finishBattle(false, isCursed ? `在【${this._currentRoomName}】遭【${source}】命中，触发【深渊血咒】陨落！` : `在【${this._currentRoomName}】败于【${source}】！`);
    }

    private damageEnemy(e: EnemyEntity, dmg: number, colHex: string, srcTag = '', srcX?: number): void {
        // 范围攻击的快照中可能仍有刚被连锁爆发击杀的目标。
        if (this._ended || e.hp <= 0 || e.phaseTransTimer > 0) return;
        let finalDmg = dmg;
        // 黑铁盾卫 / 堕落审判骑士正面格挡减伤
        if ((e.variantId === 'iron_guard' || e.variantId === 'fallen_templar') && srcX !== undefined && (srcX - e.x) * e.faceDir > 0) {
            finalDmg *= e.variantId === 'fallen_templar' ? 0.55 : 0.45;
            this._forestArt?.guardFlash(e);
            if (Math.random() < 0.45) this.spawnFloatingText(e.x, e.y - 68, e.variantId === 'fallen_templar' ? '⚔️圣盾减伤!' : '🛡️格挡!', '#fbbf24');
        }
        // Boss 破防虚弱期受到 1.45× 易伤！
        if (e.stunTimer > 0) finalDmg *= 1.45;
        let isCritHit = false;
        if (srcTag !== 'chain_arc' && (this._nextCritTimer > 0 || (this._perkCritChance > 0 && Math.random() < this._perkCritChance))) {
            finalDmg *= this._nextCritTimer > 0 ? 1.75 : 1.85;
            isCritHit = true;
        }
        if (srcTag !== 'chain_arc' && this._perkChainLv > 0 && Math.random() < 0.25) {
            const arcDmg = Math.round(finalDmg * (0.42 + this._perkChainLv * 0.18));
            let jumps = 0;
            for (const o of [...this._enemies]) {
                if (o.id === e.id || jumps >= 2) continue;
                if (Math.hypot(o.x - e.x, o.y - e.y) < 170) {
                    jumps += 1;
                    this._slashes.push({ x: (e.x + o.x) / 2, y: (e.y + o.y) / 2 - 24, radius: 44, dir: 1, full: true, colorHex: '#38bdf8', life: 0.16, maxLife: 0.16 });
                    this.damageEnemy(o, arcDmg, '#38bdf8', 'chain_arc', e.x);
                }
            }
        }

        // 电弧击杀引发的升级震爆可能已经结算当前目标。
        if (e.hp <= 0) return;
        // 玩家连续命中（含护盾）才暴露进攻位置。队友、陷阱、召物和反伤不代替玩家暴露。
        if (e.kind === 'boss' && this._bloodlineKey === 'chest_speed' && this._stealthTimer > 0
            && this._smokeTimer <= 0 && finalDmg > 0 && srcTag !== 'ally' && srcTag !== 'ward'
            && srcTag !== 'environment' && srcTag !== 'necro_minion' && srcTag !== 'chain_arc'
            && Math.hypot(this._px - e.x, this._py - e.y) < 540) {
            const hits = e.shadowHits;
            if (!hits) e.shadowHits = { time: 0, sustained: false, x: this._px, y: this._py };
            else {
                if (hits.time > 0) hits.sustained = true;
                hits.time = 0;
                hits.x = this._px; hits.y = this._py;
            }
        }
        // Boss P2 魔能护盾吸收与击破虚弱晕眩
        if (e.shield > 0) {
            e.shield -= finalDmg;
            e.hitFlash = 0.1;
            if (Math.random() < 0.55) this.spawnFloatingText(e.x, e.y - 56, `🛡️-${Math.round(finalDmg)}`, '#38bdf8');
            if (e.shield <= 0) {
                e.shield = 0;
                e.stunTimer = 2.6;
                e.castTimer = 0; e.counterAim = undefined;
                this._hitStopTimer = 0.06;
                this._shakeTimer = 0.35;
                this._slashes.push({ x: e.x, y: e.y - 36, radius: 170, dir: 1, full: true, colorHex: '#fde047', life: 0.45, maxLife: 0.45 });
                this.spawnFloatingText(e.x, e.y - 102, '破盾 · 虚弱', '#fde047');
                this._onToast('护盾击破 · 2.6 秒内伤害提高 45%');
            }
            return;
        }

        this._forestArt?.burst(e.x,e.y-26,colHex,finalDmg>=e.hp?54:isCritHit?32:18);
        e.hp -= finalDmg; GameSfx.hit();
        e.hitFlash = 0.12;
        if (Math.random() < 0.55 || isCritHit) this.spawnFloatingText(e.x, e.y - 54, `${isCritHit ? '💥' : ''}${Math.round(finalDmg)}${e.stunTimer > 0 || isCritHit ? '!' : ''}`, isCritHit || e.stunTimer > 0 ? '#fde047' : colHex);

        // Boss 血量跌破 55% 触发 P2 狂暴转阶段 + 展开厚重魔能护盾！
        if (e.kind === 'boss' && e.phase === 1 && e.hp > 0 && e.hp <= e.maxHp * 0.55) {
            e.phase = 2;
            e.phaseTransTimer = 1.1;
            e.castTimer = 0; e.counterAim = undefined;
            e.lungeTimer = 0;
            e.skillCd = 1.8;
            e.maxShield = Math.round(e.maxHp * 0.28);
            e.shield = e.maxShield;
            e.speed *= 1.22;
            this._shakeTimer = 0.48;
            this._slashes.push({ x: e.x, y: e.y - 36, radius: 240, dir: 1, full: true, colorHex: '#ff2a4b', life: 0.55, maxLife: 0.55 });
            this.spawnFloatingText(e.x, e.y - 110, '🔥 P2狂暴 · 厚盾展开!', '#ff3b4e');
            this._onToast(`${e.name}进入狂暴 · 击破护盾可使其虚弱`);
            return;
        }

        if (e.hp <= 0) {
            if (e.sprNode && e.sprNode.isValid && !this._forestArt?.fall(e)) e.sprNode.destroy();
            this._enemies = this._enemies.filter(x => x.id !== e.id);
            if (this._curseKillsLeft > 0) {
                this._curseKillsLeft -= 1;
                if (this._curseKillsLeft > 0) {
                    this.spawnFloatingText(this._px, this._py - 84, `☠️血咒 -1 (剩${this._curseKillsLeft})`, '#f43f5e');
                } else {
                    this._curseBuffTimer = 20;
                    const heal = Math.round(this._maxHp * 0.40);
                    this._hp = Math.min(this._maxHp, this._hp + heal);
                    this._shakeTimer = 0.25;
                    this._slashes.push({ x: this._px, y: this._py - 28, radius: 180, dir: 1, full: true, colorHex: '#fde047', life: 0.45, maxLife: 0.45 });
                    this.spawnFloatingText(this._px, this._py - 90, '✨血咒解除·破咒狂喜!', '#fde047');
                    this._onToast('✨ 深渊血咒解除！回复 40% 生命，获 20 秒【破咒狂喜】(+22%攻 / +12%速)！');
                }
            }
            this._manaDust += Math.round((e.kind === 'boss' ? 150 : e.kind === 'hunter' ? 80 : e.kind === 'elite' ? 40 : e.kind === 'variant' ? 22 : 12) * this._bloodlineGoldDustMult);
            if (e.variantId === 'soul_bomber' && e.castKind !== 'explode') {
                this._slashes.push({ x: e.x, y: e.y - 24, radius: 92, dir: 1, full: true, colorHex: '#34d399', life: 0.35, maxLife: 0.35 });
                if (Math.hypot(this._px - e.x, (this._py - 24) - (e.y - 24)) < 92) {
                    this.damagePlayer(Math.round(e.damage * 1.1), `${e.name}·亡语冥爆`);
                }
            }
            if (srcTag === 'mythic_whip') {
                this._slashes.push({ x: e.x, y: e.y - 26, radius: 105, dir: 1, full: true, colorHex: '#ff3b4e', life: 0.28, maxLife: 0.28 });
                for (const o of [...this._enemies]) if (Math.hypot(o.x - e.x, o.y - e.y) < 105) this.damageEnemy(o, dmg * 0.65, '#ff3b4e', 'environment');
            } else if (srcTag === 'mythic_flask') {
                const bonus = Math.round(180 * this._chapter.id);
                this._bonusGold += bonus;
                this.spawnFloatingText(e.x, e.y - 72, `+${bonus}金`, '#fde047');
            } else if (srcTag === 'alch_pool') {
                const alchBonus = Math.round((e.kind === 'boss' ? 350 : e.kind === 'hunter' ? 180 : e.kind === 'elite' ? 80 : e.kind === 'variant' ? 45 : 25) * this._chapter.id);
                this._bonusGold += alchBonus;
                this.spawnFloatingText(e.x, e.y - 74, `⚗️点金双倍+${alchBonus}金`, '#34d399');
            }
            if (this._bloodlineKey === 'greed_fortune' && (e.kind === 'elite' || e.kind === 'hunter' || e.kind === 'boss' || Math.random() < (this._blCards['blc_alch_1'] ? 0.70 : 0.35))) {
                const alchAdv = !!this._blCards['blc_alch_1'];
                const mainW = this._weapons[0];
                const poolDmg = Math.round((mainW ? mainW.cfg.baseDamage * mainW.damageMult : 44) * (alchAdv ? 0.90 : 0.45));
                this._projectiles.push({ x: e.x, y: e.y - 6, vx: 0, vy: 0, damage: poolDmg, radius: alchAdv ? 110 : 78, life: 2.6, tickAcc: 0, colorHex: '#34d399', pierce: 99, isPool: true, srcTag: 'alch_pool', hitIds: [] });
                this.spawnFloatingText(e.x, e.y - 60, '⚗️点金爆弹!', '#6ee7b7');
            }
            if (this._bloodlineKey === 'elite_heal') {
                const maxStacks = this._blCards['blc_crimson_1'] ? 8 : 5;
                const dualWave = !!this._blCards['blc_crimson_2'];
                const prevStacks = this._blFuryStacks;
                this._blFuryStacks = Math.min(maxStacks, prevStacks + 1);
                this._blFuryTimer = this._blCards['blc_crimson_1'] ? 12.0 : 8.0;
                this._blCrimsonKills += 1;
                const trigStep = dualWave ? 2 : 3;
                if (this._blCrimsonKills % trigStep === 0 || (this._blFuryStacks === maxStacks && prevStacks < maxStacks)) {
                    const mainW = this._weapons[0];
                    const waveDmg = Math.round((mainW ? mainW.cfg.baseDamage * mainW.damageMult : 50) * 1.45);
                    const dirs = dualWave ? [-1, 1] : [this._faceDir];
                    dirs.forEach(d => this._projectiles.push({ x: this._px + d * 16, y: this._py - 28, vx: d * 440, vy: 0, damage: waveDmg, radius: 24, life: 0.62, colorHex: '#f43f5e', pierce: 8, ghostWall: true, hitIds: [] }));
                    this._slashes.push({ x: this._px, y: this._py - 28, radius: 135, dir: this._faceDir, full: dualWave, colorHex: '#f43f5e', life: 0.32, maxLife: 0.32 });
                    this._hp = Math.min(this._maxHp, this._hp + Math.round(this._maxHp * (dualWave ? 0.06 : 0.03)));
                    this.spawnFloatingText(this._px, this._py - 76, `${dualWave ? '🌙猩红双月斩!' : '🩸猩红血斩!'} (${this._blFuryStacks}/${maxStacks})`, '#fb7185');
                }
            }
            if (this._perkVampPact) this._hp = Math.min(this._maxHp, this._hp + Math.round(this._maxHp * 0.025));
            if (this._perkTimeThief > 0 && (e.kind === 'elite' || e.kind === 'hunter' || e.kind === 'boss')) {
                this._remainSec += this._perkTimeThief;
                this.spawnFloatingText(this._px, this._py - 92, `⏳时间窃取 +${this._perkTimeThief}s`, '#c4b5fd');
            }
            const carry = this.getBigRedCarryState();
            if (carry.killGold > 0) { this._bonusGold += carry.killGold; this.spawnFloatingText(e.x, e.y - 78, `+${carry.killGold}金`, '#fde047'); }
            if (e.kind === 'boss' || e.kind === 'elite' || e.kind === 'hunter') this._hitStopTimer = 0.035;

            const bl = BLOODLINES.find(b => b.id === SaveManager.inst.data.selectedBloodlineId);
            const xpGain = (e.kind === 'boss' ? 145 : e.kind === 'hunter' ? 72 : e.kind === 'elite' ? 36 : e.kind === 'variant' ? 20 : 11) * (bl && bl.bonusKey === 'exp' ? 1.28 : 1) * carry.xpMult;
            this._xp += xpGain;
            const blizzardGold = this._biomeEventKind === 'blizzard' ? 1.35 : 1;
            const erm = this.roomAtPos(e.x, e.y);
            const dTier = this.getDepthTier(erm ? erm.depth : this._currentRoomDepth);
            this._bonusGold += Math.round((e.kind === 'boss' ? 350 : e.kind === 'hunter' ? 180 : e.kind === 'elite' ? 80 : e.kind === 'variant' ? 45 : 25) * this._chapter.id * blizzardGold * dTier.goldMult * this._bloodlineGoldDustMult);
            if ((e.kind === 'elite' || e.kind === 'hunter' || e.kind === 'boss') && !this._gateCharged) {
                this.awakenExtractGates(`斩杀${e.name}充能`);
            }
            if (this._xp >= this._xpNeed) {
                this._xp -= this._xpNeed; this._level += 1; this._xpNeed = Math.round(this._xpNeed * 1.36 + 35);
                if (this._bloodlineKey === 'exp') {
                    const heal = Math.round(this._maxHp * 0.15);
                    const recovered = Math.round(Math.min(heal, this._maxHp - this._hp));
                    this._hp = Math.min(this._maxHp, this._hp + heal);
                    const main = this._weapons[0];
                    const burst = Math.round((main ? main.cfg.baseDamage * main.damageMult : 50) * (this._blCards['blc_arcane_2'] ? 1.5 : 0.75));
                    this._slashes.push({ x: this._px, y: this._py - 28, radius: 165, dir: 1, full: true, colorHex: '#60a5fa', life: 0.42, maxLife: 0.42 });
                    for (const en of [...this._enemies]) {
                        if (en.hp <= 0 || Math.hypot(en.x - this._px, en.y - this._py) >= 165) continue;
                        this.damageEnemy(en, burst, '#60a5fa', 'arcane_lv', this._px);
                        if (en.hp > 0) this.moveEntityX(en, (en.x >= this._px ? 1 : -1) * 65, en.size * 0.7, 44, true);
                    }
                    this.spawnFloatingText(this._px, this._py - 84, recovered > 0 ? `✨奥术涌流 +${recovered}血` : '奥术涌流', '#93c5fd');
                }
                this.triggerLevelUpChoice();
            }
            if ((e.kind === 'elite' || e.kind === 'hunter' || e.kind === 'boss') && bl && bl.bonusKey === 'elite_heal') {
                this._hp = Math.min(this._maxHp, this._hp + this._maxHp * 0.18);
            }
            if (e.kind === 'boss') {
                this._bossKilled = true; GameSfx.bigRed();
                const bossRedRate = (0.14 + this._chapter.id * 0.018) * (this._isNightmare ? 1.38 : 1) * (this._isCoopPreview ? 1.15 : 1) * (1 + this._codexRedRatePct);
                if (Math.random() < bossRedRate) {
                    this._onToast(`领主掉落本章大红，成功撤离才计入试炼`);
                    this.dropLoot(e.x, e.y, this.pickChapterBigRed());
                } else {
                    this._onToast(`领主掉落两件传说珍宝，成功撤离才计入试炼`);
                    this.dropLoot(e.x - 16, e.y, getChapterLootByRarity(this._chapter.id, 'gold'));
                    this.dropLoot(e.x + 12, e.y, getChapterLootByRarity(this._chapter.id, 'gold'));
                }
                this.dropLoot(e.x + 34, e.y, 'loot_unid_chest');
            } else if (e.kind === 'hunter') {
                this._runestones += 1;
                this._onToast('击败堕落猎人 · 获得秘境符石与珍宝');
                const hunterRedRate = (0.045 + this._chapter.id * 0.008) * (this._isNightmare ? 1.4 : 1) * (this._isCoopPreview ? 1.15 : 1) * (1 + this._codexRedRatePct);
                this.dropLoot(e.x - 16, e.y, getChapterLootByRarity(this._chapter.id, 'gold'));
                this.dropLoot(e.x + 16, e.y, Math.random() < hunterRedRate ? this.pickChapterBigRed() : 'loot_unid_chest');
            } else if (e.kind === 'elite') {
                if (Math.random() < 0.25 && this._hp < this._maxHp) {
                    const heal = Math.round(this._maxHp * 0.15);
                    this._hp = Math.min(this._maxHp, this._hp + heal);
                    this.spawnFloatingText(e.x, e.y - 74, `💚月华灵露+${heal}`, '#4ade80');
                }
                const eliteRedRate = (0.014 + this._chapter.id * 0.003 + this._greedLuckBonus * 0.012) * (this._isNightmare ? 1.4 : 1) * (this._isCoopPreview ? 1.15 : 1) * (1 + this._codexRedRatePct);
                this.dropLoot(e.x, e.y, Math.random() < eliteRedRate ? this.pickChapterBigRed() : getChapterLootByRarity(this._chapter.id, 'purple'));
                if (this._blCards['blc_alch_2']) this.dropLoot(e.x - 18, e.y, this.rollRegularLoot(true, false));
                if (Math.random() < 0.22) this.dropLoot(e.x + 20, e.y, 'loot_unid_chest');
            } else if (e.kind === 'variant') {
                if (Math.random() < 0.32) this.dropLoot(e.x, e.y, this.rollRegularLoot(false, true));
            } else if (Math.random() < 0.18) {
                this.dropLoot(e.x, e.y, this.rollRegularLoot(false, false));
            }
        }
    }

    private pickChapterBigRed(): string {
        const pool = getChapterExclusiveBigReds(this._chapter.id);
        return pool[Math.floor(Math.random() * pool.length)].id;
    }

    private rollRegularLoot(high: boolean, coffin = false, depth = 3): string {
        const r = Math.random();
        if (depth >= 6) {
            if (high) return getChapterLootByRarity(this._chapter.id, r < 0.42 ? 'gold' : r < 0.85 ? 'purple' : 'blue');
            if (coffin) return getChapterLootByRarity(this._chapter.id, r < 0.14 ? 'gold' : r < 0.48 ? 'purple' : r < 0.85 ? 'blue' : 'green');
            return getChapterLootByRarity(this._chapter.id, r < 0.10 ? 'gold' : r < 0.36 ? 'purple' : r < 0.72 ? 'blue' : 'green');
        }
        if (depth <= 2) {
            if (high) return getChapterLootByRarity(this._chapter.id, r < 0.12 ? 'gold' : r < 0.42 ? 'purple' : 'blue');
            if (coffin) return getChapterLootByRarity(this._chapter.id, r < 0.04 ? 'purple' : r < 0.24 ? 'blue' : r < 0.62 ? 'green' : 'white');
            return getChapterLootByRarity(this._chapter.id, r < 0.14 ? 'blue' : r < 0.48 ? 'green' : 'white');
        }
        if (high) return getChapterLootByRarity(this._chapter.id, r < 0.20 ? 'gold' : r < 0.58 ? 'purple' : 'blue');
        if (coffin) return getChapterLootByRarity(this._chapter.id, r < 0.08 ? 'purple' : r < 0.34 ? 'blue' : r < 0.72 ? 'green' : 'white');
        return getChapterLootByRarity(this._chapter.id, r < 0.04 ? 'purple' : r < 0.22 ? 'blue' : r < 0.58 ? 'green' : 'white');
    }

    private dropLoot(x: number, y: number, lootId: string, noAuto = false): GroundLootEntity {
        let ly = y;
        const tx = Math.floor(x / DC_TILE);
        let ty = Math.floor(y / DC_TILE);
        while (ty < DC_MAP_H - 2 && this.tileAt(tx, ty) === 0) ty++;
        if (ty < DC_MAP_H - 1 && this.tileAt(tx, ty) !== 0) ly = ty * DC_TILE;
        const cfg = getLootById(lootId);
        let sprNode: Node | undefined;
        if (this._forestArt) {
            const size=cfg.isBigRed?54:cfg.rarity==='gold'?46:36;
            sprNode=chapterIcon(this._spriteLayer,lootId,size,-9999,-9999);
        }
        if (!sprNode && cfg.isBigRed) sprNode = SpriteLoader.createSpriteNode(lootId, this._spriteLayer, 54, 54, -9999, -9999);
        const entity: GroundLootEntity = {
            id: this._nextId++, x: Math.max(DC_TILE * 2 + 16, Math.min(DC_WORLD_W - DC_TILE * 2 - 16, x)), y: ly,
            lootId, red: !!cfg.isBigRed, bobPhase: Math.random() * 6, noAuto, sprNode,
        };
        this._groundLoots.push(entity);
        return entity;
    }

    // Creator 3.8.8 Web Mobile 会把字符串展开编译成 [].concat(text)，只量到首字。
    // 逐码点预留单行宽度，包含粗体和描边。首次布局尚未生成字形，避免强制刷新纹理。
    private floatWidth(text:string,size:number) {
        let units=0;
        for(let i=0;i<text.length;i++){
            const code=text.codePointAt(i)!;
            units+=code<128 ? .66 : 1.04;
            if(code>0xffff)i++;
        }
        return Math.ceil(units*size)+14;
    }

    private spawnFloatingText(wx: number, wy: number, text: string, colorHex: string): void {
        const forest=!!this._forestArt;
        if (forest && /伏击第|最终截杀|P2狂暴|震荡波!跳跃|血月突袭!跳|魔能弹幕!|深渊召仆!/.test(text)) return;
        const hurt=forest && /^-\d/.test(text);
        const amount=forest && /^(💥)?\d/.test(text);
        // 仅合并同帧同名的拾取提示或同色同值的伤害，不合并背包物件或判定。
        const pickup=forest && text.startsWith('+') && !/^\+\d/.test(text);
        const key=amount || pickup?colorHex+text:'';
        if (key) {
            const prev=this._floats.find(f=>f.life===.72 && f.burst?.key===key &&
                Math.abs(f.wx-wx)<75 && Math.abs(f.wy-wy)<42);
            if (prev?.burst) {
                const burst=prev.burst;
                burst.label.string=text.replace(/^💥/,'')+' ×'+(++burst.count);
                prev.width=this.floatWidth(burst.label.string,burst.label.fontSize);
                return;
            }
        }
        const caption=forest?text.replace(/^⚡完美闪避.*$/,'完美闪避')
            .replace(/^🛡️-/,'盾 −').replace(/^[\u{1f300}-\u{1faff}\u2600-\u27bf\ufe0f]+ */u,''):text;
        const size=forest?(hurt?22:amount?19:17):20;
        const width=forest?this.floatWidth(caption,size):200;
        const lb = createLabel(caption, this._worldLayer || this._hudRoot, size, hurt?'#ff837b':colorHex, width, 32, 0, 0, 'center', true);
        if(forest) {
            // 让 Cocos 按实际字形生成单行纹理。SHRINK 在 WebKit 上会把带描边的中文缩成小点。
            lb.overflow=Label.Overflow.NONE;
            lb.enableWrapText=false;
            lb.enableOutline=true;
            lb.outlineWidth=2;
            lb.outlineColor=hexColor('#100c1a');
        }
        this._floats.push({node:lb.node,wx,wy,life:.72,width,burst:key?{key,count:1,label:lb}:undefined,priority:hurt?0:amount?2:1});
    }

    // ==================== 地形布局、视口裁剪与精灵同步 ====================
    private rebuildTerrain(): void {
        const grid = terrainMask(this._grid,this._rooms,this._crackedWalls);
        this._terrain.setLayout(buildTerrain(grid,DC_TILE,this._chapter.id,this._chapter.accentHex,this._rooms),grid,DC_TILE);
    }

    // 普通章节沿用石材图集。砖缝、玻璃与灯架只在房间首次可见时绘制一次。
    private roomInterior(rm:BiomeRoom,w:number,h:number):Node {
        const root=createUINode('Interior_'+rm.id,this._worldGfx.node,w,h);
        const g=root.addComponent(Graphics);
        g.lineWidth=1;
        g.strokeColor=hexColor('#03020a',76);
        for(let y=0;y<h;y+=32){
            g.moveTo(0,-y);g.lineTo(w,-y);
            for(let x=(y/32%2)*28;x<w;x+=56){g.moveTo(x,-y);g.lineTo(x,-Math.min(y+32,h))}
        }
        g.stroke();
        const danger=rm.role==='vault'||rm.role==='boss'||rm.role==='arena';
        const windows=Math.max(1,Math.floor(rm.tw/3));
        const top=-Math.min(85,h*.38);
        for(let i=0;i<windows;i++){
            const x=(i+.5)*w/windows;
            chapelWindow(root,x,top,this._chapter.id,this._chapter.accentHex,danger);
        }
        g.strokeColor=hexColor('#090712',224);
        g.lineWidth=2;
        const count=rm.tw>=16?3:1;
        for(let i=0;i<count;i++){
            const x=(i+.5)*w/count,y=-29;
            wash(root,184,184,x,y,danger?'garnet':'lantern').name='Flame'+i;
            g.moveTo(x,0);g.lineTo(x,y+7);g.stroke();
            g.fillColor=hexColor('#170d16');
            g.moveTo(x,y+12);g.lineTo(x+8,y+3);g.lineTo(x+5,y-8);
            g.lineTo(x,y-12);g.lineTo(x-5,y-8);g.lineTo(x-8,y+3);g.close();g.fill();
            g.fillColor=hexColor(danger?'#ff7993':'#ffb546');
            g.ellipse(x,y,4,6);g.fill();
            g.fillColor=hexColor('#ffe9ac');g.circle(x,y,2);g.fill();
        }
        this._interiors.set(rm.id,root);
        return root;
    }

    // 机关共用原有战斗时钟。地面镶边标示触发宽度，亮芯只在判定期出现。
    private drawTrap(fx:Graphics,tr:TrapEntity,x:number,y:number,top:number):void {
        const time=this._forestArt?.clock || 0;
        const pulse=.5+.5*Math.sin(time*8);
        if(tr.kind==='watcher_eye'){
            const beam=x+Math.sin(tr.angle)*95;
            const alert=tr.alertCd>5, ready=tr.alertCd<=0;
            const color=alert?'#ff7069':ready?'#d29aff':'#907caa';
            // 检测取所在列，不随高度收窄。冷却时熄灭光柱。
            if(ready){
                fx.fillColor=hexColor(color,38);
                fx.rect(beam-34,y,68,top-y);fx.fill();
                fx.strokeColor=hexColor(color,126);fx.lineWidth=1.5;
                for(const d of [-1,1]){
                    fx.moveTo(beam+d*34,y);fx.lineTo(beam+d*34,top);
                    fx.lineTo(x,top+5);fx.stroke();
                }
                fx.fillColor=hexColor('#e9cafa',176);fx.ellipse(beam,y+2,34,3);fx.fill();
            }
            fx.fillColor=hexColor('#1a0e2a',244);fx.ellipse(x,top,23,14);fx.fill();
            fx.strokeColor=hexColor('#dfb775');fx.lineWidth=2;
            fx.moveTo(x-24,top);fx.quadraticCurveTo(x,top+24,x+24,top);
            fx.quadraticCurveTo(x,top-24,x-24,top);fx.stroke();
            fx.fillColor=hexColor(color);fx.ellipse(x+tr.angle*8,top,7,ready||alert?9:2);fx.fill();
            if(ready||alert){fx.fillColor=hexColor('#fff2de');fx.ellipse(x+tr.angle*8,top,2,6);fx.fill()}
            return;
        }
        if(tr.kind==='void_vortex'){
            const active=tr.phase>tr.cycle-2.2;
            const r=active?155:30;
            const a=time*(active?2.6:.6);
            fx.fillColor=hexColor('#311539',200);fx.circle(x,y,active?30:17);fx.fill();
            fx.strokeColor=hexColor('#e3aeff',active?217:113);fx.lineWidth=2;
            fx.circle(x,y,active?30:17);fx.stroke();
            for(let i=0;i<4;i++){
                const angle=a+i*Math.PI/2;
                fx.lineWidth=active?3:1.5;
                fx.strokeColor=hexColor('#c992ff',active?159:122);
                fx.arc(x,y,r,angle,angle+.73,false);fx.stroke();
                if(active){
                    const t=(time*1.3+i*.25)%1,d=145-108*t;
                    fx.lineWidth=1+2*t;fx.strokeColor=hexColor('#eaadff',Math.round(206*Math.sin(t*Math.PI)));
                    fx.arc(x,y,d,angle-.66,angle+.08,false);fx.stroke();
                }
            }
            fx.fillColor=hexColor('#a073dc',150);fx.ellipse(x,y,9,4);fx.fill();
            return;
        }
        if(tr.kind==='thorns'){
            const fire=tr.state==='sprung', warn=tr.state==='arming';
            const color=fire?'#d894f9':warn?'#ff6356':'#9e7db6';
            const width=warn||fire?32:28;
            fx.fillColor=hexColor('#211127',239);fx.ellipse(x,y+2,width,5);fx.fill();
            fx.strokeColor=hexColor(color,warn?255:186);fx.lineWidth=2;
            fx.ellipse(x,y+3,width,5);fx.stroke();
            if(warn){
                fx.strokeColor=hexColor('#ffd99b');fx.lineWidth=3;
                fx.arc(x,y+14,13,Math.PI*.5,Math.PI*(.5+2*(1-tr.timer/.55)),false);fx.stroke();
            }
            for(let i=-2;i<=2;i++){
                const dx=x+i*12,h=(fire?30:warn?14+pulse*5:10)-Math.abs(i)*2;
                fx.fillColor=hexColor(color);fx.moveTo(dx-6,y+4);fx.lineTo(dx+i*2,y+h);
                fx.lineTo(dx+6,y+4);fx.close();fx.fill();
                fx.strokeColor=hexColor('#ffe2c1',195);fx.lineWidth=1;
                fx.moveTo(dx-5,y+4);fx.lineTo(dx+i*2,y+h);fx.stroke();
            }
            return;
        }
        const ice=tr.kind==='frost_beam';
        const remaining=tr.cycle-tr.phase;
        const activeFor=ice?1.15:1.25;
        const fire=remaining<activeFor,warn=!fire&&remaining<activeFor+1.1;
        const w=ice?22:26,h=ice?top-y:120;
        const color=ice?'#76e7ff':'#ff873e',hot=ice?'#e2fbff':'#fff2a6';
        fx.fillColor=hexColor('#180e23',235);fx.ellipse(x,y+3,w+3,8);fx.fill();
        fx.strokeColor=hexColor(color,fire||warn?250:135);fx.lineWidth=2;
        fx.ellipse(x,y+3,w,6);fx.stroke();
        if(ice){fx.ellipse(x,top,w,5);fx.stroke()}
        if(!warn&&!fire)return;
        fx.fillColor=hexColor(color,fire?93:32);fx.rect(x-w,y,w*2,h);fx.fill();
        fx.strokeColor=hexColor(color,fire?207:Math.round(122+111*pulse));fx.lineWidth=2;
        for(const d of [-1,1]){
            fx.moveTo(x+w*d,y);fx.lineTo(x+w*d,y+h);fx.lineTo(x+(w-8)*d,y+h);fx.stroke();
        }
        const progress=fire?1:1-(remaining-activeFor)/1.1;
        fx.fillColor=hexColor(hot,247);fx.ellipse(x,y+3,w*progress,3);fx.fill();
        if(fire){
            for(let i=-1;i<=1;i++){
                const cx=x+i*w*.53;
                const height=ice?h:h*(1-.21*Math.abs(i)-.085*Math.sin(time*19+i));
                fx.fillColor=hexColor(i===0?hot:color,208);
                fx.moveTo(cx-6,y+4);fx.lineTo(cx+(ice?0:Math.sin(time*20+i)*6),y+height);
                fx.lineTo(cx+6,y+4);fx.close();fx.fill();
            }
        }
        for(let i=0;i<5;i++){
            const t=(i*.2+time*(fire?1.3:.65))%1;
            const px=x+Math.sin(i*5+time)*w*.74,py=y+h*(ice?1-t:t);
            fx.fillColor=hexColor(hot,191);fx.ellipse(px,py,1.7,fire?5:3);fx.fill();
        }
    }

    private renderBiomeWorld(): void {
        let g = this._worldGfx;
        const fx = this._fxGfx;
        g.clear();
        fx.clear();

        const shkX = this._shakeTimer > 0 ? (Math.random() - 0.5) * 12 : 0;
        const shkY = this._shakeTimer > 0 ? (Math.random() - 0.5) * 12 : 0;
        const toSX = (wx: number) => (wx - this._camX) + shkX;
        const toSY = (wy: number) => -(wy - this._camY) - 60 + shkY; // 世界 Y 向下转 Cocos Y 向上

        // 屏外节点仅停止绘制。寻路、碰撞、战斗时钟和掉落照常更新。
        const viewport=view.getVisibleSize();
        const halfWidth=this._worldLayer?viewport.width/(2*this._worldLayer.scale.x):Infinity;
        const halfHeight=this._worldLayer?viewport.height/(2*this._worldLayer.scale.y):Infinity;
        const inView=(x:number,y:number,pad:number)=>Math.abs(x)<=halfWidth+pad && Math.abs(y)<=halfHeight+pad;
        if (this._terrain.hasBackdrop && this._distantSpires?.active) {
            this._distantSpires.active=false;
            for (const room of this._interiors.values()) room.active=false;
        }
        if (!this._terrain.hasBackdrop) {
            const hw=halfWidth+4,hh=halfHeight+4;
            if(this._distantSpires){
                const scale=Math.max(1,hw/388,hh/715);
                this._distantSpires.setScale(scale,scale,1);
                this._distantSpires.setPosition((DC_WORLD_W/2-this._camX)*.049,(this._camY-DC_MAP_H*DC_TILE/2)*.038);
                if(this._bloodMoonTriggered){
                    g.fillColor=hexColor('#49041c',115);
                    g.rect(-hw,-hh,hw*2,hh*2);g.fill();
                }
            }else{
                g.fillColor=hexColor(this._bloodMoonTriggered?'#240610':this._chapter.wallHex);
                g.rect(-hw,-hh,hw*2,hh*2);g.fill();
                g.fillColor=hexColor('#03020a',95);
                for(let x=-(this._camX*.16)%160-hw;x<hw;x+=160){
                    g.moveTo(x,-hh);g.lineTo(x+24,hh*.32);g.lineTo(x+48,hh*.64);
                    g.lineTo(x+72,hh*.32);g.lineTo(x+96,-hh);g.close();g.fill();
                }
            }
            // 房间内壁底色
            for (const rm of this._rooms) {
                const x0 = toSX(rm.tx * DC_TILE);
                const yBot = toSY((rm.ty + rm.th) * DC_TILE);
                const rw = rm.tw * DC_TILE;
                const rh = rm.th * DC_TILE;
                const cached=this._interiors.get(rm.id);
                if(x0+rw < -hw||x0>hw||yBot+rh < -hh||yBot>hh){
                    if(cached?.active)cached.active=false;
                    continue;
                }
                if(this._chapter.id!==1){
                    const decor=cached||this.roomInterior(rm,rw,rh);
                    if(!decor.active)decor.active=true;
                    decor.setPosition(x0,yBot+rh);
                    const time=this._forestArt?.clock || 0;
                    for(let i=0;i<(rm.tw>=16?3:1);i++){
                        const light=decor.getChildByName('Flame'+i);
                        const scale=1+.06*Math.sin(time*7+rm.id+i);
                        light?.setScale(scale,scale,1);
                    }
                }
                g.fillColor = hexColor(rm.role === 'vault' ? '#2c0a16' : rm.role === 'boss' ? '#24101d' : rm.role === 'arena' ? '#261224' : this._chapter.bgHex, 255);
                g.rect(x0, yBot, rw, rh);
                g.fill();
            }
            for (const c of this._corridors) {
                const x0 = toSX(c.x0 * DC_TILE);
                const yBot = toSY((c.y0 + c.h) * DC_TILE);
                g.fillColor = hexColor(this._chapter.bgHex, 255);
                g.rect(x0, yBot, c.w * DC_TILE, c.h * DC_TILE);
                g.fill();
            }
        }

        g = this._surfaceGfx;
        g.clear();
        const closeEnemies=this._melee.arrange(this._enemies,this._px,this._py);
        const crowded=this._melee.crowded;
        const cue=crowded?this._cueGfx:fx;
        this._cueGfx.clear();
        this._terrain.draw(g,toSX(0),toSY(0),this._camX,this._camY,this._bloodMoonTriggered,this._chapter.accentHex,
            crowded?cue:undefined,this._px,this._py);
        for (const cw of this._crackedWalls) {
            if (cw.broken) continue;
            const x=toSX(cw.x), y=toSY(cw.y-cw.h/2);
            if (Math.abs(x)>460 || Math.abs(y)>740) continue;
            g.strokeColor = hexColor(cw.hitFlash>0?'#ffffff':'#e879f9',225);
            g.lineWidth=2.2;
            g.moveTo(x-18,y+24); g.lineTo(x+3,y); g.lineTo(x-5,y-13); g.lineTo(x+12,y-28);
            g.moveTo(x+3,y); g.lineTo(x+19,y+14); g.stroke();
        }

        // 角斗厅封室与星门是否在视野内无关。
        if(this._arenaTrial){
            const arena=this._rooms[this._arenaTrial.roomId];
            const alpha=Math.round(181+60*Math.sin((this._forestArt?.clock||0)*8));
            fx.strokeColor=hexColor('#ff3959',alpha);fx.lineWidth=3;
            fx.rect(toSX(arena.tx*DC_TILE)+2,toSY(arena.floorY)+2,arena.tw*DC_TILE-4,arena.th*DC_TILE-4);
            fx.stroke();
        }

        // 全图 3 处撤离点（脉冲翡翠光圈 / 携红伏击战红色防御圈 + 精灵）
        this._extractGates.forEach((gate, i) => {
            const gx = toSX(gate.x);
            const gy = toSY(gate.y);
            const node = this._starGateNodes[i];
            if (this._rooms[gate.roomId]?.hidden) {
                if (node?.isValid) node.active=false;
                return;
            }
            if (node && node.isValid) {
                if(this._forestArt) node.active=inView(gx,gy,135);
                const painted=this._forestArt?.prop(node,this._gateCharged?'awake':'gate');
                node.setPosition(gx,gy+(painted?0:56),0);
            }
            const isAmbushGate = this._ambush.active && this._ambush.gateIdx === i;
            if (gx >= -480 && gx <= 480 && gy >= -700 && gy <= 700) {
                if (isAmbushGate) {
                    if(this._forestArt) {
                        // 半径与守点距离完全相同，中心落在角色脚底的判定平面。
                        const t=this._forestArt.clock;
                        fx.strokeColor=hexColor('#ff3745',68);fx.lineWidth=9;
                        fx.circle(gx,gy,122);fx.stroke();
                        fx.strokeColor=hexColor('#ff7667',230);fx.lineWidth=2.2;
                        for(let i=0;i<32;i++) {
                            const a=i*Math.PI/16+t*.21;
                            fx.moveTo(gx+122*Math.cos(a),gy+122*Math.sin(a));
                            fx.lineTo(gx+122*Math.cos(a+.134),gy+122*Math.sin(a+.134));
                        }
                        fx.stroke();
                    } else {
                        fx.strokeColor=hexColor('#ff3352',235);fx.lineWidth=3;
                        fx.circle(gx,gy+24,122);fx.stroke();
                    }
                }
                fx.strokeColor = hexColor(isAmbushGate ? '#ff4d6d' : '#34d399', 230);
                fx.lineWidth = 2.5;
                fx.ellipse(gx, gy + 4, 42 + Math.sin((this._forestArt?.clock ?? this._timeAcc) * 4) * 5, 10);
                fx.stroke();
                if (!(this._forestArt && isAmbushGate) && this._extractProgress > 0 && (isAmbushGate || Math.hypot(this._px - gate.x, this._py - gate.y) < 72)) {
                    const need = isAmbushGate ? this._ambush.duration : (this._chapter.extractSec / this._extractSpeedMult);
                    if (this._forestArt && !isAmbushGate) {
                        const progress=Math.min(1,this._extractProgress/need);
                        for (let n=0;n<12;n++) {
                            const t=(this._forestArt.clock*.84+n/12)%1;
                            const x=gx+Math.sin(n*2.4+t*1.6)*(46-t*19);
                            const y=gy+7+t*100;
                            fx.strokeColor=hexColor(n%3?'#adffed':'#ffde95',Math.round(245*Math.sin(t*Math.PI)));
                            fx.lineWidth=1.5;
                            fx.moveTo(x,y);fx.lineTo(x,y+4+progress*9);fx.stroke();
                        }
                    }
                    fx.fillColor = hexColor('#0c0812', 230); fx.rect(gx - 42, gy + 124, 84, 9); fx.fill();
                    fx.fillColor = hexColor(isAmbushGate ? '#ff3352' : '#f7d277', 255); fx.rect(gx - 42, gy + 124, 84 * Math.min(1, this._extractProgress / need), 9); fx.fill();
                }
            }
        });

        // 传送石碑
        for (const [i,r] of this._runes.entries()) {
            const sx = toSX(r.x);
            const sy = toSY(r.y);
            const stone=this._runeNodes[i];
            if (this._rooms[r.roomId]?.hidden) {
                if (stone?.isValid) stone.active=false;
                continue;
            }
            if (stone) {
                stone.active=inView(sx,sy,90);
                if (!stone.active) continue;
            }
            if (stone && this._forestArt?.prop(stone,'rune')) {
                stone.setPosition(sx,sy);
                stone.getComponent(Sprite)!.color=r.active?Color.WHITE:hexColor('#736486');
                continue;
            }
            if (sx < -420 || sx > 420 || sy < -700 || sy > 700) continue;
            fx.fillColor = hexColor(r.active ? '#164e63' : '#272233', 245);
            fx.roundRect(sx - 14, sy, 28, 56, 6);
            fx.fill();
            fx.fillColor = hexColor(r.active ? '#38bdf8' : '#71717a', 255);
            fx.circle(sx, sy + 32, 6);
            fx.fill();
        }

        for (const tr of this._traps) {
            const sx=toSX(tr.x),sy=toSY(tr.y),top=toSY(tr.ceilY);
            if(Math.abs(sx)>halfWidth+160 || sy>halfHeight+160 || Math.max(top,sy+160)<-halfHeight)continue;
            this.drawTrap(fx,tr,sx,sy,top);
        }

        // 交互物精灵
        for (const pr of this._props) {
            const sx = toSX(pr.x);
            const sy = toSY(pr.y);
            const vis = !pr.opened && !this._rooms[pr.roomId]?.hidden && inView(sx,sy,100);
            if (pr.kind==='abyss_obelisk' && this._forestArt) {
                if(vis)this._forestArt.obelisk(g,sx,sy);
                continue;
            }
            if (pr.sprNode && pr.sprNode.isValid) {
                pr.sprNode.active = vis;
                if (vis) {
                    const painted=this._forestArt?.prop(pr.sprNode,pr.kind);
                    pr.sprNode.setPosition(sx,sy+(painted?0:pr.kind==='blood_altar'?40:32),0);
                    if (!painted && !pr.sprNode.getComponent(Sprite)?.spriteFrame) {
                        g.fillColor=hexColor('#9f1239');g.roundRect(sx-16,sy,32,36,5);g.fill();
                    }
                }
            } else if (vis) {
                g.fillColor = hexColor(pr.kind === 'arcane_shrine' ? '#6b21a8' : '#9f1239', 240);
                g.roundRect(sx - 16, sy, 32, 36, 5); g.fill();
            }
            if (vis && pr.prog > 0) {
                if(this._forestArt && (pr.kind==='arcane_shrine'||pr.kind==='runestone_pedestal')) {
                    const star=pr.kind==='arcane_shrine', progress=Math.min(1,pr.prog/pr.dur);
                    g.strokeColor=hexColor(star?'#edd1ff':'#ffc19e',215);
                    g.lineWidth=2;
                    g.arc(sx,sy+(star?39:32),star?22:15,Math.PI/2,Math.PI/2-2*Math.PI*progress,false);
                    g.stroke();
                }
                fx.fillColor = hexColor('#0c0812', 230); fx.rect(sx - 24, sy + 72, 48, 6); fx.fill();
                fx.fillColor = hexColor('#34d399', 255); fx.rect(sx - 24, sy + 72, 48 * Math.min(1, pr.prog / pr.dur), 6); fx.fill();
            }
        }

        if (this._objectiveTag) {
            // 同一时刻只标最近的关键物件，给敌人血条留出空间。
            const tag=this._objectiveTag.node.parent!;
            const wall=this.findNearCrackedWall(98);
            const seal=this.findNearProp('blood_seal',225);
            const trial=this.findNearProp('trial_monolith',180);
            const target=seal || trial;
            const obj=wall || (target && this._rooms[target.roomId]?.visited && !this._rooms[target.roomId].hidden ? target : null);
            tag.active=!!obj;
            if (obj) {
                this._objectiveTag.string=wall?'暗壁 · 击碎':seal?'深渊血印':'试炼石碑';
                tag.setPosition(Math.max(-202,Math.min(202,toSX(obj.x))),toSY(obj.y)+144);
            }
        }

        // 符文结界与古神封印（支持水平/垂直）
        for (const w of this._wards) {
            const sx = toSX(w.x);
            const sy = toSY(w.y);
            if (sx < -460 || sx > 460 || sy < -700 || sy > 700) continue;
            if (!w.shattered) {
                const col = w.hitFlash > 0 ? '#ffffff' : w.sealed ? '#e62e49' : this._chapter.wardHex;
                if (w.horizontal) {
                    const halfW = (w.w || 120) * 0.5;
                    fx.fillColor = hexColor(col, 110); fx.rect(sx - halfW, sy - 10, halfW * 2, 20); fx.fill();
                    fx.strokeColor = hexColor(col, 255); fx.lineWidth = 3; fx.moveTo(sx - halfW, sy); fx.lineTo(sx + halfW, sy); fx.stroke();
                } else {
                    fx.fillColor = hexColor(col, 95); fx.rect(sx - 12, sy, 24, w.h); fx.fill();
                    fx.strokeColor = hexColor(col, 255); fx.lineWidth = 3; fx.moveTo(sx, sy); fx.lineTo(sx, sy + w.h); fx.stroke();
                }
            }
        }

        // 地面掉落物
        for (const gl of this._groundLoots) {
            const cfg = getLootById(gl.lootId);
            const sx = toSX(gl.x);
            const sy = toSY(gl.y) + 22 + Math.sin(gl.bobPhase) * 4;
            const col = RARITY_COLORS[cfg.rarity];
            if(this._forestArt) {
                if(gl.sprNode?.isValid) gl.sprNode.active=inView(sx,sy,125);
                if (!inView(sx,sy,125)) continue;
                const floor=toSY(gl.y);
                const length=cfg.isBigRed?105:cfg.rarity==='gold'?72:cfg.rarity==='purple'?49:0;
                g.fillColor=hexColor('#0e0a1d',168);g.ellipse(sx,floor,17,4);g.fill();
                g.strokeColor=hexColor(col,230);g.lineWidth=2;g.ellipse(sx,floor+1,16,4);g.stroke();
                if(length) {
                    for(let j=0;j<5;j++) {
                        g.fillColor=hexColor(col,20+j*6);
                        g.moveTo(sx-13+j*2,floor);g.lineTo(sx,floor+length+j*4);g.lineTo(sx+13-j*2,floor);g.close();g.fill();
                    }
                }
            } else if (cfg.isBigRed || cfg.rarity === 'gold' || cfg.rarity === 'purple') {
                fx.fillColor = hexColor(col, cfg.isBigRed ? 95 : 55);
                fx.rect(sx - (cfg.isBigRed ? 14 : 7), sy, cfg.isBigRed ? 28 : 14, cfg.isBigRed ? 115 : 64); fx.fill();
            }
            if (gl.sprNode && gl.sprNode.isValid) gl.sprNode.setPosition(sx, sy+(this._forestArt?6:0), 0);
            else { fx.fillColor = hexColor(col, 255); fx.circle(sx, sy, cfg.isBigRed ? 15 : 10); fx.fill(); }
        }

        // 挥砍与子弹
        const secondary=crowded?g:fx;
        let underHero=crowded;
        for (const s of this._slashes) {
            if (this._forestArt) {
                this._forestArt.slash(secondary,toSX(s.x),toSY(s.y),s.dir,s.radius,s.full,s.colorHex,s.life/s.maxLife);
                continue;
            }
            fx.fillColor = hexColor(s.colorHex, Math.round(145 * (s.life / s.maxLife)));
            fx.ellipse(s.full ? toSX(s.x) : toSX(s.x) + s.dir * s.radius * 0.45, toSY(s.y), s.full ? s.radius : s.radius * 0.55, 34); fx.fill();
        }
        for (const p of this._projectiles) {
            if (this._forestArt && !p.isPool) {
                // 八刃从同一点发射。近处放在猎人身后，保留前景给敌弹，避免一团亮斑盖住翻滚。
                if(p.shadowBlade && this._chapter.id>1) {
                    underHero=true;
                    this._forestArt.shadowBlade(this._cueGfx,toSX(p.x),toSY(p.y),p.vx,-p.vy,p.radius,p.colorHex);
                    continue;
                }
                this._forestArt.bolt(secondary,toSX(p.x),toSY(p.y),p.vx,-p.vy,p.radius,p.colorHex,false);
                continue;
            }
            fx.fillColor = hexColor(p.colorHex, p.isPool ? 90 : 240);
            if (p.isPool) fx.ellipse(toSX(p.x), toSY(p.y), p.radius, 14);
            else fx.circle(toSX(p.x), toSY(p.y), p.radius);
            fx.fill();
        }

        this._forestArt?.particles(secondary,toSX,toSY);
        // 魔怪精灵
        this._forestArt?.drawFalls(toSX(0),toSY(0));
        const labels=this._labels;
        this._warnings?.begin();
        const markHunter=closeEnemies>=3 || (closeEnemies>0 && this._stealthTimer>0 && this._hp>0);
        if(labels) {
            labels.begin(halfWidth-5,Math.max(195,halfHeight-238),toSX(this._px),toSY(this._py));
            if(crowded)for(const ep of this._enemyProjs) {
                if(Math.abs(ep.x-this._px)<155 && Math.abs(ep.y-this._py)<135)
                    labels.reserve(toSX(ep.x),toSY(ep.y),ep.radius*2+7,ep.radius*2+7);
            }
            if (markHunter) labels.reserve(toSX(this._px),toSY(this._py)+105,42,26);
            const objective=this._objectiveTag?.node.parent;
            if(objective?.active) labels.reserve(objective.position.x,objective.position.y,110,27);
            if(this._ally) labels.reserve(toSX(this._ally.x),toSY(this._ally.y)+37,69,77);
        }
        for (const e of this._enemies) {
            const sx = toSX(e.x);
            const sy = toSY(e.y);
            if (this._forestArt) {
                const visible=inView(sx,sy,e.kind==='boss'?190:130);
                if (e.sprNode.active!==visible) e.sprNode.active=visible;
                if (!visible && (e.castTimer<=0 || !inView(sx,sy,e.kind==='boss'?560:320))) continue;
            }
            const halfH = e.kind === 'boss' ? 70 : e.kind === 'elite' ? 48 : 38;
            const quiet=this._melee.quiet(e);
            if (e.kind === 'variant' && !quiet) {
                fx.strokeColor = hexColor(e.colorHex, 210); fx.lineWidth = 2.2;
                fx.ellipse(sx, sy + 6, e.size + 8, 8); fx.stroke();
            }
            if (e.castKind==='blink' && e.castTimer>0) {
                // 仅标示此刻可用的闪现落点。角色换侧、移动、目标格变实墙时逐帧重算。
                const tx=this._px+(this._px>e.x?96:-96);
                if (!this.isSolid(Math.floor(tx/DC_TILE),Math.floor((this._py-24)/DC_TILE))) {
                    const x=toSX(tx), y=toSY(this._py);
                    const r=23+Math.min(1,e.castTimer/.52)*13;
                    fx.lineWidth=2.4;fx.strokeColor=hexColor(e.colorHex,238);
                    fx.ellipse(x,y+3,r,8);fx.stroke();
                    fx.strokeColor=hexColor('#fff3d1',230);
                    fx.moveTo(x-7,y+20);fx.lineTo(x,y+13);fx.lineTo(x+7,y+20);fx.stroke();
                }
            }
            if(this._warnings && e.kind==='variant' && e.castTimer>0 && e.stunTimer<=0){
                this._warnings.variant(cue,e,sx,sy,toSX(this._px),toSY(this._py),this._chapter.id,this.blocksCue);
            }
            if (this._warnings && e.kind==='boss' && e.castTimer>0) {
                const slots=e.castKind==='summon'?this.getTimeWaveInfo().maxMob-this._enemies.length:0;
                this._warnings.draw(g,cue,e,sx,sy,toSX(e.counterAim?.x ?? this._px),toSY(e.counterAim?.y ?? this._py),halfWidth,slots,this._chapter.id,crowded);
                if (e.castKind==='shockwave') {
                    const w=e.phase>=2?610:550;
                    for (const dy of [-58,58]) labels?.reserve(sx,sy+dy,w,10);
                }
            } else if (e.kind === 'boss' && e.castTimer > 0 && e.castKind === 'shockwave') {
                const rad = e.phase >= 2 ? 305 : 275;
                fx.fillColor = hexColor('#ff2a4b', 85); fx.rect(sx - rad, sy, rad * 2, 54); fx.fill();
                fx.strokeColor = hexColor('#fde047', 230); fx.lineWidth = 2.2; fx.rect(sx - rad, sy, rad * 2, 54); fx.stroke();
            } else if (e.kind === 'boss' && e.castTimer > 0 && e.castKind === 'lunge') {
                const laneW = 260;
                const lx = e.faceDir >= 0 ? sx : sx - laneW;
                fx.fillColor = hexColor('#ff2a4b', 95); fx.rect(lx, sy, laneW, 58); fx.fill();
                fx.strokeColor = hexColor('#ff3b4e', 240); fx.lineWidth = 2.4; fx.rect(lx, sy, laneW, 58); fx.stroke();
            }
            if (e.castKind === 'explode' && e.castTimer > 0) {
                fx.strokeColor = hexColor('#ff3b4e', 235); fx.lineWidth = 2.5;
                fx.circle(sx, sy + 24, 98); fx.stroke();
            }
            if (e.kind === 'boss' && e.shield > 0) {
                fx.strokeColor = hexColor('#38bdf8', 225); fx.lineWidth = 3;
                fx.circle(sx, sy + 64, 72); fx.stroke();
            } else if(this._chapter.id>1 && e.kind==='boss' && e.maxShield>0 && e.stunTimer>2.32) {
                // 破盾只留下原盾弧的碎片，避免画出额外的攻击范围。
                const t=(2.6-e.stunTimer)/.28, r=72+21*t;
                fx.fillColor=hexColor('#a6f1ff',Math.round(248*(1-t)));
                for(let i=0;i<6;i++) {
                    const a=(i+.24)*Math.PI/3+.25*t, dx=Math.cos(a),dy=Math.sin(a);
                    const x=sx+dx*r, y=sy+64+dy*r-22*t*t;
                    fx.moveTo(x-9*dy,y+9*dx);
                    fx.lineTo(x+7*dy,y-7*dx);
                    fx.lineTo(x+6*dx+4*dy,y+6*dy-4*dx);
                    fx.close();
                }
                fx.fill();
            }
            const charge=e.castKind==='shockwave' && e.castTimer>0 ? Math.max(.001,1-e.castTimer/(e.phase>=2 ? .90 : 1.12)) : 0;
            const useGalleryFoe=this._chapter.id===1 || e.kind==='hunter';
            const distance=Math.hypot(this._px-e.x,this._py-e.y);
            const face=e.counterAim?e.faceDir:useGalleryFoe?(this._px>e.x?1:-1):e.lungeTimer>0?e.lungeDir:e.faceDir;
            const posed=useGalleryFoe?this._forestArt?.enemy(e.sprNode,e.kind,e.animPhase,e.phase,charge)
                :this._forestArt?.realmEnemy(e.sprNode,e,distance,sx,sy,face);
            if(useGalleryFoe || !posed) e.sprNode.setPosition(sx,sy+(posed?0:halfH),0);
            if (posed && !e.flying) {
                if(!useGalleryFoe){
                    // 接地处收紧，较宽的半影将脚底接回平台，不改变飞行单位和首章的投影。
                    g.fillColor=hexColor('#120e22',65);g.ellipse(sx,sy,e.size*1.16,5.5);g.fill();
                }
                g.fillColor=hexColor('#09081c',130);g.ellipse(sx,sy+1,e.size,useGalleryFoe?4:3);g.fill();
            }
            e.sprNode.setScale(-face,1,1);
            if (posed && !useGalleryFoe && e.kind==='boss' && e.phase>=2 && !e.shield && e.stunTimer<=0 && e.castTimer<=0) {
                // 破盾后的二阶段仍可凭肩侧赤光辨认，不盖住落脚点。
                g.strokeColor=hexColor('#ff5267',160);g.lineWidth=3;
                for(const side of [-1,1]){
                    const flicker=6*Math.sin(e.animPhase+side);
                    g.moveTo(sx+side*42,sy+54);g.lineTo(sx+side*65,sy+78);
                    g.lineTo(sx+side*55,sy+107+flicker);g.stroke();
                }
            }
            if (posed && !useGalleryFoe && (e.kind==='boss'||e.kind==='variant')) {
                this._forestArt?.realmLight(cue,e,face);
            }
            const sp = e.sprNode.getComponent(Sprite);
            const overlap=Math.abs(e.x-this._px)<44 && Math.abs(e.y-this._py)<65;
            if (sp) sp.color = quiet && e.stunTimer<=0
                ? (e.hitFlash>0 ? hexColor('#cf929f',209) : hexColor('#aaa5c2',196))
                : e.hitFlash > 0 ? new Color(255, 180, 180, 255) : e.stunTimer > 0 ? new Color(255, 240, 150, 255) : e.kind === 'variant' && !posed ? hexColor(e.colorHex, 255)
                : overlap && e.kind!=='boss' && e.castTimer<=0 ? hexColor('#b7b3cf')
                : overlap && this._chapter.id>1 && this._stealthTimer>0 ? hexColor('#bdb4d4') : Color.WHITE;
            if (labels && (posed || this._chapter.id!==1)) {
                const top=sy+(!posed?halfH*2+6:e.kind==='boss'?162:e.kind==='elite'?(useGalleryFoe?118:99):e.kind==='hunter'?94:e.kind==='variant'?82:70);
                // 血条和跳字不能穿过领主头部或施法肢体，位置不足时先让出满血杂兵的血条。
                if(e.kind==='boss' && this._chapter.id>=7) {
                    labels.reserveLord(sx,sy);
                } else if(this._melee.crowded && (e.kind==='boss' || e.castTimer>0)) {
                    const h=e.kind==='boss'?142:70;
                    labels.reserve(sx,sy+h/2,e.kind==='boss'?136:84,h);
                }
                if(!quiet || e.hp<e.maxHp || e.shield>0 || e.kind==='elite' || e.kind==='hunter')
                    labels.queueHealth(e,sx,top);
                continue;
            }
            const bw = e.kind === 'boss' ? 92 : e.size * 2.4;
            const barY=sy+halfH*2+6;
            fx.fillColor = hexColor('#0d0912', 235); fx.rect(sx - bw / 2, barY, bw, 6); fx.fill();
            fx.fillColor = hexColor('#e62e49', 255); fx.rect(sx - bw / 2, barY, bw * Math.max(0, e.hp / e.maxHp), 6); fx.fill();
            if (e.shield > 0 && e.maxShield > 0) {
                fx.fillColor = hexColor('#38bdf8', 255); fx.rect(sx - bw / 2, barY+7, bw * Math.max(0, e.shield / e.maxShield), 4); fx.fill();
            }
        }

        this._warnings?.end();
        labels?.drawHealth(fx,crowded);
        // 常驻亡灵大军（死灵魔典）渲染
        if (this._minions.length > 0) {
            const necroW = this._weapons.find(w => w.cfg.attackType === 'summon_skull');
            const synBlood = this.hasSynergy('syn_blood_legion');
            const isMyth = !!(necroW && necroW.isMythicAwakened);
            const mCol = synBlood ? '#f43f5e' : isMyth ? '#ff3b4e' : '#a78bfa';
            const rad = isMyth ? 13 : 10;
            for (const m of this._minions) {
                const mx = toSX(m.x);
                const my = toSY(m.y) + Math.sin(m.anim) * 4;
                fx.fillColor = hexColor(mCol, 110); fx.circle(mx, my, rad + 5); fx.fill();
                fx.fillColor = hexColor('#140b24', 240); fx.circle(mx, my, rad); fx.fill();
                fx.strokeColor = hexColor(mCol, 240); fx.lineWidth = 2; fx.circle(mx, my, rad); fx.stroke();
            }
        }

        // 双排队友与主角
        if (this._ally && this._ally.sprNode.isValid) {
            const posed=this._forestArt?.enemy(this._ally.sprNode,'ally',this._ally.walkPhase);
            this._ally.sprNode.setPosition(toSX(this._ally.x),toSY(this._ally.y)+(posed?0:48),0);
            this._ally.sprNode.setScale(this._ally.faceDir, 1, 1);
        }
        this._heroNode.setPosition(toSX(this._px), toSY(this._py) + 52 + (this._onGround ? Math.abs(Math.sin(this._walkPhase)) * 4 : 0), 0);
        this._heroNode.setScale(this._faceDir, 1, 1);
        const hSp = this._heroNode.getComponent(Sprite);
        if (hSp) hSp.color = this._stealthTimer > 0 ? new Color(200, 200, 255, 115) : Color.WHITE;
        this._heroWeaponNode.angle = this._swingAnim > 0 ? -75 + (this._swingAnim / 0.22) * 110 : 14 + Math.sin(this._walkPhase) * 6;
        if (this._forestArt) {
            const ready=this._forestArt.hero(this._heroNode,this._heroWeaponKey,g,toSX(this._px),toSY(this._py),this._px,
                this._faceDir,this._walkPhase,this._onGround,this._vy,this._dashTimer,this._bloodlineKey==='astral_extract',
                this._stealthTimer>0,this._hp<=0,closeEnemies>0);
            this._heroWeaponNode.active=!ready;
            if(this._heroNode.getSiblingIndex()!==this._spriteLayer.children.length-1)
                this._heroNode.setSiblingIndex(this._spriteLayer.children.length-1);
            if(underHero && this._cueGfx.node.getSiblingIndex()!==this._spriteLayer.children.length-2)
                this._cueGfx.node.setSiblingIndex(this._spriteLayer.children.length-2);
        }
        // 6 大血脉周身专属可见光环
        const hsx = toSX(this._px);
        const hsy = toSY(this._py);
        if (this._bloodlineKey === 'extract_shield' && this._blPaladinShield) {
            fx.strokeColor = hexColor('#fbbf24', 235); fx.lineWidth = 3;
            fx.ellipse(hsx, hsy + 48, 38, 52); fx.stroke();
        } else if (this._bloodlineKey === 'elite_heal' && this._blFuryStacks > 0) {
            fx.strokeColor = hexColor('#f43f5e', 140 + this._blFuryStacks * 22); fx.lineWidth = 2.5 + this._blFuryStacks * 0.4;
            fx.ellipse(hsx, hsy + 48, 34 + this._blFuryStacks * 2, 46 + this._blFuryStacks * 2); fx.stroke();
        } else {
            fx.strokeColor = hexColor(this._bloodlineColor, 185); fx.lineWidth = 2.2;
            fx.ellipse(hsx, hsy + 4, 28, 8); fx.stroke();
        }

        // 混战中在帽尖上方画小金标，指向玩家，队友和召唤物不使用这个标记。
        if (labels && markHunter) {
            const y=hsy+105;
            for (const r of [11,8]) {
                fx.fillColor=hexColor(r===11?'#31172a':'#ffe598');
                fx.moveTo(hsx-r,y+r*.45);fx.lineTo(hsx,y-r*.58);
                fx.lineTo(hsx+r,y+r*.45);fx.lineTo(hsx,y+r*.17);fx.close();fx.fill();
            }
        }

        // 已发射的敌弹必须在角色和预警之上，避免被脚环或护盾吃掉。
        for (const ep of this._enemyProjs) {
            const ex=toSX(ep.x),ey=toSY(ep.y);
            if(this._forestArt) this._forestArt.bolt(fx,ex,ey,ep.vx,-ep.vy,ep.radius,ep.colorHex,true);
            else {
                fx.fillColor=hexColor(ep.colorHex,95);fx.circle(ex,ey,ep.radius+5);fx.fill();
                fx.fillColor=hexColor(ep.colorHex);fx.circle(ex,ey,ep.radius);fx.fill();
            }
        }

        // 未探索房间迷雾
        for (const rm of this._rooms) {
            // 封闭暗室已经由连续墙材遮住，另叠矩形迷雾会泄漏位置。
            if (rm.visited || rm.hidden) continue;
            if (Math.abs(toSX(rm.cx))>halfWidth+rm.tw*DC_TILE/2 || Math.abs(toSY(rm.cy))>halfHeight+rm.th*DC_TILE/2) continue;
            const left=toSX(rm.tx*DC_TILE),bottom=toSY((rm.ty+rm.th)*DC_TILE);
            const w=rm.tw*DC_TILE,h=rm.th*DC_TILE;
            // 保持原有雾心不透明度，沿外沿向墙内过渡，弱化房间的矩形拼缝。
            for (let i=3;i>=0;i--) {
                const pad=i*4;
                fx.fillColor=hexColor('#06040a',i===0?211:i===1?83:i===2?43:19);
                fx.rect(left-pad,bottom-pad,w+2*pad,h+2*pad);fx.fill();
            }
        }

        if (labels) {
            // 按受击、拾取/状态、输出分层。超过一屏的尾段数字先淡出。
            for(let priority=0;priority<3;priority++) {
                for(let i=this._floats.length-1;i>=0;i--) {
                    const fl=this._floats[i];
                    if(fl.priority!==priority) continue;
                    fl.node.active=!(priority===2 && this._floats.length>9 && fl.life<.27)
                        && labels.float(fl.node,toSX(fl.wx),toSY(fl.wy),fl.width!);
                }
            }
            if (this._worldLayer && this._groundLoots.length) {
                const nearby=this._groundLoots.filter(gl=>Math.abs(toSX(gl.x))<halfWidth && Math.abs(toSY(gl.y))<halfHeight-110);
                nearby.sort((a,b)=>getLootById(b.lootId).value-getLootById(a.lootId).value ||
                    Math.abs(a.x-this._px)-Math.abs(b.x-this._px));
                const shown:GroundLootEntity[]=[];
                for(const gl of nearby) {
                    if(shown.length>=3) break;
                    const cfg=getLootById(gl.lootId);
                    if (!cfg.isBigRed && cfg.rarity!=='gold' && closeEnemies>=3) continue;
                    if (shown.some(p=>p.lootId===gl.lootId && Math.abs(p.x-gl.x)<185 && Math.abs(p.y-gl.y)<48)) continue;
                    labels.loot(this._worldLayer,toSX(gl.x),toSY(gl.y),cfg.name+'  '+formatGold(cfg.value)+'金',
                        cfg.isBigRed?'#ff9991':cfg.rarity==='gold'?'#ffda8f':'#ebe1fa');
                    shown.push(gl);
                }
            }
            if (this._worldLayer && closeEnemies===0 && !this._ambush.active && !this._extractProgress &&
                !this._enemies.some(e=>e.kind==='boss' && inView(toSX(e.x),toSY(e.y),320))) {
                for(const gate of this._extractGates) {
                    if(this._rooms[gate.roomId]?.visited && Math.abs(gate.y-this._py)<145)
                        labels.landmark(this._worldLayer,toSX(gate.x),toSY(gate.y)+144,gate.name,'#a7ffdf');
                }
                const stone=this.findNearRune(92);
                if(stone && this._rooms[stone.roomId]?.visited)
                    labels.landmark(this._worldLayer,toSX(stone.x),toSY(stone.y)+109,'传送石碑','#ffdd9c');
                for(const pr of this._props) {
                    if(pr.opened || !this._rooms[pr.roomId]?.visited || this._rooms[pr.roomId].hidden ||
                        Math.abs(pr.y-this._py)>135 || Math.abs(pr.x-this._px)>240) continue;
                    if(pr.kind==='moon_spring')
                        labels.landmark(this._worldLayer,toSX(pr.x),toSY(pr.y)+75,'月光泉','#a9eeff');
                    else if(pr.kind==='golden_reliquary')
                        labels.landmark(this._worldLayer,toSX(pr.x),toSY(pr.y)+100,'黄金圣匣','#ffdc8c');
                    else if(pr.kind==='cursed_reliquary')
                        labels.landmark(this._worldLayer,toSX(pr.x),toSY(pr.y)+98,'诅咒圣匣','#ff9ca2');
                    else if(pr.kind==='arcane_shrine')
                        labels.landmark(this._worldLayer,toSX(pr.x),toSY(pr.y)+95,'星象祭坛','#e7bfff');
                    else if(pr.kind==='runestone_pedestal')
                        labels.landmark(this._worldLayer,toSX(pr.x),toSY(pr.y)+93,'秘境符石','#ffafb9');
                    else if(pr.kind==='abyss_obelisk')
                        labels.landmark(this._worldLayer,toSX(pr.x),toSY(pr.y)+96,'深渊契约','#ffb3d7');
                }
                // 只提示脚下实际可下穿的竖井口，封印、起跳和实心台上不显示。
                const tx=Math.floor(this._px/DC_TILE), ty=Math.floor(this._py/DC_TILE);
                if (this._onGround && this.isPlat(tx,ty) &&
                    !this._wards.some(w=>w.horizontal && w.sealed && !w.shattered &&
                        Math.abs(this._px-w.x)<(w.w||120)*.5+12 && Math.abs(this._py-w.y)<=14)) {
                    const shaft=this._corridors.find(c=>c.w===3 && c.y0+1===ty && tx>=c.x0 && tx<c.x0+3 &&
                        this._rooms[c.aId].gy<this._rooms[c.bId].gy);
                    if (shaft) labels.landmark(this._worldLayer,toSX((shaft.x0+1.5)*DC_TILE),toSY(ty*DC_TILE)-37,
                        '▼ 下穿','#a2dbf9',true);
                }
            }
            labels.end();
        } else for (const fl of this._floats) fl.node.setPosition(toSX(fl.wx), toSY(fl.wy), 0);
    }

    private drawDungeonMapToGfx(g: Graphics, W: number, H: number, isFull: boolean): void {
        if (!g) return;
        g.clear();
        const pad = isFull ? 10 : 4;
        const local=!!this._forestArt && !isFull;
        let scale = Math.min((W - pad * 2) / DC_MAP_W, (H - pad * 2) / DC_MAP_H);
        let ox = -DC_MAP_W * scale / 2;
        let oy = DC_MAP_H * scale / 2;
        // 只放大原本允许显示的范围。全图、迷雾、传送和目标发现规则维持原样。
        if(local) {
            let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
            const include=(x:number,y:number)=>{
                x0=Math.min(x0,x); x1=Math.max(x1,x);
                y0=Math.min(y0,y); y1=Math.max(y1,y);
            };
            include(this._px/DC_TILE,this._py/DC_TILE);
            for(const rm of this._rooms) {
                if(rm.hidden || (!rm.visited && !rm.neighbors.some(id=>this._rooms[id].visited)))continue;
                include(rm.tx,rm.ty);
                include(rm.tx+rm.tw,rm.ty+rm.th);
            }
            for(const gl of this._groundLoots)include(gl.x/DC_TILE,gl.y/DC_TILE);
            const boss=this._enemies.find(e=>e.kind==='boss');
            if(boss)include(boss.x/DC_TILE,boss.y/DC_TILE);
            scale=Math.min(4.8,(W-16)/Math.max(1,x1-x0),(H-16)/Math.max(1,y1-y0));
            ox=-(x0+x1)*scale/2;
            oy=(y0+y1)*scale/2;
        }
        const mx = (wx: number) => ox + (wx / DC_TILE) * scale;
        const my = (wy: number) => oy - (wy / DC_TILE) * scale;

        for (const c of this._corridors) {
            const ra = this._rooms[c.aId];
            const rb = this._rooms[c.bId];
            if (ra.hidden || rb.hidden) continue;
            if (!ra.visited && !rb.visited) continue;
            g.fillColor = hexColor('#2d2342', 240);
            g.rect(ox + c.x0 * scale, oy - (c.y0 + c.h) * scale, Math.max(2, c.w * scale), Math.max(2, c.h * scale));
            g.fill();
        }
        for (const rm of this._rooms) {
            if (rm.hidden) continue;
            const adj = rm.neighbors.some(nid => this._rooms[nid].visited);
            if (!rm.visited && !adj) continue;
            const col = !rm.visited
                ? (rm.role === 'vault' ? '#5a0e20' : rm.role === 'arena' ? '#52152b' : rm.role === 'secret' ? '#86198f' : '#1e182c')
                : rm.role === 'start' ? '#13382c' : rm.role === 'vault' ? '#5e1024' : rm.role === 'arena' ? '#52152b' : rm.role === 'secret' ? '#701a75' : rm.role === 'boss' ? '#57220d' : '#2a2040';
            g.fillColor = hexColor(col, rm.visited ? 245 : 150);
            const x=ox+rm.tx*scale, y=oy-(rm.ty+rm.th)*scale;
            g.rect(x,y,rm.tw*scale,rm.th*scale);
            g.fill();
            if(local) {
                g.strokeColor=hexColor(rm.visited?'#e7b370':'#95859d',230);g.lineWidth=1.6;
                g.rect(x,y,rm.tw*scale,rm.th*scale);g.stroke();
            }
        }
        for (const gate of this._extractGates) {
            const vis = this._rooms[gate.roomId]?.visited;
            if (!vis && !isFull) continue;
            if (this._forestArt) {
                g.strokeColor=hexColor('#65edc4',vis?255:190);g.lineWidth=isFull?3:2;
                g.circle(mx(gate.x),my(gate.y-20),isFull?10:5);g.stroke();continue;
            }
            g.fillColor = hexColor('#34d399', vis ? 255 : 160);
            g.circle(mx(gate.x), my(gate.y - 20), isFull ? 6 : 3.4);
            g.fill();
        }
        for (const r of this._runes) {
            if (!this._rooms[r.roomId].visited) continue;
            g.fillColor = hexColor(r.active ? '#38bdf8' : '#71717a', 255);
            g.circle(mx(r.x), my(r.y - 20), isFull ? 5.5 : 3.2);
            g.fill();
        }
        // 全图未拾取/已丢弃战利品标记
        for (const gl of this._groundLoots) {
            const cfg = getLootById(gl.lootId);
            const lx = mx(gl.x);
            const ly = my(gl.y - 14);
            const sz = cfg.isBigRed ? (isFull ? 5.5 : 3.4) : (isFull ? 3.8 : 2.3);
            g.fillColor = hexColor(RARITY_COLORS[cfg.rarity], 255);
            g.moveTo(lx, ly + sz);
            g.lineTo(lx + sz, ly);
            g.lineTo(lx, ly - sz);
            g.lineTo(lx - sz, ly);
            g.close();
            g.fill();
        }
        // 金箱 / 诅咒匣 / 血印 / 试炼碑
        for (const pr of this._props) {
            if (pr.opened) continue;
            const rm = this._rooms[pr.roomId];
            if (pr.kind === 'blood_seal') {
                if (!rm?.visited && !isFull) continue;
                g.fillColor = hexColor('#fb923c', 255);
                if(this._forestArt){
                    const x=mx(pr.x),y=my(pr.y-16),d=isFull?8:4;
                    g.moveTo(x,y+d);g.lineTo(x+d,y);g.lineTo(x,y-d);g.lineTo(x-d,y);g.close();
                } else g.circle(mx(pr.x), my(pr.y - 16), isFull ? 5 : 2.8);
                g.fill();
                continue;
            }
            if (pr.kind === 'trial_monolith') {
                if (!rm?.visited && !isFull) continue;
                g.fillColor = hexColor('#f43f5e', 255);
                g.rect(mx(pr.x) - 3, my(pr.y - 16) - 3, 6, 6);
                g.fill();
                continue;
            }
            const alchReveal = this._bloodlineKey === 'greed_fortune' && (pr.kind === 'golden_reliquary' || pr.kind === 'cursed_reliquary') && rm && !rm.hidden && rm.neighbors.some(nid => this._rooms[nid]?.visited);
            if (!rm?.visited && !alchReveal) continue;
            if (pr.kind === 'golden_reliquary' || pr.kind === 'cursed_reliquary') {
                g.fillColor = hexColor(pr.kind === 'cursed_reliquary' ? '#f472b6' : '#fde047', 255);
                g.rect(mx(pr.x) - 2, my(pr.y - 16) - 2, 4, 4);
                g.fill();
            }
        }
        if (this._forestArt) {
            const boss=this._enemies.find(e=>e.kind==='boss');
            const pins:{x:number;y:number;w:number}[]=[];
            // 名牌先避让玩家与关键目标，再从上下、左右选最近的空位。
            const marks=[{x:mx(this._px),y:my(this._py-20)},...this._extractGates.map(gate=>({x:mx(gate.x),y:my(gate.y-20)}))];
            if (boss) marks.push({x:mx(boss.x),y:my(boss.y-20)});
            const label=(x:number,y:number,text:string,col:string)=>{
                if(!isFull)return;
                const w=text.length<=2?62:text.length<=5?104:144;
                for (const dy of [30,-30,66,-66,102,-102]) {
                    const cx=Math.min(W/2-w/2-2,Math.max(w/2+2-W/2,x)),cy=y+dy;
                    if (Math.abs(cy)>H/2-16 || pins.some(p=>Math.abs(cx-p.x)<(w+p.w)/2+5 && Math.abs(cy-p.y)<34)) continue;
                    if (marks.some(m=>Math.abs(cx-m.x)<w/2+10 && Math.abs(cy-m.y)<26)) continue;
                    pins.push({x:cx,y:cy,w});
                    g.strokeColor=hexColor(col,180);g.lineWidth=1.6;
                    g.moveTo(x,y+Math.sign(dy)*10);g.lineTo(cx,cy);g.stroke();
                    const pin=createUINode('MapPin',g.node,w,30,cx,cy);
                    drawBox(pin,'#211525',245,col,1,6);
                    createLabel(text,pin,19,col,w-6,28,0,0,'center',true);
                    return;
                }
            };
            if (boss) {
                const x=mx(boss.x), y=my(boss.y-20);
                g.strokeColor=hexColor('#ff6c61');g.lineWidth=3;g.circle(x,y,isFull?10:6);g.stroke();
                label(x,y,'领主','#ffb489');
            }
            if(isFull) for(const gl of this._groundLoots) {
                if(!gl.red) continue;
                const x=mx(gl.x),y=my(gl.y-14);
                g.strokeColor=hexColor('#ffada1');g.lineWidth=2;
                g.circle(x,y,9);g.stroke();
                label(x,y,'大红','#ffa098');
            }
            if(isFull) for(const r of this._rooms) {
                if(r.role!=='vault'||r.hidden||!(r.visited||r.neighbors.some(i=>this._rooms[i].visited)))continue;
                label(mx(r.cx),my(r.cy),this.isVaultSealed(r.id)?'密藏 · 需符石':'密藏 · 已解封','#ffc1d4');
            }
            if(isFull) {
                for (const p of this._props) {
                    if (p.kind==='blood_seal' && !p.opened) label(mx(p.x),my(p.y-16),'血印','#ffb764');
                }
                for (const gate of this._extractGates) label(mx(gate.x),my(gate.y-20),gate.name,'#88edcc');
            }
        }
        if(local) {
            const x=mx(this._px),y=my(this._py-20);
            g.fillColor=hexColor('#130e1f');g.circle(x,y,6.5);g.fill();
            g.strokeColor=hexColor('#fff1c8');g.lineWidth=1.5;g.circle(x,y,6);g.stroke();
        }
        g.fillColor = hexColor('#4ade80', 255);
        g.circle(mx(this._px), my(this._py - 20), isFull ? 6 : 3.6);
        g.fill();
    }

    // 排除玩家主动丢下的物品。满包和隔层时保留指引，实际拾取仍走原判定。
    private nearestDroppedRed(): GroundLootEntity | undefined {
        let best: GroundLootEntity | undefined;
        let distance=Infinity;
        for(const gl of this._groundLoots){
            if(!gl.red || gl.noAuto)continue;
            const d=(gl.x-this._px)**2+(gl.y-this._py)**2;
            if(d<distance){best=gl;distance=d}
        }
        return best;
    }

    private battleGuide(bossVisible: boolean): string {
        const save = SaveManager.inst.data;
        if (this._chapter.id !== 1 || save.onboardingDismissed || (save.onboardingStep >= 4 && !save.reviewGuide) ||
            this._ended || bossVisible || this._ambush.active || this._extractProgress > 0 || this._escapeScrollTimer > 0 || this._arenaTrial) return '';
        const guide = this._guide;
        const elapsed = this._chapter.durationSec - this._remainSec;
        const red = this._bag.items.find(it => it.lootId === 'red_tree_heart');
        const chest = this._props.find(p => p.guaranteedFirstRun && !p.opened);
        if (red && !red.inSafeBox) return '打开背包，将树心放入魔匣';
        if (this._bossKilled) return '领主已击败，成功撤离才计入试炼';
        if (!red && this._groundLoots.some(gl => gl.lootId === 'red_tree_heart' && this.canPickUpFromBag(gl)))
            return '附近有树心，打开背包拾取';
        if (!red && !save.tutorialHeartClaimed && chest) {
            if (Math.abs(this._px - guide.startX) >= 12) guide.moved = true;
            if (!guide.moved && !guide.jumped && !guide.dropped && elapsed < 4) return '左右移动，靠近敌人自动攻击';
            const dx = chest.x - this._px, dy = chest.y - this._py;
            if (chest.prog > 0 && Math.hypot(dx, dy) < 46) return '正在开匣，留在圣匣旁';
            // 在入口按相邻房间的方位引路，起跳时不把横向通道误判为下行竖井。
            const room = this.roomAtPos(this._px, this._py);
            const target = this._rooms[chest.roomId];
            if ((room?.id === 0 && target.gx !== room.gx) || (Math.abs(dx) > 80 && Math.abs(dy) < 80))
                return dx > 0 ? '向右探索，寻找黄金圣匣' : '向左探索，寻找黄金圣匣';
            if (dy >= 80 && this._onGround && room?.id === 0 && !this.isVaultSealed(chest.roomId)) {
                const shaft = this._corridors.find(c => c.aId === room.id && c.bId === chest.roomId);
                if (shaft) {
                    const tx = Math.floor(this._px / DC_TILE);
                    if (tx < shaft.x0) return '向右走到薄台，圣匣在下方';
                    if (tx >= shaft.x0 + shaft.w) return '向左走到薄台，圣匣在下方';
                    if (!guide.dropped && elapsed < 9 && this.isPlat(tx, Math.floor(this._py / DC_TILE))) return '圣匣在下方，点左下「下穿」';
                }
            }
            if (dy <= -80 && !guide.jumped && elapsed < 9) return '向上找黄金圣匣，空中可再跳一次';
            if (Math.abs(dy) >= 80) return dy > 0 ? '向下探索，寻找黄金圣匣' : '向上探索，寻找黄金圣匣';
            return '靠近黄金圣匣，自动开匣';
        }
        if (!this._bag.items.length) return guide.fused ? '已融合，继续战斗并搜集战利品' : '探索秘境，搜集战利品';
        if (!this._gateCharged) return '星门休眠，进入第二波自动唤醒';
        const atEntrance = this.findNearRune(90)?.roomId === 0;
        if (red) return atEntrance ? '走进星门光圈，携红守三波' : '点地图回入口，携红撤离需守三波';
        if (this._bossSpawned) return '领主已苏醒，可前往王座挑战';
        if (this._bossSealsBroken) return '继续寻找血印，或从星门撤离';
        if (atEntrance) return '走进星门光圈，带出战利品';
        if (this._bag.getTotalValue()+this._bonusGold >= this._chapter.conquestGoldGoal) return '估值已够，点地图回入口撤离';
        return '继续探索，或点地图传回入口撤离';
    }

    private refreshHud(): void {
        this._controls?.update(this._onGround || this._coyote>0,this._jumpsLeft,this._dashCd);
        if(this._xpFill) {
            const xp=Math.max(0,Math.min(1,this._xp/this._xpNeed));
            if(this._xpFill.scale.x!==xp)this._xpFill.setScale(xp,1,1);
        }
        const wv = this.getTimeWaveInfo();
        const m = Math.floor(Math.max(0, this._remainSec) / 60);
        const s = Math.floor(Math.max(0, this._remainSec) % 60);
        if (!this._health) this._lvLabel.string = `Lv.${this._level} · ${this._currentRoomName.slice(0, 8)}`;
        if (this._health) {
            this._lvLabel.string='Lv.'+this._level;
            this._areaLabel!.string=this._currentRoomName.slice(0,8);
            const life=this._health, ratio=Math.max(0,Math.min(1,this._hp/this._maxHp));
            if (this._lifePainted!==ratio) {
                this._lifePainted=ratio;
                life.clear();
                life.fillColor=hexColor('#d7a365');life.roundRect(-121,-19,242,38,18);life.fill();
                life.fillColor=hexColor('#331624');life.roundRect(-119,-17,238,34,16);life.fill();
                if (ratio>0) {
                    life.fillColor=hexColor(ratio<.25?'#ea3944':'#9e152e');
                    life.roundRect(-117,-15,234*ratio,30,Math.min(14,117*ratio));life.fill();
                    life.fillColor=hexColor('#fe5140',166);
                    life.roundRect(-116,-1,232*ratio,15,Math.min(7,116*ratio));life.fill();
                    life.fillColor=hexColor('#ffbc8d',165);
                    life.roundRect(-111,9,222*ratio,4,Math.min(2,111*ratio));life.fill();
                }
            }
            this._timerLabel.string=`${wv.name}  ${m}:${String(s).padStart(2,'0')}`;
            this._hpLabel.string=`${Math.max(0,Math.round(this._hp))} / ${this._maxHp}`;
            this._hpLabel.horizontalAlign=Label.HorizontalAlign.CENTER;
            this._hpLabel.color=Color.WHITE;
            this._bagValLabel.string=this._bag.getTotalValue().toLocaleString();
            // 连续捡不下时保留按钮提示，不让重复的横幅盖住战斗或守圈反馈。
            if (this._bagFullHint !== (this._fullBagToastCd>0)) {
                this._bagFullHint=this._fullBagToastCd>0;
                this._bagTitle.string=this._bagFullHint?'可替换':'背包';
                this._bagTitle.color=hexColor(this._bagFullHint?'#ffa392':'#fef08a');
            }
        } else {
            this._timerLabel.string = `${wv.icon}W${wv.stage}·${wv.name} ${m < 10 ? '0' + m : m}:${s < 10 ? '0' + s : s}`;
            this._hpLabel.string = `❤️ ${Math.max(0, Math.round(this._hp))}/${this._maxHp}`;
            this._bagValLabel.string = `💰 ${formatGold(this._bag.getTotalValue())}`;
        }

        // 提示使用既有站立判定。靠近星门本身不会增加一个点击撤离动作。
        const nearGateBtn = this._extractGates.find(g => Math.abs(this._px - g.x) < 58 && Math.abs(this._py - g.y) <= 36);
        // 与实际结算顺序一致。离圈后只计算仍能继续的卷轴读条。
        const guarding=this._ambush.active;
        const duration=guarding?this._ambush.duration:this._chapter.extractSec/this._extractSpeedMult;
        // 站满才算完成。最后几十毫秒也不能提前显示 100% 或 0.0 秒。
        const progressPct=Math.min(100,Math.floor(100*this._extractProgress/duration));
        const bossAlive=this._bossSpawned && !this._bossKilled;
        const throneFight=bossAlive && nearGateBtn?.roomId===this._bossRoom.id;
        const inside=guarding ? Math.hypot(this._px-this._ambush.gateX,this._py-this._ambush.gateY)<=122
            : !!nearGateBtn && this._gateCharged && this._bag.items.length>0;
        const scroll=this._escapeScrollTimer>0 && (!inside || this._escapeScrollTimer<=duration-this._extractProgress);
        const bar=this._extractionBar;
        if (bar) {
            const visible=scroll || (!this._arenaTrial && (guarding || this._extractProgress>0));
            if (bar.node.active!==visible) bar.node.active=visible;
            if (visible) {
                const width=510*(scroll ? 1-this._escapeScrollTimer/SCROLL_SECONDS : Math.min(1,this._extractProgress/duration));
                bar.clear();
                bar.fillColor=hexColor('#462238');bar.rect(-255,-3,510,6);bar.fill();
                if (width>0) {
                    bar.fillColor=hexColor(guarding && !scroll?'#ff655e':'#65e5c1');bar.rect(-255,-3,width,6);bar.fill();
                    bar.fillColor=hexColor('#fff2bf');bar.rect(width-257,-4,4,8);bar.fill();
                }
            }
        }
        if (this._arenaTrial) {
            this._statusBanner.string = `角斗厅 ${this._arenaTrial.wave}/3 · 坚守 ${Math.max(0, this._arenaTrial.timer).toFixed(1)} 秒`;
        } else if (this._ambush.active) {
            const leftS = Math.ceil(Math.max(0, duration-this._extractProgress)*10)/10;
            const dAmb = Math.hypot(this._px - this._ambush.gateX, this._py - this._ambush.gateY);
            if(this._forestArt) {
                const wave=this._ambush.wavesSpawned;
                this._statusBanner.string=dAmb<=122 ? `${wave ? '伏击 '+wave+'/3' : '星门伏击'} · 守住红圈  ${leftS.toFixed(1)} 秒`
                    : dAmb<=220 ? `返回红圈 · 还需 ${leftS.toFixed(1)} 秒` : '已离开红圈 · 可更换撤离点';
            } else this._statusBanner.string = dAmb <= 122 ? `🚨 死守星门伏击！还剩 ${leftS.toFixed(1)}s` : dAmb <= 220 ? `⚠️ 快回星门防御圈继续守点！(${leftS.toFixed(1)}s)` : '🌌 已离开原星门 · 可前往任意撤离点切换';
        } else if (this._extractProgress > 0) {
            this._statusBanner.string = this._forestArt
                ? `${throneFight?'领主未败 · 正在撤离':nearGateBtn?'正在撤离':'进度回退'}  ${progressPct}%`
                : `🌌 星门吟唱中... ${progressPct}%`;
        } else if (!this._forestArt) {
            const sealTxt = this._bossKilled ? '领主已败，待撤离' : this._bossSpawned ? '👹领主已醒' : `🔑血印:${this._bossSealsBroken}/${this._bossSealsTotal}`;
            this._statusBanner.string = `${sealTxt} | 💠符石:${this._runestones} | ✨${this._manaDust}`;
        }

        if (this._bloodlineHudLabel) {
            let line='血脉天赋';
            const starLimit = this._blCards['blc_arcane_1'] ? 3 : 5;
            const waveLimit = this._blCards['blc_crimson_2'] ? 2 : 3;
            if (this._bloodlineKey === 'exp') line = `奥术师 · 星弹充能 ${Math.min(this._blArcaneHits, starLimit)}/${starLimit}`;
            else if (this._bloodlineKey === 'extract_shield') line = this._blPaladinShield ? '圣殿守卫 · 圣光护盾就绪!' : `圣殿守卫 · 护盾充能 ${Math.max(0, this._blPaladinCd).toFixed(1)}s`;
            else if (this._bloodlineKey === 'chest_speed') line = this._blShadowHaste > 0 ? `潜行者 · 影步疾风 ${this._blShadowHaste.toFixed(1)}s` : (this._stealthTimer > 0 ? `潜行者 · 暗影隐身 ${this._stealthTimer.toFixed(1)}s` : '潜行者 · 翻滚影刃+隐身');
            else if (this._bloodlineKey === 'greed_fortune') line = `炼金师 · 点金酸池 | 雷达 ${Math.max(0, this._blRadarTimer).toFixed(0)}s`;
            else if (this._bloodlineKey === 'elite_heal') line = this._blFuryStacks > 0 ? `猩红猎手 · 血怒 ${this._blFuryStacks}/${this._blCards['blc_crimson_1'] ? 8 : 5} (+${this._blFuryStacks * 6}%攻)` : `猩红猎手 · 血斩充能 ${this._blCrimsonKills % waveLimit}/${waveLimit}`;
            else if (this._bloodlineKey === 'astral_extract') line = '星界行者 · 二段跳陨星 | 相位瞬步';
            this._bloodlineHudLabel.string=this._forestArt?line.replace(' · ','\n').replace(' | ','\n'):line;
        }

        const carry = this.getBigRedCarryState();
        const curseBox = this._curseLabel.node.parent!;
        if (this._curseKillsLeft > 0) {
            curseBox.active = true;
            this._curseLabel.string = `深渊血咒：无伤杀 ${this._curseKillsLeft} 怪解咒（受击咒杀！）`;
        } else if (this._curseBuffTimer > 0) {
            curseBox.active = true;
            this._curseLabel.string = `破咒狂喜 (${this._curseBuffTimer.toFixed(0)}s)：全攻+22% 移速+12%`;
        } else if (carry.count > 0) {
            curseBox.active = true;
            this._curseLabel.string = this._forestArt ? `携红伏击 · ${carry.labels.slice(0,2).join(' / ')}` : `🔴 携红（撤离伏击）：${carry.labels.slice(0, 2).join(' | ')}`;
        } else if (this._ally) {
            curseBox.active = true;
            this._curseLabel.string = `银月猎手 · ${this._ally.reviveUsed ? '已救援' : '可救援 1 次'}`;
        } else {
            curseBox.active = false;
        }

        const eqCons = SaveManager.inst.data.equippedConsumables;
        for (let i = 0; i < 3; i++) {
            const cid = eqCons[i];
            if (!cid || !this._consumableLabels[i]) continue;
            const cfg = getConsumableById(cid);
            if(this._controls) {
                this._controls.updateItem(i, SaveManager.inst.data.consumables[cid]||0, this._consumableCds[i],
                    cfg.cooldown, cid==='item_heal' && this._hp<=this._maxHp*.4);
                continue;
            }
            this._consumableLabels[i].string = `${cfg.icon}\nx${SaveManager.inst.data.consumables[cid] || 0}`;
        }

        // 只在槽位外观变化时重画，避免每帧创建标签并发起图集请求。
        const weaponKey = this._forestArt ? this._weapons.map(w =>
            [w.id,w.level,w.isOverloaded,w.isMythicAwakened,w.isSuper,SaveManager.inst.data.weaponGodForge[w.id]].join('/')
        ).join('|') : '';
        if (!this._forestArt || weaponKey !== this._weaponBarKey || (this._weapons.length>0 && !this._weaponsBar.children.length)) {
            this._weaponBarKey = weaponKey;
            this._weaponsBar.destroyAllChildren();
            for (let i = 0; i < 4; i++) {
                const rw = this._weapons[i];
                if(this._forestArt){
                    if(!rw)continue;
                    const slot=createUINode('WSlot_'+i,this._weaponsBar,72,84,(i-(this._weapons.length-1)/2)*76,0);
                    const gf=SaveManager.inst.data.weaponGodForge[rw.id]||0;
                    const rank=rw.isOverloaded?'超载':rw.isMythicAwakened?'神话':rw.isSuper?'超武':gf>0?`神${gf}·L${rw.level}`:`Lv.${rw.level}`;
                    chapterIcon(slot,rw.id,58,0,13);
                    createLabel(rank,slot,21,rw.isMythicAwakened?'#ff9499':rw.isSuper?'#ffca67':'#ffe5ad',74,30,0,-26,'center',true);
                    continue;
                }
                const slot = createUINode('WSlot_' + i, this._weaponsBar, 158, 38, -246 + i * 164, 0);
                if (!rw) {
                    drawBox(slot, '#1d1729', 220, '#3f3554', 1.5, 8);
                    createLabel('空魔器槽', slot, 15, '#71717a', 148, 28, 0, 0, 'center');
                } else {
                    const gf = SaveManager.inst.data.weaponGodForge[rw.id] || 0;
                    drawBox(slot, rw.isMythicAwakened || gf > 0 ? '#4d0a1a' : rw.isSuper ? '#33230d' : '#1d1729', 240, rw.isMythicAwakened || gf > 0 ? '#ff3b4e' : rw.cfg.colorHex, 2, 8);
                    const tag = rw.isOverloaded ? '超载' : rw.isMythicAwakened ? '神话' : rw.isSuper ? '超武' : gf > 0 ? `神${gf}·L${rw.level}` : `Lv${rw.level}`;
                    createLabel(`${rw.cfg.name.slice(0, 3)}·${tag}`, slot, 15, '#fef08a', 148, 28, 0, 0, 'center', true);
                }
            }
        }

        // 只重绘获得强化的槽位边框。与战斗同一时钟，暂停时不消耗反馈时间。
        for(let i=this._growthSlots.length-1;i>=0;i--){
            const pulse=this._growthSlots[i];
            const slot=this._weaponsBar.getChildByName('WSlot_'+pulse.index);
            if(!slot)continue;
            const age=((this._forestArt?.clock||0)-pulse.start)/pulse.duration;
            const glow=slot.getChildByName('Growth');
            if(age>=1){
                glow?.destroy();
                this._growthSlots.splice(i,1);
            }else{
                const g=drawBox(glow||createUINode('Growth',slot,72,84),pulse.color,Math.round(62*(1-age)),undefined,0,8);
                g.strokeColor=hexColor(pulse.color,Math.round(242*(1-age)));
                g.lineWidth=3;
                g.roundRect(-36,-42,72,84,8);g.stroke();
            }
        }
        if (this._extractCompassLabel && this._extractGates.length > 0) {
            let bestG = this._extractGates[0];
            let bestD = 1e9;
            for (const g of this._extractGates) {
                const d = Math.hypot(g.x - this._px, g.y - this._py);
                if (d < bestD) { bestD = d; bestG = g; }
            }
            const dirs = ['▶', '↘', '▼', '↙', '◀', '↖', '▲', '↗'];
            const arrow = dirs[(Math.round(Math.atan2(bestG.y - this._py, bestG.x - this._px) / (Math.PI / 4)) + 8) % 8];
            const meters = Math.max(1, Math.round(bestD / 24));
            if(this._arenaTrial){
                this._extractCompassLabel.string='血封试炼 · 清完三波可提前解封';
            } else if (this._forestArt && this._gateCharged && !this._ambush.active && this._extractProgress<=0) {
                this._extractCompassLabel.string=nearGateBtn
                    ? (!this._bag.items.length?'先拾取一件战利品再撤离':carry.count?'携红进入光圈 · 守住三波':'站在光圈内撤离')
                    : `${bestG.name}   ${arrow}  ${meters}米${this.findNearRune(90)?.roomId===0?'':'  ·  查看地图'}`;
            } else if (!this._gateCharged) {
                this._extractCompassLabel.string = this._forestArt
                    ? `星门休眠 · 野外石碑 ${this._wildRunesLit}/2 或击败精英`
                    : `🔒 星门休眠 · 石碑${this._wildRunesLit}/2 或斩1精英`;
            } else if (this._ambush.active) {
                const dAmb = Math.hypot(this._px - this._ambush.gateX, this._py - this._ambush.gateY);
                const pct = progressPct;
                if(this._forestArt && dAmb<=220) {
                    const a=Math.atan2(this._ambush.gateY-this._py,this._ambush.gateX-this._px);
                    const back=dirs[(Math.round(a*4/Math.PI)+8)%8];
                    this._extractCompassLabel.string=dAmb<=122 ? `${this._ambush.gateName} · 已坚守 ${pct}%` : `${this._extractProgress>0?'进度回退':'重新守点'}  ${back}  回到原星门`;
                } else this._extractCompassLabel.string = dAmb <= 220 ? `🚨 星门伏击战 ${pct}% · 坚守红色法阵圈！` : `🌌 ${bestG.name} ${arrow} ${meters}m · 可切换任意星门撤离`;
            } else if (this._extractProgress > 0) {
                if (this._forestArt && bossAlive && bestG.roomId===this._bossRoom.id) {
                    this._extractCompassLabel.string=throneFight?'走出光圈可继续挑战领主':'已离圈 · 站回星门可继续撤离';
                } else {
                    this._extractCompassLabel.string = this._forestArt
                        ? (nearGateBtn ? `${nearGateBtn.name} · 留在光圈内` : `${bestG.name}  ${arrow}  ${meters}米 · 回到光圈`)
                        : `🌌 正在撤离 ${progressPct}% · 保持站在光圈内！`;
                }
            } else if (bestD < 75) {
                this._extractCompassLabel.string = this._bag.items.length > 0 ? (carry.count > 0 ? '🚨 携红站入星门将触发守点伏击！' : '🌌 撤离点就在脚下！站立撤离') : `🌌 ${bestG.name} · 摸1件宝即可撤离`;
            } else {
                this._extractCompassLabel.string = `🌌 ${bestG.name} ${arrow} ${meters}m${this._chapter.id === 1 && this.findNearRune(90)?.roomId === 0 ? '' : ' · 点地图直传'}`;
            }
        }

        // Boss 顶部专属状态血条 & 护盾条
        const bossEnt = this._enemies.find(e => e.kind === 'boss');
        const goal = this.battleGuide(!!bossEnt && Math.hypot(bossEnt.x - this._px, bossEnt.y - this._py) < 620);
        if (this._skipGuide.active !== !!goal) {
            this._skipGuide.active = !!goal;
            if(this._forestArt){
                this._statusBanner.node.getComponent(UITransform)!.setContentSize(goal?366:456,42);
                this._statusBanner.node.setPosition(goal?-45:0,0);
                this._statusBanner.fontSize=goal?23:24;
            }else this._statusBanner.node.setPosition(goal?-40:0,0);
        }
        if(this._forestArt) {
            const y=curseBox.active?292:342;
            if(this._bossBarBox.position.y!==y){
                this._bossBarBox.setPosition(0,y);
                this._warnings?.setOffset(y-342);
            }
        }
        if (goal) this._statusBanner.string = goal;
        if (this._forestArt && !this._ambush.active && !this._arenaTrial && !this._extractProgress) {
            if(!goal) this._statusBanner.string=`血印 ${this._bossSealsBroken}/${this._bossSealsTotal}    符石 ${this._runestones}    魔尘 ${this._manaDust}`;
            if(!goal && this._bossKilled) this._statusBanner.string='领主已败 · 成功撤离才计入试炼';
            else if (bossEnt && Math.hypot(bossEnt.x-this._px,bossEnt.y-this._py)>=620 && (!goal || goal.includes('圣匣') || goal.includes('领主已苏醒') || goal.includes('搜集战利品'))) {
                const angle=Math.atan2(bossEnt.y-this._py,bossEnt.x-this._px);
                const meters=Math.round(Math.hypot(bossEnt.x-this._px,bossEnt.y-this._py)/24);
                this._statusBanner.string='领主已醒  '+['→','↘','↓','↙','←','↖','↑','↗'][(Math.round(angle*4/Math.PI)+8)%8]+' '+meters+'米 · 点右侧地图';
            }
        }
        if (bossEnt && Math.hypot(bossEnt.x - this._px, bossEnt.y - this._py) < 620) {
            this._bossBarBox.active = true;
            const phase=bossEnt.stunTimer>0?'虚弱 '+(Math.ceil(bossEnt.stunTimer*10)/10).toFixed(1)+'秒'
                :bossEnt.phaseTransTimer>0?'转阶段':bossEnt.phase>=2?'狂暴':'一阶段';
            const stateTag = bossEnt.stunTimer > 0 ? '💥虚弱易伤!' : bossEnt.phase >= 2 ? '🔥P2狂暴' : 'P1';
            const shText = bossEnt.shield > 0 ? ` | 🛡️护盾 ${Math.round(bossEnt.shield)}` : '';
            this._bossBarLabel.string = this._forestArt
                ? `${bossEnt.name} · ${phase}  ${Math.max(0,Math.round(bossEnt.hp))}/${Math.round(bossEnt.maxHp)}${bossEnt.shield>0?'  盾 '+Math.round(bossEnt.shield):''}`
                : `👹 ${bossEnt.name} [${stateTag}] ${Math.max(0, Math.round(bossEnt.hp))}/${Math.round(bossEnt.maxHp)}${shText}`;
            const bg = this._bossBarGfx;
            bg.clear();
            bg.fillColor = hexColor('#140812', 255); bg.rect(-206, -8, 412, 16); bg.fill();
            bg.fillColor = hexColor(bossEnt.phase >= 2 ? '#ff2a4b' : '#e07a32', 255);
            const width=412*Math.max(0,bossEnt.hp/bossEnt.maxHp);
            bg.rect(-206,-8,width,16);bg.fill();
            if(this._forestArt){
                bg.fillColor=hexColor('#ffce91',154);
                bg.rect(-206,4,width,4);bg.fill();
            }
            if (bossEnt.shield > 0 && bossEnt.maxShield > 0) {
                bg.fillColor = hexColor('#38bdf8', 230);
                bg.rect(-206, -8, 412 * Math.max(0, bossEnt.shield / bossEnt.maxShield), 5); bg.fill();
            }
        } else {
            this._bossBarBox.active = false;
        }

        if (this._forestArt && !goal && !this._arenaTrial && !guarding && !this._extractProgress && !scroll) {
            const missed=this.nearestDroppedRed();
            if(missed){
                const dx=missed.x-this._px,dy=missed.y-this._py;
                const name=getLootById(missed.lootId).name;
                if(this.canPickUpFromBag(missed)){
                    this._statusBanner.string=name+'在脚边 · 背包内可高价替换';
                }else if(!bossEnt || Math.hypot(dx,dy)<420){
                    const arrow=['→','↘','↓','↙','←','↖','↑','↗'][(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8];
                    this._statusBanner.string=name+'未拾取 '+arrow+' '+Math.max(1,Math.round(Math.hypot(dx,dy)/24))+'米 · 查看地图';
                }
            }
        }
        if (scroll) {
            const seconds=(Math.ceil(this._escapeScrollTimer*10)/10).toFixed(1);
            this._statusBanner.string = `${guarding?'伏击中 · ':''}归途卷轴 · ${seconds} 秒后撤离`;
            this._extractCompassLabel.string = '卷轴已生效 · 存活至读条结束';
        }

        const nearCw = this.findNearCrackedWall(98);
        const rune = this.findNearRune(72);
        const obelisk = this.findNearProp('abyss_obelisk', 82);
        const altar = this.findNearProp('blood_altar', 76);
        const nw = this.findNearWard(86);
        const seal = this.findNearProp('blood_seal', 76);
        const trial = !this._arenaTrial && this.findNearProp('trial_monolith', 76);
        const altarText = '猩红血祭\n(-' + (this._perkVampPact ? 15 : 25) + '%血)';
        if(this._forestArt) {
            this._contextBtnLabel.string=nearCw?'击碎暗壁':seal?'破除血印':trial?'开启试炼':
                rune?'传送石碑':obelisk?'深渊契约\n幸运+0.45':altar?altarText:
                nw?.sealed?(this._runestones?'符石解封':'需要符石'):
                nw?'注魔结界\n(15魔尘)':'开背包';
        } else if (nearCw) this._contextBtnLabel.string = '💥\n击碎暗壁\n(E/翻滚)';
        else if (seal) this._contextBtnLabel.string = '破除血印\n(E键)';
        else if (trial) this._contextBtnLabel.string = '开启试炼\n(E键)';
        else if (rune) this._contextBtnLabel.string = '🔷\n传送石碑\n(E键)';
        else if (obelisk) this._contextBtnLabel.string = '🎲\n深渊契约\n幸运+0.45';
        else if (altar) this._contextBtnLabel.string = '🩸\n' + altarText;
        else if (nw && nw.sealed) this._contextBtnLabel.string = '💠\n破除封印\n(E键)';
        else if (nw) this._contextBtnLabel.string = '🔮\n注魔结界\n(15魔尘)';
        else if (nearGateBtn) this._contextBtnLabel.string = '🌌\n撤离点\n站立撤离';
        else this._contextBtnLabel.string = '🎒\n开背包\n(B键)';
    }

    private finishBattle(success: boolean, reason: string): void {
        if (this._ended) return;
        this._ended = true;
        this._stopFrameWatch?.();
        this._stopFrameWatch=undefined;
        this._paused = true;
        this._onToast(''); // 结算页不延续战斗中尚未消失的提示。

        const save = SaveManager.inst.data;
        if(success)GameSfx.extract();
        const goldBefore = save.gold;
        const kept = success ? this._bag.items : this._bag.items.filter(i => i.inSafeBox);
        const lost = success ? [] : this._bag.items.filter(i => !i.inSafeBox);

        let soldGold = this._bonusGold;
        let redCount = 0;
        let chapterRedCount = 0;
        let unidCount = 0;
        let totalVal = this._bonusGold;

        const prevCodexCnt = save.codexUnlocked.length;
        for (const it of kept) {
            const c = getLootById(it.lootId);
            totalVal += c.value;
            if (c.isBigRed) {
                save.warehouse[it.lootId] = (save.warehouse[it.lootId] || 0) + 1;
                redCount += 1;
                if (c.chapterId === this._chapter.id) chapterRedCount += 1;
                if (save.codexUnlocked.indexOf(it.lootId) === -1) save.codexUnlocked.push(it.lootId);
            } else if (c.isUnidentified) {
                SaveManager.inst.addUnidChest(this._chapter.id, 1);
                unidCount += 1;
            } else {
                soldGold += c.value;
            }
        }

        save.gold += soldGold;
        save.isFirstRun = false;
        if (success && this._chapter.id === 1) save.reviewGuide = false;
        if (success) save.totalExtractions = (save.totalExtractions || 0) + 1;

        const lines: string[] = [
            reason,
            `💰 金币 +${soldGold.toLocaleString()} · ${success ? "带出" : "保留"}总值 ${totalVal.toLocaleString()}`,
            `🔴 ${success ? "带出" : "保留"}大红 ${redCount} 件 · 第${this._chapter.id}章待鉴定匣 ${unidCount} 个`,
        ];

        const newMs = SaveManager.inst.getCodexBonuses().unlocked.find(m => prevCodexCnt < m.count && save.codexUnlocked.length >= m.count);
        if (newMs) {
            if (!save.activeTitleId) save.activeTitleId = newMs.id;
            lines.push(`🎖️ 新称号 ${newMs.title} · ${newMs.bonusDesc}`);
        }
        if (success && (save.onboardingStep || 0) < 4) {
            const ob = SaveManager.inst.advanceOnboarding(4);
            if (ob.rewardMsg) lines.push(ob.rewardMsg);
        }

        // 硬核征服 3 项试炼（吃运气 + 手法：全部必须活着撤离才计入！）
        const chProg = SaveManager.inst.getChapterProgress(this._chapter.id);
        if (success) {
            if (soldGold > 0) chProg.goldAccum = (chProg.goldAccum || 0) + soldGold;
            chProg.bestRunVal = Math.max(chProg.bestRunVal || 0, totalVal);
            if (this._bossKilled) chProg.bossKilled = true;
            if (chapterRedCount > 0) chProg.redExtracted = true;
            chProg.extracts = (chProg.extracts || 0) + 1;
        }
        const doneTrials = ((chProg.bestRunVal || 0) >= this._chapter.conquestGoldGoal ? 1 : 0) + (chProg.bossKilled ? 1 : 0) + (chProg.redExtracted ? 1 : 0);
        const trialTip = !success ? (this._bossKilled ? '击败领主但未撤离，进度不变' : '未成功撤离，进度不变')
            : doneTrials === 3 ? '本章已通关'
            : doneTrials === 2 && !chProg.bossKilled ? '还需击败领主后成功撤离'
            : this._chapter.id < CHAPTERS.length ? '可分局完成，三项全达成解锁下章' : '三项可分局完成';
        if (!this._forestArt) lines.push(
            `试炼 ${doneTrials}/3 · ${trialTip}`,
            `单局最高带出 ${(chProg.bestRunVal || 0).toLocaleString()} / ${this._chapter.conquestGoldGoal.toLocaleString()}${chProg.bestRunVal >= this._chapter.conquestGoldGoal ? ' ✅' : ''}`,
            `击败领主后撤离 ${chProg.bossKilled ? '✅' : '0/1'}   携本章大红撤离 ${chProg.redExtracted ? '✅' : '0/1'}`,
        );

        if (SaveManager.inst.isChapterConquered(this._chapter.id)) {
            if (save.clearedChapters.indexOf(this._chapter.id) === -1) {
                save.clearedChapters.push(this._chapter.id);
                save.gold += this._chapter.firstClearRewardGold;
                save.diamond += this._chapter.firstClearRewardDiamond;
                if (this._chapter.unlockWeaponId && save.unlockedWeapons.indexOf(this._chapter.unlockWeaponId) === -1) {
                    save.unlockedWeapons.push(this._chapter.unlockWeaponId);
                }
                lines.push(`🎉 首通奖励 +${this._chapter.firstClearRewardGold.toLocaleString()}金 + ${this._chapter.firstClearRewardDiamond}💎`);
            }
            const safeUp = SaveManager.inst.syncChapterSafeBoxUnlock();
            if (safeUp) {
                lines.push(`🔒 闯关解锁：安全魔匣免费升至 Lv.${safeUp.lv} (${safeUp.cols}×${safeUp.rows} · ${safeUp.cols * safeUp.rows}格)！`);
            }
            if (save.unlockedChapterMax < Math.min(CHAPTERS.length, this._chapter.id + 1)) {
                save.unlockedChapterMax = Math.min(CHAPTERS.length, this._chapter.id + 1);
                lines.push(`🔓 已解锁第 ${this._chapter.id + 1} 章新秘境！`);
            }
        }
        if (!success) {
            lines.push(`🛡️ 魔匣保留 ${kept.length} 件 · 遗失 ${lost.length} 件`);
            if (chapterRedCount > 0) lines.push('魔匣保留的大红不计入试炼');
        }
        SaveManager.inst.save();

        BattleOverlays.showSettlementModal(
            this._modalRoot,
            success,
            lines,
            !success && !this._adRescueUsed && lost.length > 0,
            () => {
                if (this._adRescueUsed) return;
                this._adRescueUsed = true;
                let recoveryTip = '';
                lost.sort((a, b) => getLootById(b.lootId).value - getLootById(a.lootId).value);
                if (lost.length > 0) {
                    const top = getLootById(lost[0].lootId);
                    if (top.isBigRed) {
                        save.warehouse[top.id] = (save.warehouse[top.id] || 0) + 1;
                        if (save.codexUnlocked.indexOf(top.id) === -1) save.codexUnlocked.push(top.id);
                    } else if (top.isUnidentified) {
                        SaveManager.inst.addUnidChest(this._chapter.id, 1);
                    } else {
                        save.gold += top.value;
                    }
                    SaveManager.inst.save();
                    recoveryTip = `已找回${top.name}，试炼进度不变`;
                }
                this._onExitBattle();
                if (recoveryTip) this._onToast(recoveryTip);
            },
            () => this._onExitBattle(),
            this._forestArt ? {chapterId:this._chapter.id,credited:save.gold-goldBefore,totalVal,redCount,unidCount,doneTrials,trialTip,
                best:chProg.bestRunVal||0, goal:this._chapter.conquestGoldGoal,
                boss:!!chProg.bossKilled,red:!!chProg.redExtracted} : undefined,
        );
    }
}
