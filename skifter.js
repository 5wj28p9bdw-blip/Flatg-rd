// Skifter: jordene på gården, oppgavene som skal gjøres på dem, og hva som er gjort når.
// Bruker globale funksjoner/variabler fra index.html og brunst.js.
// { skifter: [{ id, navn, daa, vekst, engår }], oppgaver: [{ id, skifte, hva, frist, merknad, gjort }] } – gjort = datoen den ble gjort, '' mens den venter
const SK_NØKKEL = '_skifter', MAKS_SK_GJORT = 1000;
const SK_FORSLAG = ['Gjødsle', 'Kjøre møkk', 'Kalke', 'Pløye', 'Harve', 'Så', 'Tromle', 'Slå', 'Presse', 'Sprøyte', 'Pusse beite', 'Gjerde'];
const skData = () => ({ skifter: data.lager[SK_NØKKEL]?.skifter || [], oppgaver: data.lager[SK_NØKKEL]?.oppgaver || [], innst: data.lager[SK_NØKKEL]?.innst || {} });   // innst: se sproyting.js
const skSkifte = id => skData().skifter.find(s => s.id === id);
const skNavn = id => skSkifte(id)?.navn || 'Ukjent skifte';
const skOppgSkifte = o => skSkifte(o.skifte)?.navn || o.spr?.navn || 'Ukjent skifte';
const skSortert = () => [...skData().skifter].sort((a, b) => a.navn.localeCompare(b.navn, 'nb', { numeric: true }));
// Nærmeste frist først, de uten frist til slutt
const skVenter = () => skData().oppgaver.filter(o => !o.gjort).sort((a, b) => (a.frist || '9').localeCompare(b.frist || '9') || skNavn(a.skifte).localeCompare(skNavn(b.skifte), 'nb', { numeric: true }));
const skGjort = () => skData().oppgaver.filter(o => o.gjort).sort((a, b) => b.gjort.localeCompare(a.gjort));
const skDaa = s => s.daa > 0 ? `${fmt(s.daa, Number.isInteger(s.daa) ? 0 : 1)} daa` : '';
// «2. års eng» sier alt at det er eng, så da vises ikke «Eng» i tillegg
const skVekstTekst = s => [s.engår && /^eng$/i.test(s.vekst || '') ? '' : s.vekst, s.engår ? `${s.engår}. års eng` : ''].filter(Boolean).join(' · ');
let skValgte = new Set(), skFilter = '', skId = null, skOppgId = null;

// Med angretekst kan endringen angres
function endreSk(fn, angre) {
  const før = JSON.stringify(data), d = structuredClone(skData());
  fn(d);
  const forGamle = new Set(d.oppgaver.filter(o => o.gjort && !o.spr).sort((a, b) => b.gjort.localeCompare(a.gjort)).slice(MAKS_SK_GJORT).map(o => o.id));
  if (forGamle.size) d.oppgaver = d.oppgaver.filter(o => !forGamle.has(o.id));
  data.lager[SK_NØKKEL] = d;
  lagre(); visSkifter();
  if (angre) visAngre(angre, JSON.parse(før), aktiv);
}
const skFrist = d => { const n = dagerTil(d); return n < 0 ? `Fristen var ${visDato(d)}` : n === 0 ? 'Frist i dag' : n === 1 ? 'Frist i morgen' : `Frist ${visDato(d)}`; };

function skifteVarsler() {
  return skVenter().filter(o => o.frist && dagerTil(o.frist) <= 1).map(o => ({
    t: `🌾 ${skNavn(o.skifte)}: ${o.hva} (${skFrist(o.frist).toLowerCase()})`, rød: dagerTil(o.frist) < 0, knapp: 'Skifter', ri: aktiv, fane: 'skifter' }));
}

