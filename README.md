# 과학 놀이터

초등학생이 3D 화면을 직접 돌려 보면서 과학 원리를 익히는 웹앱입니다.
휴대폰과 태블릿에서는 홈 화면에 추가해 앱처럼 쓸 수 있습니다(PWA).
홈은 미리 저장하며, 레슨은 오프라인 모드가 준비된 뒤 인터넷에 연결한 상태에서 한 번 열면 오프라인에서도 다시 열 수 있습니다.

| 레슨 | 해 볼 수 있는 것 |
| --- | --- |
| 낮과 밤이 생기는 이유 | 자전하는 지구에 꽂힌 서울 핀과 시계로 아침·낮·저녁·밤이 바뀌는 순간을 지켜보고, 시각 막대로 서울 시간을 직접 옮겨 보기 |
| 사계절이 생기는 이유 | 날짜 막대로 기울어진 지구를 공전 궤도 위에서 옮기며 서울의 한낮 해 높이·낮 길이·막대 그림자 비교하기 |
| 일식과 월식이 생기는 이유 | 달을 옮겨 해·달·지구를 한 줄로 세우고, 지구에서 본 하늘과 붉게 물드는 달 보기 |
| 밀물과 썰물이 생기는 이유 | 달을 손으로 끌어 옮기면 바닷물이 따라 부풀고, 인천 바닷가 물높이가 오르내리는 모습 보기 |
| 하늘이 파랗고 노을이 붉은 이유 | 해 높이 막대로 햇빛이 공기를 지나는 길이를 바꾸며 흩어지는 빛 알갱이 색과 노을 보기 |
| 무지개가 생기는 원리 | 빗방울로 들어가는 빛의 높이를 바꾸며 일곱 색으로 갈라지는 길과 42° 무지개 각도 찾기 |
| 비행기가 나는 원리 | 비행 속도를 올리며 날개 위아래 공기 흐름의 빠르기와 양력·무게를 견주어 띄워 보기 |

레슨마다 탐험 미션 3개와 확인 퀴즈 3문제가 있고, 해낸 만큼 별을 모읍니다.
천체를 누르면 설명 카드가 뜨고, `설명 듣기`를 누르면 한국어 음성과 자막으로 원리를 읽어 줍니다.

## 실행

Node.js 20.19 이상(또는 22.12 이상)이 필요합니다.

```bash
npm install
npm run dev      # 개발 서버 (http://localhost:5173)
npm test         # 단위 테스트 (vitest)
npm run build    # dist/ 에 배포용 정적 파일 생성
npm run preview  # 빌드 결과를 로컬에서 확인 (http://localhost:4173)
```

## 배포 (GitHub Pages)

`main` 브랜치에 push 하면 `.github/workflows/deploy.yml`이 테스트와 빌드를 거쳐 GitHub Pages에 올립니다.
처음 한 번은 저장소 Settings → Pages → Build and deployment → Source 를 **GitHub Actions**로 바꿔야 합니다.

배포 주소는 `https://bbongs-seo.github.io/visual-science-lab/`입니다.
주소가 바뀌면 `index.html`의 `og:url`, `og:image` 두 줄도 함께 바꿔야 카카오톡 링크 미리보기가 제대로 나옵니다.

## 폴더 구조

```
index.html               앱 껍데기, 링크 미리보기(OG) 태그
vite.config.js           빌드·PWA(오프라인 캐시, 앱 매니페스트) 설정
public/
  textures/              지구 낮·밤, 달 사진 (NASA, 퍼블릭 도메인)
  icons/, og-image.png   앱 아이콘, 링크 미리보기 이미지
src/
  main.js                시작점
  catalog.js             메뉴 목록 (과목·레슨)
  app/                   라우터(#/과목/레슨), 화면 전환, 홈, PWA 업데이트 알림
  shared/
    scene-lesson.js      3D 레슨 공통 화면: 무대·컨트롤·음성·미션·퀴즈·정리
    three/               공유 렌더러, 지구·태양·달·별 만들기, 셰이더
    astro.js             시각·물높이·계절·일식 계산 (순수 함수, 테스트 대상)
    optics.js            빛의 산란·물방울 속 굴절과 반사 계산 (순수 함수, 테스트 대상)
    flow.js              주코프스키 날개 둘레 공기 흐름 (순수 함수, 테스트 대상)
    progress.js          별 기록 (이 기기 localStorage)
    narration.js, quiz.js, toast.js
  lessons/science/
    day-night/           content.js(글·미션·퀴즈) + scene.js(3D 장면)
    seasons/ eclipse/ tides/ sky/ rainbow/ lift/
  styles/                공통·홈·레슨 스타일
tests/                   vitest 단위 테스트
```

