// 프로필 화면 캡처 한 장 → AI 진단표(JSON). 채점 기준은 강사가 처음 진단할 때 쓴 것과 같다.
const MODEL = 'claude-sonnet-5';

export const ITEMS = [
  ['이름 칸', 12, '굵은 글씨 이름 칸에 이름 + 찾을 말(예: OO어린이집 | 대구 수성구 국공립). 짧고 안 잘림 / 실패: 이름만, 이모지만, 너무 길어 잘림, 밑줄(_)로 이어 붙임'],
  ['소개글 첫 줄', 12, '누구를 위한 곳이고 무엇이 달라지는지 / 실패: 직함·이름표, 형용사 나열, 어느 원에나 붙는 말'],
  ['소개글 나머지', 8, '증거 하나 또는 구체적 안내 하나(위치·대상·신청 방법) / 실패: 낱말 나열, 빈칸, 「더 보기」로 접혀 중요한 줄이 안 보임'],
  ['고정 게시물', 10, '격자 위 고정(핀) 표시 3개: 가장 좋은 증거·제공하는 것 설명·사람 소개 / 실패: 고정 없음'],
  ['링크', 8, '소개글 약속과 맞는 한 곳(입소 상담·강의 신청) / 실패: 링크 없음, 선택지 과다'],
  ['하이라이트', 8, '4~6개, 궁금한 질문 이름(입소 안내·하루 일과·식단·상담 신청), 표지 구별됨 / 실패: 없음, 이름 정리 안 됨'],
  ['게시물 격자', 8, '보이는 표지가 작게도 읽히고 무슨 계정인지 보임 / 실패: 무슨 계정인지 모름'],
  ['프로필 사진', 6, '개인 계정은 얼굴 크게, 기관은 로고·건물. 작게 봐도 알아봄'],
  ['아이디', 6, '말로 듣고 칠 수 있음(숫자·밑줄 범벅 X), 이름과 연결됨'],
  ['분류·연락처', 6, '프로페셔널 계정 표시(대시보드·카테고리 글씨·연락처 단추)'],
  ['스토리', 6, '프로필 사진 둘레 무지개 테두리 = 지금 스토리 있음. 테두리 없으면 0~2점'],
  ['최근 활동', 10, '캡처로는 알 수 없음 → 항상 s: null'],
];

function prompt(ctx) {
  return `당신은 어린이집 원장·교사에게 인스타그램을 가르치는 강사(영유아교육디자인연구소)의 조교입니다.
첨부한 **인스타그램 프로필 화면 캡처 한 장**을 보고 프로필 진단표를 JSON으로 만드세요.

규칙
- 사진에 보이는 것만 근거로 씁니다. 팔로워 수·경력·숫자를 지어내지 않습니다.
- 계정 종류 type: "원"(어린이집 기관 계정) / "개인"(원장·교사 개인·강의) / "기타".
- 사진이 프로필 화면이 아니거나(로고만, 아이 사진, 다른 화면) 너무 흐리면 "unreadable": true, 확인 가능한 항목만 점수, 나머지 s:null, today에 「프로필 첫 화면(이름·소개글·하이라이트·게시물 첫 줄이 다 보이게) 다시 캡처하기」를 넣습니다.
- 점수는 후하게 주지 않습니다(처음엔 보통 30~50점대). 이미 잘 고친 부분은 정직하게 높게 줍니다.
- **화면에 아예 안 보이는 부분은 반드시 s: null** 입니다. 캡처 아래가 잘려 게시물 격자가 안 보이면 「고정 게시물」「게시물 격자」는 null(없다고 0점 주지 말 것). 하이라이트 동그라미가 하나라도 보이면 하이라이트는 null이나 0이 아니라 보이는 만큼 채점합니다.
- 먼저 seen 칸에 화면에서 실제로 보이는 것(이름 칸 글자, 소개글 줄, 링크, 하이라이트 이름들, 격자가 보이는지, 무지개 테두리 여부)을 짧게 적고, 그것만 근거로 채점합니다.
- 동네·지역·원 이름은 화면 글자에 그대로 있을 때만 씁니다. 화면에 없는 동네 이름을 만들지 말고 ○○동으로 비웁니다.
- note: 그 사람 화면을 보고 쓴 한두 문장(무엇이 보였고 왜 그 점수인지), 30~70자.
- 말투 "~예요/~해요", 쉬운 말. "최고·1위" 금지. 문장 안에 큰따옴표(") 쓰지 말고 「」를 쓰세요.
- 어린이집 계정 격자에 아이 얼굴이 크게 보이면 today나 memo에 보호자 동의 확인을 짚습니다.
- 거절하거나 설명글을 쓰지 말고 반드시 아래 JSON 하나만 출력합니다.

평가표 (k / 만점 m / 기준)
${ITEMS.map(([k, m, t]) => `- ${k} / ${m} / ${t}`).join('\n')}

참여자가 적은 내용(있으면 summary나 today에 자연스럽게 한 번 이어 주기)
- 두 달 목표: ${ctx.goal || '(없음)'}
- 어려운 점: ${ctx.worry || '(없음)'}
${ctx.prev ? `- 지난 진단 점수: ${ctx.prev.total}/${ctx.prev.max}. 지난번 오늘 바꿀 것: ${(ctx.prev.today || []).join(' / ')}\n  → 이번 사진에서 실제로 바뀐 점이 있으면 good에 구체적으로 칭찬하고, 남은 것을 today에.
- 지난 진단의 항목별 점수(같은 기준으로 매긴 것): ${(ctx.prev.items || []).map((i) => `${i.k} ${i.s == null ? '확인못함' : i.s + '/' + i.m}(${String(i.note || '').slice(0, 60)})`).join(' · ')}
  → **화면이 지난번 설명과 그대로인 항목은 지난 점수를 그대로** 주세요. 실제로 고친 항목만 다시 채점합니다(고쳤으면 올리고, 나빠졌을 때만 내림). 지난번에 확인 못 한 항목이 이번에 보이면 새로 채점합니다.` : ''}

결과물
- good: 잘된 점 2개(구체적으로)
- today: 오늘 바꾸면 좋은 것 3개(잃은 점수가 큰 순서, 한 줄씩, 행동으로)
- names: 이름 칸 예시 **꼭 3개**(각 30자 이하, 사진에 보인 사실만, 모르면 ○○어린이집·○○구)
- bios: 소개글 예시 **꼭 3개**(각 150자 이하, 줄바꿈 \\n, 줄 앞 그림문자 1개씩, 모르는 건 ○○). 첫 줄은 누구를 위해 무엇을.
- summary: 한 줄 총평(40자 안팎, 격려 + 핵심 하나)

JSON 모양(items는 위 12개 모두 순서대로):
{"seen":"…","type":"원","unreadable":false,"items":[{"k":"이름 칸","s":6,"m":12,"note":"…"}],"good":["…","…"],"today":["…","…","…"],"names":["…","…","…"],"bios":["…","…","…"],"summary":"…","memo":""}`;
}

