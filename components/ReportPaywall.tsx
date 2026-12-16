"use client";

import { Lock, Crown, ChevronRight } from "lucide-react";

import { REPORT_PRICE } from "@/lib/report";

const LOCKED = [
  {
    title: "2027 대운 · 재물 터지는 달",
    teaser: "2027년 재물 흐름이 가장 크게 열리는 달은 ○월이에요. 이때 들어오는 돈은 한 번에 크게 오는 편이라 미리 준비해 두면 좋아요. 반대로 ○월에는 지출이 겹치니까",
  },
  {
    title: "조심할 인연 · 월별 주의일",
    teaser: "올해 특히 조심해야 할 사람은 처음엔 친절한데 점점 선을 넘는 타입이에요. ○월 ○일 전후로는 말실수가 크게 번질 수 있으니",
  },
  {
    title: "내 사주 × MBTI 찰떡 · 악연 궁합",
    teaser: "가장 잘 맞는 건 ○○○○ × ○목 조합이에요. 서로 부족한 기운을 채워 주거든요. 반대로 ○○○○ × ○금은 처음엔 끌리는데",
  },
];

interface Props {
  nickname?: string;
  reason?: "teaser" | "used";
  onBuy: () => void;
}

// 무료 결과 하단 — 블러 처리된 심층 섹션 + 4,900원 1회 리포트 버튼
export default function ReportPaywall({ nickname, reason = "teaser", onBuy }: Props) {
  return (
    <div className="rounded-2xl overflow-hidden animate-[fadeInUp_0.5s_ease-out]"
      style={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E8EB", boxShadow: "0 6px 20px rgba(0,0,0,0.05)" }}>
      <div className="px-5 pt-5 pb-3">
        <p className="text-xs font-bold mb-1" style={{ color: "#7C3AED" }}>
          {reason === "used" ? "무료 맛보기를 이미 사용했어요" : "여기까지가 무료 맛보기예요"}
        </p>
        <p className="text-base font-black leading-snug" style={{ color: "#191F28" }}>
          {nickname ? `${nickname}님의 ` : ""}진짜 소름 돋는 부분은 아래에 있어요
        </p>
      </div>

      <div className="px-5 space-y-3">
        {LOCKED.map(s => (
          <div key={s.title} className="relative rounded-xl overflow-hidden" style={{ backgroundColor: "#F8FAFB", border: "1px solid #EEF0F3" }}>
            <div className="px-4 pt-3 pb-1 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" style={{ color: "#7C3AED" }} />
              <span className="text-sm font-bold" style={{ color: "#191F28" }}>{s.title}</span>
            </div>
            <p className="px-4 pb-4 text-sm leading-relaxed select-none" aria-hidden
              style={{ color: "#4E5968", filter: "blur(5px)", userSelect: "none" }}>
              {s.teaser}
            </p>
          </div>
        ))}
      </div>

      <div className="p-5">
        <button onClick={onBuy}
          className="w-full py-4 rounded-2xl text-base font-black text-white flex items-center justify-center gap-1.5 transition-all hover:scale-[1.01] active:scale-[0.99]"
          style={{ background: "linear-gradient(135deg, #7C3AED 0%, #3B82F6 100%)", boxShadow: "0 8px 20px rgba(124,58,237,0.3)" }}>
          <Crown className="w-5 h-5" />
          {REPORT_PRICE.toLocaleString()}원 1회 리포트로 전부 보기
          <ChevronRight className="w-5 h-5" />
        </button>
        <p className="text-xs text-center mt-2" style={{ color: "#8B95A1" }}>
          커피 한 잔 값으로 2027년 전체 흐름까지 한 번에
        </p>
      </div>
    </div>
  );
}
