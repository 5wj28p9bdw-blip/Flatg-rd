// Sprøyting: sprøytejournal, utregning av blandingen, behandlingsfrist og frister for bevis og funksjonstest.
// Bruker globale funksjoner/variabler fra index.html, brunst.js og skifter.js, og lastNedBackup fra backup.js (når man laster ned).
// En sprøyting er en oppgave i skifter.js med feltet spr: { navn, kl, areal, vekst, midler: [{ navn, regnr, dose, enhet, frist }], væske, stadium, mot, hvem, vind, temp, vann, ipv }
// navn = navnet på skiftet, så journalen er hel selv om skiftet slettes. dose = mengde per daa. frist = behandlingsfrist i dager.
// Journalen må etter Mattilsynets veileder ha middel, tidspunkt, dose, areal og vekst, og oppbevares i minst tre år.
const SPR_ENHETER = ['ml', 'l', 'g', 'kg', 'stk'], SPR_ÅR = 3, SPR_TEKST = { mot: 'sprMot', stadium: 'sprStadium', hvem: 'sprHvem', vann: 'sprVann', ipv: 'sprIpv' }, SPR_TALL = { væske: 'sprVæske', vind: 'sprVind', temp: 'sprTemp' };
let sprMål = null;   // { id } når en oppgave åpnes, ellers { skifter: [id], hva } for nye
const sprInnst = () => skData().innst;
const sprTall = n => n.toLocaleString('nb-NO', { maximumFractionDigits: 2 });
const sprFelt = v => v === undefined || v === null || v === '' ? '' : String(v).replace('.', ',');
const sprMengde = (n, e) => e === 'ml' && n >= 1000 ? `${sprTall(n / 1000)} l` : e === 'g' && n >= 1000 ? `${sprTall(n / 1000)} kg` : `${sprTall(n)} ${e}`;
const erSprøyting = o => !!o.spr || /^sprøyt/i.test(o.hva);
const sprJournal = () => skGjort().filter(o => o.spr).sort((a, b) => (b.gjort + b.spr.kl).localeCompare(a.gjort + a.spr.kl));
// Første dag det kan høstes eller beites, ut fra den lengste behandlingsfristen
const sprHøst = o => { const n = Math.max(0, ...o.spr.midler.map(m => m.frist || 0)); return n ? dagPluss(o.gjort, n) : ''; };
const sprSperre = skifte => sprJournal().filter(o => o.skifte === skifte).map(sprHøst).filter(d => d && dagerTil(d) > 0).sort().at(-1) || '';
window.sprSperreTekst = id => { const d = sprSperre(id); return d ? `<small class="varsel">Sprøytet: ikke høst eller beit før ${visDato(d)}</small>` : ''; };
const sprMåBeholdes = o => !!(o.spr && o.gjort) && dagPluss(o.gjort, SPR_ÅR * 366) > iDag();

function sprøyteVarsler() {
  const til = { knapp: 'Skifter', ri: aktiv, fane: 'skifter' }, i = sprInnst();
  return [
    ...[...skData().skifter].map(s => ({ s, d: sprSperre(s.id) })).filter(x => x.d).map(({ s, d }) => ({ t: `🧪 ${s.navn} er sprøytet: ikke høst eller beit før ${visDato(d)}`, ...til })),
    ...[['bevis', 'Autorisasjonsbeviset for plantevernmidler'], ['test', 'Funksjonstesten av sprøyta']].filter(([f]) => i[f] && dagerTil(i[f]) <= 60)
      .map(([f, t]) => ({ t: `🧪 ${t} ${dagerTil(i[f]) < 0 ? 'gikk' : 'går'} ut ${visDato(i[f])}`, rød: dagerTil(i[f]) < 0, ...til })),
  ];
}

