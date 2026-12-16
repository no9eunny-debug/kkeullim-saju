"use client";

import { useState, useRef, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Sparkles, Send, ArrowLeft, Link2, Check, ChevronRight, UserPlus, Save, X, User, UserCircle, Share2, Crown, Heart } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { encodeInvite, decodeInvite } from "@/lib/share";
import { LOADING_TIPS } from "@/lib/saju/loading-tips";
import dynamic from "next/dynamic";

const ShareCard = dynamic(() => import("@/components/ShareCard"), { ssr: false });
const CoupleShareCard = dynamic(() => import("@/components/CoupleShareCard"), { ssr: false });
const SajuPillars = dynamic(() => import("@/components/SajuPillars"), { ssr: false });
const FateCharacterCard = dynamic(() => import("@/components/FateCharacterCard"), { ssr: false });
import ReportPaywall from "@/components/ReportPaywall";
import { REPORT_PRICE, REPORT_ORDER_NAME, PORTONE_STORE_ID, PORTONE_CHANNEL_KEY, paymentEnabled } from "@/lib/report";
import { loadPortOne } from "@/lib/portone-client";
import { LUCKY_ITEMS } from "@/lib/saju/lucky-items";
import { toSolarDate, type CalendarType } from "@/lib/saju/lunar";

// 양력/음력 + 윤달 선택 (12/16) — 입력은 음력이어도 계산·저장은 양력으로 바꿔서 한다
function CalendarToggle({ calendar, setCalendar, leap, setLeap, solar, small }: {
  calendar: CalendarType; setCalendar: (c: CalendarType) => void;
  leap: boolean; setLeap: (v: boolean) => void; solar: string | null; small?: boolean;
}) {
  return (
    <div className={small ? "mb-2" : "mb-3"}>
      <div className="flex items-center gap-2">
        {(["solar", "lunar"] as const).map(c => (
          <button key={c} type="button" onClick={() => setCalendar(c)}
            className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
            style={calendar === c ? { backgroundColor: "#3182F6", color: "#fff" } : { backgroundColor: "#F2F4F6", color: "#6B7684" }}>
            {c === "solar" ? "양력" : "음력"}
          </button>
        ))}
        {calendar === "lunar" && (
          <label className="flex items-center gap-1 text-xs ml-1" style={{ color: "#4E5968" }}>
            <input type="checkbox" checked={leap} onChange={e => setLeap(e.target.checked)} className="w-4 h-4" /> 윤달
          </label>
        )}
      </div>
      {calendar === "lunar" && solar === null && (
        <p className="text-[11px] mt-1.5" style={{ color: "#E11D48" }}>날짜를 끝까지 입력해 주세요. 윤달을 체크했다면 그해에 그 윤달이 있는지 확인해 주세요.</p>
      )}
      {calendar === "lunar" && solar && (
        <p className="text-[11px] mt-1.5" style={{ color: "#3182F6" }}>양력 {solar.replace(/-/g, ".")}로 계산해요</p>
      )}
    </div>
  );
}

interface SavedProfile {
  id: string;
  name: string;
  mbti: string | null;
  birth_date: string;
  birth_time: string | null;
  gender: string | null;
  is_me: boolean;
}

const MBTI_TYPES = [
  "INTJ", "INTP", "ENTJ", "ENTP",
  "INFJ", "INFP", "ENFJ", "ENFP",
  "ISTJ", "ISFJ", "ESTJ", "ESFJ",
  "ISTP", "ISFP", "ESTP", "ESFP",
];

const CATEGORIES = [
  { key: "basic", label: "기본 사주풀이", emoji: "🔮", teaser: "타고난 진짜 성격, 한 줄로" },
  { key: "yearly", label: "올해 운세", emoji: "📅", teaser: "올해 나한테 무슨 일이?" },
  { key: "love", label: "연애·궁합", emoji: "💕", teaser: "내가 밀당 못하는 이유" },
  { key: "marriage", label: "결혼운", emoji: "💍", teaser: "내 배우자는 어떤 사람?" },
  { key: "reunion", label: "재회운", emoji: "🔄", teaser: "그 사람과 다시 될까?" },
  { key: "wealth", label: "재물운", emoji: "💰", teaser: "돈이 안 모이는 진짜 이유" },
  { key: "career", label: "직업·적성", emoji: "💼", teaser: "나한테 숨은 직업 재능" },
  { key: "health", label: "건강운", emoji: "🏥", teaser: "내 몸이 약한 곳은 어디?" },
  { key: "lucky-items", label: "행운 아이템", emoji: "✨", teaser: "올해 내 행운의 색·숫자" },
];

// 상대방 정보가 필요할 수 있는 카테고리
const PARTNER_CATEGORIES = ["love", "marriage", "reunion"];

// MBTI별 추가 팁 (LOADING_TIPS와 합쳐서 사용)
const MBTI_TIPS: Record<string, string[]> = {
  ENTJ: ["ENTJ는 CEO가 가장 많은 MBTI 유형이에요", "ENTJ의 사주에 편관이 있으면 리더십이 더 강해져요", "ENTJ는 화(火) 기운과 잘 맞는 경우가 많아요"],
  ENTP: ["ENTP는 토론을 즐기는 변호사형, 식신 기운과 닮았어요", "ENTP는 아이디어 뱅크! 사주의 식상과 시너지가 나요", "ENTP 중 사업가 비율이 상위 3위 안에 들어요"],
  ENFJ: ["ENFJ는 타고난 멘토형, 사주의 정인과 잘 맞아요", "ENFJ는 사람을 끌어당기는 매력이 있어요", "ENFJ는 정관 기운이 강하면 교육자로 빛나요"],
  ENFP: ["ENFP는 호기심 대왕! 사주의 식신과 궁합이 좋아요", "ENFP는 연애할 때 가장 로맨틱한 MBTI로 꼽혀요", "ENFP의 자유로운 에너지는 목(木) 기운과 닮았어요"],
  INTJ: ["INTJ는 전략가형, 사주의 편인과 잘 맞아요", "INTJ는 전체 인구의 2%밖에 안 되는 희귀한 유형이에요", "INTJ는 금(金) 기운이 강하면 분석력이 극대화돼요"],
  INTP: ["INTP는 아인슈타인형! 편인 기운과 시너지 나요", "INTP는 논리적 사고가 뛰어나 사주 분석과 잘 맞아요", "INTP는 혼자 있는 시간이 창의력의 원천이에요"],
  INFJ: ["INFJ는 가장 희귀한 MBTI 유형이에요 (전체 1%)", "INFJ는 직관이 강해서 사주 해석에도 관심이 많아요", "INFJ의 깊은 통찰력은 사주의 정인과 닮았어요"],
  INFP: ["INFP는 이상주의자! 사주의 정인과 잘 어울려요", "INFP는 감성이 풍부해서 예술 분야에서 빛나요", "INFP는 수(水) 기운이 강하면 창작 에너지가 폭발해요"],
  ISTJ: ["ISTJ는 사회의 기둥! 사주의 정관과 찰떡이에요", "ISTJ는 가장 신뢰받는 MBTI 유형으로 꼽혀요", "ISTJ는 토(土) 기운이 강하면 안정감이 극대화돼요"],
  ISFJ: ["ISFJ는 수호자형, 사주의 정인과 잘 맞아요", "ISFJ는 전체 인구의 13%로 가장 많은 유형 중 하나예요", "ISFJ의 헌신적인 성격은 정재 기운과 닮았어요"],
  ESTJ: ["ESTJ는 관리자형! 사주의 정관과 시너지가 좋아요", "ESTJ는 조직을 이끄는 능력이 탁월해요", "ESTJ는 금(金) 기운이 강하면 실행력이 더 강해져요"],
  ESFJ: ["ESFJ는 사교적인 외교관형이에요", "ESFJ는 주변 사람들의 감정을 잘 읽는 능력자예요", "ESFJ의 배려심은 사주의 식신과 닮았어요"],
  ISTP: ["ISTP는 만능 재주꾼! 편재 기운과 잘 맞아요", "ISTP는 위기 상황에서 가장 침착한 MBTI예요", "ISTP의 실용적인 성격은 금(金) 기운과 닮았어요"],
  ISFP: ["ISFP는 예술가형! 식신 기운과 궁합이 좋아요", "ISFP는 감각이 뛰어나 미적 분야에서 빛나요", "ISFP는 자유를 사랑하는 목(木) 기운과 닮았어요"],
  ESTP: ["ESTP는 모험가형! 편관 기운과 시너지 나요", "ESTP는 행동력이 뛰어나 사업에 강해요", "ESTP는 화(火) 기운이 강하면 추진력이 극대화돼요"],
  ESFP: ["ESFP는 엔터테이너! 식신 기운과 찰떡이에요", "ESFP는 분위기를 띄우는 천재예요", "ESFP는 화(火) 기운과 만나면 인기가 폭발해요"],
};

function getLoadingTips(mbti: string): string[] {
  const mbtiTips = MBTI_TIPS[mbti] || [];
  return [...mbtiTips, ...LOADING_TIPS];
}

