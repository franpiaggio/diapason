// Espacio del instrumento en milímetros. El eje X sigue el tiro, Y cruza las
// cuerdas y Z mide la altura sobre la madera. La vista se proyecta en Canvas
// para poder utilizarla también sin WebGL o al abrir la edición sin conexión.
export const clamp = (v,lo,hi) => Math.min(hi,Math.max(lo,v));
export const fret = f => f < 0 ? -24 : 648*(1 - 2**(-f/12));
const center = f => (fret(f-1)+fret(f))/2;
const edge = x => 21.7 + .015*x;
const string = (s,x) => (s-3.5)*(edge(x)-3.65)/2.5;
const radius = 305;
const top = y => Math.sqrt(radius*radius-y*y)-radius;
const action = x => 1.72+Math.max(x,0)*.0034;
const pos = [3,5,7,9,12,15,17,19,21,24];
const range = (n,fn) => Array.from({length:n},(_,i)=>fn(i));
const gauges = [.254,.330,.432,.660,.914,1.168];

export function geometry({width:w,height:h,low,high,angle=.54,turn=-.21,left=false}) {
  const x0=fret(low-1), x1=fret(high), cx=(x1+x0)*.5;
  // Los límites mantienen seis objetivos separables incluso al inclinar el
  // diapasón en una pantalla pequeña o en una vista de muchos trastes.
  angle=clamp(angle,0,.81);
  const maxSkew=Math.min(.46,13/((x1-x0)*Math.sin(angle)));
  turn=maxSkew*Math.tanh(turn/maxSkew);
  const d=Math.max(310, (x1-x0)*2.85);
  const ca=Math.cos(angle), sa=Math.sin(angle), ct=Math.cos(turn), st=Math.sin(turn);
  const norm = (x,y,z) => {
    const u=(x-cx)*ct+z*st, depth=z*ct-(x-cx)*st;
    const q=d/(d-depth*ca-y*sa);
    return [u*q,(y*ca-depth*sa)*q];
  };
  const ends=[x0,x1], front=ends.flatMap(x=>[norm(x,-edge(x),2.8),norm(x,edge(x),-8),
    norm(x,-edge(x),-5),norm(x,edge(x),3.4)]);
  const minY=Math.min(...front.map(p=>p[1])), maxY=Math.max(...front.map(p=>p[1]));
  const minX=Math.min(...front.map(p=>p[0])), maxX=Math.max(...front.map(p=>p[0]));
  const margin=w<430 ? 19:26;
  // La leyenda queda del lado de la cejilla, incluso con la vista zurda.
  const legend=w<280 ? 12 : 22;
  const sx=(w-2*margin-(legend-10)*2)/(maxX-minX);
  const sy=Math.min((h-38)/(maxY-minY), (h-43)/(2*edge(cx)*.88));
  const dy=(h-24-(maxY-minY)*sy)/2;
  const P=(x,y,z=top(y))=>{
    const [u,v]=norm(x,y,z), px=(u-minX)*sx+margin+(legend-10)*2;
    return [left?w-px:px,dy+(v-minY)*sy];
  };
  const point=(s,f) => {
    const x=center(f), y=string(s,x);
    return P(x,y,top(y)+action(x)+gauges[s-1]*.5);
  };
  // El borde continúa fuera del recorte. Así no parece una pieza suelta.
  const pad=Math.min(d*.4, Math.max(14,(x1-x0)*.18,(margin+2*legend)/sx));
  const stringLabel=s=>{
    const x=left?w-legend:legend;
    const [x0,y0]=point(s,low), [x1,y1]=point(s,high);
    return [x,y0+(x-x0)*(y1-y0)/(x1-x0||1)];
  };
  return {P,point,stringLabel,sx,sy,a:x0-pad,b:x1+pad,low,high,angle,turn,w,h,left};
}

// Las vetas no cambian al girar. Cada línea está anclada al modelo.
function wood() {
  let seed=3821;
  const rnd=()=> (seed=seed*16807%2147483647)/2147483647;
  return range(430,()=>({
    y:58*rnd()-29, drift:rnd()*.42, wave:rnd()*.038, phase:rnd()*6.28,
    width:.25+rnd()**3*1.45, color:rnd()<.55?'rgba(8,4,2,'+(.12+.39*rnd())+')':'rgba(218,149,96,'+(.03+.19*rnd())+')'
  }));
}
const grain=wood();
function linear(ctx,from,to,colors) {
  const g=ctx.createLinearGradient(...from,...to);
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
  return g;
}
function outline(ctx,pts) {
  ctx.beginPath();
  ctx.moveTo(...pts[0]);
  for(let i=1;i<pts.length;i++)ctx.lineTo(...pts[i]);
}
function band(ctx,pts,fill) {
  outline(ctx,pts);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
}
function stroke(ctx,pts,color,width) {
  outline(ctx,pts); ctx.lineWidth=width; ctx.strokeStyle=color;ctx.stroke();
}