// ---------- Registrering ----------
const sprMiddelRad = (m = {}) => `<div class="spr-middel">
  <label>Plantevernmiddel<input data-m="navn" list="sprMiddelListe" maxlength="60" autocomplete="off" value="${esc(m.navn)}"></label>
  <div class="spr-to"><label>Dose per daa<input data-m="dose" inputmode="decimal" maxlength="7" autocomplete="off" value="${sprFelt(m.dose)}"></label>
    <label>Enhet<select data-m="enhet">${SPR_ENHETER.map(e => `<option${e === (m.enhet || 'ml') ? ' selected' : ''}>${e}</option>`).join('')}</select></label>
    <label>Behandlingsfrist, dager<input data-m="frist" inputmode="numeric" maxlength="3" autocomplete="off" value="${sprFelt(m.frist)}"></label>
    <label>Reg.nr. (valgfritt)<input data-m="regnr" maxlength="20" autocomplete="off" value="${esc(m.regnr)}"></label></div>
  <button type="button" class="sek liten" data-sprfjern>Fjern middelet</button></div>`;
const sprFlateRad = f => `<div class="spr-to" data-flate="${esc(f.skifte)}"><b>${esc(f.navn)}</b>
  <label>Sprøytet areal, daa<input data-f="areal" inputmode="decimal" maxlength="7" autocomplete="off" value="${sprFelt(f.areal)}"></label>
  <label>Vekst<input data-f="vekst" maxlength="60" autocomplete="off" value="${esc(f.vekst)}"></label></div>`;
const sprFraSkifte = id => { const s = skSkifte(id); return { skifte: id, navn: s?.navn || '', areal: s?.daa || '', vekst: s ? skVekstTekst(s) : '' }; };

