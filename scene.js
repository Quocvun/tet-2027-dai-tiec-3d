import {loadCountdown,Countdown3D,CountdownCanvas,countdownFrame,countdownDuration,celebrationDuration} from './countdown.js';
import {loadRiver,River3D,RiverCanvas,RIVER_DURATION} from './river.js';
import {FestivalDirector} from './director.js';
import {Intro3D} from './intro-3d.js';

let canvas = document.getElementById('sky');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const smooth = x => { x=clamp(x,0,1); return x*x*(3-2*x); };
let seed=2027;
function random() {
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
}
function status(value,number='') {
  window.partyStatus=value;
  window.partyNumber=number;
  dispatchEvent(new Event('party-status'));
}

// Bản đồ tinh vân được tạo tại máy để cảnh luôn có nền khi CDN mất kết nối.
function nebula() {
  const c=document.createElement('canvas'); c.width=768; c.height=512;
  const ctx=c.getContext('2d'), image=ctx.createImageData(c.width,c.height);
  function hash(x,y) {
    let n=Math.imul(x,374761393)+Math.imul(y,668265263);
    n=Math.imul(n^(n>>>13),1274126177);
    return ((n^(n>>>16))>>>0)/4294967295;
  }
  function noise(x,y) {
    const ix=Math.floor(x),iy=Math.floor(y),u=smooth(x-ix),v=smooth(y-iy);
    const a=hash(ix,iy)*(1-u)+hash(ix+1,iy)*u;
    const b=hash(ix,iy+1)*(1-u)+hash(ix+1,iy+1)*u;
    return a*(1-v)+b*v;
  }
  for(let y=0;y<c.height;y++) for(let x=0;x<c.width;x++) {
    const u=x/c.width,v=y/c.height;
    let f=0,amp=.53,scale=3;
    for(let k=0;k<5;k++) { f+=amp*noise(u*scale+13*k,v*scale+7*k); amp*=.5; scale*=2.1; }
    const band=Math.exp(-Math.pow((v-(.83-.66*u)+.16*(f-.5))/.23,2));
    const cloud=band*Math.pow(f,1.45), warm=Math.exp(-((u-.76)**2+(v-.43)**2)/.09);
    const filament=band*Math.pow(1-Math.abs(noise(u*23+f*3,v*23)*2-1),5);
    const i=(y*c.width+x)*4;
    image.data[i]=5+14*f+cloud*(66+35*warm)+filament*8;
    image.data[i+1]=10+18*f+cloud*48+filament*7;
    image.data[i+2]=27+33*f+cloud*(91-24*warm)+filament*12;
    image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);
  for(let i=0;i<2200;i++) {
    const u=random(),v=.83-.66*u+(random()+random()+random()-1.5)*.27;
    ctx.fillStyle='rgba(214,222,255,'+(.08+random()*.3)+')';
    ctx.fillRect(u*c.width,v*c.height,.4+random()*.8,.4+random()*.8);
  }
  return c;
}

