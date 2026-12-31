import { GameSfx } from '../core/GameSfx';
import { academyPanel, setFace, action, scrollRows, crest, enamel, heading, ink, stage, wash, workshopScene } from './AcademyArt';
import { chapterIcon } from './ChapterOneIcons';
import { Color, Component, EventKeyboard, input, Input, KeyCode, Graphics, Label, Mask, Node, sys, view } from 'cc';
import {
    BAG_TIERS,
    BLOODLINES,
    CHAPTERS,
    CODEX_MILESTONES,
    CONSUMABLES,
    FACILITY_UPGRADE_COSTS,
    GODFORGE_TABLE,
    LOOT_ITEMS,
    SAFEBOX_TIERS,
    SMELT_BIG_RED_COUNT,
    SMELT_BIG_RED_GOLD,
    WEAPONS,
    getChapterById,
    getChapterExclusiveBigReds,
    getLootById,
    getWeaponById,
    getWeaponUpgradeCost,
} from '../config/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { SpriteLoader } from '../core/SpriteLoader';
import { EpicFusionCinematic } from './EpicFusionCinematic';
import { createLabel, createModalBackdrop, createUINode, drawBox, hexColor, formatGold } from './UIHelper';

// 仅合并演出文案，传给动画和扣料逻辑的仍是逐件 ID。
function materialNames(items:string[]):string {
    const counts=new Map<string,number>();
    for(const id of items)counts.set(id,(counts.get(id)??0)+1);
    return Array.from(counts,([id,count])=>getLootById(id).name.split('·')[0]+(count>1?' ×'+count:'')).join(' + ');
}

type AcademyTab = 'lobby' | 'forge' | 'warehouse' | 'alchemy';

export class AcademyUI extends Component {
    private _tab: AcademyTab = 'lobby';
    private _selectedWeaponId = 'sword_dragon';
    private _nightmareMode = false;
    private _backdrop!: Node;
    private _content!:Node;
    private _root!: Node;
    private _modalRoot!: Node;
    private _onStartBattle!: (chapterId: number, isNightmare: boolean, isCoop: boolean) => void;
    private _onToast!: (msg: string) => void;

    public initAcademy(
        onStartBattle: (chapterId: number, isNightmare: boolean, isCoop: boolean) => void,
        onToast: (msg: string) => void,
    ): void {
        this._onStartBattle = onStartBattle;
        this._onToast = onToast;
        this.node.on(Node.EventType.TOUCH_START,GameSfx.unlock,this,true);
        this._selectedWeaponId = SaveManager.inst.data.mainWeaponId;

        this._backdrop = createUINode('Bg', this.node, 720, 1280);
        drawBox(this._backdrop, '#0b0812', 255, undefined, 0, 0);
        this._root = createUINode('AcademyRoot', this.node, 720, 1280, 0, 0);
        this._modalRoot = createUINode('AcademyModals', this.node, 720, 1280, 0, 0);
        this.render();
    }

    protected onEnable(): void {
        input.on(Input.EventType.KEY_DOWN, this.dismissDialog, this);
        view.on('design-resolution-changed', this.fitViewport, this);
    }

    protected onDisable(): void {
        input.off(Input.EventType.KEY_DOWN, this.dismissDialog, this);
        view.off('design-resolution-changed', this.fitViewport, this);
    }

    private dismissDialog(e:EventKeyboard){
        if(e.keyCode!==KeyCode.ESCAPE || !this._modalRoot)return;
        const panels=this._modalRoot.children;
        const top=panels[panels.length-1];
        if(!top||top.name==='EpicFusionCinematic')return;
        top.destroy();
        if(top.name==='ConfirmReset')this.openManual();
    }

    private clock=0;
    private animate?: (time:number)=>void;
    protected update(dt:number):void {
        if(this.animate)this.animate(this.clock+=dt);
    }

    private fitViewport():void {
        if(this._root)this.render();
    }

    private go(tab:AcademyTab) {
        if (tab!==this._tab) this._onToast('');
        this._tab=tab;
        this.render();
    }

    public render():void {
        const s=SaveManager.inst.data;
        const safe=sys.getSafeAreaRect(false),vp=view.getVisibleSize();
        const scale=safe.width/720,H=safe.height/scale;
        this._root.destroyAllChildren();
        this._backdrop.destroyAllChildren();
        this._root.setScale(scale,scale,1);
        this._root.setPosition(safe.x+(safe.width-vp.width)/2,safe.y+(safe.height-vp.height)/2);
        this._backdrop.setScale(vp.width/720,vp.height/1280,1);
        drawBox(this._backdrop,'#17132b',255,undefined,0,0);
        const root=this._root;
        const navH=Math.min(144,Math.max(112,H*.09));
        this.animate=undefined;
        if(this._tab==='lobby'){
            this.animate=stage(root,720,H,s.mainWeaponId);
            this.animate(this.clock);
            this.renderLobby(H,navH);
        } else {
            const available=H-navH-Math.max(100,H*.068);
            const k=Math.min(1,available/1070);
            const spare=Math.max(0,available/k-1070);
            // 仓库有库存时给鉴定和出售列表留出滚动空间。
            const stocked=this._tab==='warehouse'&&(SaveManager.inst.getUnidTotal()>0||Object.values(s.warehouse).some(n=>n>0));
            const extra=Math.min(this._tab==='forge'?211:stocked?96:256,spare);
            const listSpace=this._tab==='warehouse'?spare-extra:0;
            const content=createUINode('Workshop',root,720,1070,0,(navH-Math.max(100,H*.068)+(listSpace-extra)*k)/2);
            content.setScale(k,k,1);
            this._content=content;
            workshopScene(content,this._tab,extra);
            if(this._tab==='forge')this.renderForge(extra);
            else if(this._tab==='warehouse')this.renderWarehouse(extra,listSpace);
            else this.renderAlchemy(extra);
        }
        const top=createUINode('TopBar',root,720,96,0,H/2-Math.max(48,H*.037));
        const title=SaveManager.inst.getActiveTitle()?.title || (BLOODLINES.find(b=>b.id===s.selectedBloodlineId)||BLOODLINES[0]).name;
        const profile=action(top,'Profile',349,88,-167,0,()=>this.openCodexModal());
        crest(profile,'avatar',Math.min(77,H*.06),-132);
        ink(profile,title,38,0,27,238,'#fff1ce','serif','left');
        const compact=(n:number)=>n>=10000&&n%1000===0?n/10000+'万':n.toLocaleString('en-US');
        crest(top,'coin',35,54);
        ink(top,compact(s.gold),129,0,29,101,'#fff2d1','roboto','left');
        crest(top,'diamond',35,192);
        ink(top,compact(s.diamond),255,0,29,78,'#fff2d1','roboto','left');
        const plus=action(top,'Grant',72,80,308,0,()=>{
            const reward=SaveManager.inst.claimScholarship();
            this._onToast(reward.msg);
            if(reward.ok)this.render();
        });
        const cross=plus.addComponent(Graphics);cross.strokeColor=hexColor('#ffd27c');cross.lineWidth=3;
        cross.moveTo(-12,0);cross.lineTo(12,0);cross.moveTo(0,-12);cross.lineTo(0,12);cross.stroke();
        const nav=wash(root,720,navH,0,(-H+navH)/2,'nav');
        const tabs:AcademyTab[]=['lobby','forge','warehouse','alchemy'];
        tabs.forEach((tab,i)=>{
            const btn=action(nav,'Tab_'+tab,180,navH,i*180-270,0,()=>this.go(tab));
            const selected=tab===this._tab;
            if(selected){wash(btn,172,navH,0,0,'active');wash(btn,115,4,0,navH/2,'line')}
            crest(btn,['compass','fire','crate','flask'][i],Math.min(68,navH*.55),0,navH*.13);
            ink(btn,['启程','熔炉','仓库','炼金'][i],0,-navH*.295,27,150,selected?'#ffda92':'#d1c5d8');
        });
    }

