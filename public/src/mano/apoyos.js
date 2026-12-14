// Una digitación describe qué suena. El plan también conserva los contactos
// silenciosos y las posiciones de espera. Todo se calcula por frase, para
// que recorrer la tab en pausa produzca la misma postura que escucharla.
import {fret,contact,clamp} from './diapason.js';

const id=x=>String(x?.id??x??'');
const single=notes=>notes?.length===1 ? notes[0] : null;
const slide=e=>e?.tech==='/' || e?.tech==='\\';
const starts=e=>e?.ann && !/^(simile|≈)$/i.test(e.ann) && !slide(e) && !['h','p'].includes(e.tech);
const span=120; // Separación máxima de apoyos simultáneos del modelo (mm).
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];

// En los saltos sobre forma de Mi, la mano derecha recorre un acorde que
// sigue armado durante la ida y la vuelta. La extensión de la prima pide
// el meñique que estaba en la cuarta. La figura puede cruzar un renglón.
function chordShapes(steps) {
  for(let i=0;i<steps.length;){
    const first=single(steps[i].played);
    if(first?.s!==6 || first.d!==1){i++;continue;}
    const group=steps.slice(i,i+16);
    const third=group.find(t=>single(t.played)?.s===3)?.played[0];
    const f=first.f;
    if(!third || (third.f!==f && third.f!==f+1)){i++;continue;}
    const shape=[{s:6,f,d:1},{s:5,f:f+2,d:3},{s:4,f:f+2,d:4},
      {s:3,f:third.f,d:third.f===f?1:2},{s:2,f,d:1},{s:1,f,d:1}];
    for(const item of group){
      const n=single(item.played);
      if(!n || n.s===6 && n.f!==f)break;
      const extension=n.s===1 && n.f>f && n.d===4;
      if(!extension && !shape.some(p=>p.s===n.s&&p.f===n.f&&p.d===n.d))break;
      item.supports=shape.filter(p=>p.s!==n.s && !(extension&&p.d===4));
      // Incluso al extender el meñique, la cejilla no se acorta.
      if(extension)item.supports.push(shape[5]);
      item.chord=true;
      item.base=f;
      item.guide=shape;
    }
    i+=group.length;
  }
}
// Posición compartida por las cuerdas que entran en la misma apertura.
// Se calcula sobre grupos de notas, para que una repetición o un ligado
// no arrastre la palma. Los libres se preparan para su propio destino.
// Coeficientes de muñeca del modelo, por dedo y por cuerda del balanceo.
// El medio permite más extensión que el meñique.
const wrist=[[.3,.66,.93],[.46,.82,1.04],[.32,.63,.9],[0,.18,.33]];
const mean=a=>a.reduce((v,x)=>v+x,0)/a.length;
function prepareAcrossStrings(groups) {
  if(groups.length<2)return;
  const centers=groups.map(({guide,steps})=>{
    const contacts=guide.map(p=>contact(p.s,p.f));
    const width=clamp(fret(guide[0].f+1)-fret(guide[0].f),17,25);
    const xs=contacts.map(([x],i)=>x-(guide[i].d-2.5)*width);
    const rock=steps.find(t=>t.rock)?.rock;
    const tilt=rock?wrist[rock.d-1][rock.depth]:0;
    return {x:mean(xs),y:mean(contacts.map(p=>p[1])),tilt};
  });
  // Un cambio de registro sí exige mover el pulgar. Dentro de la misma
  // posición, repartir entre los dedos las pequeñas extensiones de traste.
  for(let start=0;start<groups.length;){
    let lo=Infinity,hi=-Infinity,end=start;
    for(;end<groups.length;end++){
      const x=centers[end].x;
      if(Math.max(hi,x)-Math.min(lo,x)>36)break;
      lo=Math.min(lo,x);
      hi=Math.max(hi,x);
    }
    const origin=(lo+hi)/2;
    for(let i=start;i<end;i++)centers[i].origin=origin;
    start=end;
  }
  for(const [i,g] of groups.entries()){
    const c=centers[i], prev=centers[i-1], next=centers[i+1];
    const near=(q)=>q && Math.abs(q.x-c.x)<65?q:c;
    // Acompañar la travesía de graves a agudas con la muñeca.
    const y=(near(prev).y+2*c.y+near(next).y)/4;
    const x=c.origin+.20*(clamp(near(prev).origin-c.origin,-30,30)+clamp(near(next).origin-c.origin,-30,30));
    const tilt=Math.max(c.tilt,near(prev).tilt*.68,near(next).tilt*.68);
    const ready=[];
    for(let d=1;d<=4;d++){
      if(g.guide.some(n=>n.d===d))continue;
      const seek=sign=>{
        for(let j=1;j<=3;j++){
          const k=i+j*sign;
          if(!groups[k]||Math.abs(centers[k].origin-c.origin)>53)break;
          const n=groups[k].guide.find(n=>n.d===d);
          if(n)return {point:contact(n.s,n.f),weight:1/j};
        }
      };
      const last=seek(-1),soon=seek(1);
      if(!last&&!soon)continue;
      // Un dedo que acaba de soltar queda cerca de la cuerda para apagarla.
      // Si vuelve a entrar, ya viaja hacia la nota que le toca.
      const a=(last?.weight||0)*.68,b=soon?.weight||0;
      const point=[0,1,2].map(k=>((last?.point[k]||0)*a+(soon?.point[k]||0)*b)/(a+b));
      ready[d-1]={point,amount:clamp((a+b)*.95,0,1)};
    }
    for(const step of g.steps)step.stance={x,y,ready,tilt};
  }
}

