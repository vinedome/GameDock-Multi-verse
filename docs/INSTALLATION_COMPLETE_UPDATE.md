# GameDock update installation

This package is an additive update to the latest GameDock source supplied by the owner. It does not ask you to delete existing profiles or messages.

## Database order

The owner confirmed migrations 001–004 have already been run. Run these next, in this order:

1. `supabase/migrations/005_secure_player_accounts.sql`
2. `supabase/migrations/006_grand_gist_controls.sql`

Do not rerun 001–004. Migration 005 is the first-time PIN/account migration; it creates the credential store, profile avatar bucket and username cooldown. It also includes a first-PIN-only rule and recovery lockout. Migration 006 enables owner-only message edits/deletes and adds the edited timestamp.

## Edge Function

Deploy `supabase/functions/player-account` as the function named `player-account`. Set these function secrets:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (only in Supabase function secrets; never in Vite/client variables)
- `RESEND_API_KEY`
- `GAMEDOCK_EMAIL_FROM` (a verified sender on your Resend domain)

Email verification cannot send until Resend is configured and the sender domain is verified. The app will return a configuration error if these secrets are absent.

## Frontend

Replace the project source files with this package and deploy the Vite app. Keep your existing Supabase URL and anon/publishable key configuration. Do not expose the service-role key in `.env` or frontend code.

## Security notes

- Account deletion now requires the current PIN plus typing `DELETE`.
- Initial PIN setup refuses to overwrite an existing PIN.
- Recovery attempts are locked after repeated failures.
- Grand Gist edit/delete permissions are enforced by RLS, not only by the UI.
- Profile pictures are public because player profiles and chat avatars are public. Do not upload private images.

## Scope notes

This package implements the security corrections and Grand Gist owner-only edit/delete controls, left/right message layout, avatar rendering, pencil edit indicator and clickable statistics feedback. Public profile navigation, full match-history records, complete music administration/playback and a fully featured change-PIN/recovery UI are not claimed as complete in this package. Those require additional product and backend work. The email workflow requires the Resend configuration above.
