"use strict";
/* Dawn Market Angler — fill the stall orders before the tide turns.
   A complete fishing game: floating dawn market, stall order tickets,
   a tide clock that moves fish between depth layers, cast power +
   depth choice, bite timing, and a reel-tension fight where the line
   can snap. Static files, no network, keyboard + mouse, WebAudio. */

/* ---------------- data ---------------- */
const LAYERS = [
  { name: "Shallows", hint: "sardines · mullet · emberfin" },
  { name: "Mid-water", hint: "bream · mackerel · tide runners" },
  { name: "Deep channel", hint: "catfish · moon eels · legends" },
];
/* name, layer, rarity, kg range, coins/kg, legal kg, fight 1-5, colors, shape */
const SPECIES = [
  { name:"Lantern Sardine", layer:0, rarity:"common",    w:[0.15,0.55], price:28,  legal:0.21, fight:1, c1:"#bfe3ee", c2:"#4d8fa8", shape:"slim" },
  { name:"Market Mullet",   layer:0, rarity:"common",    w:[0.4,1.3],   price:26,  legal:0.52,  fight:2, c1:"#cfd8c2", c2:"#6d8560", shape:"round" },
  { name:"Emberfin",        layer:0, rarity:"uncommon",  w:[0.5,1.7],   price:60, legal:0.68,  fight:3, c1:"#ffb03a", c2:"#e4572e", shape:"round" },
  { name:"Dawn Kitefish",   layer:0, rarity:"rare",      w:[0.8,2.5],   price:105, legal:1.0,  fight:4, c1:"#ffd98a", c2:"#d97706", shape:"kite" },
  { name:"Copper Bream",    layer:1, rarity:"common",    w:[0.6,1.9],   price:32,  legal:0.78,  fight:2, c1:"#e8b07d", c2:"#a8642e", shape:"round" },
  { name:"Lantern Mackerel",layer:1, rarity:"uncommon",  w:[0.7,2.3],   price:64, legal:0.95,  fight:3, c1:"#8fd0c9", c2:"#0e7a5f", shape:"slim" },
  { name:"Pearl Perch",     layer:1, rarity:"uncommon",  w:[0.5,1.6],   price:62, legal:0.65, fight:2, c1:"#f2e6f5", c2:"#9b6bc9", shape:"round" },
  { name:"Tide Runner",     layer:1, rarity:"rare",      w:[1.0,3.2],   price:115, legal:1.4,  fight:5, c1:"#7fc8e8", c2:"#2563eb", shape:"slim" },
  { name:"Velvet Catfish",  layer:2, rarity:"common",    w:[1.5,4.6],   price:34,  legal:1.95,  fight:4, c1:"#8d7fb8", c2:"#4c3f7d", shape:"cat" },
  { name:"Moon Eel",        layer:2, rarity:"uncommon",  w:[0.8,2.7],   price:68, legal:0.95,  fight:3, c1:"#dfe9f5", c2:"#5b7a9e", shape:"eel" },
  { name:"Pearlback Sturgeon",layer:2,rarity:"rare",     w:[2.0,6.0],   price:110, legal:2.6,  fight:5, c1:"#e6ddc8", c2:"#8a7a4d", shape:"slim" },
  { name:"Golden River Dragon",layer:2,rarity:"legendary",w:[3.0,8.0],  price:260, legal:3.2,  fight:5, c1:"#ffe27a", c2:"#d97706", shape:"dragon" },
];
const STALLS = ["Sari's Grill Stall","Old Bimo's Soup Boat","The Twins' Fry-Up","Auntie Lala's Curry Raft",
  "Pak Rudi's Satay Skiff","Mina's Noodle Pontoon","The Lantern Canteen","Dewi's Dawn Diner"];
const BAITS = {
  worm:  { name:"River Worms",    price:3,  desc:"Reliable. Ordinary fish, ordinary mornings." },
  shrimp:{ name:"Pink Shrimp",    price:12, desc:"Uncommon & rare fish bite far more often." },
  glow:  { name:"Glow Plankton",  price:25, desc:"Deep legends cannot resist the light." },
};
const SHOP = [
  { id:"worm",   name:"River Worms ×5",  price:12,  desc:"Five casts of trusty bait." },
  { id:"shrimp", name:"Pink Shrimp ×3",  price:30,  desc:"Uncommon & rare fish bite far more often." },
  { id:"glow",   name:"Glow Plankton ×2",price:44,  desc:"For deep water and legendary appetites." },
  { id:"line",   name:"Braided Line",    price:130, desc:"Tension can climb much higher before snapping." },
  { id:"hook",   name:"Sharp Hook",      price:95,  desc:"A longer bite window — fewer stolen baits." },
  { id:"lantern",name:"Market Lantern",  price:80,  desc:"Stalls trust you: order bonuses +25%." },
];
const DAY_START = 270, DAY_END = 750, GOAL = 1000; /* 04:30 → 12:30 */
const TIDES = [
  { name:"Low tide",   level:16,  shift:1,  bite:0.85, note:"fish sulk deep" },
  { name:"Rising tide",level:2,   shift:-1, bite:1.25, note:"fish rise to feed" },
  { name:"High tide",  level:-12, shift:-1, bite:1.1,  note:"the shallows are alive" },
  { name:"Falling tide",level:4,  shift:1,  bite:1.0,  note:"fish drift back down" },
];

/* ---------------- rng / helpers ---------------- */
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const $ = (s,el)=> (el||document).querySelector(s);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const fmtTime=m=>{const h=Math.floor(m/60),mm=Math.floor(m%60);return String(h).padStart(2,"0")+":"+String(mm).padStart(2,"0");};
const params=new URLSearchParams(location.search);

/* ---------------- state ---------------- */
let S=null;
function newGame(seed){
  S={
    seed, rng:mulberry32(seed), minutes:DAY_START, coins:50, earned:0,
    caught:0, released:0, snapped:0, stolen:0, ordersDone:0, rep:0,
    bait:{worm:12,shrimp:2,glow:0}, baitSel:"worm",
    lineLvl:0, hookLvl:0, lantern:false,
    crate:[], orders:[], log:[], best:null,
    phase:"title", depth:0, power:0, powerDir:1, holding:false,
    bobber:null, fish:null, tension:0, dist:0, waitT:0, biteT:0,
    surgeT:0, surgePhase:"calm", surgeClock:0, paused:false, muted:false,
    toast:"", toastT:0, splash:[], shake:0, t:0, over:null, shopFrom:"idle",
  };
  for(let i=0;i<3;i++) spawnOrder(true);
  log("Dawn breaks over the floating market. The stalls are hungry.","gold");
  log("Fill order tickets before their deadlines — earn "+GOAL+" coins by 12:30.");
  return S;
}
function tide(){ return TIDES[Math.floor((S.minutes-DAY_START)/120)%4]; }
function log(msg,cls){ S.log.unshift({msg,cls:cls||""}); if(S.log.length>40)S.log.pop(); }
function toast(msg){ S.toast=msg; S.toastT=2.6; const el=$("#toast"); if(el){el.textContent=msg;el.classList.add("show");} }

/* ---------------- orders ---------------- */
function spawnOrder(first){
  if(S.minutes>DAY_END-70) return;
  const pool=SPECIES.filter(s=>s.rarity==="common"||s.rarity==="uncommon"||(s.rarity==="rare"&&S.rng()<0.4));
  const sp=pool[Math.floor(S.rng()*pool.length)];
  const qty=sp.rarity==="rare"?1:sp.rarity==="uncommon"?2:(S.rng()<0.5?2:3);
  const stall=STALLS[Math.floor(S.rng()*STALLS.length)];
  const hours=first?2.5+S.rng()*1.5:2+S.rng()*2;
  const deadline=Math.min(DAY_END-15, S.minutes+hours*60);
  const est=(sp.w[0]+sp.w[1])/2*sp.price*qty;
  const bonus=Math.round(est*0.9)+35;
  S.orders.push({stall,species:sp.name,qty,got:0,deadline,bonus,state:"open",fishValue:0});
}
function orderFor(name){ return S.orders.find(o=>o.state==="open"&&o.species===name&&o.got<o.qty); }

