// Ytelse: melkeveiing, kraftfôr per ku og avsining. Kyrne hentes fra melking.js, kalving og drektighet fra brunst.js.
// Kraftfôret følger fôrplanen for slåtten kyrne får: mengden hentes etter dager i melk og justeres når kua veier over eller under planen.
// Kyrne får bare én slått som grovfôr, og alt kraftfôret gis utenom (ingen kraftfôr i blandingen).
const YT_NØKKEL = '_ytelse', YTV_NØKKEL = '_ytelseValg', UTKAST_NØKKEL = 'forblanding_veieutkast';
const MAKS_VEIINGER = 60, OPPTRAPP_DAGER = 30, TIDLIG_DAGER = 60, GAMMEL_VEIING = 35;
// Forhåndsvalg; 0 er lov der det gir mening
const YT_VALG = {
  perKg: ['Kraftfôr per kg melk over eller under planen (kg)', 0.5, 0, 1.5],
  stell: ['Stell per dag', 2, 1, 6], maks: ['Største mengde kraftfôr (kg per dag)', 12, 1, 25], maksStell: ['Varsle over (kg per stell)', 4, 1, 12],
  start: ['Etter kalving: start på (kg per dag)', 4, 0, 15], øk: ['Etter kalving: øk med (kg per dag)', 0.4, 0.1, 2],
  endring: ['Største endring på en uke (kg per dag)', 1.5, 0.1, 10], ned: ['Trapp ned siste dager før avsining (0 = nei)', 10, 0, 30], sinUker: ['Avsining, uker før kalving', 8, 4, 14],
};
// _ytelse: { dyr: [{ id, ku, navn, nr, kalvet, avsin, avsint, lås, gis: { kg, dato }, veiinger: [{ dato, m, k }] }] } – ku/navn/nr som i brunstlista
const ytDyr = () => data.lager[YT_NØKKEL]?.dyr || [];
const ytValg = () => data.lager[YTV_NØKKEL] || {};
const ytV = f => { const v = ytValg()[f]; return v === undefined || v === '' ? YT_VALG[f][1] : tall(v); };
const ytRad = k => ytDyr().find(r => r.ku === k.id && sammeKu(r, k));
const ytKyr = () => { const m = melkData(); return m.rekke.map(id => m.kuer.find(k => k.id === id)).filter(k => harNavn(k) && !KALVEBOKSER.includes(k.plass)); };
const ytMelkes = () => { const m = melkData(); return ORGANER.flatMap(o => organListe(m, o)).filter(k => harNavn(k) && !KALVEBOKSER.includes(k.plass)); };
const harMål = v => v !== null && v !== undefined;
const avrund = n => Math.round(n * 10) / 10;
function endreYt(ider, fn) {
  const y = structuredClone({ dyr: ytDyr() });
  const kuer = melkData().kuer;
  for (const id of [].concat(ider)) {
    const k = kuer.find(x => x.id === id); if (!k) continue;
    let r = y.dyr.find(x => x.ku === id && sammeKu(x, k));
    if (!r) y.dyr.push(r = { id: nyId(), ku: id, navn: '', nr: '', veiinger: [] });
    r.navn = k.navn.trim(); r.nr = kuNr(k);
    fn(r, k);
  }
  data.lager[YT_NØKKEL] = y; lagre(); visYtelse();
}
function endreYtValg(o) { data.lager[YTV_NØKKEL] = { ...ytValg(), ...o }; lagre(); visYtelse(); }