// Una basculación tiene una dirección física independiente del sentido
// musical. Al volver se recorre la misma superficie en orden inverso.
function planTravel(steps,events){
  for(let i=1;i<steps.length;i++){
    const d=steps[i].roll;
    if(!d)continue;
    const j=i-1;
    while(steps[i+1]?.roll===d)i++;
    const run=steps.slice(j,i+1);
    const bass=Math.max(...run.map(p=>p.played[0].s));
    const treble=Math.min(...run.map(p=>p.played[0].s));
    if(bass-treble>2)continue;
    const f=run[0].played[0].f;
    const touch=step=>{
      const p=[...step.played,...step.supports].find(p=>p.d===d && p.f===f && p.s>=treble && p.s<=bass);
      if(!p || step.chord)return false;
      step.rock={d,depth:bass-p.s};
      return true;
    };
    run.forEach(touch);
    // Conservar la cara del índice bajo un ligado de ida y vuelta.
    for(let k=j-1;k>=0&&!starts(events[k+1]);k--)if(!touch(steps[k]))break;
    for(let k=i+1;k<steps.length&&!starts(events[k]);k++)if(!touch(steps[k]))break;
  }
  let groups=[];
  const finish=()=>{prepareAcrossStrings(groups);groups=[];};
  for(const [i,step] of steps.entries()){
    if(!step.played.length || (step.chord && step.base)){
      finish();
      continue;
    }
    // Am → C, por ejemplo, conserva el índice y el medio. El anular
    // puede cambiar de cuerda sin llevarse toda la palma.
    const last=groups.at(-1)?.steps.at(-1);
    if(step.chord){
      const common=last?.chord&&step.played.some(p=>
        last.played.some(q=>p.s===q.s&&p.f===q.f&&p.d===q.d));
      if(!common)finish();
    }else if(last?.chord||starts(events[i])||slide(events[i]))finish();
    if(step.guide!==groups.at(-1)?.guide)groups.push({guide:step.guide,steps:[]});
    groups.at(-1).steps.push(step);
  }
  finish();
  // Los silencios cortan la frase, pero al soltar la presión la palma
  // sigue en el lugar de la última nota.
  steps.forEach((step,i)=>{
    if(!step.played.length && steps[i-1]?.stance)step.stance=steps[i-1].stance;
  });
}

