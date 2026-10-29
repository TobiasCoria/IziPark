import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST")
    return json({ error: "method_not_allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return json({ error: "unauthorized" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceRoleKey) {
    return json({ error: "server_not_configured" }, 500);
  }

  const caller = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: userData, error: userError } = await caller.auth.getUser();
  if (userError || !userData.user) return json({ error: "unauthorized" }, 401);

  let body: { action?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (body.action === "request-deletion") {
    const existing = await admin
      .from("account_deletion_requests")
      .select("id,status,created_at")
      .eq("user_id", userData.user.id)
      .eq("status", "requested")
      .maybeSingle();
    if (existing.error) return json({ error: "request_lookup_failed" }, 500);
    if (existing.data) return json({ request: existing.data });

    const inserted = await admin
      .from("account_deletion_requests")
      .insert({ user_id: userData.user.id })
      .select("id,status,created_at")
      .single();
    if (!inserted.error) return json({ request: inserted.data }, 201);
    if (inserted.error.code === "23505") {
      const raced = await admin
        .from("account_deletion_requests")
        .select("id,status,created_at")
        .eq("user_id", userData.user.id)
        .eq("status", "requested")
        .single();
      if (!raced.error) return json({ request: raced.data });
    }
    return json({ error: "request_creation_failed" }, 500);
  }

  if (body.action === "suspend-access") {
    const { error } = await admin.auth.admin.updateUserById(userData.user.id, {
      ban_duration: "876000h",
      app_metadata: {
        ...userData.user.app_metadata,
        izipark_access: "suspended",
      },
    });
    if (error) return json({ error: "suspension_failed" }, 500);
    return json({ suspended: true });
  }

  return json({ error: "unsupported_action" }, 400);
});
