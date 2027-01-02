import {RACE_GATES,RACE_LOGS,RACE_LENGTH} from './festival-state.js';
import {driftingMist} from './festival-effects.js';
import {riverWave} from './river.js';
const TAU=Math.PI*2;
const raceWaterShader={
  name:'RaceRiverReflection',
  uniforms:{tDiffuse:{value:null},color:{value:null},textureMatrix:{value:null},uTime:{value:0},uTravel:{value:0},uBoost:{value:0}},
  vertexShader:[
    'uniform mat4 textureMatrix; uniform float uTime,uTravel;',
    'varying vec4 vReflect; varying vec3 vWorld; varying float vCrest;',
    'void main(){',
    'vec3 p=position;',
    'vec4 wp=modelMatrix*vec4(p,1.0);',
    'float zFlow=wp.z-uTravel;',
    'float w1=sin(zFlow*.24+uTime*2.6+wp.x*.18)*.15;',
    'float w2=cos(zFlow*.48+uTime*3.4-wp.x*.25)*.08;',
    'float w3=sin(wp.x*.52-uTime*1.8+zFlow*.15)*.05;',
    'float h=w1+w2+w3;',
    'p.z+=h; vCrest=h;',
    'vReflect=textureMatrix*vec4(p,1.0);',
    'vWorld=(modelMatrix*vec4(p,1.0)).xyz;',
    'gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);',
    '}'
  ].join('\n'),
  fragmentShader:[
    'uniform sampler2D tDiffuse; uniform vec3 color; uniform float uTime,uTravel,uBoost;',
    'varying vec4 vReflect; varying vec3 vWorld; varying float vCrest;',
    'void main(){',
    'vec2 p=vWorld.xz; float t=uTime;',
    'float zFlow=p.y-uTravel;',
    'float a=sin(p.x*1.8+zFlow*2.4+t*3.2);',
    'float b=sin(p.x*4.1-zFlow*3.1+t*2.8);',
    'float c=sin(zFlow*.65+t*2.2+p.x*.9);',
    'float d=cos(p.x*6.5+zFlow*5.2+t*4.0);',
    'float caustic=pow(max(0.0,sin(p.x*3.2+zFlow*1.9+t*2.1)*cos(zFlow*2.6-p.x*2.4+t*1.7)),2.0);',
    'float dist=length(cameraPosition-vWorld);',
    'vec2 uv=vReflect.xy/vReflect.w;',
    'float fade=clamp(26.0/dist,.2,1.0);',
    'uv+=vec2(a*.0032+b*.0020+d*.0010,c*.0056+a*.0028)*fade;',
    'float valid=smoothstep(0.0,.035,uv.x)*smoothstep(0.0,.035,1.0-uv.x)*smoothstep(0.0,.035,uv.y)*smoothstep(0.0,.035,1.0-uv.y);',
    'vec3 reflection=texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;',
    'vec3 viewDir=normalize(cameraPosition-vWorld);',
    'float fres=pow(1.0-clamp(viewDir.y,0.0,1.0),1.75);',
    'float shallow=smoothstep(4.5,10.2,abs(p.x));',
    'vec3 deep=mix(vec3(.015,.088,.130),vec3(.035,.185,.205),shallow)*(1.0+.24*c+vCrest*1.85);',
    'vec3 refractCol=deep+vec3(.07,.24,.28)*caustic*(.45+.55*shallow);',
    'float currentBand=smoothstep(.82,.995,sin(p.x*4.2+sin(zFlow*.35)*.8)*sin(zFlow*.28+t*3.8));',
    'float shoreFoam=smoothstep(8.1,10.0,abs(p.x))*(.28+.22*sin(zFlow*1.9+t*3.4));',
    'float crestFoam=smoothstep(.10,.22,vCrest)*.18;',
    'float glint=pow(max(0.0,a*.38+b*.32+c*.3),7.0)*(.055+uBoost*.08);',
    'vec3 col=mix(refractCol,reflection,(.36+.54*fres)*valid);',
    'col+=vec3(.78,.94,.98)*(shoreFoam+crestFoam+currentBand*(.09+uBoost*.12));',
    'col+=vec3(1.0,.84,.48)*glint;',
    'gl_FragColor=vec4(col,1.0);',
    '#include <tonemapping_fragment>',
    '#include <colorspace_fragment>',
    '}'
  ].join('\n')
};
function raceWave(x,z,travel,t) {
  const zFlow=z-travel;
  return (
    Math.sin(zFlow*.24+t*2.6+x*.18)*.15+
    Math.cos(zFlow*.48+t*3.4-x*.25)*.08+
    Math.sin(x*.52-t*1.8+zFlow*.15)*.05
  );
}
export function buildRace(w) {
  const T=w.T,gold=w.mat(0xeab65e,{metalness:.68,roughness:.22});
  const red=w.mat(0xb62730,{roughness:.35}),wood=w.mat(0x754027,{roughness:.57});
  const leaf=w.mat(0x426e45),pink=w.mat(0xf09bb1,{emissive:0x381018});
  const glow=w.mat(0xffbf66,{emissive:0xff8a29,emissiveIntensity:1.5});
  const water=w.mesh(new T.PlaneGeometry(220,220),w.mat(0x133847,{metalness:.5,roughness:.3}),0,-1.65,-42);
  water.rotation.x=-Math.PI/2;w.reflectWater(-.985,-42,raceWaterShader);
  w.mesh(new T.SphereGeometry(2.5,32,18),w.basic(0xffd69a),-7,5,-60);
  for(let layer=0;layer<2;layer++) {
    const geo=w.own(new T.PlaneGeometry(90,18,72,8)),p=geo.attributes.position;
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),v=(p.getY(i)+9)/18;
      const ridge=5+Math.sin(x*.19+layer)*1.8+Math.sin(x*.43)*.8;
      p.setXYZ(i,x,-1+Math.sin(v*Math.PI)*ridge,-65-layer*14-v*18);
    }
    geo.computeVertexNormals();w.root.add(new T.Mesh(geo,w.mat(layer?0x857184:0x625f71,{side:T.DoubleSide})));
  }
  for(const side of [-1,1]) {
    w.box(w.root,w.mat(0x4e5542),side*15,-.75,-42,10,1.2,150);
    w.box(w.root,wood,side*10.15,-.58,-42,.18,.25,150);
  }
  const shore=[],flowers=[],lights=[],posts=[],railSegments=[],bankLanterns=[],bankLanternCaps=[],treeTrunks=[],treeBranches=[],treeCanopies=[],stoneLanterns=[];
  for(const side of [-1,1]) for(let i=0;i<110;i++) {
    const z=15-i*1.5,x=side*(11.1+w.rand()*3.4),y=-.12+w.rand()*.5;
    w.stamp(shore,x,y,z,.55,.35,.62,0,w.rand()*TAU,0,0x657b48);
    if(i%3===0) {
      w.stamp(flowers,x,y+.33,z,.18,.24,.18,0,0,0,i%6===0?0xffcf58:0xf1a2b6);
      w.stamp(lights,side*10.1,.15,z,.12,.22,.12,0,0,0,0xffc26b);
    }
    if(i%6===0) {
      w.stamp(stoneLanterns,side*10.75,.15,z,.20,.65,.20,0,0,0,0x857c74);
    }
    if(i%5===0) {
      const tx=side*(13.4+(i%2)*1.9),th=3.2+(i%3)*.9;
      w.stamp(treeTrunks,tx,th*.42-.5,z,.22,th,.22,0,0,side*.04,0x5a3824);
      const isBang=i%10===0;
      const tiers=isBang?3:2;
      for(let tier=0;tier<tiers;tier++) {
        const ty=th*(isBang?(.48+tier*.24):(.68+tier*.22));
        const reach=isBang?(2.25-tier*.48):(1.45-tier*.35);
        const col=isBang?[0x2e6d32,0x49883a,0x7aa042][tier]:(i%2?[0xff84aa,0xffb3c8][tier%2]:[0xffbd2e,0xffe06e][tier%2]);
        for(let bi=0;bi<(isBang?5:4);bi++) {
          const ba=bi*TAU/(isBang?5:4)+tier*.6+i*.4;
          const bx=tx+Math.cos(ba)*reach*.65,bz=z+Math.sin(ba)*reach*.65;
          w.stamp(treeBranches,tx+Math.cos(ba)*reach*.32,ty-.08,z+Math.sin(ba)*reach*.32,.08,reach*.72,.08,Math.sin(ba)*1.18,0,-Math.cos(ba)*1.18,0x67432a);
          w.stamp(treeCanopies,bx,ty+.18,bz,isBang?1.15-tier*.18:.88-tier*.14,isBang?.24:.32,isBang?1.02-tier*.16:.80-tier*.12,0,ba,0,col);
        }
        w.stamp(treeCanopies,tx,ty+.32,z,isBang?1.25-tier*.24:.92-tier*.16,.28,isBang?1.25-tier*.24:.92-tier*.16,0,w.rand()*TAU,0,col);
      }
    }
  }
  for(const side of [-1,1]) for(let i=0;i<55;i++) {
    const z=13-i*2.85;
    w.stamp(posts,side*10.23,.10,z,.09,.42,.09,0,0,0,0x9b6b3e);
    w.stamp(bankLanterns,side*10.23,.87,z,.17,.30,.17,0,0,0,[0xe65342,0xf18642,0xe85a53][i%3]);
    w.stamp(bankLanternCaps,side*10.23,1.06,z,.21,.075,.21,0,0,0,0xeab65e);
  }
  for(const side of [-1,1]) for(let i=0;i<40;i++) {
    const z=12-i*3.9;
    w.stamp(railSegments,side*10.23,.30,z,1,1,1,0,0,0,0x926943);
  }
  const banks=[
    [w.batch(w.root,new T.SphereGeometry(1,8,6),w.mat(0xffffff),shore),shore],
    [w.batch(w.root,new T.SphereGeometry(1,8,6),w.mat(0xffffff),flowers),flowers],
    [w.batch(w.root,new T.SphereGeometry(1,8,6),w.basic(0xffffff),lights),lights],
    [w.batch(w.root,new T.CylinderGeometry(.6,1,1,6),w.mat(0xffffff,{roughness:.82}),stoneLanterns),stoneLanterns],
    [w.batch(w.root,new T.CylinderGeometry(1,1,1,8),w.mat(0xffffff,{roughness:.74}),posts),posts],
    [w.batch(w.root,new T.BoxGeometry(.10,.12,3.9),w.mat(0xffffff,{roughness:.68}),railSegments),railSegments],
    [w.batch(w.root,new T.CylinderGeometry(1,1,1,8),w.mat(0xffffff,{emissive:0x761612,emissiveIntensity:.55}),bankLanterns),bankLanterns],
    [w.batch(w.root,new T.SphereGeometry(1,12,8),w.mat(0xffffff,{metalness:.56,roughness:.28}),bankLanternCaps),bankLanternCaps],
    [w.batch(w.root,new T.CylinderGeometry(.52,1,1,8),w.mat(0xffffff,{roughness:.88}),treeTrunks),treeTrunks],
    [w.batch(w.root,new T.CylinderGeometry(.55,1,1,6),w.mat(0xffffff,{roughness:.86}),treeBranches),treeBranches],
    [w.batch(w.root,new T.CylinderGeometry(.75,1,1,9),w.mat(0xffffff,{roughness:.66,emissive:0x1b1210,emissiveIntensity:.24}),treeCanopies),treeCanopies]
  ];
  const mist=driftingMist(w,Array.from({length:10},(_,i)=>[(i%2?1:-1)*9,.15,12-i*12,5,.85]));
  const streaks=w.own(new T.PlaneGeometry(.035,1.1)),streakMat=w.own(new T.MeshBasicMaterial({
    color:0xa5d8dc,transparent:true,opacity:.27,depthWrite:false,side:T.DoubleSide
  }));
  const streak=new T.InstancedMesh(streaks,streakMat,140),streakSeeds=[];
  w.root.add(streak);
  for(let i=0;i<140;i++)streakSeeds.push([(w.rand()-.5)*18,-w.rand()*100+14,.6+w.rand()*1.5]);
  const temp=new T.Object3D(),matrix=new T.Matrix4();
  const buoy=new T.Group();
  w.cone(buoy,red,0,-.78,0,.18,.27,.25,12);
  w.ball(buoy,glow,0,-.53,0,.11,.15,.11);
  const buoys=[];
  for(let d=-10;d<RACE_LENGTH+70;d+=14) for(const side of [-1,1]) {
    const b=buoy.clone();w.root.add(b);buoys.push({b,d,side});
  }
  const gates=[];
  for(const gate of [...RACE_GATES,{at:RACE_LENGTH,lane:0,finish:true}]) {
    const g=w.group(),r=1.42;
    for(const side of [-1,1]) {
      w.cone(g,red,side*r,.15,0,.11,.15,2.6,14);
      w.cone(g,gold,side*r,-.85,0,.22,.26,.22,14);
      w.ball(g,glow,side*r,1.48,0,.18,.26,.18);
      w.attachModel(g,'red-paper-lantern',{x:side*(r+.26),y:.95,z:0,scale:.42,emissive:0xff5518,emissiveIntensity:1.1});
    }
    w.tube(g,gold,[[-r,1.35,0],[-r*.7,1.88,0],[0,2.14,0],[r*.7,1.88,0],[r,1.35,0]],.11);
    w.ring(g,w.basic(gate.finish?0xffe578:0x6fe8ff,{transparent:true,opacity:.55}),0,.25,0,r*.88,.025,false);
    w.box(g,gate.finish?gold:red,0,1.98,0,1.35,.30,.15);
    const tex=w.label(gate.finish?'ĐÍCH · 2027':'CỔNG '+(gates.length+1),'#96282c','#ffe2a0',280,84);
    w.mesh(new T.PlaneGeometry(1.22,.29),w.basic(0xffffff,{map:tex,side:T.DoubleSide}),0,1.98,.09,g);
    gates.push({g,gate});
  }
  const logs=[];
  const log=new T.Group();
  const trunk=w.cone(log,wood,0,-.72,0,.26,.31,1.95,12);trunk.rotation.z=Math.PI/2;
  const stub=w.cone(log,wood,.25,-.54,.08,.07,.12,.45,8);stub.rotation.set(.4,0,-.5);
  const warnRing=w.ring(log,w.basic(0xff6b52,{transparent:true,opacity:.68}),0,-.88,0,1.12,.036,true);
  warnRing.name='warnRing';
  w.ring(log,w.basic(0xcbeff5,{transparent:true,opacity:.38}),0,-.90,0,1.28,.025,true);
  w.ball(log,leaf,-.42,-.50,.08,.18,.12,.16);w.ball(log,leaf,.35,-.48,-.05,.15,.11,.15);
  w.ball(log,leaf,-.08,-.50,-.12,.14,.09,.12);
  for(const side of [-1,1]) {
    const cap=w.cone(log,gold,side*.97,-.72,0,.21,.21,.035,12);cap.rotation.z=Math.PI/2;
  }
  for(const v of RACE_LOGS){const g=log.clone();w.root.add(g);logs.push({g,v});}
  const boat=w.group();
  const hull=w.mat(0x843d25,{roughness:.3,metalness:.15});
  const verts=[],idx=[],rimL=[],rimR=[];
  for(let i=0;i<=32;i++) {
    const u=i/32,z=1.35-u*3.0,width=.55*Math.pow(Math.sin(Math.PI*u),.72)+.008;
    const up=Math.pow(Math.abs(u*2-1),3)*.26;
    for(const [x,y] of [[-width,-.43+up],[-width*.72,-.75+up],[0,-.94+up],[width*.72,-.75+up],[width,-.43+up]])verts.push(x,y,z);
    if(i)for(let j=0;j<4;j++){const a=(i-1)*5+j,b=i*5+j;idx.push(a,b,a+1,b,b+1,a+1);}
    rimL.push([-width,-.43+up,z]);rimR.push([width,-.43+up,z]);
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(idx);geo.computeVertexNormals();
  w.attachModel(boat,'dragon-boat',{
    x:0,y:-1.02,z:.05,ry:Math.PI,scale:3.45,
    fallback:(ph)=>{
      w.mesh(geo,hull,0,0,0,ph);
      w.tube(ph,gold,rimL,.028);w.tube(ph,gold,rimR,.028);
      w.box(ph,wood,0,-.61,-.1,.77,.10,1.95);
    }
  });
  w.attachModel(boat,'red-paper-lantern',{x:0,y:.38,z:-1.05,scale:.42,emissive:0xff5a1c,emissiveIntensity:1.25});
  w.attachModel(boat,'white-lotus-flower',{x:0,y:-.34,z:-.75,scale:.48});
  w.box(boat,red,0,-.37,-.25,.55,.36,.85);
  // 2 thuyền rồng đối thủ quay đầu rồng hướng về phía trước (-Z) cùng cổng văn hoá bên bờ.
  w.attachModel(w.root,'khue-van-cac-pavilion',{x:-15.5,y:-.7,z:-46,scale:6.5,ry:.25});
  w.attachModel(w.root,'one-pillar-pagoda',{x:15.5,y:-.7,z:-52,scale:6.2,ry:-.3});
  const rivalBoats=[-1,1].map((side)=>{
    const rb=w.group();
    w.attachModel(rb,'dragon-boat',{x:0,y:-1.02,z:0,ry:Math.PI,scale:3.25});
    w.attachModel(rb,'red-paper-lantern',{x:0,y:.36,z:-.95,scale:.4,emissive:0xff7028,emissiveIntensity:1.1});
    return rb;
  });
  for(let i=0;i<9;i++) {
    const x=Math.sin(i*2.4)*.28,z=-.95+(i/9)*1.5,y=-.18+(i%3)*.07;
    w.ball(boat,leaf,x,y-.09,z,.15,.06,.15);
    for(let k=0;k<5;k++) {
      const a=k*TAU/5;
      const p=w.ball(boat,pink,x+Math.cos(a)*.065,y,z+Math.sin(a)*.065,.06,.11,.06);
      p.rotation.z=Math.cos(a)*.5;
    }
  }
  w.cone(boat,gold,0,-.06,.85,.07,.08,.75,10);
  w.ball(boat,glow,0,.32,.85,.13,.2,.13);
  for(const side of [-1,1]) for(const z of [.48,-.50]) {
    const lantern=w.group(boat);lantern.position.set(side*.43,-.30,z);
    w.cone(lantern,red,0,0,0,.10,.14,.22,8);
    w.ring(lantern,gold,0,.14,0,.12,.012,true);
    w.ball(lantern,glow,0,.02,.04,.045,.07,.045);
    w.cone(lantern,gold,0,-.16,0,.02,.012,.12,8);
  }
  const rower=w.group(boat);rower.position.set(0,-.15,.18);rower.rotation.y=Math.PI;
  const shirt=w.mat(0x287a79,{roughness:.64}),skin=w.mat(0xe6b28b,{roughness:.78});
  const hair=w.mat(0x39271f,{roughness:.82}),straw=w.mat(0xd9ae64,{roughness:.78});
  const rowerBody=w.group(rower);
  w.ball(rowerBody,shirt,0,-.16,0,.24,.31,.18);
  w.ball(rowerBody,red,0,.015,.14,.15,.06,.045);
  const rowerHead=w.group(rower);rowerHead.position.set(0,.16,.02);
  w.ball(rowerHead,skin,0,0,0,.17,.19,.15);
  w.ball(rowerHead,hair,0,.105,-.035,.165,.10,.14);
  for(const side of [-1,1]) {
    w.ball(rowerHead,hair,side*.175,.005,-.01,.035,.07,.045);
    w.ball(rowerHead,w.basic(0x2c211e),side*.067,.035,.145,.022,.028,.015);
    w.ball(rowerHead,w.basic(0xffffff),side*.062,.043,.157,.007,.008,.005);
  }
  w.ball(rowerHead,skin,0,-.018,.15,.025,.035,.024);
  w.tube(rowerHead,hair,[[-.045,-.085,.14],[0,-.102,.156],[.045,-.085,.14]],.009);
  w.cone(rowerHead,straw,0,.19,0,.02,.26,.17,18);
  w.ring(rowerHead,straw,0,.105,0,.25,.025,true);
  const rowerArms=[];
  for(const side of [-1,1]) {
    const arm=w.group(rower);arm.position.set(side*.18,-.12,.04);
    w.tube(arm,shirt,[[0,0,0],[side*.11,-.10,-.12],[side*.25,-.25,-.34]],.068);
    w.ball(arm,skin,side*.25,-.25,-.34,.075,.075,.075);
    rowerArms.push({arm,side});
  }
  const paddles=[];
  for(const side of [-1,1]) {
    const pivot=w.group(boat);pivot.position.set(side*.45,-.15,.15);paddles.push({pivot,side});
    const shaft=w.tube(pivot,wood,[[0,0,0],[side*.12,-.05,-.42],[side*.31,-.10,-.75]],.035);
    shaft.castShadow=true;
    const blade=w.mesh(new T.CapsuleGeometry(.09,.42,4,8),wood,side*.31,-.10,-.78,pivot);
    blade.rotation.x=Math.PI/2;blade.rotation.z=side*.22;
    w.ring(pivot,gold,side*.31,-.10,-.78,.10,.01,false);
  }
  const wakes=[];
  const foam=w.own(new T.LineBasicMaterial({color:0x9cd6dc,transparent:true,opacity:.5,depthWrite:false}));
  for(let i=0;i<6;i++) {
    const points=[];
    for(let j=0;j<=42;j++) {
      const a=j*TAU/42;points.push(new T.Vector3(Math.cos(a),0,Math.sin(a)*.38));
    }
    const line=new T.Line(w.own(new T.BufferGeometry().setFromPoints(points)),foam);
    w.root.add(line);wakes.push(line);
  }
  const boostAuraMat=w.basic(0xffcf48,{transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false});
  const boostAura=w.ring(boat,boostAuraMat,0,-.48,.12,1.12,.032,true);
  const sprayGeo=w.own(new T.BufferGeometry()),count=240,seed=[];
  sprayGeo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(count*3),3));
  for(let i=0;i<count;i++)seed.push([w.rand(),w.rand(),w.rand()]);
  const sprayMat=w.own(new T.PointsMaterial({color:0xd2f3f8,size:.075,transparent:true,opacity:.78,depthWrite:false}));
  const spray=new T.Points(sprayGeo,sprayMat);spray.frustumCulled=false;w.root.add(spray);
  // Hai giàn pháo hoa chào mừng ở vạch ĐÍCH 2027.
  const finishFxMat=w.own(new T.ShaderMaterial({
    uniforms:{uAge:{value:0},uColor:{value:new T.Color(0xffd05c)},uPixel:{value:1}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:[
      'attribute float aSeed;uniform float uAge,uPixel;varying float vA;',
      'void main(){float t=max(0.0,uAge);vec3 q=position*t*(.75+.35*aSeed);q.y-=2.4*t*t;',
      'vec4 mv=modelViewMatrix*vec4(q,1.0);gl_Position=projectionMatrix*mv;',
      'gl_PointSize=clamp((3.5+4.0*aSeed)*uPixel*16.0/max(3.0,-mv.z),2.0,18.0);',
      'vA=(1.0-smoothstep(.25,1.6,t))*.9;}'
    ].join('\n'),
    fragmentShader:[
      'uniform vec3 uColor;varying float vA;void main(){float r=length(gl_PointCoord-.5);',
      'gl_FragColor=vec4(uColor*1.65,exp(-r*r*22.0)*vA);',
      '#include <tonemapping_fragment>','#include <colorspace_fragment>','}'
    ].join('\n')
  }));
  const finishBursts=[-1,1].map(side=>{
    const bn=160,bv=new Float32Array(bn*3),bs=new Float32Array(bn);
    for(let i=0;i<bn;i++){
      const a=i*2.39996,yy=1-2*(i+.5)/bn,rr=Math.sqrt(1-yy*yy),sp=5.5+w.rand()*3.2;
      bv.set([Math.cos(a)*rr*sp,yy*sp+1.5,Math.sin(a)*rr*sp],i*3);bs[i]=w.rand();
    }
    const bg=w.own(new T.BufferGeometry());
    bg.setAttribute('position',new T.BufferAttribute(bv,3));
    bg.setAttribute('aSeed',new T.BufferAttribute(bs,1));
    const bm=w.own(finishFxMat.clone());
    const pts=new T.Points(bg,bm);pts.position.set(side*5.2,3.8,-10);pts.visible=false;pts.frustumCulled=false;w.root.add(pts);
    return {pts,bm,side};
  });
  w.raceActor={boat,rower,rowerHead,rowerArms,paddles};
  return (t,dt,s,m)=>{
    const r=s.race,x=r.lane*3.8,travel=r.distance;
    const impact=m&&r.slow>0?r.slow/1.5:0,boost=m&&r.boost>0?r.boost/1.6:0;
    mist(t,m);
    for(const [mesh,items] of banks) {
      items.forEach((v,i)=>{
        matrix.copy(v.matrix);
        const z=v.matrix.elements[14];
        matrix.elements[14]=((z+travel+150)%165)-150;
        mesh.setMatrixAt(i,matrix);
      });mesh.instanceMatrix.needsUpdate=true;
    }
    streakSeeds.forEach(([sx,sz,k],i)=>{
      temp.position.set(sx,-.975,((sz+travel+100)%114)-100);
      temp.rotation.set(-Math.PI/2,0,0);temp.scale.set(1,k*(1+boost*.8),1);temp.updateMatrix();streak.setMatrixAt(i,temp.matrix);
    });streak.instanceMatrix.needsUpdate=true;
    if(w.reflect){
      w.reflect.material.uniforms.uTime.value=m?t:0;
      if(w.reflect.material.uniforms.uTravel)w.reflect.material.uniforms.uTravel.value=travel;
      if(w.reflect.material.uniforms.uBoost)w.reflect.material.uniforms.uBoost.value=boost;
    }
    const wt=m?t:0;
    const wy=raceWave(x,0,travel,wt),wyF=raceWave(x,-1.2,travel,wt),wyR=raceWave(x+1.0,0,travel,wt);
    const wavePitch=Math.atan2(wy-wyF,1.2),waveRoll=Math.atan2(wy-wyR,1.0);
    const turn=r.target-r.lane;
    boat.position.set(x,wy*.88+.06,0);
    boat.rotation.x=(m?wavePitch*.72+Math.sin(t*24)*.13*impact-boost*.055:0);
    boat.rotation.z=(m?waveRoll*.62+turn*-.22+Math.sin(t*19)*.10*impact:0);
    boat.rotation.y=m?turn*-.19+Math.sin(t*2.6)*.035+Math.sin(t*21)*.09*impact:0;
    boostAuraMat.opacity=boost*.42;
    boostAura.scale.setScalar(.96+boost*.26+Math.sin(t*12)*.05);
    rowerBody.rotation.z=m?Math.sin(t*4.3)*.045+Math.sin(t*24)*.09*impact:0;
    const finishPose=r.finished ? .16 : 0;
    rowerHead.rotation.x=m?Math.sin(t*4.3)*.09-Math.sin(t*24)*.13*impact-finishPose:0;
    rowerHead.rotation.y=m?Math.sin(t*1.5)*.2:0;
    rowerHead.rotation.z=m?Math.sin(t*1.1)*.06+Math.sin(t*22)*.11*impact:0;
    rowerArms.forEach(({arm,side},i)=>{
      const stroke=Math.sin(t*4.3+i*Math.PI);
      arm.rotation.x=m?stroke*.38:0;
      arm.rotation.z=m?side*(r.finished?1.48+Math.sin(t*4.2+i)*.16:.12+Math.max(0,stroke)*.28):side*.12;
    });
    paddles.forEach(({pivot,side},i)=>{pivot.rotation.x=m?Math.sin(t*4.3+i*Math.PI)*.48:0;pivot.rotation.z=m?side*(.12+Math.sin(t*4.3+i*Math.PI)*.10):0;});
    for(const {g,gate} of gates) {
      const z=travel-gate.at;g.visible=z<15&&z>-105;g.position.set(gate.lane*3.8,0,z);
    }
    for(const {g,v} of logs){
      const z=travel-v.at;g.visible=z<13&&z>-95;
      const lw=raceWave(v.lane*3.8,z,travel,wt);
      g.position.set(v.lane*3.8,lw*.6,z);
      const wr=g.getObjectByName('warnRing');
      if(wr)wr.scale.setScalar(.95+Math.sin(wt*6+v.at)*.12);
    }
    for(const {b,d,side} of buoys){const z=travel-d;b.visible=z<14&&z>-95;b.position.set(side*5.4,raceWave(side*5.4,z,travel,wt)*.7,z);}
    if(r.rivals)r.rivals.forEach((rv,idx)=>{
      const rb=rivalBoats[idx];
      if(!rb)return;
      const rz=travel-rv.dist,rx=rv.lane*3.8;
      rb.visible=rz<14&&rz>-95;
      const rwy=raceWave(rx,rz,travel,wt),rwyF=raceWave(rx,rz-1.2,travel,wt),rwyR=raceWave(rx+1.0,rz,travel,wt);
      rb.position.set(rx,rwy*.88+.06,rz);
      rb.rotation.x=m?Math.atan2(rwy-rwyF,1.2)*.68:0;
      rb.rotation.z=m?Math.atan2(rwy-rwyR,1.0)*.52:0;
    });
    finishBursts.forEach((fb,idx)=>{
      const show=m&&r.finished;
      fb.pts.visible=show;
      if(show){
        const age=(t+idx*.8)%1.6;
        fb.pts.position.set(fb.side*4.4,3.8,-8);
        fb.bm.uniforms.uAge.value=age;
        fb.bm.uniforms.uPixel.value=w.space.renderer.getPixelRatio();
        fb.bm.uniforms.uColor.value.setHex([0xffcc52,0xff5288,0x4fd2ff][Math.floor((t+idx*.8)/1.6)%3]);
      }
    });
    wakes.forEach((line,i)=>{
      const p=(i/6+(m?travel:0)*.028)%1,k=.55+p*3.2;
      line.position.set(x,-.965,.8+p*5.8);line.scale.set(k,1,1+p*1.8);
    });
    const pos=sprayGeo.attributes.position;
    seed.forEach(([a,b,c],i)=>{
      const p=(a+(m?t:0)*(.85+c*.65+boost*.5))%1;
      const spreadX=(b-.5)*(i%3===0?1.8:p*3.8);
      const startZ=i%3===0?-1.1:.8;
      pos.setXYZ(i,x+spreadX,-.86+Math.sin(p*Math.PI)*c*(.58+boost*.35),startZ+p*(i%3===0?1.9:3.4));
    });pos.needsUpdate=true;
    const shakeX=m&&impact>0?Math.sin(t*52)*.14*impact:0;
    w.camera(x*.58+shakeX+(m?1.15:0),3.05,6.4,x*.54,.15,-12,53+boost*6.5);
  };
}
