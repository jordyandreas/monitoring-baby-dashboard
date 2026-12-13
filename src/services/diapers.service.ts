import { diaperToRow, rowToDiaper } from "@/lib/supabase/child-mappers";
import type { DiaperEntry } from "@/lib/child/types";
import { requireSavedRows, throwOnError, withAccount } from "@/services/account";

export async function listDiapers(): Promise<DiaperEntry[]> {
  return withAccount(async (supabase) => {
    const { data, error } = await supabase.from("diaper_logs").select("*");
    if (error) throw new Error(error.message);
    return (data ?? []).map(rowToDiaper);
  });
}

export async function saveDiaper(entry: DiaperEntry): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await requireSavedRows(
      await supabase.from("diaper_logs").upsert(diaperToRow(userId, entry)).select("id"),
      "Diaper was not saved",
    );
  });
}

export async function deleteDiaper(id: string): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await throwOnError(supabase.from("diaper_logs").delete().eq("user_id", userId).eq("id", id));
  });
}
