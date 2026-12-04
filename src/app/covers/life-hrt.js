/* 「생명과 우리 몸」 심장 표지 (SVG). life.js 가 묶음 표지들을 모아 내보낸다 */

import "../../styles/covers/life-hrt.css";

/** 심전도 선: 쉬다가 '쿵' 하고 크게 튀는 한 번의 박동을 120px 마다 되풀이한다 */
const HRT_BASE = 124;
const hrtTrace = () =>
  `M 0 ${HRT_BASE} ` +
  [26, 146, 266]
    .map((x) => `L ${x} ${HRT_BASE} Q ${x + 6} ${HRT_BASE - 7} ${x + 12} ${HRT_BASE} L ${x + 18} ${HRT_BASE} L ${x + 21} ${HRT_BASE + 5} L ${x + 26} ${HRT_BASE - 36} L ${x + 31} ${HRT_BASE + 16} L ${x + 35} ${HRT_BASE} L ${x + 46} ${HRT_BASE} Q ${x + 56} ${HRT_BASE - 12} ${x + 66} ${HRT_BASE}`)
    .join(" ") +
  ` L 360 ${HRT_BASE}`;

/** 적혈구 하나: 가운데가 오목한 원반이라 테두리가 밝고 가운데가 어둡다. dark 면 산소가 적은 검붉은 피 */
const hrtCell = (x, y, rx, deg, dark = false) =>
  `<g transform="translate(${x} ${y}) rotate(${deg})">
    <ellipse rx="${rx}" ry="${(rx * 0.58).toFixed(1)}" fill="url(#hrt-cell${dark ? "-dark" : ""})"/>
    <ellipse cx="${(-rx * 0.28).toFixed(1)}" cy="${(-rx * 0.24).toFixed(1)}" rx="${(rx * 0.34).toFixed(1)}" ry="${(rx * 0.12).toFixed(1)}" fill="#fff" opacity="0.4"/>
  </g>`;

/* 심장 몸통 (심장 좌표, 원점이 가운데). 끝(심첨)이 몸의 왼쪽인 오른쪽 아래를 향한다 */
const HRT_BODY = "M -34 -40 C -58 -38 -70 -14 -66 10 C -62 38 -34 58 4 66 C 14 68 24 64 30 56 C 54 28 64 -2 56 -24 C 48 -42 26 -48 8 -44 C -6 -46 -22 -44 -34 -40 Z";
const HRT_AORTA = "M 8 -36 C 6 -62 14 -78 32 -80 C 48 -82 58 -70 56 -52 C 55 -40 54 -30 52 -18";
const HRT_PULMONARY = "M -12 -34 C -13 -52 -4 -62 12 -64";

