'use client';
import { useEffect, useMemo, useState } from 'react';
import { upload } from '@vercel/blob/client';
import { Calendar, VideoView, DiagView } from '../components';
import { kstToday, prettyDate, hasHomework, homeworkDaysUntil, allDays, START } from '../lib/dates';
import { api } from '../lib/client';

const PW_KEY = 'winter-challenge.admin.pw';
const empty = { event: '', homework: '', notice: '', push: '', copy: '', videos: [], images: [] };

export default function Admin() {
  const [pw, setPw] = useState('');
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('plan');
  const [schedule, setSchedule] = useState(null);

  useEffect(() => {
    let saved = '';
    try { saved = sessionStorage.getItem(PW_KEY) || ''; } catch (e) { /* 없음 */ }
    if (saved) tryLogin(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function tryLogin(p) {
    setErr('');
    try {
      await api('/api/admin', { pw: p, checkOnly: true });
      try { sessionStorage.setItem(PW_KEY, p); } catch (e) { /* 무시 */ }
      try { localStorage.setItem('winter-challenge.tester', '1'); } catch (e) { /* 무시 */ }
      setPw(p);
      setOk(true);
      setSchedule(await api('/api/schedule'));
    } catch (e) {
      setErr(e.message);
    }
  }

  if (!ok) {
    return (
      <main className="wrap">
        <form className="card login" onSubmit={(e) => { e.preventDefault(); tryLogin(pw); }}>
          <h2>🔐 관리자 입장</h2>
          <label>관리자 비밀번호<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus /></label>
          {err && <p className="err">{err}</p>}
          <button className="btn primary big">들어가기</button>
        </form>
      </main>
    );
  }

  if (!schedule) return <div className="center-load">불러오는 중…</div>;

  return (
    <main className="wrap admin">
      <header className="top">
        <div>
          <div className="top-title">관리자 · {schedule.title}</div>
          <div className="top-hello">참여자 주소: <a href="/" target="_blank">{typeof window !== 'undefined' ? location.origin : ''}</a></div>
        </div>
      </header>
      <nav className="tabs">
        <button className={tab === 'plan' ? 'on' : ''} onClick={() => setTab('plan')}>📅 일정·숙제</button>
        <button className={tab === 'refs' ? 'on' : ''} onClick={() => setTab('refs')}>📚 참고영상</button>
        <button className={tab === 'people' ? 'on' : ''} onClick={() => setTab('people')}>👥 참여자</button>
        <button className={tab === 'survey' ? 'on' : ''} onClick={() => setTab('survey')}>🙋 계정·목표</button>
        <button className={tab === 'diag' ? 'on' : ''} onClick={() => setTab('diag')}>📋 프로필 진단</button>
        <button className={tab === 'push' ? 'on' : ''} onClick={() => setTab('push')}>🔔 알림</button>
        <button className={tab === 'set' ? 'on' : ''} onClick={() => setTab('set')}>⚙️ 기본</button>
      </nav>
      {tab === 'plan' && <PlanTab pw={pw} schedule={schedule} setSchedule={setSchedule} />}
      {tab === 'refs' && <RefsTab pw={pw} schedule={schedule} setSchedule={setSchedule} />}
      {tab === 'people' && <PeopleTab pw={pw} schedule={schedule} />}
      {tab === 'survey' && <SurveyTab pw={pw} />}
      {tab === 'diag' && <DiagTab pw={pw} />}
      {tab === 'push' && <PushTab pw={pw} />}
      {tab === 'set' && <SettingsTab pw={pw} schedule={schedule} setSchedule={setSchedule} />}
    </main>
  );
}

async function saveSchedule(pw, next) {
  const j = await api('/api/schedule', { pw, schedule: next });
  return j.schedule;
}

function PlanTab({ pw, schedule, setSchedule }) {
  const today = kstToday();
  const [sel, setSel] = useState(today >= START && today <= '2027-01-31' ? today : START);
  const [draft, setDraft] = useState(empty);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [upPct, setUpPct] = useState(null);

  useEffect(() => {
    const d = schedule.days?.[sel];
    setDraft(d ? { ...empty, ...d, videos: (d.videos || []).map((v) => ({ ...v })), images: (d.images || []).map((v) => ({ ...v })) } : { ...empty, videos: [], images: [] });
    setDirty(false);
    setMsg('');
  }, [sel, schedule]);

  const set = (k, v) => { setDraft((p) => ({ ...p, [k]: v })); setDirty(true); };
  const setVideo = (i, k, v) => { setDraft((p) => ({ ...p, videos: p.videos.map((x, j) => (j === i ? { ...x, [k]: v } : x)) })); setDirty(true); };

  function pick(d) {
    if (dirty && !confirm('저장하지 않은 내용이 있어요. 저장하지 않고 다른 날로 갈까요?')) return;
    setSel(d);
  }

  async function save(nextDay) {
    setBusy(true);
    setMsg('');
    try {
      const days = { ...(schedule.days || {}) };
      if (nextDay) days[sel] = nextDay; else delete days[sel];
      const s = await saveSchedule(pw, { ...schedule, days });
      setSchedule(s);
      setMsg('✅ 저장했어요. 참여자 화면에 바로 반영돼요.');
    } catch (e) {
      setMsg('❌ ' + e.message);
    }
    setBusy(false);
  }

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUpPct(0);
    setMsg('');
    try {
      const safe = file.name.replace(/[^\w.\-가-힣]/g, '_');
      const blob = await upload(`videos/${sel}/${safe}`, file, {
        access: 'public',
        handleUploadUrl: '/api/upload',
        clientPayload: pw,
        multipart: file.size > 50 * 1024 * 1024,
        onUploadProgress: (p) => setUpPct(Math.round(p.percentage)),
      });
      setDraft((p) => ({ ...p, videos: [...p.videos, { title: file.name.replace(/\.[^.]+$/, ''), url: blob.url }] }));
      setDirty(true);
      setMsg('영상이 올라갔어요. 아래 「이 날 저장하기」를 꼭 눌러 주세요.');
    } catch (err) {
      setMsg('❌ 영상 올리기 실패: ' + err.message);
    }
    setUpPct(null);
  }

  // 숙제 사진: 여러 장을 한 번에 고르면 파일 이름 순서대로 올라간다
  async function onImages(e) {
    const files = [...(e.target.files || [])].sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
    e.target.value = '';
    if (!files.length) return;
    setMsg('');
    const added = [];
    try {
      for (let i = 0; i < files.length; i++) {
        setUpPct(Math.round((i / files.length) * 100));
        const f = files[i];
        const ext = (f.name.match(/\.(jpe?g|png|webp)$/i)?.[1] || 'jpg').toLowerCase();
        const name = `${sel}-${String((draft.images || []).length + i + 1).padStart(2, '0')}.${ext}`;
        const blob = await upload(`images/${sel}/${name}`, f, { access: 'public', handleUploadUrl: '/api/upload', clientPayload: pw });
        added.push({ url: blob.url, name });
      }
      setDraft((p) => ({ ...p, images: [...(p.images || []), ...added] }));
      setDirty(true);
      setMsg(`사진 ${added.length}장이 올라갔어요. 아래 「이 날 저장하기」를 꼭 눌러 주세요.`);
    } catch (err) {
      if (added.length) { setDraft((p) => ({ ...p, images: [...(p.images || []), ...added] })); setDirty(true); }
      setMsg('❌ 사진 올리기 실패: ' + err.message);
    }
    setUpPct(null);
  }
  const moveImg = (i, dir) => {
    setDraft((p) => {
      const n = [...p.images]; const j = i + dir;
      if (j < 0 || j >= n.length) return p;
      [n[i], n[j]] = [n[j], n[i]];
      return { ...p, images: n };
    });
    setDirty(true);
  };

  const days = schedule.days || {};
  return (
    <div className="plan">
      <section className="card">
        <p className="hint">날짜를 누르면 오른쪽(휴대폰은 아래)에서 그날의 일정·숙제·녹화본을 적을 수 있어요.</p>
        <Calendar
          today={today}
          selected={sel}
          onPick={pick}
          dayInfo={(d) => {
            const day = days[d];
            if (!day) return {};
            return { cls: 'has', mark: (hasHomework(day) ? '✏️' : '') + ((day.images || []).length ? '🖼' : '') + ((day.videos || []).length ? '🎬' : ''), label: day.event ? day.event.slice(0, 8) : '' };
          }}
        />
      </section>
      <section className="card editor">
        <h3>{prettyDate(sel)} {dirty && <small className="pink">· 저장 안 됨</small>}</h3>
        <label>📌 일정 <small>(한 줄, 달력에 앞 글자가 보여요)</small>
          <input value={draft.event} onChange={(e) => set('event', e.target.value)} placeholder="예) 1주차 줌 강의 밤 9시" />
        </label>
        <label>✏️ 숙제 <small>(적으면 참여자가 완료 표시를 해야 하는 날이 돼요)</small>
          <textarea rows={5} value={draft.homework} onChange={(e) => set('homework', e.target.value)} placeholder="예) 우리 원 소개 릴스 1개 올리고 #겨울챌린지 태그 달기" />
        </label>
        <label className="radio" style={{ fontWeight: 600 }}>
          <input type="checkbox" checked={draft.survey === 'profile'} onChange={(e) => set('survey', e.target.checked ? 'profile' : '')} />
          {' '}🙋 이 날 숙제는 「인스타 시작 카드」(메인 사진·프로필 링크 → 어려운 점·두 달 목표) 설문으로 받기 <small>(답은 「계정·목표」 탭에서 봐요)</small>
        </label>
        <label>🔔 아침 9시 반 알림 문구 <small>(선택: 비우면 「오늘의 숙제: 숙제 첫 줄」로 자동으로 가요)</small>
          <input value={draft.push || ''} onChange={(e) => set('push', e.target.value)} placeholder="예) 12월 1일부터 시작하는 인스타그램 챌린지! 오늘 숙제 확인하세요" />
        </label>
        <label>📋 한 번에 복사할 글 <small>(선택: 캡션처럼 참여자가 「복사하기」 단추 하나로 통째 복사할 글)</small>
          <textarea rows={5} value={draft.copy || ''} onChange={(e) => set('copy', e.target.value)} />
        </label>
        <label>💡 안내 <small>(선택: 참고 링크, 준비물 등)</small>
          <textarea rows={3} value={draft.notice} onChange={(e) => set('notice', e.target.value)} />
        </label>
        <div className="sect-t">🖼 숙제 사진 <small>(참여자가 「모두 저장」 단추로 한 번에 받아요 · 여러 장을 한꺼번에 고를 수 있어요)</small></div>
        {(draft.images || []).length > 0 && (
          <div className="img-edit">
            {draft.images.map((im, i) => (
              <div key={im.url} className="img-edit-item">
                <img src={im.url} alt="" />
                <div className="img-edit-btns">
                  <span>{i + 1}</span>
                  <button className="link-btn" onClick={() => moveImg(i, -1)} disabled={i === 0}>◀</button>
                  <button className="link-btn" onClick={() => moveImg(i, 1)} disabled={i === draft.images.length - 1}>▶</button>
                  <button className="link-btn" onClick={() => { setDraft((p) => ({ ...p, images: p.images.filter((_, j) => j !== i) })); setDirty(true); }}>삭제</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="row">
          <label className="btn ghost file-btn">
            {upPct === null ? '⬆ 사진 올리기' : `올리는 중 ${upPct}%`}
            <input type="file" accept="image/*" multiple onChange={onImages} disabled={upPct !== null} hidden />
          </label>
        </div>
        <div className="sect-t">🎬 녹화본 영상</div>
        <p className="hint">유튜브(일부 공개) 주소를 붙여 넣는 방법을 추천해요. 영상 파일을 바로 올릴 수도 있어요.</p>
        {draft.videos.map((v, i) => (
          <div key={i} className="video-edit">
            <input value={v.title} onChange={(e) => setVideo(i, 'title', e.target.value)} placeholder="영상 제목" />
            <input value={v.url} onChange={(e) => setVideo(i, 'url', e.target.value)} placeholder="https://youtu.be/…" />
            <button className="link-btn" onClick={() => { setDraft((p) => ({ ...p, videos: p.videos.filter((_, j) => j !== i) })); setDirty(true); }}>삭제</button>
            {v.url && <VideoView v={v} />}
          </div>
        ))}
        <div className="row">
          <button className="btn ghost" onClick={() => { setDraft((p) => ({ ...p, videos: [...p.videos, { title: '', url: '' }] })); setDirty(true); }}>＋ 영상 주소 넣기</button>
          <label className="btn ghost file-btn">
            {upPct === null ? '⬆ 영상 파일 올리기' : `올리는 중 ${upPct}%`}
            <input type="file" accept="video/*" onChange={onFile} disabled={upPct !== null} hidden />
          </label>
        </div>
        {msg && <p className={msg.startsWith('❌') ? 'err' : 'okmsg'}>{msg}</p>}
        <div className="row end">
          {days[sel] && <button className="link-btn" disabled={busy} onClick={() => { if (confirm(`${prettyDate(sel)} 내용을 모두 지울까요?`)) save(null); }}>이 날 내용 지우기</button>}
          <button className="btn primary" disabled={busy || upPct !== null} onClick={() => save(draft)}>{busy ? '저장 중…' : '💾 이 날 저장하기'}</button>
        </div>
      </section>
    </div>
  );
}

// 날짜와 상관없이 언제든 보는 참고 영상 강의
function RefsTab({ pw, schedule, setSchedule }) {
  const [refs, setRefs] = useState(() => (schedule.refs || []).map((r) => ({ memo: '', ...r })));
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [upPct, setUpPct] = useState(null);

  const edit = (i, k, v) => { setRefs((p) => p.map((x, j) => (j === i ? { ...x, [k]: v } : x))); setDirty(true); };
  const move = (i, dir) => {
    setRefs((p) => {
      const n = [...p];
      const j = i + dir;
      if (j < 0 || j >= n.length) return p;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
    setDirty(true);
  };

  async function save() {
    setBusy(true);
    setMsg('');
    try {
      const s = await saveSchedule(pw, { ...schedule, refs });
      setSchedule(s);
      setRefs((s.refs || []).map((r) => ({ memo: '', ...r })));
      setDirty(false);
      setMsg('✅ 저장했어요. 참여자 화면 「강의·녹화본」 아래쪽에 보여요.');
    } catch (e) {
      setMsg('❌ ' + e.message);
    }
    setBusy(false);
  }

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUpPct(0);
    setMsg('');
    try {
      const safe = file.name.replace(/[^\w.\-가-힣]/g, '_');
      const blob = await upload(`videos/refs/${safe}`, file, {
        access: 'public',
        handleUploadUrl: '/api/upload',
        clientPayload: pw,
        multipart: file.size > 50 * 1024 * 1024,
        onUploadProgress: (p) => setUpPct(Math.round(p.percentage)),
      });
      setRefs((p) => [...p, { title: file.name.replace(/\.[^.]+$/, ''), url: blob.url, memo: '' }]);
      setDirty(true);
      setMsg('영상이 올라갔어요. 아래 「저장하기」를 꼭 눌러 주세요.');
    } catch (err) {
      setMsg('❌ 영상 올리기 실패: ' + err.message);
    }
    setUpPct(null);
  }

  return (
    <section className="card editor">
      <h3>📚 참고 영상 강의 {dirty && <small className="pink">· 저장 안 됨</small>}</h3>
      <p className="hint">날짜와 상관없이 참여자가 언제든 볼 수 있는 영상이에요. 유튜브 주소를 붙여 넣거나 영상 파일을 올리세요. 위에 있는 것이 먼저 보여요.</p>
      {refs.map((v, i) => (
        <div key={i} className="ref-edit">
          <input value={v.title} onChange={(e) => edit(i, 'title', e.target.value)} placeholder="영상 제목 (예: 릴스 잘 찍는 법)" />
          <input value={v.url} onChange={(e) => edit(i, 'url', e.target.value)} placeholder="https://youtu.be/…" />
          <span className="row" style={{ marginTop: 0 }}>
            <button className="link-btn" onClick={() => move(i, -1)} title="위로">▲</button>
            <button className="link-btn" onClick={() => move(i, 1)} title="아래로">▼</button>
            <button className="link-btn danger" onClick={() => { setRefs((p) => p.filter((_, j) => j !== i)); setDirty(true); }}>삭제</button>
          </span>
          <textarea rows={2} value={v.memo} onChange={(e) => edit(i, 'memo', e.target.value)} placeholder="설명 (선택)" />
          {v.url && <VideoView v={v} />}
        </div>
      ))}
      {!refs.length && <p className="muted">아직 참고 영상이 없어요.</p>}
      <div className="row">
        <button className="btn ghost" onClick={() => { setRefs((p) => [...p, { title: '', url: '', memo: '' }]); setDirty(true); }}>＋ 영상 주소 넣기</button>
        <label className="btn ghost file-btn">
          {upPct === null ? '⬆ 영상 파일 올리기' : `올리는 중 ${upPct}%`}
          <input type="file" accept="video/*" onChange={onFile} disabled={upPct !== null} hidden />
        </label>
      </div>
      {msg && <p className={msg.startsWith('❌') ? 'err' : 'okmsg'}>{msg}</p>}
      <div className="row end">
        <button className="btn primary" disabled={busy || upPct !== null} onClick={save}>{busy ? '저장 중…' : '💾 저장하기'}</button>
      </div>
    </section>
  );
}

function PeopleTab({ pw, schedule }) {
  const [people, setPeople] = useState(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('new');
  const today = kstToday();
  const hwDays = useMemo(() => homeworkDaysUntil(schedule, today), [schedule, today]);

  async function load() {
    setErr('');
    try { setPeople((await api('/api/admin', { pw })).people); } catch (e) { setErr(e.message); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function setBlock(p, blocked) {
    const q = blocked
      ? `${p.name}(${fmtPhone(p.phone)}) 님을 차단할까요?\n\n차단하면 이 번호로는 입장할 수 없고 알림도 가지 않아요. 기록은 남아 있어 나중에 「차단 풀기」로 되돌릴 수 있어요.`
      : `${p.name} 님의 차단을 풀까요? 다시 입장할 수 있게 돼요.`;
    if (!confirm(q)) return;
    try {
      await api('/api/admin', { pw, block: p.phone, blocked });
      setPeople((list) => list.map((x) => (x.phone === p.phone ? { ...x, blocked, push: blocked ? 0 : x.push } : x)));
    } catch (e) { alert(e.message); }
  }

  async function remove(p) {
    if (!confirm(`${p.name}(${fmtPhone(p.phone)}) 님을 삭제할까요? 완료 기록도 함께 지워지고 되돌릴 수 없어요.`)) return;
    try { await api('/api/admin', { pw, del: p.phone }); setPeople((list) => list.filter((x) => x.phone !== p.phone)); } catch (e) { alert(e.message); }
  }

  function csv() {
    const all = allDays().filter((d) => hasHomework(schedule.days?.[d]));
    const head = ['이름', '전화번호', '알림', '완료수', ...all];
    const rows = (people || []).map((p) => [p.name, fmtPhone(p.phone), p.push ? '켬' : '', all.filter((d) => p.done[d]).length, ...all.map((d) => (p.done[d] ? (p.done[d].link || 'O') : ''))]);
    const text = '﻿' + [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = `챌린지_참여현황_${today}.csv`;
    a.click();
  }

  if (err) return <section className="card"><p className="err">{err}</p><button className="btn ghost" onClick={load}>다시 불러오기</button></section>;
  if (!people) return <section className="card"><p className="muted">참여자를 불러오는 중…</p></section>;

  const active = people.filter((p) => !p.blocked);
  const todayHw = hasHomework(schedule.days?.[today]);
  const list = people
    .filter((p) => !q || p.name.includes(q) || p.phone.includes(q.replace(/\D/g, '') || '@@'))
    .filter((p) => {
      if (filter === 'blocked') return p.blocked;
      if (p.blocked) return filter === 'all';
      if (filter === 'notToday') return todayHw && !p.done[today];
      if (filter === 'missed') return hwDays.some((d) => !p.done[d]);
      if (filter === 'new') return Date.now() - Date.parse(p.createdAt) < 24 * 3600 * 1000;
      return true;
    })
    .sort((a, b) => (sort === 'recent' ? String(b.lastSeen).localeCompare(String(a.lastSeen)) : String(b.createdAt).localeCompare(String(a.createdAt))));
  const todayDone = todayHw ? active.filter((p) => p.done[today]).length : null;

  return (
    <section className="card">
      <div className="row between">
        <div>
          입장한 분 <b>{active.length}</b>명 · 알림 켠 분 <b>{active.filter((p) => p.push).length}</b>명
          {todayDone !== null && <> · 오늘 숙제 완료 <b className="pink">{todayDone}</b>명</>}
          {people.length > active.length && <> · 차단 <b>{people.length - active.length}</b>명</>}
        </div>
        <div className="row">
          <button className="btn ghost" onClick={load}>🔄 새로고침</button>
          <button className="btn ghost" onClick={csv}>⬇ 엑셀(CSV) 받기</button>
        </div>
      </div>
      <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름이나 전화번호로 찾기" />
      <div className="filter-row">
        {[['all', '전체'], ['new', '오늘 새로 입장'], ['notToday', '오늘 숙제 안 한 분'], ['missed', '밀린 숙제 있는 분'], ['blocked', '차단한 분']].map(([k, t]) => (
          <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{t}</button>
        ))}
        <span style={{ flex: 1 }} />
        <button className={sort === 'new' ? 'on' : ''} onClick={() => setSort('new')}>최근 등록순</button>
        <button className={sort === 'recent' ? 'on' : ''} onClick={() => setSort('recent')}>최근 입장순</button>
      </div>
      <p className="hint">이름을 누르면 첫 입장·최근 입장 시각, 숙제한 날, <b>차단</b> 단추가 나와요. 모르는 분이 들어왔으면 차단하세요.</p>
      <div className="table">
        <div className="tr th"><span>이름</span><span>전화번호</span><span>완료</span><span>안 한 숙제</span><span>알림</span></div>
        {list.map((p) => {
          const missed = hwDays.filter((d) => !p.done[d]);
          return (
            <div key={p.phone}>
              <button className={'tr' + (p.blocked ? ' is-blocked' : '')} onClick={() => setOpen(open === p.phone ? '' : p.phone)}>
                <span><b>{p.name}</b>{p.blocked && <span className="badge blocked">차단</span>}<br /><span className="small-time">최근 {fmtTime(p.lastSeen)}</span></span>
                <span>{fmtPhone(p.phone)}</span>
                <span>{hwDays.length - missed.length}/{hwDays.length}</span>
                <span className={missed.length ? 'pink' : ''}>{missed.length ? `${missed.length}개` : '없음'}</span>
                <span>{p.push ? '🔔' : '–'}</span>
              </button>
              {open === p.phone && (
                <div className="detail">
                  <p><b>첫 입장:</b> {fmtTime(p.createdAt)} · <b>최근 입장:</b> {fmtTime(p.lastSeen)}</p>
                  {missed.length > 0 && <p><b>안 한 날:</b> {missed.map(prettyDate).join(', ')}</p>}
                  <p><b>완료한 날:</b></p>
                  <ul>
                    {Object.keys(p.done).sort().map((d) => (
                      <li key={d}>{prettyDate(d)} {p.done[d].link && <a href={p.done[d].link} target="_blank" rel="noreferrer">게시물 보기</a>}</li>
                    ))}
                    {!Object.keys(p.done).length && <li className="muted">아직 없어요</li>}
                  </ul>
                  <div className="row">
                    {p.blocked
                      ? <button className="btn ghost" onClick={() => setBlock(p, false)}>🔓 차단 풀기</button>
                      : <button className="btn danger" onClick={() => setBlock(p, true)}>🚫 차단하기</button>}
                    <button className="link-btn danger" onClick={() => remove(p)}>기록까지 완전히 삭제</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {!list.length && <p className="muted">아직 참여자가 없어요.</p>}
      </div>
    </section>
  );
}

// 「내 인스타 계정·목표」 설문 모아보기
function SurveyTab({ pw }) {
  const [people, setPeople] = useState(null);
  const [err, setErr] = useState('');
  const [show, setShow] = useState('done');
  const [q, setQ] = useState('');

  async function load() {
    setErr('');
    try { setPeople((await api('/api/admin', { pw })).people.filter((p) => !p.blocked)); } catch (e) { setErr(e.message); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  function csv() {
    const head = ['이름', '전화번호', '인스타 계정', '프로필 주소', '메인 화면 사진', '팔로워(시작)', '운영 이유', '두 달 목표', '어려운 점', '제출 시각'];
    const rows = (people || []).filter((p) => p.survey).map((p) => {
      const s = p.survey;
      return [p.name, fmtPhone(p.phone), s.account, s.profileUrl, s.photo, s.followers, s.reason, s.goal, s.worry, fmtTime(s.at)];
    });
    const text = '﻿' + [head, ...rows].map((r) => r.map((c) => `"${String(c || '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = `챌린지_계정과목표_${kstToday()}.csv`;
    a.click();
  }

  if (err) return <section className="card"><p className="err">{err}</p><button className="btn ghost" onClick={load}>다시 불러오기</button></section>;
  if (!people) return <section className="card"><p className="muted">불러오는 중…</p></section>;

  const doneList = people.filter((p) => p.survey).sort((a, b) => String(b.survey.at).localeCompare(String(a.survey.at)));
  const notList = people.filter((p) => !p.survey);
  const match = (p) => !q || p.name.includes(q) || (p.survey?.account || '').includes(q);

  return (
    <section className="card">
      <div className="row between">
        <div>제출한 분 <b className="pink">{doneList.length}</b>명 · 아직 안 낸 분 <b>{notList.length}</b>명
          <div><a className="try-link" href="/?d=2026-12-01" target="_blank" rel="noreferrer">📱 참여자 화면에서 12월 1일 숙제 직접 해 보기</a></div>
        </div>
        <div className="row">
          <button className="btn ghost" onClick={load}>🔄 새로고침</button>
          <button className="btn ghost" onClick={csv}>⬇ 엑셀(CSV) 받기</button>
        </div>
      </div>
      <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름이나 인스타 아이디로 찾기" />
      <div className="filter-row">
        <button className={show === 'done' ? 'on' : ''} onClick={() => setShow('done')}>제출한 분</button>
        <button className={show === 'not' ? 'on' : ''} onClick={() => setShow('not')}>아직 안 낸 분</button>
      </div>
      {show === 'done' && doneList.filter(match).map((p) => {
        const s = p.survey;
        return (
          <div key={p.phone} className="sv-card">
            <div>
              {s.photo
                ? <a className="sv-shot" href={s.photo} target="_blank" rel="noreferrer"><img src={s.photo} alt={`${p.name} 프로필 화면`} /></a>
                : <div className="sv-noshot">사진 없음</div>}
            </div>
            <div>
              <h4>{p.name} <small className="muted">{fmtPhone(p.phone)} · {fmtTime(s.at)}</small></h4>
              <div>
                📸 {s.profileUrl
                  ? <a href={s.profileUrl} target="_blank" rel="noreferrer">{s.instaId ? '@' + s.instaId : s.profileUrl}</a>
                  : (s.account || <span className="muted">링크 안 넣음(사진으로 확인)</span>)}
                {s.followers && <> · 팔로워 <b>{s.followers}</b></>}
              </div>
              {s.worry && <p className="sv-a"><b>인스타그램 하면서 어려운 점</b>{s.worry}</p>}
              <p className="sv-a"><b>두 달 목표</b>{s.goal}</p>
              {s.reason && <p className="sv-a"><b>운영하는 이유</b>{s.reason}</p>}
            </div>
          </div>
        );
      })}
      {show === 'done' && !doneList.length && <p className="muted">아직 제출한 분이 없어요.</p>}
      {show === 'not' && (
        <ul>
          {notList.filter(match).map((p) => <li key={p.phone}>{p.name} <span className="muted small">{fmtPhone(p.phone)}</span></li>)}
          {!notList.length && <li className="muted">모두 제출했어요 🎉</li>}
        </ul>
      )}
    </section>
  );
}

// 프로필 진단표 모아보기 — 관리자만 전체를 본다. 참여자에게는 「공개」한 본인 것만 보인다.
// 참여자가 직접 다시 받은 횟수와 처음→지금 점수(100점 기준)
const selfN = (d) => (d?.history || []).filter((h) => h.by === 'self').length;
function trail(d) {
  const p = (x) => (x && !x.unreadable && x.max ? Math.round((x.total / x.max) * 100) : null);
  const a = p(d.first), b = p(d);
  return a != null && b != null ? ` · ${a}→${b}점` : '';
}

function DiagTab({ pw }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState('');
  const [show, setShow] = useState('all');
  const [sort, setSort] = useState('low');
  const [q, setQ] = useState('');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function load() {
    setErr('');
    try {
      const [a, d] = await Promise.all([api('/api/admin', { pw }), api('/api/diag', { pw })]);
      const byPhone = new Map((d.diags || []).map((x) => [x.phone, x]));
      setRows(a.people.filter((p) => !p.blocked && (p.survey || byPhone.has(p.phone))).map((p) => ({ ...p, survey: p.survey || {}, diag: byPhone.get(p.phone) || null })));
    } catch (e) { setErr(e.message); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function publish(phones, published) {
    if (!phones.length) return;
    if (phones.length > 1 && !confirm(`${phones.length}명의 진단표를 ${published ? '공개' : '비공개로'} 할까요?${published && notify ? '\n(알림을 켠 분께는 「진단표가 도착했어요」 알림이 가요)' : ''}`)) return;
    setBusy(true); setMsg('');
    try {
      const r = await api('/api/diag', { pw, publish: phones, published, notify });
      setMsg(`${r.changed}명 ${published ? '공개' : '비공개'} 완료${published && notify ? ` · 알림 ${r.sent}건 보냄` : ''}`);
      await load();
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  }

  if (err) return <section className="card"><p className="err">{err}</p><button className="btn ghost" onClick={load}>다시 불러오기</button></section>;
  if (!rows) return <section className="card"><p className="muted">불러오는 중…</p></section>;

  const withD = rows.filter((r) => r.diag);
  const scored = withD.filter((r) => r.diag.max > 0 && !r.diag.unreadable);
  const avg = scored.length ? Math.round(scored.reduce((t, r) => t + (r.diag.total / r.diag.max) * 100, 0) / scored.length) : 0;
  const pubN = withD.filter((r) => r.diag.published).length;
  // 우리 챌린지 분들이 가장 많이 놓친 항목(만점 대비 평균이 낮은 순)
  const agg = {};
  withD.forEach((r) => (r.diag.items || []).forEach((it) => {
    if (it.s == null) return;
    agg[it.k] = agg[it.k] || { s: 0, m: 0 }; agg[it.k].s += it.s; agg[it.k].m += it.m;
  }));
  const weak = Object.entries(agg).map(([k, v]) => [k, Math.round((v.s / v.m) * 100)]).sort((a, b) => a[1] - b[1]).slice(0, 3);

  const score = (r) => (r.diag ? (r.diag.max ? r.diag.total / r.diag.max : 0) : -1);
  const list = rows
    .filter((r) => show === 'all' || (show === 'none' ? !r.diag : show === 'pub' ? r.diag?.published : r.diag && !r.diag.published))
    .filter((r) => !q || r.name.includes(q) || (r.survey.instaId || '').includes(q))
    .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'high' ? score(b) - score(a) : score(a) - score(b)));
  const unpublished = list.filter((r) => r.diag && !r.diag.published).map((r) => r.phone);

  return (
    <section className="card">
      <div className="row between">
        <div>
          진단 <b className="pink">{withD.length}</b>명 · 평균 <b>{avg}</b>점(100점 기준) · 공개 <b>{pubN}</b>명
          <div className="muted small">참여자에게는 「공개」한 <b>본인 진단표만</b> 보여요. 다른 분 것은 절대 안 보여요.</div>
        </div>
        <button className="btn ghost" onClick={load}>🔄 새로고침</button>
      </div>
      {weak.length > 0 && (
        <div className="dga-stats">
          <b>많이 놓친 항목</b>
          {weak.map(([k, v], i) => <span key={k}>{i + 1}. {k} <small className="muted">평균 {v}%</small></span>)}
        </div>
      )}
      <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름이나 인스타 아이디로 찾기" />
      <div className="filter-row">
        {[['all', '전체'], ['unpub', '공개 전'], ['pub', '공개됨'], ['none', '진단 없음']].map(([k, t]) => <button key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{t}</button>)}
        <select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="low">점수 낮은 순</option><option value="high">점수 높은 순</option><option value="name">이름 순</option>
        </select>
      </div>
      <div className="row">
        <label className="small"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> 공개할 때 그분께 알림도 보내기</label>
        <button className="btn primary" disabled={busy || !unpublished.length} onClick={() => publish(unpublished, true)}>📢 아래 목록의 공개 전 {unpublished.length}명 모두 공개</button>
      </div>
      {msg && <p className="muted">{msg}</p>}

      {list.map((r) => {
        const d = r.diag;
        return (
          <div key={r.phone} className="dga-row">
            <div>{(d?.photo || r.survey.photo) ? <a href={d?.photo || r.survey.photo} target="_blank" rel="noreferrer"><img src={d?.photo || r.survey.photo} alt={`${r.name} 프로필 화면`} /></a> : <div className="sv-noshot">사진 없음</div>}</div>
            <div>
              <div className="dga-head">
                <b>{r.name}</b>
                {r.survey.instaId && <a className="small" href={r.survey.profileUrl || `https://www.instagram.com/${r.survey.instaId}/`} target="_blank" rel="noreferrer">@{r.survey.instaId}</a>}
                {d ? <span className="dga-score">{d.unreadable ? '사진 다시' : `${d.total}/${d.max}`}</span> : <span className="muted small">진단 없음{r.survey.photo ? '' : '(캡처 사진이 없어요)'}</span>}
                {d && <span className={'dga-pub ' + (d.published ? 'on' : '')}>{d.published ? '공개됨' : '공개 전'}</span>}
                {selfN(d) > 0 && <span className="dga-self">🔁 직접 {selfN(d)}번{trail(d)}</span>}
              </div>
              {d && <p className="small" style={{ margin: '6px 0' }}>{d.summary}</p>}
              {d && (
                <div className="row">
                  <button className="btn ghost" onClick={() => setOpen(open === r.phone ? '' : r.phone)}>{open === r.phone ? '접기' : '진단표 펼쳐 보기'}</button>
                  {d.published
                    ? <button className="link-btn" disabled={busy} onClick={() => publish([r.phone], false)}>비공개로 돌리기</button>
                    : <button className="btn primary" disabled={busy} onClick={() => publish([r.phone], true)}>이분께 공개</button>}
                </div>
              )}
            </div>
            {open === r.phone && d && <div className="dga-open"><DiagView d={d} /></div>}
          </div>
        );
      })}
      {!list.length && <p className="muted">해당하는 분이 없어요.</p>}
    </section>
  );
}

function PushTab({ pw }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [target, setTarget] = useState('all');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!body.trim()) { setMsg('❌ 알림 내용을 적어 주세요.'); return; }
    if (!confirm('지금 바로 알림을 보낼까요?')) return;
    setBusy(true);
    setMsg('');
    try {
      const j = await api('/api/notify', { pw, title, body, target });
      setMsg(`✅ 보냈어요. 대상 ${j.targets}명 중 알림을 켠 ${j.withPush}명에게 보냈고, ${j.people}명에게 도착 처리됐어요.`);
    } catch (e) {
      setMsg('❌ ' + e.message);
    }
    setBusy(false);
  }

  return (
    <section className="card editor">
      <h3>🔔 지금 바로 알림 보내기</h3>
      <p className="hint">자동 알림: 매일 <b>아침 9시 반</b>에 그날 일정·숙제, <b>저녁 8시</b>에 오늘 숙제를 아직 안 한 분께 알림이 가요(12/1~1/31). 따로 보낼 말이 있을 때만 여기서 보내세요.</p>
      <label>제목 <small>(비우면 챌린지 이름)</small><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예) 오늘 밤 9시 줌 강의!" /></label>
      <label>내용<textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="예) 링크는 앱에서 확인해 주세요." /></label>
      <div className="row">
        <label className="radio"><input type="radio" checked={target === 'all'} onChange={() => setTarget('all')} /> 전체</label>
        <label className="radio"><input type="radio" checked={target === 'notDoneToday'} onChange={() => setTarget('notDoneToday')} /> 오늘 숙제 안 한 분만</label>
      </div>
      {msg && <p className={msg.startsWith('❌') ? 'err' : 'okmsg'}>{msg}</p>}
      <button className="btn primary" disabled={busy} onClick={send}>{busy ? '보내는 중…' : '보내기'}</button>
    </section>
  );
}

function SettingsTab({ pw, schedule, setSchedule }) {
  const [title, setTitle] = useState(schedule.title);
  const [intro, setIntro] = useState(schedule.intro);
  const [installVideo, setInstallVideo] = useState(schedule.installVideo || '');
  const [msg, setMsg] = useState('');
  async function save() {
    try {
      setSchedule(await saveSchedule(pw, { ...schedule, title, intro, installVideo }));
      setMsg('✅ 저장했어요.');
    } catch (e) { setMsg('❌ ' + e.message); }
  }
  return (
    <section className="card editor">
      <h3>⚙️ 기본 설정</h3>
      <label>챌린지 이름<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>첫 화면 안내글<textarea rows={4} value={intro} onChange={(e) => setIntro(e.target.value)} /></label>
      <label>📲 설치 안내 영상 주소 <small>(선택: 직접 찍은 유튜브 영상이 있으면 넣어 주세요. 처음 들어올 때 뜨는 설치 안내 팝업 맨 위에 나와요. 비워 두면 그림 안내만 나와요)</small>
        <input value={installVideo} onChange={(e) => setInstallVideo(e.target.value)} placeholder="https://youtu.be/…" />
      </label>
      {installVideo && <VideoView v={{ url: installVideo }} />}
      {msg && <p className={msg.startsWith('❌') ? 'err' : 'okmsg'}>{msg}</p>}
      <button className="btn primary" onClick={save}>💾 저장</button>
    </section>
  );
}

function fmtTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const w = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
  return `${d.getMonth() + 1}/${d.getDate()}(${w}) ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function fmtPhone(d) {
  const s = String(d || '');
  if (s.length === 11) return `${s.slice(0, 3)}-${s.slice(3, 7)}-${s.slice(7)}`;
  if (s.length === 10) return `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6)}`;
  return s;
}
