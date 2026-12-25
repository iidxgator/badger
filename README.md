# Badger

beatmania IIDX DP 관련 사이트들을 한 앱에 모은 안드로이드 어플입니다.

OhSorry, scoredp, DPOPz, e-amusement를 자유자재로 오가며, 기록 수집 스크립트를 버튼 한 번으로 실행합니다.

> ⚠️ 해당 어플은 KONAMI와 무관하며, OhSorry 공식 어플이 아닙니다.

## 기능

- **사이트 탐색**: OhSorry, scoredp, DPOPz, e-amusement 4개의 탭이 기본으로 들어 있습니다.
- **스크립트 실행**: 메뉴의 스크립트에서 `OhSorry` / `scoredp`를 누르면 e-amusement 탭으로 이동해 해당 스크립트를 실행합니다.
- **홈 / 새로고침**: 링크를 타고 멀리 갔을 때 메뉴의 `⌂ 홈` 버튼으로 처음 화면으로 되돌립니다.
- **찾기**: 지금 보고 있는 페이지에서 글자를 찾습니다.
- **설정**: 사이트와 스크립트를 추가, 수정, 삭제하고 순서를 바꿀 수 있습니다. 스크립트는 e-amusement에 로그인된 상태로 실행되므로 믿을 수 있는 스크립트만 추가하세요.
- **플로팅 메뉴 버튼**: 메뉴 버튼은 드래그로 위치를 옮길 수 있습니다.

## 설치

1. release 탭에서 APK 파일을 다운로드합니다.
2. 파일을 설치합니다. **"출처를 알 수 없는 앱 설치"** 허용이 필요할 수 있습니다.
3. Play Protect 경고가 발생할 수 있습니다. 무시 후 설치를 진행하시면 됩니다.

## 기타

- **아이디와 비밀번호를 수집하지 않습니다.** 이 어플은 e-amusement 로그인 정보에 절대 접근하지 않습니다.
- 스크립트는 **각 서비스 서버에서 받아와** 실행됩니다. 이 어플은 스크립트를 소유하거나 수정하지 않으므로, 스크립트의 동작은 해당 서비스의 책임입니다. 사용 전에 각 사이트의 안내를 확인하세요.

## 개발

[Expo](https://expo.dev) + `react-native-webview`로 제작되었습니다.

```bash
npm install
npx expo start        # Expo Go로 실행
```

기본 사이트와 스크립트 목록은 `lib.js`의 `DEFAULTS`에 있습니다.

설치용 APK 빌드 (Expo 계정 로그인 필요):

```bash
npx eas-cli@latest build -p android --profile preview
```
