const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const TAU=Math.PI*2;
export const RIVER_DURATION=26;
// Dòng chảy chính: mọi số hạng có (-t*k) nhân hệ số dương theo x => sóng TrÔI từ trái sang phải.
export function riverWave(x,z,t) {
  return (
    Math.sin(x*.19-t*1.55+z*.16)*.16+
    Math.cos(x*.34-t*2.2-z*.2)*.085+
    Math.sin(x*.68-t*3.05+z*.36)*.05+
    Math.sin(x*.09-t*.72)*.11+
    Math.cos((x*.5+z*.62)-t*1.9)*.035
  );
}
// Độ dốc cục bộ, dùng cho pitch/roll thuyền.
export function riverSlope(x,z,t) {
  const e=.5;
  return {
    dx:(riverWave(x+e,z,t)-riverWave(x-e,z,t))/(2*e),
    dz:(riverWave(x,z+e,t)-riverWave(x,z-e,t))/(2*e)
  };
}
function eventsFor(rand) {
  const palette=[0xffb43c,0xff3b6b,0x49c6ff,0xffe074,0xd07aff,0x42f5b3,0xff6b3d];
  const times=[.02,.18,.48,.85,1.3,1.8,2.35,2.9,3.45,4.0,4.55,5.15,5.75,6.35,
    7.0,7.65,8.3,8.95,9.6,10.25,10.9,11.55,12.2,12.85,13.5,14.15,14.8,15.45,16.1,16.75,
    17.4,18.05,18.7,19.35,20.0,20.6,21.2,21.8,22.4,23.0,23.6,24.2];
  return times.map((start,i)=>{
    const side=i%2?1:-1,x=i%5===0?(rand()-.5)*14:side*(5+rand()*16);
    return {start,rise:i<2?.48:.68+rand()*.30,x,y:13.8+rand()*7.6,z:-23-rand()*11,
      kind:i%6,tint:palette[i%palette.length],coreTint:palette[(i+3)%palette.length],
      tilt:(rand()-.5)*1.2,scale:1.55+rand()*.62};
  });
}

export async function loadRiver() {
  const [{Reflector},{RoundedBoxGeometry},{RoomEnvironment},{RGBELoader}]=await Promise.all([
    import('three/addons/objects/Reflector.js'),
    import('three/addons/geometries/RoundedBoxGeometry.js'),
    import('three/addons/environments/RoomEnvironment.js'),
    import('three/addons/loaders/RGBELoader.js')
  ]);
  return {Reflector,RoundedBoxGeometry,RoomEnvironment,RGBELoader};
}

function skyTexture(T) {
  const c=document.createElement('canvas'),portrait=innerWidth<innerHeight;
  c.width=portrait?640:1024;c.height=portrait?Math.min(1280,Math.round(640*innerHeight/innerWidth)):512;
  const x=c.getContext('2d');x.scale(c.width/1024,c.height/512);
  const g=x.createLinearGradient(0,0,0,512);
  [[0,'#030817'],[.28,'#0c1530'],[.52,'#282442'],[.66,'#51334a'],[.82,'#20253b'],[1,'#101c2c']]
    .forEach(([p,col])=>g.addColorStop(p,col));
  x.fillStyle=g;x.fillRect(0,0,1024,512);
  let s=617;
  const rand=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
  for(let j=0;j<38;j++) {
    const y=120+rand()*190,px=rand()*1024,w=50+rand()*180;
    const h=x.createRadialGradient(px,y,0,px,y,w);
    h.addColorStop(0,'rgba(117,91,139,.065)');h.addColorStop(1,'rgba(80,71,110,0)');
    x.save();x.translate(0,y);x.scale(1,.16);x.translate(0,-y);
    x.fillStyle=h;x.fillRect(px-w,y-w,2*w,2*w);x.restore();
  }
  x.setTransform(1,0,0,1,0,0);
  for(let i=0;i<1700;i++) {
    x.fillStyle='rgba(214,225,255,'+(.14+rand()*.55)+')';
    const size=.3+rand()*.7;
    x.beginPath();x.arc(rand()*c.width,rand()*c.height*.58,size,0,TAU);x.fill();
  }
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}

function glowTexture(T) {
  const c=document.createElement('canvas');c.width=c.height=64;
  const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.12,'rgba(255,244,215,.85)');
  g.addColorStop(.38,'rgba(255,225,170,.24)');g.addColorStop(1,'rgba(255,200,130,0)');
  x.fillStyle=g;x.fillRect(0,0,64,64);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}

function smokeTexture(T) {
  const c=document.createElement('canvas');c.width=c.height=96;
  const x=c.getContext('2d'),im=x.createImageData(96,96);
  for(let y=0;y<96;y++) for(let k=0;k<96;k++) {
    const u=(k-47.5)/48,v=(y-47.5)/48,r=Math.hypot(u,v);
    const n=.72+.14*Math.sin(u*19+Math.cos(v*13))+.14*Math.cos(v*23-u*11);
    const i=(y*96+k)*4;
    im.data.set([200,193,212,255*Math.pow(clamp(1-r),1.8)*n],i);
  }
  x.putImageData(im,0,0);return new T.CanvasTexture(c);
}

export const waterShader={
  name:'RiverReflection',
  uniforms:{tDiffuse:{value:null},color:{value:null},textureMatrix:{value:null},uTime:{value:0}},
  vertexShader:[
    'uniform mat4 textureMatrix; uniform float uTime;',
    'varying vec4 vReflect; varying vec3 vWorld; varying float vCrest;',
    'void main(){',
    'vec3 p=position;',
    'vec4 wp=modelMatrix*vec4(p,1.0);',
    'float w1=sin(wp.x*.19-uTime*1.55+wp.z*.16)*.16;',
    'float w2=cos(wp.x*.34-uTime*2.2-wp.z*.2)*.085;',
    'float w3=sin(wp.x*.68-uTime*3.05+wp.z*.36)*.05;',
    'float w4=sin(wp.x*.09-uTime*.72)*.11;',
    'float w5=cos((wp.x*.5+wp.z*.62)-uTime*1.9)*.035;',
    'float h=w1+w2+w3+w4+w5;',
    'p.z+=h;',
    'vCrest=h;',
    'vReflect=textureMatrix*vec4(p,1.0);',
    'vWorld=(modelMatrix*vec4(p,1.0)).xyz;',
    'gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);',
    '}'
  ].join('\n'),
  fragmentShader:[
    'uniform sampler2D tDiffuse; uniform vec3 color; uniform float uTime;',
    'varying vec4 vReflect; varying vec3 vWorld; varying float vCrest;',
    'void main(){',
    'vec2 p=vWorld.xz; float t=uTime;',
    'vec2 flow=p-vec2(t*1.15,sin(t*.45+p.x*.15)*.12);',
    'float a=sin(flow.x*1.9+flow.y*3.4-t*1.8);',
    'float b=sin(flow.x*4.4-flow.y*2.3-t*2.4);',
    'float c=sin(p.x*.55-t*1.4+p.y*1.2);',
    'float d=sin(flow.x*8.2+flow.y*4.8-t*2.9);',
    'float caustic=pow(max(0.0,sin(flow.x*2.4+flow.y*1.9-t*1.6)*cos(flow.x*1.7-flow.y*2.3-t*1.2)),2.0);',
    'float dist=length(cameraPosition-vWorld);',
    'vec2 uv=vReflect.xy/vReflect.w;',
    'float fade=clamp(24.0/dist,.18,1.0);',
    'uv+=vec2(a*.0032+b*.0020,c*.0052+a*.0030+b*.0020+d*.0012)*fade;',
    'float valid=smoothstep(0.0,.035,uv.x)*smoothstep(0.0,.035,1.0-uv.x)*smoothstep(0.0,.035,uv.y)*smoothstep(0.0,.035,1.0-uv.y);',
    'vec3 reflection=texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;',
    'vec3 viewDir=normalize(cameraPosition-vWorld);',
    'float fres=pow(1.0-clamp(viewDir.y,0.0,1.0),1.8);',
    'vec3 deep=vec3(.009,.042,.072)*(1.0+.22*c+vCrest*1.85)+vec3(.03,.12,.16)*caustic*.42;',
    'float glint=pow(max(0.0,a*.35+b*.25+c*.4),8.5)*.042;',
    'float streak=sin(flow.x*.62-flow.y*7.0-t*.9)*sin(flow.x*1.7+t*1.3);',
    'float foam=smoothstep(.09,.20,vCrest)*.12+smoothstep(.52,.95,streak)*smoothstep(.04,.16,vCrest)*.11;',
    'gl_FragColor=vec4(mix(deep,reflection,(.40+.55*fres)*valid)+vec3(.84,.54,.24)*glint+vec3(.76,.90,.98)*foam,1.0);',
    '#include <tonemapping_fragment>',
    '#include <colorspace_fragment>',
    '}'
  ].join('\n')
};

