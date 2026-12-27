// Brunst, inseminering og forventet kalving. Kuene i fjøset hentes fra melking.js; andre dyr (kviger o.l.) legges til her.
// Bruker globale funksjoner/variabler fra index.html og melking.js.
// Lagres sammen med lageret (synkroniseres) under en egen nøkkel, slik som melkingen.
const BRUNST_NØKKEL = '_brunst';
const BRUNST_DAGER = 21, BRUNST_SLINGRING = 3;   // ventet brunst 18–24 dager etter forrige
const DREKTIG_DAGER = 280;                       // fra inseminering til forventet kalving
const MAKS_HENDELSER = 40;                       // per dyr
const HENDELSER = { brunst: ['🔥', 'Brunst'], ins: ['💉', 'Inseminert'], kalv: ['🐮', 'Kalvet'] };
const TIDER = ['Morgen', 'Midt på dagen', 'Kveld'];

// { dyr: [{ id, ku, navn, nr, kalving, drektig, hendelser: [{ id, type, dato, tid, okse, merknad }] }] }
// ku = id på kua i fjøset, eller null. navn/nr er slik dyret het sist, så historikken ikke følger plassen når kua byttes ut.
const brunstDyr = () => data.lager[BRUNST_NØKKEL]?.dyr || [];
const sammeKu = (r, k) => (!r.navn && !r.nr) || (!!r.nr && r.nr === kuNr(k)) || (!!r.navn && r.navn === k.navn.trim());
const kuFor = (r, kuer = melkData().kuer) => r.ku ? kuer.find(k => k.id === r.ku && sammeKu(r, k)) : undefined;
const dyrNavn = r => { const k = kuFor(r); return k ? melkFullt(k) : [r.navn, r.nr].filter(Boolean).join(' ') || 'Uten navn'; };
const nyId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function endreBrunst(fn) {
  const b = structuredClone({ dyr: brunstDyr() });
  fn(b);
  data.lager[BRUNST_NØKKEL] = b;
  lagre(); visBrunst();
}
function settNavnFraKu(r) { const k = kuFor(r); if (k) { r.navn = k.navn.trim(); r.nr = kuNr(k); } }

// ---------- Datoer ----------
const dagNr = d => melkingAv(d) / 2;
const dagPluss = (d, n) => new Date((dagNr(d) + n) * 864e5).toISOString().slice(0, 10);
const dagerTil = d => dagNr(d) - dagNr(iDag());
const gyldigDato = d => /^\d{4}-\d\d-\d\d$/.test(d) && d >= '2020';
const visDato = d => new Date(d + 'T12:00').toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short', year: d.slice(0, 4) === iDag().slice(0, 4) ? undefined : 'numeric' });
const omDager = n => n === 0 ? 'i dag' : n === 1 ? 'i morgen' : n === -1 ? 'i går' : n > 0 ? `om ${n} dager` : `for ${-n} dager siden`;

// ---------- Status for ett dyr ----------
function brunstStatus(r) {
  const alle = [...r.hendelser].sort((a, b) => a.dato.localeCompare(b.dato) || a.tid - b.tid);
  // Bare det som har skjedd etter siste kalving teller
  const h = alle.slice(alle.findLastIndex(x => x.type === 'kalv') + 1);
  const siste = h.at(-1), iIns = h.findLastIndex(x => x.type === 'ins'), ins = h[iIns];
  const omløp = !!ins && !r.drektig && h.slice(iIns + 1).some(x => x.type === 'brunst');   // ny brunst etter inseminering
  const beregnet = ins && !omløp ? dagPluss(ins.dato, DREKTIG_DAGER) : '';
  const kalving = r.kalving || beregnet;
  let brunst = '';
  if (siste && !r.drektig && !r.kalving) for (let n = 1; n <= 3 && !brunst; n++) {
    const d = dagPluss(siste.dato, BRUNST_DAGER * n);
    if (dagerTil(d) >= -BRUNST_SLINGRING) brunst = d;
  }
  return { siste: alle.at(-1), ins, omløp, beregnet, kalving, brunst };
}
const hendelseTekst = x => `${HENDELSER[x.type][1]} ${visDato(x.dato)}, ${TIDER[x.tid].toLowerCase()}`;

