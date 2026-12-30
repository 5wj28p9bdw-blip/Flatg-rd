// Melkerekkefølge: kart over fjøset (16 melkeplasser, 8 på hver side av fôrbrettet, og 4 båser og en todelt binge ovenfor gangen, to binger på hver side i enden og tre kalvebokser nederst til venstre) og én liste per melkeorgan som kuene kan dras i og mellom.
// Bruker globale funksjoner/variabler fra index.html (data, lagre, esc, $).
// Lagres sammen med lageret (synkroniseres) under en egen nøkkel, slik som normene.
const MELK_NØKKEL = '_melking';
const MELK_PLASSER = 16, ALLE_PLASSER = 20;
const KALVEBOKSER = ['k1', 'k2', 'k3'];
const BINGER = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', ...KALVEBOKSER];   // 1–2 ovenfor gangen, i enden: 3–4 til venstre og 5–6 til høyre
const ENDEBINGER = BINGER.slice(2, 6);
// Dyr på plass 17–20 og i bingen ligger under egen nøkkel, så telefoner med eldre versjon (kjenner bare 16 plasser) ikke sletter dem
const FJØS_NØKKEL = '_fjøs';
const ENDE_NØKKEL = '_fjøsEnde';   // endebingene har egen nøkkel av samme grunn: versjon 58–61 kjenner bare binge 1 og 2
const KALV_NØKKEL = '_kalvebokser';   // versjon 63 kjenner ikke kalveboksene
// Binge 1 og 2 kan slås sammen til én. Dyrene beholder b1/b2, så de står riktig igjen når bingen deles. Fôret til den store bingen lagres som 'b12'.
const SLÅTT_NØKKEL = '_bingeSammen';
const erSlått = () => !!data.lager[SLÅTT_NØKKEL]?.på;
const plassNavn = p => p === 'b12' || (erSlått() && (p === 'b1' || p === 'b2')) ? 'Binge 1+2' : KALVEBOKSER.includes(p) ? 'Kalveboks ' + p[1] : BINGER.includes(p) ? 'Binge ' + p[1] : 'Plass ' + p;
const tomPlass = (id, plass) => ({ id, plass, navn: '', nr: '', merknad: '', av: true });
const nyttDyrId = () => Date.now();
const ORGANER = [1, 2, 3];
// Merker en ku kan ha (flere samtidig); lagres som true/false på kua
const MELK_MERKER = [
  { felt: 'medisin', ikon: '💊', navn: 'Medisinsk behandling', valg: 'kuMedisin', kort: 'Behandling', dato: 'tank' },
  { felt: 'celle',   ikon: '🔬', navn: 'Høyt celletall',       valg: 'kuCelle' },
  { felt: 'råmelk',  ikon: '🥛', navn: 'Råmelk',               valg: 'kuRåmelk', kort: 'Råmelk', dato: 'kalvet' },
  { felt: 'spark',   ikon: '🦵', navn: 'Bruk sparkevern',      valg: 'kuSpark' },
  { felt: 'kalv',    ikon: '🍼', navn: 'Til kalvedrikke',      valg: 'kuKalv' },
];
const merkerFor = k => MELK_MERKER.filter(x => k[x.felt]);
let melkRediger = false;   // listen er låst til noen trykker «Rediger»
let kartRediger = false;   // kartet er låst: et trykk huker av kua som melket. «Rediger» åpner kua i stedet
let melkDrar = false;   // ikke tegn på nytt mens en ku dras

