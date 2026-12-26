Deployment checklist
Supabase setup
Create a Supabase project.
Enable Anonymous Sign-Ins in Authentication settings.
Run supabase/migrations/001_gamedock_schema.sql.
Add grand_gist_messages to the supabase_realtime publication if the migration did not do so.
Create Storage buckets:
avatars (public read; authenticated users may upload/update only their own object path).
game-quarantine (private; upload via Edge Function only).
approved-games (private or served from a separate isolated game domain; never the app origin).
Add Edge Functions before launch for username cooldown, Grand Gist rate limits, lobby atomic join, game upload validation, approval workflow, stale presence cleanup and verified results.
Frontend
Create .env from .env.example. Use only the Supabase publishable/anon key in VITE_SUPABASE_ANON_KEY. Never expose service-role keys.
GitHub deployment
Push the source to the repository. Connect the repository to Cloudflare Pages, Vercel or another Vite-compatible static host. Build command: npm run build; output directory: dist.
Before public launch
Test anonymous sessions across refreshes and devices.
Add optional account recovery/linking.
Finish avatar upload and username change cooldown (30 days).
Finish server-side Grand Gist rate limiting and moderation.
Finish game upload/review and sandbox runtime.
Test RLS with a second player and unauthenticated requests.
Complete accessibility, privacy policy and abuse reporting.