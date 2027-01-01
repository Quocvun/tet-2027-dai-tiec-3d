const TAU=Math.PI*2;
export class GameEffects {
  constructor(w) {
    this.w=w;this.T=w.T;this.last=0;this.slot=0;this.pool=[];
    const T=w.T;
    for(let n=0;n<4;n++) {
      const group=w.group(),parts=[];
      for(const smoke of [true,false]) {
        const count=smoke?26:390,vel=[],seed=[],lags=[];
        for(let i=0;i<(smoke?count:count/3);i++) {
          const a=w.rand()*TAU,r=.3+w.rand()*.9,v=w.rand();
          for(let j=0;j<(smoke?1:3);j++) {
            vel.push(Math.cos(a)*r,Math.sin(a)*r,0);seed.push(v);lags.push(j*.035);
          }
        }
        const geo=w.own(new T.BufferGeometry());
        geo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(count*3),3));
        geo.setAttribute('aVelocity',new T.Float32BufferAttribute(vel,3));
        geo.setAttribute('aSeed',new T.Float32BufferAttribute(seed,1));
        geo.setAttribute('aLag',new T.Float32BufferAttribute(lags,1));
        const mat=w.own(new T.ShaderMaterial({
          uniforms:{uAge:{value:0},uLife:{value:1},uPixel:{value:1},uColor:{value:new T.Color(0xffcb65)}},
          transparent:true,depthWrite:false,blending:smoke?T.NormalBlending:T.AdditiveBlending,
          vertexShader:[
            'attribute vec3 aVelocity; attribute float aSeed,aLag;',
            'uniform float uAge,uLife,uPixel; varying float vAlpha,vSeed;',
            'void main(){float p=clamp((uAge-aLag)/uLife,0.,1.);',
            smoke?
              'vec3 q=aVelocity*(.18+p*.75);q.y+=p*.35;':
              'vec3 q=aVelocity*(1.-exp(-p*3.))*1.15;q.y-=p*p*.65;',
            'vec4 mv=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*mv;',
            smoke?
              'gl_PointSize=clamp((18.+aSeed*24.)*(.5+p)*uPixel,1.,100.);vAlpha=sin(p*3.14159)*.25;':
              'gl_PointSize=clamp((2.+aSeed*5.)*(1.-p*.6)*uPixel*(1.-aLag*3.),1.,22.);vAlpha=(1.-p)*(1.-p*.4)*(1.-aLag*6.);',
            'vSeed=aSeed;}'
          ].join('\n'),
          fragmentShader:[
            'uniform vec3 uColor; varying float vAlpha,vSeed;',
            'void main(){vec2 p=gl_PointCoord-.5;float r=length(p)*2.;',
            smoke?
              'float n=.82+.18*sin(p.x*19.+vSeed*19.)*sin(p.y*23.-vSeed*12.);float a=pow(max(0.,1.-r*r),3.)*n;gl_FragColor=vec4(mix(vec3(.4,.36,.34),uColor,.28),a*vAlpha);':
              'float a=exp(-r*r*5.)*(1.-smoothstep(.65,1.,r));gl_FragColor=vec4(uColor*(1.4+vSeed),a*vAlpha);',
            '#include <tonemapping_fragment>','#include <colorspace_fragment>','}'
          ].join('\n')
        }));
        const obj=new T.Points(geo,mat);obj.frustumCulled=false;obj.renderOrder=smoke?5:6;group.add(obj);
        parts.push(mat);
      }
      group.visible=false;this.pool.push({group,parts,at:-100,life:1});
    }
  }
  update(s,reduced) {
    const {T,w}=this,c=w.space.camera;
    if(s.burst&&s.burst.id!==this.last) {
      this.last=s.burst.id;const b=s.burst;
      const events=b.kind==='win'?[b,{...b,x:.25,y:.48,at:b.at+.22},{...b,x:.75,y:.48,at:b.at+.38}]:[b];
      for(const event of events) {
        const p=this.pool[this.slot++%this.pool.length];
        p.at=event.at;p.life=b.kind==='win'?2.6:b.kind==='miss'?1.05:.85;
        p.group.userData.event=event;
        const color=b.kind==='miss'?0xd79775:b.kind==='hit'?0xff91ae:0xffcc62;
        for(const mat of p.parts){mat.uniforms.uColor.value.set(color);mat.uniforms.uLife.value=p.life;}
      }
    }
    c.updateMatrixWorld(true);
    const h=2*Math.tan(c.fov*Math.PI/360)*6,width=h*c.aspect;
    for(const p of this.pool) {
      const age=s.t-p.at,b=p.group.userData.event;
      p.group.visible=!!b&&age>=0&&age<p.life;
      if(!p.group.visible)continue;
      p.group.position.copy(c.localToWorld(new T.Vector3((b.x-.5)*width,(.5-b.y)*h,-6)));
      p.group.quaternion.copy(c.quaternion);
      const scale=reduced?.32:h/6*(b.kind==='win'?1.7:.7);p.group.scale.setScalar(scale);
      for(const mat of p.parts) {
        mat.uniforms.uAge.value=reduced?Math.max(.35,age):age;
        mat.uniforms.uPixel.value=Math.min(devicePixelRatio||1,1.5);
      }
    }
  }
}
export function stageFountains(w) {
  const T=w.T,count=w.space.quality===0?360:900,vel=[],seed=[],lag=[],pos=[];
  for(let i=0;i<count;i++) {
    const a=w.rand()*TAU,r=.18+w.rand()*.8;
    const x=Math.cos(a)*r,y=1.7+w.rand()*2.8,z=Math.sin(a)*r*.45,v=w.rand();
    for(let j=0;j<3;j++) {
      pos.push(0,0,0);vel.push(x,y,z);seed.push(v);lag.push(j*.035);
    }
  }
  const geo=w.own(new T.BufferGeometry());
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('aVelocity',new T.Float32BufferAttribute(vel,3));
  geo.setAttribute('aSeed',new T.Float32BufferAttribute(seed,1));
  geo.setAttribute('aLag',new T.Float32BufferAttribute(lag,1));
  const mats=[];
  for(const side of [-1,1]) {
    const mat=w.own(new T.ShaderMaterial({
      uniforms:{uTime:{value:0},uPixel:{value:1}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:[
        'attribute vec3 aVelocity;attribute float aSeed,aLag;uniform float uTime,uPixel;varying float vAlpha,vSeed;',
        'void main(){float p=fract(uTime*.48+aSeed*.36);float t=max(0.,p*1.65-aLag);',
        'vec3 q=aVelocity*t;q.y-=1.42*t*t;vec4 mv=modelViewMatrix*vec4(q,1.);',
        'gl_Position=projectionMatrix*mv;gl_PointSize=clamp((2.8+aSeed*3.)*uPixel*12./max(2.,-mv.z),1.,15.);',
        'vAlpha=sin(p*3.14159);vSeed=aSeed;}'
      ].join('\n'),
      fragmentShader:[
        'varying float vAlpha,vSeed;void main(){float r=length(gl_PointCoord-.5)*2.;',
        'float a=exp(-r*r*5.)*(1.-smoothstep(.65,1.,r));',
        'gl_FragColor=vec4(mix(vec3(1.,.28,.035),vec3(1.,.82,.38),vSeed)*2.,a*vAlpha);',
        '#include <tonemapping_fragment>','#include <colorspace_fragment>','}'
      ].join('\n')
    }));
    const pts=new T.Points(geo,mat);pts.position.set(side*3.7,.15,-.7);pts.frustumCulled=false;w.root.add(pts);mats.push(mat);
    w.cone(w.root,w.mat(0xc99441,{metalness:.6}),side*3.7,.03,-.7,.28,.4,.22,16);
  }
  return t=>{for(const m of mats){m.uniforms.uTime.value=t;m.uniforms.uPixel.value=Math.min(devicePixelRatio||1,1.5);}};
}
export function driftingMist(w,locations) {
  const T=w.T;
  const tex=w.texture(128,128,(c,a,b)=>{
    for(let i=0;i<65;i++) {
      const x=a/2+(w.rand()-.5)*a*.65,y=b/2+(w.rand()-.5)*b*.55,r=9+w.rand()*22;
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'rgba(255,255,255,.14)');g.addColorStop(1,'rgba(255,255,255,0)');
      c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
    }
  });
  const mat=w.own(new T.SpriteMaterial({map:tex,color:0xd3c5b7,transparent:true,opacity:.14,depthWrite:false}));
  const sprites=locations.map(([x,y,z,sx,sy],i)=>{
    const s=new T.Sprite(mat);s.position.set(x,y,z);s.scale.set(sx,sy,1);w.root.add(s);
    return {s,x,y,sx,sy,phase:i*1.73};
  });
  return (t,m)=>{for(const p of sprites) {
    p.s.position.x=p.x+(m?Math.sin(t*.23+p.phase)*p.sx*.08:0);
    p.s.position.y=p.y+(m?Math.cos(t*.31+p.phase)*p.sy*.07:0);
  }};
}
