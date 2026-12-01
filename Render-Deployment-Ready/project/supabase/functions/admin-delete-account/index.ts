import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    const body = await req.json().catch(() => null);
    const targetId = typeof body?.userId === "string" ? body.userId : "";
    if (!UUID_PATTERN.test(targetId)) {
      return json({ error: "Choose a valid customer to delete." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") ?? "";

    const caller = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: isAdmin, error: adminError } = await caller.rpc("is_admin");
    if (adminError) throw adminError;
    if (!isAdmin) {
      return json({ error: "Admin access required" }, 403);
    }

    const { data: userData, error: userError } = await caller.auth.getUser();
    if (userError) throw userError;
    if (userData.user?.id === targetId) {
      return json({ error: "You cannot delete your own administrator account." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: target, error: targetError } = await admin
      .from("profiles")
      .select("id_document_path")
      .eq("id", targetId)
      .maybeSingle();
    if (targetError) throw targetError;
    if (!target) {
      return json({ error: "That customer no longer exists." }, 404);
    }

    if (target.id_document_path && target.id_document_path !== "admin/none") {
      const { error: removeError } = await admin.storage.from("id-documents").remove([target.id_document_path]);
      if (removeError) throw removeError;
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(targetId);
    if (deleteError) throw deleteError;

    return json({ ok: true });
  } catch (err) {
    console.error("admin-delete-account failed", err);
    return json({ error: "The account could not be deleted. Please try again." }, 500);
  }
});