function åpneSprøyting(mål) {
  const o = mål.id ? skData().oppgaver.find(x => x.id === mål.id) : null;
  if (mål.id && !o) return;
  const s = o?.spr || {};
  sprMål = mål;
  $('sprTittel').textContent = o?.gjort ? 'Sprøyting' : o ? o.hva : 'Registrer sprøyting';
  $('sprFlater').innerHTML = (o ? [o.spr ? { ...s, skifte: o.skifte } : sprFraSkifte(o.skifte)] : mål.skifter.map(sprFraSkifte)).map(sprFlateRad).join('');
  $('sprMidler').innerHTML = (s.midler?.length ? s.midler : [{}]).map(sprMiddelRad).join('');
  $('sprMiddelListe').innerHTML = [...new Set(sprTidligere().map(m => m.navn))].map(n => `<option value="${esc(n)}">`).join('');
  const nå = new Date();
  $('sprDato').value = o?.gjort || iDag();
  $('sprKl').value = s.kl || (o?.gjort ? '' : `${String(nå.getHours()).padStart(2, '0')}:${String(nå.getMinutes()).padStart(2, '0')}`);
  for (const [f, id] of Object.entries(SPR_TEKST)) $(id).value = s[f] ?? (f === 'hvem' ? sprInnst().hvem || '' : '');
  for (const [f, id] of Object.entries(SPR_TALL)) $(id).value = sprFelt(s[f]);
  $('sprFrist').value = o?.frist || mål.frist || ''; $('sprMerknad').value = o?.merknad || mål.merknad || '';
  $('sprFristFelt').hidden = $('sprPlan').hidden = !!o?.gjort;
  $('sprLagre').textContent = o?.gjort ? 'Lagre' : '✓ Ferdig sprøytet';
  $('sprSlett').hidden = !o; $('sprSlett').dataset.bekreft = ''; $('sprSlett').textContent = 'Slett sprøytingen';
  $('sprMer').open = false; $('sprFeil').textContent = '';
  visSprBlanding();
  $('sprDialog').showModal();
}
// Midler som er brukt før, nyeste først, så dose og frist kan fylles ut av seg selv
const sprTidligere = () => [...sprJournal(), ...skVenter().filter(o => o.spr)].flatMap(o => o.spr.midler);
const sprErTall = v => /^\d+([.,]\d+)?$/.test(v);
function lesSprøyting() {
  const midler = [...$('sprMidler').children].map(r => {
    const v = f => r.querySelector(`[data-m=${f}]`).value.trim();
    return { navn: v('navn'), regnr: v('regnr'), dose: v('dose'), enhet: v('enhet'), frist: v('frist') };
  }).filter(m => m.navn || m.dose || m.regnr || m.frist);
  const flater = [...$('sprFlater').children].map(r => ({ skifte: r.dataset.flate, navn: r.querySelector('b').textContent, areal: r.querySelector('[data-f=areal]').value.trim(), vekst: r.querySelector('[data-f=vekst]').value.trim() }));
  return { midler, flater };
}
function sprFeil(ferdig) {
  const { midler, flater } = lesSprøyting(), dato = $('sprDato').value, flere = flater.length > 1;
  const på = f => flere ? ` på ${f.navn}` : '';
  for (const f of flater) {
    if (f.areal && !sprErTall(f.areal)) return `Arealet${på(f)} må være et tall.`;
    if (ferdig && !(tall(f.areal) > 0)) return `Skriv hvor mange dekar som er sprøytet${på(f)}.`;
    if (ferdig && !f.vekst) return `Skriv hvilken vekst som er sprøytet${på(f)}.`;
  }
  if (ferdig && !midler.length) return 'Skriv hvilket plantevernmiddel som er brukt.';
  for (const m of midler) {
    if (!m.navn) return 'Et av midlene mangler navn.';
    if (m.dose && !sprErTall(m.dose)) return `Dosen av ${m.navn} må være et tall.`;
    if (ferdig && !(tall(m.dose) > 0)) return `Skriv dosen av ${m.navn}.`;
    if (m.frist && !/^\d+$/.test(m.frist)) return `Behandlingsfristen for ${m.navn} må være et helt antall dager.`;
  }
  for (const id of ['sprVæske', 'sprVind']) if ($(id).value.trim() && !sprErTall($(id).value.trim())) return 'Væskemengde og vind må være tall.';
  if ($('sprTemp').value.trim() && !/^[-−]?\d+([.,]\d+)?$/.test($('sprTemp').value.trim())) return 'Temperaturen må være et tall.';
  if ($('sprFrist').value && !gyldigDato($('sprFrist').value)) return 'Fristen er ikke en gyldig dato.';
  if (!ferdig) return '';
  if (!gyldigDato(dato)) return 'Velg datoen det ble sprøytet.';
  if (dagerTil(dato) > 0) return 'Datoen er fram i tid. Trykk «Lagre som plan» hvis det ikke er sprøytet ennå.';
  return $('sprKl').value ? '' : 'Skriv klokkeslettet det ble sprøytet.';
}
function lagreSprøyting(ferdig) {
  const feil = sprFeil(ferdig);
  $('sprFeil').textContent = feil;
  if (feil) return;
  const { midler, flater } = lesSprøyting(), mål = sprMål;
  const felles = { kl: $('sprKl').value, midler: midler.map(m => ({ ...m, dose: tall(m.dose), frist: tall(m.frist) })) };
  for (const [f, id] of Object.entries(SPR_TEKST)) felles[f] = $(id).value.trim();
  for (const [f, id] of Object.entries(SPR_TALL)) { const v = $(id).value.trim().replace('−', '-'); felles[f] = v === '' ? '' : tall(v); }
  const post = f => ({ frist: $('sprFrist').value, merknad: $('sprMerknad').value.trim(), gjort: ferdig ? $('sprDato').value : '', spr: { ...structuredClone(felles), navn: f.navn, areal: tall(f.areal), vekst: f.vekst } });
  $('sprDialog').close();
  if (!mål.id) { skValgte.clear(); for (const id of ['skHva', 'skFrist', 'skMerknad']) $(id).value = ''; }
  endreSk(d => {
    if (felles.hvem && !d.innst.hvem) d.innst.hvem = felles.hvem;
    if (mål.id) { const o = d.oppgaver.find(x => x.id === mål.id); if (o) Object.assign(o, post(flater[0])); }
    else for (const f of flater) d.oppgaver.push({ id: nyId(), skifte: f.skifte, hva: mål.hva, ...post(f) });
  }, ferdig ? 'Sprøytingen er ført i journalen' : 'Planen er lagret');
}
$('sprSkjema').onsubmit = e => { e.preventDefault(); lagreSprøyting(true); };
$('sprPlan').onclick = () => lagreSprøyting(false);
$('sprAvbryt').onclick = () => $('sprDialog').close();
$('sprSlett').onclick = () => {
  const o = skData().oppgaver.find(x => x.id === sprMål.id), b = $('sprSlett');
  if (o && sprMåBeholdes(o) && !b.dataset.bekreft) { b.dataset.bekreft = '1'; b.textContent = 'Journalen skal oppbevares i minst 3 år. Trykk igjen for å slette likevel'; return; }
  $('sprDialog').close();
  endreSk(d => { d.oppgaver = d.oppgaver.filter(x => x.id !== sprMål.id); }, 'Sprøytingen er slettet');
};
$('sprNyttMiddel').onclick = () => { $('sprMidler').insertAdjacentHTML('beforeend', sprMiddelRad()); $('sprMidler').lastElementChild.querySelector('input').focus(); };
$('sprMidler').onclick = e => {
  if (!e.target.closest('[data-sprfjern]')) return;
  e.target.closest('.spr-middel').remove();
  if (!$('sprMidler').children.length) $('sprMidler').innerHTML = sprMiddelRad();
  visSprBlanding();
};
$('sprMidler').addEventListener('change', e => {
  if (e.target.dataset.m !== 'navn') return;
  const r = e.target.closest('.spr-middel'), f = n => r.querySelector(`[data-m=${n}]`), kjent = sprTidligere().find(m => m.navn.toLowerCase() === e.target.value.trim().toLowerCase());
  if (kjent && !f('dose').value && !f('frist').value && !f('regnr').value) {
    f('dose').value = kjent.dose ? sprFelt(kjent.dose) : ''; f('enhet').value = kjent.enhet; f('frist').value = kjent.frist || ''; f('regnr').value = kjent.regnr;
  }
  visSprBlanding();
});
$('sprSkjema').addEventListener('input', visSprBlanding);

