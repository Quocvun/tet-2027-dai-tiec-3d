import {buildAvenue} from './tree-avenue.js';
import {PRIZES} from './festival-state.js';
import {waterShader} from './river.js';
import {buildRace} from './race-world.js';
import {GameEffects,stageFountains,driftingMist} from './festival-effects.js';
const TAU=Math.PI*2;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};

export class FestivalWorld {
  constructor(T,space,assets,state) {
    this.T=T;this.space=space;this.assets=assets;this.state=state;this.models=space.models||null;
    this.old={bg:space.scene.background,fog:space.scene.fog,env:space.scene.environment,
      fov:space.camera.fov,shadow:space.renderer.shadowMap.enabled,
      shadowType:space.renderer.shadowMap.type,shadowAuto:space.renderer.shadowMap.autoUpdate};
    this.resources=new Set();this.seed=327;
    this.rand=()=>{this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;};
    const pm=new T.PMREMGenerator(space.renderer);
    try {
      const raw=atob(window.PARTY_ASSETS?.hdr||''),bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      const data=new assets.RGBELoader().parse(bytes.buffer);
      const tex=new T.DataTexture(data.data,data.width,data.height,T.RGBAFormat,data.type);
      tex.mapping=T.EquirectangularReflectionMapping;tex.colorSpace=T.LinearSRGBColorSpace;tex.needsUpdate=true;
      this.env=pm.fromEquirectangular(tex);tex.dispose();
    } catch {}
    if(!this.env) {
      const room=new assets.RoomEnvironment();this.env=pm.fromScene(room,.05);room.dispose();
    }
    pm.dispose();
    space.scene.environment=this.env.texture;
    space.renderer.shadowMap.enabled=space.quality>0;
    space.renderer.shadowMap.type=T.PCFSoftShadowMap;
    space.stars.visible=false;
  }
  own(v){this.resources.add(v);return v;}
  clear() {
    if(this.root) this.space.scene.remove(this.root);
    this.reflect?.dispose();this.reflect=null;
    for(const v of this.resources) v.dispose?.();
    this.resources.clear();this.dynamic=new Map();this.wishMeshes=[];this.anim=null;this.fx=null;
    this.mcActor=null;this.pigActors=null;this.raceActor=null;
  }
  enter(id) {
    this.clear();this.id=id;this.root=new this.T.Group();this.space.scene.add(this.root);
    this.seed=327;this.dynamic=new Map();this.wishMeshes=[];this.feedbackId=0;
    this.sky(id);this.lighting(id);
    if(id==='mc') this.mc();
    else if(id==='flowers') this.flowers();
    else if(id==='tribute') this.tribute();
    else if(id==='catch') this.catchGame();
    else if(id==='pigs') this.pigGame();
    else if(id==='race') this.anim=buildRace(this);
    else if(id==='wheel') this.wheelGame();
    else if(id==='awards') this.awards();
    else if(id==='lanterns'||id==='closing'||id==='end') this.lanterns();
    if(['catch','pigs','race','wheel'].includes(id))this.fx=new GameEffects(this);
    this.resize();
  }
  V(x,y,z){return new this.T.Vector3(x,y,z);}
  attachModel(parent,name,opts={}) {
    if(this.models)return this.models.attach(parent,name,{resources:this.resources,...opts});
    if(opts.fallback){const g=this.group(parent);g.position.set(opts.x||0,opts.y||0,opts.z||0);opts.fallback(g);return g;}
    return null;
  }
  group(parent=this.root){const g=new this.T.Group();parent.add(g);return g;}
  mesh(geo,mat,x=0,y=0,z=0,parent=this.root) {
    this.own(geo);const m=new this.T.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);
    if(this.space.quality>0&&['mc','flowers','awards'].includes(this.id)) {
      m.castShadow=true;m.receiveShadow=true;
    }
    return m;
  }
  mat(color,opts={}) {
    return this.own(new this.T.MeshStandardMaterial({color,roughness:.54,...opts}));
  }
  basic(color,opts={}) {return this.own(new this.T.MeshBasicMaterial({color,...opts}));}
  ball(parent,mat,x,y,z,a,b,c) {
    const m=this.mesh(new this.T.SphereGeometry(1,16,12),mat,x,y,z,parent);m.scale.set(a,b,c);return m;
  }
  box(parent,mat,x,y,z,a,b,c) {
    return this.mesh(new this.assets.RoundedBoxGeometry(a,b,c,2,Math.min(.12,a/4,b/4,c/4)),mat,x,y,z,parent);
  }
  tube(parent,mat,points,r=.04) {
    const curve=new this.T.CatmullRomCurve3(points.map(p=>this.V(...p)));
    return this.mesh(new this.T.TubeGeometry(curve,24,r,8,false),mat,0,0,0,parent);
  }
  cone(parent,mat,x,y,z,top,bottom,height,n=20) {
    return this.mesh(new this.T.CylinderGeometry(top,bottom,height,n),mat,x,y,z,parent);
  }
  ring(parent,mat,x,y,z,r,thick,flat=false) {
    const m=this.mesh(new this.T.TorusGeometry(r,thick,8,48),mat,x,y,z,parent);
    if(flat)m.rotation.x=Math.PI/2;return m;
  }
  stamp(list,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0,color=0xffffff) {
    const d=new this.T.Object3D();d.position.set(x,y,z);d.scale.set(sx,sy,sz);
    d.rotation.set(rx,ry,rz);d.updateMatrix();
    list.push({matrix:d.matrix.clone(),color:new this.T.Color(color)});
  }
  batch(parent,geo,mat,items) {
    this.own(geo);const m=new this.T.InstancedMesh(geo,mat,items.length);
    items.forEach((v,i)=>{m.setMatrixAt(i,v.matrix);m.setColorAt(i,v.color);});
    parent.add(m);return m;
  }
  petalGeometry() {
    const T=this.T,geo=this.own(new T.PlaneGeometry(2,2,5,6)),p=geo.attributes.position;
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),v=(p.getY(i)+1)/2,width=Math.pow(Math.max(.015,Math.sin(v*Math.PI)),.72);
      p.setXYZ(i,x*width,v*2-1,Math.sin(v*Math.PI)*.35+v*v*.42-x*x*.18);
    }
    geo.computeVertexNormals();return geo;
  }
  texture(w,h,draw) {
    const c=document.createElement('canvas');c.width=w;c.height=h;
    draw(c.getContext('2d'),w,h);
    const tex=this.own(new this.T.CanvasTexture(c));tex.colorSpace=this.T.SRGBColorSpace;return tex;
  }
  label(text,bg='#a71c25',fg='#ffe5a0',w=256,h=128) {
    return this.texture(w,h,(c,a,b)=>{
      c.fillStyle=bg;c.fillRect(0,0,a,b);c.strokeStyle=fg;c.lineWidth=3;c.strokeRect(7,7,a-14,b-14);
      c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';
      c.font='500 '+Math.min(b*.43,a/Math.max(3,text.length)*1.55)+'px "Noto Serif",serif';
      c.fillText(text,a/2,b/2,a-24);
    });
  }
  sky(id) {
    const palettes={
      mc:['#15122b','#493044','#b46842'],flowers:['#30446b','#8eb4bf','#ffdb9e'],
      tribute:['#364c75','#d59883','#ffe3a6'],catch:['#131c39','#352447','#8c383e'],
      pigs:['#182b43','#38404c','#9a674c'],race:['#213858','#9b7181','#ffd292'],wheel:['#171338','#39234f','#7c3860'],
      awards:['#100d29','#32244e','#8b6038'],lanterns:['#11152f','#34304e','#86504e'],
      end:['#11152f','#34304e','#86504e']
    };
    const p=palettes[id]||palettes.mc,T=this.T;
    const tex=this.texture(512,512,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h);
      g.addColorStop(0,p[0]);g.addColorStop(.57,p[1]);g.addColorStop(.84,p[2]);g.addColorStop(1,p[1]);
      c.fillStyle=g;c.fillRect(0,0,w,h);
      for(let i=0;i<42;i++) {
        const x=this.rand()*w,y=this.rand()*h,r=20+this.rand()*95;
        const q=c.createRadialGradient(x,y,0,x,y,r);
        q.addColorStop(0,'rgba(255,220,183,.035)');q.addColorStop(1,'rgba(255,220,183,0)');
        c.fillStyle=q;c.fillRect(x-r,y-r,r*2,r*2);
      }
      if(!['flowers','tribute','pigs','race'].includes(id)) for(let i=0;i<360;i++) {
        c.fillStyle='rgba(255,236,196,'+(.1+this.rand()*.5)+')';
        c.beginPath();c.arc(this.rand()*w,this.rand()*h*.65,.3+this.rand()*.7,0,TAU);c.fill();
      }
    });
    this.space.scene.background=tex;
    this.space.scene.fog=new T.FogExp2(new T.Color(p[1]),id==='flowers'?.025:id==='tribute'?.018:.014);
  }
  lighting(id) {
    const T=this.T;
    this.root.add(new T.HemisphereLight(0xffe5c8,0x47304c,1.45));
    const sun=new T.DirectionalLight(id==='tribute'?0xffdba1:0xffdfaf,2.4);
    sun.position.set(5,11,8);this.root.add(sun);
    if(this.space.quality>0&&['mc','flowers','awards'].includes(id)) {
      sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
      Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.5,far:55});
      sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.0005;this.own(sun.shadow);
    }
    const rim=new T.DirectionalLight(0x87baff,1.6);rim.position.set(-6,4,-6);this.root.add(rim);
  }
  camera(x,y,z,tx,ty,tz,fov=50) {
    const c=this.space.camera;
    if(c.fov!==fov){c.fov=fov;c.updateProjectionMatrix();}
    c.position.set(x,y,z);c.lookAt(tx,ty,tz);
    const cinematic=['mc','flowers','awards'].includes(this.id);
    this.space.focus?.(cinematic?Math.hypot(x-tx,y-ty,z-tz):null);
  }
  resize() {
    if(['catch','pigs','wheel'].includes(this.id)) this.screenSize();
  }
  screenSize() {
    const h=2*Math.tan(56*Math.PI/360)*18;
    return {h,w:h*this.space.camera.aspect};
  }
  screen(x,y,z=0) {
    const {h,w}=this.screenSize();return this.V((x-.5)*w,(.5-y)*h,z);
  }
  fur() {
    const tex=this.texture(128,128,(c,w,h)=>{
      c.fillStyle='#d5c5a5';c.fillRect(0,0,w,h);
      for(let i=0;i<4500;i++) {
        const k=Math.floor(130+this.rand()*100);
        c.strokeStyle='rgba('+k+','+k+','+k+',.22)';
        const x=this.rand()*w,y=this.rand()*h;
        c.beginPath();c.moveTo(x,y);c.lineTo(x+this.rand()*2-1,y+2+this.rand()*4);c.stroke();
      }
    });
    tex.wrapS=tex.wrapT=this.T.RepeatWrapping;tex.repeat.set(3,3);
    return this.mat(0xffe6b9,{map:tex,bumpMap:tex,bumpScale:.035,roughness:.94});
  }
  mc() {
    const T=this.T,fur=this.fur(),cream=this.mat(0xf2dbad),hoof=this.mat(0x453025,{roughness:.3});
    const gold=this.mat(0xe8b957,{metalness:.74,roughness:.22}),red=this.mat(0xb7202c,{roughness:.42});
    const floor=this.mat(0x5d1d29,{metalness:.26,roughness:.36});
    const darkWood=this.mat(0x3b221a,{roughness:.58});
    // Sân khấu Đại Tiệc Tết nhiều tầng với đèn viền vàng, bậc thang và di tích Khuê Văn Các.
    this.cone(this.root,darkWood,0,-.34,0,4.55,4.85,.28,64);
    this.cone(this.root,floor,0,-.15,0,3.6,3.8,.28,64);
    this.ring(this.root,gold,0,.01,0,3.55,.045,true);
    this.ring(this.root,this.basic(0xffd273),0,-.02,0,4.52,.025,true);
    this.box(this.root,floor,0,-.22,3.95,2.2,.24,.9);
    this.box(this.root,gold,0,-.09,3.95,2.25,.04,.92);
    // Phông nền Khuê Văn Các, trống lễ hội, bonsai hoa đào và câu đối đỏ.
    this.attachModel(this.root,'khue-van-cac-pavilion',{x:0,y:-.35,z:-6.8,scale:6.6});
    for(const side of [-1,1]) {
      this.attachModel(this.root,'taiko-drum',{x:side*2.45,y:-.02,z:-1.45,scale:1.05,ry:-side*.42});
      this.attachModel(this.root,'cherry-blossom-bonsai',{x:side*3.95,y:-.35,z:.35,scale:1.6,ry:-side*.5});
      this.attachModel(this.root,'potted-lucky-bamboo',{x:side*3.05,y:-.18,z:1.6,scale:1.2});
      // Cột câu đối đỏ hai bên sân khấu.
      this.cone(this.root,darkWood,side*2.55,1.95,-2.5,.08,.095,4.3,16);
      this.ball(this.root,gold,side*2.55,4.15,-2.5,.14,.14,.14);
      const bannerTex=this.label(side<0?'CUNG CHÚC':'VẠN SỰ','#9e1520','#ffe49e',128,420);
      this.mesh(new T.PlaneGeometry(.58,2.2),this.basic(0xffffff,{map:bannerTex,side:T.DoubleSide}),side*2.55,2.3,-2.35);
    }
    const stageLanterns=[];
    for(let i=-2;i<=2;i++) {
      if(i===0) continue;
      const lx=i*1.38,ly=3.85-Math.abs(i)*.22;
      const h=this.attachModel(this.root,'red-paper-lantern',{
        x:lx,y:ly,z:-2.4,scale:.68,emissive:0x882008,emissiveIntensity:.45
      });
      if(h) stageLanterns.push({h,baseX:lx,phase:i*.9});
    }
    // Ánh đèn sân khấu quét nhẹ hai bên.
    const beamMat=this.own(new T.ShaderMaterial({
      uniforms:{uColor:{value:new T.Color(0xffd480)}},transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,side:T.DoubleSide,
      vertexShader:[
        'varying vec3 vN,vV;varying float vY;',
        'void main(){vec4 p=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-p.xyz;vY=uv.y;',
        'gl_Position=projectionMatrix*p;}'
      ].join('\n'),
      fragmentShader:[
        'uniform vec3 uColor;varying vec3 vN,vV;varying float vY;',
        'void main(){float a=pow(abs(dot(normalize(vN),normalize(vV))),2.2)*sin(clamp(vY,0.,1.)*3.14159)*.055;',
        'gl_FragColor=vec4(uColor*1.5,a);',
        '#include <tonemapping_fragment>',
        '#include <colorspace_fragment>','}'
      ].join('\n')
    }));
    const spotBeams=[];
    for(const side of [-1,1]) {
      const sg=this.group();sg.position.set(side*3.9,5.4,-1.2);
      const bm=this.mesh(new T.CylinderGeometry(.08,1.5,6.8,24,1,true),beamMat,0,-3.2,0,sg);
      bm.castShadow=false;bm.receiveShadow=false;spotBeams.push({sg,side});
    }
    const goat=this.group(),body=this.group(goat);
    this.ball(body,fur,0,1.28,0,.70,.80,.54);
    this.ball(body,cream,0,1.25,.38,.40,.58,.15);
    this.ball(body,fur,0,1.93,.08,.47,.58,.42);
    // Áo dài Tết gấm đỏ viền vàng cho MC Anh Dê.
    const robeMat=this.mat(0xc21d2b,{roughness:.36,metalness:.14});
    this.cone(body,robeMat,0,1.18,.02,.54,.86,1.16,24);
    this.ring(body,gold,0,.61,.02,.85,.028,true);
    const medTex=this.texture(128,128,(c,w,h)=>{
      c.fillStyle='#c21d2b';c.fillRect(0,0,w,h);
      c.strokeStyle='#f5cf6e';c.lineWidth=6;c.beginPath();c.arc(64,64,46,0,TAU);c.stroke();
      c.fillStyle='#ffe28a';c.font='700 44px serif';c.textAlign='center';c.textBaseline='middle';c.fillText('27',64,66);
    });
    this.mesh(new T.CircleGeometry(.21,24),this.basic(0xffffff,{map:medTex}),0,1.34,.73,body);
    const head=this.group(goat);head.position.set(0,2.38,.16);
    this.ball(head,fur,0,0,0,.61,.58,.52);
    this.ball(head,cream,0,-.22,.4,.39,.26,.31);
    this.ball(head,hoof,0,-.16,.65,.18,.09,.08);
    this.tube(head,hoof,[[-.17,-.31,.65],[0,-.36,.69],[.17,-.31,.65]],.018);
    const mouth=this.ball(head,this.mat(0x44252b),0,-.405,.665,.115,.025,.028);
    for(const s of [-1,1]) {
      this.ball(head,cream,s*.39,-.18,.36,.16,.12,.13);
      this.tube(head,hoof,[[s*.17,.27,.43],[s*.29,.31,.44],[s*.40,.26,.39]],.022);
    }
    const eyes=[];
    for(const s of [-1,1]) {
      const eye=this.group(head);eye.position.set(s*.29,.08,.43);eyes.push(eye);
      this.ball(eye,hoof,0,0,0,.115,.145,.09);
      this.ball(eye,this.basic(0xfff4cf),-.025,.052,.071,.026,.026,.018);
      const ear=this.ball(head,fur,s*.66,-.02,-.06,.31,.15,.16);ear.rotation.z=s*.22;
      const inner=this.ball(head,this.mat(0xc88a78),s*.71,-.005,.061,.19,.087,.06);inner.rotation.z=s*.22;
      const curve=new T.CatmullRomCurve3([this.V(s*.31,.38,-.14),this.V(s*.44,.7,-.22),
        this.V(s*.48,.94,-.4),this.V(s*.43,1.02,-.5)]);
      const horn=new T.TubeGeometry(curve,24,.105,10,false),pos=horn.attributes.position,uv=horn.attributes.uv;
      for(let i=0;i<pos.count;i++) {
        const u=uv.getX(i),p=curve.getPointAt(u),v=new T.Vector3().fromBufferAttribute(pos,i);
        v.sub(p).multiplyScalar((1-u)**.65+.025).add(p);pos.setXYZ(i,v.x,v.y,v.z);
      }
      horn.computeVertexNormals();this.mesh(horn,this.mat(0x93643c),0,0,0,head);
    }
    this.cone(head,cream,0,-.53,.3,.11,.015,.35,12);
    this.ring(body,red,0,1.8,.03,.4,.095,true);
    this.box(body,gold,.18,1.59,.48,.15,.48,.06).rotation.z=-.32;
    const legs=[],arms=[];
    for(const s of [-1,1]) {
      const leg=this.group(goat);leg.position.set(s*.35,.85,0);legs.push(leg);
      this.ball(leg,fur,0,-.32,0,.19,.45,.19);
      this.ball(leg,hoof,0,-.72,.05,.21,.15,.25);
      const arm=this.group(body);arm.position.set(s*.62,1.67,.36);arms.push(arm);
      this.ball(arm,robeMat,s*.12,-.33,.03,.17,.42,.17);
      this.ball(arm,gold,s*.14,-.56,.05,.17,.105,.17);
      this.ball(arm,hoof,s*.14,-.67,.05,.16,.15,.18);
    }
    const mic=this.group(arms[1]);mic.position.set(.14,-.68,.37);
    this.attachModel(mic,'handheld-stage-microphone',{
      x:0,y:-.18,z:0,scale:.42,
      fallback:(ph)=>{
        this.mesh(new T.CylinderGeometry(.04,.04,.22,12),gold,0,.08,0,ph);
        this.ball(ph,this.basic(0xffd36e),0,.21,0,.085,.09,.085);
      }
    });
    const hat=this.group(head);hat.position.set(0,.55,-.02);
    const straw=this.mat(0xd6a65c,{roughness:.8,side:T.DoubleSide});
    const profile=[new T.Vector2(.78,0),new T.Vector2(.71,.055),new T.Vector2(.48,.22),
      new T.Vector2(.21,.41),new T.Vector2(.015,.55)];
    this.mesh(new T.LatheGeometry(profile,64),straw,0,0,0,hat);
    this.ring(hat,gold,0,0,0,.77,.025,true);
    for(let k=1;k<6;k++) this.ring(hat,straw,0,k*.082,0,.78*(1-k*.15),.009,true);
    for(let k=0;k<28;k++) {
      const a=k*TAU/28;
      this.tube(hat,gold,[[Math.cos(a)*.75,.012,Math.sin(a)*.75],
        [Math.cos(a)*.4,.27,Math.sin(a)*.4],[0,.55,0]],.008);
    }
    // Quai nón lụa đỏ.
    this.tube(hat,red,[[-.42,.08,.16],[0,-.38,.38],[.42,.08,.16]],.016);
    const tossCount=this.space.quality===0?28:48,petalGeo=this.petalGeometry();
    const tossMat=this.mat(0xffffff,{color:0xffb7c6,emissive:0x761c39,emissiveIntensity:.48,
      side:T.DoubleSide,roughness:.5});
    const toss=new T.InstancedMesh(petalGeo,tossMat,tossCount),tossDummy=new T.Object3D(),tossSeeds=[];
    goat.add(toss);
    for(let i=0;i<tossCount;i++) {
      tossSeeds.push({phase:i/tossCount*8.5,side:i%2?1:-1,spin:i*2.39996});
      toss.setColorAt(i,new T.Color([0xffa5bb,0xffd28c,0xffe9b7,0xf38cac][i%4]));
    }
    const back=this.group();
    for(let i=0;i<3;i++) this.ring(back,gold,0,1.8,-2.2-i*.12,2.1+i*.42,.014,false);
    this.mcActor={root:goat,head,body,arms,legs,eyes,mouth,mic};
    this.anim=(t,dt,s,m)=>{
      const arrival=m?smooth(t/1.5):1;
      goat.position.y=(m?Math.abs(Math.sin(t*4.1))*.105:0)+Math.sin(arrival*Math.PI)*.4;
      goat.position.z=-2*(1-arrival);goat.scale.setScalar(.7+arrival*.3);
      goat.rotation.y=m?Math.sin(t*1.25)*.16:0;
      goat.rotation.z=m?Math.sin(t*2.1)*.045:0;
      body.rotation.z=m?Math.sin(t*2.8)*.065:0;
      body.rotation.y=m?Math.sin(t*1.9)*.12:0;
      body.scale.y=1+(m?Math.sin(t*4.5)*.035:0);
      head.rotation.x=m?Math.sin(t*3.7)*.11+Math.sin(t*8)*.025:0;
      head.rotation.y=m?Math.sin(t*2.1)*.30+Math.sin(t*.67)*.09:0;
      head.rotation.z=m?Math.sin(t*3.2)*.055:0;
      arms[1].rotation.z=-2.82+(m?Math.sin(t*4.7)*.32:0);
      arms[1].rotation.x=m?Math.sin(t*4.7)*.2:0;
      arms[0].rotation.z=m?.15+Math.max(0,Math.sin(t*2.6+1))*2.65:.12;
      arms[0].rotation.x=m?Math.sin(t*3.4+1)*.13:0;
      legs.forEach((leg,i)=>{leg.rotation.z=m?Math.sin(t*4.3+i*Math.PI)*.29:0;});
      eyes.forEach(e=>e.scale.y=m&&t%3.3>3.15?.12:1);
      mouth.scale.y=.025*(m?.75+Math.abs(Math.sin(t*8.1))*.95:.75);
      back.rotation.z=m?t*.12:0;
      stageLanterns.forEach(l=>{l.h.rotation.z=m?Math.sin(t*1.8+l.phase)*.06:0;});
      spotBeams.forEach(({sg,side})=>{sg.rotation.z=side*(.38+(m?Math.sin(t*.85+side)*.18:0));});
      for(let i=0;i<tossCount;i++) {
        const seed=tossSeeds[i],age=m?(t+seed.phase)%8.5:0,active=m&&age<2.15;
        const fade=active?Math.min(1,age*5,(2.15-age)*3):0;
        tossDummy.position.set(.61+seed.side*.12+age*.43,2.37+age*.9-age*age*.35,
          .23+Math.sin(age*3+seed.spin)*.35);
        tossDummy.rotation.set(age*1.7,seed.spin+age*2.8,Math.sin(age*4+seed.spin));
        tossDummy.scale.set(.105*fade,.17*fade,.035*fade);tossDummy.updateMatrix();toss.setMatrixAt(i,tossDummy.matrix);
      }
      toss.instanceMatrix.needsUpdate=true;
      this.camera(m?Math.sin(t*.45)*.35:0,2.05,this.space.camera.aspect<.8?9.8:8.0,0,1.65,-.4,43);
    };
  }
  flowers() {this.anim=buildAvenue(this);}
  lotus(x,z,scale=1) {
    const T=this.T,g=this.group();g.position.set(x,-.88,z);g.scale.setScalar(scale);
    const pad=this.mat(0x47784c,{roughness:.35}),pink=this.mat(0xf4a3ae),tip=this.mat(0xffc7c5);
    const disk=this.mesh(new T.CircleGeometry(.8,32),pad,0,0,0,g);disk.rotation.x=-Math.PI/2;
    const flower=this.group(g);flower.position.y=.04;
    for(let layer=0;layer<3;layer++) for(let j=0;j<8;j++) {
      const a=(j+layer*.5)*TAU/8,r=.25-layer*.055;
      const pet=this.ball(flower,layer===0?pink:tip,Math.sin(a)*r,.22+layer*.08,Math.cos(a)*r,.11,.32,.085);
      pet.rotation.order='YXZ';pet.rotation.y=a;pet.rotation.x=.9-layer*.32;
    }
    this.ball(flower,this.mat(0xf3bf41),0,.39,0,.12,.11,.12);
    return flower;
  }
  reflectWater(y,z) {
    const T=this.T,size=this.space.quality>1?384:256;
    try {
      this.reflect=new this.assets.Reflector(this.own(new T.PlaneGeometry(140,140)),{
        textureWidth:size,textureHeight:size,multisample:0,clipBias:.002,shader:waterShader
      });
      this.reflect.rotation.x=-Math.PI/2;this.reflect.position.set(0,y,z);this.root.add(this.reflect);
      const reflect=this.reflect.onBeforeRender.bind(this.reflect);let frame=0;
      this.reflect.onBeforeRender=(...args)=>{if(frame++%[8,5,3][this.space.quality]===0)reflect(...args);};
    } catch {}
  }
  tribute() {
    const T=this.T;
    const sunX=this.space.camera.aspect<.8?-5:-11;
    const sun=this.mesh(new T.SphereGeometry(2.2,48,24),this.basic(0xffdda0),sunX,3,-29);
    const rayMat=this.own(new T.MeshBasicMaterial({color:0xffe2a3,transparent:true,opacity:.045,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
    for(let r=0;r<3;r++) {
      const ray=this.mesh(new T.ConeGeometry(3.2+r*1.1,16,24,1,true),rayMat,sunX+r*2.4,1.2,-27+r*2);
      ray.rotation.z=-.38-r*.12;
    }
    const water=this.mesh(new T.PlaneGeometry(150,150),this.mat(0x7497a4,{metalness:.68,roughness:.23}),0,-1,-18);
    water.rotation.x=-Math.PI/2;
    this.reflectWater(-.985,-18);
    const gold=this.mat(0xd5aa58,{metalness:.65}),pole=this.mat(0x86613b,{metalness:.45});
    // Chùa Một Cột trang nghiêm giữa hồ sen và lư hương đồng tưởng niệm ở tiền cảnh.
    this.attachModel(this.root,'one-pillar-pagoda',{x:-7.8,y:-.98,z:-15,scale:5.4,ry:.36});
    const altarStone=this.mat(0x524854,{roughness:.68,metalness:.18});
    this.box(this.root,altarStone,-3.6,-.72,-3.2,1.6,.56,1.6);
    this.box(this.root,gold,-3.6,-.41,-3.2,1.68,.06,1.68);
    this.attachModel(this.root,'han-dynasty-incense-burner',{x:-3.6,y:-.38,z:-3.2,scale:1.45});
    const stickMat=this.mat(0x8b1e24,{roughness:.6}),tipMat=this.basic(0xff9b42);
    for(let k=-1;k<=1;k++) {
      this.cone(this.root,stickMat,-3.6+k*.08,.75,-3.2,.01,.012,.45,8);
      this.ball(this.root,tipMat,-3.6+k*.08,.98,-3.2,.022,.022,.022);
    }
    const smokeTex=this.texture(64,64,(c,w,h)=>{
      const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
      g.addColorStop(0,'rgba(255,245,228,.45)');g.addColorStop(1,'rgba(255,245,228,0)');
      c.fillStyle=g;c.fillRect(0,0,w,h);
    });
    const smokeSprites=Array.from({length:12},(_,i)=>{
      const sm=this.own(new T.SpriteMaterial({map:smokeTex,transparent:true,opacity:.22,depthWrite:false}));
      const sp=new T.Sprite(sm);this.root.add(sp);
      return {sp,phase:i/12};
    });
    const heroLotuses=[];
    for(const [lx,lz,ls] of [[-4.8,1.5,1.2],[-2.1,2.4,1.05],[2.4,1.8,1.3],[4.8,-1.2,1.15],[0.6,3.1,.95]]) {
      const hl=this.attachModel(this.root,'white-lotus-flower',{x:lx,y:-.92,z:lz,scale:ls});
      if(hl) heroLotuses.push({hl,lx,lz,phase:lx*.7});
    }
    this.cone(this.root,pole,5,1.8,-7,.06,.075,5.8,16);
    this.ball(this.root,gold,5,4.78,-7,.16,.16,.16);
    const tex=this.texture(384,256,(c,w,h)=>{
      c.fillStyle='#cf1725';c.fillRect(0,0,w,h);c.fillStyle='#ffdc38';c.beginPath();
      for(let i=0;i<10;i++) {
        const a=-Math.PI/2+i*Math.PI/5,r=(i%2?.39:1)*h*.30;
        const x=w/2+Math.cos(a)*r,y=h/2+Math.sin(a)*r;i?c.lineTo(x,y):c.moveTo(x,y);
      }c.closePath();c.fill();
    });
    const flagGeo=this.own(new T.PlaneGeometry(3.3,2.2,32,16));flagGeo.translate(1.65,0,0);
    const flag=new T.Mesh(flagGeo,this.mat(0xffffff,{map:tex,side:T.DoubleSide,roughness:.8}));
    flag.position.set(5,3.45,-7);this.root.add(flag);
    const original=Float32Array.from(flagGeo.attributes.position.array),pads=[],petals=[],centers=[],bloom=[],lotusSeeds=[];
    for(let i=0;i<24;i++) {
      const x=(this.rand()-.5)*23,z=5-this.rand()*28;
      if(Math.abs(x)<2&&z<1) continue;
      const k=.75+this.rand()*.85,y=-.86;
      const slot=lotusSeeds.length;lotusSeeds.push({x,z,k,phase:this.rand()*TAU});
      this.stamp(pads,x,y,z,k*.8,.012,k*.8);
      for(let layer=0;layer<3;layer++) for(let j=0;j<8;j++) {
        const a=(j+layer*.5)*TAU/8,r=(.25-layer*.055)*k;
        this.stamp(petals,x+Math.sin(a)*r,y+(.22+layer*.08)*k,z+Math.cos(a)*r,
          .11*k,.32*k,.085*k,(.9-layer*.32)*Math.cos(a),0,-(.9-layer*.32)*Math.sin(a),
          layer===0?0xf4a3ae:0xffc7c5);
        bloom.push([x,z,i*.08,slot]);
      }
      this.stamp(centers,x,y+.39*k,z,.12*k,.11*k,.12*k);
    }
    const padMesh=this.batch(this.root,new T.SphereGeometry(1,12,6),this.mat(0x47784c),pads);
    const petalMesh=this.batch(this.root,new T.SphereGeometry(1,9,7),this.mat(0xffffff),petals);
    const centerMesh=this.batch(this.root,new T.SphereGeometry(1,8,6),this.mat(0xf3bf41),centers);
    for(let layer=0;layer<2;layer++) {
      const geo=this.own(new T.PlaneGeometry(100,18,100,12)),p=geo.attributes.position;
      for(let i=0;i<p.count;i++) {
        const x=p.getX(i),v=(p.getY(i)+9)/18;
        const ridge=3.5+Math.sin(x*.19+layer)*1.4+Math.sin(x*.43+1)*.75+Math.sin(x*1.3)*.25;
        p.setXYZ(i,x,-1+Math.sin(v*Math.PI)*ridge*(layer?1.4:1),-32-layer*11-v*18);
      }
      geo.computeVertexNormals();
      const ridge=new T.Mesh(geo,this.mat(layer?0x847489:0x6e6474,{side:T.DoubleSide}));
      this.root.add(ridge);
    }
    const petalMatrix=new T.Matrix4(),padMatrix=new T.Matrix4(),centerMatrix=new T.Matrix4();
    this.anim=(t,dt,s,m)=>{
      if(this.reflect)this.reflect.material.uniforms.uTime.value=m?t:0;
      lotusSeeds.forEach((flower,i)=>{
        const flow=m?((flower.x+t*.42+12)%24)-12-flower.x:0;
        const wave=m?Math.sin(t*1.08+flower.x*.31+flower.z*.17+flower.phase)*.058+
          Math.sin(t*.72+flower.z*.12)*.024:0;
        padMatrix.copy(pads[i].matrix);padMatrix.elements[12]+=flow;padMatrix.elements[13]+=wave;
        padMesh.setMatrixAt(i,padMatrix);
        centerMatrix.copy(centers[i].matrix);centerMatrix.elements[12]+=flow;centerMatrix.elements[13]+=wave;
        centerMesh.setMatrixAt(i,centerMatrix);
      });
      bloom.forEach(([x,z,delay,slot],i)=>{
        const flower=lotusSeeds[slot],flow=m?((flower.x+t*.42+12)%24)-12-flower.x:0;
        const wave=m?Math.sin(t*1.08+flower.x*.31+flower.z*.17+flower.phase)*.058+
          Math.sin(t*.72+flower.z*.12)*.024:0;
        const open=m?.48+.52*smooth((t-delay)/4):1,base=petals[i].matrix;
        petalMatrix.copy(base);petalMatrix.elements[12]=x+flow+(base.elements[12]-x)*open;
        petalMatrix.elements[13]=base.elements[13]+wave;
        petalMatrix.elements[14]=z+(base.elements[14]-z)*open;
        petalMesh.setMatrixAt(i,petalMatrix);
      });
      padMesh.instanceMatrix.needsUpdate=true;centerMesh.instanceMatrix.needsUpdate=true;
      petalMesh.instanceMatrix.needsUpdate=true;this.bloomDone=t>=7||!m;
      const pos=flagGeo.attributes.position;
      for(let i=0;i<pos.count;i++) {
        const x=original[i*3],y=original[i*3+1],a=x/3.3;
        pos.setXYZ(i,x,y+Math.sin(t*1.7+x*2)*.075*a*(m?1:0),Math.sin(x*2.5-t*2+y*.4)*.27*a*(m?1:0));
      }
      pos.needsUpdate=true;flagGeo.computeVertexNormals();
      smokeSprites.forEach((s,i)=>{
        const p=((m?t*.28:0)+s.phase)%1;
        s.sp.position.set(-3.6+Math.sin(p*6+i)*.22,1.02+p*2.6,-3.2+Math.cos(p*5+i)*.15);
        s.sp.scale.setScalar(.22+p*.75);
        s.sp.material.opacity=Math.sin(p*Math.PI)*.24;
      });
      heroLotuses.forEach((h)=>{
        h.hl.position.y=-.92+(m?Math.sin(t*1.1+h.phase)*.04:0);
        h.hl.rotation.y=m?Math.sin(t*.3+h.phase)*.15:0;
      });
      this.camera(0,3.1,m?15-smooth(t/20)*1.2:15,0,1.6,-8,48);
    };
  }
  gameStage() {
    const T=this.T,gold=this.mat(0xdab466,{metalness:.65,roughness:.27});
    const {h,w}=this.screenSize(),decor=[];
    const glow=this.mat(0xf6b85f,{emissive:0xe77b26,emissiveIntensity:.75});
    for(const side of [-1,1]) {
      for(let i=0;i<45;i++) {
        const x=side*w*.48*4/3,y=(i/44-.5)*h*4/3;
        this.stamp(decor,x,y,-6,.026,.026,.026,0,0,0,0xffd783);
      }
      this.attachModel(this.root,'red-paper-lantern',{
        x:side*w*.46,y:h*.28,z:-4.5,scale:Math.min(h*.11,w*.09),emissive:0x7a1a08,emissiveIntensity:.42
      });
      this.attachModel(this.root,'cherry-blossom-bonsai',{
        x:side*w*.52,y:-h*.46,z:-7.5,scale:Math.min(h*.26,w*.22),ry:-side*.5
      });
      for(const y of [.32,.67]) {
        const q=this.screen(side<0?.055:.945,y,-6),g=this.group();
        g.position.set(q.x*4/3,q.y*4/3,q.z);const r=Math.min(h*.022,w*.031);
        this.ball(g,glow,0,0,0,r,r*1.22,r);
        this.cone(g,gold,0,r*1.22,0,r*.46,r*.7,r*.22,12);
        this.cone(g,gold,0,-r*1.22,0,r*.65,r*.34,r*.22,12);
        this.cone(g,gold,0,-r*1.8,0,r*.12,r*.06,r*.8,8);
      }
    }
    this.batch(this.root,new T.SphereGeometry(1,6,4),this.basic(0xffffff),decor);
    return gold;
  }
  frontCamera() {this.camera(0,0,18,0,0,0,56);}
  catchGame() {
    const T=this.T,gold=this.gameStage(),red=this.mat(0xc52a32,{roughness:.34});
    const dark=this.mat(0x272333,{roughness:.34,metalness:.32});
    const env=new T.Group();
    this.attachModel(env,'red-envelope',{
      scale:1.18,centerY:true,emissive:0x54080c,emissiveIntensity:.35,
      fallback:(ph)=>{
        this.box(ph,red,0,0,0,.96,.68,.16);
        const topFold=new T.Shape();topFold.moveTo(-.45,.30);topFold.lineTo(0,-.08);topFold.lineTo(.45,.30);topFold.lineTo(-.45,.30);
        this.mesh(new T.ShapeGeometry(topFold),this.mat(0xe55045,{roughness:.4}),0,0,.088,ph);
      }
    });
    const coinTpl=new T.Group();
    this.attachModel(coinTpl,'gold-coin',{
      scale:1.05,centerY:true,metalness:.92,roughness:.18,emissive:0x593405,emissiveIntensity:.35,
      fallback:(ph)=>{this.cone(ph,gold,0,0,0,.38,.38,.08,24).rotation.x=Math.PI/2;}
    });
    const bad=new T.Group();
    this.attachModel(bad,'vintage-alarm-clock',{
      scale:1.16,centerY:true,emissive:0x420b12,emissiveIntensity:.32,
      fallback:(ph)=>{
        const caseMat=this.mat(0x39283d,{metalness:.52,roughness:.3});
        const cm=this.mesh(new T.CylinderGeometry(.43,.43,.14,32),caseMat,0,0,0,ph);cm.rotation.x=Math.PI/2;
      }
    });
    this.ring(bad,this.basic(0xff524a),0,0,0,.62,.022,false);
    this.templates={envelope:env,coin:coinTpl,clock:bad};
    const basket=this.group(),reed=this.mat(0xb77935,{roughness:.72});
    this.attachModel(basket,'wicker-basket',{
      y:-.34,scale:2.15,
      fallback:(ph)=>{
        for(let i=0;i<4;i++) {
          const r=this.ring(ph,reed,0,-.25+i*.15,0,.82+i*.07,.045,true);
          r.scale.z=.63;
        }
        const rim=this.ring(ph,gold,0,.22,0,1.02,.055,true);rim.scale.z=.64;
      }
    });
    const pileCoins=[];
    for(let i=0;i<6;i++) {
      const c=this.attachModel(basket,'gold-coin',{
        x:(i-2.5)*.22,y:-.06+(i%2)*.06,z:(i%3-1)*.14,rx:Math.PI/2+.25,scale:.28
      });
      if(c){c.visible=false;pileCoins.push(c);}
    }
    basket.rotation.x=.24;this.basket=basket;
    this.anim=(t,dt,s,m)=>{
      this.frontCamera();const {h,w}=this.screenSize();
      const p=this.screen(s.basket,.86),burstAge=s.burst?t-s.burst.at:Infinity;
      const kick=m&&burstAge>=0&&burstAge<.42?1-burstAge/.42:0,miss=s.burst?.kind==='miss';
      const velTilt=m?Math.max(-.28,Math.min(.28,-(s.basketVel||0)*.22)):0;
      basket.position.copy(p);basket.position.y+=(miss?-1:1)*h*.018*kick;
      basket.rotation.z=velTilt+(m?Math.sin(t*2.8)*.025:0)+(miss?-1:1)*.14*kick;
      basket.rotation.y=m?Math.sin(t*2.1)*.04:0;
      basket.scale.set(2*s.basketHalf*w/2.05,h*.075*(1+(miss?-1:1)*kick*.12),h*.075);
      const shownCoins=Math.min(pileCoins.length,Math.floor((s.catchScore||0)/25));
      pileCoins.forEach((c,idx)=>{c.visible=idx<shownCoins;});
      const live=new Set(s.items.map(v=>v.id));
      for(const [id,obj] of this.dynamic) if(!live.has(id)){this.root.remove(obj);this.dynamic.delete(id);}
      for(const v of s.items) {
        let obj=this.dynamic.get(v.id);
        if(!obj) {
          const kind=v.kind||(v.hazard?'clock':'envelope');
          const baseName=kind==='coin'?'gold-coin':kind==='clock'?'vintage-alarm-clock':'red-envelope';
          obj=this.group();
          this.attachModel(obj,baseName,{
            scale:kind==='clock'?1.15:kind==='coin'?1.05:1.18,centerY:true,
            emissive:kind==='clock'?0x480810:kind==='coin'?0x643d05:0x55080c,
            emissiveIntensity:.35,
            fallback:(ph)=>{this.templates[kind]&&ph.add(this.templates[kind].clone());}
          });
          if(kind==='clock')this.ring(obj,this.basic(0xff5a4e),0,0,0,.64,.022,false);
          this.root.add(obj);this.dynamic.set(v.id,obj);
        }
        obj.position.copy(this.screen(v.x,v.y));
        obj.scale.setScalar(Math.min(h*.072,w*.102));
        if(v.hazard) {
          obj.rotation.z=m?Math.sin(t*18+v.id)*.18:0;
          obj.rotation.y=m?Math.sin(t*2.4+v.id)*.32:0;
        } else {
          obj.rotation.z=m?Math.sin(t*2.2+v.id)*.18:0;
          obj.rotation.y=m?t*(v.kind==='coin'?2.8:1.1)+v.id:0;
        }
      }
    };
  }
  pigGame() {
    const T=this.T,gold=this.gameStage(),pink=this.own(new T.MeshPhysicalMaterial({color:0xe77f91,
      roughness:.29,clearcoat:.52,clearcoatRoughness:.2}));
    const goldPigMat=this.own(new T.MeshPhysicalMaterial({color:0xf3c053,metalness:.85,roughness:.18,clearcoat:.85,emissive:0x4a2904,emissiveIntensity:.25}));
    const hole=this.mat(0x1b1224),boardWood=this.mat(0x521d24,{roughness:.46,metalness:.14});
    const {h,w}=this.screenSize();
    this.box(this.root,boardWood,0,-h*.05,-1.15,w*.68,h*.56,.26);
    this.box(this.root,gold,0,h*.23,-1.0,w*.70,.24,.08);
    this.box(this.root,gold,0,-h*.33,-1.0,w*.70,.24,.08);
    this.box(this.root,gold,-w*.345,-h*.05,-1.0,.24,h*.58,.08);
    this.box(this.root,gold,w*.345,-h*.05,-1.0,.24,h*.58,.08);
    const holes=[];
    for(let i=0;i<9;i++) {
      const g=this.group();
      this.mesh(new T.CircleGeometry(1,40),hole,0,0,0,g);
      this.ring(g,gold,0,0,.015,1,.065);
      holes.push(g);
    }
    const pigs=Array.from({length:9},()=>{
      const root=this.group();
      const pinkBody=this.attachModel(root,'pink-ceramic-piggy-bank',{
        scale:1.45,centerY:true,roughness:.26,clearcoat:.65,
        fallback:(ph)=>{this.ball(ph,pink,0,0,0,.55,.45,.45);}
      });
      const goldBody=this.attachModel(root,'pink-ceramic-piggy-bank',{
        scale:1.45,centerY:true,tint:0xffcf5e,metalness:.88,roughness:.18,clearcoat:.9,
        emissive:0x573104,emissiveIntensity:.35,
        fallback:(ph)=>{this.ball(ph,goldPigMat,0,0,0,.55,.45,.45);}
      });
      goldBody.visible=false;
      root.userData.pinkBody=pinkBody;root.userData.goldBody=goldBody;
      return root;
    });
    this.pigActors=pigs;
    // Vồ gỗ Smithsonian lao xuống đập heo khi trúng đích + đồng tiền vàng văng lên!
    const malletPivot=this.group();
    this.attachModel(malletPivot,'vintage-wooden-mallet',{
      x:0,y:1.1,z:0,rz:Math.PI/2,scale:2.4,
      fallback:(ph)=>{this.box(ph,boardWood,0,0,0,.4,.9,.4);}
    });
    malletPivot.visible=false;
    const coinPop=Array.from({length:8},()=>{
      const c=this.attachModel(this.root,'gold-coin',{scale:.42,centerY:true,metalness:.9,roughness:.18});
      if(c)c.visible=false;
      return c;
    });
    this.anim=(t,dt,s,m)=>{
      this.frontCamera();const {h,w}=this.screenSize(),r=s.pigRadius;
      for(let i=0;i<9;i++) {
        const q=s.pigPos(i),p=s.pigs[i],g=holes[i],obj=pigs[i];
        g.position.copy(this.screen(q.x,q.y,-.55));g.scale.set(w*r.x*.85,h*r.y*.48,1);
        obj.visible=!!p?.up;
        if(!obj.visible) continue;
        const k=Math.max(.02,Math.min(1,(s.t-p.born)*7,(p.until-s.t)*7));
        const age=Math.max(0,s.t-p.born),pulse=m?Math.sin(t*6.4+i*2.2)*.14:0;
        const leap=(m&&age<.8?Math.sin(Math.min(1,age/.8)*Math.PI)*.18:0)+
          (m?.035+Math.abs(Math.sin(t*6.4+i*1.7))*.09:0);
        if(obj.userData.gold!==p.gold) {
          obj.userData.pinkBody.visible=!p.gold;
          obj.userData.goldBody.visible=!!p.gold;
          obj.userData.gold=p.gold;
        }
        obj.position.copy(this.screen(q.x,q.y+(k*.015)-leap-(m?Math.sin(t*8+i)*.022:0),.22));
        const sc=Math.min(w*r.x,h*r.y)*1.28*k;
        obj.scale.set(sc*(1-pulse*.35),sc*(1+pulse),sc);
        obj.rotation.x=m?Math.sin(t*4.1+i)*.12:0;
        obj.rotation.y=m?Math.sin(t*4.1+i)*.52:0;
        obj.rotation.z=m?Math.sin(t*3.8+i*1.7)*.14:0;
      }
      const hitAge=s.t-(s.lastHitAt??-10);
      if(m&&s.lastHitPigIndex>=0&&hitAge>=0&&hitAge<.42) {
        const hp=s.pigPos(s.lastHitPigIndex);
        malletPivot.visible=true;
        malletPivot.position.copy(this.screen(hp.x+.05,hp.y-.04,.75));
        malletPivot.scale.setScalar(Math.min(h*.11,w*.14));
        const swing=Math.sin(Math.min(1,hitAge/.24)*Math.PI);
        malletPivot.rotation.set(.45-swing*1.35,-.3,.45);
        const cp=hitAge/.42;
        coinPop.forEach((c,ci)=>{
          if(!c)return;c.visible=true;
          const ang=ci*TAU/coinPop.length;
          const base=this.screen(hp.x,hp.y,.5);
          c.position.set(base.x+Math.cos(ang)*cp*1.8,base.y+Math.sin(ang)*cp*1.2+Math.sin(cp*Math.PI)*1.1,base.z+cp);
          c.rotation.y=t*7+ci;
        });
      } else {
        malletPivot.visible=false;
        coinPop.forEach(c=>{if(c)c.visible=false;});
      }
    };
  }
  wheelGame() {
    const T=this.T,gold=this.gameStage(),wheel=this.group();
    const wood=this.mat(0x52281c,{roughness:.52}),red=this.mat(0xb8222e,{roughness:.36});
    const colors=[0xc7313f,0xe5a33e,0x5b4686,0x277f80];
    const names=PRIZES;
    // Khung đế gỗ chạm khắc giữ vòng quay lễ hội.
    const stand=this.group();
    this.box(stand,wood,0,-1.28,-.22,1.65,.18,.65);
    this.box(stand,gold,0,-1.17,-.22,1.72,.04,.7);
    for(const s of [-1,1]) {
      const leg=this.cone(stand,wood,s*.48,-.56,-.22,.06,.09,1.35,12);
      leg.rotation.z=s*.32;
    }
    this.attachModel(stand,'potted-lucky-bamboo',{x:-1.38,y:-1.25,z:-.2,scale:.85});
    this.attachModel(stand,'potted-lucky-bamboo',{x:1.38,y:-1.25,z:-.2,scale:.85});
    for(let i=0;i<12;i++) {
      const a=i*TAU/12,b=(i+1)*TAU/12,shape=new T.Shape();
      shape.moveTo(0,0);shape.lineTo(Math.cos(a),Math.sin(a));
      shape.absarc(0,0,1,a,b,false);shape.lineTo(0,0);
      this.mesh(new T.ExtrudeGeometry(shape,{depth:.10,bevelEnabled:true,bevelSize:.009,bevelThickness:.009,bevelSegments:2,steps:1}),
        this.mat(colors[i%4],{metalness:.22}),0,0,0,wheel);
      const mid=(a+b)/2,tex=this.label(names[i],'#3c263e','#ffe7a6',256,80);
      const l=this.mesh(new T.PlaneGeometry(.42,.115),this.basic(0xffffff,{map:tex}),
        Math.cos(mid)*.68,Math.sin(mid)*.68,.125,wheel);
      l.rotation.z=mid+(Math.cos(mid)<0?Math.PI:0);
      // Chốt đồng quanh viền vòng quay để gạt kim chỉ.
      this.ball(wheel,gold,Math.cos(a)*.96,Math.sin(a)*.96,.14,.026,.026,.04);
    }
    const bulbs=[];
    const bulbOn=this.basic(0xffe69c),bulbDim=this.mat(0x7c5522,{emissive:0x4b2908});
    for(let k=0;k<24;k++) {
      const a=k*TAU/24;
      bulbs.push(this.ball(wheel,k%2?bulbOn:bulbDim,Math.cos(a)*1.02,Math.sin(a)*1.02,.13,.022,.022,.022));
    }
    this.ring(wheel,gold,0,0,.13,1.01,.055);
    this.ball(wheel,red,0,0,.17,.16,.16,.08);
    this.ball(wheel,gold,0,0,.20,.10,.10,.08);
    const pointer=this.group(),shape=new T.Shape();
    shape.moveTo(-.16,.18);shape.lineTo(.16,.18);shape.lineTo(0,-.24);shape.closePath();
    this.mesh(new T.ExtrudeGeometry(shape,{depth:.08,bevelEnabled:true,bevelSize:.03,bevelThickness:.02}),gold,0,-.12,0,pointer);
    this.anim=(t,dt,s,m)=>{
      this.frontCamera();const {h,w}=this.screenSize(),r=Math.min(h*.25,w*.37);
      wheel.scale.setScalar(r);wheel.position.set(0,-r*.08,0);wheel.rotation.z=s.spin?.angle||0;
      stand.scale.setScalar(r);stand.position.set(0,-r*.08,0);
      pointer.scale.setScalar(r);pointer.position.set(0,r*.98,r*.16);
      pointer.rotation.z=m?-(s.spin?.clapper||0)*.48:0;
      const chase=Math.floor(t*8)%24;
      bulbs.forEach((b,idx)=>{b.material=(idx%2===chase%2||s.spin?.done)?bulbOn:bulbDim;});
    };
  }
  awards() {
    const T=this.T,gold=this.mat(0xe9b950,{metalness:.82,roughness:.18});
    const stone=this.mat(0x7c2032,{metalness:.24,roughness:.42});
    this.attachModel(this.root,'khue-van-cac-pavilion',{x:0,y:-.98,z:-8.5,scale:7.4});
    for(const side of [-1,1]) {
      this.attachModel(this.root,'taiko-drum',{x:side*3.35,y:-.95,z:-2.8,scale:1.4,ry:-side*.4});
      this.attachModel(this.root,'cherry-blossom-bonsai',{x:side*4.6,y:-.95,z:0,scale:1.7,ry:-side*.5});
      this.attachModel(this.root,'red-paper-lantern',{x:side*3.1,y:2.8,z:-1.5,scale:.7,emissive:0x7a1a08,emissiveIntensity:.45});
    }
    for(const [x,y,n] of [[-2,.45,2],[0,.9,1],[2,.2,3]]) {
      this.box(this.root,stone,x,y-1,0,1.85,2,1.8);
      this.box(this.root,gold,x,y+.02,0,1.88,.07,1.83);
      this.mesh(new T.PlaneGeometry(.5,.5),this.basic(0xffffff,{map:this.label(String(n))}),x,y-.45,.92);
    }
    const cup=this.group();cup.position.set(0,1.02,0);
    this.attachModel(cup,'gold-trophy-cup',{
      scale:1.65,metalness:.92,roughness:.16,emissive:0x4a2a04,emissiveIntensity:.28,
      fallback:(ph)=>{
        const points=[[.12,0],[.29,.12],[.48,.38],[.53,.70],[.50,.75]].map(p=>new T.Vector2(...p));
        this.mesh(new T.LatheGeometry(points,48),gold,0,.68,0,ph);
      }
    });
    const laurel=this.ring(cup,gold,0,.92,-.18,.94,.014,false);
    const conf=new T.InstancedMesh(this.own(new T.BoxGeometry(1,1,1)),this.mat(0xffffff,{metalness:.25}),220);
    this.root.add(conf);const seeds=[];
    for(let i=0;i<220;i++) {
      seeds.push([this.rand()*18-9,this.rand()*9,this.rand()*8-4,this.rand()]);
      conf.setColorAt(i,new T.Color([0xf1bc4f,0xe66482,0x83cbd5,0xffe7a5][i%4]));
    }
    const d=new T.Object3D(),fountains=stageFountains(this),beams=[];
    const beamMat=this.own(new T.ShaderMaterial({
      uniforms:{uColor:{value:new T.Color(0xffcf7b)}},transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,side:T.DoubleSide,
      vertexShader:[
        'varying vec3 vN,vV;varying float vY;',
        'void main(){vec4 p=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-p.xyz;vY=uv.y;',
        'gl_Position=projectionMatrix*p;}'
      ].join('\n'),
      fragmentShader:[
        'uniform vec3 uColor;varying vec3 vN,vV;varying float vY;',
        'void main(){float a=pow(abs(dot(normalize(vN),normalize(vV))),2.);',
        'a*=sin(clamp(vY,0.,1.)*3.14159)*.075;gl_FragColor=vec4(uColor*1.5,a);',
        '#include <tonemapping_fragment>','#include <colorspace_fragment>','}'
      ].join('\n')
    }));
    for(const side of [-1,1]) {
      const g=this.group();g.position.set(side*4.1,-.4,-2);
      const b=this.mesh(new T.CylinderGeometry(1.15,.06,6,32,1,true),beamMat,0,3,0,g);
      b.castShadow=false;b.receiveShadow=false;beams.push({g,side});
    }
    const mist=driftingMist(this,[[-3.7,.45,-.7,2.8,1.2],[3.7,.45,-.7,2.8,1.2]]);
    this.anim=(t,dt,s,m)=>{
      fountains(m?t:0);
      mist(t,m);
      cup.rotation.y=m?t*.75:0;
      laurel.rotation.x=m?Math.PI/2+Math.sin(t*1.2)*.25:Math.PI/2;
      beams.forEach(({g,side})=>{g.rotation.z=side*(.36+(m?Math.sin(t*.6)*.12:0));});
      seeds.forEach(([x,y,z,v],i)=>{
        d.position.set(x+Math.sin(t*.8+i)*.45,((y-(m?t:0)*(.6+v))%9+9)%9-2,z);
        d.rotation.set(t*v+i,t*.7,i);d.scale.set(.06,.13,.025);d.updateMatrix();conf.setMatrixAt(i,d.matrix);
      });conf.instanceMatrix.needsUpdate=true;
      this.camera(m?Math.sin(t*.3)*.45:0,2.3,9.4,0,1.0,0,45);
    };
  }
  lanterns() {
    const T=this.T,water=this.mesh(new T.PlaneGeometry(160,160),
      this.mat(0x424365,{metalness:.66,roughness:.24}),0,-1,-16);
    water.rotation.x=-Math.PI/2;
    this.reflectWater(-.985,-16);
    // Cầu gỗ & Chùa Một Cột trên mặt sông phản chiếu đêm hoa đăng, cùng đèn sen thả trôi.
    this.attachModel(this.root,'one-pillar-pagoda',{x:-9.5,y:-.98,z:-18,scale:6.2,ry:.38});
    this.attachModel(this.root,'wooden-garden-bridge',{x:7.8,y:-.95,z:-13,scale:4.8,ry:-.42});
    const riverLotuses=[];
    for(let i=0;i<14;i++) {
      const lx=(i-6.5)*1.8+Math.sin(i*1.7)*.7,lz=-2-(i%4)*3.8;
      const fl=this.group();fl.position.set(lx,-.92,lz);
      this.attachModel(fl,'white-lotus-flower',{scale:.75,emissive:0xff8f42,emissiveIntensity:.45});
      this.ball(fl,this.basic(0xffe194),0,.14,0,.07,.10,.07);
      riverLotuses.push({fl,baseX:lx,baseZ:lz,phase:i*.9});
    }
    const gold=this.mat(0xeeb861,{metalness:.52,roughness:.31});
    const paper=this.mat(0xffffff,{emissive:0xff711b,emissiveIntensity:1.75,roughness:.42});
    const glowMat=this.basic(0xffd886);
    const templates=[];
    const makeLantern=(style)=>{
      const g=new T.Group();
      const h=.52,r=.27;
      if(style===0) {
        const shell=this.mesh(new T.SphereGeometry(1,24,18),paper,0,.30,0,g);shell.name='shell';shell.scale.set(r,h*.78,r*.79);
        this.cone(g,gold,0,.03,0,r*.82,r*.82,.07,24);
        this.cone(g,gold,0,.58,0,r*.66,r*.66,.07,24);
        this.ring(g,gold,0,.30,0,r*.96,.018,true);
      } else if(style===1) {
        const shell=this.cone(g,paper,0,.30,0,r*.83,r,h,6);shell.name='shell';
        this.cone(g,gold,0,.01,0,r*.88,r*.88,.075,6);this.cone(g,gold,0,.59,0,r*.62,r*.62,.075,6);
        for(let j=0;j<6;j++){const a=j*Math.PI/3;this.tube(g,gold,[[Math.cos(a)*r*.85,.08,Math.sin(a)*r*.85],[Math.cos(a)*r,.30,Math.sin(a)*r],[Math.cos(a)*r*.85,.52,Math.sin(a)*r*.85]],.009);}
      } else if(style===2) {
        const shell=this.cone(g,paper,0,.30,0,r*.78,r*.74,h,12);shell.name='shell';
        this.ring(g,gold,0,.03,0,r*.82,.024,true);this.ring(g,gold,0,.57,0,r*.70,.024,true);
        this.ring(g,gold,0,.30,0,r*.80,.013,true);
      } else {
        const profile=[new T.Vector2(0,.02),new T.Vector2(r*.62,.05),new T.Vector2(r*.88,.16),
          new T.Vector2(r,.29),new T.Vector2(r*.86,.43),new T.Vector2(r*.56,.55),new T.Vector2(0,.58)];
        const shell=this.mesh(new T.LatheGeometry(profile,24),paper,0,0,0,g);shell.name='shell';
        this.ring(g,gold,0,.03,0,r*.7,.02,true);this.ring(g,gold,0,.57,0,r*.58,.02,true);
        for(let j=0;j<8;j++){const a=j*TAU/8;this.tube(g,gold,[[Math.cos(a)*r*.57,.06,Math.sin(a)*r*.57],
          [Math.cos(a)*r*.93,.29,Math.sin(a)*r*.93],[Math.cos(a)*r*.55,.53,Math.sin(a)*r*.55]],.007);}
      }
      this.ball(g,glowMat,0,.3,.02,.075,.11,.075);
      this.cone(g,gold,0,-.10,0,.045,.013,.15,8);
      this.ball(g,gold,0,-.19,0,.033,.055,.033);
      g.updateMatrixWorld(true);return g;
    };
    for(let i=0;i<4;i++)templates.push(makeLantern(i));
    const hues=[0xff6b42,0xffa441,0xffd46b,0xf382aa,0x93cbb7,0xffe1a1,0xd789c4,0xe64c45];
    const seeds=Array.from({length:this.space.quality===0?42:68},(_,i)=>({
      x:(this.rand()-.5)*40,y:this.rand()*8.4,z:-this.rand()*42+7,speed:.22+this.rand()*.32,
      phase:this.rand()*TAU,style:i%4,color:hues[Math.floor(this.rand()*hues.length)],scale:.68+this.rand()*.55
    }));
    const halo=this.texture(64,64,(c,w,h)=>{
      const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
      g.addColorStop(0,'rgba(255,224,151,.85)');g.addColorStop(.19,'rgba(255,166,69,.45)');
      g.addColorStop(.5,'rgba(255,122,41,.12)');g.addColorStop(1,'rgba(255,100,25,0)');
      c.fillStyle=g;c.fillRect(0,0,w,h);
    });
    const glowGeo=this.own(new T.BufferGeometry());
    glowGeo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(seeds.length*3),3));
    const haloMat=this.own(new T.PointsMaterial({map:halo,color:0xffbd69,size:2.1,transparent:true,
      depthWrite:false,blending:T.AdditiveBlending}));
    const halos=new T.Points(glowGeo,haloMat);halos.frustumCulled=false;this.root.add(halos);
    const inst=[];
    for(let style=0;style<4;style++) {
      const selected=seeds.map((v,i)=>v.style===style?i:-1).filter(i=>i>=0),template=templates[style];
      for(const child of template.children) {
        const obj=new T.InstancedMesh(child.geometry,child.material,selected.length);this.root.add(obj);
        const local=child.matrix.clone();
        if(child.name==='shell') {
          selected.forEach((source,i)=>obj.setColorAt(i,new T.Color(seeds[source].color)));
          if(obj.instanceColor)obj.instanceColor.needsUpdate=true;
        }
        inst.push({obj,local,selected,style,shell:child.name==='shell'});
      }
    }
    const d=new T.Object3D(),matrix=new T.Matrix4();
    this.anim=(t,dt,s,m)=>{
      if(this.reflect)this.reflect.material.uniforms.uTime.value=m?t:0;
      seeds.forEach((v,i)=>{
        const rise=(t*v.speed)%10.5,y=-2.35+((v.y+rise)%10.5);
        d.position.set(v.x+Math.sin(t*.24+v.phase)*.34,y,v.z);
        glowGeo.attributes.position.setXYZ(i,d.position.x,d.position.y+.30*v.scale,d.position.z);
        d.rotation.set(Math.sin(t*.18+v.phase)*.07,v.phase+t*.05,Math.sin(t*.2+v.phase)*.08);
        d.scale.setScalar(v.scale);d.updateMatrix();
        for(const part of inst)if(part.style===v.style) {
          const localIndex=part.selected.indexOf(i);
          matrix.multiplyMatrices(d.matrix,part.local);part.obj.setMatrixAt(localIndex,matrix);
        }
      });
      glowGeo.attributes.position.needsUpdate=true;
      for(const {obj} of inst) obj.instanceMatrix.needsUpdate=true;
      riverLotuses.forEach((l,i)=>{
        l.fl.position.y=-.92+(m?Math.sin(t*1.2+l.phase)*.035:0);
        l.fl.position.x=l.baseX+(m?Math.sin(t*.35+i)*.28:0);
        l.fl.rotation.y=m?t*.12+l.phase:0;
      });
      while(this.wishMeshes.length>s.wishes.length) {
        const g=this.wishMeshes.shift();this.root.remove(g);
      }
      while(this.wishMeshes.length<s.wishes.length) {
        const i=this.wishMeshes.length,g=this.group();
        const style=i%4,copy=templates[style].clone(true);g.add(copy);
        copy.scale.setScalar(1.22);copy.traverse(child=>{if(child.isMesh&&child.name==='shell'){
          child.material=paper.clone();child.material.color.set(hues[(i*3+2)%hues.length]);
          child.material.emissiveIntensity=2.6;this.own(child.material);
        }});
        this.attachModel(g,'red-paper-lantern',{x:0,y:-.05,z:0,scale:.72,emissive:0xff581c,emissiveIntensity:1.5});
        const tex=this.label(s.wishes[i].text,'#6e3829','#ffe3a0',512,100);
        const mat=this.basic(0xffffff,{map:tex});
        this.mesh(new T.PlaneGeometry(1.35,.265),mat,0,.31,.39,g);
        g.userData.wishText=s.wishes[i].text;g.userData.wishMat=mat;g.userData.born=t;g.userData.index=i;
        this.wishMeshes.push(g);
      }
      this.wishMeshes.forEach((g,i)=>{
        if(g.userData.wishText!==s.wishes[i].text) {
          const mat=g.userData.wishMat,old=mat.map;
          old.dispose();this.resources.delete(old);
          mat.map=this.label(s.wishes[i].text,'#6e3829','#ffe3a0',512,100);mat.needsUpdate=true;
          g.userData.wishText=s.wishes[i].text;
        }
        const age=Math.max(0,t-g.userData.born),col=i%5;
        g.position.set((col-2)*2.2+Math.sin(age*.4+i)*.28,-2.3+((age*.78)%10.2),4-(i%3)*1.35);
        g.rotation.y=Math.sin(t*.5+i)*.12;g.rotation.z=Math.sin(t*.62+i)*.035;
      });
      const view=s.id==='closing'?1:smooth(s.t/24);
      this.camera(0,m?2.7+view*1.4:3.2,m?12+view*3:13,0,.4,-9,50);
    };
  }
  update(t,dt,state,reduced) {this.anim?.(t,dt,state,!reduced);this.fx?.update(state,reduced);}
  adapt() {
    if(this.space.quality===0)this.space.renderer.shadowMap.enabled=false;
  }
  dispose() {
    this.clear();this.env.dispose();
    const {scene,camera,renderer,stars}=this.space;
    scene.background=this.old.bg;scene.fog=this.old.fog;scene.environment=this.old.env;
    camera.fov=this.old.fov;camera.updateProjectionMatrix();renderer.shadowMap.enabled=this.old.shadow;
    renderer.shadowMap.type=this.old.shadowType;renderer.shadowMap.autoUpdate=this.old.shadowAuto;
    stars.visible=true;
  }
}
