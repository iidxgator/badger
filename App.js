import { useRef, useState, useEffect } from 'react';
import { Alert, Animated, BackHandler, Easing, Linking, PanResponder, Pressable, StyleSheet, Text, ToastAndroid, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { WebView } from 'react-native-webview';
import appJson from './app.json';

// 각 사이트의 배경색과 맞춘 배경색
const SITES = [
  { name: 'OhSorry', url: 'https://iidx.in/', bg: '#1a1a1a', selfInset: true },
  { name: 'scoredp', url: 'https://scoredp.vercel.app/', bg: '#0b0b13' },
  { name: 'DPOPz', url: 'https://dpopz.vercel.app/', bg: '#333333', noOpen: true /* 다른 사이트의 새 창 요청을 이 탭으로 보내지 않음 */ },
  { name: 'eagate', url: 'https://p.eagate.573.jp/game/2dx/34/index.html' },
];
const EA = SITES.findIndex((s) => s.name === 'eagate');

// eagate 페이지에서 실행할 스크립트
const SCRIPTS = [
  { name: 'OhSorry', code: "fetch('https://gist.githubusercontent.com/OhSorry-DP/c3da608194c44f431abd2f1a7a4a9f5e/raw/ohsorry.js?t='+Date.now()).then(r=>r.text()).then(eval)" },
  { name: 'scoredp', code: '$.getScript("https://scoredp.duckdns.org/c");' },
];

// 로그인 링크가 있고 DJ NAME 이 비어있으면('---') 로그인x
const CHECK = `(function(){var s='ok',L=document.querySelector('a[href^="/gate/p/login.html"]'),
D=document.querySelector('a[href*="djdata/status.html"] li:last-child'),dj=D?D.textContent.trim():null;
if(location.hostname!=='p.eagate.573.jp')s='host';
else if(location.pathname.indexOf('/gate/p/login')===0||(L&&(dj===null||dj===''||dj==='---')))s='login';
window.ReactNativeWebView.postMessage(s);})();true;`;

// 플로팅 버튼 크기, 가장자리 간격
const FAB = 48, EDGE = 16; 

// 사이트가 여백을 넣는 경우 그만큼 빼서 이중 여백 방지
const ENV_JS = `(function(){var p=document.createElement('div');
p.style.cssText='position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom) 0';
document.body.appendChild(p);var c=getComputedStyle(p);
window.ReactNativeWebView.postMessage(JSON.stringify({env:[parseFloat(c.paddingTop)||0,parseFloat(c.paddingBottom)||0]}));
p.remove();})();true;`;

// 페이지가 로드되기 전 흰 배경이 보이지 않게, 문서 시작 시점 사이트 배경색으로 미리 배경 칠함
const bgJs = (c) => `(function(){function f(){var d=document.documentElement;if(d)d.style.backgroundColor='${c}';return !!d}
if(!f())new MutationObserver(function(_,o){if(f())o.disconnect()}).observe(document,{childList:true});})();true;`;

// 새 버전 안내: GitHub 최신 Release 의 태그(v1.2.3)가 앱 버전보다 높으면 Release 페이지를 열도록 안내한다.
// 새 버전을 낼 때는 app.json 의 version 을 올리고, 같은 번호의 태그(vX.Y.Z)로 Release 를 만든다.
const REPO = 'iidxgator/badger';
const newer = (a, b) => { // a 가 b 보다 높은 버전인가 ("v1.2.3" 형식, 숫자 부분만 비교)
  const n = (v) => v.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const [x, y] = [n(a), n(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

const toast = (m) => ToastAndroid.show(m, ToastAndroid.SHORT);

function Main() {
  const insets = useSafeAreaInsets();
  const [cur, setCur] = useState(0);
  const [open, setOpen] = useState(false);
  // 새로고침 중 흰 화면이 비치지 않게 사이트 배경색으로 덮음
  const cov = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const reloading = useRef(false);
  const covTimer = useRef(null);
  const endReload = () => {
    clearTimeout(covTimer.current);
    if (!reloading.current) return;
    reloading.current = false;
    Animated.timing(cov, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => { spin.stopAnimation(); spin.setValue(0); });
  };
  const startReload = () => {
    setOpen(false);
    reloading.current = true;
    cov.setValue(1);
    spin.stopAnimation(); spin.setValue(0);
    Animated.loop(Animated.timing(spin, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true })).start();
    refs.current[cur]?.reload();
    covTimer.current = setTimeout(endReload, 15000);
  };
  const [nav, setNav] = useState({}); // 새 창 요청으로 열 시작 주소 (탭별)
  const [env, setEnv] = useState({}); // 사이트가 사용하는 안전영역 {t,b}
  const [mounted, setMounted] = useState({ 0: true });
  const refs = useRef([]);
  const canBack = useRef({});
  const pending = useRef(null);

  // (target=_blank, window.open)을 각 사이트의 탭으로 열고, 아니면 현재 탭에서
  const hostOf = (u) => (/^https?:/i.test(u) ? u.split('/')[2] : undefined);
  const openUrl = (u, from) => {
    const h = hostOf(u); if (!h) return;
    const k = SITES.findIndex((x) => !x.noOpen && hostOf(x.url) === h);
    const to = k >= 0 ? k : from;
    if (mounted[to]) refs.current[to]?.injectJavaScript(`location.href=${JSON.stringify(u)};true;`);
    else setNav((n) => ({ ...n, [to]: u })); // 아직 안 띄운 탭은 처음부터 그 주소로 시작
    setMounted((m) => ({ ...m, [to]: true })); setCur(to); setOpen(false);
  };
  const goHome = () => {
    refs.current[cur]?.injectJavaScript(`location.href=${JSON.stringify(SITES[cur].url)};true;`);
    setOpen(false);
  };

  const go = (i) => { setMounted((m) => ({ ...m, [i]: true })); setCur(i); setOpen(false); };

  const runScript = (s) => {
    pending.current = s;
    setMounted((m) => ({ ...m, [EA]: true }));
    setCur(EA); setOpen(false);
    // 방금 마운트된 경우를 위해 다음 틱에 실행
    setTimeout(() => refs.current[EA]?.injectJavaScript(CHECK), 100);
  };

  const onMessage = (e) => {
    const s = pending.current; if (!s) return;
    pending.current = null;
    const r = e.nativeEvent.data;
    if (r === 'ok') { refs.current[EA].injectJavaScript(s.code + ';true;'); toast(s.name); }
    else if (r === 'login') toast('로그인 후 다시 시도해주세요.');
    else toast('eagate 페이지에서 실행해주세요.');
  };

  useEffect(() => { // 실패하면 조용히 넘어간다 (오프라인 등)
    fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
      .then((res) => (res.ok ? res.json() : null))
      .then((rel) => {
        if (rel?.tag_name && rel.html_url?.startsWith('https://github.com/') && newer(rel.tag_name, appJson.expo.version)) {
          Alert.alert('업데이트', `새 버전(${rel.tag_name})이 발견되었어요. 다운로드 페이지를 열까요?`, [
            { text: '열기', onPress: () => Linking.openURL(rel.html_url) },
            { text: '나중에', style: 'cancel' },
          ]);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      if (open) { setOpen(false); return true; }
      if (canBack.current[cur]) { refs.current[cur]?.goBack(); return true; }
      return false;
    });
    return () => h.remove();
  }, [cur, open]);

  // 드래그 후 놓으면 좌우 가장자리로 붙는 플로팅 버튼
  const { width: W, height: H } = useWindowDimensions();
  const dim = useRef({}); dim.current = { W, H, top: insets.top, bottom: insets.bottom };
  const fab = useRef(new Animated.ValueXY({ x: W - FAB - EDGE, y: H * 0.6 })).current;
  const from = useRef({ x: 0, y: 0 });
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
    onPanResponderGrant: () => { fab.stopAnimation((v) => { from.current = v; }); },
    onPanResponderMove: (_, g) => {
      const d = dim.current;
      fab.setValue({ x: from.current.x + g.dx, y: Math.min(Math.max(from.current.y + g.dy, d.top + EDGE), d.H - d.bottom - FAB - EDGE) });
    },
    onPanResponderRelease: (_, g) => {
      const d = dim.current;
      const center = from.current.x + g.dx + FAB / 2 + g.vx * 80; // 던지는 방향 반영
      Animated.spring(fab.x, { toValue: center < d.W / 2 ? EDGE : d.W - FAB - EDGE, bounciness: 12, useNativeDriver: false }).start();
    },
  })).current;

  return (
    <View style={[styles.root, { backgroundColor: SITES[cur].bg || '#111' }]}>
      <StatusBar style="light" />
      <View style={styles.flex}>
        {SITES.map((s, i) => mounted[i] && (
          <View
            key={s.name}
            pointerEvents={i === cur ? 'auto' : 'none'}
            style={[StyleSheet.absoluteFill, { top: insets.top - (s.selfInset ? env[i]?.t || 0 : 0), bottom: insets.bottom - (s.selfInset ? env[i]?.b || 0 : 0), opacity: i === cur ? 1 : 0, zIndex: i === cur ? 1 : 0 }]}
          >
            <WebView
              ref={(r) => (refs.current[i] = r)}
              source={{ uri: nav[i] || s.url }}
              onOpenWindow={(e) => openUrl(e.nativeEvent.targetUrl, i)}
              style={styles.web}
              sharedCookiesEnabled
              thirdPartyCookiesEnabled
              domStorageEnabled
              onLoadEnd={() => { if (i === cur) endReload(); }}
              onNavigationStateChange={(n) => { canBack.current[i] = n.canGoBack; }}
              injectedJavaScriptBeforeContentLoaded={bgJs(s.bg || '#111')}
              injectedJavaScript={ENV_JS}
              onMessage={(e) => {
                const d = e.nativeEvent.data;
                if (d[0] === '{') { const [t, b] = JSON.parse(d).env; setEnv((v) => (v[i]?.t === t && v[i]?.b === b ? v : { ...v, [i]: { t, b } })); }
                else if (i === EA) onMessage(e);
              }}
            />
          </View>
        ))}
      </View>

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor: SITES[cur].bg || '#111', opacity: cov }]}>
        <Animated.Text style={[styles.coverIcon, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>↻</Animated.Text>
        <Text style={styles.coverT}>새로고침 중…</Text>
      </Animated.View>

      {open && (
        <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={() => setOpen(false)}>
          <Pressable style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.row2}>
              <Pressable style={[styles.reload, styles.flex]} onPress={goHome}>
                <Text style={styles.t}>⌂  홈</Text>
              </Pressable>
              <Pressable style={[styles.reload, styles.flex]} onPress={startReload}>
                <Text style={styles.t}>↻  새로고침</Text>
              </Pressable>
            </View>
            <Text style={styles.h}>사이트</Text>
            <View style={styles.row}>
              {SITES.map((s, i) => (
                <Pressable key={s.name} style={[styles.chip, i === cur && styles.chipOn]} onPress={() => go(i)}>
                  <Text style={styles.t}>{s.name}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.h}>스크립트</Text>
            {SCRIPTS.map((s) => (
              <Pressable key={s.name} style={styles.btn} onPress={() => runScript(s)}>
                <Text style={styles.t}>▶ {s.name}</Text>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      )}

      {!open && (
        <Animated.View {...pan.panHandlers} style={[styles.fab, { transform: fab.getTranslateTransform() }]}>
          <Pressable style={styles.fabIn} onPress={() => setOpen(true)}>
            <Text style={styles.fabT}>☰</Text>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

export default function App() {
  return <SafeAreaProvider><Main /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#111', overflow: 'hidden' },
  flex: { flex: 1 },
  web: { flex: 1, backgroundColor: '#111' },
  backdrop: { backgroundColor: '#0008', justifyContent: 'flex-end', zIndex: 10 },
  sheet: { backgroundColor: '#1e1e24', padding: 16, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  h: { color: '#999', fontSize: 12, marginTop: 8, marginBottom: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#333' },
  chipOn: { backgroundColor: '#c2185b' },
  cover: { zIndex: 5, alignItems: 'center', justifyContent: 'center' },
  coverIcon: { color: '#fff', fontSize: 34 },
  coverT: { color: '#aaa', fontSize: 12, marginTop: 6 },
  row2: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  reload: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#2f2f38', marginBottom: 4 },
  btn: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#333', marginBottom: 8 },
  t: { color: '#fff', fontSize: 15 },
  fab: { position: 'absolute', left: 0, top: 0, opacity: 0.85, zIndex: 10 },
  fabIn: { width: FAB, height: FAB, borderRadius: FAB / 2, backgroundColor: '#c2185b', borderWidth: 2, borderColor: '#fff', elevation: 6, alignItems: 'center', justifyContent: 'center' },
  fabT: { color: '#fff', fontSize: 20 },
});
