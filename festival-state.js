const TAU=Math.PI*2;
export const STAGES=[
  ['mc',16],['flowers',20],['tribute',20],['catch',35],['pigs',28],
  ['race',32],['wheel',14],['awards',16],['lanterns',24],['closing',Infinity],['end',Infinity]
];
export const MODES={
  gentle:{label:'Thư giãn',catchTarget:80,pigTarget:70,pace:.82,hazard:.17,raceSpeed:25},
  classic:{label:'Tiêu chuẩn',catchTarget:140,pigTarget:110,pace:1,hazard:.25,raceSpeed:23},
  challenge:{label:'Thử thách',catchTarget:200,pigTarget:150,pace:1.22,hazard:.34,raceSpeed:21}
};
export const RACE_LENGTH=720;
export const RACE_GATES=Array.from({length:9},(_,i)=>({at:62+i*72,lane:[0,-.65,.62,0,.65,-.62,0,-.55,.45][i]}));
export const RACE_LOGS=Array.from({length:9},(_,i)=>({at:96+i*72,lane:[.62,0,-.62,.65,-.65,0,.62,0,-.65][i]}));
export const LINES=[
  'A lô, a lô! Anh Dê đội nón lá xin chào cả nhà năm 2027!',
  'Năm nay quyết tâm giảm cân. Cụ thể từ bao giờ thì để mai tính!',
  'Chúc ví bạn dày hơn bụng bạn, và niềm vui đầy hơn cả ví!',
  'Deadline xin mời ở lại năm cũ, đừng theo sang đây nhé!',
  'Chúc mọi người năm mới bình an, mạnh khỏe, gia đình luôn sum vầy!',
  'Chúc các bạn gặp nhiều may mắn, làm điều mình thích và cười thật nhiều!',
  'Mong 2027 mang đến niềm vui, cơ hội tốt và những ngày thật rực rỡ!',
  'Chúc ai cũng ngủ ngon, thức dậy là thấy lì xì!',
  'Giờ mình cùng dạo đường hoa xuân nào!'
];
export const PRIZES=['An khang','Hát một câu','Bình an','Kể chuyện cười','Phát tài','Khen một người',
  'Sức khỏe','Múa một nhịp','May mắn','Nói một lời chúc','Gia đình ấm áp','Niềm vui'];
