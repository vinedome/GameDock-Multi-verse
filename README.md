# GameDock Multi-verse

A mobile-first multiplayer game hub. GameDock supplies discovery, player identity, categories, public chat, lobbies and a documented integration contract. **Community contributors supply the games. This starter intentionally includes no playable sample games.**

## Stack
- React + TypeScript + Vite
- Supabase Auth (anonymous identities), Postgres, Realtime and Storage
- Game packages run in an isolated iframe sandbox; never execute contributor code in the main application origin.

## Quick start
1. Create a Supabase project.
2. In Supabase **Authentication → Providers**, enable **Anonymous Sign-Ins**.
3. Run `supabase/migrations/001_gamedock_schema.sql` in the SQL Editor.
4. Create Storage buckets described in `docs/DEPLOYMENT.md`.
5. Copy `.env.example` to `.env` and fill in the Supabase project URL and publishable/anon key. Never put a service-role key in browser code.
6. Run:
   ```bash
   npm install
   npm run dev
   ```
7. Build with `npm run build`; publish the repository with your preferred static host.

## GitHub
Upload the contents of this ZIP to the root of the empty `GameDock Multi-verse` repository. Commit the migration and docs too. Do not upload `.env`.

## Secure player accounts
See `docs/ACCOUNT_SETUP_PHASE3.md` for the PIN, one-time recovery code, account deletion, avatar and email verification setup. Run migration `005_secure_player_accounts.sql` and deploy the `player-account` Edge Function before enabling these account controls.

## Current implementation status
Included: responsive interface, room/category navigation, anonymous session bootstrap, username profile creation, realtime Grand Gist subscription, message length limit, room/game counts UI, leaderboard/profile shells and initial database schema.

Not production-complete yet: secure username cooldown enforcement, avatar upload UI, game package upload/review dashboard, lobby creation/join UI, authoritative online presence counts, verified match-result pipeline, rank calculation, and game iframe host/SDK. These require trusted Supabase Edge Functions and the upload/runtime modules described in `docs/ARCHITECTURE.md`. Do not advertise those unfinished functions as live.

## Contributor game contract
Read `docs/GAME_DEVELOPER_GUIDE.md` before creating a game package. The guide is the source of truth for accepted ZIP layout, manifest fields, sandbox restrictions and integration API.

## Security rules
- Anonymous auth gives each browser a persistent Supabase user ID; it is not account recovery. Clearing browser data or switching devices can lose access unless a recovery method is added.
- Public chat must be rate-limited on the server, not only in the UI.
- Never trust win/loss reports sent directly by a game client.
- Never serve uploaded HTML/JS from the main GameDock origin.
- Review and scan every uploaded package before approval.