/* ---------------- fish generation ---------------- */
function pickSpecies(){
  const td=tide();
  const weights=SPECIES.map(sp=>{
    /* effective layer after tide shift */
    const eff=clamp(sp.layer+td.shift,0,2);
    let w={common:100,uncommon:34,rare:6,legendary:0.8}[sp.rarity];
    const d=Math.abs(eff-S.depth);
    w*= d===0?1 : d===1?0.16 : 0.03;
    if(S.baitSel==="shrimp"&&(sp.rarity==="uncommon"||sp.rarity==="rare")) w*=2.0;
    if(S.baitSel==="glow"){ if(sp.rarity==="legendary")w*=6; else if(sp.rarity==="rare")w*=2.2; }
    if(S.power>72&&(sp.rarity==="rare"||sp.rarity==="legendary")) w*=1.5; /* far casts */
    if(S.power<28&&sp.rarity==="common") w*=1.5;                            /* near casts */
    if(orderFor(sp.name)) w*=3.2; /* you fish where the tickets point */
    return w;
  });
  let sum=weights.reduce((a,b)=>a+b,0), r=S.rng()*sum;
  for(let i=0;i<SPECIES.length;i++){ r-=weights[i]; if(r<=0) return SPECIES[i]; }
  return SPECIES[0];
}
function makeFish(){
  const sp=pickSpecies();
  const kg=+(sp.w[0]+Math.pow(S.rng(),1.25)*(sp.w[1]-sp.w[0])).toFixed(2);
  const value=Math.max(4,Math.round(kg*sp.price*(1+S.rep*0.01)));
  return {sp,kg,value,undersized:kg<sp.legal};
}

/* ---------------- core actions ---------------- */
function press(){
  if(!S||S.paused) return;
  if(S.phase==="idle"){
    if(S.bait[S.baitSel]<=0){ toast("No "+BAITS[S.baitSel].name+" left — visit the shop (B)"); blip(180,.15,"square"); return; }
    S.phase="charging"; S.power=0; S.powerDir=1; S.holding=true;
  }else if(S.phase==="waiting"){
    reelInEmpty();
  }else if(S.phase==="bite"){
    hookFish();
  }else if(S.phase==="reeling"){
    S.holding=true;
  }
  syncUI();
}
function release(){
  if(!S) return;
  if(S.phase==="charging"&&S.holding){ cast(); }
  S.holding=false;
  syncUI();
}
function cast(){
  S.bait[S.baitSel]--;
  const zone=S.power<28?"near":S.power>72?"far":"mid";
  S.bobber={x:0.34+S.power/100*0.58, zone};
  S.phase="waiting";
  const td=tide();
  S.waitT=(3.2+S.rng()*5.0)/(td.bite*(S.baitSel==="worm"?1:1.25));
  S.fish=makeFish();
  blip(520,.12,"sine",900); setTimeout(()=>blip(300,.1,"sine",180),260);
  log("Cast "+zone+" into the "+LAYERS[S.depth].name.toLowerCase()+" ("+BAITS[S.baitSel].name+").");
}
function reelInEmpty(){
  S.phase="idle"; S.bobber=null; S.fish=null;
  log("Reeled in empty. The bait survived.");
  blip(340,.1,"sine",240);
}
function hookFish(){
  S.phase="reeling"; S.tension=18; S.dist=100;
  S.surgePhase="calm"; S.surgeClock=1.4+S.rng()*1.6;
  toast("HOOKED! Hold to reel — ease off when it surges!");
  blip(1180,.09,"square"); setTimeout(()=>blip(1560,.12,"square"),90);
}
function landFish(){
  S.phase="caught"; S.caught++;
  const f=S.fish;
  if(!S.best||f.value>S.best.value) S.best={name:f.sp.name,kg:f.kg,value:f.value};
  splashAt(S.bobber?S.bobber.x:0.6,26);
  [660,880,1100,1320].forEach((f2,i)=>setTimeout(()=>blip(f2,.13,"triangle"),i*85));
  log("Landed a "+f.sp.name+" — "+f.kg.toFixed(2)+" kg, worth "+f.value+" coins.","good");
}
function snapLine(){
  S.phase="idle"; S.snapped++; S.bobber=null;
  toast("SNAP! The "+S.fish.sp.name+" took your line…");
  log("Line snapped on a "+S.fish.sp.name+". Ease off during surges!","bad");
  S.fish=null; S.shake=0.5; blip(140,.3,"sawtooth",60);
}
function keepFish(){
  if(S.phase!=="caught") return;
  const f=S.fish;
  if(f.undersized){
    const fine=15; S.coins=Math.max(0,S.coins-fine); S.rep=Math.max(0,S.rep-1);
    log("Undersized "+f.sp.name+" kept — market fine −"+fine+" coins, reputation −1.","bad");
    toast("Undersized! Fine −"+fine+" coins");
  }
  const ord=orderFor(f.sp.name);
  if(ord){
    ord.got++; ord.fishValue+=f.value;
    if(ord.got>=ord.qty){
      ord.state="done"; S.ordersDone++;
      const bonus=Math.round(ord.bonus*(1+S.rep*0.02)*(S.lantern?1.25:1));
      const pay=ord.fishValue+bonus;
      S.coins+=pay; S.earned+=pay;
      toast("ORDER FILLED! "+ord.stall+" pays "+pay+" coins");
      log("Order filled for "+ord.stall+": fish "+ord.fishValue+" + bonus "+bonus+" = "+pay+" coins.","gold");
      [880,1100,1320,1760].forEach((f2,i)=>setTimeout(()=>blip(f2,.14,"triangle"),i*80));
      setTimeout(()=>{ S.orders=S.orders.filter(o=>o!==ord); spawnOrder(); syncUI(); },900);
    }else{
      log(f.sp.name+" reserved for "+ord.stall+" ("+ord.got+"/"+ord.qty+").","good");
      toast(ord.stall+": "+ord.got+"/"+ord.qty+" "+f.sp.name);
    }
  }else{
    S.crate.push({name:f.sp.name,kg:f.kg,value:f.value});
    toast(f.sp.name+" in the crate ("+f.value+" coins)");
  }
  S.fish=null; S.bobber=null; S.phase="idle"; syncUI();
}
function releaseFish(){
  if(S.phase!=="caught") return;
  const f=S.fish, gain=f.undersized?2:1;
  S.released++; S.rep+=gain;
  log("Released the "+f.sp.name+". The market approves — reputation +"+gain+".","good");
  toast("Released · reputation +"+gain);
  blip(700,.15,"sine",1050);
  S.fish=null; S.bobber=null; S.phase="idle"; syncUI();
}
function sellCrate(){
  if(!S.crate.length||S.phase==="over") return;
  const total=S.crate.reduce((a,c)=>a+c.value,0), n=S.crate.length;
  S.coins+=total; S.earned+=total; S.crate=[];
  toast("Crate sold: +"+total+" coins");
  log("Sold "+n+" fish from the crate for "+total+" coins.","gold");
  blip(990,.1,"square"); setTimeout(()=>blip(1320,.14,"square"),90);
  syncUI();
}
function buy(id){
  const item=SHOP.find(i=>i.id===id); if(!item||S.coins<item.price) return;
  if(id==="line"&&S.lineLvl>0) return;
  if(id==="hook"&&S.hookLvl>0) return;
  if(id==="lantern"&&S.lantern) return;
  S.coins-=item.price;
  if(id==="worm")S.bait.worm+=5;
  if(id==="shrimp")S.bait.shrimp+=3;
  if(id==="glow")S.bait.glow+=2;
  if(id==="line")S.lineLvl=1;
  if(id==="hook")S.hookLvl=1;
  if(id==="lantern")S.lantern=true;
  log("Bought "+item.name+" for "+item.price+" coins.");
  blip(880,.1,"square"); setTimeout(()=>blip(1174,.12,"square"),80);
  syncUI();
}
function endDay(){
  if(S.phase==="over") return;
  const crateValue=S.crate.reduce((a,c)=>a+c.value,0);
  S.coins+=crateValue; S.earned+=crateValue; S.crate=[];
  S.over={crateValue, win:S.earned>=GOAL};
  S.phase="over"; S.bobber=null; S.fish=null;
  log(S.over.win?"The stalls cheer — a legendary morning!":"The tide turned before the goal was met.",
      S.over.win?"gold":"bad");
  if(S.over.win)[660,880,1100,1320,1760].forEach((f,i)=>setTimeout(()=>blip(f,.18,"triangle"),i*110));
  syncUI();
}

