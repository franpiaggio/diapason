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
const lastFret = 24;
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

// La pala cae hacia atrás desde la cejuela. Cada par de clavijas recibe
// dos cuerdas, desde las exteriores hasta las centrales, sin cruzarlas.
const face = u => -1.8-(u-4)*.19;
const tuners = range(6,i=>{
  const side=i<3?-1:1, row=Math.min(i,5-i);
  const u=43+row*38, y=side*(23-row*1.5);
  return {s:i+1,side,u,y,end:[-u,y-side*2.5,face(u)+5.8]};
});
function atNut(s) {
  const y=string(s,0);
  return [0,y,top(y)+action(0)+gauges[s-1]*.5];
}
function openString(s,u) {
  const end=tuners[s-1].end;
  return atNut(s).map((v,i)=>v+(end[i]-v)*u/(-end[0]));
}
function wire(ctx,g,s,points) {
  const thick=clamp(gauges[s-1]*g.sy,1.05,5.5);
  stroke(ctx,points,'#180f0c',thick+1.25);
  stroke(ctx,points,s>3?'#978771':'#b3ac9c',thick);
  stroke(ctx,points.map(([x,y])=>[x,y-thick*.23]),'#fff8e5',Math.max(.75,thick*.34));
  if(s>=4) {
    ctx.setLineDash([.62,1.25]);
    stroke(ctx,points,'#24171168',thick);
    ctx.setLineDash([]);
  }
}

const shoulder=[[0,21.7],[5,21.7],[8,22],[11,22.8],[14,24.4],[19,28.4],
  [22,30.5],[26,32.2],[30,33.2],[35,33.7],[45,33.8],[124,31.1],
  [136,31.6],[142,32.4],[145,32.4],[147,31.5],[148,29.8],[148,27],
  [146.5,20],[146,15],[146.5,11],[148,7],[151,2],[151.5,0]];
