# AL MURAFAQA live quiz

A lightweight real-time quiz competition platform built with pure **HTML, CSS, and Vanilla JavaScript**, powered by Firebase Realtime Database & Firestore for multi-device synchronization.

## Structure
- `index.html` — Player / Participant Arena
- `admin/index.html` — Simplified Admin Control Room (displays official correct answers for admins only)
- `scores/index.html` — Public Live Scoreboard & Podium Stage Display (read-only)
- `css/styles.css` — `#B40023` Crimson & `#FCF0D6` Warm Cream theme
- `js/player.js` — Participant terminal UI & logic
- `js/admin.js` — Admin control deck & question manager
- `js/scoreboard.js` — Public live scoreboard & podium renderer
- `js/quiz-store.js` — Shared state engine (`localStorage`, `BroadcastChannel`, timer, Firebase sync)
- `js/firebase-sync.js` — Firebase Realtime Database & Firestore connector
- `js/sound.js` — Procedural Web Audio synthesizer

## Run Locally
Serve the folder with any static HTTP server (required for ES modules), for example:

```bash
python -m http.server 3000
```

Then open:
- **Player View:** `http://localhost:3000`
- **Public Live Scoreboard:** `http://localhost:3000/scores/`
- **Admin Control Room:** `http://localhost:3000/admin/`