    private renderLobby(H:number,nav:number) {
        const m=SaveManager.inst,s=m.data,ch=getChapterById(s.selectedChapterId);
        const root=this._root,clear=s.clearedChapters.includes(ch.id),open=ch.id<=s.unlockedChapterMax;
        const y=(f:number)=>H*(.5-f),unit=Math.min(1,H/1416);
        heading(root,y(.119),82*unit);
        wash(root,242,2,0,y(.158),'line');
        wash(root,20,20,0,y(.158),'spark');
        const star=createUINode('Star',root,12,12,0,y(.158)).addComponent(Graphics);
        star.fillColor=hexColor('#ffda8c');star.circle(0,0,4);star.fill();
        ink(root,'第 '+ch.id+' 章 · '+ch.name,0,y(.19),31*unit,355);
        for(const d of [-1,1]){
            const btn=action(root,d>0?'NextChapter':'PrevChapter',81,72,d*208,y(.19),()=>{
                s.selectedChapterId=(ch.id-1+d+CHAPTERS.length)%CHAPTERS.length+1;
                this._nightmareMode=false;m.save();this.render();
            });
            const g=btn.addComponent(Graphics);g.strokeColor=hexColor('#ffd281');g.lineWidth=3.8;
            g.moveTo(-5*d,11);g.lineTo(6*d,0);g.lineTo(-5*d,-11);g.stroke();
        }
        const mode=action(root,'Difficulty',clear?264:155,68,0,y(.227),()=>{
            if(!clear){this._onToast('普通难度完成三项试炼后解锁噩梦');return}
            this._nightmareMode=!this._nightmareMode;this.render();
        });
        const mw=clear?248:112;
        drawBox(createUINode('Pill',mode,mw,42),'#251e36',189,'#957954',1.4,21);
        ink(mode,(this._nightmareMode?'噩梦 ×1.45':'普通')+(clear?' · 已通关':''),-10,0,22,mw-27,this._nightmareMode?'#ff9393':'#fff0ce','sans');
        const mark=createUINode('Chevron',mode).addComponent(Graphics);mark.strokeColor=hexColor('#fff0ce');mark.lineWidth=2.3;
        mark.moveTo(mw/2-32,3);mark.lineTo(mw/2-25,-4);mark.lineTo(mw/2-18,3);mark.stroke();
        const redCount=LOOT_ITEMS.reduce((a,l)=>a+(l.isBigRed?s.warehouse[l.id]||0:0),0);
        const entries:[string,string,()=>void,number?][]=[
            ['cup','展馆',()=>this.openCodexModal()],['blood','血脉',()=>this.openBloodlineModal()],['safe','魔匣',()=>this.openSafeBoxModal()],
            ['lens','鉴定',()=>this.go('warehouse'),m.getUnidTotal()],['anvil','神铸',()=>this.go('forge'),redCount],['book','秘境录',()=>this.openManual()],
        ];
        for(const d of [-1,1])wash(root,150,H*.39,d*292,y(.461),'shade');
        entries.forEach(([id,name,fn,count],i)=>{
            const btn=action(root,'Open_'+id,114,H*.098,i<3?-292:292,y(.356+i%3*.105),fn);
            crest(btn,id,Math.min(69,H*.048),0,H*.012);
            ink(btn,name,0,-H*.026,24,110,'#fff4d5');
            if(count){
                const n=createUINode('Count',btn,47,31,36,41);
                drawBox(n,'#971930',255,'#ffbd7c',1,15);
                ink(n,count>99?'99+':String(count),0,0,18,42,'#ffffff','sans');
            }
        });
        const footerY=-H/2+nav;
        const w=getWeaponById(s.mainWeaponId),tier=s.weaponGodForge[w.id]||0;
        const prog=m.getChapterProgress(ch.id),best=prog.bestRunVal||0;
        const done=[best>=ch.conquestGoldGoal,prog.bossKilled,prog.redExtracted];
        const hint=ch.id===1&&!s.onboardingDismissed&&(s.onboardingStep<6||s.reviewGuide);
        const step=s.onboardingStep;
        const ratio=Math.min(H/1416,1.1);
        const base=footerY+62*ratio;
        const bladeY=base+240*ratio;
        wash(root,720,350*ratio,0,footerY+175*ratio,'footer');
        const blade=action(root,'Blade',450,50,0,bladeY,()=>{this._selectedWeaponId=w.id;this.go('forge')});
        ink(blade,tier?w.mythicName:w.name,-32,0,31*unit,228);
        ink(blade,tier?'神铸 '+tier+' 阶':'Lv.'+(s.weaponLevels[w.id]||1),tier?95:76,0,23*unit,106,'#ffda92','sans');
        for(const d of [-1,1])wash(blade,100,2,d*177,0,'line');
        const fee=ch.ticketCost*(this._nightmareMode?2:1);
        const goal=ch.id===1?'解锁第二章':ch.id===CHAPTERS.length?'通关试炼':'解锁第'+(ch.id+1)+'章';
        const rule=!open?'通关第 '+(ch.id-1)+' 章后解锁':clear?'已通关 · '+(this._nightmareMode?'噩梦难度':'普通难度'):goal+' '+done.filter(Boolean).length+'/3  ·  可分局，成功撤离才算';
        ink(root,rule,0,base+193*ratio,22*unit,658,'#ffe4b7','sans');
        if(!clear){
            const names=['单局带出','击败后撤离','带出大红'];
            const values=[best.toLocaleString('en-US')+(done[0]?'':' / '+ch.conquestGoldGoal.toLocaleString('en-US')),ch.bossName,getChapterExclusiveBigReds(ch.id).map(l=>l.name).join('、')];
            names.forEach((name,i)=>{
                const x=(i-1)*221;
                crest(root,['coin','boss','ruby'][i],27*unit,x-53,base+158*ratio);
                ink(root,name+(done[i]?' ✓':''),x+16,base+158*ratio,21*unit,165,done[i]?'#a7ebca':'#d4c7db','sans');
                ink(root,values[i],x,base+126*ratio,22*unit,210,done[i]?'#a7ebca':'#fff0ce','sans');
                if(i)drawBox(createUINode('Divider',root,1.5,62*ratio,x-110,base+142*ratio),'#ae9a84',110,undefined,0,0);
            });
        }
        if(hint){
            const text=step===4?'强化武器或鉴定圣物匣':step===5?'新手引导完成':!s.tutorialHeartClaimed?'寻找黄金圣匣，靠近自动开匣':s.warehouse.red_tree_heart?'树心已入库，携红试炼需成功撤离':'搜集战利品，唤醒星门后撤离';
            const guide=createUINode('Guide',root,477,46*ratio,0,base+86*ratio);
            action(guide,'GuideAction',110,54*ratio,177,0,()=>{
                if(step===4){this.go('forge');return}
                if(step===5){const r=m.advanceOnboarding(6);if(r.rewardMsg)this._onToast(r.rewardMsg)}
                else {s.onboardingDismissed=true;s.reviewGuide=false;m.save();this._onToast('可在秘境录重新开启引导')}
                this.render();
            });
            ink(guide,'新手',-185,0,21*unit,64,'#ffd17a','sans');
            ink(guide,text,-8,0,21*unit,303,'#ddd3e4','sans');
            ink(guide,step===4?'去强化':step===5?'领取 50':'跳过',177,0,21*unit,90,'#e1cfd9','sans');
        } else if(ch.id!==1||fee)ink(root,fee?'门票  '+formatGold(fee)+' 金币':'免门票',0,base+85*ratio,22,560,'#ffd699','sans');
        const solo=action(root,'Solo',386,103*ratio,-138,base,()=>this.tryEnterChapter(ch.id,false));
        enamel(solo,386,103*ratio,true);
        ink(solo,open?'开始探索':'尚未解锁',0,0,49*unit,340);
        const team=action(root,'Companion',252,94*ratio,205,base,()=>{
            if(!open){this._onToast('请先通关第 '+(ch.id-1)+' 章');return}
            this.openCoopInviteModal(ch.id);
        });
        enamel(team,252,82*ratio);
        crest(team,'duo',44*unit,-68);
        ink(team,'电脑队友',23,0,31*unit,167);
    }

