'use strict';
// Build 200: controle op ontbrekende vertalingen in de webspeler. Elke vaste tekst L('...') / B.L('...') / data-s in web/js en
// web/index.html moet in alle talen staan (strings*.js). Faalt bij ontbrekende sleutels. Gebruik: node tools/check_strings.js [--list]
const fs = require('fs'), path = require('path');
const JS = path.join(__dirname, '../web/js');
global.window = globalThis;
globalThis.BINGR_STRINGS = {};
fs.readdirSync(JS).filter((f) => /^strings.*\.js$/.test(f)).sort((a, b) => (a === 'strings.js' ? -1 : b === 'strings.js' ? 1 : a < b ? -1 : 1)).forEach((f) => { (0, eval)(fs.readFileSync(path.join(JS, f), 'utf8')); });
const all = globalThis.BINGR_STRINGS;
const LANGS = ['ar', 'de', 'es', 'fr', 'it', 'nl', 'pl', 'pt', 'tr', 'zh-Hans'];
const keys = new Set();
const rx = /\b(?:B\.)?L\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")/g;
fs.readdirSync(JS).filter((f) => /\.js$/.test(f) && !/^strings/.test(f)).forEach((f) => {
  const src = fs.readFileSync(path.join(JS, f), 'utf8');
  let m;
  while ((m = rx.exec(src))) {
    const raw = m[1] != null ? m[1] : m[2];
    let k; try { k = JSON.parse('"' + raw.replace(/\\'/g, "'").replace(/"/g, '\\"') + '"'); } catch (e) { k = raw; }
    if (/[A-Za-z]/.test(k)) keys.add(k);
  }
});
let bad = 0;
for (const lg of LANGS) {
  const tab = all[lg] || {};
  const miss = [...keys].filter((k) => !Object.prototype.hasOwnProperty.call(tab, k));
  console.log(lg + ': ' + (keys.size - miss.length) + '/' + keys.size + ' aanwezig, ' + miss.length + ' ontbreekt');
  if (process.argv.includes('--list')) miss.forEach((k) => console.log('    ' + k));
  bad += miss.length;
}
process.exit(bad ? 1 : 0);
