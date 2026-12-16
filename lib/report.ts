// 4,900원 1회 리포트 — 결제는 끌림 이니시스(포트원 V2) 상점을 함께 쓴다.
// 결제 id는 반드시 "saju-" 로 시작 (끌림 카드결제 내역에서 '사주'로 분류됨)
import type { SupabaseClient } from "@supabase/supabase-js";

export const REPORT_PRICE = 4900;
export const REPORT_ORDER_NAME = "합리적 미신 1회 리포트";
export const PORTONE_STORE_ID = process.env.NEXT_PUBLIC_PORTONE_STORE_ID || "";
export const PORTONE_CHANNEL_KEY = process.env.NEXT_PUBLIC_PORTONE_CHANNEL_KEY || "";
export const paymentEnabled = () => !!(PORTONE_STORE_ID && PORTONE_CHANNEL_KEY);

export const PAID_PREFIX = "report_paid:";
export const USED_ACTION = "report_used";

/** 남은 리포트 이용권 수 = 결제 완료 건수 − 사용 건수 */
export async function reportCredits(db: SupabaseClient, who: { userId?: string | null; guestId?: string | null }): Promise<number> {
  const ors = [who.userId ? `user_id.eq.${who.userId}` : "", who.guestId ? `guest_id.eq.${who.guestId}` : ""].filter(Boolean).join(",");
  if (!ors) return 0;
  const [{ count: paid }, { count: used }] = await Promise.all([
    db.from("usage_logs").select("*", { count: "exact", head: true }).or(ors).like("action", `${PAID_PREFIX}%`),
    db.from("usage_logs").select("*", { count: "exact", head: true }).or(ors).eq("action", USED_ACTION),
  ]);
  return Math.max(0, (paid || 0) - (used || 0));
}