export function planHands(events,digits,options={}) {
  const exercise=id(options.exercise);
  const steps=events.map((event,k)=>{
    const played=(event.notes||[]).map(({s,f},i)=>({s,f,d:digits[k][i]})).filter(n=>n.f>0&&n.d);
    return {played,supports:[],guide:played,chord:played.length>1};
  });
  if(exercise==='acorde-mayor-menor'||exercise.includes('salto-de-cuerda-acordes'))chordShapes(steps);
  // En un cambio de acorde anticipar el espacio de un dedo vecino en
  // el mismo traste. El dedo común mantiene el sitio exacto de la yema.
  const pivots=new Map();
  for(const step of steps){
    if(!step.chord || step.base){pivots.clear();continue;}
    const keys=new Set();
    for(const n of step.played){
      const key=n.s+'-'+n.f+'-'+n.d;
      keys.add(key);
      if(!pivots.has(key))pivots.set(key,[]);
      const run=pivots.get(key);
      run.push(step);
      const count=a=>a.filter(p=>p.f===n.f&&p.d!==n.d&&Math.abs(p.s-n.s)<=2).length;
      const best=run[0].grip?.[n.d-1]||run[0].played;
      const grip=count(step.played)>count(best)?step.played:best;
      for(const s of grip===best?[step]:run){
        s.grip??=[];
        s.grip[n.d-1]=grip;
      }
    }
    for(const k of pivots.keys())if(!keys.has(k))pivots.delete(k);
  }
  const line=k=>!steps[k]?.chord && single(steps[k]?.played);
  const legato=exercise.includes('ligado');
  for(let i=0;i<steps.length;) {
    const first=line(i);
    if(!first){i++;continue;}
    // Una posición por grupo de dedos sobre una misma cuerda. Cambiar de
    // digitación, deslizar o estirar demasiado inicia otra posición.
    const guide=[];
    let end=i;
    for(;end<steps.length;end++){
      const p=line(end);
      if(!p||p.s!==first.s||end>i&&(starts(events[end])||slide(events[end])))break;
      if(guide.some(n=>n.d===p.d && n.f===p.f))continue;
      if(guide.some(n=>(n.f-p.f)*(n.d-p.d)<=0 || Math.abs(fret(n.f)-fret(p.f))>span))break;
      guide.push(p);
    }
    const base=Math.max(1,median(guide.map(n=>n.f-n.d+1)));
    for(let k=i;k<end;k++){
      const item=steps[k], n=line(k);
      item.base=base;
      item.guide=guide;
      const add=p=>{
        if(p.d>=n.d||p.f>=n.f||item.supports.some(q=>p.d===q.d))return;
        // No obligar a sostener dos extremos de una extensión larga.
        if(fret(n.f)-fret(p.f)>span)return;
        item.supports.push(p);
      };
      // Al ascender se descarga el dedo anterior sin levantarlo. Al bajar
      // se prepara la nota de destino antes de que salga el dedo superior.
      if(k>i){
        const before=steps[k-1];
        [before.played[0],...before.supports].forEach(add);
      }
      for(let j=k+1;j<end;j++){
        const p=line(j);
        if(p.f>line(j-1).f)break;
        add(p);
      }
    }
    i=end;
  }
  steps.forEach((step,i)=>{
    const n=line(i), prev=line(i-1);
    if(n&&prev && !starts(events[i])) {
      if(n.s===prev.s){
        if((slide(events[i])||legato) && n.d===prev.d && n.f!==prev.f)step.slide=n.d;
        else if(['p','h'].includes(events[i].tech)||legato) {
          if(n.f<prev.f && prev.d>n.d && fret(prev.f)-fret(n.f)<=span){
            step.pull=prev.d;
            // Si las tres notas exigen demasiada apertura, el índice llega
            // con la nota intermedia, una vez que el meñique quedó libre.
            const source=steps[i-1];
            if(!source.supports.some(p=>p.d===n.d)){
              source.supports=source.supports.filter(p=>p.f!==n.f && (p.d-n.d)*(p.f-n.f)>0);
              source.supports.push(n);
              source.guide=[prev,...source.supports];
              source.base=Math.max(1,n.f-n.d+1);
            }
          }
          if(n.f>prev.f && prev.d<n.d)step.hammer=n.d;
        }
      }else if(n.f===prev.f && n.d===prev.d && Math.abs(n.s-prev.s)===1){
        // En un barrido la presión pasa de una cuerda a la vecina.
        step.roll=n.d;
      }
    }else if(prev && events[i].tech==='p' && events[i].notes?.[0]?.f===0 && events[i].notes[0].s===prev.s){
      step.pull=prev.d;
    }
    if(!step.played.length){
      // Una cuerda al aire o un silencio libera las yemas sin enviar la
      // mano a la cejuela. No arrastrar apoyos hasta la próxima frase.
      const ref=steps[i-1]?.guide.length?steps[i-1]:steps[i+1];
      step.guide=ref?.guide||[];
      step.base=ref?.base;
    }
  });
  planTravel(steps,events);
  return steps;
}