class AmbientAudio {
  constructor(){
    this.muted=false; this.step=0; this.enabled=false; this.mood='intro';
    this.track=document.getElementById('theme-song')||new Audio('./assets/tet-dong-day.mp3');
    this.track.loop=true; this.track.preload='auto'; this.track.volume=.46;
  }
  async start(resetTrack=false) {
    this.enabled=true;
    try {
      if(!this.ctx) {
        const AudioContextClass=window.AudioContext||window.webkitAudioContext;
        if(!AudioContextClass) {
          if(resetTrack)this.track.currentTime=0;
          await this.track.play();
          return;
        }
        this.ctx=new AudioContextClass();
        const c=this.ctx;
        this.master=c.createGain(); this.master.gain.value=this.muted?0:.32;
        const compressor=c.createDynamicsCompressor();
        this.master.connect(compressor); compressor.connect(c.destination);
        this.reverb=c.createConvolver();
        const impulse=c.createBuffer(2,c.sampleRate*1.8,c.sampleRate);
        for(let ch=0;ch<2;ch++) {
          const a=impulse.getChannelData(ch);
          for(let i=0;i<a.length;i++) a[i]=(Math.random()*2-1)*Math.pow(1-i/a.length,3);
        }
        this.reverb.buffer=impulse;
        const wet=c.createGain(); wet.gain.value=.19;
        this.reverb.connect(wet); wet.connect(this.master);
      }
      await this.ctx.resume();
      this.track.muted=this.muted;
      if(resetTrack) this.track.currentTime=0;
      if(this.track.paused||resetTrack) await this.track.play();
      this.autoplayBlocked=false;
    } catch { /* Trình duyệt có thể từ chối âm thanh. */ }
  }
  note(freq,t,d,volume,type='sine') {
    const c=this.ctx,osc=c.createOscillator(),g=c.createGain();
    osc.type=type; osc.frequency.value=freq;
    g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(volume,t+.07);
    g.gain.exponentialRampToValueAtTime(.0001,t+d);
    osc.connect(g); g.connect(this.master); g.connect(this.reverb);
    osc.start(t); osc.stop(t+d+.03);
    osc.onended=()=>{osc.disconnect();g.disconnect();};
  }
  mute(value) {
    this.muted=value;
    if(this.track) this.track.muted=value;
    if(this.master) this.master.gain.setTargetAtTime(value?0:.32,this.ctx.currentTime,.06);
  }
  visibility(hidden) {
    if(!this.ctx||!this.enabled) return;
    if(hidden) this.ctx.suspend().catch(()=>{});
    else this.start();
  }
  cue(final=false) {
    if(!this.ctx||this.ctx.state!=='running'||!this.enabled) return;
    const t=this.ctx.currentTime+.025;
    if(final) {
      [261.63,329.63,392,523.25,659.25].forEach((f,i)=>this.note(f,t+i*.065,1.5,.065));
    } else {
      this.note(440,t,.36,.085,'sine');
      this.note(880,t+.025,.24,.025,'triangle');
    }
  }
  effect(kind) {
    if(!this.ctx||this.ctx.state!=='running'||!this.enabled)return;
    const t=this.ctx.currentTime+.015;
    if(kind==='tick') {
      this.note(1220,t,.038,.065,'triangle');
      return;
    }
    if(kind==='pig') {
      this.note(135,t,.14,.16,'sine');
      [880,1174.66].forEach((f,i)=>this.note(f,t+i*.03,.2,.055,'triangle'));
      return;
    }
    if(kind==='splash') {
      this.noiseBurst(t,.28,.09,900,260,0);
      this.note(140,t,.18,.08,'sine');
      return;
    }
    const notes={
      catch:[659.25,880,1046.5],
      gold:[783.99,987.77,1174.66,1567.98],
      miss:[220,164.81,130.81],
      spin:[329.63,440,587.33],
      boost:[523.25,659.25,783.99,1046.5],
      win:[523.25,659.25,783.99,1046.5,1318.51],
      wish:[523.25,783.99,1046.5,1318.51]
    };
    (notes[kind]||[440]).forEach((f,i)=>this.note(f,t+i*.055,.34,kind==='win'||kind==='gold'?.075:.055,'sine'));
  }
  setMood(mood) {
    this.mood=mood;
  }
  ensureNoise() {
    if(!this.noise&&this.ctx) {
      this.noise=this.ctx.createBuffer(1,Math.ceil(this.ctx.sampleRate*2),this.ctx.sampleRate);
      const data=this.noise.getChannelData(0);
      for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
    }
  }
  noiseBurst(t,dur,amp,fStart,fEnd,pan=0) {
    if(!this.ctx||!this.enabled||this.ctx.state!=='running') return;
    this.ensureNoise();
    const c=this.ctx,source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
    source.buffer=this.noise;filter.type='bandpass';filter.Q.value=1.1;
    filter.frequency.setValueAtTime(fStart,t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60,fEnd),t+dur);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(amp,t+.015);
    gain.gain.exponentialRampToValueAtTime(.0001,t+dur);
    const stereo=c.createStereoPanner?c.createStereoPanner():null;
    source.connect(filter);filter.connect(gain);
    if(stereo){stereo.pan.value=Math.max(-.8,Math.min(.8,pan));gain.connect(stereo);stereo.connect(this.master);}
    else gain.connect(this.master);
    gain.connect(this.reverb);
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();stereo?.disconnect();};
    source.start(t);source.stop(t+dur+.05);
  }
  launch(pan=0) {
    if(!this.ctx||!this.enabled||this.ctx.state!=='running') return;
    this.noiseBurst(this.ctx.currentTime+.01,.42,.042,420,1650,pan);
  }
  firework(distance,pan=0) {
    if(!this.ctx||!this.enabled||this.ctx.state!=='running') return;
    const c=this.ctx,t=c.currentTime+Math.min(.45,distance/343);
    this.ensureNoise();
    const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
    source.buffer=this.noise;filter.type='lowpass';
    filter.frequency.setValueAtTime(1450,t);
    filter.frequency.exponentialRampToValueAtTime(135,t+1.2);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(.22,t+.018);
    gain.gain.exponentialRampToValueAtTime(.0001,t+1.4);
    const stereo=c.createStereoPanner?c.createStereoPanner():null;
    source.connect(filter);filter.connect(gain);
    if(stereo) {stereo.pan.value=Math.max(-.8,Math.min(.8,pan));gain.connect(stereo);stereo.connect(this.master);}
    else gain.connect(this.master);
    gain.connect(this.reverb);
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();stereo?.disconnect();};
    source.start(t);source.stop(t+1.45);
    this.note(72,t,.58,.22,'sine');
    for(let k=0;k<3;k++) this.noiseBurst(t+.22+k*.13,.09,.035,2800,1400,pan+(k-1)*.18);
  }
  pause() {
    this.enabled=false;
    this.track?.pause();
    this.ctx?.suspend().catch(()=>{});
  }
  dispose() {
    this.track?.pause();
    this.ctx?.close().catch(()=>{});
    this.ctx=null;
  }
}

