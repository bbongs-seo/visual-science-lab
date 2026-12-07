/* 「생명과 우리 몸」 소화 표지 (SVG). 꿀꺽 삼킨 밥 한 입이 식도를 따라 반들반들한 위로 내려간다. life.js 가 묶음 표지들을 모아 내보낸다 */

import "../../styles/covers/life-dig.css";

/** 점들을 지나는 부드러운 닫힌 곡선 (Catmull-Rom → 3차 베지어) */
function digLoop(points) {
  const n = points.length;
  const at = (i) => points[(i + n) % n];
  let d = `M ${at(0).join(" ")}`;
  for (let i = 0; i < n; i += 1) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1.map((v) => v.toFixed(1)).join(" ")} ${c2.map((v) => v.toFixed(1)).join(" ")} ${p2.join(" ")}`;
  }
  return `${d} Z`;
}

/* 위: 식도가 들어오는 들문(왼쪽 위) → 둥근 위바닥 → 큰굽이(오른쪽·아래) → 날문(왼쪽) → 작은굽이 */
const DIG_STOMACH = digLoop([
  [168, 60], [184, 41], [212, 31], [244, 40], [264, 66], [270, 100], [258, 132], [232, 151], [196, 157], [161, 149],
  [133, 136], [113, 127], [105, 119], [108, 110], [124, 108], [143, 108], [156, 100], [158, 82], [150, 64],
]);
const DIG_DUODENUM = "M 110 118 C 92 118 80 126 78 141 C 76 157 92 166 108 163 C 122 161 130 170 127 196";
const DIG_ESO_X = 159;

/** 위 속에서 빙글빙글 도는 죽의 나선 팔 하나 (가운데에서 바깥으로) */
const digArm = (cx, cy, turn) =>
  "M " +
  Array.from({ length: 28 }, (_, i) => {
    const t = (i / 27) * Math.PI * 1.6;
    const r = 5 + t * 6.2;
    return `${(cx + r * Math.cos(t + turn)).toFixed(1)} ${(cy + r * 0.78 * Math.sin(t + turn)).toFixed(1)}`;
  }).join(" L ");

/** 반짝이는 영양소 알갱이 */
const digSpark = (x, y, r, delay) =>
  `<circle class="cover__dig-spark" style="animation-delay:${delay}s" cx="${x}" cy="${y}" r="${r}" fill="#ffe7a0" filter="url(#dig-soft)"/><circle cx="${x}" cy="${y}" r="${(r * 0.45).toFixed(1)}" fill="#fffaf0"/>`;

export const digest = () => `
  <div class="cover cover--digest" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="dig-bg" gradientUnits="userSpaceOnUse" cx="200" cy="96" r="230"><stop offset="0" stop-color="#1f4f57"/><stop offset="0.5" stop-color="#123139"/><stop offset="1" stop-color="#05121a"/></radialGradient>
        <radialGradient id="dig-halo" gradientUnits="userSpaceOnUse" cx="200" cy="100" r="120"><stop offset="0" stop-color="#ff9a86" stop-opacity="0.55"/><stop offset="0.5" stop-color="#ff7a7a" stop-opacity="0.12"/><stop offset="1" stop-color="#ff7a7a" stop-opacity="0"/></radialGradient>
        <radialGradient id="dig-body" gradientUnits="userSpaceOnUse" cx="196" cy="62" r="128"><stop offset="0" stop-color="#ffc4bf"/><stop offset="0.3" stop-color="#ff8f98"/><stop offset="0.68" stop-color="#e0587a"/><stop offset="1" stop-color="#8a2650"/></radialGradient>
        <radialGradient id="dig-chyme" gradientUnits="userSpaceOnUse" cx="214" cy="112" r="56"><stop offset="0" stop-color="#ffe6a0" stop-opacity="0.95"/><stop offset="0.45" stop-color="#ffc35a" stop-opacity="0.5"/><stop offset="1" stop-color="#ff9a5a" stop-opacity="0"/></radialGradient>
        <linearGradient id="dig-tube" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a83a5e"/><stop offset="0.35" stop-color="#ff9fae"/><stop offset="0.6" stop-color="#e86a86"/><stop offset="1" stop-color="#8e2c52"/></linearGradient>
        <linearGradient id="dig-rim" x1="0" y1="0" x2="1" y2="0"><stop offset="0.55" stop-color="#8ff3e8" stop-opacity="0"/><stop offset="1" stop-color="#8ff3e8" stop-opacity="0.75"/></linearGradient>
        <radialGradient id="dig-food" cx="0.38" cy="0.32" r="0.7"><stop offset="0" stop-color="#fffdf2"/><stop offset="0.55" stop-color="#ffe9b0"/><stop offset="1" stop-color="#e9b25a"/></radialGradient>
        <radialGradient id="dig-glow"><stop offset="0" stop-color="#ffe9a0" stop-opacity="0.9"/><stop offset="1" stop-color="#ffcf6a" stop-opacity="0"/></radialGradient>
        <radialGradient id="dig-shine" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff" stop-opacity="0.9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <filter id="dig-haze" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
        <filter id="dig-soft" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="1.6"/></filter>
        <clipPath id="dig-clip"><path d="${DIG_STOMACH}"/></clipPath>
      </defs>
      <rect width="360" height="190" fill="url(#dig-bg)"/>

      <!-- 멀리 흐릿한 작은창자 고리와 큰창자 (깊이감) -->
      <g filter="url(#dig-haze)" fill="none" stroke-linecap="round" opacity="0.55">
        <path d="M 214 200 C 216 172 250 172 252 188 C 254 204 288 200 290 178 C 292 156 326 160 328 180 C 330 196 352 192 362 172" stroke="#f0a58e" stroke-width="15"/>
        <path d="M 270 150 C 290 128 322 136 330 118 C 338 100 352 104 366 96" stroke="#d98a7c" stroke-width="12" opacity="0.7"/>
        <path d="M -8 104 C 22 98 40 120 34 150 C 30 172 44 184 60 196" stroke="#e8a266" stroke-width="24" opacity="0.75"/>
      </g>
      <g filter="url(#dig-haze)" fill="#ffb98a">
        <circle cx="52" cy="40" r="9" opacity="0.18"/><circle cx="306" cy="92" r="6" opacity="0.2"/><circle cx="90" cy="70" r="4" opacity="0.22"/>
      </g>
      <rect class="cover__dig-halo" width="360" height="190" fill="url(#dig-halo)"/>

      <!-- 식도: 위쪽 끝은 화면 밖에서 내려온다 -->
      <rect x="${DIG_ESO_X - 9}" y="-4" width="18" height="78" rx="9" fill="url(#dig-tube)"/>
      <rect x="${DIG_ESO_X - 5}" y="-4" width="3.4" height="70" rx="1.7" fill="#fff" opacity="0.28"/>

      <!-- 샘창자: 날문에서 나와 아래로 굽는다 -->
      <path d="${DIG_DUODENUM}" fill="none" stroke="#9a3256" stroke-width="16" stroke-linecap="round"/>
      <path d="${DIG_DUODENUM}" fill="none" stroke="#f08896" stroke-width="12" stroke-linecap="round"/>
      <path d="M 104 115 C 90 116 82 124 81 136" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="2.5" stroke-linecap="round"/>

      <!-- 위: 반투명한 주머니 속에서 죽(유미즙)이 빙글빙글 돈다 -->
      <ellipse cx="192" cy="168" rx="70" ry="7" fill="#03090c" opacity="0.45" filter="url(#dig-haze)"/>
      <g class="cover__dig-churn">
        <path d="${DIG_STOMACH}" fill="url(#dig-body)"/>
        <g clip-path="url(#dig-clip)">
          <path d="M 170 72 C 196 92 214 84 236 100 M 168 96 C 192 116 220 108 248 124 M 150 112 C 176 132 208 130 238 144" fill="none" stroke="#ffd2d6" stroke-opacity="0.28" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="214" cy="112" r="56" fill="url(#dig-chyme)"/>
          <g class="cover__dig-swirl">
            <path d="${digArm(214, 112, 0)} M ${digArm(214, 112, Math.PI).slice(2)}" fill="none" stroke="#fff3c4" stroke-opacity="0.7" stroke-width="2.6" stroke-linecap="round"/>
            ${[[236, 100, 3], [196, 126, 2.6], [204, 92, 2], [232, 128, 2.2], [188, 106, 1.8], [222, 86, 1.6], [246, 118, 1.6]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${(r * 0.7).toFixed(1)}" fill="#fff8e0" opacity="0.85"/>`).join("")}
          </g>
          <ellipse cx="216" cy="166" rx="80" ry="22" fill="#6a1c40" opacity="0.35" filter="url(#dig-haze)"/>
        </g>
        <path d="${DIG_STOMACH}" fill="none" stroke="url(#dig-rim)" stroke-width="3"/>
        <path d="M 174 52 C 186 38 206 32 226 34" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round"/>
        <ellipse cx="190" cy="62" rx="15" ry="7" transform="rotate(-24 190 62)" fill="url(#dig-shine)" opacity="0.8"/>
        <circle cx="203" cy="52" r="2.4" fill="#fff" opacity="0.9"/>
      </g>

      <!-- 밥 한 입: 식도 근육이 뒤에서 조여 아래로 밀어 보낸다 (가만히 있으면 식도 가운데) -->
      <g class="cover__dig-bolus">
        <ellipse cx="${DIG_ESO_X}" cy="34" rx="22" ry="22" fill="url(#dig-glow)"/>
        <ellipse cx="${DIG_ESO_X}" cy="34" rx="14" ry="14.5" fill="url(#dig-tube)"/>
        <ellipse cx="${DIG_ESO_X - 6}" cy="30" rx="2" ry="6" fill="#fff" opacity="0.3"/>
        <ellipse cx="${DIG_ESO_X}" cy="34.5" rx="9.6" ry="10.4" fill="url(#dig-food)"/>
        <path d="M ${DIG_ESO_X - 4} 29 l 2.4 -1.2 M ${DIG_ESO_X + 1} 31 l 2.6 0.6 M ${DIG_ESO_X - 2} 36 l 2.4 1" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity="0.9"/>
        <path d="M ${DIG_ESO_X - 9} 15 Q ${DIG_ESO_X} 19 ${DIG_ESO_X + 9} 15 M ${DIG_ESO_X - 9} 9 Q ${DIG_ESO_X} 5 ${DIG_ESO_X + 9} 9" fill="none" stroke="#7a2246" stroke-width="2.4" stroke-linecap="round"/>
        <rect x="${DIG_ESO_X - 6.5}" y="10" width="13" height="4" rx="2" fill="#7a2246" opacity="0.6"/>
      </g>

      <!-- 흡수되는 영양소 반짝임 -->
      ${digSpark(92, 160, 2.6, 0)}${digSpark(258, 172, 2.2, 0.8)}${digSpark(300, 150, 1.8, 1.6)}${digSpark(60, 140, 1.6, 2.2)}${digSpark(312, 118, 1.5, 1.1)}

      <text class="cover__dig-label" x="334" y="44" text-anchor="end">꿀꺽! 긴 여행 시작</text>
    </svg>
  </div>`;
