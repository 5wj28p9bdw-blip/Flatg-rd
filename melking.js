// Melkerekkefølge: kart over fjøset (16 plasser, 8 på hver side av fôrbrettet) og én liste per melkeorgan som kuene kan dras i og mellom.
// Bruker globale funksjoner/variabler fra index.html (data, lagre, esc, $).
// Lagres sammen med lageret (synkroniseres) under en egen nøkkel, slik som normene.
const MELK_NØKKEL = '_melking';
const MELK_PLASSER = 16;
const ORGANER = [1, 2, 3];
// Merker en ku kan ha (flere samtidig); lagres som true/false på kua
const MELK_MERKER = [
  { felt: 'medisin', ikon: '💊', navn: 'Medisinsk behandling', valg: 'kuMedisin', kort: 'Behandling', dato: 'tank' },
  { felt: 'celle',   ikon: '🔬', navn: 'Høyt celletall',       valg: 'kuCelle' },
  { felt: 'råmelk',  ikon: '🥛', navn: 'Råmelk',               valg: 'kuRåmelk', kort: 'Råmelk', dato: 'kalvet' },
  { felt: 'kalv',    ikon: '🍼', navn: 'Til kalvedrikke',      valg: 'kuKalv' },
];
const merkerFor = k => MELK_MERKER.filter(x => k[x.felt]);
let melkDrar = false;   // ikke tegn på nytt mens en ku dras

// { kuer: [{ id, plass, navn, nr, merknad, av, organ, medisin, tank, celle, råmelk, kalvet, førsteMelk, råTank, kalv, spener }], rekke: [id, …] } – av = melkes ikke nå
function melkData() {
  const l = data.lager[MELK_NØKKEL] || {};
  const kuer = Array.from({ length: MELK_PLASSER }, (_, i) => {
    const k = (l.kuer || []).find(x => x.plass === i + 1);
    return k ? { ...k } : { id: i + 1, plass: i + 1, navn: '', merknad: '', av: false };
  });
  const ider = kuer.map(k => k.id);
  const rekke = [...new Set([...(l.rekke || []).filter(id => ider.includes(id)), ...ider])];
  // Før nummerfeltet kom, kunne nummeret stå i navnefeltet
  kuer.forEach(k => { if (k.nr === undefined) { const erNr = /^\s*\d+\s*$/.test(k.navn); k.nr = erNr ? k.navn.trim() : ''; if (erNr) k.navn = ''; } });
  // Uten valgt organ fordeles kuene 6 + 5 + 5 etter rekkefølgen
  kuer.forEach(k => { if (!ORGANER.includes(k.organ)) { const i = rekke.indexOf(k.id); k.organ = i < 6 ? 1 : i < 11 ? 2 : 3; } });
  return { kuer, rekke };
}
function endreMelk(fn) {
  const m = melkData();
  fn(m);
  data.lager[MELK_NØKKEL] = m;
  lagre(); visMelking();
}
const kuNr = k => String(k.nr || '').trim();
const melkNavn = k => k.navn.trim() || (kuNr(k) ? 'Nr. ' + kuNr(k) : 'Plass ' + k.plass);
const melkFullt = k => k.navn.trim() && kuNr(k) ? `${k.navn.trim()} ${kuNr(k)}` : melkNavn(k);
// Det som ikke alt står i navnet: nummer og plass
const melkUnder = k => [k.navn.trim() && kuNr(k) && 'Nr. ' + esc(kuNr(k)), melkNavn(k) !== 'Plass ' + k.plass && 'Plass ' + k.plass].filter(Boolean);

