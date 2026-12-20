import {types,phrase,keyFor} from './musica.js'
import {score} from './partitura.js'
import {stage} from './escena.js'
import {icon,diagram} from './iconos.js'
import * as audio from './audio.js'

const $=id=>document.getElementById(id)
const all=selector=>Array.from(document.querySelectorAll(selector))
const press=(el,on)=>el.setAttribute('aria-pressed',String(on))
const title=(el,value)=>{el.title=value;el.setAttribute('aria-label',value)}
const limit=(v,a,b)=>Math.min(b,Math.max(a,v))
const number=(x,def,min,max)=>x!==null&&Number.isInteger(+x)?limit(+x,min,max):def
const query=new URLSearchParams(location.search)
const fingers=['Al aire','Índice','Medio','Anular','Meñique']
let kind=Object.hasOwn(types,query.get('modo'))?query.get('modo'):'arp'
let pc=number(query.get('raiz'),0,0,11)
let typeId=types[kind].find(t=>t.id===query.get('tipo'))?.id??'major'
let pos=number(query.get('pos'),0,0,3), model, index=0
let bpm=number(query.get('bpm'),92,35,220)
let tag=0,ctx,frame,queue=[],playing=false,ended=false
let loop=true,from=null,to=null,metronome=false,silent=false,left=query.has('zurdo')
let solo=kind==='chord'&&query.get('solo')==='1',soloLoop=false
const repeating=()=>model.solo?soloLoop:loop
let tab=query.get('vista')!=='partitura',digits=true,first=-1,dark=false
let toastTimer
function notify(message){
  $('toast').textContent=message
  $('toast').hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('toast').hidden=true,2500)
}

for(const i of all('i[data-icon]'))i.outerHTML=icon(i.dataset.icon)
const scene=stage($('stage'),jump)
const pageSize=()=>$('paper').clientWidth<710?1:2
function drawScore(){
  const count=pageSize()
  first=Math.floor(model.events[index].bar/count)*count
  $('paper').innerHTML=score(model,first,count,$('paper').clientWidth,tab,digits&&!model.solo)
  $('pages').hidden=model.bars<=count
  $('page').textContent=(count===1?(first+1):(first+1)+'–'+(first+count))+' / '+model.bars
  $('back').disabled=first===0
  $('forward').disabled=first+count>=model.bars
  press($('tab'),tab)
  press($('score'),!tab)
  press($('fingers'),digits)
  markScore()
}
function markScore(){
  for(const group of all('[data-step]')){
    const k=+group.dataset.step
    group.classList.toggle('selected',k===index)
    group.classList.toggle('looped',from!==null&&k>=from&&k<=(to??from))
  }
  const active=$('paper').querySelector('[data-jump="'+index+'"]')
  if(active){
    const area=active.getBoundingClientRect(),port=$('paper').getBoundingClientRect()
    if(area.left<port.left||area.right>port.right)$('paper').scrollLeft+=area.left-port.left-port.width/2+area.width/2
  }
}

function display(k,manual=false){
  index=k
  const ev=model.events[k],n=ev.notes[0],chord=ev.notes.length>1
  scene.set(k,manual)
  $('counter').innerHTML='<strong>'+(k+1)+'</strong> / '+model.events.length
  $('scrub').value=k
  $('scrub').style.setProperty('--pct',100*k/Math.max(1,model.events.length-1)+'%')
  const bar=ev.notes.filter(n=>n.d===1)
  const detail=chord?'<b>'+model.key.chord+'</b><strong>'+ev.notes.length+' cuerdas</strong><span>'+(bar.length>1?'Cejilla en traste '+bar[0].f:ev.notes.map(n=>n.name).join(' · '))+'</span>':
    '<b>'+n.d+'</b><strong>'+n.name+'</strong><span>'+fingers[n.d]+' · '+n.s+'ª cuerda'+(n.f?' · Traste '+n.f:'')+'</span>'
  $('readout').innerHTML=detail
  $('scrub').setAttribute('aria-valuetext',$('readout').textContent)
  for(const el of all('[data-degree]'))press(el,ev.notes.some(n=>n.degree===el.dataset.degree))
  if(ev.bar<first||ev.bar>=first+pageSize())drawScore()
  else markScore()
}