// 후속 질문 풀 (카테고리별 6개 이상 → 랜덤 3개 표시)
const FOLLOW_UP_POOL: Record<string, string[]> = {
  basic: [
    "내 MBTI랑 사주가 충돌하는 부분이 있어?",
    "올해 운세는 어떤 흐름이에요?",
    "연애할 때 내 패턴이 궁금해요",
    "나한테 맞는 직업군은 뭐가 있어요?",
    "재물운 쪽으로 특이한 점 있어요?",
    "내 MBTI가 사주적으로 어떤 의미예요?",
    "건강 쪽으로 조심할 게 있어요?",
    "나랑 잘 맞는 MBTI가 궁금해요",
  ],
  yearly: [
    "올해 연애운은 어떤 흐름이에요?",
    "올해 재물운이 특히 궁금해요",
    "내 MBTI가 올해 어떤 영향을 받아요?",
    "올해 건강 쪽 주의할 시기가 있어요?",
    "하반기에 특히 좋은 달이 있어요?",
    "올해 직업/이직 운은 어때요?",
    "올해 나한테 맞는 MBTI 궁합이 달라져요?",
  ],
  love: [
    "마음에 두고 있는 사람이랑 궁합 볼 수 있어요?",
    "내 MBTI가 연애에서 어떻게 작용해요?",
    "올해 좋은 인연이 오는 시기가 있어요?",
    "나한테 딱 맞는 이상형의 MBTI는?",
    "연애할 때 내가 조심해야 할 패턴이 뭐예요?",
    "재회 가능성도 볼 수 있어요?",
    "사주적으로 내가 끌리는 유형이 있어요?",
    "우리 둘의 사주 궁합이 궁금해요",
    "이 사람이랑 오래갈 수 있을까요?",
    "상대방 사주도 같이 봐주세요",
  ],
  marriage: [
    "결혼 시기가 궁금해요",
    "미래 배우자는 어떤 사람일까요?",
    "결혼 후 생활이 어떨지 궁금해요",
    "배우자 MBTI는 뭐가 잘 맞을까요?",
    "결혼운이 들어오는 시기가 있나요?",
    "사주로 본 배우자 직업/외모가 궁금해요",
    "결혼 준비할 때 좋은 시기가 있을까요?",
    "이 사람이랑 결혼하면 어떨까요?",
  ],
  reunion: [
    "내 연애 성향 자체를 먼저 분석해주세요",
    "새로운 인연이 오는 시기가 궁금해요",
    "MBTI로 봤을 때 재회 후 패턴이 궁금해요",
    "올해 전체 운세가 궁금해요",
    "직업운에서 새 인연이 올 수도 있어요?",
    "나한테 진짜 맞는 MBTI 유형은?",
  ],
  wealth: [
    "어떤 직업이 나한테 맞아요?",
    "내 MBTI가 돈 쓰는 패턴에 영향을 줘요?",
    "올해 재물운 좋은 시기가 언제예요?",
    "사업 vs 직장, 사주적으로 뭐가 맞아요?",
    "올해 전체 운세도 보고 싶어요",
    "연애운은 어때요?",
    "투자 성향이 MBTI랑 사주에서 어떻게 보여요?",
  ],
  career: [
    "재물운이랑 같이 보면 어때요?",
    "내 MBTI 직업 유형이랑 사주가 일치해요?",
    "올해 이직/전직 타이밍이 있어요?",
    "건강 관리가 일에 어떤 영향을 줘요?",
    "부업이나 사이드잡에 맞는 분야는?",
    "올해 운세 전체 흐름이 궁금해요",
    "나한테 맞는 리더십 스타일이 뭐예요?",
  ],
  health: [
    "기본 사주에서 체질을 더 깊이 보고 싶어요",
    "내 MBTI가 스트레스에 어떻게 반응해요?",
    "올해 운세랑 건강이 어떻게 연결돼요?",
    "직업 적성이랑 건강 밸런스가 궁금해요",
    "연애 스트레스가 건강에 영향 주나요?",
    "재물운도 궁금해요",
    "계절별로 특히 주의할 때가 있어요?",
  ],
  "lucky-items": [
    "올해 행운의 색상이 뭔지 알려주세요",
    "나한테 맞는 행운 액세서리 추천해주세요",
    "오행에 맞는 향수나 차 추천 있을까요?",
    "올해 피해야 할 색상이나 방위가 있나요?",
    "행운의 숫자가 궁금해요",
    "집 인테리어에 좋은 오행 아이템은?",
    "MBTI랑 사주에 맞는 패션 스타일은?",
    "올해 선물 받으면 좋은 아이템은?",
  ],
};


// 부족한 오행 찾기 (ohang 텍스트에서 파싱)
function getWeakOhang(content: string): string[] {
  const ohangKeys = ["목", "화", "토", "금", "수"];
  // AI 응답에서 오행 분포를 파싱하거나, 부족한 오행 키워드를 탐색
  const weakOhang: string[] = [];
  for (const key of ohangKeys) {
    if (content.includes(`${key}(`) || content.includes(`${key} 기운`) || content.includes(`${key}이 부족`) || content.includes(`${key}가 부족`) || content.includes(`${key} 부족`)) {
      weakOhang.push(key);
    }
  }
  // 부족 키워드가 없으면 랜덤 2개 추천
  if (weakOhang.length === 0) {
    const shuffled = [...ohangKeys].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 2);
  }
  return weakOhang.slice(0, 2);
}

// 키워드 → 맥락 매칭용 태그
const KEYWORD_TAGS: { keywords: string[]; questions: string[] }[] = [
  { keywords: ["배우자", "결혼", "혼인", "웨딩"], questions: [
    "배우자 성격이 더 구체적으로 궁금해요",
    "결혼 생활에서 주의할 점이 있을까요?",
    "결혼 적령기가 사주적으로 언제예요?",
  ]},
  { keywords: ["연애", "썸", "고백", "인연", "이성"], questions: [
    "지금 만나는 사람이랑 잘 될 수 있을까요?",
    "내가 연애할 때 반복하는 패턴이 있어요?",
    "올해 새로운 인연이 들어오는 시기가 있어요?",
  ]},
  { keywords: ["궁합", "상대방", "두 사람", "합", "충"], questions: [
    "우리 둘이 싸우면 어떤 패턴이에요?",
    "이 사람이랑 장기적으로 갈 수 있을까요?",
    "서로 맞추려면 뭘 조심해야 해요?",
  ]},
  { keywords: ["재물", "돈", "투자", "사업", "수입"], questions: [
    "올해 재물운 좋은 달이 언제예요?",
    "사주적으로 나한테 맞는 재테크 방법은?",
    "부업이나 투잡에 맞는 분야가 있을까요?",
  ]},
  { keywords: ["직업", "이직", "적성", "커리어", "회사"], questions: [
    "올해 이직하기 좋은 타이밍이 있어요?",
    "나한테 맞는 업무 스타일은 뭐예요?",
    "사주로 본 리더십 유형이 궁금해요",
  ]},
  { keywords: ["건강", "체질", "스트레스", "컨디션"], questions: [
    "계절별로 특히 주의할 시기가 있어요?",
    "내 MBTI가 스트레스에 어떤 영향을 줘요?",
    "사주 체질에 맞는 음식이 있어요?",
  ]},
  { keywords: ["시기", "운세", "흐름", "대운", "세운", "올해", "내년"], questions: [
    "올해 하반기 운세가 궁금해요",
    "나한테 인생 전환점이 오는 시기가 있어요?",
    "올해 가장 조심해야 할 달은 언제예요?",
  ]},
  { keywords: ["MBTI", "성격", "유형"], questions: [
    "내 MBTI랑 사주가 충돌하는 부분이 있어?",
    "사주적으로 나한테 딱 맞는 MBTI 유형은?",
    "내 성격의 숨은 면이 사주에서 보여요?",
  ]},
  { keywords: ["도화살", "매력", "외모", "인기"], questions: [
    "내 매력 포인트가 사주에서 어떻게 나와요?",
    "도화살이 활성화되는 시기가 있어요?",
    "이성에게 어필되는 내 포인트는?",
  ]},
  { keywords: ["재회", "헤어", "이별", "전 남자", "전 여자", "전남친", "전여친"], questions: [
    "재회하면 패턴이 달라질 수 있어요?",
    "새로운 인연이 더 나을까요?",
    "이별 후 회복 시기가 궁금해요",
  ]},
];

// 다른 카테고리 전환 유도 질문
const CROSS_CATEGORY: Record<string, string[]> = {
  basic: ["올해 운세도 궁금해요", "연애운이 궁금해요", "재물운을 봐주세요"],
  yearly: ["연애운을 더 깊이 봐주세요", "재물운이 특히 궁금해요", "건강 쪽도 알려주세요"],
  love: ["결혼운도 궁금해요", "올해 전체 운세는 어때요?", "재물운도 봐주세요"],
  marriage: ["연애 성향 자체도 분석해주세요", "올해 운세 흐름이 궁금해요", "재물운은 어때요?"],
  reunion: ["새 연애운이 궁금해요", "올해 운세 전체가 궁금해요", "직업운은 어때요?"],
  wealth: ["직업 적성도 궁금해요", "올해 운세 전체를 봐주세요", "연애운은 어때요?"],
  career: ["재물운도 같이 알려주세요", "올해 운세가 궁금해요", "건강 관리도 봐주세요"],
  health: ["올해 전체 운세가 궁금해요", "직업 적성도 알려주세요", "재물운은 어때요?"],
  "lucky-items": ["올해 운세가 궁금해요", "연애운을 봐주세요", "재물운을 봐주세요"],
};

// 맥락 기반 후속 질문 (AI 답변 분석 + 이미 한 질문 제외)
function getFollowUpSuggestions(category: string, lastAssistantMsg?: string, askedQuestions?: string[]): string[] {
  const asked = new Set(askedQuestions || []);
  const result: string[] = [];

  // 1. AI 답변에서 키워드 매칭 → 맥락 관련 질문 (최대 2개)
  if (lastAssistantMsg) {
    const contextQuestions: string[] = [];
    for (const tag of KEYWORD_TAGS) {
      if (tag.keywords.some(kw => lastAssistantMsg.includes(kw))) {
        contextQuestions.push(...tag.questions);
      }
    }
    const filtered = contextQuestions.filter(q => !asked.has(q));
    const shuffled = [...new Set(filtered)].sort(() => Math.random() - 0.5);
    result.push(...shuffled.slice(0, 2));
  }

  // 2. 부족하면 카테고리 풀에서 보충
  if (result.length < 2) {
    const pool = FOLLOW_UP_POOL[category] || FOLLOW_UP_POOL.basic;
    const remaining = pool.filter(q => !asked.has(q) && !result.includes(q));
    const shuffled = remaining.sort(() => Math.random() - 0.5);
    result.push(...shuffled.slice(0, 2 - result.length));
  }

  // 3. 마지막 1개는 다른 카테고리 전환 유도
  const cross = CROSS_CATEGORY[category] || CROSS_CATEGORY.basic;
  const crossFiltered = cross.filter(q => !asked.has(q) && !result.includes(q));
  if (crossFiltered.length > 0) {
    result.push(crossFiltered[Math.floor(Math.random() * crossFiltered.length)]);
  }

  return result.slice(0, 3);
}

type Step = "input" | "category" | "partner-input" | "chatting";

// 메시지 렌더링 (가독성 개선)
function renderBold(text: string) {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, j) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={j} className="font-bold">{part.slice(2, -2)}</strong>;
    }
    return <span key={j}>{part}</span>;
  });
}