const silhouette=shoulder.concat(shoulder.slice(0,-1).reverse().map(([u,y])=>[u,-y]));
const nickel=['#413c36','#a69d89','#fcfaf4','#d0cbc3','#787779','#3c3633','#efe8d5','#9d968c'];
function drawHead(ctx,g,light) {
  const {P,sx,sy}=g;
  const H=(u,y,z=0)=>P(-u,y,face(u)+z);
  // El talón de la pala nace con el mismo redondeo y espesor que el mástil.
  const profile=z=>silhouette.map(([u,y])=>{
    const blend=Math.max(0,1-u/16)**2;
    const bevel=blend*clamp((-z-7)/6,0,1)**2;
    return H(u,y-Math.sign(y)*2.7*bevel,z+2*bevel+blend*(top(edge(0))-face(0)));
  });
  const front=profile(0), back=profile(-13);
  const scale=Math.min(sx,sy);
  ctx.save();
  ctx.lineJoin='round';
  ctx.shadowColor=light?'#29150057':'#000c';ctx.shadowBlur=11;ctx.shadowOffsetY=6;
  band(ctx,back,'#331c15');
  ctx.shadowColor='transparent';

  // Botones de afinación y ejes que asoman desde el reverso.
  for(const {side,u,y} of tuners) {
    const key=(x,v,z=0)=>H(u+x,y+side*v,z-10);
    const shaft=(d,a,b)=>band(ctx,[key(-d,a),key(-d,b),key(d,b),key(d,a)],
      linear(ctx,key(-d,0),key(d,0),nickel));
    shaft(2.3,4,20);shaft(3.7,13,16);
    const rim=[[0,18],[6.6,17.1],[8.5,17.4],[9.3,18.5],[9.7,23.6],
      [9.2,25.8],[7.5,27],[3,27.6],[0,27.7]];
    const curve=rim.concat(rim.slice(1,-1).reverse().map(([x,v])=>[-x,v]));
    const button=z=>curve.map(([x,v])=>key(x,v,z));
    band(ctx,button(-2),linear(ctx,key(-10,19),key(9,23),nickel));
    stroke(ctx,button(-2),'#382a20c0',.9);
    band(ctx,button(1),linear(ctx,key(-9,17),key(8,28),
      ['#625f5b','#dbd9d0','#fffcf3','#b5b3b0','#7b7771','#e9e5db','#aba28c']));
    stroke(ctx,button(1),'#493b2db0',.85);
    stroke(ctx,[key(-7,19,1),key(-8,23,1),key(-7,25,1),key(0,26,1)],'#fffce1ad',.52*scale);
  }
  // El fondo y los laterales tienen espesor aun al girar o reflejar la vista.
  for(const [z0,z1,c] of [[-13,-11,'#54301c'],[-11,-3,'#80401c'],[-3,-2,'#b17948'],[-2,0,'#351e14']]){
    const a=profile(z0),b=profile(z1);
    band(ctx,[...a,...b.reverse()],c);
  }
  const cross=(colors)=>linear(ctx,H(72,-34),H(72,34),colors);
  band(ctx,front,cross(['#512515','#6e3620','#462217','#351911','#4a261a','#5e301b','#31160e']));
  ctx.save();ctx.clip();
  for(const line of grain){
    const path=range(10,j=>{
      const u=j*17;
      return H(u,1.24*line.y+line.drift*Math.sin(u*line.wave+line.phase)+.9*Math.sin(.024*u+line.y*.1));
    });
    stroke(ctx,path,line.color,line.width);
  }
  band(ctx,front,linear(ctx,H(9,25),H(130,-26),['#12060577','#fbd5ae16','#18090935','#f8cc9d10']));
  // Filete perimetral y motivo central de nácar.
  for(const [width,c] of [[3.6,'#24100a'],[2.7,'#c99153'],[1.8,'#f5d7a0'],[1,'#512410']])
    stroke(ctx,front,c,width*scale);
  ctx.restore();
  const pearl=linear(ctx,H(92,-5),H(125,5),['#978571','#f8f1d9','#c3c2af','#fbefd1']);
  for(const [u,r] of [[91,3.3],[108,11],[125,3.3]]){
    const diamond=[[u-r,0],[u,-r*.44],[u+r,0],[u,r*.44]].map(p=>H(...p));
    band(ctx,diamond,pearl);
    if(r>4)band(ctx,[H(u-6.8,0),H(u,-2.5),H(u+6.8,0),H(u,2.5)],'#311811');
  }
  // Arandelas, tuercas de seis caras y postes con vueltas de cuerda.
  for(const {u,y,end,s,side} of tuners){
    const ring=(r,z,n=32)=>range(n+1,i=>{
      const t=i*2*Math.PI/n;
      return H(u+r*Math.cos(t),y+r*Math.sin(t),z);
    });
    const silver=linear(ctx,H(u-6,y-3),H(u+6,y+3),nickel);
    for(const [r,z,n,color] of [[6.7,0,32,'#180c08d9'],[6.1,.6,32,silver],[5.6,1,32,'#5e5349'],
      [5.2,1,6,'#352d24'],[5.2,2.2,6,silver],[3.8,2.2,24,'#26201a']]){
      band(ctx,ring(r,z,n),color);
    }
    const shadow=[H(3,string(s,0)),H(u,y-side*2.5)];
    stroke(ctx,shadow,'#11070495',1+gauges[s-1]*sy);
    for(let k=0;k<4;k++) {
      const loop=ring(2.8,2.6+k,22);
      band(ctx,loop,silver);stroke(ctx,loop,'#271b1399',.65);
    }
    wire(ctx,g,s,[P(...atNut(s)),P(...end)]);
    const cap=ring(2.6,7.4);
    band(ctx,cap,linear(ctx,H(u-2,y-1,7),H(u+2,y+1,7),['#fffbe9','#b8afa0','#ece9dd','#88837d']));
    stroke(ctx,cap,'#302219',.85);
  }
  ctx.restore();
}
function drawNut(ctx,g) {
  const {P,sx}=g;
  const ridge=(x,z)=>range(25,i=>{
    const y=(i/12-1)*edge(0);
    return P(x,y,top(y)+z);
  });
  const face=(x1,z1,x2,z2,c)=>band(ctx,[...ridge(x1,z1),...ridge(x2,z2).reverse()],c);
  for(const x of [-4.8,0])face(x,-4.8,x,1.8,x?'#a79476':'#cbbb9d');
  for(const y of [-edge(0),edge(0)]) {
    band(ctx,[P(0,y,-5.6),P(-4.8,y,-5.6),P(-4.8,y,1),P(0,y,1.7)],'#c5ae89');
  }
  face(-4.8,1.4,0,2.2,linear(ctx,P(-5,0),P(0,0),['#9e876a','#e7d5b0','#fff7de','#fffbe8','#d0bb96']));
  stroke(ctx,ridge(0,2.2),'#fffce7',1);
  for(let s=1;s<=6;s++){
    const y=string(s,0);
    stroke(ctx,[P(-4.8,y,top(y)+1.4),P(0,y,top(y)+2.2)],'#806342',sx*gauges[s-1]+1.5);
    wire(ctx,g,s,[P(...openString(s,4.9)),P(...atNut(s))]);
  }
}