/* ---------------- simulation step ---------------- */
function step(dt){
  if(!S||S.paused) return;
  if(S.toastT>0){ S.toastT-=dt; if(S.toastT<=0){const el=$("#toast"); if(el)el.classList.remove("show");} }
  if(S.shake>0)S.shake-=dt;
  S.splash=S.splash.filter(p=>{p.life-=dt;p.y+=p.vy*dt;p.vy+=340*dt;return p.life>0;});
  if(["title","shop","caught","over"].includes(S.phase)) return;
  /* clock: 1 game minute per 0.6 s → an 8-hour morning in ~5 minutes */
  S.minutes+=dt/0.6;
  for(const o of S.orders){
    if(o.state==="open"&&S.minutes>o.deadline){
      o.state="late";
      log(o.stall+" gave up waiting for "+o.species+". Ticket expired.","bad");
      toast("Order expired: "+o.stall);
      setTimeout(()=>{S.orders=S.orders.filter(x=>x!==o);spawnOrder();syncUI();},1200);
    }
  }
  if(S.minutes>=DAY_END){ endDay(); return; }
  if(S.phase==="charging"&&S.holding){
    S.power+=S.powerDir*dt*95;
    if(S.power>=100){S.power=100;S.powerDir=-1;}
    if(S.power<=0){S.power=0;S.powerDir=1;}
  }
  if(S.phase==="waiting"){
    S.waitT-=dt;
    if(S.waitT<=0){
      S.phase="bite"; S.biteT=S.hookLvl?1.35:0.9;
      toast("BITE! Strike now!");
      blip(1400,.08,"square"); setTimeout(()=>blip(1400,.08,"square"),130);
      splashAt(S.bobber.x,10);
    }
  }else if(S.phase==="bite"){
    S.biteT-=dt;
    if(S.biteT<=0){
      S.stolen++; S.phase="idle";
      toast("Too slow — it stole the bait!");
      log("The fish stole your "+BAITS[S.baitSel].name+". Strike faster on the bite.","bad");
      S.bobber=null; S.fish=null; blip(220,.2,"sine",140);
    }
  }else if(S.phase==="reeling"){
    const f=S.fish, fight=f.sp.fight;
    S.surgeClock-=dt;
    if(S.surgeClock<=0){
      if(S.surgePhase==="calm"){S.surgePhase="warn";S.surgeClock=0.55;}
      else if(S.surgePhase==="warn"){S.surgePhase="surge";S.surgeClock=0.85+S.rng()*0.4;blip(196,.25,"sawtooth",130);}
      else{S.surgePhase="calm";S.surgeClock=1.5+S.rng()*1.8;}
    }
    const surging=S.surgePhase==="surge";
    if(S.holding){
      S.dist-=(17-fight*1.7)*(surging?0.35:1)*dt*2.2;
      S.tension+=(15+fight*3.4+(surging?30:0))*dt*(S.lineLvl?0.72:1);
    }else{
      S.tension-=30*dt;
      if(surging)S.dist+=4.5*dt;
    }
    S.tension=clamp(S.tension,0,100); S.dist=clamp(S.dist,0,100);
    if(S.tension>=100){ snapLine(); }
    else if(S.dist<=0){ landFish(); }
  }
}
function splashAt(xFrac,n){
  for(let i=0;i<n;i++)S.splash.push({x:xFrac+(Math.random()-0.5)*0.03,y:0,
    vx:(Math.random()-0.5)*60,vy:-(60+Math.random()*150),life:0.5+Math.random()*0.4});
}

/* ---------------- audio ---------------- */
let AC=null;
function blip(freq,dur,type,slideTo){
  if(!S||S.muted||params.has("shot")||params.has("autotest"))return;
  try{
    AC=AC||new (window.AudioContext||window.webkitAudioContext)();
    const o=AC.createOscillator(),g=AC.createGain();
    o.type=type||"sine";o.frequency.setValueAtTime(freq,AC.currentTime);
    if(slideTo)o.frequency.exponentialRampToValueAtTime(slideTo,AC.currentTime+dur);
    g.gain.setValueAtTime(0.08,AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001,AC.currentTime+dur);
    o.connect(g).connect(AC.destination);o.start();o.stop(AC.currentTime+dur);
  }catch(e){/* audio is decoration */}
}

