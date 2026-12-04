/* 「생명과 우리 몸」 공룡 표지 (SVG). life.js 가 묶음 표지들을 모아 내보낸다 */

import "../../styles/covers/life-dino.css";

/* 공룡은 얼마나 컸을까: 해 질 녘 옛날 들판에서 목 긴 공룡이 버스를 내려다본다.
   몸길이 22m · 버스 12m 비율을 그대로 맞춰(코끝~꼬리 끝 ≈ 버스 1.8대) 크기를 견주게 한다. */

// 같은 색 그라데이션(userSpaceOnUse)으로 칠해 겹친 몸통·목·꼬리·다리가 한 몸처럼 이어 보인다
const SKIN = "url(#dino-skin)";

/** 기둥 다리: 위는 몸 뒤에 숨고, 무릎께가 살짝 가늘고 발은 넓다. 오른쪽(해 쪽) 가장자리가 밝게 빛난다 */
const leg = (x, top, w, fill, near) => {
  const d = `M ${x} ${top} L ${x + w} ${top} C ${x + w - 1} ${top + 22} ${x + w - 1.5} 140 ${x + w + 1} 160 Q ${x + w + 2} 165 ${x + w / 2} 165 Q ${x - 2} 165 ${x - 0.5} 160 C ${x + 1} 140 ${x + 1} ${top + 22} ${x} ${top} Z`;
  return `<path d="${d}" fill="${fill}"/>${
    near
      ? `<path d="${d}" fill="url(#dino-leg)"/><g fill="#e8e0c8" opacity="0.8">${[0.2, 0.45, 0.7].map((k) => `<ellipse cx="${(x + w * k).toFixed(1)}" cy="163.6" rx="1.5" ry="1"/>`).join("")}</g>`
      : ""
  }`;
};

/** 앞쪽 수풀 잎: 뿌리에서 바깥으로 휜 잎 한 장 */
const frond = (x, y, angle, length, fill) =>
  `<path d="M 0 0 Q ${length * 0.5} ${-length * 0.32} ${length} ${-length * 0.1} Q ${length * 0.5} ${-length * 0.12} 0 0 Z" fill="${fill}" transform="translate(${x} ${y}) rotate(${angle})"/>`;

/** 멀리 선 원시 침엽수: 줄기 위에 층층이 둥근 가지 */
const conifer = (x, y, k) =>
  `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-0.8" y="-20" width="1.6" height="20"/><ellipse cx="0" cy="-12" rx="7" ry="2.2"/><ellipse cx="0" cy="-16" rx="5.6" ry="2"/><ellipse cx="0" cy="-20" rx="4" ry="1.8"/><ellipse cx="0" cy="-23.5" rx="2.4" ry="1.5"/></g>`;

const SMOKE = [[0, 0, 7], [-6, -9, 9], [-15, -20, 11], [-28, -30, 13], [-44, -38, 14]];