function choose(k=0){
  const resume=playing
  stop()
  model=phrase(kind,pc,typeId,pos,{solo})
  pos=model.selected
  from=to=null;ended=false
  $('scrub').max=model.events.length-1
  $('root').replaceChildren(...Array.from({length:12},(_,i)=>{
    const n=keyFor(i,model.type).root
    return new Option(n.name+' · '+n.symbol,i,false,i===pc)
  }))
  $('type').replaceChildren(...types[kind].map(t=>new Option(t.label,t.id,false,typeId===t.id)))
  $('position').replaceChildren(...model.positions.map((v,i)=>new Option(v.label,i,false,i===pos)))
  $('rootText').textContent=model.key.root.name
  $('typeText').textContent=model.type.label.toLowerCase()
  $('typeText').parentElement.classList.toggle('long',model.type.label.length>(kind==='chord'?8:15))
  $('positionText').textContent=model.positions[pos].label
  $('position').parentElement.hidden=kind==='chord'
  $('solo').hidden=kind!=='chord'
  press($('solo'),model.solo)
  for(const id of ['prev','next','counter','scrub','ab','fingers'])$(id).hidden=model.solo
  $('sustain').hidden=!model.solo
  $('tones').hidden=kind==='chord'
  $('voicings').hidden=kind!=='chord'
  $('tones').innerHTML=model.key.tones.map(t=>'<button data-degree="'+t.degree+'" title="Ir a '+t.name+'"><span>'+t.name+'</span><small>'+t.degree+'</small></button>').join('')
  $('voicings').innerHTML=kind==='chord'?model.positions.map((v,i)=>diagram(v,pos===i,i)).join(''):''
  for(const button of all('[data-mode]'))press(button,button.dataset.mode===kind)
  const label={arp:'Arpegio',scale:'Escala',chord:'Acorde'}[kind]
  document.title=label+' de '+model.key.root.name+' '+model.type.label.toLowerCase()+' · Diapasón'
  index=Math.min(k,model.events.length-1)
  scene.load(model,index)
  updateLoop()
  first=-10
  display(index)
  if(resume)start()
}

