import { pumpToRow, rowToPump } from "@/lib/supabase/child-mappers";
import type { PumpEntry } from "@/lib/child/types";
import { requireSavedRows, throwOnError, withAccount } from "@/services/account";

export async function listPumps(): Promise<PumpEntry[]> {
  return withAccount(async (supabase) => {
    const { data, error } = await supabase.from("pump_logs").select("*");
    if (error) throw new Error(error.message);
    return (data ?? []).map(rowToPump);
  });
}

export async function savePump(entry: PumpEntry): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await requireSavedRows(
      await supabase.from("pump_logs").upsert(pumpToRow(userId, entry)).select("id"),
      "Pump was not saved",
    );
  });
}

export async function deletePump(id: string): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await throwOnError(supabase.from("pump_logs").delete().eq("user_id", userId).eq("id", id));
  });
}
