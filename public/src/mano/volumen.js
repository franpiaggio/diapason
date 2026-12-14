// Rasterizador de la mano. Profundidad por píxel, normales suaves por vértice
// y material satinado. La madera se redibuja solo si se mueve la cámara.
import {mesh} from './malla.js';
import {solvePose,fingerIds} from './postura.js';
import {clamp,drawFrets} from './diapason.js';
// Subdivisión de Loop. Los anillos alrededor de cada vértice se preparan
// una vez, sin volver a calcular la topología al cambiar de posición.
function smoothSurface() {
  const nv=mesh.positions.length/3, rings=Array.from({length:nv},()=>new Set());
  const edges=new Map(), faces=[];
  function midpoint(a,b,c){
    const key=Math.min(a,b)*nv+Math.max(a,b);
    let e=edges.get(key);
    if(!e){ e=[nv+edges.size,a,b,c];edges.set(key,e);rings[a].add(b);rings[b].add(a); }
    else e.push(c);
    return e[0];
  }
  for(let k=0;k<mesh.indices.length;k+=3){
    const a=mesh.indices[k],b=mesh.indices[k+1],c=mesh.indices[k+2];
    const u=midpoint(a,b,c),v=midpoint(b,c,a),w=midpoint(c,a,b);
    faces.push(a,u,w,b,v,u,c,w,v,u,v,w);
  }
  const cells=[...edges.values()], around=rings.map(r=>Array.from(r,k=>k*3));
  function apply(p,out){
    for(let i=0;i<nv;i++){
      const list=around[i], q=list.length===3?3/16:3/(8*list.length);
      for(let k=0;k<3;k++){
        let sum=0;
        for(let j=0;j<list.length;j++)sum+=p[list[j]+k];
        out[3*i+k]=sum*q+p[3*i+k]*(1-q*list.length);
      }
    }
    for(let j=0;j<cells.length;j++){
      const e=cells[j],a=e[1]*3,b=e[2]*3,c=e[3]*3,d=e[4]*3;
      for(let k=0;k<3;k++)out[3*e[0]+k]=e.length===4?(p[a+k]+p[b+k])*.5:
        (p[a+k]+p[b+k])*.375+(p[c+k]+p[d+k])*.125;
    }
  }
  const out=new Float32Array(3*(nv+cells.length));
  const tags=fingerIds.concat(cells.map(([,a,b])=>{
    const x=fingerIds[a],y=fingerIds[b];
    return [x[0]||y[0],(x[1]+y[1])*.5];
  }));
  apply(mesh.positions,out);
  const nails=tags.map(([f],i)=>{
    if(!f)return 0;
    const k=(21-5*f)*3;
    const v=[out[3*i]-mesh.bones[k],out[3*i+1]-mesh.bones[k+1],out[3*i+2]-mesh.bones[k+2]];
    const axis=[0,1,2].map(j=>mesh.bones[k+j-3]-mesh.bones[k+j]);
    const length=Math.hypot(...axis);
    const t=(v[0]*axis[0]+v[1]*axis[1]+v[2]*axis[2])/length;
    const x=v[0]-axis[0]*t/length,z=v[2]-axis[2]*t/length;
    const r=Math.pow(Math.abs(z)/(f===4?3.8:4.6),3)+Math.pow(Math.abs(t-length-2.1)/5.9,3);
    return x<-3.9?clamp(1.48-r,0,1):0;
  });
  return {apply,out,faces:new Uint16Array(faces),tags,nails};
}
const surface=smoothSurface(), faces=surface.faces, n=surface.out.length;
const buffers=new WeakMap();
const world=new Float32Array(n), normal=new Float32Array(n), tint=new Float32Array(n);
function vertices(g,pose,ratio,light) {
  const {hot}=pose,p=surface.out;
  surface.apply(pose.xyz,p);
  normal.fill(0);
  for(let k=0;k<faces.length;k+=3){
    const a=3*faces[k],b=3*faces[k+1],c=3*faces[k+2];
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
    const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const nx=vz*uy-vy*uz,ny=vx*uz-vz*ux,nz=vy*ux-vx*uy;
    const q=-1/(Math.hypot(nx,ny,nz)||1);
    for(let l=k;l<k+3;l++){
      const i=3*faces[l];
      normal[i]+=nx*q;normal[i+1]+=ny*q;normal[i+2]+=nz*q;
    }
  }
  const ca=Math.cos(g.angle),sa=Math.sin(g.angle),ct=Math.cos(g.turn),st=Math.sin(g.turn);
  const sg=g.front?-1:1,sw=g.mirror?-1:1;
  for(let i=0;i<n;i+=3){
    const [x,y,z]=g.proj(p[i],p[i+1],p[i+2]);
    world[i]=x*ratio;world[i+1]=y*ratio;world[i+2]=z;
    const u=normal[i],v=normal[i+1],w=normal[i+2];
    const q=1/(Math.hypot(u,v,w)||1),dep=w*ct-u*st;
    const nx=(u*ct+w*st)*q*sw,ny=(v*ca-dep*sa)*q*sg,nz=(dep*ca+v*sa)*q;
    const diffuse=Math.max(0,.24+.76*(-nx*.52-ny*.65+nz*.58));
    const rim=(1-clamp(nz,0,1))**3;
    const sky=clamp((p[i+2]+10)/48,.12,1);
    const strength=clamp(.26+.53*diffuse+.13*sky+.09*rim,0,1);
    const spec=Math.max(0,-nx*.29-ny*.35+nz*.889)**18*24;
    const [f,k]=surface.tags[i/3];
    // En un balanceo o una cejilla el apoyo se desplaza por la cara
    // inferior del dedo. Iluminar la altura de cada cuerda que suena.
    const marks=pose.pressure[f-1];
    let pressure=k;
    if(marks){
      pressure=0;
      for(const y of marks)pressure=Math.max(pressure,1-Math.abs(p[i+1]-y)/8);
    }
    const t=f?pressure*hot[f-1]:0;
    const mix=clamp(1.7*t,0,1);
    const nail=surface.nails[i/3];
    const a=light?.94:1;
    tint[i]=a*(229+mix*52)*strength+spec+rim*18+32*nail;
    tint[i+1]=a*(211-mix*75)*strength+spec+rim*20+25*nail;
    tint[i+2]=a*(191-mix*126)*strength+spec+rim*25+27*nail;
  }
}
export function drawHand(ctx,g,placement,ratio=1,light=false,rays=false) {
  const W=Math.round(g.w*ratio),H=Math.round(g.h*ratio);
  const pose=solvePose(placement);
  vertices(g,pose,ratio,light);
  let cache=buffers.get(ctx);
  if(!cache||cache.W!==W||cache.H!==H){
    const img=ctx.createImageData(W,H);
    cache={W,H,img,depth:new Float32Array(W*H)};buffers.set(ctx,cache);
  }
  const {img,depth}=cache,pixels=img.data;
  pixels.fill(0);depth.fill(-999);
  const p=world,c=tint,P=surface.out;
  const alpha=rays?145:placement.hot.some(x=>x>.1)?246:134;
  for(let t=0;t<faces.length;t+=3) {
    const a=3*faces[t],b=3*faces[t+1],d=3*faces[t+2];
    const x0=p[a],y0=p[a+1],x1=p[b],y1=p[b+1],x2=p[d],y2=p[d+1];
    const xmin=Math.max(0,Math.floor(Math.min(x0,x1,x2))),xmax=Math.min(W-1,Math.ceil(Math.max(x0,x1,x2)));
    const ymin=Math.max(0,Math.floor(Math.min(y0,y1,y2))),ymax=Math.min(H-1,Math.ceil(Math.max(y0,y1,y2)));
    if(xmin>xmax||ymin>ymax)continue;
    const area=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0);
    if(Math.abs(area)<.0001)continue;
    const ux=(y2-y0)/area,uy=(x0-x2)/area,vx=(y0-y1)/area,vy=(x1-x0)/area;
    const clip=P[a+2]<1||P[b+2]<1||P[d+2]<1;
    for(let y=ymin;y<=ymax;y++){
      let u=(xmin+.5-x0)*ux+(y+.5-y0)*uy, v=(xmin+.5-x0)*vx+(y+.5-y0)*vy;
      for(let x=xmin,i=y*W+xmin;x<=xmax;x++,u+=ux,v+=vx,i++){
        const r=1-u-v;
        if(u<-.0001||v<-.0001||r<-.0001)continue;
        const z=r*p[a+2]+u*p[b+2]+v*p[d+2];
        if(z<=depth[i])continue;
        if(clip&&g.inside(r*P[a]+u*P[b]+v*P[d],r*P[a+1]+u*P[b+1]+v*P[d+1],r*P[a+2]+u*P[b+2]+v*P[d+2]))continue;
        depth[i]=z;
        const j=i*4;
        if(rays){
          const intensity=(r*c[a]+u*c[b]+v*c[d])*.74;
          pixels[j]=intensity*.63;pixels[j+1]=intensity+40;pixels[j+2]=intensity+78;pixels[j+3]=alpha;
          continue;
        }
        pixels[j]=r*c[a]+u*c[b]+v*c[d];pixels[j+1]=r*c[a+1]+u*c[b+1]+v*c[d+1];
        pixels[j+2]=r*c[a+2]+u*c[b+2]+v*c[d+2];pixels[j+3]=alpha;
      }
    }
  }
  ctx.putImageData(img,0,0);
  if(rays)xray(ctx,g,pose,ratio);
  ctx.save();ctx.scale(ratio,ratio);
  ctx.globalCompositeOperation='destination-over';
  for(const [i,key] of placement.keys.entries()){
    const [x,y]=g.P(key[0],key[1],1);
    const r=clamp(g.sx*10,10,36);
    const shadow=ctx.createRadialGradient(x,y,0,x,y,r);
    shadow.addColorStop(0,'rgba(12,5,2,'+(.26+.45*placement.down[i])+')');
    shadow.addColorStop(1,'rgba(12,5,2,0)');
    ctx.fillStyle=shadow;
    ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  ctx.globalCompositeOperation='source-over';
  drawFrets(ctx,g,light,true);
  ctx.restore();
}