// Varsler på «I dag»-siden: ventet brunst nå, og kalving de neste 14 dagene
function brunstVarsler() {
  const v = [];
  for (const r of brunstDyr()) {
    const s = brunstStatus(r), til = { knapp: 'Brunst', ri: aktiv, fane: 'brunst' };
    if (s.brunst && Math.abs(dagerTil(s.brunst)) <= BRUNST_SLINGRING)
      v.push({ t: `🔥 ${dyrNavn(r)}: ${s.ins && !s.omløp ? 'se etter omløp' : 'ventet brunst'} rundt ${visDato(s.brunst)} (${omDager(dagerTil(s.brunst))})`, ...til });
    if (s.kalving && dagerTil(s.kalving) <= 14)
      v.push({ t: `🐮 ${dyrNavn(r)}: forventet kalving ${visDato(s.kalving)} (${omDager(dagerTil(s.kalving))})`, rød: dagerTil(s.kalving) < 0, ...til });
  }
  return v;
}

// ---------- Siden ----------
function visBrunst() {
  const kuer = melkData().kuer, dyr = brunstDyr(), valg = $('brDyr').value;
  const andre = dyr.filter(r => !kuFor(r, kuer));
  $('brDyr').innerHTML = `<option value="">Velg dyr …</option><optgroup label="I fjøset">${kuer.filter(k => (harNavn(k) || k.plass <= MELK_PLASSER) && !KALVEBOKSER.includes(k.plass)).map(k =>
    `<option value="k${k.id}">${esc(melkFullt(k))}${harNavn(k) ? ` (${plassNavn(k.plass).toLowerCase()})` : ''}</option>`).join('')}</optgroup>
    <optgroup label="Andre dyr">${andre.map(r => `<option value="d${esc(r.id)}">${esc(dyrNavn(r))}</option>`).join('')}<option value="ny">＋ Nytt dyr (f.eks. kvige)</option></optgroup>`;
  $('brDyr').value = valg; if ($('brDyr').selectedIndex < 0) $('brDyr').value = '';
  const liste = dyr.map(r => ({ r, s: brunstStatus(r) }));
  const rad = ({ r, s }, dato, tekst) => `<button class="br-rad${dato && dagerTil(dato) < 0 ? ' over' : ''}" data-dyr="${esc(r.id)}">
    <span><b>${esc(dyrNavn(r))}</b><small>${esc(tekst)}</small></span>
    <span class="br-dato">${dato ? `<b>${visDato(dato)}</b><small>${omDager(dagerTil(dato))}</small>` : ''}</span></button>`;
  const etter = f => (a, b) => a.s[f].localeCompare(b.s[f]);
  const brunst = liste.filter(x => x.s.brunst).sort(etter('brunst')), kalving = liste.filter(x => x.s.kalving).sort(etter('kalving'));
  $('brBrunst').innerHTML = brunst.map(x => rad(x, x.s.brunst, (x.s.ins && !x.s.omløp ? 'Se etter omløp · ' : '') + hendelseTekst(x.s.siste))).join('')
    || '<p class="hint">Ingen ennå. Registrer en brunst, så regner appen ut den neste.</p>';
  $('brKalving').innerHTML = kalving.map(x => rad(x, x.s.kalving, x.r.kalving ? (x.r.drektig ? 'Drektig · ' : '') + 'dato lagt inn'
    : `${x.r.drektig ? 'Drektig' : 'Hvis hun er drektig'} · inseminert ${visDato(x.s.ins.dato)}`)).join('')
    || '<p class="hint">Ingen ennå. Registrer en inseminering eller legg inn datoen selv.</p>';
  const rest = liste.filter(x => !x.s.brunst && !x.s.kalving);
  $('brRest').innerHTML = rest.length ? '<h3>Uten ventet dato</h3>' + rest.map(x => rad(x, '', x.s.siste ? hendelseTekst(x.s.siste) : 'Ingen registreringer')).join('') : '';
  visKalender();
}

