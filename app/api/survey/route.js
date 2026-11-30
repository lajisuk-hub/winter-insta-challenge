// 「내 인스타 계정·목표」 설문 제출 — 답을 참여자 기록에 넣고, 그날 숙제도 완료로 표시한다.
// 프로필 화면 사진은 화면에서 작게 줄여(JPEG) 보내오면 보관함에 올려 주소만 기록한다.
import { put } from '@vercel/blob';
import { BLOCKED_MSG, readJson, writeJson, pPath, phoneDigits, publicRec, sameName } from '../../lib/store';
import { inRange } from '../../lib/dates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PREFIX = process.env.DATA_PREFIX || '';
const txt = (v, n) => String(v || '').trim().slice(0, n);

// "@abc", "abc", "https://www.instagram.com/abc/?hl=ko" → abc
function instaId(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  if (m && !['p', 'reel', 'reels', 'stories', 'explore'].includes(m[1].toLowerCase())) return m[1];
  const at = s.replace(/^@/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(at) ? at : '';
}

export async function POST(req) {
  try {
    const b = await req.json();
    const digits = phoneDigits(b.phone);
    const rec = await readJson(pPath(digits));
    if (!rec || !sameName(rec.name, b.name)) return Response.json({ error: '참여자 정보를 찾지 못했어요. 다시 입장해 주세요.' }, { status: 404 });
    if (rec.blocked) return Response.json({ error: BLOCKED_MSG, blocked: true }, { status: 403 });
    const date = String(b.date || '');
    if (!inRange(date)) return Response.json({ error: '챌린지 기간이 아니에요.' }, { status: 400 });

    const a = b.survey || {};
    const prev = rec.survey || {};
    const account = txt(a.account, 300);
    let photo = prev.photo || '';
    if (a.removePhoto) photo = '';

    if (typeof b.photo === 'string' && b.photo.startsWith('data:image/')) {
      const base64 = b.photo.slice(b.photo.indexOf(',') + 1);
      const buf = Buffer.from(base64, 'base64');
      if (buf.length > 4 * 1024 * 1024) return Response.json({ error: '사진이 너무 커요. 다른 사진으로 다시 올려 주세요.' }, { status: 400 });
      const blob = await put(`${PREFIX}shots/${digits}/profile.jpg`, buf, { access: 'public', addRandomSuffix: true, contentType: 'image/jpeg' });
      photo = blob.url;
    }

    if (!account && !photo) return Response.json({ error: '인스타그램 계정(아이디·프로필 주소)을 적거나 프로필 화면 사진을 올려 주세요.' }, { status: 400 });
    if (!txt(a.reason, 10)) return Response.json({ error: '「어린이집 계정을 운영하는 이유」를 적어 주세요.' }, { status: 400 });
    if (!txt(a.goal, 10)) return Response.json({ error: '「두 달 동안의 목표」를 적어 주세요.' }, { status: 400 });

    const id = instaId(account);
    const survey = {
      account,
      instaId: id,
      profileUrl: id ? `https://www.instagram.com/${id}/` : (/^https?:\/\//.test(account) ? account : ''),
      photo,
      followers: txt(a.followers, 30),
      reason: txt(a.reason, 2000),
      goal: txt(a.goal, 2000),
      worry: txt(a.worry, 2000),
      date,
      firstAt: prev.firstAt || new Date().toISOString(),
      at: new Date().toISOString(),
    };

    const done = { ...(rec.done || {}) };
    if (b.known && typeof b.known === 'object') {
      for (const [d, v] of Object.entries(b.known)) if (inRange(d) && v && !done[d]) done[d] = v;
    }
    done[date] = { at: done[date]?.at || new Date().toISOString(), link: survey.profileUrl };

    const next = { ...rec, survey, done };
    await writeJson(pPath(digits), next);
    return Response.json({ ok: true, me: publicRec(next) });
  } catch (err) {
    return Response.json({ error: '저장하지 못했어요. 잠시 후 다시 눌러 주세요. (' + String(err?.message || err).slice(0, 80) + ')' }, { status: 500 });
  }
}
