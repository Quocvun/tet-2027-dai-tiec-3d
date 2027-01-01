import {PRIZES,RACE_GATES,RACE_LOGS,RACE_LENGTH} from './festival-state.js';
const TAU=Math.PI*2;
export class FestivalFlat {
  constructor(state) {
    this.state=state;this.canvas=document.createElement('canvas');this.canvas.id='festival-flat';
    document.body.append(this.canvas);this.ctx=this.canvas.getContext('2d');this.resize();
  }
  resize() {
    const r=Math.min(devicePixelRatio||1,1.25);
    this.w=innerWidth;this.h=innerHeight;this.canvas.width=Math.round(this.w*r);this.canvas.height=Math.round(this.h*r);
    this.ctx.setTransform(r,0,0,r,0,0);
  }
  oval(x,y,rx,ry,col) {
    const c=this.ctx;c.fillStyle=col;c.beginPath();c.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,TAU);c.fill();
  }
  poly(points,col) {
    const c=this.ctx;c.fillStyle=col;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();
  }
  star(x,y,r,col) {
    this.poly(Array.from({length:10},(_,i)=>{
      const a=-Math.PI/2+i*Math.PI/5,d=r*(i%2?.39:1);return [x+Math.cos(a)*d,y+Math.sin(a)*d];
    }),col);
  }
  text(v,x,y,size,col='#ffe1a0') {
    const c=this.ctx;c.font='500 '+size+'px "Noto Serif",Georgia,serif';c.fillStyle=col;
    c.textAlign='center';c.textBaseline='middle';c.fillText(v,x,y);
  }
  glow(x,y,r,col) {
    const c=this.ctx,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'rgba(255,170,80,0)');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }
  lantern(x,y,r,variant=0,personal=false) {
    const palettes=[['#ee744b','#ffd08a'],['#e9544c','#ffe0a0'],['#e9ae48','#fff0b5'],
      ['#d9789f','#ffe0cb'],['#64a99d','#dcf3c8'],['#b67bce','#f7d5fb']];
    const colors=palettes[variant%palettes.length];
    this.glow(x,y,r*(personal?4.3:3),personal?'rgba(255,208,108,.52)':'rgba(255,170,74,.34)');
    if(variant%4===0) this.poly([[x-r*.7,y-r*.6],[x+r*.7,y-r*.6],[x+r,y+r*.55],[x-r,y+r*.55]],colors[0]);
    else if(variant%4===1) this.poly(Array.from({length:6},(_,i)=>[x+Math.cos(i*Math.PI/3)*r,y+Math.sin(i*Math.PI/3)*r*.72]),colors[0]);
    else if(variant%4===2) this.oval(x,y,r*.78,r,colors[0]);
    else this.poly([[x,y-r],[x+r*.8,y-r*.45],[x+r*.65,y+r*.55],[x,y+r*.9],[x-r*.65,y+r*.55],[x-r*.8,y-r*.45]],colors[0]);
    this.oval(x,y+r*.58,r*.85,r*.16,'#a96331');this.oval(x,y-r*.61,r*.72,r*.14,colors[1]);
    for(let j=-1;j<=1;j++)this.poly([[x+j*r*.35,y-r*.46],[x+j*r*.35,y+r*.48],[x+j*r*.35+r*.05,y+r*.48],[x+j*r*.35+r*.05,y-r*.46]],'rgba(255,226,161,.28)');
    if(personal)this.star(x,y,r*.18,'#fff4bf');
  }
  update(t,dt,s,reduced) {
    const c=this.ctx,w=this.w,h=this.h,m=reduced?0:1,id=s.id;
    const palettes={flowers:['#456687','#ffdc9d'],tribute:['#526783','#ffd89a'],mc:['#15112c','#915443'],
      catch:['#181c38','#883c4d'],pigs:['#23394f','#98664f'],wheel:['#23183e','#81415c'],
      race:['#293c5c','#f0ac7b'],awards:['#17162d','#815337'],lanterns:['#191c38','#79504d'],
      closing:['#191c38','#79504d'],end:['#191c38','#79504d']};
    const p=palettes[id]||palettes.mc,g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,p[0]);g.addColorStop(.65,p[1]);g.addColorStop(1,p[0]);c.fillStyle=g;c.fillRect(0,0,w,h);
    for(let i=0;i<160;i++) {
      const x=((i*137.51)%997)/997*w,y=((i*73.7)%431)/431*h*.65;
      this.oval(x,y,1,1,'rgba(255,235,190,'+(.2+.35*(1+Math.sin(t*m+i))/2)+')');
    }
    if(id==='mc') {
      const r=Math.min(w*.30,h*.28),x=w/2,y=h*.48+Math.abs(Math.sin(t*2))*m*3;
      this.oval(x,y+r*1.15,r*1.25,r*.23,'#6b3a38');
      this.oval(x,y+r*.4,r*.65,r*.76,'#c9ad7e');
      this.oval(x,y-r*.26,r*.65,r*.63,'#e0c497');
      for(const side of [-1,1]) {
        this.oval(x+side*r*.57,y-r*.36,r*.21,r*.12,'#c9ad7e');
        this.oval(x+side*r*.25,y-r*.32,r*.08,r*.11,'#34251f');
      }
      this.poly([[x-r*.97,y-r*.70],[x,y-r*1.35],[x+r*.97,y-r*.70]],'#d8ae65');
      this.oval(x,y+r*.02,r*.34,r*.20,'#a88c68');
    } else if(id==='flowers') {
      this.poly([[w*.45,h*.4],[w*.55,h*.4],[w,h],[0,h]],'#a28a6c');
      for(let i=0;i<32;i++) {
        const q=(i/32+t*m*.025)%1,side=i%2?1:-1,x=w/2+side*w*(.09+q*.47),y=h*(.43+q*.54),r=4+q*h*.06;
        c.fillStyle='#65412b';c.fillRect(x-r*.1,y-r,r*.2,r*2);
        for(let k=0;k<5;k++) this.oval(x+Math.cos(k*TAU/5)*r*.65,y-r+Math.sin(k*TAU/5)*r*.65,r*.47,r*.47,side<0?'#ffb4c8':'#fbd05b');
        this.oval(x,y-r,r*.24,r*.24,'#e99c30');
      }
    } else if(id==='tribute') {
      this.glow(w*.23,h*.34,h*.35,'rgba(255,212,139,.7)');this.oval(w*.23,h*.34,h*.045,h*.045,'#ffe2a1');
      c.fillStyle='#587888';c.fillRect(0,h*.58,w,h*.42);
      for(let row=0;row<18;row++) {
        const y=h*(.60+row*.022),phase=t*m*.9+row*.68;
        c.strokeStyle='rgba(206,229,218,'+(.05+row*.0025)+')';c.lineWidth=1;
        c.beginPath();c.moveTo(0,y);
        for(let x=0;x<=w;x+=12)c.lineTo(x,y+Math.sin(x*.018+phase)*2.5);
        c.stroke();
      }
      for(let i=0;i<25;i++) {
        const baseX=((i*173)%971)/971*w,x=((baseX+t*m*w*.024)%w),
          y=h*(.62+((i*53)%311)/311*.36)+Math.sin(t*m*1.12+i*1.7)*h*.004,r=8+(y/h-.6)*h*.14;
        this.oval(x,y,r,r*.24,'#497548');
        for(let k=-2;k<=2;k++) this.oval(x+k*r*.19,y-r*.3-Math.cos(k*.55)*r*.35,r*.22,r*.43,'#f3acbb');
      }
      const x=w*.76,y=h*.22,fw=w*.15,fh=fw*2/3;
      c.fillStyle='#b88845';c.fillRect(x,y,3,h*.38);c.fillStyle='#ce1e29';c.fillRect(x,y,fw,fh);
      this.star(x+fw/2,y+fh/2,fh*.3,'#ffdd38');
    } else if(id==='catch') {
      for(const v of s.items) {
        const x=v.x*w,y=v.y*h,r=Math.min(w*.046,h*.044);
        c.fillStyle=v.hazard?'#43293d':'#d33339';c.fillRect(x-r,y-r*.65,r*2,r*1.3);
        c.strokeStyle='#eac570';c.lineWidth=2;c.beginPath();c.moveTo(x-r,y-r*.6);c.lineTo(x,y);c.lineTo(x+r,y-r*.6);c.stroke();
        if(v.hazard)this.text('◷',x,y,r,'#ffe5aa');
      }
      const x=s.basket*w,y=h*.86,r=s.basketHalf*w;
      this.poly([[x-r,y-h*.025],[x+r,y-h*.025],[x+r*.75,y+h*.035],[x-r*.75,y+h*.035]],'#b67b3b');
      this.oval(x,y-h*.025,r,h*.014,'#e0ac60');
    } else if(id==='pigs') {
      for(let i=0;i<9;i++) {
        const q=s.pigPos(i),x=q.x*w,y=q.y*h,rx=s.pigRadius.x*w,ry=s.pigRadius.y*h;
        this.oval(x,y,rx,ry*.45,'#d7a858');this.oval(x,y,rx*.87,ry*.32,'#33243a');
        if(!s.pigs[i]?.up)continue;
        const col=s.pigs[i].gold?'#e8b650':'#f29a9d';
        this.oval(x,y-ry*.32,rx*.76,ry*.68,col);
        for(const a of [-1,1]) {
          this.oval(x+a*rx*.43,y-ry*.8,rx*.18,ry*.28,col);
          this.oval(x+a*rx*.31,y-ry*.42,rx*.07,ry*.1,'#392331');
        }
        this.oval(x,y-ry*.12,rx*.33,ry*.20,'#ffc0af');
        for(const a of [-1,1])this.oval(x+a*rx*.12,y-ry*.12,rx*.045,ry*.06,'#75434a');
      }
    } else if(id==='race') {
      const r=s.race,hy=h*.34,water=c.createLinearGradient(0,hy,0,h);
      water.addColorStop(0,'#ab8178');water.addColorStop(.3,'#466b79');water.addColorStop(1,'#1f354c');
      c.fillStyle=water;c.fillRect(0,hy,w,h-hy);
      this.poly([[0,hy],[w*.4,hy],[0,h]],'#506447');
      this.poly([[w*.6,hy],[w,hy],[w,h]],'#506447');
      for(let i=0;i<90;i++) {
        const q=((i*37+r.distance*.45)%100)/100,y=hy+q*q*(h-hy),x=((i*137.5)%997)/997*w;
        c.fillStyle='rgba(245,207,152,'+(.09+q*.18)+')';c.fillRect(x,y,2+q*w*.035,1+q);
      }
      const project=(lane,dist)=>{
        const k=1/(1+Math.max(0,dist)/20);
        return {x:w*(.5+lane*.29*k),y:hy+(h*.76-hy)*k,k};
      };
      for(const v of [...RACE_GATES,{at:RACE_LENGTH,lane:0}].reverse()) {
        const d=v.at-r.distance;if(d< -3||d>120)continue;
        const p=project(v.lane,d),rx=Math.min(w*.095,h*.12)*p.k,ry=h*.15*p.k;
        c.strokeStyle='#f1b65e';c.lineWidth=Math.max(2,5*p.k);c.beginPath();
        c.moveTo(p.x-rx,p.y);c.lineTo(p.x-rx,p.y-ry*.75);
        c.quadraticCurveTo(p.x,p.y-ry*1.4,p.x+rx,p.y-ry*.75);c.lineTo(p.x+rx,p.y);c.stroke();
        this.oval(p.x-rx,p.y-ry*.78,3*p.k,5*p.k,'#f9d381');
        this.oval(p.x+rx,p.y-ry*.78,3*p.k,5*p.k,'#f9d381');
      }
      for(const v of RACE_LOGS) {
        const d=v.at-r.distance;if(d< -2||d>80)continue;
        const p=project(v.lane,d);this.oval(p.x,p.y,w*.048*p.k,h*.018*p.k,'#70422b');
      }
      const x=w*(.5+r.lane*.29),y=h*.76,sz=Math.min(w*.09,h*.09);
      this.oval(x,y+sz*.7,sz*1.3,sz*.22,'#8db6c1');
      this.poly([[x,y-sz*1.5],[x+sz*.65,y],[x+sz*.4,y+sz*.7],[x-sz*.4,y+sz*.7],[x-sz*.65,y]],'#a5512d');
      this.poly([[x,y-sz*1.25],[x+sz*.44,y],[x,y+sz*.48],[x-sz*.44,y]],'#e8b469');
      for(let i=0;i<7;i++)this.oval(x+Math.sin(i*2.4)*sz*.25,y-sz*.7+i*sz*.15,sz*.19,sz*.18,i%2?'#f5abc0':'#f9d775');
    } else if(id==='wheel') {
      const x=w/2,y=h/2,r=Math.min(w*.41,h*.32),a=s.spin?.angle||0;
      for(let i=0;i<12;i++) {
        const b=-(a+(i+1)*TAU/12),d=-(a+i*TAU/12);
        c.beginPath();c.moveTo(x,y);c.arc(x,y,r,b,d);c.closePath();
        c.fillStyle=['#c7313f','#e5a33e','#5b4686','#277f80'][i%4];c.fill();
        c.save();c.translate(x+Math.cos((b+d)/2)*r*.65,y+Math.sin((b+d)/2)*r*.65);
        c.rotate((b+d)/2-Math.PI/2);this.text(PRIZES[i],0,0,Math.max(8,r*.075));c.restore();
      }
      c.strokeStyle='#f3c971';c.lineWidth=5;c.beginPath();c.arc(x,y,r,0,TAU);c.stroke();
      this.oval(x,y,r*.13,r*.13,'#efba55');this.poly([[x-r*.12,y-r*1.12],[x+r*.12,y-r*1.12],[x,y-r*.88]],'#fbd47a');
    } else if(id==='awards') {
      const r=Math.min(w*.19,h*.19);
      for(const [n,x,y] of [[2,w/2-r,h*.72],[1,w/2,h*.63],[3,w/2+r,h*.77]]) {
        c.fillStyle='#704765';c.fillRect(x-r*.48,y,r*.96,h*.92-y);c.fillStyle='#d9ab58';c.fillRect(x-r*.48,y,r*.96,4);this.text(String(n),x,y+14,18);
      }
      this.oval(w/2,h*.43,r*.27,r*.34,'#e8b64b');c.fillStyle='#dba74b';c.fillRect(w/2-r*.07,h*.46,r*.14,h*.14);
      for(let i=0;i<100;i++)this.oval((i*137%997)/997*w,((i*71-(t*m*40)%997+997)%997)/997*h,2,4,['#e9b753','#e97b8e','#8ccacc'][i%3]);
    } else if(id==='lanterns'||id==='closing'||id==='end') {
      c.fillStyle='#34354e';c.fillRect(0,h*.64,w,h*.36);
      for(let i=0;i<65;i++) {
        const x=((i*137.5)%997)/997*w,cycle=((i*71-t*7+4300)%431)/431,y=h*(.12+cycle*.75);
        this.lantern(x,y,3+(i%7)*1.4,(i*5+i%6)%6);
      }
      s.wishes.forEach((v,i)=>{
        this.wishBorn??=new Map();if(!this.wishBorn.has(v))this.wishBorn.set(v,t);
        const x=w*(.5+((i%5)-2)*.14),age=Math.max(0,t-this.wishBorn.get(v));
        const y=h*(.88-((age*.12)% .82));
        if(i<30){this.lantern(x,y,13,(i*3+2)%6,true);if(id!=='end'&&y<h*.5)this.text(v.text,x,y+21,Math.min(13,w*.027));}
      });
    }
    if(s.burst&&['catch','pigs','race','wheel'].includes(id)) {
      const b=s.burst,age=s.t-b.at,life=b.kind==='win'?2.6:1;
      if(age>=0&&age<life) {
        const p=age/life,x=b.x*w,y=b.y*h,spread=Math.min(w,h)*(b.kind==='win'?.48:.14);
        this.glow(x,y,spread*.5,'rgba(255,184,88,'+(.3*(1-p))+')');
        for(let i=0;i<65;i++) {
          const a=i*2.39996+b.id*.4,r=spread*(.3+(i%11)/11)*(1-Math.exp(-p*3));
          this.oval(x+Math.cos(a)*r,y+Math.sin(a)*r+p*p*spread*.4,Math.max(1,3*(1-p)),Math.max(1,3*(1-p)),
            'rgba(255,204,100,'+(1-p)+')');
        }
      }
    }
  }
  dispose(){this.canvas.remove();}
}
