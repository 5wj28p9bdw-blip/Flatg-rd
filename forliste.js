// Leser en fôrplan («Fôrliste») fra Felleskjøpet – PDF, bilde/skjermbilde eller innlimt tekst –
// og legger mengdene inn i blandingen og roboten. Alt skjer på enheten; ingenting sendes noe sted.
// Bruker globale funksjoner/variabler fra index.html (data, aktiv, lagre, lastInn, esc, fmt, tall, lagerNøkkel, erKraftIng, ...).
{
  const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  let tessLastet = null;
  function lastTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!tessLastet) tessLastet = new Promise((ok, feil) => {
      const s = document.createElement('script'); s.src = TESS;
      s.onload = () => ok(window.Tesseract);
      s.onerror = () => { tessLastet = null; feil(new Error('Kunne ikke laste tekstgjenkjenningen (trenger nett).')); };
      document.head.appendChild(s);
    });
    return tessLastet;
  }

  // ---------- Bilde → tekst ----------
  // Forstørrer bildet, gjør det svart-hvitt og fjerner tabellstrekene (de forstyrrer tekstgjenkjenningen).
  async function forbered(fil) {
    const bilde = await createImageBitmap(fil);
    const skala = Math.min(4, Math.max(1, 2800 / bilde.width));
    const W = Math.round(bilde.width * skala), H = Math.round(bilde.height * skala);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.imageSmoothingQuality = 'high'; g.drawImage(bilde, 0, 0, W, H);
    const id = g.getImageData(0, 0, W, H), p = id.data;
    // Terskel: litt under gjennomsnittlig lyshet (tåler bilder som ikke er helt hvite)
    let sum = 0; for (let i = 0; i < p.length; i += 16) sum += p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
    const snitt = sum / (p.length / 16), terskel = Math.min(170, snitt * 0.72);
    const mørk = new Uint8Array(W * H);
    for (let i = 0, j = 0; j < W * H; i += 4, j++) mørk[j] = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) < terskel ? 1 : 0;
    const fjern = new Uint8Array(W * H), vann = 90, loddrett = 48;
    for (let y = 0; y < H; y++) for (let x = 0; x < W;) {
      if (!mørk[y * W + x]) { x++; continue; }
      const s = x; while (x < W && mørk[y * W + x]) x++;
      if (x - s > vann) for (let k = s; k < x; k++) fjern[y * W + k] = 1;
    }
    for (let x = 0; x < W; x++) for (let y = 0; y < H;) {
      if (!mørk[y * W + x]) { y++; continue; }
      const s = y; while (y < H && mørk[y * W + x]) y++;
      if (y - s > loddrett) for (let k = s; k < y; k++) fjern[k * W + x] = 1;
    }
    for (let j = 0, i = 0; j < W * H; j++, i += 4) { const v = mørk[j] && !fjern[j] ? 0 : 255; p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255; }
    g.putImageData(id, 0, 0);
    return c;
  }
  async function lesBilde(fil, status) {
    status('Laster tekstgjenkjenning … (første gang kan det ta litt tid)');
    const T = await lastTesseract();
    const lerret = await forbered(fil);
    const w = await T.createWorker('nor', 1, { logger: m => { if (m.status === 'recognizing text') status(`Leser bildet … ${Math.round(m.progress * 100)} %`); } });
    try {
      await w.setParameters({ preserve_interword_spaces: '1' });
      const { data: d } = await w.recognize(lerret);
      return d.text.split('\n');
    } finally { w.terminate(); }
  }

  // ---------- Tekst → fôrplan ----------
  const TALL = /-?\d+(?:[.,]\d+)?/g;
  const tallListe = s => (String(s).match(TALL) || []).map(x => parseFloat(x.replace(',', '.')));
  const rens = s => String(s).replace(/[|[\]{}_—–]+/g, ' ').replace(/\s+/g, ' ').trim();
  function tolk(linjer) {
    const plan = { ytelse: null, ekmAar: null, fett: null, prot: null, dager: [], melk: [], ekm: [], rasjoner: [] };
    let rasjon = null, sist = null;
    const nyRasjon = navn => { rasjon = { navn, fôr: [] }; plan.rasjoner.push(rasjon); sist = null; };
    for (const rå of linjer) {
      const l = rens(rå); if (!l) continue;
      let m;
      if ((m = l.match(/Ytelsesniv\S*\s*:?\s*([\d\s.]+?)\s*kg\s*m[jæe]?[øo]?lk/i))) plan.ytelse = tall(m[1].replace(/[\s.]/g, ''));
      if ((m = l.match(/([\d\s.]{4,})\s*kg\s*EKM/i)) && !/Energi/i.test(l)) plan.ekmAar = tall(m[1].replace(/[\s.]/g, ''));
      if ((m = l.match(/Fett\s*-?\s*%\s*:?\s*(\d+(?:[.,]\d+)?)/i))) plan.fett = tall(m[1]);
      if ((m = l.match(/Protein\s*-?\s*%\s*:?\s*(\d+(?:[.,]\d+)?)/i))) plan.prot = tall(m[1]);
      if (/^Dager\s+i\s+m/i.test(l)) { plan.dager = tallListe(l.replace(/^Dager\s+i\s+\S+/i, '')); continue; }
      if (/dagsytelse/i.test(l)) { plan.melk = tallListe(l.replace(/^.*?dagsytelse\s*(kg)?/i, '')); continue; }
      if (/Energi\s*korr|\(EKM\)/i.test(l)) { plan.ekm = tallListe(l.replace(/^.*?(EKM\)?\s*k[gq]?)/i, '')); continue; }
      const fr = l.match(/^(.*?)\bK[gq]\s*F[oôòóöø]r\b(.*)$/i), ts = l.match(/^(.*?)\bK[gq]\s*TS\b(.*)$/i);
      if (fr) {
        if (!rasjon) nyRasjon('Fôrplan');
        const navn = rens(fr[1]);
        sist = { navn: navn || 'Fôrmiddel', kg: tallListe(fr[2]), ts: null };
        rasjon.fôr.push(sist); continue;
      }
      if (ts) {
        if (sist && !sist.ts) sist.ts = tallListe(ts[2]);
        continue;
      }
      if ((m = l.match(/^(\d{1,2})\s*-\s*(\D.{2,})$/)) && !/dato|utarbeid/i.test(l)) { nyRasjon(rens(m[2])); continue; }
    }
    rettOpp(plan);
    return plan;
  }
  // Rett vanlige lesefeil: manglende desimalkomma, en tabellstrek lest som «1», fett 45 i stedet for 4,5
  function rettOpp(plan) {
    if (plan.fett > 10) plan.fett /= 10;
    if (plan.prot > 10) plan.prot /= 10;
    const n = plan.dager.length;
    for (const r of plan.rasjoner) for (const f of r.fôr) {
      f.kg = f.kg.map(v => v > 60 && Number.isInteger(v) ? v / 10 : v);
      if (f.ts) f.ts = f.ts.map((v, i) => {
        const kg = f.kg[i] ?? f.kg[0];
        if (v > 40 && Number.isInteger(v)) v /= 10;
        if (kg > 0 && v > kg && String(v).startsWith('1')) { const u = parseFloat(String(v).slice(1)); if (u > 0 && u < kg) v = u; }
        return v;
      });
      if (n) { f.kg = f.kg.slice(-n); if (f.ts) f.ts = f.ts.slice(-n); }
      const tsPst = f.ts?.length ? f.ts.reduce((s, v, i) => s + v / (f.kg[i] || f.kg[0]), 0) / f.ts.length * 100 : null;
      f.tsPst = tsPst > 5 && tsPst < 100 ? Math.round(tsPst * 10) / 10 : null;
      f.kraft = !f.ts?.length && (/formel|kraftf|drøv|natura|fka\b/i.test(f.navn) || !!(typeof KRAFTKATALOG !== 'undefined' && KRAFTKATALOG[f.navn]));
    }
    plan.rasjoner = plan.rasjoner.filter(r => r.fôr.length);
  }
  const snitt = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;

  // ---------- Forhåndsvisning ----------
  let plan = null;
  const ut = () => $('fkResultat');
  const status = t => { $('fkStatus').textContent = t; };

  async function lesFil(fil) {
    status('Leser …'); ut().innerHTML = '';
    try {
      let linjer;
      if (/pdf$/i.test(fil.type) || /\.pdf$/i.test(fil.name)) {
        if (!window.lesPdfLinjer) throw new Error('PDF-leseren er ikke lastet.');
        linjer = await window.lesPdfLinjer(fil);
        // PDF uten tekst (skannet) → les som bilde er ikke mulig her
        if (!linjer.join('').trim()) throw new Error('PDF-en har ingen tekst (skannet?). Ta et skjermbilde av den og last opp bildet i stedet.');
      } else linjer = await lesBilde(fil, status);
      vis(tolk(linjer), linjer);
    } catch (e) { status(''); ut().innerHTML = `<p class="varsel">${esc(e.message || e)}</p>`; }
  }

  function vis(p, linjer) {
    plan = p;
    if (!p.rasjoner.length) {
      status('');
      ut().innerHTML = `<p class="varsel">Fant ingen fôrmidler med «Kg Fôr» i fôrplanen. Er det en fôrliste fra Felleskjøpet?</p>
        <details class="mer"><summary>Teksten appen leste</summary><pre style="white-space:pre-wrap;font-size:.75rem">${esc(linjer.join('\n'))}</pre></details>`;
      return;
    }
    status('');
    const r = data.resepter[aktiv];
    const valg = p.rasjoner.length > 1 ? `<div><label for="fkRasjon">Rasjon</label><select id="fkRasjon">${p.rasjoner.map((x, i) => `<option value="${i}">${esc(x.navn)}</option>`).join('')}</select></div>` : '';
    const dagValg = `<div><label for="fkGrunnlag">Mengder etter</label><select id="fkGrunnlag"><option value="snitt">Snitt for hele laktasjonen</option>
      ${p.dager.map((d, i) => `<option value="${i}">${fmt(d, 0)} dager i melk${p.melk[i] ? ` (${fmt(p.melk[i], 0)} kg melk)` : ''}</option>`).join('')}</select></div>`;
    ut().innerHTML = `<div class="malboks">
      <p class="plan"><b>Fôrplan lest:</b> ${p.ytelse ? `${fmt(p.ytelse, 0)} kg melk per årsku` : ''}${p.fett ? ` · fett ${fmt(p.fett, 1)} %` : ''}${p.prot ? ` · protein ${fmt(p.prot, 1)} %` : ''}${p.dager.length ? ` · ${p.dager.length} laktasjonstrinn` : ''}</p>
      ${gruppe(r) !== 'melk' ? `<p class="varsel">Resepten «${esc(r.navn)}» er ikke for melkekyr. Velg melkekyr-resepten øverst først.</p>` : ''}
      <div class="rad">${valg}${dagValg}
        <div><label for="fkBlandKraft">Kraftfôr i blandingen (kg per ku)</label><input id="fkBlandKraft" type="text" inputmode="decimal"></div></div>
      <p class="hint" style="margin-top:0">Kraftfôret i blandingen er en <b>fast mengde</b> – lik for alle kyr uansett hvor mye de melker. Roboten gir resten etter ytelse.</p>
      <div id="fkTabell"></div>
      <label class="valg"><input type="checkbox" id="fkHoldTs" checked> Hold kg TS som i planen (juster kg fôr etter TS i mine fôrmidler)</label>
      <label class="valg"><input type="checkbox" id="fkFjern" checked> Fjern grovfôr og kraftfôr i resepten som ikke er med i planen</label>
      <div class="knapper"><button id="brukFkPlan">✓ Bruk fôrplanen i «${esc(r.navn || 'resepten')}»</button></div>
      <p class="hint">Eller bruk bare kraftfôret etter dager i melk, uten å endre blandingen:</p>
      <div class="knapper">${[1, 2].map(n => `<button class="sek" data-ytplan="${n}">Bruk i Ytelse, ${n}. slått</button>`).join('')}</div><p class="varsel" id="fkYtFeil"></p>
      <details class="mer"><summary>Teksten appen leste</summary><pre style="white-space:pre-wrap;font-size:.75rem">${esc(linjer.join('\n'))}</pre></details>
    </div>`;
    const oppdater = () => tegn(false);
    ['fkRasjon', 'fkGrunnlag'].forEach(id => $(id) && ($(id).onchange = () => tegn(true)));
    $('fkBlandKraft').oninput = oppdater;
    $('brukFkPlan').onclick = bruk;
    ut().querySelectorAll('[data-ytplan]').forEach(b => b.onclick = () => {
      const ras = rasjonNå(), k = ras.fôr.find(f => f.kraft);
      if (!k || !plan.dager.length || k.kg.length !== plan.dager.length) { $('fkYtFeil').textContent = 'Fant ikke kraftfôr for hvert laktasjonstrinn i denne rasjonen. Skriv planen inn for hånd under Ytelse.'; return; }
      planTilYtelse(+b.dataset.ytplan, { navn: ras.navn, dager: plan.dager, melk: plan.melk, kg: k.kg });
      visFane('ytelse');
      if (slåttNr() !== +b.dataset.ytplan) $('ytPlanNavn').textContent = `Planen for ${b.dataset.ytplan}. slått er lagret. Bytt slått øverst for å se den.`;
    });
    tegn(true);
  }

  const rasjonNå = () => plan.rasjoner[+($('fkRasjon')?.value || 0)];
  const verdi = (liste, g) => g === 'snitt' ? snitt(liste) : (liste[+g] ?? snitt(liste));
  const komma = v => String(v).replace('.', ',');
  const kraftSnitt = () => { const k = rasjonNå()?.fôr.find(f => f.kraft); return k ? snitt(k.kg) : 0; };
  // Standard: mengden som er valgt i fôrplanen, ellers 30 % av snittet for kraftfôret
  const standardKg = () => { const v = blandKg(data.resepter[aktiv]); return v != null ? v : Math.round(kraftSnitt() * 3) / 10; };
  // Fôrmidler i resepten som en linje i planen kan kobles til
  function kandidater(f) {
    const r = data.resepter[aktiv];
    return (r.ingredienser || []).filter(i => String(i.navn).trim() && (f.kraft ? erKraftIng(i) : !erKraftIng(i) && !erMineralIng(i) && !/vann/i.test(i.navn)));
  }
  function gjett(f) {
    const k = kandidater(f), nøkkel = lagerNøkkel(f.navn);
    const lik = k.find(i => lagerNøkkel(i.navn) === nøkkel) || k.find(i => prøveFor(i.navn) && lagerNøkkel(prøveFor(i.navn).navn) === nøkkel);
    if (lik) return lik.navn;
    return '';   // nytt fôrmiddel
  }
  function tegn(nyKraft) {
    const ras = rasjonNå(), g = $('fkGrunnlag').value;
    if (nyKraft) $('fkBlandKraft').value = komma(standardKg());
    const blandKraft = tall($('fkBlandKraft').value);
    const valgt = {}; $('fkTabell').querySelectorAll('select[data-f]').forEach(s => valgt[s.dataset.f] = s.value);
    const rader = ras.fôr.map((f, i) => {
      const kg = verdi(f.kg, g), kgTs = f.ts ? verdi(f.ts, g) : null;
      const opts = kandidater(f).map(x => x.navn);
      const v = valgt[i] ?? gjett(f);
      return `<tr><td>${f.kraft ? '🌾 ' : ''}${esc(f.navn)}</td>
        <td class="tall">${fmt(kg, 1)}</td><td class="tall">${kgTs != null ? fmt(kgTs, 1) : ''}</td><td class="tall">${f.tsPst ? fmt(f.tsPst, 1) : ''}</td>
        <td><select data-f="${i}"><option value="">${esc(f.navn)} (nytt)</option>${opts.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></td></tr>`;
    }).join('');
    const k = ras.fôr.find(f => f.kraft);
    const robot = k && plan.dager.length ? `<p class="plan" style="margin-top:12px">🤖 Kraftfôr i roboten etter dager i melk (${fmt(blandKraft, 1)} kg i blandingen):</p>
      <div style="overflow-x:auto"><table class="kompakt"><thead><tr><th>Dager</th>${plan.dager.map(d => `<th class="tall">${fmt(d, 0)}</th>`).join('')}</tr></thead><tbody>
      ${plan.melk.length ? `<tr><td>kg melk</td>${plan.melk.map(m => `<td class="tall">${fmt(m, 0)}</td>`).join('')}</tr>` : ''}
      <tr><td>Kraftfôr totalt</td>${k.kg.map(v => `<td class="tall">${fmt(v, 1)}</td>`).join('')}</tr>
      <tr style="font-weight:700"><td>I roboten</td>${k.kg.map(v => `<td class="tall">${fmt(Math.max(0, v - blandKraft), 1)}</td>`).join('')}</tr></tbody></table></div>
      ${blandKraft > Math.min(...k.kg) ? `<p class="varsel">Blandingen gir mer kraftfôr enn kyrne sent i laktasjonen skal ha totalt (${fmt(Math.min(...k.kg), 1)} kg).</p>` : ''}` : '';
    $('fkTabell').innerHTML = `<div style="overflow-x:auto"><table class="kompakt"><thead><tr><th>Fôrmiddel i planen</th><th class="tall">kg fôr</th><th class="tall">kg TS</th><th class="tall">TS %</th><th>Gjelder i resepten</th></tr></thead>
      <tbody>${rader}</tbody></table></div>${robot}`;
    $('fkTabell').querySelectorAll('select[data-f]').forEach(s => s.onchange = () => tegn(false));
  }

  function bruk() {
    const r = data.resepter[aktiv], ras = rasjonNå(), g = $('fkGrunnlag').value;
    const blandKraft = Math.max(0, tall($('fkBlandKraft').value)), holdTs = $('fkHoldTs').checked;
    const valgt = {}; $('fkTabell').querySelectorAll('select[data-f]').forEach(s => valgt[s.dataset.f] = s.value);
    const brukt = new Set(), nye = [];
    let kraftNavn = null;
    ras.fôr.forEach((f, i) => {
      const navn = valgt[i] || f.navn;
      let ing = r.ingredienser.find(x => lagerNøkkel(x.navn) === lagerNøkkel(navn));
      if (!ing) { ing = { navn, kg: '', ts: '', enhet: 'kg', per: '', fraPlan: true }; nye.push(ing); }
      brukt.add(lagerNøkkel(navn));
      if (f.kraft) {
        kraftNavn = navn;
        ing.kg = Math.round(blandKraft * 100) / 100;
        if (!tall(ing.ts)) ing.ts = KRAFTKATALOG?.[f.navn]?.ts ?? 87;
        return;
      }
      const kg = verdi(f.kg, g), kgTs = f.ts ? verdi(f.ts, g) : null, egenTs = tall(ing.ts) || tall(prøveFor(navn)?.ts);
      if (holdTs && kgTs && egenTs > 0) ing.kg = Math.round(kgTs / (egenTs / 100) * 10) / 10;
      else { ing.kg = Math.round(kg * 10) / 10; if (f.tsPst && !tall(ing.ts)) ing.ts = f.tsPst; }
    });
    // Bare ett kraftfôr i blandingen; fjern grovfôr som ikke er i planen hvis valgt
    r.ingredienser = r.ingredienser.filter(x => {
      if (!String(x.navn).trim()) return false;
      if (brukt.has(lagerNøkkel(x.navn))) return true;
      if (erKraftIng(x)) return false;
      if ($('fkFjern').checked && erGrovIng(x)) return false;
      return true;
    }).concat(nye);
    // Kraftfôr som ikke skal være i blandingen (0 kg): ta det ut av blandingen, men behold det i roboten
    if (kraftNavn && !(blandKraft > 0)) r.ingredienser = r.ingredienser.filter(x => lagerNøkkel(x.navn) !== lagerNøkkel(kraftNavn));
    const k = ras.fôr.find(f => f.kraft);
    r.ytelse = r.ytelse || {};
    const k0 = ras.fôr.find(f => f.kraft);
    if (plan.ytelse) r.ytelse.aar = String(plan.ytelse);
    if (k0) r.ytelse.blandKg = komma(blandKraft);
    if (plan.fett) r.ytelse.fett = String(plan.fett).replace('.', ',');
    if (plan.prot) r.ytelse.prot = String(plan.prot).replace('.', ',');
    const tidligereNye = r.fkPlan?.nye || [];
    if (k) {
      const robot = k.kg.map(v => Math.max(0, v - blandKraft));
      r.robotKraft = { navn: kraftNavn, kgPerDyr: Math.round(snitt(robot) * 10) / 10 };
      r.fkPlan = { brukt: true, navn: ras.navn, lest: iDag(), kraft: kraftNavn, blandKraft, total: k.kg, dager: plan.dager, melk: plan.melk, robot: robot.map(v => Math.round(v * 10) / 10), ytelse: plan.ytelse };
    } else r.fkPlan = { brukt: true, navn: ras.navn, lest: iDag(), dager: plan.dager, melk: plan.melk, robot: [], ytelse: plan.ytelse };
    // Husk hvilke fôrmidler planen la til i resepten (fjernes når fôrplanen nullstilles)
    r.fkPlan.nye = [...new Set([...nye.map(i => i.navn), ...tidligereNye])].filter(n => r.ingredienser.some(i => lagerNøkkel(i.navn) === lagerNøkkel(n)));
    lagre(); lastInn();
    visFane('blanding');
    kortMelding('registrerMelding', `✓ Fôrplanen «${ras.navn}» er lagt inn. Sjekk «vekta skal vise» og kraftfôret i roboten.`, 10000);
  }

  $('fkFil').onchange = e => { const f = e.target.files[0]; if (f) lesFil(f); e.target.value = ''; };
  $('fkVelg').onclick = () => $('fkFil').click();
  $('fkTekstLes').onclick = () => { const t = $('fkTekst').value; if (t.trim()) vis(tolk(t.split('\n')), t.split('\n')); };
  window.fkPlan = { tolk, vis };
}