// { kuer: [{ id, plass, navn, nr, merknad, av, organ, medisin, tank, celle, råmelk, kalvet, førsteMelk, råTank, spark, kalv, spener, melket }], rekke: [id, …] } – av = melkes ikke nå
// plass = 1–16 (melkeplasser), 17–20 (båsene ovenfor gangen) 'b1'–'b6' (binger) eller 'k1'–'k3' (kalvebokser); flere dyr i hver binge og boks
function melkData() {
  const l = data.lager[MELK_NØKKEL] || {}, alle = [...(l.kuer || []), ...(data.lager[FJØS_NØKKEL]?.kuer || []), ...(data.lager[ENDE_NØKKEL]?.kuer || []), ...(data.lager[KALV_NØKKEL]?.kuer || [])];
  const iBinge = alle.filter(k => BINGER.includes(k.plass)).map(k => ({ ...k }));
  const brukt = new Set(alle.map(k => k.id));
  const båser = Array.from({ length: ALLE_PLASSER }, (_, i) => {
    const k = alle.find(x => x.plass === i + 1);
    // De ekstra båsene er tomme og utenfor melkingen til noen settes inn
    return k ? { ...k } : { ...tomPlass(brukt.has(i + 1) ? 1000 + i + 1 : i + 1, i + 1), av: i >= MELK_PLASSER };
  });
  const kuer = [...båser, ...iBinge.filter(k => !båser.some(b => b.id === k.id))];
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
  const iMelking = k => k.plass <= MELK_PLASSER;   // 'b1' <= 16 er usant
  data.lager[MELK_NØKKEL] = { kuer: m.kuer.filter(iMelking), rekke: m.rekke };
  const iEnden = k => ENDEBINGER.includes(k.plass), iBoks = k => KALVEBOKSER.includes(k.plass);
  data.lager[FJØS_NØKKEL] = { kuer: m.kuer.filter(k => !iMelking(k) && !iEnden(k) && !iBoks(k)) };
  data.lager[ENDE_NØKKEL] = { kuer: m.kuer.filter(iEnden) };
  data.lager[KALV_NØKKEL] = { kuer: m.kuer.filter(iBoks) };
  lagre(); visMelking();
}
const kuNr = k => String(k.nr || '').trim();
const melkNavn = k => k.navn.trim() || (kuNr(k) ? 'Nr. ' + kuNr(k) : plassNavn(k.plass));
const harNavn = k => !!(k.navn.trim() || kuNr(k));
const melkFullt = k => k.navn.trim() && kuNr(k) ? `${k.navn.trim()} ${kuNr(k)}` : melkNavn(k);
// Det som ikke alt står i navnet: nummer og plass
const melkUnder = k => [k.navn.trim() && kuNr(k) && 'Nr. ' + esc(kuNr(k)), harNavn(k) && plassNavn(k.plass)].filter(Boolean);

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
// Tom plass: ingenting er skrevet inn eller merket
const erTom = k => !harNavn(k) && !k.merknad.trim() && !merkerFor(k).length && !speneTekst(k);
// Liten tegning av juret: foran øverst, bak nederst
const speneTegning = k => speneTekst(k) ? `<span class="jur" aria-hidden="true">${SPENER.map(([s]) => {
  const v = k.spener?.[s] || ''; return `<i class="sp${v}">${v === 's' ? 'S' : v === 't' ? '×' : ''}</i>`; }).join('')}</span>` : '';

