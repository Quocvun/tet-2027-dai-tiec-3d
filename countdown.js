const clamp=(v)=>Math.max(0,Math.min(1,v));
const smooth=(v)=>{v=clamp(v);return v*v*(3-2*v);};
const STEP=1, TOTAL=STEP*10, CELEBRATE=10;

export function countdownFrame(t) {
  if(t>=TOTAL) return {text:'2027',progress:0,age:t-TOTAL,final:true};
  const index=Math.min(9,Math.floor(t/STEP));
  const age=t-index*STEP;
  return {text:String(10-index),progress:smooth((age-.68)/(.47)),age,final:false};
}
export const countdownDuration=TOTAL;
export const celebrationDuration=CELEBRATE;

// Tải font cục bộ và các bộ dựng hình trước khi bắt đầu đếm.
export async function loadCountdown() {
  const [{TextGeometry},{FontLoader},{MeshSurfaceSampler},{RoomEnvironment},font]=await Promise.all([
    import('three/addons/geometries/TextGeometry.js'),
    import('three/addons/loaders/FontLoader.js'),
    import('three/addons/math/MeshSurfaceSampler.js'),
    import('three/addons/environments/RoomEnvironment.js'),
    window.PARTY_ASSETS?.font?Promise.resolve(window.PARTY_ASSETS.font):fetch('./assets/helvetiker_bold.typeface.json').then(r=>{
      if(!r.ok) throw new Error('Không tải được font');
      return r.json();
    })
  ]);
  return {TextGeometry,MeshSurfaceSampler,RoomEnvironment,font:new FontLoader().parse(font)};
}