    private tryEnterChapter(chapterId: number, isCoop: boolean): void {
        const save = SaveManager.inst.data;
        if (chapterId > save.unlockedChapterMax) {
            this._onToast(`需先通关第 ${chapterId - 1} 章才能解锁此秘境！`);
            return;
        }
        const ch = getChapterById(chapterId);
        const ticket = this._nightmareMode ? ch.ticketCost * 2 : ch.ticketCost;
        if (save.gold < ticket) {
            this._onToast(`金币不足（门票需 ${formatGold(ticket)} 金币，可先去第1章免费摸金或领奖学金！）`);
            return;
        }
        save.gold -= ticket;
        SaveManager.inst.save();
        this._onStartBattle(chapterId, this._nightmareMode, isCoop);
    }

    // ==================== 2. 圣物熔炉（大红永久神铸 + 武库编组） ====================
    private renderForge(extra:number):void {
        const m=SaveManager.inst,s=m.data,p=this._content,w=getWeaponById(this._selectedWeaponId);
        const tier=s.weaponGodForge[w.id]||0,lv=s.weaponLevels[w.id]||1,next=GODFORGE_TABLE[tier];
        const owned=s.unlockedWeapons.includes(w.id),main=s.mainWeaponId===w.id,sub=s.subWeaponPool.includes(w.id);
        const red=getLootById(w.bigRedId);
        ink(p,'圣物熔炉',-219,494+extra,35,240);
        const count=m.getSmeltableBigRedCount();
        this.chip(p,'Smelt',count<SMELT_BIG_RED_COUNT?'熔炼  还差 '+(SMELT_BIG_RED_COUNT-count)+' 件':'熔炼  '+count+' 件可选',196,494+extra,250,()=>this.openSmeltModal(),false,56);
        const bladeY=416+extra*.59,size=133+extra*.59;
        wash(p,size*1.8,size*1.4,0,bladeY,'lantern');
        chapterIcon(p,w.id,size,0,bladeY);
        wash(p,116,2,-218,305,'line');wash(p,116,2,218,305,'line');
        ink(p,(tier?w.mythicName:w.name)+'   Lv.'+lv,0,305,33,344);
        ink(p,'战力 '+Math.round(m.getWeaponPowerMult(w.id)*100)+'%',-216,232,26,198,'#ffda93','sans');
        if(owned){
            this.chip(p,'MainWeapon',main?'已设主武':'设为主武',5,236,184,()=>{
                s.mainWeaponId=w.id;m.save();this.render();
            },!main);
            this.chip(p,'Alternate',tier?'剥离  50 钻':sub?'移出副武':'加入副武',218,236,207,()=>{
                if(tier){this.finishAction(m.stripGodForge(w.id));return}
                if(sub)s.subWeaponPool=s.subWeaponPool.filter(id=>id!==w.id);
                else if(s.subWeaponPool.length<5)s.subWeaponPool.push(w.id);
                else {this._onToast('副武器最多 5 把，请先移出一把');return}
                m.save();this.render();
            });
        }else ink(p,'尚未解锁',126,236,25,343,'#dcc9e0','sans');
        WEAPONS.forEach((v,i)=>{
            const selected=v.id===w.id,locked=!s.unlockedWeapons.includes(v.id);
            const n=action(p,'Pick_'+v.id,154,106,(i%4-1.5)*169,131-Math.floor(i/4)*118,()=>{
                this._selectedWeaponId=v.id;this.render();
            });
            drawBox(n,selected?'#603730':'#251a33',255,selected?'#ffc470':'#715970',selected?3:1.4,13);
            chapterIcon(n,v.id,65,0,16);
            ink(n,v.name,0,-31,21,143,locked?'#b5acbe':'#ffeed2','sans');
            if(locked||s.mainWeaponId===v.id)ink(n,locked?'锁':'主',-54,27,19,38,'#ffdd8a');
            if(s.weaponGodForge[v.id])crest(n,'ruby',32,54,27);
        });
        const detail=createUINode('Effects',p,656,200,0,-161);
        drawBox(detail,'#21192f',243,'#6b5362',1,17);
        [w.superName,w.mythicSkillName].forEach((name,i)=>{
            ink(detail,(i?'神话':'超武')+'  ·  '+name,0,69-94*i,23,601,i?'#ff9c94':'#ffdb94','sans','left');
            createLabel(i?w.mythicSkillDesc:w.superDesc,detail,21,'#e0d7e6',602,58,0,25-i*94,'left');
        });
        if(next){
            this.piece(p,red.id,88,-275,-335);
            const own=s.warehouse[red.id]||0;
            const substitutes=['red_genesis_core','red_frost_crystal','red_fallen_halo','red_chrono_astrolabe','red_night_sovereign_seal'];
            if(tier<2)substitutes.push('red_dwarf_heart');
            const available=substitutes.reduce((a,k)=>a+(s.warehouse[k]||0),0);
            const need=Math.max(0,next.bigRedCost-own),short=Math.max(0,need-available);
            const hint=short?'材料还差 '+short+' 件':need?'本次用通用材料补 '+need+' 件':'通用材料 ×'+available;
            ink(p,red.name+'  '+own+'/'+next.bigRedCost,-51,-313,23,333,'#ffcabd','sans','left');
            ink(p,hint,-51,-353,22,333,short?'#ff918a':need?'#ffdc98':'#ddcde3','sans','left');
            ink(p,'神铸 '+(tier?tier+' → ':'')+next.tier+' 阶',216,-313,23,204);
            ink(p,'攻击 +'+next.atkBonusPct+'%',216,-353,22,201,'#ffd197','sans');
        }else{
            crest(p,'anvil',76,-211,-332);
            ink(p,'神铸 '+tier+' 阶    攻击 +'+GODFORGE_TABLE[tier-1].atkBonusPct+'%',43,-332,28,412,'#ffdb94');
        }
        const primary=!owned?'解锁武器':lv>=20?'强化已满级':((lv+1)%5?'强化':'突破')+'至 Lv.'+(lv+1);
        const price=!owned?w.unlockCostGold:lv>=20?undefined:getWeaponUpgradeCost(lv);
        const upgrade=this.chip(p,'Upgrade',primary,owned?-170:0,-453,310,()=>{
            if(owned){this.finishAction(m.upgradeWeaponLevel(w.id));return}
            if(s.gold<w.unlockCostGold){this._onToast('金币不足');return}
            s.gold-=w.unlockCostGold;s.unlockedWeapons.push(w.id);m.save();this.render();
        },true,96,price);
        if(owned&&lv>=20)this.markMax(upgrade);
        if(!owned)return;
        const forge=this.chip(p,'Ascend',next?'神铸至 '+next.tier+' 阶':'神铸已满阶',161,-453,320,()=>{
            const before={...s.warehouse};
            const r=m.godForgeWeapon(w.id);
            if(!r.ok){this._onToast(r.msg);return}
            // 从实际扣除的库存取材，避免替代材料被误画成武器的专属大红。
            const materials:string[]=[];
            for (const id of Object.keys(before)) {
                const used=before[id]-(s.warehouse[id]||0);
                for (let i=0;i<used;i++) materials.push(id);
            }
            this._onToast('');
            EpicFusionCinematic.play(this._modalRoot,{
                redCfg:red,weaponCfg:w,materials,modeTitle:'永久神铸 '+next.tier+' 阶达成',
                subTitle:'消耗 '+materialNames(materials)+' · 永久攻击 +'+next.atkBonusPct+'%',accentHex:'#e8b84b',
                onDone:()=>this.finishAction(r)
            });
        },false,96,next?.goldCost);
        if(!next)this.markMax(forge);
    }

