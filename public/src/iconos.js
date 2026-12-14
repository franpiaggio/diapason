const paths={
  arp:'M3 17l6-9 6 7 6-11M3 17h.01M9 8h.01M15 15h.01M21 4h.01',
  scale:'M2 19h5v-5h5V9h5V4h5',
  chord:'M4 4h16v16H4zM4 12h16M9.3 4v16m5.4-16v16',
  moon:'M20.5 14a8.75 8.75 0 0 1-10.6-10.6 8.8 8.8 0 1 0 10.6 10.6Z',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z',
  full:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
  exit:'M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6',
  share:'M9 6H5v15h14V6h-4m-3 8V2m-4 4 4-4 4 4',
  down:'m6 9 6 6 6-6', back:'m14 6-6 6 6 6',forward:'m10 6 6 6-6 6',
  strings:'M2 5h20M2 12h20M2 19h20M8 5v14m8-14v14',
  cube:'M12 2.3 21 7v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
  mirror:'M12 3v3m0 4v4m0 4v3M8 5v14H2zm8 0v14h6z',
  reset:'M3 11a9 9 0 1 1 2 7M3 5v6h6',prev:'M5 5v14M19 5 8 12l11 7Z',
  play:'M6 4.5q0-1.8 1.6-.9l13 7.5q1.5.9 0 1.8l-13 7.5Q6 21.3 6 19.5Z',
  pause:'M5.8 5h3.6v14H5.8zM14.6 5h3.6v14h-3.6z',next:'M19 5v14M5 5l11 7-11 7Z',
  loop:'M2.5 11V9A3.5 3.5 0 0 1 6 5.5h14M17 2l3.5 3.5L17 9m4.5 4v2a3.5 3.5 0 0 1-3.5 3.5H4M7 22l-3.5-3.5L7 15',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  metro:'M15.5 8 14 3h-4L4 21h16l-2.5-7.5M6 16h12m-7 0 10-12m-5 3 3 2.5',
  volume:'M3 9h4l5-4v14l-5-4H3Zm13-1q4 4 0 8m3-11q7 7 0 14',
  mute:'M3 9h4l5-4v14l-5-4H3Zm13 0 6 6m0-6-6 6',
  tab:'M2 6h12m5 0h3M2 12h6m5 0h9M2 18h3m5 0h12M16.5 5v2m-6 4v2m-3 4v2',
  music:'M9 17V6l12-3v12M9 10l12-3M8.9 17.8a3 2.4-15 1 1-5.8 1.6 3 2.4-15 1 1 5.8-1.6Zm12-3a3 2.4-15 1 1-5.8 1.6 3 2.4-15 1 1 5.8-1.6Z',
  hand:'M6 13V7a1.6 1.6 0 1 1 3.2 0v4-7a1.6 1.6 0 1 1 3.2 0v7-6a1.6 1.6 0 1 1 3.2 0v7-4a1.6 1.6 0 1 1 3.2 0v6.5C18.8 24 9 23 6 19L2 13c-1-2 1-3 2-2Z',
  tune:'M3 8h4m4 0h10M3 16h10m4 0h4M7 6v4h4V6zM13 14v4h4v-4z',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9.3 9a2.75 2.75 0 1 1 4 2.4Q12 12 12 14m0 3h.01',
  close:'m6 6 12 12M6 18 18 6',
}
export function icon(name){
  const fill=['play','pause','prev','next'].includes(name)?'currentColor':'none'
  const nodes=name==='arp'?'<path stroke-width="5" d="M3 17h.01M9 8h.01M15 15h.01M21 4h.01"/>':name==='chord'?'<path stroke-width="5" d="M9.3 8h.01M14.7 16h.01"/>':''
  return '<svg aria-hidden="true" class="icon '+name+'" width="20" height="20" viewBox="0 0 24 24" fill="'+fill+'" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85"><path d="'+paths[name]+'"/>'+nodes+'</svg>'
}
export function diagram({notes,label},active,i){
  const base=Math.min(...notes.map(n=>n.f))
  const start=base<2?1:base
  let grid=''
  for(let j=0;j<5;j++)grid+='<path d="M7 '+(12+j*8)+'h40" stroke-width="'+(j===0&&start===1?2:1)+'"/>'
  for(let s=6;s>=1;s--){
    const x=7+(6-s)*8
    grid+='<path d="M'+x+' 12v32"/>'
    const note=notes.find(n=>n.s===s)
    if(!note)grid+='<path d="M'+(x-2)+' 3l4 4m-4 0 4-4"/>'
    else if(note.f===0)grid+='<circle cx="'+x+'" cy="5" r="2.2" fill="none"/>'
    else grid+='<circle cx="'+x+'" cy="'+(16+(note.f-start)*8)+'" r="2.65" fill="currentColor"/>'
  }
  const frets=[6,5,4,3,2,1].map(s=>notes.find(n=>n.s===s)?.f??'×').join(' ')
  return '<button data-voicing="'+i+'" aria-pressed="'+active+'" title="'+label+' · '+frets+'" aria-label="'+label+' · '+frets+'"><svg viewBox="0 0 54 48" fill="none" aria-hidden="true" stroke="currentColor">'+grid+'</svg><span>'+label+'</span></button>'
}
