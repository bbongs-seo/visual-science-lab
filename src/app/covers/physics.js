/* 「빛과 파동 · 일상 속 물리」 묶음 레슨들의 카드 표지 (SVG). 묶음 카드 표지는 묶음 안 첫 레슨의 표지를 쓴다 */

import { createAirfoil } from "../../shared/flow.js";
import { magnetField } from "../../shared/magnet.js";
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

const RGB_R = 40; // 빛 동그라미 반지름. 세 중심이 서로 반지름만큼 떨어져 꽃잎 모양 겹침이 또렷하다
const RGB_FLOOR = 146; // 무대 바닥선: 바닥 반사는 이 선을 축으로 뒤집는다
const RGB_LIGHTS = [
  { id: "r", color: "#ff1a0d", disc: [160, 61], lamp: [52, 136], out: [-0.866, -0.5] },
  { id: "g", color: "#12ff2a", disc: [200, 61], lamp: [308, 136], out: [0.866, -0.5] },
  { id: "b", color: "#1f3dff", disc: [180, 95.6], lamp: [180, 158], out: [0, 1] },
].map((light) => {
  const [[x, y], [cx, cy]] = [light.lamp, light.disc];
  const len = Math.hypot(cx - x, cy - y);
  const dir = [(cx - x) / len, (cy - y) / len];
  return { ...light, dir, norm: [-dir[1], dir[0]], lens: [x + dir[0] * 16, y + dir[1] * 16] };
});
const rgbXY = (x, y) => `${x.toFixed(1)},${y.toFixed(1)}`;

/** 세 빛 동그라미: 가장자리가 또렷하고, screen 으로 겹쳐 노랑·청록·자홍·하양이 생긴다 */
const rgbDiscs = () =>
  `<g class="cover__rgb-discs">${RGB_LIGHTS.map(({ color, disc: [cx, cy], out: [ox, oy] }) =>
    `<circle class="cover__rgb-disc" cx="${cx}" cy="${cy}" r="${RGB_R}" fill="${color}" style="--ox:${ox * 2.5}px;--oy:${oy * 2.5}px"/>`).join("")}</g>`;

/** 무대 조명 하나: 바닥 스탠드 위 원통형 조명. 앞쪽 렌즈가 제 색으로 하얗게 달아오른다 */
function rgbLamp({ id, color, lamp: [x, y], dir: [dx, dy] }) {
  const angle = ((Math.atan2(dx, -dy) * 180) / Math.PI).toFixed(1);
  const foot = y + 15;
  return `
    <ellipse cx="${x}" cy="${foot + 1}" rx="28" ry="5" fill="${color}" opacity="0.3" filter="url(#rgb-soft)"/>
    <path d="M ${x - 9} ${foot} L ${x} ${y + 2} L ${x + 9} ${foot}" fill="none" stroke="#3a3f52" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="${x}" cy="${foot}" rx="10" ry="2.2" fill="#0c0d14"/>
    <g transform="translate(${x} ${y}) rotate(${angle}) scale(1.25)">
      <path d="M -9 -2 V 6 Q -9 9 -6 9 H 6 Q 9 9 9 6 V -2" fill="none" stroke="#4a5066" stroke-width="1.6"/>
      <rect x="-8" y="-9" width="16" height="16" rx="3" fill="url(#rgb-can)"/>
      <rect x="-6" y="5" width="12" height="4" rx="1.5" fill="#12131b"/>
      <path d="M -9 -10 L -12.5 -17 M 9 -10 L 12.5 -17" stroke="#2a2e3e" stroke-width="2.4" stroke-linecap="round"/>
      <rect x="-9.5" y="-12" width="19" height="4" rx="1.5" fill="#262a38"/>
      <ellipse cx="0" cy="-12.5" rx="8" ry="2.6" fill="${color}"/>
      <ellipse cx="0" cy="-12.8" rx="4.5" ry="1.4" fill="#ffffff" opacity="0.9"/>
    </g>
    <circle class="cover__rgb-flare" cx="${x + dx * 16}" cy="${y + dy * 16}" r="18" fill="url(#rgb-flare-${id})"/>`;
}