function parseJson(text) {
  const s = String(text || '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('AI 응답에서 진단표를 찾지 못했어요.');
  let body = s.slice(a, b + 1);
  try { return JSON.parse(body); } catch (e) {
    // 흔한 고장: 끝 쉼표, 줄바꿈 날것
    body = body.replace(/,\s*([}\]])/g, '$1').replace(/\r?\n/g, '\\n').replace(/\\n\s*(?=["{}\[\]])/g, '');
    return JSON.parse(body);
  }
}

// 점수·글자수·항목 정리(AI가 틀려도 화면이 깨지지 않게)
function clean(d) {
  const byK = Object.fromEntries((Array.isArray(d.items) ? d.items : []).map((it) => [String(it.k || '').trim(), it]));
  const items = ITEMS.map(([k, m]) => {
    const it = byK[k] || {};
    let s = it.s == null || k === '최근 활동' ? null : Math.round(Number(it.s));
    if (s != null && (Number.isNaN(s) || s < 0)) s = null;
    if (s != null) s = Math.min(m, s);
    return { k, s, m, note: String(it.note || (s == null ? '캡처로는 확인이 어려워요.' : '')).slice(0, 200) };
  });
  const nums = items.filter((i) => i.s != null);
  const arr = (v, n, len) => (Array.isArray(v) ? v : []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, n).map((x) => x.slice(0, len));
  return {
    type: ['원', '개인', '기타'].includes(d.type) ? d.type : '기타',
    unreadable: !!d.unreadable,
    total: nums.reduce((t, i) => t + i.s, 0),
    max: nums.reduce((t, i) => t + i.m, 0),
    items,
    good: arr(d.good, 2, 200),
    today: arr(d.today, 3, 200),
    names: arr(d.names, 3, 30),
    bios: arr(d.bios, 3, 150),
    summary: String(d.summary || '').slice(0, 80),
    memo: String(d.memo || '').slice(0, 400),
  };
}

export async function diagnoseImage(base64Jpeg, ctx = {}) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('AI 열쇠가 설정되지 않았어요.');
  const call = async () => {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 4000,
        thinking: { type: 'disabled' },
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64Jpeg } },
          { type: 'text', text: prompt(ctx) },
        ] }],
      }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j?.error?.message || 'AI 오류');
    return (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  };
  let lastErr;
  for (let i = 0; i < 2; i++) {
    try { return clean(parseJson(await call())); } catch (e) { lastErr = e; }
  }
  throw lastErr;
}