// Hvor mye som trengs til hele arealet, og i en full tank
function visSprBlanding() {
  const { midler, flater } = lesSprøyting(), daa = flater.reduce((a, f) => a + tall(f.areal), 0), væske = tall($('sprVæske').value), tank = sprInnst().tank || 0;
  const med = midler.filter(m => m.navn && tall(m.dose) > 0);
  const linjer = (v, n) => [v ? `<b>${sprTall(v)} l</b> ferdig blanding` : '', ...med.map(m => `<b>${sprMengde(tall(m.dose) * n, m.enhet)}</b> ${esc(m.navn)}`)].filter(Boolean).join('<br>');
  let h = '';
  if (daa > 0 && (med.length || væske)) {
    h = `<p><small>Til ${sprTall(daa)} daa trengs</small>${linjer(væske * daa, daa)}</p>`;
    if (væske && tank && væske * daa > tank) {
      const fulle = Math.floor(væske * daa / tank + 1e-9), rest = væske * daa - fulle * tank;
      h += `<p><small>I hver full tank (${fulle} stk.)</small>${linjer(tank, tank / væske)}</p>`;
      if (rest > 0.5) h += `<p><small>I den siste tanken</small>${linjer(rest, rest / væske)}</p>`;
    }
  }
  $('sprBlanding').innerHTML = h; $('sprBlanding').hidden = !h;
}

