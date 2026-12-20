import {glyphs} from './simbolos.js'

// Coordenadas SMuFL en espacios de 10 unidades. Línea central = Si4 escrito.
const line=(x,y,X,Y,width=1.25,cls='')=>'<path class="'+cls+'" d="M'+x+' '+y+'L'+X+' '+Y+'" stroke="currentColor" stroke-width="'+width+'"/>'
const sym=(id,x,y,k=1)=>'<use href="#s-'+id+'" transform="translate('+x+' '+y+') scale('+k+')" fill="currentColor"/>'
const text=(x,y,v,cls)=>'<text class="'+cls+'" x="'+x+'" y="'+y+'" text-anchor="middle">'+v+'</text>'
const center=82
const staff=step=>center-5*(step-34)
const accidentals=['db','flat','natural','sharp','dx']
const tabY=s=>48+(s-1)*14
const beam=(x,y,X,Y)=>'<path fill="currentColor" d="M'+(x-.65)+' '+y+' L'+(X+.65)+' '+Y+'v4.7L'+(x-.65)+' '+(y+4.7)+'Z"/>'

function signature(sf){
  const sharp=sf>0, order=sharp?[38,35,39,36,33,37,34]:[34,37,33,36,32,35,31]
  return order.slice(0,Math.abs(sf)).map((step,i)=>sym(sharp?'sharp':'flat',41+11*i,staff(step))).join('')
}

// En cada acorde las segundas alternan el lado de la plica. La vigencia
// de una alteración se limita a su altura y al compás donde aparece.
function heads(e,carry,key){
  const notes=e.notes.slice().sort((a,b)=>a.step-b.step)
  const result=[], columns=[]
  const direction=e.up?1:-1
  const whole=e.duration===8
  if(!e.up)notes.reverse()
  let prev
  for(const n of notes){
    const dx=prev && !prev.dx && Math.abs(n.step-prev.n.step)===1 ? direction*(whole?14:10.55) : 0
    const y=staff(n.step)
    const change=(carry[n.step]??key.alterations[n.letter])!==n.alt
    carry[n.step]=n.alt
    prev={n,dx,y,change}
    result.push(prev)
  }
  const shift=Math.min(0,...result.map(h=>h.dx))
  let output=''
  const ledger=new Map()
  for(const {n,dx,y,change} of result){
    const sign=n.step<34?-1:1
    for(let i=6;i<=Math.abs(n.step-34);i+=2){
      const at=staff(34+sign*i), extent=ledger.get(at)??[0,0]
      ledger.set(at,[Math.min(extent[0],dx),Math.max(extent[1],dx)])
    }
    if(change){
      let slot=0
      while(columns[slot]!=null && Math.abs(columns[slot]-y)<32)slot++
      columns[slot]=y
      output+=sym(accidentals[n.alt+2],e.x+shift-19-slot*13-(n.alt===-2?7:0),y)
    }
    output+=whole?sym('whole',e.x+dx,y):sym(e.duration===4?'half':'black',e.x+dx-5.9,y)
  }
  const lines=[...ledger].map(([y,[l,r]])=>line(e.x+l-9.4,y,e.x+r+9.4,y,1.25)).join('')
  if(whole)return lines+output
  const x=e.x+direction*5.28
  const y=e.up?e.bottom-1:e.top+1
  return lines+output+line(x,y,x,e.tip,1.25)
}

function stems(events){
  for(let i=0;i<events.length;){
    const a=events[i], b=a.duration===1?events[i+1]:null
    const top=Math.min(a.top,b?.top??a.top), bottom=Math.max(a.bottom,b?.bottom??a.bottom)
    const up=bottom-center>center-top
    const dir=up?-1:1
    const anchor=e=>up?e.top:e.bottom
    const slope=b?Math.max(-5,Math.min(5,(anchor(b)-anchor(a))*.32)):0
    const base=dir*Math.max(dir*center,dir*anchor(a)+34,b?dir*(anchor(b)-slope)+34:-Infinity)
    a.up=up
    a.tip=base
    if(b){
      b.up=up
      b.tip=base+slope
      const dx=-dir*5.28,dy=up?0:-4.7
      a.beam=beam(a.x+dx,a.tip+dy,b.x+dx,b.tip+dy)
    }
    i+=b?2:1
  }
}

