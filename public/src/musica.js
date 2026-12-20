import {arpTypes,scaleTypes,melody} from './melodias.js'
import {chordTypes,chordVoicings} from './acordes.js'

export const types={arp:arpTypes,scale:scaleTypes,chord:chordTypes}
const open=[null,64,59,55,50,45,40]
const natural=[0,2,4,5,7,9,11]
const latin=['Do','Re','Mi','Fa','Sol','La','Si']
const english='CDEFGAB'
const marks=['𝄫','♭','','♯','𝄪']
const offset={minor:9,minorPent:9,m7:9,m6:9,mMaj7:9,dorian:2,phrygian:4,lydian:5,
  mixolydian:7,7:7,'7sus4':7,locrian:11,m7b5:11,dim:11}
const mod=(n,m=12)=>((n%m)+m)%m

// La armadura del modo determina la escritura enarmónica. Por ejemplo,
// La dórico comparte la armadura de Sol mayor y su sexta es Fa sostenido.
export function keyFor(pc,type){
  const relative=mod(pc-(offset[type.id]??0))
  const sf=[0,-5,2,-3,4,-1,6,1,-4,3,-2,5][relative]
  const alterations=natural.map(()=>0)
  const order=sf>0?[3,0,4,1,5,2,6]:[6,2,5,1,4,0,3]
  for(const i of order.slice(0,Math.abs(sf)))alterations[i]=Math.sign(sf)
  const root=natural.findIndex((n,i)=>mod(n+alterations[i])===pc)
  const tones=type.intervals.map((iv,i)=>{
    const degree=type.degrees[i], letter=mod(root+degree,7)
    const alt=mod(pc+iv-natural[letter]+6)-6
    const mark=marks[alt+2]
    const delta=marks[iv-natural[degree]+2]
    return {letter,alt,name:latin[letter]+mark,symbol:english[letter]+mark,degree:type.id==='add9' && degree===1?'9':delta+(degree+1)}
  })
  return {pc,sf,alterations,tones,root:tones[0],chord:tones[0].symbol+type.suffix}
}

function pitch(key,type,n){
  const midi=open[n.s]+n.f
  const tone=key.tones[type.intervals.indexOf(mod(midi-key.pc))]
  // La guitarra suena una octava por debajo del pentagrama. En este eje
  // Do4 escrito = 28, Si4 = 34 en la línea central y Sol4 = 32.
  const step=(midi-tone.alt-natural[tone.letter])/12*7+tone.letter
  return {...n,...tone,midi,step}
}

// Duraciones en corcheas. Cada sentido empieza en un compás nuevo.
function rhythm(length){
  const last={2:[4,4],3:[2,2,4],7:[1,1,1,1,1,1,2],0:[]}
  return [...Array(length-length%8).fill(1),...last[length%8]]
}
export function phrase(kind,pc,id,position,{solo=false}={}){
  const type=types[kind].find(t=>t.id===id)
  const key=keyFor(pc,type)
  const positions=kind==='chord'?chordVoicings(pc,id):[{label:'5.ª cuerda'},{label:'6.ª cuerda'}]
  const selected=positions[position]?position:0
  const events=[]
  let grip=null,clock=0
  const add=(notes,duration)=>{
    events.push({notes,duration,start:clock,bar:Math.floor(clock/8),index:events.length})
    clock+=duration
  }
  const convert=n=>pitch(key,type,n)
  const chordOnly=kind==='chord' && solo
  if(kind==='chord'){
    grip=positions[selected].notes.map(convert)
    if(chordOnly){
      // Un único rasgueo sostenido durante un compás de 4/4.
      add(grip,8)
    }else{
      // Dos ataques completos enmarcan las voces individuales. La forma de
      // la izquierda queda fija incluso cuando suena una sola cuerda al aire.
      const pattern={3:[4,1,1,2],4:[4,1,1,1,1],5:[2,1,1,1,1,2],6:[2,1,1,1,1,1,1]}[grip.length]
      const up=[grip,...grip.map(n=>[n])].map((notes,i)=>({notes,d:pattern[i]}))
      for(const a of [...up,...up.reverse()])add(a.notes,a.d)
    }
  }else{
    const notes=melody(kind,pc,id,5+selected)
    const durations=rhythm(notes.length/2)
    notes.forEach((n,i)=>add([convert(n)],durations[i%durations.length]))
  }
  return {type,kind,key,events,grip,positions,selected,bars:clock/8,solo:chordOnly}
}