/* ---------------- DOM ---------------- */
function buildDOM(){
  $("#app").innerHTML=`
  <div id="hud">
    <div class="title">DAWN MARKET ANGLER<small>FILL THE STALL ORDERS</small></div>
    <div class="stat caught"><b id="h-caught">0</b><span>FISH CAUGHT</span></div>
    <div class="stat"><b id="h-coins">50</b><span>COINS</span></div>
    <div class="stat"><b id="h-clock">04:30</b><span id="h-tide">LOW TIDE</span></div>
    <div id="goalwrap">
      <div class="glabel"><span>DAY'S EARNINGS</span><span id="h-goal">0 / ${GOAL}</span></div>
      <div id="goalbar"><div id="goalfill"></div></div>
    </div>
    <button class="hbtn" id="btn-shop">Shop (B)</button>
    <button class="hbtn" id="btn-pause">Pause</button>
    <button class="hbtn" id="btn-mute">Sound</button>
  </div>
  <div id="main">
    <div id="stage">
      <canvas id="scene"></canvas>
      <div id="toast"></div>
      <div id="overlay"></div>
    </div>
    <div id="side">
      <div class="sidehead"><span>STALL ORDER TICKETS</span><span class="rep" id="h-rep">★ reputation 0</span></div>
      <div id="tickets"></div>
      <div id="cratebar">
        <div id="crate"></div>
        <button id="sellbtn">SELL<br>CRATE</button>
      </div>
      <div class="sidehead"><span>DAY LOG</span><span id="h-bait"></span></div>
      <div id="log"></div>
      <div id="controls">
        <div class="depthrow" id="depthrow"></div>
        <div class="depthrow" id="baitrow"></div>
        <button id="actionbtn">HOLD TO CAST</button>
        <div id="hint"></div>
      </div>
    </div>
  </div>`;
  $("#depthrow").innerHTML=LAYERS.map((l,i)=>
    `<button class="dbtn" data-depth="${i}">${["1 · SHALLOWS","2 · MID-WATER","3 · DEEP"][i]}<small>${l.hint}</small></button>`).join("");
  $("#baitrow").innerHTML=Object.keys(BAITS).map(k=>
    `<button class="dbtn" data-bait="${k}">${BAITS[k].name.split(" ")[1]||BAITS[k].name}<small data-baitn="${k}"></small></button>`).join("");
  document.querySelectorAll("[data-depth]").forEach(b=>b.onclick=()=>{S.depth=+b.dataset.depth;syncUI();});
  document.querySelectorAll("[data-bait]").forEach(b=>b.onclick=()=>{S.baitSel=b.dataset.bait;syncUI();});
  $("#sellbtn").onclick=sellCrate;
  $("#btn-shop").onclick=toggleShop;
  $("#btn-pause").onclick=togglePause;
  $("#btn-mute").onclick=()=>{S.muted=!S.muted;syncUI();};
  const ab=$("#actionbtn");
  ab.addEventListener("pointerdown",e=>{e.preventDefault();press();});
  ab.addEventListener("pointerup",e=>{e.preventDefault();release();});
  const cv=$("#scene");
  cv.addEventListener("pointerdown",e=>{e.preventDefault();press();});
  window.addEventListener("pointerup",()=>{if(S&&(S.phase==="charging"||S.phase==="reeling"))release();});
}
function togglePause(){ if(S.phase==="over")return; S.paused=!S.paused; toast(S.paused?"Paused":"Back to the water"); syncUI(); }
function toggleShop(){
  if(S.phase==="shop"){ S.phase=S.shopFrom==="shop"?"idle":S.shopFrom; }
  else if(["idle","waiting"].includes(S.phase)){ S.shopFrom=S.phase; S.phase="shop"; }
  else return;
  syncUI();
}
function ticketHTML(o){
  const pips="●".repeat(o.got)+"○".repeat(Math.max(0,o.qty-o.got));
  const left=Math.max(0,Math.round(o.deadline-S.minutes));
  const stamp=o.state==="done"?'<div class="stamp">FILLED ✓</div>':o.state==="late"?'<div class="stamp" style="color:#999;border-color:#999">EXPIRED</div>':"";
  return `<div class="ticket ${o.state==="done"?"done":o.state==="late"?"late":""}">${stamp}
    <div class="stall">${o.stall}</div>
    <div class="need">${o.qty}× ${o.species}<span class="pips">${pips}</span></div>
    <div class="meta">by <b>${fmtTime(o.deadline)}</b> (${left} min) · bonus <b>+${o.bonus} coins</b></div></div>`;
}
function syncUI(){
  if(!S||!$("#h-caught"))return;
  $("#h-caught").textContent=S.caught;
  $("#h-coins").textContent=S.coins;
  $("#h-clock").textContent=fmtTime(Math.min(S.minutes,DAY_END));
  const td=tide();
  $("#h-tide").textContent=td.name.toUpperCase()+" · "+td.note.toUpperCase();
  $("#h-goal").textContent=S.earned+" / "+GOAL+" coins";
  $("#goalfill").style.width=clamp(S.earned/GOAL*100,0,100)+"%";
  $("#h-rep").textContent="★ reputation "+S.rep;
  $("#h-bait").textContent="bait: "+BAITS[S.baitSel].name+" ×"+S.bait[S.baitSel];
  $("#tickets").innerHTML=S.orders.map(ticketHTML).join("")||'<div class="ticket"><div class="need">No orders right now</div><div class="meta">Sell the crate and keep casting.</div></div>';
  const crateVal=S.crate.reduce((a,c)=>a+c.value,0);
  $("#crate").innerHTML=S.crate.length
    ? `CRATE <b>${S.crate.length} fish · ${crateVal} coins</b><br>${S.crate.slice(-3).map(c=>c.name+" "+c.kg.toFixed(1)+"kg").join(" · ")}`
    : `CRATE <b>empty</b><br>Kept fish that no stall ordered land here.`;
  $("#sellbtn").disabled=!S.crate.length;
  $("#log").innerHTML=S.log.slice(0,14).map(l=>`<div class="${l.cls}">${l.msg}</div>`).join("");
  document.querySelectorAll("[data-depth]").forEach(b=>b.classList.toggle("on",+b.dataset.depth===S.depth));
  document.querySelectorAll("[data-bait]").forEach(b=>b.classList.toggle("on",b.dataset.bait===S.baitSel));
  document.querySelectorAll("[data-baitn]").forEach(el=>el.textContent="×"+S.bait[el.dataset.baitn]+" in the box");
  $("#btn-pause").classList.toggle("on",S.paused);
  $("#btn-pause").textContent=S.paused?"Resume":"Pause";
  $("#btn-mute").classList.toggle("on",S.muted);
  $("#btn-mute").textContent=S.muted?"Muted":"Sound";
  $("#btn-shop").classList.toggle("on",S.phase==="shop");
  const ab=$("#actionbtn"), hint=$("#hint");
  const labels={
    title:["START THE MORNING","Read the tickets, pick a depth, hold to cast."],
    idle:["HOLD TO CAST","Hold <kbd>Space</kbd> / mouse to charge power, release to cast. Far casts find rarer fish."],
    charging:["RELEASE TO CAST!","Power "+Math.round(S.power)+"% — near / mid / far zones change what bites."],
    waiting:["WAITING… (click = reel in)","Watch the bobber. The tide is "+td.name.toLowerCase()+" — "+td.note+"."],
    bite:["STRIKE!","<kbd>Space</kbd> or click NOW, before it steals the bait!"],
    reeling:["HOLD TO REEL","Hold to reel, release to cool the line. Red tension = snapped line."],
    caught:["KEEP OR RELEASE?","<kbd>Enter</kbd> keep · <kbd>X</kbd> release for reputation."],
    shop:["CLOSE SHOP (B)","The market clock waits while you haggle."],
    over:["FISH ANOTHER MORNING (R)","Same seed, new luck — or share ?seed="+S.seed+" with a friend."],
  };
  const L=labels[S.phase]||labels.idle;
  ab.textContent=S.paused?"PAUSED":L[0]; hint.innerHTML=L[1];
  ab.disabled=S.paused||S.phase==="caught";
  renderOverlay();
}
function renderOverlay(){
  const ov=$("#overlay"); if(!ov)return;
  if(S.phase==="title"){
    ov.innerHTML=`<div class="overlay"><div class="card">
      <h1>Dawn Market Angler</h1>
      <p class="big"><b>Fill the stall orders before the tide turns.</b></p>
      <p>It's 04:30 on the floating market. Grill boats and soup rafts pin
      order tickets to your mast — <b>2× Emberfin by 07:00, bonus +90</b> —
      and the tide clock keeps moving the fish between the shallows,
      mid-water and the deep channel.</p>
      <p>Pick a <b>depth</b>, hold to charge your <b>cast</b>, strike on the
      <b>bite</b>, then fight the <b>reel tension</b>: hold to gain line,
      ease off when it surges, or hear the snap. Release undersized fish
      for reputation. Earn <b>${GOAL} coins by 12:30</b>.</p>
      <p><kbd>Space</kbd> cast / strike / reel · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> depth ·
      <kbd>B</kbd> shop · <kbd>P</kbd> pause · <kbd>M</kbd> mute</p>
      <div class="btnrow"><button class="bigbtn" id="ov-start">START FISHING</button></div>
    </div></div>`;
    $("#ov-start").onclick=()=>{S.phase="idle";toast("First tickets are up — good luck, angler!");syncUI();};
  }else if(S.phase==="caught"&&S.fish){
    const f=S.fish, ord=orderFor(f.sp.name);
    ov.innerHTML=`<div class="overlay" style="background:transparent;align-items:flex-end;justify-content:flex-start;padding:16px">
      <div class="card" style="text-align:left;max-width:430px">
      <div class="rarity r-${f.sp.rarity}">${f.sp.rarity.toUpperCase()} · CAUGHT #${S.caught}</div>
      <h2>${f.sp.name}</h2>
      <p class="big"><b>${f.kg.toFixed(2)} kg</b> · worth <b>${f.value} coins</b>
      ${ord?`<br><span style="color:#0e7a5f"><b>${ord.stall}</b> wants this! (${ord.got}/${ord.qty})</span>`:""}
      ${f.undersized?`<br><span style="color:#c0392b"><b>Undersized</b> (legal ${f.sp.legal} kg) — keeping it costs a 15-coin fine. Release for ★+2.</span>`:""}</p>
      <div class="btnrow" style="justify-content:flex-start">
        <button class="bigbtn" id="ov-keep">KEEP (Enter)</button>
        <button class="bigbtn alt" id="ov-rel">RELEASE (X)</button>
      </div></div></div>`;
    $("#ov-keep").onclick=keepFish; $("#ov-rel").onclick=releaseFish;
  }else if(S.phase==="shop"){
    ov.innerHTML=`<div class="overlay"><div class="card" style="max-width:620px">
      <h2>The Tackle Raft</h2>
      <p>You have <b>${S.coins} coins</b>. Bait: worms ×${S.bait.worm} · shrimp ×${S.bait.shrimp} · glow ×${S.bait.glow}
      ${S.lineLvl?" · braided line fitted":""}${S.hookLvl?" · sharp hook fitted":""}${S.lantern?" · lantern lit":""}</p>
      <div class="shopgrid">${SHOP.map(i=>{
        const owned=(i.id==="line"&&S.lineLvl)||(i.id==="hook"&&S.hookLvl)||(i.id==="lantern"&&S.lantern);
        return `<div class="shopitem"><span class="own">${owned?"OWNED":""}</span><h3>${i.name}</h3>
        <p>${i.desc}</p><button class="buy" data-buy="${i.id}" ${owned||S.coins<i.price?"disabled":""}>Buy · ${i.price} coins</button></div>`;
      }).join("")}</div>
      <div class="btnrow"><button class="bigbtn" id="ov-close">BACK TO THE WATER (B)</button></div>
    </div></div>`;
    ov.querySelectorAll("[data-buy]").forEach(b=>b.onclick=()=>buy(b.dataset.buy));
    $("#ov-close").onclick=toggleShop;
  }else if(S.phase==="over"&&S.over){
    const o=S.over;
    ov.innerHTML=`<div class="overlay"><div class="card">
      <h1>${o.win?"The stalls cheer your name!":"The tide turned…"}</h1>
      <p class="big">${o.win
        ?"Every lantern on the market is lit for the angler who filled the orders."
        :"The market packs up. The tickets you missed will haunt tomorrow's dawn."}</p>
      <div class="ledger">
        <div><span>Fish caught</span><b>${S.caught}</b></div>
        <div><span>Order tickets filled</span><b>${S.ordersDone}</b></div>
        <div><span>Released for reputation</span><b>${S.released} (★ ${S.rep})</b></div>
        <div><span>Lines snapped / baits stolen</span><b>${S.snapped} / ${S.stolen}</b></div>
        <div><span>Best catch</span><b>${S.best?S.best.name+" · "+S.best.kg.toFixed(2)+" kg · "+S.best.value+" coins":"—"}</b></div>
        <div><span>Final crate sold at close</span><b>${o.crateValue} coins</b></div>
        <div class="total"><span>What the day was worth</span><b>${S.earned} / ${GOAL} coins</b></div>
      </div>
      <div class="btnrow"><button class="bigbtn" id="ov-again">FISH ANOTHER MORNING (R)</button></div>
    </div></div>`;
    $("#ov-again").onclick=restart;
  }else{
    ov.innerHTML="";
  }
}
function restart(){ const seed=S.seed; newGame(seed); S.phase="idle"; syncUI(); }

