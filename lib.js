export const DEFAULTS = {
  sites: [
    { id: 's1', name: 'OhSorry', url: 'https://iidx.in/' },
    { id: 's2', name: 'scoredp', url: 'https://scoredp.vercel.app/' },
    { id: 's3', name: 'DPOPz', url: 'https://dpopz.vercel.app/' },
    { id: 's4', name: 'eagate', url: 'https://p.eagate.573.jp/' },
  ],
  scripts: [
    { id: 'c1', name: 'OhSorry', code: "fetch('https://gist.githubusercontent.com/OhSorry-DP/c3da608194c44f431abd2f1a7a4a9f5e/raw/ohsorry.js?t='+Date.now()).then(r=>r.text()).then(eval)" },
    { id: 'c2', name: 'scoredp', code: '$.getScript("https://scoredp.duckdns.org/c");' },
  ],
};

export const EA_HOST = 'p.eagate.573.jp';
export const EA_URL = `https://${EA_HOST}/`; // 스크립트 대상 주소의 기본값
// 사이트별 특성은 호스트로 구별
const HOSTS = {
  'iidx.in': { bg: '#1a1a1a', selfInset: true },
  'scoredp.vercel.app': { bg: '#0b0b13' },
  'dpopz.vercel.app': { bg: '#333333', noOpen: true},
  [EA_HOST]: { bg: '#111' },
};
export const hostOf = (u) => (/^https?:\/\//i.test(u) ? u.split(/[/?#]/)[2].toLowerCase().replace(/^www\./, '') : undefined);
export const metaOf = (u) => HOSTS[hostOf(u)] || {};

// 스크립트를 실행할 탭. 보고 있는 페이지가 대상이면 해당 탭, 아니면 대상 사이트로 등록된 탭
export const tabFor = (host, sites, cur, curUrl) => (hostOf(curUrl) === host ? cur : sites.find((s) => hostOf(s.url) === host)?.id);

// 입력한 주소를 정리. Android 는 http 접속을 막기에 https 주소가 아니면 null로 처리
export const cleanUrl = (s) => {
  const t = s.trim();
  const u = /^[a-z][a-z\d+.-]*:\/\//i.test(t) ? t : `https://${t}`;
  return /^https:\/\/[^\s/?#]+\.[^\s/?#]+\S*$/i.test(u) ? u : null;
};

// 북마클릿은 javascript: 를 떼고, 브라우저처럼 %20 등을 풀어줌
export const cleanCode = (s) => {
  const t = s.trim();
  if (!/^javascript:/i.test(t)) return t;
  const c = t.slice(11);
  try { return decodeURIComponent(c).trim(); } catch { return c.trim(); }
};

// 예전 버전의 기본 주소, 고치지 않고 그대로 저장돼 있으면 새 기본 주소로 바꿈
const OLD_EA_URL = 'https://p.eagate.573.jp/game/2dx/34/index.html';

// 저장된 설정값. 깨졌거나 없으면 기본값으로 처리
export const parseConfig = (raw) => {
  try {
    const c = JSON.parse(raw);
    const ok = (a, k) => Array.isArray(a) && a.every((x) => x && [x.id, x.name, x[k]].every((v) => typeof v === 'string' && v));
    if (ok(c.sites, 'url') && c.sites.length && ok(c.scripts, 'code')) return { ...c, sites: c.sites.map((s) => (s.url === OLD_EA_URL ? { ...s, url: EA_URL } : s)) };
  } catch {}
  return DEFAULTS;
};

export const move = (list, from, to) => {
  const a = [...list];
  a.splice(to, 0, ...a.splice(from, 1));
  return a;
};
export const dropIndex = (from, dy, rowH, count) => Math.min(Math.max(from + Math.round(dy / rowH), 0), count - 1);

// 상위 버전 체크 (숫자 부분 비교)
export const newer = (a, b) => {
  const n = (v) => v.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const [x, y] = [n(a), n(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

// 페이지 내 찾기. CSS Highlight 로 칠한 뒤 {find:[현재, 전체]}를 반환. q가 ''면 지움
export const findJs = (q, step) => `(function(q,src,step){
var S=window.__badgerFind||(window.__badgerFind={q:'',i:0}),H=window.CSS&&CSS.highlights,R=[],n,m;
if(q&&document.body){var re=new RegExp(src,'gi'),w=document.createTreeWalker(document.body,4);
while(n=w.nextNode()){var p=n.parentElement;if(!p||/^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(p.tagName))continue;
re.lastIndex=0;while(m=re.exec(n.data)){var r=document.createRange();r.setStart(n,m.index);r.setEnd(n,m.index+m[0].length);if(r.getClientRects().length)R.push(r);}}}
var N=R.length;S.i=N&&q===S.q?((S.i+step)%N+N)%N:0;S.q=q;var c=R[S.i];
if(H){H.delete('badger');H.delete('badger-cur');
if(c){if(!S.css){S.css=new CSSStyleSheet();S.css.replaceSync('::highlight(badger){background-color:#ffe066;color:#000}::highlight(badger-cur){background-color:#ff7a00;color:#000}');document.adoptedStyleSheets=[].concat(Array.from(document.adoptedStyleSheets),S.css);}
var a=new Highlight(),b=new Highlight(c);R.forEach(function(r){a.add(r)});b.priority=1;H.set('badger',a);H.set('badger-cur',b);}}
else{var s=getSelection();s.removeAllRanges();if(c)s.addRange(c);}
if(c)c.startContainer.parentElement.scrollIntoView({block:'center',inline:'nearest'});
window.ReactNativeWebView.postMessage(JSON.stringify({find:[N?S.i+1:0,N]}));
})(${JSON.stringify(q)},${JSON.stringify(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))},${step});true;`;
