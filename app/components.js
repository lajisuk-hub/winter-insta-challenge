'use client';
// 참여자 화면과 관리자 화면이 함께 쓰는 달력·영상 보기
import { useState } from 'react';
import { MONTHS, ymd } from './lib/dates';
import { videoKind } from './lib/client';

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

