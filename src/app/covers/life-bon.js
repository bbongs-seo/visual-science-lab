/* 「생명과 우리 몸」 뼈와 근육 표지 (SVG). life.js 가 묶음 표지들을 모아 내보낸다 */

import "../../styles/covers/life-bon.css";

/* 알통 자랑 자세로 굽힌 팔을 엑스레이처럼 비춘 그림. 팔꿈치 관절(BON_E)을 축으로 아래팔이 까딱이고, 그때마다 알통 근육이 부푼다 */
const BON_E = [214, 136];

/** 뼈 한 개: 굵은 줄기에 양 끝이 둥글게 부푼 막대 */
const bonBone = (x1, y1, x2, y2, w, knob) => `
  <path d="M ${x1} ${y1} L ${x2} ${y2}" stroke="url(#bon-bone)" stroke-width="${w}" stroke-linecap="round"/>
  <circle cx="${x1}" cy="${y1}" r="${knob}" fill="url(#bon-knob)"/>
  <circle cx="${x2}" cy="${y2}" r="${knob}" fill="url(#bon-knob)"/>`;

/** 근육이 당기는 쪽(어깨 쪽)으로 흘러가는 작은 꺾쇠 */
const bonChevrons = () =>
  [0, 1, 2]
    .map((i) => `<path class="cover__bon-pull" style="animation-delay:${(-i * 0.6).toFixed(1)}s" d="M 156 98 l -7 -6 m 7 6 l -7 6" stroke="#ffe9a6" stroke-width="2.6" stroke-linecap="round" fill="none"/>`)
    .join("");

