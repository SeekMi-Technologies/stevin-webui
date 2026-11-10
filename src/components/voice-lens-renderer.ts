// Canvas field/spring renderer adapted from the supplied “Stevin 透镜三点.html”.
// Only the voice visual is imported; no gallery controls, fonts or external dependencies.
export type LensState = "ready" | "connecting" | "listening" | "thinking" | "speaking" | "waiting" | "interrupted" | "muted" | "error"
type Spring = { x: number; v: number }
type Signal = { level: number; bands: number[] }
type Palette = "mono" | "blue"
const TAU = Math.PI * 2
const PAL: Record<Palette, [number, [number, number, number]][]> = {
  mono: [[0,[30,30,30]],[.33,[104,104,104]],[.66,[196,196,196]],[1,[255,255,255]]],
  blue: [[0,[20,32,56]],[.33,[84,118,182]],[.66,[176,197,232]],[1,[255,255,255]]],
}
function ramp(value: number, pal: Palette): number[] {
  const stops = PAL[pal], v = Math.min(1, Math.max(0, value))
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const a = stops[i-1], b = stops[i], k = (v-a[0])/(b[0]-a[0])
      return a[1].map((channel, n) => channel + (b[1][n] - channel) * k)
    }
  }
  return stops[stops.length-1][1]
}
function isDark() { return document.documentElement.classList.contains("dark") }
// The current console is a demo, so retain the attachment's synthetic voice envelope.
// This visual does not request microphone access or create another audio session.
function syll(t: number) { const s=Math.max(0,Math.sin(TAU*4.3*t+1.4*Math.sin(TAU*.7*t))); const gate=Math.sin(TAU*.27*t)>-.55?1:.12; return Math.pow(s,1.4)*(.62+.38*Math.sin(TAU*.31*t))*gate }
export function lensSignal(state: LensState, t: number): Signal {
  if (state === "listening") return { level: Math.min(1, syll(t)*.95), bands: [0,0,0] }
  if (state === "interrupted") return { level: .35, bands: [0,0,0] }
  if (state === "speaking") {
    const env=.55+.45*Math.max(0,Math.sin(TAU*.6*t))*(.6+.4*syll(t*1.1+3))
    return { level: 0, bands: [3.1,4.9,6.7].map((f,i) => Math.min(1, env*Math.max(0,.5+.5*Math.sin(TAU*f*t+i*2.1)+.18*Math.sin(TAU*11.3*t+i)))) }
  }
  return { level: 0, bands: [0,0,0] }
}
export class LensRenderer {
  c: HTMLCanvasElement; css: number; N: number; ph: number[]; ph2: number[]
  d: Spring[]; r: Spring[]; ang: Spring; omega: number
  ring: { op: number; sc: number }; op: number; lv: number; bs: number[]; t: number
  img: ImageData | null = null
  reduced = false

