import { Node, Rect, Size, Sprite, SpriteFrame, resources } from 'cc';
import { SpriteLoader } from '../core/SpriteLoader';
import { createUINode } from './UIHelper';

// 8×4。物品按审核稿 ID 索引，武器顺序与主角动作、学院展示一致。
const cells = [
    'loot_coin_pouch','loot_moon_herb','loot_elf_branch','loot_tree_amber','loot_elf_crown','loot_unid_chest','red_tree_heart','coin',
    'item_heal','item_smoke','item_ward','item_escape','anvil','book','crate','boss',
    'sword_dragon','bow_elf','staff_arcane','whip_crimson','tome_necro','shield_holy','dagger_shadow','flask_thunder',
    'cup','blood','safe','lens','compass','fire','flask','diamond'
];
// 第 2 至 12 章藏品，逐章一行，列序为白、绿、蓝、紫、金。显式绑定不随背包排序改变。
const treasures = [
    'loot_mana_shard','loot_watch','loot_hourglass','loot_scale','loot_star_orrery',
    'loot_iron_ingot','loot_rune_hammer','loot_lava_crystal','loot_dwarf_goblet','loot_forge_crown',
    'loot_sea_shell','loot_coral_talisman','loot_pearl_box','loot_naga_scepter','loot_siren_tiara',
    'loot_blood_coin','loot_bat_ring','loot_candlestick','loot_count_mirror','loot_blood_scepter',
    'loot_bone_coin','loot_soul_lantern','loot_necro_bell','loot_pharaoh_mask','loot_lich_phylactery',
    'loot_dragon_tooth','loot_dragon_agate','loot_dragon_horn','loot_obsidian_buckler','loot_dragon_scale',
    'loot_void_shard','loot_astral_eye','loot_eldritch_idol','loot_abyss_cube','loot_throne_seal',
    'loot_frost_coin','loot_ice_prism','loot_frost_chalice','loot_aurora_crown','loot_permafrost_codex',
    'loot_obsidian_sigil','loot_judgment_quill','loot_gilded_scales','loot_seraph_reliquary','loot_obsidian_diadem',
    'loot_star_dust','loot_astral_key','loot_prism_orrery','loot_chrono_sundial','loot_celestial_orb',
    'loot_progenitor_crest','loot_eternal_lantern','loot_sovereign_goblet','loot_night_harp','loot_night_scepter',
];
const frames=new Map<string,SpriteFrame>();
const sources=new Map<string,SpriteFrame>();

// 共用图集的有限裁片，重开弹窗不重复分配。加载途中退出时不写入已销毁的节点。
export function chapterIcon(parent:Node,id:string,size:number,x=0,y=0,portrait=false) {
    const room=['forge','warehouse','alchemy'].indexOf(id);
    const cell=room>=0?room:id==='terrace'?0:cells.indexOf(id);
    const treasure=cell<0 && id.startsWith('loot_') ? treasures.indexOf(id) : -1;
    if (cell<0 && treasure<0) {
        if(id.startsWith('red_'))return SpriteLoader.createSpriteNode(id,parent,size,size,x,y,undefined,'contain');
        return;
    }
    const terrace=id==='terrace';
    const key=treasure>=0?'chapter_treasures':room>=0?'ch01_workshops':terrace?'terrace':portrait?'ch01_portraits':'ch01_icons';
    const index=treasure>=0?treasure:portrait?cell-16:cell;
    const cols=treasure>=0?5:room>=0?1:portrait?4:8;
    const w=room>=0?720:portrait?512:160, h=room>=0?192:portrait?416:160;
    const node=createUINode('Art_'+id,parent,size,terrace?1280:size*h/w,x,y);
    const sp=node.addComponent(Sprite);
    sp.sizeMode=Sprite.SizeMode.CUSTOM;
    const apply=(sheet:SpriteFrame)=>{
        if (!node.isValid || !sp.isValid) return;
        if (terrace) { sp.spriteFrame=sheet;return; }
        const name=key+index;
        let frame=frames.get(name);
        if (!frame) {
            frame=new SpriteFrame();
            frame.packable=false;
            frame.reset({texture:sheet.texture,rect:new Rect(index%cols*w,Math.floor(index/cols)*h,w,h),originalSize:new Size(w,h)});
            frames.set(name,frame);
        }
        sp.spriteFrame=frame;
    };
    const sf=sources.get(key);
    if (sf) apply(sf);
    else resources.load('sprites/'+key+'/spriteFrame',SpriteFrame,(err,sheet)=>{
        if(!err && sheet) { sources.set(key,sheet);apply(sheet); }
    });
    return node;
}