// ---------- Når melka kan på tanken igjen ----------
// Regnes i melkinger med to om dagen: melkingsnummer = 2 × dagnummer + (0 morgen, 1 kveld). Fra kl. 12 regnes det som kveld.
const RÅMELK_ANTALL = 9;   // så mange melkinger etter kalving er råmelk; den neste kan på tanken
const melkingAv = (dato, kveld = 0) => { const [å, m, d] = dato.split('-').map(Number); return Date.UTC(å, m - 1, d) / 432e5 + kveld; };
const melkingNå = () => melkingAv(iDag(), new Date().getHours() >= 12 ? 1 : 0);
const melkingDag = n => new Date(Math.floor(n / 2) * 864e5).toISOString().slice(0, 10);
// Første melking etter kalving: 0 = samme morgen, 1 = samme kveld, 2 = morgenen etter (standard, gir senest dato)
const førsteMelking = k => melkingAv(k.kalvet, k.førsteMelk ?? 2);
// Huket av i kartet: k.melket = nummeret på melkinga, så hakene er borte av seg selv ved neste melking
const erMelket = k => !k.av && k.melket === melkingNå();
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
    t: `${fristUte(k, x) ? '✓' : x.ikon} ${melkFullt(k)}, ${x.kort.toLowerCase()}: ${tankTekst(k, x).replace(/\.$/, '')}.${fristUte(k, x) ? ` Ta bort merket for ${x.kort.toLowerCase()}.` : ''}`,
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
  const m = melkData(), rader = melkRader(m), tagg = melkRediger ? 'button' : 'div';
  $('melkRediger').textContent = melkRediger ? '✓ Ferdig' : '✏️ Rediger';
  $('melkRediger').classList.toggle('sek', !melkRediger);
  $('melkHint').textContent = melkRediger ? 'Dra i ≡ for å flytte en ku opp, ned eller til et annet organ. Endringer lagres med en gang.' : 'Listen er låst. Trykk «Rediger» for å endre den.';
  const melkes = m.kuer.filter(k => !k.av), antMelket = melkes.filter(erMelket).length, alle = melkes.length > 0 && antMelket === melkes.length;
  $('kartRediger').textContent = kartRediger ? '✓ Ferdig' : '✏️ Rediger';
  $('kartRediger').classList.toggle('sek', !kartRediger);
  $('kartHint').textContent = kartRediger ? 'Trykk på en ku eller plass for å endre den.' : 'Trykk på en ku når hun er melket. Trykk igjen for å ta bort haken.';
  $('fjøsKart').classList.toggle('rediger', kartRediger);
  $('melketTekst').textContent = `${melkingNå() % 2 ? 'Kveldsmelking' : 'Morgenmelking'}: ${alle ? '✓ alle ' + antMelket : antMelket + ' av ' + melkes.length} melket`;
  $('melketStrek').style.width = (melkes.length ? 100 * antMelket / melkes.length : 0) + '%';
  $('melketNullstill').disabled = !antMelket;   // alltid synlig, så kartet ikke flytter seg ved første hake
  const nrMerke = (k, nr) => erMelket(k) ? `<span class="mnr o${k.organ} melket">✓</span>` : nr ? `<span class="mnr o${k.organ}">${nr}</span>` : '';
  const trykt = k => kartRediger ? '' : k.av ? '' : ` aria-pressed="${erMelket(k)}"`;
  const nrFor = k => organListe(m, k.organ).indexOf(k) + 1;
  const bås = k => {
    const nr = nrFor(k), merker = merkerFor(k);
    return `<button class="bås ${k.plass > 8 && k.plass <= MELK_PLASSER ? 'v' : 'h'}${k.av ? ' av' : ''}${sperrerFor(k).length ? ' ' + sperrerFor(k)[0].felt : tankKlar(k) ? ' klar' : ''}${erMelket(k) ? ' melket' : ''}" data-ku="${k.id}"${trykt(k)}
      aria-label="Plass ${k.plass}: ${esc(melkFullt(k))}, ${nr ? `organ ${k.organ}, nummer ${nr}` : 'melkes ikke'}${merker.map(x => ', ' + x.navn.toLowerCase() + (x.dato ? ', ' + tankTekst(k, x) : '')).join('')}${speneTekst(k) ? ', ' + speneTekst(k) : ''}">
      <span class="ku"><b>${esc(melkNavn(k))}</b>${melkUnder(k).map(t => `<small>${t}</small>`).join('')}${merker.length ? `<i${merker.length > 4 ? ' class="tett"' : ''}>${merker.map(x => x.ikon).join('')}</i>` : ''}</span>
      <span class="mnrkol">${nrMerke(k, nr || '–')}${speneTegning(k)}</span></button>`;
  };
  // Plass 1–8 til høyre og 9–16 til venstre, laveste tall nederst
  const side = (fra, til) => m.kuer.filter(k => k.plass >= fra && k.plass <= til).reverse().map(bås).join('');
  const tilstand = k => sperrerFor(k).length ? ' ' + sperrerFor(k)[0].felt : tankKlar(k) ? ' klar' : '';
  // Kraftfôr og melk per stell: vises når det er lagt inn, og er en knapp når kartet redigeres
  const fôr = sted => {
    const kg = kraftfôrKg(sted), melk = melkTil(sted), linjer = [];
    if (kg) linjer.push(['korn', `🌾 ${kgTekst(kg)} kg/stell`]);
    if (melk) linjer.push([melk.type, `🥛 ${kgTekst(melk.l)} l ${melk.type}`]);
    if (!kartRediger) return linjer.map(([k, t]) => `<span class="kfôr ${k}">${t}</span>`).join('');
    const mulig = [fårKraftfôr(sted) && 'Kraftfôr', fårMelk(sted) && 'Melk'].filter(Boolean).join(' / ');
    return `<button class="kfôr${linjer.length === 1 ? ' ' + linjer[0][0] : ''}" data-kfor="${sted}" aria-label="${mulig} til ${fôrSted(sted)}: ${linjer.length ? linjer.map(x => x[1]).join(', ') + ', endre' : 'legg inn'}">${linjer.length ? linjer.map(x => x[1]).join('<br>') : '＋ ' + mulig}</button>`;
  };
  const kvigefôr = fôr('kviger');
  const binge = (b, i = [b]) => `<div class="binge"><span class="binge-topp"><b>${KALVEBOKSER.includes(b) ? 'Boks ' + b[1] : plassNavn(b)}</b></span>${fôr(i.length > 1 ? 'b12' : b)}${i.flatMap(p => m.kuer.filter(k => k.plass === p)).map(k => `<button class="bingedyr${tilstand(k)}${erMelket(k) ? ' melket' : ''}" data-ku="${k.id}"${trykt(k)}>
      ${nrMerke(k, nrFor(k))}<span>${esc(harNavn(k) ? melkFullt(k) : 'Uten navn')}${merkerFor(k).length ? ' ' + merkerFor(k).map(x => x.ikon).join('') : ''}</span></button>`).join('')}
    ${kartRediger ? `<button class="nydyr" data-nybinge="${b}" aria-label="Legg til dyr i ${plassNavn(b)}">＋ ${KALVEBOKSER.includes(b) ? 'Kalv' : 'Dyr'}</button>${b === 'b1' ? `<button class="nydyr" id="bingeSlå">${i.length > 1 ? '↕ Del i binge 1 og 2' : '⇅ Slå sammen med binge 2'}</button>` : ''}` : ''}</div>`;
  $('fjøsKart').innerHTML = `<div class="binger${erSlått() ? ' sammen' : ''}">${erSlått() ? binge('b1', ['b1', 'b2']) : binge('b2') + binge('b1')}</div>
    <div class="fôrbrett"><span>Fôrbrett</span></div>
    <div class="båsrad ekstra${kvigefôr ? ' medfôr' : ''}">${kvigefôr ? `<div class="kvigefôr"><b>Kvigene samlet</b>${kvigefôr}</div>` : ''}${side(17, 20)}</div>
    <div class="gang">Gang</div><div class="gang">Gang</div>
    <div class="båsrad">${side(9, 16)}</div>
    <div class="båsrad">${side(1, 8)}</div>
    <div class="binger ende">${binge('b4')}${binge('b3')}</div>
    <div class="binger ende høyre">${binge('b6')}${binge('b5')}</div>
    <div class="kalver" role="group" aria-label="Kalvebokser"><div class="gang">Gang</div><div class="kalvebokser">${KALVEBOKSER.map(b => binge(b)).join('')}</div></div>`;
  const navnPå = x => x === 'kviger' ? 'Kvigene, plass 17–20 samlet' : plassNavn(x);
  const fôrListe = (tittel, rader, enhet) => rader.length ? `<div><b>${tittel}</b>${rader.map(([n, v]) => `<span>${n}<b>${kgTekst(v)} ${enhet}</b></span>`).join('')}${
    rader.length > 1 ? `<span class="sum">Til sammen<b>${kgTekst(rader.reduce((a, x) => a + x[1], 0))} ${enhet}</b></span>` : ''}</div>` : '';
  const melkRad = type => fôrSteder().filter(x => melkTil(x)?.type === type).map(x => [navnPå(x), melkTil(x).l]);
  $('kforListe').innerHTML = fôrListe('🌾 Kraftfôr per stell', fôrSteder().filter(kraftfôrKg).map(x => [navnPå(x), kraftfôrKg(x)]), 'kg')
    + fôrListe('🥛 Melk per stell', melkRad('melk'), 'l') + fôrListe('🥛 Råmelk per stell', melkRad('råmelk'), 'l');
  $('melkListe').innerHTML = rader.map((r, i) => {
    if (typeof r === 'string') {
      const o = +r.slice(1), n = organListe(m, o).length;
      return `<li class="organ o${o}" data-rad="${r}"><b>Organ ${o}</b><span>${n ? n + (n === 1 ? ' ku' : ' kuer') : melkRediger ? 'Ingen kuer – dra en hit' : 'Ingen kuer'}</span></li>`;
    }
    const k = m.kuer.find(x => x.id === r);
    return `<li data-rad="${r}">
    ${nrMerke(k, nrFor(k))}
    <${tagg} class="melk-navn"${melkRediger ? ` data-ku="${k.id}"` : ''}><b>${esc(melkNavn(k))}</b><small>${[...melkUnder(k), esc(k.merknad)].filter(Boolean).join(' · ')}</small>${
      merkerFor(k).map(x => x.dato
        ? `<em class="merke ${tankKlar(k) ? 'klar' : x.felt}">${tankKlar(k) ? '✓' : x.ikon} ${x.kort}: ${tankTekst(k, x)}</em>`
        : `<em class="merke ${x.felt}">${x.ikon} ${x.navn}</em>`).join('')}${speneTekst(k) ? `<em class="merke spener">${speneTegning(k)}<span>${speneTekst(k).replace(/^./, c => c.toUpperCase())}</span></em>` : ''}</${tagg}>${melkRediger ? `
    <button class="ikon" data-flytt="-1" aria-label="Flytt ${esc(melkNavn(k))} opp"${i > 1 ? '' : ' disabled'}>▲</button>
    <button class="ikon" data-flytt="1" aria-label="Flytt ${esc(melkNavn(k))} ned"${i < rader.length - 1 ? '' : ' disabled'}>▼</button>
    <span class="dra" aria-hidden="true">≡</span>` : ''}</li>`;
  }).join('');
  // Samlet oversikt over kuene som må behandles for seg
  $('melkMerker').innerHTML = MELK_MERKER.map(x => {
    const kuer = ORGANER.flatMap(o => organListe(m, o)).filter(k => k[x.felt]);
    return kuer.length ? `<p class="${x.felt}"><b>${x.ikon} ${x.navn}:</b>${x.dato ? '<br>' : ' '}${kuer.map(k => `${esc(melkFullt(k))} (organ ${k.organ})${x.dato ? ' – ' + tankTekst(k, x) : ''}`).join(x.dato ? '<br>' : ', ')}</p>` : '';
  }).join('');
  const medSpener = ORGANER.flatMap(o => organListe(m, o)).filter(speneTekst);
  if (medSpener.length) $('melkMerker').innerHTML += `<p class="spener"><b>Spener:</b><br>${medSpener.map(k => `${esc(melkFullt(k))} (organ ${k.organ}) – ${speneTekst(k)}`).join('<br>')}</p>`;
  const av = m.kuer.filter(k => k.av && !KALVEBOKSER.includes(k.plass) && (k.plass <= MELK_PLASSER || !erTom(k)));
  $('melkAv').innerHTML = av.length ? 'Melkes ikke nå: ' + (melkRediger ? av.map(k =>
    `<button class="sek liten" data-ku="${k.id}">${esc(melkNavn(k))}</button>`).join(' ') : av.map(k => esc(melkNavn(k))).join(', ')) : '';
}

