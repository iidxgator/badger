import { useRef, useState } from 'react';
import { Alert, Animated, KeyboardAvoidingView, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, ToastAndroid, View } from 'react-native';
import { cleanCode, cleanUrl, dropIndex, EA_URL, move } from './lib';

const ROW = 64; // 목록 한 줄 높이, 순서 변경 계산에 사용
const TABS = [
  { key: 'sites', label: '사이트', field: 'url', fieldLabel: '주소', placeholder: EA_URL, clean: (s) => cleanUrl(s.trim() || EA_URL), bad: 'https:// 주소를 입력해주세요.' },
  { key: 'scripts', label: '스크립트', field: 'code', fieldLabel: '스크립트', placeholder: 'javascript:(function(){ … })();', clean: cleanCode, bad: '스크립트를 입력해주세요.' },
];
const toast = (m) => ToastAndroid.show(m, ToastAndroid.SHORT);

// 순서 변경
function Row({ item, sub, index, count, drag, onDrag, onDrop, onPress }) {
  const dy = useRef(new Animated.Value(0)).current;
  const live = useRef({}); live.current = { index, count, onDrag, onDrop };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => live.current.onDrag(live.current.index, live.current.index),
    onPanResponderMove: (_, g) => {
      const { index: i, count: n } = live.current;
      dy.setValue(Math.min(Math.max(g.dy, -i * ROW), (n - 1 - i) * ROW));
      live.current.onDrag(i, dropIndex(i, g.dy, ROW, n));
    },
    onPanResponderRelease: (_, g) => {
      const { index: i, count: n } = live.current;
      dy.setValue(0);
      live.current.onDrop(i, dropIndex(i, g.dy, ROW, n));
    },
    onPanResponderTerminate: () => { dy.setValue(0); live.current.onDrop(0, 0); },
  })).current;

  const on = drag?.from === index;
  const shift = !drag || on ? 0 : index > drag.from && index <= drag.to ? -ROW : index < drag.from && index >= drag.to ? ROW : 0;
  return (
    <Animated.View style={[styles.item, on && styles.itemOn, { transform: [{ translateY: on ? dy : shift }] }]}>
      <Pressable style={styles.itemMain} onPress={onPress} accessibilityLabel={`${item.name} 수정`}>
        <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.sub} numberOfLines={1}>{sub}</Text>
      </Pressable>
      <View {...pan.panHandlers} style={styles.handle} accessibilityLabel={`${item.name} 순서 변경`}>
        <Text style={styles.handleT}>≡</Text>
      </View>
    </Animated.View>
  );
}

