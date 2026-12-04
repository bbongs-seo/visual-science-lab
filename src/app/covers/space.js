/* 「우주와 지구」 묶음 레슨들의 카드 표지 (SVG). 묶음 카드 표지는 묶음 안 첫 레슨의 표지를 쓴다 */

import { coverStars, textureHref } from "./shared.js";
import { moonPhasePath } from "../../shared/astro.js";
import "../../styles/covers/space.css";

// 초승달 → 상현달 → 보름달 → 하현달 → 그믐달: 레슨과 같은 위상 각도, 하늘에 걸린 자리, 이름
const PHASES = [
  { deg: 40, x: 44, y: 98, name: "초승달" },
  { deg: 90, x: 112, y: 80, name: "상현달" },
  { deg: 180, x: 180, y: 72, name: "보름달" },
  { deg: 270, x: 248, y: 80, name: "하현달" },
  { deg: 320, x: 316, y: 98, name: "그믐달" },
];

/** 달 사진 한 장: 해가 비추는 쪽만 밝고, 나머지는 지구가 비추는 빛으로 희미하게 보인다 */
function phaseMoon({ deg, x, y, name }, i) {
  const r = 24;
  const photo = `<image href="${textureHref("moon.webp")}" x="${x - 2 * r}" y="${y - r}" width="${4 * r}" height="${2 * r}" preserveAspectRatio="none"/>`;
  const lit = deg === 180 ? `<circle cx="${x}" cy="${y}" r="${r}"/>` : `<path d="${moonPhasePath(deg, x, y, r)}"/>`;
  const glow = 0.25 + 0.75 * (1 - Math.cos((deg * Math.PI) / 180)) / 2;
  return `
    <circle${deg === 180 ? ` class="cover__ph-full"` : ""} cx="${x}" cy="${y}" r="${r * 1.9}" fill="url(#ph-halo)" opacity="${glow.toFixed(2)}"/>
    <clipPath id="ph-disk${i}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>
    <clipPath id="ph-lit${i}">${lit}</clipPath>
    <g clip-path="url(#ph-disk${i})">${photo}<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="#070b22" opacity="0.84"/></g>
    <g clip-path="url(#ph-lit${i})">${photo}<circle cx="${x}" cy="${y}" r="${r}" fill="url(#ph-limb)"/></g>
    <text x="${x}" y="${y + r + 19}" text-anchor="middle">${name}</text>`;
}

/** 달의 모양 변화: 밤하늘에 아치 모양으로 늘어선 초승달·상현달·보름달·하현달·그믐달 (실제 달 사진) */
const phasesCover = () => `
  <div class="cover cover--phases" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="ph-halo">
          <stop offset="0.45" stop-color="#fff4d0" stop-opacity="0.5"/><stop offset="0.7" stop-color="#c8d8ff" stop-opacity="0.14"/>
          <stop offset="1" stop-color="#c8d8ff" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="ph-limb">
          <stop offset="0" stop-color="#fff6dc" stop-opacity="0.18"/><stop offset="0.6" stop-color="#fff6dc" stop-opacity="0"/>
          <stop offset="1" stop-color="#2a2418" stop-opacity="0.5"/>
        </radialGradient>
        <linearGradient id="ph-hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141b3e"/><stop offset="1" stop-color="#05081a"/></linearGradient>
      </defs>
      ${coverStars(23, 70, [0, 360, 0, 175])}
      <path class="cover__ph-path" d="M 44 98 Q 180 38 316 98" fill="none" stroke="#c8d8ff" stroke-opacity="0.35" stroke-width="1.2" stroke-dasharray="2 7" stroke-linecap="round"/>
      ${PHASES.map(phaseMoon).join("")}
      <path d="M -10 176 Q 90 164 180 172 T 370 168 L 370 200 L -10 200 Z" fill="url(#ph-hill)"/>
    </svg>
  </div>`;

const SOLAR_SUN = { x: -30, y: 95 };

// 궤도(해에서 가로 거리), 궤도 위 각도(도), 크기, 바탕색, 무늬
const SOLAR_PLANETS = [
  { orbit: 128, angle: 24, r: 3.2, color: "#a8a29c" },
  { orbit: 151, angle: -20, r: 5.6, color: "#e9c98a", detail: `<ellipse cx="0" cy="-1" rx="5" ry="1.2" fill="#f6e2b0" opacity="0.6"/>` },
  {
    orbit: 176,
    angle: 15,
    r: 6.2,
    color: "#3a7be0",
    detail: `<path d="M -4 -3 q 3 -2 5 0 q -1 3 -4 3 z M 1 2 q 3 0 4 -2 l 1 2 q -2 2 -5 1 z" fill="#5cae5a"/><ellipse cx="-1" cy="-4.6" rx="3.4" ry="1" fill="#fff" opacity="0.75"/>`,
    moon: true,
  },
  { orbit: 199, angle: -11, r: 4.4, color: "#c9573a", detail: `<circle cx="1" cy="1" r="1.8" fill="#8e3a26" opacity="0.6"/>` },
  {
    orbit: 238,
    angle: 5,
    r: 21,
    color: "#d8b48a",
    detail: [[-14, 3.4, "#b07a52"], [-7, 2.2, "#f2dcc0"], [-2, 4, "#a8704a"], [5, 2.6, "#efd6b4"], [10, 3.4, "#b98a62"]]
      .map(([y, h, c]) => `<rect x="-22" y="${y}" width="44" height="${h}" fill="${c}" opacity="0.85"/>`)
      .join("") + `<ellipse cx="7" cy="7" rx="4" ry="2.4" fill="#c4582e"/>`,
  },
  { orbit: 290, angle: -7, r: 16, color: "#e6d09a", detail: `<rect x="-17" y="-5" width="34" height="3" fill="#cdb27a" opacity="0.7"/><rect x="-17" y="3" width="34" height="2.4" fill="#f2e2b8" opacity="0.7"/>`, ring: true },
  { orbit: 335, angle: 9, r: 10.5, color: "#9fe0e6", detail: `<rect x="-11" y="-2" width="22" height="2" fill="#c4f0f2" opacity="0.5"/>` },
  { orbit: 372, angle: -4, r: 10, color: "#3f63d8", detail: `<ellipse cx="-2" cy="2" rx="2.6" ry="1.6" fill="#22357a" opacity="0.8"/>` },
];

