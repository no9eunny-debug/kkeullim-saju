"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Sparkles, ExternalLink } from "lucide-react";
import { LUCKY_ITEMS } from "@/lib/saju/lucky-items";
import { allFateCharacters, OHANG_META, type Ohang } from "@/lib/saju/fate-characters";

// 굿즈 칸 — 오행·캐릭터별 부적·키링·마플샵 상품이 생기면 url만 채우면 된다 (빈 url = 준비 중)
type Goods = { kind: "부적" | "키링" | "마플샵"; title: string; desc: string; url: string };
const GOODS: Record<Ohang, Goods[]> = {
  목: [
    { kind: "부적", title: "성장 부적", desc: "새로 시작하는 일에 힘을 싣는 나무 기운", url: "" },
    { kind: "키링", title: "캐릭터 키링", desc: "내 목 캐릭터 아크릴 키링", url: "" },
    { kind: "마플샵", title: "목 캐릭터 굿즈샵", desc: "폰케이스·스티커·머그", url: "" },
  ],
  화: [
    { kind: "부적", title: "인기 부적", desc: "사람이 모이는 불 기운", url: "" },
    { kind: "키링", title: "캐릭터 키링", desc: "내 화 캐릭터 아크릴 키링", url: "" },
    { kind: "마플샵", title: "화 캐릭터 굿즈샵", desc: "폰케이스·스티커·머그", url: "" },
  ],
  토: [
    { kind: "부적", title: "안정 부적", desc: "흔들리지 않게 잡아 주는 흙 기운", url: "" },
    { kind: "키링", title: "캐릭터 키링", desc: "내 토 캐릭터 아크릴 키링", url: "" },
    { kind: "마플샵", title: "토 캐릭터 굿즈샵", desc: "폰케이스·스티커·머그", url: "" },
  ],
  금: [
    { kind: "부적", title: "결단 부적", desc: "중요한 선택 앞에서 쓰는 쇠 기운", url: "" },
    { kind: "키링", title: "캐릭터 키링", desc: "내 금 캐릭터 아크릴 키링", url: "" },
    { kind: "마플샵", title: "금 캐릭터 굿즈샵", desc: "폰케이스·스티커·머그", url: "" },
  ],
  수: [
    { kind: "부적", title: "재물 부적", desc: "흐름을 부르는 물 기운", url: "" },
    { kind: "키링", title: "캐릭터 키링", desc: "내 수 캐릭터 아크릴 키링", url: "" },
    { kind: "마플샵", title: "수 캐릭터 굿즈샵", desc: "폰케이스·스티커·머그", url: "" },
  ],
};

const OHANGS: Ohang[] = ["목", "화", "토", "금", "수"];

