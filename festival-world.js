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
    if(space.sharedEnv) {
      this.env=space.sharedEnv;this.ownsEnv=false;
    } else {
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
      pm.dispose();this.ownsEnv=true;
    }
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
    const goat=this.group(),hips=this.group(goat);hips.position.set(0,.92,0);
    const body=this.group(hips);
    // Thân và áo dài Tết gấm đỏ viền vàng cho MC Anh Dê.
    this.ball(body,fur,0,.38,0,.64,.74,.50);
    this.ball(body,cream,0,.35,.35,.37,.54,.14);
    this.ball(body,fur,0,1.02,.08,.44,.52,.39);
    const robeTex=this.texture(256,256,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#d4202f');g.addColorStop(1,'#96101c');
      c.fillStyle=g;c.fillRect(0,0,w,h);
      c.strokeStyle='rgba(248,208,108,.42)';c.lineWidth=3;
      for(let y=24;y<h;y+=48)for(let x=(y%96?24:0);x<w;x+=48){
        c.beginPath();c.arc(x,y,14,0,TAU);c.stroke();
        c.beginPath();c.arc(x,y,6,0,TAU);c.stroke();
      }
      c.fillStyle='rgba(255,224,126,.35)';
      for(let i=0;i<36;i++){c.beginPath();c.arc(this.rand()*w,this.rand()*h,2.2,0,TAU);c.fill();}
    });
    robeTex.wrapS=robeTex.wrapT=T.RepeatWrapping;robeTex.repeat.set(2,2);
    const robeMat=this.mat(0xffffff,{map:robeTex,roughness:.30,metalness:.22});
    this.cone(body,robeMat,0,.28,.02,.48,.82,1.16,28);
    this.ring(body,gold,0,-.29,.02,.81,.03,true);
    const sash=this.box(body,gold,.17,.68,.46,.14,.46,.055);sash.rotation.z=-.3;
    const silkRibbons=[-1,1].map(side=>{
      const r=this.box(body,gold,side*.24,.02,-.42,.10,.62,.025);
      r.rotation.z=side*.18;return {r,side};
    });
    const collar=this.ring(body,red,0,.90,.03,.38,.085,true);
    const mcMist=driftingMist(this,[[-2.9,.15,-.8,3.2,.95],[2.9,.15,-.8,3.2,.95],[0,.08,1.2,4.4,.85]]);
    const dustCount=this.space.quality===0?38:72,dustGeo=this.own(new T.BufferGeometry());
    const dustPos=new Float32Array(dustCount*3);
    for(let i=0;i<dustCount;i++)dustPos.set([(this.rand()-.5)*8,.2+this.rand()*4.5,(this.rand()-.5)*6],i*3);
    dustGeo.setAttribute('position',new T.BufferAttribute(dustPos,3));
    const dustPts=new T.Points(dustGeo,this.own(new T.PointsMaterial({color:0xffe29c,size:.06,transparent:true,opacity:.65,blending:T.AdditiveBlending,depthWrite:false})));
    this.root.add(dustPts);
    const medTex=this.texture(128,128,(c,w,h)=>{
      c.fillStyle='#c21d2b';c.fillRect(0,0,w,h);
      c.strokeStyle='#f5cf6e';c.lineWidth=6;c.beginPath();c.arc(64,64,46,0,TAU);c.stroke();
      c.fillStyle='#ffe28a';c.font='700 44px serif';c.textAlign='center';c.textBaseline='middle';c.fillText('27',64,66);
    });
    this.mesh(new T.CircleGeometry(.20,24),this.basic(0xffffff,{map:medTex}),0,.44,.70,body);
    // Đuôi dê nhỏ linh hoạt phía sau.
    const tail=this.group(body);tail.position.set(0,.02,-.56);
    this.cone(tail,fur,0,.14,-.08,.035,.085,.34,10).rotation.x=-.7;
    // Đầu và biểu cảm khuôn mặt chi tiết.
    const head=this.group(body);head.position.set(0,1.46,.15);
    this.ball(head,fur,0,0,0,.59,.56,.50);
    this.ball(head,cream,0,-.21,.39,.38,.25,.30);
    this.ball(head,hoof,0,-.15,.64,.16,.08,.07);
    const darkNose=this.mat(0x281814,{roughness:.35});
    for(const ns of [-1,1]) this.ball(head,darkNose,ns*.062,-.155,.70,.028,.022,.02);
    this.tube(head,hoof,[[-.16,-.29,.64],[0,-.34,.68],[.16,-.29,.64]],.017);
    const mouth=this.ball(head,this.mat(0x4a232b),0,-.39,.65,.11,.024,.026);
    const whiteEye=this.basic(0xfbf5e9),irisMat=this.mat(0x4b2f1c,{roughness:.25}),sparkle=this.basic(0xffffff);
    const eyes=[],ears=[];
    for(const s of [-1,1]) {
      this.ball(head,cream,s*.37,-.17,.35,.15,.11,.12);
      this.ball(head,this.mat(0xf28d96,{roughness:.6}),s*.34,-.09,.44,.085,.055,.04);
      this.tube(head,hoof,[[s*.16,.26,.42],[s*.28,.31,.43],[s*.39,.25,.38]],.022);
      const eye=this.group(head);eye.position.set(s*.28,.08,.42);eyes.push(eye);
      this.ball(eye,whiteEye,0,0,0,.115,.135,.085);
      this.ball(eye,irisMat,0,0,.042,.075,.09,.055);
      this.ball(eye,hoof,0,0,.066,.044,.055,.04);
      this.ball(eye,sparkle,-.024,.035,.086,.022,.022,.015);
      const ear=this.ball(head,fur,s*.64,-.02,-.06,.30,.14,.15);ear.rotation.z=s*.22;ears.push({ear,s});
      const inner=this.ball(head,this.mat(0xc88a78),s*.69,-.005,.058,.18,.082,.055);inner.rotation.z=s*.22;
      const curve=new T.CatmullRomCurve3([this.V(s*.30,.37,-.14),this.V(s*.43,.68,-.22),
        this.V(s*.46,.92,-.39),this.V(s*.41,1.0,-.48)]);
      const horn=new T.TubeGeometry(curve,24,.10,10,false),pos=horn.attributes.position,uv=horn.attributes.uv;
      for(let i=0;i<pos.count;i++) {
        const u=uv.getX(i),p=curve.getPointAt(u),v=new T.Vector3().fromBufferAttribute(pos,i);
        v.sub(p).multiplyScalar((1-u)**.65+.025).add(p);pos.setXYZ(i,v.x,v.y,v.z);
      }
      horn.computeVertexNormals();this.mesh(horn,this.mat(0x93643c),0,0,0,head);
    }
    this.cone(head,cream,0,-.51,.29,.105,.015,.33,12);
    // Chân khớp hông -> đầu gối -> móng (gập trước-sau tự nhiên, không chéo ngang).
    const legs=[],knees=[];
    for(const s of [-1,1]) {
      const hip=this.group(hips);hip.position.set(s*.31,0,0);legs.push(hip);
      this.ball(hip,fur,0,-.18,0,.17,.26,.17);
      const knee=this.group(hip);knee.position.set(0,-.38,0);knees.push(knee);
      this.ball(knee,fur,0,-.20,0,.14,.25,.14);
      this.ball(knee,hoof,0,-.46,.05,.18,.13,.23);
    }
    // Tay khớp vai -> khuỷu -> bàn tay; tay phải cầm micro trước ngực/cằm rõ nét, không chạm mắt.
    const arms=[],elbows=[];
    for(const s of [-1,1]) {
      const shoulder=this.group(body);shoulder.position.set(s*.56,.80,.08);arms.push(shoulder);
      this.ball(shoulder,robeMat,s*.04,-.18,0,.155,.24,.155);
      const elbow=this.group(shoulder);elbow.position.set(s*.05,-.36,0);elbow.rotation.order='YXZ';elbows.push(elbow);
      this.ball(elbow,robeMat,0,-.16,0,.14,.22,.14);
      this.ball(elbow,gold,0,-.31,0,.145,.075,.145);
      this.ball(elbow,hoof,0,-.39,.02,.135,.12,.15);
    }
    const mic=this.group(elbows[1]);mic.position.set(0,-.39,.11);mic.rotation.set(.92,0,-.18);
    this.attachModel(mic,'handheld-stage-microphone',{
      x:0,y:.15,z:0,scale:.55,
      fallback:(ph)=>{
        this.mesh(new T.CylinderGeometry(.035,.035,.22,12),gold,0,.04,0,ph);
        this.ball(ph,this.basic(0xffd36e),0,.17,0,.08,.085,.08);
      }
    });
    const hat=this.group(head);hat.position.set(0,.54,-.02);
    const straw=this.mat(0xd6a65c,{roughness:.8,side:T.DoubleSide});
    const profile=[new T.Vector2(.76,0),new T.Vector2(.69,.055),new T.Vector2(.46,.22),
      new T.Vector2(.20,.40),new T.Vector2(.015,.53)];
    this.mesh(new T.LatheGeometry(profile,64),straw,0,0,0,hat);
    this.ring(hat,gold,0,0,0,.75,.024,true);
    for(let k=1;k<6;k++) this.ring(hat,straw,0,k*.08,0,.76*(1-k*.15),.009,true);
    for(let k=0;k<28;k++) {
      const a=k*TAU/28;
      this.tube(hat,gold,[[Math.cos(a)*.73,.012,Math.sin(a)*.73],
        [Math.cos(a)*.38,.26,Math.sin(a)*.38],[0,.53,0]],.008);
    }
    this.tube(hat,red,[[-.40,.07,.16],[0,-.36,.36],[.40,.07,.16]],.016);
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
    this.mcActor={root:goat,head,body,arms,elbows,legs,knees,eyes,mouth,mic};
    this.anim=(t,dt,s,m)=>{
      const arrival=m?smooth(t/1.4):1;
      const walkX=m?Math.sin(t*.62)*1.25:0,walkZ=m?Math.cos(t*.62)*.42-.1:0;
      const bounce=m?Math.abs(Math.sin(t*5.4))*.085:0;
      goat.position.x=walkX*arrival;
      goat.position.y=bounce+Math.sin(arrival*Math.PI)*.32;
      goat.position.z=-2.2*(1-arrival)+walkZ*arrival;goat.scale.setScalar(.74+arrival*.26);
      goat.rotation.y=m?Math.sin(t*.62+.45)*.32+Math.sin(t*1.4)*.09:0;
      hips.rotation.z=m?Math.sin(t*2.7)*.04:0;
      body.rotation.x=m?.05+Math.sin(t*5.4)*.04:0;
      body.rotation.y=m?Math.sin(t*1.9)*.12:0;
      body.scale.y=1+(m?Math.sin(t*5.4)*.03:0);
      silkRibbons.forEach(s=>{s.r.rotation.x=m?.22+Math.sin(t*5.2+s.side)*.18:.18;});
      mcMist(t,m);
      dustPts.rotation.y=m?t*.08:0;
      dustPts.position.y=m?Math.sin(t*.7)*.14:0;
      tail.rotation.y=m?Math.sin(t*9.5)*.42:0;
      ears.forEach(e=>{e.ear.rotation.z=e.s*.22+(m?Math.sin(t*4.1+e.s)*.12:0);});
      head.rotation.x=m?Math.sin(t*3.6)*.09+Math.sin(t*7.8)*.02:0;
      head.rotation.y=m?Math.sin(t*2.0)*.28+Math.sin(t*.75)*.08:0;
      head.rotation.z=m?Math.sin(t*2.7)*.05:0;
      // Tay phải (arms[1]) gập tự nhiên đưa micro ra trước ngực/vai phải, rõ nét và không che mặt.
      arms[1].rotation.x=m?-.38+Math.sin(t*3.8)*.08:-.38;
      arms[1].rotation.z=.18;
      elbows[1].rotation.x=m?-1.18+Math.sin(t*4.4)*.11:-1.18;
      elbows[1].rotation.y=-.26;
      elbows[1].rotation.z=-.12;
      // Tay trái (arms[0]) vẫy chào & chỉ giới thiệu sân khấu linh hoạt.
      const wave=m?.5+.5*Math.sin(t*3.0):0;
      arms[0].rotation.x=-.42-wave*.58;
      arms[0].rotation.z=-.24-wave*.88;
      elbows[0].rotation.x=-.45-wave*.78;
      elbows[0].rotation.z=m?Math.sin(t*5.8)*.20:0;
      // Hai chân bước sải trước-sau sinh động theo nhịp đi quanh sân khấu.
      legs.forEach((hip,i)=>{
        const step=m?Math.sin(t*5.4+i*Math.PI):0;
        hip.rotation.x=step*.36;
        knees[i].rotation.x=Math.max(0,-step*.48+.10);
      });
      eyes.forEach(e=>e.scale.y=m&&t%3.3>3.15?.12:1);
      mouth.scale.y=.024*(m?.7+Math.abs(Math.sin(t*8.4))*.95:.7);
      back.rotation.z=m?t*.12:0;
      stageLanterns.forEach(l=>{l.h.rotation.z=m?Math.sin(t*1.8+l.phase)*.06:0;});
      spotBeams.forEach(({sg,side})=>{sg.rotation.z=side*(.38+(m?Math.sin(t*.85+side)*.18:0));});
      for(let i=0;i<tossCount;i++) {
        const seed=tossSeeds[i],age=m?(t+seed.phase)%8.5:0,active=m&&age<2.15;
        const fade=active?Math.min(1,age*5,(2.15-age)*3):0;
        tossDummy.position.set(-.64+seed.side*.12-age*.38,2.15+age*.92-age*age*.35,
          .28+Math.sin(age*3+seed.spin)*.35);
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
  reflectWater(y,z,shader=waterShader) {
    const T=this.T,size=this.space.quality>1?384:256;
    try {
      this.reflect=new this.assets.Reflector(this.own(new T.PlaneGeometry(140,140,64,64)),{
        textureWidth:size,textureHeight:size,multisample:0,clipBias:.002,shader
      });
      this.reflect.rotation.x=-Math.PI/2;this.reflect.position.set(0,y,z);this.root.add(this.reflect);
      const reflect=this.reflect.onBeforeRender.bind(this.reflect);let frame=0;
      this.reflect.onBeforeRender=(...args)=>{if(frame++%[8,5,3][this.space.quality]===0)reflect(...args);};
    } catch {}
  }
  tribute() {
    const T=this.T;
    const sunX=this.space.camera.aspect<.8?-4.5:-11.5;
    this.mesh(new T.SphereGeometry(2.4,48,24),this.basic(0xffe1a6),sunX,3.8,-30);
    // Tia nắng bình minh volumetric mềm (không còn hình nón tam giác cứng).
    const godRayMat=this.own(new T.ShaderMaterial({
      uniforms:{uTime:{value:0},uColor:{value:new T.Color(0xffe09c)}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
      vertexShader:[
        'varying vec2 vUv; varying vec3 vN,vV;',
        'void main(){vUv=uv; vec4 p=modelViewMatrix*vec4(position,1.0);',
        'vN=normalMatrix*normal; vV=-p.xyz; gl_Position=projectionMatrix*p;}'
      ].join('\n'),
      fragmentShader:[
        'uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN,vV;',
        'void main(){float edge=pow(abs(dot(normalize(vN),normalize(vV))),2.6);',
        'float fade=smoothstep(0.0,.35,vUv.y)*(1.0-smoothstep(.58,1.0,vUv.y));',
        'float pulse=.82+.18*sin(uTime*.7+vUv.x*6.0);',
        'gl_FragColor=vec4(uColor*1.35,edge*fade*pulse*.052);',
        '#include <tonemapping_fragment>','#include <colorspace_fragment>','}'
      ].join('\n')
    }));
    for(let r=0;r<4;r++) {
      const ray=this.mesh(new T.CylinderGeometry(1.1,5.2+r*1.2,26,24,1,true),godRayMat,sunX+3.2+r*2.4,2.8,-27+r*1.5);
      ray.rotation.z=-.48-r*.08;ray.castShadow=false;ray.receiveShadow=false;
    }
    const cloudMist=driftingMist(this,Array.from({length:8},(_,i)=>[-16+i*4.8,6.2+(i%2)*1.6,-26-(i%3)*4,8.5,2.4]));
    const water=this.mesh(new T.PlaneGeometry(150,150),this.mat(0x2d4e5e,{metalness:.6,roughness:.28}),0,-1.65,-18);
    water.rotation.x=-Math.PI/2;
    this.reflectWater(-.985,-18);
    const gold=this.mat(0xe1b45a,{metalness:.76,roughness:.22}),pole=this.mat(0x86613b,{metalness:.45});
    const marble=this.mat(0xefe6d8,{roughness:.42,metalness:.08}),crimson=this.mat(0x8e1924,{roughness:.36,metalness:.14});
    const darkWood=this.mat(0x4a241c,{roughness:.48}),roofTile=this.mat(0x6d1b20,{roughness:.38,metalness:.18});
    const stone=this.mat(0x655c69,{roughness:.66,metalness:.12});

    // Đài Tưởng Niệm 3D trung tâm giữa hồ sen linh thiêng (bục đá hoa cương bậc cấp & cánh sen vàng chạm khắc).
    const monument=this.group();monument.position.set(0,-.98,-6.2);
    this.cone(monument,stone,0,.18,0,4.8,5.3,.36,12);
    this.cone(monument,marble,0,.52,0,4.05,4.45,.34,12);
    this.ring(monument,gold,0,.71,0,4.02,.05,true);
    for(let lp=0;lp<12;lp++) {
      const la=lp*TAU/12;
      this.ball(monument,gold,Math.sin(la)*4.18,.48,Math.cos(la)*4.18,.22,.16,.12).rotation.y=la;
    }
    // Bậc thềm và thảm đỏ nghi lễ hướng về phía trước.
    for(let step=0;step<4;step++) {
      this.box(monument,marble,0,.1+step*.16,3.9-step*.52,2.7-.14*step,.16,.58);
      this.box(monument,crimson,0,.19+step*.16,3.9-step*.52,1.5,.02,.56);
    }
    // Lan can đá hoa sen hai bên thềm.
    for(const s of [-1,1]) {
      for(let i=0;i<5;i++) {
        const a=s*(.38+i*.32),rx=Math.sin(a)*3.7,rz=Math.cos(a)*3.7;
        this.cone(monument,marble,rx,.98,rz,.08,.10,.56,8);
        this.ball(monument,gold,rx,1.30,rz,.11,.11,.11);
      }
      // Bốn cột sơn son thếp vàng nâng mái đình hai tầng.
      for(const zOff of [-1.15,1.15]) {
        this.cone(monument,crimson,s*1.58,2.25,zOff,.13,.16,3.1,20);
        this.cone(monument,gold,s*1.58,.78,zOff,.20,.22,.16,16);
        this.ring(monument,gold,s*1.58,3.62,zOff,.15,.03,true);
      }
    }
    // Mái đình cong hai tầng truyền thống và đài sen vàng trên đỉnh.
    this.cone(monument,roofTile,0,3.96,0,1.72,2.95,.68,4);
    monument.children[monument.children.length-1].rotation.y=Math.PI/4;
    this.cone(monument,gold,0,3.65,0,2.78,2.86,.08,4);
    monument.children[monument.children.length-1].rotation.y=Math.PI/4;
    this.cone(monument,roofTile,0,4.58,0,.45,1.95,.62,4);
    monument.children[monument.children.length-1].rotation.y=Math.PI/4;
    this.cone(monument,gold,0,5.08,0,.04,.22,.42,12);
    this.ball(monument,gold,0,5.32,0,.13,.16,.13);
    // Phông nhung đỏ và vầng hào quang sen vàng phía sau Chân dung Bác.
    this.box(monument,crimson,0,2.25,-.92,2.25,2.6,.14);
    this.ring(monument,gold,0,2.45,-.80,1.08,.045,false);
    this.ring(monument,this.basic(0xffe192),0,2.45,-.81,1.22,.02,false);
    // Khung Chân dung 3D trang trọng của Chủ tịch Hồ Chí Minh.
    const portraitUrl=window.partyPhoto||window.PARTY_ASSETS?.portrait||'./assets/ho-chi-minh.jpg';
    const portraitTex=this.texture(384,480,(c,w,h)=>{
      const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#5e161d');bg.addColorStop(1,'#380a10');
      c.fillStyle=bg;c.fillRect(0,0,w,h);
    });
    const loadPortrait=(src)=>{
      const img=new Image();img.crossOrigin='anonymous';
      img.onload=()=>{
        const c=portraitTex.image.getContext('2d'),w=portraitTex.image.width,h=portraitTex.image.height;
        c.clearRect(0,0,w,h);
        const sc=Math.max(w/img.width,h/img.height),dw=img.width*sc,dh=img.height*sc;
        c.drawImage(img,(w-dw)/2,(h-dh)*.35,dw,dh);
        const vg=c.createRadialGradient(w/2,h*.45,w*.26,w/2,h*.48,w*.76);
        vg.addColorStop(0,'rgba(255,235,190,0)');vg.addColorStop(1,'rgba(44,10,14,.55)');
        c.fillStyle=vg;c.fillRect(0,0,w,h);
        c.strokeStyle='#f2cb72';c.lineWidth=10;c.strokeRect(10,10,w-20,h-20);
        portraitTex.needsUpdate=true;
      };
      img.src=src;
    };
    loadPortrait(portraitUrl);
    this.box(monument,gold,0,2.45,-.44,1.66,2.04,.14);
    this.mesh(new T.PlaneGeometry(1.44,1.82),this.basic(0xffffff,{map:portraitTex}),0,2.45,-.35,monument);
    // Bia đá khắc chữ vàng trước bệ tượng.
    const plaqueTex=this.label('ĐỜI ĐỜI NHỚ ƠN CHỦ TỊCH HỒ CHÍ MINH','#75121c','#ffe69b',720,120);
    this.box(monument,gold,0,1.12,.58,2.5,.42,.12);
    this.mesh(new T.PlaneGeometry(2.38,.36),this.basic(0xffffff,{map:plaqueTex}),0,1.12,.65,monument);
    // Hai đài lửa bất diệt rực sáng hai bên thềm Đài Tưởng Niệm.
    const flameMat=this.own(new T.MeshBasicMaterial({color:0xffbe52,transparent:true,opacity:.88}));
    const flames=[];
    for(const s of [-1,1]) {
      this.cone(monument,stone,s*2.15,.95,1.85,.28,.38,.58,12);
      this.cone(monument,gold,s*2.15,1.32,1.85,.40,.22,.22,16);
      const fl=this.cone(monument,flameMat,s*2.15,1.68,1.85,.02,.20,.56,12);
      flames.push({fl,phase:s*.9});
      const flLight=new T.PointLight(0xffb556,3.2,8);flLight.position.set(s*2.15,1.75,1.85);monument.add(flLight);
    }
    const altarLight=new T.PointLight(0xffe1a4,4.5,14);altarLight.position.set(0,3.2,.8);monument.add(altarLight);

    // Hai chim hạc đồng chầu hai bên bậc thềm Đài Tưởng Niệm.
    const bronze=this.mat(0xb88b42,{metalness:.82,roughness:.24});
    for(const s of [-1,1]) {
      const crane=this.group();crane.position.set(s*2.85,-.26,-3.2);crane.rotation.y=-s*.42;
      this.cone(crane,bronze,0,.15,0,.16,.24,.28,12);
      this.cone(crane,bronze,-.06,.55,0,.025,.03,.65,8);
      this.cone(crane,bronze,.06,.55,0,.025,.03,.65,8);
      this.ball(crane,bronze,0,.95,0,.22,.16,.34);
      this.tube(crane,bronze,[[0,1.02,.22],[0,1.38,.36],[0,1.62,.24]],.042);
      this.ball(crane,bronze,0,1.64,.24,.09,.08,.11);
      this.cone(crane,gold,0,1.62,.42,.01,.035,.26,8).rotation.x=Math.PI/2;
    }
    // Chùa Một Cột bên trái & Nhà Sàn gỗ Bác Hồ nép mình bên rặng tre bên phải.
    this.attachModel(this.root,'one-pillar-pagoda',{x:-7.6,y:-.98,z:-13.5,scale:5.6,ry:.38});
    const stilt=this.group();stilt.position.set(7.4,-.98,-12.2);stilt.rotation.y=-.42;
    this.box(stilt,stone,0,.16,0,5.4,.32,3.6);
    for(const px of [-2.0,-.7,.7,2.0]) for(const pz of [-1.2,1.2]) this.cone(stilt,darkWood,px,1.2,pz,.10,.12,2.1,10);
    this.box(stilt,darkWood,0,2.22,0,5.0,.16,3.2);
    this.box(stilt,this.mat(0x8e5e3c,{roughness:.6}),0,2.95,0,4.2,1.35,2.5);
    this.mesh(new T.PlaneGeometry(1.1,.68),this.basic(0xffcf7a),0,3.05,1.27,stilt);
    this.box(stilt,darkWood,0,2.68,1.52,5.0,.08,.08);
    this.box(stilt,darkWood,-1.4,1.2,1.65,.7,.14,1.1);
    this.cone(stilt,roofTile,0,4.15,0,2.0,3.3,.95,4).rotation.y=Math.PI/4;
    this.attachModel(this.root,'potted-lucky-bamboo',{x:5.0,y:-.65,z:-9.8,scale:1.9});
    this.attachModel(this.root,'potted-lucky-bamboo',{x:9.4,y:-.65,z:-11.2,scale:2.1,ry:-.6});

    // Lư hương đồng đặt trang trọng bên thềm trái cùng ba nén hương tỏa khói thiêng (không che bia chữ vàng).
    this.box(this.root,stone,-2.45,-.72,-2.5,1.45,.52,1.45);
    this.box(this.root,gold,-2.45,-.43,-2.5,1.54,.06,1.54);
    this.attachModel(this.root,'han-dynasty-incense-burner',{x:-2.45,y:-.40,z:-2.5,scale:1.42});
    const stickMat=this.mat(0x8b1e24,{roughness:.6}),tipMat=this.basic(0xff9b42);
    for(let k=-1;k<=1;k++) {
      this.cone(this.root,stickMat,-2.45+k*.08,.75,-2.5,.01,.012,.48,8);
      this.ball(this.root,tipMat,-2.45+k*.08,.99,-2.5,.024,.024,.024);
    }
    const smokeTex=this.texture(64,64,(c,w,h)=>{
      const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
      g.addColorStop(0,'rgba(255,245,228,.5)');g.addColorStop(1,'rgba(255,245,228,0)');
      c.fillStyle=g;c.fillRect(0,0,w,h);
    });
    const smokeSprites=Array.from({length:14},(_,i)=>{
      const sm=this.own(new T.SpriteMaterial({map:smokeTex,transparent:true,opacity:.24,depthWrite:false}));
      const sp=new T.Sprite(sm);this.root.add(sp);
      return {sp,phase:i/14};
    });
    const heroLotuses=[];
    for(const [lx,lz,ls] of [[-4.8,1.2,1.25],[-2.3,2.2,1.1],[2.3,2.0,1.25],[4.9,-.8,1.15],[1.1,3.2,.95]]) {
      const hl=this.attachModel(this.root,'white-lotus-flower',{x:lx,y:-.92,z:lz,scale:ls});
      if(hl) heroLotuses.push({hl,lx,lz,phase:lx*.7});
    }
    // Cột cờ Tổ quốc bằng đồng + bệ đá + lá cờ vải lụa gợn sóng gió tự nhiên.
    this.cone(this.root,stone,5.5,-.72,-6.5,.55,.72,.52,8);
    this.cone(this.root,pole,5.5,2.25,-6.5,.06,.085,6.8,16);
    this.ring(this.root,gold,5.5,5.32,-6.5,.10,.02,true);
    this.ball(this.root,gold,5.5,5.72,-6.5,.18,.18,.18);
    const tex=this.texture(384,256,(c,w,h)=>{
      c.fillStyle='#d11726';c.fillRect(0,0,w,h);c.fillStyle='#ffe040';c.beginPath();
      for(let i=0;i<10;i++) {
        const a=-Math.PI/2+i*Math.PI/5,r=(i%2?.39:1)*h*.30;
        const x=w/2+Math.cos(a)*r,y=h/2+Math.sin(a)*r;i?c.lineTo(x,y):c.moveTo(x,y);
      }c.closePath();c.fill();
    });
    const flagGeo=this.own(new T.PlaneGeometry(3.6,2.35,48,28));flagGeo.translate(1.8,0,0);
    const flag=new T.Mesh(flagGeo,this.own(new T.MeshPhysicalMaterial({map:tex,side:T.DoubleSide,roughness:.52,clearcoat:.18})));
    flag.position.set(5.5,4.35,-6.5);this.root.add(flag);
    const original=Float32Array.from(flagGeo.attributes.position.array),pads=[],petals=[],centers=[],bloom=[],lotusSeeds=[];
    for(let i=0;i<26;i++) {
      const x=(this.rand()-.5)*24,z=5-this.rand()*28;
      if(Math.abs(x)<3.6&&z>-9&&z<1) continue;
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
    for(let layer=0;layer<3;layer++) {
      const geo=this.own(new T.PlaneGeometry(110,20,100,12)),p=geo.attributes.position;
      for(let i=0;i<p.count;i++) {
        const x=p.getX(i),v=(p.getY(i)+10)/20;
        const ridge=3.8+Math.sin(x*.19+layer)*1.5+Math.sin(x*.43+1)*.8+Math.sin(x*1.3)*.25;
        p.setXYZ(i,x,-1+Math.sin(v*Math.PI)*ridge*(1+layer*.38),-30-layer*10-v*18);
      }
      geo.computeVertexNormals();
      const ridge=new T.Mesh(geo,this.mat([0x665e70,0x7c7086,0x938297][layer],{side:T.DoubleSide}));
      this.root.add(ridge);
    }
    const valleyMist=driftingMist(this,Array.from({length:12},(_,i)=>[(i%2?1:-1)*(2.4+i*.75),.3+i*.14,-7-i*1.8,5.8,1.5]));
    const petalMatrix=new T.Matrix4(),padMatrix=new T.Matrix4(),centerMatrix=new T.Matrix4();
    let lastPhotoSrc=portraitUrl;
    this.anim=(t,dt,s,m)=>{
      const currentSrc=window.partyPhoto||portraitUrl;
      if(currentSrc!==lastPhotoSrc){lastPhotoSrc=currentSrc;loadPortrait(currentSrc);}
      if(this.reflect)this.reflect.material.uniforms.uTime.value=m?t:0;
      godRayMat.uniforms.uTime.value=m?t:0;
      cloudMist(t,m);
      valleyMist(t,m);
      flames.forEach(f=>{
        const sc=.88+(m?Math.sin(t*13+f.phase)*.16+Math.sin(t*21+f.phase)*.08:0);
        f.fl.scale.set(.92,sc,.92);
      });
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
        const x=original[i*3],y=original[i*3+1],a=Math.pow(x/3.6,.85);
        const w1=Math.sin(x*2.4-t*4.2+y*.5)*.29,w2=Math.sin(x*5.2-t*7.4-y*1.4)*.08;
        const dy=Math.sin(t*2.4+x*2.2)*.085-a*.08;
        pos.setXYZ(i,x,y+dy*a*(m?1:0),(w1+w2)*a*(m?1:0));
      }
      pos.needsUpdate=true;flagGeo.computeVertexNormals();
      smokeSprites.forEach((s,i)=>{
        const p=((m?t*.28:0)+s.phase)%1;
        s.sp.position.set(-2.45+Math.sin(p*6+i)*.20,1.04+p*2.7,-2.5+Math.cos(p*5+i)*.15);
        s.sp.scale.setScalar(.24+p*.78);
        s.sp.material.opacity=Math.sin(p*Math.PI)*.24;
      });
      heroLotuses.forEach((h)=>{
        h.hl.position.y=-.92+(m?Math.sin(t*1.1+h.phase)*.04:0);
        h.hl.rotation.y=m?Math.sin(t*.3+h.phase)*.15:0;
      });
      this.camera(m?Math.sin(t*.25)*.8:0,2.8,m?12.2-smooth(t/20)*1.4:12.2,0,1.7,-5.8,47);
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
    const darkWood=this.mat(0x451b1a,{roughness:.52}),stone=this.mat(0x3a2f42,{roughness:.64});
    const {h:initH,w:initW}=this.screenSize();
    // Sân đình Đêm Hội Tết 2027 đầy đủ kiến trúc Cổng Đình, cây Mai/Đào, trống hội & dây đèn lồng.
    const floor=this.mesh(new T.PlaneGeometry(46,24),this.mat(0x281e30,{roughness:.42,metalness:.26}),0,-initH*.49,-5);
    floor.rotation.x=-Math.PI/2;
    this.box(this.root,stone,0,-initH*.46,-10.5,24,.45,4.2);
    for(const side of [-1,1]) {
      this.cone(this.root,red,side*5.4,-initH*.12,-10.5,.30,.36,initH*.72,18);
      this.cone(this.root,gold,side*5.4,-initH*.43,-10.5,.45,.50,.28,16);
      this.attachModel(this.root,'taiko-drum',{x:side*7.3,y:-initH*.43,z:-9.2,scale:1.25,ry:-side*.5});
      this.attachModel(this.root,'potted-lucky-bamboo',{x:side*8.6,y:-initH*.45,z:-7.8,scale:1.55});
    }
    this.box(this.root,darkWood,0,initH*.26,-10.5,12.6,.56,.58);
    this.cone(this.root,this.mat(0x6e1822,{roughness:.38}),0,initH*.34,-10.5,4.4,7.4,.95,4).rotation.y=Math.PI/4;
    const gateSign=this.label('HỨNG LỘC ĐẦU XUÂN · ĐINH MÙI 2027','#8d121d','#ffe49e',760,110);
    this.box(this.root,gold,0,initH*.25,-10.12,6.4,.74,.14);
    this.mesh(new T.PlaneGeometry(6.15,.60),this.basic(0xffffff,{map:gateSign}),0,initH*.25,-10.03);
    // Dây đèn vàng lấp lánh trên cổng sân đình.
    const fairy=[],courtyardLanterns=[];
    for(let i=-9;i<=9;i++) {
      const fx=i*.72,fy=initH*.20-Math.cos(i*.22)*.38;
      this.stamp(fairy,fx,fy,-9.7,.065,.065,.065,0,0,0,i%2?0xffe07d:0xff9c6b);
      if(i%3===0&&i!==0) {
        const cl=this.attachModel(this.root,'red-paper-lantern',{x:fx,y:fy-.65,z:-9.4,scale:.58,emissive:0xff5a18,emissiveIntensity:1.1});
        if(cl) courtyardLanterns.push({cl,phase:i*.6});
      }
    }
    this.batch(this.root,new T.SphereGeometry(1,8,6),this.basic(0xffffff),fairy);
    const lanternBack=this.attachModel(this.root,'red-paper-lantern',{x:-4.2,y:initH*.18,z:-9.2,scale:.72,emissive:0xff5518,emissiveIntensity:1.2});
    const lanternBackR=this.attachModel(this.root,'red-paper-lantern',{x:4.2,y:initH*.18,z:-9.2,scale:.72,emissive:0xff5518,emissiveIntensity:1.2});
    if(lanternBack) courtyardLanterns.push({cl:lanternBack,phase:.4});
    if(lanternBackR) courtyardLanterns.push({cl:lanternBackR,phase:1.8});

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
    // Hoa Mai Vàng 3D năm cánh phát sáng (vật phẩm thưởng ×2 điểm).
    const makeBlossom=(target)=>{
      const petMat=this.mat(0xffda4c,{emissive:0xf59d14,emissiveIntensity:.62,roughness:.24});
      for(let p=0;p<5;p++) {
        const a=p*TAU/5;
        this.ball(target,petMat,Math.sin(a)*.26,Math.cos(a)*.26,0,.22,.27,.07).rotation.z=-a;
      }
      this.ball(target,this.basic(0xfff1a6),0,0,.05,.14,.14,.09);
      this.ring(target,this.basic(0xffe16e),0,0,0,.58,.024,false);
    };
    const blossomTpl=new T.Group();makeBlossom(blossomTpl);
    const bad=new T.Group();
    this.attachModel(bad,'vintage-alarm-clock',{
      scale:1.16,centerY:true,emissive:0x420b12,emissiveIntensity:.32,
      fallback:(ph)=>{
        const caseMat=this.mat(0x39283d,{metalness:.52,roughness:.3});
        const cm=this.mesh(new T.CylinderGeometry(.43,.43,.14,32),caseMat,0,0,0,ph);cm.rotation.x=Math.PI/2;
      }
    });
    this.ring(bad,this.basic(0xff524a),0,0,0,.62,.022,false);
    this.templates={envelope:env,coin:coinTpl,blossom:blossomTpl,clock:bad};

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
    const pileCoins=[],pileEnvs=[];
    for(let i=0;i<6;i++) {
      const c=this.attachModel(basket,'gold-coin',{
        x:(i-2.5)*.22,y:-.06+(i%2)*.06,z:(i%3-1)*.14,rx:Math.PI/2+.25,scale:.28
      });
      if(c){c.visible=false;pileCoins.push(c);}
    }
    for(let i=0;i<4;i++) {
      const e=this.attachModel(basket,'red-envelope',{
        x:(i-1.5)*.26,y:-.03+(i%2)*.07,z:.12-(i%2)*.14,rz:(i-1.5)*.28,scale:.26
      });
      if(e){e.visible=false;pileEnvs.push(e);}
    }
    const feverHalo=this.ring(basket,this.basic(0xffdf6c,{transparent:true,opacity:0}),0,.12,0,1.25,.05,true);
    const catchWaveMat=this.basic(0xffe184,{transparent:true,opacity:0});
    const catchWave=this.ring(this.root,catchWaveMat,0,0,.3,1,.045,true);
    basket.rotation.x=.24;this.basket=basket;
    this.anim=(t,dt,s,m)=>{
      this.frontCamera();const {h,w}=this.screenSize();
      courtyardLanterns.forEach(l=>{l.cl.rotation.z=m?Math.sin(t*1.6+l.phase)*.07:0;});
      const p=this.screen(s.basket,.86),burstAge=s.burst?t-s.burst.at:Infinity;
      const kick=m&&burstAge>=0&&burstAge<.42?1-burstAge/.42:0,miss=s.burst?.kind==='miss';
      const velTilt=m?Math.max(-.28,Math.min(.28,-(s.basketVel||0)*.22)):0;
      basket.position.copy(p);basket.position.y+=(miss?-1:1)*h*.018*kick;
      basket.rotation.z=velTilt+(m?Math.sin(t*2.8)*.025:0)+(miss?-1:1)*.14*kick;
      basket.rotation.y=m?Math.sin(t*2.1)*.04:0;
      basket.scale.set(2*s.basketHalf*w/2.05,h*.075*(1+(miss?-1:1)*kick*.12),h*.075);
      feverHalo.material.opacity=(t<(s.feverUntil||0))?.68+.25*Math.sin(t*10):0;
      feverHalo.rotation.z=m?t*2.2:0;
      if(m&&burstAge>=0&&burstAge<.48&&!miss){
        const k=burstAge/.48;
        catchWave.position.set(p.x,p.y+.2,.5);
        catchWave.scale.setScalar(.8+k*2.4);
        catchWaveMat.opacity=(1-k)*.85;
      } else catchWaveMat.opacity=0;
      const shownCoins=Math.min(pileCoins.length,Math.floor((s.catchScore||0)/25));
      pileCoins.forEach((c,idx)=>{c.visible=idx<shownCoins;});
      const shownEnvs=Math.min(pileEnvs.length,Math.floor((s.catchScore||0)/15));
      pileEnvs.forEach((e,idx)=>{e.visible=idx<shownEnvs;});
      const live=new Set(s.items.map(v=>v.id));
      for(const [id,obj] of this.dynamic) if(!live.has(id)){this.root.remove(obj);this.dynamic.delete(id);}
      for(const v of s.items) {
        let obj=this.dynamic.get(v.id);
        if(!obj) {
          const kind=v.kind||(v.hazard?'clock':'envelope');
          obj=this.group();
          if(kind==='blossom') {
            makeBlossom(obj);
          } else {
            const baseName=kind==='coin'?'gold-coin':kind==='clock'?'vintage-alarm-clock':'red-envelope';
            this.attachModel(obj,baseName,{
              scale:kind==='clock'?1.15:kind==='coin'?1.05:1.18,centerY:true,
              emissive:kind==='clock'?0x480810:kind==='coin'?0x643d05:0x55080c,
              emissiveIntensity:.35,
              fallback:(ph)=>{this.templates[kind]&&ph.add(this.templates[kind].clone());}
            });
            if(kind==='clock')this.ring(obj,this.basic(0xff5a4e),0,0,0,.64,.022,false);
            if(kind==='envelope')this.ring(obj,this.basic(0xffcf6a,{transparent:true,opacity:.35}),0,0,-.1,.58,.014,false);
          }
          this.root.add(obj);this.dynamic.set(v.id,obj);
        }
        const sway=m?Math.sin(t*2.4+(v.sway||0))*.012:0;
        obj.position.copy(this.screen(v.x+sway,v.y));
        obj.scale.setScalar(Math.min(h*.082,w*.114));
        if(v.hazard) {
          obj.rotation.z=m?Math.sin(t*18+v.id)*.18:0;
          obj.rotation.y=m?Math.sin(t*2.4+v.id)*.32:0;
        } else {
          obj.rotation.z=m?Math.sin(t*2.2+v.id)*.18:0;
          obj.rotation.y=m?t*(v.kind==='coin'?2.8:v.kind==='blossom'?2.2:1.1)+v.id:0;
        }
      }
    };
  }
  pigGame() {
    const T=this.T,gold=this.gameStage(),pink=this.own(new T.MeshPhysicalMaterial({color:0xe77f91,
      roughness:.29,clearcoat:.52,clearcoatRoughness:.2}));
    const goldPigMat=this.own(new T.MeshPhysicalMaterial({color:0xf3c053,metalness:.85,roughness:.18,clearcoat:.85,emissive:0x4a2904,emissiveIntensity:.25}));
    const wellDark=this.mat(0x110a18,{roughness:.92,side:T.DoubleSide}),boardWood=this.mat(0x521d24,{roughness:.44,metalness:.14});
    const {h,w}=this.screenSize();
    const rInit=this.state.pigRadius;
    const holeR=Math.min(w*rInit.x*.88,h*rInit.y*.82);
    // Mặt bảng gỗ có 9 lỗ tròn khoét xuyên 3D (Shape + holes) để heo trồi lên từ BÊN TRONG vòng tròn.
    const bx0=-w*.35,bx1=w*.35,by0=-h*.36,by1=h*.26;
    const boardShape=new T.Shape();
    boardShape.moveTo(bx0,by0);boardShape.lineTo(bx1,by0);boardShape.lineTo(bx1,by1);boardShape.lineTo(bx0,by1);boardShape.closePath();
    const holeCenters=[];
    for(let i=0;i<9;i++) {
      const q=this.state.pigPos(i),hp=this.screen(q.x,q.y,0);
      holeCenters.push(hp);
      const holePath=new T.Path();
      holePath.absarc(hp.x,hp.y,holeR,0,TAU,true);
      boardShape.holes.push(holePath);
    }
    const boardGeo=this.own(new T.ExtrudeGeometry(boardShape,{depth:.46,bevelEnabled:true,bevelThickness:.05,bevelSize:.05,bevelSegments:2}));
    this.mesh(boardGeo,boardWood,0,0,-.58);
    this.box(this.root,gold,0,by1+.05,-.32,w*.72,.18,.62);
    this.box(this.root,gold,0,by0-.05,-.32,w*.72,.18,.62);
    this.box(this.root,gold,bx0-.05,(by0+by1)/2,-.32,.18,by1-by0+.28,.62);
    this.box(this.root,gold,bx1+.05,(by0+by1)/2,-.32,.18,by1-by0+.28,.62);
    const rims=[];
    for(let i=0;i<9;i++) {
      const hp=holeCenters[i],g=this.group();g.position.set(hp.x,hp.y,0);
      // Ống hố tròn tối sâu phía sau bảng để che phần thân sau của heo nằm lọt hoàn toàn trong hố.
      const tube=this.mesh(new T.CylinderGeometry(holeR*.99,holeR*.92,2.1,32,1,false),wellDark,0,0,-1.55,g);
      tube.rotation.x=Math.PI/2;
      this.mesh(new T.CircleGeometry(holeR*.92,32),wellDark,0,0,-2.58,g);
      const rimMat=this.own(new T.MeshStandardMaterial({color:0xeab65e,metalness:.75,roughness:.2,emissive:0x603204,emissiveIntensity:.25}));
      const rim=this.mesh(new T.TorusGeometry(holeR,.085,10,48),rimMat,0,0,-.05,g);
      rims.push({rim,rimMat});
    }
    const pigs=Array.from({length:9},(_,i)=>{
      const root=this.group();
      const pinkBody=this.attachModel(root,'pink-ceramic-piggy-bank',{
        scale:1.42,centerY:true,roughness:.24,clearcoat:.72,
        fallback:(ph)=>{this.ball(ph,pink,0,0,0,.52,.42,.42);}
      });
      const goldBody=this.attachModel(root,'pink-ceramic-piggy-bank',{
        scale:1.46,centerY:true,tint:0xffd25e,metalness:.88,roughness:.16,clearcoat:.92,
        emissive:0x6e3d06,emissiveIntensity:.45,
        fallback:(ph)=>{this.ball(ph,goldPigMat,0,0,0,.52,.42,.42);}
      });
      const hp=holeCenters[i];
      const aura=this.ring(this.root,this.basic(0xffe168,{transparent:true,opacity:0}),hp.x,hp.y,-.015,holeR*1.08,.045,false);
      goldBody.visible=false;
      root.userData.pinkBody=pinkBody;root.userData.goldBody=goldBody;root.userData.aura=aura;
      return root;
    });
    this.pigActors=pigs;
    // Vồ gỗ & hiệu ứng sóng sao nổ vàng + mảnh gốm khi đập trúng heo.
    const malletPivot=this.group();
    this.attachModel(malletPivot,'vintage-wooden-mallet',{
      x:0,y:1.15,z:0,rz:Math.PI/2,scale:2.55,
      fallback:(ph)=>{this.box(ph,boardWood,0,0,0,.4,.9,.4);}
    });
    malletPivot.visible=false;
    const hitStarMat=this.basic(0xffe46b,{transparent:true,opacity:0});
    const hitStar=this.ring(this.root,hitStarMat,0,0,.85,1.2,.07,false);
    const hitSmokeMat=this.basic(0xfff1d6,{transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false});
    const hitSmoke=this.ring(this.root,hitSmokeMat,0,0,.62,.95,.28,false);
    const shardMat=this.mat(0xff9eb2,{emissive:0x6e2030,emissiveIntensity:.35,roughness:.3});
    const shards=Array.from({length:12},()=>{
      const s=this.mesh(new T.TetrahedronGeometry(.14),shardMat,0,0,0);s.visible=false;return s;
    });
    const coinPop=Array.from({length:14},()=>{
      const c=this.attachModel(this.root,'gold-coin',{scale:.48,centerY:true,metalness:.92,roughness:.16});
      if(c)c.visible=false;
      return c;
    });
    this.anim=(t,dt,s,m)=>{
      this.frontCamera();const {h,w}=this.screenSize(),r=s.pigRadius;
      const cellR=Math.min(w*r.x*.88,h*r.y*.82);
      for(let i=0;i<9;i++) {
        const q=s.pigPos(i),p=s.pigs[i],obj=pigs[i];
        const up=!!p?.up;
        obj.visible=up;
        if(!up){
          obj.userData.aura.material.opacity=0;
          rims[i].rimMat.emissiveIntensity=.18;
          continue;
        }
        const emerge=Math.min(1,(s.t-p.born)*6.8,(p.until-s.t)*6.8);
        const pop=Math.max(0,emerge*emerge*(3-2*emerge));
        const pulse=m?Math.sin(t*7.2+i*2.2)*.10:0;
        const hp=this.screen(q.x,q.y,0);
        if(obj.userData.gold!==p.gold) {
          obj.userData.pinkBody.visible=!p.gold;
          obj.userData.goldBody.visible=!!p.gold;
          obj.userData.gold=p.gold;
        }
        // Vòng hào quang sáng ngay miệng lỗ tròn (không cắt qua bụng heo).
        obj.userData.aura.material.opacity=p.gold?(.55+.35*Math.sin(t*10))*pop:(.22*pop);
        obj.userData.aura.rotation.z=m?t*2.8:0;
        rims[i].rimMat.emissiveIntensity=.25+pop*(p.gold?1.65:.75);
        // Heo nằm gọn TRONG vòng tròn và trồi thẳng ra theo trục Z từ sâu bên trong hố!
        obj.position.set(hp.x,hp.y+(m?Math.sin(t*8.5+i)*.04:0),-1.78+pop*1.86);
        const sc=cellR*(.72+.14*pop);
        obj.scale.set(sc*(1-pulse*.22),sc*(1+pulse*.26),sc);
        obj.rotation.x=m?Math.sin(t*4.6+i)*.12:0;
        obj.rotation.y=m?Math.sin(t*4.2+i)*.38:0;
        obj.rotation.z=m?Math.sin(t*5.1+i*1.7)*.10:0;
      }
      const hitAge=s.t-(s.lastHitAt??-10);
      if(m&&s.lastHitPigIndex>=0&&hitAge>=0&&hitAge<.48) {
        const hp=s.pigPos(s.lastHitPigIndex),pos3=this.screen(hp.x,hp.y,.6);
        malletPivot.visible=true;
        malletPivot.position.set(pos3.x+cellR*.25,pos3.y+cellR*.15,.95);
        malletPivot.scale.setScalar(cellR*.82);
        const swing=Math.sin(Math.min(1,hitAge/.24)*Math.PI);
        malletPivot.rotation.set(.52-swing*1.45,-.28,.45);
        const cp=hitAge/.48;
        hitStar.position.set(pos3.x,pos3.y,.8);
        hitStar.scale.setScalar(cellR*(.65+cp*1.45));
        hitStarMat.opacity=(1-cp)*.95;
        hitSmoke.position.set(pos3.x,pos3.y,.68);
        hitSmoke.scale.setScalar(cellR*(.55+cp*1.85));
        hitSmokeMat.opacity=(1-cp)*.55;
        shards.forEach((sh,si)=>{
          sh.visible=true;const ang=si*TAU/shards.length+.25;
          sh.position.set(pos3.x+Math.cos(ang)*cp*2.6,pos3.y+Math.sin(ang)*cp*2.0-cp*cp*1.4,pos3.z+cp*1.1);
          sh.rotation.set(t*11+si,t*8,si);sh.scale.setScalar(1-cp*.55);
        });
        coinPop.forEach((c,ci)=>{
          if(!c)return;c.visible=true;
          const ang=ci*TAU/coinPop.length;
          c.position.set(pos3.x+Math.cos(ang)*cp*2.4,pos3.y+Math.sin(ang)*cp*1.6+Math.sin(cp*Math.PI)*1.4,pos3.z+cp*1.2);
          c.rotation.y=t*9+ci;c.rotation.x=t*5;
        });
      } else {
        malletPivot.visible=false;hitStarMat.opacity=0;hitSmokeMat.opacity=0;
        shards.forEach(sh=>{sh.visible=false;});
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
    // Hai giàn pháo hoa 3D bắn liên tục lên bầu trời sau bục trao giải (có vòng xung kích & khói).
    const fwShader=this.own(new T.ShaderMaterial({
      uniforms:{uAge:{value:0},uLife:{value:2.8},uColor:{value:new T.Color(0xffcf60)},uCore:{value:new T.Color(0xfff0c0)},uPixel:{value:1}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:[
        'attribute float aSeed,aLag,aInner;uniform float uAge,uLife,uPixel;varying float vAlpha,vInner,vSeed;',
        'void main(){float t=max(0.0,uAge-aLag);float life=uLife*(.76+.28*aSeed);float p=clamp(t/life,0.0,1.0);',
        'float travel=(1.0-exp(-.58*t))/.58;vec3 q=position*travel;q.y-=2.9*t*t;',
        'vec4 mv=modelViewMatrix*vec4(q,1.0);gl_Position=projectionMatrix*mv;',
        'gl_PointSize=clamp((3.8+4.2*aSeed)*uPixel*18.0/max(3.0,-mv.z)*(1.0-p*.32),1.8,20.0);',
        'float twinkle=.72+.28*sin(t*30.0+aSeed*99.0);',
        'vAlpha=step(aLag,uAge)*(1.0-smoothstep(.45,1.0,p))*twinkle*(1.0-aLag*1.4)*.88;vInner=aInner;vSeed=aSeed;}'
      ].join('\n'),
      fragmentShader:[
        'uniform vec3 uColor,uCore;varying float vAlpha,vInner,vSeed;void main(){float r=length(gl_PointCoord-.5);',
        'float a=exp(-r*r*24.0)*(1.0-smoothstep(.34,.5,r))*vAlpha;vec3 col=mix(uColor,uCore,vInner*.8+.2*vSeed);',
        'gl_FragColor=vec4(col*1.45,a);',
        '#include <tonemapping_fragment>','#include <colorspace_fragment>','}'
      ].join('\n')
    }));
    const awardRayShader=this.own(new T.ShaderMaterial({
      uniforms:{uAge:{value:0},uLife:{value:1.0},uColor:{value:new T.Color(0xffcf60)},uCore:{value:new T.Color(0xfff0c0)}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:[
        'attribute vec3 aDir; attribute float aEnd; uniform float uAge,uLife; varying float vA,vEnd;',
        'void main(){float p=clamp(uAge/uLife,0.0,1.0);',
        'float dist=(1.0-exp(-2.6*uAge))/2.6;',
        'float tail=max(0.0,dist-mix(.22,.58,p));',
        'vec3 q=aDir*mix(tail,dist,aEnd); q.y-=1.8*uAge*uAge;',
        'gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.0);',
        'vA=(1.0-smoothstep(.25,1.0,p))*.92; vEnd=aEnd;}'
      ].join('\n'),
      fragmentShader:[
        'uniform vec3 uColor,uCore; varying float vA,vEnd;',
        'void main(){gl_FragColor=vec4(mix(uColor,uCore,vEnd*.65)*1.75,vA*(.3+.7*vEnd));',
        '#include <tonemapping_fragment>','#include <colorspace_fragment>','}'
      ].join('\n')
    }));
    const awardSmokeTex=this.texture(64,64,(c,w,h)=>{
      const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
      g.addColorStop(0,'rgba(255,240,224,.38)');g.addColorStop(1,'rgba(255,240,224,0)');
      c.fillStyle=g;c.fillRect(0,0,w,h);
    });
    const awardPalette=[0xffb946,0xff4578,0x4fd2ff,0xffe47c,0xd57dff,0x52f7ba];
    const shockGeo=this.own(new T.RingGeometry(.76,.84,48));
    const launchers=[-1,1].map((side,li)=>{
      this.cone(this.root,stone,side*4.8,-.48,-4.5,.28,.38,.75,14);
      this.ring(this.root,gold,side*4.8,-.10,-4.5,.28,.04,true);
      const count=this.space.quality===0?260:460,lags=6,n=count*lags;
      const vel=new Float32Array(n*3),seed=new Float32Array(n),lag=new Float32Array(n),inner=new Float32Array(n);
      for(let i=0;i<count;i++) {
        const a=i*2.39996323,y=1-2*(i+.5)/count,r=Math.sqrt(1-y*y),inShell=i>count*.70?1:0;
        const sp=(inShell?3.8:8.2)*(.8+this.rand()*.35),s=this.rand();
        for(let j=0;j<lags;j++) {
          const k=i*lags+j;vel.set([Math.cos(a)*r*sp,y*sp,Math.sin(a)*r*sp],k*3);
          seed[k]=s;lag[k]=j*.035;inner[k]=inShell;
        }
      }
      const bGeo=this.own(new T.BufferGeometry());
      bGeo.setAttribute('position',new T.BufferAttribute(vel,3));
      bGeo.setAttribute('aSeed',new T.BufferAttribute(seed,1));
      bGeo.setAttribute('aLag',new T.BufferAttribute(lag,1));
      bGeo.setAttribute('aInner',new T.BufferAttribute(inner,1));
      const bMat=this.own(fwShader.clone());
      const pts=new T.Points(bGeo,bMat);pts.frustumCulled=false;this.root.add(pts);
      const rayN=this.space.quality===0?72:130,rDir=new Float32Array(rayN*6),rEnd=new Float32Array(rayN*2);
      for(let i=0;i<rayN;i++){
        const a=i*2.399963,y=1-2*(i+.5)/rayN,r=Math.sqrt(1-y*y),sp=9.5+this.rand()*5.5;
        for(let e=0;e<2;e++){rDir.set([Math.cos(a)*r*sp,y*sp,Math.sin(a)*r*sp],(i*2+e)*3);rEnd[i*2+e]=e;}
      }
      const rGeo=this.own(new T.BufferGeometry());
      rGeo.setAttribute('position',new T.BufferAttribute(new Float32Array(rayN*6),3));
      rGeo.setAttribute('aDir',new T.BufferAttribute(rDir,3));
      rGeo.setAttribute('aEnd',new T.BufferAttribute(rEnd,1));
      const rMat=this.own(awardRayShader.clone());
      const rays=new T.LineSegments(rGeo,rMat);rays.frustumCulled=false;this.root.add(rays);
      const sMat=this.own(new T.SpriteMaterial({map:awardSmokeTex,transparent:true,opacity:0,depthWrite:false}));
      const smokePuff=new T.Sprite(sMat);this.root.add(smokePuff);
      const shockMat=this.own(new T.MeshBasicMaterial({color:0xfff1c4,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
      const shockRing=new T.Mesh(shockGeo,shockMat);this.root.add(shockRing);
      const rBall=this.ball(this.root,this.basic(0xffe188),side*4.8,0,-4.5,.13,.19,.13);
      const bl=new T.PointLight(0xffb446,0,34);this.root.add(bl);
      return {side,li,pts,bMat,rays,rMat,smokePuff,sMat,shockRing,shockMat,rBall,bl,cycle:2.8};
    });
    this.anim=(t,dt,s,m)=>{
      fountains(m?t:0);
      mist(t,m);
      launchers.forEach(l=>{
        const lt=m?(t+l.li*1.4)%l.cycle:-1,riseDur=.58;
        if(lt<0){l.pts.visible=false;l.rays.visible=false;l.smokePuff.visible=false;l.shockRing.visible=false;l.rBall.visible=false;l.bl.intensity=0;return;}
        const slot=Math.floor((t+l.li*1.4)/l.cycle);
        const targetX=l.side*(4.6+Math.sin(slot*2.3)*.75),targetY=5.4+Math.cos(slot*1.7)*.75,targetZ=-4.5;
        const cMain=awardPalette[(slot+l.li)%awardPalette.length];
        const cCore=awardPalette[(slot+l.li+2)%awardPalette.length];
        if(lt<riseDur) {
          const rp=lt/riseDur;
          l.pts.visible=false;l.rays.visible=false;l.smokePuff.visible=false;l.shockRing.visible=false;l.rBall.visible=true;l.bl.intensity=0;
          l.rBall.position.set(l.side*4.8+(targetX-l.side*4.8)*rp,-.10+(targetY+.10)*rp,-4.5);
        } else {
          const age=lt-riseDur;
          l.rBall.visible=false;l.pts.visible=true;
          l.pts.position.set(targetX,targetY,targetZ);
          l.bMat.uniforms.uAge.value=age;
          l.bMat.uniforms.uPixel.value=this.space.renderer.getPixelRatio();
          l.bMat.uniforms.uColor.value.setHex(cMain);
          l.bMat.uniforms.uCore.value.setHex(cCore);
          l.rays.visible=age<1.0;
          if(age<1.0){
            l.rays.position.set(targetX,targetY,targetZ);
            l.rMat.uniforms.uAge.value=age;
            l.rMat.uniforms.uColor.value.setHex(cMain);
            l.rMat.uniforms.uCore.value.setHex(cCore);
          }
          l.smokePuff.visible=age<1.8;
          if(age<1.8){
            l.smokePuff.position.set(targetX,targetY+age*.4,targetZ-.4);
            l.smokePuff.scale.setScalar(2.4+age*3.2);
            l.sMat.opacity=.28*(1-age/1.8);
          }
          l.shockRing.visible=age<.42;
          if(age<.42){
            l.shockRing.position.set(targetX,targetY,targetZ);
            l.shockRing.scale.setScalar(.8+age*9.2);
            l.shockMat.opacity=.32*(1-age/.42);
          }
          l.bl.position.set(targetX,targetY,targetZ);
          l.bl.color.setHex(cMain);
          l.bl.intensity=age<.55?120*(1-age/.55):0;
        }
      });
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
      this.mat(0x1f2238,{metalness:.62,roughness:.28}),0,-1.65,-16);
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
    const paper=this.mat(0xffffff,{emissive:0xff711b,emissiveIntensity:.85,roughness:.44});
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
    // Tàn lửa vàng & đom đóm 3D bay lơ lửng từ dưới lên trên cùng hoa đăng.
    const emberCount=this.space.quality===0?48:90;
    const emberPos=new Float32Array(emberCount*3),emberSeed=new Float32Array(emberCount);
    for(let i=0;i<emberCount;i++) {
      emberPos.set([(this.rand()-.5)*22,this.rand()*11-2,6-this.rand()*24],i*3);
      emberSeed[i]=this.rand();
    }
    const emberGeo=this.own(new T.BufferGeometry());
    emberGeo.setAttribute('position',new T.BufferAttribute(emberPos,3));
    emberGeo.setAttribute('aSeed',new T.BufferAttribute(emberSeed,1));
    const emberMat=this.own(new T.ShaderMaterial({
      uniforms:{uTime:{value:0},uPixel:{value:this.space.renderer.getPixelRatio()}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:[
        'attribute float aSeed;uniform float uTime,uPixel;varying float vA;',
        'void main(){vec3 p=position;p.y=-2.5+mod(p.y+2.5+uTime*(.55+aSeed*.65),11.5);',
        'p.x+=sin(uTime*1.3+aSeed*19.0)*.45;vec4 mv=modelViewMatrix*vec4(p,1.0);',
        'gl_Position=projectionMatrix*mv;gl_PointSize=clamp((2.2+aSeed*2.8)*uPixel*14.0/max(2.0,-mv.z),2.0,14.0);',
        'vA=.45+.55*sin(uTime*4.2+aSeed*40.0);}'
      ].join('\n'),
      fragmentShader:[
        'varying float vA;void main(){float r=length(gl_PointCoord-.5);',
        'float a=exp(-r*r*20.0)*(1.0-smoothstep(.35,.5,r))*vA;',
        'gl_FragColor=vec4(vec3(1.0,.78,.32)*1.6,a);',
        '#include <tonemapping_fragment>','#include <colorspace_fragment>','}'
      ].join('\n')
    }));
    const embers=new T.Points(emberGeo,emberMat);embers.frustumCulled=false;this.root.add(embers);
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
    // 14 đèn lồng 3D thật cỡ lớn ở tiền cảnh bay liên tục từ dưới lên trên và có thể chạm vào.
    const blessings=['Vạn sự như ý ✦','An khang thịnh vượng','Tấn tài tấn lộc','Sức khỏe dồi dào','Gia đình hạnh phúc','Bình an cả năm 2027'];
    const bannerMat=this.own(new T.MeshBasicMaterial({map:this.label('PHÚC LỘC','#8f1520','#ffe49c',96,240),side:T.DoubleSide}));
    const interactiveLanterns=Array.from({length:14},(_,i)=>{
      const g=this.group();
      const copy=templates[i%4].clone(true);g.add(copy);
      copy.scale.setScalar(1.38);
      const mats=[];
      const col=hues[i%hues.length];
      copy.traverse(child=>{if(child.isMesh&&child.name==='shell'){
        child.material=paper.clone();child.material.color.set(col);
        child.material.emissive.set(col);
        child.material.emissiveIntensity=.75;this.own(child.material);mats.push(child.material);
      }});
      this.attachModel(g,'red-paper-lantern',{x:0,y:-.04,z:0,scale:.72,emissive:0xff581c,emissiveIntensity:1.35});
      const tail=this.mesh(new T.PlaneGeometry(.14,.42),bannerMat,0,-.48,0,g);
      const touchRing=this.ring(g,this.basic(0xffe48a,{transparent:true,opacity:0}),0,.32,0,.78,.03,true);
      g.userData={x:(i-6.5)*1.45+(i%2?.4:-.4),y0:((i*1.9)%12),z:4.8-(i%4)*2.2,speed:.75+(i%4)*.18,
        phase:i*1.3,boost:0,blessing:blessings[i%blessings.length],touchRing,tail,mats};
      return g;
    });
    const raycaster=new T.Raycaster();
    this.touchLantern=(nx,ny)=>{
      raycaster.setFromCamera({x:nx*2-1,y:-(ny*2-1)},this.space.camera);
      const hits=raycaster.intersectObjects(interactiveLanterns,true);
      if(!hits.length)return false;
      let target=hits[0].object;
      while(target&&!interactiveLanterns.includes(target))target=target.parent;
      if(!target)return false;
      target.userData.boost=1.0;
      this.state.effect?.('wish');
      this.state.feedback?.('✦ '+target.userData.blessing);
      window.dispatchEvent(new CustomEvent('lantern-touch',{detail:target.userData.blessing}));
      return true;
    };
    const d=new T.Object3D(),matrix=new T.Matrix4();
    this.anim=(t,dt,s,m)=>{
      if(this.reflect)this.reflect.material.uniforms.uTime.value=m?t:0;
      emberMat.uniforms.uTime.value=m?t:0;
      seeds.forEach((v,i)=>{
        const y=-3.2+((v.y+t*(m?v.speed:0)*1.35)%12.2);
        d.position.set(v.x+Math.sin(t*.24+v.phase)*.34,y,v.z);
        glowGeo.attributes.position.setXYZ(i,d.position.x,d.position.y+.30*v.scale,d.position.z);
        d.rotation.set(Math.sin(t*.18+v.phase)*.07,v.phase+t*.05,Math.sin(t*.2+v.phase)*.08);
        d.scale.setScalar(v.scale);d.updateMatrix();
        for(const part of inst)if(part.style===v.style) {
          const localIndex=part.selected.indexOf(i);
          matrix.multiplyMatrices(d.matrix,part.local);part.obj.setMatrixAt(localIndex,matrix);
        }
      });
      interactiveLanterns.forEach(g=>{
        const u=g.userData;
        if(u.boost>0)u.boost=Math.max(0,u.boost-dt*1.3);
        const y=-3.4+((u.y0+(m?t*u.speed:0)+u.boost*1.6)%12.4);
        g.position.set(u.x+Math.sin(t*.42+u.phase)*.38,y,u.z);
        g.rotation.y=Math.sin(t*.48+u.phase)*.18+u.boost*2.2;
        g.scale.setScalar(1+u.boost*.28);
        if(u.tail)u.tail.rotation.z=m?Math.sin(t*2.4+u.phase)*.14:0;
        const flicker=.72+(m?.18*Math.sin(t*9.5+u.phase)+.09*Math.cos(t*15+u.phase):0)+u.boost*.95;
        if(u.mats)u.mats.forEach(mt=>{mt.emissiveIntensity=flicker;});
        u.touchRing.material.opacity=u.boost*.95;
        u.touchRing.scale.setScalar(1+(1-u.boost)*.8);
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
        const wCol=hues[(i*3+2)%hues.length];
        copy.scale.setScalar(1.36);copy.traverse(child=>{if(child.isMesh&&child.name==='shell'){
          child.material=paper.clone();child.material.color.set(wCol);
          child.material.emissive.set(wCol);
          child.material.emissiveIntensity=.98;this.own(child.material);
        }});
        this.attachModel(g,'red-paper-lantern',{x:0,y:-.05,z:0,scale:.78,emissive:0xff581c,emissiveIntensity:1.55});
        const tex=this.label(s.wishes[i].text,'#6e3829','#ffe3a0',512,100);
        const mat=this.basic(0xffffff,{map:tex});
        this.mesh(new T.PlaneGeometry(1.55,.30),mat,0,.34,.44,g);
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
        const age=Math.max(0,t-g.userData.born),isNewest=i===s.wishes.length-1,col=i%5;
        const wx=isNewest?Math.sin(age*.5)*.22:(col-2)*1.8+Math.sin(age*.4+i)*.28;
        const wz=isNewest?5.4:4.5-(i%3)*1.1;
        g.position.set(wx,-2.8+((age*1.12)%11.5),wz);
        g.scale.setScalar(isNewest?1.22:1);
        g.rotation.y=Math.sin(t*.5+i)*.12;g.rotation.z=Math.sin(t*.62+i)*.035;
      });
      const view=s.id==='closing'?1:smooth(s.t/24);
      this.camera(0,m?2.7+view*1.2:3.0,m?12.2+view*2.5:13,0,.9,-7,50);
    };
  }
  update(t,dt,state,reduced) {this.anim?.(t,dt,state,!reduced);this.fx?.update(state,reduced);}
  adapt() {
    if(this.space.quality===0)this.space.renderer.shadowMap.enabled=false;
  }
  dispose() {
    this.clear();if(this.ownsEnv)this.env?.dispose?.();
    const {scene,camera,renderer,stars}=this.space;
    scene.background=this.old.bg;scene.fog=this.old.fog;scene.environment=this.old.env;
    camera.fov=this.old.fov;camera.updateProjectionMatrix();renderer.shadowMap.enabled=this.old.shadow;
    renderer.shadowMap.type=this.old.shadowType;renderer.shadowMap.autoUpdate=this.old.shadowAuto;
    stars.visible=true;
  }
}
