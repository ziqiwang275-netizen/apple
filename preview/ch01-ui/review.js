// 首章独立审阅入口 ?ui=ch01。只接管展示，战斗、存档、购买与解锁仍走原入口。
const chapterReview = (() => {
  if (new URLSearchParams(location.search).get('ui') !== 'ch01') return null;
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = 'ch01-ui/review.css';
  document.head.append(css);
  const $ = id => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const art = ['cup','blood','safe','lens','anvil','book','compass','fire','crate','flask','coin','diamond','duo','swords','ruby','boss'];
  function icon(name) {
    const n = art.indexOf(name);
    return `<i class="crest ${name}" aria-hidden="true" style="--cell:${n%4*100/3}% ${Math.floor(n/4)*100/3}%"></i>`;
  }
  const amount = new Intl.NumberFormat('zh-CN');
  const full = n => amount.format(n);
  const compact = n => n >= 10000 && n%1000 === 0 ? n/10000 + '万' : full(n);
  const seconds = t => (Math.ceil(Math.max(0,t)*10)/10).toFixed(1)+' 秒';
  function trials(ch, progress, result=false) {
    const best = progress.bestRunVal || 0;
    const red = getChapterExclusiveBigReds(ch.id).map(r=>r.name).join('、');
    const goals = [
      [best>=ch.conquestGoldGoal, 'coin', result ? '单局最高' : '单局带出', best>=ch.conquestGoldGoal?full(best):`${full(best)} / ${full(ch.conquestGoldGoal)}`],
      [progress.bossKilled, 'boss', '击败领主', ch.bossName],
      [progress.redExtracted, 'ruby', '带出大红', red]
    ];
    return `<div class="goals">${goals.map(([ok,key,name,value])=>`<div class="${ok?'achieved':''}">${icon(key)}<span>${name}</span><b>${value}</b></div>`).join('')}</div>`;
  }
  const go = tab => `currentTab='${tab}';renderAcademy()`;
  function nextStep(){
    const step = SAVE.onboardingStep || 0;
    if (SAVE.onboardingDismissed || step >= 6) return '';
    if (step === 5) return `<div class="next-step">新手试炼完成<button class="focus-gold" onclick="claimOnboardingFinal()">领取 ${icon('diamond')}50</button></div>`;
    if (step === 4) return `<div class="next-step">强化武器或鉴定圣物匣<button class="focus-gold" onclick="${go('forge')}">去强化 ›</button></div>`;
    return `<div class="next-step"><span>新手</span>开黄金圣匣，带大红从星门撤离<button onclick="dismissOnboarding()">跳过</button></div>`;
  }
  const effects = {
    sword_dragon: ['重劈释放大范围龙息，穿透结界','每攻击 5 次，幼龙横扫整层'],
    staff_arcane: ['齐射追踪流星，穿过结界打击敌群','飞弹命中后聚拢敌人，引发范围爆炸'],
    bow_elf: ['穿透箭横贯整层，可远距离狙击领主','穿透箭命中时绽放灵花，恢复生命'],
    whip_crimson: ['向两侧挥出血刃，击退敌人并吸血','吸血翻倍，击杀敌人引发范围血爆'],
    tome_necro: ['亡灵上限 +1，游魂持续追击敌人','亡灵化为范围斩击的死骑，上限再 +1'],
    shield_holy: ['圣盾高速环绕，对近身敌人造成伤害','抵挡一次致命伤，保住生命并清屏'],
    dagger_shadow: ['连续投掷飞刀，背刺暴击率 +25%','飞刃必定暴击，移速 +15%'],
    flask_thunder: ['雷瓶炸开形成雷池，持续感电并减速','雷池击杀敌人时额外获得金币']
  };
  // 展台、武器栏和战斗三选一共用图稿及朝向，龙焰剑沿用角色图集。
  function forgeArt(w) {
    if (w.id==='sword_dragon')
      return `<span class="armory-art ${w.id}" aria-hidden="true" style="--aura:${w.colorHex}">${choiceArt({weaponId:w.id})}</span>`;
    return `<i class="rack-art ${w.id}" aria-hidden="true"></i>`;
  }
  function synergyNotice(s){
    const effect={
      syn_magma_storm:'剑击引爆雷池，额外造成 55% 伤害',
      syn_venom_rain:'箭矢命中后射出 2 把追踪影刃',
      syn_blood_legion:'鞭吸血 +50%，游魂提速、增伤 35%',
      syn_holy_orbit:'盾击发射追踪星弹'
    };
    return s.name+' · '+(effect[s.id]||s.desc);
  }
  // 一次选取只播放一次升华。全拿时突出最高阶进化，所有变化的武器槽同步点亮。
  function growth(opts){
    const evo=opts.find(o=>o.kind==='fusion'||o.kind==='mythic_red')||opts.find(o=>o.kind==='super_evolve');
    const opt=evo||opts[0],rw=B.weapons.find(w=>w.id===opt.weaponId);
    const rank=evo&&rw ? (rw.isOverload?'超载':rw.isMythic?'神话':'超武') : '';
    const col=rank==='超武'?'#ffbe50':rank?'#ff6985':opt.border||'#ffda80';
    combatArt.gain(B.heroFx,col,!!rank);
    if(!reduced.matches){
      const slots=$('hud-weapons').children;
      B.weapons.forEach((w,i)=>{
        if(!opts.some(o=>o.weaponId===w.id))return;
        slots[i]?.animate([{filter:'brightness(1)'},{filter:'brightness(1.65) drop-shadow(0 0 5px '+col+')',offset:.25},
          {filter:'brightness(1)'}],{duration:rank?830:520,easing:'ease-out'});
      });
    }
    // 有羁绊或被动说明时复用原通知。融合结尾留给击败、升级等实际战果。
    if(opt.kind==='fusion'||B.paused)return;
    const toast=$('toast');
    if(rank){
      const name=rw.isMythic?rw.cfg.mythicName:rw.cfg.superName;
      showToast((opts.length>1?'全取 · ':'')+rank+'觉醒　'+name);
    }else if(opts.length>1)showToast('已获得全部 '+opts.length+' 项强化');
    else if(opt.kind==='weapon_branch'&&rw)showToast(opt.br.name+'　'+rw.cfg.short+' Lv.'+rw.level);
    else if(opt.kind==='new_weapon'&&rw){
      if(toast.classList.contains('show')&&toast.classList.contains('synergy-notice'))return;
      showToast('新魔器　'+rw.cfg.name);
    }else if(opt.kind==='bloodline_card')showToast('血脉进阶　'+opt.bc.name);
    else if(opt.kind!=='greed_perk')return;
    toast.dataset.growth=rank||'强化';
    toast.classList.add('gallery-notice');
  }

  // 局内献祭沿用原计时与跳过回调。圣物收束后，熔炉同款武器在刻环内显形。
  function fusion(overlay,c,red,w,rank){
    const over=rank==='超载',hue=over?'#ff793b':'#f54677';
    const scene=document.createElement('section');
    scene.className='battle-rite';
    scene.style.setProperty('--flare',hue);
    scene.innerHTML=`<div class="rite-art">
      <div class="rite-core">${bagIcon(red,0)}</div>
      <div class="choice-weapon">${forgeArt(w)}</div>
    </div>
    <div class="rite-caption"><b>圣物共鸣</b><h2>${red.name}</h2></div>
    <div class="rite-caption"><b>${over?'禁忌超载':'神话觉醒'}</b><h2>${w.mythicName}</h2><p>${effects[w.id]?.[1]||w.mythicSkillDesc}</p></div>
    <small>轻触跳过</small>`;
    overlay.append(scene);
    const [core,weapon]=scene.firstElementChild.children;
    const [offer,awaken]=scene.querySelectorAll('.rite-caption'),skip=scene.lastElementChild;
    const W=c.canvas.width,H=c.canvas.height,dpr=Math.min(2,window.devicePixelRatio||1);
    c.canvas.width=Math.round(W*dpr);c.canvas.height=Math.round(H*dpr);
    c.scale(dpr,dpr);
    const tau=Math.PI*2,r=Math.min(W*.353,H*.194);
    const unit=t=>Math.max(0,Math.min(1,t));
    function draw(t,elapsed=0){
      const still=reduced.matches;
      const pull=unit(t/.34),reveal=unit((t-.315)/.25),burst=Math.sin(reveal*Math.PI);
      const k=still?1:1-(1-reveal)**3;
      const rise=still ? 1 : 1-.24*pull+.24*k+.07*burst;
      core.style.opacity=offer.style.opacity=1-unit((t-.24)/.095);
      weapon.style.opacity=unit((t-.32)/.1);
      awaken.style.opacity=unit((t-.37)/.095);
      core.style.transform='scale('+(still?1:1+.08*pull-.62*pull**5)+')';
      weapon.style.transform='scale('+(still?1:.62+.38*k+.055*burst)+')';
      skip.style.visibility=elapsed>500?'visible':'hidden';
      c.clearRect(0,0,W,H);
      c.save();c.translate(W/2,H*.408);
      const bg=c.createRadialGradient(0,0,0,0,0,r*1.42);
      bg.addColorStop(0,still?'#ff895946':'rgba(255,216,138,'+(.24+.53*burst)+')');
      bg.addColorStop(.47,hue+'51');bg.addColorStop(1,hue+'00');
      c.fillStyle=bg;c.fillRect(-2*r,-2*r,4*r,4*r);
      c.scale(rise,rise);
      const gold=c.createLinearGradient(0,-r,0,r);
      ['#fff3b3','#da945b','#874938','#ffc87c','#fff4ba'].forEach((col,i)=>gold.addColorStop(i/4,col));
      function ring(radius,color,width,start=0,end=tau){
        c.beginPath();c.arc(0,0,r*radius,start,end);
        c.strokeStyle=color;c.lineWidth=width;c.stroke();
      }
      ring(1.027,'#ffce8754',.9);ring(.988,gold,1.4);ring(.8,'#ffb97c5e',.8);
      c.save();if(!still)c.rotate(.22*pull-.44*k-.09*t);
      for(let i=0;i<12;i++){
        ring(.89,gold,1.1,.045,tau/12-.045);
        c.beginPath();c.moveTo(.85*r,0);c.lineTo(.89*r,-2.3);c.lineTo(.93*r,0);c.lineTo(.89*r,2.3);
        c.fillStyle='#ffe4ab';c.fill();c.rotate(tau/12);
      }
      c.restore();
      for(let i=0;i<4;i++){
        c.save();c.translate(0,-r);c.scale(r/125,r/125);
        c.beginPath();c.moveTo(0,-17);c.lineTo(6,-2);c.lineTo(19,0);c.lineTo(6,3);c.lineTo(0,13);c.lineTo(-6,3);c.lineTo(-19,0);c.lineTo(-6,-2);c.closePath();
        c.fillStyle='#7b3431';c.fill();c.strokeStyle='#ffe5a2';c.lineWidth=1.6;c.stroke();
        c.fillStyle='#fff0b9';c.rotate(Math.PI/4);c.fillRect(-2.5,-2.5,5,5);
        c.restore();c.rotate(tau/4);
      }
      if(!still)for(let i=0;i<14;i++){
        const p=(i*.618+t*.63)%1;
        c.globalAlpha=Math.sin(p*Math.PI)*.92;c.fillStyle='#ffe2a0';
        c.beginPath();c.arc(Math.sin(i*4)*r*1.25,r*(1.42-p*2.7),.7+i%3*.43,0,tau);c.fill();
      }
      c.restore();
    }
    draw(0);
    return {draw,close:()=>scene.remove()};
  }


  function weaponSlot(w,cls,tag){
    const [rank,level]=tag.split('·');
    return `<div class="w-hud-slot ${cls}" role="img" aria-label="${w.short} ${tag}">
      <span class="choice-weapon">${forgeArt(w)}</span>${level?'<b>'+rank+'</b>':''}<span>${level||rank}</span>
    </div>`;
  }
  function smeltButton(count){
    const missing=SMELT_BIG_RED_COUNT-count;
    return `<button onclick="openSmeltModal()">${icon('anvil')}熔炼 <b>${missing>0?`差 ${missing} 件`:`${full(count)} 件可选`}</b></button>`;
  }
  function forge({w,unl,lv,gf,redCfg,ownRed,isMain,inSub,nextGf,smeltAvail}){
    const [superText,mythicText] = effects[w.id];
    const slots = WEAPONS.map(item=>{
      const owned=SAVE.unlockedWeapons.includes(item.id),tier=SAVE.weaponGodForge[item.id]||0;
      const active=item.id===SAVE.mainWeaponId;
      const state=!owned?'未解锁':active?'主武器':'';
      return `<button class="rack-slot" aria-pressed="${item.id===w.id}" aria-label="${item.name} ${state}" onclick="forgeWeaponId='${item.id}';renderAcademy()">
        ${forgeArt(item)}<span>${item.short}</span>
        ${!owned?glyph('🔒'):active?'<em>主</em>':''}${tier?icon('ruby'):''}
      </button>`;
    }).join('');
    const power = Math.round(getWeaponPowerMult(w.id)*100);
    const status = !unl ? `<span>${glyph('🔒')} 未解锁</span>` : isMain ?
      `<span class="equipped">${glyph('✅')} 主武器</span>` :
      `<button onclick="setMainWeapon('${w.id}')">设为主武</button>`;
    const alternate = !unl ? '' : gf ?
      `<button onclick="doStripForge('${w.id}')">剥离 ${icon('diamond')}50</button>` :
      `<button onclick="toggleSubWeapon('${w.id}')">${inSub?'移出副武':'加入副武'}</button>`;
    const pay = cost=>`<small class="${SAVE.gold<cost?'shortfall':''}" aria-label="${full(cost)} 金币">${icon('coin')}${full(cost)}</small>`;
    const primary = !unl ? `<button class="temper" onclick="unlockWeapon('${w.id}')">解锁武器${pay(w.unlockCostGold)}</button>` :
      lv>=20 ? '<button disabled>强化已满级</button>' :
      `<button class="temper" onclick="upgradeWeaponLv('${w.id}')">${(lv+1)%5?'强化':'突破'}至 Lv.${lv+1}${pay(getWeaponUpgradeCost(lv))}</button>`;
    const ascend = !unl ? '' : !nextGf ? '<button disabled>神铸已满阶</button>' :
      `<button class="ascend" onclick="doGodForge('${w.id}')">神铸至 ${nextGf.tier} 阶${pay(nextGf.goldCost)}</button>`;
    const substitute = getForgeSubstitutes(gf);
    const available = substitute.uniTotal+substitute.uniD;
    const need = nextGf?.bigRedCost||0;
    const label = `${redCfg.name} <strong class="${ownRed+available<need?'shortfall':''}">${ownRed}/${need}</strong>`;
    const use = Math.min(available,Math.max(0,need-ownRed));
    const materials = need ? `<div class="ingredients">
      ${spriteIconHTML(redCfg.id,'',38)}
      <div><b>${label}</b><small>${use?`通用材料补 ${use} 件`:`通用材料 ×${available}`}</small></div>
      <div><small>${gf?`神铸 ${gf} → ${nextGf.tier} 阶`:'神铸 1 阶'}</small><b>攻击 +${nextGf.atkBonusPct}%</b></div>
    </div>` : `<div class="ingredients max">${icon('anvil')}神铸 ${gf} 阶　攻击 +${GODFORGE_TABLE[gf-1].atkBonusPct}%</div>`;
    return `<section class="smith-scene">
      <header><h2>圣物熔炉</h2>${smeltButton(smeltAvail)}</header>
      <div class="steel" style="--aura:${w.colorHex}">${forgeArt(w)}</div>
      <div class="cinders" aria-hidden="true">${lobbyEmbers.slice(0,14).map(p=>`<i style="left:${30+p.x*40}%;animation-delay:-${p.ph}s;--drift:${Math.sin(p.ph)*14}px"></i>`).join('')}</div>
      <h1>${gf?w.mythicName:w.name} <small>Lv.${lv}</small></h1>
    </section>
    <div class="mounts"><span>战力 <b>${power}%</b></span>${status}${alternate}</div>
    <section class="rack" aria-label="选择武器">${slots}</section>
    <section class="lore">
      <div>${icon('swords')}<div><h3>超武 <b>${w.superName}</b></h3><p>${superText}</p></div></div>
      <div>${icon('ruby')}<div><h3>神话技 <b>${w.mythicSkillName}</b></h3><p>${mythicText}</p></div></div>
    </section>
    ${materials}
    <div class="smith-actions">${primary}${ascend}</div>`;
  }
  function smelting(eligibles,picked,ready){
    // 不把上一次强化或装备的提示带进选材和结果演出。
    if(currentModalType!=='forge-smelt'){
      clearTimeout(toastTimer);
      $('toast').classList.remove('show');
    }
    const left=SMELT_BIG_RED_COUNT-smeltSelection.length;
    const slots=Array.from({length:SMELT_BIG_RED_COUNT},(_,i)=>{
      const id=smeltSelection[i];
      return id ? `<button onclick="removeSmeltSlot(${i})" aria-label="移除${byLoot(id).name}">${spriteIconHTML(id,'',34)}${byLoot(id).name}</button>` : '<span>待放入</span>';
    }).join('');
    const choices=eligibles.map(item=>{
      const n=picked[item.id]||0, total=SAVE.warehouse[item.id];
      return `<div>${spriteIconHTML(item.id,'',30)}<span>${item.name} ×${total}</span>
        <button aria-label="减少${item.name}" onclick="adjSmeltItem('${item.id}',-1)" ${n?'':'disabled'}>−</button>
        <b>${n}</b><button aria-label="增加${item.name}" onclick="adjSmeltItem('${item.id}',1)" ${left&&n<total?'':'disabled'}>+</button></div>`;
    }).join('');
    openModal(`<section class="crucible">
      <h2>三合一熔炼</h2>
      <p>${SMELT_BIG_RED_COUNT} 件大红 + ${icon('coin')}${full(SMELT_BIG_RED_GOLD)} 金币</p>
      <div class="crucible-slots">${slots}</div>
      <div class="yield">${spriteIconHTML('red_genesis_core','',46)}<div><b>创世原初魔核 ×1</b><p>可替代任意一件神铸材料</p></div></div>
      ${choices?`<p>优先选入重复的大红，点选可移除</p><div class="stock">${choices}</div>`:'<p>暂无可熔炼的大红</p>'}
      <div class="smith-actions"><button class="temper" onclick="doSmeltBigReds()" ${ready?'':'disabled'}>${left?`还差 ${left} 件大红`:ready?'确认熔炼':'金币不足'}</button>
      <button onclick="closeModal()">关闭</button></div>
    </section>`,false,'forge-smelt');
  }

  function warehouse({unid,reds,appRatePct,smeltAvail,chChests}){
    const count=chChests.find(({ch})=>ch.id===1)?.cnt||0;
    const actions=(id,n)=>`<div class="smith-actions">
      <button class="temper" onclick="doAppraise(${id})">鉴定 1 个</button>
      ${n>1?`<button onclick="doAppraiseAll(${id})">全部鉴定</button>`:''}
    </div>`;
    const otherChests=chChests.filter(({ch})=>ch.id!==1).map(({ch,cnt})=>`
      <section class="other-chests">
        <h3>第 ${ch.id} 章 · ${ch.name}<small>×${full(cnt)}</small></h3>
        <p>专属大红 · ${getChapterExclusiveBigReds(ch.id).map(r=>r.name).join('、')}</p>
        ${actions(ch.id,cnt)}
      </section>`).join('');
    const prizes=[...appraisalLoot(1),...getChapterExclusiveBigReds(1)].map(item=>`
      <div class="${item.isBigRed?'scarlet':item.rarity}">
        ${relicArt(packSprites[item.id])}
        <b>${item.name}</b>
        <span>${item.isBigRed?'直接入库':icon('coin')+'+'+full(appraisalValue(item))}</span>
      </div>`).join('');
    const collected=reds.reduce((n,r)=>n+SAVE.warehouse[r.id],0);
    const collection=reds.map(r=>`<div class="keepsake">
      ${bagIcon(r,42)}
      <div><b>${r.name} <em>×${full(SAVE.warehouse[r.id])}</em></b>
      <span>单价 ${icon('coin')}${full(r.value)}</span></div>
      <button onclick="${r.fuseWeaponId==='ALL'?'':`forgeWeaponId='${r.fuseWeaponId}';`}${go('forge')}">去神铸</button>
      <button onclick="sellRed('${r.id}')">出售 1 件</button>
    </div>`).join('');
    return `<section class="smith-scene">
      <header><h2>圣物鉴定 <small>Lv.${SAVE.appraisalLevel}</small></h2>
      ${smeltButton(smeltAvail)}</header>
      <div class="cinders" aria-hidden="true">${lobbyEmbers.slice(0,9).map(p=>`<i style="left:${24+p.x*52}%;animation-delay:-${p.ph}s;--drift:${Math.sin(p.ph)*14}px"></i>`).join('')}</div>
      <h1>${unid?`${otherChests?'待鉴定圣物匣':'首章圣物匣'} <small>${otherChests?'共':'待鉴定'} ${full(unid)} 个</small>`:'暂无待鉴定圣物匣'}</h1>
    </section>
    ${otherChests&&count?`<h3>第 1 章 · ${byChapter(1).name}<small>×${full(count)}</small></h3>`:''}
    ${count?actions(1,count):!otherChests?'<p class="chest-tip">拾取圣物匣，成功撤离后即可鉴定</p>':''}
    <section class="prospects">
      <h3>${icon('lens')} 首章奖励<small>大红概率 <strong>${Number(appRatePct)}%</strong></small></h3>
      <div class="prizes">${prizes}</div>
    </section>
    ${otherChests}
    <section class="collection">
      <h3>${icon('ruby')} 大红收藏<small>${full(collected)} 件</small></h3>
      ${collection||`<div class="bare-shelf">${icon('crate')}<p>带回的大红可神铸、熔炼或出售</p></div>`}
    </section>`;
  }
  function appraisalReceipt({total,redNames,goldGain,item,reward}){
    const lines=[];
    if(goldGain)lines.push(`${item||`鉴定 ${full(total)} 个圣物匣`}　+${full(goldGain)} 金币`);
    if(redNames.length){
      const names=[...new Set(redNames)];
      lines.push(`${names.length===1?names[0]:'大红'} ×${full(redNames.length)} 已入库`);
    }
    if(reward)lines.push(plain(reward).replace('学院成长奖励：','新手奖励　').replace(/！$/,''));
    return lines.join('\n');
  }
  const formulaEffects={
    item_heal:'回复 40% 最大生命值',
    item_smoke:'隐身加速 5 秒，躲避魔眼',
    item_ward:'魔尘 +120，补满附近结界',
    item_escape:'吟唱 2.5 秒，原地撤离'
  };
  function alchemy({bsz,ssz,nextBag,nextSafe,alchCost,appCost}){
    const slots=SAVE.equippedConsumables;
    const recipes=CONSUMABLES.map(c=>{
      const place=slots.indexOf(c.id);
      const locked=SAVE.alchemyLevel<c.alchemyReqLv;
      const ready=!locked && SAVE.gold>=c.costGold;
      const autoEquip=c.id==='item_escape' && place<0 && !locked;
      const carry=place<0?(SAVE.consumables[c.id]?'携带':'预设'):`${place+1} 号位`;
      const hint=place<0?`${carry}${c.name}，换下${byCons(slots[0]).name}`:`${c.name}已在第 ${place+1} 格`;
      return `<article class="recipe">
        <i class="supply ${c.id}" aria-hidden="true"></i>
        <div class="formula">
          <div><b>${c.name}</b><span>×${full(SAVE.consumables[c.id]||0)}</span>
            <button class="carry" onclick="toggleEquipCons('${c.id}')" aria-pressed="${place>=0}" aria-label="${hint}" title="${hint}">${carry}</button>
          </div>
          <p>${formulaEffects[c.id]}</p>
          ${autoEquip?'<small>合成后自动替换 3 号位</small>':''}
        </div>
        <button class="brew ${locked?'sealed':ready?'ready':''}" onclick="buyCons('${c.id}')"
          aria-label="${locked?`需工坊 Lv.${c.alchemyReqLv}，`:''}合成${c.name}，${full(c.costGold)} 金币${autoEquip?'，自动替换 3 号位':''}">
          <b>${locked?`${glyph('🔒')} 工坊 Lv.${c.alchemyReqLv}`:autoEquip?'合成<em>→3号</em>':'合成'}</b>
          <span>${icon('coin')}${full(c.costGold)}</span>
        </button>
      </article>`;
    }).join('');
    const facility=(key,name,lv,detail,action,cost)=>{
      const safe=key==='safe',max=safe?!nextSafe:!cost;
      const label=safe?(max?'查看容量':'扩容详情'):max?'已满级':'升级';
      return `<article class="facility">
        <h4>${icon(key)}${name} <small>Lv.${lv}</small></h4>
        <p>${detail}</p>
        <button class="${cost&&cost>SAVE.gold?'unfunded':''}" onclick="${action}" ${max&&!safe?'disabled':''} aria-label="${name}，${label}${cost?`需 ${full(cost)} 金币`:''}">
          ${label}${cost?icon('coin')+full(cost):''}
        </button>
      </article>`;
    };
    const size=t=>t.cols*t.rows;
    const alch=SAVE.alchemyLevel,app=SAVE.appraisalLevel;
    const scrollLv=byCons('item_escape').alchemyReqLv;
    return `<section class="smith-scene">
      <header><h2>炼金工坊 <small>Lv.${alch}</small></h2><span>快捷栏 <b>${slots.length}/3</b></span></header>
      <div class="cinders" aria-hidden="true">${lobbyEmbers.slice(0,7).map(p=>`<i style="left:${39+p.x*22}%;animation-delay:-${p.ph}s;--drift:${Math.sin(p.ph)*9}px"></i>`).join('')}</div>
    </section>
    <section class="recipes" aria-label="道具合成">${recipes}</section>
    <h3 class="works-title">设施升级</h3>
    <section class="facilities">
      ${facility('flask','炼金工坊',alch,alch<scrollLv?`Lv.${scrollLv} 解锁归途卷轴`:'全部配方已解锁',"upFac('alchemy')",alchCost)}
      ${facility('lens','圣物鉴定',app,`大红 ${4+(app-1)*1.5}% · ${app===1?'原价折金':'估值 +'+(app-1)*8+'%'}`,"upFac('appraisal')",appCost)}
      ${facility('crate','探险背包',bsz.lv,nextBag?`${size(bsz)} 格 → ${size(nextBag)} 格（${nextBag.cols}×${nextBag.rows}）`:`${size(bsz)} 格（${bsz.cols}×${bsz.rows}）`,'upBag()',nextBag?.costGold)}
      ${facility('safe','安全魔匣',ssz.lv,nextSafe?`${size(ssz)} 格 · 第 ${nextSafe.clearChapter} 章免费扩容`:`${size(ssz)} 格 · 阵亡保留`,'openSafeBoxModal()')}
    </section>`;
  }
  function safeExpansion(cur,next){
    const tiers=SAFEBOX_TIERS.map(t=>`<div class="${t===cur?'current':''}">
      <span>Lv.${t.lv}</span><b>${t.cols}×${t.rows} · ${t.cols*t.rows} 格</b>
      <span>${t===cur?'当前容量':t.lv<cur.lv?'已解锁':`首通第 ${t.clearChapter} 章`}</span>
    </div>`).join('');
    openModal(`<section class="crucible expansion">
      <h2>${icon('safe')} 魔匣扩容</h2><p>放入魔匣的物品，阵亡后仍可保留</p>
      <div class="capacities">${tiers}</div>
      ${next?`<p><b>下一档 ${next.cols*next.rows} 格</b> · 首通第 ${next.clearChapter} 章免费<br>也可任选一种资源提前扩容</p>
        <div class="smith-actions">
          <button class="temper" onclick="upgradeSafeBox('gold')">金币扩容<small>${icon('coin')}${full(next.costGold)}</small></button>
          <button onclick="upgradeSafeBox('diamond')">钻石扩容<small>${icon('diamond')}${full(next.costDia)}</small></button>
        </div>`:'<p>魔匣已满级</p>'}
      <button class="dismiss" onclick="closeModal()">关闭</button>
    </section>`,false,'lab-expansion');
  }
  function hall({reds,cnt,mb,curTitle}){
    const lit=r=>SAVE.codexUnlocked.includes(r.id);
    const first=reds.filter(r=>r.chapterId===1);
    const rest=reds.filter(r=>r.chapterId!==1);
    const price=r=>`<span class="exhibit-price">${icon('coin')}${full(r.value)}</span>`;
    const featured=first.map(r=>`<article class="featured-artifact">
      ${relicArt(packSprites[r.id])}
      <div><h4>${r.name}</h4><p>${lit(r)?`第 1 章 · ${byChapter(1).name}`:'首章带出或鉴定获得'}</p></div>
      ${lit(r)?`<div class="catalogued">${glyph('✅')}已点亮${price(r)}</div>`:`<span>${glyph('🔒')} 未点亮</span>`}
    </article>`).join('');
    const labels=[
      ['hpPct','生命'],['atkPct','攻击'],['redRatePct','大红掉率'],['extractSpdPct','撤离速度']
    ];
    const bonuses=data=>labels.filter(([key])=>data[key]).map(([key,label])=>`<span>${label} +${Math.round(data[key]*100)}%</span>`).join('');
    const next=CODEX_MILESTONES.find(m=>cnt<m.count);
    const ranks=CODEX_MILESTONES.map((m,i)=>{
      const active=curTitle?.id===m.id,earned=cnt>=m.count;
      const state=active?'佩戴中':earned?'佩戴':`差 ${m.count-cnt} 种`;
      const action=earned?`equipCodexTitle('${m.id}')`:`showToast('点亮 ${m.count} 种大红解锁「${m.title}」')`;
      return `<article class="distinction ${active?'wearing':earned?'earned':m===next?'pending upcoming':'pending'}">
        <i class="insignia" aria-hidden="true" style="background-position:${i%3*50}% ${Math.floor(i/3)*100}%"></i>
        <div><h4>${m.title}</h4><p>${bonuses(m)}</p></div>
        <button onclick="${action}" aria-label="${m.title}，${state}" aria-pressed="${active}">${active?glyph('✅'):earned?'':glyph('🔒')}${state}</button>
      </article>`;
    }).join('');
    const trophies=rest.map(r=>`<article class="exhibit ${lit(r)?'lit':''}">
      <p>第 ${r.chapterId} 章 · ${byChapter(r.chapterId).name}</p>
      <img src="${SPRITE_MANIFEST[r.id]}" alt="">
      <h4>${r.name}</h4>
      ${lit(r)?price(r):`<span>${glyph('🔒')} 未点亮</span>`}
    </article>`).join('');
    const totals=cnt?`<div class="hall-stats">
        <span>基础生命 <b>+${full(cnt*32)}</b></span>
        <span>攻击 <b>+${cnt*3+Math.round(mb.atkPct*100)}%</b></span>
        ${mb.hpPct?`<span>生命 <b>+${Math.round(mb.hpPct*100)}%</b></span>`:''}
        ${mb.redRatePct?`<span>大红掉率 <b>+${Math.round(mb.redRatePct*100)}%</b></span>`:''}
        ${mb.extractSpdPct?`<span>撤离速度 <b>+${Math.round(mb.extractSpdPct*100)}%</b></span>`:''}
      </div>`:'<p class="hall-rule">每点亮 1 种大红，基础生命 +32，攻击 +3%</p>';
    openModal(`<section class="honor-hall" aria-label="荣誉展馆">
      <header><h2>荣誉展馆</h2><button aria-label="关闭展馆" onclick="closeModal()"><svg viewBox="0 0 24 24" class="etched" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button></header>
      <div class="podium" aria-hidden="true">
        <div class="cinders">${lobbyEmbers.slice(0,12).map(p=>`<i style="left:${18+p.x*64}%;animation-delay:-${p.ph}s;--drift:${Math.sin(p.ph)*12}px"></i>`).join('')}</div>
      </div>
      <div class="hall-body">
        <div class="hall-count"><h3>大红收藏</h3><div class="hall-progress" aria-hidden="true">${reds.map((_,i)=>`<i class="${i<cnt?'lit':''}"></i>`).join('')}</div><strong>${cnt} / ${reds.length}</strong></div>
        ${totals}
        ${featured}
        <h3 class="hall-section">荣誉称号<small>加成自动生效，可叠加</small></h3>
        ${ranks}
        <h3 class="hall-section">其他章节<small>已点亮 ${rest.filter(lit).length} / ${rest.length}</small></h3>
        <div class="exhibits">${trophies}</div>
        <button class="leave-hall" onclick="closeModal()">关闭</button>
      </div>
    </section>`,false,'honor-hall');
  }
  function academy(){
    const ch = byChapter(1), progress = getChapterProgress(1);
    const title = getActiveTitle()?.title || (BLOODLINES.find(b=>b.id===SAVE.selectedBloodlineId)||BLOODLINES[0]).name;
    const w = byWeapon(SAVE.mainWeaponId), tier = SAVE.weaponGodForge[w.id] || 0;
    const redCount = LOOT_ITEMS.reduce((n,l)=>n+(l.isBigRed ? SAVE.warehouse[l.id]||0 : 0),0);
    const items = [
      ['cup','展馆','openCodexModal()'],['blood','血脉','openBloodlineModal()'],['safe','魔匣','openSafeBoxModal()'],
      ['lens','鉴定',go('warehouse'),getUnidTotal()],['anvil','神铸',go('forge'),redCount],['book','秘境录','openGuideModal()']
    ];
    const rail = start=>`<div class="shortcuts">${items.slice(start,start+3).map(([key,label,click,n])=>
      `<button onclick="${click}">${icon(key)}${label}${n?`<b>${n}</b>`:''}</button>`).join('')}</div>`;
    const cleared = SAVE.clearedChapters.includes(1);
    const body = $('academy-body');
    $('academy-top').innerHTML = `
      <button class="profile" onclick="openCodexModal()" title="${title}"><i class="v3-icon"></i><span>${title}</span></button>
      <span aria-label="金币 ${full(SAVE.gold)}">${icon('coin')}${compact(SAVE.gold)}</span>
      <span aria-label="钻石 ${full(SAVE.diamond)}">${icon('diamond')}${compact(SAVE.diamond)}</span>
      <button class="grant" onclick="claimScholarship()" aria-label="领取补给" title="领取补给">+</button>`;
    $('academy-nav').innerHTML = [['lobby','compass','启程'],['forge','fire','熔炉'],['warehouse','crate','仓库'],['alchemy','flask','炼金']]
      .map(([tab,key,label])=>`<button aria-pressed="${currentTab===tab}" onclick="${go(tab)}">${icon(key)}${label}</button>`).join('');
    body.className = 'academy-body '+(currentTab==='lobby'?'is-lobby':'is-subtab');
    if (currentTab!=='lobby') {
      if(currentTab==='forge')body.classList.add('foundry');
      if(currentTab==='warehouse')body.classList.add('vault-room');
      if(currentTab==='alchemy')body.classList.add('laboratory');
      body.innerHTML = ({forge:renderForgeHTML,warehouse:renderWarehouseHTML,alchemy:renderAlchemyHTML})[currentTab]();
      polish(body);
      if (!SAVE.onboardingDismissed && SAVE.onboardingStep===4)
        body.querySelector('[onclick^="upgradeWeaponLv"],[onclick^="doAppraise"]')?.classList.add('focus-gold');
      return;
    }
    body.innerHTML = `<header class="journey">
      <h1>深渊秘境</h1><div class="filigree"></div>
      <div><button aria-label="上一章" onclick="shiftChapter(-1)"></button>第 1 章 · ${ch.name}<button aria-label="下一章" onclick="shiftChapter(1)"></button></div>
      <button class="mode ${nightmareMode?'nightmare':''}" onclick="toggleNightmare()">${nightmareMode?'噩梦 ×1.45':'普通'}${cleared?' · 已通关':''}</button>
    </header>
    <div class="wings">${rail(0)}${rail(3)}</div>
    <footer class="departure">
      <button class="blade" onclick="${go('forge')}">${tier ? w.mythicName+' <small>神铸 '+tier+' 阶</small>' : w.name+' <small>Lv.'+(SAVE.weaponLevels[w.id]||1)+'</small>'}</button>
      ${cleared?'':trials(ch,progress)}
      ${nextStep()}
      <div class="depart-row">
        <button class="solo" onclick="tryStartBattle(1,false)">开始探索</button>
        <button class="team" onclick="openCoopModal(1)">${icon('duo')}电脑队友</button>
      </div>
    </footer>`;
  }

  // 保留原拱廊与台阶。按 terrace.png 的 941 × 1672 坐标裁出窗洞，
  // 月亮、山谷、两层雾、灯火和角色各用独立的移动幅度。
  const archway=new Path2D('M158 1049V1022L149 1018V1002Q146 996 137 985V577L144 559V537L155 530V513L145 506C173 368 305 249 470 249C636 249 761 366 785 510L777 515V533L790 544V558L796 576V985L787 995V1004L782 1010V1021L773 1025V1049Z');
  const valley=new Image();
  valley.src='ch01-ui/valley.png';
  let cloud;
  function mistVeil(){
    const layer=document.createElement('canvas');
    layer.width=384;layer.height=96;
    const brush=layer.getContext('2d');
    // 固定形状的薄雾只绘制一次。成对平铺，飘过窗洞时无跳帧。
    for(let i=0;i<64;i++){
      const x=i*6,y=48+9*Math.sin(i*Math.PI/8)+8*Math.cos(3.7*i);
      const r=18+10*Math.cos(i*2.1);
      for(const dx of [-384,0,384]){
        if(x+dx+r<0||x+dx-r>384)continue;
        const fade=brush.createRadialGradient(x+dx,y,0,x+dx,y,r);
        fade.addColorStop(0,'rgba(218,212,255,.32)');
        fade.addColorStop(1,'rgba(218,212,255,0)');
        brush.fillStyle=fade;brush.fillRect(x+dx-r,y-r,r*2,r*2);
      }
    }
    return layer;
  }
  function vista(c,w,h,t,glow){
    if(!valley.naturalWidth)return;
    if(!cloud)cloud=mistVeil();
    c.save();
    c.scale(w/941,h/1672);
    c.clip(archway);
    const drift=Math.sin(t*.18);
    c.drawImage(valley,56+drift*13,232+2*Math.cos(t*.21),824,840);
    // 月亮运动慢于远山。圆弧保持正比，适配短屏。
    c.save();
    const moonY=453+Math.min(50,Math.max(0,(660-h)*.38));
    c.translate(578+drift*3,moonY+3*Math.sin(t*.13));
    c.scale(1,w*1672/(h*941));
    glow(0,0,90+6*Math.sin(t*.8),'#ffd9d07a');
    c.beginPath();
    c.arc(0,0,35,-1.23,2.23);
    c.bezierCurveTo(15,38,32,-7,11.7,-33);
    c.fillStyle='#fff3d6';c.fill();
    c.restore();
    c.globalCompositeOperation='screen';
    for(const p of lobbyEmbers){
      const twinkle=.5+.5*Math.sin(t*1.18+p.ph);
      c.globalAlpha=.18+twinkle*.55;
      c.fillStyle='#ffeccd';
      c.beginPath();c.arc(150+635*p.x,313+225*p.y,.62+p.sz*.32,0,Math.PI*2);c.fill();
    }
    const veil=(y,depth,speed,alpha)=>{
      const x=(t*speed)%960;
      c.globalAlpha=alpha;
      c.drawImage(cloud,x-960,y,960,depth);
      c.drawImage(cloud,x,y,960,depth);
    };
    veil(486,183,11,.34);
    veil(647+11*Math.sin(t*.25),248,23,.53);
    c.restore();
  }

  // 独立的待机时钟。复用 V2 分件与当前主武，粒子使用已有种子，不消耗战斗随机数。
  let scene;
  function stage(t) {
    const canvas = $('lobby-fx-canvas'), c = canvas.getContext('2d');
    if (!scene) scene = {motion:createHeroMotion(c),heroFx:heroMotion.init(),ch:{id:0},onGround:true,faceDir:1,weapons:[{}]};
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio,2);
    if (!w || !h) return;
    if (canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)) {
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
    if(currentTab!=='lobby')return;
    if(reduced.matches)t=0;
    const y = h*.68, x = w*(SAVE.mainWeaponId==='sword_dragon' ? .427 : .49);
    const glow = (x,y,r,col)=>{
      const light = c.createRadialGradient(x,y,0,x,y,r);
      light.addColorStop(0,col);light.addColorStop(1,'transparent');
      c.fillStyle=light;c.fillRect(x-r,y-r,2*r,2*r);
    };
    vista(c,w,h,t,glow);
    c.globalCompositeOperation='lighter';
    const flame=.62+.16*Math.sin(t*3.6)+.12*Math.cos(t*7.4);
    c.globalAlpha=flame;
    glow(w*.12,h*.225,Math.min(w*.156,h*.09),'#ff941952');
    glow(w*.12,h*.225,w*.045,'#ffbe536e');
    // 光随刻纹在石台流动，不移动人物的落脚点。
    c.save();
    c.globalAlpha=.4+.16*Math.sin(t*1.6);
    c.beginPath();c.ellipse(w*.502,h*.681,w*.325,h*.027,0,t*.5,t*.5+1.18);
    c.strokeStyle='#ffcf8f';c.lineWidth=1;c.stroke();
    c.restore();
    for(let i=0;i<Math.min(lobbyEmbers.length,22);i++){
      const p=lobbyEmbers[i];
      const f = (p.y+t*p.vy*.56)%1;
      const px = w*(.14+p.x*.72+.027*Math.sin(p.ph+t*.7)), py = y-h*.43*f;
      c.globalAlpha=Math.sin(f*Math.PI)*(.68+.32*Math.sin(t*2+p.ph));
      glow(px,py,p.sz*1.9,p.gold?'#ffb957a0':'#aaaeffc0');
      c.fillStyle=p.gold?'#ffdb88':'#fff5ed';
      c.beginPath();c.arc(px,py,p.sz*.38,0,Math.PI*2);c.fill();
    }
    c.globalAlpha=1;c.globalCompositeOperation='source-over';
    if (!getSprite('hero_v2_v4'))return;
    scene.heroFx.clock=t;
    scene.weapons[0].id=SAVE.mainWeaponId;
    const k=Math.min(w/151,h/230);
    c.save();c.translate(x,y);c.scale(k,k);
    scene.motion.draw(scene,0,0);
    c.restore();
  }

  // 仅替换已经排版的文本节点，保留原有 onclick、物品 ID 和富文本结构。
  const marks = /[\u{1f000}-\u{1faff}\u2600-\u27bf⭐⏳⬆]\ufe0f?/gu;
  const keys = {
    '🏆':'cup','🎖':'cup','👑':'cup','🩸':'blood','🧬':'blood','🎁':'safe','🔍':'lens',
    '⚒':'anvil','📜':'book','🎓':'book','🗺':'compass','🏰':'compass','🔥':'fire',
    '📦':'crate','🎒':'crate','⚗':'flask','💰':'coin','🪙':'coin','💎':'diamond',
    '👥':'duo','⚔':'swords','🗡':'swords','🔴':'ruby','👹':'boss','💀':'boss','☠':'boss'
  };
  const lines = {
    '🔒':'M6 10V7a6 6 0 0 1 12 0v3M4 10h16v12H4zM12 15v3',
    '🔓':'M6 10V7a6 6 0 0 1 12 0M4 10h16v12H4zM12 15v3',
    '🛡':'M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM12 6v11',
    '🔑':'M13 9a5 5 0 1 1 2 2L5 21l-3-3 3-3 2 2',
    '✅':'M3 12l6 6L21 5','⚠':'M12 2 1 21h22zM12 9v5m0 3v.5',
    '🔄':'M4 11a8 8 0 0 1 14-5l2 3m0-6v6h-6M20 13a8 8 0 0 1-14 5l-2-3m0 6v-6h6',
    '⚡':'M14 1 4 14h7L9 23l11-14h-7z',
    '🌌':'M2 20h20M5 20V9a7 7 0 0 1 14 0v11M9 12l3-4 3 4-3 4z',
    '🔷':'M12 2 4 12l8 10 8-10z',
    '📍':'M12 22Q4 14 4 10a8 8 0 1 1 16 0q0 4-8 12zM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
  };
  function glyph(mark){
    if(mark==='✖') return '×';
    if(keys[mark]) return icon(keys[mark]);
    if(!lines[mark])return '';
    return `<svg viewBox="0 0 24 24" class="etched" aria-hidden="true"><path d="${lines[mark]}"/></svg>`;
  }
  const sheet=new Image(),relics=new Image();
  sheet.src='ch01-ui/icons.png';
  relics.src='sprites/battle_inventory_v3.png';
  function loot(c,item,x,y,size=24){
    const index=packSprites[item.id],src=index===undefined?sheet:relics;
    if(!src.naturalWidth)return false;
    const w=src.naturalWidth/4,h=src.naturalHeight/(src===sheet?4:3);
    const frame=index??(item.isUnidentified?2:8);
    c.drawImage(src,frame%4*w,Math.floor(frame/4)*h,w,h,x-size/2,y-size/2,size,size);
    return true;
  }
  const duration = text => text.replace(/(\d)s\b/g,'$1 秒');
  function plain(s) {
    const hit=/^[💥🛡]\ufe0f?(?=-?\d)/u;
    return duration(s.replace(hit,m=>m==='💥'?'暴击 ':'护盾 ')
      .replace(marks,m=>({'✖':'×','✅':'已完成 '}[m.replace('\ufe0f','')]||'')).trim());
  }
  function polish(root){
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    const nodes=[];
    while(walker.nextNode()) if(walker.currentNode.data.trim())nodes.push(walker.currentNode);
    for(const node of nodes){
      const text=duration(node.data), matches=[...text.matchAll(marks)];
      if(text!==node.data)node.data=text;
      if(!matches.length)continue;
      const frag=document.createDocumentFragment();
      let i=0;
      for(const match of matches){
        frag.append(text.slice(i,match.index));
        const key=match[0].replace('\ufe0f','');
        const item=CONSUMABLES.find(c=>text.includes(c.name)&&c.icon.replace('\ufe0f','')===key);
        const el=document.createElement('template');
        el.innerHTML=item?`<i class="v3-icon ${item.id}"></i>`:glyph(key);
        frag.append(el.content);i=match.index+match[0].length;
      }
      frag.append(text.slice(i));node.replaceWith(frag);
    }
  }
  function mechanismNotice(msg){
    if(msg.includes('顶域 Boss【')&&msg.includes('苏醒'))return B.ch.bossName+'苏醒 · 查看地图';
    if(msg.includes('奥术监控魔眼】警报'))return '魔眼警报 · 守卫赶来';
    if(msg.includes('古神封印无法强行穿越'))return '需要 1 枚秘境符石';
    if(msg.includes('古神封印尚未破除'))return '先用符石解除封印';
    if(msg.includes('符石共鸣！击碎'))return '古神封印已解除';
    if(msg.includes('拾取【秘境符石】'))return '符石 +1 · 可解除封印';
    if(msg.includes('符文结界崩碎'))return '符文结界已破碎';
    if(msg.includes('结界已满溢'))return '结界已满 · 可反伤';
    if(msg==='奥术魔尘不足 15')return '修复需要 15 魔尘';
    if(msg.includes('轰开隐藏裂纹石壁'))return '暗壁击碎 · 密室已开启';
    if(msg.includes('激活传送石碑【'))return '石碑已激活 · 可传送';
    if(msg.startsWith('🔑 击碎深渊血印'))return '再破除 '+(B.bossSealsTotal-B.bossSealsBroken)+' 枚血印唤醒领主';
  }
  function toast(msg){
    if(currentTab==='alchemy' && !B){
      if(msg.startsWith('合成【'))return plain(msg).replace(/合成【(.*?)】x1/,'$1 ×1').replace(' 并自动装备至3号快捷槽！','，已放入 3 号位');
      if(msg.startsWith('已将【'))return plain(msg).replace(/已将【(.*?)】装备上阵！/,'$1 已放入 3 号位');
      if(msg.startsWith('需炼金工坊'))return msg.replace('需炼金工坊','炼金工坊升至 ')+' 后可合成';
      if(msg.startsWith('🎒 背包升级'))return '背包已扩至 '+(getBagDims().cols*getBagDims().rows)+' 格';
      if(msg.startsWith('🔒 安全魔匣'))return '魔匣已扩至 '+(getSafeDims().cols*getSafeDims().rows)+' 格';
    }
    if((currentTab==='forge'||currentTab==='warehouse') && !B){
      if(msg.startsWith('🔥 凝炼成功'))return '创世原初魔核 ×1 已入库';
      if(msg.startsWith('🔥 神铸成功'))return '神铸完成';
      if(msg.startsWith('本命主武已设为'))return '已设为主武器';
      if(msg.startsWith('已无损剥离'))return '已剥离，神铸材料已退回';
    }
    // 唤醒已有场景飘字，伏击与卷轴使用实时倒计时。
    if(msg.startsWith('🚨 携红触发伏击')||msg.includes('归途星门充能完毕')||msg.includes('归途卷轴吟唱中'))return '';
    if(msg.includes('归途星门充能休眠中'))return '点亮两座石碑、击败精英或等到第 2 波';
    if(msg.includes('撤离防区，全图'))return '已脱离伏击，可重新选择星门';
    if(msg.includes('银月猎手】拼死驱散'))return '银月猎手解咒 · 恢复 50% 生命';
    if(msg.includes('银月猎手】极限拉起'))return '猎手救援 · 恢复 50% 生命，震退敌人';
    // 近处看领主栏和召唤落点，远处仍保留破盾、转阶段通知。
    if(msg.includes('召唤了本章专属魔仆'))return '';
    if(msg.startsWith('💥 击破')||msg.includes('血量跌破 55%')){
      if(visibleHudBoss())return '';
      return msg.startsWith('💥 击破')?'破盾 · 2.6 秒内伤害提高 45%':'领主狂暴，先击破护盾';
    }
    if(msg.startsWith('⚔️ 血封角斗厅已封锁'))return '坚守 28 秒或击败 3 波魔怪';
    if(msg.startsWith('🏆 血封角斗厅'))return '试炼完成 · 获得圣匣和升级机会';
    if(msg.startsWith('🎓 新手指引奖励'))return '开匣奖励 +500 金';
    if(msg.startsWith('🎓 恭喜毕业'))return '试炼完成 +50 钻石';
    if(msg.startsWith('仅当金币低于'))return '金币不足 1,500 时可领补给，首章免门票';
    if(msg.startsWith('已隐藏新手'))return '已跳过引导，可在秘境录重新开启';
    if(msg.startsWith('🎓 已重新'))return '已开启新手引导';
    if(msg.startsWith('🎒 背包已满'))return '背包已满，打开背包拖入战利品替换';
    if(msg.includes('开启【诅咒圣匣】'))return '诅咒圣匣已开启';
    if(msg.startsWith('🔴 爆出大红'))return '获得大红，可在背包融合或带回学院神铸';
    if(msg.startsWith('已装入行囊'))return '已收入背包，撤离后可在熔炉神铸';
    if(msg.includes('按价值紧凑排序'))return '已排序，魔匣保留 '+msg.split('💰').pop().replace('）','')+' 金';
    return plain(msg).replace(/【([^】]+)】/g,'$1').replace(/！$/,'');
  }
  function companion(){
    openModal(`<section class="companion">
      <h2>${icon('duo')} 银月猎手</h2>
      <p>这名电脑队友会自动跟随你，射击敌人，协助修复附近受损的结界。</p>
      <p><b>每局救援 1 次</b>首次受到致命伤时，猎手会将你的生命恢复至 50%。</p>
      <div class="companion-bonus">
        <div>大红基础掉率 <b>×1.15</b></div>
        <div>星门初始读条速度 <b>+30%</b></div>
      </div>
      <p>同行时，敌人的生命和伤害也会提高。</p>
      <div class="companion-actions">
        <button class="btn coop" onclick="closeModal();tryStartBattle(1,true)">与猎手同行</button>
        <button class="btn" onclick="closeModal()">关闭</button>
      </div>
    </section>`);
  }
  function guide(){
    openModal(`<h2>秘境录</h2>
      <div class="manual"><b>探索古树</b>靠近敌人会自动攻击。连按跳跃可二段跳，翻滚能躲开攻击。
      <b>寻找宝物</b>打开黄金圣匣。大红可以当场融合，也可以带回学院永久神铸。放入魔匣，阵亡也能保留。
      <b>从星门撤离</b>点小地图传送到已激活的石碑。带上战利品，站在星门光圈内。携带大红会引来伏击。
      <b>解锁下一章</b>成功撤离才计入试炼，可分多局完成。单局带出价值达到 ${full(byChapter(1).conquestGoldGoal)}、击败${byChapter(1).bossName}、带出${getChapterExclusiveBigReds(1).map(r=>r.name).join('、')}。
      <b>键盘操作</b>A / D 移动　W 跳跃　S 下穿　空格翻滚<br>E 交互　B 背包　M 地图　Esc 暂停</div>
      <div class="guide-actions">
        <button type="button" class="btn primary" onclick="closeModal()">知道了</button>
        <button type="button" class="btn" onclick="restartOnboarding()">开启引导</button>
      </div>
      <div class="guide-save">存档管理<button type="button" id="guide-reset">重置存档</button></div>`);
    $('guide-reset').onclick = confirmReset;
  }
  function confirmReset(){
    openModal(`<section class="guide-warning" role="alertdialog" aria-modal="true" aria-labelledby="reset-title" aria-describedby="reset-note">
      <button type="button" class="reset-close" aria-label="关闭" onclick="closeModal()">×</button>
      <h2 id="reset-title">重置全部存档？</h2>
      <p id="reset-note">所有章节进度、已解锁内容、装备和资源都将恢复初始状态。<strong>此操作无法撤销。</strong></p>
      <div class="guide-actions">
        <button type="button" class="btn primary" id="reset-cancel">取消</button>
        <button type="button" class="btn crimson" id="reset-confirm">确认重置</button>
      </div>
    </section>`);
    $('reset-cancel').onclick = guide;
    $('reset-cancel').focus();
    $('reset-confirm').addEventListener('click',resetAllSave,{once:true});
  }
  function dungeonMap({fromRune,activeRunes,visitedCnt,sortedGround}){
    const nearby=r=>Math.hypot(r.x-B.px,r.y-B.py)<90;
    const destinations=activeRunes.map(r=>{
      const here=nearby(r);
      return `<button ${here?'disabled aria-current="location"':`onclick="warpToRune(${r.id})"`}>
        <b>${r.name}</b><small>${here?'当前所在':'传送'}${r.roomId===0?' · 星门旁':''}</small>
      </button>`;
    }).join('');
    const ground=sortedGround.slice(0,8).map(gl=>{
      const item=byLoot(gl.lootId),room=findRoomForPos(gl.x,gl.y);
      const distance=Math.max(1,Math.round(Math.hypot(gl.x-B.px,gl.y-B.py)/24));
      return `<li style="--tone:${RARITY_COLORS[item.rarity]}">
        ${bagIcon(item,30)}<div><b>${item.name}</b><small>${room?.name||'秘境'} · ${distance} 米</small></div>
        <span>${icon('coin')}${full(item.value)}</span>
      </li>`;
    }).join('');
    return `<section class="dungeon-map">
      <header>${icon('compass')}
        <div><h2>${fromRune?'传送石碑':'地牢地图'}</h2><p>${B.ch.name} · 探索 ${visitedCnt}/${B.rooms.length}<span> 区域</span></p></div>
        <button class="pack-close map-close" aria-label="关闭地图" onclick="closeModal();B.paused=false"></button>
      </header>
      <div class="map-body">
        <div class="map-chart"><canvas id="fullmap-canvas" width="712" height="436" aria-label="地牢全图"></canvas></div>
        <div class="map-key">
          <span class="player">你的位置</span><span class="gate">星门${B.gateCharged?'已唤醒':'休眠'}</span>
          <span class="seal">血印 ${B.bossSealsBroken}/${B.bossSealsTotal}</span>
          <span class="stone">石碑</span><span class="trial">试炼厅</span><span class="loot">遗落 ${sortedGround.length}</span>
        </div>
        <h3>${fromRune?'传送目的地':'传送石碑'}<small>已激活 ${activeRunes.length}/${B.runes.length}</small></h3>
        <div class="map-runes">${destinations}</div>
        ${activeRunes.every(nearby)?'<p class="map-tip">靠近其他石碑即可激活传送</p>':''}
        ${ground?`<h3>地面战利品<small>${sortedGround.length>8?'仅列前 8 件 · ':''}共 ${sortedGround.length} 件</small></h3>
          <ul class="map-loot">${ground}</ul>`:''}
      </div>
      <button class="v3-action armory-pick" onclick="closeModal();B.paused=false">继续探索</button>
    </section>`;
  }
  // 全图使用双倍分辨率。按实际显示宽度量字，为玩家、石碑和已有标记留出空间。
  function mapLabels(ctx,labels,w,h,mx,my){
    const size=clamp(11*w/(ctx.canvas.clientWidth||w),11,17);
    const halfH=(size+4)/2;
    const occupied=labels.map(l=>({x:l.x,y:l.y+9,dx:7,dy:7}));
    occupied.push({x:mx(B.px),y:my(B.py-20),dx:6,dy:6});
    for(const r of B.runes) if(B.rooms[r.roomId].visited)
      occupied.push({x:mx(r.x),y:my(r.y-20),dx:6,dy:6});
    for(const e of B.enemies) if(e.kind==='boss'||e.kind==='hunter')
      occupied.push({x:mx(e.x),y:my(e.y-20),dx:5,dy:5});
    for(const item of B.loots) if(!B.rooms[item.roomId]?.hidden)
      occupied.push({x:mx(item.x),y:my(item.y-14),dx:4,dy:4});
    ctx.save();
    ctx.font=galleryFont(size);ctx.textAlign='center';ctx.textBaseline='middle';
    const captions=[];
    for(const label of labels){
      const text=plain(label.text),halfW=ctx.measureText(text).width/2+4;
      const x=label.x,y=label.y+9,step=halfH+10;
      const spots=[[0,-step],[0,step],[halfW+10,0],[-halfW-10,0],
        [halfW,-step],[-halfW,-step],[halfW,step],[-halfW,step]];
      // 标记密集时向外找空位，先画引线再统一落字，避免穿过其他标签。
      for(let radius=step*2;radius<=h;radius+=halfH){
        for(let i=0;i<16;i++) spots.push([Math.sin(i*Math.PI/8)*radius,-Math.cos(i*Math.PI/8)*radius]);
      }
      for(const [dx,dy] of spots){
        const cx=clamp(x+dx,halfW+6,w-halfW-6),cy=clamp(y+dy,halfH+6,h-halfH-6);
        if(occupied.some(p=>Math.abs(cx-p.x)<halfW+p.dx+1&&Math.abs(cy-p.y)<halfH+p.dy+1)) continue;
        occupied.push({x:cx,y:cy,dx:halfW,dy:halfH});
        captions.push({cx,cy,halfW,text,col:label.col});
        const distance=Math.hypot(cx-x,cy-y);
        if(distance>Math.max(halfW+11,step*1.6)){
          ctx.strokeStyle=label.col;ctx.lineWidth=1;ctx.beginPath();
          ctx.moveTo(x+(cx-x)*7/distance,y+(cy-y)*7/distance);ctx.lineTo(cx,cy);ctx.stroke();
        }
        break;
      }
    }
    for(const {cx,cy,halfW,text,col} of captions){
      ctx.fillStyle='#0e0b1ff0';
      ctx.beginPath();ctx.roundRect(cx-halfW,cy-halfH,halfW*2,halfH*2,4);ctx.fill();
      ctx.fillStyle=col;ctx.fillText(text,cx,cy+.5);
    }
    ctx.restore();
  }
  function bagDescription(item){
    if(item.isUnidentified) return '带回仓库鉴定，可开出本章古董或大红';
    if(item.id==='red_tree_heart') return `可用于${byWeapon(item.fuseWeaponId).name}的融合或神铸`;
    return item.desc.replace('【第1章专属】','');
  }
  function result({gold,success,reason,totalVal,soldGold,reds,unids,kept,lost,chProg,doneTrialsAfter,firstClear,newMilestone,obRet,safeBoxUpgradedTier,nextUnl}){
    const ch=B.ch;
    combatArt.vitals();
    const summary=plain(reason).replace(/^血战击退星门伏击.*守门赏金 (.*)金）！$/,'击退伏击 · 含守门赏金 $1 金')
      .replace(/^在【(.+?)】遭【(.+?)】命中，触发【深渊血咒】陨落！$/,'$1 · $2触发深渊血咒')
      .replace(/^在【(.+?)】死于【(.+?)】！$/,'$1 · 被$2击败')
      .replace(/^成功激活【(.*?)】.*$/,'$1').replace('深渊裂隙坍缩，未能及时返回归途星门！','时间耗尽').replace('使用【归途卷轴】召唤星门成功撤离！','使用归途卷轴').replace('主动中止探索并撤回魔法学院','主动放弃探索');
    clearTimeout(toastTimer);
    $('toast').classList.remove('show');
    const income=[`本局 +${full(soldGold)}`];
    if(firstClear) income.push('首通 +'+full(ch.firstClearRewardGold));
    if(obRet.advanced) income.push('首撤 +'+full(gold-soldGold-(firstClear?ch.firstClearRewardGold:0)));
    openModal(`<section class="report ${success?'won':heroStates.dying(B)?'lost fallen':'lost'}">
      <header>${success?icon('compass'):''}<h2>${success?'撤离成功':'撤离失败'}</h2><p>${summary}</p></header>
      <div class="ledger">
        <div class="totals"><div>${success?'带出':'保留'}总值<b>${full(totalVal)}</b></div><div>金币入账<b>${icon('coin')}+${full(gold)}</b></div></div>
        ${income.length>1?`<p>${income.map(s=>`<span>${s}</span>`).join('')}</p>`:''}
        ${reds||unids?`<p>${reds?`<span>${icon('ruby')} 大红 ×${reds}</span>`:''}${unids?`<span>${icon('safe')} 待鉴定 ×${unids}</span>`:''}</p>`:''}
        ${success?'':`<p><span>魔匣保留 ${kept.length} 件</span><span class="missing">遗失 ${lost.length} 件</span></p>`}
      </div>
      <h3>首章试炼 <b>${doneTrialsAfter}/3</b></h3>
      ${trials(ch,chProg,true)}
      ${!success?'<small>本局未撤离，试炼进度不变</small>':doneTrialsAfter<3?'<small>试炼可分多局完成</small>':''}
      ${firstClear?`<p>首通奖励　${icon('diamond')} +${ch.firstClearRewardDiamond}</p>`:''}
      ${newMilestone?`<p>新称号 · ${newMilestone.title}　${newMilestone.bonusDesc}</p>`:''}
      ${safeBoxUpgradedTier?`<p>魔匣升级至 ${safeBoxUpgradedTier.cols}×${safeBoxUpgradedTier.rows} 格</p>`:''}
      ${nextUnl?'<p>已解锁第二章</p>':''}
      ${!success&&lost.length?'<button class="v3-action" onclick="doAdRescue()">抢救最贵的 1 件物品（激励）</button>':''}
      <button class="v3-action armory-pick" onclick="closeModal();B=null;showAcademy()">返回学院</button>
    </section>`,!success);
  }

  // 只读战斗事件。不在弹体或怪物上写入绘制状态，停顿和恢复共用原战斗时钟。
  const combatArt=(()=>{
    const effects=new WeakMap(),shots=new WeakMap(),gains=new WeakMap();
    const tau=Math.PI*2;
    let busy=false;
    function begin(b){
      busy=reduced.matches || b.enemies.some(e=>e.kind==='boss'&&e.castTimer>0) ||
        b.projs.length+b.slashes.length+b.minions.length+(b.ally?2:0)>=6;
    }
    function mark(s,kind,dx,dy){effects.set(s,{kind,dx,dy})}
    function stroke(c,color,width){
      c.strokeStyle=color;c.lineWidth=width;c.stroke();
    }
    function light(c,x,y,r,color){
      const glow=c.createRadialGradient(x,y,0,x,y,r);
      glow.addColorStop(0,color);glow.addColorStop(1,color+'00');
      c.fillStyle=glow;c.fillRect(x-r,y-r,r*2,r*2);
    }
    // 仅在实际起跳后接替这一组旧粒子，不影响陨星、破墙或传送的粒子。
    const jumps=new WeakMap(),rolls=new WeakMap(),jumpDust=new WeakSet();
    function takeoff(air){
      const m=B.heroFx;
      jumps.set(m,{x:B.px,y:B.py,dir:B.faceDir,start:m.clock,air});
      for(const p of B.particles.slice(air?-8:-5))jumpDust.add(p);
    }
    function roll(perfect){
      rolls.set(B.heroFx,{x:B.px,y:B.py,dir:B.faceDir,perfect});
    }
    function controls(){
      const jump=$('btn-jump'),air=B.onGround||B.coyote>0?'ground':B.jumpsLeft>0?'ready':'spent';
      if(jump.dataset.air!==air)jump.dataset.air=air;
      $('btn-dash').classList.toggle('perfect',B.bulletTime>0);
    }
    // 脚步由换脚事件触发，起落固定在台面，不跟着镜头中的主角滑走。
    function footfall(c,x,y,dir,age,kind){
      const run=kind==='run',launch=kind==='jump',u=age/(run ? .22 : launch ? .26 : .29);
      if(u<0||u>=1||B.ended||(run&&(busy||B.stealth>0)))return;
      const k=1-(1-u)**3;
      c.save();c.translate(x,y-1);c.scale(dir,1);
      c.globalAlpha*=(1-u*u)*(busy ? .42 : run ? .76 : .94);
      for(const side of run?[-1]:[-1,1]){
        c.save();c.scale(side,1);
        const reach=(run?10:14)+k*(run?21:launch?20:28);
        c.beginPath();c.ellipse(reach*.66,-3,reach*.49,3+3*k,-.16,0,tau);
        c.fillStyle='#edcc8e40';c.fill();
        c.beginPath();c.moveTo(1,0);
        c.quadraticCurveTo(reach*.7,-1,reach,-3-3*k);
        c.quadraticCurveTo(reach*.8,1,1,0);
        c.fillStyle=launch?'#ffdea5':'#ecd49a';c.fill();
        if(!busy)for(let i=0;i<(run?2:4);i++){
          const h=(launch?16:run?10:13)*(1-.15*i)*4*u*(1-u);
          c.save();c.translate(reach*(run ? .81+.25*i : .59+.19*i),-h-1);c.rotate(u*3+i);
          c.fillStyle=i%2?'#b6c581':'#ffe3a4';
          c.beginPath();c.ellipse(0,0,i%2?2.9:1.9,1.1,0,0,tau);c.fill();c.restore();
        }
        c.restore();
      }
      c.restore();
    }
    const plume=new Path2D('M1 0 Q12 -1 21 -8 L38 -16 Q29 -3 15 -2 L27 -3 Q18 5 1 0Z');
    function lift(c,x,y,u){
      if(u>=1)return;
      const k=1-(1-u)**3;
      c.save();c.translate(x,y-3+6*u);c.globalAlpha*=(1-u*u)*(busy ? .68 : 1);
      const size=(.5+.58*k)*(busy ? .78 : 1);
      c.scale(size,size);
      light(c,0,0,13,'#ffe4ac');
      for(const side of [-1,1]){
        c.save();c.scale(side,1);c.rotate(.21-.42*k);
        const g=c.createLinearGradient(0,0,37,-12);
        g.addColorStop(0,'#ffe09b');g.addColorStop(.42,'#d6fffc');g.addColorStop(1,'#5cbfea80');
        c.fillStyle=g;c.fill(plume);
        c.beginPath();c.moveTo(1,0);c.quadraticCurveTo(20,-4,36,-15);stroke(c,'#ffefc9',1.2);
        c.restore();
      }
      c.restore();
    }
    function travel(c,X,Y,heroReady){
      if(B.ended)return;
      const m=B.heroFx,j=jumps.get(m),r=rolls.get(m);
      if(j&&m.clock-j.start<.31){
        const age=m.clock-j.start;
        if(j.air)lift(c,X(j.x),Y(j.y),age/.31);
        else footfall(c,X(j.x),Y(j.y),j.dir,age,'jump');
      }
      if(!r||reduced.matches||m.clock>m.rollEnd+.1)return;
      const d=(B.px-r.x)*r.dir;
      if(d<5||d>240||r.dir!==B.faceDir||Math.abs(r.y-B.py)>18)return;
      const fade=Math.min(1,(m.rollEnd+.1-m.clock)*10);
      const len=Math.min(d,68),col=r.perfect?'#ffda89':B.bloodlineKey==='astral_extract'?'#81edff':'#c0b4ff';
      // 只挑一张落在位移后方的真实残影。贴墙时不叠印，也不延长位移线。
      if(heroReady&&!busy&&fade===1){
        const ghost=B.rollAfterimages.find(a=>a.dir===r.dir&&Math.abs(a.y-r.y)<4&&
          (B.px-a.x)*r.dir>=29&&(B.px-a.x)*r.dir<=46);
        if(ghost)heroMotion.ghost(B,ghost,X(ghost.x),Y(ghost.y));
      }
      c.save();c.translate(X(B.px),Y(r.y)-3);c.scale(r.dir,1);
      c.globalAlpha*=fade*Math.min(1,d/30)*(busy ? .48 : .86);
      const g=c.createLinearGradient(-len,0,0,0);
      g.addColorStop(0,col+'00');g.addColorStop(.6,col);g.addColorStop(1,'#fff0cf');
      c.beginPath();c.moveTo(-len,-5);c.quadraticCurveTo(-len*.38,2,3,0);
      c.quadraticCurveTo(-len*.5,-2,-len,-5);c.fillStyle=g;c.fill();
      c.beginPath();c.moveTo(-len,-26);c.quadraticCurveTo(-len*.59,-7,-8,-8);
      c.quadraticCurveTo(-len*.7,-8,-len,-26);c.fill();c.restore();
    }
    // 只在实际扣血后保留一小段余量，生命读数与红条直接显示当前值。
    function vitals(event){
      const bar=$('hud-hp').parentElement;
      const low=!B.ended&&B.hp>0&&B.hp<=B.maxHp*.25;
      bar.classList.toggle('peril',low);
      if(low){
        const beat=reduced.matches ? .45 : Math.pow(.5+.5*Math.cos(B.heroFx.clock*tau),4);
        bar.style.setProperty('--pulse',beat.toFixed(2));
      }
      const age=event?.mode==='hit'?B.heroFx.clock-event.hit:Infinity;
      if(!B.ended&&age<.42&&event.before>B.hp&&!reduced.matches){
        const k=Math.max(0,(age-.1)/.32);
        bar.style.setProperty('--trail',100*(event.before-(event.before-B.hp)*k*k)/B.maxHp+'%');
      }else bar.style.removeProperty('--trail');
    }
    // 受击弧贴在来袭侧，避开脸和握柄。格挡、救援及复活沿用各自的反馈。
    function recoil(event){
      if(!event||B.hurtFlash<=0)return;
      if(reduced.matches||event.mode==='death')return {x:0,y:0};
      const t=(B.heroFx.clock-event.hit)/.18;
      if(event.mode!=='hit'||t>=1||B.shake>.18)return;
      const k=3.6*(1-t)**2;
      return {x:-event.side*k*Math.cos(t*tau),y:-k*.38*Math.sin(t*tau)};
    }
    const nick=new Path2D('M-8 -23 Q3 -12 2 -4 L8 -8 L3 0 Q4 9 -7 21 Q0 8 -2 2 L-8 5 L-2 -3 Q-2 -13 -8 -23Z');
    function impact(c,x,y,side,age){
      if(age<0||age>=.23)return;
      const u=age/.23,k=1-(1-u)**3;
      c.save();c.translate(x,y-35);c.scale(side,1);
      c.translate(21+(reduced.matches?0:9*k),0);
      c.globalAlpha*=1-u*u;
      c.save();c.globalAlpha*=.5;light(c,0,0,18,'#ff5437');c.restore();
      c.fillStyle='#ff775d';c.fill(nick);
      c.translate(-2,0);c.scale(.72,.83);c.fillStyle='#fff0bb';c.fill(nick);
      if(!busy){
        for(let i=-1;i<=1;i++){
          c.save();c.rotate(i*.64-.24);
          c.translate(3+21*k,6*u*u);
          c.beginPath();c.moveTo(0,0);c.lineTo(11*(1-u),-1);c.lineTo(2,2);
          c.fillStyle=i?'#ffad62':'#fff0b3';c.fill();c.restore();
        }
      }
      c.restore();
    }
    // 只重绘结算前的静帧。收暗外围，让倒地剪影留在亮处。
    function dusk(c,x,y,a){
      const {width:w,height:h}=c.canvas;
      const shade=c.createRadialGradient(x,y-32,26,x,y-32,Math.min(w*.65,220));
      shade.addColorStop(0,'#130e2414');shade.addColorStop(1,'#0d081dbd');
      c.save();c.globalAlpha=Math.min(1,a/.42);
      c.fillStyle=shade;c.fillRect(0,0,w,h);c.restore();
    }
    function embers(c,x,y,a){
      if(a<.5||reduced.matches)return;
      c.save();
      const t=Math.min(1,(a-.5)/.58);
      c.globalAlpha=.5*Math.sin(Math.PI*t);
      light(c,x,y-27-30*t,26,'#b787de');
      for(let i=0;i<9;i++){
        const u=(a-.5-i*.024)/.4;
        if(u<=0||u>=1)continue;
        const dx=Math.sin(i*2.4)*(23-14*u),dy=-11-(i%3)*9-48*u;
        c.save();c.translate(x+dx,y+dy);c.rotate(.38*Math.cos(i));
        c.globalAlpha=Math.sin(Math.PI*u);
        c.beginPath();c.moveTo(0,-5);c.lineTo(1.6,0);c.lineTo(0,3);c.lineTo(-1.6,0);
        c.fillStyle=i%3?'#c8a5f6':'#ffda96';c.fill();c.restore();
      }
      c.restore();
    }
    // 弧光、弹芯都用上亮下暗的切面。亮边渐细，中心留给角色和地面预警。
    function pulse(c,r,h,col,u){
      const k=1-(1-u)**3;
      r*=.65+.35*k;h*=.65+.35*k;
      c.globalAlpha*=(1-u)**1.35*(busy ? .42 : .85);
      c.beginPath();c.ellipse(0,0,r,h,0,0,tau);
      stroke(c,col+'40',5);stroke(c,col,1.3);
      for(const side of [-1,1]){
        c.save();c.scale(side,side);
        c.beginPath();c.moveTo(-r,0);
        c.bezierCurveTo(-r,-h*.69,-r*.22,-h*1.35,r*.75,-h*.66);
        c.bezierCurveTo(-r*.18,-h*1.24,-r*.94,-h*.63,-r,0);
        c.fillStyle='#fff0c4';c.fill();c.restore();
      }
    }
    function gain(hero,col,evolved){
      gains.set(hero,{start:hero.clock,col,evolved});
    }
    function rise(c,x,y){
      const hero=B.heroFx,fx=gains.get(hero);
      if(!fx||reduced.matches)return;
      const u=(hero.clock-fx.start)/(fx.evolved ? .78 : .52);
      if(u>=1){gains.delete(hero);return}
      const r=(fx.evolved?48:35)*(busy ? .74 : 1),k=1-(1-u)**3;
      c.save();c.translate(x,y-3);
      c.globalAlpha*=busy ? .52 : .9;
      pulse(c,r,7,fx.col,u);
      for(const side of [-1,1]){
        c.save();c.scale(side,1);
        const h=-(fx.evolved?66:41)*k;
        c.globalAlpha*=Math.sin(Math.PI*u);
        const glow=c.createLinearGradient(0,1,0,h);
        glow.addColorStop(0,fx.col+'00');glow.addColorStop(1,fx.col);
        c.beginPath();c.moveTo(12,0);c.quadraticCurveTo(r+11,-3,r-5,h);
        stroke(c,glow,1.4);
        light(c,r-5,h,7,fx.col);
        c.fillStyle='#ffedb3';c.beginPath();c.moveTo(r-5,h-6);c.lineTo(r-2,h);
        c.lineTo(r-5,h+4);c.lineTo(r-8,h);c.fill();
        c.restore();
      }
      c.restore();
    }
    function lash(c,r,col,u){
      c.save();
      c.globalAlpha*=(1-u)**1.45*(busy ? .75 : 1);
      const lift=Math.min(35,r*.41),k=1-(1-u)**3;
      const ink=c.createLinearGradient(0,0,r,0);
      ink.addColorStop(0,col+'00');ink.addColorStop(.5,col);ink.addColorStop(.85,'#ffad69');ink.addColorStop(1,'#fff3c3');
      c.scale(r,lift);c.translate(0,k*.34);
      c.beginPath();c.moveTo(.03,.12);
      c.bezierCurveTo(.45,.28,.71,-1.27,.98,-.31);
      c.bezierCurveTo(1.08,.05,.87,.68,.47,.76);
      c.bezierCurveTo(.86,.48,1,.11,.93,-.25);
      c.bezierCurveTo(.75,-1.17,.49,.5,.03,.12);
      c.fillStyle=col;c.fill();
      c.beginPath();c.moveTo(.1,.11);
      c.bezierCurveTo(.46,.12,.75,-1.19,.967,-.31);
      c.quadraticCurveTo(1.05,.15,.64,.62);
      c.quadraticCurveTo(1,.12,.946,-.28);
      c.bezierCurveTo(.75,-1.13,.47,.21,.1,.11);
      c.scale(1/r,1/lift);c.fillStyle=ink;c.fill();
      c.restore();
    }
    function skill(c,s,x,y){
      const meta=effects.get(s);
      if(!meta)return false;
      const u=1-s.life/s.max;
      c.save();c.translate(x,y);
      if(meta.kind==='dodge'){
        c.globalAlpha*=(1-u)**1.5;
        c.rotate(-.48);
        for(const side of [-1,1]){
          c.save();c.scale(side,side);c.translate(16+u*18,0);
          c.beginPath();c.moveTo(-28,-19);c.quadraticCurveTo(14,-13,5,26);
          c.quadraticCurveTo(8,-10,-28,-19);c.fillStyle='#ffdd8a';c.fill();c.restore();
        }
      }else if(meta.kind==='surge'||meta.kind==='fusion'){
        // 范围效果留在原命中点，贴身升华随角色移动。只描短弧，不铺满画面。
        c.globalAlpha*=(1-u)**2*(busy ? .24 : .58);
        for(let i=0;i<8;i++){
          c.beginPath();c.arc(0,0,s.r*(.64+.36*(1-(1-u)**3)),i*tau/8,i*tau/8+.45);
          stroke(c,s.col,1.7);
        }
      }else if(meta.kind==='link'){
        // 连锁电弧直接连本次跳跃的两个着力点。
        const len=Math.hypot(meta.dx,meta.dy);
        c.rotate(Math.atan2(meta.dy,meta.dx));
        c.globalAlpha*=(1-u)*(busy ? .54 : 1);
        c.beginPath();c.moveTo(-len/2,0);
        for(let i=1;i<7;i++)c.lineTo(len*(i/7-.5),Math.sin(i*4.2)*Math.min(7,len*.07));
        c.lineTo(len/2,0);
        stroke(c,'#367ac062',5);stroke(c,s.col,2.5);stroke(c,'#eaffff',1);
      }else if(meta.kind==='lash'||!s.full){
        c.scale(s.dir,1);
        lash(c,s.r,s.col,u);
        if(s.full){c.scale(-1,-1);c.globalAlpha*=.78;lash(c,s.r,s.col,u)}
      }else{
        pulse(c,s.r,s.r*.48,s.col,u);
      }
      c.restore();return true;
    }
    function pool(c,p){
      const r=p.rad,col=p.col,beat=Math.max(0,1-(p.tickAcc||0)/.33);
      c.globalAlpha*=Math.min(1,p.life*6)*(busy ? .65 : 1);
      c.beginPath();c.ellipse(0,0,r,13,0,0,tau);
      c.fillStyle=col+'24';c.fill();stroke(c,col+'c0',1.25);
      c.beginPath();c.ellipse(0,0,r*.93,10,0,.6,2.8);stroke(c,'#fff5d7bc',1.2);
      if(p.astralRift){
        const a=B.heroFx.clock*2;
        c.beginPath();c.ellipse(0,0,r*.76,8,0,a,a+4.6);stroke(c,'#a2edff',1.6);
      }else if(!p.alchPool){
        c.globalAlpha*=beat;
        for(const dir of [-1,1]){
          c.beginPath();c.moveTo(0,-1);c.lineTo(dir*r*.37,-9);
          c.lineTo(dir*r*.3,1);c.lineTo(dir*r*.77,-4);
          stroke(c,col,3);stroke(c,'#fff9d9',1.2);
        }
      }
    }
    const blade=new Path2D('M1 0L-.65 -.54L-1.03 -.25L-1.44 -.56L-1.25 0L-1.44 .56L-1.03 .25L-.65 .54Z');
    const bevel=new Path2D('M1 0L-.65 -.54L-1.03 0L-.56 -.09L-.68 .52Z');
    const wave=new Path2D('M-.72 -1Q1.1 -.65 1 0Q.89 .67 -.72 1Q.98 0 -.72 -1Z');
    const bolt=new Path2D('M.92 0Q.65 -.87 -.45 -.7L-1.61 -1Q-1.15 -.43 -1.01 -.42L-2.1 .06L-1.18 .23L-1.58 .68Q.54 1.05 .92 0Z');
    function shot(c,p,x,y){
      c.save();c.translate(x,y);
      if(p.pool){pool(c,p);c.restore();return}
      c.rotate(Math.atan2(p.vy,p.vx));
      const col=p.col,r=p.rad;
      const meta=shots.get(p);
      const wide=meta?.kind==='wave';
      const knife=meta?.kind==='knife';
      if(wide&&busy)c.globalAlpha*=.72;
      const shape=wide?wave:knife?blade:bolt;
      // 只在速度反方向拖出短尾，不把新生弹体的尾迹画过起点。
      const age=(meta?.life??p.life)-p.life;
      const tail=Math.min(busy?16:33,Math.max(0,age)*Math.hypot(p.vx,p.vy));
      if(tail>0){
        const ink=c.createLinearGradient(-tail,0,0,0);
        ink.addColorStop(0,col+'00');ink.addColorStop(1,col+'ca');
        c.fillStyle=ink;c.beginPath();c.moveTo(-tail,0);c.lineTo(0,-r*.55);c.lineTo(0,r*.55);c.fill();
      }
      if(!busy)light(c,0,0,r*2.35,col);
      c.scale(r,r);
      c.strokeStyle=knife?'#24112e':'#23153699';c.lineWidth=2/r;c.lineJoin='round';c.stroke(shape);
      c.fillStyle=col;c.fill(shape);
      if(knife){
        c.fillStyle='#66578a';c.fill(bevel);
        c.beginPath();c.moveTo(-.95,0);c.lineTo(.91,0);stroke(c,'#fff8cf',1/r);
      }else{
        c.translate(.13,0);c.scale(wide ? .76 : .71,wide ? .86 : .5);
        c.fillStyle=wide?'#ffcd78':'#fff5d7';c.fill(shape);
      }
      c.restore();
    }
    function shields(c,w,x,y){
      const img=getSprite('shield_holy');
      if(!img)return false;
      const count=2+w.extra+(w.isSuper?2:0),r=w.cfg.range*w.rngMult;
      const col=w.isMythic?'#ff755d':'#ffce75';
      for(let i=0;i<count;i++){
        const a=B.orbitAng+i*tau/count;
        c.save();c.translate(x,y-28);
        c.beginPath();c.ellipse(0,0,r,r*.62,0,a-.42,a);stroke(c,col+'80',1.6);
        c.translate(Math.cos(a)*r,Math.sin(a)*r*.62);
        c.rotate(.21*Math.cos(a));
        const size=busy?21:25;
        light(c,0,0,size*.69,col);
        c.drawImage(img,-size*.43,-size*.5,size*.86,size);
        c.restore();
      }
      return true;
    }
    return {begin,mark,gain,rise,vitals,recoil,impact,dusk,embers,takeoff,jumpDust,roll,footfall,travel,controls,
      track(p,kind){shots.set(p,{kind,life:p.life})},skill,shot,shields,get busy(){return busy}};
  })();


  // 登场看实际入镜，转阶段看战斗计时，击败看本次结算。只在本局对象上关联画面。
  const bossArt=(()=>{
    const encounters=new WeakMap(),victories=new WeakMap();
    const {PI,sin,min,max}=Math;
    const ease=t=>{t=min(1,max(0,t));return t*t*(3-2*t)};
    const thorn=new Path2D('M12 2Q55 -27 50 -53L46 -67L54 -56Q58 -64 66 -91L63 -66L76 -73L61 -55L54 -34L77 -49Q60 -25 25 1Z');
    const vein=new Path2D('M26 -4Q61 -39 56 -54L65 -85M59 -55L72 -70M49 -27L69 -43');
    const leaf=new Path2D('M-2 0Q-2 -3 0 -6Q4 -1 0 4Z');
    function arc(c,r,a,b,col,width){
      c.beginPath();c.arc(0,0,r,a,b);c.strokeStyle=col;c.lineWidth=width;c.stroke();
    }
    function backdrop(c,W,H,X,Y){
      const e=B.enemies.find(m=>m.kind==='boss');
      if(!e||B.ended)return;
      const x=X(e.x),y=Y(e.y);
      if(x<0||x>W||y<80||y>H+16)return;
      const now=B.heroFx.clock;
      if(!encounters.has(e))encounters.set(e,now);
      const t=now-encounters.get(e),shift=e.phaseTransTimer>0;
      if(e.castTimer>0||e.lungeTimer>0||e.stunTimer>0||(!shift&&(t>=1.35||e.phase!==1)))return;
      const u=shift?1-e.phaseTransTimer/1.1:t/1.35;
      const opacity=ease(u/.18)*(1-ease((u-.54)/.46));
      if(opacity<=0)return;
      const busy=combatArt.busy,still=reduced.matches;
      const open=still?1:ease(u/.46);
      const strength=opacity*(busy ? .53 : 1);
      const rim=shift?'#e4afff':'#ffbd70';
      c.save();
      c.globalAlpha*=strength;
      // 暗角只压远景。地面机关、已发出的弹体、角色和施法预警均在这一层上方。
      const edge=c.createLinearGradient(0,0,W,0);
      edge.addColorStop(0,'#12091f96');edge.addColorStop(.36,'#160b2200');
      edge.addColorStop(.64,'#160b2200');edge.addColorStop(1,'#12091f96');
      c.fillStyle=edge;c.fillRect(0,0,W,H);
      c.translate(x,y);
      const back=c.createRadialGradient(0,-76,14,0,-76,105);
      back.addColorStop(0,shift?'#742597e6':'#7b2232eb');
      back.addColorStop(.55,'#230e27c9');back.addColorStop(1,'#14091900');
      c.fillStyle=back;c.fillRect(-106,-182,212,182);
      // 残月和枯枝衬托面具，避开技能判定使用的圆形地标。
      c.save();c.translate(0,-76);
      const r=shift?39+15*open:59-10*open;
      if(shift)c.globalAlpha*=1-ease((u-.32)/.25);
      arc(c,r,PI+.12,2*PI-.12,rim+'50',5);
      arc(c,r,PI+.12,2*PI-.12,rim,1.35);
      arc(c,r+4,PI+.58,2*PI-.58,'#ffedc285',.8);
      c.restore();
      for(const side of [-1,1]){
        c.save();c.scale(side,1);
        c.globalAlpha*=shift ? .48 : .73;
        c.scale(.78+.22*open,.62+.38*open);
        c.fillStyle='#1d1228';c.fill(thorn);
        c.strokeStyle=shift?'#a559ba':'#b16746';c.lineWidth=1.1;c.stroke(thorn);
        c.strokeStyle=rim;c.lineWidth=.8;c.stroke(vein);c.restore();
      }
      if(!busy)for(let i=0;i<8;i++){
        const p=(i*.613+u*.67)%1;
        c.save();c.globalAlpha*=sin(PI*p);
        c.translate((i%2?1:-1)*(41+21*sin(i*4+p)),-40-101*p);c.rotate(i+u*2);
        c.fillStyle=i%2?rim:'#ffeca9';c.fill(leaf);c.restore();
      }
      c.restore();
    }
    function defeated(e,drops){
      const red=drops.some(g=>byLoot(g.lootId).isBigRed);
      const gold=drops.filter(g=>byLoot(g.lootId).rarity==='gold').length;
      const chest=drops.some(g=>byLoot(g.lootId).isUnidentified);
      victories.set(B.heroFx,{start:B.heroFx.clock,name:e.name,red,reward:(red?'大红':'传说 ×'+gold)+(chest?' · 圣物匣':'')});
    }
    function victory(bar){
      const win=victories.get(B.heroFx);
      if(!win||B.ended)return false;
      const age=B.heroFx.clock-win.start;
      if(age>=2.6)return false;
      if(!bar.classList.contains('triumph')){
        bar.className='triumph';
        $('boss-hud-name').innerHTML=icon('boss')+'击败 '+win.name;
        $('boss-hud-state').textContent='掉落 '+win.reward;
        bar.classList.toggle('red-drop',win.red);
      }
      bar.style.setProperty('--glint',Math.min(1,age/.8));
      bar.style.setProperty('--fade',1-ease((age-2.32)/.28));
      return true;
    }
    return {backdrop,defeated,victory};
  })();


  // 领主读数只在 HUD 显示。施法进度直接跟随战斗计时，暂停、转阶段与破盾无需另设定时器。
  function bossSummary(bar,e){
    const label=$('boss-hud-name'),state=$('boss-hud-state');
    const hp=Math.max(0,Math.round(e.hp))+' / '+Math.round(e.maxHp);
    if(!label.querySelector('small'))label.replaceChildren(e.name,document.createElement('small'));
    if(label.lastChild.textContent!==hp)label.lastChild.textContent=hp;
    bar.classList.toggle('shielded',e.shield>0);
    bar.classList.toggle('forming',e.phaseTransTimer>0);
    const status=e.stunTimer>0?'易伤 45% · '+(Math.ceil(e.stunTimer*10)/10).toFixed(1)+' 秒':
      e.shield>0?'狂暴 · 护盾 '+Math.round(e.shield):e.phase>=2?'狂暴':'第一阶段';
    if(state.textContent!==status)state.textContent=status;
  }
  function castWarning(alert,e,progress,x,width){
    const skill=e.castKind;
    const side=x<0?'左侧 · ':x>width?'右侧 · ':'';
    const title=side+(skill==='barrage'?(e.phase>=2?'五连弹幕':'三连弹幕'):
      {shockwave:'震荡波',lunge:'血月突袭',summon:'召唤魔仆'}[skill]);
    const action=skill==='summon'?'留意落点':skill==='barrage'?'避开弹道':'跳跃或翻滚';
    if(alert.firstElementChild?.textContent!==title){
      const name=document.createElement('strong');
      name.textContent=title;
      alert.replaceChildren(name,action);
      alert.dataset.skill=skill;
    }
    alert.style.setProperty('--charge',progress.toFixed(3));
  }

  // 突袭沿原有预警带显示方向，弹幕仅在发射点附近提示扇面，不延长判定范围。
  function lungeLane(c,x,y,direction,length,progress){
    c.translate(x,y);
    c.scale(direction,1);
    const wash=c.createLinearGradient(0,-58,0,0);
    wash.addColorStop(0,'#ff615936');wash.addColorStop(.5,'#eb203c24');wash.addColorStop(1,'#ff3c4199');
    c.fillStyle=wash;c.fillRect(0,-58,length,58);
    c.lineWidth=1.5;c.strokeStyle='#ff7768';c.strokeRect(0,-58,length,58);
    c.fillStyle='#ffda92';c.fillRect(0,-2,length*progress,2);
    for(let i=0;i<5;i++){
      c.save();c.translate(24+i*46+progress*16,-12);
      c.globalAlpha=.64+progress*.36;
      c.fill(bossWarningArt.chevron);c.restore();
    }
  }
  function volley(c,x,y,phase,angle,progress){
    const half=phase>=2?2:1,step=phase>=2?.19:.24;
    c.translate(x,y);c.rotate(angle);
    c.globalAlpha=.48+.52*progress;
    for(let i=-half;i<=half;i++){
      c.save();c.rotate(step*i);
      const line=c.createLinearGradient(32,0,115,0);
      line.addColorStop(0,'#ff765700');line.addColorStop(.65,'#ff947d');line.addColorStop(1,'#ff644000');
      c.fillStyle=line;c.fillRect(32,-1,83,2);
      c.translate(68+22*progress,0);
      c.strokeStyle='#7d2135';c.lineWidth=2;c.stroke(bossWarningArt.chevron);
      c.fillStyle='#ffda91';c.fill(bossWarningArt.chevron);c.restore();
    }
  }


  // 交互、战利品与飘字在同一张高分辨率画布排版。只记本帧屏幕坐标。
  const fieldLabels=(()=>{
    const rows=[],fixed=[],enemies=[];
    // 只记录画面偏移。镜头移动和数字上浮时优先沿用上一帧的空位。
    const offsets=new WeakMap(),rapidHits=new WeakSet();
    let frame=0;
    function follow(key,x,y){
      const prev=offsets.get(key);
      return prev?.frame===frame-1?{x:x+prev.dx,y:y+prev.dy}:null;
    }
    function remember(key,x,y,r){offsets.set(key,{frame,dx:r.x-x,dy:r.y-y})}
    function begin(){frame++;rows.length=fixed.length=enemies.length=0}
    function enemy(e,x,y){
      if(e.kind!=='boss')enemies.push({e,x,y});
    }
    function reserve(x,y,w,h){fixed.push({x,y,w,h})}
    function hint(text,x,y,col,kind='hint',progress){
      rows.push({text,x,y,col,kind,progress});
    }
    function groundLabel(gl,item,x,floor){
      // 只锚定脚点，避免铭牌跟着图标上下浮动。物品逐件保留名称、估值与丢弃状态。
      rows.push({kind:'loot',owner:gl,text:item.name,price:compact(item.value)+'金',col:RARITY_COLORS[item.rarity],
        x,y:floor+13,floor,dropped:gl.noAuto,rare:item.isBigRed||item.rarity==='gold',red:item.isBigRed});
    }
    function draw(c,W,H,top,bottom,toSX,toSY,hits,notes){
      const px=toSX(B.px),py=toSY(B.py);
      // 帽尖、披风与持剑侧，独立于受击箱。角色、施法警告和操作区始终留空。
      reserve(px,py-40,86,84);
      reserve(px+43*B.faceDir,py-47,48,76);
      if(B.ally)reserve(toSX(B.ally.x),toSY(B.ally.y)-42,70,96);
      for(const r of moonlitGallery.monsterPlates)fixed.push(r);
      for(const tr of B.traps){
        const x=toSX(tr.x),y=toSY(tr.y);
        if(tr.kind==='dragon_vent'){
          if(tr.phase>tr.cycle-2.35)reserve(x,y-56,58,132);
          else reserve(x,y-6,64,20);
        }
        if(tr.kind==='thorns'&&tr.state==='arming')reserve(x,y-10,74,40);
        if(tr.kind==='watcher_eye'&&tr.alertCd<=0)reserve(x+Math.sin(tr.angle)*95,y,72,27);
      }
      for(const e of B.enemies){
        const x=toSX(e.x),y=toSY(e.y);
        if(e.kind==='boss'){
          reserve(x,y-76,90,112);
          if(e.castTimer>0&&e.castKind==='shockwave'){
            for(const sign of [-1,1])reserve(x,y+sign*shockwaveHalfHeight,2*shockwaveRadius(e.phase),5);
          }
        }else if(e.kind==='hunter')reserve(x,y-47,55,84);
      }
      const blocks=fixed.filter(b=>b.x+b.w/2>0&&b.x-b.w/2<W&&b.y+b.h/2>top&&b.y-b.h/2<bottom);
      const seek=(x,y,w,h,minY=top)=>w>W-8?null:damagePosition(x,y,w,h,W,minY,bottom,blocks);
      function panel(r,edge){
        c.beginPath();c.roundRect(r.x-r.w/2+2,r.y-r.h/2+1.5,r.w-4,r.h-3,6);
        c.fillStyle='#171224eb';c.fill();c.lineWidth=1;c.strokeStyle=edge;c.stroke();
      }
      function ink(text,x,y,col){
        c.lineWidth=3;c.strokeStyle='#100c1cec';c.strokeText(text,x,y);
        c.fillStyle=col;c.fillText(text,x,y);
      }
      function stamp(row){
        const {text,col,x,kind,price,progress}=row;
        const y=row.y;
        const action=kind==='action',item=kind==='loot',bar=progress!=null;
        const passive=kind==='hint'||kind==='shaft';
        if(x<-12||x>W+12||y<-20||y>H+28)return;
        if(passive&&(y<top-5||y>bottom+5))return;
        c.font=galleryFont(12,650);
        const tw=Math.ceil(c.measureText(text).width);
        const pw=item?Math.ceil(c.measureText(price).width):0;
        const extra=action?34:item?pw+(row.dropped?64:26):bar?64:passive?8:17;
        const w=tw+extra,h=passive?18:item?21:22;
        // 铭牌优先用平台下方的空隙。下方是操作区时才向上排。
        let r;
        if(item){
          const anchor=follow(row.owner,x,y);
          if(anchor)r=seek(anchor.x,anchor.y,w,h);
          if(!r||Math.abs(r.y-row.floor)>150||Math.abs(r.x-x)>120){
            r=seek(x,y,w,h,Math.max(top,row.floor+2))||seek(x,row.floor-95,w,h);
          }
          if(r)remember(row.owner,x,y,r);
        }else r=seek(x,y,w,h);
        if(!r)return;
        const dx=Math.abs(x-r.x),dy=Math.abs(y-r.y);
        if(passive&&(dx>44||dy>36))return;
        blocks.push(r);
        if(passive){ink(text,r.x,r.y,col);return}
        const left=r.x-w/2;
        panel(r,item?col+'a8':action?'#e7b875':col+'85');
        if(action){
          c.fillStyle='#efc482';c.beginPath();c.roundRect(left+5,r.y-7,15,14,4);c.fill();
          c.fillStyle='#382031';c.fillText('E',left+12.5,r.y);
          c.fillStyle=col;c.fillText(text,r.x+8,r.y);
        }else if(item){
          c.fillStyle=col;c.beginPath();
          if(row.rare){
            c.moveTo(left+6,r.y-6);c.lineTo(left+10,r.y);c.lineTo(left+6,r.y+6);c.lineTo(left+2,r.y);c.closePath();
            c.strokeStyle='#ffdfa4';c.lineWidth=.9;c.stroke();
          }else c.roundRect(left+5,r.y-5,3,10,1.5);
          c.fill();
          c.fillStyle=row.rare?'#fff1d1':'#f1e7ec';c.fillText(text,left+12+tw/2,r.y);
          c.fillStyle='#ffda94';c.fillText(price,left+tw+18+pw/2,r.y);
          if(row.dropped){c.fillStyle='#cebed5';c.fillText('已丢弃',left+w-26,r.y)}
        }else if(bar){
          c.fillStyle='#ffedce';c.fillText(text,left+8+tw/2,r.y);
          c.fillStyle='#524456';c.fillRect(left+tw+13,r.y-2,44,4);
          c.fillStyle=col;c.fillRect(left+tw+13,r.y-2,44*progress,4);
        }else{
          c.fillStyle=col;c.fillText(text,r.x,r.y);
        }
      }
      // 血条按原画头顶定位。相邻同种怪只标一次名字，血量仍逐只绘制。
      function drawPlates(){
        const named=[];
        c.font=galleryFont(12,700);
        for(const {e,x,y} of enemies){
          if(x<-8||x>W+8||y<top-10||y>bottom+6)continue;
          const normal=e.kind==='normal',elite=e.kind==='elite',hunter=e.kind==='hunter';
          const accent=elite?'#ffcd7c':hunter?'#ff938b':e.col;
          const name=normal?'':plain(e.name);
          const show=name&&!named.some(p=>p.name===name&&Math.abs(x-p.x)<114&&Math.abs(y-p.y)<60);
          const length=normal?32:elite||hunter?50:40;
          // 优先保持血条水平对应原怪物，拥挤时先退为单条，再寻找更窄的空位。
          let pos,caption,span;
          for(const withName of show?[true,false]:[false]){
            const width=withName?Math.max(length+8,Math.ceil(c.measureText(name).width)+8):length+6;
            const height=withName?25:10;
            const r=seek(x,y-(withName?8:1),width,height);
            if(!r||Math.abs(r.x-x)>23||Math.abs(r.y-y)>40||r.y+height/2>y+11)continue;
            pos=r;caption=withName;span=length;break;
          }
          if(!pos){
            const r=seek(x,y,30,8);
            if(!r||Math.abs(r.x-x)>26||Math.abs(r.y-y)>45||r.y>y+8)continue;
            pos=r;span=24;
          }
          blocks.push(pos);
          const barY=pos.y+(caption?7:0),left=pos.x-span/2;
          if(caption){
            named.push({name,x,y});
            ink(name,pos.x,pos.y-5,accent);
          }
          const hp=Math.min(1,Math.max(0,e.hp/e.maxHp));
          c.beginPath();c.roundRect(left-1,barY-3,span+2,6,3);
          c.fillStyle='#140d20';c.fill();
          c.lineWidth=1;c.strokeStyle=elite?'#c89d62':hunter?'#c97666':'#806477';c.stroke();
          if(hp>0){
            c.beginPath();c.roundRect(left,barY-2,span*hp,4,2);
            c.fillStyle=e.kind==='variant'?'#4cc591':'#e54754';c.fill();
            c.fillStyle=e.kind==='variant'?'#aff5bf':'#ff9d82';c.fillRect(left+1,barY-2,Math.max(0,span*hp-2),1);
          }
        }
      }

      // 先固定交互和掉落。伤害保留事件的每个数值和颜色，普通数字让位给暴击。
      const order={action:0,progress:1,risk:2,loot:3,gate:4,hint:5,shaft:6};
      rows.sort((a,b)=>order[a.kind]-order[b.kind]||Number(!!b.red)-Number(!!a.red)||Number(!!b.rare)-Number(!!a.rare));
      for(const row of rows)if(order[row.kind]<4)stamp(row);
      drawPlates();
      // 只合并同一帧收下的同种物品。用原飘字的生命周期和位置，不延长提示。
      const gains=[];
      for(const note of notes){
        const {f}=note,gl=moonlitGallery.picked(f);
        if(!gl)continue;
        const prev=gains.find(g=>g.item.id===gl.lootId&&g.f.life===f.life);
        if(prev)prev.count++;
        else gains.push({...note,item:byLoot(gl.lootId),count:1});
      }
      gains.sort((a,b)=>b.item.value-a.item.value);
      for(const {f,x,y,item,count} of gains){
        const rare=item.isBigRed||item.rarity==='gold';
        const text='+'+item.name+(count>1?' ×'+count:'');
        c.font=galleryFont(rare?14:12,750);
        const w=Math.ceil(c.measureText(text).width)+32;
        const anchor=follow(f,x,y-23)||{x,y:y-23};
        const r=seek(anchor.x,anchor.y,w,23);
        if(!r)continue;
        remember(f,x,y-23,r);blocks.push(r);
        const left=r.x-w/2;
        c.save();c.globalAlpha=Math.min(1,f.life*4);
        const band=c.createLinearGradient(left,0,left+w,0);
        band.addColorStop(0,'#170f2300');band.addColorStop(.15,'#160f23ed');
        band.addColorStop(.82,'#160f23dc');band.addColorStop(1,'#160f2300');
        c.fillStyle=band;c.fillRect(left,r.y-10,w,20);
        loot(c,item,left+12,r.y,20);
        ink(text,r.x+9,r.y,item.isBigRed?'#ff9293':f.col);
        c.restore();
      }
      for(const row of rows)if(row.kind==='gate')stamp(row);
      const dense=hits.length>5||W<330;
      // 只缩短密集连击的尾段。已淡出的数字不因同屏数量下降而重新变亮。
      if(hits.length>12)for(const {f} of hits){
        if(/^(?:💥)?\d+!?$/u.test(f.text))rapidHits.add(f);
      }
      hits.sort((a,b)=>Number(b.f.text.startsWith('💥'))-Number(a.f.text.startsWith('💥')));
      for(const {f,x,y} of [...hits,...notes]){
        if(f.text==='✦二段跳'||f.text==='⚡暗影翻滚!')continue;
        if(B.bulletTime>0&&/影刃突袭|千刃影舞|星界瞬步/.test(f.text))continue;
        if(moonlitGallery.picked(f)||f.text.startsWith('☠️深渊血咒·杀'))continue;
        // 转阶段与破盾已在领主栏显示，保留实际生命、护盾伤害数字。
        if(f.text.startsWith('🔥 P2狂暴')||f.text.startsWith('💥护盾崩碎'))continue;
        // 波次移至守圈提示。最后一波出现的剩余时间会随撤离加速改变。
        if(f.text.includes('伏击第')||f.text.includes('最终截杀'))continue;
        if(f.text.includes('秘隐暗室开启')&&$('toast').classList.contains('show')&&$('toast').textContent.includes('密室已开启'))continue;
        const hit=isDamageNumber(f),crit=f.text.startsWith('💥')&&hit;
        const rapid=rapidHits.has(f);
        const alpha=rapid?Math.min(1,(f.life-.28)*4.5):Math.min(1,f.life*1.8);
        if(alpha<=0)continue;
        const text=f.text.startsWith('⚡完美闪避')?'完美闪避':rapid&&crit?f.text.slice('💥'.length):
          hit&&!crit?plain(f.text).replace(/^护盾 -/,'盾 −').replace(/^-/,'−'):plain(f.text).replace(/[!！]$/,'');
        if(!text)continue;
        const anchor=follow(f,x,y-10)||{x,y:y-10};
        let size=rapid?(crit?15:13):crit?(dense?17:20):hit?(dense?14:16):12;
        let r;
        for(;size>=(hit?13:12);size--){
          c.font=galleryFont(size,crit?850:700);
          const w=Math.ceil(c.measureText(text).width)+7;
          r=seek(anchor.x,anchor.y,w,size+5);
          if(r)break;
        }
        if(!r)continue;
        remember(f,x,y-10,r);
        blocks.push(r);
        c.globalAlpha=alpha;
        ink(text,r.x,r.y,f.col);
      }
      c.globalAlpha=1;
      for(const row of rows)if(order[row.kind]>=5)stamp(row);
    }
    return {begin,enemy,reserve,hint,loot:groundLabel,draw,get pending(){return rows.length>0||enemies.length>0}};
  })();


  // 读条与脚下门环共用战斗时钟。普通星门看横纵距离，伏击看实际守圈半径。
  function atGate(g){
    return Math.abs(B.px-g.x)<58&&Math.abs(B.py-g.y)<=36;
  }
  function gateArt(c,g,ambush,rise){
    // 画在角色身后。横向落脚范围固定，伏击时保留原来的 122 像素红圈。
    const awake=B.gateCharged,still=reduced.matches||B.ended;
    const channel=!B.ended&&B.extractProg>0&&(ambush||(!B.ambush?.active&&atGate(g)));
    const duration=ambush?B.ambush.duration:B.ch.extractSec/B.extractSpd;
    const t=still?0:B.heroFx.clock;
    const pressing=channel&&(!ambush||Math.hypot(B.px-g.x,B.py-g.y)<=122);
    const remaining=duration-B.extractProg,final=pressing&&remaining<=2;
    const beat=still?0:pressing?Math.pow((1+Math.cos(remaining*Math.PI*2))/2,4):.25+.2*Math.sin(t*2);
    const color=ambush?'#ff6b64':!awake?'#9386b6':final?'#ffcb66':'#7df4df';
    const rx=ambush?35:58,pi=Math.PI;
    c.lineCap='round';
    c.beginPath();c.ellipse(0,-2,rx,8,0,0,2*pi);
    c.fillStyle=color+(awake?'26':'11');c.fill();
    c.strokeStyle='#100e23cf';c.lineWidth=3;c.stroke();
    c.strokeStyle=color+(awake?'e0':'88');c.lineWidth=1.2;c.stroke();
    if(!awake)return;
    const glow=c.createRadialGradient(0,-16,2,0,-16,55);
    glow.addColorStop(0,color+'88');glow.addColorStop(1,color+'00');
    c.globalAlpha=rise*(.46+beat*.36);c.fillStyle=glow;c.fillRect(-55,-71,110,110);
    c.globalAlpha=1;
    for(const side of [-1,1]){
      c.save();c.scale(side,1);
      c.beginPath();c.moveTo(rx-4,-2);c.lineTo(rx,-6);c.lineTo(rx+3,-2);c.lineTo(rx,2);c.closePath();
      c.fillStyle=pressing?'#ffe9a0':color;c.fill();
      if(pressing){
        // 两道金边从落脚点两端沿拱门向上合拢，末两秒加强边缘亮度。
        const u=B.extractProg/duration;
        c.beginPath();c.moveTo(rx-3,-3);
        c.bezierCurveTo(39,-16,56,-61,0,-86);
        c.setLineDash([109*u,130]);c.strokeStyle=color+'52';c.lineWidth=4+beat*2;c.stroke();
        c.strokeStyle=final?'#fff4c6':'#ffdd96';c.lineWidth=1.2;c.stroke();
        c.setLineDash([]);
      }
      if(!still&&!combatArt.busy){
        const count=pressing?3:1;
        for(let i=0;i<count;i++){
          const k=((pressing?B.extractProg*.85:t*.34)+i/count+(side+1)*.12)%1;
          const x=pressing?45-17*k:22+4*Math.sin(5*k);
          c.globalAlpha=rise*Math.sin(k*pi)*.86;
          c.fillStyle=pressing?'#ffdb85':color;
          c.beginPath();c.moveTo(x,-6-54*k);c.lineTo(x+1.6,-9-54*k);
          c.lineTo(x,-12-54*k);c.lineTo(x-1.6,-9-54*k);c.fill();
        }
      }
      c.restore();
    }
  }
  function banner(el){
    const ambush=B.ambush?.active,scroll=B.escapeTimer>0;
    if(!scroll&&(B.arenaTrial||(!ambush&&!B.extractProg))){
      el.classList.remove('returning','danger','receding','final-beat');
      el.style.color='#ffaaa1';
      el.textContent=B.arenaTrial?`试炼 ${B.arenaTrial.wave}/3　坚守 ${seconds(B.arenaTrial.timer)}`:'';
      return;
    }
    const duration=ambush?B.ambush.duration:B.ch.extractSec/B.extractSpd;
    const inside=ambush?Math.hypot(B.px-B.ambush.gateX,B.py-B.ambush.gateY)<=122:
      B.gateCharged&&B.bag.items.length>0&&B.extractGates.some(atGate);
    // 卷轴与星门同时生效时，只显示先完成的撤离途径。
    const useScroll=scroll&&(!inside||B.escapeTimer<=duration-B.extractProg);
    const back=!inside&&!useScroll;
    const left=useScroll?B.escapeTimer:duration-B.extractProg;
    const wave=ambush?['星门伏击','伏击 1/3','精英伏击 2/3','最后一波'][B.ambush.wavesSpawned]:'';
    const label=useScroll?(ambush?'伏击中 · 卷轴撤离':'归途卷轴 · 撤离'):
      back?(ambush?(B.extractProg?'回到红圈 · 进度回退':'回到红圈 · 重新守圈'):'返回星门 · 进度回退'):
      ambush?wave+' · 守住红圈':'星门撤离 · 留在圈内';
    if(!el.firstElementChild){
      el.style.color='';
      el.classList.add('returning');
      el.innerHTML='<span></span><b></b><i aria-hidden="true"></i>';
    }
    el.classList.toggle('danger',!!ambush);
    el.classList.toggle('receding',back);
    el.classList.toggle('final-beat',!back&&left<=2);
    const [title,readout,track]=el.children;
    const time=seconds(left);
    if(title.textContent!==label)title.textContent=label;
    if(readout.textContent!==time)readout.textContent=time;
    const heat=!reduced.matches&&!back&&left<=2?(1+Math.cos(left*Math.PI*2))/2:0;
    el.style.setProperty('--heat',heat.toFixed(2));
    track.style.width=(100*(useScroll?1-left/2.5:B.extractProg/duration))+'%';
  }
  function compass(el,gate,d,arrow,meters,carry){
    const active=B.ambush?.active;
    const near=active&&Math.hypot(B.px-B.ambush.gateX,B.py-B.ambush.gateY)<=220;
    el.style.color=near?'#ffe2a2':B.gateCharged?'#9ee8d3':'#d8d4e2';
    el.textContent=!B.gateCharged?`石碑 ${B.wildRunesLit||0}/2 或击败精英唤醒星门`:
      near?B.ambush.gateName: d>=75?`${gate.name}　${arrow} ${meters} 米`:
      !B.bag.items.length?'拾取战利品后可撤离': B.extractProg>0?gate.name:
      carry.count?'携大红撤离会触发伏击':'站进星门光圈撤离';
  }
  function tutorial(el,bossVisible){
    const step=SAVE.onboardingStep;
    const enabled=!bossVisible&&!SAVE.onboardingDismissed&&step>=1&&step<=3&&!B.ambush?.active&&!B.extractProg&&!B.escapeTimer&&!B.arenaTrial;
    const key=enabled?String(step):'off';
    const guideBag=enabled&&step===2, guideMap=enabled&&step===3;
    $('bag-float-btn').classList.toggle('help-action',guideBag);
    $('minimap-box').classList.toggle('help-action',guideMap);
    if(el.dataset.step===key && (!enabled || el.style.display!=='none'))return;
    el.dataset.step=key;
    el.style.display=enabled?'flex':'none';
    if(!enabled){el.replaceChildren();return;}
    const text=['','靠近黄金圣匣，自动开匣','打开背包，查看魔匣保护的物品','点地图传回入口，从星门撤离'][step];
    el.innerHTML=`<span>${text}</span><button onclick="dismissOnboarding()">跳过</button>`;
  }
  function bloodline(el){
    const k=B.bloodlineKey;
    if(k==='exp')el.textContent=`星弹 ${B.blArcaneHits||0}/${B.blCards?.blc_arcane_1?3:5}`;
    else if(k==='extract_shield')el.textContent=B.blPaladinShield?'护盾就绪':'护盾 '+seconds(B.blPaladinCd);
    else if(k==='chest_speed')el.textContent=B.blShadowHaste>0?'疾风 '+seconds(B.blShadowHaste):B.stealth>0?'隐身 '+seconds(B.stealth):'翻滚隐身';
    else if(k==='greed_fortune')el.textContent='雷达 '+seconds(B.blRadarTimer);
    else if(k==='elite_heal'){
      const step=B.blCards?.blc_crimson_2?2:3;
      el.textContent=B.blFuryStacks>0?`血怒 ${B.blFuryStacks}/${B.blCards?.blc_crimson_1?8:5} 攻击+${B.blFuryStacks*6}%`:`血斩 ${(B.blCrimsonKills||0)%step}/${step}`;
    }
    else el.textContent=B.blCards?.blc_astral_1?'双星陨落':'二段跳陨星';
  }
  function status(el,carry){
    if(el.style.display==='none')return;
    if(B.curseKillsLeft>0)el.textContent=`血咒 · 无伤击杀 ${B.curseKillsLeft} 只，受击即死`;
    else if(B.biomeEventActive>0&&B.biomeEventKind || B.curseBuffTimer>0)
      el.textContent=plain(el.textContent).replace(/\(\d+s\)/,' '+Math.ceil(B.biomeEventActive>0?B.biomeEventActive:B.curseBuffTimer)+' 秒');
    else if(carry.count) {
      if(B.ambush?.active)el.style.display='none';
      else el.textContent='携带大红 · '+carry.labels.slice(0,2).join('　');
    } else el.textContent=plain(el.textContent);
  }
  return {academy,forge,forgeArt,growth,fusion,weaponSlot,synergyNotice,smelting,warehouse,appraisalReceipt,alchemy,safeExpansion,hall,stage,loot,full,compact,seconds,guide,companion,dungeonMap,mapLabels,bagDescription,result,plain,polish,toast,mechanismNotice,icon,fieldLabels,combatArt,bossArt,bossSummary,castWarning,lungeLane,volley,gateArt,banner,compass,tutorial,bloodline,status};
})();
