# GameDock Chess — integrated website feature

Chess is integrated directly into the GameDock website source. It is not a separately hosted game package or iframe.

## Website changes

- `src/App.tsx` adds GameDock Chess to the Board Games room and displays the room's built-in game count as **1**.
- `src/ChessRoom.tsx` contains the embedded Chess lobby, board, multiplayer controls, match history, clocks, sounds and result screens.
- `src/ChessRoom.css` scopes the Chess presentation to the embedded component so it does not restyle the rest of GameDock.
- `src/styles.css` styles the Chess listing card in the Board Games room.
- `package.json` adds `chess.js` for client-side legal move generation and board state display.
- `supabase/functions/chess-api/index.ts` provides authenticated server-side match operations.
- `supabase/migrations/007_gamedock_chess.sql` creates match, move and result tables, participant read policies, atomic move commits, matchmaking and Realtime publication.

## Existing GameDock identity

The embedded component reads the existing GameDock Supabase session and requires the authenticated user ID to match the active GameDock profile. It does not create anonymous users, generate a second player identity, or ask players to register separately.

## Deployment required

The source integration is not live until the following are deployed to the existing GameDock Supabase project:

1. Run `supabase/migrations/007_gamedock_chess.sql` in the Supabase SQL Editor.
2. Deploy the Edge Function `chess-api` from `supabase/functions/chess-api` using the existing project's Supabase CLI setup.
3. Build and deploy the updated website source.

Do not place a service-role key in website environment variables or client code. The Edge Function uses the Supabase-provided server environment variables.

## Verification status

The project source and integration points have been updated. A full Vite production build and live two-device multiplayer test have not yet been verified in this environment because dependency installation timed out. Deployment to the live Supabase project and website has not been performed here.