export function drawNeck(ctx,g,light=false) {
  const {w,h,P,b,sx,sy,angle}=g;
  const a=Math.max(0,g.a);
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
  if(g.a<=0)drawHead(ctx,g,light);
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
  for(let f=1;f<=lastFret;f++) {
    const x=fret(f); if(x<a||x>b)continue;
    stroke(ctx,segment(x+.45,0),'#1a0e0a90',clamp(3.9*sx,3,16));
  }
  ctx.restore();
  stroke(ctx,upper,'#cda780',1.2);
  stroke(ctx,lower,'#a67c53',1.35);
  const strip=(x1,x2,z1,z2,c)=>{
    band(ctx,[...segment(x1,z1),...segment(x2,z2).reverse()],c);
  };
  if(g.a<=0)drawNut(ctx,g);
  for(let f=1;f<=lastFret;f++) {
    const x=fret(f); if(x<a||x>b)continue;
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
    const points=widths.map(x=>{ const y=string(s,x); return P(x,y,top(y)+action(x)+gauges[s-1]*.5); });
    const thick=clamp(gauges[s-1]*sy,1.05,5.5);
    stroke(ctx,widths.map(x=>P(x+.3,string(s,x)+.6)),'#0b060597',thick+1.4);
    wire(ctx,g,s,points);
  }
  drawFrets(ctx,g,light);
}

// La numeración sigue el instrumento, incluso fuera de la posición de la mano.
export function drawFrets(ctx,g,light,overlay=false){
  const {P,low,high,w,h}=g;
  ctx.save();
  if(overlay){
    ctx.strokeStyle=light?'#fcfbf6ed':'#131417e8';
    ctx.lineWidth=3;ctx.lineJoin='round';
  }
  ctx.textBaseline='middle';ctx.textAlign='center';
  ctx.font='600 '+(w<430?'11':'12')+'px system-ui, sans-serif';
  for(let f=low===0?0:1;f<=lastFret;f++) {
    const x=center(f), y=edge(x);
    const [px,py]=P(x,y,top(y)-9.9);
    const pad=f===0?14:f<10?6:10;
    if(px<pad || px>w-pad || (g.front?py<16:py>h-16))continue;
    const label=f?String(f):'Aire',ly=g.front?Math.max(10,py-16):Math.min(h-10,py+16);
    const active=f>=low && f<=high;
    ctx.fillStyle=light?(active?'#242422':'#605d55'):(active?'#f8f7f2':'#bab8b1');
    if(overlay)ctx.strokeText(label,px,ly);
    ctx.fillText(label,px,ly);
  }
  ctx.restore();
}