// El reloj de audio manda. Los ataques entran en una cola corta para
// mantener el pulso aunque un fotograma se demore al dibujar la malla.
function after(k){
  if(to!==null && k===to)return from
  if(k+1<model.events.length)return k+1
  return repeating()?0:null
}
function enqueue(k,time){
  if(k===null){queue.push({k,time});return}
  const e=model.events[k],unit=30/bpm,duration=e.duration*unit
  audio.play(e.notes.map(n=>n.midi),time,duration,metronome&&!(e.start%2),!(e.start%8))
  if(metronome)for(let i=1;i<e.duration;i++){
    if((e.start+i)%2===0)audio.play([],time+i*unit,0,true,false)
  }
  queue.push({k,time,end:time+duration})
}
function tick(){
  if(!playing)return
  const now=ctx.currentTime
  const last=queue.at(-1)
  if(last.k!==null && last.end-now<.115)enqueue(after(last.k),Math.max(now,last.end))
  while(queue.length>1 && queue[1].time<=now+.004){
    queue.shift()
    const k=queue[0].k
    if(k===null){ended=true;stop();return}
    display(k)
  }
  const current=queue[0],until=current.end-now
  if(model.solo)$('sustain').style.setProperty('--played',limit(1-until/(current.end-current.time),0,1))
  const lead=Math.min(.155,(current.end-current.time)*.66)
  const next=after(current.k)
  if(next!==null&&until<lead)scene.prepare(next,limit(1-until/lead,0,1))
  frame=requestAnimationFrame(tick)
}
function playButton(){
  $('play').innerHTML=icon(playing?'pause':'play')
  title($('play'),playing?'Pausar (espacio)':'Reproducir (espacio)')
}
function stop(){
  tag++
  cancelAnimationFrame(frame)
  audio.cancel()
  queue=[]
  if(playing)scene.settle()
  $('sustain').style.removeProperty('--played')
  playing=false
  playButton()
}
async function start(){
  if(playing)return
  const ticket=++tag
  if(ended||(to!==null&&(index<from||index>to)))display(to!==null?from:0)
  ended=false
  playing=true
  playButton()
  try{
    ctx=await audio.unlock()
    if(ticket!==tag)return
    audio.cancel()
    scene.settle()
    enqueue(index,ctx.currentTime+.018)
    tick()
  }catch(err){
    if(ticket!==tag)return
    stop()
    notify('No se pudo iniciar el audio.')
    console.error(err)
  }
}
function toggle(){playing?stop():start()}
async function jump(k,audition=true){
  const resume=playing
  stop()
  ended=false
  k=limit(k,0,model.events.length-1)
  if(to!==null&&(k<from||k>to)){from=to=null;updateLoop()}
  display(k,!resume)
  if(resume||(model.solo&&audition&&!silent))return start()
  if(!audition||silent)return
  const ticket=tag
  try{
    ctx=await audio.unlock()
    if(ticket===tag)audio.play(model.events[k].notes.map(n=>n.midi),ctx.currentTime+.01,.75)
  }catch{notify('No se pudo iniciar el audio.')}
}
function move(by){
  if(model.solo)return
  const a=to===null?0:from,z=to??(model.events.length-1)
  jump(index+by>z?a:index+by<a?z:index+by)
}
function updateLoop(){
  press($('loop'),repeating())
  press($('ab'),from!==null)
  $('ab').textContent=from===null?'A–B':to===null?(from+1)+'–B':(from+1)+'–'+(to+1)
  title($('ab'),from===null?'Marcar inicio de bucle':to===null?'Marcar fin de bucle':'Quitar tramo')
  markScore()
}
function restart(){
  if(playing){stop();start()}
}
function changeTempo(value){
  bpm=limit(Math.round(value||bpm),35,220)
  $('bpm').value=bpm
  restart()
}
function changeCamera(){
  scene.camera($('camera').value)
  $('camText').textContent=$('camera').selectedOptions[0].text
}
function setLeft(){
  press($('left'),left)
  scene.mirror(left)
}

