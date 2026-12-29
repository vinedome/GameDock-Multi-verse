# GameDock Admin + Game Submission Setup

## What this first implementation includes
- A GameDock website `Admin` area with one-time primary-owner activation.
- A `Submit Game` page for contributors to upload a ZIP (maximum 100 MB).
- Private Supabase quarantine storage for uploaded ZIPs.
- Admin review list with approve/reject actions.
- Server-side role checks through Supabase RPC and row-level security.

## Apply the database migration
1. Open the correct GameDock Supabase project.
2. Open SQL Editor and create a new query.
3. Copy the contents of `supabase/migrations/002_gamedock_admin_submissions.sql`.
4. **Before running it**, replace the sample text
   `REPLACE-WITH-YOUR-PRIVATE-ONE-TIME-ADMIN-CODE-2026`
   inside the `digest(...)` expression with a long, unique private code.
5. Run the SQL.
6. Keep the private code out of GitHub and do not share it.
7. Sign in to GameDock using the player account that should own the platform.
8. Open **Admin**, enter the private code once, and activate primary administrator access.
9. The code is consumed and cannot be used again.

If the bootstrap migration has already been run with the sample phrase, do not leave it as-is. In Supabase SQL Editor, reset the unclaimed bootstrap hash before anyone attempts activation:
```sql
update public.gamedock_admin_bootstrap
set code_hash = encode(digest('YOUR_NEW_PRIVATE_CODE','sha256'),'hex'),
    claimed_at = null
where id = true;
```
Only do this before the owner has claimed the role. Do not reset it after activation.

## Important publishing boundary
An approved ZIP is stored in private quarantine and a catalogue record is created. It is **not automatically executable yet**. Before games can launch publicly, a separate trusted publishing step must inspect/extract the ZIP to an isolated game-serving origin and the GameDock Rooms page must load approved game URLs in a sandboxed iframe. This separation is intentional: submitted code must never run inside the main GameDock website origin or receive its Supabase credentials.

## Deployment
Commit the updated source files and migration to GitHub, then allow Cloudflare Pages to build and deploy. No manual Cloudflare environment variables are needed for this version because the existing Supabase client configuration is retained.