class SpaceScene {
  constructor(THREE,background) { this.THREE=THREE; this.background=background; }
  init() {
    const T=this.THREE;
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.toneMapping=T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.05;
    this.scene=new T.Scene();
    this.bg=new T.CanvasTexture(this.background); this.bg.colorSpace=T.SRGBColorSpace;
    this.scene.background=this.bg;
    this.camera=new T.PerspectiveCamera(56,1,.1,180);
    this.camera.position.z=18;
    const gl=this.renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
    const software=debug&&/swiftshader|llvmpipe|software|softpipe/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
    // Bộ dựng phần mềm thường làm treo cảnh có phản chiếu và hạt. Dùng Canvas khi không có GPU.
    if(software)throw Error('WebGL đang dùng bộ dựng phần mềm');
    this.preset='auto';this.quality=matchMedia('(pointer: coarse)').matches?1:2;
    this.count=6000;
    const positions=new Float32Array(this.count*3), sizes=new Float32Array(this.count);
    const phases=new Float32Array(this.count), tints=new Float32Array(this.count*3);
    for(let i=0;i<this.count;i++) {
      const x=(random()-.5)*130, z=-65+random()*70;
      let y=(random()-.5)*76;
      if(i%3===0) y=-x*.34+(random()+random()+random()-1.5)*13;
      positions.set([x,y,z],i*3);
      sizes[i]=random()<.055?2.8+random()*2.3:.65+random()*1.65;
      phases[i]=random()*Math.PI*2;
      const warm=random()<.19;
      tints.set(warm?[1,.73,.37]:[.54+random()*.3,.72+random()*.2,1],i*3);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(positions,3));
    geometry.setAttribute('aSize',new T.BufferAttribute(sizes,1));
    geometry.setAttribute('aPhase',new T.BufferAttribute(phases,1));
    geometry.setAttribute('aTint',new T.BufferAttribute(tints,3));
    this.starMaterial=new T.ShaderMaterial({
      uniforms:{uTime:{value:0},uRatio:{value:1},uMotion:{value:1}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 aTint;
        uniform float uTime;
        uniform float uRatio;
        uniform float uMotion;
        varying vec3 vTint;
        varying float vGlow;
        void main() {
          vec4 p=modelViewMatrix*vec4(position,1.0);
          gl_Position=projectionMatrix*p;
          gl_PointSize=clamp(aSize*uRatio*26.0/max(12.0,-p.z),1.0,16.0);
          vTint=aTint;
          vGlow=0.78+0.22*uMotion*sin(uTime*1.3+aPhase);
        }`,
      fragmentShader:`
        varying vec3 vTint;
        varying float vGlow;
        void main() {
          vec2 p=gl_PointCoord-0.5;
          float r=length(p);
          float core=exp(-r*r*42.0);
          float halo=exp(-r*r*12.0)*0.30;
          float cross=(exp(-abs(p.x)*48.0-abs(p.y)*7.0)+exp(-abs(p.y)*48.0-abs(p.x)*7.0))*0.14;
          float a=(core+halo+cross)*(1.0-smoothstep(0.40,0.50,r))*vGlow;
          gl_FragColor=vec4(vTint*1.8,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    this.stars=new T.Points(geometry,this.starMaterial);
    this.scene.add(this.stars);
    this.meteors=[];
    for(let k=0;k<2;k++) {
      const g=new T.BufferGeometry(),p=new Float32Array(32*3),colors=new Float32Array(32*3);
      for(let j=0;j<32;j++) {
        const a=(1-j/32)**2;
        colors.set([a*.72,a*.86,a],j*3);
      }
      g.setAttribute('position',new T.BufferAttribute(p,3));
      g.setAttribute('color',new T.BufferAttribute(colors,3));
      const m=new T.LineBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
      const line=new T.Line(g,m); line.frustumCulled=false; this.scene.add(line);
      this.meteors.push({line,offset:k*3.8+1});
    }
    this.resize();
  }
  resize() {
    const w=innerWidth,h=innerHeight,T=this.THREE;
    const ratio=Math.min(devicePixelRatio||1,[.85,1.25,1.5][this.quality]);
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w,h,false);
    this.camera.aspect=w/h; this.camera.updateProjectionMatrix();
    this.starMaterial.uniforms.uRatio.value=ratio;
    this.stars.geometry.setDrawRange(0,[1800,3600,6000][this.quality]);
    this.composer?.setSize(w,h);
  }
  async bloom() {
    if(this.quality<2||this.composer||this.bloomLoading) return;
    this.bloomLoading=true;
    try {
      const [{EffectComposer},{RenderPass},{UnrealBloomPass},{OutputPass},bokeh]=await Promise.all([
        import('three/addons/postprocessing/EffectComposer.js'),
        import('three/addons/postprocessing/RenderPass.js'),
        import('three/addons/postprocessing/UnrealBloomPass.js'),
        import('three/addons/postprocessing/OutputPass.js'),
        import('three/addons/postprocessing/BokehPass.js').catch(()=>({}))
      ]);
      if(this.disposed||this.quality<2) return;
      const T=this.THREE;
      this.composer=new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene,this.camera));
      if(bokeh.BokehPass) {
        this.bokehPass=new bokeh.BokehPass(this.scene,this.camera,{focus:8,aperture:.00022,maxblur:.0035});
        this.bokehPass.enabled=false;this.composer.addPass(this.bokehPass);
      }
      this.bloomPass=new UnrealBloomPass(new T.Vector2(innerWidth,innerHeight),.28,.42,1.02);
      this.composer.addPass(this.bloomPass);
      this.outputPass=new OutputPass(); this.composer.addPass(this.outputPass);
      this.resize();
    } catch { /* Điểm sáng vẫn có quầng sáng trong shader. */ }
    finally {this.bloomLoading=false;}
  }
  setQuality(preset) {
    if(this.preset===preset)return;
    this.preset=preset;
    const q=preset==='high'?2:preset==='light'?0:matchMedia('(pointer: coarse)').matches?1:2;
    this.quality=q;
    if(q<2)this.releaseComposer();
    this.resize();if(q===2)this.bloom();
  }
  releaseComposer() {
    if(!this.composer)return;
    this.bloomPass?.dispose();this.bokehPass?.dispose();this.outputPass?.dispose();this.composer.dispose();
    this.bloomPass=null;this.bokehPass=null;this.outputPass=null;this.composer=null;
  }
  focus(distance) {
    if(!this.bokehPass)return;
    this.bokehPass.enabled=distance!==null;
    if(distance!==null)this.bokehPass.uniforms.focus.value=distance;
  }
  update(t,flight,look,locked=false,river=null) {
    if(river) {
      if(this.composer&&this.quality===2) this.composer.render();
      else this.renderer.render(this.scene,this.camera);
      return;
    }
    const motion=reduced.matches?0:1, p=smooth(flight/7);
    this.starMaterial.uniforms.uTime.value=t;
    this.starMaterial.uniforms.uMotion.value=motion;
    if(locked) {
      this.camera.position.set(0,0,18);
      this.camera.lookAt(0,0,0);
    } else {
    this.camera.position.set(
      motion*(Math.sin(t*.19)*.35+look.x*1.1),
      motion*(Math.cos(t*.16)*.24+look.y*.8),
      18-motion*p*5
    );
    this.camera.lookAt(0,0,-22);
    }
    for(const {line,offset} of this.meteors) {
      const cycle=(t+offset)%9, f=cycle/1.05;
      line.visible=!!motion&&f<1;
      if(!line.visible) continue;
      const a=line.geometry.attributes.position;
      const x=23-f*49,y=15-f*22,z=-22;
      for(let j=0;j<32;j++) {
        const q=j/31;
        a.setXYZ(j,x+q*5,y+q*2.25,z);
      }
      a.needsUpdate=true; line.material.opacity=Math.sin(Math.PI*f)*.9;
    }
    if(this.composer&&this.quality===2) this.composer.render();
    else this.renderer.render(this.scene,this.camera);
  }
  lower() {
    if(this.quality>0) {
      this.quality--;
      if(this.quality<2)this.releaseComposer();
      this.resize();
    }
  }
  async prepareEnvironment() {
    if(this.sharedEnv) return this.sharedEnv;
    const T=this.THREE,pm=new T.PMREMGenerator(this.renderer);
    try {
      const hdr=window.PARTY_ASSETS?.hdr;
      if(hdr) {
        const {RGBELoader}=await import('three/addons/loaders/RGBELoader.js');
        const raw=atob(hdr),bytes=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
        const data=new RGBELoader().parse(bytes.buffer);
        const tex=new T.DataTexture(data.data,data.width,data.height,T.RGBAFormat,data.type);
        tex.mapping=T.EquirectangularReflectionMapping;tex.colorSpace=T.LinearSRGBColorSpace;tex.needsUpdate=true;
        this.sharedEnvTarget=pm.fromEquirectangular(tex);tex.dispose();
      }
    } catch {}
    if(!this.sharedEnvTarget) {
      const {RoomEnvironment}=await import('three/addons/environments/RoomEnvironment.js');
      const room=new RoomEnvironment();
      this.sharedEnvTarget=pm.fromScene(room,.05);room.dispose();
    }
    pm.dispose();
    this.sharedEnv=this.sharedEnvTarget.texture;
    this.scene.environment=this.sharedEnv;
    return this.sharedEnv;
  }
  dispose() {
    this.disposed=true;
    this.sharedEnvTarget?.dispose();
    this.scene?.traverse(o=>{o.geometry?.dispose(); if(o.material) o.material.dispose();});
    this.bg?.dispose(); this.bloomPass?.dispose(); this.bokehPass?.dispose(); this.outputPass?.dispose();
    this.composer?.dispose(); this.renderer?.dispose();
  }
}

class CanvasScene {
  constructor(background) { this.background=background; }
  init() {
    this.ctx=canvas.getContext('2d'); this.stars=[];
    for(let i=0;i<1800;i++) this.stars.push([random(),random(),random(),random()]);
    this.resize();
  }
  resize() {
    this.ratio=Math.min(devicePixelRatio||1,1.25);
    canvas.width=Math.round(innerWidth*this.ratio); canvas.height=Math.round(innerHeight*this.ratio);
    this.back=document.createElement('canvas');this.back.width=canvas.width;this.back.height=canvas.height;
    const c=this.back.getContext('2d');c.drawImage(this.background,0,0,this.back.width,this.back.height);
    for(const [x,y,b] of this.stars) {
      c.fillStyle='rgba(215,230,255,'+(.4+b*.45)+')';
      c.fillRect(x*this.back.width,y*this.back.height,(.5+b*b*1.7)*this.ratio,(.5+b*b*1.7)*this.ratio);
    }
  }
  update(t,flight,look) {
    const c=this.ctx,w=canvas.width,h=canvas.height,m=reduced.matches?0:1;
    c.drawImage(this.back,0,0,w,h);
    for(let i=0;i<60;i++) {
      const [x,y,b,p]=this.stars[i];
      const a=.45+b*.4+m*.13*Math.sin(t+p*12);
      const px=x*w+m*(Math.sin(t*.19)*3+look.x*5),py=y*h+m*look.y*4;
      c.fillStyle='rgba(215,230,255,'+a+')';
      c.beginPath(); c.arc(px,py,(.35+b*b*1.3)*this.ratio,0,Math.PI*2); c.fill();
    }
    const f=(t+1)%9/1.05;
    if(m&&f<1) {
      const x=w*(.9-f*.9),y=h*(.16+f*.33);
      const g=c.createLinearGradient(x,y,x+w*.11,y+h*.04);
      g.addColorStop(0,'rgba(255,244,204,'+Math.sin(Math.PI*f)+')');
      g.addColorStop(1,'rgba(150,193,255,0)');
      c.strokeStyle=g; c.lineWidth=2*this.ratio; c.beginPath();
      c.moveTo(x,y); c.lineTo(x+w*.11,y+h*.04); c.stroke();
    }
  }
  dispose() {}
}

window.party=new FestivalDirector({SpaceScene,CanvasScene,AmbientAudio,Intro3D,nebula,status,reduced,
  replaceCanvas:()=>{const next=canvas.cloneNode(false);canvas.replaceWith(next);canvas=next;},
  onLost:fn=>canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fn();},{once:true})
});
window.party.init();
