import assert from 'node:assert/strict'
import {test} from 'node:test'
import {contact, drawNeck, handGeometry} from '../public/src/mano/diapason.js'

// Registrar trazos en milímetros, sin depender de Canvas ni del DPR de la pantalla.
function traceNeck() {
  let path
  const strokes=[], surfaces=[]
  const ctx={
    beginPath(){path=[]}, moveTo(x,y){path.push([x,y])}, lineTo(x,y){path.push([x,y])},
    stroke(){strokes.push(path)}, clip(){surfaces.push(path)},
    createLinearGradient(){return {addColorStop(){}}},
    save(){}, restore(){}, fill(){}, fillRect(){}, closePath(){}, fillText(){}, setLineDash(){}
  }
  const g=handGeometry({width:1320,height:405,low:0,high:4,front:true})
  drawNeck(ctx,{...g,P:(x,y)=>[x,y]},true)
  return {strokes,surfaces}
}

test('La madera termina en la cejuela y las seis cuerdas llegan a postes separados',()=>{
  const {strokes,surfaces}=traceNeck()
  const spans=surfaces.map(path=>path.map(([x])=>x))
  const fretboard=spans.find(xs=>Math.max(...xs)>100)
  const head=spans.find(xs=>Math.min(...xs)<-100)
  assert.equal(Math.min(...fretboard),0)
  assert.ok(Math.max(...head)===0)
  const lines=strokes.filter(p=>p.length===2 && p[0][0]===0)
  const strings=lines.filter(p=>p[1][0]>100)
  const behind=lines.filter(p=>p[1][0]<-30)
  const ends=new Set()
  for(let s=1;s<=6;s++){
    const [x,y]=contact(s,0)
    const segment=behind.find(([[,a],[u,b]])=>Math.abs(a+x/u*(b-a)-y)<1e-6)
    assert.ok(segment,'La marca al aire coincide con la cuerda '+s)
    const [[,nut],[u,b]]=segment
    assert.ok(strings.some(([[,a]])=>a===nut))
    assert.equal(Math.sign(b),Math.sign(nut))
    ends.add(u+','+b)
  }
  assert.equal(ends.size,6)
})

test('Las etiquetas quedan dentro del cuadro y libres de las notas en las cinco cámaras',()=>{
  const views=[[.44,.225,true],[.62,-.24,true],[.35,-.15,false],[0,0,false],[.39,.19,true]]
  for(const [width,height] of [[292,207],[370,222],[800,280],[1190,281],[1320,405]]) {
    for(const [angle,turn,front] of views)for(const low of [0,1,4,6,12]) {
      const options={width,height,low,high:low+(width<550?4:3),angle,turn,front}
      const g=handGeometry(options),left=handGeometry({...options,left:true})
      const half=width<700?11.5:18
      let last
      for(let s=1;s<=6;s++){
        const [x,y]=g.stringLabel(s)
        const [u,v]=left.stringLabel(s)
        assert.ok(Math.abs(x+u-width)<1e-6 && Math.abs(y-v)<1e-6)
        assert.ok(x>=half && x<=width-half && y>=10 && y<=height-10)
        if(last!==undefined)assert.ok(Math.abs(y-last)>11)
        last=y
        for(const f of low===0?[0,1]:[low]){
          const [px]=g.point(s,f)
          assert.ok(Math.abs(px-x)>half+5.5,JSON.stringify({options,s,f,x,px}))
        }
      }
    }
  }
})