// ---------- Fôrplan per slått ----------
// _ytelseValg.planer: { 1: { navn, rader: [{ d, m, kg }] }, 2: … } – dager i melk, kg melk og kg kraftfôr per dag
const slåttNr = () => ytValg().slått === 2 ? 2 : 1;
const ytPlan = n => ytValg().planer?.[n];
const planRader = n => (ytPlan(n)?.rader || []).filter(x => harMål(x.d) && harMål(x.kg)).sort((a, b) => a.d - b.d);
const lagrePlan = (n, p) => endreYtValg({ planer: { ...ytValg().planer, [n]: p } });
// Lineært mellom trinnene i planen; utenfor planen gjelder første eller siste trinn
function fraPlan(felt, dag) {
  const t = planRader(slåttNr()).filter(x => harMål(x[felt])); if (!t.length || dag === null) return null;
  const i = t.findIndex(x => x.d >= dag);
  if (i === 0) return t[0][felt]; if (i < 0) return t.at(-1)[felt];
  const [a, b] = [t[i - 1], t[i]]; return a[felt] + (b[felt] - a[felt]) * (dag - a.d) / (b.d - a.d);
}
const ytMangler = () => planRader(slåttNr()).length ? '' : `Fôrplan for ${slåttNr()}. slått mangler. Legg den inn under, så vises kraftfôret.`;
// Fra innlest fôrplan (forliste.js): { navn, dager, melk, kg }
function planTilYtelse(n, p) {
  const før = JSON.stringify(data);
  lagrePlan(n, { navn: p.navn, rader: p.dager.map((d, i) => ({ d, m: p.melk?.[i] ?? null, kg: p.kg[i] ?? null })) });
  visAngre(`Fôrplanen er lagt inn for ${n}. slått`, JSON.parse(før), aktiv);
}

// ---------- Laktasjon ----------
const brunstFor = k => brunstDyr().find(b => b.ku === k.id && sammeKu(b, k));
function sisteKalving(k, r) {
  const d = [...(brunstFor(k)?.hendelser || []).filter(x => x.type === 'kalv').map(x => x.dato), r?.kalvet, k.kalvet].filter(x => x && gyldigDato(x) && dagerTil(x) <= 0).sort();
  return d.at(-1) || '';
}
// Mangler ett av målene, regnes det som halve dagen
const veidMelk = v => harMål(v.m) && harMål(v.k) ? v.m + v.k : 2 * (v.m ?? v.k);
function laktasjon(k) {
  const r = ytRad(k), kalvet = sisteKalving(k, r), b = brunstFor(k), s = b && brunstStatus(b);
  const veiinger = (r?.veiinger || []).filter(v => !kalvet || v.dato >= kalvet).sort((a, b) => a.dato.localeCompare(b.dato));
  const venter = s?.kalving && s.kalving > (kalvet || '') ? s.kalving : '';
  const sikker = !!b && (!!b.kalving || b.drektig);
  const egen = r?.avsin && r.avsin > (kalvet || '') ? r.avsin : '';
  const avsint = r?.avsint && r.avsint > (kalvet || '') ? r.avsint : '';
  return { r, kalvet, dag: kalvet ? -dagerTil(kalvet) : null, veiinger, siste: veiinger.at(-1), venter, sikker, egen, avsint, avsin: egen || (venter ? dagPluss(venter, -7 * ytV('sinUker')) : '') };
}

