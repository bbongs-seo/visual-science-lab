/* 「빛과 파동 · 일상 속 물리」 묶음 레슨들의 카드 표지 (SVG). 묶음 카드 표지는 묶음 안 첫 레슨의 표지를 쓴다 */

import { createAirfoil } from "../../shared/flow.js";
import { coverStars } from "./shared.js";
import "../../styles/covers/physics.css";

const WING_SCALE = 62; // 날개 계산 좌표 1 = 표지 62
const WING_ALPHA = 6; // 받음각(도): 레슨 기본값과 같다
const toWingXY = ([x, y]) => `${(180 + x * WING_SCALE).toFixed(1)} ${(100 - y * WING_SCALE).toFixed(1)}`;

/** 멀리서 오는 바람에서 출발해 흐름 방향을 따라간 유선 하나와 날개 근처 평균 빠르기 */
function streamline(foil, s) {
  const a = (WING_ALPHA * Math.PI) / 180;
  const [dx, dy, nx, ny] = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)];
  const dir = (x, y) => {
    const [u, v] = foil.velocity(x, y);
    const speed = Math.hypot(u, v);
    return speed ? [u / speed, v / speed, speed] : null;
  };
  let p = [-3.8 * dx + s * nx, -3.8 * dy + s * ny];
  const points = [p];
  let [time, length] = [0, 0];
  for (let k = 0; k < 400 && p[0] * dx + p[1] * dy < 3.8; k += 1) {
    const d1 = dir(...p);
    if (!d1) break;
    const mid = [p[0] + d1[0] * 0.03, p[1] + d1[1] * 0.03];
    const d2 = dir(...mid);
    if (!d2) break;
    p = [p[0] + d2[0] * 0.06, p[1] + d2[1] * 0.06];
    points.push(p);
    if (Math.abs(p[0]) < 2.2) [time, length] = [time + 0.06 / d2[2], length + 0.06];
  }
  return { d: points.map((q, i) => `${i ? "L" : "M"}${toWingXY(q)}`).join(" "), speed: length / time };
}

/** 비행기 날개 단면: 레슨과 같은 계산으로 그린 날개 둘레 바람 길. 윗길이 더 빠르고(낮은 압력) 날개가 위로 들린다 */
function wingCover() {
  const foil = createAirfoil();
  const outline = `${foil.outline(80).map((p, i) => `${i ? "L" : "M"}${toWingXY(p)}`).join(" ")} Z`;
  const lines = [-1.45, -1.05, -0.7, -0.38, -0.12, 0.22, 0.52, 0.85, 1.2, 1.55].map((s) => ({ s, ...streamline(foil, s) }));
  // 바람 줄 무늬 한 칸(28)이 지나가는 시간: 빠른 길일수록 짧다
  const flows = lines
    .map(({ s, d, speed }) => {
      const fast = s > -0.25;
      return `
        <path d="${d}" fill="none" stroke="${fast ? "#d8f4ff" : "#ffffff"}" stroke-opacity="0.28" stroke-width="1.2"/>
        <path class="cover__wing-flow" d="${d}" fill="none" stroke="${fast ? "#bdf0ff" : "#ffffff"}" stroke-width="2.2" stroke-linecap="round" style="animation-duration:${(28 / (46 * speed)).toFixed(2)}s"/>`;
    })
    .join("");
  return `
    <div class="cover cover--wing" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="wng-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f5fbf"/><stop offset="0.6" stop-color="#5a9fe4"/><stop offset="1" stop-color="#a9d4f6"/></linearGradient>
          <radialGradient id="wng-low"><stop offset="0" stop-color="#3a5cff" stop-opacity="0.55"/><stop offset="0.6" stop-color="#4a6cff" stop-opacity="0.25"/><stop offset="1" stop-color="#4a6cff" stop-opacity="0"/></radialGradient>
          <radialGradient id="wng-high"><stop offset="0" stop-color="#ff9a5a" stop-opacity="0.85"/><stop offset="0.6" stop-color="#ff8a5a" stop-opacity="0.35"/><stop offset="1" stop-color="#ff8a5a" stop-opacity="0"/></radialGradient>
          <linearGradient id="wng-face" gradientUnits="userSpaceOnUse" x1="0" y1="80" x2="0" y2="112">
            <stop offset="0" stop-color="#ffffff"/><stop offset="0.3" stop-color="#e6edf8"/><stop offset="0.7" stop-color="#b4c2d9"/><stop offset="1" stop-color="#6f819f"/>
          </linearGradient>
          <linearGradient id="wng-lift" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffb43a"/><stop offset="1" stop-color="#ffe36a"/></linearGradient>
          <filter id="wng-blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
          <filter id="wng-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
        </defs>
        <rect width="360" height="190" fill="url(#wng-sky)"/>
        <g fill="#fff" opacity="0.35" filter="url(#wng-soft)">
          <ellipse cx="40" cy="30" rx="46" ry="12"/><ellipse cx="300" cy="170" rx="60" ry="14"/><ellipse cx="330" cy="26" rx="36" ry="9"/>
        </g>
        <g transform="rotate(${WING_ALPHA} 180 100)">
          <ellipse cx="185" cy="72" rx="125" ry="30" fill="url(#wng-low)"/>
          <ellipse cx="175" cy="122" rx="115" ry="24" fill="url(#wng-high)"/>
          ${flows}
          <path d="${outline}" transform="translate(4 12)" fill="#0b2a5c" opacity="0.3" filter="url(#wng-blur)"/>
          <path d="${outline}" fill="url(#wng-face)" stroke="#5d6f92" stroke-width="1"/>
          <path d="M 70 92 Q 120 74 200 82" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.9"/>
        </g>
        <g class="cover__wing-lift">
          <path d="M 174 92 V 50 H 164 L 180 28 L 196 50 H 186 V 92 Z" fill="url(#wng-lift)" stroke="#c46a10" stroke-width="1.2" stroke-linejoin="round"/>
          <text x="202" y="52" class="cover__wing-label" fill="#fff3b0">양력</text>
        </g>
        <text x="60" y="52" class="cover__wing-label" fill="#d6f6ff">빠른 바람 · 낮은 압력</text>
        <text x="160" y="160" class="cover__wing-label" fill="#ffe0c8">느린 바람 · 높은 압력</text>
      </svg>
    </div>`;
}