const orbitY = (orbit) => orbit * 0.3; // 비스듬히 내려다본 궤도라 세로로 납작하다

function solarPlanet({ orbit, angle, r, color, detail = "", moon, ring }, i) {
  const a = (angle * Math.PI) / 180;
  const x = SOLAR_SUN.x + orbit * Math.cos(a);
  const y = SOLAR_SUN.y + orbitY(orbit) * Math.sin(a);
  const ringPath = (sweep) => `<path d="M ${-r * 2.15} 0 A ${r * 2.15} ${r * 0.5} 0 0 ${sweep} ${r * 2.15} 0" fill="none" stroke="url(#sol-ring)" stroke-width="${r * 0.3}"/><path d="M ${-r * 1.75} 0 A ${r * 1.75} ${r * 0.4} 0 0 ${sweep} ${r * 1.75} 0" fill="none" stroke="#bfa46e" stroke-opacity="0.55" stroke-width="${r * 0.14}"/>`;
  return `
    <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
      ${ring ? `<g transform="rotate(-14)" opacity="0.9">${ringPath(1)}</g>` : ""}
      <clipPath id="sol-p${i}"><circle r="${r}"/></clipPath>
      <g clip-path="url(#sol-p${i})"><circle r="${r}" fill="${color}"/>${detail}<circle r="${r}" fill="url(#sol-shade)"/></g>
      ${ring ? `<g transform="rotate(-14)">${ringPath(0)}</g>` : ""}
      ${moon ? `<circle cx="${r + 5}" cy="${-r + 1}" r="1.7" fill="#d6d2cc"/><circle cx="${r + 5}" cy="${-r + 1}" r="1.7" fill="url(#sol-shade)"/>` : ""}
    </g>`;
}

/** 태양계: 왼쪽에서 빛나는 해와 비스듬한 궤도 위 여덟 행성. 행성은 해 쪽이 밝고 반대쪽이 어둡다 */
const solarCover = () => `
  <div class="cover cover--solar" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="sol-sun">
          <stop offset="0" stop-color="#fffdf0"/><stop offset="0.45" stop-color="#ffe27a"/>
          <stop offset="0.82" stop-color="#ffa62e"/><stop offset="1" stop-color="#ff7a1a"/>
        </radialGradient>
        <radialGradient id="sol-glow">
          <stop offset="0.42" stop-color="#ffb648" stop-opacity="0.6"/><stop offset="0.6" stop-color="#ff8a2a" stop-opacity="0.22"/>
          <stop offset="1" stop-color="#ff6a1a" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="sol-shade" cx="0.3" cy="0.42" r="0.85" fx="0.24" fy="0.36">
          <stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="0.3" stop-color="#fff" stop-opacity="0"/>
          <stop offset="0.5" stop-color="#000814" stop-opacity="0.4"/><stop offset="0.85" stop-color="#000814" stop-opacity="0.92"/>
        </radialGradient>
        <linearGradient id="sol-ring" x1="0" x2="1">
          <stop offset="0" stop-color="#f2e2b4" stop-opacity="0.95"/><stop offset="0.5" stop-color="#c9ad74" stop-opacity="0.8"/>
          <stop offset="1" stop-color="#7c6a48" stop-opacity="0.7"/>
        </linearGradient>
      </defs>
      ${coverStars(7, 70, [60, 360, 0, 190])}
      ${SOLAR_PLANETS.map(({ orbit }) => `<ellipse cx="${SOLAR_SUN.x}" cy="${SOLAR_SUN.y}" rx="${orbit}" ry="${orbitY(orbit)}" fill="none" stroke="#a8c4ff" stroke-opacity="0.16" stroke-width="0.8"/>`).join("")}
      <circle class="cover__glow" cx="${SOLAR_SUN.x}" cy="${SOLAR_SUN.y}" r="150" fill="url(#sol-glow)"/>
      <circle cx="${SOLAR_SUN.x}" cy="${SOLAR_SUN.y}" r="72" fill="url(#sol-sun)"/>
      ${SOLAR_PLANETS.map(solarPlanet).join("")}
    </svg>
  </div>`;

// 실제 별 자리(적경·적위)를 북쪽 하늘에 펼친 좌표. 국자 끝 두 별(두베·메라크)을 이어 5배 늘이면 북극성
const POLARIS = [176, 70];
const DIPPER = [[267.5, 52.1, 2.6], [284.7, 47.8, 2.3], [295.8, 73, 2.1], [284, 83, 1.7], [283.7, 101.9, 2.3], [281.7, 117, 2.2], [292.4, 136.9, 2.3]];
const DIPPER_LINES = [0, 1, 2, 3, 0, 3, 4, 5, 6];
const CASSIOPEIA = [[74.6, 60.6, 2.1], [68.5, 44.9, 2.3], [83.7, 41.5, 2.1], [86.6, 29.4, 1.8], [102, 24.5, 1.7]];

