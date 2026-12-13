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
- Never introduce Spanish words that are not in her notes. `node test.cjs` enforces this for every
  sentence, alternative, wrong option and conversation line.
- When the user gives a new notes photo: read it, add a new lesson at the end of `DATA.lessons`
  in `data.js` (words / sentences / forms), optionally extend `dialogues`, run the test, commit, push.
- Use correct Spanish spelling even where her notes misspell (Quanto → Cuánto, aqua → agua,
  una mapa → un mapa), and keep her own grammar notes as the `note` field.

## Stack & conventions
Static PWA, vanilla JS, no build, no dependencies. Hosted on GitHub Pages
(Nikolas-Stepan/language-learning-app, main branch root). `sw.js` is network-first, so a push
reaches her phone the next time she opens the app online. Progress is kept in localStorage.

## Commands
- Test: `node test.cjs`
- Run locally: `python -m http.server 5173` (or the "app" config in .claude/launch.json)
