// Semitonos para la altura, pasos diatónicos para escribir la nota correcta.
const triad = [0, 2, 4]
const seventh = [0, 2, 4, 6]
const diatonic = [0, 1, 2, 3, 4, 5, 6]

export const arpTypes = [
  {id:'major', label:'Mayor', suffix:'', intervals:[0,4,7], degrees:triad},
  {id:'minor', label:'Menor', suffix:'m', intervals:[0,3,7], degrees:triad},
  {id:'maj7', label:'Mayor séptima', suffix:'maj7', intervals:[0,4,7,11], degrees:seventh},
  {id:'m7', label:'Menor séptima', suffix:'m7', intervals:[0,3,7,10], degrees:seventh},
  {id:'7', label:'Séptima dominante', suffix:'7', intervals:[0,4,7,10], degrees:seventh},
  {id:'m7b5', label:'Semidisminuido', suffix:'m7♭5', intervals:[0,3,6,10], degrees:seventh},
]

export const scaleTypes = [
  {id:'major', label:'Mayor', suffix:'', intervals:[0,2,4,5,7,9,11], degrees:diatonic},
  {id:'minor', label:'Menor natural', suffix:'m', intervals:[0,2,3,5,7,8,10], degrees:diatonic},
  {id:'majorPent', label:'Pentatónica mayor', suffix:'', intervals:[0,2,4,7,9], degrees:[0,1,2,4,5]},
  {id:'minorPent', label:'Pentatónica menor', suffix:'m', intervals:[0,3,5,7,10], degrees:[0,2,3,4,6]},
  {id:'dorian', label:'Dórica', suffix:'m', intervals:[0,2,3,5,7,9,10], degrees:diatonic},
  {id:'phrygian', label:'Frigia', suffix:'m', intervals:[0,1,3,5,7,8,10], degrees:diatonic},
  {id:'lydian', label:'Lidia', suffix:'', intervals:[0,2,4,6,7,9,11], degrees:diatonic},
  {id:'mixolydian', label:'Mixolidia', suffix:'7', intervals:[0,2,4,5,7,9,10], degrees:diatonic},
  {id:'locrian', label:'Locria', suffix:'m7♭5', intervals:[0,1,3,5,6,8,10], degrees:diatonic},
]

// Cada par contiene cuerdas y dedos en orden ascendente. Los trastes se
// calculan por altura para transponer la misma forma en toda la guitarra.
const arpPatterns = {
  major: {5:['5543211','1422214'], 6:['66543211','14332114']},
  minor: {5:['5543211','1433214'], 6:['66543211','14331114']},
  maj7:  {5:['55433211','14212214'], 6:['6654432211','1421321414']},
  m7:    {5:['55433211','14313214'], 6:['6654432211','1431311414']},
  7:     {5:['55433211','14213314'], 6:['6654432211','1421321414']},
  m7b5:  {5:['55433211','14213214'], 6:['6654433211','1421313314']},
}

const threePerString = '555444333222111'
const scalePatterns = {
  major:      {5:[threePerString,'124124124124134'], 6:['666555444333221','124124124124241']},
  minor:      {5:[threePerString,'134134124124124'], 6:['666555444332221','134134134131241']},
  majorPent:  {5:['55544332211','12413131414'], 6:['66554433221','24141413242']},
  minorPent:  {5:['55443322211','14131312413'], 6:['66554433221','14131313141']},
  dorian:     {5:[threePerString,'134124124124124'], 6:['666555444332221','134134124131341']},
  phrygian:   {5:[threePerString,'124134134124124'], 6:['666555444332221','124134134131241']},
  lydian:     {5:[threePerString,'124124124134134'], 6:['666555444333221','124124124134241']},
  mixolydian: {5:[threePerString,'124124124124124'], 6:['666555444333221','124124124124231']},
  locrian:    {5:[threePerString,'124124134134124'], 6:['666555444333221','124124134134241']},
}

const open = [0,64,59,55,50,45,40]

export function melody(kind, pc, id, rootString = 5) {
  const types = kind === 'arp' ? arpTypes : kind === 'scale' ? scaleTypes : []
  const type = types.find(t => t.id === id)
  if (!type || !Number.isInteger(pc) || pc < 0 || pc > 11 || ![5,6].includes(rootString)) {
    throw new RangeError('Figura, tónica o cuerda inicial inválida')
  }

  const [strings, fingers] = (kind === 'arp' ? arpPatterns : scalePatterns)[id][rootString]
  const {intervals} = type
  const size = intervals.length
  const root = open[rootString] + (pc - open[rootString] % 12 + 12) % 12
  const up = Array.from(strings, (string, i) => {
    const s = Number(string)
    const pitch = root + intervals[i % size] + 12 * Math.floor(i / size)
    return {s, f:pitch - open[s], d:Number(fingers[i])}
  })

  // Evitar la cejuela sin perder la digitación ni cambiar de octava a mitad de frase.
  if (up.some(n => n.f < 1)) for (const n of up) n.f += 12
  return up.concat(up.slice().reverse().map(n => ({...n})))
}
