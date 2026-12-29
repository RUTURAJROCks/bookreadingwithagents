# Book Reading with Agents

A reading app where the book comes first, and AI helps only when you ask.

It opens on the paragraph where you stopped. You can read, listen, switch language without losing your place, and talk about the book without hearing what comes next.

## What works now

- **Your own book.** Open an EPUB, a PDF with selectable text, or a text file. It is read in the browser and stays on your device.
- **The book's own pages.** A PDF keeps its pages and printed numbers, and so does an EPUB that marks them. Other files get full pages of a standard length. Read a single page, or two facing pages like an open book on a wide screen. A page that does not fit the screen scrolls.
- **Listen.** The book is read aloud with the current paragraph highlighted. The page turns at the word where the voice crosses over, even mid-paragraph.
- **Backgrounds.** Snow, spring petals, rain, autumn leaves or a night sky, behind the book and, if you like, drifting faintly over the page.
- **Change language** in the middle of a page: English, Hindi, Marathi, Tamil, Telugu or Gujarati. Narration carries on from the same paragraph.
- **Talk about the book.** Tap the mic and the app draws a "Read till here" line. Confirm it or move it, and only then does the mic open. It knows which chapters you have finished, so you can ask for a summary of one.
- **Remember it.** At the end of a chapter you can answer one spoken question. The app says what you missed and opens the passage.

Planned next: comics for key scenes, and sourced links to the real world.

## How it avoids spoilers

1. The line is a filter, not a request. Text after it is never sent, so the AI cannot quote it. See `lib/gate.ts`.
2. The AI is told to use only those pages, and is not told the book's title.
3. A second model scores each answer against the same pages. An answer that looks ahead, is not supported, or could not be checked is not shown.
4. If you move the line back, earlier answers given beyond it are left out of the conversation.

A well-known book can still be recognised from its text, which is why step 3 exists. It is a strong filter, not a guarantee.

## Sarvam models

| Job | Model |
|---|---|
| Translate the book, keeping names consistent | `sarvam-105b` |
| Read aloud, in one voice | `bulbul:v3` |
| Hear your question, in mixed languages | `saaras:v4` |
| Write the chapter question | `sarvam-105b` |
| Talk about the book, and respond to your answer | `sarvam-105b-conversations` |
| Check for spoilers, and judge your answer | `sarvam-prism` |

Translations and sound are stored on the device, so nothing is paid for twice.

## Run it

You need Node 20.9 or later and a [Sarvam API key](https://docs.sarvam.ai).

```sh
npm install
cp .env.example .env.local   # then add your Sarvam key
npm run dev
```

Open http://localhost:3000. The reader works without a key; listening, translation and talking need one.

To try it on an iPad on the same Wi-Fi, the mic needs https: run `npm run dev -- --experimental-https -H 0.0.0.0` and open `https://<your computer's address>:3000`.

```sh
npm test                 # the spoiler gate, book import and text handling
npm run check:sarvam     # the same check as /check, from a terminal
```

## Put it online with Vercel

1. In Vercel, choose **Add New > Project** and import this repository. Keep the detected Next.js settings.
2. Before deploying, add two environment variables:
   - `SARVAM_API_KEY`: your Sarvam key.
   - `ACCESS_CODE`: a code you make up, at least 8 characters. Listening, translation and talking ask for it once on each device, so a stranger with the link cannot spend your credit. Without it, a hosted copy refuses those features.
3. Deploy. If you change a variable later, redeploy for it to take effect.

Then open `/check` on the site to try every Sarvam service with your own book, from the browser.

## Privacy

Books and keys are kept out of this repository. The key stays on the server. The parts of a book being translated, read aloud or discussed are sent to Sarvam; the book file is not.
