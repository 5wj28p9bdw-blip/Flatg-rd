// Synkroniserer oppskriftene mellom enheter via Firebase Firestore.
// Alle enheter med samme gårdskode deler ett dokument: garder/<kode>.
import config from './firebase-config.js';

const $ = id => document.getElementById(id);
const KODE_NØKKEL = 'forblanding_gardskode';
const TEGN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // uten 0/O og 1/I
const status = t => { $('synkStatus').textContent = t; };

// JSON med sorterte nøkler, så rekkefølgen Firestore returnerer feltene i ikke teller som en endring.
const stabil = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(n => [n, x[n]])) : x);

function lesKode() { try { return localStorage.getItem(KODE_NØKKEL); } catch { return null; } }
function lagreKode(k) { try { k ? localStorage.setItem(KODE_NØKKEL, k) : localStorage.removeItem(KODE_NØKKEL); } catch {} }
function nyKode() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  const t = [...b].map(x => TEGN[x % 32]).join('');
  return t.match(/.{4}/g).join('-');
}
function renskKode(k) {
  const t = String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return t.length === 16 && [...t].every(c => TEGN.includes(c)) ? t.match(/.{4}/g).join('-') : null;
}
function visTilstand(kode) {
  $('synkAv').hidden = !!kode;
  $('synkPa').hidden = !kode;
  $('kodeVis').textContent = kode || '';
}

// Signal til appen om at siste data er hentet (brukes før automatisk registrering)
let synkKlarFerdig;
window.synkKlar = new Promise(r => { synkKlarFerdig = r; });

if (!config) {
  synkKlarFerdig();
  status('Synkronisering er ikke satt opp ennå. Oppskriftene lagres bare på denne enheten.');
} else {
  const V = '10.14.1';
  const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const fs = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
  const app = initializeApp(config);
  let db;
  try {
    db = fs.initializeFirestore(app, { experimentalForceLongPolling: true, localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
  } catch { db = fs.getFirestore(app); }

  let kode = lesKode();
  if (!kode) synkKlarFerdig();
  let avmeld = null;
  let sistKjent = null;   // JSON av siste versjon vi har sendt eller mottatt
  let timer = null;

  const dok = () => fs.doc(db, 'garder', kode);

  // Hvilke felt som deles avhenger av hvor nye sikkerhetsreglene i Firebase er.
  // Prøv alt først; avviser reglene det, prøv med færre felt (eldre regler).
  const NIVÅER = [
    ['resepter', 'lager', 'logg', 'prover'],
    ['resepter', 'lager', 'logg'],
    ['resepter'],
  ];
  let nivå = 0;
  const STANDARD = { lager: {}, logg: [], prover: [] };
  const okTekst = () => '✓ Synkronisert. Endringer vises på alle enheter med samme gårdskode.' +
    (nivå === 0 ? '' : ` (${nivå === 1 ? 'Grovfôrprøvene' : 'Fôrlager, logg og grovfôrprøver'} deles ikke før sikkerhetsreglene i Firebase er oppdatert.)`);

  const utvalg = d => Object.fromEntries(NIVÅER[nivå].map(f => [f, d[f] ?? STANDARD[f]]));

  async function send() {
    if (!kode) return;
    const json = stabil(utvalg(window.app.hent()));
    if (json === sistKjent) return;
    sistKjent = json;
    status('Lagrer …');
    try {
      await fs.setDoc(dok(), { ...JSON.parse(json), oppdatert: fs.serverTimestamp() });
    } catch (e) {
      if (e.code === 'permission-denied' && nivå < NIVÅER.length - 1) {
        nivå++; sistKjent = null;
        return send();
      }
      status('Kunne ikke lagre i skyen: ' + (e.code || e.message));
    }
  }

  function lytt(førsteGang) {
    avmeld?.();
    avmeld = fs.onSnapshot(dok(), { includeMetadataChanges: true }, snap => {
      const m = snap.metadata;
      if (!m.fromCache) setTimeout(synkKlarFerdig, 300);
      if (!snap.exists()) {
        if (!m.fromCache && førsteGang !== 'koble') send();   // nytt dokument: last opp det vi har
        else if (!m.fromCache) status('Fant ingen data for denne koden ennå. Det du lagrer her, deles nå.');
        return;
      }
      const d = snap.data();
      const lokal = window.app.hent();
      // Felt som mangler i skyen (eldre data) beholdes fra denne enheten.
      const fjern = { resepter: d.resepter, lager: d.lager ?? lokal.lager, logg: d.logg ?? lokal.logg, prover: d.prover ?? lokal.prover };
      const json = stabil(utvalg(fjern));
      if (!m.hasPendingWrites && json !== sistKjent) {
        sistKjent = json;
        if (stabil(fjern) !== stabil(lokal)) window.app.sett(fjern);
      }
      status(m.hasPendingWrites ? 'Venter på nett – endringer sendes når du får dekning.'
        : m.fromCache ? 'Uten nett – viser sist lagrede versjon.'
        : okTekst());
    }, e => status('Feil ved synkronisering: ' + (e.code || e.message)));
  }

  window.synk = {
    endret() { if (!kode) return; clearTimeout(timer); timer = setTimeout(send, 800); },
    start() {
      kode = nyKode(); lagreKode(kode); sistKjent = null;
      visTilstand(kode); lytt('start');
    },
    async koble(inn) {
      const k = renskKode(inn);
      if (!k) { status('Ugyldig kode. Den skal ha 16 tegn, f.eks. ABCD-EFGH-JKLM-NPQR.'); return; }
      await window.taBackup?.('kobling');   // dataene her blir byttet ut med gårdens
      kode = k; lagreKode(kode); sistKjent = null;
      $('kodeInn').value = '';
      visTilstand(kode); status('Kobler til …'); lytt('koble');
    },
    frakoble() {
      const b = $('frakobleKnapp');
      if (!b.dataset.bekreft) {
        b.dataset.bekreft = '1'; b.textContent = 'Trykk igjen for å koble fra';
        setTimeout(() => { delete b.dataset.bekreft; b.textContent = 'Koble fra denne enheten'; }, 3000);
        return;
      }
      delete b.dataset.bekreft; b.textContent = 'Koble fra denne enheten';
      avmeld?.(); avmeld = null; kode = null; lagreKode(null);
      visTilstand(null);
      status('Frakoblet. Oppskriftene ligger fortsatt på denne enheten, men deles ikke lenger.');
    },
    async del() {
      const tekst = `Gårdskode for Fôrblanding-appen: ${kode}\nÅpne appen, gå til «Synkronisering» og skriv inn koden.\n${location.origin + location.pathname}?gard=${kode}`;
      try { if (navigator.share) { await navigator.share({ text: tekst }); return; } } catch (e) { if (e.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(tekst); $('delKnapp').textContent = '✓ Kopiert'; }
      catch { $('delKnapp').textContent = 'Kunne ikke dele'; }
      setTimeout(() => $('delKnapp').textContent = '📤 Del kode', 2000);
    },
  };

  // Lenke med ?gard=KODE kobler til automatisk
  const fraLenke = renskKode(new URLSearchParams(location.search).get('gard'));
  if (fraLenke && fraLenke !== kode) {
    history.replaceState(null, '', location.pathname);
    window.synk.koble(fraLenke);
  } else {
    visTilstand(kode);
    if (kode) { status('Kobler til …'); lytt('start'); }
    else status('Synkronisering er av. Oppskriftene lagres bare på denne enheten.');
  }
}
