import {driftingMist} from './festival-effects.js';
const TAU=Math.PI*2;
const cap=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=cap(x);return x*x*(3-2*x);};
function rng(seed) {
  let s=(seed>>>0)||1;
  return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
}
function organicLeaf(T,kind) {
  const geo=new T.PlaneGeometry(1,1,2,5),p=geo.attributes.position;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),v=p.getY(i)+.5;
    const width=kind==='leaf'
      ?Math.pow(Math.max(.012,Math.sin(Math.PI*v)),.68)
      :Math.sqrt(Math.max(.01,1-Math.pow((v-.56)/.56,2)));
    p.setXYZ(i,x*width,v-.5,Math.sin(Math.PI*v)*.15-x*x*.11+v*v*.12);
  }
  geo.computeVertexNormals();return geo;
}
function swayOnWind(material,strength) {
  const amount=Number(strength).toFixed(3);
  material.onBeforeCompile=shader=>{
    shader.uniforms.uTreeTime={value:0};
    material.userData.treeWind=shader.uniforms.uTreeTime;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uTreeTime;');
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float leafTip=uv.y*uv.y;
      float leafPhase=uTreeTime*1.35+instanceMatrix[3].x*.62+instanceMatrix[3].z*.37+uv.y*3.0;
      transformed.x+=sin(leafPhase)*${amount}*leafTip;
      transformed.z+=cos(leafPhase*.83)*${(strength*.55).toFixed(3)}*leafTip;`);
  };
  material.customProgramCacheKey=()=>`avenue-wind-${amount}`;
}
export function buildAvenue(w) {
  const T=w.T,wood=w.mat(0xffffff,{roughness:.84});
  const leafMap=w.texture(128,256,(c,a,b)=>{
    const g=c.createLinearGradient(0,0,a,0);
    g.addColorStop(0,'#e5ecc9');g.addColorStop(.5,'#fbf5d7');g.addColorStop(1,'#d3e2ba');
    c.fillStyle=g;c.fillRect(0,0,a,b);c.lineCap='round';
    c.strokeStyle='rgba(54,86,42,.6)';c.lineWidth=1.6;c.beginPath();c.moveTo(a*.5,b*.06);c.lineTo(a*.5,b*.95);c.stroke();
    for(let i=1;i<=9;i++)for(const side of [-1,1]) {
      const y=b*(.09+i*.085),reach=(i<5?i:10-i)*5.4;
      c.strokeStyle='rgba(64,91,47,.28)';c.lineWidth=.8;c.beginPath();
      c.moveTo(a*.5,y);c.quadraticCurveTo(a*.5+side*reach*.55,y-3,a*.5+side*reach,y-8);c.stroke();
    }
  });
  leafMap.colorSpace=T.SRGBColorSpace;
  const leafMat=w.mat(0xffffff,{map:leafMap,bumpMap:leafMap,bumpScale:.025,roughness:.78,side:T.DoubleSide});
  const flowerMat=w.mat(0xffffff,{roughness:.46,side:T.DoubleSide,emissive:0x50101e,emissiveIntensity:.38});
  swayOnWind(leafMat,.13);swayOnWind(flowerMat,.065);
  const stoneMap=w.texture(256,256,(c,a,b)=>{
    c.fillStyle='#927c61';c.fillRect(0,0,a,b);
    for(let y=0;y<b;y+=64)for(let x=-64;x<a;x+=128) {
      c.fillStyle='rgba(205,183,145,.22)';c.fillRect(x+(y%128)+2,y+2,124,60);
      c.strokeStyle='rgba(56,43,34,.3)';c.lineWidth=2;c.strokeRect(x+(y%128)+1,y+1,126,62);
    }
    for(let i=0;i<13000;i++) {
      const k=150+Math.floor(w.rand()*80),x=w.rand()*a,y=w.rand()*b;
      c.fillStyle='rgba('+k+','+(k-19)+','+(k-39)+','+(.08+w.rand()*.15)+')';c.fillRect(x,y,1+w.rand()*2,.6);
    }
  });
  stoneMap.colorSpace=T.SRGBColorSpace;stoneMap.wrapS=stoneMap.wrapT=T.RepeatWrapping;stoneMap.repeat.set(2,24);
  const groundMap=w.texture(256,256,(c,a,b)=>{
    c.fillStyle='#465c3b';c.fillRect(0,0,a,b);
    for(let i=0;i<18000;i++) {
      const x=w.rand()*a,y=w.rand()*b;
      c.strokeStyle=['#74834d','#344b31','#88935a','#52683c'][i%4];
      c.beginPath();c.moveTo(x,y);c.lineTo(x+w.rand()*2-1,y-1-w.rand()*4);c.stroke();
    }
  });
  groundMap.wrapS=groundMap.wrapT=T.RepeatWrapping;groundMap.repeat.set(40,32);
  const path=w.mat(0xffffff,{map:stoneMap,bumpMap:stoneMap,bumpScale:.13,roughness:.76});
  const groundMat=w.mat(0xffffff,{map:groundMap,bumpMap:groundMap,bumpScale:.1,roughness:.96});
  const lawn=w.mesh(new T.PlaneGeometry(150,130),groundMat,0,-.32,-15);lawn.rotation.x=-Math.PI/2;
  const walk=w.mesh(new T.PlaneGeometry(7.8,102),path,0,-.25,-14);walk.rotation.x=-Math.PI/2;
  const edge=w.mat(0xc9aa72,{roughness:.7});
  for(const side of [-1,1]) w.box(w.root,edge,side*4.03,-.15,-13,.1,.2,94);
  const bark=w.texture(256,512,(c,a,b)=>{
    const g=c.createLinearGradient(0,0,a,0);
    g.addColorStop(0,'#60462f');g.addColorStop(.23,'#96704b');g.addColorStop(.52,'#6f4e34');
    g.addColorStop(.78,'#a17a52');g.addColorStop(1,'#67482f');c.fillStyle=g;c.fillRect(0,0,a,b);
    for(let i=0;i<750;i++) {
      const x=w.rand()*a,y=w.rand()*b,len=12+w.rand()*145;
      c.strokeStyle=i%4?'rgba(39,27,20,.16)':'rgba(235,192,130,.13)';c.lineWidth=.35+w.rand()*1.2;
      c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+2,y+len*.32,x-3,y+len*.73,x+w.rand()*4,y+len);c.stroke();
    }
    for(let i=0;i<145;i++) {
      const x=w.rand()*a,y=w.rand()*b,r=2+w.rand()*10;
      c.strokeStyle='rgba(40,27,17,.15)';c.beginPath();c.ellipse(x,y,r,r*.3,w.rand(),0,TAU);c.stroke();
    }
  });
  bark.colorSpace=T.SRGBColorSpace;bark.wrapS=T.RepeatWrapping;bark.wrapT=T.RepeatWrapping;bark.repeat.set(1,2);
  wood.map=bark;wood.bumpMap=bark;wood.bumpScale=.085;
  const branches=[],roots=[],leafList=[],petalList=[],pistils=[],buds=[],litter=[],trees=[],lanternPos=[];
  function segment(a,b,r,c) {branches.push({a,b,r,c});}
  const count=w.space.quality===0?9:12;
  const leavesPerCluster=w.space.quality===0?8:w.space.quality===1?10:12;
  for(const side of [-1,1]) for(let ti=0;ti<count;ti++) {
    const random=rng(2027+ti*911+side*17003),z=11-ti*4.55+random()*1.1;
    const x=side*(4.43+random()*.55),height=3.5+random()*1.28,species=(ti+side+2)%2;
    const trunk=[];
    for(let i=0;i<=9;i++) {
      const y=height*i/9-.12;
      trunk.push(w.V(x+Math.sin(i*.53+ti)*.055*i/9,y,z+Math.cos(i*.43+side)*.04*i/9));
    }
    for(let i=1;i<trunk.length;i++)segment(trunk[i-1],trunk[i],.36*Math.pow(1-i/11,1.32),0x79553a);
    for(let root=0;root<5;root++) {
      const a=root*TAU/5+random()*.34;
      const end=w.V(x+Math.cos(a)*(.5+random()*.3),-.1+random()*.15,z+Math.sin(a)*(.45+random()*.28));
      roots.push({a:w.V(x,-.17,z),b:end,r:.18+random()*.045,c:0x76543a});
    }
    let tip=0;
    const grow=(start,direction,len,r,depth,sideDir)=>{
      const dir=direction.clone().normalize(),end=start.clone().addScaledVector(dir,len);
      segment(start,end,r,depth?0x79553a:0x906645);
      if(depth) {
        for(let j=0;j<2;j++) {
          const angle=sideDir*(j?1:-1)*(depth===2?.86:1.04)+(random()-.5)*.48;
          const outward=w.V(Math.cos(angle),.4+random()*.24,Math.sin(angle)*.34);
          const next=dir.clone().multiplyScalar(.52+random()*.1).add(outward.multiplyScalar(.69))
            .add(w.V((random()-.5)*.18,.2+random()*.14,(random()-.5)*.28)).normalize();
          grow(end,next,len*(.63+random()*.12),r*.66,depth-1,sideDir*(j?1:-1));
        }
        return;
      }
      const seed=random();
      for(let cl=0;cl<6;cl++) {
        const a=cl*TAU/6+seed*TAU,rad=w.V(Math.cos(a),.15+random()*.5,Math.sin(a)).normalize();
        const center=end.clone().addScaledVector(dir,(random()-.36)*.4).addScaledVector(rad,.09+random()*.17);
      for(let j=0;j<leavesPerCluster;j++) {
          const angle=j*TAU/leavesPerCluster+random()*.42,radius=.10+Math.sqrt(random())*.29;
          const volume=w.V(Math.cos(angle), (random()-.5)*.7, Math.sin(angle)).normalize().multiplyScalar(radius);
          const axis=rad.clone().multiplyScalar(.28+random()*.38).add(volume.clone().normalize().multiplyScalar(.48))
            .add(w.V((random()-.5)*.2,.14,(random()-.5)*.2)).normalize();
          const p=center.clone().add(volume);
          const q=new T.Quaternion().setFromUnitVectors(w.V(0,1,0),axis);q.multiply(new T.Quaternion().setFromAxisAngle(w.V(0,1,0),random()*TAU));
          leafList.push({p,q,s:.17+random()*.105,c:[0x355c31,0x486e35,0x658342,0x7b8c49][Math.floor(random()*4)]});
        }
        if(cl%2===0||seed>.4) {
          const at=center.clone().addScaledVector(rad,.29);
          const tint=species===0
            ?[0xff8cab,0xffb5c4,0xf16c91][Math.floor(random()*3)]
            :[0xffbc22,0xf5d064,0xffdf86][Math.floor(random()*3)];
          const petals=5+(random()>.7?1:0),phase=random()*TAU;
          for(let j=0;j<petals;j++) {
            const a=phase+j*TAU/petals;
            const axis=rad.clone().addScaledVector(dir,.28+random()*.2).normalize();
            const q=new T.Quaternion().setFromUnitVectors(w.V(0,1,0),axis);
            q.multiply(new T.Quaternion().setFromAxisAngle(w.V(0,0,1),a));
            const p=at.clone().add(w.V(Math.cos(a)*.064,.025,Math.sin(a)*.064));
            petalList.push({p,q,s:.13+random()*.04,c:tint,phase:seed});
          }
          pistils.push({p:at.clone().addScaledVector(dir,.095),s:.031+random()*.014,c:species===0?0xffc352:0xb87c2d});
          if(random()>.62)buds.push({p:at.clone().addScaledVector(rad,.09),s:.047+random()*.025,
            c:species===0?0xd66e87:0xe6a832});
        }
      }
      tip++;
    };
    for(let level=0;level<6;level++) {
      const y=height*(.18+level*.112),index=Math.min(9,Math.floor((y+.12)/height*9));
      const start=trunk[index].clone(),sides=level<2?[-1,1]:[level%2?-1:1];
      sides.forEach(s=>{
          const dir=w.V(s*(.48+random()*.34),.72+random()*.24,(random()-.5)*.56);
          grow(start,dir,1.38+random()*.62,.097,2,s);
      });
    }
    trees.push({x,z,phase:random()*TAU,side,species});
    lanternPos.push({x:side*(3.77+random()*.12),y:2.45+random()*.34,z:z+random()*.35,species});
    for(let j=0;j<16;j++)litter.push({p:w.V(x+(random()-.5)*4,-.225,z+(random()-.5)*4),
      rot:random()*TAU,c:species===0?(random()>.5?0xf1a4b4:0xe990a6):0xf1c958});
    void tip;
  }
  const branchGeo=w.own(new T.CylinderGeometry(.58,1,1,10,1)),up=w.V(0,1,0),obj=new T.Object3D();
  w.treeCount=trees.length;w.branchCount=branches.length+roots.length;
  const branchMesh=new T.InstancedMesh(branchGeo,wood,branches.length+roots.length);
  [...roots,...branches].forEach((b,i)=>{
    const d=b.b.clone().sub(b.a),len=d.length();
    obj.position.copy(b.a).add(b.b).multiplyScalar(.5);obj.quaternion.setFromUnitVectors(up,d.normalize());
    obj.scale.set(b.r,len,b.r);obj.updateMatrix();branchMesh.setMatrixAt(i,obj.matrix);branchMesh.setColorAt(i,new T.Color(b.c));
  });
  branchMesh.castShadow=true;branchMesh.receiveShadow=true;w.root.add(branchMesh);
  function instances(list,geo,mat,make) {
    const mesh=new T.InstancedMesh(w.own(geo()),mat,list.length),dummy=new T.Object3D();
    list.forEach((item,i)=>{make(dummy,item);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
      if(item.c!==undefined)mesh.setColorAt(i,new T.Color(item.c));});
    w.root.add(mesh);return mesh;
  }
  const leafMesh=instances(leafList,()=>organicLeaf(T,'leaf'),leafMat,(d,v)=>{
    d.position.copy(v.p);d.quaternion.copy(v.q);d.rotateZ(Math.sin(v.p.x*3+v.p.z)*.32);d.scale.set(v.s*.64,v.s*2.45,v.s*.22);
  });
  const petalMesh=instances(petalList,()=>organicLeaf(T,'flower'),flowerMat,(d,v)=>{
    d.position.copy(v.p);d.quaternion.copy(v.q);d.scale.set(v.s*1.35,v.s*2.25,v.s*.3);
  });
  const center=instances(pistils,()=>new T.SphereGeometry(1,9,7),w.mat(0xffffff,{roughness:.43}),(d,v)=>{
    d.position.copy(v.p);d.scale.set(v.s,v.s*.82,v.s);
  });
  const bud=instances(buds,()=>new T.SphereGeometry(1,9,7),flowerMat,(d,v)=>{
    d.position.copy(v.p);d.scale.set(v.s*.7,v.s*1.5,v.s*.7);
  });
  w.leafCount=leafList.length;w.flowerCount=petalList.length;
  w.instanceCount=branches.length+roots.length+leafList.length+petalList.length+pistils.length+buds.length;
  void center;void bud;
  const fallen=instances(litter,()=>organicLeaf(T,'flower'),flowerMat,(d,v)=>{
    d.position.copy(v.p);d.rotation.set(0,v.rot,Math.PI/2);d.scale.set(.1,.2,.035);
  });
  const gold=w.mat(0xd4a75f,{metalness:.62,roughness:.26}),silk=w.mat(0xe74736,{
    color:0xffe0a3,emissive:0x792012,emissiveIntensity:.65,roughness:.42
  });
  const bulb=w.basic(0xffdf9a),clusterLights=[];
  const lanternPositions=[];
  for(const p of lanternPos)for(let j=0;j<3;j++) {
    const a=j*TAU/3;lanternPositions.push({p:w.V(p.x+Math.cos(a)*.12,p.y,p.z+Math.sin(a)*.12),s:.22+.018*j});
  }
  const lantern=instances(lanternPositions,()=>new T.SphereGeometry(1,16,12),silk,(d,v)=>{
    d.position.copy(v.p);d.scale.set(v.s,v.s*1.24,v.s*.86);
  });
  const caps=instances(lanternPositions,()=>new T.TorusGeometry(.21,.018,6,20),gold,(d,v)=>{
    d.position.copy(v.p).add(w.V(0,v.s*.66,0));d.scale.setScalar(v.s);d.rotation.x=Math.PI/2;
  });
  const lights=instances(lanternPositions,()=>new T.SphereGeometry(1,8,6),bulb,(d,v)=>{
    d.position.copy(v.p);d.scale.setScalar(v.s*.27);
  });
  for(const p of lanternPos) {
    const l=new T.PointLight(p.species===0?0xff9979:0xffce69,5.4,4.8,2);
    l.position.set(p.x,p.y,p.z);w.root.add(l);clusterLights.push(l);
  }
  void lantern;void caps;void lights;
  const rail=w.mat(0xc5a24e,{metalness:.56,roughness:.33}),ribbon=w.mat(0xffdfbd,{roughness:.55,side:T.DoubleSide});
  const arches=[];
  for(let z=7;z>=-48;z-=9) {
    w.tube(w.root,rail,[[-3.8,.08,z],[-3.7,2.8,z],[-2.5,3.85,z],[0,4.19,z],[2.5,3.85,z],[3.7,2.8,z],[3.8,.08,z]],.045);
    for(let j=0;j<9;j++) {
      const x=(j-4)*.76,y=4.1-Math.pow(x/3.8,2)*1.35;
      w.tube(w.root,j%3===0?rail:ribbon,[[x,y,z],[x,y-.34,z-.025]],.025);
      if(j%2===0)w.ball(w.root,gold,x,y-.04,z-.07,.075,.075,.05);
    }
    const group=w.group(),texture=w.texture(360,112,(c,a,b)=>{
      c.fillStyle='#ecdcaa';c.fillRect(0,0,a,b);c.strokeStyle='#bd8c43';c.lineWidth=6;c.strokeRect(4,4,a-8,b-8);
      c.fillStyle='#832c30';c.textAlign='center';c.textBaseline='middle';c.font='600 42px serif';
      c.fillText(['Chúc mừng năm mới','Xuân an khang','Vạn sự như ý'][Math.floor(Math.abs(z+4)/9)%3],a/2,b/2,a-20);
    });
    w.mesh(new T.PlaneGeometry(2.55,.72),w.basic(0xffffff,{map:texture,side:T.DoubleSide}),0,3.36,z+.1,group);
    arches.push(group);
  }
  // Điểm nhấn văn hoá & tiểu cảnh Tết dọc Đường Hoa Xuân: Khuê Văn Các, Chùa Một Cột, Cầu gỗ, Bánh chưng & Dưa hấu.
  w.attachModel(w.root,'khue-van-cac-pavilion',{x:0,y:-.28,z:-48,scale:9.2});
  w.attachModel(w.root,'one-pillar-pagoda',{x:10.5,y:-.3,z:-24,scale:6.2,ry:-.4});
  const banhLeaf=w.mat(0x2c6b32,{roughness:.58}),tieMat=w.mat(0xe7d493,{roughness:.52});
  const melonMat=w.own(new T.MeshPhysicalMaterial({color:0x2d6e36,roughness:.24,clearcoat:.75}));
  const stonePed=w.mat(0x746353,{roughness:.7});
  const realLanterns=[];
  for(let idx=0;idx<4;idx++) {
    const side=idx%2?1:-1,pz=5-idx*11,px=side*3.35;
    w.box(w.root,stonePed,px,-.05,pz,1.05,.4,1.05);
    w.box(w.root,gold,px,.17,pz,1.12,.06,1.12);
    // Bánh chưng xanh buộc lạt vàng.
    w.box(w.root,banhLeaf,px-.16,.34,pz,.48,.22,.48);
    w.box(w.root,tieMat,px-.16,.34,pz,.50,.235,.045);
    w.box(w.root,tieMat,px-.16,.34,pz,.045,.235,.50);
    // Dưa hấu Tết.
    w.ball(w.root,melonMat,px+.22,.36,pz,.18,.21,.18);
    w.attachModel(w.root,'cherry-blossom-bonsai',{x:side*3.4,y:-.25,z:pz-4.5,scale:1.45,ry:-side*.5});
    w.attachModel(w.root,'potted-lucky-bamboo',{x:-side*3.4,y:-.25,z:pz-4.5,scale:1.2});
    const rl=w.attachModel(w.root,'red-paper-lantern',{x:side*2.65,y:3.1,z:pz-2,scale:.62,emissive:0xff581c,emissiveIntensity:1.1});
    if(rl)realLanterns.push({rl,phase:idx*1.3});
  }
  const fog=driftingMist(w,Array.from({length:18},(_,i)=>[(i%2?1:-1)*(4.5+w.rand()*2.5),.35+w.rand()*.5,12-i*3,5,.9]));
  const fallCount=w.space.quality===0?130:260,flakes=[];
  for(let i=0;i<fallCount;i++)flakes.push({x:(w.rand()-.5)*10,y:w.rand()*7,z:8-w.rand()*54,
    phase:w.rand()*TAU,speed:.5+w.rand()*.65,c:w.rand()>.5?0xf8bdca:0xffe39d});
  const fallMesh=instances(flakes,()=>organicLeaf(T,'flower'),flowerMat,(d,v)=>{
    d.position.set(v.x,v.y,v.z);d.rotation.set(v.phase*.2,v.phase,Math.cos(v.phase)*.55);
    d.scale.set(.055,.12,.03);
  });
  for(const side of [-1,1]) {
    const pond=w.mesh(new T.CircleGeometry(1.9,40),w.mat(0x4a6671,{metalness:.5,roughness:.22}),side*7.8,-.285,-15.5-side);
    pond.rotation.x=-Math.PI/2;pond.scale.set(1.5,.88,1);
    w.ring(w.root,w.mat(0x79764b),side*7.8,-.277,-15.5-side,1.96,.07,true);
    w.attachModel(w.root,'wooden-garden-bridge',{x:side*7.8,y:-.3,z:-15.5-side,scale:3.2,ry:side*.25});
    w.attachModel(w.root,'white-lotus-flower',{x:side*7.4,y:-.26,z:-14.5-side,scale:.95});
    for(let i=0;i<3;i++) {
      const x=side*7.8+(i-1)*.5,z=-15.7-side+(i%2)*.2,flower=w.group();
      flower.position.set(x,-.255,z);
      w.mesh(new T.CircleGeometry(.32,16),w.mat(0x54754d),0,0,0,flower).rotation.x=-Math.PI/2;
      for(let j=0;j<5;j++) {
        const a=j*TAU/5,p=w.ball(flower,w.mat(0xf4aabd),Math.cos(a)*.08,.16,Math.sin(a)*.08,.075,.20,.065);
        p.rotation.z=-a;
      }
      w.ball(flower,w.mat(0xe8b744),0,.21,0,.07,.07,.07);
    }
  }
  const fireflyPos=Array.from({length:52},()=>({x:(w.rand()-.5)*8,y:.4+w.rand()*3,z:8-w.rand()*50,phase:w.rand()*TAU}));
  const flies=instances(fireflyPos,()=>new T.SphereGeometry(1,8,6),w.basic(0xffdb8b),(d,v)=>{
    const k=.45+.55*(.5+.5*Math.sin(v.phase));d.position.set(v.x,v.y,v.z);
    d.scale.setScalar(.024+k*.025);
  });
  const streamMat=w.basic(0x9fc8b9,{transparent:true,opacity:.34,blending:T.AdditiveBlending,depthWrite:false});
  const streamSeeds=Array.from({length:110},()=>({x:(w.rand()-.5)*7,y:w.rand()*6,z:8-w.rand()*54,phase:w.rand()*TAU}));
  const streams=instances(streamSeeds,()=>new T.PlaneGeometry(.018,.62),streamMat,(d,v)=>{
    d.position.set(v.x,v.y,v.z);d.rotation.z=Math.sin(v.phase)*.24;d.scale.set(1,.7,1);
  });
  const fireflyDummy=new T.Object3D(),fallDummy=new T.Object3D(),streamDummy=new T.Object3D();
  let lastFallFrame=-1;
  return (t,dt,state,reduced)=>{
    const tm=reduced?0:t;fog(t,!reduced);
    if(leafMat.userData.treeWind)leafMat.userData.treeWind.value=tm;
    if(flowerMat.userData.treeWind)flowerMat.userData.treeWind.value=tm;
    if(Math.floor(tm*24)!==lastFallFrame) {
      flakes.forEach((v,i)=>{
        const phase=v.phase+tm*v.speed;
        fallDummy.position.set(v.x+Math.sin(phase)*.76,((v.y-tm*v.speed)%7+7)%7+.2,v.z);
        fallDummy.rotation.set(Math.sin(phase*.7)*.68,phase,Math.cos(phase*.8)*.6);
        fallDummy.scale.set(.055,.12,.03);fallDummy.updateMatrix();fallMesh.setMatrixAt(i,fallDummy.matrix);
      });fallMesh.instanceMatrix.needsUpdate=true;lastFallFrame=Math.floor(tm*24);
    }
    fireflyPos.forEach((v,i)=>{
      const k=.5+.5*Math.sin(tm*2.4+v.phase);
      fireflyDummy.position.set(v.x+Math.sin(tm*.3+v.phase)*.32,v.y+Math.sin(tm*.55+v.phase)*.22,v.z);
      fireflyDummy.scale.setScalar(.018+k*.034);fireflyDummy.updateMatrix();flies.setMatrixAt(i,fireflyDummy.matrix);
      flies.setColorAt(i,new T.Color().setRGB(1,.65+k*.30,.28+k*.18));
    });flies.instanceMatrix.needsUpdate=true;flies.instanceColor.needsUpdate=true;
    streamSeeds.forEach((v,i)=>{
      streamDummy.position.set(v.x+Math.sin(tm*.45+v.phase)*.52,((v.y-tm*1.4)%7+7)%7,v.z);
      streamDummy.rotation.set(0,0,Math.sin(tm+v.phase)*.3);streamDummy.scale.set(1,.8,1);
      streamDummy.updateMatrix();streams.setMatrixAt(i,streamDummy.matrix);
    });streams.instanceMatrix.needsUpdate=true;
    clusterLights.forEach((l,i)=>{l.intensity=(.82+.18*Math.sin(tm*2.6+i*1.2))*(w.space.quality===0?2.8:5.4);});
    arches.forEach((a,i)=>{a.rotation.z=reduced?0:Math.sin(tm*.32+i*.41)*.008;});
    realLanterns.forEach(l=>{l.rl.rotation.z=reduced?0:Math.sin(tm*1.5+l.phase)*.07;});
    // The wind shader sways every instanced leaf and blossom on the GPU.
    const progress=reduced?.4:smooth(t/20),z=18-progress*44;
    w.camera(Math.sin(progress*5)*.42,1.72+Math.sin(progress*2)*.07,z,0,1.5,z-8.3,51);
  };
}
