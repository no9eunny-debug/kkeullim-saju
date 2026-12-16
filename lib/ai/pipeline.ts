import { calculateSaju, sajuToPromptText, type SajuResult } from "@/lib/saju/manseryeok";
import { analyzeWithGPT } from "./openai";

// AI 출력 후처리: 깨진 텍스트, 한자, 외국어 제거
function cleanAiOutput(text: string): string {
  let cleaned = text;
  // 한자 제거 (CJK Unified Ideographs)
  cleaned = cleaned.replace(/[\u4E00-\u9FFF\u3400-\u4DBF]+/g, "");
  // 베트남어/특수 라틴 문자 제거 (ă, ắ, ề, ồ 등)
  cleaned = cleaned.replace(/[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]+/gi, "");
  // 라틴 알파벳이 한글과 붙어있는 깨진 텍스트 제거 (MBTI 4글자 약자는 보존)
  cleaned = cleaned.replace(/(?<=[가-힣])[a-zA-Z]{1,3}(?=[가-힣])/g, "");
  // 연속 라틴문자+한글 혼합 깨진 단어 (예: "ctpaner팬클럽장" → "팬클럽장")
  cleaned = cleaned.replace(/\b[a-zA-Z]+(?=[가-힣])/g, (match) => {
    if (/^[EI][NS][TF][JP]$/i.test(match)) return match;
    return "";
  });
  // 한글 사이 고립된 라틴 단어 제거 (MBTI 제외)
  cleaned = cleaned.replace(/(?<=[가-힣\s])[a-zA-Z]+(?=[가-힣\s,.])/g, (match) => {
    if (/^[EI][NS][TF][JP]$/i.test(match)) return match;
    if (match.length <= 2) return ""; // 짧은 고립 외국어
    return "";
  });
  // 빈 괄호 정리
  cleaned = cleaned.replace(/\(\s*\)/g, "");
  // 중복 공백/줄바꿈 정리
  cleaned = cleaned.replace(/[ \t]{2,}/g, " ");
  cleaned = cleaned.replace(/\n{3,}/g, "\n\n");
  return cleaned.trim();
}

export interface AnalysisInput {
  mbti: string;
  birthDate: string;
  birthTime: string | null;
  gender: string;
  category: string;
  depth: "summary" | "detailed" | "premium";
  // 궁합용
  partnerMbti?: string;
  partnerBirthDate?: string;
  partnerBirthTime?: string;
  partnerGender?: string;
}

export interface AnalysisResult {
  saju: SajuResult;
  partnerSaju?: SajuResult;
  analysisA: string;
  analysisB: string;
  finalResult: string;
}

// 메인 분석 파이프라인 — GPT-4o 단독 (최고 품질)
export async function runAnalysisPipeline(
  input: AnalysisInput,
  systemPrompt: string,
  conversationHistory: { role: "user" | "assistant"; content: string }[] = []
): Promise<AnalysisResult> {
  // 1. 만세력 계산
  const saju = calculateSaju(input.birthDate, input.birthTime, input.gender);
  const sajuText = sajuToPromptText(saju, input.mbti);

  // 궁합/연애운/재회운: 상대방 사주도 계산
  let partnerSaju: SajuResult | undefined;
  let partnerText = "";
  const partnerCategories = ["love", "marriage", "reunion"];
  if (partnerCategories.includes(input.category) && input.partnerBirthDate) {
    partnerSaju = calculateSaju(
      input.partnerBirthDate,
      input.partnerBirthTime || null,
      input.partnerGender || "unknown"
    );
    partnerText = `\n\n[상대방 사주 정보]\n${sajuToPromptText(partnerSaju, input.partnerMbti || "모름")}`;

    if (input.category === "marriage") {
      partnerText += `\n\n## 중요: 상대방 정보가 제공되었습니다!
이 상대방과의 결혼 궁합을 중심으로 분석해주세요.
두 사람의 배우자궁(일지) 호환성, 관성 관계, 결혼 후 생활 패턴을 비교 분석해주세요.
결혼 시기적으로 두 사람에게 좋은 타이밍인지도 알려주세요.
- 두 사람의 일간 오행 관계 (상생/상극)
- 두 사람 사이의 합/충 관계
- 두 MBTI 유형의 궁합과 사주적 궁합 비교
- 이 조합의 장점과 주의할 점을 구체적으로`;
    } else if (input.category === "love") {
      partnerText += `\n\n## 중요: 상대방 정보가 제공되었습니다!
반드시 두 사람의 사주를 비교 분석해주세요.
- 두 사람의 일간 오행 관계 (상생/상극)
- 두 사람 사이의 합/충 관계
- 두 MBTI 유형의 궁합과 사주적 궁합 비교
- 이 조합의 장점과 주의할 점을 구체적으로`;
    } else if (input.category === "reunion") {
      partnerText += `\n\n## 중요: 상대방 정보가 제공되었습니다!
이 상대방과의 재회 가능성과 궁합을 함께 분석해주세요.
- 두 사람의 일간 오행 관계 (상생/상극)
- 두 사람 사이의 합/충 관계
- 두 MBTI 유형의 궁합과 사주적 궁합 비교
- 이 조합의 장점과 주의할 점을 구체적으로`;
    }
  }

  const today = new Date();
  const currentDateStr = `${today.getFullYear()}년 ${today.getMonth() + 1}월 ${today.getDate()}일`;
  const userMessage = `[현재 날짜: ${currentDateStr} (${today.getFullYear()}년)]\n\n${sajuText}${partnerText}\n\n위 사주 정보를 바탕으로 분석해주세요.`;
  const tasteRule = input.depth === "summary"
    ? "\n\n[무료 맛보기 규칙] 핵심 성향만 600~800자. 몇 월·연말·내년 초 같은 시기 언급 금지. 다른 주제 추천 금지. 마지막 줄은 반드시 \"**2027 한 줄 요약:** (한 문장)\"."
    : "";

  // 2. 분석 깊이에 따라 모델 선택.
  // summary(게스트·무료)는 gpt-4o-mini로 충분하고 2~3배 빠르다.
  // detailed·premium(유료)만 품질 최상의 gpt-4o를 사용한다.
  const model = input.depth === "summary" ? "gpt-4o-mini" : "gpt-4o";
  let finalResult: string;
  try {
    finalResult = await analyzeWithGPT(systemPrompt, userMessage + tasteRule, conversationHistory, model);
  } catch (err: any) {
    console.error(`[pipeline] ${model} failed:`, err);
    if (err?.status === 429 || err?.message?.includes("quota")) {
      throw new Error("AI 분석 크레딧이 소진되었어요. 관리자에게 문의해주세요.");
    }
    throw new Error("AI 분석 서비스에 일시적인 문제가 발생했어요. 잠시 후 다시 시도해주세요.");
  }

  if (!finalResult) {
    throw new Error("AI 분석 결과가 비어있어요. 잠시 후 다시 시도해주세요.");
  }

  // 3. 후처리: 혹시 남은 한자/외국어 정리
  finalResult = cleanAiOutput(finalResult);

  return {
    saju,
    partnerSaju,
    analysisA: finalResult,
    analysisB: "",
    finalResult,
  };
}

// 후속 질문 처리 (GPT-4o)
export async function handleFollowUp(
  systemPrompt: string,
  userMessage: string,
  conversationHistory: { role: "user" | "assistant"; content: string }[]
): Promise<string> {
  const result = await analyzeWithGPT(systemPrompt, userMessage, conversationHistory, "gpt-4o-mini");
  return cleanAiOutput(result);
}