// ---------- Forslag til kraftfôr for én ku (kg per dag) ----------
function kraftForslag(k) {
  const L = laktasjon(k), { r, dag, siste } = L, info = [], gis = r?.gis || null;
  const ut = { ...L, info, gis, kg: null, avvik: null };
  const sperre = ytMangler() || (dag === null ? 'Legg inn siste kalving, så finner appen riktig sted i fôrplanen.' : '');
  if (sperre) { info.push(sperre); if (r?.lås && gis) { ut.kg = gis.kg; ut.perStell = ut.kg / ytV('stell'); } return ut; }
  const iPlan = fraPlan('kg', dag), ventet = fraPlan('m', dag);
  info.push(`Fôrplanen på dag ${dag}: ${fmt(iPlan, 1)} kg kraftfôr${harMål(ventet) ? ` og ${fmtMelk(ventet)} kg melk` : ''}.`);
  let kg = iPlan;
  if (!siste) info.push('Ikke veid ennå, så hun får det planen sier.');
  else {
    // Sammenlignes med planen den dagen hun ble veid, så en eldre veiing også følger kurven
    const veieDag = dagNr(siste.dato) - dagNr(L.kalvet), planDa = fraPlan('m', veieDag);
    if (!(harMål(siste.m) && harMål(siste.k))) info.push('Bare ett mål er veid, så melka er ganget med 2.');
    if (dagerTil(siste.dato) < -GAMMEL_VEIING) info.push(`Siste veiing er ${-dagerTil(siste.dato)} dager gammel. Vei på nytt.`);
    if (planDa === null) info.push('Planen mangler kg melk, så veiingen er ikke brukt.');
    else {
      ut.avvik = avrund(veidMelk(siste) - planDa);
      const e = ut.avvik * ytV('perKg'), hvor = `Veid ${fmtMelk(veidMelk(siste))} kg, ${fmt(Math.abs(ut.avvik), 1)} kg ${ut.avvik < 0 ? 'under' : 'over'} planen`;
      if (Math.abs(ut.avvik) < 0.05) info.push('Hun melker som planen.');
      else if (e < 0 && dag <= TIDLIG_DAGER) info.push(`${hvor}. Tidlig i laktasjonen trappes hun ikke ned for det.`);
      else { kg = Math.max(0, iPlan + e); info.push(`${hvor}: ${e < 0 ? '−' : '+'}${fmt(Math.abs(e), 1)} kg kraftfôr.`); }
    }
  }
  const beregnet = kg, tak = dag <= OPPTRAPP_DAGER ? ytV('start') + ytV('øk') * dag : Infinity;
  if (kg > tak) { kg = tak; info.push(`Opptrapping etter kalving: høyst ${fmt(tak, 1)} kg i dag.`); }
  if (kg > ytV('maks')) { info.push(`Beregnet ${fmt(kg, 1)} kg, men grensen din er ${fmt(ytV('maks'), 1)} kg per dag.`); kg = ytV('maks'); }
  const mål = kg;
  if (gis && tak === Infinity && Math.abs(kg - gis.kg) >= 0.15) {
    const e = ytV('endring');
    if (dagerTil(gis.dato) > -7) { kg = gis.kg; info.push(`Mengden ble endret ${visDato(gis.dato)}. Neste endring mot ${fmt(mål, 1)} kg foreslås ${visDato(dagPluss(gis.dato, 7))}.`); }
    else if (Math.abs(kg - gis.kg) > e) { kg = gis.kg + Math.sign(kg - gis.kg) * e; info.push(`Går gradvis mot ${fmt(mål, 1)} kg, høyst ${fmt(e, 1)} kg endring i uka.`); }
  }
  // Nedtrapping bare når datoen er sikker: egen dato, eller bekreftet drektig
  const ned = ytV('ned'), igjen = L.avsin ? dagerTil(L.avsin) : null;
  if (ned > 0 && igjen !== null && igjen < ned && (L.egen || L.sikker)) { kg = Math.min(kg, mål * Math.max(0, igjen) / ned); info.push('Trappes ned mot avsining.'); }
  if (r?.lås && gis) { kg = gis.kg; ut.info.length = 0; info.push(`Mengden er låst av deg. Etter fôrplanen og veiingen skulle hun hatt ${fmt(beregnet, 1)} kg.`); }
  ut.kg = avrund(kg);
  ut.perStell = ut.kg / ytV('stell');
  if (ut.perStell > ytV('maksStell') + 0.05) { ut.mye = true; info.push(`${fmt(ut.perStell, 1)} kg i ett stell er mye og kan gi sur vom. Del på flere ganger.`); }
  return ut;
}

// ---------- Varsler på «I dag» ----------
function ytelseVarsler() {
  return ytMelkes().map(k => ({ k, L: laktasjon(k) })).filter(({ L }) => L.avsin && !L.avsint && dagerTil(L.avsin) <= 7).map(({ k, L }) => ({
    t: `🌙 ${melkFullt(k)}: avsining ${visDato(L.avsin)} (${omDager(dagerTil(L.avsin))})${L.egen || L.sikker ? '' : ' – sjekk først at hun er drektig'}`,
    rød: dagerTil(L.avsin) < 0, knapp: 'Ytelse', ri: aktiv, fane: 'ytelse' }));
}

