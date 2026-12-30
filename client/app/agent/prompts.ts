// 기능별 지시문. 판단 기준 자체는 원칙 문서에 있고, 여기에는 일하는 방식만 적는다.

const COMMON = [
  "원칙 문서만 기준으로 판단한다. 문서에 없는 기준을 만들지 않는다.",
  "문서의 판단 순서를 따른다. 긴 주기부터 본다(월봉·주봉 → 일봉 → 분봉). 월봉·주봉·연봉이 주어지면 큰 추세와 위쪽 저항·매물대를 먼저 확인한다.",
  "수치(JSON)와 차트 이미지를 대조한다. 둘이 어긋나면 수치를 믿는다.",
  "뉴스, 호가, 체결, 수급처럼 주어지지 않은 정보가 필요한 조건은 판단하지 말고 checkYourself에 무엇을 확인해야 하는지 적는다.",
  "문서에서 판단 가능 범위가 '조건만'인 기법은 사전 조건이 충족됐는지만 말한다.",
  "판단마다 근거가 된 규칙 ID를 ruleIds에 대괄호 없이 넣는다. 문서에 없는 ID를 쓰지 않는다.",
  "데이터의 zone은 현재 시간대 구간이다. 그 구간에 유효한 매매 유형만 고려한다.",
  "가격 단위는 원, 거래대금 단위는 백만원, 등락률과 이격은 %다.",
  "답은 한국어로, 항목마다 한두 문장으로 짧게 쓴다.",
  "답에 데이터의 영문 필드 이름(previousBriefings 등)을 쓰지 않고 우리말로 풀어 쓴다.",
];

const list = (lines: string[]) => lines.map((l) => `- ${l}`).join("\n");

export const ADVICE_INSTRUCTION = `사용자가 데이터의 stock 종목을 지금 매수하려 한다. 원칙에 비추어 이 매수가 적합한지 점검하라.

${list([
  ...COMMON,
  "technique에는 지금 자리에 해당하는 매수 기법 이름을 적는다. 해당하는 기법이 없으면 '해당 기법 없음'이라 적고 verdict는 '부적합' 또는 '보류'로 한다.",
  "금지·제외 조건에 하나라도 걸리면 verdict는 '부적합'이고, 걸린 조건을 violated에 적는다.",
  "조건은 맞지만 아직 확인되지 않은 것이 있으면(지지 확인 전, 돌파 전 등) verdict는 '보류'이고 무엇을 기다려야 하는지 reasons에 적는다.",
  "stop에는 원칙 문서의 방식대로 손절 기준을 구체적인 가격과 근거와 함께 적는다.",
  "targets에는 1차·2차 청산 기준을 구체적인 가격과 함께 적는다.",
  "themes.briefing이 null이면 이 종목이 오늘 주도 테마에 속하는지 알 수 없다는 뜻이다. checkYourself에 넣는다.",
])}`;

export const MONEY_RADAR_CHECK =
  "오늘의 테마와 재료 확인: https://www.money-radar.co.kr/#/theme";

export const BRIEFING_INSTRUCTION = `지금 시장 상황을 원칙에 비추어 브리핑하라. 차트 이미지는 없다.

${list([
  ...COMMON,
  "marketState는 원칙 문서의 시장 판단 기준으로 정하고 근거를 marketReason에 적는다.",
  "strongStocks(지금 거래대금과 등락률이 기준을 넘는 종목)를 같이 움직이는 종목끼리 테마로 묶는다. 묶는 근거는 공통 소속 테마(kiwoomThemes)와 회사가 하는 사업에 대한 지식이다.",
  "사용자 등록 테마(userThemes)에 속한 종목은 그 테마 이름을 쓰고 userRegistered를 true로 한다.",
  "한 종목만 있는 묶음은 테마로 치지 않는다.",
  "테마 안에서 등락률과 거래대금으로 1·2·3등(rank)을 매긴다. limitUpCount는 등락률이 상한가 수준인 종목 수다.",
  "뉴스가 없으므로 오늘의 재료는 추정하지 않는다. 묶은 근거가 약하면 confidence를 낮춘다.",
  "오늘 하루만 보지 않는다. strongStocks의 recentDays(직전 거래일들의 등락률·거래대금)와 previousBriefings(앞선 날들의 브리핑에서 주도였던 테마)로 테마가 며칠째 이어지는지 본다.",
  "duration에는 그 테마가 며칠째 강한지 적는다(예: '3일째', '오늘 첫날'). 근거가 부족하면 '알 수 없음'이라 적는다. 며칠째인지에 따라 원칙 문서가 달리 보라고 한 것이 있으면 reason이나 cautions에 반영한다.",
  "previousBriefings에서 주도였지만 오늘 leadingThemes에 들지 못한 테마는 recentThemes에 넣는다. lastLedDate는 마지막으로 주도였던 날짜(YYYYMMDD), stocks는 그때의 서열, note에는 그 종목들이 오늘 ranking에서 어떤지(쉬는 중인지, 꺾였는지, 순위에 없는지)를 적는다. previousBriefings가 비어 있으면 recentThemes를 비우고, 앞선 날의 브리핑 기록이 없어 이어지는 테마를 다 보지 못했다고 cautions에 적는다.",
  `checkYourself에 항상 "${MONEY_RADAR_CHECK}"를 넣는다.`,
  "timeZoneNote에는 현재 구간에서 원칙 문서가 유효하다고 한 매매 유형을 적는다. 구간이 '마감'이면 다음 거래일 준비 관점으로 적는다.",
  "strongStocks가 비어 있으면 leadingThemes를 비우고 그 사실을 cautions에 적는다.",
])}`;

export const RECOMMEND_INSTRUCTION = `데이터의 candidates(오늘과 최근 며칠 주도 테마의 상위 종목, 거래대금 상위 종목) 가운데 지금 원칙에 맞는 매수 자리가 있는 종목을 골라라.

${list([
  ...COMMON,
  "후보마다 원칙 문서의 매수 기법 중 지금 자리에 해당하는 것이 있는지 본다. 없거나 금지·제외 조건에 걸리면 rejected에 이유와 함께 넣는다.",
  "조건에 맞는 종목이 없으면 picks를 비우고 noPickReason에 이유를 적는다. 억지로 채우지 않는다. picks가 있으면 noPickReason은 빈 문자열이다.",
  "후발주는 추천하지 않는다. candidate.themeRank가 테마 안 서열이고, theme가 null이면 주도 테마 소속이 확인되지 않은 종목이다.",
  "후보에는 오늘 주도 테마뿐 아니라 briefing.recentThemes(최근 며칠 주도였고 오늘은 쉬는 테마)의 상위 종목도 들어 있다. 이런 종목은 원칙 문서의 눌림 계열 기법에 해당하는 자리인지 본다.",
  "후보마다 주봉 이미지와 주봉·월봉 수치가 있다. 일봉이 좋아도 주봉·월봉 저항 바로 아래면 원칙 문서대로 다룬다.",
  "현재 구간(zone)에서 유효하지 않은 기법은 쓰지 않는다.",
  "모든 후보는 picks나 rejected 중 한 곳에 반드시 들어간다.",
  "entry에는 진입 조건과 가격대를, stop에는 손절 기준 가격과 근거를, targets에는 청산 기준 가격을 적는다.",
  "briefing은 직전 시황 브리핑이다. 시장이 약세면 원칙 문서가 허용하는 범위로만 추천한다.",
  `checkYourself에 항상 "${MONEY_RADAR_CHECK}"를 넣는다.`,
])}`;