function tablature(e,next){
  const digits=e.notes.map(n=>text(e.x,tabY(n.s)+5,n.f,'fret')).join('')
  if(e.duration===8)return digits+sym('whole',e.x,28)
  let rhythm=line(e.x,35,e.x,14,1.4)
  if(e.duration===1 && e.start%2===0)rhythm+=beam(e.x,14,next.x,14)
  if(e.duration===4)rhythm+=sym('half',e.x-11,35)
  return digits+rhythm
}

export function score(p,first,count,width,tab,fingering){
  const sf=p.key.sf, keyWidth=tab?0:11*Math.abs(sf),timeX=44+keyWidth
  const lead=timeX+(first===0?28:4)
  const bars=Math.min(count,p.bars-first)
  const W=Math.max(width,lead+bars*(p.solo?130:tab?245:272)+14)
  const H=fingering?171:158
  const lineTop=tab?tabY(1):center-20, lineBot=tab?tabY(6):center+20
  const step=(W-lead-10)/bars
  const defs=Object.entries(glyphs).map(([name,path])=>'<path id="s-'+name+'" d="'+path+'"/>').join('')
    +'<path id="s-whole" fill-rule="evenodd" d="M-7 0a7 5 0 1 0 14 0a7 5 0 1 0 -14 0M-2.25 -3.897a4.5 2.6 60 1 0 4.5 7.794a4.5 2.6 60 1 0 -4.5 -7.794"/>'
  let base=line(4,lineTop,4,lineBot)
  for(let i=0;i<(tab?6:5);i++){
    const y=lineTop+i*(tab?14:10)
    base+=line(4,y,W-8,y,tab?1:1.05,'staff')
  }
  base+=tab?sym('tab',15,(lineTop+lineBot)/2,1.1):sym('g8',9,staff(32))+signature(sf)
  if(!first)base+=sym('four',timeX,center-10)+sym('four',timeX,center+10)
  let content='',hits=''
  for(let bar=first;bar<first+bars;bar++){
    const x=lead+(bar-first)*step,right=x+step,carry={}
    if(bar===p.bars-1)base+=line(right-7,lineTop,right-7,lineBot)+line(right,lineTop,right,lineBot,4)
    else base+=line(right,lineTop,right,lineBot)
    const row=p.events.filter(e=>e.bar===bar)
    const weight=d=>d===4?1.85:d===2?1.45:1
    const unit=(step-12)/row.reduce((s,e)=>s+weight(e.duration),0)
    let start=x+4
    const timed=row.map(e=>{
      const ys=e.notes.map(n=>staff(n.step))
      const end=start+unit*weight(e.duration)
      const result={...e,x:(start+end)/2,top:Math.min(...ys),bottom:Math.max(...ys),startX:start,endX:end}
      start=end
      return result
    })
    if(!tab)stems(timed)
    timed.forEach((e,i)=>{
      const target=e.notes.map(n=>n.name+' en '+n.s+'ª cuerda, '+(n.f?'traste '+n.f:'al aire')).join(', ')
      const activeWidth=Math.min(44,e.endX-e.startX-2)
      let ink=tab?tablature(e,timed[i+1]):heads(e,carry,p.key)
      if(fingering && e.notes.length===1)ink+=text(e.x,162,e.notes[0].d,'digit')
      content+='<g data-step="'+e.index+'"><rect x="'+(e.x-activeWidth/2)+'" width="'+activeWidth+'" height="'+(H-4)+'" y="2" rx="8" class="cursor"/>'+ink+'</g>'+(e.beam||'')
      hits+='<rect x="'+e.startX+'" width="'+(e.endX-e.startX)+'" height="'+H+'" data-jump="'+e.index+'" tabindex="0" role="button" aria-label="'+target+'" class="hit"><title>'+target+'</title></rect>'
    })
  }
  return '<svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="'+(tab?'Tablatura':'Partitura')+'"><defs>'+defs+'</defs>'+base+content+hits+'</svg>'
}