// ---------- Kalender: 7 dager ved siden av de samme ukedagene 3 uker før ----------
let kalUke = 0;   // 0 = 3 dager før til 3 dager etter i dag
function visKalender() {
  const start = dagPluss(iDag(), kalUke * 7 - 3), dyr = brunstDyr();
  const kort = d => new Date(d + 'T12:00').toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' });
  const celle = d => `<td><small>${d === iDag() ? 'I dag, ' : ''}${visDato(d)}</small>${dyr.map(r => ({ r, h: r.hendelser.filter(x => x.dato === d && x.type !== 'kalv') })).filter(x => x.h.length).map(({ r, h }) =>
    `<button type="button" class="kal-ku" data-dyr="${esc(r.id)}">${[...new Set(h.map(x => HENDELSER[x.type][0]))].join('')} ${esc(dyrNavn(r))}${r.drektig ? '<small>drektig</small>' : ''}</button>`).join('')}</td>`;
  $('kalPeriode').textContent = `${kort(start)} – ${kort(dagPluss(start, 6))}`;
  $('kalIdag').hidden = !kalUke;
  $('brKalender').tBodies[0].innerHTML = Array.from({ length: 7 }, (_, i) => dagPluss(start, i)).map(d =>
    `<tr${d === iDag() ? ' class="idag"' : ''}>${celle(dagPluss(d, -BRUNST_DAGER))}${celle(d)}</tr>`).join('');
}
$('kalForrige').onclick = () => { kalUke--; visKalender(); };
$('kalNeste').onclick = () => { kalUke++; visKalender(); };
$('kalIdag').onclick = () => { kalUke = 0; visKalender(); };

// ---------- Registrering ----------
// Neste gang klokka er 09.00
function nesteNi() { const nå = new Date(); return (nå.getHours() < 9 ? iDag() : dagPluss(iDag(), 1)) + 'T09:00'; }
const brType = () => document.querySelector('input[name=brType]:checked').value;
function visBrFelt() {
  const t = brType(), ku = $('brDyr').value;
  $('brNytt').hidden = ku !== 'ny';
  $('brTidFelt').hidden = t === 'venter';
  $('brOkseFelt').hidden = t !== 'ins';
  $('brMerknadFelt').hidden = t === 'venter';
  $('brRingFelt').hidden = t !== 'brunst';
  $('brRåmelkFelt').hidden = !(t === 'kalv' && ku[0] === 'k');
  $('brDatoNavn').textContent = t === 'venter' ? 'Forventet kalvingsdato' : 'Dato';
}
let brDatoRørt = false;
function brStandardDato() { if (!brDatoRørt) $('brDato').value = brType() === 'venter' ? '' : iDag(); }
$('brDyr').onchange = visBrFelt;
$('brDato').oninput = () => { brDatoRørt = true; };
document.querySelectorAll('input[name=brType]').forEach(i => i.onchange = () => { brDatoRørt = false; brStandardDato(); visBrFelt(); });

