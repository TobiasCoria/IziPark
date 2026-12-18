export interface SupabaseRestConfig {
  baseUrl: string;
  publishableKey: string;
}

/** Shared server-side configuration for repositories that use Supabase REST. */
export function getSupabaseRestConfig(): SupabaseRestConfig | undefined {
  const supabaseUrl = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) return undefined;
  return {
    baseUrl: `${supabaseUrl.replace(/\/$/, "")}/rest/v1`,
    publishableKey,
  };
}
