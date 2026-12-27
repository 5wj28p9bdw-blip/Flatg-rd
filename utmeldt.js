// Dyr som er slaktet eller solgt: tas ut av fjøset, melkingen og brunstlista, men blir liggende i en egen liste.
// Bruker globale funksjoner/variabler fra index.html, melking.js og brunst.js.
const UT_NØKKEL = '_utmeldt';
const UT_TYPER = { slaktet: ['🥩', 'Slaktet'], solgt: ['🤝', 'Solgt'] };
// { dyr: [{ id, type, dato, merknad, navn, ku, brunst }] } – ku og brunst er dyret slik det var, så det kan settes tilbake
const utmeldte = () => data.lager[UT_NØKKEL]?.dyr || [];
let utValgt = null;   // { kuId, brunstId }

function åpneUtmelding(kuId, brunstId) {
  const k = melkData().kuer.find(x => x.id === kuId);
  const r = brunstId ? brunstDyr().find(x => x.id === brunstId) : k && brunstDyr().find(x => kuFor(x)?.id === k.id);
  if (!k && !r) return;
  utValgt = { kuId: k?.id ?? null, brunstId: r?.id ?? null, navn: k ? melkFullt(k) : dyrNavn(r) };
  $('utNavn').textContent = utValgt.navn;
  document.querySelectorAll('input[name=utType]').forEach(i => { i.checked = false; });
  $('utDato').value = iDag(); $('utMerknad').value = ''; $('utFeil').textContent = '';
  // Tankdatoen gjelder melk; for slakt er tilbakeholdelsestiden en annen
  $('utVarsel').hidden = !k?.medisin;
  $('utDialog').showModal();
}
$('kuUt').onclick = () => { $('kuDialog').close(); åpneUtmelding(melkValgt); };
$('dyrUt').onclick = () => { const r = valgtDyr(); $('dyrDialog').close(); åpneUtmelding(kuFor(r)?.id ?? null, r.id); };
$('utAvbryt').onclick = () => $('utDialog').close();
$('utDialog').onclick = e => { if (e.target === $('utDialog')) $('utDialog').close(); };

$('utSkjema').onsubmit = e => {
  e.preventDefault();
  const type = document.querySelector('input[name=utType]:checked')?.value, dato = $('utDato').value;
  const feil = !type ? 'Velg slaktet eller solgt.' : !gyldigDato(dato) ? 'Velg en dato.' : dagerTil(dato) > 0 ? 'Datoen er fram i tid.' : '';
  $('utFeil').textContent = feil;
  if (feil) return;
  const før = JSON.stringify(data), { kuId, brunstId, navn } = utValgt;
  const post = { id: nyId(), type, dato, merknad: $('utMerknad').value.trim(), navn,
    ku: melkData().kuer.find(k => k.id === kuId) || null, brunst: brunstDyr().find(r => r.id === brunstId) || null };
  $('utDialog').close();
  data.lager[UT_NØKKEL] = { dyr: [...utmeldte(), JSON.parse(JSON.stringify(post))] };
  if (post.brunst) endreBrunst(b => { b.dyr = b.dyr.filter(r => r.id !== brunstId); });
  if (post.ku) endreMelk(m => {
    m.kuer = m.kuer.filter(k => k.id !== kuId);
    if (!BINGER.includes(post.ku.plass)) m.kuer.push(tomPlass(nyttDyrId(), post.ku.plass));   // båsen blir stående tom
  });
  lagre(); visUtmeldt();
  visAngre(`${navn} er registrert som ${type}`, JSON.parse(før), aktiv);
};

// Setter dyret tilbake der det sto, eller i Binge 1 hvis plassen er tatt
function settTilbake(id) {
  const post = utmeldte().find(x => x.id === id);
  if (!post) return;
  const før = JSON.stringify(data);
  let hvor = '';
  data.lager[UT_NØKKEL] = { dyr: utmeldte().filter(x => x.id !== id) };
  if (post.ku) endreMelk(m => {
    const k = { ...post.ku }, der = m.kuer.find(x => x.plass === k.plass);
    if (!BINGER.includes(k.plass)) {
      if (der && !erTom(der)) k.plass = 'b1';
      else m.kuer = m.kuer.filter(x => x !== der);
    }
    m.kuer.push(k);
    hvor = ' på ' + plassNavn(k.plass).toLowerCase();
  });
  if (post.brunst) endreBrunst(b => { b.dyr.push(post.brunst); });
  lagre(); visUtmeldt();
  visAngre(`${post.navn} er satt tilbake${hvor.replace(/^ på (?=binge|kalveboks)/, ' i ')}`, JSON.parse(før), aktiv);
}

function visUtmeldt() {
  const l = [...utmeldte()].sort((a, b) => b.dato.localeCompare(a.dato));
  $('utSeksjon').hidden = !l.length;
  $('utAntall').textContent = l.length;
  $('utListe').innerHTML = l.map(x => `<li><span>${UT_TYPER[x.type][0]} <b>${esc(x.navn)}</b><small>${UT_TYPER[x.type][1]} ${visDato(x.dato)}${x.merknad ? ' · ' + esc(x.merknad) : ''}</small></span>
    <button class="sek liten" data-tilbake="${esc(x.id)}" aria-label="Sett ${esc(x.navn)} tilbake">Sett tilbake</button></li>`).join('');
}
$('utListe').onclick = e => { const b = e.target.closest('[data-tilbake]'); if (b) settTilbake(b.dataset.tilbake); };
visUtmeldt();