$('brSkjema').onsubmit = e => {
  e.preventDefault();
  const valg = $('brDyr').value, type = brType(), dato = $('brDato').value;
  const navn = $('brNavn').value.trim(), nr = $('brNr').value.trim();
  const feil = t => { $('brFeil').textContent = t; };
  feil('');
  if (!valg) return feil('Velg hvilket dyr det gjelder.');
  if (valg === 'ny' && !navn && !nr) return feil('Skriv navn eller nummer på dyret.');
  if (!gyldigDato(dato)) return feil('Velg en dato.');
  if (type !== 'venter' && dagerTil(dato) > 0) return feil('Datoen er fram i tid.');
  if (type === 'venter' && dagerTil(dato) < 0) return feil('Forventet kalving må være i dag eller senere.');
  let hvem = '', ringId = '';
  endreBrunst(b => {
    let r;
    if (valg === 'ny') b.dyr.push(r = { id: nyId(), ku: null, navn, nr, kalving: '', drektig: false, hendelser: [] });
    else if (valg[0] === 'd') r = b.dyr.find(x => x.id === valg.slice(1));
    else {
      const k = melkData().kuer.find(x => x.id === +valg.slice(1));
      r = b.dyr.find(x => x.ku === k.id && sammeKu(x, k));
      if (!r) b.dyr.push(r = { id: nyId(), ku: k.id, navn: '', nr: '', kalving: '', drektig: false, hendelser: [] });
      settNavnFraKu(r);
    }
    if (type === 'venter') r.kalving = dato;
    else {
      const nyest = r.hendelser.every(x => x.dato <= dato);
      // Bare fersk brunst (i dag eller i går), og ikke for dyr som er bekreftet drektige
      const ring = type === 'brunst' && $('brRing').checked && dagerTil(dato) >= -1 && !r.drektig ? nesteNi() : '', id = nyId();
      if (ring) ringId = id;
      r.hendelser.push({ id, ...(ring && { ring }), type, dato, tid: +$('brTid').value, okse: type === 'ins' ? $('brOkse').value.trim() : '', merknad: $('brMerknad').value.trim() });
      r.hendelser = r.hendelser.sort((x, y) => x.dato.localeCompare(y.dato)).slice(-MAKS_HENDELSER);
      // Ny inseminering eller kalving avslutter den forrige drektigheten
      if (nyest && type !== 'brunst') { r.kalving = ''; r.drektig = false; }
    }
    hvem = dyrNavn(r);
  });
  let ekstra = '';
  if (type === 'kalv' && valg[0] === 'k' && $('brRåmelk').checked && dagerTil(dato) >= -6) {   // eldre kalvinger er ferdige med råmelka
    melkValgt = +valg.slice(1);
    endreKu(k => { k.råmelk = true; k.kalvet = dato; k.førsteMelk = 2; k.av = false; settRåTank(k); });
    ekstra = ' Hun er merket med råmelk – sjekk første melking under Melking.';
  }
  if (ringId) ekstra = ` Husk å ringe dyrlegen – påminnelse ${ringDag(nesteNi())} kl. 09.00.`;
  $('brKal').hidden = !ringId; $('brKal').dataset.id = ringId;
  $('brNavn').value = $('brNr').value = $('brOkse').value = $('brMerknad').value = ''; $('brDyr').value = '';
  brDatoRørt = false; brStandardDato(); visBrFelt();
  kortMelding('brMelding', `✓ Lagret for ${hvem}.${ekstra}`, 8000);
};

