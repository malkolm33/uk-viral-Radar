import { createAdminClient } from "./supabase-admin";

// 7-day free trial of Pro. No card is taken and nothing is charged when it
// ends: the account simply goes back to the free top 3. One trial per account,
// enforced by the primary key on trials.user_id.
export const TRIAL_DAYS = 7;

export type TrialState = { used: boolean; active: boolean; endsAt: string | null; daysLeft: number };

const NO_TRIAL: TrialState = { used: false, active: false, endsAt: null, daysLeft: 0 };

export async function getTrial(userId: string | undefined): Promise<TrialState> {
  if (!userId) return NO_TRIAL;
  try {
    const { data, error } = await createAdminClient()
      .from("trials")
      .select("ends_at")
      .eq("user_id", userId)
      .limit(1);
    if (error) {
      console.error("Trial check failed:", error.message);
      return NO_TRIAL;
    }
    const endsAt = data?.[0]?.ends_at as string | undefined;
    if (!endsAt) return NO_TRIAL;
    const msLeft = new Date(endsAt).getTime() - Date.now();
    return {
      used: true,
      active: msLeft > 0,
      endsAt,
      daysLeft: msLeft > 0 ? Math.ceil(msLeft / (24 * 60 * 60 * 1000)) : 0,
    };
  } catch (err) {
    console.error("Trial check failed:", err);
    return NO_TRIAL;
  }
}
