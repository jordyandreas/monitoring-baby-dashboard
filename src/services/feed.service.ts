import { feedToRow, rowToFeed } from "@/lib/supabase/child-mappers";
import type { FeedEntry } from "@/lib/child/types";
import { requireSavedRows, throwOnError, withAccount } from "@/services/account";

export async function listFeeds(): Promise<FeedEntry[]> {
  return withAccount(async (supabase) => {
    // RLS already scopes rows to auth.uid(); avoid a second filter that can
    // disagree with the JWT if the in-memory user id is briefly stale.
    const { data, error } = await supabase.from("feed_logs").select("*");
    if (error) throw new Error(error.message);
    return (data ?? []).map(rowToFeed);
  });
}

export async function saveFeed(entry: FeedEntry): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await requireSavedRows(
      await supabase.from("feed_logs").upsert(feedToRow(userId, entry)).select("id"),
      "Feed was not saved",
    );
  });
}

export async function deleteFeed(id: string): Promise<void> {
  await withAccount(async (supabase, userId) => {
    await throwOnError(supabase.from("feed_logs").delete().eq("user_id", userId).eq("id", id));
  });
}