// ---------- Journalen ----------
function visSprøyting() {
  const l = sprJournal(), år = [...new Set(l.map(o => o.gjort.slice(0, 4)))], i = sprInnst(), valgt = $('sprÅr').value;
  $('sprSeksjon').hidden = !skData().skifter.length && !l.length;
  $('sprÅrFelt').hidden = !l.length;
  $('sprÅr').innerHTML = '<option value="">Alle år</option>' + år.map(å => `<option${å === valgt ? ' selected' : ''}>${å}</option>`).join('');
  $('sprListe').innerHTML = sprUtvalg().map(o => `<li><span><b>${esc(skOppgSkifte(o))}</b> – ${esc(o.spr.midler.map(m => m.navn).join(' + '))}<small>${visDato(o.gjort)} kl. ${esc(o.spr.kl)} · ${sprTall(o.spr.areal)} daa · ${esc(o.spr.vekst)}</small>${
    sprHøst(o) ? `<small>Høsting og beiting tidligst ${visDato(sprHøst(o))}</small>` : ''}</span><button class="ikon" data-skoppg="${esc(o.id)}" aria-label="Endre sprøytingen på ${esc(skOppgSkifte(o))}">✏️</button></li>`).join('') || '<li>Ingen sprøytinger er ført ennå.</li>';
  for (const [f, id] of [['hvem', 'sprIHvem'], ['tank', 'sprITank'], ['bevis', 'sprIBevis'], ['test', 'sprITest']]) if (document.activeElement !== $(id)) $(id).value = sprFelt(i[f]);
}
const sprUtvalg = () => sprJournal().filter(o => !$('sprÅr').value || o.gjort.startsWith($('sprÅr').value));
$('sprÅr').onchange = visSprøyting;
$('sprInnst').addEventListener('change', e => {
  const f = { sprIHvem: 'hvem', sprITank: 'tank', sprIBevis: 'bevis', sprITest: 'test' }[e.target.id], v = e.target.value.trim();
  if (f) endreSk(d => { d.innst[f] = f === 'tank' ? tall(v) || '' : v; });
});
const SPR_KOLONNER = [['Dato', o => o.gjort.split('-').reverse().join('.')], ['Klokkeslett', o => o.spr.kl], ['Skifte', o => skOppgSkifte(o)], ['Vekst', o => o.spr.vekst], ['Stadium', o => o.spr.stadium], ['Areal (daa)', o => sprFelt(o.spr.areal)],
  ['Middel', (o, m) => m.navn], ['Reg.nr.', (o, m) => m.regnr], ['Dose per daa', (o, m) => `${sprFelt(m.dose)} ${m.enhet}`], ['Behandlingsfrist (dager)', (o, m) => sprFelt(m.frist || '')],
  ['Væske (l/daa)', o => sprFelt(o.spr.væske)], ['Mot', o => o.spr.mot], ['Vind (m/s)', o => sprFelt(o.spr.vind)], ['Temp. (°C)', o => sprFelt(o.spr.temp)], ['Hensyn til vann', o => o.spr.vann], ['Integrert plantevern', o => o.spr.ipv], ['Utført av', o => o.spr.hvem], ['Merknad', o => o.merknad]];
const sprRader = () => sprUtvalg().reverse().flatMap(o => o.spr.midler.map(m => SPR_KOLONNER.map(([, f]) => String(f(o, m) ?? ''))));
$('sprExcel').onclick = () => {
  // Tekst som begynner som en formel, skal ikke kjøres i regnearket
  const celle = t => `"${(/^[=+@\t]|^-(?![\d.,]+$)/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`;
  const tekst = '\ufeff' + [SPR_KOLONNER.map(k => k[0]), ...sprRader()].map(r => r.map(celle).join(';')).join('\r\n');
  lastNedBackup(new File([tekst], `sproytejournal-${$('sprÅr').value || 'alle'}.csv`, { type: 'text/csv' }));
};
$('sprSkriv').onclick = () => {
  $('sprUtskrift').innerHTML = `<h1>Sprøytejournal ${esc($('sprÅr').value)}</h1><table><thead><tr>${SPR_KOLONNER.map(k => `<th>${k[0]}</th>`).join('')}</tr></thead><tbody>${sprRader().map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  document.body.classList.add('skriv-journal');
  window.print();
};
window.addEventListener('afterprint', () => document.body.classList.remove('skriv-journal'));
visSkifter();
if (!$('idag').hidden) visIdag();
