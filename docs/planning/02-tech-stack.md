# Tech-Stack-Bewertung

Stand: 22. Dezember 2026. Versionen, Lizenzen und Peer-Abhängigkeiten stammen aus der npm-Registry.
Nichts davon ist unter Last getestet.

| Vorschlag    | Urteil                     | Kurz                                     |
| ------------ | -------------------------- | ---------------------------------------- |
| NestJS       | Ja                         | Version 12, als modularer Monolith       |
| Postgres     | Ja                         | Auch für Suche, Vektoren und Jobs        |
| Hocuspocus   | Ja, aber nur für Rich Text | Boards und Listen brauchen etwas anderes |
| Prisma       | Eher Drizzle               | Prisma steht mitten in einem Umbruch     |
| shadcn/React | Ja                         | Als Vite-SPA, nicht Next.js              |
| BlockNote    | Ja                         | Lizenz der XL-Pakete beachten            |

## Realtime: zwei Probleme, zwei Werkzeuge

Die wichtigste Architekturfrage im Projekt.

**Rich Text** (Dokumente, Meeting-Notizen, Beschreibungen): Mehrere tippen im selben Absatz. Dafür sind
Yjs und Hocuspocus richtig. Hocuspocus 4 ist stabil und MIT-lizenziert.

**Strukturierte Daten** (Kanban, Pipeline, Listen): Hier geht es um Filter, Rechte, Relationen und
Auswertungen. Lägen sie in Yjs-Dokumenten, wären SQL-Abfragen, Rechte pro Datensatz und Forecasts
schwierig. Postgres bleibt die Wahrheit, Änderungen werden an die Clients verteilt:

| Option                                            | Dafür                                                                                                                        | Dagegen                                                                                                        |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **[Zero](https://zero.rocicorp.dev/docs/status)** | Seit März 2026 allgemein verfügbar, Apache-2.0. Live-Queries und optimistische Updates; Schreiben läuft durch unseren Server | Zusätzlicher Dienst mit SQLite-Replik, [keine Offline-Schreibzugriffe](https://zero.rocicorp.dev/docs/offline) |
| **TanStack Query + Events**                       | Kein Zusatzdienst, gut verstanden                                                                                            | Optimistik, Invalidierung und Konflikte bauen wir selbst                                                       |
| **Electric + TanStack DB**                        | Apache-2.0, nur Lesepfad                                                                                                     | Team seit August 2026 bei Databricks, Tempo laut Berichten gesunken                                            |
| **PowerSync**                                     | Echtes Offline, native SDKs                                                                                                  | Schwergewichtiger                                                                                              |

**Empfehlung:** Zero, aber erst nach einem Prototyp: Kanban-Board mit zwei Clients, Rechten und
Custom Fields. Fällt er durch, nehmen wir TanStack Query mit Events. Ist echtes Offline-Schreiben
Pflicht, scheidet Zero aus.

Präsenz (Cursor, „wer ist hier“) läuft in beiden Fällen über Hocuspocus Awareness.

## ORM: Drizzle statt Prisma

- `npm install prisma` liefert derzeit **8.0.0-rc.45**, einen Release Candidate ohne
  [Kompatibilitätszusage zwischen den Kandidaten](https://www.prisma.io/docs/orm/release-status?view=full).
  Filter in JSON-Spalten fehlen noch, die bräuchten wir für Custom Fields.
- Prisma 7 ist stabil und wird noch 18 Monate nach Erscheinen von 8.0 gepflegt. Wir würden aber auf
  einer API starten, deren Nachfolger schon feststeht.
- Better Auth unterstützt Prisma nur bis Version 7.
- Drizzle liegt näher an SQL und kennt [Row-Level-Security-Policies im Schema](https://orm.drizzle.team/docs/rls).

Der Haken: Auch Drizzle 1.0 ist noch Release Candidate, stabil ist 0.45. Wer Prisma lieber mag, fährt
mit gepinntem Prisma 7 ebenfalls vernünftig.

## BlockNote

Kommentare gehören zum [MPL-Kern](https://www.blocknotejs.org/docs/features/collaboration/comments).
Zwei Einschränkungen:

- **Mehrspaltigkeit, AI und Export** (`xl-*`) stehen unter GPL-3.0 oder kommerzieller Lizenz.
- **Vorschlagsmodus und Versionsverlauf** brauchen Yjs 14, Hocuspocus verlangt Yjs 13. Beides zusammen
  geht heute nicht. Dass Agents Änderungen als Vorschlag einreichen, lösen wir anfangs anders, etwa
  mit einer Kopie des Dokuments und Vergleichsansicht.

## Weitere Bausteine

- **Auth: Better Auth** (MIT). Organisationen, Passkeys und Social Login, selbst gehostet.
- **Hintergrundjobs: pg-boss** (MIT). Läuft auf Postgres, erspart Redis. Redis wird erst nötig, wenn
  Hocuspocus auf mehreren Instanzen läuft.
- **Suche: Postgres-Volltext plus pgvector**, Ergebnisse zusammengeführt. Das Embedding-Modell bleibt
  austauschbar, damit Self-Hoster lokal bleiben können.
- **API-Verträge: Zod** in `packages/contracts`. NestJS 12 validiert solche Schemas direkt.
- **Vite statt Next.js:** Die App liegt hinter dem Login und läuft später in nativen WebViews.
  Server-Rendering brächte wenig. Die Website nutzt Astro.
- **Transkription: [FluidAudio](https://github.com/FluidInference/FluidAudio)** (Apache-2.0) für macOS und
  iOS: Parakeet mit 25 europäischen Sprachen, Sprechertrennung und Stimm-Embeddings für
  Sprecherprofile. Stimmprofile sind heikle personenbezogene Daten: lokal halten, Einwilligung
  einholen, rechtlich prüfen.

## Lizenz

Das Repo steht unter MIT. Das verträgt sich nicht mit allem, was wir verwenden möchten:

|                                                                                     | MIT    | AGPL-3.0                                  |
| ----------------------------------------------------------------------------------- | ------ | ----------------------------------------- |
| Code aus [FluidVoice](https://github.com/altic-dev/FluidVoice) (GPL-3.0) übernehmen | Nein   | Ja, in der Mac-App                        |
| BlockNote-XL-Pakete ohne Kauflizenz                                                 | Nein   | Ja                                        |
| Code aus Twenty oder Plane übernehmen                                               | Nein   | Ja, außer kommerziell lizenzierte Dateien |
| Andere dürfen geschlossene SaaS-Forks betreiben                                     | Ja     | Nein, Änderungen müssen offen sein        |
| Hürde für Firmen                                                                    | Gering | Höher, manche verbieten AGPL              |

„Nein“ heißt: Das Gesamtwerk ließe sich dann nicht mehr als MIT weitergeben.

**Empfehlung: AGPL-3.0 für die Apps, MIT für SDKs und Verträge** (so macht es Twenty). Der Wechsel ist
jetzt trivial und wird mit jedem externen Beitrag schwieriger. Zwei Punkte brauchen juristischen Rat:

- **App Store:** GPL-Code Dritter gilt dort als problematisch. Die iOS-App sollte deshalb nur
  FluidAudio nutzen, keinen FluidVoice-Code.
- **Doppellizenz:** Wer später kommerzielle Lizenzen verkaufen will, braucht von Anfang an eine
  Vereinbarung mit Mitwirkenden (CLA) und darf keinen fremden GPL-Code einbauen.

## Quellen

[Hocuspocus 4](https://tiptap.dev/blog/release-notes/hocuspocus-4-stable-release),
[Zero self-hosten](https://zero.rocicorp.dev/docs/self-host),
[Electric bei Databricks](https://stackmaven.io/news/databricks-acquires-electric/),
[BlockNote-Changelog](https://github.com/TypeCellOS/BlockNote/blob/main/CHANGELOG.md),
[NestJS 12 Migration](https://docs.nestjs.com/migration-guide),
[Twenty-Lizenz](https://github.com/twentyhq/twenty/blob/main/LICENSE).