    private markMax(button:Node){
        button.pauseSystemEvents(true);
        drawBox(button,'#251e30',245,'#574960',1.5,16);
        const label=button.getComponentInChildren(Label);
        if(label)label.color=hexColor('#bfb3c7');
    }

    private chip(p:Node,id:string,txt:string,x:number,y:number,w:number,fn:()=>void,bright=false,h=64,cost?:number){
        const n=action(p,id,w,h,x,y,fn);
        if(cost!==undefined){
            enamel(n,w,h-5,bright);
            ink(n,txt,0,17,27,w-34);
            const amount=cost.toLocaleString('en-US');
            const width=amount.length*14;
            crest(n,'coin',27,-width/2-3,-18);
            ink(n,amount,17,-18,23,width+14,SaveManager.inst.data.gold<cost?'#ffd2c2':'#fff2d7','roboto');
        }else if(id==='ConfirmSmelt'||id==='CloseSmelt'){
            enamel(n,w,h-5,bright);
            ink(n,txt,0,0,25,w-22);
        }else{
            drawBox(n,bright?'#833d24':'#30233f',252,bright?'#ffbf6e':'#9f785f',2,16);
            ink(n,txt,0,0,23,w-14,bright?'#ffedbc':'#f1dfcd','sans');
        }
        return n;
    }

    private piece(p:Node,id:string,size:number,x:number,y:number){
        if(!chapterIcon(p,id,size,x,y))SpriteLoader.createSpriteNode(id,p,size,size,x,y,undefined,'contain');
    }

