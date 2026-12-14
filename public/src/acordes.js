// Posiciones y digitaciones adaptadas de Acordate, de Francisco Piaggio.
// https://github.com/franpiaggio/acordate/blob/main/js/theory.js
// Los grados parten de 0 para conservar la ortografía al transportar.
export const chordTypes = [
  {id:'major', label:'Mayor', suffix:'', intervals:[0,4,7], degrees:[0,2,4]},
  {id:'minor', label:'Menor', suffix:'m', intervals:[0,3,7], degrees:[0,2,4]},
  {id:'7', label:'Séptima dominante', suffix:'7', intervals:[0,4,7,10], degrees:[0,2,4,6]},
  {id:'maj7', label:'Séptima mayor', suffix:'maj7', intervals:[0,4,7,11], degrees:[0,2,4,6]},
  {id:'m7', label:'Menor séptima', suffix:'m7', intervals:[0,3,7,10], degrees:[0,2,4,6]},
  {id:'sus2', label:'Segunda suspendida', suffix:'sus2', intervals:[0,2,7], degrees:[0,1,4]},
  {id:'sus4', label:'Cuarta suspendida', suffix:'sus4', intervals:[0,5,7], degrees:[0,3,4]},
  {id:'5', label:'Quinta', suffix:'5', intervals:[0,7], degrees:[0,4]},
  {id:'6', label:'Sexta mayor', suffix:'6', intervals:[0,4,7,9], degrees:[0,2,4,5]},
  {id:'m6', label:'Menor sexta', suffix:'m6', intervals:[0,3,7,9], degrees:[0,2,4,5]},
  {id:'add9', label:'Novena añadida', suffix:'add9', intervals:[0,2,4,7], degrees:[0,1,2,4]},
  {id:'7sus4', label:'Séptima con cuarta suspendida', suffix:'7sus4', intervals:[0,5,7,10], degrees:[0,3,4,6]},
  {id:'dim', label:'Disminuido', suffix:'dim', intervals:[0,3,6], degrees:[0,2,4]},
  {id:'aug', label:'Aumentado', suffix:'aug', intervals:[0,4,8], degrees:[0,2,4]},
  {id:'m7b5', label:'Semidisminuido', suffix:'m7♭5', intervals:[0,3,6,10], degrees:[0,2,4,6]},
  {id:'mMaj7', label:'Menor con séptima mayor', suffix:'mMaj7', intervals:[0,3,7,11], degrees:[0,2,4,6]},
];

// Formato de Acordate, de la 6ª a la 1ª: trastes (x = omitir, 0 = aire)
// y dedos (1 = índice ... 4 = meñique). Se usan dedos separados en lugar
// de las medias cejillas de Csus4, Dm7 y la forma mayor de quinta cuerda.
const open = {
  C:'x32010 -32-1-', Cmaj7:'x32000 -32---', Cadd9:'x32030 -21-3-',
  Csus2:'x3001x -3--1-', Csus4:'x33011 -34-12',
  D:'xx0232 ---132', Dm:'xx0231 ---231', D7:'xx0212 ---213', Dm7:'xx0211 ---312',
  Dmaj7:'xx0222 ---123', Dsus2:'xx0230 ---13-', Dsus4:'xx0233 ---134', D6:'xx0202 ---1-3',
  Dm6:'xx0201 ---2-1', D7sus4:'xx0213 ---214', D5:'xx023x ---13-',
  E:'022100 -231--', Em:'022000 -23---', E7:'020100 -2-1--', Em7:'020000 -2----',
  Emaj7:'021100 -312--', Esus4:'022200 -234--', E5:'022xxx -12---', E6:'042100 -421--',
  Em6:'042000 -42---', E7sus4:'020200 -2-3--',
  Fmaj7:'xx3210 --321-',
  G:'320003 21---3', G7:'320001 32---1', Gmaj7:'320002 32---1', G6:'320000 21----',
  Gadd9:'300203 2--1-3',
  A:'x02220 --123-', Am:'x02210 --231-', A7:'x02020 --2-3-', Am7:'x02010 --2-1-',
  Amaj7:'x02120 --213-', Asus2:'x02200 --12--', Asus4:'x02230 --123-', A5:'x022xx --12--',
  Am6:'x04210 --421-', A7sus4:'x02030 --2-4-',
  B7:'x21202 -213-4',
};

// Formas móviles con la fundamental en el bajo. Cada una incluye todas
// las notas del acorde. Sólo se repite el índice en cejillas de 5 o 6 cuerdas.
const movable = {
  major:['133211 134211','x13331 -12341','xx1343 --1243'],
  minor:['133111 134111','x13321 -13421','xx1342 --1342'],
  '7':['131211 131211','x13131 -13141','xx1323 --1324'],
  maj7:['132211 142311','x13231 -13241','xx1333 --1234'],
  m7:['131111 131111','x13121 -13121','xx1322 --1423'],
  sus2:['2441xx 2341--','x13311 -13411'],
  sus4:['133311 123411','x1334x -1234-','xx1344 --1234'],
  '5':['133xxx 134---','x133xx -134--','xx134x --134-'],
  '6':['2413xx 2413--','x2414x -2314-','xx1313 --1324'],
  m6:['2412xx 2413--','x2413x -2413-','xx1312 --1423'],
  add9:['4313xx 4213--','x4314x -3214-','xx3213 --3214'],
  '7sus4':['131311 131411','x1314x -1324-','xx1324 --1324'],
  dim:['1231xx 1342--','x1232x -1243-','xx1242 --1243'],
  aug:['1432xx 1432--','x3211x -4312-','xx3221 --4231'],
  m7b5:['2x221x 2-341-','x1212x -1324-','xx1222 --1234'],
  mMaj7:['132111 132111','x13221 -14231','xx1332 --1342'],
};

const tuning = [40,45,50,55,59,64];
const names = ['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];

function readShape(shape) {
  const [frets, fingers] = shape.split(' ');
  const notes = [];
  for (let i=0; i<6; i++) {
    if (frets[i]==='x') continue;
    const f = Number(frets[i]);
    notes.push({s:6-i, f, d:f ? Number(fingers[i]) : 0});
  }
  return notes;
}

export function chordVoicings(pc,id) {
  const type = chordTypes.find(t=>t.id===id);
  if (!type || !Number.isInteger(pc) || pc<0 || pc>11) return [];
  const choices = [];
  for (const shape of movable[id]) {
    const notes = readShape(shape);
    const bass = notes[0];
    const lowest = Math.min(...notes.map(n=>n.f));
    // Primera octava en la que todas las cuerdas pisadas quedan en el mástil.
    let delta = (pc - tuning[6-bass.s] - bass.f) % 12;
    if (lowest + delta < 1) delta += 12;
    for (const n of notes) n.f += delta;
    if (notes.some(n=>n.f>15)) continue;
    choices.push({label:'Traste '+bass.f, notes});
  }
  choices.sort((a,b)=>a.notes[0].f-b.notes[0].f);
  const shape = open[names[pc]+type.suffix];
  if (shape) choices.unshift({label:'Abierta', notes:readShape(shape)});
  return choices;
}
