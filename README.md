# Arfa Cut Web Clone

A faithful, mobile-first front-end clone of the Arfa Cut web app (`arfacut.app`), rebuilt from scratch with React + Vite + Tailwind CSS.

## Screens
- **Home** (`/`) — brand header, primary cards (Editing / Prompt / Open the sample), secondary rows, resource grid, support banner.
- **Editor** (`Editing`) — toolbar, preview stage with resizable height, transport controls, Timeline / Code / Assets tabs, recipe apply, undo/redo, save/open, export sheet.
- **Get Prompt & Code** (`Prompt`) — transcript input, upload, transcribe, ratio & frame-rate pickers, facecam switch, prompt generation.
- **Your subscription** (`Subscription`) — plan card, renew, sign out, back to editor.
- **Bottom sheets** — tutorial, guide, version, support, old version, how it works, about transcript, keyboard shortcuts, account, get the app.

All screens are fully interactive with mock data; there is no backend.

## Tech Stack
- **React 19** + **Vite**
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Material Design Icons** (bundled locally in `public/mdi`, same icon set the original uses)

## Project Structure
- `ANALYSIS.md` — layout, colour, typography and network analysis of the original site
- `src/App.jsx` — screen router + global bottom sheets
- `src/components/HomeScreen.jsx` — home screen
- `src/components/EditorScreen.jsx` — editor with timeline / code / assets
- `src/components/PromptScreen.jsx` — Get Prompt & Code screen
- `src/components/SubscribeScreen.jsx` — subscription screen
- `src/components/Sheet.jsx` / `src/components/Mdi.jsx` — bottom sheet and icon helpers
- `src/data/mockData.js` — sample recipe, assets, transcripts, guide text

## Running Locally

> **Note (Android / Termux `/sdcard`):** because `/sdcard` blocks symlinks and native `.node` binaries, dependencies are installed with `pnpm` inside `~/.cache/arfa-cut-env` while all project source stays in `/sdcard/ANTIGEM/arfa-cut`.

```bash
npm run dev      # dev server on http://localhost:5173
npm run build    # production build into dist/
```

## Digital product deployment

- `/` is the one-time product checkout page.
- `/arfacutapp` is the editor app.
- Set `VITE_PRODUCT_WORKER_URL` from `.env.example` to the deployed product Worker URL before building.
- The Worker and D1 setup is documented in `/sdcard/ANTIGEM/ArfaCutWorker/README.md`.

## Notes
- The app is a UI clone for learning; it is not affiliated with the original product.
- Video export is simulated (a progress sheet). The recipe can be saved as a `.txt` file instead.
