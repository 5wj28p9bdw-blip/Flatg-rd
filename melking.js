// Melkerekkefølge: kart over fjøset (16 plasser, 8 på hver side av fôrbrettet) og en liste som kan dras i.
// Bruker globale funksjoner/variabler fra index.html (data, lagre, esc, $).
// Lagres sammen med lageret (synkroniseres) under en egen nøkkel, slik som normene.
const MELK_NØKKEL = '_melking';
const MELK_PLASSER = 16;
let melkDrar = false;   // ikke tegn på nytt mens en ku dras

// { kuer: [{ id, plass, navn, merknad, av }], rekke: [id, …] } – av = melkes ikke nå
function melkData() {
  const l = data.lager[MELK_NØKKEL] || {};
  const kuer = Array.from({ length: MELK_PLASSER }, (_, i) => {
    const k = (l.kuer || []).find(x => x.plass === i + 1);
    return k ? { ...k } : { id: i + 1, plass: i + 1, navn: '', merknad: '', av: false };
  });
  const ider = kuer.map(k => k.id);
  const rekke = [...new Set([...(l.rekke || []).filter(id => ider.includes(id)), ...ider])];
  return { kuer, rekke };
}
function endreMelk(fn) {
  const m = melkData();
  fn(m);
  data.lager[MELK_NØKKEL] = m;
  lagre(); visMelking();
}
const melkNavn = k => k.navn.trim() || 'Plass ' + k.plass;
// Kuene som melkes, i rekkefølge
const melkListe = m => m.rekke.map(id => m.kuer.find(k => k.id === id)).filter(k => !k.av);
// Lagre ny rekkefølge for dem som melkes; de andre legges sist
function settMelkRekke(ider) {
  endreMelk(m => { m.rekke = [...ider, ...m.rekke.filter(id => !ider.includes(id))]; });
}

function visMelking() {
  if (melkDrar) return;
  const m = melkData(), liste = melkListe(m);
  const bås = k => {
    const nr = liste.indexOf(k) + 1;
    return `<button class="bås ${k.plass <= 8 ? 'v' : 'h'}${k.av ? ' av' : ''}" data-ku="${k.id}"
      aria-label="Plass ${k.plass}: ${esc(melkNavn(k))}, ${nr ? 'melkes som nummer ' + nr : 'melkes ikke'}">
      <span class="ku"><b>${esc(melkNavn(k))}</b>${k.navn.trim() ? `<small>Plass ${k.plass}</small>` : ''}</span>
      <span class="mnr">${nr || '–'}</span></button>`;
  };
  $('fjøsKart').innerHTML = `<div class="båsrad">${m.kuer.slice(0, 8).map(bås).join('')}</div>
    <div class="fôrbrett"><span>Fôrbrett</span></div>
    <div class="båsrad">${m.kuer.slice(8).map(bås).join('')}</div>`;
  $('melkListe').innerHTML = liste.map((k, i) => `<li data-id="${k.id}">
    <span class="mnr">${i + 1}</span>
    <button class="melk-navn" data-ku="${k.id}"><b>${esc(melkNavn(k))}</b><small>${[k.navn.trim() && 'Plass ' + k.plass, esc(k.merknad)].filter(Boolean).join(' · ')}</small></button>
    <button class="ikon" data-flytt="-1" aria-label="Flytt ${esc(melkNavn(k))} opp"${i ? '' : ' disabled'}>▲</button>
    <button class="ikon" data-flytt="1" aria-label="Flytt ${esc(melkNavn(k))} ned"${i < liste.length - 1 ? '' : ' disabled'}>▼</button>
    <span class="dra" aria-hidden="true">≡</span></li>`).join('');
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
  $('kuNavn').value = k.navn; $('kuMerknad').value = k.merknad; $('kuAv').checked = k.av;
  $('kuPlass').innerHTML = m.kuer.map(x => `<option value="${x.plass}"${x === k ? ' selected' : ''}>Plass ${x.plass}${
    x === k ? ' (står her)' : x.navn.trim() ? ' – bytt med ' + esc(x.navn) : ''}</option>`).join('');
  $('kuDialog').showModal();
}
const endreKu = fn => endreMelk(m => { const k = m.kuer.find(x => x.id === melkValgt); if (k) fn(k, m); });
$('kuNavn').oninput = e => endreKu(k => { k.navn = e.target.value; });
$('kuMerknad').oninput = e => endreKu(k => { k.merknad = e.target.value; });
$('kuAv').onchange = e => endreKu(k => { k.av = e.target.checked; });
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
  const id = +b.closest('li').dataset.id, d = +b.dataset.flytt;
  const ider = melkListe(melkData()).map(k => k.id), i = ider.indexOf(id);
  if (i < 0 || !(i + d in ider)) return;
  [ider[i], ider[i + d]] = [ider[i + d], ider[i]];
  settMelkRekke(ider);
  const li = $('melkListe').querySelector(`li[data-id="${id}"]`);
  (li.querySelector(`[data-flytt="${d}"]:not(:disabled)`) || li.querySelector('[data-flytt]:not(:disabled)'))?.focus({ preventScroll: true });
});

// ---------- Dra opp og ned ----------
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
    const dy = Math.max(mål[0].topp - mål[fra].topp,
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
      const ider = rader.map(r => +r.dataset.id);
      ider.splice(til, 0, ider.splice(fra, 1)[0]);
      settMelkRekke(ider);
    } else visMelking();
  };
  addEventListener('pointermove', beveg); addEventListener('pointerup', slutt); addEventListener('pointercancel', slutt);
  ramme = requestAnimationFrame(rull);
});

visMelking();