// ---------- Siden ----------
let veieUtkast = lesLokalt(UTKAST_NØKKEL) || {};   // det som er skrevet, men ikke lagret: { dato, v: { kuId: { m, k } } }
const kgFelt = v => harMål(v) ? String(v).replace('.', ',') : '';
function visYtelse() {
  if (!$('ytListe')) return;
  const nr = slåttNr(), mangler = ytMangler(), kyr = ytMelkes();
  document.querySelectorAll('[name=ytSlått]').forEach(i => { i.checked = +i.value === nr; });
  $('ytMangler').textContent = kyr.length ? mangler : '';
  const f = kyr.map(k => ({ k, f: kraftForslag(k) }));
  const nye = f.filter(x => x.f.kg !== null && (!x.f.gis || Math.abs(x.f.kg - x.f.gis.kg) >= 0.1));
  $('ytListe').innerHTML = f.map(({ k, f }) => {
    const d = f.gis && f.kg !== null ? f.kg - f.gis.kg : 0, s = ytV('stell');
    const under = [f.dag !== null ? `${f.dag} dager i melk` : 'kalvingsdato mangler', f.siste ? `${fmtMelk(veidMelk(f.siste))} kg melk${f.avvik === null ? '' : Math.abs(f.avvik) < 0.05 ? ', som planen' : `, ${fmt(Math.abs(f.avvik), 1)} ${f.avvik < 0 ? 'under' : 'over'} planen`}` : 'ikke veid'].join(' · ');
    return `<button type="button" class="br-rad" data-yt="${k.id}"><span><b>${esc(melkFullt(k))}</b><small>${under}</small></span>
      <span class="br-dato">${f.kg === null ? '<small>–</small>' : `<b>${fmt(f.kg / s, 1)} kg${f.mye ? ' ⚠️' : ''}</b><small>${f.r?.lås && f.gis ? '🔒 låst' : !f.gis ? 'nytt forslag' : Math.abs(d) < 0.1 ? 'som nå' : `${d > 0 ? '▲' : '▼'} fra ${fmt(f.gis.kg / s, 1)} kg`}</small>`}</span></button>`;
  }).join('') || '<p class="hint">Ingen kyr ennå. Skriv inn navn eller nummer på kyrne under Melking.</p>';
  $('ytSum').textContent = f.some(x => x.f.kg !== null) ? `Til sammen ${fmt(f.reduce((a, x) => a + (x.f.kg || 0), 0), 0)} kg kraftfôr per dag.` : '';
  $('ytBrukAlle').hidden = !nye.length; $('ytBrukAlle').textContent = `Bruk ${nye.length === 1 ? 'forslaget' : `alle ${nye.length} forslagene`}`;
  $('ytBrukAlle').onclick = () => {
    const før = JSON.stringify(data), kg = new Map(nye.map(x => [x.k.id, x.f.kg]));
    endreYt([...kg.keys()], (r, k) => { r.gis = { kg: kg.get(k.id), dato: iDag() }; });
    visAngre('Mengdene er tatt i bruk', JSON.parse(før), aktiv);
  };
  visVeieskjema(kyr); visAvsining(); visYtPlan(); visYtValg();
}
function visVeieskjema(kyr = ytMelkes()) {
  if (!veieUtkast.dato) veieUtkast = { dato: iDag(), v: {} };
  $('veiDato').value = veieUtkast.dato;
  $('veiRader').innerHTML = kyr.map(k => {
    const lagret = ytRad(k)?.veiinger?.find(v => v.dato === veieUtkast.dato), u = veieUtkast.v[k.id] || {}, n = esc(melkFullt(k));
    const felt = (f, t) => `<td><input id="vei_${f}_${k.id}" data-vei="${f}" data-id="${k.id}" inputmode="decimal" autocomplete="off" maxlength="5" aria-label="${n}, ${t} kg" value="${esc(u[f] ?? kgFelt(lagret?.[f]))}"></td>`;
    return `<tr><td>${n}</td>${felt('m', 'morgen')}${felt('k', 'kveld')}</tr>`;
  }).join('');
  $('veiSkjema').hidden = !kyr.length;
}
function visAvsining() {
  const rader = ytKyr().map(k => ({ k, L: laktasjon(k) }));
  const kommer = rader.filter(({ k, L }) => !k.av && !L.avsint && L.avsin).sort((a, b) => a.L.avsin.localeCompare(b.L.avsin));
  const sinkyr = rader.filter(({ k, L }) => k.av && L.avsint);
  $('avsinListe').innerHTML = (kommer.map(({ k, L }) => `<button type="button" class="br-rad${dagerTil(L.avsin) < 0 ? ' over' : ''}" data-yt="${k.id}">
      <span><b>${esc(melkFullt(k))}</b><small>${L.egen ? 'dato satt av deg' : `${ytV('sinUker')} uker før kalving${L.sikker ? '' : ' · drektighet ikke bekreftet'}`}</small></span>
      <span class="br-dato"><b>${visDato(L.avsin)}</b><small>${omDager(dagerTil(L.avsin))}</small></span></button>`).join('')
      || '<p class="hint">Ingen datoer ennå. Trykk på ei ku i lista over for å legge inn dato, eller registrer inseminering eller forventet kalving under Brunst.</p>')
    + (sinkyr.length ? '<h3>Avsint</h3>' + sinkyr.map(({ k, L }) => `<button type="button" class="br-rad" data-yt="${k.id}"><span><b>${esc(melkFullt(k))}</b><small>avsint ${visDato(L.avsint)}</small></span>
      <span class="br-dato">${L.venter ? `<b>${visDato(L.venter)}</b><small>ventet kalving</small>` : ''}</span></button>`).join('') : '');
}
// Fôrplanen for valgt slått, kan rettes for hånd
let planVist = '';   // planen slik den står i feltene, så de ikke tegnes på nytt midt i skrivingen
const planSign = () => JSON.stringify([slåttNr(), ytPlan(slåttNr()) || null]);
function visYtPlan(tving) {
  const n = slåttNr();
  $('ytPlanTittel').textContent = `📋 Fôrplan for ${n}. slått`;
  if (!tving && planSign() === planVist) return;
  planVist = planSign();
  const p = ytPlan(n), rader = p?.rader?.length ? p.rader : [{}, {}, {}, {}];
  $('ytPlanNavn').textContent = p?.navn ? `Fra «${p.navn}». Du kan rette tallene.` : 'Skriv av planen fra rådgiveren: hvor mye kraftfôr hun skal ha til sammen per dag.';
  $('ytPlanRader').innerHTML = rader.map((x, i) => `<tr>${[['d', 'dager i melk'], ['m', 'kg melk'], ['kg', 'kg kraftfôr per dag']].map(([f, t]) =>
    `<td><input data-plan="${f}" inputmode="decimal" autocomplete="off" maxlength="5" aria-label="Trinn ${i + 1}, ${t}" value="${kgFelt(x[f])}"></td>`).join('')}</tr>`).join('');
  // Fôrplaner som alt er lest inn i en resept
  const inn = data.resepter.map(r => r.fkPlan).filter(x => x?.dager?.length && x.total?.length === x.dager.length);
  $('ytPlanHent').innerHTML = inn.map((x, i) => `<button type="button" class="sek" data-hent="${i}">Bruk «${esc(x.navn)}» for ${n}. slått</button>`).join('');
  $('ytPlanHent').onclick = e => { const b = e.target.closest('[data-hent]'); if (b) { const x = inn[+b.dataset.hent]; planTilYtelse(n, { navn: x.navn, dager: x.dager, melk: x.melk, kg: x.total }); } };
}
function visYtValg() {
  for (const f in YT_VALG) if (document.activeElement !== $('ytv_' + f)) $('ytv_' + f).value = kgFelt(ytV(f));
}
$('ytValgFelt').innerHTML = Object.entries(YT_VALG).map(([f, [t]]) => `<div><label for="ytv_${f}">${t}</label><input id="ytv_${f}" data-ytv="${f}" inputmode="decimal" autocomplete="off" maxlength="6"></div>`).join('');
$('ytValgFelt').onchange = e => {
  const f = e.target.dataset.ytv, [navn, , min, maks] = YT_VALG[f], t = e.target.value.trim().replace(',', '.');
  const ok = t === '' || (/^\d+(\.\d+)?$/.test(t) && +t >= min && +t <= maks);
  $('ytValgFeil').textContent = ok ? '' : `${navn}: skriv et tall fra ${kgFelt(min)} til ${kgFelt(maks)}.`;
  if (ok) endreYtValg({ [f]: t === '' ? '' : f === 'stell' ? Math.round(+t) : +t }); 
};
document.querySelectorAll('[name=ytSlått]').forEach(i => i.onchange = () => { $('ytPlanFeil').textContent = ''; endreYtValg({ slått: +i.value }); visYtPlan(true); });
$('ytPlanRader').onchange = () => {
  const maks = { d: 700, m: 90, kg: 25 }; let feil = '';
  const rader = [...$('ytPlanRader').rows].map(tr => Object.fromEntries([...tr.querySelectorAll('input')].map(i => {
    const t = i.value.trim().replace(',', '.'), f = i.dataset.plan, ok = t === '' || (/^\d+(\.\d+)?$/.test(t) && +t <= maks[f]);
    if (!ok) feil ||= `Skriv et tall fra 0 til ${maks[f]} i ${f === 'd' ? 'dager i melk' : f === 'm' ? 'kg melk' : 'kg kraftfôr'}.`;
    return [f, t === '' ? null : +t];
  })));
  const d = rader.map(x => x.d).filter(harMål);
  if (!feil && new Set(d).size < d.length) feil = 'To trinn har samme antall dager i melk.';
  $('ytPlanFeil').textContent = feil;
  if (feil) return;
  const p = { navn: ytPlan(slåttNr())?.navn || '', rader };
  planVist = JSON.stringify([slåttNr(), p]);
  lagrePlan(slåttNr(), p);
};
$('ytPlanRad').onclick = () => {
  $('ytPlanRader').insertAdjacentHTML('beforeend', $('ytPlanRader').lastElementChild.outerHTML);
  $('ytPlanRader').lastElementChild.querySelectorAll('input').forEach((i, n) => { i.setAttribute('value', ''); i.value = ''; if (!n) i.focus(); });
};