export const dino = () => `
  <div class="cover cover--dino" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="dino-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22355f"/><stop offset="0.35" stop-color="#5a6a96"/><stop offset="0.62" stop-color="#d4907a"/><stop offset="0.8" stop-color="#ffc58a"/><stop offset="1" stop-color="#ffe2a8"/></linearGradient>
        <radialGradient id="dino-sun" gradientUnits="userSpaceOnUse" cx="292" cy="132" r="170"><stop offset="0" stop-color="#fffbe2"/><stop offset="0.05" stop-color="#fff0b0"/><stop offset="0.14" stop-color="#ffd27a" stop-opacity="0.75"/><stop offset="0.45" stop-color="#ff9a5a" stop-opacity="0.25"/><stop offset="1" stop-color="#ff9a5a" stop-opacity="0"/></radialGradient>
        <linearGradient id="dino-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b48aa0"/><stop offset="1" stop-color="#e6ad96"/></linearGradient>
        <linearGradient id="dino-cone" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9a7488"/><stop offset="1" stop-color="#c8928e"/></linearGradient>
        <linearGradient id="dino-hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a7a5a"/><stop offset="1" stop-color="#8e8458"/></linearGradient>
        <linearGradient id="dino-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b89a62"/><stop offset="0.35" stop-color="#8a7a46"/><stop offset="1" stop-color="#3e4226"/></linearGradient>
        <radialGradient id="dino-haze" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffe6c0" stop-opacity="0.75"/><stop offset="1" stop-color="#ffe6c0" stop-opacity="0"/></radialGradient>
        <radialGradient id="dino-puff" cx="0.45" cy="0.4" r="0.6"><stop offset="0" stop-color="#d8b8b0"/><stop offset="1" stop-color="#9a7e86" stop-opacity="0"/></radialGradient>
        <radialGradient id="dino-lava" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffd27a" stop-opacity="0.9"/><stop offset="1" stop-color="#ff7a3a" stop-opacity="0"/></radialGradient>
        <linearGradient id="dino-skin" gradientUnits="userSpaceOnUse" x1="0" y1="18" x2="0" y2="150"><stop offset="0" stop-color="#9fc4bc"/><stop offset="0.45" stop-color="#6f9a94"/><stop offset="1" stop-color="#3e5e60"/></linearGradient>
        <linearGradient id="dino-far-leg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3e5a5e"/><stop offset="1" stop-color="#2a3e42"/></linearGradient>
        <linearGradient id="dino-side" gradientUnits="userSpaceOnUse" x1="90" y1="0" x2="350" y2="0"><stop offset="0" stop-color="#1e2e40" stop-opacity="0.35"/><stop offset="0.55" stop-color="#1e2e40" stop-opacity="0"/><stop offset="1" stop-color="#ffd8a0" stop-opacity="0.25"/></linearGradient>
        <linearGradient id="dino-leg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1a2a30" stop-opacity="0.35"/><stop offset="0.55" stop-color="#1a2a30" stop-opacity="0"/><stop offset="0.85" stop-color="#ffd8a0" stop-opacity="0"/><stop offset="1" stop-color="#ffd8a0" stop-opacity="0.45"/></linearGradient>
        <radialGradient id="dino-belly-r" gradientUnits="userSpaceOnUse" cx="218" cy="138" r="60" gradientTransform="translate(218 138) scale(1 0.42) translate(-218 -138)"><stop offset="0" stop-color="#1a2a30" stop-opacity="0.45"/><stop offset="1" stop-color="#1a2a30" stop-opacity="0"/></radialGradient>
        <linearGradient id="dino-rim" gradientUnits="userSpaceOnUse" x1="120" y1="0" x2="350" y2="0"><stop offset="0" stop-color="#ffe6b8" stop-opacity="0.35"/><stop offset="0.6" stop-color="#ffd890" stop-opacity="0.85"/><stop offset="1" stop-color="#fff0c0"/></linearGradient>
        <linearGradient id="dino-bus" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd76a"/><stop offset="0.6" stop-color="#f2b222"/><stop offset="1" stop-color="#c98a14"/></linearGradient>
        <linearGradient id="dino-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4a66"/><stop offset="1" stop-color="#18223a"/></linearGradient>
        <radialGradient id="dino-shadow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#1e2414" stop-opacity="0.55"/><stop offset="1" stop-color="#1e2414" stop-opacity="0"/></radialGradient>
      </defs>

      <!-- 해 질 녘 하늘과 지평선 너머 해 -->
      <rect width="360" height="190" fill="url(#dino-sky)"/>
      <rect width="360" height="190" fill="url(#dino-sun)"/>

      <!-- 먼 산과 연기 나는 화산: 멀수록 노을빛 안개에 흐려진다 -->
      <path d="M -10 138 L 30 118 L 58 128 L 96 108 L 132 124 L 168 112 L 200 126 L 240 116 L 370 132 L 370 150 L -10 150 Z" fill="url(#dino-far)" opacity="0.8"/>
      <g class="cover__dino-smoke">
        ${SMOKE.map(([dx, dy, r], i) => `<circle cx="${262 + dx}" cy="${70 + dy}" r="${r}" fill="url(#dino-puff)" opacity="${(0.9 - i * 0.12).toFixed(2)}"/>`).join("")}
      </g>
      <ellipse cx="264" cy="76" rx="12" ry="6" fill="url(#dino-lava)" class="cover__dino-lava"/>
      <path d="M 210 136 C 232 116 246 96 256 78 L 272 78 C 282 96 300 118 330 136 Z" fill="url(#dino-cone)"/>
      <path d="M 256 78 L 272 78 L 268 82 L 260 82 Z" fill="#7a4a52"/>
      <path d="M 210 136 C 232 116 246 96 256 78" fill="none" stroke="#f0b8a0" stroke-width="1" stroke-opacity="0.5"/>
      <ellipse cx="180" cy="140" rx="220" ry="12" fill="url(#dino-haze)"/>
      <!-- 노을 속을 나는 새 세 마리 (새는 살아 있는 공룡) -->
      <g class="cover__dino-birds" fill="none" stroke="#3a2e44" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
        <path d="M 300 40 q 3 -3 6 0 q 3 -3 6 0"/><path d="M 316 50 q 2.4 -2.4 4.8 0 q 2.4 -2.4 4.8 0"/><path d="M 290 54 q 2 -2 4 0 q 2 -2 4 0"/>
      </g>

      <!-- 언덕과 먼 숲 -->
      <path d="M -10 146 Q 40 134 96 142 T 210 140 T 370 142 L 370 156 L -10 156 Z" fill="url(#dino-hill)"/>
      <g fill="#5e6648" opacity="0.85">${[[20, 144, 0.9], [36, 142, 1.1], [300, 143, 1], [318, 145, 0.8], [342, 142, 1.15]].map(([x, y, k]) => conifer(x, y, k)).join("")}</g>
      <rect y="150" width="360" height="40" fill="url(#dino-ground)"/>
      <path d="M -10 158 Q 120 152 250 157 T 370 156" fill="none" stroke="#ffd896" stroke-width="1.2" stroke-opacity="0.35"/>

      <!-- 그림자 -->
      <ellipse cx="226" cy="166" rx="96" ry="6" fill="url(#dino-shadow)"/>
      <ellipse cx="90" cy="165" rx="74" ry="4.5" fill="url(#dino-shadow)"/>

      <!-- 목 긴 공룡 (브라키오사우루스): 다리(몸 뒤로 숨는다) → 꼬리·몸 → 목·머리 -->
      ${leg(162, 112, 15, "url(#dino-far-leg)")}
      ${leg(236, 112, 16, "url(#dino-far-leg)")}
      ${leg(176, 110, 17, SKIN, true)}
      ${leg(250, 112, 17, SKIN, true)}
      <g class="cover__dino-tail">
        <path d="M 262 92 C 292 100 318 112 346 124 C 318 122 292 120 262 126 Z" fill="${SKIN}"/>
        <path d="M 270 93 C 296 101 318 112 346 124" fill="none" stroke="url(#dino-rim)" stroke-width="1.6" stroke-linecap="round"/>
      </g>
      <ellipse cx="222" cy="108" rx="58" ry="30" fill="${SKIN}"/>
      <ellipse cx="186" cy="102" rx="30" ry="26" fill="${SKIN}"/>
      <!-- 등의 무늬와 배 그늘 -->
      <g fill="#4e7672" opacity="0.5"><ellipse cx="208" cy="86" rx="7" ry="3"/><ellipse cx="228" cy="85" rx="6" ry="2.6"/><ellipse cx="248" cy="89" rx="5" ry="2.2"/><ellipse cx="190" cy="84" rx="5" ry="2.2"/></g>
      <ellipse cx="222" cy="108" rx="58" ry="30" fill="url(#dino-side)"/>
      <ellipse cx="218" cy="130" rx="54" ry="10" fill="url(#dino-belly-r)"/>
      <path d="M 196 80 C 222 74 250 78 270 93" fill="none" stroke="url(#dino-rim)" stroke-width="1.8" stroke-linecap="round"/>
      <g class="cover__dino-neck">
        <path d="M 104 42 C 126 64 140 92 160 110 L 200 86 C 170 72 148 52 130 30 Z" fill="${SKIN}"/>
        <path d="M 130 30 C 148 52 170 72 200 84" fill="none" stroke="url(#dino-rim)" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M 108 46 C 128 66 142 92 160 108" fill="none" stroke="#2c4446" stroke-width="1" stroke-opacity="0.35"/>
        <!-- 머리: 콧등이 둥글게 솟고, 버스 쪽을 내려다본다 -->
        <ellipse cx="114" cy="34" rx="17" ry="10" transform="rotate(14 114 34)" fill="${SKIN}"/>
        <ellipse cx="121" cy="25" rx="8" ry="6" fill="${SKIN}"/>
        <path d="M 114 20 C 122 18 129 22 131 29" fill="none" stroke="url(#dino-rim)" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M 99 37 Q 106 42 114 40" fill="none" stroke="#24383a" stroke-width="1.1" stroke-linecap="round"/>
        <circle cx="100.5" cy="31" r="0.9" fill="#24383a"/>
        <g class="cover__dino-eye">
          <circle cx="112" cy="31" r="3.4" fill="#fffdf4"/>
          <circle cx="111" cy="32.2" r="2" fill="#1a1612"/>
          <circle cx="110.3" cy="31.2" r="0.7" fill="#fff"/>
        </g>
      </g>

      <!-- 버스 (길이 12m): 공룡 코끝 아래에 나란히 서 있다 -->
      <g>
        <rect x="26" y="128" width="128" height="32" rx="5" fill="url(#dino-bus)"/>
        <rect x="31" y="133" width="112" height="11" rx="2" fill="url(#dino-glass)"/>
        <g fill="#f2b222">${[45, 59, 73, 87, 101, 115, 129].map((x) => `<rect x="${x}" y="133" width="2.2" height="11"/>`).join("")}</g>
        <path d="M 146 132 L 153 132 L 153 145 L 146 145 Z" fill="url(#dino-glass)"/>
        <rect x="26" y="149" width="128" height="2" fill="#3a2a14" opacity="0.55"/>
        <path d="M 30 129.5 L 150 129.5" stroke="#fff3c8" stroke-width="1.2" stroke-opacity="0.7" stroke-linecap="round"/>
        <circle cx="152" cy="154" r="1.6" fill="#fffbe0"/>
        <g fill="#24262a"><circle cx="50" cy="160" r="6.5"/><circle cx="128" cy="160" r="6.5"/></g>
        <g fill="#c8ccd4"><circle cx="50" cy="160" r="2.6"/><circle cx="128" cy="160" r="2.6"/></g>
      </g>
      <!-- 키 1.4m 어린이: 버스(3.2m) 높이에 맞춰 발끝을 축으로 줄인다 -->
      <g transform="translate(162 165) scale(0.74) translate(-162 -165)">
        <rect x="160" y="156" width="1.6" height="9" rx="0.8" fill="#f1c7a0"/><rect x="162.6" y="156" width="1.6" height="9" rx="0.8" fill="#f1c7a0"/>
        <rect x="159.4" y="148.5" width="5.4" height="8.5" rx="2" fill="#2f8ae0"/>
        <circle cx="162" cy="146" r="2.6" fill="#f1c7a0"/>
        <path d="M 159.4 145.6 A 2.6 2.6 0 0 1 164.6 145.6 L 166 145.4 Z" fill="#ff6a3d"/>
      </g>

      <!-- 앞쪽 고사리 덤불 (가장자리 어둡게) -->
      <g fill="#2c3420">
        ${[[-20, 0, 34], [-50, 0, 30], [-80, 0, 26], [-140, 0, 28], [-110, 0, 22]].map(([a, , l]) => frond(16, 190, a, l, "#2c3420")).join("")}
        ${[[-40, 0, 36], [-70, 0, 30], [-100, 0, 28], [-130, 0, 32], [-160, 0, 26]].map(([a, , l]) => frond(342, 192, a, l, "#2c3420")).join("")}
      </g>

      <!-- 이름표 -->
      <g class="cover__dino-tag">
        <rect x="56" y="110" width="64" height="15" rx="7.5" fill="#fff6d8" fill-opacity="0.92"/>
        <text x="88" y="121" text-anchor="middle">버스 12m</text>
      </g>
    </svg>
  </div>`;
