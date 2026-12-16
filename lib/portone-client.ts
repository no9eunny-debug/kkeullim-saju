// 포트원(PortOne) V2 브라우저 SDK 동적 로더 — 클라이언트 결제 컴포넌트 공용
// PC는 결제창(팝업/iframe)이 닫히면 결과를 돌려주고, 휴대폰은 redirectUrl로 페이지를 돌려보낸다 → 호출할 때 redirectUrl 필수.

type PortOneSDK = Record<
  string,
  (opts: unknown) => Promise<{ code?: string; message?: string } & Record<string, unknown>>
>;

export async function loadPortOne(): Promise<PortOneSDK> {
  const w = window as unknown as { PortOne?: PortOneSDK };
  if (w.PortOne) return w.PortOne;
  await new Promise<void>((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://cdn.portone.io/v2/browser-sdk.js";
    s.onload = () => res();
    s.onerror = () => rej(new Error("결제 모듈을 불러오지 못했습니다."));
    document.head.appendChild(s);
  });
  return w.PortOne as NonNullable<typeof w.PortOne>;
}