    private renderWarehouse(extra:number,listSpace:number):void {
        const m=SaveManager.inst,s=m.data,p=this._content;
        const kinds=CHAPTERS.filter(ch=>ch.id<=s.unlockedChapterMax && s.unidByChapter[ch.id]>0);
        const reds=LOOT_ITEMS.filter(l=>l.isBigRed && s.warehouse[l.id]>0);
        const rate=(4+(s.appraisalLevel-1)*1.5).toFixed(1);
        ink(p,'圣物鉴定  Lv.'+s.appraisalLevel,0,494+extra,35,590);
        const rows=scrollRows(p,'Warehouse',696,852+listSpace,-93-listSpace/2,530+Math.max(1,kinds.length)*154+reds.length*112);
        ink(rows,'待鉴定 '+m.getUnidTotal()+' 匣     大红率 '+rate+'%     估值 +'+(s.appraisalLevel-1)*8+'%',0,-38,24,640,'#ffdf9b','sans');
        let y=-80;
        kinds.forEach(ch=>{
            const row=createUINode('Source_'+ch.id,rows,656,143,0,y-71);
            drawBox(row,'#261b35',255,'#846543',2,16);
            const count=s.unidByChapter[ch.id];
            ink(row,'第 '+ch.id+' 章 · '+ch.name+'  ×'+count,0,44,24,610,'#ffdb9a','sans');
            ink(row,'专属大红 · '+getChapterExclusiveBigReds(ch.id).map(i=>i.name).join('、'),0,8,20,622,'#e6c6ce','sans');
            this.chip(row,'One_'+ch.id,'鉴定 1 个',count>1?-134:0,-38,242,()=>this.appraise(ch.id,false),true,53);
            if(count>1)this.chip(row,'All_'+ch.id,'全部鉴定',134,-38,242,()=>this.appraise(ch.id,true),false,53);
            y-=154;
        });
        if(!kinds.length){
            chapterIcon(rows,'loot_unid_chest',98,0,y-48);
            ink(rows,'从秘境带出未鉴定圣物匣，在这里鉴定。',0,y-121,23,642,'#d8cde1','sans');
            y-=154;
        }
        const chId=Math.min(s.selectedChapterId,s.unlockedChapterMax);
        const prizes=LOOT_ITEMS.filter(l=>l.chapterId===chId&&!l.isUnidentified&&(l.isBigRed||l.rarity==='purple'||l.rarity==='gold'));
        ink(rows,'第 '+chId+' 章 · 可能获得',0,y-24,25,610);
        const span=636/Math.max(1,prizes.length);
        prizes.forEach((item,i)=>{
            const x=(i-(prizes.length-1)/2)*span;
            this.piece(rows,item.id,80,x,y-86);
            ink(rows,item.name,x,y-142,21,span-8,item.isBigRed?'#ffa69c':'#ffd790','sans');
            ink(rows,item.isBigRed?'直接入库':'+'+Math.round(item.value*(1+(s.appraisalLevel-1)*.08)).toLocaleString(),x,y-177,21,span-6,'#dbcde2','sans');
        });
        y-=245;
        this.chip(rows,'Smelt','三合一熔炼  '+m.getSmeltableBigRedCount()+'/3',0,y,418,()=>this.openSmeltModal());
        y-=90;
        const sum=reds.reduce((a,l)=>a+s.warehouse[l.id],0);
        ink(rows,'大红收藏  ·  '+sum+' 件',0,y,29,590);
        y-=46;
        if(!reds.length)ink(rows,'带回的大红可用来神铸或出售。',0,y-56,23,618,'#d7cddd','sans');
        reds.forEach(l=>{
            const row=createUINode('Red_'+l.id,rows,658,102,0,y-51);
            drawBox(row,'#281928',254,'#764450',1.4,14);
            this.piece(row,l.id,78,-277,0);
            ink(row,l.name+' ×'+s.warehouse[l.id],-108,17,23,243,'#ffc4ac','sans','left');
            ink(row,l.value.toLocaleString()+' 金币',-107,-20,21,245,'#ffd58b','sans','left');
            this.chip(row,'Forge_'+l.id,'去神铸',91,0,131,()=>{
                if(l.fuseWeaponId&&l.fuseWeaponId!=='ALL')this._selectedWeaponId=l.fuseWeaponId;
                this.go('forge');
            });
            this.chip(row,'Sell_'+l.id,'出售 1 件',241,0,137,()=>this.finishAction(m.sellWarehouseItem(l.id)));
            y-=112;
        });
    }

    private finishAction(result:{ok:boolean;msg:string}){
        this._onToast(result.msg);
        if(result.ok){GameSfx.loot();this.render()}
    }

    private appraise(cid:number,all:boolean){
        const m=SaveManager.inst,step=m.data.onboardingStep;
        let count=1,total=0,reds:string[]=[],item='';
        if(all){
            const res=m.appraiseAllChests(cid);
            if(!res.ok){this._onToast(res.msg);return}
            count=res.count;total=res.totalGold;reds=res.redNames;
        }else{
            const res=m.appraiseOneChest(cid);
            if(!res.ok||!res.lootId){this._onToast(res.msg);return}
            const l=getLootById(res.lootId);item=l.name;
            if(l.isBigRed)reds=[l.name];else total=Math.round(l.value*(1+(m.data.appraisalLevel-1)*.08));
        }
        if(reds.length)GameSfx.bigRed();else GameSfx.loot();
        this.render();
        const p=this.panel('Receipt','鉴定完成',565);
        ink(p,'第 '+cid+' 章 · '+count+' 匣'+(item?'   '+item:''),0,122,26,557);
        ink(p,'金币入账  +'+total.toLocaleString(),0,55,31,555,'#ffcf75','sans');
        ink(p,reds.length?'入库 '+reds.length+' 件  '+[...new Set(reds)].join('、'):'普通藏品已折算为金币',0,-10,23,568,reds.length?'#ffaf9b':'#dccde5','sans');
        if(step===4&&m.data.onboardingStep===5)ink(p,'学院成长奖励  +2,000 金币 · 精灵甘露 ×2',0,-88,22,570,'#9addc4','sans');
        this.confirmPanel(p,'知道了',0,-182,()=>p.parent!.destroy(),true);
    }

