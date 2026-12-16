// 오행(일간 기준) × MBTI 4그룹 = 20종 "운명 캐릭터"
// 유튜브 채널 세계관과 같은 이름을 쓰도록 여기 한 곳에서만 관리한다.

export type Ohang = "목" | "화" | "토" | "금" | "수";
export type MbtiGroup = "NT" | "NF" | "SJ" | "SP";

export interface FateCharacter {
  id: string;            // 예: "mok-nt"
  ohang: Ohang;
  group: MbtiGroup;
  name: string;          // 캐릭터 이름
  emoji: string;
  line: string;          // 한 줄 설명
  keywords: string[];    // 해시태그 3개
}

export const OHANG_META: Record<Ohang, { label: string; color: string; gradient: string; soft: string; emoji: string }> = {
  목: { label: "나무", color: "#16a34a", gradient: "linear-gradient(150deg, #064e3b 0%, #059669 55%, #6ee7b7 100%)", soft: "#ecfdf5", emoji: "🌳" },
  화: { label: "불", color: "#ea580c", gradient: "linear-gradient(150deg, #7c2d12 0%, #ea580c 55%, #fdba74 100%)", soft: "#fff7ed", emoji: "🔥" },
  토: { label: "흙", color: "#a16207", gradient: "linear-gradient(150deg, #713f12 0%, #ca8a04 55%, #fde68a 100%)", soft: "#fefce8", emoji: "⛰️" },
  금: { label: "쇠", color: "#475569", gradient: "linear-gradient(150deg, #0f172a 0%, #475569 55%, #cbd5e1 100%)", soft: "#f1f5f9", emoji: "⚔️" },
  수: { label: "물", color: "#2563eb", gradient: "linear-gradient(150deg, #172554 0%, #2563eb 55%, #93c5fd 100%)", soft: "#eff6ff", emoji: "🌊" },
};

export const GROUP_LABEL: Record<MbtiGroup, string> = {
  NT: "전략가형",
  NF: "이상가형",
  SJ: "수호자형",
  SP: "모험가형",
};

const TABLE: Record<Ohang, Record<MbtiGroup, Omit<FateCharacter, "id" | "ohang" | "group">>> = {
  목: {
    NT: { name: "숲의 설계자", emoji: "🌲", line: "남들이 씨앗만 볼 때 숲 전체를 그리는 사람", keywords: ["큰그림", "성장욕", "고집"] },
    NF: { name: "봄의 이야기꾼", emoji: "🌱", line: "말 한마디로 사람 마음에 싹을 틔우는 사람", keywords: ["공감", "영감", "여린속"] },
    SJ: { name: "뿌리 깊은 나무", emoji: "🌳", line: "한번 뿌리내리면 어떤 바람에도 안 흔들리는 사람", keywords: ["책임감", "꾸준함", "든든함"] },
    SP: { name: "덩굴 탐험가", emoji: "🌿", line: "어디에 떨어져도 길을 만들어 뻗어 가는 사람", keywords: ["적응력", "자유", "행동파"] },
  },
  화: {
    NT: { name: "불꽃 전략가", emoji: "☄️", line: "판을 읽자마자 불을 붙이는 사람", keywords: ["추진력", "통찰", "급함"] },
    NF: { name: "등불 수호천사", emoji: "🕯️", line: "어두운 사람 옆에 조용히 불 켜 주는 사람", keywords: ["따뜻함", "헌신", "감성"] },
    SJ: { name: "난로 지킴이", emoji: "🔥", line: "꺼지지 않게 매일 장작을 넣는 사람", keywords: ["성실", "온기", "참을성"] },
    SP: { name: "축제의 주인공", emoji: "🎆", line: "들어오는 순간 분위기가 바뀌는 사람", keywords: ["존재감", "재미", "즉흥"] },
  },
  토: {
    NT: { name: "대지의 건축가", emoji: "🏛️", line: "흔들리는 땅 위에도 기어이 성을 쌓는 사람", keywords: ["설계", "인내", "완벽주의"] },
    NF: { name: "들판의 치유사", emoji: "🌾", line: "누구든 품어서 다시 자라게 하는 사람", keywords: ["포용", "치유", "속앓이"] },
    SJ: { name: "산의 수문장", emoji: "⛰️", line: "말없이 버티는 것만으로 모두가 기대는 사람", keywords: ["신뢰", "안정", "무게감"] },
    SP: { name: "황야의 개척자", emoji: "🏜️", line: "아무것도 없는 땅에서 먼저 길을 내는 사람", keywords: ["실행력", "배짱", "현실감"] },
  },
  금: {
    NT: { name: "칼날 분석가", emoji: "🗡️", line: "복잡한 문제를 한 번에 잘라내는 사람", keywords: ["판단력", "냉철", "기준"] },
    NF: { name: "원석 세공사", emoji: "💎", line: "남의 숨은 빛을 먼저 알아보는 사람", keywords: ["안목", "섬세", "예민"] },
    SJ: { name: "강철 기사", emoji: "🛡️", line: "한번 정한 약속은 끝까지 지키는 사람", keywords: ["원칙", "의리", "철벽"] },
    SP: { name: "황금 승부사", emoji: "🪙", line: "결정적인 순간에 판을 뒤집는 사람", keywords: ["승부욕", "감각", "대담"] },
  },
  수: {
    NT: { name: "심해의 현자", emoji: "🌊", line: "바닥까지 내려가 답을 건져 오는 사람", keywords: ["깊이", "통찰", "고독"] },
    NF: { name: "달빛 몽상가", emoji: "🌙", line: "남들이 못 보는 마음의 결을 읽는 사람", keywords: ["직관", "감수성", "몽상"] },
    SJ: { name: "고요한 호수", emoji: "💧", line: "잔잔해 보여도 모든 걸 비추고 기억하는 사람", keywords: ["차분", "기억력", "배려"] },
    SP: { name: "파도 서퍼", emoji: "🏄", line: "흐름을 타는 순간 누구보다 빠른 사람", keywords: ["유연함", "순발력", "자유"] },
  },
};

const ILGAN_TO_OHANG: Record<string, Ohang> = {
  갑: "목", 을: "목", 병: "화", 정: "화", 무: "토", 기: "토", 경: "금", 신: "금", 임: "수", 계: "수",
};

const OHANG_ID: Record<Ohang, string> = { 목: "mok", 화: "hwa", 토: "to", 금: "geum", 수: "su" };

export function ohangFromIlju(ilju: string): Ohang {
  return ILGAN_TO_OHANG[ilju?.charAt(0)] || "목";
}

export function mbtiGroup(mbti: string): MbtiGroup {
  const m = (mbti || "").toUpperCase();
  if (m[1] === "N") return m[2] === "T" ? "NT" : "NF";
  return m[3] === "J" ? "SJ" : "SP";
}

export function getFateCharacter(ilju: string, mbti: string): FateCharacter {
  const ohang = ohangFromIlju(ilju);
  const group = mbtiGroup(mbti);
  return { id: `${OHANG_ID[ohang]}-${group.toLowerCase()}`, ohang, group, ...TABLE[ohang][group] };
}

export function allFateCharacters(): FateCharacter[] {
  return (Object.keys(TABLE) as Ohang[]).flatMap(o =>
    (Object.keys(TABLE[o]) as MbtiGroup[]).map(g => ({ id: `${OHANG_ID[o]}-${g.toLowerCase()}`, ohang: o, group: g, ...TABLE[o][g] })),
  );
}
