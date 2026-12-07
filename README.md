# flags

Practise 195 country names using national flags and an unlabelled satellite map. Switch between typing and multiple choice, or use **Reveal letter** for a spelling hint.

## Play locally

With Node.js 22 installed, open Terminal in this extracted folder and run

```sh
npm start
```

Open the address printed in Terminal. The usual address is **http://127.0.0.1:4173**. Press **Ctrl+C** in Terminal to stop the app.

The pre-built app in `dist/` includes React, flags, country boundaries, NASA imagery and the Nunito font. It runs offline without installing packages, signing in or supplying a map key.

If you prefer Python 3, you can serve the same build with `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist` and open the same address.

## Edit the React app

Install the dependencies once, then start the development server with live updates.

```sh
npm ci
npm run dev
```

Edit the React components and styles in `src/`. The flag, map and font assets are in `public/`. After making changes, run `npm run build` to update the copy served by `npm start`.

Country names are matched exactly, including case, punctuation and spacing. **How to play** lists all accepted spellings. The dark theme is the initial default. Your browser remembers any theme change for the local address you use.

## Credits

- Imagery from NASA Blue Marble, with boundaries from Natural Earth.
- Flag artwork from Flagcdn. Country data from [mledoze/countries](https://github.com/mledoze/countries) under the Open Database License.
- Nunito font licence in `public/fonts/nunito-license.txt`.
- React, React DOM and Scheduler licences in `licenses/`.
