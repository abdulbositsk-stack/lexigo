# LexiGo

LexiGo is a vocabulary-quiz app for English teachers (Kids and Teens/Adults modes).
It is a Vue 3 + Vite app with a small serverless backend on Netlify Functions + Netlify Blobs.

## Features

- Classes with rosters, attendance, one random pick per student per day
- Vocabulary Library (group types → units → words), JSON/AI import, PDF/DOCX/TXT packages
- Oral quiz with smart review, timer, hints and Kids/Adult word cards
- Word Battle, progress dashboards, PDF/PNG reports, Telegram sharing and auto-send
- **Accounts:** teachers sign in and their classes, words and results sync across devices
- **Public word lists:** browse official packs (Kids 1, Kids 2) and lists shared by other
  teachers, add them to your Library, and publish your own

## Run locally

```bash
npm install
npm run dev      # app + the /api functions (file-backed store in .netlify-dev/)
npm test         # unit + API tests
npm run build
```

`npm run dev` serves the Netlify Functions through a small Vite middleware
(`vite.config.js`), so no Netlify CLI is needed for local work.

## Deploy (Netlify)

Set these environment variables on the site, then deploy:

| Variable | Purpose |
|---|---|
| `LEXIGO_SESSION_SECRET` | Long random string that signs login cookies (required for accounts) |
| `LEXIGO_TELEGRAM_ENCRYPTION_KEY` | Encrypts saved Telegram bot tokens (see `docs/auto-bot-setup.md`) |

## Project layout

- `src/views` – one view per screen (routes in `src/router/index.js`)
- `src/stores` – workspace document (all teacher data), session/auth, sync, prefs
- `src/lib` – pure logic (smart review, progress, reports, importers, audio…)
- `src/styles` – the original LexiGo stylesheets
- `netlify/functions` – `auth`, `workspace`, `lists`, `auto-telegram`
- `public/word-bank` – official word packs (served as official public lists)
- `legacy/` – the original single-file app, kept for reference

Data saved by the old single-file version in the same browser is imported automatically
the first time the new app opens.