// Vista pedagógica. Se proyectan los mismos huesos de la postura resuelta.
// El pulgar aparece en línea discontinua porque apoya detrás del mástil.
function xray(ctx,g,{joints,hot},scale) {
  const path=joints.map(p=>g.proj(...p));
  ctx.save();ctx.scale(scale,scale);
  ctx.lineCap='round';ctx.lineJoin='round';
  const size=clamp(g.sx*.96,1.6,3.7);
  for(let d=0;d<=4;d++){
    const thumb=d===0, j=thumb?23:24-5*d;
    const chain=[path[24],...Array.from({length:thumb?4:5},(_,i)=>path[j-i])];
    const color=thumb?'#81d7ff':hot[d-1]>.45?'#ff9d62':'#d9f5ff';
    ctx.setLineDash(thumb?[size*1.5,size*2]:[]);
    ctx.beginPath();
    chain.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.lineWidth=size*2.1;ctx.strokeStyle='#07101bbf';ctx.stroke();
    ctx.lineWidth=size;ctx.strokeStyle=color;ctx.stroke();
    ctx.setLineDash([]);
    for(const [x,y] of chain.slice(1)){
      ctx.beginPath();ctx.arc(x,y,size*1.29,0,Math.PI*2);
      ctx.fillStyle='#152833';ctx.fill();ctx.lineWidth=size*.65;ctx.stroke();
    }
  }
  ctx.restore();
}