export default function LuckyPage() {
  const [tab, setTab] = useState<Ohang>("목");
  const meta = OHANG_META[tab];
  const chars = allFateCharacters().filter(c => c.ohang === tab);

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#F8FAFB" }}>
      <header className="sticky top-0 z-40 backdrop-blur-lg" style={{ backgroundColor: "rgba(255,255,255,0.9)", borderBottom: "1px solid #E5E8EB" }}>
        <div className="mx-auto max-w-2xl flex items-center gap-3 px-5 py-4">
          <Link href="/" className="p-1"><ArrowLeft className="w-5 h-5" style={{ color: "#4E5968" }} /></Link>
          <span className="font-bold" style={{ color: "#191F28" }}>행운 아이템</span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5 py-6 space-y-6">
        <div>
          <h1 className="text-2xl font-black mb-1" style={{ color: "#191F28" }}>내 오행에 맞는 행운 아이템</h1>
          <p className="text-sm" style={{ color: "#6B7684" }}>내 캐릭터의 오행을 고르세요. 모르면 무료 분석에서 바로 알 수 있어요.</p>
        </div>

        {/* 오행 탭 */}
        <div className="grid grid-cols-5 gap-2">
          {OHANGS.map(o => (
            <button key={o} onClick={() => setTab(o)}
              className="py-3 rounded-2xl text-sm font-black transition-all"
              style={tab === o
                ? { background: OHANG_META[o].gradient, color: "#fff" }
                : { backgroundColor: "#fff", color: "#4E5968", border: "1px solid #E5E8EB" }}>
              <span className="block text-lg">{OHANG_META[o].emoji}</span>
              {o}
            </button>
          ))}
        </div>

        {/* 이 오행의 캐릭터 4종 */}
        <section>
          <p className="text-sm font-bold mb-2" style={{ color: meta.color }}>{tab}({meta.label}) 캐릭터</p>
          <div className="grid grid-cols-2 gap-2">
            {chars.map(c => (
              <div key={c.id} className="rounded-2xl p-4" style={{ backgroundColor: meta.soft, border: `1px solid ${meta.color}22` }}>
                <p className="text-2xl">{c.emoji}</p>
                <p className="text-sm font-black mt-1" style={{ color: "#191F28" }}>{c.name}</p>
                <p className="text-[11px] mt-0.5 leading-snug" style={{ color: "#6B7684" }}>{c.line}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 캐릭터 굿즈 (부적·키링·마플샵) — 준비 중 */}
        <section>
          <p className="text-sm font-bold mb-2" style={{ color: "#191F28" }}>캐릭터 굿즈</p>
          <div className="grid grid-cols-3 gap-2">
            {GOODS[tab].map(g => {
              const ready = !!g.url;
              const inner = (
                <>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: meta.soft, color: meta.color }}>{g.kind}</span>
                  <p className="text-sm font-bold mt-2 leading-snug" style={{ color: "#191F28" }}>{g.title}</p>
                  <p className="text-[11px] mt-1 leading-snug" style={{ color: "#8B95A1" }}>{g.desc}</p>
                  <p className="text-[11px] font-bold mt-2" style={{ color: ready ? meta.color : "#B0B8C1" }}>{ready ? "보러 가기" : "곧 공개"}</p>
                </>
              );
              return ready ? (
                <a key={g.kind} href={g.url} target="_blank" rel="noopener noreferrer" className="rounded-2xl p-3 block" style={{ backgroundColor: "#fff", border: "1px solid #E5E8EB" }}>{inner}</a>
              ) : (
                <div key={g.kind} className="rounded-2xl p-3" style={{ backgroundColor: "#fff", border: "1px dashed #D1D6DB" }}>{inner}</div>
              );
            })}
          </div>
        </section>

        {/* 지금 살 수 있는 행운 아이템 */}
        <section>
          <p className="text-sm font-bold mb-2" style={{ color: "#191F28" }}>{tab} 기운 채우는 아이템</p>
          <div className="space-y-2">
            {(LUCKY_ITEMS[tab] || []).map(item => (
              <a key={item.name} href={item.url} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-3 p-3 rounded-2xl transition-all hover:shadow-md"
                style={{ backgroundColor: "#fff", border: "1px solid #E5E8EB" }}>
                <span className="text-2xl">{item.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold" style={{ color: "#191F28" }}>{item.name}</p>
                  <p className="text-xs" style={{ color: "#6B7684" }}>{item.desc}</p>
                </div>
                <ExternalLink className="w-4 h-4 shrink-0" style={{ color: "#B0B8C1" }} />
              </a>
            ))}
          </div>
          <p className="text-[10px] mt-3 leading-relaxed" style={{ color: "#8B95A1" }}>
            이 링크는 쿠팡 파트너스 및 네이버 쇼핑 커넥트 활동의 일환으로, 이에 따른 소정의 수수료를 제공받습니다.
          </p>
        </section>

        <Link href="/chat" className="flex items-center justify-center gap-2 w-full py-4 rounded-2xl text-base font-bold text-white" style={{ backgroundColor: "#3182F6" }}>
          <Sparkles className="w-5 h-5" /> 내 캐릭터 무료로 알아보기
        </Link>
      </main>
    </div>
  );
}
