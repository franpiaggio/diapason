// Mano izquierda WebXR, en milímetros reales y en el mismo espacio de la guitarra.
// Las cuatro cadenas se resuelven con dos segmentos rígidos y un ángulo de
// ataque en la última falange. Los huesos de la palma mantienen su relación.
import {mesh} from './malla.js';
import {fret,clamp,contact} from './diapason.js';
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(v,t)=>[v[0]*t,v[1]*t,v[2]*t];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const len=v=>Math.hypot(...v);
const unit=v=>mul(v,1/(len(v)||1));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const reject=(x,n)=>sub(x,mul(n,dot(x,n)));
const arr=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const read=(p,i)=>p.slice(3*i,3*i+3);
const B=arr(25,i=>read(mesh.bones,i));
const anchor=[-32,-31,14];
const bases=[18,13,8,3];
const ext=[11.1,12.6,11.6,9.6];
const lengths=B.map((p,i)=>i?len(sub(B[i-1],p)):0);
const count=mesh.positions.length/3;
const weights=arr(count,i=>{
  const parts=[];
  for(let k=4*i;k<4*i+4;k++)if(mesh.weights[k]){
    const j=mesh.joints[k], w=mesh.weights[k];
    parts.push({j,w,v:sub(read(mesh.positions,i),B[j])});
  }
  return parts;
});
// Intensidad de la marca de contacto. Se difumina antes de la articulación.
export const fingerIds=weights.map(parts=>{
  const {j}=parts.reduce((a,b)=>b.w>a.w?b:a);
  const d=4-Math.floor(j/5);
  const m=bases[d-1];
  if(!d||j>m)return [0,0];
  const p=add(parts[0].v,B[parts[0].j]);
  const e=unit(sub(B[m-3],B[m-2]));
  return [d,clamp((dot(sub(p,B[m-2]),e)+10)/22,0,1)];
});
function two(a,c,l,r,pole){
  const ac=sub(c,a), d=clamp(len(ac),Math.abs(l-r)+.01,l+r-.01), n=unit(ac);
  const u=(l*l-r*r+d*d)/(2*d), h=Math.sqrt(Math.max(0,l*l-u*u));
  return add(add(a,mul(n,u)),mul(unit(reject(pole,n)),h));
}
function basis(forward,lateral,sign){
  const f=unit(forward),x=unit(reject(lateral,f));
  return [x,f,mul(cross(x,f),sign)];
}
const reference=B.map((p,j)=>j?basis(sub(B[j-1],p),[0,0,1],1):null);
function frame(j,dir,lateral){
  const old=reference[j], next=basis(dir,lateral,-1);
  return [0,1,2].map(i=>add(mul(next[0],old[0][i]),add(mul(next[1],old[1][i]),mul(next[2],old[2][i]))));
}
function apply(m,v){
  return [0,1,2].map(k=>m[0][k]*v[0]+m[1][k]*v[1]+m[2][k]*v[2]);
}
// El pulgar queda al otro lado de la madera. Evitar que rote sobre sí mismo.
function swivel(m,j,dir){
  const a=unit(apply(m,sub(B[j-1],B[j]))),b=unit(dir),k=cross(a,b);
  return m.map(v=>add(v,add(cross(k,v),mul(cross(k,cross(k,v)),1/Math.max(.01,1+dot(a,b))))));
}
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const neutral=[-1.5,-.5,.5,1.5];
const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
function palmFrame(bar){
  const tilt=.22,s=Math.sin(tilt),c=Math.cos(tilt),sn=Math.sin(1.02),cs=Math.cos(1.02);
  const yaw=bar*.37,u=Math.sin(yaw),v=Math.cos(yaw);
  // La línea de nudillos cae hacia el meñique. En cejilla la muñeca
  // adelanta los nudillos libres para conservar el alcance de los demás.
  return [[cs*s,sn,-cs*c],[sn*s,-cs,-sn*c],[c,0,s]].map(([x,y,z])=>[x*v-y*u,x*u+y*v,z]);
}
const barDir=unit([0,1,-.096]), barMid=unit([0,1,-.067]);
function barPose([x,y,z]){
  const pip=[x+.2,y+6.5-(lengths[16]+ext[0])-lengths[17],z+9.3];
  const dip=add(pip,mul(barMid,lengths[17]));
  const mcp=add(pip,[4,-Math.sqrt(lengths[18]**2-16-(10-pip[2])**2),10-pip[2]]);
  return {pip,dip,root:sub(mcp,apply(palmFrame(1),sub(B[18],anchor)))};
}
// Los dedos que comparten un traste se escalonan en el ancho disponible.
function tip(n,shape){
  const nearby=shape.filter(p=>p.f===n.f&&p.d!==n.d&&Math.abs(p.s-n.s)<=2);
  if(!nearby.length)return contact(n.s,n.f);
  const before=nearby.filter(p=>p.d<n.d).length;
  const spacing=Math.min(12,(fret(n.f)-fret(n.f-1)-6)/nearby.length);
  return contact(n.s,n.f,3-(nearby.length-before)*spacing);
}
export function placement(notes,low=1,plan={}){
  const played=notes.filter(n=>n.f>0&&n.d>=1&&n.d<=4);
  const shape=played.concat(plan.supports||[]);
  const guide=plan.guide?.length?plan.guide:shape;
  const position=plan.base??(guide.length?Math.max(1,mean(guide.map(n=>n.f-n.d+1))):Math.max(1,low));
  const slots=neutral.map((_,i)=>contact(3,position+i)[0]);
  const refs=guide.map(n=>tip(n,guide));
  const y=plan.stance?.y??clamp(refs.length?mean(refs.map(p=>p[1])):0,-20,21);
  const index=shape.filter(n=>n.d===1).sort((a,b)=>b.s-a.s);
  const bar=index.length>1&&index[0].s-index.at(-1).s>=4&&index.every(p=>p.f===index[0].f)?1:0;
  const origin=plan.stance?.x??mean(slots)+(guide.length?mean(refs.map(([x],i)=>x-slots[guide[i].d-1])):0);
  const keys=neutral.map((dx,i)=>{
    const n=i===0?index[0]:shape.find(p=>p.d===i+1);
    if(n)return tip(n,plan.grip?.[i]||(bar?guide:shape));
    const near=guide.find(p=>p.d===i+1);
    // Preparar el siguiente ataque a escasos milímetros. Los otros dedos
    // conservan su curva natural en vez de extenderse al máximo.
    const x=origin+dx*clamp(slots[2]-slots[1],17,25);
    const [tx,ty,tz]=near?tip(near,guide):[x,y+[-2,1.5,.5,-4][i],2];
    const prep=plan.stance?.ready[i];
    if(prep){
      const {point,amount}=prep;
      return [tx+clamp(point[0]-tx,-18,18)*amount,ty+clamp(point[1]-ty,-18,18)*amount,
        mix(6.8,point[2]+2.65,amount)];
    }
    return [tx,ty,tz+(near?2.95:4.1+[.8,0,.5,1.1][i])];
  });
  // La muñeca acompaña el cruce de cuerdas. Reservar unos 62 mm para
  // curvar los dedos y mantener el nudillo del meñique (9 mm detrás
  // del centro de la mano) por delante de la madera al bascular.
  const tilt=plan.stance?.tilt||0;
  const root=bar?barPose(keys[0]).root:[origin,y-62-2*tilt,Math.max(10,12+y*.18-4*tilt)];
  const pinkyDown=shape.some(n=>n.d===4);
  if(bar){
    // La cejilla fija la palma y adelanta 12 mm el nudillo exterior.
    // Sólo el meñique libre puede adelantarse con él.
    if(!pinkyDown)keys[3][1]=Math.max(keys[3][1],root[1]+65);
  }else{
    // Respetar el alcance del dedo más corto también en acordes abiertos.
    const reach=keys[3][0]-root[0]-32;
    const high=Math.hypot(reach,keys[3][1]-root[1],keys[3][2]-root[2]+9);
    if(high>66){
      if(pinkyDown)root[1]+=high-66;
      else keys[3][1]-=high-66;
    }
  }
  const hot=neutral.map((_,i)=>played.some(n=>n.d===i+1)?1:0);
  const down=neutral.map((_,i)=>shape.some(n=>n.d===i+1)?1:0);
  // Evitar que una yema libre atraviese un dedo que se extendió a otro traste.
  let gap=14;
  for(let i=0;i<4;i++)if(down[i]){
    for(let j=i+2;j<4;j++)if(down[j])gap=Math.min(gap,(keys[j][0]-keys[i][0])/(j-i));
  }
  // Acotar los libres entre dos apoyos fijos sin alterar la digitación.
  for(let i=1;i<4;i++)if(!down[i])keys[i][0]=Math.max(keys[i][0],keys[i-1][0]+gap);
  for(let i=2;i>=0;i--)if(!down[i])keys[i][0]=Math.min(keys[i][0],keys[i+1][0]-gap);
  // En trastes estrechos el dedo intermedio espera a un costado de
  // la cuerda si no cabe entre dos apoyos de la digitación escrita.
  if(gap<12)for(let i=1;i<3;i++)if(!down[i]&&down[i-1]&&down[i+1]){
    const away=Math.sqrt(12**2-gap**2);
    keys[i][1]=Math.max(keys[i][1],Math.max(keys[i-1][1],keys[i+1][1])+away);
  }
  const rock=neutral.map((_,i)=>plan.rock?.d===i+1?1:0);
  const depth=rock.map(on=>on?plan.rock.depth:0);
  const pressure=neutral.map((_,i)=>(bar&&i===0) || rock[i]
    ? played.filter(p=>p.d===i+1).map(p=>contact(p.s,p.f)[1]) : null);
  return {root,keys,hot,down,bar,pressure,rock,depth,pull:plan.pull,hammer:plan.hammer,slide:plan.slide,roll:plan.roll};
}
export function blendPose(a,b,t){
  if(t<=0)return a;
  if(t>=1)return b;
  const ease=smooth(t);
  const interpolate=(x,y,r=ease)=>x.map((v,i)=>mix(v,y[i],r));
  const keys=b.keys.map((p,i)=>{
    const prev=a.keys[i], d=i+1;
    const shift=Math.hypot(p[0]-prev[0],p[1]-prev[1]);
    if(shift<.001 && Math.abs(p[2]-prev[2])<.001)return p;
    const held=a.down[i]>.5, lands=b.down[i]>.5;
    const slide=b.slide===d && held && lands;
    const roll=b.roll===d && held && lands;
    const pull=b.pull===d && held, hammer=b.hammer===d && lands;
    // El dedo que sigue sonando sale al final. El de apoyo tiene tiempo
    // para llegar antes a la cuerda nueva, sin cortar la nota en curso.
    const out=held&&!lands&&a.hot[i]>.5;
    const crossing=lands&&!held&&b.hot[i]>.5&&a.hot.some((v,j)=>v>.5&&Math.abs(a.keys[j][1]-p[1])>5);
    // Al desplazarse de posición todos siguen la palma en el eje del mástil.
    const phase=Math.abs(p[0]-prev[0])>2?ease:hammer?smooth((t-.41)/.59):pull?smooth((t-.38)/.62):
      out?smooth((t-.4)/.60):crossing?smooth(t/.78):
      held&&lands&&a.hot[i]<.5?smooth(t/.83):ease;
    const q=interpolate(prev,p,phase);
    if(slide||roll)return q;
    // La yema que deja de sonar se aparta tarde. Los dedos que ya
    // estaban libres no tienen por qué despegar juntos.
    if(out && shift<17)q[2]=mix(prev[2],p[2],smooth((t-.4)/.6));
    if(pull)q[1]-=2.2*Math.sin(phase*Math.PI);
    if(hammer)q[2]+=1.2*Math.sin(Math.PI*phase);
    // Un traslado necesita despeje. Un cambio de presión vertical, no.
    if(shift>1 && (held || lands)){
      const arc=Math.min(held&&lands?4.4:1.65,shift*.33);
      q[2]+=arc*Math.sin(phase*Math.PI);
    }
    return q;
  });
  // Al dejar la cuerda se afloja la presión desde el último apoyo.
  // Interpolar también la profundidad simularía una pasada en reversa.
  const rock=interpolate(a.rock,b.rock);
  const depth=rock.map((w,i)=>w?mix(a.depth[i]*a.rock[i],b.depth[i]*b.rock[i],ease)/w:0);
  return {root:interpolate(a.root,b.root),keys,pressure:t<.82?a.pressure:b.pressure,bar:mix(a.bar,b.bar,ease),
    rock,depth,hot:interpolate(a.hot,b.hot,smooth((t-.64)/.36)),down:interpolate(a.down,b.down)};
}
// Apertura desde el nudillo. El índice se flexiona en un solo plano
// incluso en espera. Sólo su propio balanceo puede modificar ese plano.
function spreadPlane(pose,i,dx,dy){
  if(!pose.spread || pose.bar || (i!==0 && i!==3))return 0;
  const {keys,rock}=pose;
  if(i===0)return 1-rock[0];
  const space=keys[3][0]-keys[2][0];
  return smooth((dx-2)/12)*smooth((space-17)/12)*smooth((dy-39)/11)*(1-Math.max(...rock));
}
export function solvePose(pose) {
  const {root,keys,hot}=pose;
  const bar=pose.bar||0, palm=palmFrame(bar);
  const joints=B.map(p=>add(root,apply(palm,sub(p,anchor))));
  const transforms=B.map(()=>palm);
  for(let i=0;i<4;i++){
    const j=bases[i], mcp=joints[j], goal=keys[i];
    const dx=goal[0]-mcp[0], dy=goal[1]-mcp[1];
    const side=unit([1,-clamp(dx/Math.max(35,dy),-.55,.55),0]);
    const reach=len(sub(goal,mcp));
    // Favorecer una curva continua entre ambas articulaciones. La búsqueda
    // fina evita que el nudillo salte al pasar de un ángulo discreto a otro.
    const a=lengths[j], b=lengths[j-1], distal=lengths[j-2]+ext[i];
    const spread=spreadPlane(pose,i,dx,dy);
    const inward=i===3?-Math.min(.29,dx*.0145):-dx*.004;
    const pole=[mix(dx*.004,inward,spread),-.23,1];
    const normal=spread?unit(cross(sub(goal,mcp),pole)):null;
    // La malla del índice gira sobre el mismo eje en las tres falanges.
    const lateral=i===0&&normal?unit(add(mul(side,1-spread),mul(normal,spread))):side;
    let best=Infinity,dir,dip,chosen;
    for(const step of [.066,.009,.0012]){
      const lo=chosen==null?-.55:Math.max(-.55,chosen-8*step);
      const hi=chosen==null?1.2:Math.min(1.2,chosen+8*step);
      for(let t=lo;t<=hi;t+=step){
        // La última falange se flexiona en el mismo plano sin mover la yema.
        const axis=[clamp(dx/80,-.38,.38),Math.sin(t),-Math.cos(t)];
        const v=unit(normal?sub(axis,mul(normal,dot(axis,normal)*spread)):axis);
        const p=sub(goal,mul(v,distal)), dist=len(sub(p,mcp));
        const err=10*Math.max(0,dist-a-b+1,a-b+3-dist)+Math.abs(t-(.24+(reach-57)*.009))
          +Math.max(0,.61*(a+b)-dist)*.07;
        if(err>=best)continue;
        const mid=two(mcp,p,a,b,pole),qr=unit(sub(p,mid));
        const flex=Math.acos(clamp((dist*dist-a*a-b*b)/(2*a*b),-1,1));
        const last=Math.acos(clamp(dot(qr,v),-1,1));
        const loss=err+2*(Math.abs(last-.64*flex)+3*Math.max(0,last-1.34,flex-1.78));
        if(loss<best){best=loss;dir=v;dip=p;chosen=t;}
      }
    }
    // De la punta a la cara inferior de la falange distal. La coordenada
    // de presión recorre las cuerdas, la punta se mantiene junto al bordón.
    const rock=pose.rock[i];
    if(rock){
      const weight=rock,depth=pose.depth[i];
      const angle=depth<=1?mix(.62,1.12,depth):mix(1.12,1.45,depth-1);
      const axis=[0,Math.sin(angle),-Math.cos(angle)];
      const normal=[0,-Math.cos(angle),-Math.sin(angle)];
      const pad=(depth<1?mix(3.35,6.7,depth):6.7)*(i===3?.86:1);
      const along=distal*.92-depth*8.8;
      const pivot=sub(sub(goal,mul(axis,along)),mul(normal,pad));
      dir=unit(add(mul(dir,1-weight),mul(axis,weight)));
      dip=add(mul(dip,1-weight),mul(pivot,weight));
    }
    if(!i&&bar){
      const straight=barPose(keys[0]);
      dir=unit(add(mul(dir,1-bar),mul(barDir,bar)));
      dip=add(mul(dip,1-bar),mul(straight.dip,bar));
    }
    const c=a+b-.001;
    if(len(sub(dip,mcp))>c)dip=add(mcp,mul(unit(sub(dip,mcp)),c));
    const pip=two(mcp,dip,a,b,pole);
    joints[j-1]=pip; joints[j-2]=dip; joints[j-3]=add(dip,mul(dir,lengths[j-2]));
    transforms[j]=frame(j,sub(pip,mcp),lateral);
    transforms[j-1]=frame(j-1,sub(dip,pip),lateral);
    transforms[j-2]=frame(j-2,dir,lateral);
  }
  const thumbBase=joints[23], thumbTarget=add(root,[-12,56,-33]);
  thumbTarget[1]=clamp(thumbTarget[1]*.22,-4,4);
  thumbTarget[2]=-29;
  const thumbDir=unit([.35,.94,.27]);
  const ip=sub(thumbTarget,mul(thumbDir,lengths[21]+9.9));
  joints[21]=ip;
  joints[22]=two(thumbBase,ip,lengths[23],lengths[22],[-.09,-.2,-1]);
  joints[20]=add(ip,mul(thumbDir,lengths[21]));
  for(let j=23;j>=21;j--)transforms[j]=swivel(palm,j,sub(joints[j-1],joints[j]));
  const xyz=new Float32Array(3*count);
  for(let i=0;i<count;i++){
    for(const {j,w,v} of weights[i]){
      const p=joints[j],m=transforms[j];
      for(let k=0;k<3;k++)xyz[3*i+k]+=w*(p[k]+m[0][k]*v[0]+m[1][k]*v[1]+m[2][k]*v[2]);
    }
  }
  return {xyz,joints,hot,keys,pressure:pose.pressure};
}