/* ---------------- canvas scene ---------------- */
let ambient=[];
function makeAmbient(seed){
  const r=mulberry32(seed^0x9e3779b9); ambient=[];
  for(let i=0;i<16;i++)ambient.push({x:r(),layer:i%3,sp:SPECIES[Math.floor(r()*SPECIES.length)],
    speed:0.008+r()*0.02,dir:r()<0.5?1:-1,ph:r()*6.28,size:0.5+r()*0.8});
}
function layerY(H,waterY,layer){ return waterY+(H-waterY)*[0.20,0.50,0.82][layer]; }
function drawFish(ctx,x,y,len,sp,flip,wag,alpha){
  ctx.save();ctx.translate(x,y);ctx.scale(flip?-1:1,1);ctx.globalAlpha=alpha==null?1:alpha;
  const h=len*(sp.shape==="eel"||sp.shape==="dragon"?0.20:sp.shape==="kite"?0.52:0.36);
  const g=ctx.createLinearGradient(0,-h/2,0,h/2);
  g.addColorStop(0,sp.c2);g.addColorStop(0.45,sp.c1);g.addColorStop(1,"#ffffff");
  ctx.fillStyle=g;
  ctx.beginPath();
  if(sp.shape==="eel"||sp.shape==="dragon"){
    ctx.moveTo(-len/2,Math.sin(wag)*h*0.5);
    ctx.quadraticCurveTo(-len/6,-h*0.9, len/4,-h*0.25);
    ctx.quadraticCurveTo(len/2,-h*0.1, len/2,h*0.15);
    ctx.quadraticCurveTo(len/6,h*0.75,-len/4,h*0.4);
    ctx.quadraticCurveTo(-len/2,h*0.3,-len/2,Math.sin(wag)*h*0.5);
  }else{
    ctx.moveTo(-len/2,0);
    ctx.quadraticCurveTo(-len/5,-h/2,len/4,-h/2.3);
    ctx.quadraticCurveTo(len/2,-h/6,len/2,0);
    ctx.quadraticCurveTo(len/2,h/6,len/4,h/2.3);
    ctx.quadraticCurveTo(-len/5,h/2,-len/2,0);
  }
  ctx.fill();
  /* tail */
  ctx.fillStyle=sp.c2;ctx.beginPath();
  const tw=Math.sin(wag)*h*0.35;
  ctx.moveTo(-len/2+2,0);ctx.lineTo(-len/2-len*0.24,-h*0.55+tw);ctx.lineTo(-len/2-len*0.20,tw*0.4);
  ctx.lineTo(-len/2-len*0.24,h*0.55+tw);ctx.closePath();ctx.fill();
  /* dorsal fin + stripes */
  ctx.beginPath();ctx.moveTo(-len*0.05,-h*0.42);ctx.quadraticCurveTo(len*0.12,-h*0.85,len*0.28,-h*0.38);
  ctx.quadraticCurveTo(len*0.1,-h*0.3,-len*0.05,-h*0.42);ctx.fill();
  ctx.globalAlpha*=0.35;ctx.fillStyle=sp.c2;
  for(let i=0;i<3;i++){ctx.beginPath();ctx.ellipse(-len*0.18+i*len*0.17,0,len*0.035,h*0.36,0.25,0,6.29);ctx.fill();}
  ctx.globalAlpha=alpha==null?1:alpha;
  if(sp.shape==="cat"){ctx.strokeStyle=sp.c2;ctx.lineWidth=2;
    for(const s of[-1,1]){ctx.beginPath();ctx.moveTo(len*0.44,s*h*0.1);
      ctx.quadraticCurveTo(len*0.62,s*h*0.3,len*0.72,s*h*0.18);ctx.stroke();}}
  if(sp.shape==="dragon"){ctx.fillStyle="#d97706";
    for(let i=0;i<4;i++){ctx.beginPath();const px=-len*0.3+i*len*0.18;
      ctx.moveTo(px,-h*0.4);ctx.lineTo(px+7,-h*0.95);ctx.lineTo(px+14,-h*0.4);ctx.fill();}
    ctx.strokeStyle="#d97706";ctx.lineWidth=2.5;ctx.beginPath();
    ctx.moveTo(len*0.46,-h*0.15);ctx.quadraticCurveTo(len*0.66,-h*0.5,len*0.74,-h*0.3);ctx.stroke();}
  /* eye + gill + mouth */
  ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(len*0.34,-h*0.12,h*0.13,0,6.29);ctx.fill();
  ctx.fillStyle="#14313d";ctx.beginPath();ctx.arc(len*0.36,-h*0.12,h*0.07,0,6.29);ctx.fill();
  ctx.strokeStyle="rgba(20,49,61,.45)";ctx.lineWidth=2;ctx.beginPath();
  ctx.arc(len*0.22,0,h*0.34,-1.1,1.1);ctx.stroke();
  ctx.beginPath();ctx.arc(len*0.47,h*0.08,h*0.09,0.4,2.4);ctx.stroke();
  ctx.restore();
}
function drawStallBoat(ctx,x,y,w,awning,sign,t){
  ctx.save();ctx.translate(x,y+Math.sin(t*0.9+x)*2);
  ctx.fillStyle="#6b4226";ctx.beginPath();
  ctx.moveTo(-w/2,0);ctx.lineTo(w/2,0);ctx.lineTo(w/2-14,16);ctx.lineTo(-w/2+14,16);ctx.closePath();ctx.fill();
  ctx.fillStyle="#8a5a33";ctx.fillRect(-w/2+8,-34,w-16,34);
  ctx.fillStyle="#fff3d6";ctx.fillRect(-w/2+14,-28,w-28,20);
  for(let i=0;i<6;i++){ctx.fillStyle=i%2?awning:"#fff8e7";
    ctx.beginPath();const ax=-w/2+4+i*(w-8)/6;
    ctx.moveTo(ax,-34);ctx.lineTo(ax+(w-8)/6,-34);ctx.lineTo(ax+(w-8)/6-4,-48);ctx.lineTo(ax+4,-48);ctx.fill();}
  ctx.fillStyle="#14313d";ctx.font="900 10px sans-serif";ctx.textAlign="center";
  ctx.fillText(sign,0,-13);
  /* lanterns */
  for(const lx of[-w/2+10,w/2-10]){
    const gl=ctx.createRadialGradient(lx,-44,1,lx,-44,16);
    gl.addColorStop(0,"rgba(255,190,80,.95)");gl.addColorStop(1,"rgba(255,190,80,0)");
    ctx.fillStyle=gl;ctx.beginPath();ctx.arc(lx,-44,16,0,6.29);ctx.fill();
    ctx.fillStyle="#e4572e";ctx.beginPath();ctx.ellipse(lx,-44,5,7,0,0,6.29);ctx.fill();
  }
  ctx.restore();
}
function draw(){
  const cv=$("#scene"); if(!cv||!S)return;
  const stage=$("#stage"), W=stage.clientWidth, H=stage.clientHeight;
  if(!W||!H)return;
  const dpr=Math.min(2,window.devicePixelRatio||1);
  if(cv.width!==Math.round(W*dpr)){cv.width=W*dpr;cv.height=H*dpr;}
  const ctx=cv.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);
  const t=S.t, td=tide();
  const dayFrac=clamp((S.minutes-DAY_START)/(DAY_END-DAY_START),0,1);
  const waterY=H*0.40+td.level;
  ctx.save();
  if(S.shake>0)ctx.translate((Math.random()-0.5)*8*S.shake,(Math.random()-0.5)*6*S.shake);
  /* sky */
  const sky=ctx.createLinearGradient(0,0,0,waterY);
  sky.addColorStop(0,dayFrac<0.3?"#7fb6d9":"#8fd0ee");
  sky.addColorStop(0.55,"#f9d9a8");sky.addColorStop(1,"#ffb37a");
  ctx.fillStyle=sky;ctx.fillRect(-10,-10,W+20,waterY+10);
  const sunX=W*(0.18+dayFrac*0.55), sunY=waterY-26-dayFrac*(H*0.20);
  const sg=ctx.createRadialGradient(sunX,sunY,4,sunX,sunY,120);
  sg.addColorStop(0,"rgba(255,236,170,.98)");sg.addColorStop(0.25,"rgba(255,190,90,.75)");sg.addColorStop(1,"rgba(255,160,80,0)");
  ctx.fillStyle=sg;ctx.beginPath();ctx.arc(sunX,sunY,120,0,6.29);ctx.fill();
  ctx.fillStyle="#fff3c4";ctx.beginPath();ctx.arc(sunX,sunY,26,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(255,255,255,.75)";
  for(let i=0;i<5;i++){const cx=((i*0.23+0.06+t*0.002*(i+1))%1.15-0.07)*W, cy=26+i*22;
    ctx.beginPath();ctx.ellipse(cx,cy,52,13,0,0,6.29);ctx.ellipse(cx+34,cy+5,38,10,0,0,6.29);ctx.fill();}
  /* distant market boats */
  const stalls=[["#e4572e","GRILL"],["#0e7a5f","SOUP"],["#2563eb","NOODLES"],["#d97706","SATAY"],["#9b6bc9","CURRY"]];
  stalls.forEach((s,i)=>drawStallBoat(ctx,W*(0.30+i*0.165),waterY-4,118,s[0],s[1],t+i));
  /* string lanterns */
  ctx.strokeStyle="rgba(90,50,20,.55)";ctx.lineWidth=1.6;ctx.beginPath();
  ctx.moveTo(0,34);ctx.quadraticCurveTo(W*0.5,86,W,30);ctx.stroke();
  for(let i=0;i<=14;i++){const u=i/14,lx=u*W,ly=(1-u)*(1-u)*34+2*(1-u)*u*86+u*u*30;
    const gl=ctx.createRadialGradient(lx,ly+8,1,lx,ly+8,15);
    gl.addColorStop(0,"rgba(255,196,86,.9)");gl.addColorStop(1,"rgba(255,196,86,0)");
    ctx.fillStyle=gl;ctx.beginPath();ctx.arc(lx,ly+8,15,0,6.29);ctx.fill();
    ctx.fillStyle=i%2?"#e4572e":"#ffb03a";ctx.beginPath();ctx.ellipse(lx,ly+9,4.5,6.5,0,0,6.29);ctx.fill();}
  /* water */
  const wg=ctx.createLinearGradient(0,waterY,0,H);
  wg.addColorStop(0,"#3fb6c9");wg.addColorStop(0.25,"#17809b");wg.addColorStop(1,"#0a3d55");
  ctx.fillStyle=wg;ctx.fillRect(-10,waterY,W+20,H-waterY+10);
  /* sun glitter path */
  ctx.fillStyle="rgba(255,220,150,.35)";
  for(let i=0;i<26;i++){const gy=waterY+6+i*((H-waterY)/30),gw=14+((i*37)%46);
    ctx.fillRect(sunX-gw/2+Math.sin(t*2+i)*9,gy,gw,2.4);}
  /* light rays */
  ctx.fillStyle="rgba(255,240,200,.07)";
  for(let i=0;i<4;i++){ctx.beginPath();const rx=W*(0.35+i*0.17)+Math.sin(t*0.4+i)*8;
    ctx.moveTo(rx,waterY);ctx.lineTo(rx+44,waterY);ctx.lineTo(rx+110,H);ctx.lineTo(rx+30,H);ctx.fill();}
  /* depth bands */
  for(let l=0;l<3;l++){
    const y0=l===0?waterY:layerY(H,waterY,l-1)+(layerY(H,waterY,l)-layerY(H,waterY,l-1))/2;
    if(l>0){ctx.strokeStyle="rgba(255,255,255,.35)";ctx.setLineDash([7,7]);ctx.lineWidth=1.6;
      ctx.beginPath();ctx.moveTo(0,y0);ctx.lineTo(W,y0);ctx.stroke();ctx.setLineDash([]);}
    const active=S.depth===l&&["idle","charging","waiting"].includes(S.phase);
    ctx.fillStyle=active?"rgba(255,217,138,.95)":"rgba(255,255,255,.55)";
    ctx.font="900 12px sans-serif";ctx.textAlign="right";
    ctx.fillText((active?"▶ ":"")+LAYERS[l].name.toUpperCase(),W-12,layerY(H,waterY,l)-16);
  }
  /* ambient fish */
  for(const a of ambient){
    const ax=(((a.x+t*a.speed*a.dir)%1.1)+1.1)%1.1-0.05;
    drawFish(ctx,ax*W,layerY(H,waterY,a.layer)+Math.sin(t*1.6+a.ph)*7,
      44*a.size,a.sp,a.dir<0,t*7+a.ph,0.5);
  }
  /* surface waves */
  ctx.strokeStyle="rgba(255,255,255,.8)";ctx.lineWidth=2.4;ctx.beginPath();
  for(let x=0;x<=W;x+=14){const y=waterY+Math.sin(x*0.045+t*3)*2.6;x===0?ctx.moveTo(x,y):ctx.lineTo(x,y);}
  ctx.stroke();
  /* player boat + angler */
  const boatX=118,boatY=waterY+Math.sin(t*1.7)*3;
  ctx.fillStyle="rgba(0,0,0,.18)";ctx.beginPath();ctx.ellipse(boatX,boatY+30,105,10,0,0,6.29);ctx.fill();
  ctx.fillStyle="#a8542a";ctx.beginPath();
  ctx.moveTo(boatX-104,boatY-6);ctx.lineTo(boatX+108,boatY-6);ctx.lineTo(boatX+78,boatY+30);
  ctx.lineTo(boatX-70,boatY+30);ctx.closePath();ctx.fill();
  ctx.fillStyle="#c96a35";ctx.fillRect(boatX-104,boatY-14,212,10);
  ctx.fillStyle="#fff8e7";ctx.font="900 13px sans-serif";ctx.textAlign="center";
  ctx.fillText("DAWN MARKET",boatX,boatY+17);
  /* crate + lantern on boat */
  ctx.fillStyle="#8a5a33";ctx.fillRect(boatX-92,boatY-36,34,24);
  ctx.strokeStyle="#6b4226";ctx.strokeRect(boatX-92,boatY-36,34,24);
  if(S.crate.length)drawFish(ctx,boatX-75,boatY-40,30,SPECIES[1],false,t*9,1);
  const lg=ctx.createRadialGradient(boatX-98,boatY-58,1,boatX-98,boatY-58,26);
  lg.addColorStop(0,"rgba(255,196,86,.95)");lg.addColorStop(1,"rgba(255,196,86,0)");
  ctx.fillStyle=lg;ctx.beginPath();ctx.arc(boatX-98,boatY-58,26,0,6.29);ctx.fill();
  ctx.fillStyle="#e4572e";ctx.beginPath();ctx.ellipse(boatX-98,boatY-58,7,10,0,0,6.29);ctx.fill();
  /* angler */
  const axp=boatX+34,ayp=boatY-14;
  ctx.strokeStyle="#33545f";ctx.lineWidth=9;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(axp,ayp);ctx.lineTo(axp-4,ayp-40);ctx.stroke();           /* torso */
  ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(axp,ayp);ctx.lineTo(axp+20,ayp+2);ctx.stroke(); /* leg */
  ctx.fillStyle="#f2b98a";ctx.beginPath();ctx.arc(axp-5,ayp-54,13,0,6.29);ctx.fill();  /* head */
  ctx.fillStyle="#e8a04c";ctx.beginPath();ctx.ellipse(axp-5,ayp-63,24,6,0,0,6.29);ctx.fill(); /* hat brim */
  ctx.beginPath();ctx.ellipse(axp-5,ayp-68,13,8,0,3.14,6.29);ctx.fill();
  ctx.fillStyle="#0e7a5f";ctx.beginPath();ctx.ellipse(axp-4,ayp-34,13,17,0.1,0,6.29);ctx.fill(); /* shirt */
  /* rod */
  const bend=S.phase==="reeling"?S.tension/100*46:S.phase==="charging"?S.power*0.25:8;
  const rodBase={x:axp+8,y:ayp-38}, rodTip={x:axp+168-bend*0.4,y:ayp-128+bend};
  ctx.strokeStyle="#5b3a1e";ctx.lineWidth=4.5;ctx.beginPath();
  ctx.moveTo(rodBase.x,rodBase.y);
  ctx.quadraticCurveTo(axp+95,ayp-105+bend*0.4,rodTip.x,rodTip.y);ctx.stroke();
  ctx.strokeStyle="#f2b98a";ctx.lineWidth=7;ctx.beginPath();
  ctx.moveTo(axp-2,ayp-42);ctx.lineTo(rodBase.x+16,rodBase.y+6);ctx.stroke();
  /* line, bobber, fish */
  let lineEnd=null;
  if(S.phase==="waiting"||S.phase==="bite"){
    const bx=S.bobber.x*W, dip=S.phase==="bite"?9:Math.sin(t*3.2)*3;
    const by=waterY+3+dip;
    lineEnd={x:bx,y:by};
    /* approaching shadow */
    if(S.fish)drawFish(ctx,bx-56+Math.sin(t*2.4)*10,layerY(H,waterY,S.depth)+Math.sin(t*3)*5,
      58,S.fish.sp,false,t*8,0.55);
    ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(bx,by,9,0,6.29);ctx.fill();
    ctx.fillStyle="#e4572e";ctx.beginPath();ctx.arc(bx,by,9,3.14,6.29);ctx.fill();
    ctx.strokeStyle="rgba(255,255,255,.75)";ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(bx,waterY+5,20+Math.sin(t*4)*4,5,0,0,6.29);ctx.stroke();
    if(S.phase==="bite"){
      ctx.fillStyle="#e4572e";ctx.beginPath();ctx.arc(bx,by-52,21,0,6.29);ctx.fill();
      ctx.fillStyle="#fff";ctx.font="900 30px sans-serif";ctx.textAlign="center";
      ctx.fillText("!",bx,by-41);
    }
  }else if(S.phase==="reeling"&&S.fish){
    const fx=boatX+150+(S.bobber.x*W-boatX-150)*(S.dist/100);
    const fy=layerY(H,waterY,S.depth)+Math.sin(t*6)*9-(100-S.dist)*0.55;
    lineEnd={x:fx+34,y:fy-6};
    const len=88+Math.min(100,S.fish.kg*20);
    drawFish(ctx,fx,fy,len,S.fish.sp,true,t*13,1);
    if(S.surgePhase!=="calm"){
      ctx.fillStyle=S.surgePhase==="surge"?"#c0392b":"#d97706";
      ctx.font="900 19px sans-serif";ctx.textAlign="center";
      ctx.fillText(S.surgePhase==="surge"?"IT'S SURGING — EASE OFF!":"IT'S ABOUT TO SURGE…",fx,fy-len*0.42);
    }
  }else if(S.phase==="caught"&&S.fish){
    const fx=W*0.60, fy=waterY-86+Math.sin(t*2.6)*10;
    lineEnd={x:fx+40,y:fy-8};
    const len=104+Math.min(110,S.fish.kg*20);
    ctx.save();ctx.translate(fx,fy);ctx.rotate(-0.5+Math.sin(t*3)*0.09);ctx.translate(-fx,-fy);
    drawFish(ctx,fx,fy,len,S.fish.sp,true,t*11,1);ctx.restore();
    ctx.strokeStyle="rgba(255,255,255,.8)";ctx.lineWidth=2.5;
    ctx.beginPath();ctx.ellipse(fx,waterY+6,54,9,0,0,6.29);ctx.stroke();
  }
  if(lineEnd){
    const taut=S.phase==="reeling"?S.tension/100:0.15;
    ctx.strokeStyle=S.phase==="reeling"&&S.tension>78?"#ff5a3c":"rgba(255,255,255,.92)";
    ctx.lineWidth=S.phase==="reeling"&&S.tension>78?2.6:1.8;
    ctx.beginPath();ctx.moveTo(rodTip.x,rodTip.y);
    ctx.quadraticCurveTo((rodTip.x+lineEnd.x)/2,(rodTip.y+lineEnd.y)/2+(1-taut)*44,lineEnd.x,lineEnd.y);
    ctx.stroke();
  }
  /* splash particles */
  ctx.fillStyle="rgba(255,255,255,.9)";
  for(const p of S.splash){ctx.beginPath();ctx.arc(p.x*W,waterY+p.y,2.6,0,6.29);ctx.fill();}
  /* tide clock dial */
  const dx=W-64,dy=64;
  ctx.fillStyle="rgba(255,248,231,.94)";ctx.beginPath();ctx.arc(dx,dy,47,0,6.29);ctx.fill();
  ctx.strokeStyle="#e8a04c";ctx.lineWidth=3;ctx.stroke();
  const tideIdx=Math.floor((S.minutes-DAY_START)/120)%4;
  for(let i=0;i<4;i++){
    ctx.fillStyle=i===tideIdx?"#e4572e":"#cfe3e8";
    ctx.beginPath();ctx.moveTo(dx,dy);
    ctx.arc(dx,dy,38,-Math.PI/2+i*Math.PI/2+0.05,-Math.PI/2+(i+1)*Math.PI/2-0.05);ctx.fill();
  }
  ctx.fillStyle="#14313d";ctx.font="900 11px sans-serif";ctx.textAlign="center";
  ctx.fillText("TIDE",dx,dy-4);ctx.font="900 12.5px sans-serif";
  ctx.fillText(td.name.replace(" tide","").toUpperCase(),dx,dy+11);
  ctx.font="700 10px sans-serif";ctx.fillStyle="#5b7a86";
  ctx.fillText(td.note,dx,dy+62);
  /* power / tension meter */
  if(S.phase==="charging"||S.phase==="reeling"){
    const mw=Math.min(430,W*0.52),mx=22,my=H-52;
    ctx.fillStyle="rgba(10,44,56,.78)";ctx.beginPath();
    ctx.roundRect(mx-10,my-30,mw+20,66,12);ctx.fill();
    ctx.fillStyle="#ffd98a";ctx.font="900 15px sans-serif";ctx.textAlign="left";
    ctx.fillText(S.phase==="charging"
      ?"CAST POWER "+Math.round(S.power)+"%  ·  near | mid | far"
      :"LINE TENSION "+Math.round(S.tension)+"%"+(S.tension>78?"  — DANGER!":""),mx,my-11);
    ctx.fillStyle="rgba(255,255,255,.25)";ctx.beginPath();ctx.roundRect(mx,my,mw,18,9);ctx.fill();
    const v=S.phase==="charging"?S.power:S.tension;
    const mg=ctx.createLinearGradient(mx,0,mx+mw,0);
    mg.addColorStop(0,"#7fc8a9");mg.addColorStop(0.62,"#ffb03a");mg.addColorStop(1,"#e4572e");
    ctx.fillStyle=mg;ctx.beginPath();ctx.roundRect(mx,my,mw*v/100,18,9);ctx.fill();
    if(S.phase==="reeling"){
      ctx.fillStyle="#fff";ctx.font="900 13px sans-serif";
      ctx.fillText("fish "+Math.round(S.dist)+" m out",mx,my+34);
    }
  }
  ctx.restore();
}

