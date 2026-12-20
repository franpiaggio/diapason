import {handGeometry,drawNeck,clamp,contact} from './mano/diapason.js'
import {planHands} from './mano/apoyos.js'
import {placement,blendPose} from './mano/postura.js'
import {drawHand} from './mano/volumen.js'

const cameras={front:[.44,.225,true],side:[.62,-.24,true],tab:[.35,-.15,false],flat:[0,0,false],xray:[.39,.19,true]}
const strings=['','Mi','Si','Sol','Re','La','Mi']
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const pointId=n=>n.s+'-'+n.f

export function stage(container,pick){
  const [neck,hand]=container.querySelectorAll('canvas')
  const overlay=container.querySelector('.overlay')
  const image=neck.getContext('2d'), mesh=hand.getContext('2d')
  let angle,turn,front,drag,mode='front',light=true,left=false
  let model,poses,targets,g,low,high,ratio,index=0,dirty=false,stamp=''
  let tween=0,previous=null,last=null,glideFrame

  function camera(value=mode){
    mode=value
    ;[angle,turn,front]=cameras[mode]
    resize()
  }

  function load(p,k){
    model=p
    const notes=p.grip??p.events.flatMap(e=>e.notes)
    low=Math.min(...notes.map(n=>n.f))
    high=Math.max(low+3,...notes.map(n=>n.f))
    targets=new Map()
    p.events.forEach(e=>e.notes.forEach(n=>{
      const id=pointId(n)
      if(!targets.has(id))targets.set(id,{...n,index:e.index})
      else if(e.notes.length===1 && p.grip)targets.get(id).index=e.index
    }))
    if(p.grip){
      const chord=placement(p.grip,low)
      poses=p.events.map(event=>{
        if(event.notes.length>1)return chord
        const n=event.notes[0]
        // La cejilla queda colocada. Sólo se mueve el acento de color.
        const hot=chord.hot.map((down,i)=>n.d===i+1?1:down*.12)
        const pressure=chord.pressure.slice()
        if(chord.bar && n.d===1)pressure[0]=[contact(n.s,n.f)[1]]
        return {...chord,hot,pressure}
      })
    }else{
      const plans=planHands(p.events,p.events.map(e=>e.notes.map(n=>n.d)))
      poses=p.events.map((e,i)=>placement(e.notes,low,plans[i]))
    }
    previous=null
    index=k
    resize()
  }

  function resize(){
    if(!model)return
    const w=container.clientWidth,h=container.clientHeight
    if(!w||!h)return
    const dpr=Math.min(2,window.devicePixelRatio||1)
    ratio=Math.min(Math.max(1.25,dpr),1.8,Math.sqrt(630000/(w*h)))
    const pad=model.grip && w<550?1:0
    g=handGeometry({width:w,height:h,low,high:high+pad,angle,turn,front,left})
    for(const [c,r] of [[neck,dpr],[hand,ratio]]){
      const W=Math.round(w*r),H=Math.round(h*r)
      if(c.width!==W)c.width=W
      if(c.height!==H)c.height=H
    }
    image.setTransform(dpr,0,0,dpr,0,0)
    drawNeck(image,g,light)
    const separation=Math.abs(g.point(2,low)[1]-g.point(1,low)[1])
    const size=clamp(Math.min(g.sy*7.1,separation+.3),11,23)
    overlay.style.setProperty('--dot',size+'px')
    const labelGap=Math.abs(g.stringLabel(2)[1]-g.stringLabel(1)[1])
    overlay.style.setProperty('--string',clamp(labelGap-1.7,10,17)+'px')
    const at=([x,y])=>' style="left:'+x+'px;top:'+y+'px"'
    let html=''
    for(const t of targets.values()){
      const label=t.name+' · '+t.s+'ª · '+(t.f?'traste '+t.f:'al aire')
      html+='<button class="marker" data-note="'+pointId(t)+'" data-pick="'+t.index+'" title="'+label+'" aria-label="'+label+'"'+at(g.point(t.s,t.f))+'><i>'+t.degree+'</i><b>'+t.d+'</b></button>'
    }
    for(let s=1;s<=6;s++)
      html+='<span class="string" data-string="'+s+'"'+at(g.stringLabel(s))+'>'+s+'ª <b>'+strings[s]+'</b></span>'
    overlay.innerHTML=html
    mark()
    stamp=''
    paint(poses[index])
  }

  function mark(){
    const notes=model.events[index].notes
    for(const el of overlay.querySelectorAll('.marker')){
      const on=notes.find(n=>pointId(n)===el.dataset.note)
      el.classList.toggle('on',!!on)
      el.classList.toggle('held',!!model.grip&&!on)
      if(on)el.lastElementChild.textContent=on.d
    }
    for(const el of overlay.querySelectorAll('.string')){
      const s=Number(el.dataset.string)
      el.classList.toggle('on',notes.some(n=>n.s===s))
      el.classList.toggle('off',!!model.grip&&!model.grip.some(n=>n.s===s))
    }
  }

  function paint(pose){
    if(!g)return
    last=pose
    drawHand(mesh,g,model.grip?pose:{...pose,spread:true},ratio,light,mode==='xray')
  }
  function set(k,manual=false){
    if(k===index && !manual)return
    index=k
    mark()
    previous=manual&&!reduce.matches&&!model.grip?last:null
    tween=performance.now()
    stamp=''
    cancelAnimationFrame(glideFrame)
    if(previous)glideFrame=requestAnimationFrame(glide)
    else paint(poses[index])
  }
  function glide(){
    if(!previous)return
    const t=clamp((performance.now()-tween)/130,0,1)
    paint(blendPose(previous,poses[index],t))
    if(t<1)glideFrame=requestAnimationFrame(glide)
    else previous=null
  }
  function prepare(next,t){
    if(reduce.matches||model.grip||previous||!g)return
    const key=index+':'+next+':'+t
    if(key===stamp)return
    stamp=key
    paint(blendPose(poses[index],poses[next],t))
  }
  function settle(){
    previous=null
    stamp=''
    paint(poses[index])
  }

  container.addEventListener('pointerdown',e=>{
    if(e.button!==0 || e.target.closest('button'))return
    drag={x:e.clientX,y:e.clientY,angle,turn}
    container.setPointerCapture(e.pointerId)
    container.classList.add('moving')
  })
  container.addEventListener('pointermove',e=>{
    if(!drag)return
    angle=clamp(drag.angle+(drag.y-e.clientY)/220,0,.78)
    turn=clamp(drag.turn+(e.clientX-drag.x)*(left?-1:1)/265,-.45,.45)
    if(!dirty){
      dirty=true
      requestAnimationFrame(()=>{dirty=false;resize()})
    }
  })
  container.addEventListener('lostpointercapture',()=>{
    drag=null
    container.classList.remove('moving')
  })
  overlay.addEventListener('click',e=>{
    const btn=e.target.closest('button')
    if(btn)pick(+btn.dataset.pick)
  })
  camera(mode)
  new ResizeObserver(resize).observe(container)
  return {load,camera,set,prepare,settle,mirror(value){left=value;resize()},light(value){light=value;resize()}}
}
