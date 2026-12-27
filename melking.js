// Melkerekkefølge: kart over fjøset (16 plasser, 8 på hver side av fôrbrettet) og én liste per melkeorgan som kuene kan dras i og mellom.
// Bruker globale funksjoner/variabler fra index.html (data, lagre, esc, $).
// Lagres sammen med lageret (synkroniseres) under en egen nøkkel, slik som normene.
const MELK_NØKKEL = '_melking';
const MELK_PLASSER = 16;
const ORGANER = [1, 2, 3];
// Merker en ku kan ha (flere samtidig); lagres som true/false på kua
const MELK_MERKER = [
  { felt: 'medisin', ikon: '💊', navn: 'Medisinsk behandling', valg: 'kuMedisin' },
  { felt: 'celle',   ikon: '🔬', navn: 'Høyt celletall',       valg: 'kuCelle' },
  { felt: 'kalv',    ikon: '🍼', navn: 'Til kalvedrikke',      valg: 'kuKalv' },
];
const merkerFor = k => MELK_MERKER.filter(x => k[x.felt]);
let melkDrar = false;   // ikke tegn på nytt mens en ku dras

// { kuer: [{ id, plass, navn, merknad, av, organ, medisin, celle, kalv }], rekke: [id, …] } – av = melkes ikke nå
function melkData() {
  const l = data.lager[MELK_NØKKEL] || {};
  const kuer = Array.from({ length: MELK_PLASSER }, (_, i) => {
    const k = (l.kuer || []).find(x => x.plass === i + 1);
    return k ? { ...k } : { id: i + 1, plass: i + 1, navn: '', merknad: '', av: false };
  });
  const ider = kuer.map(k => k.id);
  const rekke = [...new Set([...(l.rekke || []).filter(id => ider.includes(id)), ...ider])];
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
const melkNavn = k => k.navn.trim() || 'Plass ' + k.plass;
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
    return `<button class="bås ${k.plass > 8 ? 'v' : 'h'}${k.av ? ' av' : ''}${k.medisin ? ' medisin' : ''}" data-ku="${k.id}"
      aria-label="Plass ${k.plass}: ${esc(melkNavn(k))}, ${nr ? `organ ${k.organ}, nummer ${nr}` : 'melkes ikke'}${merker.map(x => ', ' + x.navn.toLowerCase()).join('')}">
      <span class="ku"><b>${esc(melkNavn(k))}</b>${k.navn.trim() ? `<small>Plass ${k.plass}</small>` : ''}${merker.length ? `<i>${merker.map(x => x.ikon).join(' ')}</i>` : ''}</span>
      <span class="mnr o${k.organ}">${nr || '–'}</span></button>`;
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
    <button class="melk-navn" data-ku="${k.id}"><b>${esc(melkNavn(k))}</b><small>${[k.navn.trim() && 'Plass ' + k.plass, esc(k.merknad)].filter(Boolean).join(' · ')}</small>${
      merkerFor(k).map(x => `<em class="merke ${x.felt}">${x.ikon} ${x.navn}</em>`).join('')}</button>
    <button class="ikon" data-flytt="-1" aria-label="Flytt ${esc(melkNavn(k))} opp"${i > 1 ? '' : ' disabled'}>▲</button>
    <button class="ikon" data-flytt="1" aria-label="Flytt ${esc(melkNavn(k))} ned"${i < rader.length - 1 ? '' : ' disabled'}>▼</button>
    <span class="dra" aria-hidden="true">≡</span></li>`;
  }).join('');
  // Samlet oversikt over kuene som må behandles for seg
  $('melkMerker').innerHTML = MELK_MERKER.map(x => {
    const kuer = ORGANER.flatMap(o => organListe(m, o)).filter(k => k[x.felt]);
    return kuer.length ? `<p class="${x.felt}"><b>${x.ikon} ${x.navn}:</b> ${kuer.map(k => `${esc(melkNavn(k))} (organ ${k.organ})`).join(', ')}</p>` : '';
  }).join('');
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
  $('kuNavn').value = k.navn; $('kuMerknad').value = k.merknad; $('kuAv').checked = k.av; $('kuOrgan').value = k.organ;
  MELK_MERKER.forEach(x => { $(x.valg).checked = !!k[x.felt]; });
  $('kuPlass').innerHTML = m.kuer.map(x => `<option value="${x.plass}"${x === k ? ' selected' : ''}>Plass ${x.plass}${
    x === k ? ' (står her)' : x.navn.trim() ? ' – bytt med ' + esc(x.navn) : ''}</option>`).join('');
  $('kuDialog').showModal();
}
const endreKu = fn => endreMelk(m => { const k = m.kuer.find(x => x.id === melkValgt); if (k) fn(k, m); });
$('kuNavn').oninput = e => endreKu(k => { k.navn = e.target.value; });
$('kuMerknad').oninput = e => endreKu(k => { k.merknad = e.target.value; });
$('kuAv').onchange = e => endreKu(k => { k.av = e.target.checked; });
MELK_MERKER.forEach(x => { $(x.valg).onchange = e => endreKu(k => { k[x.felt] = e.target.checked; }); });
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
