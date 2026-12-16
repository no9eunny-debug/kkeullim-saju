import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { REPORT_PRICE, PAID_PREFIX, reportCredits } from "@/lib/report";

export const dynamic = "force-dynamic";

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 결제 완료 확인 → 리포트 이용권 1장 지급 (같은 결제는 한 번만)
export async function POST(req: Request) {
  try {
    const { paymentId, guestId: rawGuest } = await req.json();
    if (typeof paymentId !== "string" || !/^saju-[A-Za-z0-9-]{8,80}$/.test(paymentId)) {
      return NextResponse.json({ error: "결제 번호가 올바르지 않아요." }, { status: 400 });
    }
    const guestId = typeof rawGuest === "string" && UUID.test(rawGuest) ? rawGuest : null;
    let userId: string | null = null;
    try {
      const supabase = await createServerSupabase();
      const { data: { user } } = await supabase.auth.getUser();
      userId = user?.id || null;
    } catch {}

    // 끌림 서버에 결제 상태 확인 (포트원 비밀키는 끌림에만 있음)
    const r = await fetch(`https://www.kkeullim.kr/api/external/saju-payment?id=${encodeURIComponent(paymentId)}`, {
      headers: { "x-verify-token": process.env.KKEULLIM_VERIFY_TOKEN || "" },
      cache: "no-store",
    });
    const p = await r.json().catch(() => ({}));
    if (!r.ok) return NextResponse.json({ error: p.error || "결제 확인에 실패했어요." }, { status: 502 });
    if (p.status !== "PAID" || !p.krw || p.paid !== REPORT_PRICE) {
      return NextResponse.json({ error: "결제가 완료되지 않았어요." }, { status: 400 });
    }

    const action = `${PAID_PREFIX}${paymentId}`;
    const { count } = await db.from("usage_logs").select("*", { count: "exact", head: true }).eq("action", action);
    if (!count) {
      await db.from("usage_logs").insert({ user_id: userId, guest_id: guestId, session_id: null, action });
    }
    const credits = await reportCredits(db, { userId, guestId });
    return NextResponse.json({ ok: true, credits });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "오류가 발생했어요." }, { status: 500 });
  }
}
