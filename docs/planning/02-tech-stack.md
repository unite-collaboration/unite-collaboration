# Tech-Stack-Bewertung

Stand: 22. Dezember 2026. Versionen, Lizenzen und Peer-Abhängigkeiten stammen aus der npm-Registry.
Nichts davon ist unter Last getestet.

| Vorschlag    | Entscheidung               | Kurz                                         |
| ------------ | -------------------------- | -------------------------------------------- |
| NestJS       | Ja                         | Version 12, als modularer Monolith           |
| Postgres     | Ja                         | Auch für Suche, Vektoren und Jobs            |
| Hocuspocus   | Ja, aber nur für Rich Text | Alles andere läuft über den eigenen Sync     |
| Prisma       | Nein, Drizzle 0.45         | Im Vergleich weniger Umwege und viel kleiner |
| shadcn/React | Ja                         | Als Vite-SPA, nicht Next.js                  |
| BlockNote    | Ja                         | Lizenz der XL-Pakete beachten                |

## Realtime: zwei Probleme, zwei Werkzeuge

Die wichtigste Architekturfrage im Projekt.

**Rich Text** (Dokumente, Meeting-Notizen, Beschreibungen): Mehrere tippen im selben Absatz. Dafür sind
Yjs und Hocuspocus richtig. Hocuspocus 4 ist stabil und MIT-lizenziert.

**Strukturierte Daten** (Kanban, Pipeline, Listen): Hier geht es um Filter, Rechte, Relationen und
Auswertungen. Lägen sie in Yjs-Dokumenten, wären SQL-Abfragen, Rechte pro Datensatz und Forecasts
schwierig. Postgres bleibt die Wahrheit, Änderungen werden an die Clients verteilt.

### Sync: vier Varianten im Vergleich

Alles muss offline gehen, auch das Schreiben. Damit scheidet Zero aus: Es kennt
[keine Offline-Schreibzugriffe](https://zero.rocicorp.dev/docs/offline). Die übrigen Varianten liefen
in echtem Chromium gegen echtes Postgres, mit einem Proxy, der Verbindungen kappt und Antworten
verschluckt. Zehn feste Szenarien, dazu zwei Tabs und ein Chaos-Lauf: drei Clients, 300 zufällige
Aktionen, Abbrüche und Abstürze.

| Variante                        | Zehn Szenarien                           | Chaos-Lauf                                      | Zusätzlicher Dienst               |
| ------------------------------- | ---------------------------------------- | ----------------------------------------------- | --------------------------------- |
| **Eigener Sync** (IndexedDB)    | Bestanden                                | Bestanden, sechs Läufe                          | Keiner                            |
| **PowerSync 2.7**               | Bestanden                                | Bestanden, ein Lauf                             | Ja, rund 324 MB RAM und eigene DB |
| **RxDB 17**                     | Bestanden                                | Gleicher Endstand, aber Zwischenschritte fehlen | Keiner                            |
| **TanStack DB** (Release Cand.) | 500 Offline-Änderungen nicht rechtzeitig | Nicht zu Ende gelaufen                          | Keiner                            |

**Entscheidung: eigener Sync.** Er kennt jede einzelne Änderung statt nur den Endstand (das braucht die
Versionierung), kommt ohne weiteren Dienst aus und ist klein genug, um ihn ganz zu verstehen. PowerSync
ist der Plan B.

Zur Einordnung: Variante und Szenarien stammen vom selben Entwickler, das begünstigt die eigene Lösung.
Bei RxDB haben wir die Ursache der fehlenden Schritte vermutet (Anlegen und Löschen werden offline
zusammengefasst), aber nicht nachgewiesen. Electric wurde nicht getestet.

Wie der Sync funktioniert, steht in der [Dokumentation](../../apps/docs/src/content/docs/sync.md).

## ORM: Drizzle

Dieselbe Kern-Transaktion, Volltextsuche, Vektorsuche und Migration in vier Varianten:

| Variante           | Pro Transaktion | `node_modules` | Bemerkung                                                          |
| ------------------ | --------------- | -------------- | ------------------------------------------------------------------ |
| **Drizzle 0.45.4** | 5,5 ms          | 87 MB          | Stabil, Migrationen aus dem Schema                                 |
| Drizzle 1.0-rc.6   | 4,4 ms          | 58 MB          | Noch Release Candidate                                             |
| Kysely 0.29        | 4,7 ms          | 56 MB          | Schema und Migrationen von Hand                                    |
| Prisma 7.10.1      | 6,5 ms          | 364 MB         | Rohes SQL für Volltext, Vektoren und Updates mit Sequenz notwendig |

Alle funktionierten. Die Zeiten liegen so nah beieinander, dass sie nicht den Ausschlag geben.
**Entscheidung: Drizzle 0.45**, Umstieg auf 1.0, sobald es stabil ist.

## BlockNote

Kommentare gehören zum [MPL-Kern](https://www.blocknotejs.org/docs/features/collaboration/comments).
Zwei Einschränkungen:

- **Mehrspaltigkeit, AI und Export** (`xl-*`) stehen unter GPL-3.0 oder kommerzieller Lizenz.
- **Vorschlagsmodus und Versionsverlauf** brauchen Yjs 14, Hocuspocus verlangt Yjs 13. Beides zusammen
  geht heute nicht. Dass Agents Änderungen als Vorschlag einreichen, lösen wir anfangs anders, etwa
  mit einer Kopie des Dokuments und Vergleichsansicht.

## Weitere Bausteine

- **Auth:** vorerst ein Zugangstoken pro Person und Agent, auf der Kommandozeile angelegt. Better Auth
  (MIT) bleibt der Kandidat, sobald Passkeys oder Social Login gebraucht werden.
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

**Entscheidung: AGPL-3.0 für alles.** Der Vergleich dazu:

|                                                                                     | MIT    | AGPL-3.0                                  |
| ----------------------------------------------------------------------------------- | ------ | ----------------------------------------- |
| Code aus [FluidVoice](https://github.com/altic-dev/FluidVoice) (GPL-3.0) übernehmen | Nein   | Ja, in der Mac-App                        |
| BlockNote-XL-Pakete ohne Kauflizenz                                                 | Nein   | Ja                                        |
| Code aus Twenty oder Plane übernehmen                                               | Nein   | Ja, außer kommerziell lizenzierte Dateien |
| Andere dürfen geschlossene SaaS-Forks betreiben                                     | Ja     | Nein, Änderungen müssen offen sein        |
| Hürde für Firmen                                                                    | Gering | Höher, manche verbieten AGPL              |

„Nein“ heißt: Das Gesamtwerk ließe sich dann nicht mehr als MIT weitergeben.

- **Erlaubt:** nutzen, ändern, selbst hosten, damit Geld verdienen.
- **Pflicht:** Wer eine geänderte Version weitergibt oder anderen über das Netz anbietet, muss diesen
  Nutzern den Quellcode unter AGPL anbieten.

Zwei Punkte brauchen juristischen Rat, sobald sie relevant werden:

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
