import { useRef, useState, useEffect } from 'react';
import { Alert, Animated, BackHandler, Easing, Linking, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, ToastAndroid, useWindowDimensions, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { WebView } from 'react-native-webview';
import appJson from './app.json';
import { EA_HOST, EA_URL, findJs, hostOf, metaOf, newer, parseConfig, tabFor } from './lib';
import Settings from './Settings';

const STORE = 'config'; // 사이트, 스크립트 목록 저장 키

// 대상 사이트가 맞는지 확인, eagate는 각 게임 헤더의 로그인 칸에 글자가 있으면 로그인x
const checkJs = (host) => `(function(){var s='ok',L=document.querySelector('[data-id="eavd_side_login"]');
if(location.host.replace(/^www\\./,'')!==${JSON.stringify(host)})s='host';
else if(location.host==='${EA_HOST}'&&(location.pathname.indexOf('/gate/p/login')===0||(L&&L.textContent.trim())))s='login';
window.ReactNativeWebView.postMessage(s);})();true;`;

// 플로팅 버튼 크기, 가장자리 간격
const FAB = 48, EDGE = 16;
// 메뉴 여백, 버튼 간격. 한 줄에 버튼 4개가 보이도록 폭 계산
const PAD = 16, GAP = 8;

// 사이트가 여백을 넣는 경우 그만큼 빼서 이중 여백 방지
const ENV_JS = `(function(){var p=document.createElement('div');
p.style.cssText='position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom) 0';
document.body.appendChild(p);var c=getComputedStyle(p);
window.ReactNativeWebView.postMessage(JSON.stringify({env:[parseFloat(c.paddingTop)||0,parseFloat(c.paddingBottom)||0]}));
p.remove();})();true;`;

// 메뉴 배경색. 로딩 중 화면에 사용
const BG = '#1e1e24';
// 페이지가 로드되기 전 흰 배경이 보이지 않게 메뉴 배경색으로 칠하고, 문서를 읽은 뒤 원래 배경으로 되돌림
const BG_JS = `(function(){function f(){var d=document.documentElement;if(d)d.style.backgroundColor='${BG}';return !!d}
if(!f())new MutationObserver(function(_,o){if(f())o.disconnect()}).observe(document,{childList:true});
document.addEventListener('DOMContentLoaded',function(){var d=document.documentElement,t='rgba(0, 0, 0, 0)';d.style.backgroundColor='';
if(getComputedStyle(d).backgroundColor===t&&(!document.body||getComputedStyle(document.body).backgroundColor===t))d.style.backgroundColor='Canvas';
window.ReactNativeWebView.postMessage('{"ready":1}');});})();true;`;

// 새 버전 안내: GitHub 최신 Release의 태그가 앱 버전보다 높으면 Release 페이지를 열도록 안내
// 새 버전을 낼 때는 app.json의 version을 올리고, 같은 번호의 태그로 Release 생성
const REPO = 'iidxgator/badger';

const toast = (m) => ToastAndroid.show(m, ToastAndroid.SHORT);

const FindIcon = () => <View style={styles.lens}><View style={styles.lensBar} /></View>;

function Main({ initial }) {
  const insets = useSafeAreaInsets();
  const [config, setConfig] = useState(initial);
  const { scripts } = config;
  const [temp, setTemp] = useState(null); // 목록에 없는 사이트의 스크립트를 실행할 임시 탭, 하나만 두고 저장하지 않음
  const sites = temp ? [...config.sites, temp] : config.sites;
  const siteScroll = useRef(null);
  const [curId, setCur] = useState(sites[0].id);
  const site = sites.find((s) => s.id === curId) || sites[0]; // 보던 사이트가 삭제되면 첫 사이트로
  const cur = site.id;
  const meta = metaOf(site.url);
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const settingsBack = useRef(null);
  const [find, setFind] = useState(null); // 페이지 내 찾기 { q, i, n }
  const cov = useRef(new Animated.Value(0)).current; // 새로고침 중 흰 화면이 비치지 않게 메뉴 배경색으로 덮음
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
  // 아래 탭별 상태는 순서가 바뀌어도 섞이지 않게 사이트 ID로 구분
  const [nav, setNav] = useState({}); // 시작 주소
  const [urls, setUrls] = useState({}); // 지금 열린 주소
  const [env, setEnv] = useState({}); // 사이트가 사용하는 안전영역 {t,b}
  const [mounted, setMounted] = useState({});
  const refs = useRef({});
  const canBack = useRef({});
  const pending = useRef(null); // 실행 대기 중인 스크립트 { s, id, host, wait, moved }
  const curUrl = urls[cur] || nav[cur] || site.url;

  const changeConfig = (c) => {
    // 주소가 바뀐 탭은 새 주소로 다시 시작
    const moved = c.sites.filter((s) => sites.some((o) => o.id === s.id && o.url !== s.url));
    if (moved.length) setNav((n) => { const m = { ...n }; moved.forEach((s) => delete m[s.id]); return m; });
    // 임시 탭의 사이트가 목록에 추가되면 임시 탭은 닫음
    const added = temp && c.sites.find((s) => hostOf(s.url) === hostOf(temp.url));
    if (added) { setTemp(null); if (cur === temp.id) setCur(added.id); }
    setConfig(c);
    AsyncStorage.setItem(STORE, JSON.stringify(c)).catch(() => toast('설정을 저장하지 못했어요.'));
  };

  const load = (id, u) => refs.current[id]?.injectJavaScript(`location.href=${JSON.stringify(u)};true;`);
  // (target=_blank, window.open)을 각 사이트의 탭으로 열고, 아니면 현재 탭에서
  const openUrl = (u, from) => {
    const h = hostOf(u); if (!h) return;
    const to = sites.find((x) => !metaOf(x.url).noOpen && hostOf(x.url) === h)?.id || from;
    if (refs.current[to]) load(to, u);
    else setNav((n) => ({ ...n, [to]: u })); // 아직 안 띄운 탭은 처음부터 그 주소로 시작
    setCur(to); setOpen(false);
  };
  const goHome = () => { load(cur, site.url); setOpen(false); };
  const go = (id) => { setCur(id); setOpen(false); };

  const runScript = (s) => {
    setOpen(false);
    const host = hostOf(s.url || EA_URL);
    let id = tabFor(host, sites, cur, curUrl);
    if (!id) { id = `temp${Date.now()}`; setTemp({ id, name: host, url: s.url || EA_URL }); }
    const wait = !refs.current[id]; // 아직 안 띄운 탭은 페이지를 다 읽은 뒤 실행
    pending.current = { s, id, host, wait };
    setCur(id);
    if (!wait) refs.current[id].injectJavaScript(checkJs(host));
  };

  const onCheck = (r) => {
    const p = pending.current, { s, id, host } = p;
    if (r === 'host' && !p.moved) { // 탭이 다른 사이트로 나가 있으면 대상 주소로 이동한 뒤 한 번 더 확인
      p.moved = p.wait = true;
      return load(id, s.url || EA_URL);
    }
    pending.current = null;
    if (r === 'ok') { refs.current[id]?.injectJavaScript(s.code + '\n;true;'); toast(s.name); }
    else if (r === 'login') toast('로그인 후 다시 시도해주세요.');
    else toast(`${host} 페이지에서 실행해주세요.`);
  };

  const onMessage = (id, d, url) => {
    if (d[0] !== '{') { if (id === pending.current?.id) onCheck(d); return; }
    let m; try { m = JSON.parse(d); } catch { return; }
    if (m.ready) { if (id === cur) endReload(); } // 영상, 광고까지 기다리지 않고 내용이 준비되면 덮개를 걷음
    else if (Array.isArray(m.env)) {
      // 탭의 설정 주소가 아니라 지금 열린 페이지 기준. 링크로 다른 사이트에 가도 맞도록
      const [t, b] = m.env.map((x) => (metaOf(url).selfInset && Number(x)) || 0);
      setEnv((v) => (v[id]?.t === t && v[id]?.b === b ? v : { ...v, [id]: { t, b } }));
    } else if (Array.isArray(m.find) && id === cur) {
      const [i, n] = m.find.map((x) => Number(x) || 0);
      setFind((f) => f && { ...f, i, n });
    }
  };

  const copyUrl = async () => {
    await Clipboard.setStringAsync(curUrl);
    if (Platform.Version < 33) toast('주소를 복사했어요.');
  };

  const doFind = (q, step) => {
    setFind((f) => ({ i: 0, n: 0, ...f, q }));
    refs.current[cur]?.injectJavaScript(findJs(q, step));
  };
  const closeFind = () => { refs.current[cur]?.injectJavaScript(findJs('', 0)); setFind(null); };

  // 한 번 연 탭은 계속 띄워 두고, 탭을 옮기면 찾기를 닫음
  useEffect(() => {
    setMounted((m) => ({ ...m, [cur]: true }));
    return () => { refs.current[cur]?.injectJavaScript(findJs('', 0)); setFind(null); };
  }, [cur]);

  useEffect(() => { // 실패하면 통과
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

  const finding = !!find;
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      if (settings) { settingsBack.current?.(); return true; }
      if (open) { setOpen(false); return true; }
      if (finding) { closeFind(); return true; }
      if (canBack.current[cur]) { refs.current[cur]?.goBack(); return true; }
      return false;
    });
    return () => h.remove();
  }, [cur, open, settings, finding]);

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

  const btn = [styles.btn, { width: Math.floor((W - PAD * 2 - GAP * 3) / 4) }];
  const label = (t) => <Text style={styles.t} numberOfLines={1}>{t}</Text>;

  return (
    <View style={[styles.root, { backgroundColor: meta.bg || '#111' }]}>
      <StatusBar style="light" />
      <View style={styles.flex}>
        {sites.filter((s) => mounted[s.id] || s.id === cur).sort((a, b) => (a.id < b.id ? -1 : 1)).map((s) => {
          const on = s.id === cur, e = env[s.id] || { t: 0, b: 0 };
          return (
            <View
              key={s.id}
              pointerEvents={on ? 'auto' : 'none'}
              style={[StyleSheet.absoluteFill, { top: insets.top - e.t, bottom: insets.bottom - e.b, opacity: on ? 1 : 0, zIndex: on ? 1 : 0 }]}
            >
              <WebView
                ref={(r) => { refs.current[s.id] = r; }}
                source={{ uri: nav[s.id] || s.url }}
                onOpenWindow={(ev) => openUrl(ev.nativeEvent.targetUrl, s.id)}
                style={styles.web}
                sharedCookiesEnabled
                thirdPartyCookiesEnabled
                domStorageEnabled
                onLoadEnd={() => {
                  if (on) endReload();
                  const p = pending.current;
                  if (p?.wait && p.id === s.id) { p.wait = false; refs.current[s.id]?.injectJavaScript(checkJs(p.host)); }
                }}
                onNavigationStateChange={(n) => { canBack.current[s.id] = n.canGoBack; setUrls((v) => (v[s.id] === n.url ? v : { ...v, [s.id]: n.url })); }}
                injectedJavaScriptBeforeContentLoaded={BG_JS}
                injectedJavaScript={ENV_JS}
                onMessage={(ev) => onMessage(s.id, ev.nativeEvent.data, ev.nativeEvent.url)}
              />
            </View>
          );
        })}
      </View>

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.cover, { opacity: cov }]}>
        <Animated.Text style={[styles.coverIcon, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>↻</Animated.Text>
        <Text style={styles.coverT}>새로고침 중...</Text>
      </Animated.View>

      {find && (
        <View style={[styles.find, { paddingTop: insets.top }]}>
          <TextInput
            style={styles.findInput} autoFocus value={find.q} onChangeText={(q) => doFind(q, 0)}
            onSubmitEditing={() => doFind(find.q, 1)} submitBehavior="submit" returnKeyType="search"
            placeholder="페이지에서 찾기" placeholderTextColor="#777" autoCapitalize="none" autoCorrect={false}
          />
          <Text style={styles.findN}>{find.q ? `${find.i}/${find.n}` : ''}</Text>
          <Pressable style={styles.findBtn} onPress={() => doFind(find.q, -1)} accessibilityLabel="이전 결과"><Text style={styles.t}>▲</Text></Pressable>
          <Pressable style={styles.findBtn} onPress={() => doFind(find.q, 1)} accessibilityLabel="다음 결과"><Text style={styles.t}>▼</Text></Pressable>
          <Pressable style={styles.findBtn} onPress={closeFind} accessibilityLabel="찾기 닫기"><Text style={styles.t}>✕</Text></Pressable>
        </View>
      )}

      {open && (
        <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={() => setOpen(false)}>
          <Pressable style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.addr}>
              <Text style={styles.addrT} numberOfLines={1}>{curUrl}</Text>
              <Pressable style={styles.copy} hitSlop={{ top: 8, bottom: 4 }} onPress={copyUrl} accessibilityLabel="주소 복사"><Text style={styles.copyT}>복사</Text></Pressable>
            </View>
            <View style={styles.row}>
              <Pressable style={[btn, styles.tall]} onPress={() => { setOpen(false); setSettings(true); }}><Text style={styles.icon}>{'⚙\uFE0E'}</Text><Text style={styles.small}>설정</Text></Pressable>
              <Pressable style={[btn, styles.tall]} onPress={goHome}><Text style={styles.icon}>⌂</Text><Text style={styles.small}>홈</Text></Pressable>
              <Pressable style={[btn, styles.tall]} onPress={startReload}><Text style={styles.icon}>↻</Text><Text style={styles.small}>새로고침</Text></Pressable>
              <Pressable style={[btn, styles.tall]} onPress={() => { setOpen(false); setFind({ q: '', i: 0, n: 0 }); }}><FindIcon /><Text style={styles.small}>찾기</Text></Pressable>
            </View>
            <Text style={styles.h}>사이트</Text>
            <ScrollView ref={siteScroll} onContentSizeChange={() => { if (cur === temp?.id) siteScroll.current?.scrollToEnd({ animated: false }); }} horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.scrollIn}>
              {sites.map((s) => <Pressable key={s.id} style={[btn, s.id === cur && styles.btnOn]} onPress={() => go(s.id)}>{label(s.name)}</Pressable>)}
            </ScrollView>
            {scripts.length > 0 && <Text style={styles.h}>스크립트</Text>}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.scrollIn}>
              {scripts.map((s) => <Pressable key={s.id} style={btn} onPress={() => runScript(s)}>{label(s.name)}</Pressable>)}
            </ScrollView>
          </Pressable>
        </Pressable>
      )}

      {settings && <Settings config={config} onChange={changeConfig} onClose={() => setSettings(false)} insets={insets} backRef={settingsBack} />}

      {!open && !settings && (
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
  const [initial, setInitial] = useState(null);
  useEffect(() => { AsyncStorage.getItem(STORE).catch(() => null).then((raw) => setInitial(parseConfig(raw))); }, []);
  return <SafeAreaProvider>{initial && <Main initial={initial} />}</SafeAreaProvider>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#111', overflow: 'hidden' },
  flex: { flex: 1 },
  web: { flex: 1, backgroundColor: BG },
  backdrop: { backgroundColor: '#0008', justifyContent: 'flex-end', zIndex: 10 },
  sheet: { backgroundColor: BG, padding: PAD, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  h: { color: '#999', fontSize: 12, marginTop: 16, marginBottom: 8 },
  addr: { flexDirection: 'row', alignItems: 'center', height: 36, borderRadius: 8, backgroundColor: '#333', marginBottom: GAP },
  addrT: { flex: 1, color: '#ccc', fontSize: 13, paddingLeft: 12 },
  copy: { height: 36, paddingHorizontal: 16, justifyContent: 'center' },
  copyT: { color: '#ff6f9f', fontSize: 14 },
  row: { flexDirection: 'row', gap: GAP },
  scroll: { marginHorizontal: -PAD, flexGrow: 0 }, // 화면 끝까지 스크롤되게
  scrollIn: { paddingHorizontal: PAD, gap: GAP },
  btn: { height: 44, paddingHorizontal: 6, borderRadius: 8, backgroundColor: '#333', alignItems: 'center', justifyContent: 'center' },
  btnOn: { backgroundColor: '#c2185b' },
  tall: { height: 60 },
  icon: { color: '#fff', fontSize: 20, lineHeight: 26 },
  small: { color: '#fff', fontSize: 12, marginTop: 2 },
  lens: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: '#fff', marginTop: 4, marginRight: 4, marginBottom: 8 },
  lensBar: { position: 'absolute', width: 7, height: 2, backgroundColor: '#fff', left: 9, top: 11, transform: [{ rotate: '45deg' }] },
  cover: { backgroundColor: BG, zIndex: 5, alignItems: 'center', justifyContent: 'center' },
  coverIcon: { color: '#fff', fontSize: 34 },
  coverT: { color: '#aaa', fontSize: 12, marginTop: 6 },
  find: { position: 'absolute', left: 0, right: 0, top: 0, zIndex: 8, flexDirection: 'row', alignItems: 'center', paddingLeft: PAD, paddingRight: 4, backgroundColor: BG },
  findInput: { flex: 1, height: 52, color: '#fff', fontSize: 15 },
  findN: { color: '#999', fontSize: 12, marginHorizontal: 8 },
  findBtn: { width: 44, height: 52, alignItems: 'center', justifyContent: 'center' },
  t: { color: '#fff', fontSize: 15 },
  fab: { position: 'absolute', left: 0, top: 0, opacity: 0.85, zIndex: 10 },
  fabIn: { width: FAB, height: FAB, borderRadius: FAB / 2, backgroundColor: '#c2185b', borderWidth: 2, borderColor: '#fff', elevation: 6, alignItems: 'center', justifyContent: 'center' },
  fabT: { color: '#fff', fontSize: 20 },
});
