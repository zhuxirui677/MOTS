# MOTS — Memory of the Soul

A minimal full-stack demo: **five survey fields** → one **Gemini** call returns a **letter** + **persona JSON** + **opening line** → **multi-turn chat** with the same persona via `systemInstruction` and stored history (Express + Prisma + PostgreSQL).

**Voice UI (browser-only):** Five **speaking-style presets** (rate/pitch + OS voice slots) power **read-aloud** for the letter and each reply, optional **auto-read** for new AI messages, and **mic input** via the Web Speech API (English or Chinese—suited to casual or mixed speech). This mirrors “AI that speaks + listens” product patterns (e.g. [小红书 · 粒子日记本 / Gemini 语音向体验](http://xhslink.com/o/3qZyzXKmhIm)) without adding Gemini TTS billing—use **HTTPS** (or `localhost`) so the mic works in Chromium-based browsers.

## Prerequisites

- Node.js 18+
- A [Neon](https://neon.tech) (or any) **PostgreSQL** database URL
- A [Google AI Studio](https://aistudio.google.com/apikey) **GEMINI_API_KEY**

## Local setup

```bash
cd mots-app
cp .env.example .env
# Edit .env: DATABASE_URL, GEMINI_API_KEY (optional: GEMINI_MODEL, default gemini-2.0-flash)
npm install
npx prisma db push
npm run dev
```

Open `http://localhost:3000`.

## Environment

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | `postgresql://...` |
| `GEMINI_API_KEY` | Yes | Server-side only; never commit |
| `GEMINI_MODEL` | No | Default `gemini-2.0-flash`; try `gemini-1.5-flash` if quota/model differs |
| `PORT` | No | Default `3000` |

## Push to your GitHub repo

Your empty repo: **[github.com/zhuxirui677/MOTS](https://github.com/zhuxirui677/MOTS)** (`https://github.com/zhuxirui677/MOTS.git`).

In **Terminal** (macOS **Terminal.app** or **iTerm**, not necessarily inside Cursor):

```bash
cd /Users/zhuxirui/mots-app
chmod +x push-to-github.sh
./push-to-github.sh
```

Or manually:

```bash
cd /Users/zhuxirui/mots-app
git init -b main
git add .
git commit -m "Initial MOTS: Express, Prisma, Gemini, voice UI"
git remote add origin https://github.com/zhuxirui677/MOTS.git
git push -u origin main
```

Sign in when prompted (HTTPS: Personal Access Token, or use SSH: `git@github.com:zhuxirui677/MOTS.git`).

Do **not** commit `.env`. This repo includes `.gitignore` for it.

## Deploy (typical)

- **Backend + static UI:** One [Render](https://render.com) Web Service: root `mots-app`, build `npm install && npx prisma db push`, start `npm start`, set env vars.
- **Split:** Host `public/` on Vercel as static only if you add a separate API base URL in `public/app.js` (not configured in this MVP—the server serves both).

## License

MIT — use freely for coursework or your own fork.
