import {
    Color,
    Component,
    EventKeyboard,
    Graphics,
    Input,
    KeyCode,
    Label,
    Node,
    Sprite,
    input,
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
import { TerrainRenderer } from './TerrainRenderer';

const GRAV = 1280;
const JUMP_V = -525;

const WEAPON_TAGLINES: Record<string, string> = {
    sword_dragon: '近战重劈\n广角火浪',
    staff_arcane: '远程高频\n奥术飞弹',
    bow_elf: '超远狙杀\n全殿穿透',
    whip_crimson: '双向横扫\n击退吸血',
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
    private _terrain!: TerrainRenderer;
    private _surfaceGfx!: Graphics;
    private _spriteLayer!: Node;
    private _fxGfx!: Graphics;
    private _minimapGfx!: Graphics;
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
    private _bagValLabel!: Label;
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
        const worldNode = createUINode('SanctumWorld', this.node, 720, 1280, 0, 0);
        this._worldGfx = worldNode.addComponent(Graphics);
        this._terrain = new TerrainRenderer(this.node,this._chapter.id===1);
        this._surfaceGfx = createUINode('Surface',this.node,720,1280).addComponent(Graphics);

        this._spriteLayer = createUINode('SpriteEntityLayer', this.node, 720, 1280, 0, 0);

        const fxNode = createUINode('BattleFxLayer', this.node, 720, 1280, 0, 0);
        this._fxGfx = fxNode.addComponent(Graphics);

        this._heroNode = SpriteLoader.createSpriteNode('hero', this._spriteLayer, 86, 108, 0, 0);
        this._heroWeaponKey = SaveManager.inst.data.mainWeaponId;
        this._heroWeaponNode = SpriteLoader.createSpriteNode(this._heroWeaponKey, this._heroNode, 56, 78, 22, 10);

        if (this._isCoopPreview) {
            const allyNode = SpriteLoader.createSpriteNode('hero', this._spriteLayer, 78, 98, -9999, -9999, new Color(185, 235, 255, 240));
            this._ally = { x: 160, y: 400, vy: 0, onGround: false, faceDir: 1, walkPhase: 0, atkCd: 0.4, wardCd: 4, reviveUsed: false, sprNode: allyNode };
        }

        this._hudRoot = createUINode('HudRoot', this.node, 720, 1280, 0, 0);
        this._modalRoot = createUINode('ModalRoot', this.node, 720, 1280, 0, 0);

        const topPanel = createUINode('TopPanel', this._hudRoot, 700, 134, 0, 568);
        drawBox(topPanel, '#110d1a', 238, '#d4af37', 2, 16);

        this._timerLabel = createLabel('🌑W1·潜行 04:00', topPanel, 22, '#f43f5e', 220, 32, -225, 44, 'left', true);
        this._lvLabel = createLabel('Lv.1 · 归途星门圣所', topPanel, 20, '#fde047', 250, 32, 0, 44, 'center', true);
        this._hpLabel = createLabel('❤️ 1000/1000', topPanel, 21, '#fb7185', 200, 32, 232, 44, 'right', true);
        this._weaponsBar = createUINode('WeaponsBar', topPanel, 660, 44, 0, -24);

        const bannerBg = createUINode('BannerBg', this._hudRoot, 420, 38, 0, 476);
        drawBox(bannerBg, '#160d24', 220, '#8b5cf6', 1.5, 19);
        this._statusBanner = createLabel('💠 符石:0 | ✨ 魔尘:60', bannerBg, 18, '#e9d5ff', 400, 32, 0, 0, 'center', true);

        this._skipGuide = createButton('跳过', bannerBg, 76, 34, 162, 0, () => {
            const save = SaveManager.inst.data;
            save.onboardingDismissed = true;
            save.reviewGuide = false;
            SaveManager.inst.save();
            this.refreshHud();
        }, '#27272a', '#71717a', '#cbd5e1', 16);
        this._skipGuide.active = false;

        createButton('⏸ 暂停', this._hudRoot, 106, 40, -290, 476, () => {
            this.openPauseModal();
        }, '#1e1b2e', '#64748b', '#e2e8f0', 18);

        this._bagBtnNode = createUINode('BagFloatBtn', this._hudRoot, 148, 86, 275, 420);
        drawBox(this._bagBtnNode, '#231636', 242, '#fbbf24', 2.5, 14);
        createLabel('🎒 背包(B)', this._bagBtnNode, 18, '#fef08a', 136, 28, 0, 20, 'center', true);
        this._bagValLabel = createLabel('💰 0', this._bagBtnNode, 20, '#fde047', 136, 30, 0, -14, 'center', true);
        this._bagBtnNode.on(Node.EventType.TOUCH_END, (ev: any) => {
            if (ev) ev.propagationStopped = true;
            this.openBagModal();
        });

        // 死亡细胞式可点击地牢小地图
        const mmBox = createUINode('MiniMapBox', this._hudRoot, 186, 126, 256, 302);
        drawBox(mmBox, '#0b0812', 235, '#8a6d3b', 2, 10);
        const mmDraw = createUINode('MiniMapGfx', mmBox, 170, 96, 0, 10);
        this._minimapGfx = mmDraw.addComponent(Graphics);
        createLabel('🗺️ 秘境地图 (M)', mmBox, 13, '#f7d277', 170, 20, 0, -50, 'center', true);
        mmBox.on(Node.EventType.TOUCH_END, (ev: any) => {
            if (ev) ev.propagationStopped = true;
            this.openDungeonMapModal();
        });

        const compBox = createUINode('ExtractCompass', this._hudRoot, 356, 38, -168, 426);
        drawBox(compBox, '#082a20', 238, '#34d399', 2, 10);
        this._extractCompassLabel = createLabel('🌌 撤离点指引 · 点地图(M)直传', compBox, 15, '#a7f3d0', 340, 30, 0, 0, 'left', true);
        compBox.on(Node.EventType.TOUCH_END, (ev: any) => {
            if (ev) ev.propagationStopped = true;
            this.openDungeonMapModal();
        });

        const blBadgeBox = createUINode('BloodlineBadge', this._hudRoot, 356, 32, -168, 386);
        drawBox(blBadgeBox, '#140c24', 236, this._bloodlineColor, 1.5, 9);
        this._bloodlineHudLabel = createLabel('🧬 血脉天赋', blBadgeBox, 14, this._bloodlineColor, 340, 26, 0, 0, 'left', true);

        const curseBox = createUINode('CurseBadge', this._hudRoot, 310, 36, -190, 348);
        drawBox(curseBox, '#3b0917', 225, '#ff4d6d', 1.5, 10);
        this._curseLabel = createLabel('', curseBox, 15, '#fecdd3', 294, 30, 0, 0, 'left', true);
        curseBox.active = false;

        this._bossBarBox = createUINode('BossBarBox', this._hudRoot, 440, 56, -70, 294);
        drawBox(this._bossBarBox, '#1a0814', 242, '#fb923c', 2, 12);
        this._bossBarLabel = createLabel('', this._bossBarBox, 16, '#fde047', 420, 24, 0, 14, 'center', true);
        const bossBarDraw = createUINode('BossBarGfx', this._bossBarBox, 412, 16, 0, -12);
        this._bossBarGfx = bossBarDraw.addComponent(Graphics);
        this._bossBarBox.active = false;

        // 底部左侧：左右奔跑 + 下穿平台 (S)
        const leftBtn = createUINode('BtnLeft', this._hudRoot, 104, 86, -278, -482);
        drawBox(leftBtn, '#1e182e', 235, '#a78bfa', 2.5, 16);
        createLabel('◀', leftBtn, 36, '#fde047', 90, 60, 0, 0, 'center', true);
        leftBtn.on(Node.EventType.TOUCH_START, () => { this._moveLeft = true; });
        leftBtn.on(Node.EventType.TOUCH_END, () => { this._moveLeft = false; });
        leftBtn.on(Node.EventType.TOUCH_CANCEL, () => { this._moveLeft = false; });

        const rightBtn = createUINode('BtnRight', this._hudRoot, 104, 86, -158, -482);
        drawBox(rightBtn, '#1e182e', 235, '#a78bfa', 2.5, 16);
        createLabel('▶', rightBtn, 36, '#fde047', 90, 60, 0, 0, 'center', true);
        rightBtn.on(Node.EventType.TOUCH_START, () => { this._moveRight = true; });
        rightBtn.on(Node.EventType.TOUCH_END, () => { this._moveRight = false; });
        rightBtn.on(Node.EventType.TOUCH_CANCEL, () => { this._moveRight = false; });

        createButton('▼ 下穿平台 (S)', this._hudRoot, 224, 54, -218, -568, () => this.tryDropThrough(), '#311552', '#c084fc', '#f3e8ff', 19);

        // 底部右侧：3 个快捷魔药 + 翻滚 + 二段跳 + 交互
        const eqCons = SaveManager.inst.data.equippedConsumables;
        this._consumableLabels = [];
        for (let i = 0; i < 3; i++) {
            const cid = eqCons[i];
            const cfg = getConsumableById(cid);
            const btn = createUINode('ConsBtn_' + i, this._hudRoot, 76, 76, 108 + i * 88, -422);
            drawBox(btn, '#181426', 235, '#94a3b8', 2, 38);
            const lb = createLabel(`${cfg.icon}\nx${SaveManager.inst.data.consumables[cid] || 0}`, btn, 16, '#fef08a', 68, 62, 0, 0, 'center', true);
            this._consumableLabels.push(lb);
            const idx = i;
            btn.on(Node.EventType.TOUCH_END, (ev: any) => {
                if (ev) ev.propagationStopped = true;
                this.useConsumable(idx);
            });
        }

        createButton('⚡\n翻滚\nSpace', this._hudRoot, 102, 102, 62, -545, () => this.tryDash(), '#122c4a', '#38bdf8', '#e0f2fe', 17);
        createButton('🦘\n二段跳\n(W键)', this._hudRoot, 114, 114, 178, -545, () => this.tryJump(), '#0b3d2e', '#4ade80', '#ecfdf5', 18);

        const ctxBtn = createUINode('CtxActionBtn', this._hudRoot, 112, 112, 294, -545);
        drawBox(ctxBtn, '#4c1d95', 245, '#d8b4fe', 3, 56);
        this._contextBtnLabel = createLabel('🔮\n交互\n(E键)', ctxBtn, 18, '#f3e8ff', 100, 96, 0, 0, 'center', true);
        ctxBtn.on(Node.EventType.TOUCH_END, (ev: any) => {
            if (ev) ev.propagationStopped = true;
            this.tryContextInteract();
        });
    }

    private buildBiomeDungeon(): void {
        const gen = generateDeadCellsBiome(this._chapter.bossName, this._chapter.id === 1 && !SaveManager.inst.data.tutorialHeartClaimed, this._chapter.id);
        this._grid = gen.grid;
        this._rooms = gen.rooms;
        this._corridors = gen.corridors;
        this._runes = gen.runes;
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

        if (sprKey) {
            p.sprNode = SpriteLoader.createSpriteNode(sprKey, this._spriteLayer, w, h, -9999, -9999);
            p.sprNode.setSiblingIndex(0);
        }
        this._props.push(p);
    }

    private bindInputs(): void {
        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
    }

    protected onDestroy(): void {
        this._terrain?.dispose();
        input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
    }

    private onKeyDown(ev: EventKeyboard): void {
        const repeat = !!this._keysPressed[ev.keyCode];
        this._keysPressed[ev.keyCode] = true;
        if (this._modalRoot && this._modalRoot.children.length > 0) {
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
            this._guide.jumped = true;
            this._vy = JUMP_V;
            this._onGround = false;
            this._coyote = 0;
            this._jumpsLeft = 1;
            this._jumpBuf = 0;
        } else if (this._jumpsLeft > 0) {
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
                this._onToast('🩸 脚下为【古神血印封印】，需用【秘境符石】按 E 破除后方可下穿！');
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

    private tryDash(): void {
        if (this._paused || this._ended) return;
        if (this._dashCd > 0) {
            this._onToast(`暗影翻滚冷却中 (${this._dashCd.toFixed(1)}s)`);
            return;
        }
        const isAstral = this._bloodlineKey === 'astral_extract';
        const isShadow = this._bloodlineKey === 'chest_speed';
        const threat = this._perfectDodgeCd <= 0 && (
            this._enemies.some(e => Math.hypot(e.x - this._px, (e.y - 24) - (this._py - 24)) < e.size + 52) ||
            this._enemyProjs.some(ep => Math.hypot(ep.x - this._px, ep.y - (this._py - 24)) < ep.radius + 54)
        );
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
        this._dashTimer = isAstral ? 0.30 : 0.26;
        this._invulnTimer = Math.max(this._invulnTimer, isAstral ? 0.50 : 0.38);
        this._dashCd = Math.max(0.45, this._dashCdBase - (threat ? 0.45 : 0));
        this._vy = Math.min(this._vy, 0);
        if (isShadow) {
            const extShadow = !!this._blCards['blc_shadow_1'];
            this._stealthTimer = Math.max(this._stealthTimer, extShadow ? 2.6 : 1.8);
            const mainW = this._weapons[0];
            const bladeDmg = Math.round((mainW ? mainW.cfg.baseDamage * mainW.damageMult : 44) * (extShadow ? 1.15 : 0.95));
            const angles = extShadow ? [0, 0.35, -0.35, Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI + 0.35, Math.PI - 0.35] : [-0.18, 0.18, Math.PI - 0.18, Math.PI + 0.18];
            angles.forEach(ang => {
                this._projectiles.push({ x: this._px, y: this._py - 28, vx: Math.cos(ang) * 470, vy: Math.sin(ang) * 470, damage: bladeDmg, radius: 8, life: 0.58, colorHex: '#c084fc', pierce: 3, ghostWall: false, hitIds: [] });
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
                this._paused = false;
                this.refreshHud();
                if (this._chapter.id !== 1) this._onToast('W 二段跳、S 下穿石台、Space 翻滚、M 打开传送地图！');
            },
            () => {},
        );
    }

    private triggerLevelUpChoice(): void {
        this._paused = true;
        const opts = this.generateThreeOptions();
        BattleOverlays.showThreeChoiceModal(
            this._modalRoot,
            opts,
            this._hasRefresh,
            this._hasTakeAll,
            picked => {
                if (picked.length > 1) this._hasTakeAll = false;
                picked.forEach(o => this.applyChoiceOption(o));
                this._paused = false;
                this._invulnTimer = Math.max(this._invulnTimer, 0.85);
                this.refreshHud();
            },
            () => {
                this._hasRefresh = false;
                this.triggerLevelUpChoice();
            },
        );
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
                this._onToast(`✨ 激活双魔器羁绊【${s.icon} ${s.name}】：${s.desc}`);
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
                cands.push({ key: `super_${rw.id}`, kind: 'super_evolve', tagText: '金 · 超武', title: rw.cfg.superName, desc: '攻击+70%\n范围+25% +1弹', borderHex: '#fbbf24', bgHex: '#2e1d0b', weaponId: rw.id });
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
            else if (k === 'chest_radar') { this._wardMult *= 2.0; this._wardThorns = 38; this._wardHeal = true; this._onToast('结界宗师：符文结界翻倍+强力反伤+注魔回血！'); }
            else if (k === 'greed_luck') { this._greedLuckBonus += 0.35; this._monsterSpeedMult += 0.15; this._onToast('贪婪契约：大红与大金爆率提升！'); }
            else if (k === 'fast_extract') { this._extractSpeedMult += 1.0; this._onToast('星门共鸣：归途星门吟唱时间减半！'); }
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

    private openDungeonMapModal(): void {
        if (this._ended || this._modalRoot.children.length > 0) return;
        this._paused = true;
        const modal = createModalBackdrop(this._modalRoot, 'DungeonMapModal');
        const panel = createUINode('MapPanel', modal, 640, 720, 0, 10);
        drawBox(panel, '#130e1c', 252, '#d4af37', 3, 20);

        const visitedCnt = this._rooms.filter(r => r.visited).length;
        createLabel(`🗺️ ${this._chapter.name} · 地牢全图 (${visitedCnt}/${this._rooms.length})`, panel, 24, '#fde047', 580, 40, 0, 316, 'center', true);

        const mapBg = createUINode('FullMapBg', panel, 580, 310, 0, 128);
        drawBox(mapBg, '#07050b', 255, '#6b5336', 2, 12);
        const mapGfx = createUINode('FullMapGfx', mapBg, 560, 290, 0, 0).addComponent(Graphics);
        this.drawDungeonMapToGfx(mapGfx, 560, 290, true);

        const activeRunes = this._runes.filter(r => r.active);
        const lootNote = this._groundLoots.length > 0 ? `  |  ◆ 遗落战利品: ${this._groundLoots.length}件` : '';
        createLabel(`🔷 已激活【秘法传送石碑】(${activeRunes.length}/${this._runes.length})${lootNote}`, panel, 17, '#7dd3fc', 580, 30, 0, -52, 'left', true);

        activeRunes.forEach((r, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const near = Math.hypot(r.x - this._px, r.y - this._py) < 90;
            createButton(
                near ? `📍 ${r.name} (当前)` : `🔷 传送至 ${r.name}`,
                panel,
                278,
                56,
                col === 0 ? -148 : 148,
                -108 - row * 68,
                () => {
                    if (near) return;
                    modal.destroy();
                    this._px = r.x;
                    this._py = r.y;
                    this._vy = 0;
                    this._onGround = true;
                    this._jumpsLeft = 2;
                    if (this._ally) { this._ally.x = this._px - 36; this._ally.y = this._py; this._ally.vy = 0; }
                    this._invulnTimer = Math.max(this._invulnTimer, 1.0);
                    this._paused = false;
                    this._onToast(`🔷 秘法石碑瞬移至【${r.name}】！`);
                },
                near ? '#27272a' : '#0e4a5c',
                near ? '#52525b' : '#38bdf8',
                near ? '#a1a1aa' : '#e0f2fe',
                18,
            );
        });

        createButton('▶ 返回地牢继续探索', panel, 460, 62, 0, -304, () => {
            modal.destroy();
            this._paused = false;
        }, '#b45309', '#fbbf24', '#ffffff', 22);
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
            this._bossSealsBroken += 1;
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
                this._onToast(`🔑 击碎深渊血印 (${this._bossSealsBroken}/${this._bossSealsTotal})！还差 ${this._bossSealsTotal - this._bossSealsBroken} 枚即可唤醒领主 Boss！`);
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
            if (!rune.active) {
                rune.active = true;
                this._onToast(`🔷 已激活【${rune.name}】！可随时与其他已激活石碑互传！`);
            }
            this.openDungeonMapModal();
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
            this.spawnFloatingText(obelisk.x, obelisk.y - 78, '🎲深渊契约：大红率+45%!', '#f472b6');
            this._onToast('🎲 签订【深渊双刃契约】：大红率+45% + 未鉴定匣×1！代价：时间-35s 并惊醒堕落猎人！');
            return;
        }

        const altar = this.findNearProp('blood_altar', 76);
        if (altar) {
            if (this._hp <= this._maxHp * 0.3) {
                this._onToast('生命过低，无法进行猩红血祭！');
                return;
            }
            this._hp -= this._maxHp * 0.25;
            altar.opened = true;
            if (altar.sprNode && altar.sprNode.isValid) altar.sprNode.active = false;
            this._shakeTimer = 0.3;
            this.spawnFloatingText(altar.x, altar.y - 68, '🩸血祭回应！', '#ff3b4e');
            const altarRedRate = (0.045 + this._chapter.id * 0.006) * (this._isNightmare ? 1.45 : 1) * (this._isCoopPreview ? 1.15 : 1) * (1 + this._codexRedRatePct);
            this.dropLoot(altar.x, altar.y, Math.random() < altarRedRate ? this.pickChapterBigRed() : getChapterLootByRarity(this._chapter.id, 'gold'));
            this._onToast('🩸 猩红血祭成功！献祭 25% 生命换取秘宝与一次三选一！');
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
                    this._onToast('💠 秘境符石共鸣！击碎【古神血印封印】！');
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
                const gain = Math.round(115 * this._wardMult);
                ward.hp = Math.min(ward.maxHp, ward.hp + gain);
                this.spawnFloatingText(ward.x, ward.y - 76, `🔮结界+${gain}`, '#d8b4fe');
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
        const panel = createUINode('PausePanel', modal, 560, 510, 0, 20);
        drawBox(panel, '#130e1c', 252, '#d4af37', 3, 20);
        createLabel('⏸ 探索已暂停', panel, 32, '#fde047', 500, 46, 0, 198, 'center', true);
        createLabel(`${this._chapter.name} · ${this._currentRoomName}`, panel, 20, '#a69b8d', 500, 32, 0, 152, 'center');
        const safeCnt = this._bag.items.filter(i => i.inSafeBox).length;
        // destroy() 到帧末才移除节点。切换菜单时先移出弹窗层，全程保持暂停。
        const detachPause = () => {
            modal.removeFromParent();
            modal.destroy();
        };
        createButton('▶ 继续探索', panel, 460, 64, 0, 76, () => {
            modal.destroy();
            this._paused = false;
        }, '#b45309', '#fbbf24', '#ffffff', 23);
        createButton('🗺️ 地牢全图与传送石碑', panel, 460, 64, 0, -4, () => {
            detachPause();
            this.openDungeonMapModal();
        }, '#0e4a5c', '#38bdf8', '#e0f2fe', 21);
        createButton(`🎒 打开网格背包 (💰 ${this._bag.getTotalValue().toLocaleString()})`, panel, 460, 64, 0, -84, () => {
            detachPause();
            this.openBagModal();
        }, '#065f46', '#34d399', '#ecfdf5', 21);
        createButton(`放弃本局 · 魔匣保留 ${safeCnt} 件，试炼不计`, panel, 460, 64, 0, -164, () => {
            modal.destroy();
            this.finishBattle(false, '主动放弃探索');
        }, '#7f1d1d', '#f43f5e', '#fecdd3', 20);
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
        );
    }

    /** 返回本次拾取是否打开了首拾双选。 */
    private onPickupBigRed(picked: BagItemInstance): boolean {
        // 一键入匣可能重排并重建物品对象，以 UID 读取最终保护位置。
        const inst = this._bag.items.find(item => item.uid === picked.uid);
        if (!inst) return false;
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
                limit,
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
        if (this._consumableCds[slotIndex] > 0) { this._onToast(`冷却中 (${this._consumableCds[slotIndex].toFixed(1)}s)`); return; }
        const own = SaveManager.inst.data.consumables[cid] || 0;
        if (own <= 0) { this._onToast('库存不足，请回学院炼金工坊合成'); return; }
        const cfg = getConsumableById(cid);
        SaveManager.inst.data.consumables[cid] = own - 1;
        SaveManager.inst.save();
        this._consumableCds[slotIndex] = cfg.cooldown;

        if (cid === 'item_heal') { this._hp = Math.min(this._maxHp, this._hp + this._maxHp * 0.4); this._onToast('🧪 精灵甘露：生命恢复 40%！'); }
        else if (cid === 'item_smoke') { this._stealthTimer = 5.0; this._onToast('💨 暗影隐雾：5秒隐身加速，免疫监控魔眼！'); }
        else if (cid === 'item_ward' || cid === 'item_torch') {
            this._manaDust += 120;
            const nw = this.findNearWard(160);
            if (nw && !nw.sealed) { nw.shattered = false; nw.hp = nw.maxHp; }
            this._onToast('🔮 结界圣石：奥术魔尘 +120 并注满附近符文结界！');
        } else if (cid === 'item_escape') {
            this._escapeScrollTimer = 2.5;
            this._onToast('📜 归途卷轴吟唱中（2.5秒后星门直达学院）...');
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
        this.drawDungeonMapToGfx(this._minimapGfx, 170, 96, false);
    }

    private getBigRedCarryState() {
        const st = { count: 0, regen: 0, spdMult: 1, monSpdAdd: 0, luckAdd: 0, xpMult: 1, killGold: 0, dmgMult: 1, labels: [] as string[] };
        const seen: Record<string, boolean> = {};
        for (const it of this._bag.items) {
            const c = getLootById(it.lootId);
            if (!c.isBigRed || seen[c.id]) continue;
            seen[c.id] = true;
            st.count += 1;
            if (c.id === 'red_tree_heart') { st.regen += 8; st.spdMult *= 0.95; st.labels.push('树心+8回血/-5%速'); }
            else if (c.id === 'red_dragon_egg') { st.monSpdAdd += 0.12; st.luckAdd += 0.2; st.labels.push('龙蛋+20%红运/怪狂暴'); }
            else if (c.id === 'red_forbidden_tome' || c.id === 'red_abyss_crown' || c.id === 'red_dracula_grail') { st.monSpdAdd += 0.1; st.xpMult += 0.25; st.labels.push('魔语+25%经验/引怪'); }
            else if (c.id === 'red_philosopher_stone' || c.id === 'red_dwarf_heart' || c.id === 'red_genesis_core' || c.id === 'red_night_sovereign_seal') { st.killGold += Math.round(60 * this._chapter.id); st.labels.push('圣辉击杀掉金'); }
            else if (c.id === 'red_tide_tear' || c.id === 'red_seraph_wing' || c.id === 'red_frost_crystal') { st.dmgMult *= 0.86; st.labels.push('神佑减伤14%'); }
            else if (c.id === 'red_fallen_halo') { st.monSpdAdd += 0.12; st.luckAdd += 0.18; st.labels.push('圣环+18%红运/精英追猎'); }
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
        this._onToast(`🌌 归途星门充能完毕（${reason}）！全部 3 处撤离点已开放！`);
    }

    private awakenChapterBoss(reason: string): void {
        if (this._bossSpawned || !this._bossRoom) return;
        this._bossSpawned = true;
        this._bossRoom.visited = true;
        this.spawnEnemyAt('boss', this._bossRoom.cx, this._bossRoom.floorY);
        this._shakeTimer = 0.35;
        this._onToast(`👹 ${reason}！顶域 Boss【${this._chapter.bossName}】已在【${this._bossRoom.name}】苏醒！`);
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
        this._remainSec -= dt;
        this._orbitAngle += dt * 4.2;
        if (this._invulnTimer > 0) this._invulnTimer -= dt;
        if (this._stealthTimer > 0) this._stealthTimer -= dt;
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
        if (this._bulletTime > 0) this._bulletTime -= dt;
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
                this.finishBattle(true, '使用【归途卷轴】召唤星门安全撤离！');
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
                r.active = true;
                this._wildRunesLit += 1;
                this._onToast(`🔷 已激活传送石碑【${r.name}】(${this._wildRunesLit}/2 充能)！`);
                if (this._wildRunesLit >= 2 && !this._gateCharged) this.awakenExtractGates('点亮2座野外传送石碑');
            }
        }

        this._camX += (this._px + this._faceDir * 28 - this._camX) * Math.min(1, dt * 7.5);
        this._camY += (this._py - 46 - this._camY) * Math.min(1, dt * 6.5);

        this.updateTraps(dt);
        if (this._ended) return;
        this.updateAlly(dt);
        this.updateWeapons(dt);
        this.updateProjectiles(dt);
        this.updateEnemies(dt);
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
                this.spawnFloatingText(gx, gy - 118, '🔴 最终截杀·守住最后3秒!', '#ff3352');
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
            this._onToast(`🚨 携红引爆星门共鸣！死守【${gate.name}】${effDur.toFixed(1)} 秒抵御深渊伏击！`);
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
                    this._onToast(`🌌 已脱离【${prevName}】撤离防区，全图任意星门均可重新撤离！`);
                }
            }
        } else {
            if (nearGate && !this._gateCharged) {
                this._extractProgress = 0;
                if (this._gateHintCd <= 0) {
                    this._gateHintCd = 3.2;
                    this._onToast(`🔒 归途星门充能休眠中！点亮 2 座野外石碑 (${this._wildRunesLit}/2)、斩杀 1 只精英或进第 2 波即可唤醒！`);
                }
            } else if (nearGate && this._bag.items.length > 0) {
                if (carry.count > 0 && this._ambush.clearedGateIdxs.indexOf(gateIdx) === -1) {
                    startGateAmbush(gateIdx, nearGate);
                } else {
                    const need = this._chapter.extractSec / this._extractSpeedMult;
                    this._extractProgress += dt;
                    if (this._extractProgress >= need) {
                        this.finishBattle(true, `成功激活【${nearGate.name}·归途星门】，携暗黑秘宝返回魔法学院！`);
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
                            this.damageEnemy(e, Math.max(30, e.maxHp * 0.08), '#fb923c');
                        }
                    }
                }
            } else if (tr.kind === 'watcher_eye') {
                tr.angle = Math.sin(this._timeAcc * 0.9 + tr.id) * 0.72;
                if (tr.alertCd > 0) tr.alertCd -= dt;
                if (this._stealthTimer <= 0 && tr.alertCd <= 0 && this._py <= tr.y + 12 && this._py >= tr.ceilY) {
                    const beamX = tr.x + Math.sin(tr.angle) * 95;
                    if (Math.abs(this._px - beamX) < 34) {
                        tr.alertCd = 7.5;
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
                    if (pStep || eStep) { tr.state = 'arming'; tr.timer = 0.55; }
                } else if (tr.state === 'arming') {
                    tr.timer -= dt;
                    if (tr.timer <= 0) {
                        tr.state = 'sprung'; tr.timer = 1.6;
                        if (Math.abs(this._px - tr.x) < 32 && Math.abs(this._py - tr.y) < 28) {
                            this.damagePlayer(Math.round(80 * trapScale), '诅咒剧毒荆棘');
                            this._slowTimer = 2.4;
                        }
                        for (const e of [...this._enemies]) {
                            if (Math.abs(e.x - tr.x) < 34 && Math.abs(e.y - tr.y) < 28) this.damageEnemy(e, Math.max(95, e.maxHp * 0.22), '#a78bfa');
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
            rw.attackCounter += 1;
            this._swingAnim = 0.22;
            const dx = best.x - this._px;
            const dy = (best.y - 24) - (this._py - 26);
            const dist2 = Math.max(1, Math.hypot(dx, dy));
            const ux = dx / dist2;
            const uy = dy / dist2;
            const shootDir = dx >= 0 ? 1 : -1;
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
                    this._hp = Math.min(this._maxHp, this._hp + Math.round((rw.vampPerHit + (rw.isMythicAwakened ? 12 : 3)) * Math.min(3, hitN) * synVamp));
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

    private updateProjectiles(dt: number): void {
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
            ep.life -= dt;
            ep.x += ep.vx * dt;
            ep.y += ep.vy * dt;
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
                this._projectiles.push({ x: al.x + (ddx / dd) * 12, y: al.y - 26, vx: (ddx / dd) * 470, vy: (ddy / dd) * 470, damage: Math.round(30 * (1 + (this._chapter.id - 1) * 0.45)), radius: 7, life: 1.05, colorHex: '#38bdf8', pierce: 2, hitIds: [] });
            }
        }
        if (al.wardCd <= 0) {
            const dw = this._wards.find(w => !w.sealed && (w.shattered || w.hp < w.maxHp * 0.7) && Math.hypot(w.x - al.x, w.y - al.y) < 130);
            if (dw) {
                al.wardCd = 10; dw.shattered = false; dw.hp = Math.min(dw.maxHp, dw.hp + Math.round(90 * this._wardMult));
                this.spawnFloatingText(dw.x, dw.y - 84, '👥队友注魔!', '#38bdf8');
            }
        }
    }

    private updateEnemies(dt: number): void {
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
            if (this._stealthTimer <= 0 && Math.abs(this._px - e.x) > 8) e.faceDir = this._px >= e.x ? 1 : -1;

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
                        const isP2 = e.phase >= 2;
                        e.skillCd = isP2 ? Math.max(2.2, 3.0 - this._chapter.id * 0.05) : Math.max(3.0, 4.1 - this._chapter.id * 0.06);
                        if (e.castKind === 'lunge') {
                            e.lungeDir = this._px >= e.x ? 1 : -1;
                            e.faceDir = e.lungeDir;
                            e.lungeTimer = isP2 ? 0.34 : 0.30;
                            this._slashes.push({ x: e.x, y: e.y - 36, radius: 125, dir: e.lungeDir, full: false, colorHex: '#ff2a4b', life: 0.35, maxLife: 0.35 });
                            this._shakeTimer = 0.24;
                        } else if (e.castKind === 'barrage') {
                            const cnt = isP2 ? (this._chapter.id >= 7 ? 7 : 5) : 3;
                            const baseAng = Math.atan2((this._py - 26) - (e.y - 38), this._px - e.x);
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
                            this._onToast(`🔥 【${e.name}】召唤了本章专属魔仆助战！`);
                        } else {
                            const rad = isP2 ? 305 : 275;
                            this._shakeTimer = 0.35;
                            this._slashes.push({ x: e.x, y: e.y - 26, radius: rad, dir: 1, full: true, colorHex: '#ff2a4b', life: 0.42, maxLife: 0.42 });
                            if (Math.abs(this._px - e.x) < rad && Math.abs(this._py - e.y) < 58) {
                                this.damagePlayer(Math.round(e.damage * (isP2 ? 1.38 : 1.28)), `${e.name}·深渊震荡波`);
                            }
                        }
                    }
                    continue;
                } else if (this._stealthTimer <= 0) {
                    e.skillCd -= dt;
                    if (e.skillCd <= 0 && dist < 540) {
                        const isP2 = e.phase >= 2;
                        if (isP2 && e.summonCount < 2 && this._enemies.length < wv.maxMob - 1 && Math.random() < 0.32) {
                            e.castKind = 'summon';
                            e.castTimer = 0.85;
                            this.spawnFloatingText(e.x, e.y - 108, '👹深渊召仆!', '#e879f9');
                        } else if (dist >= 180 && dist <= 480 && Math.random() < (isP2 ? 0.42 : 0.32)) {
                            e.castKind = 'lunge';
                            e.castTimer = isP2 ? 0.60 : 0.72;
                            e.faceDir = this._px >= e.x ? 1 : -1;
                            this.spawnFloatingText(e.x, e.y - 108, '⚡血月突袭!跳/翻滚躲避', '#ff3b4e');
                        } else if (dist > 290 || (dist > 175 && Math.random() < 0.58)) {
                            e.castKind = 'barrage';
                            e.castTimer = isP2 ? 0.72 : 0.82;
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
                        if (e.castKind === 'explode') {
                            this._slashes.push({ x: e.x, y: e.y - 24, radius: 98, dir: 1, full: true, colorHex: '#34d399', life: 0.35, maxLife: 0.35 });
                            this._shakeTimer = 0.25;
                            if (Math.hypot(this._px - e.x, (this._py - 24) - (e.y - 24)) < 98) {
                                this.damagePlayer(Math.round(e.damage * 1.3), `${e.name}·冥火自爆`);
                            }
                            for (const o of [...this._enemies]) {
                                if (o.id !== e.id && Math.hypot(o.x - e.x, o.y - e.y) < 115) {
                                    this.damageEnemy(o, Math.round(o.maxHp * 0.32), '#34d399');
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
                        e.castKind = 'explode'; e.castTimer = 0.78;
                        this.spawnFloatingText(e.x, e.y - 64, '💀冥火自爆!', '#34d399');
                        continue;
                    } else if (e.skillCd <= 0 && dist < 360) {
                        if (e.variantId === 'vine_spitter') {
                            e.skillCd = 3.4;
                            const ang = Math.atan2((this._py - 24) - (e.y - 24), this._px - e.x);
                            this._enemyProjs.push({ x: e.x, y: e.y - 24, vx: Math.cos(ang) * 220, vy: Math.sin(ang) * 220, damage: Math.round(e.damage * 0.85), radius: 7, life: 2.2, colorHex: '#4ade80', srcName: e.name, slowSec: 1.8 });
                        } else if (e.variantId === 'blink_mage' || e.variantId === 'void_weaver' || e.variantId === 'chrono_acolyte') {
                            e.skillCd = e.variantId === 'chrono_acolyte' ? 3.4 : e.variantId === 'void_weaver' ? 3.6 : 4.2;
                            e.castKind = 'blink'; e.castTimer = 0.52;
                            this.spawnFloatingText(e.x, e.y - 64, e.variantId === 'chrono_acolyte' ? '⏳时空跃迁!' : e.variantId === 'void_weaver' ? '👁️虚空跃迁!' : '🔮奥术闪现!', e.colorHex);
                            continue;
                        } else if (e.variantId === 'frost_wraith') {
                            e.skillCd = 3.5; e.castKind = 'frost_nova'; e.castTimer = 0.48;
                            this.spawnFloatingText(e.x, e.y - 64, '❄️冰霜新星!', '#38bdf8');
                            continue;
                        } else if (e.variantId === 'fallen_templar') {
                            e.skillCd = 4.0; e.castKind = 'holy_wave'; e.castTimer = 0.50;
                            this.spawnFloatingText(e.x, e.y - 64, '⚔️审判剑气!', '#facc15');
                            continue;
                        } else if (e.variantId === 'tide_priest') {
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
                            e.castKind = 'breath'; e.castTimer = 0.48;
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
                const moveSpd = e.speed * effMonSpd * slowFactor;
                if (e.flying) {
                    const dd = Math.max(1, Math.hypot(dx, dy));
                    const hit = this.moveEntityX(e, (dx / dd) * moveSpd * dt, e.size * 0.7, 44, true);
                    if (hit && typeof hit === 'object') {
                        if (e.hitWardCd <= 0) {
                            e.hitWardCd = 0.85; hit.hp -= e.wardDamage; hit.hitFlash = 0.18;
                            this.damageEnemy(e, this._wardThorns, this._chapter.accentHex);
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
                            e.hitWardCd = 0.85; hit.hp -= e.wardDamage; hit.hitFlash = 0.18;
                            this.damageEnemy(e, this._wardThorns, this._chapter.accentHex);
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
                        this.spawnFloatingText(this._px, this._py - 68, '💨影步疾风·翻滚刷新!', '#d8b4fe');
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
                        this._onToast('💠 拾取【秘境符石】x1！可击碎古神血印封印！');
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
                    if (cfg.isBigRed) this.onPickupBigRed(added);
                } else if (this._fullBagToastCd <= 0) {
                    this._fullBagToastCd = 2.8;
                    this._onToast('🎒 背包已满！按 B 打开背包，直接拖入地面战利品替换！');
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
        if (this._invulnTimer > 0) return;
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
        this._hp -= taken;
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
            this._onToast(isCursed ? '👥 队友【银月猎手】拼死驱散血咒并拉起你！' : '👥 队友【银月猎手】极限拉起！回复 50% 生命并震退四周魔怪！');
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
        if (e.phaseTransTimer > 0) return;
        let finalDmg = dmg;
        // 黑铁盾卫 / 堕落审判骑士正面格挡减伤
        if ((e.variantId === 'iron_guard' || e.variantId === 'fallen_templar') && srcX !== undefined && (srcX - e.x) * e.faceDir > 0) {
            finalDmg *= e.variantId === 'fallen_templar' ? 0.55 : 0.45;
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

        // Boss P2 魔能护盾吸收与击破虚弱晕眩
        if (e.shield > 0) {
            e.shield -= finalDmg;
            e.hitFlash = 0.1;
            if (Math.random() < 0.55) this.spawnFloatingText(e.x, e.y - 56, `🛡️-${Math.round(finalDmg)}`, '#38bdf8');
            if (e.shield <= 0) {
                e.shield = 0;
                e.stunTimer = 2.6;
                e.castTimer = 0;
                this._hitStopTimer = 0.06;
                this._shakeTimer = 0.35;
                this._slashes.push({ x: e.x, y: e.y - 36, radius: 170, dir: 1, full: true, colorHex: '#fde047', life: 0.45, maxLife: 0.45 });
                this.spawnFloatingText(e.x, e.y - 102, '💥护盾崩碎·虚弱2.6s!', '#fde047');
                this._onToast(`💥 击破【${e.name}】魔能护盾！进入 2.6 秒虚弱易伤 (+45%伤害)！`);
            }
            return;
        }

        e.hp -= finalDmg;
        e.hitFlash = 0.12;
        if (Math.random() < 0.55 || isCritHit) this.spawnFloatingText(e.x, e.y - 54, `${isCritHit ? '💥' : ''}${Math.round(finalDmg)}${e.stunTimer > 0 || isCritHit ? '!' : ''}`, isCritHit || e.stunTimer > 0 ? '#fde047' : colHex);

        // Boss 血量跌破 55% 触发 P2 狂暴转阶段 + 展开厚重魔能护盾！
        if (e.kind === 'boss' && e.phase === 1 && e.hp > 0 && e.hp <= e.maxHp * 0.55) {
            e.phase = 2;
            e.phaseTransTimer = 1.1;
            e.castTimer = 0;
            e.lungeTimer = 0;
            e.skillCd = 1.8;
            e.maxShield = Math.round(e.maxHp * 0.28);
            e.shield = e.maxShield;
            e.speed *= 1.22;
            this._shakeTimer = 0.48;
            this._slashes.push({ x: e.x, y: e.y - 36, radius: 240, dir: 1, full: true, colorHex: '#ff2a4b', life: 0.55, maxLife: 0.55 });
            this.spawnFloatingText(e.x, e.y - 110, '🔥 P2狂暴 · 厚盾展开!', '#ff3b4e');
            this._onToast(`🔥 【${e.name}】血量跌破 55%！进入 P2 狂暴形态并展开强力魔能护盾！`);
            return;
        }

        if (e.hp <= 0) {
            if (e.sprNode && e.sprNode.isValid) e.sprNode.destroy();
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
                for (const o of [...this._enemies]) if (Math.hypot(o.x - e.x, o.y - e.y) < 105) this.damageEnemy(o, dmg * 0.65, '#ff3b4e');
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
                    this._hp = Math.min(this._maxHp, this._hp + heal);
                    this._slashes.push({ x: this._px, y: this._py - 28, radius: 165, dir: 1, full: true, colorHex: '#60a5fa', life: 0.42, maxLife: 0.42 });
                    for (const en of this._enemies) {
                        if (Math.hypot(en.x - this._px, en.y - this._py) < 165) this.moveEntityX(en, (en.x >= this._px ? 1 : -1) * 65, en.size * 0.7, 44, true);
                    }
                    this.spawnFloatingText(this._px, this._py - 84, `✨奥术涌流 +${heal}血!`, '#93c5fd');
                }
                this.triggerLevelUpChoice();
            }
            if ((e.kind === 'elite' || e.kind === 'hunter' || e.kind === 'boss') && bl && bl.bonusKey === 'elite_heal') {
                this._hp = Math.min(this._maxHp, this._hp + this._maxHp * 0.18);
            }
            if (e.kind === 'boss') {
                this._bossKilled = true;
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
                this._onToast('💥 击杀【堕落猎人】！缴获秘境符石与本章珍宝！');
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
        if (cfg.isBigRed) sprNode = SpriteLoader.createSpriteNode(lootId, this._spriteLayer, 54, 54, -9999, -9999);
        const entity: GroundLootEntity = {
            id: this._nextId++, x: Math.max(DC_TILE * 2 + 16, Math.min(DC_WORLD_W - DC_TILE * 2 - 16, x)), y: ly,
            lootId, bobPhase: Math.random() * 6, noAuto, sprNode,
        };
        this._groundLoots.push(entity);
        return entity;
    }

    private spawnFloatingText(wx: number, wy: number, text: string, colorHex: string): void {
        const lb = createLabel(text, this._hudRoot, 20, colorHex, 200, 32, 0, 0, 'center', true);
        this._floats.push({ node: lb.node, wx, wy, life: 0.72 });
    }

    // ==================== 地形布局、视口裁剪与精灵同步 ====================
    private rebuildTerrain(): void {
        const grid = this._chapter.id === 1 ? terrainMask(this._grid,this._rooms,this._crackedWalls) : this._grid;
        this._terrain.setLayout(buildTerrain(grid,DC_TILE,this._chapter.id,this._chapter.accentHex));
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

        g.fillColor = hexColor(this._bloodMoonTriggered ? '#20060e' : '#09070f', 255);
        g.rect(-360, -640, 720, 1280);
        g.fill();

        // 房间内壁底色
        for (const rm of this._rooms) {
            const x0 = toSX(rm.tx * DC_TILE);
            const yBot = toSY((rm.ty + rm.th) * DC_TILE);
            const rw = rm.tw * DC_TILE;
            const rh = rm.th * DC_TILE;
            if (x0 + rw < -400 || x0 > 400 || yBot + rh < -680 || yBot > 680) continue;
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

        g = this._surfaceGfx;
        g.clear();
        this._terrain.draw(g,toSX(0),toSY(0),this._camX,this._camY,this._bloodMoonTriggered,this._chapter.accentHex);
        for (const cw of this._crackedWalls) {
            if (cw.broken) continue;
            const x=toSX(cw.x), y=toSY(cw.y-cw.h/2);
            if (Math.abs(x)>460 || Math.abs(y)>740) continue;
            g.strokeColor = hexColor(cw.hitFlash>0?'#ffffff':'#e879f9',225);
            g.lineWidth=2.2;
            g.moveTo(x-18,y+24); g.lineTo(x+3,y); g.lineTo(x-5,y-13); g.lineTo(x+12,y-28);
            g.moveTo(x+3,y); g.lineTo(x+19,y+14); g.stroke();
        }

        // 全图 3 处撤离点（脉冲翡翠光圈 / 携红伏击战红色防御圈 + 精灵）
        this._extractGates.forEach((gate, i) => {
            const gx = toSX(gate.x);
            const gy = toSY(gate.y);
            const node = this._starGateNodes[i];
            if (node && node.isValid) node.setPosition(gx, gy + 56, 0);
            const isAmbushGate = this._ambush.active && this._ambush.gateIdx === i;
            if (gx >= -480 && gx <= 480 && gy >= -700 && gy <= 700) {
                if (this._arenaTrial) {
                    const trRm = this._rooms[this._arenaTrial.roomId];
                    if (trRm) {
                        fx.strokeColor = hexColor('#ff2a4b', 225); fx.lineWidth = 4;
                        fx.rect(toSX(trRm.tx * DC_TILE), toSY((trRm.ty + trRm.th) * DC_TILE), trRm.tw * DC_TILE, trRm.th * DC_TILE);
                        fx.stroke();
                    }
                }
                if (isAmbushGate) {
                    fx.strokeColor = hexColor('#ff3352', 235);
                    fx.lineWidth = 3;
                    fx.circle(gx, gy + 24, 122);
                    fx.stroke();
                }
                fx.strokeColor = hexColor(isAmbushGate ? '#ff4d6d' : '#34d399', 230);
                fx.lineWidth = 2.5;
                fx.ellipse(gx, gy + 4, 42 + Math.sin(this._timeAcc * 4) * 5, 10);
                fx.stroke();
                if ((isAmbushGate && this._extractProgress > 0) || (this._extractProgress > 0 && Math.hypot(this._px - gate.x, this._py - gate.y) < 72)) {
                    const need = isAmbushGate ? this._ambush.duration : (this._chapter.extractSec / this._extractSpeedMult);
                    fx.fillColor = hexColor('#0c0812', 230); fx.rect(gx - 42, gy + 124, 84, 9); fx.fill();
                    fx.fillColor = hexColor(isAmbushGate ? '#ff3352' : '#f7d277', 255); fx.rect(gx - 42, gy + 124, 84 * Math.min(1, this._extractProgress / need), 9); fx.fill();
                }
            }
        });

        // 传送石碑
        for (const r of this._runes) {
            const sx = toSX(r.x);
            const sy = toSY(r.y);
            if (sx < -420 || sx > 420 || sy < -700 || sy > 700) continue;
            fx.fillColor = hexColor(r.active ? '#164e63' : '#272233', 245);
            fx.roundRect(sx - 14, sy, 28, 56, 6);
            fx.fill();
            fx.fillColor = hexColor(r.active ? '#38bdf8' : '#71717a', 255);
            fx.circle(sx, sy + 32, 6);
            fx.fill();
        }

        // 陷阱
        for (const tr of this._traps) {
            const sx = toSX(tr.x);
            const sy = toSY(tr.y);
            if (sx < -420 || sx > 420 || sy < -700 || sy > 700) continue;
            if (tr.kind === 'dragon_vent') {
                const fire = tr.phase > tr.cycle - 1.25;
                const warn = tr.phase > tr.cycle - 2.35 && !fire;
                g.fillColor = hexColor(fire ? '#ff3352' : warn ? '#f59e0b' : '#3a221c', 255);
                g.ellipse(sx, sy + 4, 24, 7); g.fill();
                if (warn || fire) {
                    fx.fillColor = hexColor('#fb923c', fire ? 215 : 105);
                    fx.rect(sx - 20, sy + 4, 40, fire ? 124 : 96); fx.fill();
                }
            } else if (tr.kind === 'watcher_eye') {
                const eyTop = toSY(tr.ceilY);
                const beamX = sx + Math.sin(tr.angle) * 95;
                fx.fillColor = hexColor(tr.alertCd > 5 ? '#ff2846' : '#b074f7', 65);
                fx.moveTo(sx, eyTop); fx.lineTo(beamX - 34, sy); fx.lineTo(beamX + 34, sy); fx.close(); fx.fill();
            } else if (tr.kind === 'frost_beam') {
                const fire = tr.phase > tr.cycle - 1.15;
                const warn = tr.phase > tr.cycle - 2.25 && !fire;
                const eyTop = toSY(tr.ceilY);
                if (warn || fire) {
                    fx.fillColor = hexColor('#38bdf8', fire ? 215 : 80);
                    fx.rect(sx - (fire ? 18 : 6), sy, fire ? 36 : 12, Math.max(40, eyTop - sy)); fx.fill();
                }
            } else if (tr.kind === 'void_vortex') {
                const active = tr.phase > tr.cycle - 2.2;
                fx.strokeColor = hexColor('#c084fc', active ? 235 : 95);
                fx.lineWidth = active ? 3 : 1.5;
                fx.circle(sx, sy, active ? 52 : 24); fx.stroke();
                fx.fillColor = hexColor('#581c87', active ? 190 : 90);
                fx.circle(sx, sy, active ? 18 : 10); fx.fill();
            } else if (tr.kind === 'thorns') {
                fx.fillColor = hexColor(tr.state === 'sprung' ? '#a855f7' : tr.state === 'arming' ? '#ff3352' : '#4a236e', 240);
                fx.roundRect(sx - 22, sy, 44, tr.state === 'sprung' ? 30 : 8, 4); fx.fill();
            }
        }

        // 交互物精灵
        for (const pr of this._props) {
            const vis = !pr.opened && !(this._chapter.id===1 && this._rooms[pr.roomId]?.hidden);
            const sx = toSX(pr.x);
            const sy = toSY(pr.y);
            if (pr.sprNode && pr.sprNode.isValid) {
                pr.sprNode.active = vis;
                if (vis) pr.sprNode.setPosition(sx, sy + (pr.kind === 'blood_altar' ? 40 : 32), 0);
            } else if (vis) {
                g.fillColor = hexColor(pr.kind === 'arcane_shrine' ? '#6b21a8' : '#9f1239', 240);
                g.roundRect(sx - 16, sy, 32, 36, 5); g.fill();
            }
            if (vis && pr.prog > 0) {
                fx.fillColor = hexColor('#0c0812', 230); fx.rect(sx - 24, sy + 72, 48, 6); fx.fill();
                fx.fillColor = hexColor('#34d399', 255); fx.rect(sx - 24, sy + 72, 48 * Math.min(1, pr.prog / pr.dur), 6); fx.fill();
            }
        }

        // 符文结界与古神封印（支持水平/垂直）
        for (const w of this._wards) {
            const sx = toSX(w.x);
            const sy = toSY(w.y);
            if (sx < -460 || sx > 460 || sy < -700 || sy > 700) continue;
            if (!w.shattered) {
                const col = w.hitFlash > 0 ? '#ffffff' : w.sealed ? '#e62e49' : this._chapter.accentHex;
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
            if (cfg.isBigRed || cfg.rarity === 'gold' || cfg.rarity === 'purple') {
                fx.fillColor = hexColor(col, cfg.isBigRed ? 95 : 55);
                fx.rect(sx - (cfg.isBigRed ? 14 : 7), sy, cfg.isBigRed ? 28 : 14, cfg.isBigRed ? 115 : 64); fx.fill();
            }
            if (gl.sprNode && gl.sprNode.isValid) gl.sprNode.setPosition(sx, sy, 0);
            else { fx.fillColor = hexColor(col, 255); fx.circle(sx, sy, cfg.isBigRed ? 15 : 10); fx.fill(); }
        }

        // 挥砍与子弹
        for (const s of this._slashes) {
            fx.fillColor = hexColor(s.colorHex, Math.round(145 * (s.life / s.maxLife)));
            fx.ellipse(s.full ? toSX(s.x) : toSX(s.x) + s.dir * s.radius * 0.45, toSY(s.y), s.full ? s.radius : s.radius * 0.55, 34); fx.fill();
        }
        for (const p of this._projectiles) {
            fx.fillColor = hexColor(p.colorHex, p.isPool ? 90 : 240);
            if (p.isPool) fx.ellipse(toSX(p.x), toSY(p.y), p.radius, 14);
            else fx.circle(toSX(p.x), toSY(p.y), p.radius);
            fx.fill();
        }

        for (const ep of this._enemyProjs) {
            const ex = toSX(ep.x), ey = toSY(ep.y);
            fx.fillColor = hexColor(ep.colorHex, 95); fx.circle(ex, ey, ep.radius + 5); fx.fill();
            fx.fillColor = hexColor(ep.colorHex, 255); fx.circle(ex, ey, ep.radius); fx.fill();
        }

        // 魔怪精灵
        for (const e of this._enemies) {
            const sx = toSX(e.x);
            const sy = toSY(e.y);
            const halfH = e.kind === 'boss' ? 70 : e.kind === 'elite' ? 48 : 38;
            if (e.kind === 'variant') {
                fx.strokeColor = hexColor(e.colorHex, 210); fx.lineWidth = 2.2;
                fx.ellipse(sx, sy + 6, e.size + 8, 8); fx.stroke();
            }
            if (e.variantId === 'iron_guard') {
                fx.fillColor = hexColor('#f59e0b', 180);
                fx.rect(sx + e.faceDir * 22 - 4, sy + 12, 8, 44); fx.fill();
            }
            if (e.kind === 'boss' && e.castTimer > 0 && e.castKind === 'shockwave') {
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
                fx.circle(sx, sy + 26, 95); fx.stroke();
            }
            if (e.kind === 'boss' && e.shield > 0) {
                fx.strokeColor = hexColor('#38bdf8', 225); fx.lineWidth = 3;
                fx.circle(sx, sy + 64, 72); fx.stroke();
            }
            e.sprNode.setPosition(sx, sy + halfH + Math.abs(Math.sin(e.animPhase)) * 4, 0);
            e.sprNode.setScale(this._px > e.x ? -1 : 1, 1, 1);
            const sp = e.sprNode.getComponent(Sprite);
            if (sp) sp.color = e.hitFlash > 0 ? new Color(255, 180, 180, 255) : e.stunTimer > 0 ? new Color(255, 240, 150, 255) : e.kind === 'variant' ? hexColor(e.colorHex, 255) : Color.WHITE;
            const bw = e.kind === 'boss' ? 92 : e.size * 2.4;
            fx.fillColor = hexColor('#0d0912', 235); fx.rect(sx - bw / 2, sy + halfH * 2 + 6, bw, 6); fx.fill();
            fx.fillColor = hexColor('#e62e49', 255); fx.rect(sx - bw / 2, sy + halfH * 2 + 6, bw * Math.max(0, e.hp / e.maxHp), 6); fx.fill();
            if (e.shield > 0 && e.maxShield > 0) {
                fx.fillColor = hexColor('#38bdf8', 255); fx.rect(sx - bw / 2, sy + halfH * 2 + 13, bw * Math.max(0, e.shield / e.maxShield), 4); fx.fill();
            }
        }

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
            this._ally.sprNode.setPosition(toSX(this._ally.x), toSY(this._ally.y) + 48, 0);
            this._ally.sprNode.setScale(this._ally.faceDir, 1, 1);
        }
        this._heroNode.setPosition(toSX(this._px), toSY(this._py) + 52 + (this._onGround ? Math.abs(Math.sin(this._walkPhase)) * 4 : 0), 0);
        this._heroNode.setScale(this._faceDir, 1, 1);
        const hSp = this._heroNode.getComponent(Sprite);
        if (hSp) hSp.color = this._stealthTimer > 0 ? new Color(200, 200, 255, 115) : Color.WHITE;
        this._heroWeaponNode.angle = this._swingAnim > 0 ? -75 + (this._swingAnim / 0.22) * 110 : 14 + Math.sin(this._walkPhase) * 6;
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

        // 未探索房间迷雾
        for (const rm of this._rooms) {
            if (rm.visited) continue;
            fx.fillColor = hexColor('#06040a', 232);
            fx.rect(toSX(rm.tx * DC_TILE), toSY((rm.ty + rm.th) * DC_TILE), rm.tw * DC_TILE, rm.th * DC_TILE);
            fx.fill();
        }

        for (const fl of this._floats) fl.node.setPosition(toSX(fl.wx), toSY(fl.wy), 0);
    }

    private drawDungeonMapToGfx(g: Graphics, W: number, H: number, isFull: boolean): void {
        if (!g) return;
        g.clear();
        const pad = isFull ? 10 : 4;
        const scale = Math.min((W - pad * 2) / DC_MAP_W, (H - pad * 2) / DC_MAP_H);
        const ox = -DC_MAP_W * scale / 2;
        const oy = DC_MAP_H * scale / 2;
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
            g.rect(ox + rm.tx * scale, oy - (rm.ty + rm.th) * scale, rm.tw * scale, rm.th * scale);
            g.fill();
        }
        for (const gate of this._extractGates) {
            const vis = this._rooms[gate.roomId]?.visited;
            if (!vis && !isFull) continue;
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
                g.circle(mx(pr.x), my(pr.y - 16), isFull ? 5 : 2.8);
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
        g.fillColor = hexColor('#4ade80', 255);
        g.circle(mx(this._px), my(this._py - 20), isFull ? 6 : 3.6);
        g.fill();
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
                    if (!guide.dropped && elapsed < 9 && this.isPlat(tx, Math.floor(this._py / DC_TILE))) return '圣匣在下方，按 ↓ 下穿平台';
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
        const wv = this.getTimeWaveInfo();
        const m = Math.floor(Math.max(0, this._remainSec) / 60);
        const s = Math.floor(Math.max(0, this._remainSec) % 60);
        this._timerLabel.string = `${wv.icon}W${wv.stage}·${wv.name} ${m < 10 ? '0' + m : m}:${s < 10 ? '0' + s : s}`;
        this._lvLabel.string = `Lv.${this._level} · ${this._currentRoomName.slice(0, 8)}`;
        this._hpLabel.string = `❤️ ${Math.max(0, Math.round(this._hp))}/${this._maxHp}`;
        this._bagValLabel.string = `💰 ${formatGold(this._bag.getTotalValue())}`;

        if (this._arenaTrial) {
            this._statusBanner.string = `⚔️ 血封角斗厅！坚守 ${Math.max(0, this._arenaTrial.timer).toFixed(1)}s (第${this._arenaTrial.wave}/3波)`;
        } else if (this._ambush.active) {
            const leftS = Math.max(0, this._ambush.duration - this._extractProgress);
            const dAmb = Math.hypot(this._px - this._ambush.gateX, this._py - this._ambush.gateY);
            this._statusBanner.string = dAmb <= 122 ? `🚨 死守星门伏击！还剩 ${leftS.toFixed(1)}s` : dAmb <= 220 ? `⚠️ 快回星门防御圈继续守点！(${leftS.toFixed(1)}s)` : '🌌 已离开原星门 · 可前往任意撤离点切换';
        } else if (this._extractProgress > 0) {
            const pct = Math.min(100, Math.round((this._extractProgress / (this._chapter.extractSec / this._extractSpeedMult)) * 100));
            this._statusBanner.string = `🌌 星门吟唱中... ${pct}%`;
        } else {
            const sealTxt = this._bossKilled ? '领主已败，待撤离' : this._bossSpawned ? '👹领主已醒' : `🔑血印:${this._bossSealsBroken}/${this._bossSealsTotal}`;
            this._statusBanner.string = `${sealTxt} | 💠符石:${this._runestones} | ✨${this._manaDust}`;
        }

        if (this._bloodlineHudLabel) {
            if (this._bloodlineKey === 'exp') this._bloodlineHudLabel.string = `✨ 奥术师 · 星弹充能 ${this._blArcaneHits}/5`;
            else if (this._bloodlineKey === 'extract_shield') this._bloodlineHudLabel.string = this._blPaladinShield ? '🛡️ 圣殿守卫 · 圣光护盾就绪!' : `🛡️ 圣殿守卫 · 护盾充能 ${Math.max(0, this._blPaladinCd).toFixed(1)}s`;
            else if (this._bloodlineKey === 'chest_speed') this._bloodlineHudLabel.string = this._blShadowHaste > 0 ? `🗡️ 潜行者 · 影步疾风 ${this._blShadowHaste.toFixed(1)}s` : (this._stealthTimer > 0 ? `🗡️ 潜行者 · 暗影隐身 ${this._stealthTimer.toFixed(1)}s` : '🗡️ 潜行者 · 翻滚影刃+隐身');
            else if (this._bloodlineKey === 'greed_fortune') this._bloodlineHudLabel.string = `⚗️ 炼金师 · 点金酸池 | 雷达 ${Math.max(0, this._blRadarTimer).toFixed(0)}s`;
            else if (this._bloodlineKey === 'elite_heal') this._bloodlineHudLabel.string = this._blFuryStacks > 0 ? `🩸 猩红猎手 · 血怒 ${this._blFuryStacks}/5 (+${this._blFuryStacks * 6}%攻)` : `🩸 猩红猎手 · 血斩充能 ${this._blCrimsonKills % 3}/3`;
            else if (this._bloodlineKey === 'astral_extract') this._bloodlineHudLabel.string = '🌠 星界行者 · 二段跳陨星 | 相位瞬步';
        }

        const carry = this.getBigRedCarryState();
        const curseBox = this._curseLabel.node.parent!;
        if (this._curseKillsLeft > 0) {
            curseBox.active = true;
            this._curseLabel.string = `☠️ 深渊血咒：无伤杀 ${this._curseKillsLeft} 怪解咒（受击咒杀！）`;
        } else if (this._curseBuffTimer > 0) {
            curseBox.active = true;
            this._curseLabel.string = `✨ 破咒狂喜 (${this._curseBuffTimer.toFixed(0)}s)：全攻+22% 移速+12%`;
        } else if (carry.count > 0) {
            curseBox.active = true;
            this._curseLabel.string = `🔴 携红（撤离伏击）：${carry.labels.slice(0, 2).join(' | ')}`;
        } else if (this._ally) {
            curseBox.active = true;
            this._curseLabel.string = `👥 队友【银月猎手】${this._ally.reviveUsed ? '已救援' : '待命互救'}`;
        } else {
            curseBox.active = false;
        }

        const eqCons = SaveManager.inst.data.equippedConsumables;
        for (let i = 0; i < 3; i++) {
            const cid = eqCons[i];
            if (!cid || !this._consumableLabels[i]) continue;
            const cfg = getConsumableById(cid);
            this._consumableLabels[i].string = `${cfg.icon}\nx${SaveManager.inst.data.consumables[cid] || 0}`;
        }

        // 旧槽位不再复用，需要销毁节点才能释放每个标签的文字纹理。
        this._weaponsBar.destroyAllChildren();
        for (let i = 0; i < 4; i++) {
            const rw = this._weapons[i];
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
            if (!this._gateCharged) {
                this._extractCompassLabel.string = `🔒 星门休眠 · 石碑${this._wildRunesLit}/2 或斩1精英`;
            } else if (this._ambush.active) {
                const dAmb = Math.hypot(this._px - this._ambush.gateX, this._py - this._ambush.gateY);
                const pct = Math.min(100, Math.round((this._extractProgress / this._ambush.duration) * 100));
                this._extractCompassLabel.string = dAmb <= 220 ? `🚨 星门伏击战 ${pct}% · 坚守红色法阵圈！` : `🌌 ${bestG.name} ${arrow} ${meters}m · 可切换任意星门撤离`;
            } else if (this._extractProgress > 0) {
                const pct = Math.min(100, Math.round((this._extractProgress / (this._chapter.extractSec / this._extractSpeedMult)) * 100));
                this._extractCompassLabel.string = `🌌 正在撤离 ${pct}% · 保持站在光圈内！`;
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
            this._statusBanner.node.setPosition(goal ? -40 : 0, 0);
        }
        if (goal) this._statusBanner.string = goal;
        if (bossEnt && Math.hypot(bossEnt.x - this._px, bossEnt.y - this._py) < 620) {
            this._bossBarBox.active = true;
            const stateTag = bossEnt.stunTimer > 0 ? '💥虚弱易伤!' : bossEnt.phase >= 2 ? '🔥P2狂暴' : 'P1';
            const shText = bossEnt.shield > 0 ? ` | 🛡️护盾 ${Math.round(bossEnt.shield)}` : '';
            this._bossBarLabel.string = `👹 ${bossEnt.name} [${stateTag}] ${Math.max(0, Math.round(bossEnt.hp))}/${Math.round(bossEnt.maxHp)}${shText}`;
            const bg = this._bossBarGfx;
            bg.clear();
            bg.fillColor = hexColor('#140812', 255); bg.rect(-206, -8, 412, 16); bg.fill();
            bg.fillColor = hexColor(bossEnt.phase >= 2 ? '#ff2a4b' : '#e07a32', 255);
            bg.rect(-206, -8, 412 * Math.max(0, bossEnt.hp / bossEnt.maxHp), 16); bg.fill();
            if (bossEnt.shield > 0 && bossEnt.maxShield > 0) {
                bg.fillColor = hexColor('#38bdf8', 230);
                bg.rect(-206, -8, 412 * Math.max(0, bossEnt.shield / bossEnt.maxShield), 5); bg.fill();
            }
        } else {
            this._bossBarBox.active = false;
        }

        const nearGateBtn = this._extractGates.find(g => Math.abs(this._px - g.x) < 58 && Math.abs(this._py - g.y) <= 36);
        const nearCw = this.findNearCrackedWall(98);
        const rune = this.findNearRune(72);
        const obelisk = this.findNearProp('abyss_obelisk', 82);
        const altar = this.findNearProp('blood_altar', 76);
        const nw = this.findNearWard(86);
        if (nearCw) this._contextBtnLabel.string = '💥\n击碎暗壁\n(E/翻滚)';
        else if (rune) this._contextBtnLabel.string = '🔷\n传送石碑\n(E键)';
        else if (obelisk) this._contextBtnLabel.string = '🎲\n深渊契约\n(+45%红)';
        else if (altar) this._contextBtnLabel.string = '🩸\n猩红血祭\n(-25%血)';
        else if (nw && nw.sealed) this._contextBtnLabel.string = '💠\n破除封印\n(E键)';
        else if (nw) this._contextBtnLabel.string = '🔮\n注魔结界\n(15魔尘)';
        else if (nearGateBtn) this._contextBtnLabel.string = '🌌\n撤离点\n站立撤离';
        else this._contextBtnLabel.string = '🎒\n开背包\n(B键)';
    }

    private finishBattle(success: boolean, reason: string): void {
        this._ended = true;
        this._paused = true;
        this._onToast(''); // 结算页不延续战斗中尚未消失的提示。

        const save = SaveManager.inst.data;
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
        lines.push(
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
        );
    }
}
