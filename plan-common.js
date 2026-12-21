// 청장년부 연간 계획 - 조회(plan.html)와 관리자(plan-admin.html)가 함께 쓰는 코드

// '청장년부 연간계획' 스프레드시트의 Apps Script 웹앱 주소 (https://script.google.com/macros/s/.../exec)
window.PLAN_API = 'https://script.google.com/macros/s/AKfycby4PasIIkDS1G-if-OqVV71UE8tMnsPzHKdAfVJAjYWvRqgn57JOPrpPMZ4tf7UuRJXdA/exec';

// 시트에 연결되기 전이나 연결이 안 될 때 보여 줄 기본 내용 (시트와 같은 형식: 한 칸에 여러 줄)
window.PLAN_BASE = {
  year: 2027,
  title: '2027 청장년부 연간 계획',
  sub: '교회 주제와 함께 보는 우리의 한 해',
  months: [
    { theme: '새 힘을 얻어 날아오르라', church: '1/3 신년감사주일\n1/17 제자훈련 개강', youth: '청장년부 모임\n★헌신예배 (31)', owner: '' },
    { theme: '말씀에 뿌리를 내리라', church: '2/6~9 설 연휴', youth: '청장년부 모임\n★동계수련회 (12, 13)\n- 태안 소재 교회 섬김', owner: '' },
    { theme: '십자가의 은혜로 날개를 펴라', church: '3/22~27 고난주간 특새\n3/28 부활주일', youth: '청장년부 모임\n★부활주일 특송', owner: '' },
    { theme: '부활 생명, 더 풍성하게', church: '4/25 6월 전도주일 예고', youth: '청장년부 모임\n★금요찬양집회 (23)\n★전도 버스킹 (24)', owner: '' },
    { theme: '은혜로 세워지는 가정', church: '5/2 어린이주일\n5/9 어버이주일\n5/4~6/12 작정기도', youth: '청장년부 모임\n★전도 버스킹 (15)', owner: '' },
    { theme: '성령의 능력으로 증인이 되라', church: '6/13 새생명 초청전도주일', youth: '청장년부 모임\n★전도프로그램 (12)\n- ‘이음 그리고 세움’', owner: '' },
    { theme: '넘치는 은혜, 넘치는 감사', church: '7/4 맥추감사\n7/11 제자훈련 수료\n7/25~ 훈련 방학', youth: '청장년부 모임\n★선교 (마지막 주)', owner: '' },
    { theme: '주 안에서 쉼과 회복', church: '8/29 전교인 야유회', youth: '청장년부 모임\n★하계수련회 (14~16)\n- 신앙성장 (하나님 나라 확장)\n특송 (22)', owner: '' },
    { theme: '말씀의 빛을 따라 더 높이', church: '9/5 성경관통 개강\n9/14~16 추석', youth: '청장년부 모임\n★전도 버스킹 (25)', owner: '' },
    { theme: '함께 믿음의 경주를 하라', church: '10/16(토) 이웃과 함께 하는 소운동회', youth: '청장년부 모임\n★금요찬양집회 (1)\n★전도 버스킹 (23)\n소운동회 참여', owner: '' },
    { theme: '너와 네 집이 구원을 받으리라', church: '11/21 추수감사·한가족전도주일', youth: '청장년부 모임\n추수감사절 특송\n★전도프로그램 (20)\n- ‘이음 그리고 세움’ 2', owner: '' },
    { theme: '지극히 높은 곳에 영광을', church: '12/25 성탄절\n12/31 송구영신', youth: '청장년부 모임', owner: '' },
  ],
};

window.Plan = (() => {
  const CACHE_KEY = 'seum-plan-cache-v1';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);

  // "1/3 신년감사주일" -> { d: '1/3', t: '신년감사주일' }
  const parseChurch = s => lines(s).map(x => {
    const k = x.match(/^(\d\S*)\s+(.+)$/);
    return k ? { d: k[1], t: k[2] } : { d: '', t: x };
  });

  // "★동계수련회 (12, 13)" + "- 설명" -> { t, d, hl, note }
  const parseYouth = s => {
    const out = [];
    for (const x of lines(s)) {
      if (/^-/.test(x)) {
        const p = out[out.length - 1], n = x.replace(/^-\s*/, '');
        if (p) p.note = p.note ? p.note + ' · ' + n : n;
        continue;
      }
      const hl = /^[★*]/.test(x), r = x.replace(/^[★*]\s*/, '');
      const k = r.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
      const it = { t: k ? k[1] : r };
      if (k) it.d = k[2];
      if (hl) it.hl = true;
      out.push(it);
    }
    return out;
  };

  const valid = d => d && Array.isArray(d.months) && d.months.length === 12;

  function cached() {
    try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); return valid(c) ? c : null; } catch { return null; }
  }

  async function load() {
    if (!window.PLAN_API) throw new Error('no-api');
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 12000);
    try {
      const res = await fetch(window.PLAN_API, { signal: ctl.signal });
      const d = await res.json();
      if (!d.ok) throw new Error(d.error || 'load-failed');
      if (d.empty) return null;
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(d)); } catch {}
      return d;
    } finally { clearTimeout(timer); }
  }

  async function post(body) {
    if (!window.PLAN_API) throw new Error('저장소 주소(PLAN_API)가 아직 설정되지 않았습니다.');
    const res = await fetch(window.PLAN_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    const d = await res.json();
    if (!d.ok) throw new Error(d.error || '요청이 실패했습니다.');
    try { if (body.admin === 'save') localStorage.removeItem(CACHE_KEY); } catch {}
    return d;
  }

  return { esc, parseChurch, parseYouth, cached, load, post, valid };
})();