export const PRIZE_POINTS=[30,15,25,15,50,15,25,15,40,15,35,20];
const clamp=x=>Math.max(0,Math.min(1,x));
const limit=x=>Math.max(-1,Math.min(1,x));
export class FestivalState {
  constructor(effect=()=>{}) {
    this.effect=effect;this.name='Người chơi';this.mode='classic';this.keys=new Set();this.serial=0;this.reset();
  }
  rand(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
  reset() {
    this.id='';this.t=0;this.total=0;this.catchScore=0;this.pigScore=0;this.raceScore=0;this.wheelScore=0;
    this.combo=0;this.keys.clear();this.wishes=[];this.board=[];this.results={};this.seed=2027;
    this.feedbackId=0;this.burstId=0;this.burst=null;this.enter('mc');
  }
  get rules(){return MODES[this.mode]||MODES.classic;}
  setMode(mode){if(Object.hasOwn(MODES,mode))this.mode=mode;}
  enter(id) {
    this.id=id;this.t=0;this.note='';this.noteUntil=0;this.nextSpawn=id==='catch'?.12:0;this.items=[];this.basket=.5;this.basketVel=0;this.feverUntil=0;this.caughtCoins=0;this.caughtEnvelopes=0;this.caughtBlossoms=0;
    this.awaitingStart=['catch','pigs','race','wheel'].includes(id);
    this.pigs=[];this.pigCombo=0;this.pigComboUntil=0;this.lastHitPigIndex=-1;this.lastHitAt=-10;
    this.spin=null;this.prize='';this.burst=null;this.won=false;this.winUntil=0;this.keys.clear();
    if(id==='pigs')for(let i=0;i<9;i++)this.pigs.push({i,until:0,gold:false,up:false});
    if(id==='race')this.race={distance:0,lane:0,target:0,speed:0,gate:0,logs:new Set(),hits:0,
      boost:0,slow:0,finished:false,finishTime:0,score:0,lastGateAt:-10,lastLogAt:-10,
      rivals:[{lane:-.72,dist:8,speed:21.4},{lane:.72,dist:4,speed:22.1}]};
    if(id==='awards'){this.total=this.catchScore+this.pigScore+this.raceScore+this.wheelScore;this.saveScore();}
  }
  startGame() {
    if(!this.awaitingStart)return;
    this.awaitingStart=false;this.t=0;
    if(this.id==='catch')this.nextSpawn=.08;
    if(this.id==='pigs')this.nextSpawn=.1;
  }
  saveScore() {
    let board=[];const key='tet2027-scores-'+this.mode;
    try {
      const raw=JSON.parse(localStorage.getItem(key)||(this.mode==='classic'?localStorage.getItem('tet2027-scores'):null)||'[]');
      if(Array.isArray(raw))board=raw.filter(v=>v&&typeof v.name==='string'&&Number.isFinite(v.score))
        .slice(0,20).map(v=>({name:v.name.slice(0,20),score:Math.max(0,Math.floor(v.score)),mode:v.mode||'classic'}));
    } catch {}
    board.push({name:this.name.trim().slice(0,20)||'Người chơi',score:this.total,mode:this.mode});
    board.sort((a,b)=>b.score-a.score);this.board=board.slice(0,5);
    try{localStorage.setItem(key,JSON.stringify(this.board));}catch{}
  }
  get duration(){return STAGES.find(s=>s[0]===this.id)?.[1]??Infinity;}
  get aspect(){return innerWidth/Math.max(1,innerHeight);}
  get basketHalf(){return Math.min(.18,Math.max(.075,.105/this.aspect));}
  get pigRadius(){return {x:Math.min(.115,.105/this.aspect),y:.105};}
  pigPos(i){return {x:.23+(i%3)*.27,y:.34+Math.floor(i/3)*.205};}
  feedback(text){this.note=text;this.noteUntil=this.t+1.1;this.feedbackId++;}
  emitBurst(kind,x=.5,y=.5){this.burst={id:++this.burstId,kind,x,y,at:this.t};}
  target(){return this.id==='catch'?this.rules.catchTarget:this.id==='pigs'?this.rules.pigTarget:0;}
  checkWin(){const target=this.target(),score=this.id==='catch'?this.catchScore:this.pigScore;if(!this.won&&target&&score>=target)this.markWin();}
  markWin(){if(this.won)return;this.won=true;this.winUntil=this.t+3.2;this.emitBurst('win',.5,.42);this.effect('win');}
  finishRound(id) {
    if(!['catch','pigs','race','wheel'].includes(id))return;
    const score=id==='catch'?this.catchScore:id==='pigs'?this.pigScore:id==='race'?this.raceScore:this.wheelScore;
    this.results[id]={score,won:this.won,mode:this.mode};
  }
  pointer(x,y,down=false) {
    if(this.awaitingStart)return;
    x=clamp(x);y=clamp(y);
    if(this.id==='catch')this.basket=Math.max(this.basketHalf,Math.min(1-this.basketHalf,x));
    if(this.id==='race')this.race.target=limit((x-.5)*3);
    if(!down)return;
    if(this.id==='pigs') {
      const r=this.pigRadius;
      for(const p of this.pigs) {
        if(!p.up||p.until<=this.t)continue;
        const q=this.pigPos(p.i);
        if(((x-q.x)/r.x)**2+((y-q.y)/r.y)**2<1.25){this.hitPig(p);break;}
      }
    }
    if(this.id==='wheel')this.startSpin();
  }
  hitPig(p) {
    if(!p?.up||p.until<=this.t)return;
    p.up=false;this.lastHit=this.pigPos(p.i);this.lastHitPigIndex=p.i;this.lastHitAt=this.t;
    this.pigCombo=this.t<=this.pigComboUntil?this.pigCombo+1:1;this.pigComboUntil=this.t+1.35;
    const mult=this.pigCombo>=5?3:this.pigCombo>=3?2:1,base=p.gold?50:10,points=base*mult;
    this.pigScore+=points;
    this.feedback((p.gold?'+50 · Heo vàng':'+'+base)+(mult>1?' · Combo ×'+mult:''));
    this.emitBurst(p.gold?'gold':'hit',this.lastHit.x,this.lastHit.y);this.effect('pig');this.checkWin();
  }
  key(key,down) {
    if(this.awaitingStart) {
      if(down&&(key===' '||key==='Enter'))this.startGame();
      return;
    }
    if(down)this.keys.add(key);else this.keys.delete(key);
    if(!down)return;
    if(this.id==='pigs'&&/^[1-9]$/.test(key))this.hitPig(this.pigs[Number(key)-1]);
    if(this.id==='wheel'&&(key===' '||key==='Enter'))this.startSpin();
  }
  startSpin() {
    if(this.id!=='wheel'||this.spin)return;
    const index=Math.floor(this.rand()*12),end=8*Math.PI+Math.PI/2-(index+.5)*Math.PI*2/12;
    this.spin={start:this.t,end,angle:0,index,done:false,lastPeg:-1,clapper:0};this.effect('spin');
  }
  addWish(text) {
    if(!['lanterns','end'].includes(this.id))return false;
    const value=String(text).trim().slice(0,60);if(!value)return false;
    this.wishes.push({text:value,at:this.t});if(this.wishes.length>30)this.wishes.shift();
    this.effect('wish');return true;
  }
  tickRace(dt) {
    const r=this.race,dir=(this.keys.has('ArrowRight')||this.keys.has('d')?1:0)-
      (this.keys.has('ArrowLeft')||this.keys.has('a')?1:0);
    if(dir)r.target=limit(r.target+dir*dt*2.4);
    r.lane+=Math.max(-dt*2.7,Math.min(dt*2.7,r.target-r.lane));
    r.boost=Math.max(0,r.boost-dt);r.slow=Math.max(0,r.slow-dt);
    r.speed=r.finished?8:r.slow>0?11:this.rules.raceSpeed+(r.boost>0?9:0);
    const prev=r.distance;r.distance+=r.speed*dt;
    while(r.gate<RACE_GATES.length&&r.distance>=RACE_GATES[r.gate].at) {
      const gate=RACE_GATES[r.gate++];
      if(Math.abs(r.lane-gate.lane)<.29) {
        r.hits++;r.boost=1.6;r.score+=25;r.lastGateAt=this.t;this.feedback('+25 · Qua cổng vàng!');
        this.emitBurst('gold',.5+r.lane*.24,.57);this.effect('boost');
      }else this.feedback('Lỡ cổng');
    }
    RACE_LOGS.forEach((v,i)=>{
      if(prev<v.at&&r.distance>=v.at&&!r.logs.has(i)) {
        r.logs.add(i);
        if(Math.abs(r.lane-v.lane)<.23) {
          r.slow=1.5;r.boost=0;r.lastLogAt=this.t;this.feedback('Va khúc gỗ!');
          this.emitBurst('miss',.5+r.lane*.24,.57);this.effect('splash');
        }
      }
    });
    if(r.rivals)r.rivals.forEach((rv,idx)=>{rv.dist+=rv.speed*dt*(1+.08*Math.sin(this.t*1.2+idx*2));});
    if(!r.finished&&r.distance>=RACE_LENGTH) {
      r.finished=true;r.finishTime=this.t;r.score+=100;this.markWin();this.feedback('Về đích!');
    }
    this.raceScore=r.score+Math.floor(Math.min(r.distance,RACE_LENGTH)/20);
  }
  tick(dt) {
    if(this.awaitingStart)return;
    this.t+=dt;
    if(this.id==='catch') {
      const prevBasket=this.basket;
      const dir=(this.keys.has('ArrowRight')||this.keys.has('d')?1:0)-
        (this.keys.has('ArrowLeft')||this.keys.has('a')?1:0);
      this.basket=Math.max(this.basketHalf,Math.min(1-this.basketHalf,this.basket+dir*dt*.85));
      this.basketVel=(this.basket-prevBasket)/Math.max(dt,1e-3);
      if(this.t>=this.nextSpawn&&this.t<this.duration-1) {
        const roll=this.rand();
        const isHazard=roll<this.rules.hazard;
        const kind=isHazard?'clock':roll<this.rules.hazard+.11?'blossom':roll<this.rules.hazard+.30?'coin':'envelope';
        this.items.push({id:++this.serial,x:.07+this.rand()*.86,y:-.07,hazard:isHazard,kind,sway:this.rand()*TAU,
          speed:(.19+this.rand()*.13+this.t/this.duration*.12)*this.rules.pace});
        this.nextSpawn=this.t+(.40-this.t/this.duration*.12)/this.rules.pace;
      }
      for(let i=this.items.length-1;i>=0;i--) {
        const v=this.items[i],prev=v.y;v.y+=v.speed*dt;
        if(prev<.81&&v.y>=.81&&Math.abs(v.x-this.basket)<this.basketHalf+.028) {
          this.lastHit={x:this.basket,y:.81};
          if(v.hazard){this.combo=0;this.feverUntil=0;this.feedback('Tránh deadline!');this.emitBurst('miss',this.basket,.81);this.effect('miss');}
          else {
            this.combo++;if(v.kind==='blossom')this.feverUntil=this.t+4.5;
            const fever=this.t<this.feverUntil?2:1;
            const mult=this.combo>=5?5:this.combo>=3?3:this.combo>=2?2:1;
            const base=v.kind==='blossom'?40:v.kind==='coin'?25:10,pts=base*mult*fever;
            if(v.kind==='coin')this.caughtCoins++;else if(v.kind==='blossom')this.caughtBlossoms++;else this.caughtEnvelopes++;
            this.catchScore+=pts;
            const label=v.kind==='blossom'?'✦ Mai Vàng ×2! +':v.kind==='coin'?'✦ Tiền vàng +':'+';
            this.feedback(label+pts+(mult>1?' · Combo ×'+mult:''));
            this.emitBurst(v.kind==='blossom'?'win':'gold',this.basket,.81);
            this.effect(v.kind==='envelope'?'catch':'gold');this.checkWin();
          }
          this.items.splice(i,1);
        }else if(v.y>1.08){if(!v.hazard)this.combo=0;this.items.splice(i,1);}
      }
    }
    if(this.id==='pigs') {
      if(this.t>this.pigComboUntil)this.pigCombo=0;
      for(const p of this.pigs)if(p.up&&p.until<=this.t)p.up=false;
      const fever=this.t>this.duration-9;
      if(this.t>=this.nextSpawn&&this.t<this.duration-.5) {
        const free=this.pigs.filter(p=>!p.up);
        if(free.length) {
          const p=free[Math.floor(this.rand()*free.length)];p.up=true;p.gold=this.rand()<(fever?.32:.14);
          p.until=this.t+(1.25+this.rand()*.65)/this.rules.pace;p.born=this.t;
        }
        this.nextSpawn=this.t+(fever?.38:.48)/this.rules.pace;
      }
    }
    if(this.id==='race')this.tickRace(dt);
    if(this.id==='wheel') {
      if(!this.spin&&this.t>=3)this.startSpin();
      if(this.spin&&!this.spin.done) {
        const p=clamp((this.t-this.spin.start)/5);this.spin.angle=this.spin.end*(1-Math.pow(1-p,4));
        const peg=Math.floor(this.spin.angle/(Math.PI/6));
        if(peg!==this.spin.lastPeg){this.spin.lastPeg=peg;this.spin.clapper=1;this.effect('tick');}
        this.spin.clapper=Math.max(0,(this.spin.clapper||0)-dt*7);
        if(p>=1){this.spin.done=true;this.prize=PRIZES[this.spin.index];this.wheelScore=PRIZE_POINTS[this.spin.index]||15;this.markWin();}
      }
    }
  }
  hud() {
    const timed=['catch','pigs','race','wheel'].includes(this.id);
    return {
      id:this.id,awaitingStart:this.awaitingStart,line:this.id==='mc'?LINES[Math.min(LINES.length-1,Math.floor(this.t/(16/LINES.length)))]:'',
      seconds:timed?Math.max(0,Math.ceil(this.duration-this.t)):0,
      score:this.id==='catch'?this.catchScore:this.id==='pigs'?this.pigScore:this.id==='race'?this.raceScore:this.total,
      combo:this.combo,fever:this.t<this.feverUntil,pigCombo:this.pigCombo,note:this.t<this.noteUntil?this.note:'',prize:this.prize,spinning:!!this.spin&&!this.spin.done,
      board:this.board,total:this.total,target:this.target(),won:this.won,celebrating:this.t<this.winUntil,
      results:this.results,mode:this.mode,
      race:this.id==='race'?{distance:Math.min(RACE_LENGTH,Math.floor(this.race.distance)),hits:this.race.hits,
        finished:this.race.finished,speed:Math.round(this.race.speed)}:null
    };
  }
}
