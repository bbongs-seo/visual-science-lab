/* 「생명과 우리 몸」 깊은 바닷속 표지 (SVG). life.js 가 묶음 표지들을 모아 내보낸다 */

import "../../styles/covers/life-aby.css";

/** 0~1 사이 고른 값 (표지 알갱이 자리를 늘 같게 흩는다) */
const hash = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** 가라앉는 바다 눈: 위쪽은 푸르스름하고 아래로 갈수록 옅어진다 */
const snow = () =>
  Array.from({ length: 34 }, (_, i) => {
    const x = 30 + hash(i) * 310;
    const y = 18 + hash(i + 40) * 150;
    const r = 0.5 + hash(i + 80) * 0.8;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" opacity="${(0.25 + hash(i + 120) * 0.45).toFixed(2)}"/>`;
  }).join("");

/** 깊은 바다 생물이 내는 파란 점빛 몇 개 */
const sparks = () =>
  [[64, 128], [96, 152], [300, 140], [326, 92], [44, 98], [272, 160]]
    .map(([x, y], i) => `<circle class="cover__aby-spark" style="animation-delay:${(-i * 0.55).toFixed(2)}s" cx="${x}" cy="${y}" r="1.6" fill="url(#aby-spark)"/>`)
    .join("");

/* 초롱아귀 몸 (물고기 좌표, 왼쪽이 머리) */
const ANGLER = "M -52 -4 C -54 -38 -20 -50 12 -45 C 40 -40 58 -18 60 2 C 58 24 38 42 6 45 C -24 48 -50 30 -52 -4 Z";

