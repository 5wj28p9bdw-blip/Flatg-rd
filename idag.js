// Tillegg på «I dag»: daglige gjøremål, kommentarer, og påminnelse kl. 09.00 om å ringe dyrlegen når brunst er registrert.
// Bruker globale funksjoner/variabler fra index.html, melking.js og brunst.js.
const KOMM_NØKKEL = '_kommentarer', MAKS_KOMM = 100;
const kommentarer = () => data.lager[KOMM_NØKKEL]?.liste || [];
const lokalDag = iso => dagStr(new Date(iso));

function visKommentarer() {
  const l = [...kommentarer()].sort((a, b) => b.tid.localeCompare(a.tid));
  const rad = k => `<li><span>${esc(k.tekst)}<small>${lokalDag(k.tid) === iDag() ? '' : visDato(lokalDag(k.tid)) + ' '}kl. ${new Date(k.tid).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })}</small></span>
    <button class="ikon slett" data-slettkomm="${esc(k.id)}" aria-label="Slett kommentaren">✕</button></li>`;
  const nye = l.filter(k => lokalDag(k.tid) === iDag()), eldre = l.filter(k => lokalDag(k.tid) !== iDag());
  $('kommListe').innerHTML = nye.map(rad).join('');
  $('kommEldre').hidden = !eldre.length;
  $('kommAntall').textContent = eldre.length;
  $('kommEldreListe').innerHTML = eldre.map(rad).join('');
}
$('kommSkjema').onsubmit = e => {
  e.preventDefault();
  const tekst = $('kommTekst').value.trim();
  if (!tekst) return $('kommTekst').focus();
  data.lager[KOMM_NØKKEL] = { liste: [...kommentarer(), { id: nyId(), tekst, tid: new Date().toISOString() }].slice(-MAKS_KOMM) };
  $('kommTekst').value = '';
  lagre(); visKommentarer();
};
$('kommentarer').addEventListener('click', e => {
  const b = e.target.closest('[data-slettkomm]');
  if (!b) return;
  const før = JSON.stringify(data);
  data.lager[KOMM_NØKKEL] = { liste: kommentarer().filter(k => k.id !== b.dataset.slettkomm) };
  lagre(); visKommentarer();
  visAngre('Kommentaren er slettet', JSON.parse(før), aktiv);
});