// ---------- Rediger en ku ----------
let melkValgt = null;
function åpneKu(id) {
  const m = melkData(), k = m.kuer.find(x => x.id === id);
  if (!k) return;
  melkValgt = id;
  $('kuTittel').textContent = plassNavn(k.plass);
  $('kuFjern').hidden = !BINGER.includes(k.plass);
  $('kuUt').hidden = erTom(k) && k.av;
  $('kuNavn').value = k.navn; $('kuNr').value = kuNr(k);
  SPERRER.forEach(x => { $(x.valg + 'Dato').value = k[x.dato] || ''; $(x.valg + 'Felt').hidden = !k[x.felt]; });
  SPENER.forEach(([s]) => { $('kuSpene_' + s).value = k.spener?.[s] || ''; });
  $('kuSpener').open = !!speneTekst(k); visSpeneSvar(k);
  $('kuFørsteMelk').value = k.førsteMelk ?? 2; visRåmelkSvar();
  $('kuMerknad').value = k.merknad; $('kuAv').checked = k.av; $('kuOrgan').value = k.organ;
  MELK_MERKER.forEach(x => { $(x.valg).checked = !!k[x.felt]; });
  const her = erSlått() && k.plass === 'b2' ? 'b1' : k.plass;
  $('kuPlass').innerHTML = m.kuer.filter(x => x.plass <= ALLE_PLASSER).map(x => `<option value="${x.plass}">${plassNavn(x.plass)}${
    x === k ? ' (står her)' : harNavn(x) ? ' – bytt med ' + esc(melkFullt(x)) : ''}</option>`).join('') +
    BINGER.filter(b => b !== 'b2' || !erSlått()).map(b => `<option value="${b}">${plassNavn(b)}${b === her ? ' (står her)' : ''}</option>`).join('');
  $('kuPlass').value = her;
  if (!$('kuDialog').open) $('kuDialog').showModal();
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
  const v = e.target.value, til = BINGER.includes(v) ? v : +v;
  endreKu((k, m) => {
    const fra = k.plass;
    if (BINGER.includes(til)) {
      k.plass = til;
      if (!BINGER.includes(fra)) m.kuer.push(tomPlass(nyttDyrId(), fra));   // båsen blir stående tom
      return;
    }
    const annen = m.kuer.find(x => x.plass === til);
    if (annen) {
      annen.plass = fra;
      if (BINGER.includes(fra) && erTom(annen)) m.kuer = m.kuer.filter(x => x !== annen);
    }
    k.plass = til;
  });
  åpneKu(melkValgt);
};
$('kuDialog').onclick = e => { if (e.target === $('kuDialog')) $('kuDialog').close(); };   // trykk utenfor lukker

