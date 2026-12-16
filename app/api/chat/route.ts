import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { runAnalysisPipeline, handleFollowUp } from "@/lib/ai/pipeline";
import { getSystemPrompt, HOOK_INSTRUCTION, REPORT_INSTRUCTION, type AnalysisDepth } from "@/lib/ai/prompts";
import { reportCredits, USED_ACTION } from "@/lib/report";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FREE_TASTE = 1; // 무료·비회원 평생 무료 분석 횟수

// GPT-4o 사주 분석은 10~30초가 걸린다. Vercel 기본 10초 제한에 걸려
// 응답이 잘리지 않도록 함수 최대 실행시간을 늘린다. 동적 라우트로 고정.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// 플랜별 일일 한도
const DAILY_LIMITS: Record<string, number> = {
  guest: 3,
  free: 7,
  basic: 20,
  premium: 999999,
};

// 플랜별 분석 깊이
function getDepth(plan: string): AnalysisDepth {
  if (plan === "premium") return "premium";
  if (plan === "basic") return "detailed";
  return "summary";
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      mbti, birthDate, birthTime, gender, category, nickname,
      partnerMbti, partnerBirthDate, partnerBirthTime, partnerGender,
      userId: clientUserId, guestId, sessionId, message, isFollowUp,
      usePremiumTicket,
    } = body;

    // 서버 측 세션에서 userId 확인 (클라이언트 전송값보다 우선)
    let userId = clientUserId || null;
    try {
      const supabase = await createServerSupabase();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        userId = user.id;
      }
    } catch {
      // 세션 확인 실패 시 guest로 처리 (클라이언트 userId 무시)
      userId = null;
    }

    // 사용량 체크 (12/16: 무료·비회원은 평생 첫 분석 1회만 무료 맛보기, 그 뒤는 4,900원 1회 리포트)
    const guestOk = typeof guestId === "string" && UUID.test(guestId) ? guestId : null;
    let plan = "guest";
    if (userId) {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("plan, daily_usage, daily_usage_date")
        .eq("id", userId)
        .single();

      if (profile) {
        plan = profile.plan || "free";
        const today = new Date().toISOString().slice(0, 10);
        if (plan === "basic" || plan === "premium") {
          if (profile.daily_usage_date !== today) {
            await supabaseAdmin.from("profiles")
              .update({ daily_usage: 0, daily_usage_date: today })
              .eq("id", userId);
          } else if (profile.daily_usage >= DAILY_LIMITS[plan]) {
            return NextResponse.json({
              error: "daily_limit",
              message: "오늘의 분석 횟수를 모두 사용했어요.",
              limit: DAILY_LIMITS[plan],
            }, { status: 429 });
          }
        }
      } else {
        plan = "free";
      }
    }
    const paidPlan = plan === "basic" || plan === "premium";

    let depth = getDepth(plan);
    let useReport = false;
    if (!paidPlan) {
      const ors = [userId ? `user_id.eq.${userId}` : "", guestOk ? `guest_id.eq.${guestOk}` : ""].filter(Boolean).join(",");
      if (!ors) return NextResponse.json({ error: "새로고침 후 다시 시도해주세요." }, { status: 400 });
      if (isFollowUp) {
        // 후속 질문은 리포트 결제한 대화에서만
        const { data: sess } = sessionId
          ? await supabaseAdmin.from("chat_sessions").select("analysis_depth").eq("id", sessionId).maybeSingle()
          : { data: null };
        if (!sess || sess.analysis_depth === "summary") {
          return NextResponse.json({ error: "paywall", reason: "followup", message: "더 궁금한 건 4,900원 1회 리포트에서 전부 풀어드려요." }, { status: 402 });
        }
        depth = (sess.analysis_depth as AnalysisDepth) || "detailed";
      } else {
        const credits = await reportCredits(supabaseAdmin, { userId, guestId: guestOk });
        if (credits > 0) {
          useReport = true;
          depth = "detailed";
        } else {
          const { count: used } = ors
            ? await supabaseAdmin.from("usage_logs").select("*", { count: "exact", head: true }).or(ors).eq("action", "analysis")
            : { count: 0 };
          if ((used || 0) >= FREE_TASTE) {
            return NextResponse.json({ error: "paywall", reason: "used", message: "무료 맛보기를 이미 사용했어요. 4,900원 1회 리포트로 전부 볼 수 있어요." }, { status: 402 });
          }
        }
      }
    }

    // (12/16) 출석 보상 심층 분석권은 무료 맛보기 축소로 더 이상 깊이를 올리지 않는다
    void usePremiumTicket;
    let systemPrompt = getSystemPrompt(category, depth);

    // 닉네임이 있으면 시스템 프롬프트에 추가
    if (nickname) {
      systemPrompt += `\n\n## 사용자 닉네임 (필수)\n이 사람의 닉네임은 "${nickname}"이에요. 반드시 "${nickname}님"이라고 불러주세요.\n- "이 사람", "이 분" 같은 3인칭 절대 금지. 반드시 "${nickname}님"으로.\n- 첫 문장, 중간 전환, 마무리에서 "${nickname}님"을 사용하세요.\n- 예: "${nickname}님의 사주를 보면요~", "${nickname}님은 진짜~", "정리하면 ${nickname}님의 강점은~"`;
    } else {
      systemPrompt += `\n\n## 호칭 규칙 (필수)\n"이 사람", "이 분" 같은 3인칭 표현 절대 금지. 2인칭으로 직접 대화하듯이 말하세요. "사주를 보니까요~", "사주 주인공분은~" 식으로 자연스럽게.`;
    }

    // 최초 분석에만: 분석 주제 고정 + "한 줄 후킹" 지시 추가 (후속 질문 제외)
    if (!isFollowUp) {
      const TOPIC_NAMES: Record<string, string> = {
        basic: "기본 사주풀이 (타고난 성격·강점)",
        yearly: "올해 운세 (월별 흐름·좋은 달·조심할 달)",
        love: "연애·궁합 (연애 스타일·인연 시기·맞는 사람)",
        marriage: "결혼운 (결혼 시기·배우자상·결혼 생활)",
        reunion: "재회운 (재회 가능성·시기·새 인연)",
        wealth: "재물운 (돈 버는 패턴·돈 새는 이유·재물 들어오는 시기·투자/사업 적성)",
        career: "직업·적성 (맞는 직업·숨은 재능·이직 시기)",
        health: "건강운 (약한 곳·조심할 시기·생활습관)",
        "lucky-items": "행운 아이템 (행운의 색·숫자·방위·아이템)",
      };
      const topicName = TOPIC_NAMES[category] || "사주 분석";
      systemPrompt += `\n\n## 지금 분석 주제: "${topicName}" — 절대 규칙 (가장 우선)
- 사용자는 바로 이 주제를 보려고 버튼을 눌렀어요. 이번 분석은 처음부터 끝까지 오직 이 주제에만 집중하세요.
- 성격 일반론(MBTI 성격 풀이만 늘어놓기)으로 새지 마세요. 모든 문단이 이 주제와 직접 연결돼야 해요.
- 위 '카테고리' 섹션의 분석 포인트를 이 분석의 뼈대로 삼으세요. 그게 사용자가 원하는 답이에요.
- 맨 앞 한 줄 후킹(한줄요약)도 반드시 이 주제에 관한 내용이어야 해요. (예: 재물운이면 돈·재물 관련 한 줄, 연애운이면 연애 관련 한 줄)
- 마무리에서 다음 주제를 추천할 때 이 주제("${topicName}")는 빼고 '다른' 주제를 권하세요. 지금 보고 있는 주제를 또 권하면 절대 안 됩니다.

${HOOK_INSTRUCTION}${useReport ? `\n\n${REPORT_INSTRUCTION}` : ""}`;
      if (depth === "summary") {
        // 무료 맛보기는 맨 마지막에 한 번 더 못박는다 (위 규칙보다 우선)
        systemPrompt += `\n\n## 최종 규칙 — 무료 맛보기 (위 모든 지시보다 우선)
- 한줄요약·태그 두 줄 다음 본문은 '핵심 성향' 2~3문단만, 총 600~800자.
- 월·날짜·시기(예: 3월, 연말, 내년 초) 절대 언급 금지. 재물 터지는 달, 조심할 사람, 궁합 조합, 대운 언급 금지. 그건 유료 리포트 몫이에요.
- 다른 주제 추천·떡밥 문장 금지.
- 본문 맨 마지막 줄은 반드시 정확히 이 형식: **2027 한 줄 요약:** (2027년 흐름 한 문장, 40자 이내, 달 이름 없이)`;
      }
    }

    let result: string;

    if (isFollowUp && sessionId) {
      // 후속 질문 — 기존 대화 히스토리 가져오기
      const { data: messages } = await supabaseAdmin
        .from("chat_messages")
        .select("role, content")
        .eq("session_id", sessionId)
        .order("created_at", { ascending: true });

      const history = (messages || [])
        .filter((m: any) => m.role !== "system")
        .map((m: any) => ({ role: m.role, content: m.content }));

      result = await handleFollowUp(systemPrompt, message, history);

      // 메시지 저장
      await supabaseAdmin.from("chat_messages").insert([
        { session_id: sessionId, role: "user", content: message },
        { session_id: sessionId, role: "assistant", content: result },
      ]);
    } else {
      // 최초 분석
      const analysis = await runAnalysisPipeline({
        mbti, birthDate, birthTime, gender, category, depth,
        partnerMbti, partnerBirthDate, partnerBirthTime, partnerGender,
      }, systemPrompt);

      result = analysis.finalResult;

      // 세션 생성
      const { data: session } = await supabaseAdmin.from("chat_sessions").insert({
        user_id: userId || null,
        guest_id: guestOk,
        category,
        mbti,
        birth_date: birthDate,
        birth_time: birthTime,
        gender,
        partner_mbti: partnerMbti || null,
        partner_birth_date: partnerBirthDate || null,
        partner_birth_time: partnerBirthTime || null,
        partner_gender: partnerGender || null,
        saju_data: analysis.saju,
        analysis_depth: depth,
      }).select("id").single();

      // 메시지 저장
      if (session) {
        await supabaseAdmin.from("chat_messages").insert({
          session_id: session.id,
          role: "assistant",
          content: result,
        });
      }

      // 사용량 기록
      await supabaseAdmin.from("usage_logs").insert({
        user_id: userId || null,
        guest_id: guestOk,
        session_id: session?.id || null,
        action: useReport ? USED_ACTION : "analysis",
      });

      // 일일 사용량 증가
      if (userId) {
        try {
          await supabaseAdmin.rpc("increment_daily_usage", { uid: userId });
        } catch {
          // RPC 없으면 프로필 조회 후 +1
          const { data: p } = await supabaseAdmin.from("profiles").select("daily_usage").eq("id", userId).single();
          await supabaseAdmin.from("profiles").update({ daily_usage: (p?.daily_usage || 0) + 1 }).eq("id", userId);
        }
      }

      return NextResponse.json({
        result,
        sessionId: session?.id,
        saju: {
          ilju: analysis.saju.ilju,
          tti: analysis.saju.tti,
          ohang: analysis.saju.ohangDistribution,
          yearPillar: analysis.saju.yearPillar,
          monthPillar: analysis.saju.monthPillar,
          dayPillar: analysis.saju.dayPillar,
          timePillar: analysis.saju.timePillar,
          eumyang: analysis.saju.eumyang,
          daeun: analysis.saju.daeun,
          seun: analysis.saju.seun,
        },
        partnerSaju: analysis.partnerSaju ? {
          ilju: analysis.partnerSaju.ilju,
          tti: analysis.partnerSaju.tti,
          ohang: analysis.partnerSaju.ohangDistribution,
          yearPillar: analysis.partnerSaju.yearPillar,
          monthPillar: analysis.partnerSaju.monthPillar,
          dayPillar: analysis.partnerSaju.dayPillar,
          timePillar: analysis.partnerSaju.timePillar,
          eumyang: analysis.partnerSaju.eumyang,
        } : undefined,
        depth,
        report: useReport,
      });
    }

    return NextResponse.json({ result, sessionId });
  } catch (error: any) {
    console.error("[chat] error:", error);
    const msg = error?.message || "분석 중 오류가 발생했어요. 잠시 후 다시 시도해주세요.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
