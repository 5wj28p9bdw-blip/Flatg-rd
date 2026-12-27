// Backup: fil med alle dataene, og automatiske kopier på enheten (én om dagen, og før data byttes ut).
// Kopiene ligger i IndexedDB, ikke localStorage, så de aldri tar plassen fra selve dataene.
const BACKUP_GRUNN = { dag: 'Daglig kopi', kobling: 'Før tilkobling til gårdskode', gjenoppretting: 'Før gjenoppretting' };
const MAKS_DAGLIGE = 14, MAKS_ANDRE = 6;

const backupLager = new Promise((ok, feil) => {
  const r = indexedDB.open('forblanding_backup', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kopier', { keyPath: 'id', autoIncrement: true });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => feil(r.error);
});
backupLager.catch(() => {});
async function medKopier(modus, fn) {
  const db = await backupLager;
  return new Promise((ok, feil) => {
    const t = db.transaction('kopier', modus), svar = fn(t.objectStore('kopier'));
    t.oncomplete = () => ok(svar?.result);
    t.onerror = t.onabort = () => feil(t.error);
  });
}
const alleKopier = async () => (await medKopier('readonly', s => s.getAll())).reverse();   // nyeste først
const backupData = () => JSON.stringify({ resepter: data.resepter, lager: data.lager, logg: data.logg, prover: data.prover });

let backupKø = Promise.resolve();
// Gir true når dataene er trygt kopiert. Dataene leses med en gang, selv om lagringen må vente på tur.
function taBackup(grunn) {
  const json = backupData(), tid = new Date().toISOString();
  const jobb = backupKø.then(async () => {
    const kopier = await alleKopier();
    if (grunn === 'dag' && kopier.some(k => k.grunn === 'dag' && dagStr(new Date(k.tid)) === iDag())) return true;
    if (kopier[0]?.json === json) return true;   // ikke noe nytt siden sist
    const gamle = [...kopier.filter(k => k.grunn === 'dag').slice(MAKS_DAGLIGE - (grunn === 'dag')), ...kopier.filter(k => k.grunn !== 'dag').slice(MAKS_ANDRE - (grunn !== 'dag'))];
    await medKopier('readwrite', s => { s.add({ tid, grunn, json }); gamle.forEach(k => s.delete(k.id)); });
    return true;
  }).catch(() => false);
  backupKø = jobb;
  const ferdig = Promise.race([jobb, new Promise(r => setTimeout(r, 4000, false))]);
  ferdig.then(visBackup);
  return ferdig;
}

const backupTid = iso => `${visDato(dagStr(new Date(iso)))} kl. ${new Date(iso).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })}`;
const antallAv = (n, en, flere) => `${n} ${n === 1 ? en : flere}`;
function backupInnhold(d) {
  const dyr = ['_melking', '_fjøs', '_fjøsEnde', '_kalvebokser'].flatMap(n => d.lager[n]?.kuer || []).filter(k => k.navn || k.nr).length;
  return [antallAv(d.resepter.length, 'oppskrift', 'oppskrifter'), `${dyr} dyr med navn eller nummer`, antallAv(d.logg.length, 'linje i loggen', 'linjer i loggen')].join(', ');
}
async function visBackup() {
  const sist = lesLokalt('forblanding_backup_fil');
  $('backupSist').textContent = sist ? `Sist lagret til fil fra denne enheten: ${backupTid(sist)}.` : 'Det er ikke lagret noen backupfil fra denne enheten ennå.';
  let kopier;
  try { kopier = await alleKopier(); } catch { $('backupListe').innerHTML = '<li>Denne enheten kan ikke ta automatiske kopier. Lagre til fil i stedet.</li>'; return; }
  $('backupAntall').textContent = kopier.length;
  $('backupListe').innerHTML = kopier.map(k => `<li><span>${backupTid(k.tid)}<small>${BACKUP_GRUNN[k.grunn] || ''}</small></span><button class="sek" data-kopi="${k.id}">Hent tilbake</button></li>`).join('') || '<li>Ingen kopier ennå.</li>';
}

// ---------- Til fil ----------
$('backupLagre').onclick = async () => {
  const nå = new Date().toISOString();
  const tekst = JSON.stringify({ app: 'forblanding', format: 1, versjon: VERSJON, laget: nå, data: JSON.parse(backupData()) });
  const fil = new File([tekst], `forblanding-backup-${iDag()}.json`, { type: 'application/json' });
  // På telefon: delemenyen, så man kan velge Filer, Disk eller e-post. Ellers vanlig nedlasting.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [fil] })) {
    try { await navigator.share({ files: [fil] }); } catch (e) { if (e.name === 'AbortError') return; lastNedBackup(fil); }
  } else lastNedBackup(fil);
  skrivLokalt('forblanding_backup_fil', nå);
  kortMelding('backupMelding', '✓ Backupfilen er laget. Sjekk at den ligger der du ville ha den.', 8000);
  visBackup();
};
function lastNedBackup(fil) {
  const url = URL.createObjectURL(fil), a = Object.assign(document.createElement('a'), { href: url, download: fil.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---------- Hent tilbake ----------
const erObjekt = x => !!x && typeof x === 'object' && !Array.isArray(x);
function lesBackup(d) {
  if (!erObjekt(d) || !Array.isArray(d.resepter) || !d.resepter.length || !d.resepter.every(erObjekt)) return null;
  const { resepter, lager = {}, logg = [], prover = [] } = d;
  return erObjekt(lager) && Array.isArray(logg) && Array.isArray(prover) ? { resepter, lager, logg, prover } : null;
}
$('backupVelg').onclick = () => $('backupFil').click();
$('backupFil').onchange = async e => {
  const fil = e.target.files[0];
  e.target.value = '';
  if (!fil) return;
  let b = null;
  try { b = JSON.parse(await fil.text()); } catch {}
  const d = b?.app === 'forblanding' ? lesBackup(b.data) : null;
  if (!d) return kortMelding('backupMelding', 'Dette er ikke en backupfil fra denne appen. Ingenting er endret.', 8000);
  spørGjenopprett(d, isNaN(Date.parse(b.laget)) ? 'ukjent dato' : backupTid(b.laget));
};
$('backupListe').addEventListener('click', async e => {
  const b = e.target.closest('[data-kopi]');
  if (!b) return;
  const k = (await alleKopier()).find(x => x.id === +b.dataset.kopi);
  if (k) spørGjenopprett(lesBackup(JSON.parse(k.json)), backupTid(k.tid));
});
function spørGjenopprett(d, når) {
  $('backupHva').textContent = `Backup fra ${når}: ${backupInnhold(d)}.`;
  $('backupNå').textContent = `Det du har nå: ${backupInnhold(data)}.`;
  $('backupDelt').hidden = $('synkPa').hidden;
  $('backupJa').disabled = false;
  $('backupJa').onclick = async () => {
    $('backupJa').disabled = true;
    const trygt = await taBackup('gjenoppretting');
    $('backupDialog').close();
    if (!trygt) return kortMelding('backupMelding', 'Fikk ikke tatt kopi av det du har nå, så ingenting er endret. Lagre en backupfil først, og prøv igjen.', 10000);
    document.activeElement?.blur();
    window.app.sett(d); lagre();
    kortMelding('backupMelding', `✓ Hentet tilbake backupen fra ${når}. Det du hadde før, ligger øverst i listen under.`, 12000);
    visBackup();
  };
  $('backupDialog').showModal();
}
$('backupNei').onclick = () => $('backupDialog').close();

taBackup('dag');
document.addEventListener('visibilitychange', () => { if (!document.hidden) taBackup('dag'); });