// ---------- Spener ----------
// k.spener = { hb: 's', … }: s = separatmelkes, t = melkes ikke. Spener som ikke står der, melkes vanlig.
const SPENER = [['vf', 'venstre foran'], ['hf', 'høyre foran'], ['vb', 'venstre bak'], ['hb', 'høyre bak']];
const spenerMed = (k, v) => SPENER.filter(([s]) => (k.spener?.[s] || '') === v).map(([, navn]) => navn);
function speneTekst(k) {
  const vanlig = spenerMed(k, '').length, sep = spenerMed(k, 's'), tørr = spenerMed(k, 't');
  if (vanlig === 4) return '';
  return [vanlig ? `melkes vanlig på ${vanlig} ${vanlig === 1 ? 'spene' : 'spener'}` : 'ingen spener melkes vanlig',
    sep.length && 'separat: ' + sep.join(', '), tørr.length && 'melkes ikke: ' + tørr.join(', ')].filter(Boolean).join(' · ');
}
// Liten tegning av juret: foran øverst, bak nederst
const speneTegning = k => speneTekst(k) ? `<span class="jur" aria-hidden="true">${SPENER.map(([s]) => {
  const v = k.spener?.[s] || ''; return `<i class="sp${v}">${v === 's' ? 'S' : v === 't' ? '×' : ''}</i>`; }).join('')}</span>` : '';

// ---------- Når melka kan på tanken igjen ----------
// Regnes i melkinger med to om dagen: melkingsnummer = 2 × dagnummer + (0 morgen, 1 kveld). Fra kl. 12 regnes det som kveld.
const RÅMELK_ANTALL = 11;   // så mange melkinger etter kalving er råmelk; den neste kan på tanken
const melkingAv = (dato, kveld = 0) => { const [å, m, d] = dato.split('-').map(Number); return Date.UTC(å, m - 1, d) / 432e5 + kveld; };
const melkingNå = () => melkingAv(iDag(), new Date().getHours() >= 12 ? 1 : 0);
const melkingDag = n => new Date(Math.floor(n / 2) * 864e5).toISOString().slice(0, 10);
// Første melking etter kalving: 0 = samme morgen, 1 = samme kveld, 2 = morgenen etter (standard, gir senest dato)
const førsteMelking = k => melkingAv(k.kalvet, k.førsteMelk ?? 2);
// Merker som holder melka unna tanken; første melking som kan på tanken, eller null når datoen mangler
const SPERRER = MELK_MERKER.filter(x => x.dato);
function fristFor(k, x) {
  if (x.felt !== 'råmelk') return k[x.dato] ? melkingAv(k[x.dato]) : null;
  return k.kalvet ? førsteMelking(k) + RÅMELK_ANTALL : k.råTank ? melkingAv(k.råTank) : null;   // råTank alene = dato lagt inn før kalvingsdatoen kom
}
const fristUte = (k, x) => { const f = fristFor(k, x); return f !== null && f <= melkingNå(); };
const sperrerFor = k => SPERRER.filter(x => k[x.felt] && !fristUte(k, x));   // de som fortsatt gjelder
const tankKlar = k => SPERRER.some(x => k[x.felt]) && !sperrerFor(k).length;
function tankTekst(k, x) {
  let frist = fristFor(k, x);
  if (frist === null) return x.felt === 'råmelk' ? 'kalvingsdato mangler' : 'dato for tanken mangler';
  // Aldri «kan på tanken» så lenge et annet merke fortsatt sperrer
  const gjelder = sperrerFor(k), ute = fristUte(k, x);
  if (ute && gjelder.length) return `fristen er ute, men ikke på tanken ennå (${gjelder.map(a => a.kort.toLowerCase()).join(', ')})`;
  // Når alle fristene er ute, er det den seneste som teller
  if (ute) frist = Math.max(...SPERRER.filter(a => k[a.felt]).map(a => fristFor(k, a)));
  const kveld = frist % 2, dager = Math.floor(frist / 2) - Math.floor(melkingNå() / 2);
  const d = new Date(melkingDag(frist) + 'T12:00');
  const dato = d.toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  if (ute) return dager === 0 ? `kan på tanken fra ${kveld ? 'i kveld' : 'i dag'}` : `kan på tanken siden ${dato}`;
  const når = dager === 0 ? 'i kveld' : dager === 1 ? 'i morgen' : `om ${dager} dager`;
  const melking = kveld ? 'kveldsmelkinga ' : x.felt === 'råmelk' && k.kalvet ? 'morgenmelkinga ' : '';
  const nr = x.felt === 'råmelk' && k.kalvet ? melkingNå() - førsteMelking(k) + 1 : 0;
  return `ikke på tanken før ${melking}${dato} (${når})${nr > 0 ? ` – dagens ${melkingNå() % 2 ? 'kveldsmelking' : 'morgenmelking'} er nr. ${nr} av ${RÅMELK_ANTALL}` : ''}`;
}
// Varsler på «I dag»-siden
function melkVarsler() {
  return melkData().kuer.filter(k => !k.av).flatMap(k => SPERRER.filter(x => k[x.felt]).map(x => ({
    t: `${fristUte(k, x) ? '✓' : x.ikon} ${melkFullt(k)} (plass ${k.plass}), ${x.kort.toLowerCase()}: ${tankTekst(k, x).replace(/\.$/, '')}.${fristUte(k, x) ? ` Ta bort merket for ${x.kort.toLowerCase()}.` : ''}`,
    knapp: 'Melking', ri: aktiv, fane: 'melking', rød: !fristUte(k, x) })));
}
// Kuene ett organ melker, i rekkefølge
const organListe = (m, o) => m.rekke.map(id => m.kuer.find(k => k.id === id)).filter(k => !k.av && k.organ === o);
// Listen på skjermen: en overskrift per organ (o1, o2, o3) med kuene (id) under
const melkRader = m => ORGANER.flatMap(o => ['o' + o, ...organListe(m, o).map(k => k.id)]);
// Lagre listen slik den står: hver ku hører til organet i overskriften over. De som ikke melkes legges sist.
function settMelkRader(rader) {
  endreMelk(m => {
    let organ = 1;
    const ider = [];
    for (const r of rader) {
      if (typeof r === 'string') { organ = +r.slice(1); continue; }
      ider.push(r); m.kuer.find(k => k.id === r).organ = organ;
    }
    m.rekke = [...ider, ...m.rekke.filter(id => !ider.includes(id))];
  });
}

