'use client';
// 참여자 화면과 관리자 화면이 함께 쓰는 달력·영상 보기
import { useEffect, useState } from 'react';
import { MONTHS, ymd } from './lib/dates';
import { videoKind, inAppBrowser, openInExternalBrowser } from './lib/client';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

export function Calendar({ dayInfo, onPick, selected, today }) {
  return (
    <div className="cal-wrap">
      {MONTHS.map(({ y, m, label }) => {
        const first = new Date(y, m - 1, 1).getDay();
        const n = new Date(y, m, 0).getDate();
        const cells = [];
        for (let i = 0; i < first; i += 1) cells.push(null);
        for (let d = 1; d <= n; d += 1) cells.push(ymd(y, m, d));
        return (
          <div className="cal" key={label}>
            <div className="cal-title">{label}</div>
            <div className="cal-grid">
              {WEEK.map((w, i) => <div key={w} className={'cal-w' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '')}>{w}</div>)}
              {cells.map((date, i) => {
                if (!date) return <div key={'e' + i} />;
                const info = dayInfo(date) || {};
                const dow = (first + Number(date.slice(8)) - 1) % 7;
                return (
                  <button
                    type="button"
                    key={date}
                    className={['cal-d', info.cls || '', date === today ? 'today' : '', date === selected ? 'sel' : '', dow === 0 ? 'sun' : dow === 6 ? 'sat' : ''].join(' ')}
                    onClick={() => onPick(date)}
                  >
                    <span className="num">{Number(date.slice(8))}</span>
                    {info.mark && <span className="mark">{info.mark}</span>}
                    {info.label && <span className="lbl">{info.label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function VideoView({ v }) {
  const k = videoKind(v.url);
  return (
    <div className="video">
      {v.title && <div className="video-title">🎬 {v.title}</div>}
      {k.type === 'youtube' && (
        <div className="frame">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${k.id}?rel=0&playsinline=1`}
            title={v.title || '녹화본'}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
          />
        </div>
      )}
      {k.type === 'gdrive' && (
        <div className="frame">
          <iframe src={`https://drive.google.com/file/d/${k.id}/preview`} title={v.title || '녹화본'} allow="autoplay; fullscreen" allowFullScreen />
        </div>
      )}
      {k.type === 'file' && <video src={v.url} controls playsInline preload="metadata" />}
      {k.type === 'link' && (
        <a className="btn ghost" href={v.url} target="_blank" rel="noreferrer">▶ 영상 보러 가기</a>
      )}
    </div>
  );
}

// 줄바꿈을 살리고, 글 속 인터넷 주소는 눌러서 열 수 있게
export function RichText({ text }) {
  const parts = String(text || '').split(/(https?:\/\/[^\s]+)/g);
  return (
    <div className="rich">
      {parts.map((p, i) => (/^https?:\/\//.test(p)
        ? <a key={i} href={p} target="_blank" rel="noreferrer">{p}</a>
        : <span key={i}>{p}</span>))}
    </div>
  );
}

// 프로필 진단표 보기 (참여자는 본인 것만, 관리자는 한 명씩) — 같은 모양을 함께 쓴다
function CopyBtn({ text }) {
  const [ok, setOk] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); } catch (e) {
      const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } catch (er) { /* 무시 */ } t.remove();
    }
    setOk(true); setTimeout(() => setOk(false), 1500);
  }
  return <button type="button" className="dg-copy" onClick={copy}>{ok ? '✅ 복사됨' : '📋 복사'}</button>;
}

// 처음 → 지난번 → 이번 점수 비교(100점 기준으로 맞춰서)
function ScoreTrail({ d }) {
  if (d.unreadable) return null;
  const p = (x) => (x && !x.unreadable && x.max ? Math.round((x.total / x.max) * 100) : null);
  const now = p(d);
  const first = p(d.first);
  const prev = p(d.prev);
  if (now == null || (first == null && prev == null)) return null;
  const base = prev ?? first;
  const diff = now - base;
  return (
    <div className="dg-trail">
      <span className="muted small">100점 기준</span>
      {first != null && <span>처음 <b>{first}</b></span>}
      {prev != null && (first == null || d.prev.at !== d.first?.at) && <span>→ 지난번 <b>{prev}</b></span>}
      <span>→ 이번 <b className="pink">{now}</b></span>
      <span className={'dg-diff ' + (diff > 0 ? 'up' : diff < 0 ? 'down' : '')}>{diff > 0 ? `▲ ${diff}점 올랐어요!` : diff < 0 ? `▼ ${-diff}` : '그대로예요'}</span>
    </div>
  );
}

export function DiagView({ d }) {
  if (!d) return null;
  const pct = d.max ? Math.round((d.total / d.max) * 100) : 0;
  return (
    <div className="dg">
      <div className="dg-top">
        {d.unreadable ? (
          <div className="dg-score" style={{ '--p': 0 }}><b>📷</b><span>다시 보기</span></div>
        ) : (
          <div className="dg-score" style={{ '--p': pct }}>
            <b>{d.total}</b><span>/ {d.max}점</span>
          </div>
        )}
        <div>
          {d.type && <span className="dg-type">{d.type === '원' ? '어린이집 계정' : d.type === '개인' ? '원장·교사 개인 계정' : '계정'}</span>}
          <p className="dg-sum">{d.summary}</p>
          <p className="muted small">{d.unreadable ? '보내 주신 사진이 프로필 전체 화면이 아니어서 점수를 매기기 어려웠어요. 아래 방법으로 다시 캡처해 보세요.' : '캡처 사진 한 장으로 볼 수 있는 항목만 점수로 매겼어요. 처음엔 대부분 30~50점대예요.'}</p>
        </div>
      </div>

      <ScoreTrail d={d} />

      {(d.today || []).length > 0 && (
        <div className="dg-box today">
          <h4>✨ 오늘 바꾸면 좋은 것 3가지</h4>
          <ol>{d.today.map((t, i) => <li key={i}>{t}</li>)}</ol>
        </div>
      )}
      {(d.good || []).length > 0 && (
        <div className="dg-box good">
          <h4>👍 이미 잘하고 있는 점</h4>
          <ul>{d.good.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </div>
      )}

      <h4 className="dg-h">📊 항목별 점수</h4>
      <div className="dg-items">
        {(d.items || []).map((it, i) => (
          <div key={i} className="dg-item">
            <div className="dg-item-head">
              <b>{it.k}</b>
              <span className={it.s == null ? 'muted' : ''}>{it.s == null ? '확인 필요' : `${it.s} / ${it.m}`}</span>
            </div>
            {it.s != null && <div className="dg-bar"><i style={{ width: `${(it.s / it.m) * 100}%` }} /></div>}
            <p>{it.note}</p>
          </div>
        ))}
      </div>

      {(d.names || []).length > 0 && (
        <>
          <h4 className="dg-h">✏️ 이름 칸 예시 <small className="muted">프로필 → 프로필 편집 → 이름</small></h4>
          {d.names.map((t, i) => <div key={i} className="dg-ex"><span>{t}</span><CopyBtn text={t} /></div>)}
        </>
      )}
      {(d.bios || []).length > 0 && (
        <>
          <h4 className="dg-h">📝 소개글 예시 <small className="muted">프로필 → 프로필 편집 → 소개</small></h4>
          {d.bios.map((t, i) => <div key={i} className="dg-ex bio"><span>{t}</span><CopyBtn text={t} /></div>)}
          <p className="muted small">○○ 부분은 우리 원 내용으로 바꿔 쓰세요.</p>
        </>
      )}
      {d.memo && <p className="dg-memo">💬 {d.memo}</p>}
    </div>
  );
}

// 캡션처럼 길게 복사해야 하는 글: 단추 하나로 통째 복사
export function CopyBox({ text, title = '📋 복사해서 쓰는 캡션 글' }) {
  const [ok, setOk] = useState(false);
  async function copy(e) {
    e.stopPropagation();
    let done = false;
    try { await navigator.clipboard.writeText(text); done = true; } catch {}
    if (!done) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-1000px';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      try { done = document.execCommand('copy'); } catch {}
      document.body.removeChild(ta);
    }
    setOk(done ? 'ok' : 'fail');
    setTimeout(() => setOk(false), 4000);
  }
  return (
    <div className="sect copy-box" onClick={(e) => e.stopPropagation()}>
      <div className="sect-t">{title}</div>
      <button className="btn primary big copy-btn" onClick={copy}>
        {ok === 'ok' ? '✅ 복사됐어요! 인스타 캡션 칸에 붙여 넣으세요' : '📋 캡션 글 한 번에 복사하기'}
      </button>
      {ok === 'fail' && <p className="muted">복사가 안 되면 아래 글을 길게 눌러 「전체 선택 → 복사」 해 주세요.</p>}
      <div className="copy-text">{text}</div>
    </div>
  );
}


// 숙제 사진: 화면에 들어오면 미리 받아 두었다가, 단추를 누르면 곧바로 휴대폰 공유 창(「이미지 저장」)을 띄운다.
// (받는 데 시간이 걸린 뒤 공유를 열면 브라우저가 막기 때문에 미리 받아 둔다)
export function PhotoBox({ images }) {
  const key = images.map((i) => i.url).join('|');
  const [files, setFiles] = useState(null); // null=받는 중, false=실패, File[]
  const [urls, setUrls] = useState([]);
  const [state, setState] = useState('');
  useEffect(() => {
    let alive = true; let made = [];
    setFiles(null);
    Promise.all(images.map(async (im, i) => {
      const r = await fetch(im.url, { cache: 'force-cache' });
      if (!r.ok) throw new Error('fail');
      const b = await r.blob();
      return new File([b], im.name || `photo-${String(i + 1).padStart(2, '0')}.jpg`, { type: b.type || 'image/jpeg' });
    })).then((fs) => {
      if (!alive) return;
      made = fs.map((f) => URL.createObjectURL(f));
      setFiles(fs); setUrls(made);
    }).catch(() => alive && setFiles(false));
    return () => { alive = false; made.forEach((u) => URL.revokeObjectURL(u)); };
  }, [key]);

  const [kakao, setKakao] = useState(false);
  useEffect(() => { setKakao(inAppBrowser() === 'kakao'); }, []);
  const canShare = !!(files && typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files }));
  async function saveAll(e) {
    e.stopPropagation();
    if (!files) return;
    // 카카오톡 안 브라우저는 사진을 내려받지 못한다(「지원하지 않는 파일 형식」) → 크롬·사파리로 열기
    if (inAppBrowser() === 'kakao') { setState('kakao'); openInExternalBrowser(); return; }
    if (canShare) {
      try { await navigator.share({ files }); setState('ok'); }
      catch (err) { if (err?.name !== 'AbortError') setState('fail'); }
      return;
    }
    // 컴퓨터 등 공유 창이 없는 곳: 한 장씩 내려받기
    urls.forEach((u, i) => setTimeout(() => {
      const a = document.createElement('a'); a.href = u; a.download = files[i].name;
      document.body.appendChild(a); a.click(); a.remove();
    }, i * 400));
    setState('pc');
  }
  return (
    <div className="sect photo-box" onClick={(e) => e.stopPropagation()}>
      <div className="sect-t">🖼 숙제 사진 {images.length}장</div>
      <button className="btn primary big" onClick={saveAll} disabled={!files}>
        {files === null ? '사진 준비하는 중…' : files === false ? '사진을 못 불러왔어요 (아래에서 한 장씩)' : `📥 사진 ${images.length}장 모두 저장하기`}
      </button>
      {state === 'ok' && <p className="okmsg">✅ 공유 창에서 「이미지 저장」(갤럭시는 「사진에 저장」 또는 「갤러리」)을 고르셨다면 사진첩에 들어갔어요.</p>}
      {state === 'pc' && <p className="muted">컴퓨터에서는 사진이 한 장씩 내려받아져요. 「여러 파일 다운로드 허용」이 뜨면 허용을 눌러 주세요.</p>}
      {state === 'kakao' && <p className="err">카카오톡 안에서는 사진이 저장되지 않아요. 방금 열린 크롬(아이폰은 사파리)에서 이 단추를 다시 눌러 주세요. 안 열렸다면 오른쪽 아래 ⋮ → 「다른 브라우저로 열기」를 눌러 주세요.</p>}
      {state === 'fail' && <p className="err">한 번에 저장이 안 되는 휴대폰이에요. 아래 사진을 하나씩 길게 눌러 「이미지 저장」 해 주세요.</p>}
      <div className="photo-grid">
        {images.map((im, i) => (
          <div key={im.url} className="photo-item">
            <img src={kakao ? im.url : (urls[i] || im.url)} alt={`숙제 사진 ${i + 1}`} loading="lazy" />
            <span className="photo-no">{i + 1}</span>
            {urls[i] && !kakao && <a className="photo-dl" href={urls[i]} download={files[i].name} onClick={(e) => e.stopPropagation()}>저장</a>}
          </div>
        ))}
      </div>
      <p className="muted small">한 번에 저장이 안 되면 사진을 길게 눌러 「이미지 저장」 · 카카오톡 안에서 열었다면 「다른 브라우저로 열기」 후 다시 눌러 주세요. 인스타에는 1번부터 순서대로 고르세요.</p>
    </div>
  );
}
