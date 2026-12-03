/* 홈: 과목별 레슨 카드. 카드 그림은 실제 지구·달 사진을 CSS로 돌려 WebGL 없이 가볍게 보여 준다 */

import { LESSONS, SUBJECTS } from "../catalog.js";
import { lessonStars, totalStars } from "../shared/progress.js";
import { groupHref, lessonHref } from "./router.js";
import { createAirfoil } from "../shared/flow.js";
import { moonPhasePath } from "../shared/astro.js";

// CSS 변수 안의 상대 url()은 CSS 파일 기준으로 풀리므로 문서 기준 절대 주소로 넘긴다
const texture = (file) =>
  `url(${new URL(`${import.meta.env.BASE_URL}textures/${file}`, document.baseURI).href})`;

/** 비행기 날개 단면: 레슨과 같은 계산으로 그린 날개와 그 위아래를 흐르는 바람 줄 */
function wingCover() {
  const path = createAirfoil()
    .outline(80)
    .map(([x, y], i) => `${i ? "L" : "M"}${(180 + x * 62).toFixed(1)} ${(100 - y * 62).toFixed(1)}`)
    .join(" ");
  const streaks = [44, 66, 132, 154]
    .map((y, i) => `<line class="cover__wind" x1="-40" y1="${y}" x2="120" y2="${y}" style="animation-delay:${-i * 0.45}s"/>`)
    .join("");
  return `
    <div class="cover cover--wing" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">${streaks}<path d="${path} Z" fill="#dfe8f8"/></svg>
    </div>`;
}

/** 달의 모양 변화: 초승달부터 그믐달까지 레슨과 같은 계산으로 그린 다섯 모양 */
function phasesCover() {
  const moons = [35, 90, 180, 270, 325]
    .map((deg, i) => {
      const cx = 60 + i * 60;
      return `<circle cx="${cx}" cy="95" r="22" fill="#262b48"/><path d="${moonPhasePath(deg, cx, 95, 22)}" fill="#f3ecd2"/>`;
    })
    .join("");
  return `<div class="cover cover--phases" aria-hidden="true"><svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">${moons}</svg></div>`;
}

/** 손전등 빛이 곰 인형을 지나 스크린에 큰 그림자를 만든다 */
const shadowCover = () => `
  <div class="cover cover--shadow" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <rect x="258" y="22" width="78" height="150" rx="4" fill="#f4f1e8"/>
      <polygon class="cover__beam" points="70,100 258,22 258,172" fill="#ffe9a8"/>
      <g fill="#c98a4b"><circle cx="160" cy="88" r="11"/><circle cx="153" cy="78" r="4"/><circle cx="167" cy="78" r="4"/><ellipse cx="160" cy="110" rx="13" ry="15"/></g>
      <g class="cover__shadow" fill="#1a1430"><circle cx="299" cy="74" r="22"/><circle cx="286" cy="54" r="8"/><circle cx="312" cy="54" r="8"/><ellipse cx="299" cy="118" rx="26" ry="30"/></g>
      <rect x="40" y="92" width="30" height="16" rx="4" fill="#5b8cff"/>
    </svg>
  </div>`;

/** 물: 얼음 알갱이는 줄지어, 물 알갱이는 모여서, 수증기 알갱이는 흩어져 */
function waterCover() {
  const dot = (x, y, color, cls = "") => `<circle class="${cls}" cx="${x}" cy="${y}" r="7" fill="${color}"/>`;
  const ice = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => dot(50 + c * 17, 72 + r * 17, "#d6f1ff"))).join("");
  const water = [[150, 110], [166, 104], [182, 112], [198, 106], [158, 96], [176, 94], [192, 98], [168, 116]]
    .map(([x, y]) => dot(x, y, "#3fb2ff"))
    .join("");
  const steam = [[270, 40], [310, 70], [290, 105], [325, 115], [262, 80], [318, 32]]
    .map(([x, y], i) => dot(x, y, "#f2fbff", `cover__steam cover__steam--${i % 3}`))
    .join("");
  return `
    <div class="cover cover--water" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">${ice}${water}${steam}
        <text x="67" y="148" text-anchor="middle">얼음</text><text x="175" y="148" text-anchor="middle">물</text><text x="292" y="148" text-anchor="middle">수증기</text>
      </svg>
    </div>`;
}