/** 빛의 삼원색: 어두운 무대에서 빨강·초록·파랑 조명이 흰 스크린에 빛을 모은다. 겹친 곳은 노랑·청록·자홍, 가운데는 하양 */
function rgbCover() {
  const beams = RGB_LIGHTS.map(({ id, lens: [lx, ly], disc: [cx, cy], norm: [nx, ny] }, i) =>
    `<polygon class="cover__rgb-beam" style="animation-delay:${-i * 1.1}s" points="${rgbXY(lx + nx * 7, ly + ny * 7)} ${rgbXY(cx + nx * RGB_R, cy + ny * RGB_R)} ${rgbXY(cx - nx * RGB_R, cy - ny * RGB_R)} ${rgbXY(lx - nx * 7, ly - ny * 7)}" fill="url(#rgb-beam-${id})"/>`).join("");
  // 빛줄기 속에 떠다니는 먼지: 빛이 지나가는 길이 보이게 한다
  const motes = RGB_LIGHTS.flatMap(({ lens: [lx, ly], disc: [cx, cy], norm: [nx, ny] }, i) =>
    [0.3, 0.55, 0.75].map((t, k) => {
      const side = ((k + i) % 3) - 1;
      return `<circle cx="${(lx + (cx - lx) * t + nx * side * 6).toFixed(1)}" cy="${(ly + (cy - ly) * t + ny * side * 6).toFixed(1)}" r="${k === 1 ? 1.1 : 0.8}" style="animation-delay:${-(i * 3 + k) * 0.7}s"/>`;
    })).join("");
  return `
    <div class="cover cover--rgb" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="rgb-wall" gradientUnits="userSpaceOnUse" cx="180" cy="70" r="210"><stop offset="0" stop-color="#2a2550"/><stop offset="0.45" stop-color="#14122c"/><stop offset="1" stop-color="#05050d"/></radialGradient>
          <linearGradient id="rgb-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d1626"/><stop offset="1" stop-color="#07060b"/></linearGradient>
          <linearGradient id="rgb-curtain" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#1b0a1e"/><stop offset="0.2" stop-color="#4a1838"/><stop offset="0.4" stop-color="#22091f"/><stop offset="0.6" stop-color="#4a1838"/><stop offset="0.8" stop-color="#250b22"/><stop offset="1" stop-color="#3e1430"/>
          </linearGradient>
          <linearGradient id="rgb-screen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#262734"/><stop offset="1" stop-color="#1a1b25"/></linearGradient>
          <linearGradient id="rgb-can" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#14151d"/><stop offset="0.4" stop-color="#5c6278"/><stop offset="0.55" stop-color="#3c4154"/><stop offset="1" stop-color="#101118"/></linearGradient>
          <radialGradient id="rgb-hot" gradientUnits="userSpaceOnUse" cx="180" cy="72" r="22"><stop offset="0" stop-color="#ffffff" stop-opacity="0.7"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0.25"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
          <linearGradient id="rgb-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.75"/><stop offset="0.8" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <mask id="rgb-reflect" maskUnits="userSpaceOnUse" x="0" y="${RGB_FLOOR}" width="360" height="${190 - RGB_FLOOR}"><rect y="${RGB_FLOOR}" width="360" height="${190 - RGB_FLOOR}" fill="url(#rgb-fade)"/></mask>
          <filter id="rgb-bloom" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
          <filter id="rgb-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5"/></filter>
          ${RGB_LIGHTS.map(({ id, color, lens: [lx, ly], disc: [cx, cy] }) => `
          <linearGradient id="rgb-beam-${id}" gradientUnits="userSpaceOnUse" x1="${lx.toFixed(1)}" y1="${ly.toFixed(1)}" x2="${cx}" y2="${cy}"><stop offset="0" stop-color="${color}" stop-opacity="0.75"/><stop offset="0.5" stop-color="${color}" stop-opacity="0.3"/><stop offset="0.8" stop-color="${color}" stop-opacity="0.12"/><stop offset="1" stop-color="${color}" stop-opacity="0.04"/></linearGradient>
          <radialGradient id="rgb-flare-${id}"><stop offset="0" stop-color="#ffffff" stop-opacity="0.9"/><stop offset="0.25" stop-color="${color}" stop-opacity="0.7"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`).join("")}
        </defs>
        <rect width="360" height="190" fill="url(#rgb-wall)"/>
        <path d="M -2 0 H 34 Q 26 70 30 ${RGB_FLOOR} H -2 Z" fill="url(#rgb-curtain)"/>
        <path d="M 362 0 H 326 Q 334 70 330 ${RGB_FLOOR} H 362 Z" fill="url(#rgb-curtain)"/>
        <rect y="${RGB_FLOOR}" width="360" height="${190 - RGB_FLOOR}" fill="url(#rgb-floor)"/>
        <line x1="0" y1="${RGB_FLOOR}" x2="360" y2="${RGB_FLOOR}" stroke="#4a3a5a" stroke-width="1" opacity="0.7"/>
        <g mask="url(#rgb-reflect)">
          <g transform="translate(0 ${RGB_FLOOR * 2}) scale(1 -1)" filter="url(#rgb-soft)">
            <rect x="98" y="8" width="164" height="132" fill="url(#rgb-screen)"/>
            ${rgbDiscs()}
          </g>
        </g>
        <path d="M 112 140 L 108 ${RGB_FLOOR + 1} M 248 140 L 252 ${RGB_FLOOR + 1}" stroke="#15161f" stroke-width="3" stroke-linecap="round"/>
        <rect x="94" y="4" width="172" height="140" rx="3" fill="#0d0e15"/>
        <rect x="98" y="8" width="164" height="132" fill="url(#rgb-screen)"/>
        <rect x="94.5" y="4.5" width="171" height="139" rx="3" fill="none" stroke="#3c3f56" stroke-width="1"/>
        <g class="cover__rgb-bloom" filter="url(#rgb-bloom)" opacity="0.85">${rgbDiscs()}</g>
        <g class="cover__rgb-beams">${beams}</g>
        ${rgbDiscs()}
        <circle cx="180" cy="72" r="22" fill="url(#rgb-hot)" class="cover__rgb-hot"/>
        <g class="cover__rgb-motes" fill="#ffffff">${motes}</g>
        ${RGB_LIGHTS.map(rgbLamp).join("")}
      </svg>
    </div>`;
}