/** 별 하나: 은은한 빛무리 위에 밝은 알맹이 */
const brightStar = ([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r * 3.6}" fill="url(#str-star)"/><circle cx="${x}" cy="${y}" r="${r * 0.9}" fill="#fffaf0"/>`;

/** 북쪽 하늘: 북두칠성 국자 끝에서 이어진 길을 따라 빛나는 북극성, 그 아래 지평선이 북쪽이다. 하늘은 북극성을 가운데 두고 천천히 돈다 */
function starsCover() {
  const [px, py] = POLARIS;
  const constellation = (stars, order) => `<polyline points="${order.map((i) => stars[i].slice(0, 2).join(",")).join(" ")}" fill="none" stroke="#9fb8ff" stroke-opacity="0.4" stroke-width="1"/>`;
  const pine = (x, h) => `<path d="M ${x} ${170 - h} L ${x + h * 0.3} ${170 - h * 0.55} L ${x + h * 0.16} ${170 - h * 0.55} L ${x + h * 0.38} ${170 - h * 0.15} L ${x - h * 0.38} ${170 - h * 0.15} L ${x - h * 0.16} ${170 - h * 0.55} L ${x - h * 0.3} ${170 - h * 0.55} Z M ${x - 1.2} ${170 - h * 0.16} h 2.4 v ${h * 0.2} h -2.4 Z"/>`;
  return `
    <div class="cover cover--stars" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="str-star"><stop offset="0" stop-color="#fff6e0" stop-opacity="0.75"/><stop offset="0.35" stop-color="#cfdcff" stop-opacity="0.22"/><stop offset="1" stop-color="#cfdcff" stop-opacity="0"/></radialGradient>
          <radialGradient id="str-polaris"><stop offset="0" stop-color="#fffbe6"/><stop offset="0.18" stop-color="#ffe9a0" stop-opacity="0.8"/><stop offset="0.5" stop-color="#ffd36a" stop-opacity="0.2"/><stop offset="1" stop-color="#ffd36a" stop-opacity="0"/></radialGradient>
          <radialGradient id="str-milky"><stop offset="0" stop-color="#c8d4ff" stop-opacity="0.16"/><stop offset="0.5" stop-color="#b8c8ff" stop-opacity="0.07"/><stop offset="1" stop-color="#b8c8ff" stop-opacity="0"/></radialGradient>
          <linearGradient id="str-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2552"/><stop offset="1" stop-color="#0c1230"/></linearGradient>
          <linearGradient id="str-near" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0f26"/><stop offset="1" stop-color="#03050f"/></linearGradient>
          <radialGradient id="str-haze" cx="0.5" cy="1" r="0.7"><stop offset="0" stop-color="#5a5fa8" stop-opacity="0.45"/><stop offset="1" stop-color="#5a5fa8" stop-opacity="0"/></radialGradient>
        </defs>
        <rect x="0" y="80" width="360" height="110" fill="url(#str-haze)"/>
        <g class="cover__str-sky">
          <ellipse cx="84" cy="40" rx="190" ry="34" fill="url(#str-milky)" transform="rotate(-38 84 40)"/>
          ${coverStars(31, 110, [-60, 420, -60, 200])}
          ${constellation(DIPPER, DIPPER_LINES)}${constellation(CASSIOPEIA, [0, 1, 2, 3, 4])}
          <line class="cover__str-guide" x1="${DIPPER[1][0]}" y1="${DIPPER[1][1]}" x2="${px + 9}" y2="${py + 2}" stroke="#ffd34d" stroke-width="1.4" stroke-dasharray="4 4" stroke-linecap="round" opacity="0.85"/>
          ${DIPPER.map(brightStar).join("")}${CASSIOPEIA.map(brightStar).join("")}
        </g>
        <g class="cover__str-polaris">
          <circle cx="${px}" cy="${py}" r="22" fill="url(#str-polaris)"/>
          <path d="M ${px} ${py - 15} L ${px + 1.3} ${py - 1.3} L ${px + 15} ${py} L ${px + 1.3} ${py + 1.3} L ${px} ${py + 15} L ${px - 1.3} ${py + 1.3} L ${px - 15} ${py} L ${px - 1.3} ${py - 1.3} Z" fill="#fff6d0" opacity="0.9"/>
          <circle cx="${px}" cy="${py}" r="3.2" fill="#fffef6"/>
        </g>
        <text class="cover__str-name" x="${px}" y="${py + 30}" text-anchor="middle">북극성</text>
        <path d="M -10 158 Q 40 140 96 152 T 210 146 T 370 150 L 370 200 L -10 200 Z" fill="url(#str-far)"/>
        <path d="M -10 172 Q 70 160 150 170 Q 230 178 300 166 Q 340 160 370 166 L 370 200 L -10 200 Z" fill="url(#str-near)"/>
        <g fill="#03050f">${[[26, 26], [40, 18], [312, 30], [328, 22], [344, 16]].map(([x, h]) => pine(x, h)).join("")}</g>
        <line x1="${px}" y1="${py + 38}" x2="${px}" y2="166" stroke="#ffd34d" stroke-opacity="0.25" stroke-width="1" stroke-dasharray="2 4"/>
        <path d="M ${px} 165 l 5 7 h -10 z" fill="#ffd34d"/>
        <text class="cover__str-north" x="${px}" y="186" text-anchor="middle">북</text>
      </svg>
    </div>`;
}

/* ---------- 지구·달·해 (낮과 밤, 사계절, 일식과 월식, 밀물과 썰물이 함께 쓴다) ---------- */

/** 사진 지구: 무늬가 왼쪽에서 오른쪽으로 흘러 스스로 도는 모습. night 면 왼쪽(해 쪽)만 낮이고 오른쪽은 도시 불빛이 켜진 밤 */
function earth(p, { cx, cy, r, tilt = 0, night = false }) {
  const h = 2.2 * r; // 원보다 조금 크게 깔아 납작하게 늘어난 극지방은 가장자리 밖으로 뺀다
  const w = 2 * h;
  const strip = (file) => `<g class="cover__sp-spin" style="--sp-shift:${w}px">${[-w, 0].map((dx) => `<image href="${textureHref(file)}" x="${cx - h + dx}" y="${cy - h / 2}" width="${w}" height="${h}" preserveAspectRatio="none"/>`).join("")}</g>`;
  const tilted = (inner) => (tilt ? `<g transform="rotate(${-tilt} ${cx} ${cy})">${inner}</g>` : inner);
  const box = `x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}"`;
  return `
    <defs>
      <clipPath id="${p}clip"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
      <radialGradient id="${p}air"><stop offset="0.78" stop-color="#6fb4ff" stop-opacity="0.5"/><stop offset="1" stop-color="#6fb4ff" stop-opacity="0"/></radialGradient>
      <radialGradient id="${p}shade" cx="0.32" cy="0.44" r="0.95" fx="0.24" fy="0.38">
        <stop offset="0" stop-color="#fff8e0" stop-opacity="0.14"/><stop offset="0.35" stop-color="#fff" stop-opacity="0"/>
        <stop offset="0.7" stop-color="#000814" stop-opacity="0.22"/><stop offset="1" stop-color="#000814" stop-opacity="0.75"/>
      </radialGradient>
      <linearGradient id="${p}rim" x1="0" x2="1"><stop offset="0" stop-color="#d4ecff"/><stop offset="0.45" stop-color="#6fb4ff" stop-opacity="0.4"/><stop offset="0.7" stop-color="#6fb4ff" stop-opacity="0"/></linearGradient>
      ${night ? `
      <linearGradient id="${p}dusk" x1="0" x2="1"><stop offset="0.4" stop-color="#020514" stop-opacity="0"/><stop offset="0.52" stop-color="#020514" stop-opacity="0.6"/><stop offset="0.64" stop-color="#020514" stop-opacity="0.92"/></linearGradient>
      <linearGradient id="${p}lit" x1="0" x2="1"><stop offset="0.46" stop-color="#000"/><stop offset="0.72" stop-color="#fff"/></linearGradient>
      <mask id="${p}lights"><rect ${box} fill="url(#${p}lit)"/></mask>` : ""}
    </defs>
    <circle cx="${cx - r * 0.05}" cy="${cy}" r="${r * 1.22}" fill="url(#${p}air)"/>
    <g clip-path="url(#${p}clip)">
      <rect ${box} fill="#123a78"/>
      ${tilted(strip("earth-day.webp"))}
      <rect ${box} fill="#3f93ea" opacity="0.32" style="mix-blend-mode:screen"/>
      ${night ? `<rect ${box} fill="url(#${p}dusk)"/><g mask="url(#${p}lights)">${tilted(strip("earth-night.webp"))}</g>` : ""}
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${p}shade)"/>
    </g>
    <circle cx="${cx}" cy="${cy}" r="${r + 0.4}" fill="none" stroke="url(#${p}rim)" stroke-width="1.6"/>`;
}

/** 사진 달: 왼쪽(해 쪽)이 밝다. earth() 의 그늘 그라데이션을 같이 쓴다 */
const moon = (p, cx, cy, r) => `
  <clipPath id="${p}moon"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
  <g clip-path="url(#${p}moon)">
    <image href="${textureHref("moon.webp")}" x="${cx - 2 * r}" y="${cy - r}" width="${4 * r}" height="${2 * r}" preserveAspectRatio="none"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${p}shade)"/>
  </g>`;

/** 왼쪽 끝에 반쯤 걸린 해와 은은한 빛무리 */
const sun = (p, cx, cy, r) => `
  <defs>
    <radialGradient id="${p}sun">
      <stop offset="0" stop-color="#fffdf0"/><stop offset="0.45" stop-color="#ffe27a"/>
      <stop offset="0.82" stop-color="#ffa62e"/><stop offset="1" stop-color="#ff7a1a"/>
    </radialGradient>
    <radialGradient id="${p}glow">
      <stop offset="0.42" stop-color="#ffb648" stop-opacity="0.6"/><stop offset="0.6" stop-color="#ff8a2a" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#ff6a1a" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <circle class="cover__sp-glow" cx="${cx}" cy="${cy}" r="${r * 2}" fill="url(#${p}glow)"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${p}sun)"/>`;

/** 해에서 오는 빛줄기: [x1, y1, x2, y2] 마다 점선이 앞으로 흐른다 */
const rays = (lines, color = "#ffd98a") =>
  `<g class="cover__sp-rays" stroke="${color}" stroke-width="1.4" stroke-dasharray="6 10" stroke-linecap="round" opacity="0.6">${lines
    .map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`)
    .join("")}</g>`;

/** 지구 왼쪽 가장자리까지 오는 빛줄기 */
const raysToEarth = (x1, cx, cy, r, ys) => rays(ys.map((y) => [x1, y, (cx - Math.sqrt(r * r - (y - cy) ** 2) - 5).toFixed(1), y]));

const label = (x, y, text, color = "#e8eeff") => `<text class="cover__sp-label" x="${x}" y="${y}" text-anchor="middle" fill="${color}">${text}</text>`;

const SPACE_SCENES = {
  // 낮과 밤: 해를 보는 쪽은 낮, 반대쪽은 도시 불빛이 켜진 밤
  day: (p) => `
    ${sun(p, -40, 95, 78)}
    ${raysToEarth(48, 228, 95, 62, [52, 74, 95, 116, 138])}
    ${earth(p, { cx: 228, cy: 95, r: 62, night: true })}
    ${label(194, 24, "낮", "#ffd98a")}${label(262, 24, "밤", "#a8bfff")}`,
  // 사계절: 자전축이 23.5도 기운 지구 (북극이 해 쪽으로 기운 북반구 여름)
  season: (p) => `
    ${sun(p, -40, 95, 78)}
    ${raysToEarth(48, 228, 95, 54, [62, 80, 98, 116, 132])}
    ${earth(p, { cx: 228, cy: 95, r: 54, tilt: 23.5, night: true })}
    <line x1="228" y1="18" x2="228" y2="38" stroke="#c8d8ff" stroke-opacity="0.6" stroke-dasharray="2 3"/>
    <g transform="rotate(-23.5 228 95)" stroke="#ffe7a0" stroke-width="2" stroke-linecap="round">
      <line x1="228" y1="20" x2="228" y2="40"/><line x1="228" y1="150" x2="228" y2="168"/>
    </g>
    <path d="M 228 28 A 67 67 0 0 0 201.3 33.6" fill="none" stroke="#ffe7a0" stroke-width="1.2"/>
    <text class="cover__sp-label" x="236" y="30" fill="#ffe7a0">23.5°</text>`,
  // 일식: 해-달-지구가 한 줄. 달이 가린 빛 대신 달 그림자가 지구에 닿는다
  eclipse: (p) => `
    ${sun(p, -36, 95, 74)}
    ${rays([[46, 62, 236, 62], [46, 76, 236, 76], [46, 89, 154, 89], [46, 101, 154, 101], [46, 114, 236, 114], [46, 128, 236, 128]])}
    <defs><linearGradient id="${p}umbra" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity="0.75"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></linearGradient></defs>
    <path d="M 170 82 L 244 64 L 244 126 L 170 108 Z" fill="#000" opacity="0.22"/>
    <path d="M 170 82 L 244 92.5 L 244 97.5 L 170 108 Z" fill="url(#${p}umbra)"/>
    ${earth(p, { cx: 292, cy: 95, r: 50, night: true })}
    <ellipse cx="246" cy="95" rx="9" ry="26" fill="#000" opacity="0.28"/><ellipse cx="244" cy="95" rx="4" ry="7" fill="#000" opacity="0.7"/>
    ${moon(p, 168, 95, 13)}
    <text class="cover__sp-label cover__sp-sunlabel" x="20" y="100" text-anchor="middle">해</text>${label(168, 128, "달")}${label(292, 166, "지구")}`,
  // 밀물과 썰물: 달이 당겨 바닷물이 달 쪽과 그 반대쪽으로 부풀어 오른다
  tide: (p) => `
    <defs><radialGradient id="${p}sea"><stop offset="0.62" stop-color="#2e8fe0" stop-opacity="0.5"/><stop offset="0.9" stop-color="#5fc4ff" stop-opacity="0.7"/><stop offset="1" stop-color="#a8e2ff" stop-opacity="0.85"/></radialGradient></defs>
    <ellipse class="cover__sp-tide" cx="150" cy="95" rx="80" ry="57" fill="url(#${p}sea)" stroke="#bfe8ff" stroke-opacity="0.7"/>
    ${earth(p, { cx: 150, cy: 95, r: 52 })}
    ${rays([[240, 95, 280, 95]], "#bfe8ff")}
    ${moon(p, 308, 95, 22)}
    ${label(232, 66, "밀물", "#bfe8ff")}${label(68, 66, "밀물", "#bfe8ff")}${label(150, 28, "썰물", "#e8eeff")}${label(308, 134, "달")}`,
};

/** 지구와 해·달: 실제 사진 지구가 돈다. 낮과 밤 · 사계절(tilt) · 일식(sun+moon) · 밀물과 썰물(moon) 을 그린다 */
function spaceCover(cover) {
  const scene = cover.tilt ? "season" : cover.sun && cover.moon ? "eclipse" : cover.sun ? "day" : "tide";
  return `
    <div class="cover cover--space" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        ${coverStars(scene.length * 7 + 3, 60)}
        ${SPACE_SCENES[scene](`sp${scene}-`)}
      </svg>
    </div>`;
}

/* ---- 오로라: 눈 덮인 호숫가 위로 초록·빨강 커튼이 일렁인다 ---- */

/** 커튼 하나: 아래 가장자리가 물결치는 선을 따라 세로 빛줄기(광선)를 촘촘히 세운다.
   bottom(x) 는 커튼 아래 가장자리 높이, top(x) 는 빛이 닿는 높이. 빛줄기 세 무리는 서로 다른 박자로 깜박인다 */
function auroraCurtain({ seed, from, to, bottom, top, gradient, width = 2.6 }) {
  const phase = seed;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const rays = [[], [], []];
  for (let x = from; x <= to; x += width * 0.8) {
    const y = bottom(x);
    const h = (y - top(x)) * (0.75 + random() * 0.4);
    const fade = Math.min(1, (x - from) / 30, (to - x) / 30);
    const fold = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(x / 21 + phase)) ** 2; // 커튼 주름: 밝은 곳과 어두운 틈
    const o = (0.3 + random() * 0.7) * fade * fold;
    rays[Math.floor(random() * 3)].push(`<rect x="${x.toFixed(1)}" y="${(y - h).toFixed(1)}" width="${(width * (0.6 + random() * 0.8)).toFixed(1)}" height="${h.toFixed(1)}" opacity="${o.toFixed(2)}"/>`);
  }
  return rays.map((group, i) => `<g class="cover__aur-rays cover__aur-rays--${i}" fill="url(#${gradient})">${group.join("")}</g>`).join("");
}

function auroraCover() {
  const front = auroraCurtain({
    seed: 11,
    from: -10,
    to: 370,
    bottom: (x) => 113 - 44 * ((x - 196) / 200) ** 2 + 3.5 * Math.sin(x / 11),
    top: (x) => 113 - 44 * ((x - 196) / 200) ** 2 - 78 - 14 * Math.sin(x / 37),
    gradient: "aur-ray",
  });
  const back = auroraCurtain({
    seed: 29,
    from: 30,
    to: 345,
    bottom: (x) => 64 + 9 * Math.sin(x / 52 + 2) + 2.5 * Math.sin(x / 8),
    top: (x) => 6 + 6 * Math.sin(x / 47),
    gradient: "aur-ray-high",
    width: 2.2,
  });
  const pine = (x, y, s) =>
    `<path d="M ${x} ${y - 30 * s} L ${x - 5 * s} ${y - 18 * s} L ${x - 2.5 * s} ${y - 18 * s} L ${x - 8 * s} ${y - 8 * s} L ${x - 3 * s} ${y - 8 * s} L ${x - 10 * s} ${y} L ${x + 10 * s} ${y} L ${x + 3 * s} ${y - 8 * s} L ${x + 8 * s} ${y - 8 * s} L ${x + 2.5 * s} ${y - 18 * s} L ${x + 5 * s} ${y - 18 * s} Z"/>`;
  return `
  <div class="cover cover--aurora" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="aur-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#02040f"/><stop offset="0.45" stop-color="#06122a"/><stop offset="0.68" stop-color="#0b2a38"/><stop offset="0.72" stop-color="#0e3a3c"/>
        </linearGradient>
        <linearGradient id="aur-ray" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stop-color="#d9a8ff" stop-opacity="0.75"/><stop offset="0.025" stop-color="#f2fff7"/><stop offset="0.1" stop-color="#5dffab"/>
          <stop offset="0.4" stop-color="#1fd889" stop-opacity="0.55"/><stop offset="0.66" stop-color="#1a8a78" stop-opacity="0.2"/>
          <stop offset="0.84" stop-color="#d23a78" stop-opacity="0.32"/><stop offset="1" stop-color="#ff4a6e" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="aur-ray-high" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stop-color="#8dffc2" stop-opacity="0.7"/><stop offset="0.3" stop-color="#2bc98a" stop-opacity="0.32"/>
          <stop offset="0.62" stop-color="#c0306c" stop-opacity="0.38"/><stop offset="1" stop-color="#ff4d6d" stop-opacity="0"/>
        </linearGradient>
        <radialGradient id="aur-haze" cx="0.5" cy="1" r="0.75">
          <stop offset="0" stop-color="#2dff9c" stop-opacity="0.35"/><stop offset="1" stop-color="#2dff9c" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="aur-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#0d2b33"/><stop offset="1" stop-color="#061219"/>
        </linearGradient>
        <linearGradient id="aur-snow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#9fd8c8"/><stop offset="0.5" stop-color="#6c93a8"/><stop offset="1" stop-color="#2b3d5a"/>
        </linearGradient>
        <filter id="aur-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.2"/></filter>
        <filter id="aur-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.1"/></filter>
        <clipPath id="aur-lake-clip"><path d="M 0 129 L 360 129 L 360 164 Q 300 170 180 166 Q 60 163 0 168 Z"/></clipPath>
      </defs>
      <rect width="360" height="130" fill="url(#aur-sky)"/>
      ${coverStars(37, 80, [0, 360, 0, 120])}
      <ellipse cx="190" cy="130" rx="210" ry="62" fill="url(#aur-haze)"/>
      <g id="aur-sky-lights" class="cover__aur-sway">
        <g opacity="0.75">${back}</g>
        <g filter="url(#aur-soft)" opacity="0.55">${front}</g>
        ${front}
      </g>
      <path d="M -10 130 L -10 104 L 14 96 L 30 106 L 52 92 L 74 108 L 96 104 L 118 120 L 150 124 L 196 127 L 240 122 L 262 110 L 284 116 L 306 98 L 326 108 L 346 100 L 370 110 L 370 130 Z" fill="#081120"/>
      <path d="M 52 92 L 61 98 L 55 97 L 50 100 L 45 97 Z M 14 96 L 21 101 L 15 100 L 10 102 Z M 306 98 L 315 104 L 309 103 L 303 106 L 299 103 Z" fill="#8fd9c0" opacity="0.5"/>
      <rect y="129" width="360" height="40" fill="url(#aur-lake)"/>
      <g clip-path="url(#aur-lake-clip)">
        <g transform="translate(0 258) scale(1 -1)" opacity="0.5" filter="url(#aur-blur)"><use href="#aur-sky-lights"/></g>
        <path d="M 0 131 L 360 131" stroke="#bfffe0" stroke-opacity="0.3" stroke-width="0.8"/>
      </g>
      <path d="M -10 168 Q 60 162 130 166 Q 220 171 300 163 Q 340 160 370 164 L 370 200 L -10 200 Z" fill="url(#aur-snow)"/>
      <g fill="#040a12">
        ${[[14, 172, 1.35], [36, 170, 0.95], [-4, 174, 1.6], [54, 168, 0.6]].map(([x, y, k]) => pine(x, y, k)).join("")}
        ${[[330, 169, 1.35], [350, 172, 1.1], [311, 166, 0.8], [296, 164, 0.55]].map(([x, y, k]) => pine(x, y, k)).join("")}
      </g>
    </svg>
  </div>`;
}

/* ---- 달 구덩이: 낮은 햇빛에 긴 그림자가 진 달 들판 한가운데에 돌이 부딪쳐 번쩍이고 흙이 원뿔처럼 튀어 오른다 ---- */

const CRT_HERO = { cx: 186, cy: 142, rx: 52 };
// 멀리 있는 구덩이일수록 비스듬히 보여 납작하다
const crtSquash = (cy) => 0.2 + (0.32 * (cy - 98)) / 92;
const crtRandom = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

/** 구덩이 하나: 해가 왼쪽에서 낮게 비춰 왼쪽 안벽은 그늘, 오른쪽 안벽은 밝고, 오른쪽 둑 너머로 그림자가 길게 진다 */
function crtCrater([cx, cy, rx], i) {
  const ry = rx * crtSquash(cy);
  return `
    <ellipse cx="${cx + rx * 0.55}" cy="${cy + ry * 0.1}" rx="${rx * 1.2}" ry="${ry * 0.95}" fill="#050608" opacity="0.32"/>
    <ellipse cx="${cx - rx * 0.05}" cy="${cy - ry * 0.1}" rx="${rx * 1.12}" ry="${ry * 1.22}" fill="url(#crt-rim)"/>
    <clipPath id="crt-bowl${i}"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/></clipPath>
    <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#crt-bowl)"/>
    <ellipse clip-path="url(#crt-bowl${i})" cx="${cx - rx * 0.86}" cy="${cy - ry * 0.12}" rx="${rx * 1.05}" ry="${ry * 1.1}" fill="#0c0d10" opacity="0.8"/>`;
}

/** 튀어 오른 흙 알갱이: 구덩이 둘레에서 비스듬히 벌어지는 원뿔(흙 커튼) 겉면에 흩어져 있다 */
function crtEjecta(top, count) {
  const random = crtRandom(7);
  const { cx, cy, rx } = CRT_HERO;
  const squash = crtSquash(cy);
  return Array.from({ length: count }, () => {
    const a = random() * Math.PI * 2;
    const t = random() ** 0.9;
    const r = rx * 0.96 + (top.rx - rx * 0.96) * t + (random() - 0.5) * 8;
    const x = cx + Math.cos(a) * r;
    const y = cy - (cy - top.y) * t + Math.sin(a) * r * squash;
    const front = Math.sin(a) > 0;
    const lit = Math.cos(a) < 0.3; // 해가 있는 왼쪽 알갱이가 더 밝다
    const o = (0.45 + 0.5 * (1 - t)) * (front ? 1 : 0.6);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.6 + random() * 1.2 * (1 - 0.4 * t)).toFixed(2)}" fill="${lit ? "#f6f1e6" : "#aaa59b"}" opacity="${o.toFixed(2)}"/>`;
  }).join("");
}