export class Countdown3D {
  constructor(T,space,assets) {
    this.T=T;this.space=space;this.assets=assets;this.key='';
    this.previousFog=space.scene.fog;space.scene.fog=new T.FogExp2(0x1b1530,.017);
    if(space.sharedEnv) {
      space.scene.environment=space.sharedEnv;
    } else {
      const pmrem=new T.PMREMGenerator(space.renderer),room=new assets.RoomEnvironment();
      this.environment=pmrem.fromScene(room,.04);
      space.scene.environment=this.environment.texture;
      room.dispose();pmrem.dispose();
    }
    this.root=new T.Group();space.scene.add(this.root);
    this.number=new T.Group();this.root.add(this.number);
    const foil=document.createElement('canvas');foil.width=foil.height=512;
    const fc=foil.getContext('2d'),gradient=fc.createLinearGradient(70,0,420,512);
    [[0,'#815014'],[.12,'#d79b30'],[.22,'#fff0a4'],[.29,'#e8b74d'],
      [.43,'#a56a19'],[.49,'#f9d77a'],[.53,'#fff4b5'],[.65,'#d7a13a'],
      [.79,'#94601b'],[.91,'#f6cb6a'],[1,'#b67820']].forEach(([p,c])=>gradient.addColorStop(p,c));
    fc.fillStyle=gradient;fc.fillRect(0,0,512,512);
    for(let i=0;i<650;i++) {
      const y=(i*173)%512,x=(i*97)%512;
      fc.fillStyle=i%2?'rgba(255,241,174,.055)':'rgba(62,28,4,.06)';
      fc.fillRect(x,y,18+(i*29)%110,.65);
    }
    this.foil=new T.CanvasTexture(foil);this.foil.colorSpace=T.SRGBColorSpace;
    this.gold=new T.MeshPhysicalMaterial({
      color:0xffffff,map:this.foil,metalness:.68,roughness:.22,clearcoat:.85,
      clearcoatRoughness:.16,emissive:0x6c3405,emissiveIntensity:.25,
      transparent:true
    });
    this.root.add(new T.HemisphereLight(0xffedc7,0x53301c,1.8));
    const key=new T.DirectionalLight(0xffe2a0,4);
    key.position.set(3,5,8);this.root.add(key);
    const rim=new T.PointLight(0xff9f32,65,24);
    rim.position.set(-4,2,1);this.root.add(rim);
    const fill=new T.DirectionalLight(0x91baff,2);
    fill.position.set(-4,-2,5);this.root.add(fill);
    this.rings=new T.Group();this.root.add(this.rings);
    this.ringMaterial=new T.LineBasicMaterial({color:0xeab45b,transparent:true,opacity:.43,blending:T.AdditiveBlending,depthWrite:false});
    const ringPoints=[];
    for(let n=0;n<3;n++) {
      const radius=1+n*.06;
      for(let arc=0;arc<16;arc++) {
        const points=[];
        for(let j=0;j<=9;j++) {
          const a=(arc+(j/9)*.72)*Math.PI*2/16;
          points.push(new T.Vector3(Math.cos(a)*radius,Math.sin(a)*radius,0));
        }
        for(let j=1;j<points.length;j++) ringPoints.push(points[j-1],points[j]);
      }
    }
    this.rings.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(ringPoints),this.ringMaterial));
    this.bezelMat=new T.MeshPhysicalMaterial({color:0xe3b154,metalness:.84,roughness:.22,clearcoat:.7,emissive:0x4a2404,emissiveIntensity:.35});
    this.outerTorus=new T.Mesh(new T.TorusGeometry(1.16,.014,12,72),this.bezelMat);
    this.innerTorus=new T.Mesh(new T.TorusGeometry(.94,.009,10,64),this.bezelMat);
    this.rings.add(this.outerTorus,this.innerTorus);
    const nodeGeo=new T.OctahedronGeometry(.032,0);
    for(let k=0;k<12;k++) {
      const a=k*Math.PI*2/12;
      const node=new T.Mesh(nodeGeo,this.bezelMat);
      node.position.set(Math.cos(a)*1.16,Math.sin(a)*1.16,0);
      node.rotation.z=a;
      this.rings.add(node);
    }
    this.shockMat=new T.MeshBasicMaterial({color:0xffdf8e,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
    this.shockRing=new T.Mesh(new T.RingGeometry(.85,.92,48),this.shockMat);
    this.shockRing.position.z=-.8;
    this.root.add(this.shockRing);
    this.rings.position.z=-1.5;

    const ribCount=space.quality===0?260:520;
    const ribPos=new Float32Array(ribCount*3),ribSeed=new Float32Array(ribCount);
    for(let i=0;i<ribCount;i++) {
      ribSeed[i]=i/ribCount;
      ribPos.set([0,0,0],i*3);
    }
    const ribGeo=new T.BufferGeometry();
    ribGeo.setAttribute('position',new T.BufferAttribute(ribPos,3));
    ribGeo.setAttribute('aSeed',new T.BufferAttribute(ribSeed,1));
    this.ribbonMat=new T.ShaderMaterial({
      uniforms:{uTime:{value:0},uRatio:{value:1},uAlpha:{value:0}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        attribute float aSeed;
        uniform float uTime,uRatio,uAlpha;
        varying float vAlpha,vSeed;
        void main(){
          float arm=mod(floor(aSeed*2.0),2.0);
          float a=aSeed*18.8495+uTime*2.4+arm*3.14159;
          float rad=2.8+1.8*sin(aSeed*6.283+uTime*1.3);
          vec3 p=vec3(cos(a)*rad,(aSeed-0.5)*7.5+sin(uTime*2.0+a)*0.45,sin(a)*rad*0.75-1.0);
          vec4 mv=modelViewMatrix*vec4(p,1.0);
          gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp((2.8+3.6*fract(aSeed*17.0))*uRatio*18.0/max(6.0,-mv.z),1.5,14.0);
          vAlpha=uAlpha*(0.45+0.55*sin(aSeed*3.14159));
          vSeed=fract(aSeed*7.0);
        }`,
      fragmentShader:`
        varying float vAlpha,vSeed;
        void main(){
          float r=length(gl_PointCoord-0.5);
          float a=exp(-r*r*22.0)*(1.0-smoothstep(0.36,0.5,r))*vAlpha;
          vec3 col=mix(vec3(1.0,0.42,0.18),vec3(1.0,0.9,0.52),vSeed);
          gl_FragColor=vec4(col*1.8,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    this.ribbons=new T.Points(ribGeo,this.ribbonMat);
    this.ribbons.frustumCulled=false;this.ribbons.visible=false;
    this.root.add(this.ribbons);

    this.celLanterns=new T.Group();this.celLanterns.visible=false;this.root.add(this.celLanterns);
    const lShell=new T.MeshPhysicalMaterial({color:0xff7438,emissive:0xff4d14,emissiveIntensity:1.5,roughness:.35});
    const lCap=new T.MeshStandardMaterial({color:0xf3c663,metalness:.8,roughness:.2});
    const lGeo=new T.SphereGeometry(.22,12,10),cGeo=new T.CylinderGeometry(.14,.14,.04,10);
    this.celLanternMats=[lShell,lCap,lGeo,cGeo];
    this.celLanternSeeds=Array.from({length:space.quality===0?8:14},(_,i)=>{
      const g=new T.Group();
      const s=new T.Mesh(lGeo,lShell);s.scale.set(1,1.3,1);g.add(s);
      const c=new T.Mesh(cGeo,lCap);c.position.y=.26;g.add(c);
      this.celLanterns.add(g);
      return {g,x:(i%2?1:-1)*(3.5+(i%5)*1.4),y:-6+(i*1.3)%10,z:-2-(i%4)*2.2,speed:.75+(i%3)*.25,phase:i*1.4};
    });

    const fwCols=[0xffd15c,0xff4d79,0x5be3ff,0x7cffb2,0xff9e44];
    this.celBursts=Array.from({length:5},(_,bi)=>{
      const fn=space.quality===0?160:320;
      const fpos=new Float32Array(fn*3),fvel=new Float32Array(fn*3),fs=new Float32Array(fn);
      for(let i=0;i<fn;i++) {
        const a=i*2.399963,y=1-2*(i+.5)/fn,r=Math.sqrt(1-y*y),spd=2.4+Math.random()*2.6;
        fpos.set([0,0,0],i*3);
        fvel.set([Math.cos(a)*r*spd,y*spd,Math.sin(a)*r*spd],i*3);
        fs[i]=Math.random();
      }
      const fg=new T.BufferGeometry();
      fg.setAttribute('position',new T.BufferAttribute(fpos,3));
      fg.setAttribute('aVelocity',new T.BufferAttribute(fvel,3));
      fg.setAttribute('aSeed',new T.BufferAttribute(fs,1));
      const fm=new T.ShaderMaterial({
        uniforms:{uProgress:{value:0},uRatio:{value:1},uTint:{value:new T.Color(fwCols[bi%fwCols.length])}},
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        vertexShader:`
          attribute vec3 aVelocity;attribute float aSeed;uniform float uProgress,uRatio;varying float vAlpha,vSeed;
          void main(){
            float p=clamp(uProgress,0.0,1.0);
            vec3 q=aVelocity*(1.0-exp(-p*2.6))*1.45;
            q.y-=p*p*1.4;
            vec4 mv=modelViewMatrix*vec4(q,1.0);
            gl_Position=projectionMatrix*mv;
            gl_PointSize=clamp((2.5+4.2*aSeed)*uRatio*18.0/max(6.0,-mv.z),1.5,15.0);
            vAlpha=(1.0-smoothstep(0.4,1.0,p))*(0.7+0.3*sin(p*25.0+aSeed*30.0));
            vSeed=aSeed;
          }`,
        fragmentShader:`
          uniform vec3 uTint;varying float vAlpha,vSeed;
          void main(){
            float r=length(gl_PointCoord-0.5);
            float a=exp(-r*r*22.0)*(1.0-smoothstep(0.36,0.5,r))*vAlpha;
            vec3 col=mix(uTint,vec3(1.0,0.92,0.6),vSeed*0.35);
            gl_FragColor=vec4(col*2.0,a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`
      });
      const pts=new T.Points(fg,fm);
      pts.position.set(((bi-2)*3.1),2.2+(bi%2)*1.6,-3.5-(bi%3)*1.8);
      pts.frustumCulled=false;pts.visible=false;this.root.add(pts);
      return {pts,fm,fg,offset:bi*1.45,cycle:2.4};
    });
    const petal=new T.Shape();
    petal.moveTo(0,0);petal.bezierCurveTo(-.12,.06,-.13,.22,0,.31);
    petal.bezierCurveTo(.13,.22,.12,.06,0,0);
    this.petalGeometry=new T.ShapeGeometry(petal,8);
    this.petalMaterial=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,transparent:true,
      opacity:.65,depthWrite:false,blending:T.AdditiveBlending});
    const petalCount=space.quality===0?160:space.quality===1?300:460;
    this.petals=new T.InstancedMesh(this.petalGeometry,this.petalMaterial,petalCount);
    this.petals.count=petalCount;this.petals.frustumCulled=false;this.root.add(this.petals);
    const petalColors=[0xffc3ad,0xff82a2,0xf9d17b,0xffe3b1];
    for(let i=0;i<petalCount;i++)this.petals.setColorAt(i,new T.Color(petalColors[i%petalColors.length]));
    this.petalSeeds=Array.from({length:petalCount},(_,i)=>({phase:i*2.399963,scale:.65+((i*37)%41)/50,z:(i%9)*.23}));
    this.particleMaterial=new T.ShaderMaterial({
      uniforms:{uProgress:{value:0},uRatio:{value:1}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        attribute vec3 aVelocity;
        attribute float aSeed;
        uniform float uProgress;
        uniform float uRatio;
        varying float vAlpha;
        varying float vSeed;
        void main() {
          float p=clamp((uProgress-aSeed*.14)/.86,0.0,1.0);
          vec3 q=position+aVelocity*p*2.2;
          q.x+=sin(p*5.0+aSeed*12.0)*p*.45;
          q.y-=p*p*2.0;
          vec4 mv=modelViewMatrix*vec4(q,1.0);
          gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp((2.0+4.0*aSeed)*uRatio*18.0/-mv.z,1.0,16.0);
          vAlpha=step(.001,uProgress)*(1.0-p)*.95;
          vSeed=aSeed;
        }`,
      fragmentShader:`
        varying float vAlpha;
        varying float vSeed;
        void main() {
          float r=length(gl_PointCoord-.5);
          float a=exp(-r*r*20.0)*(1.0-smoothstep(.36,.5,r))*vAlpha;
          gl_FragColor=vec4(mix(vec3(1.0,.29,.025),vec3(1.0,.88,.44),vSeed)*2.0,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
  }
  clearNumber() {
    if(this.mesh) {this.number.remove(this.mesh);this.mesh.geometry.dispose();this.mesh=null;}
    if(this.dust) {this.number.remove(this.dust);this.dust.geometry.dispose();this.dust=null;}
    if(this.burst) {
      this.number.remove(this.burst);this.burst.geometry.dispose();
      this.burst.material.dispose();this.burst=null;
    }
  }
  setNumber(text) {
    if(this.key===text) return;
    this.clearNumber();this.key=text;
    const T=this.T;
    const geo=new this.assets.TextGeometry(text,{
      font:this.assets.font,size:4,height:.52,curveSegments:12,
      bevelEnabled:true,bevelThickness:.105,bevelSize:.075,bevelSegments:4
    });
    geo.computeBoundingBox();geo.center();geo.computeBoundingBox();
    this.bounds=geo.boundingBox.getSize(new T.Vector3());
    const position=geo.getAttribute('position'),uv=geo.getAttribute('uv'),box=geo.boundingBox;
    for(let i=0;i<position.count;i++) {
      uv.setXY(i,(position.getX(i)-box.min.x)/this.bounds.x,(position.getY(i)-box.min.y)/this.bounds.y);
    }
    uv.needsUpdate=true;
    this.mesh=new T.Mesh(geo,this.gold);this.number.add(this.mesh);
    const sampler=new this.assets.MeshSurfaceSampler(this.mesh).build();
    const n=this.space.quality===0?2500:this.space.quality===1?5500:10000;
    const pos=new Float32Array(n*3),vel=new Float32Array(n*3),seeds=new Float32Array(n);
    const p=new T.Vector3(),normal=new T.Vector3(),v=new T.Vector3();
    for(let i=0;i<n;i++) {
      sampler.sample(p,normal);pos.set([p.x,p.y,p.z],i*3);
      v.copy(p).normalize().multiplyScalar(.7+Math.random()*1.6)
        .addScaledVector(normal,.3+Math.random()*.5);
      v.z+=(Math.random()-.5)*1.4;
      vel.set([v.x,v.y,v.z],i*3);seeds[i]=Math.random();
    }
    const particles=new T.BufferGeometry();
    particles.setAttribute('position',new T.BufferAttribute(pos,3));
    particles.setAttribute('aVelocity',new T.BufferAttribute(vel,3));
    particles.setAttribute('aSeed',new T.BufferAttribute(seeds,1));
    this.dust=new T.Points(particles,this.particleMaterial);
    this.dust.frustumCulled=false;this.number.add(this.dust);
    if(text==='2027') {
      const count=this.space.quality===0?700:1800;
      const pos=new Float32Array(count*3),vel=new Float32Array(count*3),seed=new Float32Array(count);
      for(let i=0;i<count;i++) {
        const a=Math.random()*Math.PI*2,r=1+Math.random()*.22;
        const x=Math.cos(a),y=Math.sin(a);
        pos.set([x*this.bounds.x*.53*r,y*this.bounds.y*.68*r,(Math.random()-.5)*.7],i*3);
        vel.set([x*(.4+Math.random()),y*(.4+Math.random()),(Math.random()-.5)*.8],i*3);
        seed[i]=Math.random();
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.BufferAttribute(pos,3));
      g.setAttribute('aVelocity',new T.BufferAttribute(vel,3));
      g.setAttribute('aSeed',new T.BufferAttribute(seed,1));
      this.burst=new T.Points(g,this.particleMaterial.clone());
      this.burst.frustumCulled=false;this.number.add(this.burst);
    }
  }
  update(frame,elapsed,reduced) {
    this.setNumber(frame.text);
    const camera=this.space.camera;
    const height=2*Math.tan(camera.fov*Math.PI/360)*18;
    const width=height*camera.aspect;
    const scale=Math.min(width*.79/this.bounds.x,height*.36/this.bounds.y);
    const enter=reduced?1:.84+.16*smooth(frame.age/.16);
    const beatPunch=reduced?0:Math.sin(Math.min(1,frame.age/.25)*Math.PI)*.04;
    const outroZoom=frame.final&&!reduced?smooth((frame.age-8.8)/1.2):0;
    const celScale=frame.final&&!reduced?(1+.045*Math.sin(frame.age*2.2)+outroZoom*.65):1;
    this.number.scale.setScalar(scale*(enter+beatPunch)*celScale);
    this.number.rotation.y=reduced?0:frame.final?Math.sin(frame.age*.9)*.18:Math.sin(elapsed*.7)*.05;
    this.number.position.set(0,frame.final&&!reduced?Math.sin(frame.age*1.6)*.18:0,outroZoom*7.5);
    const p=reduced?0:frame.progress;
    this.gold.opacity=(1-smooth(p/.64))*(1-outroZoom*.88);
    this.gold.emissiveIntensity=frame.final?.42+.22*Math.sin(frame.age*3.1):.25;
    this.mesh.visible=this.gold.opacity>.015;
    this.dust.visible=p>0;
    this.particleMaterial.uniforms.uProgress.value=p;
    this.particleMaterial.uniforms.uRatio.value=this.space.renderer.getPixelRatio();
    if(this.burst) {
      this.burst.visible=!reduced&&frame.age<3.5;
      this.burst.material.uniforms.uProgress.value=clamp(frame.age/3.5);
      this.burst.material.uniforms.uRatio.value=this.space.renderer.getPixelRatio();
    }
    this.ribbons.visible=!!frame.final&&!reduced;
    if(this.ribbons.visible) {
      this.ribbonMat.uniforms.uTime.value=frame.age;
      this.ribbonMat.uniforms.uRatio.value=this.space.renderer.getPixelRatio();
      this.ribbonMat.uniforms.uAlpha.value=smooth(frame.age/.8)*(1-smooth((frame.age-9.0)/1.0));
    }
    this.celLanterns.visible=!!frame.final;
    if(this.celLanterns.visible) {
      for(const l of this.celLanternSeeds) {
        const y=((l.y+(reduced?2:frame.age*l.speed)+6)%13)-6;
        l.g.position.set(l.x+(reduced?0:Math.sin(frame.age+l.phase)*.35),y,l.z);
        l.g.rotation.y=reduced?0:frame.age*.4+l.phase;
      }
    }
    for(const b of this.celBursts) {
      const localAge=frame.final&&!reduced?(frame.age+b.offset)%b.cycle:-1;
      b.pts.visible=frame.final&&!reduced&&frame.age>.15&&localAge>=0;
      if(b.pts.visible) {
        b.fm.uniforms.uProgress.value=localAge/b.cycle;
        b.fm.uniforms.uRatio.value=this.space.renderer.getPixelRatio();
      }
    }
    const r=Math.min(width*.43,height*(camera.aspect>1.1?.26:.35));
    this.rings.scale.setScalar(r);
    this.rings.rotation.z=reduced?0:elapsed*(frame.final?.2:.055);
    this.outerTorus.rotation.y=reduced?0:Math.sin(elapsed*.5)*.14;
    this.innerTorus.rotation.x=reduced?0:Math.cos(elapsed*.42)*.14;
    const shockCycle=frame.final?frame.age%2.0:frame.age;
    const shockP=reduced?1:clamp(shockCycle/.65);
    this.shockRing.visible=!reduced&&shockP<1;
    this.shockRing.scale.setScalar(r*(.8+shockP*1.45));
    this.shockMat.opacity=(1-shockP)*(frame.final?.52:.28);
    this.ringMaterial.opacity=frame.final?.78:.34;
    this.petals.visible=!reduced;
    if(!reduced) {
      const radiusX=Math.min(width*.48,height*.58),radiusY=Math.min(height*.45,width*.34);
      const spread=frame.final?Math.min(frame.age*.18,1.35):0;
      const dummy=new this.T.Object3D();
      this.petalSeeds.forEach((v,i)=>{
        const a=v.phase+elapsed*(.12+(i%5)*.018),ring=.7+.22*Math.sin(v.phase*2.7);
        const drift=spread*(.4+(i%11)/10);
        dummy.position.set(Math.cos(a)*radiusX*ring+Math.cos(v.phase*1.6)*drift,
          Math.sin(a)*radiusY*ring+Math.sin(v.phase*1.3)*drift,1.3+v.z);
        dummy.rotation.set(Math.sin(a)*.4,Math.cos(a)*.4,a+Math.sin(elapsed+v.phase)*.65);
        dummy.scale.setScalar(v.scale*(.82+.18*Math.sin(elapsed*1.7+v.phase)));
        dummy.updateMatrix();this.petals.setMatrixAt(i,dummy.matrix);
      });
      this.petals.instanceMatrix.needsUpdate=true;
      if(this.petals.instanceColor)this.petals.instanceColor.needsUpdate=true;
      this.petalMaterial.opacity=.38+.18*(.5+.5*Math.sin(elapsed*1.1));
    }
  }
  dispose() {
    this.clearNumber();this.space.scene.remove(this.root);
    this.space.scene.fog=this.previousFog;
    this.space.scene.environment=null;this.environment?.dispose?.();
    this.rings.traverse(o=>o.geometry?.dispose());
    this.shockRing.geometry.dispose();this.shockMat.dispose();this.bezelMat.dispose();
    this.ribbons.geometry.dispose();this.ribbonMat.dispose();
    this.celLanternMats?.forEach(m=>m.dispose());
    this.celBursts?.forEach(b=>{b.fg.dispose();b.fm.dispose();});
    this.ringMaterial.dispose();this.gold.dispose();this.foil.dispose();this.particleMaterial.dispose();
    this.petalGeometry.dispose();this.petalMaterial.dispose();this.petals.dispose();
  }
}

// Chế độ dự phòng vẫn giữ số ở tâm và dựng chiều sâu bằng các lớp chữ.
export class CountdownCanvas {
  constructor() {
    this.canvas=document.createElement('canvas');this.canvas.id='countdown-flat';
    document.getElementById('sky').after(this.canvas);
    this.ctx=this.canvas.getContext('2d');this.key='';this.resize();
  }
  resize() {
    this.ratio=Math.min(devicePixelRatio||1,1.5);
    this.canvas.width=Math.round(innerWidth*this.ratio);
    this.canvas.height=Math.round(innerHeight*this.ratio);this.key='';
  }
  prepare(text,size) {
    this.key=text+size;
    const mask=document.createElement('canvas');
    mask.width=this.canvas.width;mask.height=this.canvas.height;
    const c=mask.getContext('2d');
    c.font='bold '+size+'px Georgia, serif';c.textAlign='center';c.textBaseline='middle';
    c.fillText(text,mask.width/2,mask.height/2);
    const data=c.getImageData(0,0,mask.width,mask.height).data;
    this.points=[];
    const cx=mask.width/2,cy=mask.height/2,step=Math.max(3,Math.round(this.ratio*3));
    for(let y=0;y<mask.height;y+=step) for(let x=0;x<mask.width;x+=step) {
      if(data[(y*mask.width+x)*4+3]<150) continue;
      const a=Math.atan2(y-cy,x-cx),v=.5+Math.random();
      this.points.push([x,y,Math.cos(a)*size*v*.65,Math.sin(a)*size*v*.65,Math.random()]);
    }
  }
  update(frame,elapsed,reduced) {
    const c=this.ctx,w=this.canvas.width,h=this.canvas.height,cx=w/2,cy=h/2;
    const size=Math.min(h*.34,w*(frame.text.length===1?.58:frame.text.length===2?.43:.24));
    if(this.key!==frame.text+size) this.prepare(frame.text,size);
    c.clearRect(0,0,w,h);c.save();
    c.strokeStyle='rgba(236,186,92,.4)';c.lineWidth=this.ratio;
    const radius=Math.min(w*.43,h*(w/h>1.1?.26:.35));
    for(let j=0;j<2;j++){c.beginPath();c.arc(cx,cy,radius*(1+j*.04),0,Math.PI*2);c.stroke();}
    const p=reduced?0:frame.progress;
    if(p<.64) {
      c.globalAlpha=1-smooth(p/.64);
      c.font='bold '+size+'px Georgia, serif';c.textAlign='center';c.textBaseline='middle';
      for(let d=Math.round(size*.09);d>0;d-=2) {
        c.fillStyle=d%4?'#805019':'#a56b22';c.fillText(frame.text,cx+d*.4,cy+d*.5);
      }
      const g=c.createLinearGradient(0,cy-size*.5,0,cy+size*.5);
      g.addColorStop(0,'#fff4b4');g.addColorStop(.38,'#f6ca62');g.addColorStop(.6,'#ad701e');g.addColorStop(1,'#ffe29a');
      c.fillStyle=g;c.shadowColor='#c58932';c.shadowBlur=size*.08;
      c.fillText(frame.text,cx,cy);c.shadowBlur=0;
    }
    if(p>0) {
      c.globalCompositeOperation='lighter';
      for(const [x,y,vx,vy,s] of this.points) {
        const q=clamp((p-s*.14)/.86);
        c.globalAlpha=(1-q)*.9;
        c.fillStyle=s>.5?'#ffe49a':'#ff9d32';
        c.fillRect(x+vx*q,y+vy*q+size*q*q*.45,2*this.ratio,2*this.ratio);
      }
    }
    if(frame.final&&!reduced&&frame.age<2.5) {
      const q=clamp(frame.age/2.5);
      c.globalCompositeOperation='lighter';c.globalAlpha=(1-q)*.8;
      c.fillStyle='#ffcc62';
      for(let i=0;i<420;i++) {
        const a=i*2.399963,r=radius*(.78+((i*37)%101)/500+q*.45);
        const x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r+q*q*h*.08;
        c.fillRect(x,y,1.6*this.ratio,1.6*this.ratio);
      }
    }
    c.restore();
  }
  dispose() {this.canvas.remove();}
}