/* 롤러코스터: 첫 언덕 꼭대기에서 막 떨어지는 차, 노을 해를 품은 물방울 고리 */
// 레일 가운데 선: 체인 언덕 → 꼭대기 → 70° 내리막 → 물방울 고리 → 오른쪽으로 빠져나간다 (이음매마다 방향이 이어진다)
const CST_TRACK =
  "M -24 165 L 72 39 Q 82 26 94 30 Q 102 33 106 46 L 136 132 Q 146 158 176 159 C 236 160 284 142 285 98 C 286 54 254 38 236 38 C 216 38 193 56 194 92 C 195 130 228 156 292 160 L 372 160";
const CST_LIFT_Y = (x) => 165 - (x + 24) * 1.3125; // 체인 언덕 직선 위 높이
const CST_DROP = { x: 128.5, y: 110.5, deg: 70.8 }; // 내리막 위 맨 앞 차 코 끝과 내리막 기울기
const CST_SUN = { x: 238, y: 104 };

/** 차 한 칸 (레일 방향이 +x, 위가 -y). 손님 둘이 두 팔을 번쩍 든다 */
const cstCar = (x, fill) => `
  <g transform="translate(${x} 0)">
    <circle cx="-17" cy="-1.6" r="2" fill="#1a0d1e"/><circle cx="-5" cy="-1.6" r="2" fill="#1a0d1e"/>
    <path d="M -22 -3 V -8 Q -22 -10.5 -19.5 -10.5 H -3 Q 1.5 -10.5 2 -6 L 2 -3 Z" fill="${fill}"/>
    <rect x="-21.5" y="-6.4" width="23" height="1.3" fill="#fff6e0" opacity="0.85"/>
    <path d="M -21 -9.6 H -4" stroke="#fff" stroke-width="0.9" opacity="0.6" stroke-linecap="round"/>
    ${[-16, -8].map((hx, i) => `
      <path d="M ${hx - 1.5} -12 L ${hx - 5} -19.5 M ${hx + 1.5} -12 L ${hx + 2.5} -20" stroke="${i ? "#c68642" : "#f1c9a0"}" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="${hx}" cy="-12.8" r="2.6" fill="${i ? "#c68642" : "#f1c9a0"}"/>
      <path d="M ${hx - 2.6} -13 A 2.6 2.6 0 0 1 ${hx + 2.6} -13 Z" fill="${i ? "#2a1a10" : "#6b3a1e"}"/>`).join("")}
  </g>`;

function coasterCover() {
  const lift = [-8, 8, 24, 40, 56];
  const supports = [
    ...lift.map((x) => [x, CST_LIFT_Y(x) + 3]),
    [114, 72], [126, 106],
  ];
  const braces = lift.slice(0, -1).map((x, i) => {
    const x2 = lift[i + 1];
    const y = Math.max(CST_LIFT_Y(x), CST_LIFT_Y(x2)) + 6;
    return `<path d="M ${x} 172 L ${x2} ${y} M ${x2} 172 L ${x} ${y}"/>`;
  }).join("");
  const bulbs = [-4, 6, 16, 26, 36, 46, 56, 66].map((x, i) =>
    `<circle class="cover__cst-bulb" cx="${x}" cy="${(CST_LIFT_Y(x) - 4.5).toFixed(1)}" r="1.4" style="animation-delay:${(-i * 0.35).toFixed(2)}s"/>`).join("");
  const wheelBulbs = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return `<circle cx="${(328 + Math.cos(a) * 30).toFixed(1)}" cy="${(120 + Math.sin(a) * 30).toFixed(1)}" r="1.1"/>`;
  }).join("");
  const spokes = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI;
    const [dx, dy] = [Math.cos(a) * 30, Math.sin(a) * 30];
    return `<line x1="${(328 - dx).toFixed(1)}" y1="${(120 - dy).toFixed(1)}" x2="${(328 + dx).toFixed(1)}" y2="${(120 + dy).toFixed(1)}"/>`;
  }).join("");
  return `
    <div class="cover cover--coaster" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="cst-sky" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="150">
            <stop offset="0" stop-color="#1c1650"/><stop offset="0.35" stop-color="#55327f"/><stop offset="0.62" stop-color="#c85478"/>
            <stop offset="0.84" stop-color="#ff8f4e"/><stop offset="1" stop-color="#ffcf78"/>
          </linearGradient>
          <radialGradient id="cst-glow" gradientUnits="userSpaceOnUse" cx="${CST_SUN.x}" cy="${CST_SUN.y}" r="130">
            <stop offset="0" stop-color="#fff1b8" stop-opacity="0.9"/><stop offset="0.22" stop-color="#ffb35c" stop-opacity="0.55"/>
            <stop offset="0.6" stop-color="#ff6f5a" stop-opacity="0.15"/><stop offset="1" stop-color="#ff6f5a" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="cst-sun" cx="0.45" cy="0.4"><stop offset="0" stop-color="#fffbe8"/><stop offset="0.55" stop-color="#ffd36e"/><stop offset="1" stop-color="#ff8a3a"/></radialGradient>
          <linearGradient id="cst-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3e2152"/><stop offset="1" stop-color="#110a22"/></linearGradient>
          <linearGradient id="cst-car" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0a0"/><stop offset="0.5" stop-color="#ffc531"/><stop offset="1" stop-color="#d98a12"/></linearGradient>
          <linearGradient id="cst-car2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8fff0"/><stop offset="0.5" stop-color="#24c1b4"/><stop offset="1" stop-color="#11807a"/></linearGradient>
          <filter id="cst-blur" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="1.6"/></filter>
          <filter id="cst-soft" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="4"/></filter>
        </defs>
        <rect width="360" height="190" fill="url(#cst-sky)"/>
        ${coverStars(57, 14, [0, 360, 2, 40])}
        <g fill="#ffb08a" opacity="0.5">
          <ellipse cx="150" cy="56" rx="58" ry="3"/><ellipse cx="178" cy="50" rx="30" ry="2.4"/><ellipse cx="320" cy="44" rx="44" ry="2.6"/>
        </g>
        <circle class="cover__cst-glow" cx="${CST_SUN.x}" cy="${CST_SUN.y}" r="130" fill="url(#cst-glow)"/>
        <circle cx="${CST_SUN.x}" cy="${CST_SUN.y}" r="24" fill="url(#cst-sun)"/>
        <g class="cover__cst-wheel" style="transform-origin:328px 120px" stroke="#6a3a78" stroke-width="1" fill="none" opacity="0.75">
          <circle cx="328" cy="120" r="30" stroke-width="1.6"/>${spokes}
          <g class="cover__cst-wheel-lights" fill="#ffe7a8" stroke="none">${wheelBulbs}</g>
        </g>
        <path d="M 316 152 L 328 120 L 340 152" fill="none" stroke="#5a2f6e" stroke-width="2"/>
        <path d="M -4 152 Q 30 140 60 146 T 130 144 T 200 148 T 270 142 T 364 146 V 190 H -4 Z" fill="#4a2660"/>
        <rect y="150" width="360" height="40" fill="url(#cst-ground)"/>
        <ellipse class="cover__cst-glow" cx="${CST_SUN.x}" cy="157" rx="78" ry="6" fill="#ffb35c" opacity="0.45" filter="url(#cst-soft)"/>
        <g fill="#2a1540">${[[146, 151, 9], [156, 152, 6], [302, 150, 10], [350, 151, 8], [20, 152, 7]].map(([x, y, h]) => `<path d="M ${x} ${y - h} L ${x + h * 0.38} ${y} L ${x - h * 0.38} ${y} Z"/>`).join("")}</g>
        <g stroke="#3a1c4c" stroke-width="2" stroke-linecap="round">
          ${supports.map(([x, y]) => `<line x1="${x}" y1="${y}" x2="${x}" y2="174"/>`).join("")}
          <line x1="285" y1="104" x2="289" y2="176"/><line x1="194" y1="98" x2="190" y2="176"/>
        </g>
        <g stroke="#3a1c4c" stroke-width="0.9" fill="none" opacity="0.8">${braces}</g>
        <g fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path d="${CST_TRACK}" stroke="#2a0f2a" stroke-width="8" stroke-dasharray="0.9 3.1"/>
          <path d="${CST_TRACK}" stroke="#2a0f2a" stroke-width="5.6"/>
          <path d="${CST_TRACK}" stroke="#e0313f" stroke-width="3.8"/>
          <path d="${CST_TRACK}" stroke="#ffc796" stroke-width="0.9" transform="translate(0.6 -1.4)" opacity="0.85"/>
        </g>
        <g fill="#fff3c4">
          <g filter="url(#cst-blur)" opacity="0.9">${bulbs}</g>
          ${bulbs}
        </g>
        <g transform="translate(${CST_DROP.x} ${CST_DROP.y}) rotate(${CST_DROP.deg})">
          <g class="cover__cst-speed" stroke="#ffffff" stroke-linecap="round" fill="none">
            <line x1="-22" y1="-36" x2="-60" y2="-36" stroke-width="1.4" opacity="0.75"/>
            <line x1="-40" y1="-28" x2="-76" y2="-28" stroke-width="1.1" opacity="0.55" style="animation-delay:-0.2s"/>
            <line x1="4" y1="-30" x2="-18" y2="-30" stroke-width="1" opacity="0.5" style="animation-delay:-0.1s"/>
            <line x1="-70" y1="-14" x2="-88" y2="-14" stroke-width="0.9" opacity="0.4" style="animation-delay:-0.35s"/>
          </g>
          <g class="cover__cst-train"><g transform="scale(1.35)">
            ${cstCar(-26, "url(#cst-car2)")}${cstCar(0, "url(#cst-car)")}
            <path d="M 2 -6 Q 5 -6 5 -4.2 L 2 -3 Z" fill="#ff5a4e"/>
          </g></g>
        </g>
        <g fill="#0b0618">
          <path d="M -4 190 V 174 Q 14 162 30 170 Q 44 160 58 172 Q 70 168 78 190 Z"/>
          <path d="M 300 190 Q 312 170 328 176 Q 344 164 364 172 V 190 Z"/>
        </g>
      </svg>
    </div>`;
}

/* 전자석: 따뜻한 작업등 아래 종이 위에 놓인 구리 코일. 철가루가 N극에서 S극으로 휘어 도는 자기력선을 그리고,
   클립이 못 끝으로 끌려와 매달린다. 자기력선과 나침반 바늘 방향은 레슨과 같은 두 극 모형(magnetField)으로 계산한다 */
const MAG_C = { x: 180, y: 92 }; // 코일 가운데
const MAG_S = 44; // 레슨 좌표 1 = 표지 44
const MAG_HALF = 1.75;
const MAG_ZOOM = 1.12; // 자석·철가루·클립을 가운데에서 이만큼 키워 그린다 (나침반은 키우지 않고 제자리에)
const magXY = (x, z) => `${(MAG_C.x + x * MAG_S).toFixed(1)} ${(MAG_C.y + z * MAG_S).toFixed(1)}`;

/** N극(오른쪽) 둘레 a 각도에서 출발해 자기장을 따라 S극까지 그은 선 (종이에서 살짝 위에 뜬 자석) */
function magFieldLine(a) {
  const field = { x: 0, y: 0, z: 0 };
  let [x, z] = [MAG_HALF + Math.cos(a) * 0.28, Math.sin(a) * 0.28];
  const points = [magXY(x, z)];
  for (let n = 0; n < 400; n += 1) {
    magnetField(x, -0.3, z, MAG_HALF, 1, field);
    const len = Math.hypot(field.x, field.z);
    x += (field.x / len) * 0.06;
    z += (field.z / len) * 0.06;
    if (Math.abs(x) > 4.4 || Math.abs(z) > 2.4 || Math.hypot(x + MAG_HALF, z) < 0.3) break;
    if (n % 2) points.push(magXY(x, z));
  }
  return `M ${points.join(" L ")}`;
}

/** 나침반 하나: 바늘 N극(빨강)이 그 자리 자기장 방향을 가리킨다 */
function magCompass(cx, cy, i) {
  const field = magnetField((cx - MAG_C.x) / MAG_S / MAG_ZOOM, -0.3, (cy - MAG_C.y) / MAG_S / MAG_ZOOM, MAG_HALF, 1);
  const deg = ((Math.atan2(field.z, field.x) * 180) / Math.PI).toFixed(1);
  const ticks = [0, 90, 180, 270].map((t) => `<line x1="9.5" y1="0" x2="12" y2="0" transform="rotate(${t})"/>`).join("");
  return `
    <g transform="translate(${cx} ${cy})">
      <ellipse cx="1.5" cy="3" rx="16" ry="15" fill="#2a1408" opacity="0.35" filter="url(#mag-soft)"/>
      <circle r="15" fill="url(#mag-brass)"/>
      <circle r="12.4" fill="#f7efdc"/>
      <g stroke="#6a5236" stroke-width="1.2">${ticks}</g>
      <g transform="rotate(${deg})"><g class="cover__mag-needle" style="animation-delay:${-i * 0.9}s">
        <path d="M 0 -2.2 L 10.5 0 L 0 2.2 Z" fill="#e0322a"/>
        <path d="M 0 -2.2 L -10.5 0 L 0 2.2 Z" fill="#c9ced8"/>
      </g></g>
      <circle r="1.6" fill="#8a6a2e"/>
      <ellipse cx="-4.5" cy="-6" rx="5" ry="2.4" fill="#fff" opacity="0.45" transform="rotate(-30 -4.5 -6)"/>
    </g>`;
}

/** 종이 클립 (끝이 원점, +y 로 22 길이) */
const magClip = (color, transform, cls = "") => `
  <g transform="${transform}"${cls ? ` class="${cls}"` : ""}>
    <path d="M 2.4 7 V 17 A 2.4 2.4 0 0 0 7.2 17 V 3.6 A 3.6 3.6 0 0 0 0 3.6 V 19 A 4.4 4.4 0 0 0 8.8 19 V 7" fill="none" stroke="#1a0e06" stroke-width="2.8" stroke-linecap="round" opacity="0.35" transform="translate(1 1.2)"/>
    <path d="M 2.4 7 V 17 A 2.4 2.4 0 0 0 7.2 17 V 3.6 A 3.6 3.6 0 0 0 0 3.6 V 19 A 4.4 4.4 0 0 0 8.8 19 V 7" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
    <path d="M 0.2 4 V 16" stroke="#fff" stroke-width="0.7" opacity="0.6" stroke-linecap="round"/>
  </g>`;

/** 종이에 흩어진 철가루: 자리마다 그곳 자기장 방향으로 눕는다 (센 곳일수록 진하다) */
function magFilings() {
  let seed = 1820;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const field = { x: 0, y: 0, z: 0 };
  let out = "";
  for (let n = 0; n < 220; n += 1) {
    const [px, py] = [10 + random() * 340, 8 + random() * 174];
    if (px > 80 && px < 284 && Math.abs(py - MAG_C.y) < 24) continue; // 자석 밑은 가려진다
    magnetField((px - MAG_C.x) / MAG_S, -0.3, (py - MAG_C.y) / MAG_S, MAG_HALF, 1, field);
    const strength = Math.hypot(field.x, field.z);
    const len = 1.6 + random() * 2.2;
    const [dx, dy] = [(field.x / strength) * len, (field.z / strength) * len];
    out += `<line x1="${(px - dx).toFixed(1)}" y1="${(py - dy).toFixed(1)}" x2="${(px + dx).toFixed(1)}" y2="${(py + dy).toFixed(1)}" opacity="${Math.min(0.75, 0.1 + strength * 1.8).toFixed(2)}"/>`;
  }
  return out;
}

function magnetCover() {
  // 위쪽 선과 아래쪽 선을 같은 각도로: 자석 몸통 쪽(뒤로 향하는 선)은 코일에 가려지니 뺀다
  const angles = [0.22, 0.5, 0.8, 1.1, 1.42, 1.75, 2.1];
  const lines = angles.flatMap((a, i) => [a, -a].map((s) =>
    `<path d="${magFieldLine(s)}" style="animation-delay:${(-i * 0.37).toFixed(2)}s;opacity:${(0.95 - i * 0.07).toFixed(2)}"/>`)).join("");
  const axisLine = `<path d="M ${magXY(MAG_HALF + 0.28, 0)} L ${magXY(4.4, 0)}"/><path d="M ${magXY(-4.4, 0)} L ${magXY(-MAG_HALF - 0.28, 0)}"/>`;
  const coil = { x0: 124, x1: 236, half: 16 };
  const turns = Array.from({ length: 25 }, (_, i) => {
    const x = coil.x0 + 2 + i * ((coil.x1 - coil.x0 - 4) / 24);
    return `<path d="M ${x.toFixed(1)} ${MAG_C.y - coil.half} q 3.2 ${coil.half} 0 ${coil.half * 2}"/>`;
  }).join("");
  const tip = { x: 276, y: MAG_C.y };
  return `
    <div class="cover cover--magnet" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="mag-paper" gradientUnits="userSpaceOnUse" cx="160" cy="70" r="250">
            <stop offset="0" stop-color="#fff3da"/><stop offset="0.28" stop-color="#f0d09c"/><stop offset="0.56" stop-color="#9a5e30"/><stop offset="1" stop-color="#1c0d05"/>
          </radialGradient>
          <linearGradient id="mag-copper" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#5a220a"/><stop offset="0.22" stop-color="#d0743a"/><stop offset="0.4" stop-color="#ffd09a"/><stop offset="0.55" stop-color="#e88a48"/><stop offset="1" stop-color="#4a1a06"/>
          </linearGradient>
          <linearGradient id="mag-steel" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#4a5058"/><stop offset="0.35" stop-color="#eef2f6"/><stop offset="0.6" stop-color="#8a929c"/><stop offset="1" stop-color="#30353c"/>
          </linearGradient>
          <radialGradient id="mag-brass" cx="0.4" cy="0.35"><stop offset="0" stop-color="#ffe7a6"/><stop offset="0.6" stop-color="#c9a050"/><stop offset="1" stop-color="#7a5a22"/></radialGradient>
          <radialGradient id="mag-hot" gradientUnits="userSpaceOnUse" cx="${MAG_C.x}" cy="${MAG_C.y}" r="90">
            <stop offset="0" stop-color="#ffc070" stop-opacity="0.95"/><stop offset="0.4" stop-color="#ff8a3a" stop-opacity="0.4"/><stop offset="1" stop-color="#ff8a3a" stop-opacity="0"/>
          </radialGradient>
          <filter id="mag-bloom" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="7"/></filter>
          <filter id="mag-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5"/></filter>
          <filter id="mag-shadow" x="-30%" y="-100%" width="160%" height="300%"><feGaussianBlur stdDeviation="4"/></filter>
        </defs>
        <rect width="360" height="190" fill="url(#mag-paper)"/>
        <g transform="translate(${MAG_C.x} ${MAG_C.y}) scale(${MAG_ZOOM}) translate(${-MAG_C.x} ${-MAG_C.y})">
        <g stroke="#3a281c" stroke-width="1.1" stroke-linecap="round">${magFilings()}</g>
        <g class="cover__mag-lines" fill="none" stroke="#2e1f15" stroke-width="1.8" stroke-linecap="round">${lines}${axisLine}</g>
        <ellipse class="cover__mag-glow" cx="${MAG_C.x}" cy="${MAG_C.y}" rx="120" ry="56" fill="url(#mag-hot)"/>
        <path d="M 94 ${MAG_C.y + 14} H 272 L 286 ${MAG_C.y + 20} L 96 ${MAG_C.y + 30} Z" fill="#2a1206" opacity="0.45" filter="url(#mag-shadow)"/>
        <rect class="cover__mag-glow" x="${coil.x0 - 6}" y="${MAG_C.y - coil.half - 6}" width="${coil.x1 - coil.x0 + 12}" height="${coil.half * 2 + 12}" rx="14" fill="#ff9a48" opacity="0.8" filter="url(#mag-bloom)"/>
        <rect x="92" y="${MAG_C.y - 6}" width="168" height="12" fill="url(#mag-steel)"/>
        <path d="M 259 ${MAG_C.y - 6} L ${tip.x} ${tip.y} L 259 ${MAG_C.y + 6} Z" fill="url(#mag-steel)"/>
        <rect x="86" y="${MAG_C.y - 15}" width="7" height="30" rx="3" fill="url(#mag-steel)"/>
        <rect x="${coil.x0}" y="${MAG_C.y - coil.half}" width="${coil.x1 - coil.x0}" height="${coil.half * 2}" rx="5" fill="url(#mag-copper)"/>
        <g fill="none" stroke-linecap="round">
          <g stroke="#5a1e06" stroke-width="1.5" opacity="0.7">${turns}</g>
          <g stroke="#ffe1b8" stroke-width="0.8" opacity="0.55" transform="translate(1.6 -0.6)">${turns}</g>
        </g>
        <rect x="${coil.x0}" y="${MAG_C.y - coil.half}" width="${coil.x1 - coil.x0}" height="${coil.half * 2}" rx="5" fill="none" stroke="#3a1404" stroke-width="1" opacity="0.6"/>
        <path d="M ${coil.x0 + 4} ${MAG_C.y - coil.half + 1} C ${coil.x0 - 14} ${MAG_C.y - 34} ${coil.x0 - 40} ${MAG_C.y - 40} ${coil.x0 - 70} ${MAG_C.y - 62}" fill="none" stroke="#c8312a" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M ${coil.x1 - 4} ${MAG_C.y + coil.half - 1} C ${coil.x1 + 6} ${MAG_C.y + 40} ${coil.x1 - 14} ${MAG_C.y + 64} ${coil.x1 - 50} ${MAG_C.y + 96}" fill="none" stroke="#23252c" stroke-width="2.6" stroke-linecap="round"/>
        <g class="cover__mag-held">
          ${magClip("#2f7bff", `translate(${tip.x - 2} ${tip.y + 1}) rotate(-37)`)}
          ${magClip("#ffc21f", `translate(${tip.x + 11} ${tip.y + 18}) rotate(-12)`)}
          ${magClip("#e8402f", `translate(${tip.x - 1} ${tip.y - 1}) rotate(-96)`)}
        </g>
        <g class="cover__mag-fly">
          <g stroke="#fff6e4" stroke-width="1.3" stroke-linecap="round" opacity="0.8">
            <line x1="310" y1="155" x2="320" y2="165"/><line x1="318" y1="148" x2="327" y2="156"/>
          </g>
          ${magClip("#2fbf5a", "translate(306 150) rotate(136)")}
        </g>
        <g class="cover__mag-label" font-size="12" font-weight="800" text-anchor="middle">
          <circle cx="270" cy="66" r="10" fill="#e0322a"/><text x="270" y="70.5" fill="#fff">N</text>
          <circle cx="96" cy="66" r="10" fill="#2f6dff"/><text x="96" y="70.5" fill="#fff">S</text>
        </g>
        </g>
        ${magCompass(50, 152, 0)}
        ${magCompass(312, 36, 1)}
      </svg>
    </div>`;
}

/** cover.kind → 표지 HTML */
export const covers = {
  magnet: magnetCover,
  wing: wingCover,
  shadow: shadowCover,
  sound: soundCover,
  sky: skyCover,
  rainbow: rainbowCover,
  rgb: rgbCover,
  coaster: coasterCover,
};
