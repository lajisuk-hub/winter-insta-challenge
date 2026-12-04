// 일정·숙제·녹화본: 누구나 읽고, 관리자만 저장
import { readSchedule, writeJson, SCHEDULE_PATH, checkAdmin } from '../../lib/store';
import { inRange } from '../../lib/dates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await readSchedule();
  return Response.json(s, { headers: { 'Cache-Control': 'no-store' } });
}

function clean(s) {
  const days = {};
  for (const [d, v] of Object.entries(s?.days || {})) {
    if (!inRange(d) || !v) continue;
    const day = {
      event: String(v.event || '').slice(0, 300),
      homework: String(v.homework || '').slice(0, 3000),
      notice: String(v.notice || '').slice(0, 3000),
      videos: (Array.isArray(v.videos) ? v.videos : [])
        .map((x) => ({ title: String(x?.title || '').slice(0, 100), url: String(x?.url || '').trim().slice(0, 1000) }))
        .filter((x) => x.url)
        .slice(0, 10),
    };
    const images = (Array.isArray(v.images) ? v.images : [])
      .map((x) => ({ url: String(x?.url || '').trim().slice(0, 1000), name: String(x?.name || '').replace(/[^\w.\-]/g, '_').slice(0, 80) }))
      .filter((x) => /^https:\/\//.test(x.url))
      .slice(0, 20);
    if (images.length) day.images = images; // 참여자가 내려받는 숙제 사진(카드뉴스 등)
    if (v.survey === 'profile') day.survey = 'profile';
    const push = String(v.push || '').trim().slice(0, 200);
    if (push) day.push = push; // 아침 알림 문구(비우면 숙제 첫 줄로 자동)
    const copy = String(v.copy || '').trim().slice(0, 3000);
    if (copy) day.copy = copy; // 「한 번에 복사하기」 단추로 복사할 글(캡션 등)
    if (day.event || day.homework || day.notice || day.videos.length || images.length) days[d] = day;
  }
  // 날짜와 상관없는 참고 영상 강의
  const refs = (Array.isArray(s?.refs) ? s.refs : [])
    .map((x) => ({ title: String(x?.title || '').slice(0, 100), url: String(x?.url || '').trim().slice(0, 1000), memo: String(x?.memo || '').slice(0, 500) }))
    .filter((x) => x.url)
    .slice(0, 100);
  return {
    title: String(s?.title || '인스타그램 챌린지').slice(0, 60),
    intro: String(s?.intro || '').slice(0, 1000),
    installVideo: String(s?.installVideo || '').trim().slice(0, 1000),
    days,
    refs,
    savedAt: new Date().toISOString(),
  };
}

export async function POST(req) {
  try {
    const b = await req.json();
    if (!checkAdmin(b.pw)) return Response.json({ error: '관리자 비밀번호가 맞지 않아요.' }, { status: 401 });
    const s = clean(b.schedule);
    await writeJson(SCHEDULE_PATH, s);
    return Response.json({ ok: true, schedule: s });
  } catch (err) {
    return Response.json({ error: '저장하지 못했어요: ' + String(err?.message || err).slice(0, 100) }, { status: 500 });
  }
}