## 새 레슨 추가하기

1. `src/lessons/<과목>/<이름>/` 폴더에 세 파일을 만듭니다.
   - `content.js`: 배지·힌트·미션·원리 설명·음성 문장·퀴즈 (기존 레슨 형식 참고)
   - `scene.js`: `createScene({ canvas, overlay, complete, signal })` 이 `{ scene, camera, controls, pickTargets, resize, update }` 를 돌려주도록 작성
   - `index.js`: `createSceneLesson({ content, createScene })`
2. `src/catalog.js`의 `LESSONS`에 한 줄을 추가합니다. `stars`는 미션 수 + 퀴즈 수와 같아야 하고, `category`는 과목의 묶음(`space` 우주와 지구, `physics` 빛과 파동·일상 속 물리) 중 하나여야 합니다. 둘 다 테스트가 확인합니다.
   - 값을 조절하는 막대가 필요하면 `content.js`에 `slider: { label, min, max, step, value, format }`을 넣습니다. 장면은 `state.paused`일 때 `state.slider`를 따르고, 움직이는 동안 지금 값을 `state.slider`에 씁니다. 막대를 움직여도 장면이 멈추면 안 되는 레슨은 `pause: false`를 주고 장면이 `state.slider`를 읽기만 합니다.
   - `speedLabel`을 빈 문자열로 두면 속도 버튼이 사라지고, `loading`으로 불러오는 중 문구를 바꿀 수 있습니다.
3. 수학처럼 3D가 아닌 레슨은 `mount(root, { entry })`가 `{ unmount() }`를 돌려주는 모듈이면 무엇이든 됩니다. 새 과목은 `SUBJECTS`에 추가하면 홈에 섹션이 생깁니다.

미션 성공은 장면에서 `complete("미션-id")`를 부르면 됩니다. 천체 `userData.body.id`가 `sun`이면 그 천체를 눌렀을 때 `pick:sun` 미션이 자동으로 성공 처리됩니다.

## 구현 메모

- 모든 레슨이 WebGL 렌더러 하나를 돌려 씁니다. 레슨을 떠날 때 장면의 geometry·material, 이벤트, 애니메이션 루프, 음성을 정리합니다.
- 천체 크기·거리는 `src/shared/three/space.js`의 `SCALE` 하나를 모든 우주 레슨이 함께 씁니다(지구 반지름 1 기준 태양 4.5·16 떨어짐, 달 0.27·5 떨어짐). 실제(태양 109·23,500, 달 0.27·60)를 그대로 쓰면 지구가 점이 되어 크기 순서와 '멀다'는 느낌만 살렸고, 궤도 전체를 한 화면에 담는 사계절 레슨만 지구를 1.6배 키우고 궤도를 13으로 줄였습니다.
- 화면 속 시간은 실제와 다릅니다. 낮과 밤 레슨은 약 20초에 하루가 지나고, 밀물과 썰물 레슨은 달이 실제(약 1/27)보다 빠르게(1/10) 돌며 바닷물 부푼 모양도 크게 과장했습니다. 레슨 설명에도 이 점을 적어 두었습니다.
- 구름은 이미지 파일 없이 캔버스에서 좌우가 이어지는 노이즈로 그리고, 태양 표면은 셰이더로 끓어오르는 모습을 만듭니다.

## 개인정보

이 앱은 이름·연락처·기기 정보를 모으지 않고, 분석 도구나 광고도 넣지 않았습니다.
모은 별은 그 기기의 브라우저 저장소에만 남습니다.

## 이미지 출처

- 지구 낮: NASA Visible Earth "Blue Marble" (Wikimedia Commons, 퍼블릭 도메인)
- 지구 밤: NASA Earth Observatory "Earth at Night" (Wikimedia Commons, 퍼블릭 도메인)
- 달: NASA Scientific Visualization Studio "CGI Moon Kit" (퍼블릭 도메인)