function visMelking() {
  if (melkDrar) return;
  const m = melkData(), rader = melkRader(m);
  const nrFor = k => organListe(m, k.organ).indexOf(k) + 1;
  const bås = k => {
    const nr = nrFor(k), merker = merkerFor(k);
    return `<button class="bås ${k.plass > 8 ? 'v' : 'h'}${k.av ? ' av' : ''}${sperrerFor(k).length ? ' ' + sperrerFor(k)[0].felt : tankKlar(k) ? ' klar' : ''}" data-ku="${k.id}"
      aria-label="Plass ${k.plass}: ${esc(melkFullt(k))}, ${nr ? `organ ${k.organ}, nummer ${nr}` : 'melkes ikke'}${merker.map(x => ', ' + x.navn.toLowerCase() + (x.dato ? ', ' + tankTekst(k, x) : '')).join('')}${speneTekst(k) ? ', ' + speneTekst(k) : ''}">
      <span class="ku"><b>${esc(melkNavn(k))}</b>${melkUnder(k).map(t => `<small>${t}</small>`).join('')}${merker.length ? `<i>${merker.map(x => x.ikon).join('')}</i>` : ''}</span>
      <span class="mnrkol"><span class="mnr o${k.organ}">${nr || '–'}</span>${speneTegning(k)}</span></button>`;
  };
  // Plass 1–8 til høyre og 9–16 til venstre, laveste tall nederst
  const side = (fra, til) => m.kuer.slice(fra - 1, til).reverse().map(bås).join('');
  $('fjøsKart').innerHTML = `<div class="båsrad">${side(9, 16)}</div>
    <div class="fôrbrett"><span>Fôrbrett</span></div>
    <div class="båsrad">${side(1, 8)}</div>`;
  $('melkListe').innerHTML = rader.map((r, i) => {
    if (typeof r === 'string') {
      const o = +r.slice(1), n = organListe(m, o).length;
      return `<li class="organ o${o}" data-rad="${r}"><b>Organ ${o}</b><span>${n ? n + (n === 1 ? ' ku' : ' kuer') : 'Ingen kuer – dra en hit'}</span></li>`;
    }
    const k = m.kuer.find(x => x.id === r);
    return `<li data-rad="${r}">
    <span class="mnr o${k.organ}">${nrFor(k)}</span>
    <button class="melk-navn" data-ku="${k.id}"><b>${esc(melkNavn(k))}</b><small>${[...melkUnder(k), esc(k.merknad)].filter(Boolean).join(' · ')}</small>${
      merkerFor(k).map(x => x.dato
        ? `<em class="merke ${tankKlar(k) ? 'klar' : x.felt}">${tankKlar(k) ? '✓' : x.ikon} ${x.kort}: ${tankTekst(k, x)}</em>`
        : `<em class="merke ${x.felt}">${x.ikon} ${x.navn}</em>`).join('')}${speneTekst(k) ? `<em class="merke spener">${speneTegning(k)}<span>${speneTekst(k).replace(/^./, c => c.toUpperCase())}</span></em>` : ''}</button>
    <button class="ikon" data-flytt="-1" aria-label="Flytt ${esc(melkNavn(k))} opp"${i > 1 ? '' : ' disabled'}>▲</button>
    <button class="ikon" data-flytt="1" aria-label="Flytt ${esc(melkNavn(k))} ned"${i < rader.length - 1 ? '' : ' disabled'}>▼</button>
    <span class="dra" aria-hidden="true">≡</span></li>`;
  }).join('');
  // Samlet oversikt over kuene som må behandles for seg
  $('melkMerker').innerHTML = MELK_MERKER.map(x => {
    const kuer = ORGANER.flatMap(o => organListe(m, o)).filter(k => k[x.felt]);
    return kuer.length ? `<p class="${x.felt}"><b>${x.ikon} ${x.navn}:</b>${x.dato ? '<br>' : ' '}${kuer.map(k => `${esc(melkFullt(k))} (organ ${k.organ})${x.dato ? ' – ' + tankTekst(k, x) : ''}`).join(x.dato ? '<br>' : ', ')}</p>` : '';
  }).join('');
  const medSpener = ORGANER.flatMap(o => organListe(m, o)).filter(speneTekst);
  if (medSpener.length) $('melkMerker').innerHTML += `<p class="spener"><b>Spener:</b><br>${medSpener.map(k => `${esc(melkFullt(k))} (organ ${k.organ}) – ${speneTekst(k)}`).join('<br>')}</p>`;
  const av = m.kuer.filter(k => k.av);
  $('melkAv').innerHTML = av.length ? 'Melkes ikke nå: ' + av.map(k =>
    `<button class="sek liten" data-ku="${k.id}">${esc(melkNavn(k))}</button>`).join(' ') : '';
}