/** 소리: 떨리는 줄에서 물결이 퍼져 나간다 */
const soundCover = () => `
  <div class="cover cover--sound" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      ${[0, 1, 2, 3].map((i) => `<circle class="cover__wave" cx="180" cy="120" r="30" style="animation-delay:${-i * 0.6}s"/>`).join("")}
      <rect x="60" y="120" width="240" height="34" rx="6" fill="#c8925a"/>
      <circle cx="170" cy="130" r="11" fill="#24150a"/>
      <path class="cover__string" d="M 70 116 Q 180 104 290 116" fill="none" stroke="#e8e2d0" stroke-width="3"/>
    </svg>
  </div>`;

/** 태양계: 태양 옆으로 크기가 다른 행성들이 줄지어 선다 */
const solarCover = () => `
  <div class="cover cover--solar" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <circle cx="-40" cy="95" r="110" fill="#ffb340"/>
      ${[[92, 4, "#9c9690"], [112, 7, "#e8c27a"], [134, 7.5, "#4f8fe0"], [154, 5, "#c8553a"], [196, 26, "#d9b48a"], [258, 22, "#e6d29a"], [306, 13, "#9fe0e8"], [340, 12, "#4a6fe0"]]
        .map(([x, r, c]) => `<circle cx="${x}" cy="95" r="${r}" fill="${c}"/>`)
        .join("")}
      <ellipse cx="258" cy="95" rx="36" ry="7" fill="none" stroke="#d8c690" stroke-width="3"/>
    </svg>
  </div>`;

/** 반으로 자른 화산: 마그마가 올라와 꼭대기에서 뿜어진다 */
const volcanoCover = () => `
  <div class="cover cover--volcano" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <rect y="120" width="360" height="70" fill="#6e6458"/>
      <rect y="120" width="360" height="12" fill="#6b5a3a"/>
      <polygon points="100,120 260,120 196,52 164,52" fill="#5e4c3e"/>
      <ellipse cx="180" cy="172" rx="70" ry="14" fill="#ff5a14"/>
      <rect x="174" y="52" width="12" height="120" fill="#ff5a14"/>
      <g class="cover__ash" fill="#8a8580"><circle cx="172" cy="38" r="9"/><circle cx="190" cy="26" r="12"/><circle cx="176" cy="12" r="10"/></g>
    </svg>
  </div>`;

/** 지층: 색이 다른 층이 차곡차곡, 그 사이에 조개 화석 */
const strataCover = () => `
  <div class="cover cover--strata" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      ${["#9a8c7c", "#8c7a66", "#e2c68a", "#7a6a5a", "#d8b878", "#8a7a6a"]
        .map((c, i) => `<rect y="${70 + i * 20}" width="360" height="20" fill="${c}"/>`)
        .join("")}
      <path d="M 236 168 a 16 10 0 0 1 32 0 z" fill="#f2dcc0"/>
      <path d="M 242 168 l 6 -9 M 252 168 l 0 -10 M 262 168 l -6 -9" stroke="#b8a48a" stroke-width="1.5"/>
    </svg>
  </div>`;

/** 바닷가 바람: 해 아래 땅과 바다 사이로 공기가 돈다 */
const breezeCover = () => `
  <div class="cover cover--breeze" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <circle cx="300" cy="40" r="20" fill="#ffd34d"/>
      <rect y="130" width="180" height="60" fill="#4f8f3a"/>
      <rect x="180" y="138" width="180" height="52" fill="#2a78c8"/>
      <path class="cover__loop" d="M 260 118 L 100 118 L 100 58 L 260 58 Z" fill="none" stroke="#ffffff" stroke-width="3" stroke-dasharray="10 8"/>
      <path d="M 150 118 l 14 -7 l 0 14 z" fill="#ffffff"/>
    </svg>
  </div>`;

