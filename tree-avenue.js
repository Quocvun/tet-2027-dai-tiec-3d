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
  const count=w.space.quality===0?10:15;
  const leavesPerCluster=w.space.quality===0?13:w.space.quality===1?18:22;
  for(const side of [-1,1]) for(let ti=0;ti<count;ti++) {
    const random=rng(2027+ti*911+side*17003),z=12-ti*4.1+random()*.85;
    const x=side*(4.65+random()*.55),height=5.25+random()*1.65,species=(ti+side+2)%2;
    const trunk=[];
    for(let i=0;i<=11;i++) {
      const u=i/11,y=height*u-.16;
      const archIn=-side*Math.pow(u,1.7)*.55;
      trunk.push(w.V(x+archIn+Math.sin(i*.62+ti)*.11*u,y,z+Math.cos(i*.48+side)*.08*u));
    }
    for(let i=1;i<trunk.length;i++)segment(trunk[i-1],trunk[i],.44*Math.pow(1-i/13,1.25),0x6b472e);
    for(let root=0;root<6;root++) {
      const a=root*TAU/6+random()*.32;
      const end=w.V(x+Math.cos(a)*(.68+random()*.36),-.12+random()*.16,z+Math.sin(a)*(.62+random()*.34));
      roots.push({a:w.V(x,-.19,z),b:end,r:.22+random()*.05,c:0x68452c});
    }
    let tip=0;
    const grow=(start,direction,len,r,depth,sideDir)=>{
      const dir=direction.clone().normalize(),end=start.clone().addScaledVector(dir,len);
      segment(start,end,r,depth?0x714d33:0x8c6241);
      if(depth) {
        for(let j=0;j<2;j++) {
          const angle=sideDir*(j?1:-1)*(depth===2?.78:.98)+(random()-.5)*.52;
          const outward=w.V(Math.cos(angle),.36+random()*.28,Math.sin(angle)*.42);
          const next=dir.clone().multiplyScalar(.54+random()*.12).add(outward.multiplyScalar(.72))
            .add(w.V((random()-.5)*.2,.18+random()*.14,(random()-.5)*.3)).normalize();
          grow(end,next,len*(.68+random()*.14),r*.66,depth-1,sideDir*(j?1:-1));
        }
        return;
      }
      const seed=random();
      for(let cl=0;cl<10;cl++) {
        const a=cl*TAU/10+seed*TAU,rad=w.V(Math.cos(a),.12+random()*.55,Math.sin(a)).normalize();
        const center=end.clone().addScaledVector(dir,(random()-.32)*.55).addScaledVector(rad,.16+random()*.28);
      for(let j=0;j<leavesPerCluster;j++) {
          const angle=j*TAU/leavesPerCluster+random()*.42,radius=.14+Math.sqrt(random())*.44;
          const volume=w.V(Math.cos(angle), (random()-.5)*.75, Math.sin(angle)).normalize().multiplyScalar(radius);
          const axis=rad.clone().multiplyScalar(.28+random()*.38).add(volume.clone().normalize().multiplyScalar(.48))
            .add(w.V((random()-.5)*.2,.14,(random()-.5)*.2)).normalize();
          const p=center.clone().add(volume);
          const q=new T.Quaternion().setFromUnitVectors(w.V(0,1,0),axis);q.multiply(new T.Quaternion().setFromAxisAngle(w.V(0,1,0),random()*TAU));
          leafList.push({p,q,s:.23+random()*.15,c:[0x2f5f2b,0x457332,0x648840,0x7d9646][Math.floor(random()*4)]});
        }
        if(cl%2===0||seed>.22) {
          const at=center.clone().addScaledVector(rad,.31);
          const tint=species===0
            ?[0xff7ca4,0xffb3c7,0xf05c88,0xffcfe0][Math.floor(random()*4)]
            :[0xffbc18,0xf6d358,0xffe484,0xf9aa1e][Math.floor(random()*4)];
          const petals=5+(random()>.65?1:0),phase=random()*TAU;
          for(let j=0;j<petals;j++) {
            const a=phase+j*TAU/petals;
            const axis=rad.clone().addScaledVector(dir,.28+random()*.2).normalize();
            const q=new T.Quaternion().setFromUnitVectors(w.V(0,1,0),axis);
            q.multiply(new T.Quaternion().setFromAxisAngle(w.V(0,0,1),a));
            const p=at.clone().add(w.V(Math.cos(a)*.075,.028,Math.sin(a)*.075));
            petalList.push({p,q,s:.155+random()*.05,c:tint,phase:seed});
          }
          pistils.push({p:at.clone().addScaledVector(dir,.105),s:.036+random()*.015,c:species===0?0xffc654:0xc27c24});
          if(random()>.5)buds.push({p:at.clone().addScaledVector(rad,.095),s:.054+random()*.028,
            c:species===0?0xd86281:0xe8a82e});
        }
      }
      tip++;
    };
    for(let level=0;level<8;level++) {
      const y=height*(.18+level*.095),index=Math.min(11,Math.floor((y+.16)/height*11));
      const start=trunk[index].clone(),sides=level<3?[-1,1]:[level%2?-1:1];
      sides.forEach(s=>{
          const dir=w.V(s*(.48+random()*.42)-side*.24,.64+random()*.28,(random()-.5)*.68);
          grow(start,dir,1.95+random()*.85,.125,2,s);
      });
    }
    trees.push({x,z,phase:random()*TAU,side,species});
    lanternPos.push({x:side*(3.55+random()*.15),y:2.85+random()*.45,z:z+random()*.35,species});
    for(let j=0;j<24;j++)litter.push({p:w.V(x+(random()-.5)*4.6,-.225,z+(random()-.5)*4.6),
      rot:random()*TAU,c:species===0?(random()>.5?0xf29eb4:0xe98aa6):0xf5cd52});
    void tip;
  }
  // Hàng Cây Bàng tán tầng rộng lớn hai bên đại lộ tăng vẻ rậm rạp, xanh mát.
  for(const side of [-1,1]) for(let bi=0;bi<6;bi++) {
    const rBang=rng(8027+bi*613+side*991),bz=9-bi*8.8+(rBang()-.5)*1.5,bx=side*(8.3+rBang()*1.3),bh=6.8+rBang()*1.4;
    segment(w.V(bx,-.28,bz),w.V(bx,bh,bz),.34,0x5a3b28);
    for(let root=0;root<5;root++) {
      const ra=root*TAU/5;roots.push({a:w.V(bx,-.22,bz),b:w.V(bx+Math.cos(ra)*.95,-.26,bz+Math.sin(ra)*.95),r:.2,c:0x583a26});
    }
    for(let tier=0;tier<4;tier++) {
      const ty=bh*(.45+tier*.165),spread=(3.6-tier*.52);
      const arms=5+tier%2;
      for(let ai=0;ai<arms;ai++) {
        const ang=ai*TAU/arms+tier*.45;
        const p0=w.V(bx,ty,bz),p1=w.V(bx+Math.cos(ang)*spread,ty+.32+rBang()*.25,bz+Math.sin(ang)*spread);
        segment(p0,p1,.11-tier*.015,0x674630);
        for(let sub=0;sub<14;sub++) {
          const t=.42+rBang()*.62,sa=ang+(rBang()-.5)*1.1,off=(rBang()-.5)*1.15;
          const lp=p0.clone().lerp(p1,t).add(w.V(Math.cos(sa)*off,.08+(rBang()-.5)*.3,Math.sin(sa)*off));
          const q=new T.Quaternion().setFromEuler(new T.Euler((rBang()-.5)*.5,rBang()*TAU,(rBang()-.5)*.5));
          leafList.push({p:lp,q,s:.44+rBang()*.2,c:[0x2f6a31,0x49813b,0x6c963d,0xb26d35][Math.floor(rBang()*4)]});
        }
      }
    }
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
    d.position.copy(v.p);d.quaternion.copy(v.q);d.rotateZ(Math.sin(v.p.x*3+v.p.z)*.32);d.scale.set(v.s*.76,v.s*2.75,v.s*.25);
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
  const gold=w.mat(0xe5b95e,{metalness:.68,roughness:.24}),silk=w.mat(0xe02c22,{
    emissive:0xff511c,emissiveIntensity:.85,roughness:.38
  });
  const bulb=w.basic(0xffdf9a),clusterLights=[];
  const lanternPositions=[];
  for(const p of lanternPos) lanternPositions.push({p:w.V(p.x,p.y-.08,p.z),s:.21});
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
    // Chậu Cúc Mâm Xôi vàng rực & Quất cảnh Tết bên đường hoa.
    const potX=-side*3.35;
    w.cone(w.root,w.mat(0xa83828,{roughness:.55}),potX,.02,pz,.34,.25,.42,16);
    const mumMat=w.mat(0xffc928,{emissive:0x6e4804,emissiveIntensity:.35,roughness:.5});
    for(let m=0;m<9;m++) {
      const ma=m*TAU/9,mr=m===0?0:.18;
      w.ball(w.root,mumMat,potX+Math.cos(ma)*mr,.34+(m===0?.08:0),pz+Math.sin(ma)*mr,.13,.11,.13);
    }
    w.attachModel(w.root,'cherry-blossom-bonsai',{x:side*3.4,y:-.25,z:pz-4.5,scale:1.45,ry:-side*.5});
    w.attachModel(w.root,'potted-lucky-bamboo',{x:-side*3.4,y:-.25,z:pz-4.5,scale:1.2});
    w.attachModel(w.root,'red-envelope',{x:side*3.65,y:2.65,z:pz-.3,scale:.42,ry:side*.4,emissive:0x7a0c12,emissiveIntensity:.38});
    const rl=w.attachModel(w.root,'red-paper-lantern',{x:side*2.65,y:3.1,z:pz-2,scale:.62,emissive:0x7a1a08,emissiveIntensity:.45});
    if(rl)realLanterns.push({rl,phase:idx*1.3});
  }
  // Cổng chào Tết Tây & Tết Ta 2027 rực rỡ với dây đèn ấm & cây thông pha lê ánh vàng champagne.
  const yearSign=w.texture(512,128,(c,a,b)=>{
    c.fillStyle='#8c141d';c.fillRect(0,0,a,b);
    c.strokeStyle='#ffd978';c.lineWidth=6;c.strokeRect(6,6,a-12,b-12);
    c.fillStyle='#ffe8a3';c.textAlign='center';c.textBaseline='middle';c.font='700 44px "Noto Serif", serif';
    c.fillText('✦ TẾT 2027 · ĐINH MÙI ✦',a/2,b/2,a-24);
  });
  w.mesh(new T.PlaneGeometry(3.5,.88),w.basic(0xffffff,{map:yearSign,side:T.DoubleSide}),0,4.55,7.2);
  const champMat=w.mat(0xffe19c,{metalness:.85,roughness:.18,emissive:0x7a480c,emissiveIntensity:.45});
  for(const side of [-1,1]) {
    // Cây Nêu Tết truyền thống + tháp đèn Tết Tây ánh vàng champagne.
    w.cone(w.root,w.mat(0x7c8b44,{roughness:.6}),side*5.2,2.5,2.2,.05,.08,5.6,10);
    w.ring(w.root,gold,side*5.2,4.85,2.2,.24,.02,true);
    w.mesh(new T.PlaneGeometry(.42,1.65),w.basic(0xffffff,{map:w.label('TÂN XUÂN','#b01724','#ffe49c',96,320),side:T.DoubleSide}),side*5.2,3.8,2.3);
    for(let tier=0;tier<4;tier++) {
      w.cone(w.root,champMat,side*3.65,.35+tier*.48,-24.5,.04+tier*.04,.38-tier*.07,.55,16);
    }
    w.ball(w.root,w.basic(0xfff0b0),side*3.65,2.32,-24.5,.11,.11,.11);
  }
  // Dây đèn fairy lights ấm giăng qua các cổng vòm.
  const fairyPts=[];
  for(let z=7;z>=-40;z-=9) {
    for(let k=0;k<=14;k++) {
      const u=k/14,fx=-3.4+u*6.8,fy=3.95-Math.sin(u*Math.PI)*.42;
      w.stamp(fairyPts,fx,fy,z-.1,.045,.045,.045,0,0,0,k%2?0xffe394:0xff9c72);
    }
  }
  w.batch(w.root,new T.SphereGeometry(1,6,5),w.basic(0xffffff),fairyPts);
  // Tia nắng xuân vàng dịu chiếu xuyên qua vòm lá Cây Bàng và hoa đào/mai.
  const sunBeamMat=w.own(new T.ShaderMaterial({
    uniforms:{uTime:{value:0},uColor:{value:new T.Color(0xffe19c)}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    vertexShader:[
      'varying vec2 vUv; varying vec3 vN,vV;',
      'void main(){vUv=uv; vec4 p=modelViewMatrix*vec4(position,1.0);',
      'vN=normalMatrix*normal; vV=-p.xyz; gl_Position=projectionMatrix*p;}'
    ].join('\n'),
    fragmentShader:[
      'uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN,vV;',
      'void main(){float edge=pow(abs(dot(normalize(vN),normalize(vV))),2.2);',
      'float fade=smoothstep(0.0,.28,vUv.y)*(1.0-smoothstep(.52,1.0,vUv.y));',
      'float shimmer=.85+.15*sin(uTime*.9+vUv.x*8.0);',
      'gl_FragColor=vec4(uColor*1.35,edge*fade*shimmer*.065);',
      '#include <tonemapping_fragment>','#include <colorspace_fragment>','}'
    ].join('\n')
  }));
  const sunBeams=[];
  for(let i=0;i<5;i++) {
    const bm=w.mesh(new T.CylinderGeometry(.55,2.6,12,18,1,true),sunBeamMat,-1.2+i*.55,3.2,2-i*10.5);
    bm.rotation.z=-.38;bm.castShadow=false;bm.receiveShadow=false;sunBeams.push(bm);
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
    sunBeamMat.uniforms.uTime.value=tm;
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