export const heart = () => `
  <div class="cover cover--heart" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="hrt-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b1236"/><stop offset="0.55" stop-color="#220d2c"/><stop offset="1" stop-color="#12081c"/></linearGradient>
        <radialGradient id="hrt-halo" gradientUnits="userSpaceOnUse" cx="182" cy="100" r="130"><stop offset="0" stop-color="#ff5a74" stop-opacity="0.62"/><stop offset="0.38" stop-color="#e8325a" stop-opacity="0.24"/><stop offset="1" stop-color="#e8325a" stop-opacity="0"/></radialGradient>
        <radialGradient id="hrt-body" cx="0.36" cy="0.3" r="0.82"><stop offset="0" stop-color="#ffa4a4"/><stop offset="0.22" stop-color="#ff5466"/><stop offset="0.6" stop-color="#d01c40"/><stop offset="1" stop-color="#6e0a26"/></radialGradient>
        <radialGradient id="hrt-auricle" cx="0.4" cy="0.35" r="0.75"><stop offset="0" stop-color="#ff7a86"/><stop offset="0.6" stop-color="#c8203f"/><stop offset="1" stop-color="#7a0e2a"/></radialGradient>
        <linearGradient id="hrt-rim" x1="0" y1="0" x2="1" y2="0.3"><stop offset="0" stop-color="#ffd9df" stop-opacity="0.95"/><stop offset="0.35" stop-color="#ffd9df" stop-opacity="0"/><stop offset="0.8" stop-color="#ff8aa6" stop-opacity="0"/><stop offset="1" stop-color="#ff8aa6" stop-opacity="0.7"/></linearGradient>
        <linearGradient id="hrt-artery" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff6a76"/><stop offset="0.5" stop-color="#e42a44"/><stop offset="1" stop-color="#9a1230"/></linearGradient>
        <linearGradient id="hrt-dark" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b03458"/><stop offset="0.55" stop-color="#8a1c3e"/><stop offset="1" stop-color="#5a0e2a"/></linearGradient>
        <radialGradient id="hrt-cell"><stop offset="0" stop-color="#b8142e"/><stop offset="0.5" stop-color="#e02a42"/><stop offset="0.82" stop-color="#ff6a78"/><stop offset="1" stop-color="#c82038"/></radialGradient>
        <radialGradient id="hrt-cell-dark"><stop offset="0" stop-color="#4e0718"/><stop offset="0.5" stop-color="#6e0c24"/><stop offset="0.82" stop-color="#a42a44"/><stop offset="1" stop-color="#6a0c24"/></radialGradient>
        <radialGradient id="hrt-shine" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff" stop-opacity="0.85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <filter id="hrt-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2"/></filter>
        <filter id="hrt-glow" x="-10%" y="-60%" width="120%" height="220%"><feGaussianBlur stdDeviation="2.2"/></filter>
        <clipPath id="hrt-clip"><path d="${HRT_BODY}"/></clipPath>
      </defs>
      <rect width="360" height="190" fill="url(#hrt-sky)"/>
      <rect class="cover__hrt-halo" width="360" height="190" fill="url(#hrt-halo)"/>

      <!-- 멀리 흐릿하게 떠다니는 피 알갱이 -->
      <g class="cover__hrt-drift" filter="url(#hrt-blur)" opacity="0.55">
        ${hrtCell(46, 44, 15, -18, true)}${hrtCell(318, 34, 12, 30)}${hrtCell(330, 160, 17, -8)}${hrtCell(118, 172, 10, 20, true)}
      </g>

      <!-- 심전도: 흐린 선 위로 밝은 빛이 지나간다 -->
      <path d="${hrtTrace()}" fill="none" stroke="#ff8fa6" stroke-opacity="0.4" stroke-width="2" stroke-linejoin="round"/>
      <path class="cover__hrt-sweep" d="${hrtTrace()}" pathLength="100" fill="none" stroke="#ffd2dc" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" filter="url(#hrt-glow)" opacity="0.8"/>
      <path class="cover__hrt-sweep" d="${hrtTrace()}" pathLength="100" fill="none" stroke="#fff6f8" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>

      <g transform="translate(182 102) scale(0.92)">
        <ellipse cx="2" cy="76" rx="52" ry="7" fill="#09040e" opacity="0.5" filter="url(#hrt-blur)"/>
        <g class="cover__hrt-beat">
          <!-- 뒤쪽: 대정맥, 대동맥(활처럼 휘어 뒤로 내려간다), 폐정맥 -->
          <path d="M -46 -30 L -49 -70" stroke="url(#hrt-dark)" stroke-width="14" stroke-linecap="round" fill="none"/>
          <path d="M 40 -30 L 70 -40 M 42 -20 L 70 -22" stroke="#e8394e" stroke-width="7" stroke-linecap="round" fill="none"/>
          <path d="${HRT_AORTA}" stroke="url(#hrt-artery)" stroke-width="19" stroke-linecap="round" fill="none"/>
          <path d="M 18 -76 L 14 -90 M 30 -80 L 30 -94 M 42 -78 L 47 -91" stroke="#e9324a" stroke-width="7" stroke-linecap="round" fill="none"/>
          <path d="M 12 -60 C 14 -72 22 -78 32 -78" stroke="#fff" stroke-opacity="0.45" stroke-width="3.5" stroke-linecap="round" fill="none"/>

          <!-- 몸통: 둥근 빛과 테두리 빛, 앞쪽 관상 동맥 -->
          <path d="${HRT_BODY}" fill="url(#hrt-body)"/>
          <g clip-path="url(#hrt-clip)">
            <path d="M -4 -42 C -12 -6 -2 30 22 62" stroke="#ffb3bd" stroke-opacity="0.55" stroke-width="3" fill="none"/>
            <path d="M -6 -8 C 10 -2 26 4 40 0 M -4 24 C 10 28 22 36 30 44" stroke="#ffb3bd" stroke-opacity="0.35" stroke-width="2" fill="none"/>
          </g>
          <path d="${HRT_BODY}" fill="none" stroke="url(#hrt-rim)" stroke-width="3"/>
          <!-- 심방 귀(오른쪽·왼쪽)가 몸통 위로 살짝 튀어나온다 -->
          <path d="M -62 -22 C -66 -38 -50 -48 -34 -42 C -28 -36 -34 -28 -44 -25 C -52 -22 -58 -18 -62 -22 Z" fill="url(#hrt-auricle)" opacity="0.9"/>
          <path d="M 36 -36 C 46 -44 60 -38 58 -28 C 54 -23 46 -24 41 -28 Z" fill="url(#hrt-auricle)" opacity="0.9"/>
          <!-- 앞쪽: 폐동맥 -->
          <path d="${HRT_PULMONARY}" stroke="url(#hrt-dark)" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
          <path d="M -16 -42 C -16 -52 -10 -58 0 -60" stroke="#fff" stroke-opacity="0.3" stroke-width="3" stroke-linecap="round" fill="none"/>
          <!-- 반짝이는 빛 -->
          <ellipse cx="-38" cy="-6" rx="15" ry="8" transform="rotate(-38 -38 -6)" fill="url(#hrt-shine)" opacity="0.7"/>
          <circle cx="-26" cy="-22" r="2.6" fill="#fff" opacity="0.85"/>
        </g>
      </g>

      <!-- 가까이 떠 있는 피 알갱이: 산소가 적은 검붉은 피와 많은 밝은 빨간 피 -->
      <g class="cover__hrt-drift cover__hrt-drift--near">
        ${hrtCell(70, 150, 13, -22, true)}${hrtCell(98, 70, 8, 16, true)}${hrtCell(292, 70, 10, 28)}${hrtCell(268, 40, 6.5, -12)}
      </g>

      <text class="cover__hrt-label" x="330" y="166" text-anchor="end">1분에 약 80번 쿵쾅!</text>
    </svg>
  </div>`;