// Låses igjen når du går ut av fanen eller appen, så listen ikke endres ved et uhell
function låsMelkeliste() { if ((melkRediger || kartRediger) && !melkDrar) { melkRediger = false; kartRediger = false; visMelking(); } }
$('melkRediger').onclick = () => { melkRediger = !melkRediger; visMelking(); };

// ---------- Kraftfôr og melk til binger, kvigene og kalvebokser ----------
// Alle mengder er per stell og samlet for alle dyrene på stedet. Kvigene på plass 17–20 har én felles mengde kraftfôr.
// _kraftbinger: { kg: { b1: 6, …, kviger: 8 } } · _melkbinger: { l: { k1: { l: 4, type: 'råmelk' }, … } } (egen nøkkel: versjon 70–72 kjenner bare kraftfôret)
const KFÔR_NØKKEL = '_kraftbinger', KMELK_NØKKEL = '_melkbinger', FÔR_STEDER = [...BINGER.filter(b => !KALVEBOKSER.includes(b)), 'kviger', ...KALVEBOKSER];
const fôrSteder = () => erSlått() ? ['b12', ...FÔR_STEDER.filter(x => x !== 'b1' && x !== 'b2')] : FÔR_STEDER;
const fårKraftfôr = sted => !KALVEBOKSER.includes(sted), fårMelk = sted => sted !== 'kviger';
const kraftfôrKg = sted => tall(data.lager[KFÔR_NØKKEL]?.kg?.[sted]);
const melkTil = sted => { const x = data.lager[KMELK_NØKKEL]?.l?.[sted]; return tall(x?.l) > 0 ? { l: tall(x.l), type: x.type === 'råmelk' ? 'råmelk' : 'melk' } : null; };
const kgTekst = kg => kg.toLocaleString('nb-NO', { maximumFractionDigits: 1 });
const fôrSted = sted => sted === 'kviger' ? 'kvigene på plass 17–20' : plassNavn(sted).toLowerCase();
let fôrValgt = null;
// Tomt felt = 0 (fjernes). Null = ugyldig
function lestMengde(id) {
  const t = $(id).value.trim().replace(',', '.');
  return t === '' ? 0 : /^\d+(\.\d+)?$/.test(t) && +t <= 500 ? Math.round(+t * 10) / 10 : null;
}
function visFôrPerDyr() {
  const n = melkData().kuer.filter(k => !erTom(k) && (fôrValgt === 'kviger' ? k.plass >= 17 && k.plass <= 20 : fôrValgt === 'b12' ? k.plass === 'b1' || k.plass === 'b2' : k.plass === fôrValgt)).length;
  const per = [[lestMengde('kforKg'), 'kg kraftfôr'], [lestMengde('kforMelk'), 'l ' + document.querySelector('[name=kforType]:checked').value]].filter(x => x[0]).map(([v, e]) => `${fmt(v / n, 1)} ${e}`);
  $('kforFeil').textContent = '';
  $('kforPerDyr').textContent = !n ? 'Ingen dyr er lagt inn her ennå.' : `${n} dyr${per.length ? ` – ${per.join(' og ')} per dyr i snitt` : ''}`;
}
$('fjøsKart').addEventListener('click', e => {
  const b = e.target.closest('[data-kfor]');
  if (!b || !kartRediger) return;
  fôrValgt = b.dataset.kfor;
  const melk = melkTil(fôrValgt), iFelt = v => v ? String(v).replace('.', ',') : '';
  $('kforTittel').textContent = 'Per stell til ' + fôrSted(fôrValgt);
  $('kforKgFelt').hidden = !fårKraftfôr(fôrValgt); $('kforMelkFelt').hidden = !fårMelk(fôrValgt);
  $('kforKg').value = fårKraftfôr(fôrValgt) ? iFelt(kraftfôrKg(fôrValgt)) : '';
  $('kforMelk').value = iFelt(melk?.l);
  document.querySelector(`[name=kforType][value=${melk?.type || 'melk'}]`).checked = true;
  visFôrPerDyr();
  $('kforDialog').showModal();
});
$('kforSkjema').addEventListener('input', visFôrPerDyr);
$('kforAvbryt').onclick = () => $('kforDialog').close();
$('kforSkjema').onsubmit = e => {
  e.preventDefault();
  const kg = lestMengde('kforKg'), l = lestMengde('kforMelk');
  if (kg === null || l === null) { $('kforFeil').textContent = 'Skriv et tall mellom 0 og 500, for eksempel 7,5.'; return $(kg === null ? 'kforKg' : 'kforMelk').focus(); }
  if (fårKraftfôr(fôrValgt)) data.lager[KFÔR_NØKKEL] = { kg: { ...data.lager[KFÔR_NØKKEL]?.kg, [fôrValgt]: kg } };
  if (fårMelk(fôrValgt)) data.lager[KMELK_NØKKEL] = { l: { ...data.lager[KMELK_NØKKEL]?.l, [fôrValgt]: { l, type: document.querySelector('[name=kforType]:checked').value } } };
  $('kforDialog').close();
  lagre(); visMelking();
};

