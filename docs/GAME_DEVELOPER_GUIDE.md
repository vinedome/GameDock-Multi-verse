GameDock Game Developer Guide
Give this document and the GameDock repository ZIP to your coding AI. Ask it to build a game that follows this contract. GameDock does not provide example games; it provides the platform integration.
1. Required package layout
your-game/
├── game.json
├── index.html
├── assets/
│   ├── images/
│   ├── audio/
│   └── styles/
└── src/
    └── main.js
The ZIP root must contain game.json and index.html (not an extra enclosing directory).
2. Required manifest
{
  "schemaVersion": 1,
  "id": "developer-game-slug",
  "name": "Your Game Name",
  "version": "1.0.0",
  "description": "A short description of the game.",
  "category": "arcade",
  "entry": "index.html",
  "players": { "min": 2, "max": 8 },
  "statsMode": "competitive",
  "orientation": "any",
  "permissions": ["playerIdentity", "lobby"],
  "developer": "Your GameDock username"
}
Allowed categories: arcade, cards, board, strategy, trivia, party, social, sports, challenges, experimental. statsMode must be competitive, casual, or cooperative. Only competitive games may eventually contribute wins/losses, and only after trusted result validation. Social/casual games (including Truth-or-Dare-style games) must not affect win/loss stats.
3. Runtime expectations
The game must scale to mobile and desktop and handle viewport resize.
Show clear loading, waiting-room, reconnecting and connection-lost states.
Do not assume a fixed number of players.
Do not include its own login system; use the GameDock player identity and lobby integration when available.
Do not request passwords, tokens, service-role keys or personal contact details.
Do not try to access the parent page DOM, cookies, local storage or other games.
All game assets must be inside the package or explicitly approved remote assets.
No trackers, ad scripts, crypto miners, hidden network calls or obfuscated code.
Do not use eval, dynamic code loading or browser APIs to escape the sandbox.
Do not claim a match result is official; GameDock's trusted server validates results.
4. Integration bridge
The production GameDock host will embed approved games in a cross-origin sandboxed iframe and communicate through a versioned postMessage bridge. The exact event schema is defined in docs/ARCHITECTURE.md. Until the runtime bridge ships, build your game so it can run standalone with a local mock identity and mock lobby state. Keep platform integration behind a small adapter module so it can be connected later without rewriting gameplay.
5. Submission checklist
[ ]
ZIP contains game.json at its root.
[ ]
Manifest parses and uses an allowed category.
[ ]
Entry file exists and is relative to package root.
[ ]
Player limits are valid (1 <= min <= max <= 100).
[ ]
statsMode is correctly selected.
[ ]
Mobile and desktop layouts tested.
[ ]
No secrets, trackers, or unsafe external dependencies.
[ ]
Game can recover from temporary disconnects.
[ ]
All assets and licences are documented.
6. What to send the platform owner
Send the ZIP, a square/landscape thumbnail, a short description, the developer username and confirmation that the submission checklist is complete. New submissions remain pending until reviewed and approved.

## Submitting a game through GameDock
Contributors can use the website's **Submit Game** page to upload a ZIP package (up to 100 MB), choose a category, and provide a title and description. Submissions are private and remain pending until an administrator reviews them. Do not include secrets, API service-role keys, or credentials in a game package. Approval currently creates the catalogue entry; secure extraction and isolated game hosting are a separate publishing stage described in `ADMIN_SETUP.md`.
