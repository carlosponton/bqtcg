import "server-only";

import { createClient } from "@/lib/supabase/server";

/**
 * Tienda personal: sólo los perfiles con `is_store = true` publican anuncios
 * (lo exige también la RPC `create_listing`). Se activa a mano en Supabase.
 */
export async function isStoreOwner(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("is_store")
    .eq("id", userId)
    .maybeSingle();
  return data?.is_store === true;
}