export function drawNeck(ctx,g,light=false) {
  const {w,h,P,a,b,sx,sy,low,high,turn,angle,left}=g;
  const mx=(a+b)*.5, widths=[a,b], edgeLine=(k,z)=>widths.map(x=>P(x,k*edge(x),z));
  const upper=edgeLine(-1), lower=edgeLine(1);
  const quad=(s,t)=>[s[0],s[1],t[1],t[0]];
  const segment=(x,z)=>range(13,i=>{
    const y=(i/6-1)*(edge(x)-.22);
    return P(x,y,top(y)+z);
  });
  const profile=(z,dy=0)=>widths.map(x=>P(x,edge(x)-dy,z+top(edge(x))));
  const bg=light?['#e6e4df','#f6f5f1']:['#17181a','#101113'];
  ctx.fillStyle=linear(ctx,[0,0],[0,h],bg);
  ctx.fillRect(0,0,w,h);
  ctx.save();
  // Perfil de arce, filete y borde del diapasón.
  const belly=profile(-11,2.7);
  const back=quad(upper,belly);
  ctx.shadowColor=light?'#29150065':'#000d';ctx.shadowBlur=12;ctx.shadowOffsetY=6;
  band(ctx,back,'#1b1210');ctx.restore();
  const side=[
    [-11,2.7,'#281508'],[-9.6,1.1,'#673d20'],[-8,.4,'#b9814a'],
    [-6,.15,'#e2b577'],[-5.5,.1,'#784328'],[-5,.04,'#241915'],
    [-1.3,0,'#422717'],[-.64,0,'#b38a5f'],[-.15,0,'#f1d2a0'],[0,0,'#c6ae8a']
  ];
  for(let k=1;k<side.length;k++){
    const [z0,t0]=side[k-1],[z1,t1,col]=side[k];
    band(ctx,quad(profile(z0-.25,t0),profile(z1,t1)),col);
  }
  if(angle>.16) for(const f of pos) if (center(f)>a && center(f)<b){
    for(const dx of (f%12===0?[-2.4,2.4]:[0])) {
      const x=center(f)+dx, y=edge(x);
      const dot=range(18,i=>P(x+Math.cos(i*Math.PI/9)*.96*Math.sqrt(sy/sx),y,top(y)-3+Math.sin(i*Math.PI/9)*.96));
      band(ctx,dot,'#fdf2d6');
    }
  }
  const toEdge=(k)=>P(mx,k*edge(mx));
  ctx.save();
  band(ctx,quad(upper,lower),linear(ctx,toEdge(-1),toEdge(1),['#614536','#4a3024','#37241e','#442b20','#241614','#39261f','#251916']));
  ctx.clip();
  for(const line of grain){
    const points=range(8,j=>{
      const x=a+(b-a)*j/7;
      const y=line.y+line.drift*Math.sin(x*line.wave+line.phase)+.15*Math.cos(.13*line.y+x*.044);
      return P(x,y);
    });
    stroke(ctx,points,line.color,line.width);
  }
  ctx.fillStyle=linear(ctx,[0,h*.25],[w,h*.7],['#1309074c','#c4ac980d','#08070a20','#140a0840']);
  ctx.fillRect(0,0,w,h);
  // Incrustaciones de nácar y sombra de las coronas metálicas.
  for(const f of pos) {
    const x=center(f); if (x<a||x>b) continue;
    for (const y of (f%12===0?[-.36*edge(x),.36*edge(x)]:[0])) {
      const size=2.85, compensation=clamp((sy/sx)**.85,.39,2.2);
      const circle=range(28,i=>P(x+size*compensation*Math.cos(i*Math.PI/14),y+size*Math.sin(i*Math.PI/14)));
      band(ctx,circle,linear(ctx,P(x-2,y-2),P(x+2,y+2),['#968e82','#e3ddc6','#cfcab9','#ece7d8','#aaa89b']));
      stroke(ctx,circle,'#1c120d99',.85);
    }
  }
  for(let f=0;f<=24;f++) {
    const x=fret(f); if(x<a||x>b)continue;
    stroke(ctx,segment(x+.45,0),'#1a0e0a90',clamp(3.9*sx,3,16));
  }
  ctx.restore();
  stroke(ctx,upper,'#cda780',1.2);
  stroke(ctx,lower,'#a67c53',1.35);
  const strip=(x1,x2,z1,z2,c)=>{
    band(ctx,[...segment(x1,z1),...segment(x2,z2).reverse()],c);
  };
  for(let f=0;f<=24;f++) {
    const x=fret(f); if(x<a||x>b)continue;
    if(f===0) {
      strip(-2.3,2.3,-.1,-.1,'#271b14');
      strip(-2.2,2.2,1.65,1.65,linear(ctx,P(-2,0),P(2,0),['#ada38d','#f8f1d8','#fcf4d4','#a89d87']));
      stroke(ctx,segment(2,1.55),'#fffbe8',1.1);
      continue;
    }
    const width=clamp(4.9/sx,.4,1.48);
    const metals=['#4d433a','#978c78','#f1ece5','#fffff7','#b6b5af','#747779','#34302d'];
    const crown=range(metals.length+1,i=>{const t=i/metals.length*Math.PI;return [x-Math.cos(t)*width,Math.sin(t)*1.08]});
    strip(x-width,x+width,0,0,'#847d70');
    for(let i=0;i<metals.length;i++) {
      const [x0,z0]=crown[i], [x1,z1]=crown[i+1];
      strip(x0-.04,x1+.04,z0,z1,metals[i]);
    }
    stroke(ctx,segment(x-width*.24,1.08),'#fffde9',Math.max(.65,sx*.25));
  }
  // Cada cuerda sigue su calibre y se separa de la superficie hacia el puente.
  for(let s=1;s<=6;s++) {
    const thick=clamp(gauges[s-1]*sy,1.05,5.5);
    const wire=widths.map(x=>{ const y=string(s,x); return P(x,y,top(y)+action(x)+gauges[s-1]*.5); });
    stroke(ctx,widths.map(x=>P(x+.3,string(s,x)+.6)),'#0b060597',thick+1.4);
    const metal=s>3?'#978771':'#b3ac9c';
    stroke(ctx,wire,'#180f0c',thick+1.25);
    stroke(ctx,wire,metal,thick);
    stroke(ctx,wire.map(([x,y])=>[x,y-thick*.23]),'#fff8e5',Math.max(.75,thick*.34));
    if(s>=4) {
      ctx.setLineDash([.62,1.25]);
      stroke(ctx,wire,'#24171168',thick);
      ctx.setLineDash([]);
    }
  }
  drawFrets(ctx,g,light);
}

