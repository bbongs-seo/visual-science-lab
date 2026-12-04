/* 「우주 호기심」 묶음 레슨들의 카드 표지 (SVG). 묶음 카드 표지는 묶음 안 첫 레슨의 표지를 쓴다 */

import { coverStars, textureHref } from "./shared.js";
import "../../styles/covers/cosmos.css";

/** 크레이터: 바깥 둔덕은 밝고 안쪽은 어둡다(빛이 왼쪽 위에서 온다) */
const crater = ([x, y, rx]) => `
  <ellipse cx="${x + 1}" cy="${y + 0.6}" rx="${rx + 2}" ry="${rx * 0.24 + 1}" fill="#e6e2da" opacity="0.55"/>
  <ellipse cx="${x - 0.6}" cy="${y - 0.3}" rx="${rx}" ry="${rx * 0.24}" fill="#5c5955" opacity="0.75"/>`;

/** 우주 점프: 달 위에서 두 팔을 들고 높이 뛰어오른 우주인, 하늘에 뜬 지구 */
const jumpCover = () => `
  <div class="cover cover--jump" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="jmp-shade" cx="0.32" cy="0.36" r="0.85" fx="0.26" fy="0.3">
          <stop offset="0" stop-color="#fff" stop-opacity="0.25"/><stop offset="0.35" stop-color="#fff" stop-opacity="0"/>
          <stop offset="0.66" stop-color="#000814" stop-opacity="0.3"/><stop offset="0.95" stop-color="#000814" stop-opacity="0.9"/>
        </radialGradient>
        <radialGradient id="jmp-air"><stop offset="0.7" stop-color="#6fb4ff" stop-opacity="0.45"/><stop offset="1" stop-color="#6fb4ff" stop-opacity="0"/></radialGradient>
        <clipPath id="jmp-earth"><circle cx="300" cy="44" r="22"/></clipPath>
        <linearGradient id="jmp-ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#cfccc5"/><stop offset="0.5" stop-color="#9c9891"/><stop offset="1" stop-color="#5f5c58"/>
        </linearGradient>
        <linearGradient id="jmp-suit" x1="0" x2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#e8ebf2"/><stop offset="1" stop-color="#b9c0cf"/></linearGradient>
        <linearGradient id="jmp-visor" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe7a0"/><stop offset="0.45" stop-color="#e59a2e"/><stop offset="1" stop-color="#6a3410"/></linearGradient>
      </defs>
      ${coverStars(11, 55, [0, 360, 0, 135])}
      <circle cx="300" cy="44" r="32" fill="url(#jmp-air)"/>
      <image href="${textureHref("earth-day.webp")}" x="234" y="22" width="88" height="44" preserveAspectRatio="none" clip-path="url(#jmp-earth)"/>
      <circle cx="300" cy="44" r="22" fill="url(#jmp-shade)"/>
      <circle cx="300" cy="44" r="22.4" fill="none" stroke="#9fd0ff" stroke-opacity="0.55" stroke-width="1.2"/>
      <path d="M -10 152 Q 180 126 370 152 L 370 200 L -10 200 Z" fill="url(#jmp-ground)"/>
      <path d="M -10 152 Q 180 126 370 152" fill="none" stroke="#f4f1ea" stroke-opacity="0.55" stroke-width="1.2"/>
      ${[[60, 168, 20], [292, 158, 14], [236, 181, 28], [118, 150, 7], [24, 182, 10], [338, 176, 9]].map(crater).join("")}
      <g fill="#b8b4ad">${[[150, 171, 2.4], [214, 166, 1.6], [96, 176, 1.8], [262, 172, 2.2]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r * 1.4}" ry="${r}"/>`).join("")}</g>
      <ellipse class="cover__jump-shadow" cx="180" cy="166" rx="20" ry="4.5" fill="#000" opacity="0.35"/>
      <g class="cover__dust" fill="#dcd8d0">${[[164, 163, 2.4], [158, 159, 1.6], [196, 162, 2.2], [203, 158, 1.4], [172, 160, 1.2], [189, 160, 1.5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("")}</g>
      <g class="cover__jumper">
        <g transform="translate(180 100) scale(1.3)">
          <rect x="-15" y="-25" width="30" height="22" rx="5" fill="#c4cad8"/>
          <g fill="none" stroke-linecap="round" stroke-linejoin="round">
            <path d="M -6 0 L -12 13 L -8 25" stroke="#c9cfdc" stroke-width="9.5"/>
            <path d="M 6 0 L 12 13 L 8 25" stroke="#c9cfdc" stroke-width="9.5"/>
            <path d="M -6 0 L -12 13 L -8 25" stroke="url(#jmp-suit)" stroke-width="8"/>
            <path d="M 6 0 L 12 13 L 8 25" stroke="url(#jmp-suit)" stroke-width="8"/>
            <path d="M -10 -21 L -21 -31 L -24 -44" stroke="#c9cfdc" stroke-width="8"/>
            <path d="M 10 -21 L 21 -31 L 24 -44" stroke="#c9cfdc" stroke-width="8"/>
            <path d="M -10 -21 L -21 -31 L -24 -44" stroke="url(#jmp-suit)" stroke-width="6.6"/>
            <path d="M 10 -21 L 21 -31 L 24 -44" stroke="url(#jmp-suit)" stroke-width="6.6"/>
          </g>
          <rect x="-12.5" y="24" width="10" height="6" rx="2.5" fill="#7d8494"/>
          <rect x="3" y="24" width="10" height="6" rx="2.5" fill="#7d8494"/>
          <circle cx="-24" cy="-46" r="3.8" fill="#9aa2b4"/><circle cx="24" cy="-46" r="3.8" fill="#9aa2b4"/>
          <rect x="-12" y="-26" width="24" height="29" rx="9" fill="url(#jmp-suit)"/>
          <rect x="-6" y="-17" width="12" height="8" rx="2" fill="#d5dae5"/>
          <circle cx="-2.6" cy="-13" r="1.5" fill="#e2553e"/><circle cx="2.6" cy="-13" r="1.5" fill="#3d7fe0"/>
          <rect x="-12" y="-2" width="24" height="3" rx="1.5" fill="#aab2c2"/>
          <circle cx="0" cy="-37" r="12.5" fill="url(#jmp-suit)"/>
          <ellipse cx="1" cy="-36" rx="9" ry="7.4" fill="url(#jmp-visor)"/>
          <ellipse cx="-2.6" cy="-38.6" rx="3.2" ry="1.8" fill="#fff" opacity="0.7" transform="rotate(-20 -2.6 -38.6)"/>
        </g>
      </g>
    </svg>
  </div>`;

/** 왼쪽 위에서 빛을 받는 둥근 천체의 명암. 여러 표지가 함께 쓴다 */
const shadeStops = (dark = 0.9) => `
  <stop offset="0" stop-color="#fff" stop-opacity="0.28"/><stop offset="0.34" stop-color="#fff" stop-opacity="0"/>
  <stop offset="0.62" stop-color="#000814" stop-opacity="0.32"/><stop offset="0.96" stop-color="#000814" stop-opacity="${dark}"/>`;

const ORB = { x: 180, y: 98, earth: 56, cannon: 80, tilt: 10 };

/** 대포알의 길: 지구 중심을 원점으로, 원궤도 빠르기를 1로 둔 단위에서 중력만 받으며 날아간다. 땅에 닿으면 멈춘다 */
function orbitPath(speed) {
  const a = (ORB.tilt * Math.PI) / 180;
  let [x, y, vx, vy] = [Math.sin(a), -Math.cos(a), Math.cos(a) * speed, Math.sin(a) * speed];
  const points = [];
  const dt = 0.01;
  while (points.length < 2000) {
    points.push([ORB.x + x * ORB.cannon, ORB.y + y * ORB.cannon]);
    const d = Math.hypot(x, y);
    if (d < ORB.earth / ORB.cannon) break;
    vx -= (x / d ** 3) * dt;
    vy -= (y / d ** 3) * dt;
    x += vx * dt;
    y += vy * dt;
  }
  return { d: `M ${points.filter((_, i) => i % 4 === 0).concat([points.at(-1)]).map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join(" L ")}`, end: points.at(-1) };
}

/** 뉴턴의 대포: 산꼭대기 대포가 점점 빠르게 쏠수록 대포알이 더 멀리 떨어지다가, 마지막엔 지구를 한 바퀴 돈다 */
function orbitCover() {
  const shots = [0.5, 0.7, 0.85].map(orbitPath);
  const start = shots[0].d.split(" L ")[0].slice(2);
  const tail = (deg) => [ORB.x + ORB.cannon * Math.sin((deg * Math.PI) / 180), ORB.y - ORB.cannon * Math.cos((deg * Math.PI) / 180)].map((v) => v.toFixed(1)).join(" ");
  return `
  <div class="cover cover--orbit" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="orb-shade" cx="0.32" cy="0.34" r="0.85" fx="0.26" fy="0.28">${shadeStops(0.88)}</radialGradient>
        <radialGradient id="orb-air"><stop offset="0.76" stop-color="#6fb4ff" stop-opacity="0.5"/><stop offset="1" stop-color="#6fb4ff" stop-opacity="0"/></radialGradient>
        <clipPath id="orb-earth"><circle cx="${ORB.x}" cy="${ORB.y}" r="${ORB.earth}"/></clipPath>
        <linearGradient id="orb-rock" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b48a5e"/><stop offset="0.55" stop-color="#7a5636"/><stop offset="1" stop-color="#3f2b1a"/></linearGradient>
        <linearGradient id="orb-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e4e9f2"/><stop offset="0.45" stop-color="#8a93a6"/><stop offset="1" stop-color="#3b4252"/></linearGradient>
        <radialGradient id="orb-ball" cx="0.35" cy="0.35" r="0.7"><stop offset="0" stop-color="#fffbe6"/><stop offset="0.5" stop-color="#ffd34d"/><stop offset="1" stop-color="#c77a12"/></radialGradient>
        <linearGradient id="orb-tail" gradientUnits="userSpaceOnUse" x1="${tail(-60).split(" ")[0]}" y1="0" x2="${start.split(" ")[0]}" y2="0">
          <stop offset="0" stop-color="#ffd34d" stop-opacity="0"/><stop offset="1" stop-color="#ffe9a0" stop-opacity="0.95"/>
        </linearGradient>
      </defs>
      ${coverStars(23, 60)}
      <circle cx="${ORB.x}" cy="${ORB.y}" r="${ORB.cannon}" fill="none" stroke="#ffd34d" stroke-opacity="0.55" stroke-width="1.4" stroke-dasharray="3 6"/>
      <circle cx="${ORB.x}" cy="${ORB.y}" r="${ORB.earth + 12}" fill="url(#orb-air)"/>
      <path d="M 140 62 L 155 40 L 163 36 L 174 23 L 184 31 L 192 33 L 220 62 Z" fill="#4a321e"/>
      <path d="M 140 62 L 155 40 L 163 36 L 174 23 L 179 38 L 172 62 Z" fill="url(#orb-rock)"/>
      <path d="M 167 31 L 174 23 L 182 29.5 L 178 29 L 175 32 L 171 30 Z" fill="#f4f1ea"/>
      <image href="${textureHref("earth-day.webp")}" x="${ORB.x - ORB.earth * 2.4}" y="${ORB.y - ORB.earth}" width="${ORB.earth * 4}" height="${ORB.earth * 2}" preserveAspectRatio="none" clip-path="url(#orb-earth)"/>
      <circle cx="${ORB.x}" cy="${ORB.y}" r="${ORB.earth}" fill="url(#orb-shade)"/>
      <circle cx="${ORB.x}" cy="${ORB.y}" r="${ORB.earth + 0.4}" fill="none" stroke="#9fd0ff" stroke-opacity="0.5" stroke-width="1.2"/>
      ${shots.map(({ d, end }, i) => `
        <path d="${d}" fill="none" stroke="${["#ff7a4a", "#ff9a52", "#ffbf5a"][i]}" stroke-width="2" stroke-linecap="round" stroke-dasharray="5 3"/>
        <circle cx="${end[0].toFixed(1)}" cy="${end[1].toFixed(1)}" r="3" fill="#3a2a1a" stroke="#ffcf7a" stroke-width="1.2"/>`).join("")}
      <g transform="translate(174.4 20.6) rotate(10)">
        <rect x="-6" y="-9" width="24" height="7.6" rx="3.2" fill="url(#orb-metal)" stroke="#2a303c" stroke-width="0.8"/>
        <rect x="15" y="-9.8" width="4.4" height="9.2" rx="1.6" fill="#5b6578" stroke="#2a303c" stroke-width="0.8"/>
        <circle cx="-3" cy="0" r="5" fill="#a0703e" stroke="#4a2a12" stroke-width="1.4"/>
        <circle cx="-3" cy="0" r="1.4" fill="#4a2a12"/>
      </g>
      <g class="cover__orb-ball">
        <path d="M ${tail(-60)} A ${ORB.cannon} ${ORB.cannon} 0 0 1 ${start}" fill="none" stroke="url(#orb-tail)" stroke-width="3.4" stroke-linecap="round"/>
        <circle cx="${start.split(" ")[0]}" cy="${start.split(" ")[1]}" r="4.6" fill="url(#orb-ball)"/>
      </g>
    </svg>
  </div>`;
}

const LIGHT_Y = 98;

/** 빛의 여행: 지구를 떠난 빛이 달(1.3초), 해(8분)를 지나 먼 은하(250만 년)까지 날아간다 */
function lightCover() {
  const stop = (x, label, color) => `
    <line x1="${x}" y1="${LIGHT_Y + 8}" x2="${x}" y2="146" stroke="${color}" stroke-opacity="0.5" stroke-dasharray="2 3"/>
    <rect x="${x - label.length * 5 - 8}" y="146" width="${label.length * 10 + 16}" height="22" rx="11" fill="#0b1236" fill-opacity="0.8" stroke="${color}" stroke-opacity="0.7"/>
    <text x="${x}" y="162" text-anchor="middle" fill="${color}">${label}</text>`;
  const arm = (turn) => {
    const pts = Array.from({ length: 26 }, (_, i) => {
      const t = i / 25;
      const a = turn + t * 4.2;
      const r = 3 + t * 30;
      return `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a) * 0.42).toFixed(1)}`;
    });
    return `M ${pts.join(" L ")}`;
  };
  return `
  <div class="cover cover--light" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="lgt-shade" cx="0.32" cy="0.36" r="0.85" fx="0.26" fy="0.3">${shadeStops()}</radialGradient>
        <clipPath id="lgt-earth"><circle cx="48" cy="${LIGHT_Y}" r="24"/></clipPath>
        <clipPath id="lgt-moon"><circle cx="96" cy="${LIGHT_Y - 22}" r="9"/></clipPath>
        <radialGradient id="lgt-air"><stop offset="0.72" stop-color="#6fb4ff" stop-opacity="0.5"/><stop offset="1" stop-color="#6fb4ff" stop-opacity="0"/></radialGradient>
        <radialGradient id="lgt-sun"><stop offset="0" stop-color="#fffdf0"/><stop offset="0.5" stop-color="#ffe27a"/><stop offset="1" stop-color="#ff9a2a"/></radialGradient>
        <radialGradient id="lgt-glow"><stop offset="0.3" stop-color="#ffb648" stop-opacity="0.55"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient>
        <radialGradient id="lgt-core"><stop offset="0" stop-color="#fff8e8"/><stop offset="0.35" stop-color="#ffe6c0" stop-opacity="0.8"/><stop offset="1" stop-color="#b8a0ff" stop-opacity="0"/></radialGradient>
        <linearGradient id="lgt-beam" gradientUnits="userSpaceOnUse" x1="72" y1="0" x2="300" y2="0">
          <stop offset="0" stop-color="#bfe4ff" stop-opacity="0.9"/><stop offset="1" stop-color="#d9c8ff" stop-opacity="0.25"/>
        </linearGradient>
        <linearGradient id="lgt-streak" x1="0" x2="1"><stop offset="0" stop-color="#fff6c8" stop-opacity="0"/><stop offset="1" stop-color="#fffbe8"/></linearGradient>
      </defs>
      ${coverStars(41, 70)}
      <g transform="translate(300 ${LIGHT_Y - 8}) rotate(-18) scale(1.15)">
        <ellipse rx="40" ry="17" fill="url(#lgt-core)" opacity="0.5"/>
        <g fill="none" stroke="#c9b8ff" stroke-linecap="round" class="cover__lgt-galaxy">
          <path d="${arm(0)}" stroke-width="5" stroke-opacity="0.18"/><path d="${arm(Math.PI)}" stroke-width="5" stroke-opacity="0.18"/>
          <path d="${arm(0)}" stroke-width="1.4" stroke-opacity="0.7"/><path d="${arm(Math.PI)}" stroke-width="1.4" stroke-opacity="0.7"/>
        </g>
        <ellipse rx="9" ry="5" fill="url(#lgt-core)"/>
      </g>
      <circle cx="200" cy="${LIGHT_Y - 6}" r="42" fill="url(#lgt-glow)"/>
      <circle cx="200" cy="${LIGHT_Y - 6}" r="19" fill="url(#lgt-sun)"/>
      <rect x="72" y="${LIGHT_Y - 3.5}" width="228" height="7" rx="3.5" fill="url(#lgt-beam)" opacity="0.28"/>
      <line x1="72" y1="${LIGHT_Y}" x2="292" y2="${LIGHT_Y}" stroke="url(#lgt-beam)" stroke-width="1.4" stroke-dasharray="6 5" class="cover__lgt-beam"/>
      <circle cx="48" cy="${LIGHT_Y}" r="32" fill="url(#lgt-air)"/>
      <image href="${textureHref("earth-day.webp")}" x="-12" y="${LIGHT_Y - 24}" width="96" height="48" preserveAspectRatio="none" clip-path="url(#lgt-earth)"/>
      <circle cx="48" cy="${LIGHT_Y}" r="24" fill="url(#lgt-shade)"/>
      <circle cx="48" cy="${LIGHT_Y}" r="24.4" fill="none" stroke="#9fd0ff" stroke-opacity="0.55" stroke-width="1.2"/>
      <image href="${textureHref("moon.webp")}" x="78" y="${LIGHT_Y - 31}" width="36" height="18" preserveAspectRatio="none" clip-path="url(#lgt-moon)"/>
      <circle cx="96" cy="${LIGHT_Y - 22}" r="9" fill="url(#lgt-shade)"/>
      <line x1="96" y1="${LIGHT_Y - 13}" x2="96" y2="${LIGHT_Y}" stroke="#d6d2cc" stroke-opacity="0.4" stroke-dasharray="2 2"/>
      ${stop(96, "1.3초", "#e6e2da")}${stop(200, "8분", "#ffd27a")}${stop(300, "250만 년", "#d4c4ff")}
      <g class="cover__lgt-photon">
        <rect x="-54" y="-2.6" width="54" height="5.2" rx="2.6" fill="url(#lgt-streak)"/>
        <circle r="10" fill="#fff6c8" opacity="0.3"/><circle r="4" fill="#fffef5"/>
      </g>
    </svg>
  </div>`;
}

const BH = { x: 180, y: 94, r: 27 };

/** 블랙홀: 빛도 못 빠져나오는 검은 그림자, 그 앞을 가로지르는 뜨거운 원반과 휘어 보이는 뒤쪽 원반, 빨려 드는 별빛 */
function blackholeCover() {
  const { x, y, r } = BH;
  const disk = (half, width, stroke, opacity, extra = "") =>
    `<path d="M ${x - 122} ${y} A 122 14 0 0 ${half} ${x + 122} ${y}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linecap="round" ${extra}/>`;
  // 원반 뒤쪽이 중력에 휘어 그림자 위아래를 감싸 보이는 빛 띠. 안쪽이 가장 밝다
  const lens = (outer, inner, sweep) =>
    `<path d="M ${x - outer[0]} ${y} A ${outer[0]} ${outer[1]} 0 0 ${sweep} ${x + outer[0]} ${y} L ${x + inner} ${y} A ${inner} ${inner} 0 0 ${1 - sweep} ${x - inner} ${y} Z" fill="url(#bh-lens)"/>`;
  return `
    <div class="cover cover--blackhole" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="bh-halo" cx="${x}" cy="${y}" r="150" gradientUnits="userSpaceOnUse" gradientTransform="translate(0 ${y * 0.45}) scale(1 0.55)">
            <stop offset="0" stop-color="#ff9a3a" stop-opacity="0.45"/><stop offset="0.35" stop-color="#b2401a" stop-opacity="0.18"/><stop offset="1" stop-color="#2a0a20" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="bh-disk" gradientUnits="userSpaceOnUse" x1="${x - 122}" y1="0" x2="${x + 122}" y2="0">
            <stop offset="0" stop-color="#ff7a1a" stop-opacity="0"/><stop offset="0.22" stop-color="#ffd9a0"/><stop offset="0.42" stop-color="#fff4dc"/>
            <stop offset="0.7" stop-color="#ff9a3a"/><stop offset="1" stop-color="#a8300e" stop-opacity="0"/>
          </linearGradient>
          <radialGradient id="bh-lens" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="64">
            <stop offset="0.42" stop-color="#fffaf0"/><stop offset="0.5" stop-color="#ffe2a8"/><stop offset="0.64" stop-color="#ffa040" stop-opacity="0.8"/>
            <stop offset="0.82" stop-color="#d0501a" stop-opacity="0.3"/><stop offset="1" stop-color="#802010" stop-opacity="0"/>
          </radialGradient>
        </defs>
        ${coverStars(7, 80)}
        <ellipse cx="${x}" cy="${y}" rx="170" ry="80" fill="url(#bh-halo)"/>
        <g fill="none" stroke="#a9d4ff" stroke-linecap="round" stroke-width="1.1" stroke-opacity="0.55" stroke-dasharray="2 7" class="cover__bh-ray">
          <path d="M 22 28 Q 120 30 ${x - 30} ${y - 22}"/><path d="M 340 36 Q 250 34 ${x + 30} ${y - 22}"/>
          <path d="M 28 172 Q 120 160 ${x - 26} ${y + 22}"/><path d="M 336 168 Q 250 160 ${x + 28} ${y + 20}"/>
        </g>
        ${lens([64, 60], r, 1)}
        <g opacity="0.55">${lens([44, 40], r, 0)}</g>
        <path d="M ${x - 40} ${y} A 40 38 0 0 1 ${x + 40} ${y}" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="3 14" class="cover__bh-spin"/>
        ${disk(1, 10, "url(#bh-disk)", 0.55)}
        <circle cx="${x}" cy="${y}" r="${r}" fill="#000"/>
        <circle cx="${x}" cy="${y}" r="${r + 1.6}" fill="none" stroke="#ffe8c0" stroke-width="1.6" stroke-opacity="0.9"/>
        <circle cx="${x}" cy="${y}" r="${r + 4}" fill="none" stroke="#ffb060" stroke-width="3" stroke-opacity="0.25"/>
        ${disk(0, 22, "url(#bh-disk)", 0.28)}${disk(0, 11, "url(#bh-disk)", 0.9)}${disk(0, 3, "#fffaf0", 0.75)}
        ${disk(0, 4, "#fff", 0.4, `stroke-dasharray="4 18" class="cover__bh-spin"`)}
      </svg>
    </div>`;
}