const SHD_LAMP = { x: 66, y: 100 }; // 손전등 렌즈: 빛이 나오는 점
const SHD_SCREEN_X = 298; // 그림자가 맺히는 스크린 가운데

/** 곰 인형 모양 (가운데가 0,0, 키 약 31). 그림자는 같은 모양을 크게 찍는다 */
const shdBear = (fill, detail = "") => `
  <g fill="${fill}">
    <circle cx="-6.5" cy="-12.5" r="3.4"/><circle cx="6.5" cy="-12.5" r="3.4"/>
    <ellipse cx="-8" cy="4" rx="2.6" ry="4.6" transform="rotate(25 -8 4)"/><ellipse cx="8" cy="4" rx="2.6" ry="4.6" transform="rotate(-25 8 4)"/>
    <ellipse cx="0" cy="6" rx="7.5" ry="7.8"/><circle cx="0" cy="-7" r="7.5"/>
    <ellipse cx="-4.5" cy="13" rx="3.4" ry="2.2"/><ellipse cx="4.5" cy="13" rx="3.4" ry="2.2"/>
  </g>${detail}`;

/** 그림자: 손전등 빛 속 곰 인형이 앞뒤로 움직이면 스크린의 그림자가 커졌다 작아진다. 점선은 그림자 끝을 정하는 빛줄기 */
const shadowCover = () => `
  <div class="cover cover--shadow" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="shd-room" cx="0.3" cy="0.5" r="0.9"><stop offset="0" stop-color="#2c2550"/><stop offset="1" stop-color="#0c0d1e"/></radialGradient>
        <linearGradient id="shd-beam" gradientUnits="userSpaceOnUse" x1="${SHD_LAMP.x}" y1="0" x2="256" y2="0">
          <stop offset="0" stop-color="#fff4c8" stop-opacity="0.75"/><stop offset="1" stop-color="#ffe7a0" stop-opacity="0.16"/>
        </linearGradient>
        <linearGradient id="shd-screen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfc9bd"/><stop offset="1" stop-color="#8f897f"/></linearGradient>
        <radialGradient id="shd-spot" gradientUnits="userSpaceOnUse" cx="${SHD_SCREEN_X}" cy="100" r="78">
          <stop offset="0" stop-color="#fffbe8"/><stop offset="0.6" stop-color="#fff1c4"/><stop offset="1" stop-color="#ffe7a0" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="shd-fur" cx="0.3" cy="0.32" r="0.8"><stop offset="0" stop-color="#f6c58a"/><stop offset="0.55" stop-color="#c7854a"/><stop offset="1" stop-color="#6e3f1c"/></radialGradient>
        <linearGradient id="shd-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8f7a"/><stop offset="0.3" stop-color="#e0473a"/><stop offset="1" stop-color="#7a1a1a"/></linearGradient>
        <linearGradient id="shd-head" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9edf5"/><stop offset="0.35" stop-color="#9aa4b8"/><stop offset="1" stop-color="#454c5e"/></linearGradient>
        <radialGradient id="shd-lens"><stop offset="0" stop-color="#ffffff"/><stop offset="0.4" stop-color="#fff6c8"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient>
        <linearGradient id="shd-table" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9783f"/><stop offset="1" stop-color="#6b3c18"/></linearGradient>
        <filter id="shd-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.4"/></filter>
        <clipPath id="shd-on-screen"><rect x="256" y="20" width="84" height="156" rx="2"/></clipPath>
      </defs>
      <rect width="360" height="190" fill="url(#shd-room)"/>
      <rect x="256" y="176" width="4" height="14" fill="#3a3550"/><rect x="336" y="176" width="4" height="14" fill="#3a3550"/>
      <rect x="252" y="16" width="92" height="164" rx="4" fill="#3a3550"/>
      <rect x="256" y="20" width="84" height="156" rx="2" fill="url(#shd-screen)"/>
      <g clip-path="url(#shd-on-screen)">
        <ellipse cx="${SHD_SCREEN_X}" cy="100" rx="58" ry="80" fill="url(#shd-spot)"/>
        <g class="cover__shd-shadow" filter="url(#shd-blur)">
          <g transform="translate(${SHD_SCREEN_X} 100)">${shdBear("#1a1430")}</g>
        </g>
      </g>
      <polygon points="${SHD_LAMP.x},90 ${SHD_LAMP.x},110 256,24 256,176" fill="url(#shd-beam)" class="cover__shd-beam"/>
      <g class="cover__shd-rays" stroke="#fff6cf" stroke-width="1" stroke-dasharray="3 4" opacity="0.7">
        <line x1="${SHD_LAMP.x}" y1="100" x2="${SHD_SCREEN_X}" y2="84.1" vector-effect="non-scaling-stroke"/>
        <line x1="${SHD_LAMP.x}" y1="100" x2="${SHD_SCREEN_X}" y2="115.2" vector-effect="non-scaling-stroke"/>
      </g>
      <path d="M 0 115 H 252 L 244 122 H 0 Z" fill="#c98a50"/>
      <rect y="122" width="244" height="12" fill="url(#shd-table)"/>
      <rect y="134" width="244" height="56" fill="#0b0a18" opacity="0.55"/>
      <g class="cover__shd-toy">
        <ellipse cx="140" cy="115.5" rx="10" ry="1.6" fill="#000" opacity="0.35"/>
        <g transform="translate(140 100)">${shdBear(
          "url(#shd-fur)",
          `<ellipse cx="0" cy="-4.6" rx="3.4" ry="2.4" fill="#f3d6ac"/><circle cx="0" cy="-5.6" r="1.2" fill="#2a1608"/>
           <circle cx="-2.8" cy="-9" r="1" fill="#2a1608"/><circle cx="2.8" cy="-9" r="1" fill="#2a1608"/>
           <path d="M -3 0.2 L 0 1.6 L 3 0.2 L 3 3.2 L 0 1.8 L -3 3.2 Z" fill="#e8403a"/>`,
        )}</g>
      </g>
      <g>
        <rect x="26" y="108" width="6" height="7" fill="#3a3550"/><rect x="42" y="108" width="6" height="7" fill="#3a3550"/>
        <rect x="18" y="92" width="38" height="16" rx="5" fill="url(#shd-body)"/>
        <rect x="24" y="96" width="9" height="4" rx="1.5" fill="#ffd2c8" opacity="0.8"/>
        <path d="M 54 93 L 64 88 L 66 88 L 66 112 L 64 112 L 54 107 Z" fill="url(#shd-head)"/>
        <ellipse cx="66" cy="100" rx="3" ry="12" fill="#fffbe6"/>
        <circle cx="68" cy="100" r="16" fill="url(#shd-lens)" class="cover__shd-glow"/>
      </g>
      ${[[110, 86], [150, 72], [190, 118], [220, 60], [236, 140], [176, 96]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="0.9" fill="#fff" opacity="0.7" class="cover__twinkle" style="animation-delay:${-i * 0.5}s"/>`).join("")}
    </svg>
  </div>`;

const SOUND_HOLE = { x: 200, y: 135 };
const UKE_STRINGS = [129.5, 133.5, 137.5, 141.5];

/** 음표 하나: 머리, 기둥, 꼬리 */
const note = ([x, y], i) => `
  <g class="cover__note" style="animation-delay:${-i * 1.1}s">
    <ellipse cx="${x}" cy="${y}" rx="5" ry="3.6" fill="#ffe08a" transform="rotate(-20 ${x} ${y})"/>
    <path d="M ${x + 4.4} ${y - 1} V ${y - 22} q 6 4 8 10" fill="none" stroke="#ffe08a" stroke-width="1.8" stroke-linecap="round"/>
  </g>`;

/** 소리: 우쿨렐레 줄 하나가 떨리고, 울림통 구멍에서 소리 물결이 퍼져 나간다 */
const soundCover = () => `
  <div class="cover cover--sound" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="snd-wood" gradientUnits="userSpaceOnUse" x1="0" y1="88" x2="0" y2="188">
          <stop offset="0" stop-color="#f6c88a"/><stop offset="0.45" stop-color="#d58c48"/><stop offset="1" stop-color="#874a1e"/>
        </linearGradient>
        <radialGradient id="snd-shine" gradientUnits="userSpaceOnUse" cx="226" cy="112" r="70">
          <stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="snd-hole"><stop offset="0" stop-color="#050302"/><stop offset="1" stop-color="#2e1809"/></radialGradient>
        <linearGradient id="snd-neck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a4622"/><stop offset="1" stop-color="#40210c"/></linearGradient>
      </defs>
      ${["#9fe6ff", "#b9a8ff", "#ffb3e6", "#9fffd8"].map((color, i) => `<circle class="cover__wave" cx="${SOUND_HOLE.x}" cy="${SOUND_HOLE.y}" r="26" stroke="${color}" style="animation-delay:${-i * 0.6}s"/>`).join("")}
      <rect x="-6" y="124" width="18" height="24" rx="4" fill="#40210c"/>
      ${[128, 136, 144].map((y) => `<circle cx="2" cy="${y - 2}" r="2.2" fill="#d9d2c0"/>`).join("")}
      <rect x="10" y="127" width="150" height="17" fill="url(#snd-neck)"/>
      <g stroke="#d9d2c0" stroke-width="1.2">${[24, 48, 70, 90, 108, 124, 138, 150].map((x) => `<line x1="${x}" y1="127" x2="${x}" y2="144"/>`).join("")}</g>
      <circle cx="98" cy="135.5" r="1.8" fill="#f2ead8"/><circle cx="130" cy="135.5" r="1.8" fill="#f2ead8"/>
      <g fill="#4a2810"><ellipse cx="178" cy="135" rx="38" ry="42"/><ellipse cx="250" cy="135" rx="52" ry="54"/></g>
      <g fill="url(#snd-wood)"><ellipse cx="178" cy="135" rx="35.5" ry="39.5"/><ellipse cx="250" cy="135" rx="49.5" ry="51.5"/></g>
      <g fill="none" stroke="#a8622c" stroke-opacity="0.35" stroke-width="0.8">
        <path d="M 150 104 Q 230 98 296 110"/><path d="M 146 160 Q 230 170 296 158"/><path d="M 160 122 Q 240 116 300 128"/>
      </g>
      <g fill="url(#snd-shine)"><ellipse cx="178" cy="135" rx="35.5" ry="39.5"/><ellipse cx="250" cy="135" rx="49.5" ry="51.5"/></g>
      <circle cx="${SOUND_HOLE.x}" cy="${SOUND_HOLE.y}" r="19.5" fill="none" stroke="#f2d49a" stroke-width="1.2"/>
      <circle cx="${SOUND_HOLE.x}" cy="${SOUND_HOLE.y}" r="17" fill="none" stroke="#3b200d" stroke-width="2.6"/>
      <circle cx="${SOUND_HOLE.x}" cy="${SOUND_HOLE.y}" r="14" fill="url(#snd-hole)"/>
      <rect x="262" y="121" width="9" height="29" rx="2.5" fill="#3b200d"/><rect x="264" y="122" width="2" height="27" fill="#efe6d2"/>
      <g stroke="#f4eee0" stroke-width="1">${UKE_STRINGS.filter((_, i) => i !== 1).map((y) => `<line x1="10" y1="${y}" x2="265" y2="${y}"/>`).join("")}</g>
      <path d="M 10 ${UKE_STRINGS[1]} Q 138 ${UKE_STRINGS[1] - 6} 265 ${UKE_STRINGS[1]} Q 138 ${UKE_STRINGS[1] + 6} 10 ${UKE_STRINGS[1]} Z" fill="#fff" opacity="0.22"/>
      <path class="cover__string" d="M 10 ${UKE_STRINGS[1]} Q 138 ${UKE_STRINGS[1] - 6} 265 ${UKE_STRINGS[1]}" fill="none" stroke="#fffaf0" stroke-width="1.3"/>
      ${[[236, 58], [282, 44], [140, 66]].map(note).join("")}
    </svg>
  </div>`;

const SKY_HORIZON = 124;
const SKY_SUN = { x: 196, y: 127 };

/** 구름 한 덩이: 바닥이 납작하고 위가 몽글몽글. 아래쪽이 노을빛을 받도록 세로 그러데이션을 채운다 */
const skyCloud = (id, x, y, w) => `
  <linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y - w * 0.2}" x2="0" y2="${y + 3}">
    <stop offset="0" stop-color="#4a3c7c"/><stop offset="0.55" stop-color="#b0628e"/><stop offset="1" stop-color="#ffb08a"/>
  </linearGradient>
  <g fill="url(#${id})">
    <ellipse cx="${x}" cy="${y}" rx="${w / 2}" ry="${w * 0.045}"/>
    <ellipse cx="${x - w * 0.18}" cy="${y - w * 0.05}" rx="${w * 0.2}" ry="${w * 0.08}"/>
    <ellipse cx="${x + w * 0.06}" cy="${y - w * 0.09}" rx="${w * 0.17}" ry="${w * 0.11}"/>
    <ellipse cx="${x + w * 0.26}" cy="${y - w * 0.04}" rx="${w * 0.15}" ry="${w * 0.07}"/>
  </g>
  <path d="M ${x - w * 0.46} ${y + w * 0.035} H ${x + w * 0.44}" stroke="#ffd7a8" stroke-width="1.4" stroke-linecap="round" opacity="0.8"/>`;

/** 하늘과 노을: 위는 짙은 파랑, 해가 지는 지평선 쪽은 주황·빨강. 아래에서 노을빛을 받은 구름과 바다 위 햇빛 길 */
const skyCover = () => `
  <div class="cover cover--sky" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sun-air" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${SKY_HORIZON}">
          <stop offset="0" stop-color="#0b1a4a"/><stop offset="0.3" stop-color="#25438f"/><stop offset="0.55" stop-color="#6a5aa8"/>
          <stop offset="0.75" stop-color="#d9708e"/><stop offset="0.9" stop-color="#ff9a52"/><stop offset="1" stop-color="#ffd27a"/>
        </linearGradient>
        <linearGradient id="sun-sea" gradientUnits="userSpaceOnUse" x1="0" y1="${SKY_HORIZON}" x2="0" y2="190">
          <stop offset="0" stop-color="#d77a7a"/><stop offset="0.25" stop-color="#6a4a86"/><stop offset="1" stop-color="#141638"/>
        </linearGradient>
        <radialGradient id="sun-glow" gradientUnits="userSpaceOnUse" cx="${SKY_SUN.x}" cy="${SKY_SUN.y}" r="120">
          <stop offset="0" stop-color="#fff0b8" stop-opacity="0.95"/><stop offset="0.2" stop-color="#ffb860" stop-opacity="0.6"/>
          <stop offset="0.55" stop-color="#ff7a50" stop-opacity="0.2"/><stop offset="1" stop-color="#ff6a50" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="sun-sun" cx="0.45" cy="0.4"><stop offset="0" stop-color="#fffbe6"/><stop offset="0.5" stop-color="#ffd06a"/><stop offset="1" stop-color="#ff7a32"/></radialGradient>
        <clipPath id="sun-above"><rect width="360" height="${SKY_HORIZON}"/></clipPath>
      </defs>
      <rect width="360" height="190" fill="url(#sun-air)"/>
      ${coverStars(41, 16, [0, 360, 2, 36])}
      <g fill="#a8c8ff" opacity="0.7">${[[40, 24], [110, 34], [150, 16], [232, 28], [300, 14], [330, 40]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="1.6" class="cover__twinkle" style="animation-delay:${-i * 0.6}s"/>`).join("")}</g>
      <circle cx="${SKY_SUN.x}" cy="${SKY_SUN.y}" r="120" fill="url(#sun-glow)" class="cover__sky-glow"/>
      <g clip-path="url(#sun-above)"><g class="cover__sky-sun"><circle cx="${SKY_SUN.x}" cy="${SKY_SUN.y}" r="24" fill="url(#sun-sun)"/></g></g>
      ${skyCloud("sun-c0", 78, 66, 120)}${skyCloud("sun-c1", 268, 82, 140)}${skyCloud("sun-c2", 176, 44, 80)}
      <path d="M 250 ${SKY_HORIZON} Q 280 108 312 112 Q 340 104 362 110 V ${SKY_HORIZON} Z" fill="#6a3f6e" opacity="0.85"/>
      <rect y="${SKY_HORIZON}" width="360" height="${190 - SKY_HORIZON}" fill="url(#sun-sea)"/>
      <g stroke="#e9a0b0" stroke-opacity="0.25" stroke-width="1" stroke-linecap="round">
        ${[[30, 136, 40], [96, 150, 50], [250, 146, 36], [300, 162, 46], [40, 170, 56], [130, 182, 44], [250, 180, 60]].map(([x, y, w]) => `<line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}"/>`).join("")}
      </g>
      <g class="cover__sky-glitter" stroke="#ffd08a" stroke-linecap="round">
        ${[[128, 26, 2.2], [133, 20, 1.8], [139, 30, 1.6], [146, 16, 1.4], [154, 24, 1.3], [163, 12, 1.2], [173, 18, 1.1]]
          .map(([y, w, sw], i) => `<line x1="${SKY_SUN.x - w / 2 + (i % 2 ? 4 : -3)}" y1="${y}" x2="${SKY_SUN.x + w / 2 + (i % 2 ? 4 : -3)}" y2="${y}" stroke-width="${sw}" opacity="${(0.95 - i * 0.1).toFixed(2)}"/>`)
          .join("")}
      </g>
      <g fill="#1a1230">
        <path d="M -4 ${SKY_HORIZON + 6} L -4 96 Q 30 84 58 94 Q 84 102 104 116 Q 120 ${SKY_HORIZON} 140 ${SKY_HORIZON + 6} Z"/>
        <path d="M 44 92 L 46 66 L 52 66 L 54 93 Z"/><path d="M 43 66 h 12 l -2 -4 h -8 Z"/><path d="M 45 62 q 4 -6 8 0 Z"/>
        ${[[78, 100, 14], [90, 106, 11], [20, 92, 12]].map(([x, y, h]) => `<path d="M ${x} ${y - h} L ${x + h * 0.4} ${y} L ${x - h * 0.4} ${y} Z"/>`).join("")}
        <path d="M 274 136 h 22 l -4 4 h -15 Z"/><path d="M 284 135 V 116 L 295 134 Z"/><path d="M 283 135 V 119 L 276 134 Z"/>
      </g>
      <circle cx="49" cy="64" r="2.4" fill="#fff3b0" class="cover__sky-lamp"/>
      <path d="M 122 74 q 4 -4 8 0 q 4 -4 8 0 M 142 64 q 3 -3 6 0 q 3 -3 6 0" fill="none" stroke="#1a1230" stroke-width="1.6" stroke-linecap="round"/>
    </svg>
  </div>`;

const RAINBOW_COLORS = ["#ff3b30", "#ff9500", "#ffd60a", "#34c759", "#0a84ff", "#4f4fd8", "#9b5cf0"]; // 빨주노초파남보
const RB_CENTER = { x: 136, y: 206 };
const RB_DROP = { x: 298, y: 98, r: 24 };

/** 무지개 띠: 둥근 그러데이션을 고리 모양으로 칠해 일곱 색이 부드럽게 섞인다. reverse 면 쌍무지개(색 순서가 반대) */
const rbStops = (from, to, reverse) => {
  const colors = reverse ? [...RAINBOW_COLORS] : [...RAINBOW_COLORS].reverse();
  const step = (to - from) / (colors.length + 1);
  return [
    `<stop offset="${from}" stop-color="${colors[0]}" stop-opacity="0"/>`,
    ...colors.map((c, i) => `<stop offset="${(from + step * (i + 1)).toFixed(3)}" stop-color="${c}"/>`),
    `<stop offset="${to}" stop-color="${colors.at(-1)}" stop-opacity="0"/>`,
  ].join("");
};

/** 빗방울 둘레의 점 (각도는 도) */
const rbOnDrop = (deg) => [RB_DROP.x + RB_DROP.r * Math.cos((deg * Math.PI) / 180), RB_DROP.y + RB_DROP.r * Math.sin((deg * Math.PI) / 180)].map((v) => v.toFixed(1));

/** 무지개: 비구름이 물러난 하늘에 일곱 색 무지개. 오른쪽 큰 빗방울에 들어간 햇빛이 꺾이고 되비쳐 여러 색으로 갈라져 나온다 */
function rainbowCover() {
  const [enter, back, exit] = [rbOnDrop(-28), rbOnDrop(158), rbOnDrop(78)];
  const { x, y, r } = RB_DROP;
  const drop = `M ${x} ${y - r - 14} C ${x + 3} ${y - r - 7} ${x + r} ${y - r * 0.55} ${x + r} ${y} A ${r} ${r} 0 0 1 ${x - r} ${y} C ${x - r} ${y - r * 0.55} ${x - 3} ${y - r - 7} ${x} ${y - r - 14} Z`;
  const fan = RAINBOW_COLORS.map((c, i) => `<line x1="${exit[0]}" y1="${exit[1]}" x2="${(270 + i * 8).toFixed(1)}" y2="${(170 - i * 3).toFixed(1)}" stroke="${c}"/>`).join("");
  const rain = Array.from({ length: 16 }, (_, i) => {
    const rx = 6 + i * 13;
    return `<line x1="${rx}" y1="${24 + (i % 3) * 6}" x2="${rx - 18}" y2="150" style="animation-delay:${(-i * 0.29).toFixed(2)}s"/>`;
  }).join("");
  return `
    <div class="cover cover--rainbow" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="rb-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b78bf"/><stop offset="0.55" stop-color="#93c2ec"/><stop offset="0.8" stop-color="#dff0fb"/></linearGradient>
          <radialGradient id="rb-sunlight" gradientUnits="userSpaceOnUse" cx="372" cy="-8" r="150">
            <stop offset="0" stop-color="#fffbe0"/><stop offset="0.25" stop-color="#fff3b8" stop-opacity="0.7"/><stop offset="1" stop-color="#fff3b8" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="rb-cloud" gradientUnits="userSpaceOnUse" x1="0" y1="-10" x2="0" y2="50"><stop offset="0" stop-color="#3d4458"/><stop offset="0.6" stop-color="#6b7488"/><stop offset="1" stop-color="#a7b0c2"/></linearGradient>
          <radialGradient id="rb-bow" gradientUnits="userSpaceOnUse" cx="${RB_CENTER.x}" cy="${RB_CENTER.y}" r="140">
            <stop offset="0.55" stop-color="#fff" stop-opacity="0"/><stop offset="0.74" stop-color="#fff" stop-opacity="0.22"/>${rbStops(0.76, 0.98, false)}
          </radialGradient>
          <radialGradient id="rb-bow2" gradientUnits="userSpaceOnUse" cx="${RB_CENTER.x}" cy="${RB_CENTER.y}" r="178">${rbStops(0.86, 0.99, true)}</radialGradient>
          <linearGradient id="rb-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8cc7a0"/><stop offset="1" stop-color="#6aa884"/></linearGradient>
          <linearGradient id="rb-near" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ad466"/><stop offset="0.5" stop-color="#5fae4a"/><stop offset="1" stop-color="#2f7a36"/></linearGradient>
          <radialGradient id="rb-drop" cx="0.62" cy="0.35" r="0.75"><stop offset="0" stop-color="#ffffff" stop-opacity="0.95"/><stop offset="0.45" stop-color="#c8e8ff" stop-opacity="0.75"/><stop offset="1" stop-color="#4f9ee0" stop-opacity="0.85"/></radialGradient>
          <radialGradient id="rb-tree" cx="0.65" cy="0.3"><stop offset="0" stop-color="#8fd06a"/><stop offset="1" stop-color="#2b6a2e"/></radialGradient>
        </defs>
        <rect width="360" height="190" fill="url(#rb-sky)"/>
        <circle cx="372" cy="-8" r="150" fill="url(#rb-sunlight)"/>
        <g stroke="#fffbe0" stroke-width="10" opacity="0.18" stroke-linecap="round">
          <line x1="350" y1="6" x2="250" y2="60"/><line x1="356" y1="16" x2="300" y2="90"/><line x1="336" y1="2" x2="220" y2="30"/>
        </g>
        <g class="cover__rb-rain" stroke="#eef6ff" stroke-width="1.2" stroke-linecap="round" opacity="0.5">${rain}</g>
        <circle cx="${RB_CENTER.x}" cy="${RB_CENTER.y}" r="178" fill="url(#rb-bow2)" opacity="0.26"/>
        <circle cx="${RB_CENTER.x}" cy="${RB_CENTER.y}" r="140" fill="url(#rb-bow)" class="cover__rb-bow"/>
        <g fill="url(#rb-cloud)">
          <ellipse cx="40" cy="14" rx="70" ry="24"/><ellipse cx="110" cy="6" rx="56" ry="20"/><ellipse cx="172" cy="0" rx="46" ry="14"/>
          <circle cx="26" cy="28" r="20"/><circle cx="62" cy="30" r="17"/><circle cx="96" cy="24" r="15"/><circle cx="128" cy="18" r="13"/><circle cx="156" cy="12" r="11"/>
          <ellipse cx="0" cy="38" rx="22" ry="13"/>
        </g>
        <path d="M 10 46 Q 26 52 44 44 Q 62 50 80 42 Q 98 44 110 36 Q 128 34 140 28" fill="none" stroke="#d6deea" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
        <path d="M 0 150 Q 60 128 130 142 T 260 136 T 360 140 V 190 H 0 Z" fill="url(#rb-far)"/>
        <path d="M 0 168 Q 80 146 170 160 T 360 150 V 190 H 0 Z" fill="url(#rb-near)"/>
        <ellipse cx="96" cy="174" rx="34" ry="5" fill="#cfe8fb" opacity="0.85"/>
        <path d="M 72 174 q 24 -6 48 0" fill="none" stroke="#ff9a8a" stroke-width="1.2" opacity="0.7"/>
        ${[[200, 150, 9], [214, 152, 7], [40, 158, 8], [330, 146, 10]].map(([tx, ty, tr]) => `<rect x="${tx - 1.2}" y="${ty}" width="2.4" height="${tr}" fill="#5a3a1e"/><circle cx="${tx}" cy="${ty - tr * 0.3}" r="${tr}" fill="url(#rb-tree)"/>`).join("")}
        <path d="${drop}" fill="url(#rb-drop)" stroke="#ffffff" stroke-opacity="0.8" stroke-width="1.2"/>
        <path d="M 352 58 L ${enter.join(" ")}" stroke="#fff6c8" stroke-width="4" opacity="0.5" stroke-linecap="round"/>
        <path class="cover__rb-light" d="M 352 58 L ${enter.join(" ")} L ${back.join(" ")} L ${exit.join(" ")}" fill="none" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
        <g class="cover__rb-fan" stroke-width="2.6" stroke-linecap="round">${fan}</g>
        <ellipse cx="${x - 8}" cy="${y - 8}" rx="4" ry="6" fill="#fff" opacity="0.7" transform="rotate(30 ${x - 8} ${y - 8})"/>
      </svg>
    </div>`;
}

const RGB_CENTER = { x: 170, y: 76 }; // 세 빛이 겹치는 스크린 가운데
const RGB_SPOT_R = 33;
const RGB_LIGHTS = [
  { id: "r", color: "#ff2a1a", dir: [-0.866, 0.5], lamp: [104, 168] },
  { id: "g", color: "#1aff3a", dir: [0, -1], lamp: [170, 176] },
  { id: "b", color: "#2a5bff", dir: [0.866, 0.5], lamp: [236, 168] },
].map((light) => ({ ...light, spot: [RGB_CENTER.x + light.dir[0] * 17, RGB_CENTER.y + light.dir[1] * 17] }));

/** 무대 조명 하나: 스크린 위 제 빛 동그라미를 겨눈 둥근 통과 스탠드 */
function rgbLamp({ id, color, lamp: [x, y], spot: [sx, sy] }) {
  const angle = ((Math.atan2(sx - x, y - sy) * 180) / Math.PI).toFixed(1);
  return `
    <line x1="${x}" y1="${y}" x2="${x}" y2="${y + 14}" stroke="#8d93a6" stroke-width="1.6"/>
    <ellipse cx="${x}" cy="${y + 14}" rx="8" ry="2.4" fill="#1d2030"/>
    <g transform="translate(${x} ${y}) rotate(${angle})">
      <rect x="-7" y="-9" width="14" height="17" rx="3" fill="url(#rgb-can)"/>
      <rect x="-7.4" y="-1" width="14.8" height="2.2" fill="${color}"/>
      <ellipse cx="0" cy="-9" rx="7" ry="2.4" fill="${color}"/>
      <ellipse class="cover__rgb-glow" cx="0" cy="-10" rx="11" ry="5" fill="url(#rgb-glow-${id})"/>
    </g>`;
}

/** 빛의 삼원색: 빨강·초록·파랑 조명이 어두운 스크린에 겹쳐 노랑·청록·자홍·하양이 생긴다. 오른쪽 휴대폰 돋보기 속 노란 해는 빨강·초록 점뿐이다 */
function rgbCover() {
  const { x: cx, y: cy } = RGB_CENTER;
  const beams = RGB_LIGHTS.map(({ id, lamp: [x, y], spot: [sx, sy] }) => {
    // 조명에서 동그라미 양쪽 가장자리로 퍼지는 빛줄기 (빛 방향에 수직인 두 점)
    const [nx, ny] = [-(sy - y), sx - x].map((v) => v / Math.hypot(sx - x, sy - y));
    const edge = (s) => `${(sx + nx * RGB_SPOT_R * 0.8 * s).toFixed(1)},${(sy + ny * RGB_SPOT_R * 0.8 * s).toFixed(1)}`;
    return `<polygon class="cover__rgb-beam" points="${x - 3},${y - 9} ${x + 3},${y - 9} ${edge(1)} ${edge(-1)}" fill="url(#rgb-beam-${id})"/>`;
  }).join("");
  const spots = RGB_LIGHTS.map(({ id, spot: [sx, sy], dir: [dx, dy] }) =>
    `<circle class="cover__rgb-spot" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${RGB_SPOT_R}" fill="url(#rgb-spot-${id})" style="--dx:${dx * 6}px;--dy:${dy * 6}px"/>`).join("");
  // 돋보기 속 부분 화소: 노란 해라서 빨강·초록만 켜지고 파랑은 꺼져 있다
  const subpixels = [];
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      ["#ff3a2a", "#3aff4a", "#1a2450"].forEach((fill, k) => {
        subpixels.push(`<rect x="${(306 + col * 9 + k * 3).toFixed(1)}" y="${66 + row * 9}" width="2.3" height="7.4" rx="0.8" fill="${fill}"/>`);
      });
    }
  }
  return `
    <div class="cover cover--rgb" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="rgb-room" cx="0.45" cy="0.35" r="0.85"><stop offset="0" stop-color="#1c1838"/><stop offset="1" stop-color="#06070f"/></radialGradient>
          <linearGradient id="rgb-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a22"/><stop offset="1" stop-color="#140d0a"/></linearGradient>
          <radialGradient id="rgb-pool" gradientUnits="userSpaceOnUse" cx="170" cy="170" r="110"><stop offset="0" stop-color="#ffe2b8" stop-opacity="0.22"/><stop offset="1" stop-color="#ffe2b8" stop-opacity="0"/></radialGradient>
          <linearGradient id="rgb-curtain" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#1a1230"/><stop offset="0.25" stop-color="#3a2866"/><stop offset="0.5" stop-color="#1c1434"/><stop offset="0.75" stop-color="#36255f"/><stop offset="1" stop-color="#160f2a"/>
          </linearGradient>
          <linearGradient id="rgb-can" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1a1c26"/><stop offset="0.45" stop-color="#5a6074"/><stop offset="1" stop-color="#14161e"/></linearGradient>
          ${RGB_LIGHTS.map(({ id, color, lamp: [x, y], spot: [sx, sy] }) => `
          <radialGradient id="rgb-spot-${id}"><stop offset="0" stop-color="${color}"/><stop offset="0.9" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>
          <radialGradient id="rgb-glow-${id}"><stop offset="0" stop-color="#ffffff" stop-opacity="0.9"/><stop offset="0.35" stop-color="${color}" stop-opacity="0.8"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>
          <linearGradient id="rgb-beam-${id}" gradientUnits="userSpaceOnUse" x1="${x}" y1="${y}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}"><stop offset="0" stop-color="${color}" stop-opacity="0.6"/><stop offset="0.6" stop-color="${color}" stop-opacity="0.14"/><stop offset="0.85" stop-color="${color}" stop-opacity="0"/></linearGradient>`).join("")}
          <linearGradient id="rgb-phone" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a3f55"/><stop offset="1" stop-color="#0d0f16"/></linearGradient>
          <linearGradient id="rgb-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="0.5" stop-color="#d9a441"/><stop offset="1" stop-color="#7a5418"/></linearGradient>
          <radialGradient id="rgb-shine" cx="0.3" cy="0.25" r="0.6"><stop offset="0" stop-color="#ffffff" stop-opacity="0.35"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
          <clipPath id="rgb-screen"><rect x="76" y="16" width="188" height="122" rx="2"/></clipPath>
          <clipPath id="rgb-lens"><circle cx="321" cy="83" r="15"/></clipPath>
        </defs>
        <rect width="360" height="190" fill="url(#rgb-room)"/>
        <path d="M 0 0 H 30 Q 24 80 34 160 H 0 Z" fill="url(#rgb-curtain)"/>
        <rect y="150" width="360" height="40" fill="url(#rgb-floor)"/>
        <g stroke="#000" stroke-opacity="0.28" stroke-width="0.8"><line x1="0" y1="160" x2="360" y2="160"/><line x1="0" y1="173" x2="360" y2="173"/></g>
        <rect y="150" width="360" height="40" fill="url(#rgb-pool)"/>
        <rect x="72" y="12" width="196" height="130" rx="4" fill="#20232f"/>
        <rect x="84" y="142" width="3" height="10" fill="#20232f"/><rect x="253" y="142" width="3" height="10" fill="#20232f"/>
        <g clip-path="url(#rgb-screen)" class="cover__rgb-mix">
          <rect x="76" y="16" width="188" height="122" fill="#111320"/>
          ${spots}
        </g>
        <g class="cover__rgb-mix">${beams}</g>
        ${RGB_LIGHTS.map(rgbLamp).join("")}
        <rect x="282" y="148" width="64" height="18" rx="3" fill="#2c3044"/><rect x="282" y="148" width="64" height="3" fill="#454b66"/>
        <rect x="288" y="52" width="52" height="98" rx="8" fill="url(#rgb-phone)" transform="rotate(-6 314 101)"/>
        <g transform="rotate(-6 314 101)" shape-rendering="crispEdges">
          <rect x="292" y="58" width="44" height="86" fill="#1f4bff"/>
          <circle cx="322" cy="79" r="9" fill="#ffe43a" shape-rendering="auto"/>
          <path d="M 296 94 h 4 v -3 h 8 v 3 h 4 v 4 h -16 Z" fill="#ffffff"/>
          <rect x="292" y="108" width="44" height="10" fill="#2ee6f0"/>
          <rect x="292" y="118" width="44" height="26" fill="#2fd14a"/>
          <path d="M 298 126 h 3 v 3 h 3 v 3 h -3 v 3 h -3 v -3 h -3 v -3 h 3 Z" fill="#ff3cf0"/>
          <path d="M 324 124 h 3 v 3 h 3 v 3 h -3 v 3 h -3 v -3 h -3 v -3 h 3 Z" fill="#ff2a1a"/>
        </g>
        <g class="cover__rgb-lens">
          <g clip-path="url(#rgb-lens)"><rect x="304" y="66" width="36" height="36" fill="#05060a"/>${subpixels.join("")}<circle cx="321" cy="83" r="15" fill="url(#rgb-shine)"/></g>
          <circle cx="321" cy="83" r="15.5" fill="none" stroke="url(#rgb-brass)" stroke-width="3.2"/>
          <line x1="332" y1="94" x2="345" y2="108" stroke="#5a2f1c" stroke-width="4.4" stroke-linecap="round"/>
          <line x1="332" y1="94" x2="335" y2="97.5" stroke="url(#rgb-brass)" stroke-width="4.4"/>
        </g>
      </svg>
    </div>`;
}

/** cover.kind → 표지 HTML */
export const covers = {
  wing: wingCover,
  shadow: shadowCover,
  sound: soundCover,
  sky: skyCover,
  rainbow: rainbowCover,
  rgb: rgbCover,
};