// ---------- Rediger en ku ----------
let melkValgt = null;
function åpneKu(id) {
  const m = melkData(), k = m.kuer.find(x => x.id === id);
  if (!k) return;
  melkValgt = id;
  $('kuTittel').textContent = 'Plass ' + k.plass;
  $('kuNavn').value = k.navn; $('kuNr').value = kuNr(k);
  SPERRER.forEach(x => { $(x.valg + 'Dato').value = k[x.dato] || ''; $(x.valg + 'Felt').hidden = !k[x.felt]; });
  SPENER.forEach(([s]) => { $('kuSpene_' + s).value = k.spener?.[s] || ''; });
  $('kuSpener').open = !!speneTekst(k); visSpeneSvar(k);
  $('kuFørsteMelk').value = k.førsteMelk ?? 2; visRåmelkSvar();
  $('kuMerknad').value = k.merknad; $('kuAv').checked = k.av; $('kuOrgan').value = k.organ;
  MELK_MERKER.forEach(x => { $(x.valg).checked = !!k[x.felt]; });
  $('kuPlass').innerHTML = m.kuer.map(x => `<option value="${x.plass}"${x === k ? ' selected' : ''}>Plass ${x.plass}${
    x === k ? ' (står her)' : x.navn.trim() ? ' – bytt med ' + esc(x.navn) : ''}</option>`).join('');
  $('kuDialog').showModal();
}
const endreKu = fn => { endreMelk(m => { const k = m.kuer.find(x => x.id === melkValgt); if (k) fn(k, m); }); visRåmelkSvar(); };
// Dagen lagres også som dato for telefoner med eldre versjon (de kjenner ikke morgen/kveld, så kveld blir dagen etter)
function settRåTank(k) { k.råTank = k.kalvet ? melkingDag(førsteMelking(k) + RÅMELK_ANTALL + 1) : ''; }
function visRåmelkSvar() {
  const k = melkData().kuer.find(x => x.id === melkValgt);
  $('kuRåmelkSvar').textContent = k?.råmelk ? tankTekst(k, MELK_MERKER.find(x => x.felt === 'råmelk')).replace(/^./, c => c.toUpperCase()) : '';
}
$('kuNavn').oninput = e => endreKu(k => { k.navn = e.target.value; });
$('kuNr').oninput = e => endreKu(k => { k.nr = e.target.value; });
// Halvskrevne datoer (år 0002 o.l.) regnes som tomme, så kua aldri ser klar ut ved en feil
SPERRER.forEach(x => { $(x.valg + 'Dato').oninput = e => endreKu(k => { k[x.dato] = e.target.value >= '2020' && e.target.value.length === 10 ? e.target.value : ''; if (x.felt === 'råmelk') settRåTank(k); }); });
function visSpeneSvar(k) { $('kuSpeneSvar').textContent = speneTekst(k) || 'alle fire melkes vanlig'; }
SPENER.forEach(([s]) => { $('kuSpene_' + s).onchange = e => endreKu(k => {
  const { [s]: gammel, ...resten } = k.spener || {};
  k.spener = e.target.value ? { ...resten, [s]: e.target.value } : resten;
  visSpeneSvar(k);
}); });
$('kuFørsteMelk').onchange = e => endreKu(k => { k.førsteMelk = +e.target.value; settRåTank(k); });
$('kuMerknad').oninput = e => endreKu(k => { k.merknad = e.target.value; });
$('kuAv').onchange = e => endreKu(k => { k.av = e.target.checked; });
MELK_MERKER.forEach(x => { $(x.valg).onchange = e => endreKu(k => { k[x.felt] = e.target.checked; }); });
// Datoen hører til merket: tas merket bort, slettes den, så den ikke henger igjen til neste gang
SPERRER.forEach(x => { $(x.valg).onchange = e => {
  const på = e.target.checked;
  endreKu(k => { k[x.felt] = på; if (!på) { k[x.dato] = ''; if (x.felt === 'råmelk') { k.råTank = ''; k.førsteMelk = 2; $('kuFørsteMelk').value = 2; } } });
  $(x.valg + 'Felt').hidden = !på;
  if (!på) $(x.valg + 'Dato').value = '';
}; });
// Ny ku på et organ kommer sist i køen der
$('kuOrgan').onchange = e => endreKu((k, m) => { k.organ = +e.target.value; m.rekke = [...m.rekke.filter(id => id !== k.id), k.id]; });
$('kuPlass').onchange = e => {
  const til = +e.target.value;
  endreKu((k, m) => {
    const annen = m.kuer.find(x => x.plass === til);
    [annen.plass, k.plass] = [k.plass, til];
  });
  åpneKuPåNytt();
};
function åpneKuPåNytt() { $('kuDialog').close(); åpneKu(melkValgt); }
$('kuDialog').onclick = e => { if (e.target === $('kuDialog')) $('kuDialog').close(); };   // trykk utenfor lukker

