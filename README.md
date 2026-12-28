# Book Reading with Agents

A reading app where the book comes first, and AI helps only when you ask.

> Early stage: the design is set and the build is starting. The features below are planned, not finished.

## What it will do

- **Read or listen.** Follow the text yourself or have it read aloud, and switch language without losing your place.
- **Talk about the book.** Mark how far you have read, then ask questions aloud. The AI is given only the text up to your mark, to avoid spoilers.
- **See a scene.** Open a key moment as a short comic from a small mark in the margin.
- **Connect it to the world.** Follow a sourced link when a chapter relates to something real.
- **Remember it.** Answer one question at the end of a chapter, and get a short recap when you return.

## Design rules

1. The page belongs to the book. Everything else stays folded away until you open it.
2. Nothing interrupts you while you read.
3. Nothing should reveal what comes after your mark.

## Planned stack

- Next.js and TypeScript, as a web app designed for iPad first
- [Sarvam AI](https://docs.sarvam.ai) for speech, narration, translation and conversation in Indian languages

## Books and keys

Books and API keys are kept out of this repository. Bring your own book file, and copy `.env.example` to `.env.local` to add your key.