export const abyss = () => `<div class="cover cover--abyss" aria-hidden="true">
  <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="aby-sea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#155a86"/><stop offset="0.2" stop-color="#0a3060"/><stop offset="0.48" stop-color="#05163a"/><stop offset="0.8" stop-color="#030b22"/><stop offset="1" stop-color="#020613"/>
      </linearGradient>
      <linearGradient id="aby-ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bff0ff" stop-opacity="0.22"/><stop offset="0.5" stop-color="#bff0ff" stop-opacity="0.07"/><stop offset="1" stop-color="#bff0ff" stop-opacity="0"/></linearGradient>
      <linearGradient id="aby-under" x1="0" y1="0" x2="0" y2="1"><stop offset="0.45" stop-color="#0c0618" stop-opacity="0"/><stop offset="1" stop-color="#0c0618" stop-opacity="0.65"/></linearGradient>
      <radialGradient id="aby-floorlit" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#3fc8ee" stop-opacity="0.28"/><stop offset="1" stop-color="#3fc8ee" stop-opacity="0"/></radialGradient>
      <radialGradient id="aby-bell" cx="0.5" cy="0.3" r="0.7"><stop offset="0" stop-color="#ffb0c8" stop-opacity="0.75"/><stop offset="1" stop-color="#c0285a" stop-opacity="0.25"/></radialGradient>
      <radialGradient id="aby-glow" gradientUnits="userSpaceOnUse" cx="146" cy="58" r="92">
        <stop offset="0" stop-color="#f2ffff"/><stop offset="0.08" stop-color="#9ff8ff" stop-opacity="0.95"/><stop offset="0.24" stop-color="#3fd4f4" stop-opacity="0.7"/><stop offset="0.55" stop-color="#1a8ad0" stop-opacity="0.3"/><stop offset="1" stop-color="#1a7fc8" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="aby-core"><stop offset="0" stop-color="#ffffff"/><stop offset="0.25" stop-color="#b8fcff" stop-opacity="0.85"/><stop offset="0.6" stop-color="#5fe8ff" stop-opacity="0.35"/><stop offset="1" stop-color="#5fe8ff" stop-opacity="0"/></radialGradient>
      <radialGradient id="aby-body" gradientUnits="userSpaceOnUse" cx="-44" cy="-40" r="120">
        <stop offset="0" stop-color="#8a72a8"/><stop offset="0.35" stop-color="#55406e"/><stop offset="0.75" stop-color="#2c1d40"/><stop offset="1" stop-color="#170e24"/>
      </radialGradient>
      <linearGradient id="aby-rim" gradientUnits="userSpaceOnUse" x1="-60" y1="-50" x2="40" y2="30">
        <stop offset="0" stop-color="#b8fbff" stop-opacity="0.95"/><stop offset="0.45" stop-color="#7ff4ff" stop-opacity="0.35"/><stop offset="1" stop-color="#7ff4ff" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="aby-face" gradientUnits="userSpaceOnUse" cx="-74" cy="-58" r="96">
        <stop offset="0" stop-color="#9ff8ff" stop-opacity="0.8"/><stop offset="0.5" stop-color="#5fd8f0" stop-opacity="0.22"/><stop offset="1" stop-color="#5fd8f0" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="aby-mouth" cx="0.3" cy="0.4" r="0.8"><stop offset="0" stop-color="#4a1a4e"/><stop offset="1" stop-color="#140818"/></radialGradient>
      <linearGradient id="aby-fin" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a3666"/><stop offset="1" stop-color="#8a74b8" stop-opacity="0.55"/></linearGradient>
      <radialGradient id="aby-lure" cx="0.4" cy="0.38"><stop offset="0" stop-color="#ffffff"/><stop offset="0.5" stop-color="#c8ffff"/><stop offset="1" stop-color="#5ee6ff"/></radialGradient>
      <radialGradient id="aby-spark"><stop offset="0" stop-color="#d8ffff"/><stop offset="0.4" stop-color="#5ff0ff" stop-opacity="0.7"/><stop offset="1" stop-color="#5ff0ff" stop-opacity="0"/></radialGradient>
      <linearGradient id="aby-hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="0.55" stop-color="#e8a82a"/><stop offset="1" stop-color="#8a5a14"/></linearGradient>
      <linearGradient id="aby-beam" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2c8" stop-opacity="0.32"/><stop offset="1" stop-color="#fff2c8" stop-opacity="0"/></linearGradient>
      <linearGradient id="aby-rule" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8f2ff" stop-opacity="0.7"/><stop offset="1" stop-color="#d8f2ff" stop-opacity="0.25"/></linearGradient>
      <clipPath id="aby-clip"><path d="${ANGLER}"/></clipPath>
    </defs>

    <rect width="360" height="190" fill="url(#aby-sea)"/>
    <!-- 수면에서 비스듬히 내려오다 사라지는 햇빛 -->
    <g class="cover__aby-rays" fill="url(#aby-ray)">
      <path d="M 88 0 L 116 0 L 70 88 L 64 88 Z"/><path d="M 170 0 L 210 0 L 156 100 L 148 100 Z"/><path d="M 258 0 L 284 0 L 244 80 L 238 80 Z"/><path d="M 316 0 L 336 0 L 304 72 L 299 72 Z"/>
    </g>

    <!-- 깊이 줄자: 물 위 0m 부터 바닥까지 -->
    <line x1="30" y1="22" x2="30" y2="162" stroke="url(#aby-rule)" stroke-width="1.4" stroke-dasharray="3 3"/>
    <g stroke="#d8f2ff" stroke-opacity="0.6" stroke-width="1.2"><path d="M 26 22 H 34 M 26 162 H 34"/></g>
    <text class="cover__aby-label" x="38" y="26">0m</text>
    <text class="cover__aby-label" x="38" y="166">10,900m</text>

    <!-- 멀리서 내려오는 작은 잠수정 -->
    <g class="cover__aby-sub" opacity="0.9">
      <path d="M 92 52 L 156 82 L 148 98 Z" fill="url(#aby-beam)"/>
      <g transform="translate(74 46)">
        <rect x="-4" y="-11" width="12" height="6" rx="2.5" fill="#d89a2a"/>
        <ellipse cx="0" cy="0" rx="19" ry="8" fill="url(#aby-hull)"/>
        <path d="M 12 -6.5 A 8 8 0 0 1 12 6.5 Z" fill="#bfe8ff" opacity="0.85"/>
        <rect x="-23" y="-4" width="4" height="8" rx="1.5" fill="#23407e"/>
        <circle cx="-4" cy="-1" r="1.5" fill="#fff2c0"/><circle cx="2" cy="-1" r="1.5" fill="#fff2c0"/>
        <circle cx="17" cy="4.5" r="1.8" fill="#fffbe6"/>
        <path d="M -12 9 H 12" stroke="#23407e" stroke-width="1.6" stroke-linecap="round"/>
      </g>
    </g>

    <g fill="#d8ecff" class="cover__aby-snow">${snow()}</g>
    ${sparks()}

    <!-- 멀리 떠 있는 작은 해파리 (가장자리가 파랗게 빛난다) -->
    <g class="cover__aby-jelly" transform="translate(96 132)" opacity="0.7">
      <path d="M -9 0 C -9 -11 9 -11 9 0 Z" fill="url(#aby-bell)"/>
      <path d="M -9 0 Q 0 2 9 0" fill="none" stroke="#7ff4ff" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M -6 1 q -1 6 1 11 M -2 1.5 q 1 7 -1 13 M 2 1.5 q -1 6 1 12 M 6 1 q 1 5 -1 10" fill="none" stroke="#ff9ab8" stroke-opacity="0.6" stroke-width="0.7"/>
    </g>

    <!-- 초롱 빛이 둘레 물을 파랗게 밝힌다 -->
    <circle class="cover__aby-halo" cx="146" cy="58" r="92" fill="url(#aby-glow)" style="mix-blend-mode: screen"/>

    <!-- 바닥 -->
    <path d="M -10 174 C 50 164 110 168 170 176 C 230 184 300 166 370 170 L 370 200 L -10 200 Z" fill="#02040c"/>
    <ellipse class="cover__aby-halo" cx="168" cy="176" rx="120" ry="12" fill="url(#aby-floorlit)"/>

    <!-- 초롱아귀 -->
    <g class="cover__aby-fish">
      <g transform="translate(222 108)">
        <path class="cover__aby-tail" d="M 54 -2 C 66 -14 78 -26 86 -26 C 82 -8 82 8 86 24 C 78 24 66 12 54 2 Z" fill="url(#aby-fin)"/>
        <path d="M 60 -2 L 82 -20 M 60 0 L 80 2 M 60 2 L 82 20" stroke="#a894d8" stroke-opacity="0.35" stroke-width="0.8"/>
        <path d="${ANGLER}" fill="url(#aby-body)"/>
        <g clip-path="url(#aby-clip)">
          <ellipse cx="-74" cy="-58" rx="96" ry="96" fill="url(#aby-face)"/>
          <g fill="#1c1030" opacity="0.4"><ellipse cx="20" cy="-20" rx="7" ry="4"/><ellipse cx="34" cy="6" rx="5" ry="3"/><ellipse cx="10" cy="22" rx="6" ry="3.5"/><ellipse cx="40" cy="-14" rx="3.5" ry="2.5"/></g>
          <rect x="-60" y="-50" width="124" height="100" fill="url(#aby-under)"/>
        </g>
        <path d="${ANGLER}" fill="none" stroke="url(#aby-rim)" stroke-width="3"/>
        <!-- 활짝 웃는 큰 입과 작은 이 -->
        <path d="M -53 1 C -42 -2 -30 1 -20 6 C -29 20 -44 22 -53 13 Z" fill="url(#aby-mouth)"/>
        <ellipse cx="-40" cy="15" rx="6" ry="3" fill="#c8507a" opacity="0.55"/>
        <g fill="#fff8ec" stroke="#fff8ec" stroke-width="0.6" stroke-linejoin="round">
          <path d="M -46 0 l 1.8 3.6 l 1.8 -3.9 Z"/><path d="M -37 -0.4 l 1.8 3.8 l 1.8 -3.4 Z"/><path d="M -28 2.2 l 1.6 3.2 l 1.6 -2.6 Z"/>
          <path d="M -43 17.6 l 1.8 -3.6 l 1.8 3.8 Z"/><path d="M -33 16.8 l 1.7 -3.4 l 1.7 3.2 Z"/>
        </g>
        <path d="M -53 0 C -42 -4 -30 0 -18 6" fill="none" stroke="#9ff6ff" stroke-opacity="0.55" stroke-width="1.4" stroke-linecap="round"/>
        <!-- 동그란 눈 (초롱을 올려다본다) -->
        <circle cx="-24" cy="-20" r="9.5" fill="#fffdf6"/>
        <circle cx="-27" cy="-23" r="6.2" fill="#140a1c"/>
        <circle cx="-29.4" cy="-25.6" r="2.2" fill="#ffffff"/>
        <circle cx="-24.6" cy="-20.6" r="1" fill="#ffffff" opacity="0.8"/>
        <ellipse cx="-12" cy="8" rx="5" ry="2.6" fill="#ff8fb4" opacity="0.35"/>
        <path d="M 6 14 C 16 8 26 14 28 26 C 18 28 10 24 6 14 Z" fill="url(#aby-fin)" opacity="0.9"/>
        <!-- 낚싯대와 빛나는 초롱 -->
        <g class="cover__aby-rod">
          <path d="M -16 -44 C -20 -70 -52 -80 -72 -62" fill="none" stroke="#3a2a52" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M -16 -44 C -20 -70 -52 -80 -72 -62" fill="none" stroke="#9ff6ff" stroke-opacity="0.45" stroke-width="1" stroke-linecap="round"/>
          <circle class="cover__aby-lure" cx="-76" cy="-50" r="26" fill="url(#aby-core)" style="mix-blend-mode: screen"/>
          <circle cx="-76" cy="-50" r="6.4" fill="url(#aby-lure)"/>
        </g>
      </g>
    </g>
  </svg>
</div>`;
