// Leser grovfôranalyser fra PDF og foreslår prøver (TS %, NEL20, AAT20, PBV20, NDF).
// PDF-en leses i nettleseren på enheten – ingenting sendes noe sted.
// Bruker globale funksjoner/variabler fra index.html (data, lagre, visProver, visKraftValg, beregnFordeling, esc, fmt, tall).
{
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  let pdfjsLastet = null;
  function lastPdfjs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (!pdfjsLastet) pdfjsLastet = new Promise((ok, feil) => {
      const s = document.createElement('script');
      s.src = PDFJS + 'pdf.min.js';
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; ok(window.pdfjsLib); };
      s.onerror = () => { pdfjsLastet = null; feil(new Error('Kunne ikke laste PDF-leseren. Første gang trengs nett.')); };
      document.head.appendChild(s);
    });
    return pdfjsLastet;
  }

  // Tekst fra PDF, linje for linje (tekstbiter med samme høyde på siden blir én linje)
  async function lesPdfLinjer(fil) {
    const lib = await lastPdfjs();
    const pdf = await lib.getDocument({ data: new Uint8Array(await fil.arrayBuffer()) }).promise;
    const linjer = [];
    for (let s = 1; s <= pdf.numPages; s++) {
      const innhold = await (await pdf.getPage(s)).getTextContent();
      const rader = [];
      for (const it of innhold.items) {
        if (!it.str || !it.str.trim()) continue;
        const y = it.transform[5], x = it.transform[4];
        let rad = rader.find(r => Math.abs(r.y - y) < 3);
        if (!rad) rader.push(rad = { y, biter: [] });
        rad.biter.push({ x, t: it.str });
      }
      rader.sort((a, b) => b.y - a.y);
      for (const r of rader) linjer.push(r.biter.sort((a, b) => a.x - b.x).map(b => b.t.trim()).join(' ').replace(/\s+/g, ' '));
    }
    return linjer;
  }

  window.lesPdfLinjer = lesPdfLinjer;   // brukes også av forliste.js

  // ---------- Tolking ----------
  // Etikettene kan være delt opp i PDF-teksten («Tørrsto ff», «N EL p20»), så bokstavene tillates å ha mellomrom.
  const løs = ord => [...ord].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s?');
  const NORFOR = '(?:\\s?(?:p\\s?20|20))';   // NEL20 / NEL p20 = NorFor; uten = gamle nasjonale verdier
  const PARAMS = {
    nel: { re: new RegExp(`(?<![A-Za-zÆØÅæøå])${løs('NEL')}${NORFOR}?(?![A-Za-zÆØÅæøå])`, 'gi'), min: 3.5, max: 8.5 },
    aat: { re: new RegExp(`(?<![A-Za-zÆØÅæøå])${løs('AAT')}${NORFOR}?(?![A-Za-zÆØÅæøå])`, 'gi'), min: 40, max: 140 },
    pbv: { re: new RegExp(`(?<![A-Za-zÆØÅæøå])${løs('PBV')}${NORFOR}?(?![A-Za-zÆØÅæøå])`, 'gi'), min: -80, max: 150 },
    ndf: { re: /(?<![A-Za-zÆØÅæøå/])NDF(?![A-Za-zÆØÅæøå])/g, min: 250, max: 800 },
    fv:  { re: new RegExp(`${løs('fylleverdi')}|${løs('fyllverdi')}|${løs('fyldeværdi')}`, 'gi'), min: 0.3, max: 0.8 },
    // Mineraler (g/kg TS) – OfotLab skriver «Ca: 2,9 g/kg ts», andre «Kalsium»
    ca:  { re: /(?<![A-Za-zÆØÅæøå])(?:Ca(?=\s*:)|kalsium|calcium)/gi, min: 0.5, max: 20 },
    p:   { re: /(?<![A-Za-zÆØÅæøå])(?:P(?=\s*:)|fosfor|phosphorus)/g, min: 0.5, max: 12 },
    mg:  { re: /(?<![A-Za-zÆØÅæøå])(?:Mg(?=\s*:)|magnesium)/gi, min: 0.3, max: 10 },
    na:  { re: /(?<![A-Za-zÆØÅæøå])(?:Na(?=\s*:)|natrium|sodium)/gi, min: 0, max: 10 },
    kk:  { re: /(?<![A-Za-zÆØÅæøå])(?:K(?=\s*:)|kalium|potassium)/g, min: 3, max: 50 },
    // Råprotein, men ikke «Løselig råprotein»
    rp:  { re: new RegExp(`(?<!løselig\\s|loselig\\s)(?<![A-Za-zÆØÅæøå])(?:${løs('råprotein')}|${løs('raprotein')}|${løs('crude protein')})`, 'gi'), min: 50, max: 350 },
    ts:  { re: new RegExp(`${løs('tørrstoff')}|${løs('torrstoff')}|^\\s*TS(?![A-Za-zÆØÅæøå])`, 'gi'), min: 12, max: 96 },
  };
  const NAVN = /(?:prøvens\s+navn|prøve\s*navn|prøvenavn|prøvemerking|prøve\s*merking|kundens\s+merking|merking|prøve|prøvebeskrivelse|fôrslag)\s*:\s*(.+?)\s*$/i;
  const TALL = /^[-−]?\d+(?:[.,]\d+)?$/;
  const tilTall = s => parseFloat(s.replace(',', '.').replace(/^−/, '-'));

  // Finn etikettene i en linje og tallene rett etter hver av dem (stopper ved første ord/enhet).
  function verdierILinje(linje) {
    const treff = [];
    for (const [p, def] of Object.entries(PARAMS)) {
      def.re.lastIndex = 0;
      let m;
      while ((m = def.re.exec(linje))) treff.push({ p, start: m.index, slutt: m.index + m[0].length, norfor: /20\s*$/.test(m[0]) });
    }
    treff.sort((a, b) => a.start - b.start);
    // Fjern overlappende treff (f.eks. «TS» inne i en annen etikett)
    const brukt = treff.filter((t, i) => !treff.some((u, j) => j < i && u.slutt > t.start));
    return brukt.map((t, i) => {
      const resten = linje.slice(t.slutt, brukt[i + 1]?.start ?? linje.length);
      const etikett = linje.slice(t.start, t.slutt) + resten.slice(0, resten.search(/[-−]?\d/) < 0 ? resten.length : resten.search(/[-−]?\d/));
      // Hopp over enhet/kolon før tallet (høyst ~25 tegn), les så tall så lenge de står etter hverandre
      const før = resten.search(/[-−]?\d/);
      if (før < 0 || før > 25 || /[A-Za-zÆØÅæøå]{4,}/.test(resten.slice(0, før).replace(/MJ|kg|ts|TS|fôr|g\b/g, ''))) return null;
      const tall = [];
      for (const ord of resten.slice(før).trim().split(/\s+/)) { if (TALL.test(ord)) tall.push(tilTall(ord)); else break; }
      if (!tall.length) return null;
      return { p: t.p, norfor: t.norfor, tall: tall.map(v => justerEnhet(t.p, v, etikett)) };
    }).filter(Boolean);
  }
  function justerEnhet(p, v, etikett) {
    if (p === 'ts' && /g\s*\/\s*kg/i.test(etikett) && v >= 120 && v <= 960) return v / 10;   // TS oppgitt i g/kg
    if (p === 'ndf' && /%/.test(etikett) && v >= 25 && v <= 80) return v * 10;               // NDF i % av TS
    return v;
  }
  const iOmråde = (p, v) => v >= PARAMS[p].min && v <= PARAMS[p].max;

  function tolk(linjer) {
    const blokker = [];
    let cur = { rå: {}, nf: {} };
    const harVerdier = () => Object.keys(cur.rå).length > 0;
    const ny = () => { if (harVerdier()) blokker.push(cur); cur = { rå: {}, nf: {} }; };
    for (const linje of linjer) {
      const n = linje.match(NAVN);
      if (n && !/\d+\s*:\s*\d/.test(n[1]) && !/^\s*[\d.,\s]+$/.test(n[1]) && !/tatt ut|mottatt|dato/i.test(n[0].split(':')[0])) {
        if (cur.navn && harVerdier()) ny();
        cur.navn = n[1].trim().slice(0, 40);
      }
      for (const { p, norfor, tall } of verdierILinje(linje)) {
        if (cur.rå[p]) {
          if (cur.nf[p] && !norfor) continue;                       // har NorFor-verdien – hopp over gammel verdi
          if (!cur.nf[p] && norfor) { cur.rå[p] = tall; cur.nf[p] = true; continue; }   // NorFor erstatter gammel
          ny();                                                     // samme verdi igjen = neste prøve
        }
        cur.rå[p] = tall; cur.nf[p] = norfor;
      }
    }
    ny();

    const prøver = [];
    for (const b of blokker) {
      if (!b.rå.nel && !b.rå.ts) continue;
      // NEL avgjør hvilke kolonner som er «per kg TS» (verdier i fôret er lavere og faller utenfor området).
      const nelIdx = (b.rå.nel || []).map((v, i) => iOmråde('nel', v) ? i : -1).filter(i => i >= 0);
      const kolonner = {};
      for (const [p, rå] of Object.entries(b.rå)) {
        kolonner[p] = b.rå.nel && rå.length === b.rå.nel.length && nelIdx.length
          ? nelIdx.map(i => iOmråde(p, rå[i]) ? rå[i] : undefined)
          : rå.filter(v => iOmråde(p, v));
      }
      const antall = Math.max(1, ...Object.values(kolonner).map(v => v.length));
      for (let i = 0; i < antall; i++) {
        const pr = { navn: b.navn && antall === 1 ? b.navn : (b.navn ? `${b.navn} (${i + 1})` : '') };
        for (const p of Object.keys(PARAMS)) if (kolonner[p]?.[i] != null) pr[p] = kolonner[p][i];
        if (pr.nel != null || pr.ts != null) prøver.push(pr);
      }
    }
    return prøver;
  }
  window.tolkGrovforanalyse = tolk;   // brukes i test

  // ---------- Visning ----------
  const FELT = [['navn', 'Prøve'], ['ts', 'TS %'], ['nel', 'NEL20 MJ'], ['aat', 'AAT20 g'], ['pbv', 'PBV20 g'], ['rp', 'Råprotein g'], ['ndf', 'NDF g'], ['fv', 'Fyllverdi'], ['ca', 'Ca g'], ['p', 'P g'], ['mg', 'Mg g'], ['na', 'Na g'], ['kk', 'K g']];
  let funnet = [];
  let lestTekst = '';

  function visForhånd() {
    const ut = $('pdfForhand');
    if (!funnet.length) { ut.innerHTML = ''; return; }
    ut.innerHTML = `<div class="malboks" style="margin-top:12px">
      <h3>Funnet i PDF – sjekk verdiene før du legger dem til</h3>
      ${funnet.map((p, i) => `<div class="prove" data-i="${i}">
        <div><label>Ta med</label><input type="checkbox" class="pf-med" ${p.med ? 'checked' : ''}></div>
        ${FELT.map(([f, l]) => `<div class="${f === 'navn' ? 'bred' : ''}"><label>${l}</label>
          <input data-f="${f}" ${f === 'navn' ? 'class="p-navn"' : 'type="text" step="any" inputmode="decimal"'} style="${p[f] == null || p[f] === '' ? 'border-color:var(--rød);background:#fff5f5' : ''}"></div>`).join('')}
        <div class="bred"><label>Hva skal gjøres</label><select class="pf-oppd">
          <option value="">Legg til som ny prøve</option>
          ${data.prover.filter(x => x.type !== 'kraft').map(x => `<option value="${esc(x.id)}">Oppdater «${esc(x.navn || '(uten navn)')}»${x.ing ? ` (${esc(x.ing)})` : ''}</option>`).join('')}
        </select></div>
        <div class="bred pf-ing-felt"><label>Gjelder fôrmiddel i resepten</label><select class="pf-ing">
          <option value="">(nytt fôrmiddel med prøvens navn)</option>
          ${data.resepter[aktiv].ingredienser.filter(n => String(n.navn).trim()).map(n => `<option value="${esc(n.navn)}">${esc(n.navn)}</option>`).join('')}
        </select></div>
        <div class="bred hint">${esc(p.fil)}${FELT.slice(1).some(([f]) => p[f] == null) ? ' – rød ramme: fant ikke verdien, fyll inn selv' : ''}</div>
      </div>`).join('')}
      <div class="knapper"><button id="pdfLeggTil">Legg til valgte prøver</button><button class="sek" id="pdfAvbryt">Avbryt</button></div>
      <details style="margin-top:10px"><summary class="hint">Leste appen feil? Se teksten den fant i PDF-en</summary>
        <div class="knapper"><button class="sek liten" id="pdfKopier">📋 Kopier teksten</button></div>
        <pre style="white-space:pre-wrap;font-size:.75rem;max-height:240px;overflow:auto;background:#fff;padding:8px;border-radius:6px"></pre>
      </details></div>`;
    ut.querySelector('pre').textContent = lestTekst;
    ut.querySelectorAll('.prove').forEach(div => {
      const p = funnet[+div.dataset.i];
      div.querySelectorAll('[data-f]').forEach(el => {
        el.value = p[el.dataset.f] ?? '';
        el.addEventListener('input', () => { p[el.dataset.f] = el.value; el.style.borderColor = ''; el.style.background = ''; });
      });
      div.querySelector('.pf-med').onchange = e => { p.med = e.target.checked; };
      const sel = div.querySelector('.pf-ing'); sel.value = p.ing || ''; sel.onchange = () => { p.ing = sel.value; };
      const oppd = div.querySelector('.pf-oppd'), visOppd = () => { div.querySelector('.pf-ing-felt').hidden = !!oppd.value; };
      oppd.value = p.oppdater || ''; visOppd();
      oppd.onchange = () => { p.oppdater = oppd.value; visOppd(); };
    });
    $('pdfAvbryt').onclick = () => { funnet = []; visForhånd(); };
    $('pdfKopier').onclick = () => navigator.clipboard.writeText(lestTekst).then(
      () => { $('pdfKopier').textContent = '✓ Kopiert'; }, () => { $('pdfKopier').textContent = 'Kunne ikke kopiere'; });
    $('pdfLeggTil').onclick = () => {
      const valgt = funnet.filter(p => p.med);
      const endringer = [];
      let oppdatert = 0;
      for (const p of valgt) {
        const gammel = p.oppdater && data.prover.find(x => x.id === p.oppdater);
        if (gammel) { endringer.push(...oppdaterPrøve(gammel, p)); oppdatert++; continue; }
        const ny = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type: 'grov', ing: p.ing || '', navn: String(p.navn || '').trim() };
        for (const [f] of FELT.slice(1)) ny[f] = p[f] == null ? '' : String(p[f]);
        data.prover.push(ny);
        if (ny.ing) endringer.push(...oppdaterPrøve(ny, {}));   // TS % i resepten fra den nye prøven
      }
      funnet = []; visForhånd();
      lagre(); lastInn();
      const nye = valgt.length - oppdatert, ukoblet = valgt.filter(p => !p.oppdater && !p.ing).length;
      const deler = [];
      if (oppdatert) deler.push(`Oppdaterte ${oppdatert} prøve${oppdatert > 1 ? 'r' : ''}.`);
      if (nye) deler.push(`La til ${nye} ny${nye > 1 ? 'e' : ''} prøve${nye > 1 ? 'r' : ''}.`);
      if (endringer.length) deler.push('Resepten er oppdatert: ' + endringer.join('; ') + '.');
      if (ukoblet) deler.push('Koble nye prøver til grovfôret i resepten (over), så tas de med i fôrplanen.');
      kortMelding('pdfMelding', deler.join(' ') || 'Ingen prøver valgt.', 15000);
    };
  }

  async function hentFraFiler(filer) {
    $('pdfMelding').textContent = 'Leser PDF …';
    funnet = []; lestTekst = '';
    const feil = [];
    for (const fil of filer) {
      try {
        const linjer = await lesPdfLinjer(fil);
        lestTekst += (lestTekst ? '\n\n' : '') + `--- ${fil.name} ---\n` + linjer.join('\n');
        if (!linjer.length) { feil.push(`${fil.name}: fant ingen tekst – PDF-en er trolig skannet som bilde. Legg inn verdiene for hånd.`); continue; }
        const prøver = tolk(linjer);
        if (!prøver.length) feil.push(`${fil.name}: fant ingen NEL20- eller TS-verdier.`);
        const base = fil.name.replace(/\.pdf$/i, '');
        prøver.forEach((p, i) => funnet.push({ ...p, navn: p.navn || (prøver.length > 1 ? `${base} (${i + 1})` : base), fil: fil.name, med: true }));
      } catch (e) {
        feil.push(`${fil.name}: ${e.message || e}`);
      }
    }
    // Foreslå hva hver prøve gjelder: samme navn som en prøve som finnes → oppdater den;
    // ellers gjett fôrmiddel blant grovfôret i resepten. Har fôrmiddelet prøve fra før → oppdater den.
    const grovIResept = data.resepter[aktiv].ingredienser.filter(i => String(i.navn).trim() && tall(i.kg) > 0 && !IKKE_GROV.test(i.navn)).map(i => i.navn);
    let kandidater = [...grovIResept];
    for (const p of funnet) {
      const sammeNavn = data.prover.find(x => x.type !== 'kraft' && lagerNøkkel(x.navn) === lagerNøkkel(p.navn));
      if (sammeNavn) { p.oppdater = sammeNavn.id; kandidater = kandidater.filter(k => lagerNøkkel(k) !== lagerNøkkel(sammeNavn.ing || sammeNavn.navn)); }
    }
    for (const p of funnet) {
      if (p.oppdater) continue;
      const g = gjettFôrmiddel(p.navn, kandidater, funnet.length);
      if (!g) continue;
      kandidater = kandidater.filter(k => k !== g);
      const eksisterende = prøveFor(g);
      if (eksisterende && eksisterende.type !== 'kraft') p.oppdater = eksisterende.id; else p.ing = g;
    }
    $('pdfMelding').innerHTML = feil.map(f => `<span class="varsel">${esc(f)}</span>`).join('<br>');
    visForhånd();
    if (!funnet.length && lestTekst) {   // vis likevel teksten, så den kan sendes for å forbedre lesingen
      $('pdfForhand').innerHTML = `<details style="margin-top:10px" open><summary class="hint">Teksten appen fant i PDF-en</summary>
        <div class="knapper"><button class="sek liten" id="pdfKopier">📋 Kopier teksten</button></div>
        <pre style="white-space:pre-wrap;font-size:.75rem;max-height:240px;overflow:auto;background:#fff;padding:8px;border-radius:6px"></pre></details>`;
      $('pdfForhand').querySelector('pre').textContent = lestTekst;
      $('pdfKopier').onclick = () => navigator.clipboard.writeText(lestTekst).then(() => { $('pdfKopier').textContent = '✓ Kopiert'; }, () => {});
    }
  }

  $('pdfKnapp').onclick = () => $('pdfFil').click();
  $('pdfFil').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) hentFraFiler(f); };
}