/* ---------------- input ---------------- */
window.addEventListener("keydown",e=>{
  if(!S)return;
  if(e.code==="Space"){e.preventDefault();if(e.repeat)return;
    if(S.phase==="title"){S.phase="idle";syncUI();return;}
    if(S.phase==="shop"){toggleShop();return;}
    press();}
  else if(e.key>="1"&&e.key<="3"){S.depth=+e.key-1;syncUI();}
  else if(e.key==="q"||e.key==="Q"){const ks=Object.keys(BAITS);
    S.baitSel=ks[(ks.indexOf(S.baitSel)+1)%ks.length];syncUI();}
  else if(e.key==="b"||e.key==="B")toggleShop();
  else if(e.key==="p"||e.key==="P")togglePause();
  else if(e.key==="m"||e.key==="M"){S.muted=!S.muted;syncUI();}
  else if(e.key==="Enter"){if(S.phase==="caught")keepFish();
    else if(S.phase==="title"){S.phase="idle";syncUI();}}
  else if(e.key==="x"||e.key==="X")releaseFish();
  else if(e.key==="r"||e.key==="R"){if(S.phase==="over")restart();}
  else if(e.key==="Escape"&&S.phase==="shop")toggleShop();
});
window.addEventListener("keyup",e=>{
  if(e.code==="Space"){e.preventDefault();release();}
});