for(const button of all('[data-mode]'))button.onclick=()=>{
  if(kind===button.dataset.mode)return
  if(model.solo)stop()
  kind=button.dataset.mode
  if(!types[kind].some(t=>t.id===typeId))typeId=types[kind].find(t=>t.id==='minor'&&model.type.intervals.includes(3))?.id??'major'
  pos=0;choose()
}
function changeHarmony(){
  if(kind==='chord')pos=0
  choose()
  if(model.solo&&!playing&&!silent)start()
}
$('root').onchange=e=>{pc=+e.target.value;changeHarmony()}
$('type').onchange=e=>{typeId=e.target.value;changeHarmony()}
$('position').onchange=e=>{pos=+e.target.value;choose()}
$('solo').onclick=()=>{
  stop()
  solo=!solo
  soloLoop=false
  choose()
  if(solo)start()
}
$('voicings').onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  pos=+btn.dataset.voicing
  choose()
  if(!playing)jump(0)
}
$('tones').onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  const fits=ev=>ev.notes.some(n=>n.degree===btn.dataset.degree)
  const next=model.events.findIndex(e=>e.index>index&&fits(e))
  jump(next<0?model.events.findIndex(fits):next)
}
$('camera').onchange=changeCamera
$('left').onclick=()=>{left=!left;setLeft()}
$('reset').onclick=()=>{$('camera').value='front';changeCamera()}
$('play').onclick=toggle
$('prev').onclick=()=>move(-1)
$('next').onclick=()=>move(1)
$('scrub').oninput=e=>jump(+e.target.value,false)
$('scrub').onchange=()=>{if(!playing)jump(index)}
$('bpm').value=bpm
$('bpm').onchange=e=>changeTempo(+e.target.value)
$('bpm').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
$('faster').onclick=()=>changeTempo(bpm+4)
$('slower').onclick=()=>changeTempo(bpm-4)
$('click').onclick=()=>{metronome=!metronome;press($('click'),metronome);restart()}
$('mute').onclick=()=>{
  silent=!silent
  audio.mute(silent)
  press($('mute'),silent)
  $('mute').innerHTML=icon(silent?'mute':'volume')
  title($('mute'),silent?'Activar guitarra':'Silenciar guitarra')
}
$('loop').onclick=()=>{
  if(to!==null)from=to=null
  if(model.solo)soloLoop=!soloLoop
  else loop=!loop
  updateLoop()
  if(!model.solo||queue.length>1)restart()
}
$('ab').onclick=()=>{
  if(from===null){from=index;notify('Elegí el último paso y volvé a pulsar A–B.')}
  else if(to===null){
    to=Math.max(from,index);from=Math.min(from,index)
    loop=true;ended=false
    display(from)
    restart()
  }else{from=to=null;restart()}
  updateLoop()
}
$('tab').onclick=()=>{tab=true;drawScore()}
$('score').onclick=()=>{tab=false;drawScore()}
$('fingers').onclick=()=>{digits=!digits;drawScore()}
$('paper').onclick=e=>{if(e.target.hasAttribute('data-jump'))jump(+e.target.dataset.jump)}
$('paper').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();jump(+e.target.dataset.jump)}}
$('back').onclick=()=>jump(model.events.findIndex(e=>e.bar===first-pageSize()))
$('forward').onclick=()=>jump(model.events.findIndex(e=>e.bar===first+pageSize()))
$('help').onclick=()=>$('guide').showModal()
$('close').onclick=()=>$('guide').close()
$('guide').onclick=e=>{if(e.target!==$('guide'))return
  const r=$('guide').getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('guide').close()}
document.addEventListener('keydown',e=>{
  if(e.code==='Space'&&e.target.matches('button:focus-visible'))return
  if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||$('guide').open||e.target.matches('input,select'))return
  if(e.code==='Space'&&!e.repeat){e.preventDefault();toggle()}
  else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();move(e.key==='ArrowRight'?1:-1)}
})
$('theme').onclick=()=>{
  dark=!dark
  document.body.classList.toggle('dark',dark)
  $('theme').innerHTML=icon(dark?'sun':'moon')
  title($('theme'),dark?'Modo claro':'Modo oscuro')
  scene.light(!dark)
}
$('full').hidden=!document.fullscreenEnabled
$('full').onclick=async()=>{
  try{document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen()}
  catch{notify('Este navegador no permite la pantalla completa.')}
}
document.onfullscreenchange=()=>{
  $('full').innerHTML=icon(document.fullscreenElement?'exit':'full')
  title($('full'),document.fullscreenElement?'Salir de pantalla completa':'Pantalla completa')
}
$('share').hidden=!['http:','https:'].includes(location.protocol)
$('share').onclick=async()=>{
  const dest=new URL(location.pathname, location.origin)
  const args={modo:kind,raiz:pc,tipo:typeId,pos,bpm,vista:tab?'tab':'partitura',paso:index,cam:$('camera').value}
  if(model.solo)args.solo=1
  if(left)args.zurdo=1
  dest.search=new URLSearchParams(args)
  try{
    await navigator.clipboard.writeText(dest.href)
    notify('Enlace al ejercicio copiado.')
  }catch{window.prompt('Copiá el enlace al ejercicio',dest.href)}
}
choose(number(query.get('paso'),0,0,99))
if([...$('camera').options].some(o=>o.value===query.get('cam')))$('camera').value=query.get('cam')
changeCamera()
setLeft()
let lastWidth=0
new ResizeObserver(()=>{
  if($('paper').clientWidth!==lastWidth){lastWidth=$('paper').clientWidth;drawScore()}
}).observe($('paper'))
