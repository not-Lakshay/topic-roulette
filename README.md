# Topic Roulette

Spin, get a topic, talk about it. Made for those reels where someone spins for a random topic and speaks on it.
It also spins for code, learning, DSA, system design, challenges and interview questions.
Live at [topicwheel.vercel.app](https://topicwheel.vercel.app).

![A bar set to Speak, above a big yellow cloth label with today's topic, hanging on threads](docs/spun.jpg)

There are two looks, and they share the same topics, history and streaks:

- **New (Spun).** Scroll the bar to choose what the spin is for; it shows one name at a time. Spinning twists loose threads until one topic lands. Practising it weaves a row into a cloth that stays, in the shape of your voice. It listens, tells you honestly how the talk went, and brings back what you skipped.
- **Basic.** The original [slot-reel page](docs/screenshot.jpg). Switch in Settings, or open `/look/basic` and `/look/new`.

Next.js (App Router), Auth.js Google sign-in, Neon Postgres for synced state. No UI or graphics libraries.

## Local

```
npm install
npm run dev        # http://localhost:3000, works signed out without any keys
npm run check      # topics, picker, streaks and speech review rules
```

To sign in locally, copy `.env.example` to `.env.local` and fill it in. Use a [Neon branch](https://neon.com/docs/introduction/branching) for `DATABASE_URL`, not the live database.

Pushes to `main` deploy to production automatically, and any other pushed branch gets a preview link.

## Where things are

| | |
|---|---|
| `public/topics.js` | Every topic, and the maker that puts new ones together each week |
| `public/sync.js` | Saved data, account syncing, days and streaks, for both looks |
| `public/app.html`, `app/(basic)` | The basic look |
| `app/(spun)` | The new look, one folder per page |
| `lib/pick.ts` | Which topic comes next, and why |
| `lib/review.ts` | Feedback on a talk, follow-up questions, missed design parts |
| `lib/loom.ts`, `lib/draft.ts` | The threads and the cloth |
| `lib/talk.ts`, `lib/recs.ts` | Microphone, speech to text, recordings (kept on the device) |
