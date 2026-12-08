# flags

Learn 195 countries using flags, satellite locations, country outlines and reverse flag questions. Regional, adaptive, exam, confusion and fixed-length sessions are available. Progress is stored on the device, with JSON export/import in Statistics.

## Development

Requires Node.js 22.

```sh
npm ci
npm run dev
npm test
npm run build
npm start
```

The build includes the app and all country assets. Enable offline practice in How to play on the HTTPS website; offline updates activate when all old app tabs close. Install on iPhone using Share → Add to Home Screen. Browser storage can be cleared by the device; export important progress.

## Architecture

- `src/engine/session.js`: pure quiz state transitions and single-outcome accounting.
- `src/learning.js`: region selection, review scheduling, validation and backups.
- `src/storage/snapshot.js`: atomic versioned session and progress snapshot, with a small separate draft.
- `src/components/` and `src/hooks/`: quiz UI, dialogs and mobile keyboard.
- `scripts/build-offline.mjs`: content-versioned service worker and offline asset inventory.
- GitHub Actions builds once, checks unit tests, runs browser engines in parallel and publishes the tested build only on success.

Legacy practice counts and familiarity are preserved. Retention levels advance only on due, unassisted reviews.

## Credits

NASA Blue Marble satellite imagery, Natural Earth boundaries, Flagcdn artwork, [Countries](https://github.com/mledoze/countries) data (ODbL), Nunito font and React; licences are in the repository.

## Navigation

Practice stays mounted while Explore and Progress use dedicated lazy-loaded screens. Country links use hashes (for example `#explore/gh`) so GitHub Pages can serve them without rewrites.

## Type checks

The core session, geographic fit and storage modules use strict TypeScript; CI checks them using TypeScript 5.9.3. The remaining UI and learning scheduler are JavaScript. To run the same check locally: `npm exec --yes --package=typescript@5.9.3 -- tsc --project tsconfig.json`.

Run `npm run report:assets` after a build to measure raw, gzip and Brotli asset sizes before making fidelity-sensitive image changes.

## Learning insights

Progress offers a ten-country adaptive daily practice shortcut for the selected skill, a regional interactive mastery map, recent daily accuracy and mastery history (UTC), and confused-flag comparisons. Finite practice sessions show recorded unassisted accuracy and missed/assisted countries. Existing backups remain compatible; historical data begins with new completed rounds and retains the most recent 366 active days per skill. The game primitives and retention/history accounting are also strictly typed; UI migration remains incremental.

Daily practice is available on the practice screen and can be paused and resumed on the same device. Completed sessions can replay exactly the missed or assisted questions. Feedback uses the original clue type. “Find it on the map” uses selectable regional boundaries and larger markers for small countries.

“Challenge someone” creates a portable ten-country quiz. The link captures the country order, clue, answer methods and alternatives. When ten completed questions are available, the invitation also includes the sender’s unassisted score. Each recipient gets one attempt per country and can share their own result.

## Progress protection and study

Completed rounds are stored as uniquely identified records in an epoch-scoped local-storage ledger. Concurrent tabs share the learning history without replacing one another's results; each tab retains its own session. Daily, challenge, retry and targeted drills preserve the interrupted session. Reset all data in Statistics starts a new learning epoch and clears sessions, history and settings; the theme and offline files are retained. Study mode displays the flag, map and name without scoring. Mixed mode stores each concrete clue independently, including in challenge links.

## Geography data correction

Australia's outline uses the Natural Earth 1:50m admin-0 country feature selected by `ADM0_A3=AUS` (not a last-write-wins ISO code lookup). Source: https://github.com/nvkelso/natural-earth-vector/blob/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_50m_admin_0_countries.geojson (public domain). The mainland centroid is computed from the largest polygon; the boundary includes Tasmania and the islands in the Australia feature. The geography-data unit tests check every country outline and reject major area anomalies.

### Progressive learning and world location

Choose Progressive learning in Clues to progress independently for each country from flag/map recognition to typed recall, single clues and regional/world map selection. One unassisted retained success per prerequisite unlocks the next stage; spaced due reviews still take precedence and errors can return a country to an earlier stage. Mixed clues also includes reverse flag recognition. World map guessing is a separate skill from regional guessing. Distance feedback uses the dataset's representative country points, not distances between borders. New mixed/progressive challenge links use format 3 and older links remain readable. Pair drills use the confused skill and include the other country among the choices.

### Flag facts

After a correct answer, the feedback card shows the flag and a sourced educational entry. Each of the 195 countries has six entries: symbolism, historical context, design details, capital, area and geography. The additional country entries use the Countries reference dataset (ODbL), with contextual wording for geographic and capital edge cases. The next correct answer for that country advances its own local rotation; Another fact allows reading the remaining entries immediately. The rotation is local to the device, works offline, and is cleared with Reset all data. Source links are assigned per entry. Exam mode does not display facts until completion. The content references the archived CIA World Factbook, a referenced flag-adoption chronology, and additional national sources where applicable.

## Games

Games are optional independently saved challenges that leave the regular practice session and learning statistics unchanged. Spot the difference presents ten distinct pairs of similar flags with immediate visual comparison and explanations. Around the world is a 195-country flag recall challenge with typed or multiple-choice answers; correct answers colour the map and errors or skips return to the end of the queue. Both can be resumed after navigation or reload on the same device. Reset all data also clears game progress.