export const bones = () => `
  <div class="cover cover--bones" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bon-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f3b4c"/><stop offset="0.6" stop-color="#0a2636"/><stop offset="1" stop-color="#061623"/></linearGradient>
        <radialGradient id="bon-halo" gradientUnits="userSpaceOnUse" cx="196" cy="104" r="160"><stop offset="0" stop-color="#5fe6ee" stop-opacity="0.42"/><stop offset="0.45" stop-color="#2bb0c8" stop-opacity="0.14"/><stop offset="1" stop-color="#2bb0c8" stop-opacity="0"/></radialGradient>
        <pattern id="bon-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M 24 0 L 0 0 0 24" fill="none" stroke="#7fe8f2" stroke-opacity="0.07" stroke-width="1"/></pattern>
        <linearGradient id="bon-skin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bff6ff" stop-opacity="0.24"/><stop offset="0.5" stop-color="#7fdcec" stop-opacity="0.1"/><stop offset="1" stop-color="#3aa8c4" stop-opacity="0.2"/></linearGradient>
        <linearGradient id="bon-bone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#e6fbff"/><stop offset="1" stop-color="#a8dbe6"/></linearGradient>
        <radialGradient id="bon-knob" cx="0.38" cy="0.35"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#e2f8fc"/><stop offset="1" stop-color="#9fd0dc"/></radialGradient>
        <radialGradient id="bon-joint"><stop offset="0" stop-color="#ffffff"/><stop offset="0.35" stop-color="#aef4ff"/><stop offset="1" stop-color="#4fd2ea" stop-opacity="0"/></radialGradient>
        <linearGradient id="bon-biceps" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a94"/><stop offset="0.45" stop-color="#f0384f"/><stop offset="1" stop-color="#a81236"/></linearGradient>
        <linearGradient id="bon-triceps" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d23a54"/><stop offset="1" stop-color="#7c1030"/></linearGradient>
        <radialGradient id="bon-warm" gradientUnits="userSpaceOnUse" cx="128" cy="98" r="70"><stop offset="0" stop-color="#ff5a6e" stop-opacity="0.5"/><stop offset="1" stop-color="#ff5a6e" stop-opacity="0"/></radialGradient>
        <filter id="bon-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
        <filter id="bon-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
      </defs>
      <rect width="360" height="190" fill="url(#bon-sky)"/>
      <rect width="360" height="190" fill="url(#bon-grid)"/>
      <rect width="360" height="190" fill="url(#bon-halo)"/>

      <!-- 멀리 흐릿한 빛 알갱이 -->
      <g fill="#8ff0f8" filter="url(#bon-soft)" opacity="0.5">
        <circle cx="300" cy="44" r="9"/><circle cx="326" cy="120" r="6"/><circle cx="60" cy="40" r="7"/><circle cx="272" cy="168" r="5"/>
      </g>

      <!-- 바닥에 드리운 팔 그림자 -->
      <ellipse cx="150" cy="178" rx="120" ry="7" fill="#020a12" opacity="0.55" filter="url(#bon-soft)"/>

      <!-- 위팔: 피부 → 팔 뒤쪽 근육 → 위팔뼈 → 알통 근육 -->
      <path d="M -4 106 C 40 102 72 98 94 92 L 196 110 C 214 112 234 118 238 140 C 240 158 226 166 210 166 C 160 168 80 166 -4 162 Z" fill="url(#bon-skin)"/>
      <path d="M 48 150 C 90 162 172 162 228 148 C 184 140 100 140 48 150 Z" fill="url(#bon-triceps)" opacity="0.9"/>
      ${bonBone(18, 132, 204, 136, 10, 8)}
      <circle cx="12" cy="130" r="13" fill="url(#bon-knob)"/>

      <!-- 아래팔: 팔꿈치를 축으로 까딱인다 -->
      <g class="cover__bon-forearm">
        <path d="M 192 142 C 184 112 184 90 188 68 L 226 68 C 234 94 240 118 240 142 Z" fill="url(#bon-skin)"/>
        <rect x="180" y="24" width="52" height="46" rx="17" fill="url(#bon-skin)"/>
        ${bonBone(208, 134, 202, 72, 7, 5)}
        ${bonBone(222, 138, 218, 74, 6, 4.5)}
        <!-- 주먹 속 손뼈: 손바닥뼈 네 개와 말아 쥔 손가락뼈 -->
        <g stroke="url(#bon-bone)" stroke-linecap="round" fill="none">
          <path d="M 202 66 L 192 40 M 207 66 L 202 36 M 213 66 L 212 36 M 219 66 L 222 40" stroke-width="4"/>
          <path d="M 192 40 q -8 0 -7 10 M 202 36 q -9 1 -8 11 M 212 36 q -9 1 -8 12 M 222 40 q -8 1 -7 11" stroke-width="3.6"/>
        </g>
        <circle cx="210" cy="69" r="6" fill="url(#bon-knob)"/>
        <path d="M 192 142 C 184 112 184 90 188 68 M 226 68 C 234 94 240 118 240 142" fill="none" stroke="#a6f4ff" stroke-opacity="0.75" stroke-width="1.8"/>
        <rect x="180" y="24" width="52" height="46" rx="17" fill="none" stroke="#a6f4ff" stroke-opacity="0.8" stroke-width="1.8"/>
        <path d="M 186 34 Q 192 30 198 34 M 186 46 Q 192 42 198 46 M 186 58 Q 192 54 198 58" stroke="#a6f4ff" stroke-opacity="0.45" stroke-width="1.4" fill="none"/>
      </g>

      <!-- 팔꿈치 관절: 연골이 은은하게 빛난다 -->
      <circle class="cover__bon-joint" cx="${BON_E[0]}" cy="${BON_E[1]}" r="15" fill="url(#bon-joint)"/>
      <circle cx="${BON_E[0] - 3}" cy="${BON_E[1]}" r="7" fill="url(#bon-knob)"/>

      <!-- 알통 근육: 짧아지며 부풀고, 힘줄로 아래팔뼈를 당긴다 -->
      <ellipse class="cover__bon-warm" cx="128" cy="100" rx="78" ry="40" fill="url(#bon-warm)"/>
      <g class="cover__bon-biceps">
        <path d="M 30 124 L 62 120 M 192 118 L 206 124" stroke="#f4fbff" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M 60 121 C 78 96 108 80 136 80 C 164 80 184 98 194 119 C 160 127 100 129 60 121 Z" fill="url(#bon-biceps)"/>
        <path d="M 84 100 C 104 88 132 84 156 90" stroke="#fff" stroke-opacity="0.45" stroke-width="3.5" stroke-linecap="round" fill="none"/>
        <path d="M 78 110 C 110 102 150 102 182 112 M 90 118 C 120 112 152 112 176 118" stroke="#ffd0d6" stroke-opacity="0.25" stroke-width="1.2" fill="none"/>
        ${bonChevrons()}
      </g>

      <!-- 위팔 피부 테두리 (빛을 받아 반짝이는 유리 같은 살갗) -->
      <path d="M -4 106 C 40 102 72 98 94 92 C 118 78 152 76 176 94 C 186 102 194 108 200 110" fill="none" stroke="#bff8ff" stroke-width="5" stroke-opacity="0.35" filter="url(#bon-glow)"/>
      <path class="cover__bon-rim" d="M -4 106 C 40 102 72 98 94 92 C 118 78 152 76 176 94 C 186 102 194 108 200 110" fill="none" stroke="#c4faff" stroke-width="1.8" stroke-opacity="0.85"/>
      <path d="M 238 140 C 240 158 226 166 210 166 C 160 168 80 166 -4 162" fill="none" stroke="#a6f4ff" stroke-opacity="0.6" stroke-width="1.6"/>

      <text class="cover__bon-label" x="88" y="62" text-anchor="middle">알통 근육</text>
      <text class="cover__bon-label cover__bon-label--joint" x="266" y="154">관절</text>
      <path d="M 262 150 L 236 140" stroke="#a6f4ff" stroke-opacity="0.7" stroke-width="1.2"/>
    </svg>
  </div>`;
