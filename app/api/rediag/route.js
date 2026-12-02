// 참여자가 직접 프로필 캡처를 올려 다시 진단받기 (본인 것만, 하루 5번까지)
import { put } from '@vercel/blob';
import { BLOCKED_MSG, readJson, writeJson, pPath, dPath, phoneDigits, sameName } from '../../lib/store';
import { kstToday } from '../../lib/dates';
import { diagnoseImage } from '../../lib/diagAi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const PREFIX = process.env.DATA_PREFIX || '';
const DAILY = 5;

// 날짜(KST) 기준 오늘 몇 번 받았는지
const usedToday = (d) => (d?.history || []).filter((h) => h.by === 'self' && h.day === kstToday()).length;

export async function POST(req) {
  try {
    const b = await req.json();
    const digits = phoneDigits(b.phone);
    const rec = await readJson(pPath(digits));
    if (!rec || !sameName(rec.name, b.name)) return Response.json({ error: '참여자 정보를 찾지 못했어요. 다시 입장해 주세요.' }, { status: 404 });
    if (rec.blocked) return Response.json({ error: BLOCKED_MSG, blocked: true }, { status: 403 });

    const old = (await readJson(dPath(digits))) || null;
    if (usedToday(old) >= DAILY) return Response.json({ error: `오늘은 ${DAILY}번 모두 받으셨어요. 내일 다시 받아 보세요!` }, { status: 429 });

    if (typeof b.photo !== 'string' || !b.photo.startsWith('data:image/')) return Response.json({ error: '프로필 화면 캡처 사진을 골라 주세요.' }, { status: 400 });
    const base64 = b.photo.slice(b.photo.indexOf(',') + 1);
    const buf = Buffer.from(base64, 'base64');
    if (buf.length > 4 * 1024 * 1024) return Response.json({ error: '사진이 너무 커요. 다른 사진으로 다시 올려 주세요.' }, { status: 400 });

    const s = rec.survey || {};
    const prev = old && !old.unreadable ? { total: old.total, max: old.max, today: old.today, items: old.items } : null;
    const ai = await diagnoseImage(base64, { goal: s.goal, worry: s.worry, prev });
    const blob = await put(`${PREFIX}shots/${digits}/rediag.jpg`, buf, { access: 'public', addRandomSuffix: true, contentType: 'image/jpeg' });

    const now = new Date().toISOString();
    const hist = (old?.history || []).slice(-30);
    // 처음 진단(강사가 만든 것)은 비교 기준으로 남겨 둔다
    const first = old?.first || (old ? { total: old.total, max: old.max, unreadable: !!old.unreadable, at: old.savedAt || old.publishedAt || null } : null);
    const next = {
      ...ai,
      name: rec.name,
      phone: digits,
      photo: blob.url,
      published: true,
      publishedAt: old?.publishedAt || now,
      savedAt: now,
      by: 'self',
      first,
      prev: old ? { total: old.total, max: old.max, unreadable: !!old.unreadable, at: old.savedAt || null } : null,
      history: [...hist, { at: now, day: kstToday(), by: 'self', total: ai.total, max: ai.max, unreadable: ai.unreadable }],
    };
    await writeJson(dPath(digits), next);
    const { phone, savedAt, history, ...rest } = next;
    return Response.json({ ok: true, diag: { ...rest, left: DAILY - usedToday(next) } });
  } catch (err) {
    return Response.json({ error: '진단하지 못했어요. 잠시 후 다시 눌러 주세요. (' + String(err?.message || err).slice(0, 80) + ')' }, { status: 500 });
  }
}
