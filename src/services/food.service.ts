import { foodToRow, rowToFood } from "@/lib/supabase/child-mappers";
import type { FoodEntry } from "@/lib/child/types";
import { requireSavedRows, throwOnError, withAccount } from "@/services/account";

export async function listFoods(): Promise<FoodEntry[]> {
  return withAccount(async (supabase) => {
    const { data, error } = await supabase.from("food_logs").select("*");
    if (error) throw new Error(error.message);
    return (data ?? []).map(rowToFood);
  });
}

export async function saveFood(entry: FoodEntry): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await requireSavedRows(
      await supabase.from("food_logs").upsert(foodToRow(userId, entry)).select("id"),
      "Food was not saved",
    );
  });
}

export async function deleteFood(id: string): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await throwOnError(supabase.from("food_logs").delete().eq("user_id", userId).eq("id", id));
  });
}