$('melking').addEventListener('click', e => {
  const ku = e.target.closest('[data-ku]');
  if (ku) return åpneKu(+ku.dataset.ku);
  const b = e.target.closest('[data-flytt]');
  if (!b) return;
  const id = +b.closest('li').dataset.rad, d = +b.dataset.flytt;
  const rader = melkRader(melkData()), i = rader.indexOf(id);
  if (i < 0 || i + d < 1 || i + d >= rader.length) return;
  [rader[i], rader[i + d]] = [rader[i + d], rader[i]];   // forbi en overskrift = over til neste organ
  settMelkRader(rader);
  const li = $('melkListe').querySelector(`li[data-rad="${id}"]`);
  (li.querySelector(`[data-flytt="${d}"]:not(:disabled)`) || li.querySelector('[data-flytt]:not(:disabled)'))?.focus({ preventScroll: true });
});

// ---------- Dra opp og ned, også mellom organene ----------
$('melkListe').addEventListener('pointerdown', e => {
  const li = e.target.closest('.dra')?.closest('li');
  if (!li || melkDrar || e.button) return;
  e.preventDefault();
  melkDrar = true;
  const rader = [...$('melkListe').children], fra = rader.indexOf(li);
  const mål = rader.map(r => ({ topp: r.offsetTop, h: r.offsetHeight }));
  const startY = e.clientY, startScroll = scrollY, peker = e.pointerId;
  const øvreKant = $('faner').offsetHeight + 50;
  let y = startY, til = fra, ramme;
  li.classList.add('drar');
  const flytt = () => {
    const siste = mål[mål.length - 1];
    const dy = Math.max(mål[1].topp - mål[fra].topp,
      Math.min(siste.topp + siste.h - mål[fra].topp - mål[fra].h, y - startY + scrollY - startScroll));
    const topp = mål[fra].topp + dy, bunn = topp + mål[fra].h;
    til = fra;
    rader.forEach((r, i) => {
      if (i === fra) return;
      const midt = mål[i].topp + mål[i].h / 2;
      let skift = 0;
      if (i > fra && bunn > midt) { skift = -mål[fra].h; til = Math.max(til, i); }
      if (i < fra && topp < midt) { skift = mål[fra].h; til = Math.min(til, i); }
      r.style.transform = skift ? `translateY(${skift}px)` : '';
    });
    li.style.transform = `translateY(${dy}px)`;
  };
  // Rull siden når kua dras mot kanten av skjermen
  const rull = () => {
    const fart = y < øvreKant ? -8 : y > innerHeight - 70 ? 8 : 0;
    if (fart) { scrollBy(0, fart); flytt(); }
    ramme = requestAnimationFrame(rull);
  };
  const beveg = ev => { if (ev.pointerId === peker) { y = ev.clientY; flytt(); } };
  const slutt = ev => {
    if (ev.pointerId !== peker) return;
    cancelAnimationFrame(ramme);
    removeEventListener('pointermove', beveg); removeEventListener('pointerup', slutt); removeEventListener('pointercancel', slutt);
    melkDrar = false;
    if (ev.type === 'pointerup' && til !== fra) {
      const ny = rader.map(r => r.dataset.rad).map(r => r[0] === 'o' ? r : +r);
      ny.splice(til, 0, ny.splice(fra, 1)[0]);
      settMelkRader(ny);
    } else visMelking();
  };
  addEventListener('pointermove', beveg); addEventListener('pointerup', slutt); addEventListener('pointercancel', slutt);
  ramme = requestAnimationFrame(rull);
});

visMelking();
if (!$('idag').hidden) visIdag();
// Appen kan stå åpen over natten: tegn på nytt når den hentes fram, så dagene stemmer
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  visMelking(); if (!$('idag').hidden) visIdag();
});