    private renderAlchemy(extra:number):void {
        const m=SaveManager.inst,s=m.data,p=this._content;
        ink(p,'炼金工坊',0,494+extra,35,560);
        const effects:Record<string,string>={
            item_heal:'回复 40% 最大生命值',
            item_smoke:'隐身加速 5 秒，避开魔眼',
            item_ward:'魔尘 +120，充满附近结界',
            item_escape:'存活 2.5 秒后撤离',
        };
        CONSUMABLES.forEach((c,i)=>{
            const n=createUINode('Supply_'+c.id,p,660,97,0,284-i*108);
            drawBox(n,'#251a34',250,'#70526b',1.5,16);
            chapterIcon(n,c.id,74,-275);
            const place=s.equippedConsumables.indexOf(c.id),locked=s.alchemyLevel<c.alchemyReqLv;
            ink(n,c.name+'  ×'+s.consumables[c.id],-94,18,25,273,'#ffe4b8','sans','left');
            const detail=!locked&&c.id==='item_escape'&&place<0?'合成后自动装备到第 3 格':effects[c.id]||c.desc;
            ink(n,detail,-94,-20,21,275,'#ddcde6','sans','left');
            this.chip(n,'Equip_'+c.id,place<0?s.consumables[c.id]?'携带':'预设':(place+1)+' 号位',100,0,98,()=>this.finishAction(m.equipConsumable(c.id)));
            this.chip(n,'Make_'+c.id,locked?'需 Lv.'+c.alchemyReqLv:'合成 '+formatGold(c.costGold),237,0,155,()=>this.finishAction(m.buyConsumable(c.id)),!locked);
        });
        const safe=m.getSafeBoxSize(),bag=m.getBagSize(),next=SAFEBOX_TIERS[s.safeBoxLevel],pack=BAG_TIERS[s.bagLevel];
        const facilities:[string,string,string,string,number|undefined,()=>void][]=[
            ['safe','安全魔匣','Lv.'+s.safeBoxLevel+'   '+safe.cols+'×'+safe.rows,next?'通关第 '+next.clearChapter+' 章免费扩容':'已达最大容量',0,()=>this.openSafeBoxModal()],
            ['crate','探险背包','Lv.'+s.bagLevel+'   '+bag.cols+'×'+bag.rows,pack?'下阶 '+pack.cols+'×'+pack.rows+' 格':'已达最大容量',pack?.costGold,()=>this.finishAction(m.upgradeBag())],
            ['flask','炼金工坊','Lv.'+s.alchemyLevel,s.alchemyLevel>=2?'已解锁归途卷轴':'Lv.2 解锁归途卷轴',FACILITY_UPGRADE_COSTS[s.alchemyLevel],()=>this.finishAction(m.upgradeFacility('alchemy'))],
            ['lens','圣物鉴定','Lv.'+s.appraisalLevel,'大红率 '+(4+(s.appraisalLevel-1)*1.5).toFixed(1)+'%   估值 +'+(s.appraisalLevel-1)*8+'%',FACILITY_UPGRADE_COSTS[s.appraisalLevel],()=>this.finishAction(m.upgradeFacility('appraisal'))],
        ];
        facilities.forEach(([id,name,lv,note,cost,fn],i)=>{
            const row=createUINode('Facility_'+id,p,655,93,0,-157-i*99);
            crest(row,id,59,-276,0);
            ink(row,name+'   '+lv,-60,18,25,342,'#ffdfa8','sans','left');
            ink(row,note,-60,-20,20,342,'#d8c8df','sans','left');
            this.chip(row,'Raise_'+id,i===0?'扩容详情':cost?'升级 '+formatGold(cost):'已满级',213,0,205,fn);
        });
    }

    private openSafeBoxModal(){
        const m=SaveManager.inst,s=m.data,next=SAFEBOX_TIERS[s.safeBoxLevel];
        const p=this.panel('SafeBoxModal','安全魔匣',921);
        ink(p,'放入魔匣的物品在阵亡后仍会保留',0,301,24,560,'#ffcf91','sans');
        SAFEBOX_TIERS.forEach((t,i)=>{
            const row=createUINode('Tier_'+t.lv,p,555,66,0,218-i*75);
            const active=t.lv===s.safeBoxLevel;
            drawBox(row,active?'#293b3a':'#2b2138',255,active?'#91daba':'#655061',1.6,14);
            ink(row,'Lv.'+t.lv,-217,0,23,85,'#d1b6a0','roboto');
            ink(row,t.cols+' × '+t.rows+'   ·   '+t.cols*t.rows+' 格',-72,0,25,186);
            ink(row,active?'当前容量':t.lv<s.safeBoxLevel?'已解锁':'首通第 '+t.clearChapter+' 章免费',153,0,23,227,active?'#a4efd3':'#d7c3e3','sans');
        });
        ink(p,next?next.desc:'已达最大容量',0,-143,24,565,'#ecdbed','sans');
        if(next){
            ink(p,'也可任选一种货币提前扩容',0,-182,22,550,'#f6c587','sans');
            for(const k of ['gold','diamond'] as const){
                const gold=k==='gold';
                const button=action(p,'Pay_'+k,255,98,gold?-140:140,-261,()=>{
                    const result=m.upgradeSafeBox(k);
                    if(!result.ok){this._onToast(result.msg);return}
                    p.parent!.destroy();this.finishAction(result);this.openSafeBoxModal();
                });
                enamel(button,255,93,gold);
                ink(button,gold?'金币扩容':'钻石扩容',0,18,25,219);
                const price=(gold?next.costGold:next.costDia).toLocaleString('en-US');
                crest(button,gold?'coin':'diamond',29,-price.length*6.6-4,-19);
                ink(button,price,17,-19,24,178,'#fff0c7','roboto');
            }
        }
        this.confirmPanel(p,'关闭',0,-367,()=>p.parent!.destroy());
    }