const ADDRESS = [
  { x: 44, r: 24, label: "우리 집" },
  { x: 112, r: 28, label: "지구" },
  { x: 190, r: 33, label: "태양계" },
  { x: 288, r: 46, label: "우리 은하" },
];
const ADR_Y = 88;

/** 여기 표시: 노란 점과 퍼져 나가는 고리. 순서대로 깜빡인다 */
const here = (x, y, i) => `
  <circle class="cover__adr-ping" cx="${x}" cy="${y}" r="4" fill="none" stroke="#ffd34d" stroke-width="1.6" style="transform-origin:${x}px ${y}px;animation-delay:${i * 0.5}s"/>
  <circle cx="${x}" cy="${y}" r="2.6" fill="#ffd34d" stroke="#fff6d0" stroke-width="0.8"/>`;

/** 우주 주소: 우리 집 → 지구 → 태양계 → 우리 은하로 점점 멀리서 본 네 장면. 장면마다 앞 장면이 있는 곳에 노란 표시 */
function addressCover() {
  const [home, earth, solar, galaxy] = ADDRESS;
  const frame = ({ x, r }, i, body) => `
    <clipPath id="adr-c${i}"><circle cx="${x}" cy="${ADR_Y}" r="${r}"/></clipPath>
    <circle cx="${x}" cy="${ADR_Y}" r="${r + 5}" fill="#9fc4ff" opacity="0.08"/>
    <g clip-path="url(#adr-c${i})">${body}</g>
    <circle cx="${x}" cy="${ADR_Y}" r="${r}" fill="none" stroke="#cfe0ff" stroke-opacity="0.75" stroke-width="1.6"/>`;
  const arm = (turn) => {
    const pts = Array.from({ length: 30 }, (_, k) => {
      const t = k / 29;
      const a = turn + t * 4.6;
      const rr = 4 + t * 40;
      return `${(galaxy.x + rr * Math.cos(a)).toFixed(1)} ${(ADR_Y + rr * Math.sin(a)).toFixed(1)}`;
    });
    return `M ${pts.join(" L ")}`;
  };
  const earthPlanet = { orbit: 15, angle: -50 };
  const ep = [solar.x + earthPlanet.orbit * Math.cos((earthPlanet.angle * Math.PI) / 180), ADR_Y + earthPlanet.orbit * Math.sin((earthPlanet.angle * Math.PI) / 180)];
  const sunInGalaxy = [galaxy.x + 26 * Math.cos(0.55 * 4.6), ADR_Y + 26 * Math.sin(0.55 * 4.6)]; // 한쪽 팔 중간쯤
  return `
  <div class="cover cover--address" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="adr-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5aa9ea"/><stop offset="1" stop-color="#cfe9ff"/></linearGradient>
        <linearGradient id="adr-roof" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a5a"/><stop offset="1" stop-color="#b8321e"/></linearGradient>
        <radialGradient id="adr-shade" cx="0.32" cy="0.36" r="0.85" fx="0.26" fy="0.3">${shadeStops(0.75)}</radialGradient>
        <radialGradient id="adr-sun"><stop offset="0" stop-color="#fffdf0"/><stop offset="0.5" stop-color="#ffe27a"/><stop offset="1" stop-color="#ff9a2a"/></radialGradient>
        <radialGradient id="adr-glow"><stop offset="0" stop-color="#ffcf6a" stop-opacity="0.6"/><stop offset="1" stop-color="#ff8a2a" stop-opacity="0"/></radialGradient>
        <radialGradient id="adr-core"><stop offset="0" stop-color="#fff6e0"/><stop offset="0.3" stop-color="#ffe0b0" stop-opacity="0.7"/><stop offset="1" stop-color="#8f7bff" stop-opacity="0"/></radialGradient>
        <clipPath id="adr-globe"><circle cx="${earth.x}" cy="${ADR_Y}" r="20"/></clipPath>
      </defs>
      ${coverStars(5, 50)}
      ${frame(home, 0, `
        <rect x="${home.x - 30}" y="${ADR_Y - 30}" width="60" height="60" fill="url(#adr-sky)"/>
        <circle cx="${home.x + 13}" cy="${ADR_Y - 12}" r="4" fill="#fff6c8"/>
        <ellipse cx="${home.x}" cy="${ADR_Y + 22}" rx="34" ry="12" fill="#5cae5a"/>
        <rect x="${home.x - 9}" y="${ADR_Y - 2}" width="18" height="14" fill="#fff4dc"/>
        <rect x="${home.x + 1}" y="${ADR_Y - 2}" width="8" height="14" fill="#e6d4b0"/>
        <path d="M ${home.x - 12} ${ADR_Y - 1} L ${home.x} ${ADR_Y - 12} L ${home.x + 12} ${ADR_Y - 1} Z" fill="url(#adr-roof)"/>
        <rect x="${home.x - 6}" y="${ADR_Y + 4}" width="5" height="8" rx="1" fill="#8a5a32"/>
        <rect x="${home.x + 2}" y="${ADR_Y + 2}" width="5" height="4.6" fill="#7fc4ff" stroke="#fff" stroke-width="0.8"/>
        <circle cx="${home.x - 16}" cy="${ADR_Y + 2}" r="5" fill="#3f8f4a"/><rect x="${home.x - 16.8}" y="${ADR_Y + 6}" width="1.6" height="6" fill="#6a4426"/>`)}
      ${frame(earth, 1, `
        <rect x="${earth.x - 30}" y="${ADR_Y - 30}" width="60" height="60" fill="#050817"/>
        <image href="${textureHref("earth-day.webp")}" x="${earth.x + 21 - 80}" y="${ADR_Y - 20}" width="80" height="40" preserveAspectRatio="none" clip-path="url(#adr-globe)"/>
        <circle cx="${earth.x}" cy="${ADR_Y}" r="20" fill="url(#adr-shade)"/>
        <circle cx="${earth.x}" cy="${ADR_Y}" r="20.3" fill="none" stroke="#9fd0ff" stroke-opacity="0.55"/>
        ${here(earth.x + 7.4, ADR_Y - 7.6, 0)}`)}
      ${frame(solar, 2, `
        <rect x="${solar.x - 40}" y="${ADR_Y - 40}" width="80" height="80" fill="#060a20"/>
        <circle cx="${solar.x}" cy="${ADR_Y}" r="14" fill="url(#adr-glow)"/>
        <g fill="none" stroke="#bcd4ff" stroke-opacity="0.3">${[8, 15, 22, 29].map((o) => `<circle cx="${solar.x}" cy="${ADR_Y}" r="${o}"/>`).join("")}</g>
        <circle cx="${solar.x}" cy="${ADR_Y}" r="5" fill="url(#adr-sun)"/>
        <circle cx="${solar.x - 6}" cy="${ADR_Y + 5}" r="1.4" fill="#d8b48a"/>
        <circle cx="${solar.x + 20}" cy="${ADR_Y + 9}" r="2" fill="#c9573a"/>
        <circle cx="${solar.x - 22}" cy="${ADR_Y - 19}" r="2.8" fill="#d8b48a"/>
        <circle cx="${ep[0].toFixed(1)}" cy="${ep[1].toFixed(1)}" r="2.2" fill="#4f8fe0"/>
        ${here(ep[0], ep[1], 1)}`)}
      ${frame(galaxy, 3, `
        <rect x="${galaxy.x - 50}" y="${ADR_Y - 50}" width="100" height="100" fill="#070a24"/>
        <circle cx="${galaxy.x}" cy="${ADR_Y}" r="44" fill="url(#adr-core)" opacity="0.35"/>
        <g fill="none" stroke-linecap="round" class="cover__adr-galaxy" style="transform-origin:${galaxy.x}px ${ADR_Y}px">
          <path d="${arm(0)}" stroke="#a99bff" stroke-width="9" stroke-opacity="0.18"/><path d="${arm(Math.PI)}" stroke="#a99bff" stroke-width="9" stroke-opacity="0.18"/>
          <path d="${arm(Math.PI / 2)}" stroke="#8fb0ff" stroke-width="4" stroke-opacity="0.16"/><path d="${arm(-Math.PI / 2)}" stroke="#8fb0ff" stroke-width="4" stroke-opacity="0.16"/>
          <path d="${arm(0)}" stroke="#e2dcff" stroke-width="1.6" stroke-opacity="0.8"/><path d="${arm(Math.PI)}" stroke="#e2dcff" stroke-width="1.6" stroke-opacity="0.8"/>
          ${coverStars(17, 40, [galaxy.x - 40, galaxy.x + 40, ADR_Y - 40, ADR_Y + 40])}
          <circle cx="${galaxy.x}" cy="${ADR_Y}" r="9" fill="url(#adr-core)"/>
          ${here(sunInGalaxy[0], sunInGalaxy[1], 2)}
        </g>`)}
      <g fill="none" stroke="#ffd34d" stroke-opacity="0.8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        ${[[75, 0], [146, 1], [230, 2]].map(([cx]) => `<path d="M ${cx - 2} ${ADR_Y - 5} L ${cx + 3} ${ADR_Y} L ${cx - 2} ${ADR_Y + 5}"/>`).join("")}
      </g>
      ${ADDRESS.map(({ x, label }, i) => `<text x="${x}" y="164" text-anchor="middle" style="fill:${i ? "#dfe8ff" : "#ffe08a"}">${label}</text>`).join("")}
    </svg>
  </div>`;
}

/** 연기 구름: 밝은 윗면과 어두운 아랫면으로 부피를 준 둥근 덩어리 */
const puff = ([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#rkt-smoke)"/>`;

// 발사대 왼쪽으로 퍼지는 연기 덩어리 [x, y, 반지름]. 오른쪽은 좌우를 뒤집어 쓴다
const SMOKE = [[70, 175, 7], [86, 171, 10], [104, 167, 13], [148, 146, 7], [114, 154, 9], [134, 150, 9], [124, 162, 15], [142, 160, 13], [160, 158, 10]];

/** 로켓: 가스를 아래로 세게 밀어내고, 그 반작용으로 로켓이 위로 솟는다 */
const rocketCover = () => `
  <div class="cover cover--rocket" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="rkt-body" x1="0" x2="1"><stop offset="0" stop-color="#d4dae4"/><stop offset="0.3" stop-color="#ffffff"/><stop offset="0.62" stop-color="#e6eaf1"/><stop offset="1" stop-color="#8d97a8"/></linearGradient>
        <linearGradient id="rkt-red" x1="0" x2="1"><stop offset="0" stop-color="#ff8a8a"/><stop offset="0.35" stop-color="#ff4d5e"/><stop offset="1" stop-color="#9a1e32"/></linearGradient>
        <linearGradient id="rkt-nozzle" x1="0" x2="1"><stop offset="0" stop-color="#9aa3b3"/><stop offset="0.35" stop-color="#5c6577"/><stop offset="1" stop-color="#232833"/></linearGradient>
        <radialGradient id="rkt-window" cx="0.35" cy="0.35" r="0.7"><stop offset="0" stop-color="#bfe4ff"/><stop offset="0.6" stop-color="#3a7be0"/><stop offset="1" stop-color="#16306e"/></radialGradient>
        <linearGradient id="rkt-flame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffbe8"/><stop offset="0.3" stop-color="#ffd35a"/><stop offset="0.75" stop-color="#ff7a2a"/><stop offset="1" stop-color="#ff4a1a" stop-opacity="0"/></linearGradient>
        <radialGradient id="rkt-glow"><stop offset="0" stop-color="#ffd27a" stop-opacity="0.75"/><stop offset="1" stop-color="#ff7a2a" stop-opacity="0"/></radialGradient>
        <radialGradient id="rkt-smoke" cx="0.4" cy="0.32" r="0.75"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#e3e6ec"/><stop offset="1" stop-color="#a7adba"/></radialGradient>
        <linearGradient id="rkt-pad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d7482"/><stop offset="1" stop-color="#2e333d"/></linearGradient>
      </defs>
      ${coverStars(31, 26, [0, 360, 0, 50])}
      <path d="M -10 176 Q 180 164 370 176 L 370 200 L -10 200 Z" fill="#2c3a33"/>
      <g stroke="#8b94a4" stroke-width="1.4" fill="none">
        <path d="M 252 158 L 252 44 M 266 158 L 266 44"/>
        ${Array.from({ length: 8 }, (_, i) => `<path d="M 252 ${158 - i * 14} L 266 ${144 - i * 14} M 266 ${158 - i * 14} L 252 ${144 - i * 14}"/>`).join("")}
        <path d="M 252 66 L 234 66 M 252 104 L 238 104" stroke-width="2.4"/>
      </g>
      <rect x="248" y="40" width="22" height="5" rx="1.5" fill="#6d7482"/>
      <circle cx="259" cy="38" r="2" fill="#ff5a5a" class="cover__rkt-beacon"/>
      <rect x="132" y="156" width="96" height="12" rx="2" fill="url(#rkt-pad)"/>
      <circle cx="180" cy="154" r="50" fill="url(#rkt-glow)" class="cover__rkt-glow"/>
      <g class="cover__rkt-smoke" style="--rkt-dx:-6px">${SMOKE.map(puff).join("")}</g>
      <g class="cover__rkt-smoke" style="--rkt-dx:6px;animation-delay:-1.1s">${SMOKE.map(([x, y, r]) => [360 - x, y, r]).map(puff).join("")}</g>
      <g class="cover__rkt-ship">
        <path class="cover__rkt-flame" d="M 169 125 Q 166 156 180 176 Q 194 156 191 125 Z" fill="url(#rkt-flame)"/>
        <path class="cover__rkt-flame" d="M 174 125 Q 173 145 180 158 Q 187 145 186 125 Z" fill="#fffbe8" opacity="0.85"/>
        <path d="M 170 116 L 190 116 L 194 127 L 166 127 Z" fill="url(#rkt-nozzle)"/>
        <path d="M 167 92 L 150 116 L 150 124 L 167 114 Z" fill="url(#rkt-red)"/>
        <path d="M 193 92 L 210 116 L 210 124 L 193 114 Z" fill="url(#rkt-red)"/>
        <rect x="166" y="40" width="28" height="78" rx="3" fill="url(#rkt-body)"/>
        <path d="M 166 42 Q 166 22 180 8 Q 194 22 194 42 Z" fill="url(#rkt-red)"/>
        <rect x="166" y="40" width="28" height="4" fill="#2a303c"/>
        <rect x="166" y="98" width="28" height="4" fill="#2a303c"/>
        <circle cx="180" cy="62" r="7.4" fill="#c4cad8"/><circle cx="180" cy="62" r="5.8" fill="url(#rkt-window)"/>
        <ellipse cx="178" cy="60" rx="2" ry="1.2" fill="#fff" opacity="0.8"/>
      </g>
      <g stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="3">
        <path d="M 118 98 L 118 46 M 109 56 L 118 46 L 127 56" stroke="#fff3c4"/>
        <path d="M 118 124 L 118 150 M 109 140 L 118 150 L 127 140" stroke="#ffa060"/>
      </g>
      <text x="108" y="80" text-anchor="end" fill="#fff3c4">로켓</text>
      <text x="108" y="142" text-anchor="end" fill="#ffc08a">가스</text>
    </svg>
  </div>`;

/* 점점 커지는 우주: 은하 스티커를 붙인 풍선이 부풀면 스티커 사이가 벌어진다(스티커 크기는 그대로). 뒤쪽 먼 은하는 붉고 더 멀리 물러난다 */
const EXP = { x: 180, y: 86, rx: 54, ry: 58, grow: 0.18 };
// 풍선 위 은하 스티커 [풍선 가운데에서 dx, dy, 반지름, 기울기]
const EXP_STICKERS = [
  [-23, -20, 15, -20],
  [23, -29, 11, 40],
  [26, 9, 14, 10],
  [-25, 23, 11, -50],
  [3, 37, 9, 70],
];
// 뒤쪽 먼 은하 [x, y, 반지름, 기울기, 색]. 멀리 있을수록 붉다
const EXP_FAR = [
  [44, 44, 15, -25, "blue"],
  [318, 40, 11, 35, "red"],
  [306, 146, 15, -15, "red"],
  [58, 150, 9, 60, "red"],
];

/** 나선 팔 하나: 가운데에서 바깥으로 감기는 곡선 */
const expArm = (r, turn) =>
  `M ${Array.from({ length: 16 }, (_, k) => {
    const t = k / 15;
    const a = turn + t * 4.2;
    return `${(Math.cos(a) * r * (0.15 + 0.85 * t)).toFixed(2)} ${(Math.sin(a) * r * (0.15 + 0.85 * t)).toFixed(2)}`;
  }).join(" L ")}`;

/** 정면에서 본 나선 은하 하나 (원점 기준) */
const expGalaxy = (r, tone) => {
  const arm = { blue: "#d6e4ff", red: "#ffb9a0" }[tone];
  const arms = (w, o) => [0, Math.PI].map((turn) => `<path d="${expArm(r, turn)}" stroke="${arm}" stroke-width="${w}" stroke-opacity="${o}"/>`).join("");
  return `
    <circle r="${r * 1.7}" fill="url(#exp-glow-${tone})"/>
    <circle r="${r * 0.9}" fill="url(#exp-glow-${tone})"/>
    <g fill="none" stroke-linecap="round">${arms(r * 0.6, 0.3)}${arms(r * 0.14 + 0.7, 0.95)}</g>
    <circle r="${r * 0.42}" fill="url(#exp-core-${tone})"/>`;
};

/** 풍선 위 스티커: 가장자리로 갈수록 풍선 곡면에 눌려 납작해 보인다. 부풀 때 가운데에서 거리에 비례해 밀려난다 */
const expSticker = ([dx, dy, r, tilt]) => {
  const d = Math.hypot(dx / EXP.rx, dy / EXP.ry);
  const squash = Math.max(0.45, Math.sqrt(1 - d * d)).toFixed(2);
  const angle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
  return `
    <g class="cover__exp-drift" style="--exp-dx:${(dx * EXP.grow).toFixed(1)}px;--exp-dy:${(dy * EXP.grow).toFixed(1)}px">
      <g transform="translate(${EXP.x + dx} ${EXP.y + dy}) rotate(${angle}) scale(${squash} 1) rotate(${tilt - angle})">${expGalaxy(r, "blue")}</g>
    </g>`;
};

/** 뒤쪽 먼 은하: 비스듬히 누운 원반. 풍선과 같은 박자로 거리에 비례해 바깥으로 물러난다 */
const expFar = ([x, y, r, tilt, tone]) => `
  <g class="cover__exp-drift" style="--exp-dx:${((x - EXP.x) * 0.12).toFixed(1)}px;--exp-dy:${((y - EXP.y) * 0.12).toFixed(1)}px">
    <g transform="translate(${x} ${y}) rotate(${tilt}) scale(1 0.5)">${expGalaxy(r, tone)}</g>
  </g>`;

/** 풍선 겉의 위도·경도 선: 부풀면 함께 늘어난다 */
function expGrid() {
  const { x, y, rx, ry } = EXP;
  const meridians = [0.5, 0.87].map((s) => `<ellipse cx="${x}" cy="${y}" rx="${(rx * s).toFixed(1)}" ry="${ry}"/>`).join("");
  const parallels = [-0.5, 0, 0.5].map((s) => {
    const w = rx * Math.sqrt(1 - s * s);
    const py = y + ry * s;
    return `<path d="M ${(x - w).toFixed(1)} ${py.toFixed(1)} A ${w.toFixed(1)} ${(w * 0.22).toFixed(1)} 0 0 0 ${(x + w).toFixed(1)} ${py.toFixed(1)}"/>`;
  }).join("");
  return `<g fill="none" stroke="#e6e4ff" stroke-width="0.7" stroke-opacity="0.2" clip-path="url(#exp-clip)">${meridians}<line x1="${x}" y1="${y - ry}" x2="${x}" y2="${y + ry}"/>${parallels}</g>`;
}

function expandCover() {
  const { x, y, rx, ry, grow } = EXP;
  const body = `M ${x} ${y - ry} C ${x + rx * 0.6} ${y - ry} ${x + rx} ${y - ry * 0.62} ${x + rx} ${y - 6} C ${x + rx} ${y + ry * 0.42} ${x + rx * 0.56} ${y + ry * 0.9} ${x} ${y + ry} C ${x - rx * 0.56} ${y + ry * 0.9} ${x - rx} ${y + ry * 0.42} ${x - rx} ${y - 6} C ${x - rx} ${y - ry * 0.62} ${x - rx * 0.6} ${y - ry} ${x} ${y - ry} Z`;
  const knotY = y + ry;
  return `
  <div class="cover cover--expand" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="exp-core-blue"><stop offset="0" stop-color="#fffdf6"/><stop offset="0.4" stop-color="#ffeac4"/><stop offset="1" stop-color="#ffc98a" stop-opacity="0"/></radialGradient>
        <radialGradient id="exp-core-red"><stop offset="0" stop-color="#fff0e6"/><stop offset="0.4" stop-color="#ffb38f"/><stop offset="1" stop-color="#ff6a4a" stop-opacity="0"/></radialGradient>
        <radialGradient id="exp-glow-blue"><stop offset="0" stop-color="#c4d4ff" stop-opacity="0.7"/><stop offset="1" stop-color="#6a7cff" stop-opacity="0"/></radialGradient>
        <radialGradient id="exp-glow-red"><stop offset="0" stop-color="#ff9a7a" stop-opacity="0.7"/><stop offset="1" stop-color="#ff4a3a" stop-opacity="0"/></radialGradient>
        <radialGradient id="exp-nebula-a"><stop offset="0" stop-color="#8a4cff" stop-opacity="0.4"/><stop offset="1" stop-color="#3a1a9a" stop-opacity="0"/></radialGradient>
        <radialGradient id="exp-nebula-b"><stop offset="0" stop-color="#ff5a9a" stop-opacity="0.28"/><stop offset="1" stop-color="#8a1a5a" stop-opacity="0"/></radialGradient>
        <radialGradient id="exp-aura"><stop offset="0.45" stop-color="#8f86ff" stop-opacity="0.5"/><stop offset="1" stop-color="#5a3cff" stop-opacity="0"/></radialGradient>
        <radialGradient id="exp-skin" cx="0.36" cy="0.3" r="0.78">
          <stop offset="0" stop-color="#cfcbff"/><stop offset="0.2" stop-color="#7d74ff"/><stop offset="0.55" stop-color="#3a2fc4"/><stop offset="0.85" stop-color="#1c1272"/><stop offset="1" stop-color="#110a4a"/>
        </radialGradient>
        <radialGradient id="exp-shade" cx="0.36" cy="0.3" r="0.8">
          <stop offset="0.4" stop-color="#0a0530" stop-opacity="0"/><stop offset="1" stop-color="#0a0530" stop-opacity="0.75"/>
        </radialGradient>
        <linearGradient id="exp-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0.5" stop-color="#ff8fd0" stop-opacity="0"/><stop offset="0.8" stop-color="#ff9ad6" stop-opacity="0.95"/><stop offset="1" stop-color="#ffe0f0"/>
        </linearGradient>
        <radialGradient id="exp-shine"><stop offset="0" stop-color="#fff" stop-opacity="0.6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <clipPath id="exp-clip"><path d="${body}"/></clipPath>
      </defs>
      ${coverStars(41, 80)}
      <ellipse cx="80" cy="60" rx="110" ry="48" fill="url(#exp-nebula-a)" transform="rotate(-18 80 60)"/>
      <ellipse cx="290" cy="138" rx="110" ry="44" fill="url(#exp-nebula-b)" transform="rotate(14 290 138)"/>
      ${EXP_FAR.map(expFar).join("")}
      <g class="cover__exp-inflate" style="transform-origin:${x}px ${y}px;--exp-scale:${1 + grow}">
        <ellipse cx="${x}" cy="${y}" rx="${rx * 1.6}" ry="${ry * 1.5}" fill="url(#exp-aura)"/>
        <path d="M ${x} ${knotY + 6} q 7 12 0 24 t 2 30" fill="none" stroke="#c9c4ff" stroke-width="1.1" stroke-opacity="0.6"/>
        <path d="M ${x - 5} ${knotY + 7} L ${x} ${knotY - 1} L ${x + 5} ${knotY + 7} Q ${x} ${knotY + 9} ${x - 5} ${knotY + 7} Z" fill="#2c2296" stroke="#7d76ff" stroke-width="0.6"/>
        <path d="${body}" fill="url(#exp-skin)"/>
        ${expGrid()}
      </g>
      ${EXP_STICKERS.map(expSticker).join("")}
      <g class="cover__exp-inflate" style="transform-origin:${x}px ${y}px;--exp-scale:${1 + grow}">
        <path d="${body}" fill="url(#exp-shade)"/>
        <path d="${body}" fill="none" stroke="url(#exp-rim)" stroke-width="3"/>
        <ellipse cx="${x - rx * 0.4}" cy="${y - ry * 0.5}" rx="22" ry="12" fill="url(#exp-shine)" transform="rotate(-40 ${x - rx * 0.4} ${y - ry * 0.5})"/>
        <path d="M ${x - rx * 0.82} ${y - ry * 0.18} A ${rx * 0.86} ${ry * 0.86} 0 0 1 ${x - rx * 0.2} ${y - ry * 0.84}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-opacity="0.75"/>
        <circle cx="${x - rx * 0.12}" cy="${y - ry * 0.7}" r="2" fill="#fff" opacity="0.9"/>
        <path d="M ${x + rx * 0.35} ${y + ry * 0.72} A ${rx * 0.86} ${ry * 0.86} 0 0 0 ${x + rx * 0.8} ${y + ry * 0.2}" fill="none" stroke="#ffb8e0" stroke-width="4" stroke-linecap="round" stroke-opacity="0.22"/>
      </g>
    </svg>
  </div>`;
}

/** 별의 색깔과 온도: 겨울 언덕 위 오리온자리. 붉은 베텔게우스와 청백색 리겔이 빛줄기를 뻗으며 반짝인다 */
function starcolorCover() {
  // 빛나는 별 하나: 넓은 번짐 + 진한 번짐 + 네 갈래 빛줄기 + 하얀 심
  const star = (id, x, y, size, glow, core, spin) => `
    <g class="cover__scl-star" style="transform-origin:${x}px ${y}px;animation-delay:${spin}s">
      <circle cx="${x}" cy="${y}" r="${size * 12}" fill="url(#scl-${id}-wide)"/>
      <circle cx="${x}" cy="${y}" r="${size * 6.5}" fill="url(#scl-${id}-core)" opacity="0.5"/>
      <circle cx="${x}" cy="${y}" r="${size * 3.2}" fill="url(#scl-${id}-core)"/>
      <g class="cover__scl-rays" style="transform-origin:${x}px ${y}px" stroke-linecap="round">
        <path d="M ${x - size * 11} ${y} H ${x + size * 11} M ${x} ${y - size * 11} V ${y + size * 11}" stroke="url(#scl-${id}-ray)" stroke-width="${size * 0.5}"/>
        <path d="M ${x - size * 4} ${y - size * 4} L ${x + size * 4} ${y + size * 4} M ${x - size * 4} ${y + size * 4} L ${x + size * 4} ${y - size * 4}" stroke="${glow}" stroke-width="${size * 0.3}" stroke-opacity="0.35"/>
      </g>
      <circle cx="${x}" cy="${y}" r="${size * 1.1}" fill="${core}"/>
    </g>`;
  const heroDefs = (id, glow) => `
    <radialGradient id="scl-${id}-wide"><stop offset="0" stop-color="${glow}" stop-opacity="0.8"/><stop offset="0.22" stop-color="${glow}" stop-opacity="0.32"/><stop offset="0.55" stop-color="${glow}" stop-opacity="0.08"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
    <radialGradient id="scl-${id}-core"><stop offset="0" stop-color="#fff"/><stop offset="0.35" stop-color="${glow}" stop-opacity="0.95"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
    <radialGradient id="scl-${id}-ray" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="#fff"/><stop offset="0.25" stop-color="${glow}"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>`;
  // 오리온자리: 어깨(베텔게우스·벨라트릭스), 띠의 세 별, 발(사이프·리겔)
  const B = [112, 52];
  const R = [244, 132];
  const shoulder = [226, 62];
  const belt = [[160, 102], [177, 96], [194, 90]];
  const saiph = [140, 144];
  const head = [170, 34];
  const lines = [[B, head], [head, shoulder], [B, shoulder], [B, belt[0]], [shoulder, belt[2]], [belt[0], saiph], [belt[2], R]]
    .map(([[x1, y1], [x2, y2]]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`)
    .join("");
  const small = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r * 3}" fill="${color}" opacity="0.22"/><circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`;
  const pines = [[18, 172, 16], [34, 176, 11], [312, 170, 18], [330, 175, 12], [344, 172, 15]]
    .map(([x, y, h]) => `<path d="M ${x} ${y - h} L ${x + h * 0.38} ${y} L ${x - h * 0.38} ${y} Z"/>`)
    .join("");
  return `
    <div class="cover cover--starcolor" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          ${heroDefs("red", "#ff6a2c")}
          ${heroDefs("blue", "#7fb4ff")}
          <radialGradient id="scl-loop" cx="0.5" cy="0.5" r="0.5"><stop offset="0.62" stop-color="#d9508a" stop-opacity="0"/><stop offset="0.8" stop-color="#d9508a" stop-opacity="0.16"/><stop offset="1" stop-color="#d9508a" stop-opacity="0"/></radialGradient>
          <radialGradient id="scl-nebula"><stop offset="0" stop-color="#ffd0e4" stop-opacity="0.85"/><stop offset="0.4" stop-color="#e2609a" stop-opacity="0.35"/><stop offset="1" stop-color="#7a3cff" stop-opacity="0"/></radialGradient>
          <radialGradient id="scl-haze" cx="0.5" cy="1" r="0.9"><stop offset="0" stop-color="#3a5cc0" stop-opacity="0.55"/><stop offset="1" stop-color="#3a5cc0" stop-opacity="0"/></radialGradient>
          <linearGradient id="scl-hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16204a"/><stop offset="1" stop-color="#060914"/></linearGradient>
        </defs>
        ${coverStars(23, 70, [0, 360, 0, 160])}
        <ellipse cx="182" cy="96" rx="120" ry="96" fill="url(#scl-loop)"/>
        <ellipse cx="180" cy="188" rx="260" ry="70" fill="url(#scl-haze)"/>
        <g stroke="#a9c4ff" stroke-opacity="0.28" stroke-width="0.9" stroke-dasharray="2 3">${lines}</g>
        <ellipse cx="174" cy="120" rx="9" ry="12" fill="url(#scl-nebula)"/>
        ${small(...head, 0.9, "#cfe0ff")}${small(...shoulder, 1.5, "#bcd4ff")}${small(...saiph, 1.3, "#cfe0ff")}
        ${belt.map(([x, y]) => small(x, y, 1.4, "#cfe0ff")).join("")}
        ${star("red", ...B, 4.2, "#ff9a5a", "#fff1e0", 0)}
        ${star("blue", ...R, 4, "#a8cbff", "#ffffff", -1.7)}
        <path d="M -10 164 Q 70 146 150 158 Q 230 168 290 150 Q 330 142 370 150 L 370 200 L -10 200 Z" fill="#141d44" opacity="0.85"/>
        <path d="M -10 172 Q 50 156 120 166 Q 190 176 250 160 Q 310 150 370 164 L 370 200 L -10 200 Z" fill="url(#scl-hill)"/>
        <path d="M -10 172 Q 50 156 120 166 Q 190 176 250 160 Q 310 150 370 164" fill="none" stroke="#5a7ad8" stroke-opacity="0.35" stroke-width="1"/>
        <g fill="#060914">${pines}</g>
        <text x="${B[0] - 18}" y="${B[1] + 4}" text-anchor="end" fill="#ffc9a6">베텔게우스</text>
        <text x="${R[0] + 20}" y="${R[1] + 12}" fill="#cfe2ff">리겔</text>
      </svg>
    </div>`;
}

/** cover.kind → 표지 HTML */
export const covers = {
  jump: jumpCover,
  orbit: orbitCover,
  light: lightCover,
  blackhole: blackholeCover,
  address: addressCover,
  rocket: rocketCover,
  expand: expandCover,
  starcolor: starcolorCover,
};