export class River3D {
  constructor(T,space,assets,audio) {
    this.T=T;this.space=space;this.assets=assets;this.audio=audio;
    this.owned=new Set();this.dynamic=[];this.rockets=[];this.smoke=[];this.flashes=[];this.boats=[];this.crowdPeople=[];
    this.seed=73027;this.rand=()=>{this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;};
    this.root=new T.Group();space.scene.add(this.root);
    this.oldBackground=space.scene.background;this.oldFog=space.scene.fog;
    this.oldEnvironment=space.scene.environment;this.oldFov=space.camera.fov;
    this.oldShadow=space.renderer.shadowMap.enabled;
    this.oldShadowType=space.renderer.shadowMap.type;
    this.oldShadowAuto=space.renderer.shadowMap.autoUpdate;
    space.stars.visible=false;space.meteors.forEach(m=>m.line.visible=false);
    this.sky=this.own(skyTexture(T));space.scene.background=this.sky;
    space.scene.fog=new T.FogExp2(0x24243e,.007);
    space.renderer.shadowMap.enabled=space.quality>0;
    space.renderer.shadowMap.type=T.PCFSoftShadowMap;
    space.renderer.shadowMap.autoUpdate=false;space.renderer.shadowMap.needsUpdate=true;
    this.glow=this.own(glowTexture(T));this.smokeMap=this.own(smokeTexture(T));
    // Dải bọt hình chữ V: hẹp ở lái, xoè rộng và mờ dần về phía sau (trục -X).
    const wp=[],wu=[],wi=[];
    for(let i=0;i<=14;i++) {
      const u=i/14,x=-u*3.6,half=.1+u*u*.95,y=-.95+u*.02;
      wp.push(x,y,-half,x,y,half);wu.push(u,0,u,0);
      if(i<14) {const a=i*2;wi.push(a,a+2,a+1,a+1,a+2,a+3);}
    }
    this.wakeGeo=this.own(new T.BufferGeometry());
    this.wakeGeo.setAttribute('position',new T.Float32BufferAttribute(wp,3));
    this.wakeGeo.setAttribute('uv',new T.Float32BufferAttribute(wu,2));
    this.wakeGeo.setIndex(wi);
    this.environment();
    this.lights();this.city();this.bridge();this.spectators();this.water();this.makeRiverFlow();this.makeBoats();
    this.rayShaderMat=this.own(new T.ShaderMaterial({
      uniforms:{uAge:{value:0},uLife:{value:1.05},uTint:{value:new T.Color()},uCoreTint:{value:new T.Color()},uSpread:{value:1}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:[
        'attribute vec3 aDir; attribute float aEnd; attribute float aSeed;',
        'uniform float uAge,uLife,uSpread;',
        'varying float vA; varying float vEnd; varying float vSeed;',
        'void main(){',
        'float p=clamp(uAge/uLife,0.0,1.0);',
        'float dist=(1.0-exp(-2.8*uAge))/2.8*uSpread;',
        'float tail=max(0.0,dist-mix(0.18,0.55,p)*uSpread);',
        'vec3 q=aDir*mix(tail,dist,aEnd);',
        'q.y-=2.4*uAge*uAge;',
        'gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.0);',
        'vA=(1.0-smoothstep(0.25,1.0,p))*0.92;',
        'vEnd=aEnd; vSeed=aSeed;',
        '}'
      ].join('\n'),
      fragmentShader:[
        'uniform vec3 uTint,uCoreTint; varying float vA,vEnd,vSeed;',
        'void main(){',
        'vec3 col=mix(uTint,uCoreTint,vEnd*0.6+vSeed*0.25);',
        'gl_FragColor=vec4(col*1.65,vA*(0.35+0.65*vEnd));',
        '#include <tonemapping_fragment>','#include <colorspace_fragment>',
        '}'
      ].join('\n')
    }));
    this.fireMaterial=this.own(new T.ShaderMaterial({
      uniforms:{uAge:{value:0},uLife:{value:3.2},uRatio:{value:1},uTint:{value:new T.Color()},uCoreTint:{value:new T.Color()},uKind:{value:0},uSpread:{value:1},uWind:{value:new T.Vector2(.42,.06)}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:[
        'attribute float aSeed; attribute float aLag; attribute float aLayer; attribute float aKind;',
        'uniform float uAge,uLife,uRatio,uKind,uSpread;',
        'uniform vec2 uWind;',
        'varying float vAlpha; varying float vHeat; varying float vLayer; varying float vKind;',
        'void main(){',
        'float t=max(0.0,uAge-aLag);',
        'float life=uLife*(.72+.36*aSeed)*mix(1.0,.58,aKind);',
        'float p=clamp(t/life,0.0,1.0);',
        // willow rơi lâu & nặng hạt; crackle cháy nhanh rồi tắt hẳn
        'float drag=mix(uKind==3.0?0.30:0.46,1.45,aKind);',
        'float travel=(1.0-exp(-drag*t))/drag;',
        'vec3 q=position*travel*uSpread;',
        'float crackBurst=aKind*step(.42,t)*(t-.42)*4.6;',
        'q+=normalize(position+vec3(.001))*crackBurst*uSpread;',
        'float grav=mix(uKind==3.0?5.8:4.2,1.2,aKind);',
        'q.y-=grav*t*t*(.55+.35*step(1.5,uKind));',
        'q.xz+=uWind*t*t*(.55+.45*aSeed);',
        // nhịp "nở" đầu tiên: vỏ pháo phồng lên rồi mới rơi
        'q.y+=exp(-t*8.0)*.6*uSpread;',
        'vec4 mv=modelViewMatrix*vec4(q,1.0);',
        'gl_Position=projectionMatrix*mv;',
        'float bloom=1.0-exp(-t*12.0);',
        'float sz=(3.1+4.6*aSeed)*mix(1.0,.32,p)*bloom*(1.0-aLag*1.1);',
        'gl_PointSize=clamp(sz*uRatio*104.0/max(10.0,-mv.z),1.8,24.0);',
        'float strobe=.35+.65*abs(sin(t*46.0+aSeed*160.0));',
        'float flicker=mix(0.72+0.28*sin(t*22.0+aSeed*91.0),strobe,aKind);',
        'vAlpha=step(aLag,uAge)*(1.0-smoothstep(.35,1.0,p))*flicker*(1.0-aLag*1.2)*0.82;',
        'vHeat=1.0-p;',
        'vLayer=aLayer;vKind=aKind;',
        '}'
      ].join('\n'),
      fragmentShader:[
        'uniform vec3 uTint,uCoreTint; varying float vAlpha,vHeat,vLayer,vKind;',
        'void main(){',
        'float r=length(gl_PointCoord-.5);',
        'float core=exp(-r*r*42.0),halo=exp(-r*r*14.0)*.22;',
        'float a=(core+halo)*(1.0-smoothstep(.30,.5,r))*vAlpha;',
        'vec3 base=mix(uTint,uCoreTint,vLayer);',
        // trắng nóng rất ngắn lúc mới nổ -> màu pháo rực rỡ -> than đỏ sắp tắt
        'vec3 col=mix(mix(vec3(.38,.07,.015),base,smoothstep(.0,.32,vHeat)),vec3(1.0,.96,.84),pow(smoothstep(.82,1.0,vHeat),2.0));',
        'col=mix(col,vec3(1.0,.98,.92),vKind*.28);',
        'gl_FragColor=vec4(col*(1.18+vKind*.85),a);',
        '#include <tonemapping_fragment>',
        '#include <colorspace_fragment>',
        '}'
      ].join('\n')
    }));
    this.events=eventsFor(this.rand);this.nextEvent=0;
    this.text=this.greeting('Chúc Mừng Năm Mới',88,.036);
    this.year=this.greeting('2027',220,.055);this.year.position.set(0,17,-30);
    this.resize();
  }
  own(o){this.owned.add(o);return o;}
  mesh(g,m,x=0,y=0,z=0,parent=this.root) {
    this.own(g);const o=new this.T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;
  }
  environment() {
    if(this.space.sharedEnv) {
      this.space.scene.environment=this.space.sharedEnv;
      return;
    }
    const T=this.T,pm=new T.PMREMGenerator(this.space.renderer);
    try {
      const hdr=window.PARTY_ASSETS?.hdr;
      if(hdr) {
        const raw=atob(hdr),bytes=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
        const data=new this.assets.RGBELoader().parse(bytes.buffer);
        const tex=new T.DataTexture(data.data,data.width,data.height,T.RGBAFormat,data.type);
        tex.mapping=T.EquirectangularReflectionMapping;tex.colorSpace=T.LinearSRGBColorSpace;tex.needsUpdate=true;
        this.envTarget=pm.fromEquirectangular(tex);tex.dispose();
      }
    } catch { /* Chuyển sang môi trường tạo bằng mã. */ }
    if(!this.envTarget) {
      const room=new this.assets.RoomEnvironment();
      this.envTarget=pm.fromScene(room,.06);room.dispose();
    }
    pm.dispose();this.space.scene.environment=this.envTarget.texture;
  }
  lights() {
    const T=this.T;
    this.root.add(new T.HemisphereLight(0xa4bcff,0x503039,.8));
    const moon=new T.DirectionalLight(0x86abeb,1.25);
    moon.position.set(-18,30,12);moon.castShadow=true;
    moon.shadow.mapSize.set(1024,1024);
    Object.assign(moon.shadow.camera,{left:-48,right:48,top:38,bottom:-38,near:1,far:100});
    moon.shadow.camera.updateProjectionMatrix();moon.shadow.bias=-.0004;
    moon.target.position.set(0,0,-38);this.root.add(moon,moon.target);this.moon=moon;
    this.burstLights=[];
    for(let i=0;i<3;i++) {
      const l=new T.PointLight(0xffb23c,0,55);this.root.add(l);this.burstLights.push(l);
    }
  }
  city() {
    const T=this.T,R=this.assets.RoundedBoxGeometry;
    const bank=this.own(new T.MeshStandardMaterial({color:0x29303b,roughness:.88}));
    const gold=this.own(new T.MeshStandardMaterial({color:0x9b784d,metalness:.72,roughness:.33}));
    const steel=this.own(new T.MeshStandardMaterial({color:0x384558,metalness:.72,roughness:.28}));
    const wallColors=[0x172b40,0x302839,0x263944,0x18343d,0x382d30];
    const walls=wallColors.map(c=>this.own(new T.MeshPhysicalMaterial({color:c,metalness:.37,roughness:.32,clearcoat:.38})));
    this.mesh(new T.BoxGeometry(180,1.3,42),bank,0,-1.65,-52);
    this.mesh(new T.BoxGeometry(180,.12,2.8),steel,0,-.94,-33);
    this.mesh(new T.BoxGeometry(180,.08,.13),gold,0,-.82,-31.6);
    const windows=[],trim=[],beams=[],lamps=[],neon=[],roofs=[],buildings=walls.map(()=>[]);
    const add=(list,x,y,z,sx,sy,sz,col,ry=0,on=0)=>{
      const o=new T.Object3D();o.position.set(x,y,z);o.rotation.y=ry;o.scale.set(sx,sy,sz);o.updateMatrix();
      list.push({matrix:o.matrix.clone(),color:new T.Color(col),on});
    };
    const beam=(a,b,r,col)=>{
      const av=new T.Vector3(...a),bv=new T.Vector3(...b),d=bv.clone().sub(av);
      const o=new T.Object3D();o.position.copy(av).lerp(bv,.5);
      o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize());
      o.scale.set(r,d.length(),r);o.updateMatrix();
      beams.push({matrix:o.matrix.clone(),color:new T.Color(col)});
    };
    for(let row=0;row<2;row++) for(let i=-13;i<=13;i++) {
      if(row===1&&Math.abs(i)<2) continue;
      const x=i*(row?4.8:4.1)+(row?1.4:0),z=row?-56-this.rand()*5:-40-this.rand()*3;
      const w=2.5+this.rand()*1.35,d=2.5+this.rand()*1.7;
      const h=row?8+this.rand()*12:3.6+this.rand()*6.7;
      const wallIndex=Math.floor(this.rand()*walls.length);
      add(buildings[wallIndex],x,-1+h/2,z,w,h,d,0xffffff);
      add(trim,x,h-1,z,w+.22,.18,d+.22,0x665849);
      add(trim,x,h-.72,z,w*.72,.3,d*.72,0x344255);
      if(i%4===0&&!row) {
        add(roofs,x,h-.34,z,w*.76,.75,d*.76,0x3c5d5a,Math.PI/4);
        add(trim,x,h+.05,z,w*.45,.12,d*.45,0x9b784d);
      }
      if(i%3===0) {
        const hue=[0x5dc9e3,0xf477a5,0xffbd57][Math.abs(i+row)%3];
        add(neon,x,h-.82,z+d/2+.06,w,.085,.08,hue);
        for(const side of [-1,1])
          add(neon,x+side*w*.46,-1+h*.52,z+d/2+.05,.045,h*.89,.06,hue);
      }
      if(row&&i%3===0) {
        beam([x,h-.5,z],[x,h+2.4,z],.055,0x8a806e);
        add(lamps,x,h+2.45,z,.19,.19,.19,0xff6d45);
      }
      const floors=Math.floor((h-.55)/1.05),cols=Math.max(2,Math.floor(w/.68));
      for(let f=0;f<floors;f++) {
        const y=-.42+f*1.05;
        add(trim,x,y-.4,z+d/2+.025,w+.05,.07,.09,0x4f5260);
        for(let k=0;k<cols;k++) {
          if(this.rand()<.12) continue;
          const wx=x+(k-(cols-1)/2)*(w/cols);
          const color=this.rand()<.72?0xffb94e:this.rand()<.6?0x70cfff:0xffe4a0;
          add(windows,wx,y,z+d/2+.045,w/cols*.64,.48,1,color,0,(x+65)/130*3.1+this.rand()*1.8);
        }
        for(let k=0;k<2;k++) {
          add(windows,x+w/2+.025,y,z+(k-.5)*d*.43,.4,.46,1,0xffbe62,Math.PI/2,1+this.rand()*4);
        }
      }
    }
    // Tháp biểu tượng trung tâm nhiều tầng lấy cảm hứng từ Landmark 81 và Khuê Văn Các bên sông.
    const tower=this.mesh(new R(5.6,17,4.9,3,.25),walls[3],0,7.5,-55);
    tower.castShadow=true;tower.receiveShadow=true;
    for(const [tx,ty,tz,tw,th,td] of [[0,18.2,-55,4.1,5.2,3.6],[0,22.4,-55,2.6,4.0,2.4],[0,25.6,-55,1.4,3.2,1.4]]) {
      const tier=this.mesh(new R(tw,th,td,2,.15),walls[0],tx,ty,tz);
      tier.castShadow=true;tier.receiveShadow=true;
      add(neon,tx,ty+th/2-.06,tz+td/2+.05,tw*.92,.07,.06,0x6ce0ff);
    }
    for(let f=0;f<16;f++) {
      const y=-.25+f*1.03;
      add(trim,0,y-.4,-52.5,5.7,.08,.12,0x77746a);
      for(let k=-3;k<=3;k++) add(windows,k*.7,y,-52.48,.43,.48,1,
        k%3===0?0x68d8ff:0xffcf76,0,1.5+this.rand()*3);
    }
    beam([0,27.2,-55],[0,31.5,-55],.075,0xd8b26f);
    add(lamps,0,31.6,-55,.32,.32,.32,0xff7b4e);
    if(this.space.models) {
      this.space.models.attach(this.root,'khue-van-cac-pavilion',{
        x:-21.5,y:-.98,z:-34,scale:4.6,ry:.22,resources:this.owned
      });
      this.space.models.attach(this.root,'one-pillar-pagoda',{
        x:20.5,y:-.98,z:-34,scale:4.4,ry:-.26,resources:this.owned
      });
    }
    for(let x=-62;x<=62;x+=2.8) {
      beam([x,-.85,-32],[x,1.05,-32],.045,0x9b784d);
      add(lamps,x,1.12,-32,.23,.29,.23,0xffc36a);
    }
    // Dây đèn trên bờ võng nhẹ giữa các cột.
    for(let x=-60;x<60;x+=5) {
      let prev=[x,1.55,-32.1];
      for(let j=1;j<=8;j++) {
        const u=j/8,p=[x+u*5,1.55-Math.sin(u*Math.PI)*.42,-32.1];
        beam(prev,p,.018,0x806548);prev=p;
        if(j%2===0)add(lamps,p[0],p[1]-.13,p[2],.095,.13,.095,0xffce7c);
      }
    }
    const batch=(geo,mat,list,animated=false)=>{
      this.own(geo);const inst=new T.InstancedMesh(geo,mat,list.length);
      list.forEach((v,i)=>{inst.setMatrixAt(i,v.matrix);inst.setColorAt(i,v.color);});
      inst.instanceMatrix.needsUpdate=true;
      if(animated) {
        const on=new Float32Array(list.map(v=>v.on));
        geo.setAttribute('aOn',new T.InstancedBufferAttribute(on,1));
      }
      this.root.add(inst);return inst;
    };
    const basic=this.own(new T.MeshBasicMaterial({color:0xffffff}));
    const trimMat=this.own(new T.MeshStandardMaterial({color:0xffffff,metalness:.55,roughness:.35}));
    this.cityTime={value:0};
    const windowMat=this.own(new T.MeshBasicMaterial({color:0xffffff}));
    windowMat.onBeforeCompile=shader=>{
      shader.uniforms.uCityTime=this.cityTime;
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nattribute float aOn; varying float vOn;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvOn=aOn;');
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nuniform float uCityTime; varying float vOn;')
        .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb *= mix(.025,1.55,smoothstep(vOn,vOn+.85,uCityTime));');
    };
    buildings.forEach((items,i)=>{
      const o=batch(new R(1,1,1,2,.035),walls[i],items);
      o.castShadow=true;o.receiveShadow=true;
    });
    batch(new T.BoxGeometry(1,1,1),trimMat,trim);
    batch(new T.BoxGeometry(1,1,1),basic,neon);
    batch(new T.ConeGeometry(1,1,4),trimMat,roofs);
    batch(new T.CylinderGeometry(1,1,1,8),trimMat,beams);
    batch(new T.SphereGeometry(1,8,6),basic,lamps);
    batch(new T.PlaneGeometry(1,1),windowMat,windows,true);
    const glowMat=this.own(new T.MeshBasicMaterial({map:this.glow,transparent:true,opacity:.55,
      blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
    batch(new T.PlaneGeometry(1,1),glowMat,lamps.map(v=>{
      const o=new T.Object3D();o.position.setFromMatrixPosition(v.matrix);o.position.z+=.12;
      o.scale.set(1.25,1.25,1);o.updateMatrix();return {matrix:o.matrix,color:v.color};
    }));
    this.trimMat=steel;this.goldMat=gold;
  }
  bridge() {
    const T=this.T,m=this.trimMat,g=this.goldMat,z=-28;
    this.mesh(new T.BoxGeometry(42,.32,2.5),m,28,.05,z);
    this.mesh(new T.BoxGeometry(42,.07,.1),g,28,.26,z+1.2);
    const lit=this.own(new T.MeshBasicMaterial({color:0xffc86e}));
    const batches=new Map();
    const tube=(a,b,r,mat)=>{
      const v=new T.Vector3(...a),w=new T.Vector3(...b),d=w.clone().sub(v);
      const o=new T.Object3D();o.position.copy(v).lerp(w,.5);
      const length=d.length();o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());
      o.scale.set(r,length,r);o.updateMatrix();
      if(!batches.has(mat)) batches.set(mat,[]);
      batches.get(mat).push(o.matrix.clone());
    };
    for(const x of [10,28,46]) {
      for(const dz of [-.9,.9]) {
        tube([x,-1,z+dz],[x,5.8,z+dz],.16,m);
        tube([x,5.75,z+dz],[x,6.15,z+dz],.18,lit);
        for(let k=1;k<=3;k++) for(const s of [-1,1]) {
          const end=x+s*k*2.6;
          if(end<7||end>49) continue;
          tube([x,5.6,z+dz],[end,.3,z+dz],.028,g);
        }
      }
    }
    for(let x=8;x<49;x+=1.7) {
      tube([x,.2,z+1.15],[x,.95,z+1.15],.035,g);
    }
    tube([7,.95,z+1.15],[49,.95,z+1.15],.035,g);
    const geo=this.own(new T.CylinderGeometry(1,1,1,8));
    for(const [mat,matrices] of batches) {
      const mesh=new T.InstancedMesh(geo,mat,matrices.length);
      matrices.forEach((v,i)=>mesh.setMatrixAt(i,v));this.root.add(mesh);
    }
  }
  spectators() {
    const T=this.T,count=this.space.quality===0?20:this.space.quality===1?32:44;
    const deck=this.own(new T.MeshPhysicalMaterial({color:0x3c4148,metalness:.2,roughness:.54,clearcoat:.22}));
    const edge=this.own(new T.MeshStandardMaterial({color:0xb88f58,metalness:.66,roughness:.28,emissive:0x38200d,emissiveIntensity:.45}));
    for(const side of [-1,1]) {
      this.mesh(new T.BoxGeometry(8.5,.28,28),deck,side*11.5,-.05,-22);
      this.mesh(new T.BoxGeometry(.09,.09,28),edge,side*7.3,.14,-22);
      this.mesh(new T.BoxGeometry(.09,.09,28),edge,side*15.7,.14,-22);
    }
    const body=this.own(new T.MeshStandardMaterial({color:0xffffff,roughness:.74,emissive:0x3c281a,emissiveIntensity:.42}));
    const skin=this.own(new T.MeshStandardMaterial({color:0xffffff,roughness:.66,emissive:0x4a3122,emissiveIntensity:.38}));
    const hair=this.own(new T.MeshStandardMaterial({color:0xffffff,roughness:.84,emissive:0x241a16,emissiveIntensity:.22}));
    const legs=this.own(new T.MeshStandardMaterial({color:0xffffff,roughness:.8,emissive:0x272019,emissiveIntensity:.26}));
    const hatMat=this.own(new T.MeshStandardMaterial({color:0xd8aa5c,roughness:.72,emissive:0x3b270d,emissiveIntensity:.24}));
    const darkMat=this.own(new T.MeshStandardMaterial({color:0x1b1518,roughness:.4}));
    const whiteMat=this.own(new T.MeshBasicMaterial({color:0xfff9ee}));
    const lipMat=this.own(new T.MeshStandardMaterial({color:0xd15d62,roughness:.52}));
    const bodyGeo=this.own(new T.CapsuleGeometry(.18,.50,4,8));
    const headGeo=this.own(new T.SphereGeometry(1,14,10));
    const armGeo=this.own(new T.CapsuleGeometry(.055,.34,3,7));
    const legGeo=this.own(new T.CapsuleGeometry(.07,.35,3,7));
    const hatGeo=this.own(new T.ConeGeometry(.24,.13,16));
    const palettes=[0xb82936,0x2e5c8a,0xd49635,0x3c7d68,0x824478,0x2d7b85,0xe0ba74,0x495370];
    const skinTones=[0xf4cb9f,0xe0a57f,0xe9b68c,0xc98c68];
    const hairTones=[0x1f1918,0x3b2a20,0x1d2229,0x4b382e];
    const legTones=[0x2c3040,0x473a32,0x2c4b43,0x3c3e4d];
    const make=(geo,mat)=>{const m=new T.InstancedMesh(geo,mat,count);m.frustumCulled=false;this.root.add(m);return m;};
    this.crowdMeshes={
      body:make(bodyGeo,body),
      head:make(headGeo,skin),
      hair:make(headGeo,hair),
      hat:make(hatGeo,hatMat),
      earL:make(headGeo,skin),
      earR:make(headGeo,skin),
      nose:make(headGeo,skin),
      scleraL:make(headGeo,whiteMat),
      scleraR:make(headGeo,whiteMat),
      pupilL:make(headGeo,darkMat),
      pupilR:make(headGeo,darkMat),
      browL:make(headGeo,darkMat),
      browR:make(headGeo,darkMat),
      mouth:make(headGeo,lipMat),
      handL:make(headGeo,skin),
      handR:make(headGeo,skin),
      shoeL:make(headGeo,darkMat),
      shoeR:make(headGeo,darkMat),
      leftArm:make(armGeo,body),
      rightArm:make(armGeo,body),
      leftLeg:make(legGeo,legs),
      rightLeg:make(legGeo,legs)
    };
    const lane=[-13,-11.2,-9.5,-8.1,8.1,9.5,11.2,13,18,22,26];
    for(let i=0;i<count;i++) {
      const laneIndex=i%lane.length,group=Math.floor(i/lane.length),spread=(group-(Math.ceil(count/lane.length)-1)/2)*.38;
      const x=lane[laneIndex]+spread;
      const onBridge=lane[laneIndex]>=17;
      const side=x<0?-1:1;
      const p={x,side,onBridge,startZ:onBridge?-27.6:-33+(laneIndex%2)*.4,endZ:onBridge?-27.6:-11.8-(laneIndex%4)*1.15,
        start:.12+(i%10)*.16,phase:i*2.39996,yaw:onBridge?(i%3-1)*.25:-side*.45+(i%3-1)*.18,hasHat:i%3===0};
      this.crowdPeople.push(p);
      this.crowdMeshes.body.setColorAt(i,new T.Color(palettes[i%palettes.length]));
      this.crowdMeshes.leftArm.setColorAt(i,new T.Color(palettes[i%palettes.length]));
      this.crowdMeshes.rightArm.setColorAt(i,new T.Color(palettes[i%palettes.length]));
      const st=new T.Color(skinTones[i%skinTones.length]);
      this.crowdMeshes.head.setColorAt(i,st);
      this.crowdMeshes.earL.setColorAt(i,st);
      this.crowdMeshes.earR.setColorAt(i,st);
      this.crowdMeshes.nose.setColorAt(i,st);
      this.crowdMeshes.handL.setColorAt(i,st);
      this.crowdMeshes.handR.setColorAt(i,st);
      this.crowdMeshes.hair.setColorAt(i,new T.Color(hairTones[i%hairTones.length]));
      this.crowdMeshes.leftLeg.setColorAt(i,new T.Color(legTones[i%legTones.length]));
      this.crowdMeshes.rightLeg.setColorAt(i,new T.Color(legTones[(i+1)%legTones.length]));
    }
    for(const mesh of Object.values(this.crowdMeshes))if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    this.crowdCount=count;
    const d=new T.Object3D(),headObj=new T.Object3D(),partObj=new T.Object3D(),mTmp=new T.Matrix4();
    const put=(mesh,i,x,y,z,sx,sy,sz,rz=0,rx=0,ry=0)=>{
      d.position.set(x,y,z);d.rotation.set(rx,ry,rz);d.scale.set(sx,sy,sz);d.updateMatrix();mesh.setMatrixAt(i,d.matrix);
    };
    const putOnHead=(mesh,i,lx,ly,lz,sx,sy,sz,rx=0,ry=0,rz=0)=>{
      partObj.position.set(lx,ly,lz);partObj.rotation.set(rx,ry,rz);partObj.scale.set(sx,sy,sz);partObj.updateMatrix();
      mTmp.multiplyMatrices(headObj.matrix,partObj.matrix);
      mesh.setMatrixAt(i,mTmp);
    };
    this.animateCrowd=(t,motion)=>{
      for(let i=0;i<count;i++) {
        const p=this.crowdPeople[i],walk=smooth((t-p.start)/2.2),cheer=smooth((t-p.start-1.6)/.7);
        const z=p.startZ+(p.endZ-p.startZ)*walk,step=motion?Math.sin(t*7.4+p.phase)*.34*(1-cheer):0;
        const armWave=motion?Math.sin(t*4.2+p.phase)*.44:0;
        const bob=motion?Math.abs(Math.sin(t*7.4+p.phase))*.045*(1-cheer)+
          cheer*(.04+Math.abs(Math.sin(t*4.8+p.phase))*.065):0;
        const base=(p.onBridge?.46:.25)+bob,lean=motion?Math.sin(t*2.1+p.phase)*(.025+cheer*.06):0;
        const bodyYaw=p.yaw+(motion?Math.sin(t*.9+p.phase)*.11:0);
        put(this.crowdMeshes.body,i,p.x,base+.84,z,1.12,1.32,.98,lean,0,bodyYaw);

        const lookUp=-.36*cheer+(motion?Math.sin(t*2.4+p.phase)*.05:0);
        const headYaw=bodyYaw+(motion?Math.sin(t*.9+p.phase)*.20:0);
        headObj.position.set(p.x,base+1.54,z);
        headObj.rotation.set(lookUp,headYaw,motion?Math.sin(t*2.6+p.phase)*.055:0);
        headObj.scale.set(1.06,1.06,1.06);
        headObj.updateMatrix();
        putOnHead(this.crowdMeshes.head,i,0,0,0,.20,.23,.19);
        putOnHead(this.crowdMeshes.hair,i,0,.095,-.02,.205,.15,.195);
        putOnHead(this.crowdMeshes.hat,i,0,.20,-.01,p.hasHat?1:0,p.hasHat?1:0,p.hasHat?1:0);
        putOnHead(this.crowdMeshes.earL,i,-.20,-.01,0,.04,.068,.035);
        putOnHead(this.crowdMeshes.earR,i,.20,-.01,0,.04,.068,.035);
        putOnHead(this.crowdMeshes.nose,i,0,-.015,.195,.028,.038,.032);
        putOnHead(this.crowdMeshes.scleraL,i,-.072,.042,.168,.034,.028,.018);
        putOnHead(this.crowdMeshes.scleraR,i,.072,.042,.168,.034,.028,.018);
        const blink=motion&&(t+p.phase)%3.8>.14?1:.15;
        putOnHead(this.crowdMeshes.pupilL,i,-.072,.042,.184,.018,.019*blink,.012);
        putOnHead(this.crowdMeshes.pupilR,i,.072,.042,.184,.018,.019*blink,.012);
        putOnHead(this.crowdMeshes.browL,i,-.072,.082,.178,.042,.01,.012,0,0,.08);
        putOnHead(this.crowdMeshes.browR,i,.072,.082,.178,.042,.01,.012,0,0,-.08);
        const smile=.024+(cheer*.016*(motion?(.7+.3*Math.sin(t*5+p.phase)):1));
        putOnHead(this.crowdMeshes.mouth,i,0,-.085,.176,.058,smile,.015);

        const cY=Math.cos(bodyYaw),sY=Math.sin(bodyYaw);
        const left=-cheer*(1.22-armWave*.45)-(1-cheer)*(.14+step*.35);
        const right=cheer*(1.26+armWave*.5)-(1-cheer)*(.12+step*.35);
        const lax=p.x-.22*cY+Math.sin(left)*.16*cY,laz=z+.22*sY-Math.sin(left)*.16*sY;
        const rax=p.x+.22*cY+Math.sin(right)*.16*cY,raz=z-.22*sY-Math.sin(right)*.16*sY;
        const lay=base+1.14-Math.cos(left)*.16,ray=base+1.14-Math.cos(right)*.16;
        put(this.crowdMeshes.leftArm,i,lax,lay,laz,1,1,1,left,0,bodyYaw);
        put(this.crowdMeshes.rightArm,i,rax,ray,raz,1,1,1,right,0,bodyYaw);
        put(this.crowdMeshes.handL,i,lax+Math.sin(left)*.18*cY,lay-Math.cos(left)*.18,laz-Math.sin(left)*.18*sY,.06,.06,.06);
        put(this.crowdMeshes.handR,i,rax+Math.sin(right)*.18*cY,ray-Math.cos(right)*.18,raz-Math.sin(right)*.18*sY,.06,.06,.06);
        put(this.crowdMeshes.leftLeg,i,p.x-.105*cY,base+.34,z+.105*sY,1,1,1,0,step,bodyYaw);
        put(this.crowdMeshes.rightLeg,i,p.x+.105*cY,base+.34,z-.105*sY,1,1,1,0,-step,bodyYaw);
        put(this.crowdMeshes.shoeL,i,p.x-.105*cY,base+.04,z+.105*sY+.03,.08,.055,.12);
        put(this.crowdMeshes.shoeR,i,p.x+.105*cY,base+.04,z-.105*sY+.03,.08,.055,.12);
      }
      for(const mesh of Object.values(this.crowdMeshes))mesh.instanceMatrix.needsUpdate=true;
    };
  }
  water() {
    const T=this.T;
    const size=[256,384,640][this.space.quality];
    this.waterMesh=new this.assets.Reflector(this.own(new T.PlaneGeometry(280,220,96,72)),{
      textureWidth:size,textureHeight:size,multisample:0,clipBias:.002,shader:waterShader
    });
    this.waterMesh.rotation.x=-Math.PI/2;this.waterMesh.position.set(0,-1,12);
    this.root.add(this.waterMesh);
    const reflect=this.waterMesh.onBeforeRender.bind(this.waterMesh);
    let frame=0;
    this.waterMesh.onBeforeRender=(...args)=>{
      const interval=[8,4,2][this.space.quality];
      if(frame++%interval===0) reflect(...args);
    };
  }
  makeRiverFlow() {
    const T=this.T;
    const flowCount=this.space.quality===0?36:72;
    const flowGeo=this.own(new T.PlaneGeometry(1.9,.14));
    const flowMat=this.own(new T.MeshBasicMaterial({color:0xbce6f2,transparent:true,opacity:.26,depthWrite:false,side:T.DoubleSide}));
    this.flowMesh=new T.InstancedMesh(flowGeo,flowMat,flowCount);
    this.flowMesh.frustumCulled=false;this.root.add(this.flowMesh);
    this.flowSeeds=Array.from({length:flowCount},()=>({
      x:(this.rand()-.5)*72,z:-22+this.rand()*34,speed:1.95+this.rand()*1.35,scale:.65+this.rand()*.9,phase:this.rand()*TAU
    }));
    const lanternMat=this.own(new T.MeshPhysicalMaterial({color:0xff7f4a,emissive:0xff5518,emissiveIntensity:1.55,roughness:.35}));
    const padMat=this.own(new T.MeshStandardMaterial({color:0x326a40,roughness:.62}));
    this.riverLotuses=Array.from({length:14},(_,i)=>{
      const g=new T.Group();this.root.add(g);
      const pad=new T.Mesh(this.own(new T.CylinderGeometry(.42,.42,.04,12)),padMat);g.add(pad);
      const glowCup=new T.Mesh(this.own(new T.SphereGeometry(.20,10,8)),lanternMat);
      glowCup.position.y=.14;glowCup.scale.set(1,1.15,1);g.add(glowCup);
      const sp=new T.Sprite(this.own(new T.SpriteMaterial({map:this.glow,color:0xffbe66,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.7})));
      sp.position.y=.18;sp.scale.set(1.2,1.2,1);g.add(sp);
      return {g,x:-34+i*5.2,z:-20+(i%5)*5.8,speed:1.35+(i%3)*.32,phase:i*1.2};
    });
  }
  makeBoats() {
    const T=this.T;
    const wood=this.own(new T.MeshPhysicalMaterial({color:0x69311c,roughness:.38,clearcoat:.65,metalness:.18,side:T.DoubleSide}));
    const leaf=this.own(new T.MeshStandardMaterial({color:0x397850,roughness:.62,side:T.DoubleSide}));
    const petals=this.own(new T.MeshStandardMaterial({color:0xffffff,roughness:.48,side:T.DoubleSide,emissive:0x230d13}));
    const flame=this.own(new T.MeshBasicMaterial({color:0xffc45e}));
    const halo=this.own(new T.SpriteMaterial({map:this.glow,color:0xffb950,transparent:true,
      blending:T.AdditiveBlending,depthWrite:false,opacity:.75}));
    const hp=[],hi=[],rimA=[],rimB=[];
    for(let i=0;i<=28;i++) {
      const t=i/28,x=-2.15+t*4.4,w=.64*Math.pow(Math.sin(Math.PI*t),.7)+.006;
      const up=Math.pow(Math.abs(2*t-1),3)*.24,top=-.64+up,base=-1.02+up;
      const cross=[[-w,top],[-w*.86,top-.16],[-w*.32,base],[w*.32,base],[w*.86,top-.16],[w,top]];
      for(const [z,y] of cross) hp.push(x,y,z);
      if(i) for(let k=0;k<5;k++) {
        const a=(i-1)*6+k,b=i*6+k;
        hi.push(a,b,a+1,b,b+1,a+1);
      }
      rimA.push(new T.Vector3(x,top,-w));rimB.push(new T.Vector3(x,top,w));
    }
    const hull=this.own(new T.BufferGeometry());
    hull.setAttribute('position',new T.Float32BufferAttribute(hp,3));hull.setIndex(hi);hull.computeVertexNormals();
    const rims=[rimA,rimB].map(pts=>this.own(new T.TubeGeometry(new T.CatmullRomCurve3(pts),36,.028,6,false)));
    const sphere=this.own(new T.SphereGeometry(1,10,8));
    const archCurve=new T.CatmullRomCurve3([
      new T.Vector3(-1.25,-.28,0),new T.Vector3(-.9,.72,0),
      new T.Vector3(0,1.15,0),new T.Vector3(.9,.72,0),new T.Vector3(1.25,-.28,0)
    ]);
    const arch=this.own(new T.TubeGeometry(archCurve,32,.035,8,false));
    const cap=this.own(new T.CylinderGeometry(.13,.13,.045,12));
    for(let b=0;b<4;b++) {
      const boat=new T.Group();this.root.add(boat);
      boat.scale.set(1.24,1,1.16);
      if(this.space.models) {
        this.space.models.attach(boat,'dragon-boat',{
          x:0,y:-1.05,z:0,ry:Math.PI/2,scale:4.1,resources:this.owned,
          fallback:(ph)=>{
            ph.add(new T.Mesh(hull,wood));
            for(const rim of rims) ph.add(new T.Mesh(rim,this.goldMat));
            const dk=new T.Mesh(this.own(new T.BoxGeometry(2.45,.08,.82)),this.trimMat);
            dk.position.y=-.49;ph.add(dk);
          }
        });
        this.space.models.attach(boat,'red-paper-lantern',{
          x:0,y:.62,z:0,scale:.72,emissive:0x7a1a08,emissiveIntensity:.45,resources:this.owned
        });
        for(const lx of [-1.2,1.2]) {
          this.space.models.attach(boat,'white-lotus-flower',{
            x:lx,y:-.55,z:.38,scale:.55,emissive:0x6e2040,emissiveIntensity:.45,resources:this.owned
          });
        }
      } else {
        boat.add(new T.Mesh(hull,wood));
        for(const rim of rims) boat.add(new T.Mesh(rim,this.goldMat));
        const deck=new T.Mesh(this.own(new T.BoxGeometry(2.45,.08,.82)),this.trimMat);
        deck.position.y=-.49;boat.add(deck);
      }
      const flowers=new T.InstancedMesh(sphere,petals,6*6);
      const dummy=new T.Object3D();let n=0;
      for(let f=0;f<6;f++) {
        const x=(f-2.5)*.43,z=Math.sin(f*2)*.22,y=-.29+this.rand()*.12;
        const col=new T.Color([0xff7199,0xffcf68,0xffb3c8,0xfff0a6][(f+b)%4]);
        for(let p=0;p<6;p++) {
          const a=p*TAU/6;
          dummy.position.set(x+Math.cos(a)*.1,y,z+Math.sin(a)*.1);
          dummy.rotation.set(Math.sin(a)*.65,0,-Math.cos(a)*.65);
          dummy.scale.set(.072,.19,.072);dummy.updateMatrix();
          flowers.setMatrixAt(n,dummy.matrix);flowers.setColorAt(n++,col);
        }
      }
      boat.add(flowers);
      boat.add(new T.Mesh(arch,this.goldMat));
      for(const x of [-.65,0,.65]) {
        const y=x===0?.84:.58;
        const paper=new T.Mesh(sphere,flame);paper.position.set(x,y,0);
        paper.scale.set(.13,.21,.13);boat.add(paper);
        const lid=new T.Mesh(cap,this.goldMat);lid.position.set(x,y+.19,0);boat.add(lid);
        const glow=new T.Sprite(halo);glow.position.copy(paper.position);
        glow.scale.set(1.15,1.15,1);boat.add(glow);
      }
      for(const x of [-1.55,1.55]) {
        const lamp=new T.Mesh(sphere,flame);lamp.position.set(x,-.26,0);lamp.scale.set(.12,.22,.12);boat.add(lamp);
        const glow=new T.Sprite(halo);glow.position.copy(lamp.position);glow.scale.set(1.35,1.35,1);boat.add(glow);
      }
      const leaves=new T.Mesh(sphere,leaf);leaves.scale.set(1.3,.09,.48);leaves.position.y=-.4;boat.add(leaves);
      // Vệt bọt sau lái: dải chữ V xoè rộng dần, mờ dần, trôi ngược theo dòng nước.
      const wakeMat=this.own(new T.MeshBasicMaterial({map:this.glow,color:0xcfeaf2,transparent:true,
        opacity:.34,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}));
      const wakes=[];
      for(const side of [-1,1]) {
        const strip=new T.Mesh(this.wakeGeo,wakeMat);strip.scale.set(1,1,side);boat.add(strip);
        wakes.push({mesh:strip,side});
      }
      boat.userData.wakes=wakes;
      const oars=[];
      for(const side of [-1,1]) for(let oi=-1;oi<=1;oi+=2) {
        const oar=new T.Mesh(this.own(new T.BoxGeometry(.05,.48,.12)),wood);
        oar.position.set(oi*.55,-.65,side*.62);oar.rotation.x=side*.38;boat.add(oar);
        oars.push({oar,side,oi});
      }
      this.boats.push({group:boat,oars,x:-34+b*17,z:-12+b*6.6,speed:2.45+b*.45});
    }
  }
  greeting(message,fontSize,pointScale) {
    const T=this.T,c=document.createElement('canvas');c.width=1024;c.height=180;
    const x=c.getContext('2d');x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';
    x.font='600 '+fontSize+'px "Noto Serif", Georgia, serif';x.fillText(message,512,90,990);
    const data=x.getImageData(0,0,1024,180).data,pos=[];
    for(let y=0;y<180;y+=3) for(let k=0;k<1024;k+=3) {
      if(data[(y*1024+k)*4+3]>150) pos.push((k-512)*pointScale,(90-y)*pointScale,0);
    }
    const geo=this.own(new T.BufferGeometry());
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    const mat=this.own(new T.PointsMaterial({color:message==='2027'?0xffd269:0xffd47d,
      size:message==='2027'?.42:.32,map:this.glow,transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,opacity:0}));
    const text=new T.Points(geo,mat);text.position.set(0,16.5,-27);this.root.add(text);return text;
  }
  launch(e) {
    const T=this.T,x=e.x*(this.space.camera.aspect<.8?.56:1);
    const group=new T.Group();this.root.add(group);
    const g=new T.BufferGeometry(),p=new Float32Array(18*3),col=new Float32Array(18*3);
    for(let j=0;j<18;j++) {
      const a=(1-j/18)**1.8;col.set([a,a*.52,a*.16],j*3);
    }
    g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('color',new T.BufferAttribute(col,3));
    const mat=new T.LineBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
    const line=new T.Line(g,mat);line.frustumCulled=false;group.add(line);
    const sm=new T.SpriteMaterial({map:this.glow,color:0xffce77,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
    const head=new T.Sprite(sm);head.scale.set(1.35,1.35,1);group.add(head);
    const trailMat=new T.SpriteMaterial({map:this.smokeMap,color:0xc5a9a3,transparent:true,opacity:.24,depthWrite:false});
    const trail=[];
    for(let i=0;i<7;i++){const p=new T.Sprite(trailMat);group.add(p);trail.push(p);}
    this.rockets.push({group,line,head,trail,start:e.start,rise:e.rise,x,y:e.y,z:e.z,event:e,
      dispose:()=>{g.dispose();mat.dispose();sm.dispose();trailMat.dispose();}});
    this.audio.launch?.(x/25);
  }
  explode(e,x) {
    const T=this.T,n=[1100,1900,2600][this.space.quality],lags=7,count=n*lags;
    const vel=new Float32Array(count*3),seed=new Float32Array(count),lag=new Float32Array(count),
      layer=new Float32Array(count),crack=new Float32Array(count);
    const qEuler=new T.Euler(e.tilt||0,(this.rand()-.5)*.8,0);
    const vTmp=new T.Vector3();
    const spread=.92+(e.scale||1.28)*.3;
    for(let i=0;i<n;i++) {
      const a=i*2.39996323,y=1-2*(i+.5)/n,r=Math.sqrt(1-y*y);
      let vx=Math.cos(a)*r,vy=y,vz=Math.sin(a)*r,isInner=0,isCrack=0;
      if(e.kind===0&&i>n*.68) {
        isInner=1;vx*=.48;vy*=.48;vz*=.48;
      } else if(e.kind===1) {
        const ringTwo=i>n*.58,q=i*TAU/(ringTwo?n*.42:n*.58),rad=ringTwo?.54:1.05;
        isInner=ringTwo?1:0;isCrack=ringTwo?1:0;
        vTmp.set(Math.cos(q)*rad,(this.rand()-.5)*.10,Math.sin(q)*rad).applyEuler(qEuler);
        vx=vTmp.x;vy=vTmp.y;vz=vTmp.z;
      } else if(e.kind===2) {
        const q=i*TAU/n;
        vx=Math.pow(Math.sin(q),3);
        vy=(13*Math.cos(q)-5*Math.cos(2*q)-2*Math.cos(3*q)-Math.cos(4*q))/16;
        vz=(this.rand()-.5)*.28;
        isInner=i%4===0?1:0;
      } else if(e.kind===4) {
        const q=i*TAU/n,petal=.62+.38*Math.abs(Math.cos(q*5));
        vTmp.set(Math.cos(q)*petal,Math.sin(q)*petal,(this.rand()-.5)*.32).applyEuler(qEuler);
        vx=vTmp.x;vy=vTmp.y;vz=vTmp.z;
        isInner=i>n*.72?1:0;isCrack=i%6===0?1:0;
      } else if(e.kind===5) {
        const branch=i%12,ba=branch*TAU/12,be=(branch%3-1)*.45;
        vx=Math.cos(ba)*Math.cos(be)+(this.rand()-.5)*.24;
        vy=Math.sin(be)+.25+(this.rand()-.5)*.24;
        vz=Math.sin(ba)*Math.cos(be)+(this.rand()-.5)*.24;
        isInner=i%3===0?1:0;isCrack=i%5===0?1:0;
      }
      if(!isCrack&&this.rand()<.1)isCrack=1;
      // Lớp vỏ trong cháy chậm hơn một nhịp -> pháo nổ hai tầng như ngoài đời.
      const delay=isInner?.32+this.rand()*.12:0;
      const baseSpeed=(e.kind===3?19.5:27.5)*(e.scale||1.45)*(isInner?.58:1);
      const speed=baseSpeed*(.76+this.rand()*.38),s=this.rand();
      for(let j=0;j<lags;j++) {
        const k=i*lags+j;vel.set([vx*speed,vy*speed,vz*speed],k*3);
        seed[k]=s;lag[k]=j*.038+delay;layer[k]=isInner;crack[k]=isCrack;
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(vel,3));
    geo.setAttribute('aSeed',new T.BufferAttribute(seed,1));
    geo.setAttribute('aLag',new T.BufferAttribute(lag,1));
    geo.setAttribute('aLayer',new T.BufferAttribute(layer,1));
    geo.setAttribute('aKind',new T.BufferAttribute(crack,1));
    const mat=this.fireMaterial.clone(),life=e.kind===3?4.6:3.9;
    mat.uniforms.uLife.value=life;mat.uniforms.uTint.value.setHex(e.tint);
    mat.uniforms.uCoreTint.value.setHex(e.coreTint||0xffe48f);
    mat.uniforms.uKind.value=e.kind;mat.uniforms.uRatio.value=this.space.renderer.getPixelRatio();
    mat.uniforms.uSpread.value=spread;
    mat.uniforms.uWind.value.set(.34+this.rand()*.26,(this.rand()-.5)*.22);
    const pts=new T.Points(geo,mat);pts.position.set(x,e.y,e.z);pts.frustumCulled=false;this.root.add(pts);
    this.dynamic.push({object:pts,start:e.start+e.rise,life:life*1.12+.6,dispose:()=>{geo.dispose();mat.dispose();}});
    // Tia phóng nổ 3D rực sáng (starburst rays) văng tung tóe ngay khoảnh khắc đùng đoàng.
    const rayN=this.space.quality===0?110:210,rDir=new Float32Array(rayN*6),rEnd=new Float32Array(rayN*2),rSeed=new Float32Array(rayN*2);
    for(let i=0;i<rayN;i++) {
      const ra=i*2.399963,ry=1-2*(i+.5)/rayN,rr=Math.sqrt(1-ry*ry),rs=(19+this.rand()*16)*(e.scale||1.55);
      const vx=Math.cos(ra)*rr*rs,vy=ry*rs,vz=Math.sin(ra)*rr*rs,sd=this.rand();
      for(let end=0;end<2;end++) {
        rDir.set([vx,vy,vz],(i*2+end)*3);rEnd[i*2+end]=end;rSeed[i*2+end]=sd;
      }
    }
    const rayGeo=new T.BufferGeometry();
    rayGeo.setAttribute('position',new T.BufferAttribute(new Float32Array(rayN*6),3));
    rayGeo.setAttribute('aDir',new T.BufferAttribute(rDir,3));
    rayGeo.setAttribute('aEnd',new T.BufferAttribute(rEnd,1));
    rayGeo.setAttribute('aSeed',new T.BufferAttribute(rSeed,1));
    const rMat=this.rayShaderMat.clone();
    rMat.uniforms.uTint.value.setHex(e.tint);rMat.uniforms.uCoreTint.value.setHex(e.coreTint||0xffe48f);
    rMat.uniforms.uSpread.value=spread;
    const rays=new T.LineSegments(rayGeo,rMat);rays.position.set(x,e.y,e.z);rays.frustumCulled=false;this.root.add(rays);
    this.dynamic.push({object:rays,start:e.start+e.rise,life:1.15,dispose:()=>{rayGeo.dispose();rMat.dispose();}});
    // Vòng xung kích: quầng sáng xòe ra ngay khoảnh khắc nổ, rồi tan trong 0.35s.
    this.shockwaves??=[];
    this.shockGeo??=this.own(new T.RingGeometry(.62,1,64));
    const shockMat=new T.MeshBasicMaterial({color:0xfff4d6,transparent:true,opacity:.5,
      blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
    const shock=new T.Mesh(this.shockGeo,shockMat);
    shock.position.set(x,e.y,e.z);shock.lookAt(this.space.camera.position);this.root.add(shock);
    this.shockwaves.push({object:shock,start:e.start+e.rise,base:2.6*(e.scale||1.28),dispose:()=>shockMat.dispose()});
    const flashMat=new T.SpriteMaterial({map:this.glow,color:e.tint,transparent:true,
      blending:T.AdditiveBlending,depthWrite:false});
    const flash=new T.Sprite(flashMat);flash.position.set(x,e.y,e.z);this.root.add(flash);
    this.flashes.push({object:flash,start:e.start+e.rise,dispose:()=>flashMat.dispose()});
    for(let j=0;j<(this.space.quality>0?20:7);j++) {
      const tint=new T.Color(0x9b8399).lerp(new T.Color(e.tint),.28);
      const sm=new T.SpriteMaterial({map:this.smokeMap,color:tint,rotation:this.rand()*TAU,transparent:true,opacity:.24,depthWrite:false});
      const puff=new T.Sprite(sm);puff.position.set(x+(this.rand()-.5)*13,e.y+(this.rand()-.5)*7,e.z-1);
      this.root.add(puff);this.smoke.push({object:puff,start:e.start+e.rise,
        dx:.38+(this.rand()-.5)*.45,dy:.15+this.rand()*.16,phase:this.rand()*TAU,dispose:()=>sm.dispose()});
    }
    this.audio.firework(Math.hypot(x,e.y-4,e.z-22),x/25);
    const light=this.burstLights[this.lightIndex++%this.burstLights.length];
    light.position.set(x,e.y,e.z);light.color.setHex(e.tint);light.intensity=340;
    light.userData.start=e.start+e.rise;
    this.lastBurst=e.start+e.rise;
  }
  resize() {
    const c=this.space.camera;
    c.fov=c.aspect<.8?58:50;c.updateProjectionMatrix();
  }
  update(t,dt,reduced) {
    const T=this.T,c=this.space.camera;
    this.lightIndex??=0;
    const progress=smooth(t/RIVER_DURATION),motion=reduced?0:1;
    const portrait=c.aspect<.8;
    c.position.set(motion*(-4+8*progress),4.6+motion*Math.sin(progress*Math.PI)*1.25,
      (portrait?36:22)+motion*(2.8*Math.cos(progress*Math.PI*2)));
    const shock=clamp(1-(t-(this.lastBurst??-99))/.3);
    if(motion&&shock>0) {
      c.position.x+=Math.sin(t*48)*.035*shock;
      c.position.y+=Math.cos(t*41)*.025*shock;
    }
    c.lookAt(0,4.3,-27);
    this.waterMesh.material.uniforms.uTime.value=reduced?0:t;
    this.cityTime.value=t;
    this.animateCrowd(t,motion);
    if(this.flowMesh) {
      const dummy=new T.Object3D(),tmFlow=motion?t:0;
      this.flowSeeds.forEach((f,i)=>{
        const x=((f.x+tmFlow*f.speed+36)%72)-36;
        const y=-1+riverWave(x,f.z,tmFlow)+.06;
        dummy.position.set(x,y,f.z);
        dummy.rotation.set(-Math.PI/2,0,Math.sin(tmFlow+f.phase)*.06);
        dummy.scale.set(f.scale,1,1);dummy.updateMatrix();this.flowMesh.setMatrixAt(i,dummy.matrix);
      });
      this.flowMesh.instanceMatrix.needsUpdate=true;
    }
    if(this.riverLotuses) {
      const tmLot=motion?t:0;
      this.riverLotuses.forEach(l=>{
        const x=((l.x+tmLot*l.speed+36)%72)-36;
        const y=-1+riverWave(x,l.z,tmLot)+.04;
        l.g.position.set(x,y,l.z+Math.sin(tmLot*.6+l.phase)*.22);
        l.g.rotation.y=tmLot*.25+l.phase;
      });
    }
    while(this.nextEvent<this.events.length&&t>=this.events[this.nextEvent].start)
      this.launch(this.events[this.nextEvent++]);
    for(let i=this.rockets.length-1;i>=0;i--) {
      const r=this.rockets[i],p=clamp((t-r.start)/r.rise);
      const attr=r.line.geometry.attributes.position;
      const point=q=>new T.Vector3(r.x*(.7+.3*q),-1+(r.y+1)*q,r.z);
      for(let j=0;j<18;j++) {
        const v=point(Math.max(0,p-j*.012));attr.setXYZ(j,v.x,v.y,v.z);
      }
      attr.needsUpdate=true;r.head.position.copy(point(p));
      r.trail.forEach((s,j)=>{
        const q=Math.max(0,p-(j+1)*.035),v=point(q);
        s.visible=p>(j+1)*.035;s.position.copy(v);
        s.position.x+=Math.sin(t*1.7+j)*j*.065;
        s.scale.setScalar(.38+j*.22);
      });
      if(p>=1) {
        this.explode(r.event,r.x);this.root.remove(r.group);r.dispose();this.rockets.splice(i,1);
      }
    }
    for(let i=this.dynamic.length-1;i>=0;i--) {
      const d=this.dynamic[i],age=t-d.start;
      if(age>d.life) {
        this.root.remove(d.object);d.dispose();this.dynamic.splice(i,1);continue;
      }
      d.object.material.uniforms.uAge.value=age;
    }
    for(let i=this.smoke.length-1;i>=0;i--) {
      const s=this.smoke[i],age=t-s.start,p=clamp(age/4.8);
      if(p>=1) {this.root.remove(s.object);s.dispose();this.smoke.splice(i,1);continue;}
      s.object.scale.setScalar(3.1+p*9.5);s.object.position.x+=dt*(s.dx+Math.sin(t*.72+s.phase)*.05);
      s.object.position.y+=dt*s.dy;s.object.material.opacity=.21*(1-p);
    }
    for(let i=this.flashes.length-1;i>=0;i--) {
      const f=this.flashes[i],age=t-f.start,p=clamp(age/.42);
      if(p>=1) {this.root.remove(f.object);f.dispose();this.flashes.splice(i,1);continue;}
      f.object.scale.setScalar(4.5+p*11);f.object.material.opacity=(1-p)**2*.95;
    }
    // Vòng xung kích xoè nhanh rồi tan, luôn xoay về phía máy quay.
    for(let i=(this.shockwaves||[]).length-1;i>=0;i--) {
      const s=this.shockwaves[i],age=t-s.start,p=clamp(age/.38);
      if(p>=1) {this.root.remove(s.object);s.dispose();this.shockwaves.splice(i,1);continue;}
      const k=1-Math.pow(1-p,3);
      s.object.scale.setScalar(s.base*(.25+k*2.6));
      s.object.material.opacity=.55*(1-p)*(1-p);
      s.object.lookAt(c.position);
    }
    for(const l of this.burstLights) {
      const age=t-(l.userData.start??-99);
      l.intensity=age>=0&&age<.85?340*Math.pow(1-age/.85,2):0;
    }
    const tm=motion?t:0;
    for(const b of this.boats) {
      const limit=portrait?26:48,rawX=(b.x+tm*b.speed)*(portrait?.62:1);
      const bx=((rawX+limit)%(limit*2))-limit;
      const ph=b.z*1.7+b.speed*2,{dx,dz}=riverSlope(bx,b.z,tm);
      // Thân thuyền có quán tính: lăn/chúi/dâng trễ hơn mặt nước nên trông như đang nổi thật.
      b.roll??=0;b.pitch??=0;b.heave??=0;
      const k=Math.min(1,dt*6);
      b.roll+=(dx*.95-b.roll)*k;b.pitch+=(-dz*.86-b.pitch)*k;
      b.heave+=(riverWave(bx,b.z,tm)-b.heave)*Math.min(1,dt*7.5);
      const stroke=Math.sin(tm*3.2+ph),kick=Math.max(0,Math.sin(tm*3.2+ph+.5));
      b.group.position.set(bx,b.heave-.02+kick*.018,b.z+Math.sin(tm*.4+ph)*.55);
      b.group.rotation.set(motion?b.pitch:0,motion?dx*.2+Math.sin(tm*.5+ph)*.05:0,motion?b.roll:0);
      if(b.oars) for(const o of b.oars) {
        const s=stroke*o.side;
        o.oar.rotation.set(o.side*.34+s*.3,0,s*.42);
        o.oar.position.y=-.65-Math.abs(s)*.06;
      }
      // Vệt bọt dài ra & đậm hơn khi chèo mạnh, rung nhẹ theo sóng.
      const wk=b.group.userData?.wakes;
      if(wk) for(const w of wk) {
        const flow=motion?(.8+.35*Math.abs(stroke)+b.speed*.04):.4;
        w.mesh.scale.set(flow,1,w.side*(.9+.2*Math.sin(tm*2.6+ph)));
        w.mesh.material.opacity=.22+.16*motion*Math.abs(stroke);
      }
    }
    const txt=smooth((t-13)/1.2)*(1-smooth((t-19)/1.4));
    this.text.material.opacity=txt;
    this.text.visible=txt>.005;
    const year=smooth((t-19.2)/1.0)*(1-smooth((t-25.0)/1.0));
    this.year.material.opacity=year;this.year.visible=year>.005;
    this.dynamic.forEach(d=>d.object.visible=!reduced);
  }
  finish() {
    this.nextEvent=this.events.length;
    this.clearEffects();
  }
  clearEffects() {
    for(const r of this.rockets){this.root.remove(r.group);r.dispose();}
    for(const d of this.dynamic){this.root.remove(d.object);d.dispose();}
    for(const s of this.smoke){this.root.remove(s.object);s.dispose();}
    for(const f of this.flashes){this.root.remove(f.object);f.dispose();}
    for(const s of (this.shockwaves||[])){this.root.remove(s.object);s.dispose();}
    this.rockets=[];this.dynamic=[];this.smoke=[];this.flashes=[];this.shockwaves=[];
  }
  dispose() {
    this.clearEffects();
    this.space.scene.remove(this.root);
    this.space.scene.background=this.oldBackground;this.space.scene.fog=this.oldFog;
    this.space.scene.environment=this.oldEnvironment;
    this.space.renderer.shadowMap.enabled=this.oldShadow;
    this.space.renderer.shadowMap.type=this.oldShadowType;
    this.space.renderer.shadowMap.autoUpdate=this.oldShadowAuto;
    this.space.renderer.shadowMap.needsUpdate=true;
    this.space.camera.fov=this.oldFov;this.space.camera.updateProjectionMatrix();
    this.space.stars.visible=true;
    this.waterMesh?.dispose();
    this.envTarget?.dispose();this.moon?.shadow?.dispose();
    for(const item of this.owned) item.dispose?.();
  }
  adapt() {
    const size=[256,384,640][this.space.quality],target=this.waterMesh.getRenderTarget();
    if(target.width!==size) target.setSize(size,size);
    if(this.space.quality===0) this.space.renderer.shadowMap.enabled=false;
  }
}

// Bản Canvas dùng khi WebGL hoặc tiện ích Three.js không sẵn sàng.
export class RiverCanvas {
  constructor(audio) {
    this.audio=audio;this.seed=73027;
    this.rand=()=>{this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;};
    this.events=eventsFor(this.rand);this.next=0;this.active=[];
    this.canvas=document.createElement('canvas');this.canvas.id='river-flat';
    document.getElementById('sky').after(this.canvas);
    this.city=document.createElement('canvas');this.sky=document.createElement('canvas');
    this.mirror=document.createElement('canvas');
    this.buildings=[];
    for(let x=0;x<1;) {
      const w=.026+this.rand()*.034,h=.055+this.rand()*.19;
      this.buildings.push({x,w,h,seed:this.rand()});x+=w+.004;
    }
    this.resize();
  }
  resize() {
    const r=Math.min(devicePixelRatio||1,1.25);
    this.w=this.canvas.width=Math.round(innerWidth*r);
    this.h=this.canvas.height=Math.round(innerHeight*r);
    this.city.width=this.sky.width=this.w;this.city.height=this.sky.height=this.h;
    this.horizon=this.h*.61;
    this.mirror.width=this.w;this.mirror.height=Math.ceil(this.horizon);
    this.cityDrawn=false;
    const c=this.sky.getContext('2d'),g=c.createLinearGradient(0,0,0,this.h);
    [[0,'#030817'],[.32,'#111b37'],[.57,'#46344f'],[.63,'#57414d'],[1,'#071c2a']]
      .forEach(([p,col])=>g.addColorStop(p,col));
    c.fillStyle=g;c.fillRect(0,0,this.w,this.h);
    for(let i=0;i<700;i++) {
      c.fillStyle='rgba(211,226,255,'+(.15+this.rand()*.6)+')';
      c.fillRect(this.rand()*this.w,this.rand()*this.horizon*.78,1,1);
    }
  }
  drawCity(t) {
    const c=this.city.getContext('2d'),w=this.w,h=this.h,Y=this.horizon;
    c.clearRect(0,0,w,h);
    const buildings=[...this.buildings,{x:.465,w:.07,h:.33,seed:.4}];
    for(const b of buildings) {
      const x=b.x*w,bw=b.w*w,bh=b.h*h,y=Y-bh;
      const g=c.createLinearGradient(x,y,x+bw,Y);
      g.addColorStop(0,'#344458');g.addColorStop(1,'#142232');
      c.fillStyle=g;c.fillRect(x,y,bw,bh);
      c.fillStyle='#536075';c.fillRect(x-1,y,bw+2,Math.max(1,h*.002));
      for(let row=0;row<Math.floor(bh/Math.max(5,h*.012));row++) for(let k=0;k<3;k++) {
        const v=Math.abs(Math.sin(b.seed*81+row*13+k*19));
        if(v<.16) continue;
        c.globalAlpha=.05+.95*smooth((t-b.x*3-v*1.5)/1.1);
        c.fillStyle=v>.75?'#85d5ff':'#ffd17b';
        c.fillRect(x+bw*(.13+k*.27),Y-5-row*Math.max(5,h*.012),bw*.14,Math.max(1,h*.004));
      }
      c.globalAlpha=1;
    }
    c.fillStyle='#293747';c.fillRect(0,Y,w,h*.012);
    c.fillStyle='#eab35f';c.fillRect(0,Y,w,Math.max(1,h*.002));
    for(let x=0;x<w;x+=w/45) {
      c.fillStyle='#ffd684';c.beginPath();c.arc(x,Y-h*.008,Math.max(1,h*.0025),0,TAU);c.fill();
    }
  }
  update(t,dt,reduced) {
    const c=this.canvas.getContext('2d'),w=this.w,h=this.h,Y=this.horizon;
    if(t<6.5||!this.cityDrawn) {this.drawCity(t);this.cityDrawn=t>=6.5;}
    c.globalAlpha=1;c.globalCompositeOperation='source-over';c.drawImage(this.sky,0,0);c.drawImage(this.city,0,0);
    const people=w<600?16:28;
    for(let i=0;i<people;i++) {
      const lane=i%14,x=w*(.27+lane*.035),start=.2+(i%12)*.19;
      const p=smooth((t-start)/2.8),y=Y-h*.012+p*h*.035,step=reduced?0:Math.sin(t*7.4+i*2.4)*3.5*(1-p);
      c.save();c.globalAlpha=.25+.75*smooth((t-start)/.65);c.strokeStyle=i%3?'#171a26':'#29232b';
      c.fillStyle=['#2c2630','#293342','#3b2c2b','#28362f'][i%4];c.lineWidth=Math.max(1,w*.0016);
      c.beginPath();c.arc(x,y-h*.012,Math.max(1.8,Math.min(w,h)*.004),0,TAU);c.fill();
      c.beginPath();c.moveTo(x,y-h*.006);c.lineTo(x,y+h*.009);c.stroke();
      const wave=p>.8&&!reduced?Math.sin(t*3.7+i*2.4)*2.5:0;
      c.beginPath();c.moveTo(x,y+h*.002);c.lineTo(x-w*.008+step,y+h*.023);c.moveTo(x,y+h*.002);c.lineTo(x+w*.008+step,y+h*.023);c.stroke();
      c.beginPath();c.moveTo(x,y);c.lineTo(x-w*.009,y+h*.007);c.moveTo(x,y);c.lineTo(x+w*.009,y+h*.007-wave);c.stroke();
      c.restore();
    }
    while(this.next<this.events.length&&t>=this.events[this.next].start) {
      const e=this.events[this.next++];this.active.push(e);
    }
    const bursts=[];
    for(const e of this.active) {
      const age=t-e.start-e.rise;
      if(!e.sounded&&age>=0) {
        e.sounded=true;if(age<.3) this.audio.firework(55,e.x/25);
      }
      if(age>3.6) continue;
      bursts.push(e);
      const x=w*(.5+e.x/90),y=Y-h*(e.y/75);
      const color='#'+e.tint.toString(16).padStart(6,'0');
      c.save();c.globalCompositeOperation='lighter';c.strokeStyle=color;c.fillStyle=color;
      if(age<0) {
        const p=clamp((t-e.start)/e.rise);
        c.lineWidth=Math.max(1,h*.002);c.beginPath();c.moveTo(x,Y);c.lineTo(x,Y+(y-Y)*p);c.stroke();
      } else if(!reduced) {
        const p=clamp(age/3.2),travel=(1-Math.exp(-.42*age))/.42;
        c.globalAlpha=1-smooth((p-.35)/.65);
        for(let i=0;i<220;i++) {
          const a=i*2.399963,rad=Math.sqrt((i+.5)/220),v=7+Math.sin(i*47)*1.7;
          let vx=Math.cos(a)*rad,vy=Math.sin(a)*rad;
          if(e.kind===1){vx=Math.cos(i*TAU/220);vy=Math.sin(i*TAU/220);}
          if(e.kind===2) {
            const q=i*TAU/220;vx=Math.pow(Math.sin(q),3);
            vy=(13*Math.cos(q)-5*Math.cos(2*q)-2*Math.cos(3*q)-Math.cos(4*q))/16;
          }
          if(e.kind===4) {const q=i*TAU/220,p=.62+.38*Math.abs(Math.cos(q*5));vx=Math.cos(q)*p;vy=Math.sin(q)*p;}
          const px=x+vx*v*travel*w/90,py=y-vy*v*travel*h/75+age*age*h*.019;
          c.beginPath();c.arc(px,py,Math.max(1,h*.002*(1-p*.5)),0,TAU);c.fill();
        }
      } else if(age<1.5) {
        c.globalAlpha=.6;c.beginPath();c.arc(x,y,h*.035,0,TAU);c.stroke();
      }
      c.restore();
    }
    this.active=bursts;
    if(t>16&&t<25) {
      c.save();c.globalAlpha=smooth((t-16)/1.4)*(1-smooth((t-23)/1.8));
      c.textAlign='center';c.font='500 '+Math.min(w*.065,h*.06)+'px "Noto Serif", Georgia, serif';
      c.fillStyle='#ffdb82';c.shadowColor='#ff9b36';c.shadowBlur=12;c.fillText('Chúc Mừng Năm Mới',w/2,Y-h*.19);c.restore();
    }
    if(t>23.2&&t<32) {
      c.save();c.globalAlpha=smooth((t-23.2)/1.1)*(1-smooth((t-31.2)/1.1));
      c.textAlign='center';c.textBaseline='middle';c.font='700 '+Math.min(w*.30,h*.24)+'px "Noto Serif", Georgia, serif';
      c.lineWidth=Math.max(2,h*.005);c.strokeStyle='#6a3b29';c.fillStyle='#ffe39a';c.shadowColor='#ffad3d';c.shadowBlur=Math.max(12,h*.055);
      c.strokeText('2027',w/2,Y-h*.25);c.fillText('2027',w/2,Y-h*.25);c.restore();
    }
    // Lấy ảnh nửa trên làm phản chiếu rồi dịch từng dải theo sóng.
    const copy=this.mirror,mc=copy.getContext('2d');
    mc.clearRect(0,0,w,copy.height);mc.drawImage(this.canvas,0,0);
    c.fillStyle='#102637';c.fillRect(0,Y,w,h-Y);
    c.save();c.globalAlpha=.53;
    for(let dy=0;dy<h-Y;dy+=4) {
      const sy=Math.max(0,Y-dy-4),off=Math.sin(dy*.12+t*1.4)*dy*.026;
      c.drawImage(copy,0,sy,w,4,off,Y+dy,w,4);
    }
    c.restore();
    for(let b=0;b<4;b++) {
      const x=(((.16+b*.24+t*(reduced?0:.006+b*.001))+1)%1)*w,y=Y+h*(.035+b*.062);
      const s=w*.055;
      c.fillStyle='#693820';c.beginPath();c.moveTo(x-s,y);c.quadraticCurveTo(x,y+h*.018,x+s,y);
      c.quadraticCurveTo(x,y+h*.035,x-s,y);c.fill();
      for(let j=-2;j<=2;j++) {
        c.fillStyle=j%2?'#ff9eb9':'#ffd477';c.beginPath();c.arc(x+j*s*.29,y-h*.007,Math.max(2,w*.005),0,TAU);c.fill();
      }
    }
  }
  finish(){this.next=this.events.length;this.active=[];}
  dispose(){this.canvas.remove();}
}