// ---------- Slå sammen eller dele binge 1 og 2 ----------
$('fjøsKart').addEventListener('click', e => {
  if (!e.target.closest('#bingeSlå') || !kartRediger) return;
  const før = JSON.stringify(data), på = !erSlått();
  let tekst = 'Binge 1 og 2 er delt igjen';
  if (på) {
    // Den store bingen får summen. Mengdene for hver binge blir liggende og gjelder igjen når bingen deles
    const kg = Math.round((kraftfôrKg('b1') + kraftfôrKg('b2')) * 10) / 10, melk = [melkTil('b1'), melkTil('b2')].filter(Boolean);
    const ulik = melk.length > 1 && melk[0].type !== melk[1].type;   // melk og råmelk kan ikke legges sammen
    data.lager[KFÔR_NØKKEL] = { kg: { ...data.lager[KFÔR_NØKKEL]?.kg, b12: kg } };
    data.lager[KMELK_NØKKEL] = { l: { ...data.lager[KMELK_NØKKEL]?.l, b12: { l: ulik ? 0 : Math.round(melk.reduce((s, x) => s + x.l, 0) * 10) / 10, type: melk[0]?.type || 'melk' } } };
    tekst = 'Binge 1 og 2 er slått sammen' + (ulik ? '. Legg inn melk på nytt: den ene hadde melk og den andre råmelk' : '');
  }
  data.lager[SLÅTT_NØKKEL] = { på };
  lagre(); visMelking(); visAngre(tekst, JSON.parse(før), aktiv);
});

