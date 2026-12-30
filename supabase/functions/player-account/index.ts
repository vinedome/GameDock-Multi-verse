import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const randomCode = (bytes = 18) => { const a = new Uint8Array(bytes); crypto.getRandomValues(a); return Array.from(a, x => x.toString(16).padStart(2, "0")).join("").toUpperCase(); };
async function currentUser(req: Request) {
  const header = req.headers.get("Authorization") || "";
  const token = header.replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Sign in first.");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new Error("Your session is invalid. Sign in again.");
  return data.user;
}
async function issueSession(email: string) {
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) throw new Error(error?.message || "Could not create a sign-in session.");
  return data.properties.hashed_token;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const body = await req.json();
    const action = String(body.action || "");
    if (action === "status") {
      const user = await currentUser(req);
      const { data, error } = await admin.from("gamedock_player_credentials").select("user_id").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      return json({ has_pin: !!data });
    }
    if (action === "setup-pin") {
      const user = await currentUser(req);
      const { data: profile, error: pErr } = await admin.from("profiles").select("id,username").eq("id", user.id).single();
      if (pErr || !profile) throw new Error("Create your GameDock profile before setting a PIN.");
      const pin = String(body.pin || "");
      if (!/^[A-Za-z0-9]{8,32}$/.test(pin)) throw new Error("PIN must contain 8–32 letters and numbers.");
      const { data: existingCredential, error: existingError } = await admin.from("gamedock_player_credentials").select("user_id").eq("user_id", user.id).maybeSingle();
      if (existingError) throw existingError;
      if (existingCredential) throw new Error("A PIN is already configured. Use Change PIN instead.");
      const authEmail = `player-${user.id.replaceAll("-", "")}@accounts.gamedock.invalid`;
      const authPassword = randomCode(32);
      const { error: authErr } = await admin.auth.admin.updateUserById(user.id, { email: authEmail, email_confirm: true, password: authPassword });
      if (authErr) throw new Error(`Could not secure this player account: ${authErr.message}`);
      const recovery = randomCode(20);
      const { error } = await admin.rpc("gamedock_set_player_pin", { p_user_id: user.id, p_pin: pin, p_recovery_code: recovery, p_auth_email: authEmail });
      if (error) throw error;
      return json({ recovery_code: recovery });
    }
    if (action === "login") {
      const username = String(body.username || "").trim(); const pin = String(body.pin || "");
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username) || !/^[A-Za-z0-9]{8,32}$/.test(pin)) throw new Error("Username or PIN is incorrect.");
      const { data, error } = await admin.rpc("gamedock_check_player_pin", { p_username: username, p_pin: pin });
      if (error || !data?.[0]?.auth_email) throw new Error(error?.message || "Username or PIN is incorrect.");
      return json({ token_hash: await issueSession(data[0].auth_email) });
    }
    if (action === "recover") {
      const username = String(body.username || "").trim(); const recoveryCode = String(body.recovery_code || ""); const newPin = String(body.new_pin || "");
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username) || !/^[A-Za-z0-9]{8,32}$/.test(newPin) || recoveryCode.length < 16) throw new Error("Username, recovery code or new PIN is invalid.");
      const { data, error } = await admin.rpc("gamedock_check_recovery", { p_username: username, p_recovery_code: recoveryCode });
      if (error || !data?.[0]) throw new Error(error?.message || "Username or recovery code is incorrect.");
      const nextRecovery = randomCode(20);
      const { error: updateError } = await admin.rpc("gamedock_update_recovery", { p_user_id: data[0].user_id, p_pin: newPin, p_recovery_code: nextRecovery });
      if (updateError) throw updateError;
      return json({ token_hash: await issueSession(data[0].auth_email), recovery_code: nextRecovery });
    }
    if (action === "change-pin") {
      const user = await currentUser(req);
      const currentPin = String(body.current_pin || ""); const newPin = String(body.new_pin || "");
      if (!/^[A-Za-z0-9]{8,32}$/.test(currentPin) || !/^[A-Za-z0-9]{8,32}$/.test(newPin)) throw new Error("Both PINs must contain 8–32 letters and numbers.");
      const nextRecovery = randomCode(20);
      const { data, error } = await admin.rpc("gamedock_change_player_pin", { p_user_id:user.id, p_current_pin:currentPin, p_new_pin:newPin, p_recovery_code:nextRecovery });
      if (error) throw error;
      return json({ success:true, recovery_code:nextRecovery });
    }
    if (action === "delete") {
      const user = await currentUser(req);
      const pin = String(body.pin || "");
      if (!/^[A-Za-z0-9]{8,32}$/.test(pin)) throw new Error("Enter your current PIN to confirm account deletion.");
      const { data: profile, error: profileError } = await admin.from("profiles").select("username").eq("id", user.id).single();
      if (profileError || !profile) throw new Error("Player profile not found.");
      const { data: verified, error: verifyError } = await admin.rpc("gamedock_check_player_pin", { p_username:profile.username, p_pin:pin });
      if (verifyError || !verified?.[0]) throw new Error("Current PIN is incorrect.");
      const { error } = await admin.auth.admin.deleteUser(user.id);
      if (error) throw error;
      return json({ success: true });
    }
    if (action === "request-email") {
      const user = await currentUser(req); const email = String(body.email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
      const resendKey = Deno.env.get("RESEND_API_KEY"); const from = Deno.env.get("GAMEDOCK_EMAIL_FROM");
      if (!resendKey || !from) throw new Error("Email verification is not configured yet. Set RESEND_API_KEY and GAMEDOCK_EMAIL_FROM for this Edge Function.");
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
      const { error: saveErr } = await admin.from("gamedock_email_verifications").upsert({ user_id: user.id, email, code_hash: await hashCode(code), expires_at: new Date(Date.now() + 10 * 60_000).toISOString(), attempts: 0 });
      if (saveErr) throw saveErr;
      const mail = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ from, to: [email], subject: "Your GameDock verification code", text: `Your GameDock email verification code is ${code}. It expires in 10 minutes.` }) });
      if (!mail.ok) throw new Error("Could not send the verification email. Check your Resend configuration.");
      return json({ message: "Verification code sent. Enter it below within 10 minutes." });
    }
    if (action === "verify-email") {
      const user = await currentUser(req); const email = String(body.email || "").trim().toLowerCase(); const code = String(body.code || "");
      const { data: row, error } = await admin.from("gamedock_email_verifications").select("*").eq("user_id", user.id).single();
      if (error || !row || row.email !== email || new Date(row.expires_at).getTime() < Date.now() || row.attempts >= 5) throw new Error("Verification code expired or invalid. Request a new one.");
      if (row.code_hash !== await hashCode(code)) { await admin.from("gamedock_email_verifications").update({ attempts: row.attempts + 1 }).eq("user_id", user.id); throw new Error("Verification code is incorrect."); }
      const { error: updateError } = await admin.from("profiles").update({ contact_email: email, contact_email_verified_at: new Date().toISOString() }).eq("id", user.id);
      if (updateError) throw updateError;
      await admin.from("gamedock_email_verifications").delete().eq("user_id", user.id);
      return json({ message: "Email verified successfully." });
    }
    return json({ error: "Unknown account action." }, 400);
  } catch (e) { return json({ error: e instanceof Error ? e.message : "Account request failed." }, 400); }
});
async function hashCode(code: string) { const bytes = new TextEncoder().encode(code); const digest = await crypto.subtle.digest("SHA-256", bytes); return Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join(""); }