// ---------- Siden ----------
function visSkifter() {
  const l = skSortert(), venter = skVenter(), gjort = skGjort();
  if (skFilter && !skSkifte(skFilter)) skFilter = '';
  skValgte = new Set([...skValgte].filter(skSkifte));
  $('skNySeksjon').hidden = $('skVenterSeksjon').hidden = !l.length;
  $('skTom').hidden = !!l.length;
  $('skGjortSeksjon').hidden = !gjort.length;
  $('skValg').innerHTML = l.map(s => `<label><input type="checkbox" value="${esc(s.id)}"${skValgte.has(s.id) ? ' checked' : ''}><span>${esc(s.navn)}</span></label>`).join('');
  $('skFilter').innerHTML = '<option value="">Alle skifter</option>' + l.map(s => `<option value="${esc(s.id)}"${s.id === skFilter ? ' selected' : ''}>${esc(s.navn)}</option>`).join('');
  $('skFilterFelt').hidden = l.length < 2;
  const med = o => !skFilter || o.skifte === skFilter, v = venter.filter(med), g = gjort.filter(med);
  $('skVenterTittel').textContent = `📋 Å gjøre (${v.length})`;
  $('skVenter').innerHTML = v.map(o => `<li><label class="valg"><input type="checkbox" data-skgjort="${esc(o.id)}"><span><b>${esc(o.hva)}</b> – ${esc(skNavn(o.skifte))}${
    o.frist ? `<small class="${dagerTil(o.frist) < 0 ? 'varsel' : ''}">${skFrist(o.frist)}</small>` : ''}${o.merknad ? `<small>${esc(o.merknad)}</small>` : ''}</span></label>
    <button class="ikon" data-skoppg="${esc(o.id)}" aria-label="Endre ${esc(o.hva)} på ${esc(skNavn(o.skifte))}">✏️</button></li>`).join('') || '<li>Ingen oppgaver venter.</li>';
  window.visSprøyting?.();
  $('skGjortAntall').textContent = g.length;
  $('skGjort').innerHTML = g.map(o => skGjortRad(o, true)).join('') || '<li>Ingenting er gjort på dette skiftet ennå.</li>';
  $('skListe').innerHTML = l.map(s => {
    const n = venter.filter(o => o.skifte === s.id).length, siste = gjort.find(o => o.skifte === s.id);
    return `<button type="button" class="br-rad" data-skifte="${esc(s.id)}"><span><b>${esc(s.navn)}</b><small>${esc([skDaa(s), skVekstTekst(s)].filter(Boolean).join(' · '))}</small>${
      siste ? `<small>Sist: ${esc(siste.hva)} ${visDato(siste.gjort)}</small>` : ''}${window.sprSperreTekst?.(s.id) || ''}</span><span class="br-dato">${n ? `<b>${n} å gjøre</b>` : ''}</span></button>`;
  }).join('');
  const sum = l.reduce((a, s) => a + (s.daa || 0), 0);
  $('skSum').textContent = sum ? `Til sammen ${fmt(sum, Number.isInteger(sum) ? 0 : 1)} daa på ${l.length} ${l.length === 1 ? 'skifte' : 'skifter'}.` : '';
}
const skGjortRad = (o, medSkifte) => `<li><span><b>${esc(o.hva)}</b>${medSkifte ? ` – ${esc(skOppgSkifte(o))}` : ''}${o.spr ? `<small>${esc(o.spr.midler.map(m => m.navn).join(' + '))}</small>` : ''}<small>${visDato(o.gjort)}${o.merknad ? ' · ' + esc(o.merknad) : ''}</small></span>
  ${medSkifte ? `<button class="ikon" data-skoppg="${esc(o.id)}" aria-label="Endre ${esc(o.hva)} på ${esc(skOppgSkifte(o))}">✏️</button>` : ''}</li>`;

$('skForslag').innerHTML = SK_FORSLAG.map(f => `<button type="button" class="sek">${f}</button>`).join('');
$('skForslag').onclick = e => { const b = e.target.closest('button'); if (b) $('skHva').value = b.textContent; };
$('skValg').onchange = e => { if (e.target.checked) skValgte.add(e.target.value); else skValgte.delete(e.target.value); };
$('skFilter').onchange = e => { skFilter = e.target.value; visSkifter(); };

// Én oppgave per valgt skifte, så de kan hukes av hver for seg
$('skSkjema').onsubmit = e => {
  e.preventDefault();
  const hva = $('skHva').value.trim(), frist = $('skFrist').value, merknad = $('skMerknad').value.trim(), valgte = [...skValgte].filter(skSkifte);
  const feil = !valgte.length ? 'Velg minst ett skifte.' : !hva ? 'Skriv hva som skal gjøres.' : frist && !gyldigDato(frist) ? 'Fristen er ikke en gyldig dato.' : '';
  $('skFeil').textContent = feil;
  if (feil) return;
  const gjort = e.submitter?.id === 'skAltGjort' ? iDag() : '';
  if (gjort && erSprøyting({ hva })) return åpneSprøyting({ skifter: valgte, hva, frist, merknad });   // journalen må fylles ut
  skValgte.clear();
  for (const id of ['skHva', 'skFrist', 'skMerknad']) $(id).value = '';
  endreSk(d => { for (const skifte of valgte) d.oppgaver.push({ id: nyId(), skifte, hva, frist, merknad, gjort }); },
    `${hva} er ${gjort ? 'registrert som gjort' : 'lagt til'} på ${valgte.length === 1 ? skNavn(valgte[0]) : valgte.length + ' skifter'}`);
};
$('skVenter').addEventListener('change', e => {
  const o = skData().oppgaver.find(x => x.id === e.target.dataset.skgjort);
  if (o && erSprøyting(o)) { e.target.checked = false; return åpneSprøyting({ id: o.id }); }   // journalen må fylles ut
  if (o) endreSk(d => { d.oppgaver.find(x => x.id === o.id).gjort = iDag(); }, `${o.hva} på ${skNavn(o.skifte)} er gjort`);
});
$('skifter').addEventListener('click', e => {
  const b = e.target.closest('[data-skoppg], [data-skifte]');
  if (!b) return;
  if (b.dataset.skoppg) åpneSkOppgave(b.dataset.skoppg); else åpneSkifte(b.dataset.skifte);
});