  constructor(c: HTMLCanvasElement, px: number){this.c=c;this.css=px;this.N=0;this.ph=[0,1,2].map(()=>Math.random()*TAU);this.ph2=[0,1,2].map(()=>Math.random()*TAU);
    this.d=[0,1,2].map(()=>({x:30,v:0}));this.r=[0,1,2].map(()=>({x:24,v:0}));this.ang={x:0,v:0};this.omega=0;this.ring={op:.1,sc:1};this.op=1;this.lv=0;this.bs=[0,0,0];this.t=0;}
  spring(o: Spring, T: number, dt: number, w0: number, z: number){if(this.reduced){o.x=T;o.v=0;return;}const a=w0*w0*(T-o.x)-2*z*w0*o.v;o.v+=a*dt;o.x+=o.v*dt;}
  update(dt: number, t: number, s: LensState, inp: Signal){
    this.t=t; const css=this.css; const N=Math.round(Math.min(1.5,window.devicePixelRatio||1)*css*(css>100?1:1.2)); if(N!==this.N){this.c.width=N;this.c.height=N;this.N=N;this.img=null;}
    const small=css<=48;
    this.lv+=(inp.level-this.lv)*(1-Math.exp(-dt/.11)); this.bs=this.bs.map((b,i)=>b+(inp.bands[i]-b)*(1-Math.exp(-dt/.14)));
    const L=this.lv,B=this.bs,O=(B[0]+B[1]+B[2])/3;
    let D=[31,31,31],R=[24,24,24],w0=11,z=.8,ringOp=.06,ringSc=1,op=1,drift=.7,spin=0;
    switch(s){
      case 'ready': ringOp=.05+.03*Math.sin(TAU*t/3.6); break;
      case 'connecting': D=[48,48,48];R=[13,13,13];ringOp=0;op=.45+.4*(.5+.5*Math.cos(TAU*t/1.4));w0=8;break;
      case 'listening':{const m=17-L*6;D=[m,m,m];const rr=28+L*6;R=[rr,rr,rr];ringOp=.08+L*.32;ringSc=1+L*1.1;w0=12;break;}
      case 'thinking': D=[35,35,35];R=[19,19,19];ringOp=.04;spin=TAU/1.6*(.55+.45*Math.sin(TAU*t/2.6)**2);break;
      case 'speaking': D=[0,1,2].map(()=>32+O*3);R=B.map(b=>21+b*10);ringOp=.06;ringSc=1+O*.25;w0=13;break;
      case 'waiting': D=[38,38,38];R=[18,18,18];ringOp=0;drift=0;break;
      case 'interrupted': D=[5,5,5];R=[30,30,30];ringOp=.3;ringSc=1.5;w0=18;z=.85;break;
      case 'muted': case 'error': D=[38,38,38];R=[18,18,18];ringOp=0;drift=0;break;
    }
    if(this.reduced){drift=0;spin=0;}
    for(let i=0;i<3;i++){const dD=drift*(2.2*Math.sin(.45*t+this.ph[i])),dR=drift*(1.1*Math.sin(.7*t+this.ph2[i]));this.spring(this.d[i],D[i]+dD,dt,w0,z);this.spring(this.r[i],R[i]+dR,dt,w0,z);}
    this.omega+=(spin-this.omega)*(1-Math.exp(-dt/.35));
    if(Math.abs(this.omega)>.05){this.ang.x+=this.omega*dt;this.ang.v=this.omega;}
    else{const step=TAU/3,T=Math.round(this.ang.x/step)*step+(drift?.06*Math.sin(.21*t):0);this.spring(this.ang,T,dt,7,.8);}
    this.ring.op+=(ringOp-this.ring.op)*(1-Math.exp(-dt/.09));this.ring.sc+=(ringSc-this.ring.sc)*(1-Math.exp(-dt/.09));
    this.op+=(op-this.op)*(1-Math.exp(-dt/.25));
    this.draw(small, s==='waiting'||s==='muted'||s==='error');
  }
  draw(small: boolean, dim: boolean){
    const N=this.N,ctx=this.c.getContext('2d')!;if(!this.img)this.img=ctx.createImageData(N,N);
    const data=this.img.data,u=200/N,VA=[-Math.PI/2,5*Math.PI/6,Math.PI/6],Rb=94,Rl=Rb*.9375,t=this.t,dark=isDark();
    const bx=[],by=[],br=[],kk=Rl/90;for(let i=0;i<3;i++){const a=VA[i]-this.ang.x;bx.push(this.d[i].x*kk*Math.cos(a));by.push(this.d[i].x*kk*Math.sin(a)+3);const r=Math.max(1,this.r[i].x*kk);br.push(r*r);}
    const gop=this.op*(dim?.35:1),palUse=dim?'mono':'blue';
    const inL=Math.min(1,Math.max(0,(this.ring.sc-1)/1.1)),rop=small?0:Math.min(.75,this.ring.op*1.6);
    const mx=(bx[0]+bx[1]+bx[2])/3,my=(by[0]+by[1]+by[2])/3, BC=dark?[60,60,57]:[245,245,245];
    let k=0;
    for(let py=0;py<N;py++){const y=-100+(py+.5)*u;
      for(let px=0;px<N;px++,k+=4){const x=-100+(px+.5)*u,rr=Math.sqrt(x*x+y*y);
        if(rr>Rb+u){data[k+3]=0;continue;}
        const edge=Math.min(1,Math.max(0,(Rb-rr)/u+.5)),top=1-(y+Rb)/(2*Rb),ringD=Rb-rr;
        const bd=(dark?5:9)*Math.exp(-ringD/2.6)*(.35+.65*top);
        let R=BC[0]-bd,Gc=BC[1]-bd,Bc=BC[2]-bd;
        const ia=Math.min(1,Math.max(0,(Rl-rr)/u+.5));
        if(ia>0){
          const vy=(y+Rl)/(2*Rl);let v=.80+.08*(1-vy);let f=0,gx=0,gy=0;
          for(let i=0;i<3;i++){const dx=x-bx[i],dy=y-by[i],d2=dx*dx+dy*dy+.5,q=br[i]/d2;f+=q;const q2=2*q/d2;gx-=q2*dx;gy-=q2*dy;}
          const g=Math.sqrt(gx*gx+gy*gy)+1e-6,sd=(f-1)/g;let tt=f>2.5?1:Math.min(1,Math.max(0,(sd+5)/10));tt=tt*tt*(3-2*tt);
          const dir=Math.min(1,Math.max(0,.5+((x-mx)*.35+(y-my)*.95)/140));v+=(.30+.24*dir-v)*tt*gop;
          if(rop>.004){const th=Math.atan2(y,x);const r1=Rl*(.82+.12*inL)+2.2*Math.sin(5*th+1.3*t)+1.4*Math.sin(3*th-2.1*t),a1=Math.max(0,1-Math.abs(rr-r1)/3.2);const r2=Rl*(.68+.12*inL)+1.4*Math.sin(4*th-.9*t),a2=Math.max(0,1-Math.abs(rr-r2)/6)*.7;v+=(1-v)*Math.max(a1,a2)*rop;}
          if(dim)v=.86+(v-.86)*.35; if(dark)v=1-v;
          const c=ramp(v,palUse);let c0,c1,c2;
          if(dark){const sh=Math.exp(-(Rl-rr)/7)*.45;c0=c[0]+(BC[0]-c[0])*sh;c1=c[1]+(BC[1]-c[1])*sh;c2=c[2]+(BC[2]-c[2])*sh;}
          else{const sh=Math.exp(-(Rl-rr)/9)*.10;c0=c[0]*(1-sh);c1=c[1]*(1-sh);c2=c[2]*(1-sh);}
          R+=(c0-R)*ia;Gc+=(c1-Gc)*ia;Bc+=(c2-Bc)*ia;}
        data[k]=R;data[k+1]=Gc;data[k+2]=Bc;data[k+3]=edge*255;}}
    ctx.putImageData(this.img,0,0);
  }
}
