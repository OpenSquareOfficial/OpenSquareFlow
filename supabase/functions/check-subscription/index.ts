
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    });

  if (req.method !== "POST") {
    return respond({ error: "Method not allowed" }, 405);
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return respond({ error: "Authentication required" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");

    if (!supabaseUrl || !supabaseAnonKey) {
      return respond({ error: "Server configuration error" }, 500);
    }

    const supabase = createClient(
      supabaseUrl,
      supabaseAnonKey,
      {
        global: {
          headers: {
            Authorization: authHeader,
          },
        },
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }
    );

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return respond({ error: "Invalid or expired session" }, 401);
    }

    const body = await req.json();
    const product = body?.product;

    if (product !== "flow" && product !== "pulse") {
      return respond({ error: "Invalid product" }, 400);
    }

    const { data, error } = await supabase.rpc(
      "has_active_product_subscription",
      {
        p_product: product,
      }
    );

    if (error) {
      console.error("Subscription check failed:", error.message);
      return respond({ error: "Could not verify subscription" }, 500);
    }

    return respond({
      success: true,
      product,
      pro_active: data === true,
    });

  } catch (error) {
    console.error("Unexpected error:", error);
    return respond({ error: "Internal server error" }, 500);
  }
});