export default function Settings({ config, onChange, onClose, insets, backRef }) {
  const [tab, setTab] = useState(TABS[0]);
  const [edit, setEdit] = useState(null); // { id?, name, value, target, name0, value0, target0 }
  const [drag, setDrag] = useState(null); // { from, to }
  const isScript = tab.key === 'scripts';
  const list = config[tab.key];
  const setList = (l) => onChange({ ...config, [tab.key]: l });

  const startEdit = (x) => {
    const name = x?.name || '', value = x?.[tab.field] || '', target = (isScript && x?.url) || '';
    setEdit({ id: x?.id, name, value, target, name0: name, value0: value, target0: target });
  };
  const back = () => {
    if (!edit) return onClose();
    if (edit.name === edit.name0 && edit.value === edit.value0 && edit.target === edit.target0) return setEdit(null);
    Alert.alert('저장하지 않고 나갈까요?', '수정한 내용이 사라져요.', [
      { text: '계속 수정', style: 'cancel' },
      { text: '나가기', style: 'destructive', onPress: () => setEdit(null) },
    ]);
  };
  backRef.current = back;

  const save = () => {
    const name = edit.name.trim(), value = tab.clean(edit.value);
    if (!name) return toast('이름을 입력해주세요.');
    if (!value) return toast(tab.bad);
    const target = edit.target.trim() && cleanUrl(edit.target); // 비우면 eagate 지정
    if (target === null) return toast(TABS[0].bad);
    const x = { id: edit.id || Date.now().toString(36), name, [tab.field]: value, ...(target && { url: target }) };
    setList(edit.id ? list.map((o) => (o.id === x.id ? x : o)) : [...list, x]);
    setEdit(null);
  };
  const remove = () => {
    if (tab.key === 'sites' && list.length === 1) return toast('사이트는 하나 이상 있어야 해요.');
    Alert.alert('삭제', `${edit.name0}을(를) 삭제할까요?`, [
      { text: '취소', style: 'cancel' },
      { text: '삭제', style: 'destructive', onPress: () => { setList(list.filter((o) => o.id !== edit.id)); setEdit(null); } },
    ]);
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={[StyleSheet.absoluteFill, styles.page, { paddingTop: insets.top }]}>
      <View style={styles.head}>
        <Pressable style={styles.icon} onPress={back} accessibilityLabel="뒤로"><Text style={styles.iconT}>←</Text></Pressable>
        <Text style={styles.title}>{edit ? `${tab.label} ${edit.id ? '수정' : '추가'}` : '설정'}</Text>
        {edit
          ? <Pressable style={styles.icon} onPress={save}><Text style={styles.save}>저장</Text></Pressable>
          : <Pressable style={styles.icon} onPress={() => startEdit()} accessibilityLabel={`${tab.label} 추가`}><Text style={styles.iconT}>＋</Text></Pressable>}
      </View>

      {edit ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 16 }}>
          <Text style={styles.label}>이름</Text>
          <TextInput style={styles.input} value={edit.name} onChangeText={(name) => setEdit((e) => ({ ...e, name }))} placeholder="버튼에 표시할 이름" placeholderTextColor="#777" />
          {isScript && (
            <>
              <Text style={styles.label}>대상 사이트 주소</Text>
              <TextInput style={styles.input} value={edit.target} onChangeText={(target) => setEdit((e) => ({ ...e, target }))} placeholder={EA_URL} placeholderTextColor="#777" keyboardType="url" autoCapitalize="none" autoCorrect={false} />
            </>
          )}
          <Text style={styles.label}>{tab.fieldLabel}</Text>
          <TextInput
            style={[styles.input, isScript && styles.code]}
            value={edit.value}
            onChangeText={(value) => setEdit((e) => ({ ...e, value }))}
            placeholder={tab.placeholder}
            placeholderTextColor="#777"
            multiline={isScript}
            keyboardType={isScript ? 'default' : 'url'}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {edit.id && <Pressable style={styles.del} onPress={remove}><Text style={styles.delT}>삭제</Text></Pressable>}
        </ScrollView>
      ) : (
        <>
          <View style={styles.tabs}>
            {TABS.map((t) => (
              <Pressable key={t.key} style={[styles.tab, t === tab && styles.tabOn]} onPress={() => setTab(t)}>
                <Text style={[styles.tabT, t === tab && styles.tabTOn]}>{t.label}</Text>
              </Pressable>
            ))}
          </View>
          <ScrollView scrollEnabled={!drag} contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}>
            {list.map((x, i) => (
              <Row
                key={x.id} item={x} sub={x[tab.field]} index={i} count={list.length} drag={drag}
                onDrag={(from, to) => setDrag((d) => (d?.from === from && d?.to === to ? d : { from, to }))}
                onDrop={(from, to) => { setDrag(null); if (from !== to) setList(move(list, from, to)); }}
                onPress={() => startEdit(x)}
              />
            ))}
            {!list.length && <Text style={styles.empty}>오른쪽 위 ＋ 버튼으로 추가해주세요.</Text>}
          </ScrollView>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: '#1e1e24', zIndex: 20 },
  head: { flexDirection: 'row', alignItems: 'center', height: 56, paddingHorizontal: 4 },
  title: { flex: 1, color: '#fff', fontSize: 18, textAlign: 'center' },
  icon: { width: 56, height: 48, alignItems: 'center', justifyContent: 'center' },
  iconT: { color: '#fff', fontSize: 22 },
  save: { color: '#ff6f9f', fontSize: 16 },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#333' },
  tab: { flex: 1, height: 46, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: '#c2185b' },
  tabT: { color: '#999', fontSize: 15 },
  tabTOn: { color: '#fff' },
  item: { height: ROW, flexDirection: 'row', backgroundColor: '#1e1e24', borderBottomWidth: 1, borderBottomColor: '#2c2c33' },
  itemOn: { backgroundColor: '#333', zIndex: 1, elevation: 4 },
  itemMain: { flex: 1, justifyContent: 'center', paddingLeft: 16 },
  name: { color: '#fff', fontSize: 15 },
  sub: { color: '#999', fontSize: 12, marginTop: 3 },
  handle: { width: 56, alignItems: 'center', justifyContent: 'center' },
  handleT: { color: '#999', fontSize: 24 },
  empty: { color: '#999', fontSize: 14, textAlign: 'center', marginTop: 32 },
  label: { color: '#999', fontSize: 12, marginBottom: 6 },
  input: { color: '#fff', fontSize: 15, backgroundColor: '#333', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 12, marginBottom: 16 },
  code: { height: 200, textAlignVertical: 'top', fontFamily: 'monospace', fontSize: 13 },
  del: { height: 48, borderRadius: 8, backgroundColor: '#333', alignItems: 'center', justifyContent: 'center' },
  delT: { color: '#ff6b6b', fontSize: 15 },
});