// ---------- Huk av i kartet ----------
$('kartRediger').onclick = () => { kartRediger = !kartRediger; visMelking(); };
function hukAvMelket(id) {
  const k = melkData().kuer.find(x => x.id === id);
  if (!k) return;
  if (k.av) return kortMelding('kartMelding', erTom(k) ? 'Plassen er tom. Trykk «Rediger» for å sette inn et dyr.' : `${melkFullt(k)} melkes ikke nå. Trykk «Rediger» for å endre det.`, 5000);
  endreMelk(m => { const x = m.kuer.find(y => y.id === id); x.melket = erMelket(x) ? 0 : melkingNå(); });
  $('fjøsKart').querySelector(`[data-ku="${id}"]`)?.focus({ preventScroll: true });
}
$('melketNullstill').onclick = () => {
  const før = JSON.stringify(data);
  endreMelk(m => m.kuer.forEach(k => { if (k.melket) k.melket = 0; }));
  visAngre('Hakene er tatt bort', JSON.parse(før), aktiv);
};

$('melking').addEventListener('click', e => {
  const ku = e.target.closest('[data-ku]');
  if (ku && !kartRediger && ku.closest('#fjøsKart')) return hukAvMelket(+ku.dataset.ku);
  if (ku) return åpneKu(+ku.dataset.ku);
  const b = e.target.closest('[data-flytt]');
  if (!b) return;
  if (!melkRediger) return;
  const id = +b.closest('li').dataset.rad, d = +b.dataset.flytt;
  const rader = melkRader(melkData()), i = rader.indexOf(id);
  if (i < 0 || i + d < 1 || i + d >= rader.length) return;
  [rader[i], rader[i + d]] = [rader[i + d], rader[i]];   // forbi en overskrift = over til neste organ
  settMelkRader(rader);
  const li = $('melkListe').querySelector(`li[data-rad="${id}"]`);
  (li.querySelector(`[data-flytt="${d}"]:not(:disabled)`) || li.querySelector('[data-flytt]:not(:disabled)'))?.focus({ preventScroll: true });
});