// ---------- Ett dyr: kalvingsdato, historikk ----------
let brValgt = null;
const endreDyr = fn => endreBrunst(b => { const r = b.dyr.find(x => x.id === brValgt); if (r) fn(r, b); });
const valgtDyr = () => brunstDyr().find(x => x.id === brValgt);
function visDyrStatus() {
  const r = valgtDyr(); if (!r) return;
  const s = brunstStatus(r);
  $('dyrTittel').textContent = dyrNavn(r);
  $('dyrStatus').innerHTML = [s.brunst && `${s.ins && !s.omløp ? 'Se etter omløp' : 'Ventet brunst'} rundt <b>${visDato(s.brunst)}</b>`,
    s.kalving && `Forventet kalving <b>${visDato(s.kalving)}</b> (${omDager(dagerTil(s.kalving))})`].filter(Boolean).join('<br>');
  $('dyrBeregnet').textContent = s.beregnet ? `Regnet ut fra inseminering: ${visDato(s.beregnet)} (${DREKTIG_DAGER} dager). La feltet stå tomt for å bruke den.` : 'La feltet stå tomt hvis du ikke vet datoen.';
}
function åpneDyr(id) {
  brValgt = id;
  const r = valgtDyr(); if (!r) return;
  const kuer = melkData().kuer, iFjøs = !!kuFor(r, kuer);
  visDyrStatus();
  $('dyrKalving').value = r.kalving; $('dyrDrektig').checked = r.drektig;
  $('dyrAndre').hidden = iFjøs;
  $('dyrNavn').value = r.navn; $('dyrNr').value = r.nr;
  $('dyrPlass').innerHTML = '<option value="">Står ikke i fjøskartet</option>' + kuer.filter(k => (harNavn(k) || k.plass <= MELK_PLASSER) && !KALVEBOKSER.includes(k.plass)).map(k => `<option value="${k.id}">${plassNavn(k.plass)}${harNavn(k) ? ' – ' + esc(melkFullt(k)) : ''}</option>`).join('');
  $('dyrHistorikk').innerHTML = [...r.hendelser].sort((a, b) => b.dato.localeCompare(a.dato) || b.tid - a.tid).map(x => `<li>
    <span>${HENDELSER[x.type][0]} <b>${hendelseTekst(x)}</b><small>${[x.okse && 'Okse: ' + esc(x.okse), esc(x.merknad)].filter(Boolean).join(' · ')}</small></span>
    <button type="button" class="ikon slett" data-hendelse="${esc(x.id)}" aria-label="Slett ${esc(hendelseTekst(x))}">✕</button></li>`).join('') || '<li class="hint">Ingen registreringer ennå.</li>';
  if (!$('dyrDialog').open) $('dyrDialog').showModal();
}
$('dyrKalving').oninput = e => { endreDyr(r => { r.kalving = gyldigDato(e.target.value) ? e.target.value : ''; }); visDyrStatus(); };
$('dyrDrektig').onchange = e => { endreDyr(r => { r.drektig = e.target.checked; }); visDyrStatus(); };
$('dyrNavn').oninput = e => { endreDyr(r => { r.navn = e.target.value.trim(); r.ku = null; }); visDyrStatus(); };
$('dyrNr').oninput = e => { endreDyr(r => { r.nr = e.target.value.trim(); r.ku = null; }); visDyrStatus(); };
// Koble dyret til kua som står på en plass (kvige som er kommet inn, eller ku som har fått nytt navn)
$('dyrPlass').onchange = e => {
  const id = +e.target.value; if (!id) return;
  endreDyr((r, b) => {
    const k = melkData().kuer.find(x => x.id === id), fra = b.dyr.find(x => x !== r && x.ku === id && sammeKu(x, k));
    if (fra) {   // kua har alt registreringer: slå sammen
      r.hendelser = [...r.hendelser, ...fra.hendelser].sort((x, y) => x.dato.localeCompare(y.dato)).slice(-MAKS_HENDELSER);
      r.kalving = r.kalving || fra.kalving; r.drektig = r.drektig || fra.drektig;
      b.dyr = b.dyr.filter(x => x !== fra);
    }
    r.ku = id; r.navn = k.navn.trim(); r.nr = kuNr(k);
  });
  åpneDyr(brValgt);
};
function slettMedAngre(tekst, fn) {
  const før = JSON.stringify(data);
  $('dyrDialog').close(); fn(); visAngre(tekst, JSON.parse(før), aktiv);
}
$('dyrDialog').onclick = e => {
  const x = e.target.closest('[data-hendelse]');
  if (x) slettMedAngre('Registreringen er slettet', () => endreDyr(r => { r.hendelser = r.hendelser.filter(h => h.id !== x.dataset.hendelse); }));
  else if (e.target === $('dyrDialog')) $('dyrDialog').close();
};
$('dyrSlett').onclick = () => slettMedAngre('Dyret er fjernet fra brunstlista', () => endreBrunst(b => { b.dyr = b.dyr.filter(r => r.id !== brValgt); }));
$('brunst').addEventListener('click', e => { const b = e.target.closest('[data-dyr]'); if (b) åpneDyr(b.dataset.dyr); });
// Får kua navn eller nummer under Melking, følger registreringene med
$('kuDialog').addEventListener('close', () => {
  const før = JSON.stringify(brunstDyr()), dyr = structuredClone(brunstDyr());
  dyr.forEach(settNavnFraKu);
  if (JSON.stringify(dyr) !== før) endreBrunst(b => { b.dyr = dyr; });
});

brStandardDato(); visBrFelt(); visBrunst();
if (!$('idag').hidden) visIdag();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { brStandardDato(); visBrunst(); } });
