import {loadCountdown,Countdown3D,CountdownCanvas,countdownFrame,countdownDuration,celebrationDuration} from './countdown.js';
import {loadRiver,River3D,RiverCanvas,RIVER_DURATION} from './river.js';
import {FestivalState,STAGES} from './festival-state.js';
import {FestivalWorld} from './festival-world.js';
import {FestivalFlat} from './festival-flat.js';
import {ModelBank} from './model-loader.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const ORDER=['countdown','river',...STAGES.map(s=>s[0])];
function wipeFor(from,to) {
  if(to==='flowers') return 'petals';
  if(to==='tribute') return 'cloud';
  if(to==='mc'||to==='awards') return 'portal';
  if(from==='tribute'||to==='catch'||to==='pigs'||to==='race'||to==='wheel') return 'portal';
  return 'light';
}
export class FestivalDirector {
  constructor({SpaceScene,CanvasScene,AmbientAudio,Intro3D,nebula,status,reduced,replaceCanvas,onLost}) {
    Object.assign(this,{SpaceScene,CanvasScene,AmbientAudio,Intro3D,nebula,status,reduced,replaceCanvas,onLost});
    this.audio=new AmbientAudio();this.state=new FestivalState(k=>this.audio.effect(k));
    this.phase='loading';this.id='intro';this.elapsed=0;this.time=0;this.last=0;
    this.look={x:0,y:0};this.lastHud='';this.lastDigit='';this.wishHold=false;this.paused=false;
  }
  async init() {
    const bg=this.nebula();this.bg=bg;
    try {
      const T=await Promise.race([import('three'),new Promise((_,r)=>setTimeout(()=>r(Error('timeout')),8000))]);
      this.T=T;this.scene=new this.SpaceScene(T,bg);this.scene.init();this.scene.bloom();
      this.models=new ModelBank(T);this.scene.models=this.models;this.models.preloadBackground(3);
      await this.scene.prepareEnvironment().catch(()=>{});
      if(this.Intro3D&&!this.isFlat) {
        try {this.introVisual=new this.Intro3D(T,this.scene);} catch {}
      }
      this.onLost(()=>this.fallback());
      await Promise.all([
        Promise.race([loadCountdown(),new Promise((_,r)=>setTimeout(()=>r(Error('timeout')),8000))])
          .then(a=>{this.assets=a;}).catch(()=>{}),
        Promise.race([loadRiver(),new Promise((_,r)=>setTimeout(()=>r(Error('timeout')),8000))])
          .then(a=>{this.riverAssets=a;}).catch(()=>{})
      ]);
    } catch {this.fallback();}
    addEventListener('resize',()=>{this.scene?.resize();this.visual?.resize?.();});
    document.addEventListener('visibilitychange',()=>{this.last=0;this.audio.visibility(document.hidden);});
    const point=e=>{
      this.look={x:(e.clientX/innerWidth-.5)*2,y:(.5-e.clientY/innerHeight)*2};
      if(this.phase!=='playing'||this.transitioning||e.target?.closest?.('button,input,textarea,form,a')) return;
      const nx=e.clientX/innerWidth,ny=e.clientY/innerHeight;
      if(this.id==='lanterns'&&e.type==='pointerdown') {
        this.visual?.touchLantern?.(nx,ny);
        return;
      }
      this.state.pointer(nx,ny,e.type==='pointerdown');
    };
    addEventListener('pointermove',point);addEventListener('pointerdown',point);
    for(const type of ['keydown','keyup']) addEventListener(type,e=>{
      if(e.target?.closest?.('input,textarea,button,a'))return;
      if(this.phase==='playing'&&!this.transitioning&&['catch','pigs','race','wheel'].includes(this.id)) {
        if(['ArrowLeft','ArrowRight',' ','Enter'].includes(e.key))e.preventDefault();
        this.state.key(e.key.length===1?e.key.toLowerCase():e.key,type==='keydown');
      }
    });
    addEventListener('blur',()=>this.state.keys.clear());
    addEventListener('pagehide',e=>{if(!e.persisted){cancelAnimationFrame(this.raf);this.clear();this.scene?.dispose();this.audio.dispose();}});
    this.phase='ready';this.status('ready');this.raf=requestAnimationFrame(t=>this.frame(t));
  }
  clear() {
    this.introVisual?.dispose?.();this.introVisual=null;
    this.visual?.dispose?.();this.visual=null;
  }
  fallback() {
    const id=this.id;this.clear();this.scene?.dispose();this.replaceCanvas();
    this.scene=new this.CanvasScene(this.bg);this.scene.init();this.isFlat=true;
    if(id!=='intro') this.make(id);
  }
  make(id) {
    if(id==='countdown') {
      if(!this.isFlat&&this.assets) {
        try {this.visual=new Countdown3D(this.T,this.scene,this.assets);return;} catch {}
      }
      this.visual=new CountdownCanvas();return;
    }
    if(id==='river') {
      if(!this.isFlat&&this.riverAssets) {
        try {this.visual=new River3D(this.T,this.scene,this.riverAssets,this.audio);return;} catch {}
      }
      this.visual=new RiverCanvas(this.audio);return;
    }
    if(STAGES.some(s=>s[0]===id)) {
      if(!this.isFlat&&this.riverAssets) {
        try {
          if(!this.world)this.world=new FestivalWorld(this.T,this.scene,this.riverAssets,this.state);
          this.world.enter(id);this.visual=this.world;return;
        } catch(err) {
          console.warn('Dùng cảnh dự phòng',err);
          this.world?.dispose();this.world=null;
        }
      }
      this.visual=new FestivalFlat(this.state);
    }
  }
  switchTo(id) {
    this.state.finishRound(this.id);
    this.scene.focus?.(null);
    if(this.introVisual){this.introVisual.dispose();this.introVisual=null;}
    // Giữ môi trường PBR giữa các cảnh cùng bộ dựng, giải phóng khi rời bộ dựng.
    const nextWorld=STAGES.some(s=>s[0]===id)&&this.visual===this.world&&!!this.world;
    if(nextWorld) {this.visual=null;} else {
      this.clear();if(this.world){this.world=null;}
    }
    this.id=id;this.elapsed=0;this.lastDigit='';
    if(id==='countdown') this.audio.start(true,10);
    if(STAGES.some(s=>s[0]===id))this.state.enter(id);
    this.audio.setMood(id==='countdown'?'intro':id);
    this.make(id);
    this.lastHud='';this.publishHud();
  }
  transition(id) {
    if(this.transitioning)return;
    const kind=wipeFor(this.id,id);
    this.transitioning={to:id,t:0,switched:false,kind};
    window.partyWipe=kind;this.status('scene-transition');
  }
  publishHud() {
    const hud={...this.state.hud(),stageId:this.id,elapsed:this.elapsed,paused:this.paused};
    const key=JSON.stringify(hud);
    if(key===this.lastHud)return;
    this.lastHud=key;window.partyHud=hud;dispatchEvent(new Event('party-hud'));
  }
  frame(ms) {
    const raw=this.last?(ms-this.last)/1000:0;this.last=ms;
    if(!document.hidden) {
      const dt=this.paused?0:Math.min(Math.max(raw,0),.15);this.time+=dt;
      const wishHold=this.id==='lanterns'&&this.wishHold;
      const tr=this.transitioning;
      if(tr) {
        const tdt=Math.min(Math.max(raw,0),.12);
        tr.t+=tdt;const p=clamp(tr.t/.36),cover=smooth(p<.5?p*2:(1-p)*2),css=document.documentElement.style;
        css.setProperty('--wipe-cover',String(cover));css.setProperty('--iris-radius',(cover*83)+'vmax');
        css.setProperty('--iris-strength',String(cover));css.setProperty('--iris-angle',((p-.5)*68)+'deg');
        css.setProperty('--wipe-progress',String(p));
        if(p>=.5&&!tr.switched){tr.switched=true;this.switchTo(tr.to);this.last=performance.now();}
        if(p>=1) {
          css.setProperty('--wipe-cover','0');css.setProperty('--iris-strength','0');
          this.transitioning=null;this.phase='playing';
          this.status(this.id==='countdown'?'countdown':this.id);
        }
      } else if(this.phase==='playing') {
        if(!wishHold&&!this.paused)this.elapsed+=dt;
        if(this.id==='countdown') {
          const f=countdownFrame(this.elapsed);
          if(f.text!==this.lastDigit) {
            this.lastDigit=f.text;this.audio.cue(f.final);this.status(f.final?'celebrate':'countdown',f.text);
          }
          if(this.elapsed>=countdownDuration+celebrationDuration)this.transition('river');
        } else if(this.id==='river') {
          if(this.elapsed>=RIVER_DURATION)this.transition('mc');
        } else if(this.id!=='intro'&&!wishHold) {
          if(!this.paused)this.state.tick(dt);
          this.publishHud();
          const i=STAGES.findIndex(s=>s[0]===this.id);
          if(i>=0&&i<STAGES.length-1&&!this.state.awaitingStart&&this.state.t>=STAGES[i][1])this.transition(STAGES[i+1][0]);
        }
      }
      if(this.id==='intro')this.introVisual?.update(this.time,this.look,this.reduced.matches);
      else if(this.id==='countdown')this.visual?.update(countdownFrame(this.elapsed),this.time,this.reduced.matches);
      else if(this.id==='river')this.visual?.update(this.elapsed,dt,this.reduced.matches);
      else if(this.visual instanceof FestivalWorld||this.visual instanceof FestivalFlat)
        this.visual.update(['lanterns','closing','end'].includes(this.id)?this.time:this.state.t,dt,this.state,this.reduced.matches);
      const locked=this.id==='countdown';
      const rendered=this.id==='river'||this.visual instanceof FestivalWorld;
      if(!(this.visual instanceof FestivalFlat)&&!(this.visual instanceof RiverCanvas))
        this.scene.update(this.time,0,this.look,locked,rendered);
      if(raw>0){this.samples=(this.samples||0)+1;this.sampleTime=(this.sampleTime||0)+Math.min(raw,1);}
      if(this.sampleTime>4) {
        if(this.samples/this.sampleTime<29){this.scene.lower?.();this.visual?.adapt?.();}
        this.samples=0;this.sampleTime=0;
      }
    }
    this.raf=requestAnimationFrame(t=>this.frame(t));
  }
  start(stageId='countdown') {
    if(this.phase==='ready') {
      this.paused=false;this.state.reset();this.phase='playing';
      if(stageId!=='countdown')this.audio.start(false);
      else this.audio.start(false);
      this.transition(ORDER.includes(stageId)?stageId:'countdown');
    }
  }
  jumpTo(stageId) {
    if(this.transitioning||!ORDER.includes(stageId))return;
    if(this.phase==='ready'){this.start(stageId);return;}
    this.paused=false;this.wishHold=false;this.transition(stageId);
  }
  nextStage() {
    if(this.transitioning)return;
    const idx=ORDER.indexOf(this.id);
    if(idx>=0&&idx<ORDER.length-1)this.jumpTo(ORDER[idx+1]);
  }
  togglePause() {
    if(this.phase!=='playing')return;
    this.paused=!this.paused;this.publishHud();
  }
  reset() {
    if(this.transitioning)return;
    this.clear();this.world?.dispose?.();this.world=null;this.id='intro';this.phase='ready';this.elapsed=0;this.paused=false;this.state.reset();
    if(this.Intro3D&&!this.isFlat) {
      try {this.introVisual=new this.Intro3D(this.T,this.scene);} catch {}
    }
    this.audio.pause();
    this.audio.setMood('intro');this.status('ready');
  }
  spin(){if(!this.transitioning){this.state.startSpin();this.publishHud();}}
  startGame(){if(!this.transitioning){this.state.startGame();this.publishHud();}}
  skipGame(){if(!this.transitioning){this.nextStage();}}
  wish(text){if(!this.transitioning&&this.state.addWish(text)){this.publishHud();return true;}return false;}
  setWishHold(value){this.wishHold=!!value;}
  showWishForm(){if(this.id==='closing'&&!this.transitioning)this.transition('end');}
  setName(name){this.state.name=String(name).trim().slice(0,20)||'Người chơi';}
  setMode(mode){if(this.phase==='ready')this.state.setMode(mode);}
  setGraphics(preset){if(this.phase==='ready'&&['auto','high','light'].includes(preset))this.scene.setQuality?.(preset);}
  mute(value){this.audio.mute(value);}
}
