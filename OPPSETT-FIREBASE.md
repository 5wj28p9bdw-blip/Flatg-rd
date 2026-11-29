# Oppsett av synkronisering (Firebase)

Appen bruker Google Firebase (gratis «Spark»-plan, trenger ikke betalingskort) for å dele
oppskriftene mellom enheter.

1. Gå til https://console.firebase.google.com og logg inn med en Google-konto.
2. **Opprett prosjekt** – f.eks. navnet `flatgard-for`. Google Analytics kan slås av.
3. I menyen: **Build → Firestore Database → Create database**.
   - Plassering: velg en i Europa (f.eks. `eur3` eller `europe-north1`).
   - Start i **production mode**.
4. Gå til fanen **Rules**, slett alt som står der, lim inn innholdet fra
   [`firestore.rules`](firestore.rules) og trykk **Publish**.
5. Trykk tannhjulet → **Project settings** → under «Your apps» trykk **`</>`** (Web).
   Gi appen et navn (f.eks. `Fôrblanding`), ikke kryss av for Hosting, trykk **Register app**.
6. Kopier `firebaseConfig`-blokken som vises (apiKey, authDomain, projectId …).
   Lim den inn i [`firebase-config.js`](firebase-config.js) i stedet for `null`
   (eller send den til Claude, som gjør det for deg).

Verdiene i `firebaseConfig` er ikke hemmelige – det er sikkerhetsreglene som bestemmer hva
som er lov. Med reglene over kan bare den som kjenner gårdskoden (16 tilfeldige tegn) lese
og endre oppskriftene, og ingen kan liste opp eller slette data.

## Oppdatere reglene

Når appen får nye ting som skal synkroniseres (f.eks. fôrlager og logg), må reglene i
Firebase oppdateres: **Firestore Database → Rules**, lim inn nytt innhold fra
[`firestore.rules`](firestore.rules) og trykk **Publish**. Fram til da synkroniseres bare
oppskriftene, og appen sier fra om det.

## Bruk

- Enhet 1: **Synkronisering → Slå på synkronisering**. Du får en gårdskode.
- Enhet 2: skriv inn koden under **Koble til** (eller trykk **Del kode** og åpne lenken).
- På iPhone: skriv inn koden *inne i appen* på hjemskjermen – den har egen lagring, atskilt fra Safari.
