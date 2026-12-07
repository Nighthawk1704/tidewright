// Story structure. Copy is original to TIDEWRIGHT.
export const CHAPTERS = [
  { id: 'still', numeral: 'I', name: 'The Still Water', kicker: 'The Still Water', title: 'Still <em>water</em>', hint: 'Draw across the surface', hintTouch: 'Draw across the water', vo: 'still', done: 'still_done' },
  { id: 'lanterns', numeral: 'II', name: 'The Lantern Choir', kicker: 'The Lantern Choir', title: 'The lantern <em>choir</em>', hint: 'Wake every lantern', hintTouch: 'Tap every lantern', vo: 'lanterns', done: 'lanterns_done' },
  { id: 'moon', numeral: 'III', name: 'The Pull', kicker: "The Moon's Pull", title: 'Lift the <em>moon</em>', hint: 'Press and hold', hintTouch: 'Touch and hold anywhere', vo: 'moon', done: 'moon_done' },
  { id: 'current', numeral: 'IV', name: 'The Current', kicker: 'The Night Current', title: 'Where light <em>is made</em>', hint: 'Steer with the pointer · hold to dive faster', hintTouch: 'Steer · hold to dive faster', vo: 'current' },
  { id: 'dawn', numeral: 'V', name: 'Dawn', kicker: 'The Tide Returns', title: 'Dawn', hint: '', vo: 'ending' },
];

export const TRANSCRIPT_ORDER = [
  ['Prologue', ['intro']],
  ['I — The Still Water', ['still', 'still_done']],
  ['II — The Lantern Choir', ['lanterns', 'lanterns_done']],
  ["III — The Moon's Pull", ['moon', 'moon_done']],
  ['IV — The Night Current', ['current']],
  ['V — The Tide Returns', ['ending']],
];