// ---------- Daglige gjøremål ----------
// { liste: [{ id, navn, gjort }] } – gjort = tidspunktet det sist ble huket av, så hakene er borte av seg selv neste dag.
// Lista deles mellom enhetene; om den vises, velges på hver enhet.
const GJØR_NØKKEL = '_gjøremål', GJØR_AV = 'forblanding_uten_gjøremål';
let gjørRediger = false, gjørDag = '';
const gjøremål = () => data.lager[GJØR_NØKKEL]?.liste || [];
const erGjort = g => !!g.gjort && lokalDag(g.gjort) === iDag();
const klokke = iso => new Date(iso).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });
function endreGjøremål(fn) {
  const l = structuredClone(gjøremål());
  data.lager[GJØR_NØKKEL] = { liste: fn(l) || l };
  lagre(); visGjøremål();
}
function visGjøremål() {
  const på = lesLokalt(GJØR_AV) !== true, l = gjøremål(), gjort = l.filter(erGjort).length;
  gjørDag = iDag();
  $('visGjøremål').checked = på;
  $('gjøremål').classList.toggle('avslått', !på);
  $('gjørRediger').textContent = gjørRediger ? '✓ Ferdig' : '✏️ Rediger';
  $('gjørRediger').classList.toggle('sek', !gjørRediger);
  $('gjørVerktøy').hidden = !gjørRediger;
  $('gjørStatus').textContent = !l.length ? (gjørRediger ? '' : 'Ingen gjøremål ennå. Trykk «Rediger» for å legge til.')
    : gjørRediger ? '' : gjort === l.length ? '✓ Alt er gjort i dag' : `${gjort} av ${l.length} gjort i dag`;
  $('gjørListe').innerHTML = l.map((g, i) => gjørRediger
    ? `<li><span>${esc(g.navn)}</span><span class="gjør-knapper"><button class="ikon" data-gjørflytt="-1" data-id="${esc(g.id)}" aria-label="Flytt ${esc(g.navn)} opp"${i ? '' : ' disabled'}>▲</button><button class="ikon" data-gjørflytt="1" data-id="${esc(g.id)}" aria-label="Flytt ${esc(g.navn)} ned"${i < l.length - 1 ? '' : ' disabled'}>▼</button><button class="ikon slett" data-gjørslett data-id="${esc(g.id)}" aria-label="Fjern ${esc(g.navn)}">✕</button></span></li>`
    : `<li class="${erGjort(g) ? 'gjort' : ''}"><label class="valg"><input type="checkbox" data-gjør="${esc(g.id)}"${erGjort(g) ? ' checked' : ''}><span>${esc(g.navn)}${erGjort(g) ? `<small>Gjort kl. ${klokke(g.gjort)}</small>` : ''}</span></label></li>`).join('');
}
$('gjørListe').addEventListener('change', e => {
  const id = e.target.dataset.gjør, på = e.target.checked;
  if (!id) return;
  endreGjøremål(l => { const g = l.find(x => x.id === id); if (g) g.gjort = på ? new Date().toISOString() : ''; });
  $('gjørListe').querySelector(`[data-gjør="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
});
$('gjørListe').addEventListener('click', e => {
  const b = e.target.closest('button[data-id]');
  if (!b) return;
  const { id } = b.dataset;
  if ('gjørslett' in b.dataset) {
    const før = JSON.stringify(data), navn = gjøremål().find(g => g.id === id)?.navn;
    endreGjøremål(l => l.filter(g => g.id !== id));
    return visAngre(`${navn} er fjernet`, JSON.parse(før), aktiv);
  }
  endreGjøremål(l => {
    const i = l.findIndex(g => g.id === id), til = i + +b.dataset.gjørflytt;
    if (i >= 0 && l[til]) [l[i], l[til]] = [l[til], l[i]];
  });
});
$('gjørSkjema').onsubmit = e => {
  e.preventDefault();
  const navn = $('gjørNavn').value.trim();
  if (navn) endreGjøremål(l => { l.push({ id: nyId(), navn, gjort: '' }); });
  $('gjørNavn').value = ''; $('gjørNavn').focus();
};
$('gjørRediger').onclick = () => { gjørRediger = !gjørRediger; visGjøremål(); };
function låsGjøremål() { if (gjørRediger) { gjørRediger = false; $('gjørNavn').value = ''; visGjøremål(); } }
function brukGjøremål(på) { skrivLokalt(GJØR_AV, !på); låsGjøremål(); visGjøremål(); }
$('visGjøremål').onchange = e => brukGjøremål(e.target.checked);
$('gjørSkjul').onclick = () => { brukGjøremål(false); kortMelding('gjørMelding', 'Gjøremål er slått av på denne telefonen. Du kan slå det på igjen under «Mer».', 8000); };

// ---------- Ring dyrlegen ----------
// Brunsthendelser med ring = 'ÅÅÅÅ-MM-DDT09:00' som ikke er kvittert ut. Faller bort når hun er inseminert, eller etter to døgn.
function måRinge() {
  const nå = Date.now();
  return brunstDyr().flatMap(r => r.hendelser.filter(h => h.type === 'brunst' && h.ring && !h.ringt
    && nå - new Date(h.ring) < 2 * 864e5 && !r.hendelser.some(x => x.type !== 'brunst' && x.dato >= h.dato)).map(h => ({ r, h, nå: new Date(h.ring) <= nå })));
}
const ringDag = d => { const n = dagerTil(d.slice(0, 10)); return n === 0 ? 'i dag' : n === 1 ? 'i morgen' : visDato(d.slice(0, 10)); };
const ringRad = ({ r, h }) => `<b>${esc(dyrNavn(r))}</b><small>Brunst ${visDato(h.dato)}, ${TIDER[h.tid].toLowerCase()}</small>`;
function visRing() {
  const l = måRinge();
  $('ringKort').hidden = !l.length;
  $('ringKort').classList.toggle('na', l.some(x => x.nå));
  $('ringTittel').textContent = l.some(x => x.nå) ? '📞 Husk å ringe dyrlegen' : '📞 Dyrlegen skal ringes';
  $('ringListe').innerHTML = l.map(x => `<li><span>${ringRad(x)}<small>${x.nå ? 'Ring nå' : `Påminnelse ${ringDag(x.h.ring)} kl. 09.00`}</small></span>
    <span class="ring-knapper"><button data-ringt="${esc(x.h.id)}">✓ Har ringt</button>${x.nå ? '' : `<button class="sek" data-kal="${esc(x.h.id)}">📅 Til kalenderen</button>`}</span></li>`).join('');
}
function harRingt(ider) {
  endreBrunst(b => b.dyr.forEach(r => r.hendelser.forEach(h => { if (ider.includes(h.id)) h.ringt = true; })));
  visRing();
}
$('ringKort').addEventListener('click', e => {
  const b = e.target.closest('[data-ringt], [data-kal]');
  if (!b) return;
  if (b.dataset.ringt) harRingt([b.dataset.ringt]); else tilKalender(b.dataset.kal);
});

// Påminnelsen vises over hele appen, én gang per telefon, når klokka passerer 09.00 eller appen åpnes etterpå
let ringVist = lesLokalt('forblanding_ring_vist');
if (!Array.isArray(ringVist)) ringVist = [];
function sjekkRing() {
  if (document.hidden) return;
  const nye = måRinge().filter(x => x.nå && !ringVist.includes(x.h.id));
  if (!nye.length || document.querySelector('dialog[open]') || !$('blandemodus').hidden) return;
  $('ringDialogListe').innerHTML = nye.map(x => `<li><span>${ringRad(x)}</span></li>`).join('');
  $('ringJa').onclick = () => { harRingt(nye.map(x => x.h.id)); $('ringDialog').close(); };
  $('ringDialog').showModal();
  ringVist = [...ringVist, ...nye.map(x => x.h.id)].slice(-50);
  skrivLokalt('forblanding_ring_vist', ringVist);
  visRing();
}
$('ringSenere').onclick = () => $('ringDialog').close();

// Appen kan ikke varsle når den er lukket (det krever en server). En kalenderhendelse med alarm gjør det.
function kalenderfil({ r, h }) {
  const utc = d => d.toISOString().replace(/[-:]|\.\d{3}/g, ''), start = new Date(h.ring);
  const t = s => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, ' ');
  const tittel = t(`Ring dyrlege: ${dyrNavn(r)} (brunst)`);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fjos//NO', 'BEGIN:VEVENT', `UID:ring-${h.id}`, `DTSTAMP:${utc(new Date())}`,
    `DTSTART:${utc(start)}`, `DTEND:${utc(new Date(+start + 15 * 6e4))}`, `SUMMARY:${tittel}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${tittel}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
function tilKalender(id) {
  const x = måRinge().find(y => y.h.id === id);
  if (!x) return;
  const url = URL.createObjectURL(new Blob([kalenderfil(x)], { type: 'text/calendar' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'ring-dyrlege.ics' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
$('brKal').onclick = () => tilKalender($('brKal').dataset.id);

function visIdagEkstra() { visGjøremål(); visKommentarer(); visRing(); }
visIdagEkstra(); sjekkRing();
setInterval(() => { if (gjørDag !== iDag()) visGjøremål(); visRing(); sjekkRing(); }, 20000);
document.addEventListener('visibilitychange', () => { if (document.hidden) låsGjøremål(); else { visIdagEkstra(); sjekkRing(); } });
