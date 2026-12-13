import { kickToRow, rowToKick } from "@/lib/supabase/mappers";
import type { KickEntry } from "@/lib/pregnancy/types";
import { requireSavedRows, throwOnError, withAccount } from "@/services/account";

export async function listKicks(): Promise<KickEntry[]> {
  return withAccount(async (supabase) => {
    const { data, error } = await supabase
      .from("kick_logs")
      .select("*")
      .order("logged_date", { ascending: false })
      .order("logged_time", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(rowToKick);
  });
}

export async function insertKick(entry: KickEntry): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await requireSavedRows(
      await supabase.from("kick_logs").insert(kickToRow(userId, entry)).select("id"),
      "Kick was not saved",
    );
  });
}

export async function deleteKick(id: string): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await throwOnError(
      supabase.from("kick_logs").delete().eq("user_id", userId).eq("id", id),
    );
  });
}
