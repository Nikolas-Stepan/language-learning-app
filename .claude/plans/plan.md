# Plan — iPhone Spanish App (2026-12-13)

## Decision: PWA, not native
Dev machine is Windows; a native iOS app needs a Mac + Xcode + Apple developer account.
A static PWA installed via Safari "Add to Home Screen" gives a full-screen, offline app
icon on her iPhone with zero cost. Hosted on GitHub Pages from this repo.

## Content rule
Only words from her note photos. All content lives in `data.js`:
- `lessons[]` — one per notebook lesson: `words` [es, en, note], `sentences` [es, en, ...altEs],
  `forms` (inflections that appear in her example sentences, e.g. "plátanos").
- `dialogues[]` — scripted conversations (npc lines, your replies, comprehension quizzes).
- `node test.cjs` fails if any Spanish token in sentences/dialogues is not a headword, form,
  number or name from her notes.

## Features
1. Learn — Duolingo-style session per lesson (or mixed): multiple choice, match pairs,
   word-order tiles (EN→ES), tiles ES→EN, listening tiles, typed translation.
   Hints (word bank → reveal next word), word-level correction diff, accent-tolerant
   checking, missed exercises retried at the end, XP + daily goal + streak.
2. Cards — flashcards ES↔EN with her notes on the back, Leitner spaced repetition.
3. Talk — 7 scenarios (restaurant, hotel, taxi, directions, car hire, shop, plans):
   choose replies or (hard mode) build them with tiles; comprehension quizzes.
Tap any Spanish word for its meaning; 🔊 via speechSynthesis (es-ES).

## Files
index.html, styles.css, app.js, check.js, data.js, sw.js, manifest.webmanifest, icon.png, test.cjs

## Adding a new notes photo later
Transcribe it into a new lesson object at the end of `lessons`, add sentences/dialogue lines,
run `node test.cjs`, commit, push — Pages redeploys and the app picks it up (network-first SW).