/** 북쪽 하늘: 북두칠성과 카시오페이아 사이의 북극성 */
function starsCover() {
  const dipper = [[250, 60], [262, 84], [240, 100], [222, 86], [200, 96], [178, 104], [158, 122]];
  const cass = [[40, 70], [60, 90], [78, 66], [98, 86], [116, 62]];
  const line = (pts) => `<polyline points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#8fb0ff" stroke-opacity="0.5"/>`;
  const dots = (pts) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#fff6e0"/>`).join("");
  return `
    <div class="cover cover--stars" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        ${line(dipper)}${line(cass)}${dots(dipper)}${dots(cass)}
        <line x1="262" y1="84" x2="160" y2="40" stroke="#ffd34d" stroke-dasharray="5 4"/>
        <circle class="cover__polaris" cx="160" cy="40" r="5" fill="#fff2c0"/>
        <path d="M 0 170 Q 60 150 120 165 T 240 160 T 360 168 L 360 190 L 0 190 Z" fill="#060a16"/>
      </svg>
    </div>`;
}

/** 열의 이동: 불 쪽부터 붉게 달아오르는 막대 */
const heatCover = () => `
  <div class="cover cover--heat" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="cover-rod" x1="0" x2="1"><stop offset="0" stop-color="#ffe066"/><stop offset="0.35" stop-color="#ff3b30"/><stop offset="1" stop-color="#3f7fff"/></linearGradient></defs>
      <rect x="70" y="80" width="230" height="18" rx="4" fill="url(#cover-rod)"/>
      <path class="cover__flame" d="M 70 150 Q 50 125 70 100 Q 90 125 70 150 Z" fill="#ff7a2a"/>
      <rect x="40" y="150" width="60" height="18" rx="4" fill="#5a6070"/>
    </svg>
  </div>`;

/** 강: 산에서 바다로 굽이치는 물길 */
const riverCover = () => `
  <div class="cover cover--river" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <path d="M 0 60 L 80 20 L 150 70 L 360 110 L 360 190 L 0 190 Z" fill="#5f9a45"/>
      <rect x="280" y="120" width="80" height="70" fill="#2a78c8"/>
      <path d="M 70 40 C 110 90 150 70 180 110 S 250 120 290 140" fill="none" stroke="#3c8fe0" stroke-width="10" stroke-linecap="round"/>
      <ellipse cx="290" cy="146" rx="26" ry="10" fill="#e2c68a"/>
    </svg>
  </div>`;

/** 우주 점프: 달 위에서 높이 뛰어오른 우주인과 하늘의 지구 */
const jumpCover = () => `
  <div class="cover cover--jump" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <circle cx="300" cy="40" r="18" fill="#4f8fe0"/><path d="M 290 34 q 8 -6 16 2 q -4 10 -14 6 z" fill="#5f9a45"/>
      <ellipse cx="180" cy="210" rx="260" ry="60" fill="#9a9a9a"/>
      <g class="cover__jumper">
        <rect x="168" y="70" width="24" height="34" rx="10" fill="#f4f6fb"/>
        <circle cx="180" cy="62" r="13" fill="#f4f6fb"/><path d="M 172 60 a 9 9 0 0 1 16 0 z" fill="#f0b43a"/>
      </g>
      <ellipse cx="180" cy="162" rx="16" ry="4" fill="#000" opacity="0.25"/>
    </svg>
  </div>`;

/** 뉴턴의 대포: 지구를 감싸는 대포알의 길 */
const orbitCover = () => `
  <div class="cover cover--orbit" aria-hidden="true">
    <span class="cover__planet" style="--map:${texture("earth-day.webp")}"></span>
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <circle cx="180" cy="95" r="84" fill="none" stroke="#ffd34d" stroke-width="2" stroke-dasharray="6 6"/>
      <path d="M 180 11 C 230 20 250 60 246 110" fill="none" stroke="#ff9a52" stroke-width="2"/>
      <circle class="cover__ball" cx="180" cy="11" r="6" fill="#ffd34d"/>
    </svg>
  </div>`;

