"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { Download, Share2, Link2, Check } from "lucide-react";
import { getFateCharacter, OHANG_META, GROUP_LABEL } from "@/lib/saju/fate-characters";

const SITE = "https://kkeullim-saju.vercel.app";

interface Props {
  nickname: string;
  mbti: string;
  ilju: string;
  hook?: string;
}

// 분석 결과 맨 위 "내 운명 캐릭터 카드" — 이미지 저장·공유용
export default function FateCharacterCard({ nickname, mbti, ilju, hook }: Props) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  const ch = getFateCharacter(ilju, mbti);
  const meta = OHANG_META[ch.ohang];
  const shareUrl = `${SITE}/?c=${ch.id}`;

  useEffect(() => {
    if (typeof navigator !== "undefined" && "share" in navigator) setCanShare(true);
  }, []);

  const capture = useCallback(async () => {
    if (!cardRef.current) return null;
    const { toPng } = await import("html-to-image");
    return toPng(cardRef.current, { pixelRatio: 3, cacheBust: true });
  }, []);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      const url = await capture();
      if (!url) return;
      const a = document.createElement("a");
      a.download = `합리적미신_${ch.name}_${mbti}.png`;
      a.href = url;
      a.click();
    } finally {
      setSaving(false);
    }
  }, [capture, ch.name, mbti]);

  const handleShare = useCallback(async () => {
    try {
      const url = await capture();
      if (!url) return;
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], `합리적미신_${ch.id}.png`, { type: "image/png" });
      const text = `나는 "${ch.name}" (${ch.ohang} × ${mbti}) 이래. 너는 무슨 캐릭터야?`;
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        await navigator.share({ title: "내 운명 캐릭터", text, files: [file] });
      } else {
        await navigator.share({ title: "내 운명 캐릭터", text, url: shareUrl });
      }
    } catch {
      // 취소
    }
  }, [capture, ch, mbti, shareUrl]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(`나는 "${ch.name}" 이래. 너는? ${shareUrl}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }, [ch.name, shareUrl]);

  return (
    <div className="mb-3 animate-[fadeInUp_0.4s_ease-out]">
      <div
        ref={cardRef}
        style={{
          background: meta.gradient,
          borderRadius: 24,
          padding: "26px 24px 20px",
          color: "#fff",
          position: "relative",
          overflow: "hidden",
          fontFamily: "system-ui, -apple-system, sans-serif",
          boxShadow: "0 14px 32px rgba(0,0,0,0.22)",
        }}
      >
        <div style={{ position: "absolute", top: -60, right: -60, width: 180, height: 180, borderRadius: "50%", background: "rgba(255,255,255,0.08)" }} />
        <div style={{ position: "absolute", bottom: -50, left: -50, width: 140, height: 140, borderRadius: "50%", background: "rgba(255,255,255,0.05)" }} />

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", position: "relative" }}>
          <span style={{ fontSize: 12, fontWeight: 700, opacity: 0.85 }}>합리적 미신 · 내 운명 캐릭터</span>
          <span style={{ fontSize: 11, fontWeight: 700, background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: 20 }}>
            {nickname ? `${nickname}님` : "나의 캐릭터"}
          </span>
        </div>

        <div style={{ textAlign: "center", margin: "18px 0 8px", position: "relative" }}>
          <div style={{ fontSize: 64, lineHeight: 1, filter: "drop-shadow(0 6px 10px rgba(0,0,0,0.3))" }}>{ch.emoji}</div>
          <div style={{ fontSize: 26, fontWeight: 900, marginTop: 10, letterSpacing: -0.5, textShadow: "0 2px 10px rgba(0,0,0,0.25)" }}>
            {ch.name}
          </div>
          <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.85, marginTop: 6, lineHeight: 1.5 }}>{ch.line}</div>
        </div>

        <div style={{ display: "flex", justifyContent: "center", gap: 8, margin: "14px 0", position: "relative", flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, fontWeight: 800, background: "rgba(255,255,255,0.2)", padding: "5px 12px", borderRadius: 12 }}>
            {meta.emoji} {ch.ohang}({meta.label})
          </span>
          <span style={{ fontSize: 13, fontWeight: 800, background: "rgba(255,255,255,0.2)", padding: "5px 12px", borderRadius: 12, letterSpacing: 1 }}>
            {mbti}
          </span>
          <span style={{ fontSize: 13, fontWeight: 700, background: "rgba(255,255,255,0.12)", padding: "5px 12px", borderRadius: 12 }}>
            {ilju}일주 · {GROUP_LABEL[ch.group]}
          </span>
        </div>

        {hook && (
          <div style={{ background: "rgba(0,0,0,0.18)", borderRadius: 14, padding: "12px 14px", fontSize: 15, fontWeight: 800, textAlign: "center", lineHeight: 1.5, position: "relative" }}>
            &ldquo;{hook}&rdquo;
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 12, position: "relative" }}>
          {ch.keywords.map(k => (
            <span key={k} style={{ fontSize: 12, fontWeight: 700, opacity: 0.9 }}>#{k}</span>
          ))}
        </div>

        <div style={{ textAlign: "center", fontSize: 11, opacity: 0.6, marginTop: 14, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.15)", position: "relative" }}>
          내 캐릭터 찾기 → kkeullim-saju.vercel.app
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 mt-3">
        <button onClick={handleSave} disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition-all hover:scale-[1.02] disabled:opacity-60"
          style={{ backgroundColor: meta.color }}>
          <Download className="h-4 w-4" /> {saving ? "저장 중..." : "이미지 저장"}
        </button>
        {canShare && (
          <button onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-bold transition-all hover:scale-[1.02]"
            style={{ borderColor: meta.color, color: meta.color, backgroundColor: "#fff" }}>
            <Share2 className="h-4 w-4" /> 카톡·인스타 공유
          </button>
        )}
        <button onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors"
          style={{ backgroundColor: copied ? "#3182F6" : "#F2F4F6", color: copied ? "#fff" : "#4E5968" }}>
          {copied ? <><Check className="h-4 w-4" /> 복사됨</> : <><Link2 className="h-4 w-4" /> 링크</>}
        </button>
      </div>
    </div>
  );
}
