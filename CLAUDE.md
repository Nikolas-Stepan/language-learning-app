# iPhone Spanish App

## Goal
Spanish practice PWA for Nikolas's girlfriend, trained ONLY on the vocabulary in her handwritten
lesson notes (photos in `words images/`, git-ignored). Flashcards, conversations, word-order and
translation exercises with hints and correction.

## Working agreements
- Plans live in .claude/plans/ — check for an approved plan before implementing.
- Run /ultra-review before calling any milestone done.
- Update the Obsidian vault project note (projects/iphone-spanish-app/_project.md) when state changes.

## Content rule (most important)
- Lessons (flashcards, `sentences` and the longer `long` sentences) use ONLY words from her notes.
  A `long` sentence only uses words from its own lesson and earlier ones (user decision 2026-12-17).
- Since 2026-12-14 the user allows EASY new words in conversations. Every such word must be in `DATA.extra` with a translation (tappable, marked as new
  in the app). `node test.cjs` fails on any Spanish word that is in neither her notes nor `extra`.
- Conversations marked `easy: true` (shown first, "⭐ Easy") use ONLY words from her notes, like lessons (user decision 2026-12-17).
  `node test.cjs` enforces this. Note: sí, hola, gracias are NOT in her notes.
- Her name is Karolina; the boyfriend character is "Mi amor Nikolas" (plain "Nikolas" in lessons, since "amor" isn't in her notes).
- Conversations must make sense: each reply has to answer the line before it. Give typed replies
  every normal alternative (`alt`), and never use valid Spanish as a `wrong` option.
- When the user gives a new notes photo: read it, add a new lesson at the end of `DATA.lessons`
  in `data.js` (words / sentences / long / forms), optionally extend `dialogues`, run the test, commit, push.
- Use correct Spanish spelling even where her notes misspell (Quanto → Cuánto, aqua → agua,
  una mapa → un mapa), and keep her own grammar notes as the `note` field.

## Stack & conventions
Static PWA, vanilla JS, no build, no dependencies. Hosted on GitHub Pages
(Nikolas-Stepan/language-learning-app, main branch root). `sw.js` is network-first, so a push
reaches her phone the next time she opens the app online. Progress is kept in localStorage.

## Commands
- Test: `node test.cjs`
- Run locally: `python -m http.server 5173` (or the "app" config in .claude/launch.json)