/** 빛의 여행: 빛 알갱이가 꼬리를 끌며 별 사이를 지나간다 */
const lightCover = () => `
  <div class="cover cover--light" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <line x1="20" y1="110" x2="340" y2="80" stroke="#8fb0ff" stroke-opacity="0.4" stroke-dasharray="5 5"/>
      <circle cx="40" cy="108" r="16" fill="#4f8fe0"/>
      <circle cx="320" cy="82" r="11" fill="#ff7a4a"/>
      <g class="cover__photon"><line x1="-60" y1="0" x2="0" y2="0" stroke="#ffe9a8" stroke-width="4" stroke-linecap="round" opacity="0.6"/><circle r="6" fill="#fffbe0"/></g>
    </svg>
  </div>`;

/** 블랙홀: 꺼진 격자 한가운데 검은 구멍과 빛나는 고리 */
function blackholeCover() {
  const lines = [];
  for (let i = -6; i <= 6; i += 1) {
    const y = 95 + i * 14;
    lines.push(`<path d="M 0 ${y} Q 180 ${y + (60 - Math.abs(i) * 9)} 360 ${y}" fill="none" stroke="#5ad6ff" stroke-opacity="0.35"/>`);
  }
  return `
    <div class="cover cover--blackhole" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        ${lines.join("")}
        <ellipse class="cover__disk" cx="180" cy="128" rx="64" ry="18" fill="none" stroke="#ffa040" stroke-width="8" stroke-opacity="0.8"/>
        <circle cx="180" cy="124" r="26" fill="#000"/>
        <circle cx="180" cy="124" r="28" fill="none" stroke="#ffe0a0" stroke-width="2"/>
      </svg>
    </div>`;
}

/** 우주 주소: 지구 → 태양계 → 은하가 겹겹이 */
const addressCover = () => `
  <div class="cover cover--address" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      ${[90, 64, 40, 20].map((r, i) => `<circle cx="180" cy="95" r="${r}" fill="none" stroke="#bcd4ff" stroke-opacity="${0.15 + i * 0.12}" stroke-dasharray="4 5"/>`).join("")}
      <circle cx="180" cy="95" r="9" fill="#4f8fe0"/>
      <circle class="cover__here" cx="180" cy="95" r="14" fill="none" stroke="#ffd34d" stroke-width="2"/>
      <text x="180" y="125" text-anchor="middle">우리 집은 여기!</text>
    </svg>
  </div>`;

/** 로켓: 불꽃을 내뿜으며 솟아오르는 로켓 */
const rocketCover = () => `
  <div class="cover cover--rocket" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <g class="cover__rocket">
        <path d="M 180 30 Q 194 46 194 70 L 194 120 L 166 120 L 166 70 Q 166 46 180 30 Z" fill="#f4f6fb"/>
        <path d="M 180 30 Q 194 46 194 60 L 166 60 Q 166 46 180 30 Z" fill="#ff5470"/>
        <circle cx="180" cy="80" r="6" fill="#3a5ad8"/>
        <path d="M 166 105 L 152 124 L 166 120 Z M 194 105 L 208 124 L 194 120 Z" fill="#ff5470"/>
        <path class="cover__fire" d="M 168 122 Q 180 170 192 122 Z" fill="#ffb040"/>
      </g>
    </svg>
  </div>`;