// Mantener la numeración legible aun cuando el pulgar asoma por arriba.
export function drawFrets(ctx,g,light,overlay=false){
  const {P,low,high,w,h}=g;
  if(overlay){
    ctx.strokeStyle=light?'#fcfbf6ed':'#131417e8';
    ctx.lineWidth=3;ctx.lineJoin='round';
  }
  ctx.textBaseline='middle';ctx.textAlign='center';
  ctx.font='600 '+(w<430?'11':'12')+'px system-ui, sans-serif';
  ctx.fillStyle=light?'#373736':'#cecdcb';
  for(let f=low;f<=high;f++) {
    const x=center(f), y=edge(x);
    const [px,py]=P(x,y,top(y)-9.9);
    const label=f?String(f):'Aire',ly=g.front?Math.max(9,py-16):Math.min(h-9,py+16);
    if(overlay)ctx.strokeText(label,px,ly);
    ctx.fillText(label,px,ly);
  }
}

// Superficie de contacto de cada cuerda. La mano y los controles táctiles usan
// exactamente los mismos puntos y la misma transformación de cámara.
export function contact(s,f,offset=0) {
  // La yema pisa detrás del metal. Conservar margen para el calibre y
  // para escalonar dos dedos que comparten el mismo traste.
  const x=f>0 ? clamp(fret(f)-Math.min(8,(fret(f)-fret(f-1))*.36)+offset,
    fret(f-1)+3,fret(f)-3) : center(f);
  const y=string(s,x);
  return [x,y,top(y)+action(x)+gauges[s-1]*.5];
}
export function handGeometry({width:w,height:h,low,high,angle=.51,turn=-.17,left=false,front=false}){
  const a=fret(low-1), b=fret(high), mid=(a+b)/2;
  const mirror=!!left!==!!front;
  const cap=Math.min(.42,17/((b-a)*Math.max(.01,Math.sin(angle))));
  turn=clamp(turn,-cap,cap);
  const ct=Math.cos(turn),st=Math.sin(turn),ca=Math.cos(angle),sa=Math.sin(angle);
  const sg=front?-1:1,sw=mirror?-1:1;
  // Incluir los nudillos al bajar hacia la prima, sin mover la cámara entre notas.
  const sx=Math.min((w-46)/(b-a),h/113);
  const sy=Math.min(Math.max(sx*1.15,Math.min(sx*1.38,2.42)),h/(edge(mid)*2+63));
  const limit=Math.max(edge(a),edge(b))*ca+Math.abs(st*sa)*(b-a)*.5+sa*8;
  const centerX=w/2+sw*(w<400?7:11),centerY=h*.5+sg*(h*.5-limit*sy-21);
  const proj=(x,y,z=top(y))=>{
    const dep=z*ct-(x-mid)*st;
    return [centerX+sw*((x-mid)*ct+z*st)*sx,centerY+sg*(y*ca-dep*sa)*sy, dep*ca+y*sa];
  };
  const P=(x,y,z)=>proj(x,y,z).slice(0,2);
  const point=(s,f)=>P(...contact(s,f));
  const stringLabel=s=>{
    const x=mirror?w-19:19,[x0,y0]=point(s,low),[x1,y1]=point(s,high);
    return [x,y0+(x-x0)*(y1-y0)/(x1-x0||1)];
  };
  const extent=(w*.55+42)/(sx*ct);
  const inside=(x,y,z)=>{
    if(z>=0)return false;
    const u=x+z*st/ct, v=y-z*sa/(ca*ct);
    return v>=-edge(u) && v<=edge(u)+Math.min(9,-z)*sa/(ca*ct);
  };
  return {P,proj,inside,point,stringLabel,sx,sy,a:mid-extent,b:mid+extent,low,high,angle,turn,w,h,left,front,mirror};
}