// ---------- Bingen: legg til og fjern dyr ----------
$('melking').addEventListener('click', e => {
  const b = e.target.closest('[data-nybinge]');
  if (!b) return;
  const id = nyttDyrId();
  endreMelk(m => { m.kuer.push(tomPlass(id, b.dataset.nybinge)); });
  åpneKu(id);
});
// Et dyr i bingen som ble lagt til uten at noe er skrevet inn, tas bort igjen
$('kuDialog').addEventListener('close', () => {
  const k = melkData().kuer.find(x => x.id === melkValgt);
  if (k && BINGER.includes(k.plass) && erTom(k)) endreMelk(m => { m.kuer = m.kuer.filter(x => x.id !== k.id); });
});
$('kuFjern').onclick = () => {
  const før = JSON.stringify(data), id = melkValgt;
  $('kuDialog').close();
  endreMelk(m => { m.kuer = m.kuer.filter(x => x.id !== id || !BINGER.includes(x.plass)); });
  visAngre('Dyret er fjernet fra kartet', JSON.parse(før), aktiv);
};

// ---------- Dra opp og ned, også mellom organene ----------
$('melkListe').addEventListener('pointerdown', e => {
  const li = e.target.closest('.dra')?.closest('li');
  if (!li || !melkRediger || melkDrar || e.button) return;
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
  if (document.hidden) return låsMelkeliste();
  visMelking(); if (!$('idag').hidden) visIdag();
});