function renderCover(cover) {
  if (cover.kind === "blackhole") return blackholeCover();
  if (cover.kind === "address") return addressCover();
  if (cover.kind === "rocket") return rocketCover();
  if (cover.kind === "jump") return jumpCover();
  if (cover.kind === "orbit") return orbitCover();
  if (cover.kind === "light") return lightCover();
  if (cover.kind === "breeze") return breezeCover();
  if (cover.kind === "stars") return starsCover();
  if (cover.kind === "heat") return heatCover();
  if (cover.kind === "river") return riverCover();
  if (cover.kind === "solar") return solarCover();
  if (cover.kind === "volcano") return volcanoCover();
  if (cover.kind === "strata") return strataCover();
  if (cover.kind === "phases") return phasesCover();
  if (cover.kind === "shadow") return shadowCover();
  if (cover.kind === "water") return waterCover();
  if (cover.kind === "sound") return soundCover();
  if (cover.kind === "sky") {
    return `<div class="cover cover--sky" aria-hidden="true"><span class="cover__sunset"></span></div>`;
  }
  if (cover.kind === "rainbow") {
    return `<div class="cover cover--rainbow" aria-hidden="true"><span class="cover__rainbow"></span></div>`;
  }
  if (cover.kind === "wing") return wingCover();
  if (cover.kind !== "space") return `<div class="cover"></div>`;
  return `
    <div class="cover cover--space" aria-hidden="true">
      ${cover.sun ? `<span class="cover__sun"></span>` : ""}
      <span class="cover__planet${cover.terminator ? " cover__planet--terminator" : ""}${cover.tilt ? " cover__planet--tilt" : ""}" style="--map:${texture("earth-day.webp")}"></span>
      ${cover.moon ? `<span class="cover__orbit"><span class="cover__moon" style="--map:${texture("moon.webp")}"></span></span>` : ""}
    </div>`;
}

function renderStars(earned, max) {
  return `<span class="stars" aria-label="별 ${max}개 중 ${earned}개">${"★".repeat(earned)}<span class="stars__empty">${"★".repeat(Math.max(0, max - earned))}</span></span>`;
}

function renderCard(lesson, next) {
  const earned = Math.min(lessonStars(lesson.id), lesson.stars);
  return `
    <a class="lesson-card${earned >= lesson.stars ? " is-complete" : ""}${next ? " is-next" : ""}" href="${lessonHref(lesson.id)}">
      ${renderCover(lesson.cover)}
      <div class="lesson-card__body">
        <p class="lesson-card__tag"><span class="term-tag${lesson.grade === "심화" ? " term-tag--extra" : ""}">${lesson.grade}</span> ${lesson.unit}</p>
        <h3 class="lesson-card__title">${lesson.title}</h3>
        <p class="lesson-card__question">${lesson.question}</p>
        <div class="lesson-card__foot">
          ${renderStars(earned, lesson.stars)}
          <span class="lesson-card__go">${earned ? "이어서 탐험" : "탐험 시작"} <span aria-hidden="true">→</span></span>
        </div>
      </div>
    </a>`;
}

function installTip() {
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone;
  if (standalone) return "";
  const ios = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  return ios
    ? "Safari 아래쪽 공유 버튼에서 <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있어요."
    : "브라우저 메뉴에서 <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있어요.";
}

/** 묶음 카드: 첫 레슨 그림을 표지로 쓰고, 묶음 안 별을 모두 더해 보여 준다 */
function renderGroupCard(group, next) {
  const max = group.lessons.reduce((sum, l) => sum + l.stars, 0);
  const earned = group.lessons.reduce((sum, l) => sum + Math.min(lessonStars(l.id), l.stars), 0);
  return `
    <a class="lesson-card${earned >= max ? " is-complete" : ""}${group.lessons.includes(next) ? " is-next" : ""}" href="${groupHref(group.id)}">
      ${renderCover(group.lessons[0].cover)}
      <div class="lesson-card__body">
        <p class="lesson-card__tag">탐험 ${group.lessons.length}개</p>
        <h3 class="lesson-card__title">${group.title}</h3>
        <p class="lesson-card__question lesson-card__question--clamp">${group.lessons.map((l) => l.title).join(" · ")}</p>
        <div class="lesson-card__foot">
          <span class="stars" aria-label="별 ${max}개 중 ${earned}개">★ ${earned}<span class="stars__empty"> / ${max}</span></span>
          <span class="lesson-card__go">${earned ? "이어서 탐험" : "들어가 보기"} <span aria-hidden="true">→</span></span>
        </div>
      </div>
    </a>`;
}