// Superficie de contacto de cada cuerda. La mano y los controles táctiles usan
// exactamente los mismos puntos y la misma transformación de cámara.
export function contact(s,f,offset=0) {
  // La yema pisa detrás del metal. Conservar margen para el calibre y
  // para escalonar dos dedos que comparten el mismo traste.
  if(f===0)return openString(s,10);
  const x=clamp(fret(f)-Math.min(8,(fret(f)-fret(f-1))*.36)+offset,
    fret(f-1)+3,fret(f)-3);
  const y=string(s,x);
  return [x,y,top(y)+action(x)+gauges[s-1]*.5];
}
export function handGeometry({width:w,height:h,low,high,angle=.51,turn=-.17,left=false,front=false}){
  const a=fret(low-1), b=fret(high), mid=(a+b)/2;
  const mirror=!!left!==!!front;
  // Reservar altura para la pala inclinada cuando la cejuela entra en cuadro.
  // El encuadre depende del ejercicio y se mantiene fijo durante la reproducción.
  const zoom=Math.min((w-(low<=1?54:46))/(b-a),h/113);
  const reveal=clamp((w/(2*zoom)-mid+23)/45,0,1);
  const cap=Math.min(.42,17/((b-a)*Math.max(.01,Math.sin(angle))));
  turn=clamp(turn,-cap,cap);
  if(turn<0)turn*=1-.46*reveal;
  const ct=Math.cos(turn),st=Math.sin(turn),ca=Math.cos(angle),sa=Math.sin(angle);
  const sg=front?-1:1,sw=mirror?-1:1;
  const limit=Math.max(edge(a),edge(b))*ca+Math.abs(st*sa)*(b-a)*.5+sa*8;
  const head=Math.max(...tuners.map(({u,y})=>(y+28)*ca-((face(u)-12)*ct+(u+mid)*st)*sa));
  // En un teléfono se conserva el tamaño de los puntos aunque haya que recortar la pala.
  const available=clamp((w-410)/400,0,1);
  const topRoom=limit+Math.max(0,head-limit)*reveal*available;
  const sy=Math.min(Math.max(zoom*1.15,Math.min(zoom*1.38,2.42)),h/(edge(mid)*2+63),
    Math.max((h-12)/(topRoom+72),Math.min(h/114,1.95)));
  const sx=Math.min(zoom,sy*(1-.04*reveal));
  const shift=clamp((mid+159)*sx*ct-w/2,0,Math.min(w*.13,Math.max(0,w/2-(b-a)*sx/2-40)));
  const inset=w<720?14:20;
  const offset=(w<400?7:11)+shift*reveal;
  const nutSpace=w/2+offset-mid*ct*sx;
  // Si la cejuela entra por el borde, encuadrarla con la leyenda completa.
  const clearance=2*inset+6*sx+2;
  const extra=nutSpace>=0?Math.max(0,clearance-nutSpace):0;
  const centerX=w/2+sw*(offset+extra);
  const nutTop=edge(0)*ca+(-mid*st+11*ct)*sa;
  const margin=Math.max(21+limit*sy,Math.min(8+topRoom*sy,h-63*sy),
    nutSpace>=0?19+nutTop*sy:0);
  const centerY=front?margin:h-margin;
  const proj=(x,y,z=top(y))=>{
    const dep=z*ct-(x-mid)*st;
    return [centerX+sw*((x-mid)*ct+z*st)*sx,centerY+sg*(y*ca-dep*sa)*sy, dep*ca+y*sa];
  };
  const P=(x,y,z)=>proj(x,y,z).slice(0,2);
  const point=(s,f)=>P(...contact(s,f));
  // Las etiquetas van del lado de las clavijas, dejando libre el primer traste.
  // Reservar sitio para los círculos de las cuerdas al aire junto a la cejuela.
  const anchor=P(low===0?-25:-19,0,-1.5)[0];
  const labelX=clamp(anchor,inset,w-inset);
  const beyondNut=sw*(labelX-P(0,0)[0])<0;
  const labelY=s=>{
    const [x,y]=P(...atNut(s));
    const [tx,ty]=beyondNut?P(...tuners[s-1].end):point(s,high);
    return y+(labelX-x)*(ty-y)/(tx-x);
  };
  const first=labelY(1), sixth=labelY(6);
  const pitch=Math.max(12,Math.abs(first-sixth)/5);
  const pad=2.5*pitch+11;
  const middle=clamp((first+sixth)/2,pad,h-pad);
  const stringLabel=s=>[labelX,middle+sg*(s-3.5)*pitch];
  const extent=(w*.55+42+shift*reveal+extra)/(sx*ct);
  const inside=(x,y,z)=>{
    if(z>=0)return false;
    const u=x+z*st/ct, v=y-z*sa/(ca*ct);
    if(u<0)return false;
    return v>=-edge(u) && v<=edge(u)+Math.min(9,-z)*sa/(ca*ct);
  };
  return {P,proj,inside,point,stringLabel,sx,sy,a:mid-extent,b:mid+extent,low,high,angle,turn,w,h,left,front,mirror};
}
