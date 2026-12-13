import { rowToSleep, sleepToRow } from "@/lib/supabase/child-mappers";
import type { SleepEntry } from "@/lib/child/types";
import { requireSavedRows, throwOnError, withAccount } from "@/services/account";

export async function listSleeps(): Promise<SleepEntry[]> {
  return withAccount(async (supabase) => {
    const { data, error } = await supabase.from("sleep_logs").select("*");
    if (error) throw new Error(error.message);
    return (data ?? []).map(rowToSleep);
  });
}

export async function saveSleep(entry: SleepEntry): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await requireSavedRows(
      await supabase.from("sleep_logs").upsert(sleepToRow(userId, entry)).select("id"),
      "Sleep was not saved",
    );
  });
}

export async function deleteSleep(id: string): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await throwOnError(supabase.from("sleep_logs").delete().eq("user_id", userId).eq("id", id));
  });
}