// 레슨이 하나도 없는 묶음은 빼고, 묶음이 없는 과목은 이름 없는 묶음 하나로 다룬다
function subjectGroups(subject) {
  const lessons = LESSONS.filter((lesson) => lesson.subject === subject.id);
  const groups = subject.categories
    ? subject.categories.map((c) => ({ ...c, lessons: lessons.filter((l) => l.category === c.id) }))
    : [{ lessons }];
  return groups.filter((group) => group.lessons.length);
}

const firstUnfinished = (lessons) => lessons.find((lesson) => lessonStars(lesson.id) < lesson.stars);

const starChip = () =>
  `<p class="star-chip" aria-label="모은 별 전체"><span aria-hidden="true">★</span> <b>${totalStars()}</b></p>`;

export function renderHome(root) {
  // 다음에 할 탐험 하나만 강조한다: 목록 순서대로 별을 다 모으지 않은 첫 레슨이 든 묶음
  const next = firstUnfinished(LESSONS);
  const page = document.createElement("div");
  page.className = "home";
  const tip = installTip();

  page.innerHTML = `
    <header class="app-bar">
      <a class="brand" href="#/"><span class="brand__mark" aria-hidden="true"></span>과학 놀이터</a>
      ${starChip()}
    </header>

    <section class="hero">
      <p class="hero__eyebrow">눈으로 보고, 손으로 돌려 보는</p>
      <h1 class="hero__title">오늘은 어떤 비밀을<br />탐험해 볼까요?</h1>
      <p class="hero__lede">미션을 해내고 퀴즈를 맞히면 별을 모을 수 있어요.</p>
    </section>

    ${SUBJECTS.map((subject) => {
      const groups = subjectGroups(subject);
      if (!groups.length) return "";
      const cards = subject.categories
        ? groups.map((group) => renderGroupCard(group, next))
        : groups[0].lessons.map((lesson) => renderCard(lesson, lesson === next));
      return `
        <section class="subject" aria-labelledby="subject-${subject.id}">
          <div class="subject__head">
            <h2 id="subject-${subject.id}"><span aria-hidden="true">${subject.icon}</span> ${subject.title}</h2>
            <p>${subject.blurb}</p>
          </div>
          <div class="lesson-list">${cards.join("")}</div>
        </section>`;
    }).join("")}

    <footer class="foot">
      ${tip ? `<p class="foot__tip">📱 ${tip}</p>` : ""}
      <p>이 앱은 이름이나 연락처 같은 정보를 전혀 모으지 않아요. 모은 별은 이 기기에만 저장돼요.</p>
      <p>지구·달 사진: NASA (퍼블릭 도메인)</p>
    </footer>`;

  root.append(page);
  return { unmount: () => page.remove() };
}

/** 묶음 화면: 그 묶음의 레슨 카드만. 없는 묶음이면 null 을 돌려 홈으로 보낸다 */
export function renderGroup(root, id) {
  const subject = SUBJECTS.find((s) => s.categories?.some((c) => c.id === id));
  const group = subject && subjectGroups(subject).find((g) => g.id === id);
  if (!group) return null;
  const next = firstUnfinished(group.lessons);
  const page = document.createElement("div");
  page.className = "home";

  page.innerHTML = `
    <header class="app-bar">
      <a class="back" href="#/" aria-label="처음 화면으로 돌아가기"><span aria-hidden="true">←</span> 처음으로</a>
      ${starChip()}
    </header>

    <section class="subject" aria-labelledby="group-title">
      <div class="subject__head">
        <h1 id="group-title" class="group-title"><span aria-hidden="true">${subject.icon}</span> ${group.title}</h1>
        <p>탐험 ${group.lessons.length}개</p>
      </div>
      <div class="lesson-list">${group.lessons.map((lesson) => renderCard(lesson, lesson === next)).join("")}</div>
    </section>`;

  root.append(page);
  return { title: group.title, unmount: () => page.remove() };
}
