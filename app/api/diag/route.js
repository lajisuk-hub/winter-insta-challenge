// 프로필 진단표 — 관리자만: 전체 보기 / 저장 / 공개·비공개(공개하면 그분께만 알림)
// 참여자는 이 창구를 쓰지 않는다. 본인 진단표는 입장할 때(/api/join) 공개된 것만 함께 받는다.
import { readJson, writeJson, readAllDiags, dPath, pPath, phoneDigits, checkAdmin } from '../../lib/store';
import { sendPush } from '../../lib/push';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req) {
  try {
    const b = await req.json();
    if (!checkAdmin(b.pw)) return Response.json({ error: '관리자 비밀번호가 맞지 않아요.' }, { status: 401 });

    // 진단표 저장(새로 쓰거나 고치기) — 공개 여부는 그대로 둔다
    if (b.save) {
      const digits = phoneDigits(b.save.phone);
      if (!digits) return Response.json({ error: '전화번호가 없어요.' }, { status: 400 });
      const old = (await readJson(dPath(digits))) || {};
      const next = { ...old, ...b.save.diag, phone: digits, published: !!old.published, publishedAt: old.publishedAt || null, savedAt: new Date().toISOString() };
      await writeJson(dPath(digits), next);
      return Response.json({ ok: true, diag: next });
    }

    // 공개 / 비공개 (여러 명 한꺼번에) — 처음 공개될 때만 그분께 알림
    if (Array.isArray(b.publish)) {
      let changed = 0, sent = 0;
      for (const ph of b.publish) {
        const digits = phoneDigits(ph);
        const d = await readJson(dPath(digits));
        if (!d) continue;
        const first = b.published && !d.publishedAt;
        await writeJson(dPath(digits), { ...d, published: !!b.published, publishedAt: b.published ? (d.publishedAt || new Date().toISOString()) : d.publishedAt || null });
        changed += 1;
        if (first && b.notify) {
          const rec = await readJson(pPath(digits));
          if (rec?.subs?.length && !rec.blocked) {
            const r = await sendPush(rec.subs, { title: '📋 내 프로필 진단표가 도착했어요', body: `${rec.name} 님, 챌린지 사이트에서 확인해 보세요!`, url: '/' });
            sent += r.sent;
          }
        }
      }
      return Response.json({ ok: true, changed, sent });
    }

    const diags = await readAllDiags();
    return Response.json({ ok: true, diags });
  } catch (err) {
    return Response.json({ error: '처리하지 못했어요: ' + String(err?.message || err).slice(0, 100) }, { status: 500 });
  }
}
