import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: cors });
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "Sign-in required" }, { status: 401, headers: cors });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const callerClient = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const adminClient = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: userError } = await callerClient.auth.getUser(token);
  if (userError || !userData.user) return Response.json({ error: "Invalid session" }, { status: 401, headers: cors });
  const { data: member, error: memberError } = await adminClient.from("power_custom_memberships").select("role").eq("user_id", userData.user.id).maybeSingle();
  if (memberError || member?.role !== "owner") return Response.json({ error: "Only the app owner can invite members" }, { status: 403, headers: cors });

  let email = "";
  try { email = String((await request.json()).email || "").trim().toLowerCase(); } catch { return Response.json({ error: "Provide a valid email" }, { status: 400, headers: cors }); }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: "Provide a valid email" }, { status: 400, headers: cors });
  if (email === userData.user.email?.toLowerCase()) return Response.json({ error: "You are already the app owner" }, { status: 409, headers: cors });
  const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, { redirectTo: "https://blynch6038.github.io/power-builder-custom-web/" });
  if (error && /already been registered|already exists/i.test(error.message)) {
    const { data: users, error: listError } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listError) return Response.json({ error: listError.message }, { status: 400, headers: cors });
    const existing = users.users.find((candidate) => candidate.email?.toLowerCase() === email);
    if (!existing) return Response.json({ error: "This Power Builder account could not be located." }, { status: 404, headers: cors });
    const { data: existingMember, error: existingMemberError } = await adminClient.from("power_custom_memberships").select("role").eq("user_id", existing.id).maybeSingle();
    if (existingMemberError) return Response.json({ error: existingMemberError.message }, { status: 400, headers: cors });
    if (existingMember?.role === "owner") return Response.json({ error: "The app owner is already provisioned" }, { status: 409, headers: cors });
    if (!existingMember) {
      const { error: provisionError } = await adminClient.from("power_custom_memberships").insert({ user_id: existing.id, email, role: "member" });
      if (provisionError) return Response.json({ error: provisionError.message }, { status: 400, headers: cors });
    }
    return Response.json({ invited: true, existingAccount: true }, { headers: cors });
  }
  if (error) return Response.json({ error: error.message }, { status: 400, headers: cors });
  return Response.json({ invited: true, existingAccount: false }, { headers: cors });
});