// ---------- Melkeveiing ----------
$('veiRader').oninput = e => {
  const { vei, id } = e.target.dataset;
  (veieUtkast.v[id] ||= {})[vei] = e.target.value; skrivLokalt(UTKAST_NØKKEL, veieUtkast);
};
$('veiDato').onchange = e => {
  if (!gyldigDato(e.target.value) || dagerTil(e.target.value) > 0) { $('veiFeil').textContent = 'Velg en dato som ikke er fram i tid.'; e.target.value = veieUtkast.dato; return; }
  $('veiFeil').textContent = ''; veieUtkast.dato = e.target.value; skrivLokalt(UTKAST_NØKKEL, veieUtkast); visVeieskjema();
};
$('veiSkjema').onsubmit = e => {
  e.preventDefault();
  const dato = veieUtkast.dato, nye = new Map();
  for (const k of ytMelkes()) {
    const v = {};
    for (const f of ['m', 'k']) {
      const el = $(`vei_${f}_${k.id}`), t = el.value.trim().replace(',', '.');
      if (t !== '' && !(/^\d+(\.\d+)?$/.test(t) && +t <= 50)) { $('veiFeil').textContent = `${melkFullt(k)}: skriv kg melk som et tall mellom 0 og 50.`; return el.focus(); }
      v[f] = t === '' ? null : avrund(+t);
    }
    const før = ytRad(k)?.veiinger?.find(x => x.dato === dato);
    if (harMål(v.m) || harMål(v.k) || før) nye.set(k.id, v);
  }
  if (!nye.size) { $('veiFeil').textContent = 'Skriv inn melk for minst én ku.'; return; }
  $('veiFeil').textContent = '';
  const før = JSON.stringify(data);
  veieUtkast = { dato: iDag(), v: {} }; skrivLokalt(UTKAST_NØKKEL, veieUtkast);
  endreYt([...nye.keys()], (r, k) => {
    const v = nye.get(k.id), rest = r.veiinger.filter(x => x.dato !== dato);
    r.veiinger = (harMål(v.m) || harMål(v.k) ? [...rest, { dato, ...v }] : rest).sort((a, b) => a.dato.localeCompare(b.dato)).slice(-MAKS_VEIINGER);
  });
  visAngre(`Veiingen ${visDato(dato)} er lagret`, JSON.parse(før), aktiv);
};