/** 밝은 줄무늬(광조): 둑에서 바깥으로 갈수록 가늘어지는 쐐기. 납작한 땅에 그리려고 세로로 눌러 놓는다 */
function crtRays(rx) {
  const random = crtRandom(19);
  return Array.from({ length: 16 }, (_, i) => {
    const a = ((i / 16) * 360 + random() * 16) * (Math.PI / 180);
    const len = rx * (1.8 + random() * (i % 3 ? 1.2 : 2.6));
    const w = 0.05 + random() * 0.05;
    const p = (r, da) => `${(Math.cos(a + da) * r).toFixed(1)} ${(Math.sin(a + da) * r).toFixed(1)}`;
    return `<path d="M ${p(rx * 1.05, -w)} L ${p(len, 0)} L ${p(rx * 1.05, w)} Z"/>`;
  }).join("");
}

function craterCover() {
  const { cx, cy, rx } = CRT_HERO;
  const ry = rx * crtSquash(cy);
  const top = { y: cy - 66, rx: rx * 1.9 };
  const veil = `M ${cx - rx * 0.96} ${cy} L ${cx - top.rx} ${top.y} L ${cx + top.rx} ${top.y} L ${cx + rx * 0.96} ${cy} A ${rx * 0.96} ${ry * 0.96} 0 0 1 ${cx - rx * 0.96} ${cy} Z`;
  const ground = "M -10 106 Q 180 90 370 106 L 370 200 L -10 200 Z";
  return `
  <div class="cover cover--crater" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="crt-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#010207"/><stop offset="1" stop-color="#060914"/>
        </linearGradient>
        <linearGradient id="crt-ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#5f5c58"/><stop offset="0.3" stop-color="#77736d"/><stop offset="1" stop-color="#3a3937"/>
        </linearGradient>
        <linearGradient id="crt-sunside" x1="0" x2="1">
          <stop offset="0" stop-color="#fff0d2" stop-opacity="0.32"/><stop offset="0.4" stop-color="#fff0d2" stop-opacity="0"/><stop offset="1" stop-color="#030406" stop-opacity="0.45"/>
        </linearGradient>
        <linearGradient id="crt-bowl" x1="0" x2="1">
          <stop offset="0" stop-color="#2a2927"/><stop offset="0.55" stop-color="#77726b"/><stop offset="1" stop-color="#ece6da"/>
        </linearGradient>
        <linearGradient id="crt-rim" x1="0" x2="1">
          <stop offset="0" stop-color="#d8d1c3"/><stop offset="0.45" stop-color="#8c877f"/><stop offset="1" stop-color="#4a4845"/>
        </linearGradient>
        <radialGradient id="crt-blanket">
          <stop offset="0.35" stop-color="#f3eee2" stop-opacity="0.62"/><stop offset="0.62" stop-color="#e6e0d2" stop-opacity="0.22"/><stop offset="1" stop-color="#e6e0d2" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="crt-ray-fade" cx="0" cy="0" r="${rx * 4.5}" gradientUnits="userSpaceOnUse">
          <stop offset="0.2" stop-color="#fff"/><stop offset="1" stop-color="#000"/>
        </radialGradient>
        <mask id="crt-ray-mask"><circle r="${rx * 5}" fill="url(#crt-ray-fade)"/></mask>
        <linearGradient id="crt-veil" x1="0" y1="${cy}" x2="0" y2="${top.y}" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#fbf5e8" stop-opacity="0.9"/><stop offset="0.4" stop-color="#ddd6c8" stop-opacity="0.45"/><stop offset="1" stop-color="#ddd6c8" stop-opacity="0"/>
        </linearGradient>
        <radialGradient id="crt-flash">
          <stop offset="0" stop-color="#fffdf4"/><stop offset="0.16" stop-color="#fff3c4" stop-opacity="0.95"/>
          <stop offset="0.42" stop-color="#ffc56a" stop-opacity="0.38"/><stop offset="1" stop-color="#ff9a3a" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="crt-glow">
          <stop offset="0" stop-color="#ffd58a" stop-opacity="0.55"/><stop offset="1" stop-color="#ffb24a" stop-opacity="0"/>
        </radialGradient>
        <filter id="crt-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
        <filter id="crt-ray-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.6"/></filter>
        <clipPath id="crt-ground-clip"><path d="${ground}"/></clipPath>
      </defs>
      <rect width="360" height="190" fill="url(#crt-sky)"/>
      ${coverStars(53, 70, [0, 360, 0, 96])}
      ${earth("crt-e-", { cx: 300, cy: 40, r: 16 })}
      <text class="cover__crt-label" x="300" y="74" text-anchor="middle">지구</text>

      <path d="${ground}" fill="url(#crt-ground)"/>
      <g clip-path="url(#crt-ground-clip)">
        <g transform="translate(0 92) scale(1 0.32)" opacity="0.5">
          <image href="${textureHref("moon.webp")}" x="-200" y="0" width="760" height="320" preserveAspectRatio="none"/>
        </g>
        <path d="${ground}" fill="url(#crt-sunside)"/>
        ${[[300, 103, 9], [228, 99, 5], [52, 112, 22], [118, 105, 11], [262, 112, 18], [338, 125, 24], [30, 156, 26], [326, 174, 28], [100, 181, 14]].map(crtCrater).join("")}
        <ellipse cx="${cx}" cy="${cy}" rx="${rx * 2.2}" ry="${ry * 2.5}" fill="url(#crt-blanket)"/>
        <g transform="translate(${cx} ${cy}) scale(1 ${(ry / rx).toFixed(3)})" mask="url(#crt-ray-mask)" fill="#f1ece0" opacity="0.55" filter="url(#crt-ray-blur)">${crtRays(rx)}</g>
        <ellipse cx="${cx}" cy="${cy}" rx="${rx * 2.6}" ry="${ry * 2.4}" fill="url(#crt-glow)" class="cover__crt-glow"/>
      </g>

      <!-- 새 구덩이: 오른쪽 둑 그림자, 둑, 그늘진 왼쪽 안벽 -->
      <ellipse cx="${cx + rx * 0.5}" cy="${cy + 2}" rx="${rx * 1.15}" ry="${ry * 0.95}" fill="#050608" opacity="0.3"/>
      <ellipse cx="${cx - 2}" cy="${cy - 1.5}" rx="${rx * 1.1}" ry="${ry * 1.22}" fill="url(#crt-rim)"/>
      <clipPath id="crt-hero-bowl"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/></clipPath>
      <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#crt-bowl)"/>
      <ellipse clip-path="url(#crt-hero-bowl)" cx="${cx - rx * 0.8}" cy="${cy - 3}" rx="${rx}" ry="${ry * 1.1}" fill="#08090c" opacity="0.85"/>
      <ellipse clip-path="url(#crt-hero-bowl)" cx="${cx}" cy="${cy + 2}" rx="${rx * 0.9}" ry="${ry * 0.9}" fill="#ffd27a" opacity="0.3"/>

      <!-- 부딪친 순간: 번쩍이는 빛과 원뿔처럼 벌어지며 솟는 흙 커튼 -->
      <g class="cover__crt-plume">
        <path d="${veil}" fill="url(#crt-veil)" filter="url(#crt-soft)"/>
        <path d="M ${cx - rx * 0.96} ${cy} L ${cx - top.rx} ${top.y} M ${cx + rx * 0.96} ${cy} L ${cx + top.rx} ${top.y}" stroke="url(#crt-veil)" stroke-width="2.4" filter="url(#crt-ray-blur)"/>
        <g class="cover__crt-grains">${crtEjecta(top, 220)}</g>
      </g>
      <circle class="cover__crt-flash" cx="${cx}" cy="${cy - 4}" r="40" fill="url(#crt-flash)"/>
    </svg>
  </div>`;
}

/** cover.kind → 표지 HTML */
export const covers = {
  phases: phasesCover,
  solar: solarCover,
  stars: starsCover,
  space: spaceCover,
  aurora: auroraCover,
  crater: craterCover,
};