function MessageContent({ content }: { content: string }) {
  const lines = content.split("\n");

  return (
    <div className="space-y-3">
      {lines.map((line, i) => {
        if (!line.trim()) return null;

        // 제목 스타일 (## 또는 ### 으로 시작) — 볼드 처리 전에 체크
        if (line.startsWith("### ")) {
          return <h4 key={i} className="font-bold text-sm mt-4 mb-1" style={{ color: "#3182F6" }}>{renderBold(line.replace(/^###\s*/, ""))}</h4>;
        }
        if (line.startsWith("## ")) {
          return <h3 key={i} className="font-black text-base mt-5 mb-2" style={{ color: "#191F28" }}>{renderBold(line.replace(/^##\s*/, ""))}</h3>;
        }

        // **볼드** 처리
        const rendered = renderBold(line);

        // 리스트 아이템
        if (line.match(/^[-•]\s/)) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="shrink-0 mt-0.5" style={{ color: "#3182F6" }}>•</span>
              <span className="leading-relaxed">{rendered}</span>
            </div>
          );
        }

        // 일반 문단
        return <p key={i} className="leading-[1.8]">{rendered}</p>;
      })}
    </div>
  );
}

// AI 응답 맨 앞의 "한줄요약:" / "태그:" 마커를 분리 (후킹 카드용)
function parseHook(content: string): { hook: string; tag: string; body: string } {
  const lines = content.split("\n");
  let hook = "";
  let tag = "";
  const bodyLines: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    const hookM = t.match(/^한\s*줄\s*요약\s*[:：]\s*(.+)$/);
    const tagM = t.match(/^태\s*그\s*[:：]\s*(.+)$/);
    if (hookM && !hook) { hook = hookM[1].replace(/^["'“”]+|["'“”]+$/g, "").replace(/\*\*/g, "").trim(); continue; }
    if (tagM && !tag) { tag = tagM[1].replace(/\*\*/g, "").trim(); continue; }
    bodyLines.push(line);
  }
  return { hook, tag, body: bodyLines.join("\n").trim() };
}

// 결과 맨 위 "한 줄 후킹" 카드
function HookCard({ hook, tag }: { hook: string; tag: string }) {
  return (
    <div className="mb-3 rounded-2xl p-6 relative overflow-hidden animate-[fadeInUp_0.4s_ease-out]"
      style={{ background: "linear-gradient(135deg, #4F46E5 0%, #3182F6 55%, #06B6D4 100%)", boxShadow: "0 8px 24px rgba(49,130,246,0.25)" }}>
      <Sparkles className="w-6 h-6 mb-3" style={{ color: "rgba(255,255,255,0.95)" }} />
      <p className="text-lg sm:text-xl font-black leading-snug text-white">
        &ldquo;{hook}&rdquo;
      </p>
      {tag && (
        <p className="mt-3 text-xs font-bold tracking-wide" style={{ color: "rgba(255,255,255,0.78)" }}>
          {tag}
        </p>
      )}
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" /></div>}>
      <ChatPageInner />
    </Suspense>
  );
}

function ChatPageInner() {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get("category") || "";
  // 궁합 초대 링크로 들어온 경우(초대자 정보)
  const inviteParam = searchParams.get("invite") || "";
  const inviter = inviteParam ? decodeInvite(inviteParam) : null;
  const [step, setStep] = useState<Step>("input");
  const [mbti, setMbti] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [calendar, setCalendar] = useState<CalendarType>("solar");
  const [leap, setLeap] = useState(false);
  const [partnerCalendar, setPartnerCalendar] = useState<CalendarType>("solar");
  const [partnerLeap, setPartnerLeap] = useState(false);
  const [birthTime, setBirthTime] = useState("");
  const [birthTimeUnknown, setBirthTimeUnknown] = useState(false);
  const [gender, setGender] = useState<"male" | "female" | "">("");
  const [nickname, setNickname] = useState("");
  const [category, setCategory] = useState(initialCategory);

  // 상대방 정보 (연애운/궁합/재회운)
  const [wantPartner, setWantPartner] = useState(false);
  const [partnerMbti, setPartnerMbti] = useState("");
  const [partnerBirthDate, setPartnerBirthDate] = useState("");
  const [partnerBirthTime, setPartnerBirthTime] = useState("");
  const [partnerTimeUnknown, setPartnerTimeUnknown] = useState(false);
  const [partnerGender, setPartnerGender] = useState<"male" | "female" | "">("");

  // 유저 세션
  const [userId, setUserId] = useState<string | null>(null);

  // 저장된 프로필
  const [savedProfiles, setSavedProfiles] = useState<SavedProfile[]>([]);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveIsMe, setSaveIsMe] = useState(false);

  // 채팅 상태 (리셋되지 않도록 유지)
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingTip, setLoadingTip] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [analysisCount, setAnalysisCount] = useState(0);
  // 12/16 무료 맛보기 1회 + 4,900원 1회 리포트
  const [lastDepth, setLastDepth] = useState<string>("");
  const [paywall, setPaywall] = useState<"" | "used" | "followup">("");
  const [buyOpen, setBuyOpen] = useState(false);
  const [buyName, setBuyName] = useState("");
  const [buyPhone, setBuyPhone] = useState("");
  const [buyBusy, setBuyBusy] = useState(false);
  const [buyErr, setBuyErr] = useState("");
  // 출석 보상 '심층 분석권'
  const [premiumTickets, setPremiumTickets] = useState(0);
  const [useTicket, setUseTicket] = useState(true);
  useEffect(() => {
    try { setPremiumTickets(parseInt(localStorage.getItem("saju_premium_tickets") || "0", 10)); } catch {}
  }, []);
  const [sajuData, setSajuData] = useState<{
    ilju: string; ohang: Record<string, number>;
    yearPillar?: { gan: string; ji: string };
    monthPillar?: { gan: string; ji: string };
    dayPillar?: { gan: string; ji: string };
    timePillar?: { gan: string; ji: string } | null;
    tti?: string;
  } | null>(null);
  const [partnerSaju, setPartnerSaju] = useState<{ ilju: string; ohang: Record<string, number> } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const tipInterval = useRef<NodeJS.Timeout | null>(null);

  const birthParts = birthDate.split("-");
  const birthValid = birthParts[0]?.length === 4 && birthParts[1]?.length >= 1 && birthParts[2]?.length >= 1;
  // API용 YYYY-MM-DD 포맷 (0 패딩)
  // 음력이면 양력으로 바꾼 값 (계산·저장은 항상 양력)
  const birthSolar = birthValid ? toSolarDate(birthDate, calendar, leap) : null;
  const birthDateFormatted = birthSolar || "";
  const partnerBirthSolar = partnerBirthDate ? toSolarDate(partnerBirthDate, partnerCalendar, partnerLeap) : null;
  const canProceed = mbti && birthValid && !!birthSolar && gender && nickname.trim();

  // sessionStorage 복원 (뒤로가기 히스토리 보존)
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    try {
      const saved = sessionStorage.getItem("saju_chat_state");
      if (!saved) return;
      const s = JSON.parse(saved);
      if (s.messages?.length > 0) setMessages(s.messages);
      if (s.category) setCategory(s.category);
      if (s.mbti) setMbti(s.mbti);
      if (s.birthDate) setBirthDate(s.birthDate);
      if (s.birthTime) setBirthTime(s.birthTime);
      if (s.birthTimeUnknown) setBirthTimeUnknown(s.birthTimeUnknown);
      if (s.gender) setGender(s.gender);
      if (s.nickname) setNickname(s.nickname);
      if (s.sajuData) setSajuData(s.sajuData);
      if (s.partnerSaju) setPartnerSaju(s.partnerSaju);
      if (s.sessionId) setSessionId(s.sessionId);
      if (s.analysisCount) setAnalysisCount(s.analysisCount);
      if (s.lastDepth) setLastDepth(s.lastDepth);
      if (s.calendar === "lunar") { setCalendar("lunar"); setLeap(!!s.leap); }
      // 채팅 결과 화면으로 바로 복원하지 않는다. 새로 들어오면 항상 "어떤 걸 볼지"(카테고리)
      // 또는 정보입력부터 보여준다. 이전 대화는 카테고리 화면의 "이전 대화로 돌아가기"로 이어본다.
      // (URL에 category가 있으면 자동분석 로직이 처리하므로 건드리지 않는다.)
      // 궁합 초대로 들어온 경우엔 복원하지 않고 '내 정보 입력'부터 보여준다.
      if (!initialCategory && !inviter && (s.step === "chatting" || s.step === "category")) {
        if (s.mbti && s.birthDate && s.gender) setStep("category");
      }
    } catch {}
  }, []);

  // 궁합 초대 진입 시: 카테고리를 연애·궁합으로 고정하고 초대자를 상대방으로 세팅
  const inviteAppliedRef = useRef(false);
  useEffect(() => {
    if (!inviter || inviteAppliedRef.current) return;
    inviteAppliedRef.current = true;
    setCategory("love");
    setWantPartner(true);
    setPartnerMbti(inviter.mbti || "");
    setPartnerBirthDate(inviter.birthDate || "");
    setPartnerBirthTime(inviter.birthTime || "");
    setPartnerTimeUnknown(!inviter.birthTime);
    setPartnerGender((inviter.gender as "male" | "female") || "");
    setStep("input");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // sessionStorage 저장 (상태 변경 시마다)
  useEffect(() => {
    if (!restoredRef.current) return;
    try {
      sessionStorage.setItem("saju_chat_state", JSON.stringify({
        messages, category, mbti, birthDate, birthTime, birthTimeUnknown,
        gender, nickname, sajuData, partnerSaju, step, sessionId, analysisCount, lastDepth, calendar, leap,
      }));
    } catch {}
  }, [messages, category, mbti, birthDate, birthTime, birthTimeUnknown, gender, nickname, sajuData, partnerSaju, step, sessionId, analysisCount, lastDepth, calendar, leap]);

  // 닉네임 localStorage 저장/불러오기
  useEffect(() => {
    const saved = localStorage.getItem("saju_nickname");
    if (saved) setNickname(saved);
  }, []);
  useEffect(() => {
    if (nickname.trim()) localStorage.setItem("saju_nickname", nickname.trim());
  }, [nickname]);

  // 유저 세션 체크 (안정적으로)
  useEffect(() => {
    const supabase = createClient();
    // 먼저 세션 확인
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        setUserId(data.session.user.id);
      }
    });
    // 세션 변경 감지
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id || null);
    });
    return () => subscription.unsubscribe();
  }, []);

  // 저장된 프로필 불러오기
  useEffect(() => {
    loadSavedProfiles();
  }, [userId]);

  // URL category 파라미터로 직접 진입 시 자동 분석 시작 (프로필 있을 때)
  const autoStartedRef = useRef(false);

  const loadSavedProfiles = async () => {
    const guestId = getGuestId();
    const params = userId ? `userId=${userId}` : `guestId=${guestId}`;
    try {
      const res = await fetch(`/api/profiles?${params}`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setSavedProfiles(data);
        // "나" 프로필이 있으면 자동으로 정보 채우기
        const myProfile = data.find((p: SavedProfile) => p.is_me);
        if (myProfile && !mbti && !birthDate) {
          setMbti(myProfile.mbti || "");
          setBirthDate(myProfile.birth_date || "");
          setBirthTime(myProfile.birth_time || "");
          setGender((myProfile.gender as "male" | "female") || "");
          if (myProfile.birth_time === null) setBirthTimeUnknown(true);

          // initialCategory가 있고, 프로필 정보가 충분하면 바로 분석 시작
          if (initialCategory && !autoStartedRef.current && myProfile.mbti && myProfile.birth_date && myProfile.gender) {
            autoStartedRef.current = true;
            const savedNickname = localStorage.getItem("saju_nickname") || myProfile.name || "사주 주인공";
            setNickname(savedNickname);
            setCategory(initialCategory);
            setStep("chatting");
            // state가 아직 반영 안 됐으므로 프로필 데이터로 직접 API 호출
            setLoading(true);
            fetch("/api/chat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                mbti: myProfile.mbti,
                birthDate: myProfile.birth_date,
                birthTime: myProfile.birth_time || null,
                gender: myProfile.gender,
                nickname: savedNickname,
                category: initialCategory,
                userId: userId || undefined,
                guestId: getGuestId(),
              }),
            }).then(r => r.json()).then(apiData => {
              if (apiData.error === "paywall") {
                setPaywall(apiData.reason || "used");
              } else if (apiData.error) {
                setMessages(prev => [...prev, { role: "assistant", content: apiData.message || apiData.error }]);
              } else {
                setMessages(prev => [...prev, { role: "assistant", content: apiData.result }]);
                setLastDepth(apiData.depth || "");
                if (apiData.sessionId) setSessionId(apiData.sessionId);
                if (apiData.saju) setSajuData({
                  ilju: apiData.saju.ilju || "", ohang: apiData.saju.ohang || {},
                  yearPillar: apiData.saju.yearPillar, monthPillar: apiData.saju.monthPillar,
                  dayPillar: apiData.saju.dayPillar, timePillar: apiData.saju.timePillar,
                  tti: apiData.saju.tti,
                });
                setAnalysisCount(prev => prev + 1);
              }
              setLoading(false);
            }).catch(() => {
              setMessages(prev => [...prev, { role: "assistant", content: "네트워크 오류가 발생했어요. 잠시 후 다시 시도해주세요." }]);
              setLoading(false);
            });
          }
        }
      }
    } catch {}
  };

  const saveProfile = async (name: string, isMe: boolean) => {
    const guestId = getGuestId();
    try {
      await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId, guestId, name, isMe,
          mbti, birthDate: birthDateFormatted, birthTime: birthTimeUnknown ? null : birthTime || null, gender,
        }),
      });
      loadSavedProfiles();
      setShowSaveForm(false);
      setSaveName("");
    } catch {}
  };

  const savePartnerProfile = async (name: string) => {
    const guestId = getGuestId();
    try {
      await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId, guestId, name, isMe: false,
          mbti: partnerMbti, birthDate: partnerBirthSolar || partnerBirthDate,
          birthTime: partnerTimeUnknown ? null : partnerBirthTime || null,
          gender: partnerGender,
        }),
      });
      loadSavedProfiles();
    } catch {}
  };

  const deleteProfile = async (id: string) => {
    try {
      await fetch(`/api/profiles?id=${id}`, { method: "DELETE" });
      loadSavedProfiles();
    } catch {}
  };

  const loadProfile = (profile: SavedProfile) => {
    setMbti(profile.mbti || "");
    setBirthDate(profile.birth_date || "");
    setCalendar("solar"); setLeap(false);
    setBirthTime(profile.birth_time || "");
    setBirthTimeUnknown(!profile.birth_time);
    setGender((profile.gender as "male" | "female") || "");
  };

  const loadPartnerProfile = (profile: SavedProfile) => {
    setPartnerMbti(profile.mbti || "");
    setPartnerBirthDate(profile.birth_date || "");
    setPartnerCalendar("solar"); setPartnerLeap(false);
    setPartnerBirthTime(profile.birth_time || "");
    setPartnerTimeUnknown(!profile.birth_time);
    setPartnerGender((profile.gender as "male" | "female") || "");
  };

  // 자동 스크롤 — 새 분석/질문이 시작되면 그 위치(로딩)가 화면 상단에 바로 보이도록
  const lastUserMsgRef = useRef<HTMLDivElement>(null);
  const loadingRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const lastMsg = messages[messages.length - 1];
    if (lastMsg?.role === "user") {
      // 후속 질문: 내 질문을 상단에 표시
      lastUserMsgRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (loading) {
      // 카테고리 선택 등으로 새 분석 시작 → 로딩 화면을 바로 상단에 보여준다
      requestAnimationFrame(() => loadingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }, [messages, loading]);

  // 로딩 팁 로테이션 (MBTI별 팁 포함)
  useEffect(() => {
    if (loading) {
      const tips = getLoadingTips(mbti);
      setLoadingTip(tips[Math.floor(Math.random() * tips.length)]);
      tipInterval.current = setInterval(() => {
        setLoadingTip(tips[Math.floor(Math.random() * tips.length)]);
      }, 3500);
    } else {
      if (tipInterval.current) clearInterval(tipInterval.current);
    }
    return () => { if (tipInterval.current) clearInterval(tipInterval.current); };
  }, [loading, mbti]);

  // 게스트 ID
  const getGuestId = () => {
    if (typeof window === "undefined") return "";
    let id = localStorage.getItem("guest_id");
    if (!id) { id = crypto.randomUUID(); localStorage.setItem("guest_id", id); }
    return id;
  };

  // API 호출
  const callAnalysis = useCallback(async (cat: string, extraParams: Record<string, any> = {}) => {
    setLoading(true);
    const ticketUsed = premiumTickets > 0 && useTicket;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mbti,
          birthDate: birthDateFormatted,
          birthTime: birthTimeUnknown ? null : birthTime || null,
          gender,
          nickname: nickname || undefined,
          category: cat,
          userId: userId || undefined,
          guestId: getGuestId(),
          usePremiumTicket: ticketUsed,
          ...extraParams,
        }),
      });
      const data = await res.json();
      if (data.error === "paywall") {
        setPaywall(data.reason || "used");
        setMessages(prev => prev.length && prev[prev.length - 1].role === "system" ? prev.slice(0, -1) : prev);
      } else if (data.error) {
        setMessages(prev => [...prev, { role: "assistant", content: data.message || data.error }]);
      } else {
        setPaywall("");
        setLastDepth(data.depth || "");
        // 분석권 사용 성공 → 1장 차감
        if (ticketUsed) {
          const left = Math.max(0, premiumTickets - 1);
          try { localStorage.setItem("saju_premium_tickets", String(left)); } catch {}
          setPremiumTickets(left);
        }
        setMessages(prev => [...prev, { role: "assistant", content: data.result }]);
        if (data.sessionId) setSessionId(data.sessionId);
        if (data.saju) setSajuData({
          ilju: data.saju.ilju || "",
          ohang: data.saju.ohang || {},
          yearPillar: data.saju.yearPillar,
          monthPillar: data.saju.monthPillar,
          dayPillar: data.saju.dayPillar,
          timePillar: data.saju.timePillar,
          tti: data.saju.tti,
        });
        if (data.partnerSaju) setPartnerSaju({ ilju: data.partnerSaju.ilju || "", ohang: data.partnerSaju.ohang || {} });
        setAnalysisCount(prev => prev + 1);
      }
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "네트워크 오류가 발생했어요. 잠시 후 다시 시도해주세요." }]);
    }
    setLoading(false);
  }, [mbti, birthDate, calendar, leap, birthTime, birthTimeUnknown, gender, nickname, userId, premiumTickets, useTicket]);

  // 분석 시작
  const handleStartAnalysis = (cat: string) => {
    setCategory(cat);
    // 상대방 정보 입력이 필요한 카테고리인지 체크
    if (PARTNER_CATEGORIES.includes(cat)) {
      setWantPartner(false);
      setStep("partner-input");
      return;
    }
    startChatting(cat);
  };

  // 채팅 시작 (기존 메시지 유지하면서 새 분석 추가)
  const startChatting = (cat: string, partnerParams: Record<string, any> = {}) => {
    setStep("chatting");
    // 비커플 카테고리면 partnerSaju 초기화
    if (!PARTNER_CATEGORIES.includes(cat)) setPartnerSaju(null);
    // 이전 대화가 있으면 구분선 추가
    if (messages.length > 0) {
      const catLabel = CATEGORIES.find(c => c.key === cat)?.label || cat;
      setMessages(prev => [...prev, { role: "system", content: `── ${catLabel} 분석 시작 ──` }]);
    }
    callAnalysis(cat, partnerParams);
  };

  // 상대방 프로필 저장 팝업
  const [showPartnerSave, setShowPartnerSave] = useState(false);
  const [partnerSaveName, setPartnerSaveName] = useState("");

  // 상대방 정보 포함 분석 시작
  const handleStartWithPartner = () => {
    const params = wantPartner ? {
      partnerMbti: partnerMbti || null,
      partnerBirthDate: partnerBirthSolar || null,
      partnerBirthTime: partnerTimeUnknown ? null : partnerBirthTime || null,
      partnerGender: partnerGender || null,
    } : {};
    // 상대방 정보가 있고, 아직 저장 안 된 새 정보면 저장 여부 묻기
    if (wantPartner && partnerBirthDate) {
      const alreadySaved = savedProfiles.some(p =>
        p.birth_date === partnerBirthSolar && p.mbti === (partnerMbti || null)
      );
      if (!alreadySaved) {
        setShowPartnerSave(true);
      }
    }
    startChatting(category, params);
  };

  // 후속 질문
  const handleSend = async (customMessage?: string) => {
    const userMsg = (customMessage || input).trim();
    if (!userMsg || loading) return;
    if (!customMessage) setInput("");
    setMessages(prev => [...prev, { role: "user", content: userMsg }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mbti, birthDate: birthDateFormatted,
          birthTime: birthTimeUnknown ? null : birthTime || null,
          gender, category,
          nickname: nickname || undefined,
          sessionId, message: userMsg, isFollowUp: true,
          userId: userId || undefined,
          guestId: getGuestId(),
        }),
      });
      const data = await res.json();
      if (data.error === "paywall") {
        setPaywall(data.reason || "followup");
        setMessages(prev => prev.slice(0, -1));
        setInput(userMsg);
      } else if (data.error) {
        setMessages(prev => [...prev, { role: "assistant", content: data.message || data.error }]);
      } else {
        setMessages(prev => [...prev, { role: "assistant", content: data.result }]);
      }
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "오류가 발생했어요. 다시 시도해주세요." }]);
    }
    setLoading(false);
  };

  // ── 4,900원 1회 리포트 결제 (끌림 이니시스 · 포트원 V2) ──
  const normPhone = (p: string) => p.replace(/[^0-9]/g, "");
  const openBuy = () => {
    if (!paymentEnabled()) { alert("결제 준비 중이에요. 잠시 후 다시 시도해주세요."); return; }
    setBuyErr("");
    try {
      setBuyName(localStorage.getItem("saju_buyer_name") || "");
      setBuyPhone(localStorage.getItem("saju_buyer_phone") || "");
    } catch {}
    setBuyOpen(true);
  };

  // 결제 확인 → 이용권 지급 → 같은 주제로 리포트 분석 바로 시작
  const finishReport = async (paymentId: string, cat: string) => {
    const r = await fetch("/api/report/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentId, guestId: getGuestId() }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || "결제 확인에 실패했어요.");
    try { sessionStorage.removeItem("saju_report_pending"); } catch {}
    setPaywall("");
    setLastDepth("");
    startChatting(cat || category || "basic");
  };

  const payReport = async () => {
    setBuyErr("");
    const phone = normPhone(buyPhone);
    if (buyName.trim().length < 2) return setBuyErr("이름을 입력해주세요.");
    if (!/^01[0-9]{8,9}$/.test(phone)) return setBuyErr("휴대폰 번호를 정확히 입력해주세요.");
    setBuyBusy(true);
    try {
      try { localStorage.setItem("saju_buyer_name", buyName.trim()); localStorage.setItem("saju_buyer_phone", phone); } catch {}
      const cat = category || "basic";
      const paymentId = `saju-${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
      try { sessionStorage.setItem("saju_report_pending", JSON.stringify({ paymentId, cat })); } catch {}
      const PortOne = await loadPortOne();
      const back = new URL(window.location.origin + "/chat");
      back.searchParams.set("pgReturn", "report");
      back.searchParams.set("paymentId", paymentId);
      const res = await PortOne.requestPayment({
        storeId: PORTONE_STORE_ID,
        channelKey: PORTONE_CHANNEL_KEY,
        paymentId,
        orderName: REPORT_ORDER_NAME,
        totalAmount: REPORT_PRICE,
        currency: "CURRENCY_KRW",
        payMethod: "CARD",
        // 이니시스 V2: 이름·휴대폰·이메일 필수 — 이메일은 결제 id 기반 대체 주소
        customer: { fullName: buyName.trim(), phoneNumber: phone, email: `${paymentId}@kkeullim.kr` },
        customData: JSON.stringify({ guestId: getGuestId(), userId: userId || null, category: cat }),
        redirectUrl: back.toString(), // 휴대폰 결제 필수
      });
      if (res?.code != null) throw new Error((res.message as string) || "결제가 취소되었어요.");
      setBuyOpen(false);
      await finishReport(paymentId, cat);
    } catch (e) {
      setBuyErr(e instanceof Error ? e.message : "결제 중 오류가 발생했어요.");
    } finally {
      setBuyBusy(false);
    }
  };

  // 휴대폰 결제 후 돌아왔을 때 (redirectUrl)
  const pgHandledRef = useRef(false);
  useEffect(() => {
    if (pgHandledRef.current) return;
    if (searchParams.get("pgReturn") !== "report") return;
    if (!mbti || !birthDate || !gender) return; // 이전 입력이 복원될 때까지 대기
    pgHandledRef.current = true;
    const paymentId = searchParams.get("paymentId") || "";
    let cat = "basic";
    try { cat = JSON.parse(sessionStorage.getItem("saju_report_pending") || "{}").cat || category || "basic"; } catch {}
    window.history.replaceState(null, "", "/chat");
    if (searchParams.get("code")) { setStep("chatting"); setPaywall("used"); return; } // 결제 취소·실패
    if (!nickname) setNickname(localStorage.getItem("saju_nickname") || "사주 주인공");
    finishReport(paymentId, cat).catch(err => {
      setStep("chatting");
      setPaywall("used");
      alert(`${err instanceof Error ? err.message : "결제 확인 실패"}\n카드 승인 문자를 받으셨다면 다시 결제하지 마시고 kde0130@naver.com으로 알려주세요.`);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mbti, birthDate, gender]);

  // 다른 카테고리로 전환 (채팅 유지)
  const handleSwitchCategory = () => {
    setStep("category");
  };

  // 궁합 초대 링크 공유 (내 정보를 담아서)
  const [inviteCopied, setInviteCopied] = useState(false);
  const handleInviteShare = async () => {
    if (!mbti || !birthValid || !gender) return;
    const token = encodeInvite({
      mbti,
      birthDate: birthDateFormatted,
      birthTime: birthTimeUnknown ? null : birthTime || null,
      gender,
      nickname: nickname || "친구",
    });
    const url = `${window.location.origin}/chat?invite=${token}`;
    const shareText = `[합리적 미신] ${nickname || "내"} 사주랑 너랑 궁합 보자! 💕\n${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "궁합 보기", text: shareText, url });
      } else {
        await navigator.clipboard.writeText(shareText);
        setInviteCopied(true);
        setTimeout(() => setInviteCopied(false), 2000);
      }
    } catch {}
  };

  // 링크 복사
  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  // 뒤로가기 (리셋하지 않음)
  const handleBack = () => {
    if (step === "chatting") {
      setStep("category");
    } else if (step === "partner-input") {
      setStep("category");
    } else if (step === "category") {
      setStep("input");
    }
  };

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: "#F8FAFB" }}>
      {/* Header */}
      <header className="sticky top-0 z-50 backdrop-blur-lg px-5 py-4" style={{ backgroundColor: "rgba(248,250,251,0.9)", borderBottom: "1px solid #E5E8EB" }}>
        <div className="mx-auto max-w-2xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            {step === "input" ? (
              <Link href="/" className="p-1"><ArrowLeft className="w-5 h-5" style={{ color: "#4E5968" }} /></Link>
            ) : (
              <button onClick={handleBack} className="p-1"><ArrowLeft className="w-5 h-5" style={{ color: "#4E5968" }} /></button>
            )}
            <a href="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
              <Sparkles className="w-5 h-5" style={{ color: "#3182F6" }} />
              <span className="font-bold" style={{ color: "#191F28" }}>합리적 미신</span>
            </a>
          </div>
          <div className="flex items-center gap-2">
            {step === "chatting" && (
              <>
                <button onClick={handleSwitchCategory}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                  style={{ backgroundColor: "#F2F4F6", color: "#6B7684" }}>
                  다른 운세 보기
                </button>
                <button onClick={handleCopyLink} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                  style={{ backgroundColor: copied ? "#E8F5E9" : "#F2F4F6", color: copied ? "#2E7D32" : "#6B7684" }}>
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                  {copied ? "복사!" : "공유"}
                </button>
              </>
            )}
            {userId && (
              <Link href="/mypage" className="p-1.5 rounded-lg transition-all" style={{ backgroundColor: "#F2F4F6" }}>
                <UserCircle className="w-5 h-5" style={{ color: "#3182F6" }} />
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 mx-auto max-w-2xl w-full px-5 py-8">
        {/* Step 1: Input */}
        {step === "input" && (
          <div className="space-y-8">
            {/* 궁합 초대 배너 */}
            {inviter && (
              <div className="rounded-2xl p-5 text-center" style={{ background: "linear-gradient(135deg, #FCE4EC 0%, #F3E5F5 100%)", border: "1px solid #F8BBD0" }}>
                <p className="text-3xl mb-2">💕</p>
                <p className="text-base font-black" style={{ color: "#191F28" }}>
                  {inviter.nickname || "누군가"}님이 궁합을 보고 싶어해요!
                </p>
                <p className="text-xs mt-1.5" style={{ color: "#6B7684" }}>
                  내 정보만 입력하면 둘의 궁합 결과가 바로 나와요
                </p>
              </div>
            )}
            <div className="text-center">
              <h1 className="text-2xl font-black mb-2" style={{ color: "#191F28" }}>내 정보 입력</h1>
              <p className="text-sm" style={{ color: "#8B95A1" }}>정확한 분석을 위해 아래 정보를 입력해주세요</p>
            </div>

            {/* 저장된 프로필 목록 */}
            {savedProfiles.length > 0 && (
              <div>
                <label className="text-sm font-bold mb-3 block" style={{ color: "#191F28" }}>저장된 프로필</label>
                <div className="flex gap-2 overflow-x-auto pb-2">
                  {savedProfiles.map(profile => (
                    <button key={profile.id} onClick={() => loadProfile(profile)}
                      className="shrink-0 flex items-center gap-2 px-4 py-3 rounded-2xl transition-all hover:shadow-md group relative"
                      style={{ backgroundColor: profile.is_me ? "#EBF4FF" : "#FFFFFF", border: profile.is_me ? "2px solid #3182F6" : "1px solid #E5E8EB" }}>
                      <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold"
                        style={{ backgroundColor: profile.is_me ? "#3182F6" : "#F2F4F6", color: profile.is_me ? "#FFFFFF" : "#4E5968" }}>
                        {profile.is_me ? <User className="w-4 h-4" /> : profile.name.charAt(0)}
                      </div>
                      <div className="text-left">
                        <p className="text-xs font-bold" style={{ color: "#191F28" }}>
                          {profile.name} {profile.is_me && <span className="text-[10px] font-medium" style={{ color: "#3182F6" }}>나</span>}
                        </p>
                        <p className="text-[10px]" style={{ color: "#8B95A1" }}>{profile.mbti || "?"} · {profile.birth_date}</p>
                      </div>
                      <button onClick={(e) => { e.stopPropagation(); deleteProfile(profile.id); }}
                        className="absolute -top-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        style={{ backgroundColor: "#F04452", color: "#FFFFFF" }}>
                        <X className="w-3 h-3" />
                      </button>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* MBTI */}
            <div>
              <label className="text-sm font-bold mb-3 block" style={{ color: "#191F28" }}>MBTI</label>
              <div className="grid grid-cols-4 gap-2">
                {MBTI_TYPES.map(type => (
                  <button key={type} onClick={() => setMbti(type)} className="py-2.5 rounded-xl text-sm font-bold transition-all"
                    style={{ backgroundColor: mbti === type ? "#3182F6" : "#FFFFFF", color: mbti === type ? "#FFFFFF" : "#4E5968", border: mbti === type ? "2px solid #3182F6" : "1px solid #E5E8EB" }}>
                    {type}
                  </button>
                ))}
              </div>
            </div>
            {/* Birth Date */}
            <div>
              <label className="text-sm font-bold mb-3 block" style={{ color: "#191F28" }}>생년월일</label>
              <CalendarToggle calendar={calendar} setCalendar={setCalendar} leap={leap} setLeap={setLeap} solar={birthValid ? birthSolar : ""} />
              <div className="flex items-center gap-2">
                <input
                  type="text" inputMode="numeric" placeholder="YYYY" maxLength={4}
                  value={birthDate.split("-")[0] || ""}
                  onChange={e => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 4);
                    const parts = birthDate.split("-");
                    const newDate = [v, parts[1] || "", parts[2] || ""].join("-");
                    setBirthDate(newDate);
                    if (v.length === 4) (e.target.nextElementSibling?.nextElementSibling as HTMLInputElement)?.focus();
                  }}
                  className="w-[72px] px-3 py-3.5 rounded-xl text-sm text-center outline-none"
                  style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB", color: "#191F28" }}
                />
                <span className="text-sm" style={{ color: "#8B95A1" }}>년</span>
                <input
                  type="text" inputMode="numeric" placeholder="MM" maxLength={2}
                  value={birthDate.split("-")[1] || ""}
                  onChange={e => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 2);
                    const parts = birthDate.split("-");
                    const newDate = [parts[0] || "", v, parts[2] || ""].join("-");
                    setBirthDate(newDate);
                    if (v.length === 2) (e.target.nextElementSibling?.nextElementSibling as HTMLInputElement)?.focus();
                  }}
                  className="w-[52px] px-3 py-3.5 rounded-xl text-sm text-center outline-none"
                  style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB", color: "#191F28" }}
                />
                <span className="text-sm" style={{ color: "#8B95A1" }}>월</span>
                <input
                  type="text" inputMode="numeric" placeholder="DD" maxLength={2}
                  value={birthDate.split("-")[2] || ""}
                  onChange={e => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 2);
                    const parts = birthDate.split("-");
                    const newDate = [parts[0] || "", parts[1] || "", v].join("-");
                    setBirthDate(newDate);
                  }}
                  className="w-[52px] px-3 py-3.5 rounded-xl text-sm text-center outline-none"
                  style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB", color: "#191F28" }}
                />
                <span className="text-sm" style={{ color: "#8B95A1" }}>일</span>
              </div>
            </div>
            {/* Birth Time */}
            <div>
              <label className="text-sm font-bold mb-3 block" style={{ color: "#191F28" }}>태어난 시간</label>
              <div className="flex items-center gap-3">
                <input type="time" value={birthTime} onChange={e => setBirthTime(e.target.value)} disabled={birthTimeUnknown}
                  className="flex-1 px-4 py-3.5 rounded-xl text-sm disabled:opacity-40 outline-none" style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB", color: birthTime ? "#191F28" : "#8B95A1" }} />
                <label className="flex items-center gap-2 cursor-pointer shrink-0">
                  <input type="checkbox" checked={birthTimeUnknown} onChange={e => { setBirthTimeUnknown(e.target.checked); if (e.target.checked) setBirthTime(""); }} className="w-4 h-4 rounded accent-blue-500" />
                  <span className="text-sm" style={{ color: "#6B7684" }}>모름</span>
                </label>
              </div>
              <p className="text-xs mt-2" style={{ color: "#8B95A1" }}>시간을 알면 더 정확한 분석이 가능해요</p>
            </div>
            {/* Gender */}
            <div>
              <label className="text-sm font-bold mb-3 block" style={{ color: "#191F28" }}>성별</label>
              <div className="grid grid-cols-2 gap-3">
                {[{ key: "female" as const, label: "여성" }, { key: "male" as const, label: "남성" }].map(g => (
                  <button key={g.key} onClick={() => setGender(g.key)} className="py-3.5 rounded-xl text-sm font-bold transition-all"
                    style={{ backgroundColor: gender === g.key ? "#3182F6" : "#FFFFFF", color: gender === g.key ? "#FFFFFF" : "#4E5968", border: gender === g.key ? "2px solid #3182F6" : "1px solid #E5E8EB" }}>
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
            {/* 저장 폼 */}
            {showSaveForm && canProceed && (
              <div className="p-4 rounded-2xl space-y-3" style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB" }}>
                <p className="text-sm font-bold" style={{ color: "#191F28" }}>프로필 저장</p>
                <input value={saveName} onChange={e => setSaveName(e.target.value)} placeholder="이름 (예: 나, 남자친구, 엄마)"
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none" style={{ backgroundColor: "#F8FAFB", border: "1px solid #E5E8EB", color: "#191F28" }} />
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={saveIsMe} onChange={e => setSaveIsMe(e.target.checked)} className="w-4 h-4 rounded accent-blue-500" />
                  <span className="text-sm" style={{ color: "#6B7684" }}>내 프로필로 설정 (다음에 자동 불러오기)</span>
                </label>
                <div className="flex gap-2">
                  <button onClick={() => setShowSaveForm(false)} className="flex-1 py-2.5 rounded-xl text-sm font-bold" style={{ backgroundColor: "#F2F4F6", color: "#4E5968" }}>취소</button>
                  <button onClick={() => saveName && saveProfile(saveName, saveIsMe)} disabled={!saveName}
                    className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-40" style={{ backgroundColor: "#3182F6" }}>저장</button>
                </div>
              </div>
            )}

            {/* 닉네임 (필수) */}
            <div>
              <label className="text-sm font-bold mb-3 block" style={{ color: "#191F28" }}>
                닉네임 <span className="text-xs font-normal" style={{ color: "#F04452" }}>*필수</span>
              </label>
              <input type="text" value={nickname} onChange={e => setNickname(e.target.value)}
                placeholder="분석에서 불릴 이름 (예: 동은, 블카, 민지)"
                maxLength={10}
                className="w-full px-4 py-3.5 rounded-xl text-sm outline-none"
                style={{ backgroundColor: "#FFFFFF", border: nickname ? "2px solid #3182F6" : "1px solid #E5E8EB", color: "#191F28" }} />
              <p className="text-xs mt-2" style={{ color: "#3182F6" }}>AI가 닉네임으로 친근하게 불러줘요 ✨</p>
            </div>

            {/* 프로필 저장 안내 배너 */}
            {canProceed && !showSaveForm && savedProfiles.length === 0 && (
              <button onClick={() => setShowSaveForm(true)}
                className="w-full flex items-center gap-3 p-4 rounded-2xl text-left transition-all hover:shadow-md"
                style={{ backgroundColor: "#EBF4FF", border: "2px dashed #3182F6" }}>
                <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: "#3182F6" }}>
                  <Save className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-sm font-bold" style={{ color: "#191F28" }}>내 정보 저장하기</p>
                  <p className="text-xs mt-0.5" style={{ color: "#6B7684" }}>저장하면 다음에 바로 불러올 수 있어요</p>
                </div>
              </button>
            )}

            <div className="flex gap-3">
              {canProceed && !showSaveForm && savedProfiles.length > 0 && (
                <button onClick={() => setShowSaveForm(true)}
                  className="flex items-center justify-center gap-2 px-5 py-4 rounded-2xl text-sm font-bold transition-all hover:scale-[1.01]"
                  style={{ backgroundColor: "#EBF4FF", color: "#3182F6", border: "1px solid #3182F6" }}>
                  <Save className="w-4 h-4" /> 저장
                </button>
              )}
              <button onClick={() => {
                if (inviter) {
                  // 궁합 초대: 내 정보 입력 후 바로 초대자와의 연애·궁합 분석
                  if (!nickname.trim()) setNickname("나");
                  startChatting("love", {
                    partnerMbti: inviter.mbti || null,
                    partnerBirthDate: inviter.birthDate || null,
                    partnerBirthTime: inviter.birthTime || null,
                    partnerGender: inviter.gender || null,
                  });
                } else if (initialCategory) {
                  if (!nickname.trim()) setNickname("사주 주인공");
                  handleStartAnalysis(initialCategory);
                } else {
                  setStep("category");
                }
              }} disabled={!mbti || !birthDate || !birthSolar || !gender || (!nickname.trim() && !initialCategory && !inviter)}
                className="flex-1 py-4 rounded-2xl text-base font-bold text-white transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-40"
                style={{ backgroundColor: inviter ? "#EC4899" : "#3182F6" }}>
                {inviter ? "💕 궁합 보기" : initialCategory ? "분석 시작" : "다음"}
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Category */}
        {step === "category" && (
          <div className="space-y-8">
            <div className="text-center">
              <h1 className="text-2xl font-black mb-2" style={{ color: "#191F28" }}>무엇이 궁금하세요?</h1>
              <p className="text-sm" style={{ color: "#8B95A1" }}>{mbti} · {birthDate} · {gender === "female" ? "여성" : "남성"}</p>
            </div>

            {/* 심층 분석권 사용 토글 (출석 보상 보유 시) */}
            {false && premiumTickets > 0 && (
              <button onClick={() => setUseTicket(v => !v)}
                className="w-full flex items-center gap-3 p-4 rounded-2xl text-left transition-all"
                style={{ backgroundColor: useTicket ? "#FFF7ED" : "#F8FAFB", border: useTicket ? "2px solid #F97316" : "1px solid #E5E8EB" }}>
                <span className="text-2xl shrink-0">🎟</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold" style={{ color: "#191F28" }}>심층 분석권 {premiumTickets}장 보유</p>
                  <p className="text-xs" style={{ color: "#6B7684" }}>{useTicket ? "이번 분석을 더 깊게 받아요 (1장 사용)" : "탭하면 이번 분석에 사용해요"}</p>
                </div>
                <div className="w-10 h-6 rounded-full p-0.5 shrink-0 transition-all" style={{ backgroundColor: useTicket ? "#F97316" : "#D1D5DB" }}>
                  <div className="w-5 h-5 rounded-full bg-white transition-transform" style={{ transform: useTicket ? "translateX(16px)" : "translateX(0)" }} />
                </div>
              </button>
            )}

            <div className="grid grid-cols-2 gap-3">
              {CATEGORIES.map(cat => (
                <button key={cat.key} onClick={() => handleStartAnalysis(cat.key)}
                  className="flex items-center gap-3 p-5 rounded-2xl text-left transition-all hover:shadow-md hover:-translate-y-0.5"
                  style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB" }}>
                  <span className="text-2xl shrink-0">{cat.emoji}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold" style={{ color: "#191F28" }}>{cat.label}</span>
                    <span className="block text-[11px] mt-0.5 leading-tight" style={{ color: "#8B95A1" }}>{cat.teaser}</span>
                  </span>
                </button>
              ))}
            </div>
            {messages.length > 0 && (
              <button onClick={() => setStep("chatting")} className="w-full py-3 rounded-2xl text-sm font-bold transition-all"
                style={{ backgroundColor: "#3182F6", color: "#FFFFFF" }}>
                이전 대화로 돌아가기
              </button>
            )}
            <button onClick={() => setStep("input")} className="w-full py-3 text-sm font-medium" style={{ color: "#8B95A1" }}>← 정보 수정하기</button>
          </div>
        )}

        {/* Step 2.5: 상대방 정보 (연애·궁합/결혼운/재회운) */}
        {step === "partner-input" && (
          <div className="space-y-6">
            <div className="text-center">
              <h1 className="text-2xl font-black mb-2" style={{ color: "#191F28" }}>
                {CATEGORIES.find(c => c.key === category)?.emoji} {CATEGORIES.find(c => c.key === category)?.label}
              </h1>
              <p className="text-sm" style={{ color: "#8B95A1" }}>
                상대방 정보를 추가하면 더 정확한 분석이 가능해요
              </p>
            </div>

            {/* 상대방 정보 입력 여부 선택 */}
            {(
              <div className="grid grid-cols-2 gap-3">
                <button onClick={() => setWantPartner(false)}
                  className="p-4 rounded-2xl text-center transition-all"
                  style={{ backgroundColor: !wantPartner ? "#3182F6" : "#FFFFFF", color: !wantPartner ? "#FFFFFF" : "#4E5968", border: !wantPartner ? "2px solid #3182F6" : "1px solid #E5E8EB" }}>
                  <p className="text-sm font-bold">나만 분석</p>
                  <p className="text-xs mt-1 opacity-70">내 사주만으로 분석</p>
                </button>
                <button onClick={() => setWantPartner(true)}
                  className="p-4 rounded-2xl text-center transition-all"
                  style={{ backgroundColor: wantPartner ? "#3182F6" : "#FFFFFF", color: wantPartner ? "#FFFFFF" : "#4E5968", border: wantPartner ? "2px solid #3182F6" : "1px solid #E5E8EB" }}>
                  <div className="flex items-center justify-center gap-1">
                    <UserPlus className="w-4 h-4" />
                    <p className="text-sm font-bold">상대방 추가</p>
                  </div>
                  <p className="text-xs mt-1 opacity-70">더 정확한 분석</p>
                </button>
              </div>
            )}

            {/* 상대방 입력 폼 */}
            {wantPartner && (
              <div className="space-y-5 p-5 rounded-2xl" style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB" }}>
                <h3 className="text-sm font-bold" style={{ color: "#191F28" }}>상대방 정보</h3>

                {/* 저장된 프로필에서 불러오기 */}
                {savedProfiles.filter(p => !p.is_me).length > 0 && (
                  <div>
                    <p className="text-xs font-medium mb-2" style={{ color: "#8B95A1" }}>저장된 프로필에서 불러오기</p>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {savedProfiles.filter(p => !p.is_me).map(profile => (
                        <button key={profile.id} onClick={() => loadPartnerProfile(profile)}
                          className="shrink-0 flex items-center gap-2 px-3 py-2 rounded-xl transition-all hover:shadow-sm"
                          style={{ backgroundColor: "#F8FAFB", border: "1px solid #E5E8EB" }}>
                          <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold" style={{ backgroundColor: "#F2F4F6", color: "#4E5968" }}>
                            {profile.name.charAt(0)}
                          </div>
                          <span className="text-xs font-medium" style={{ color: "#191F28" }}>{profile.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {/* Partner MBTI */}
                <div>
                  <label className="text-xs font-medium mb-2 block" style={{ color: "#6B7684" }}>MBTI (선택)</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {MBTI_TYPES.map(type => (
                      <button key={type} onClick={() => setPartnerMbti(partnerMbti === type ? "" : type)} className="py-1.5 rounded-lg text-xs font-bold transition-all"
                        style={{ backgroundColor: partnerMbti === type ? "#3182F6" : "#F8FAFB", color: partnerMbti === type ? "#FFFFFF" : "#4E5968", border: partnerMbti === type ? "2px solid #3182F6" : "1px solid #E5E8EB" }}>
                        {type}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Partner Birth */}
                <div>
                  <label className="text-xs font-medium mb-2 block" style={{ color: "#6B7684" }}>생년월일 (선택)</label>
                  <CalendarToggle small calendar={partnerCalendar} setCalendar={setPartnerCalendar} leap={partnerLeap} setLeap={setPartnerLeap} solar={partnerBirthDate && partnerBirthDate.split("-").every(Boolean) ? partnerBirthSolar : ""} />
                  <div className="flex items-center gap-2">
                    <input
                      type="text" inputMode="numeric" placeholder="YYYY" maxLength={4}
                      value={partnerBirthDate.split("-")[0] || ""}
                      onChange={e => {
                        const v = e.target.value.replace(/\D/g, "").slice(0, 4);
                        const parts = partnerBirthDate.split("-");
                        setPartnerBirthDate([v, parts[1] || "", parts[2] || ""].join("-"));
                        if (v.length === 4) (e.target.nextElementSibling?.nextElementSibling as HTMLInputElement)?.focus();
                      }}
                      className="w-[64px] px-2 py-3 rounded-xl text-sm text-center outline-none"
                      style={{ backgroundColor: "#F8FAFB", border: "1px solid #E5E8EB", color: "#191F28" }}
                    />
                    <span className="text-xs" style={{ color: "#8B95A1" }}>년</span>
                    <input
                      type="text" inputMode="numeric" placeholder="MM" maxLength={2}
                      value={partnerBirthDate.split("-")[1] || ""}
                      onChange={e => {
                        const v = e.target.value.replace(/\D/g, "").slice(0, 2);
                        const parts = partnerBirthDate.split("-");
                        setPartnerBirthDate([parts[0] || "", v, parts[2] || ""].join("-"));
                        if (v.length === 2) (e.target.nextElementSibling?.nextElementSibling as HTMLInputElement)?.focus();
                      }}
                      className="w-[48px] px-2 py-3 rounded-xl text-sm text-center outline-none"
                      style={{ backgroundColor: "#F8FAFB", border: "1px solid #E5E8EB", color: "#191F28" }}
                    />
                    <span className="text-xs" style={{ color: "#8B95A1" }}>월</span>
                    <input
                      type="text" inputMode="numeric" placeholder="DD" maxLength={2}
                      value={partnerBirthDate.split("-")[2] || ""}
                      onChange={e => {
                        const v = e.target.value.replace(/\D/g, "").slice(0, 2);
                        const parts = partnerBirthDate.split("-");
                        setPartnerBirthDate([parts[0] || "", parts[1] || "", v].join("-"));
                      }}
                      className="w-[48px] px-2 py-3 rounded-xl text-sm text-center outline-none"
                      style={{ backgroundColor: "#F8FAFB", border: "1px solid #E5E8EB", color: "#191F28" }}
                    />
                    <span className="text-xs" style={{ color: "#8B95A1" }}>일</span>
                  </div>
                </div>
                {/* Partner Time */}
                <div>
                  <label className="text-xs font-medium mb-2 block" style={{ color: "#6B7684" }}>태어난 시간 (선택)</label>
                  <div className="flex items-center gap-3">
                    <input type="time" value={partnerBirthTime} onChange={e => setPartnerBirthTime(e.target.value)} disabled={partnerTimeUnknown}
                      className="flex-1 px-4 py-3 rounded-xl text-sm disabled:opacity-40 outline-none" style={{ backgroundColor: "#F8FAFB", border: "1px solid #E5E8EB", color: "#191F28" }} />
                    <label className="flex items-center gap-2 cursor-pointer shrink-0">
                      <input type="checkbox" checked={partnerTimeUnknown} onChange={e => { setPartnerTimeUnknown(e.target.checked); if (e.target.checked) setPartnerBirthTime(""); }} className="w-4 h-4 rounded accent-blue-500" />
                      <span className="text-xs" style={{ color: "#6B7684" }}>모름</span>
                    </label>
                  </div>
                </div>
                {/* Partner Gender */}
                <div>
                  <label className="text-xs font-medium mb-2 block" style={{ color: "#6B7684" }}>성별 (선택)</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[{ key: "male" as const, label: "남성" }, { key: "female" as const, label: "여성" }].map(g => (
                      <button key={g.key} onClick={() => setPartnerGender(partnerGender === g.key ? "" : g.key)} className="py-2.5 rounded-xl text-sm font-bold transition-all"
                        style={{ backgroundColor: partnerGender === g.key ? "#3182F6" : "#F8FAFB", color: partnerGender === g.key ? "#FFFFFF" : "#4E5968", border: partnerGender === g.key ? "2px solid #3182F6" : "1px solid #E5E8EB" }}>
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <button onClick={() => setStep("category")} className="flex-1 py-4 rounded-2xl text-base font-bold transition-all" style={{ backgroundColor: "#F2F4F6", color: "#4E5968" }}>뒤로</button>
              <button onClick={handleStartWithPartner}
                disabled={false}
                className="flex-1 py-4 rounded-2xl text-base font-bold text-white transition-all hover:scale-[1.01] disabled:opacity-40" style={{ backgroundColor: "#3182F6" }}>
                분석 시작
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Chat */}
        {step === "chatting" && (
          <div className="flex flex-col h-[calc(100vh-140px)]">
            {/* Messages */}
            <div className="flex-1 overflow-y-auto space-y-4 pb-4">
              {messages.map((msg, i) => {
                // 시스템 메시지 (구분선)
                if (msg.role === "system") {
                  return (
                    <div key={i} className="flex items-center gap-3 my-6">
                      <div className="flex-1 h-px" style={{ backgroundColor: "#E5E8EB" }} />
                      <span className="text-xs font-medium shrink-0" style={{ color: "#8B95A1" }}>{msg.content}</span>
                      <div className="flex-1 h-px" style={{ backgroundColor: "#E5E8EB" }} />
                    </div>
                  );
                }

                const isAssistant = msg.role === "assistant";
                // 첫 분석 결과인지 확인 (이전 메시지가 system이거나 첫 메시지)
                const isFirstAnalysis = isAssistant && (i === 0 || messages[i - 1]?.role === "system");
                // 후킹 마커 분리 (모든 AI 응답에서 마커 제거, 카드는 첫 분석에만)
                const parsed = isAssistant ? parseHook(msg.content) : null;
                const bodyContent = parsed ? parsed.body : msg.content;
                const weakElements = isAssistant ? getWeakOhang(bodyContent) : [];

                return (
                  <div key={i} ref={msg.role === "user" ? lastUserMsgRef : undefined} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"} animate-[fadeInUp_0.4s_ease-out]`}>
                    <div className={`${msg.role === "user" ? "max-w-[75%]" : "max-w-[90%]"}`}>
                      {/* 한 줄 후킹 카드 (첫 분석 + hook이 있을 때만) */}
                      {isFirstAnalysis && sajuData?.ilju && mbti ? (
                        <FateCharacterCard nickname={nickname} mbti={mbti} ilju={sajuData.ilju} hook={parsed?.hook} />
                      ) : isFirstAnalysis && parsed?.hook ? (
                        <HookCard hook={parsed.hook} tag={parsed.tag} />
                      ) : null}
                      <div className={`rounded-2xl px-5 py-4 text-sm`}
                        style={{
                          backgroundColor: msg.role === "user" ? "#3182F6" : "#FFFFFF",
                          color: msg.role === "user" ? "#FFFFFF" : "#333D4B",
                          border: isAssistant ? "1px solid #E5E8EB" : "none",
                          lineHeight: "1.8",
                          boxShadow: isAssistant ? "0 2px 8px rgba(0,0,0,0.04)" : "none",
                        }}>
                        {isAssistant ? (
                          <MessageContent content={bodyContent} />
                        ) : (
                          msg.content
                        )}
                      </div>

                      {/* 행운 아이템 추천 섹션 (AI 분석 결과 하단) */}
                      {isAssistant && isFirstAnalysis && weakElements.length > 0 && (
                        <div className="mt-3 rounded-2xl p-5 text-sm"
                          style={{ background: "linear-gradient(135deg, #FFF8E1 0%, #FFF3E0 50%, #FCE4EC 100%)", border: "1px solid #FFE082" }}>
                          <p className="font-black text-base mb-3" style={{ color: "#191F28" }}>
                            <Sparkles className="w-4 h-4 inline-block mr-1" style={{ color: "#F59E0B" }} />
                            나에게 맞는 행운 아이템
                          </p>
                          <div className="grid grid-cols-1 gap-2">
                            {weakElements.flatMap(el => (LUCKY_ITEMS[el] || []).map(item => ({ el, item }))).slice(0, 3).map(({ el, item }) => (
                              <a key={`${el}-${item.name}`} href={item.url} target="_blank" rel="noopener noreferrer"
                                className="flex items-center gap-3 p-3 rounded-xl transition-all hover:shadow-md hover:-translate-y-0.5"
                                style={{ backgroundColor: "rgba(255,255,255,0.8)", border: "1px solid rgba(0,0,0,0.05)" }}>
                                <span className="text-2xl">{item.emoji}</span>
                                <div className="flex-1 min-w-0">
                                  <p className="font-bold text-sm" style={{ color: "#191F28" }}>{item.name}</p>
                                  <p className="text-xs" style={{ color: "#6B7684" }}>{item.desc}</p>
                                </div>
                                <span className="text-xs font-medium shrink-0 px-2 py-1 rounded-lg"
                                  style={{ backgroundColor: "#FFF8E1", color: "#F59E0B" }}>
                                  {el}
                                </span>
                              </a>
                            ))}
                          </div>
                          <p className="text-[10px] mt-3 leading-relaxed" style={{ color: "#8B95A1" }}>
                            이 링크는 쿠팡 파트너스 및 네이버 쇼핑 커넥트 활동의 일환으로, 이에 따른 소정의 수수료를 제공받습니다.
                          </p>
                        </div>
                      )}

                      {/* 공유 카드는 메시지 루프 밖에서 렌더링 */}

                      {/* 공유 버튼 (AI 분석 결과) */}
                      {isAssistant && (
                        <div className="flex justify-end mt-1.5">
                          <button
                            onClick={async () => {
                              const shareData = {
                                title: "합리적 미신",
                                text: "[합리적 미신] MBTI + 사주 분석 결과! 나도 해보기 →",
                                url: "https://kkeullim-saju.vercel.app",
                              };
                              try {
                                if (navigator.share) {
                                  await navigator.share(shareData);
                                } else {
                                  await navigator.clipboard.writeText(`${shareData.text} ${shareData.url}`);
                                  alert("링크가 복사되었어요!");
                                }
                              } catch {}
                            }}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs transition-all hover:bg-gray-100"
                            style={{ color: "#8B95A1" }}>
                            <Share2 className="w-3.5 h-3.5" />
                            공유
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* 무료 맛보기 → 4,900원 1회 리포트 (블러 심층 섹션) */}
              {!loading && (paywall || lastDepth === "summary") && (
                <ReportPaywall nickname={nickname} reason={paywall === "used" ? "used" : "teaser"} onBuy={openBuy} />
              )}

              {/* 4기둥 시각화 (사주 데이터가 있고 분석 완료 후) */}
              {!loading && sajuData && sajuData.ilju && sajuData.yearPillar && messages.length > 0 && (
                <div className="flex justify-center animate-[fadeInUp_0.4s_ease-out]">
                  <SajuPillars
                    nickname={nickname}
                    mbti={mbti}
                    yearPillar={sajuData.yearPillar}
                    monthPillar={sajuData.monthPillar!}
                    dayPillar={sajuData.dayPillar!}
                    timePillar={sajuData.timePillar ?? null}
                    ilju={sajuData.ilju}
                    tti={sajuData.tti || ""}
                    ohang={sajuData.ohang as any}
                  />
                </div>
              )}

              {/* 공유 카드 (사주 데이터가 있고 분석 완료 후) */}
              {!loading && sajuData && sajuData.ilju && messages.length > 0 && partnerSaju && partnerSaju.ilju && (
                <div className="flex justify-center animate-[fadeInUp_0.5s_ease-out]">
                  {partnerSaju && partnerSaju.ilju ? (
                    <CoupleShareCard
                      myMbti={mbti}
                      myIlju={sajuData.ilju}
                      myOhang={sajuData.ohang as any}
                      partnerMbti={partnerMbti || "????"}
                      partnerIlju={partnerSaju.ilju}
                      partnerOhang={partnerSaju.ohang as any}
                      category={category}
                    />
                  ) : null}
                </div>
              )}

              {/* 친구랑 궁합 보기 (바이럴 초대) */}
              {!loading && sajuData && sajuData.ilju && messages.length > 0 && (
                <div className="animate-[fadeInUp_0.55s_ease-out]">
                  <button
                    onClick={handleInviteShare}
                    className="w-full p-5 rounded-2xl text-left transition-all hover:scale-[1.01] hover:shadow-lg"
                    style={{ background: "linear-gradient(135deg, #EC4899 0%, #D946EF 50%, #8B5CF6 100%)" }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: "rgba(255,255,255,0.2)" }}>
                        <Heart className="w-5 h-5 text-white" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-bold text-white mb-0.5">친구·연인이랑 궁합 보기</p>
                        <p className="text-xs font-medium" style={{ color: "rgba(255,255,255,0.8)" }}>
                          링크 보내면 상대는 정보만 입력 → 둘의 궁합이 바로 나와요
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex justify-end">
                      <span className="inline-flex items-center gap-1 px-4 py-2 rounded-xl text-sm font-bold" style={{ backgroundColor: "rgba(255,255,255,0.95)", color: "#D946EF" }}>
                        {inviteCopied ? <><Check className="w-4 h-4" /> 링크 복사됨!</> : <>초대 링크 보내기 <ChevronRight className="w-4 h-4" /></>}
                      </span>
                    </div>
                  </button>
                </div>
              )}

              {/* 회원가입 유도 (비회원만) */}
              {!loading && !userId && messages.length > 0 && analysisCount > 0 && (
                <div className="animate-[fadeInUp_0.6s_ease-out]">
                  <div className="rounded-2xl p-5" style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB" }}>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: "#EBF4FF" }}>
                        <UserCircle className="w-5 h-5" style={{ color: "#3182F6" }} />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-bold" style={{ color: "#191F28" }}>이 결과, 로그인하면 저장돼요</p>
                        <p className="text-xs mt-0.5" style={{ color: "#6B7684" }}>분석 기록과 결제한 리포트를 어디서든 다시 볼 수 있어요</p>
                      </div>
                    </div>
                    <button onClick={() => { window.location.href = "/login"; }}
                      className="w-full py-3 rounded-xl text-sm font-bold text-white transition-all hover:scale-[1.01]"
                      style={{ backgroundColor: "#3182F6" }}>
                      3초 만에 카카오로 시작하기
                    </button>
                  </div>
                </div>
              )}

              {/* 후속 질문 추천 칩 */}
              {!loading && !paywall && lastDepth !== "summary" && messages.length > 0 && messages[messages.length - 1]?.role === "assistant" && (
                <div className="space-y-3 pt-4 animate-[fadeInUp_0.5s_ease-out]">
                  <p className="text-sm font-bold" style={{ color: "#3182F6" }}>💬 이런 것도 물어보세요</p>
                  <div className="flex flex-col gap-2">
                    {getFollowUpSuggestions(
                      category,
                      messages[messages.length - 1]?.content,
                      messages.filter(m => m.role === "user").map(m => m.content),
                    ).map((suggestion, i) => (
                      <button key={i} onClick={() => handleSend(suggestion)}
                        className="flex items-center justify-between w-full px-5 py-3.5 rounded-2xl text-sm font-medium transition-all hover:scale-[1.01] hover:shadow-md"
                        style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB", color: "#191F28", animationDelay: `${i * 100}ms` }}>
                        <span>{suggestion}</span>
                        <ChevronRight className="w-4 h-4 shrink-0" style={{ color: "#3182F6" }} />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 상대방 프로필 저장 팝업 */}
              {showPartnerSave && (
                <div className="animate-[fadeInUp_0.4s_ease-out] p-4 rounded-2xl space-y-3" style={{ backgroundColor: "#FFF8E1", border: "1px solid #FFE082" }}>
                  <p className="text-sm font-bold" style={{ color: "#191F28" }}>상대방 정보를 저장할까요?</p>
                  <p className="text-xs" style={{ color: "#6B7684" }}>저장하면 다음에 바로 불러올 수 있어요</p>
                  <input value={partnerSaveName} onChange={e => setPartnerSaveName(e.target.value)}
                    placeholder="이름 (예: 남자친구, 썸남, 전남친)"
                    className="w-full px-4 py-3 rounded-xl text-sm outline-none" style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB", color: "#191F28" }} />
                  <div className="flex gap-2">
                    <button onClick={() => setShowPartnerSave(false)}
                      className="flex-1 py-2.5 rounded-xl text-sm font-bold" style={{ backgroundColor: "#F2F4F6", color: "#4E5968" }}>괜찮아요</button>
                    <button onClick={() => { if (partnerSaveName.trim()) { savePartnerProfile(partnerSaveName.trim()); } setShowPartnerSave(false); setPartnerSaveName(""); }}
                      disabled={!partnerSaveName.trim()}
                      className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-40" style={{ backgroundColor: "#3182F6" }}>저장하기</button>
                  </div>
                </div>
              )}

              {/* Loading */}
              {loading && (
                <div ref={loadingRef} className="flex justify-start scroll-mt-4">
                  <div className="rounded-2xl px-5 py-4 text-sm" style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB" }}>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="inline-flex gap-1">
                        <span className="w-2 h-2 rounded-full animate-bounce" style={{ backgroundColor: "#3182F6", animationDelay: "0ms" }} />
                        <span className="w-2 h-2 rounded-full animate-bounce" style={{ backgroundColor: "#3182F6", animationDelay: "150ms" }} />
                        <span className="w-2 h-2 rounded-full animate-bounce" style={{ backgroundColor: "#3182F6", animationDelay: "300ms" }} />
                      </span>
                      <span className="text-xs" style={{ color: "#8B95A1" }}>분석 중... (최대 1분)</span>
                    </div>
                    <p className="text-xs" style={{ color: "#3182F6" }}>{loadingTip}</p>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="sticky bottom-0 pt-3 pb-2" style={{ backgroundColor: "#F8FAFB" }}>
              {/* 카테고리 칩 (빠른 전환) */}
              {!loading && messages.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto pb-2 mb-2 scrollbar-hide">
                  {CATEGORIES.filter(c => c.key !== category).slice(0, 4).map(cat => (
                    <button key={cat.key} onClick={() => handleStartAnalysis(cat.key)}
                      className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium transition-all hover:shadow-sm"
                      style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB", color: "#4E5968" }}>
                      <span>{cat.emoji}</span>
                      <span>{cat.label}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <input value={input} onChange={e => setInput(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                  placeholder="궁금한 걸 자유롭게 물어보세요..." disabled={loading}
                  className="flex-1 px-4 py-3.5 rounded-2xl text-sm disabled:opacity-50 outline-none"
                  style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB", color: "#191F28" }} />
                <button onClick={() => handleSend()} disabled={loading || !input.trim()}
                  className="p-3.5 rounded-2xl text-white transition-all hover:scale-[1.05] disabled:opacity-50"
                  style={{ backgroundColor: "#3182F6" }}>
                  <Send className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 리포트 결제 정보 입력 */}
      {buyOpen && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
          onClick={() => !buyBusy && setBuyOpen(false)}>
          <div className="w-full max-w-sm rounded-3xl p-6" style={{ backgroundColor: "#FFFFFF" }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-1">
              <p className="text-lg font-black" style={{ color: "#191F28" }}>1회 리포트 {REPORT_PRICE.toLocaleString()}원</p>
              <button onClick={() => !buyBusy && setBuyOpen(false)} className="p-1"><X className="w-5 h-5" style={{ color: "#8B95A1" }} /></button>
            </div>
            <p className="text-xs mb-4" style={{ color: "#6B7684" }}>2027 대운·재물 터지는 달 · 조심할 인연 · 찰떡/악연 궁합까지</p>
            <input value={buyName} onChange={e => setBuyName(e.target.value)} placeholder="이름"
              className="w-full px-4 py-3 rounded-xl text-sm outline-none mb-2" style={{ backgroundColor: "#F8FAFB", border: "1px solid #E5E8EB", color: "#191F28" }} />
            <input value={buyPhone} onChange={e => setBuyPhone(e.target.value)} placeholder="휴대폰 번호 (결제 확인용)" inputMode="numeric"
              className="w-full px-4 py-3 rounded-xl text-sm outline-none" style={{ backgroundColor: "#F8FAFB", border: "1px solid #E5E8EB", color: "#191F28" }} />
            {buyErr && <p className="text-xs mt-2" style={{ color: "#E11D48" }}>{buyErr}</p>}
            <button onClick={payReport} disabled={buyBusy}
              className="w-full mt-4 py-4 rounded-2xl text-base font-black text-white disabled:opacity-60"
              style={{ background: "linear-gradient(135deg, #7C3AED 0%, #3B82F6 100%)" }}>
              {buyBusy ? "결제 진행 중..." : `카드로 ${REPORT_PRICE.toLocaleString()}원 결제하기`}
            </button>
            <p className="text-[11px] mt-3 leading-relaxed" style={{ color: "#8B95A1" }}>
              결제 즉시 리포트가 만들어져요. 디지털 콘텐츠 특성상 리포트가 생성된 뒤에는 환불이 어려워요. 판매: 끌림 · 문의 kde0130@naver.com
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
