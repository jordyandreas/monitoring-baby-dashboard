import { pottyToRow, rowToPotty } from "@/lib/supabase/child-mappers";
import type { PottyEntry } from "@/lib/child/types";
import { requireSavedRows, throwOnError, withAccount } from "@/services/account";

export async function listPotty(): Promise<PottyEntry[]> {
  return withAccount(async (supabase) => {
    const { data, error } = await supabase.from("potty_logs").select("*");
    if (error) throw new Error(error.message);
    return (data ?? []).map(rowToPotty);
  });
}

export async function savePotty(entry: PottyEntry): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await requireSavedRows(
      await supabase.from("potty_logs").upsert(pottyToRow(userId, entry)).select("id"),
      "Potty log was not saved",
    );
  });
}

export async function deletePotty(id: string): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await throwOnError(supabase.from("potty_logs").delete().eq("user_id", userId).eq("id", id));
  });
}
