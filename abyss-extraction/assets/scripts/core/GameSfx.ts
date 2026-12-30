// Web Mobile 短音效。整场复用一个上下文，不占战斗随机序列或修改存档。
let context:AudioContext|undefined;
let bus:GainNode|undefined;
let enabled=true;
let lastHit=-1;

function unlock() {
    if(!enabled||typeof AudioContext==='undefined')return;
    try {
        if(!context){
            context=new AudioContext();
            bus=context.createGain();
            bus.connect(context.destination);
        }
        if(context.state==='suspended')void context.resume().catch(()=>{});
    } catch { /* 系统不支持时保留无声操作 */ }
}

function tone(freq:number,duration:number,wave:OscillatorType,volume:number,end:number,delay=0) {
    if(!enabled||!context||!bus||context.state!=='running')return;
    const t=context.currentTime+delay;
    const oscillator=context.createOscillator(),gain=context.createGain();
    oscillator.type=wave;
    oscillator.frequency.setValueAtTime(freq,t);
    oscillator.frequency.exponentialRampToValueAtTime(end,t+duration);
    gain.gain.setValueAtTime(volume,t);
    gain.gain.exponentialRampToValueAtTime(.001,t+duration);
    oscillator.connect(gain);
    gain.connect(bus);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect()};
    oscillator.start(t);
    oscillator.stop(t+duration);
}

export const GameSfx={
    unlock,
    get enabled(){return enabled},
    toggle(){
        enabled=!enabled;
        unlock();
        if(bus)bus.gain.value=enabled?1:0;
    },
    hit(){
        if(!context||context.currentTime-lastHit<.045)return;
        lastHit=context.currentTime;
        tone(220+34*Math.sin(lastHit*31),.06,'sawtooth',.03,70);
    },
    wardHit(){tone(310,.09,'sine',.045,130)},
    wardCast(){tone(420,.14,'sine',.06,760)},
    warp(){tone(260,.24,'sine',.07,880)},
    trapWarn(){tone(240,.15,'sawtooth',.055,420)},
    shoot(){tone(540,.06,'triangle',.025,250)},
    loot(){tone(660,.1,'sine',.07,990)},
    bigRed(){
        tone(130,.45,'sawtooth',.12,50);
        tone(520,.35,'triangle',.1,880,.09);
        tone(780,.45,'sine',.11,1170,.19);
    },
    fusion(){
        tone(95,.75,'sawtooth',.12,240);
        tone(65,.9,'sawtooth',.16,36,.68);
        tone(220,.85,'triangle',.1,220,.68);
        tone(330,.85,'triangle',.09,330,.68);
        tone(440,1,'sine',.11,880,.68);
        tone(659,.65,'sine',.09,987,1.15);
    },
    levelUp(){[440,554,659,880].forEach((f,i)=>tone(f,.14,'triangle',.06,f,i*.06))},
    extract(){[523,659,784,1046].forEach((f,i)=>tone(f,.24,'sine',.09,f,i*.09))}
};