/* ---------------- screenshot states (?shot=1..4) ---------------- */
function shotSetup(n){
  newGame(20261213); makeAmbient(S.seed);
  S.t=12.3; S.phase="idle";
  const ord=(stall,species,qty,got,deadline,bonus,state)=>({stall,species,qty,got,deadline,bonus,state:state||"open",fishValue:0});
  if(n===1){ /* reeling: fish on the line, tension high, tickets up */
    S.minutes=400; S.caught=7; S.coins=143; S.earned=430; S.rep=3; S.depth=1;
    S.bait={worm:8,shrimp:3,glow:1}; S.baitSel="shrimp";
    S.orders=[ord("Sari's Grill Stall","Emberfin",2,1,450,74),
              ord("The Twins' Fry-Up","Lantern Mackerel",2,0,495,118),
              ord("Old Bimo's Soup Boat","Copper Bream",3,2,540,66)];
    S.crate=[{name:"Market Mullet",kg:0.9,value:23},{name:"Copper Bream",kg:1.4,value:45}];
    S.log=[{msg:"Order filled for Auntie Lala's Curry Raft: fish 96 + bonus 88 = 184 coins.",cls:"gold"},
           {msg:"Landed a Pearl Perch — 1.12 kg, worth 85 coins.",cls:"good"},
           {msg:"Released an undersized Lantern Sardine. Reputation +2.",cls:"good"},
           {msg:"Cast far into the mid-water (Pink Shrimp).",cls:""}];
    S.phase="reeling"; S.bobber={x:0.80,zone:"far"};
    S.fish={sp:SPECIES[5],kg:1.84,value:118,undersized:false};
    S.tension=64; S.dist=46; S.surgePhase="warn"; S.holding=true;
    toast("HOOKED! Hold to reel — ease off when it surges!");
  }else if(n===2){ /* landed: big fish on the line, keep/release choice */
    S.minutes=445; S.caught=8; S.coins=231; S.earned=565; S.rep=3; S.depth=0;
    S.bait={worm:7,shrimp:2,glow:1};
    S.orders=[ord("Sari's Grill Stall","Emberfin",2,1,450,74),
              ord("Mina's Noodle Pontoon","Moon Eel",2,0,560,132),
              ord("Pak Rudi's Satay Skiff","Market Mullet",3,1,600,48)];
    S.crate=[{name:"Lantern Sardine",kg:0.4,value:11}];
    S.log=[{msg:"Landed an Emberfin — 1.42 kg, worth 85 coins.",cls:"good"},
           {msg:"Emberfin reserved for Sari's Grill Stall (1/2).",cls:"good"},
           {msg:"The tide is rising — fish rise to feed.",cls:""}];
    S.phase="caught"; S.bobber={x:0.62,zone:"mid"};
    S.fish={sp:SPECIES[2],kg:1.42,value:85,undersized:false};
  }else if(n===3){ /* tackle shop over the market, log + crate visible */
    S.minutes=520; S.caught=11; S.coins=214; S.earned=690; S.rep=5; S.depth=2;
    S.bait={worm:5,shrimp:2,glow:0}; S.hookLvl=1;
    S.orders=[ord("The Lantern Canteen","Velvet Catfish",2,1,615,96),
              ord("Dewi's Dawn Diner","Pearl Perch",2,0,660,88),
              ord("Sari's Grill Stall","Emberfin",2,2,450,74,"done")];
    S.crate=[{name:"Velvet Catfish",kg:2.6,value:88},{name:"Moon Eel",kg:1.5,value:102},
             {name:"Copper Bream",kg:1.1,value:35}];
    S.log=[{msg:"Sold 4 fish from the crate for 142 coins.",cls:"gold"},
           {msg:"Order filled for Sari's Grill Stall: fish 164 + bonus 74 = 238 coins.",cls:"gold"},
           {msg:"Landed a Moon Eel — 1.50 kg, worth 102 coins.",cls:"good"},
           {msg:"Line snapped on a Tide Runner. Ease off during surges!",cls:"bad"}];
    S.phase="shop"; S.shopFrom="idle";
  }else{ /* end of day ledger: what the day was worth */
    S.minutes=DAY_END; S.caught=21; S.coins=812; S.earned=1180; S.rep=7;
    S.ordersDone=5; S.released=4; S.bait={worm:3,shrimp:0,glow:1}; S.snapped=2; S.stolen=3;
    S.best={name:"Dawn Kitefish",kg:1.90,value:200};
    S.orders=[ord("The Lantern Canteen","Velvet Catfish",2,2,615,96,"done"),
              ord("Dewi's Dawn Diner","Pearl Perch",2,2,660,88,"done")];
    S.log=[{msg:"The stalls cheer — a legendary morning!",cls:"gold"},
           {msg:"Order filled for Dewi's Dawn Diner: fish 171 + bonus 88 = 259 coins.",cls:"gold"}];
    S.over={crateValue:96,win:true}; S.phase="over";
  }
  syncUI();
}

