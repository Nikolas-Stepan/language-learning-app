# ¡Español! — my words

A Spanish practice app for iPhone built on **the words from her own lesson notes**. Lessons use only her words
(longer sentences only use words from that lesson and the ones before). Conversations also use easy new words,
marked ✨ and tappable for the meaning.

Status: live: 14 lessons, 144 words, 281 sentences (102 long ones), 58 conversations (13 easy ones use only her words), 214 easy new words.

## Features
- **Learn**: pick an exercise type (or a mix of everything), then a lesson or Mixed practice. Duolingo-style lessons: multiple choice, match the pairs, put the words in order
  (English → Spanish and Spanish → English), listening, and typed translation.
  Hints (word bank, then reveal the next word), word-by-word correction, accent-tolerant
  checking, small typos accepted with a "watch the spelling" note, live green/orange/red
  feedback on each typed word, and missed questions come back at the end. XP, daily goal and streak.
- **Cards**: flashcards (Spanish ↔ English) with her own notes on the back. Spaced repetition:
  cards you know come back less often.
- **Talk**: 58 situations (restaurant, hotel, taxi, café, train station, market, airport, bakery, museum, a birthday dinner...). The 13 "⭐ Easy" ones at the top use only words from her notes.
  Finished conversations move into a ✅ Completed folder at the top of the page, where they can be replayed.
  Three ways to reply: **Pick** the right one, **Build** it from word tiles, or **Type** it
  yourself, chat-style. In Type mode a wrong reply gets "¿Perdón?" and one more try.
- Tap any Spanish word to see what it means. 🔊 reads Spanish aloud.

## Install on the iPhone
1. Open the site in **Safari**: https://nikolas-stepan.github.io/language-learning-app/
2. Tap **Share**, then **Add to Home Screen**.
3. It opens full-screen like a normal app and works offline. Progress is saved on the phone.

## Add new words (a new notes photo)
1. Put the photo in `words images/`. This folder is git-ignored, so her handwriting stays private.
2. Transcribe it into a new lesson at the end of `lessons` in `data.js`. Add its words,
   short sentences, longer sentences (`long`), and any new forms. You can add conversation lines that use the new words.
3. `node test.cjs`: fails if a lesson sentence uses a word that is not from her notes (or not learned yet, for long sentences), or if a
   conversation uses a word that is neither from her notes nor in `extra` (easy new words with a translation).
4. Commit and push. GitHub Pages updates, and the app picks up the change the next time she opens it online.

## Dev
- No build step. Run it locally with `python -m http.server 5173` and open http://localhost:5173
- Files: `index.html`, `styles.css`, `app.js` (screens and exercises), `check.js` (answer checking),
  `data.js` (all content), `sw.js` (offline), `test.cjs` (tests).