// ---------- Endre en oppgave ----------
function åpneSkOppgave(id) {
  const o = skData().oppgaver.find(x => x.id === id);
  if (!o) return;
  if (erSprøyting(o)) return åpneSprøyting({ id });
  skOppgId = id;
  $('skOppgTittel').textContent = skNavn(o.skifte);
  $('skOppgHva').value = o.hva; $('skOppgFrist').value = o.frist || ''; $('skOppgGjort').value = o.gjort || ''; $('skOppgMerknad').value = o.merknad || '';
  $('skOppgFeil').textContent = '';
  $('skOppgDialog').showModal();
}
$('skOppgSkjema').onsubmit = e => {
  e.preventDefault();
  const ny = { hva: $('skOppgHva').value.trim(), frist: $('skOppgFrist').value, gjort: $('skOppgGjort').value, merknad: $('skOppgMerknad').value.trim() };
  const feil = !ny.hva ? 'Skriv hva som skal gjøres.' : [ny.frist, ny.gjort].some(d => d && !gyldigDato(d)) ? 'Datoen er ikke gyldig.'
    : ny.gjort && dagerTil(ny.gjort) > 0 ? 'Datoen den ble gjort, er fram i tid.' : '';
  $('skOppgFeil').textContent = feil;
  if (feil) return;
  $('skOppgDialog').close();
  endreSk(d => { Object.assign(d.oppgaver.find(o => o.id === skOppgId) || {}, ny); });
};
$('skOppgSlett').onclick = () => {
  $('skOppgDialog').close();
  endreSk(d => { d.oppgaver = d.oppgaver.filter(o => o.id !== skOppgId); }, 'Oppgaven er slettet');
};

// ---------- Nytt skifte, eller endre et som finnes ----------
function skSlettTekst(bekreft) {
  const n = skData().oppgaver.filter(o => o.skifte === skId && !(o.spr && o.gjort)).length, b = $('skSlett');
  b.dataset.bekreft = bekreft ? '1' : '';
  b.textContent = bekreft ? `Trykk igjen for å slette${n ? ` skiftet og ${n} ${n === 1 ? 'oppgave' : 'oppgaver'}` : ''}` : 'Slett skiftet';
}
function åpneSkifte(id) {
  const s = id ? skSkifte(id) : null, gjort = s ? skGjort().filter(o => o.skifte === id) : [];
  if (id && !s) return;
  skId = s?.id ?? null;
  $('skTittel').textContent = s ? s.navn : 'Nytt skifte';
  $('skNavn').value = s?.navn ?? ''; $('skDaa').value = s?.daa ? String(s.daa).replace('.', ',') : ''; $('skVekst').value = s?.vekst ?? ''; $('skEngår').value = s?.engår || '';
  $('skDialogFeil').textContent = '';
  $('skHistorikk').hidden = !gjort.length;
  $('skHistorikkListe').innerHTML = gjort.map(o => skGjortRad(o, false)).join('');
  $('skSlett').hidden = !s; skSlettTekst(false);
  $('skDialog').showModal();
}
$('skNytt').onclick = () => åpneSkifte(null);
$('skDialogSkjema').onsubmit = e => {
  e.preventDefault();
  const navn = $('skNavn').value.trim(), daaTekst = $('skDaa').value.trim(), daa = tall(daaTekst);
  const feil = !navn ? 'Gi skiftet et navn.' : skData().skifter.some(s => s.id !== skId && s.navn.toLowerCase() === navn.toLowerCase()) ? 'Det finnes alt et skifte med dette navnet.'
    : daaTekst && !/^\d+([.,]\d+)?$/.test(daaTekst) ? 'Arealet må være et tall, f.eks. 12,5.' : '';
  $('skDialogFeil').textContent = feil;
  if (feil) return;
  const ny = { navn, daa, vekst: $('skVekst').value.trim(), engår: +$('skEngår').value || 0 };
  $('skDialog').close();
  endreSk(d => { const s = d.skifter.find(x => x.id === skId); if (s) Object.assign(s, ny); else d.skifter.push({ id: nyId(), ...ny }); });
};
$('skSlett').onclick = () => {
  if (!$('skSlett').dataset.bekreft) return skSlettTekst(true);
  const navn = skNavn(skId);
  $('skDialog').close();
  endreSk(d => { d.skifter = d.skifter.filter(s => s.id !== skId); d.oppgaver = d.oppgaver.filter(o => o.skifte !== skId || (o.spr && o.gjort));   // sprøytejournalen skal oppbevares
  }, `${navn} er slettet`);
};
for (const [dialog, avbryt] of [['skDialog', 'skAvbryt'], ['skOppgDialog', 'skOppgAvbryt']]) $(avbryt).onclick = () => $(dialog).close();
visSkifter();
if (!$('idag').hidden) visIdag();   // fristene skal med i varslene når appen åpnes
