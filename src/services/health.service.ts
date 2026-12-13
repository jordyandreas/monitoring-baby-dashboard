import { healthToRow, rowToHealth } from "@/lib/supabase/child-mappers";
import type { HealthEntry } from "@/lib/child/types";
import { requireSavedRows, throwOnError, withAccount } from "@/services/account";

export async function listHealth(): Promise<HealthEntry[]> {
  return withAccount(async (supabase) => {
    const { data, error } = await supabase.from("health_logs").select("*");
    if (error) throw new Error(error.message);
    return (data ?? []).map(rowToHealth);
  });
}

export async function saveHealth(entry: HealthEntry): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await requireSavedRows(
      await supabase.from("health_logs").upsert(healthToRow(userId, entry)).select("id"),
      "Health log was not saved",
    );
  });
}

export async function deleteHealth(id: string): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await throwOnError(supabase.from("health_logs").delete().eq("user_id", userId).eq("id", id));
  });
}