/* ---------------- autotest bot (?autotest=1) ---------------- */
const jsErrors=[];
window.addEventListener("error",e=>jsErrors.push(String(e.message||e)));
function autotest(seed){
  newGame(seed); makeAmbient(seed); S.phase="idle"; syncUI();
  let iter=0;
  while(S.phase!=="over"&&iter++<400000){
    if(S.phase==="idle"){
      if(S.crate.length>=4)sellCrate();
      if(S.bait.worm+S.bait.shrimp+S.bait.glow<=2&&S.coins>=12)buy("worm");
      const open=S.orders.find(o=>o.state==="open");
      if(open){const sp=SPECIES.find(s=>s.name===open.species);
        S.depth=clamp(sp.layer+tide().shift,0,2);}
      S.baitSel=S.bait.shrimp>0&&S.rng()<0.4?"shrimp":"worm";
      if(S.bait[S.baitSel]<=0)S.baitSel=S.bait.worm>0?"worm":"shrimp";
      press();
      if(S.phase!=="charging"){step(0.2);continue;}
      const target=45+S.rng()*45;
      while(S.phase==="charging"&&S.power<target)step(0.02);
      release();
    }else if(S.phase==="waiting"||S.phase==="bite"){
      if(S.phase==="bite")press(); else step(0.05);
    }else if(S.phase==="reeling"){
      S.holding=S.tension<60&&S.surgePhase!=="surge";
      step(0.03);
    }else if(S.phase==="caught"){
      if(S.fish.undersized)releaseFish(); else keepFish();
    }else step(0.1);
  }
  syncUI();
  const msg="AUTOTEST seed="+seed+" phase="+S.phase+" win="+(S.over?S.over.win:false)+
    " earned="+S.earned+" coins="+S.coins+" caught="+S.caught+
    " ordersDone="+S.ordersDone+" released="+S.released+
    " snapped="+S.snapped+" stolen="+S.stolen+" errors="+jsErrors.length;
  document.title=msg;
  const d=document.createElement("div");d.id="autotest-result";d.textContent=msg;
  document.body.appendChild(d);
}

/* ---------------- boot + loop ---------------- */
buildDOM();
const shot=params.get("shot");
if(shot){ shotSetup(clamp(parseInt(shot,10)||1,1,4)); }
else if(params.has("autotest")){ autotest(parseInt(params.get("seed")||"7",10)); }
else{
  const seed=params.has("seed")?parseInt(params.get("seed"),10)
    :Math.floor(Math.random()*900000)+100000;
  newGame(seed); makeAmbient(seed); syncUI();
}
let last=performance.now(), syncClock=0;
function frame(now){
  const dt=Math.min(0.05,(now-last)/1000); last=now;
  if(!shot&&!params.has("autotest")){
    S.t+=dt; step(dt);
    syncClock+=dt;
    if(syncClock>0.3){syncClock=0;
      if(["idle","charging","waiting","bite","reeling"].includes(S.phase))syncUI();}
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