// ---------- Én ku ----------
let ytValgt = null;
const ytKu = () => melkData().kuer.find(k => k.id === ytValgt);
// Kurve: veid melk mot ventet melk i fôrplanen, etter dager i melk
function ytKurve(L) {
  if (!L.kalvet || !L.veiinger.length) return '';
  const pkt = L.veiinger.map(v => [dagNr(v.dato) - dagNr(L.kalvet), veidMelk(v), v]);
  const xMaks = Math.max(305, pkt.at(-1)[0]), plan = fraPlan('m', 0) === null ? [] : Array.from({ length: 31 }, (_, i) => [xMaks * i / 30, fraPlan('m', xMaks * i / 30)]);
  const yMaks = Math.ceil((Math.max(...pkt.map(p => p[1]), ...plan.map(p => p[1])) + 2) / 10) * 10;
  const X = d => 28 + d / xMaks * 282, Y = v => 128 - v / yMaks * 116, sti = a => a.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
  return `<div class="yt-tegn"><span><i></i>Veid melk</span>${plan.length ? '<span><i class="plan"></i>Ventet i fôrplanen</span>' : ''}</div>
    <svg class="yt-kurve" viewBox="0 0 320 150" role="img" aria-label="Kg melk per dag etter dager i melk. Tallene står i lista under.">
    ${[0, yMaks / 2, yMaks].map(v => `<path d="M28 ${Y(v)}H310" stroke="#e3e3e3"/><text x="23" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${[0, 100, 200, 300].map(d => `<text x="${X(d)}" y="144" text-anchor="middle">${d}</text>`).join('')}
    ${plan.length ? `<path d="${sti(plan)}" fill="none" stroke="#8a8a8a" stroke-width="2" stroke-dasharray="5 4"/>` : ''}
    <path d="${sti(pkt)}" fill="none" stroke="#2f6b3a" stroke-width="2"/>
    ${pkt.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="4" fill="#2f6b3a" stroke="#fff" stroke-width="2"><title>${p[0]} dager i melk: ${fmtMelk(p[1])} kg</title></circle>`).join('')}</svg>
    <p class="hint" style="margin-top:0">Kg melk per dag, etter dager i melk</p>`;
}
function visYtKu() {
  const k = ytKu(); if (!k) return;
  const f = kraftForslag(k), s = ytV('stell');
  $('ytTittel').textContent = melkFullt(k);
  $('ytInfo').innerHTML = f.avsint ? `Avsint <b>${visDato(f.avsint)}</b>` : `${f.dag !== null ? `<b>${f.dag} dager i melk</b>, kalvet ${visDato(f.kalvet)}` : 'Kalvingsdato mangler'}`;
  const vis = !k.av && !f.avsint;
  $('ytForslag').hidden = !vis;
  $('ytForslag').innerHTML = f.kg === null ? `<p class="hint" style="margin:0">${esc(f.info.join(' '))}</p>`
    : `<small>Kraftfôr per stell${s !== 2 ? `, ${s} stell` : ''}</small><span class="stort">${fmt(f.perStell, 1)} kg</span><small>${fmt(f.kg, 1)} kg per dag</small>${f.info.map(t => `<p>${esc(t)}</p>`).join('')}`;
  $('ytBruk').hidden = !vis || f.kg === null || !!f.r?.lås || (f.gis && Math.abs(f.kg - f.gis.kg) < 0.1);
  $('ytKurveBoks').innerHTML = ytKurve(f);
  $('ytVeiinger').innerHTML = [...f.veiinger].reverse().map(v => `<li><span><b>${fmtMelk(veidMelk(v))} kg</b><small>${visDato(v.dato)} · morgen ${kgFelt(v.m) || '–'}, kveld ${kgFelt(v.k) || '–'}</small></span>
    <button type="button" class="ikon slett" data-veislett="${v.dato}" aria-label="Slett veiingen ${visDato(v.dato)}">✕</button></li>`).join('') || '<li class="hint">Ingen veiinger i denne laktasjonen.</li>';
  const sett = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
  sett('ytGis', kgFelt(f.gis?.kg)); $('ytLås').checked = !!f.r?.lås; $('ytLås').disabled = !f.gis;
  sett('ytKalvet', f.kalvet); $('ytKalvetFelt').hidden = !!f.kalvet && f.kalvet !== f.r?.kalvet;
  sett('ytAvsin', f.egen);
  $('ytAvsinHint').textContent = f.venter ? `Tomt felt gir ${visDato(dagPluss(f.venter, -7 * ytV('sinUker')))}, ${ytV('sinUker')} uker før ventet kalving ${visDato(f.venter)}${f.sikker ? '' : ' (hvis hun er drektig)'}.` : 'Forventet kalving mangler. Legg inn datoen selv, eller registrer inseminering under Brunst.';
  $('ytAvsinFelt').hidden = !!f.avsint;
  $('ytAvsint').textContent = f.avsint ? 'Angre avsining' : '🌙 Avsint i dag';
  $('ytAvsint').hidden = !f.avsint && k.av;
}
const endreValgt = fn => { endreYt(ytValgt, fn); visYtKu(); };
$('ytelse').addEventListener('click', e => {
  const b = e.target.closest('[data-yt]'); if (!b) return;
  ytValgt = +b.dataset.yt; $('ytFeil').textContent = ''; visYtKu(); $('ytDialog').showModal();
});
$('ytBruk').onclick = () => { const kg = kraftForslag(ytKu()).kg; endreValgt(r => { r.gis = { kg, dato: iDag() }; }); };
function lesKuTall(el, maks, navn) {
  const t = el.value.trim().replace(',', '.'), ok = t === '' || (/^\d+(\.\d+)?$/.test(t) && +t <= maks);
  $('ytFeil').textContent = ok ? '' : `${navn}: skriv et tall fra 0 til ${maks}.`;
  return ok ? (t === '' ? null : +t) : undefined;
}
$('ytGis').onchange = e => { const v = lesKuTall(e.target, 25, 'Kraftfôr'); if (v !== undefined) endreValgt(r => { r.gis = v === null ? null : { kg: avrund(v), dato: iDag() }; if (v === null) r.lås = false; }); };
$('ytLås').onchange = e => endreValgt(r => { r.lås = e.target.checked; });
$('ytKalvet').onchange = e => { const v = e.target.value; if (v && (!gyldigDato(v) || dagerTil(v) > 0)) { $('ytFeil').textContent = 'Kalvingsdatoen kan ikke være fram i tid.'; return; } $('ytFeil').textContent = ''; endreValgt(r => { r.kalvet = v; }); };
$('ytAvsin').onchange = e => {
  const v = e.target.value, kalvet = laktasjon(ytKu()).kalvet;
  if (v && (!gyldigDato(v) || (kalvet && v <= kalvet))) { $('ytFeil').textContent = 'Avsining må være etter siste kalving.'; return; }
  $('ytFeil').textContent = ''; endreValgt(r => { r.avsin = v; });
};
$('ytAvsint').onclick = () => {
  const før = JSON.stringify(data), k = ytKu(), melkIgjen = laktasjon(k).avsint, id = ytValgt;
  $('ytDialog').close();
  endreMelk(m => { const x = m.kuer.find(x => x.id === id); x.av = !melkIgjen; });
  endreYt(id, r => { if (melkIgjen) r.avsint = ''; else { r.avsint = iDag(); r.gis = null; r.lås = false; } });
  visAngre(melkIgjen ? `${melkFullt(k)} melkes igjen` : `${melkFullt(k)} er avsint og satt til «Melkes ikke nå»`, JSON.parse(før), aktiv);
};
$('ytDialog').onclick = e => {
  const x = e.target.closest('[data-veislett]');
  if (x) {
    const før = JSON.stringify(data); $('ytDialog').close();
    endreYt(ytValgt, r => { r.veiinger = r.veiinger.filter(v => v.dato !== x.dataset.veislett); });
    visAngre('Veiingen er slettet', JSON.parse(før), aktiv);
  } else if (e.target === $('ytDialog')) $('ytDialog').close();
};
// Får kua nytt navn eller nummer under Melking, følger veiingene med
$('kuDialog').addEventListener('close', () => {
  const y = structuredClone(ytDyr()); y.forEach(settNavnFraKu);
  if (JSON.stringify(y) !== JSON.stringify(ytDyr())) { data.lager[YT_NØKKEL] = { dyr: y }; lagre(); }
});
visYtelse();
if (!$('idag').hidden) visIdag();
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('ytelse').hidden && !$('ytelse').contains(document.activeElement)) visYtelse(); });