    private openSmeltModal():void {
        const m=SaveManager.inst,s=m.data;
        const options=LOOT_ITEMS.filter(l=>l.isBigRed&&l.id!=='red_genesis_core'&&s.warehouse[l.id]>0).sort((a,b)=>a.value-b.value);
        const picks:string[]=[];
        for(const l of options)for(let i=1;i<s.warehouse[l.id]&&picks.length<SMELT_BIG_RED_COUNT;i++)picks.push(l.id);
        for(const l of options)if(picks.length<SMELT_BIG_RED_COUNT)picks.push(l.id);
        const p=this.panel('SmeltModal','三合一熔炼',1020);
        ink(p,'3 件大红  +  '+SMELT_BIG_RED_GOLD.toLocaleString()+' 金币',0,352,25,532,'#ffdd97','sans');
        const tray=createUINode('Selected',p,588,134,0,252);
        this.piece(p,'red_genesis_core',78,-185,128);
        ink(p,'创世原初魔核 ×1',35,148,25,364);
        ink(p,'可替代任意一件神铸材料',35,105,22,354,'#dac8df','sans');
        const rows=scrollRows(p,'Stock',592,421,-164,options.length*92);
        const numbers:Label[]=[];
        const ready=this.chip(p,'ConfirmSmelt','确认熔炼',-125,-438,282,()=>{
            if(picks.length!==SMELT_BIG_RED_COUNT)return;
            const result=m.smeltBigRedsToCore(picks);
            if(!result.ok){this._onToast(result.msg);return}
            p.parent!.destroy();
            this._onToast('');
            EpicFusionCinematic.play(this._modalRoot,{
                redCfg:getLootById('red_genesis_core'),materials:picks.slice(),
                modeTitle:'三圣归元 · 熔炼成功',subTitle:'消耗 '+materialNames(picks),
                onDone:()=>{this._onToast(result.msg);this.render()},
            });
        },true,76);
        const show=()=>{
            tray.destroyAllChildren();
            for(let i=0;i<SMELT_BIG_RED_COUNT;i++){
                const item=picks[i];
                const n=action(tray,'Slot_'+i,177,121,(i-1)*190,0,()=>{if(item){picks.splice(i,1);show()}});
                drawBox(n,'#2b1c2d',255,'#89614e',2,15);
                if(item){this.piece(n,item,66,0,18);ink(n,getLootById(item).name,0,-37,20,170)}
                else ink(n,'待选',0,0,23,151,'#c7b3cb','sans');
            }
            numbers.forEach((l,i)=>l.string=String(picks.filter(x=>x===options[i].id).length));
            ready.getComponentInChildren(Label)!.string=picks.length<3?'还差 '+(3-picks.length)+' 件大红':s.gold<SMELT_BIG_RED_GOLD?'金币不足':'确认熔炼';
        };
        if(!options.length)ink(rows,'暂无可熔炼的大红',0,-95,26,501,'#decde2','sans');
        options.forEach((l,i)=>{
            const row=createUINode('Item_'+l.id,rows,570,86,0,-46-92*i);
            this.piece(row,l.id,60,-252,0);
            ink(row,l.name+' ×'+s.warehouse[l.id],-87,0,22,244,'#fbe1d3','sans','left');
            this.chip(row,'Minus_'+l.id,'−',83,0,77,()=>{const j=picks.indexOf(l.id);if(j>=0){picks.splice(j,1);show()}});
            numbers.push(ink(row,'0',163,0,25,66));
            this.chip(row,'Plus_'+l.id,'+',244,0,77,()=>{
                if(picks.length<3&&picks.filter(x=>x===l.id).length<s.warehouse[l.id]){picks.push(l.id);show()}
            });
        });
        show();this.chip(p,'CloseSmelt','关闭',176,-438,183,()=>p.parent!.destroy(),false,76);
    }

    private panel(name:string,title:string,h:number) {
        const bg=createModalBackdrop(this._modalRoot,name);
        const panel=createUINode('Panel',bg,634,h);
        academyPanel(panel);
        const icon=({SafeBoxModal:'safe',BloodlineModal:'blood',Manual:'book',Receipt:'lens',SmeltModal:'fire'} as Record<string,string>)[name];
        if(icon)crest(panel,icon,59,-(title.length*18+46),h/2-63);
        ink(panel,title,0,h/2-63,36,530);
        wash(panel,510,2,0,h/2-108,'line');
        return panel;
    }

    private confirmPanel(p:Node,txt:string,x:number,y:number,fn:()=>void,primary=false,w=240) {
        const btn=action(p,'Action_'+txt,w,83,x,y,fn);
        enamel(btn,w,78,primary);
        ink(btn,txt,0,0,27,w-25);
    }

    private openManual() {
        const p=this.panel('Manual','秘境录',1010),bg=p.parent!;
        const s=SaveManager.inst.data,ch=getChapterById(s.selectedChapterId);
        const lines=[
            ['探索秘境','靠近敌人自动攻击。连按跳跃可二段跳，翻滚能躲开攻击。'],
            ['寻找宝物','靠近圣匣自动开匣。大红可当场融合或带回学院神铸，放入魔匣后阵亡也能保留。'],
            ['从星门撤离','点小地图传送到已激活的石碑。站在星门光圈内完成撤离，携带大红会引来伏击。'],
            ['完成试炼','成功撤离才计入，三项可分局。单局带出 '+formatGold(ch.conquestGoldGoal)+' 金，击败'+ch.bossName+'后撤离，携'+getChapterExclusiveBigReds(ch.id).map(l=>l.name).join('、')+'撤离。'],
            ['键盘操作','A / D 移动　W 跳跃　S 下穿　空格翻滚\nE 交互　B 背包　M 地图　Esc 暂停'],
        ];
        lines.forEach(([title,body],i)=>{
            if(i)wash(p,525,2,0,381-i*133,'line');
            ink(p,title,0,353-i*133,27,538,'#ffd591','serif','left');
            setFace(createLabel(body,p,24,'#f2e8f3',538,93,0,292-i*133,'left'));
        });
        this.confirmPanel(p,'知道了',-134,-327,()=>bg.destroy(),true);
        this.confirmPanel(p,'开启引导',134,-327,()=>{
            s.onboardingDismissed=false;s.reviewGuide=s.onboardingStep>=4;
            SaveManager.inst.save();bg.destroy();this.render();this._onToast('已开启首章引导，已领的奖励不会重复发放');
        });
        ink(p,'存档管理',-178,-434,22,180,'#d6cde0','sans','left');
        const reset=action(p,'Reset',180,68,189,-434,()=>{
            bg.destroy();
            const q=this.panel('ConfirmReset','重置全部存档？',465);
            createLabel('所有章节进度、已解锁内容、装备和资源都将恢复初始状态。此操作无法撤销。',q,26,'#ffc6bc',508,145,0,13);
            this.confirmPanel(q,'取消',-134,-136,()=>{q.parent!.destroy();this.openManual()},true);
            this.confirmPanel(q,'确认重置',134,-136,()=>{
                q.parent!.destroy();SaveManager.inst.resetSave();this._nightmareMode=false;
                this._selectedWeaponId=SaveManager.inst.data.mainWeaponId;this.go('lobby');this._onToast('已恢复初始存档');
            });
        });
        ink(reset,'重置存档',0,0,22,152,'#ffc2be','sans');
    }

    private openCoopInviteModal(chapterId:number) {
        const p=this.panel('CoopModal','银月猎手',692);
        crest(p,'duo',68,-134,283);
        createLabel('这名电脑队友会自动跟随你，射击敌人，协助修复附近受损的结界。',p,25,'#ede5ec',532,108,0,157,'left');
        ink(p,'每局救援 1 次',0,74,27,520,'#a5f3da','sans','left');
        createLabel('首次受到致命伤时，猎手会将你的生命恢复至 50%。',p,25,'#ede5ec',532,90,0,10,'left');
        ink(p,'大红基础掉率 ×1.15     星门初始读条速度 +30%',0,-88,24,541,'#ffda92','sans');
        ink(p,'同行时，敌人的生命和伤害也会提高。',0,-151,23,540,'#dbcbe0','sans');
        this.confirmPanel(p,'与猎手同行',-121,-252,()=>{p.parent!.destroy();this.tryEnterChapter(chapterId,true)},true,283);
        this.confirmPanel(p,'关闭',160,-252,()=>p.parent!.destroy(),false,204);
    }

