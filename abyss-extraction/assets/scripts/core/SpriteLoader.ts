import { Color, Layers, Node, Sprite, SpriteFrame, UITransform, resources } from 'cc';

/**
 * 暗黑手绘贴图资源清单（位于 assets/resources/ 下，供 Cocos Creator 3.8 resources.load 运行时加载）
 */
export const COCOS_SPRITE_PATHS: Record<string, string> = {
    lobby_bg: 'textures/lobby_bg',
    hero: 'sprites/hero_hunter',
    enemy_normal: 'sprites/enemy_imp',
    enemy_elite: 'sprites/enemy_gargoyle',
    enemy_hunter: 'sprites/enemy_hunter',
    enemy_boss: 'sprites/enemy_boss',
    sword_dragon: 'sprites/weapon_dragon_sword',
    staff_arcane: 'sprites/weapon_arcane_staff',
    bow_elf: 'sprites/weapon_elf_bow',
    whip_crimson: 'sprites/weapon_crimson_whip',
    tome_necro: 'sprites/weapon_necro_tome',
    shield_holy: 'sprites/weapon_holy_shield',
    dagger_shadow: 'sprites/weapon_shadow_dagger',
    flask_thunder: 'sprites/weapon_thunder_flask',
    prop_chest: 'sprites/prop_chest',
    prop_bookshelf: 'sprites/prop_bookshelf',
    prop_moon_spring: 'sprites/prop_moon_spring',
    prop_blood_altar: 'sprites/prop_blood_altar',
    prop_star_gate: 'sprites/prop_star_gate',
    red_tree_heart: 'sprites/red_tree_heart',
    red_forbidden_tome: 'sprites/red_forbidden_tome',
    red_philosopher_stone: 'sprites/red_philosopher_stone',
    red_dwarf_heart: 'sprites/red_dwarf_heart',
    red_tide_tear: 'sprites/red_tide_tear',
    red_dracula_grail: 'sprites/red_dracula_grail',
    red_seraph_wing: 'sprites/red_seraph_wing',
    red_abyss_crown: 'sprites/red_abyss_crown',
    red_dragon_egg: 'sprites/red_dragon_egg',
    red_genesis_core: 'sprites/red_genesis_core',
    red_frost_crystal: 'sprites/red_frost_crystal',
    red_fallen_halo: 'sprites/red_fallen_halo',
    red_chrono_astrolabe: 'sprites/red_chrono_astrolabe',
    red_night_sovereign_seal: 'sprites/red_night_sovereign_seal',
};

export class SpriteLoader {
    private static _cache: Map<string, SpriteFrame> = new Map();
    private static _preloaded = false;

    /** 启动时静默预加载全部暗黑手绘精灵帧 */
    public static preloadAll(): void {
        if (this._preloaded) return;
        this._preloaded = true;
        Object.keys(COCOS_SPRITE_PATHS).forEach(key => {
            this.loadFrame(key, () => {});
        });
    }

    public static getCached(key: string): SpriteFrame | null {
        return this._cache.get(key) || null;
    }

    public static loadFrame(key: string, cb: (sf: SpriteFrame | null) => void): void {
        const cached = this._cache.get(key);
        if (cached) {
            cb(cached);
            return;
        }
        const basePath = COCOS_SPRITE_PATHS[key];
        if (!basePath) {
            cb(null);
            return;
        }
        resources.load(`${basePath}/spriteFrame`, SpriteFrame, (err, sf) => {
            if (!err && sf) {
                this._cache.set(key, sf);
                cb(sf);
            } else {
                cb(null);
            }
        });
    }

    /** 创建一个带自动贴图加载的 UI 精灵节点（安全容错，节点销毁后自动跳过赋值） */
    public static createSpriteNode(
        key: string,
        parent: Node,
        w: number,
        h: number,
        x = 0,
        y = 0,
        tint?: Color,
        fit: 'stretch' | 'contain' = 'stretch',
    ): Node {
        const node = new Node(`Spr_${key}`);
        node.layer = Layers.Enum.UI_2D;
        const ut = node.addComponent(UITransform);
        ut.setContentSize(w, h);
        node.setPosition(x, y, 0);
        const sp = node.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.trim = false;
        if (tint) sp.color = tint;
        parent.addChild(node);

        this.loadFrame(key, sf => {
            if (!sf || !node.isValid || !sp.isValid) return;
            sp.spriteFrame = sf;
            // trim=false 时保留原画的透明边距，只缩放图像，不改变父级卡牌的触控范围。
            if (fit === 'contain') {
                const { width, height } = sf.originalSize;
                const scale = Math.min(w / width, h / height);
                ut.setContentSize(width * scale, height * scale);
            }
        });
        return node;
    }
}
