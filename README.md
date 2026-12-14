# Komponent-bibliotek

> **Til AI'er:** alle komponenter står i [`komponenter.json`](komponenter.json) i dette repo (rå fil: https://raw.githubusercontent.com/Marius-Bjerregaard/komponent-shop/main/komponenter.json). Hver linje er én komponent med `cabinet`, `row` (række fra toppen) og `col` (skuffe fra venstre). Reolerne står under `cabinets`. En flad version med placering i klar tekst ligger på https://marius-bjerregaard.github.io/komponent-shop/komponenter.json

Søgbart bibliotek over komponenterne i reolerne, delt i **serier** → **funktioner**. Kan lægges på hjemskærmen på iPhone/iPad (Del → Føj til hjemmeskærm).

## Hovedsiden: GitHub Pages
Siden ligger på **https://marius-bjerregaard.github.io/komponent-shop/** og bygges ud fra `komponenter.json` i dette repo. Den virker uden server, database eller eget domæne.

### Hent alle komponenter (fx til en AI)
- https://marius-bjerregaard.github.io/komponent-shop/llms.txt beskriver filerne
- https://marius-bjerregaard.github.io/komponent-shop/komponenter.json har hele listen i én fil med placering i klar tekst
- https://marius-bjerregaard.github.io/komponent-shop/komponenter.csv har det samme som CSV

Filerne laves automatisk ud fra `komponenter.json` i repoet, hver gang siden bygges.

### Ret komponenter
Alle data ligger i `komponenter.json`, én komponent pr. linje:
```json
{"id":330,"part":"LM7805","series":"regulators","function":"Positive regulatorer","description":"5V 1,5A spændingsregulator","cabinet":"tom-top","row":1,"col":4,"location":"","quantity":null,"notes":"","datasheet":""}
```
- Ny komponent: tilføj en linje med et nyt, unikt `id` (højeste + 1).
- Flyt: ret `cabinet`, `row` og `col` (række/skuffe fra øverst/venstre, 1-baseret). Skuffen skal være tom.
- `datasheet`: valgfrit https-link; ellers bruges `datablade.json`.

Arbejdsgang: lav en branch, ret filen, og åbn en pull request. GitHub tjekker automatisk, at filen hænger sammen (ukendte serier/reoler, optagne skuffer, dubletter). Når den merges til `main`, er siden opdateret efter ca. et minut. Lokalt kan du tjekke med `npm run tjek` (bygger til `dist/`).

## Kør med server (Cloudflare eller Docker)
Server-udgaven har samme side plus REST-API og MCP, så Claude kan rette direkte. Den har sin egen database og synkroniserer ikke med `komponenter.json`.

### Cloudflare
Siden, REST-API'et og MCP-serveren kører som én Cloudflare Worker (`src/worker.js`). Databasen ligger i et Durable Object med egen SQLite, og der er ingen hjemmeserver eller tunnel. Gratis-planen er nok.

Første gang:
1. Opret en gratis konto på cloudflare.com.
2. `npm install`, derefter `npx wrangler login` (åbner browseren).
3. `npm run deploy`. Første gang skal du vælge et `workers.dev`-subdomæne. Adressen bliver `https://komponent-shop.<subdomæne>.workers.dev`.
4. `npx wrangler secret put API_TOKEN` og indsæt en lang hemmelig streng (fx fra `openssl rand -hex 32`). Uden token er alt, der skriver, låst.
5. Flyt data fra hjemmeserveren: `API_TOKEN=<token> npm run flyt-data -- <gammel-url> <ny-url>`. `<gammel-url>` kan også være en `db.json`-fil (`docker cp komponenter:/data/db.json .`). Den nye database overskrives, den gamle røres ikke.
6. Peg Claude på den nye MCP (se nedenfor) og sluk derefter stakken i Dockge og tunnelen.

Opdatering: `npm run deploy`, eller forbind repoet under Cloudflare → Workers → komponent-shop → Settings → Builds, så deployes `main` automatisk ved push. Data bevares ved deploy.

Backup: `curl -H "Authorization: Bearer <token>" <url>/api/export > backup.json`. Gendan med `npm run flyt-data -- backup.json <url>`.

Lokalt: læg `API_TOKEN=noget` i `.dev.vars` og kør `npm run dev` (http://localhost:8787).

## Kør i Dockge
1. Push repo til GitHub → Actions bygger `ghcr.io/<bruger>/komponent-shop:latest` (sæt pakken til *public* under GitHub → Packages, eller log Docker ind på ghcr).
2. Dockge → **+ Compose** → indsæt `compose.yaml`, ret `OWNER` og `API_TOKEN` → Deploy.
3. Opdatering: tryk **Update** i Dockge (henter nyt image). Data ligger i volumen `komponent-data` og bevares.

## Tilføj komponenter uden at opdatere siden (MCP)
Endpoint: `https://komponent-shop.<subdomæne>.workers.dev/mcp` på Cloudflare, eller `http://<server>:3000/mcp` i Docker (Streamable HTTP), header `Authorization: Bearer <API_TOKEN>`.

```bash
claude mcp add --transport http komponenter https://komponent-shop.SUBDOMÆNE.workers.dev/mcp --header "Authorization: Bearer DIN_TOKEN"
```
Værktøjer: `search_components`, `list_series`, `add_component`, `add_components`, `update_component`, `delete_component`, `add_series`, `list_cabinets`, `get_cabinet`, `set_cabinet`, `list_shelves`.

## Reol-modellen
Forsiden er en virtuel model af væggen. Hver reol (`cabinet`) har en kolonne `x` (0 = længst til venstre), `y` (0 = øverst, 1 = nederst) og et gitter af skuffer. En komponent ligger i `cabinet` + `row` (fra toppen) + `col` (fra venstre), begge 1-baserede. Skuffer uden komponent vises som tomme. Nye reoler oprettes med `set_cabinet`, og komponenter flyttes med `update_component`.

REST: `GET /api/components?q=&series=&function=`, `POST/PATCH/DELETE` kræver token. `GET /api/export` og `PUT /api/import` (hele databasen) kræver også token.

## Kode
`core.js` er al logikken (datamodel, søgning, MCP, REST) og bruges af både `server.js` (Node/Docker) og `src/worker.js` (Cloudflare).

## Datablade
Datablade (og senere footprints) ligger i repoet [komponent-datablade](https://github.com/Marius-Bjerregaard/komponent-datablade) og hentes direkte fra GitHub Pages. `datablade.json` her er partnummer → links og laves med `npm run opdater-datablade`, når der er kommet nye datablade i det repo. Et link sat direkte på en komponent (`datasheet` via `update_component`) vinder; en tom streng går tilbage til listen. Uden datablad vises et Google-søgelink.

## Reolbilleder
Billederne i `billeder/` hedder `NN - Indhold.heic`. Nummeret følger reolernes rækkefølge (venstre mod højre, øverst før nederst). Ret det efter behov, kør `./sync-billeder.sh`, commit og push (og `npm run deploy`, hvis Cloudflare ikke deployer automatisk).