    private openCodexModal() {
        const m=SaveManager.inst,s=m.data,lit=s.codexUnlocked,b=m.getCodexBonuses();
        const p=this.panel('CodexModal','荣誉展馆',1110);
        const reds=LOOT_ITEMS.filter(l=>l.isBigRed);
        const banner=createUINode('Podium',p,602,166,0,347);
        banner.addComponent(Mask);
        crest(banner,'hall',602,0,-39,401);
        const rows=scrollRows(p,'Exhibits',605,666,-79,1470);
        ink(rows,'大红收藏',-211,-36,30,144);
        ink(rows,lit.length+' / '+reds.length,221,-36,28,126,'#ffe1a9','sans');
        const meter=createUINode('Collection',rows,278,22,7,-36);
        const segments=drawBox(meter,'#120d1f',245,undefined,0,8);
        const step=268/reds.length;
        reds.forEach((_,i)=>{
            segments.fillColor=hexColor(i<lit.length?'#ffba60':'#594663');
            segments.roundRect(-132+i*step,-6,step-4,12,2);segments.fill();
        });
        if(!lit.length){
            ink(rows,'每点亮一种大红，基础生命 +32，攻击 +3%',0,-97,24,565,'#ffe3b6','sans');
            ink(rows,'首章可带出生命古树之心，也可鉴定首章圣物匣',0,-140,22,565,'#ded1e4','sans');
        }else{
            ink(rows,'基础生命 +'+lit.length*32+'    基础攻击 +'+lit.length*3+'%',0,-91,23,562,'#ffe19b','sans');
            const bonuses:[string,number][]=[['生命',b.hpPct],['攻击',b.atkPct],['红率',b.redRatePct],['撤离',b.extractSpdPct]];
            const active=bonuses.filter(([,rate])=>rate>0).map(([name,rate])=>name+' +'+Math.round(rate*100)+'%');
            ink(rows,'里程碑   '+active.join('   '),0,-133,21,565,'#a9ead9','sans');
        }
        ink(rows,'荣誉称号  ·  加成自动生效，可叠加',0,-202,24,570);
        CODEX_MILESTONES.forEach((v,i)=>{
            const active=m.getActiveTitle()?.id===v.id,ready=lit.length>=v.count;
            const row=createUINode('Rank_'+v.id,rows,578,92,0,-281-i*99);
            drawBox(row,active?'#493041':'#271d34',255,active?'#edb869':'#5e4553',1.5,13);
            crest(row,'honor_'+i,76,-236,0);
            ink(row,v.title,-35,18,24,293,ready?'#ffdc9d':'#dccde3','sans','left');
            ink(row,v.bonusDesc,-35,-20,19,293,'#d7c2dc','sans','left');
            this.chip(row,'EquipTitle_'+v.id,active?'佩戴中':ready?'佩戴':'差 '+(v.count-lit.length)+' 种',193,0,157,()=>{
                if(!ready){this._onToast('点亮 '+v.count+' 种大红解锁「'+v.title+'」');return}
                const result=m.equipCodexTitle(v.id);
                p.parent!.destroy();this.finishAction(result);this.openCodexModal();
            },ready&&!active);
        });
        ink(rows,'秘境藏品',0,-865,28,520);
        reds.forEach((item,i)=>{
            const row=createUINode('Relic_'+item.id,rows,280,73,i%2?148:-148,-930-81*Math.floor(i/2));
            const unlocked=lit.includes(item.id);
            drawBox(row,'#261a2c',255,unlocked?'#c88c65':'#594258',1,11);
            SpriteLoader.createSpriteNode(item.id,row,54,54,-104,0,unlocked?Color.WHITE:new Color(124,111,134,205));
            ink(row,item.name,28,14,20,188,unlocked?'#ffddaf':'#c9bcd4','sans');
            ink(row,unlocked?'已点亮 · '+formatGold(item.value):'第 '+item.chapterId+' 章',28,-16,18,188,'#baaec9','sans');
        });
        this.confirmPanel(p,'关闭展馆',0,-477,()=>p.parent!.destroy());
    }

    private openBloodlineModal() {
        const m=SaveManager.inst,s=m.data,p=this.panel('BloodlineModal','猎人血脉',1080);
        const list=scrollRows(p,'Bloodlines',606,818,16,BLOODLINES.length*258);
        BLOODLINES.forEach((bl,i)=>{
            const active=s.selectedBloodlineId===bl.id,owned=s.unlockedBloodlines.includes(bl.id);
            const row=createUINode('Blood_'+bl.id,list,585,243,0,-126-258*i);
            drawBox(row,active?'#422839':'#20182e',247,active?'#f3bb70':'#755874',active?3:1.6,18);
            ink(row,bl.name,-117,79,29,297,bl.colorHex,'serif','left');
            setFace(createLabel(bl.desc,row,24,'#f3e9f4',535,68,0,9,'left'));
            wash(row,532,2,0,-32,'line');
            setFace(createLabel(bl.skillTag.replace(/^.*?局内技[：:]/,'').trim(),row,24,'#ffd794',535,72,0,-74,'left'));
            const pick=action(row,'Choose_'+bl.id,225,78,151,77,()=>{
                if(!s.unlockedBloodlines.includes(bl.id)){
                    if(s.gold<bl.unlockCostGold){this._onToast('金币不足');return}
                    s.gold-=bl.unlockCostGold;s.unlockedBloodlines.push(bl.id);
                }
                s.selectedBloodlineId=bl.id;m.save();p.parent!.destroy();this.render();this._onToast('已切换血脉 · '+bl.name);
            });
            if(active)drawBox(pick,'#214139',255,'#88d2ab',2,34);
            else enamel(pick,225,68,owned);
            ink(pick,active?'使用中':owned?'切换':'解锁 · '+formatGold(bl.unlockCostGold)+' 金',0,0,24,204,active?'#b2ffda':'#ffebc5','sans');
        });
        this.confirmPanel(p,'关闭',0,-466,()=>p.parent!.destroy());
    }
}
