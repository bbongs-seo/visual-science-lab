/* 「생명과 우리 몸」 눈 표지 (SVG). life.js 가 묶음 표지들을 모아 내보낸다 */

import "../../styles/covers/life-eye.css";

/* 나무 한 그루 (밑동이 원점, 키 56). 눈 앞에는 바로, 망막에는 거꾸로 놓는다 */
const eyeTree = (leaf) => `
  <path d="M -4 0 C -2.5 -8 -3 -16 -2 -26 L 2 -26 C 3 -16 2.5 -8 4 0 Z" fill="#8a5a34"/>
  <g fill="url(#eye-${leaf})"><circle cx="-10" cy="-28" r="10"/><circle cx="10" cy="-28" r="10"/><circle cx="0" cy="-32" r="12"/><circle cx="-6" cy="-41" r="10"/><circle cx="7" cy="-42" r="9.5"/><circle cx="0" cy="-47" r="9"/></g>
  <g fill="#fff6c8" opacity="0.4"><circle cx="-8" cy="-44" r="3.4"/><circle cx="-13" cy="-31" r="2.6"/><circle cx="4" cy="-49" r="2.6"/></g>
  <g fill="#ff6b5a"><circle cx="8" cy="-30" r="2.1"/><circle cx="-5" cy="-33" r="2.1"/><circle cx="3" cy="-41" r="2.1"/></g>`;

/* 홍채 무늬: 옆에서 비스듬히 본 납작한 고리 위의 가는 빛살 */
const eyeIris = () =>
  Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    const at = (rx, ry) => `${(154 + Math.cos(a) * rx).toFixed(1)} ${(96 + Math.sin(a) * ry).toFixed(1)}`;
    return `M ${at(4.5, 15)} L ${at(11, 40)}`;
  }).join(" ");

/* 빛은 나무 꼭대기(52,68)와 밑동(52,124)에서 나와 수정체에서 꺾여 망막의 반대쪽 끝에 모인다 */
const EYE_TOP = "M 52 68 L 146 82 L 168 84 L 270 122 L 168 108 L 146 110 Z";
const EYE_FOOT = "M 52 124 L 146 82 L 168 84 L 270 70 L 168 108 L 146 110 Z";

export const eye = () => `
  <div class="cover cover--eye" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="eye-back" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2c6f86"/><stop offset="0.45" stop-color="#1b3b63"/><stop offset="1" stop-color="#120f30"/></linearGradient>
        <radialGradient id="eye-day" gradientUnits="userSpaceOnUse" cx="50" cy="84" r="120"><stop offset="0" stop-color="#fff0b8" stop-opacity="0.75"/><stop offset="0.45" stop-color="#ffd98a" stop-opacity="0.2"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
        <linearGradient id="eye-hill" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5fae5a"/><stop offset="0.42" stop-color="#2f7a5c"/><stop offset="0.85" stop-color="#1d4a55" stop-opacity="0.5"/><stop offset="1" stop-color="#1d4a55" stop-opacity="0"/></linearGradient>
        <radialGradient id="eye-leaf" gradientUnits="userSpaceOnUse" cx="-8" cy="-46" r="38"><stop offset="0" stop-color="#b9ec7a"/><stop offset="0.5" stop-color="#55b355"/><stop offset="1" stop-color="#1f7446"/></radialGradient>
        <radialGradient id="eye-leaf2" gradientUnits="userSpaceOnUse" cx="0" cy="-40" r="34"><stop offset="0" stop-color="#d9ff9a"/><stop offset="0.6" stop-color="#7ddc6c"/><stop offset="1" stop-color="#3fa85c"/></radialGradient>
        <radialGradient id="eye-shell" cx="0.36" cy="0.26" r="0.85"><stop offset="0" stop-color="#ffffff"/><stop offset="0.5" stop-color="#f1e9ee"/><stop offset="0.82" stop-color="#c9b3cc"/><stop offset="1" stop-color="#7f6a9c"/></radialGradient>
        <radialGradient id="eye-retina" gradientUnits="userSpaceOnUse" cx="196" cy="90" r="82"><stop offset="0.5" stop-color="#e8664e"/><stop offset="0.86" stop-color="#ff9a6c"/><stop offset="1" stop-color="#c2413f"/></radialGradient>
        <radialGradient id="eye-inside" gradientUnits="userSpaceOnUse" cx="250" cy="96" r="104"><stop offset="0" stop-color="#6a3a62"/><stop offset="0.5" stop-color="#3a2150"/><stop offset="1" stop-color="#1c1236"/></radialGradient>
        <linearGradient id="eye-iris" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fe0d2"/><stop offset="0.5" stop-color="#1f9aa8"/><stop offset="1" stop-color="#14566f"/></linearGradient>
        <linearGradient id="eye-lens" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff" stop-opacity="0.85"/><stop offset="0.45" stop-color="#bfe9ff" stop-opacity="0.4"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.65"/></linearGradient>
        <linearGradient id="eye-cornea" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#dff6ff" stop-opacity="0.8"/><stop offset="1" stop-color="#9bd8f5" stop-opacity="0.12"/></linearGradient>
        <linearGradient id="eye-nerve" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe2a6"/><stop offset="1" stop-color="#d08a4a"/></linearGradient>
        <linearGradient id="eye-top" gradientUnits="userSpaceOnUse" x1="52" y1="0" x2="270" y2="0"><stop offset="0" stop-color="#ffe27a" stop-opacity="0.35"/><stop offset="0.5" stop-color="#ffe27a" stop-opacity="0.5"/><stop offset="1" stop-color="#fff3b8" stop-opacity="0.95"/></linearGradient>
        <linearGradient id="eye-foot" gradientUnits="userSpaceOnUse" x1="52" y1="0" x2="270" y2="0"><stop offset="0" stop-color="#7fe6ff" stop-opacity="0.3"/><stop offset="0.5" stop-color="#7fe6ff" stop-opacity="0.42"/><stop offset="1" stop-color="#d4f8ff" stop-opacity="0.9"/></linearGradient>
        <radialGradient id="eye-spot"><stop offset="0" stop-color="#fff3c0" stop-opacity="0.85"/><stop offset="0.5" stop-color="#ffc884" stop-opacity="0.35"/><stop offset="1" stop-color="#ffc884" stop-opacity="0"/></radialGradient>
        <filter id="eye-soft" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="4"/></filter>
        <clipPath id="eye-in"><circle cx="214" cy="96" r="65"/></clipPath>
      </defs>
      <rect width="360" height="190" fill="url(#eye-back)"/>
      <rect width="360" height="190" fill="url(#eye-day)"/>

      <!-- 눈 앞의 언덕과 나무 -->
      <path d="M 0 132 C 30 120 78 120 128 138 C 176 156 230 170 300 190 L 0 190 Z" fill="url(#eye-hill)"/>
      <ellipse cx="54" cy="126" rx="19" ry="3.4" fill="#123a35" opacity="0.4"/>
      <g transform="translate(52 125)">${eyeTree("leaf")}</g>

      <!-- 시각 신경: 뒤쪽 아래로 빠져나간다 -->
      <path d="M 252 146 C 270 164 300 174 372 182" stroke="#7a4a3a" stroke-width="19" stroke-linecap="round" fill="none" opacity="0.6"/>
      <path d="M 252 145 C 270 163 300 173 372 181" stroke="url(#eye-nerve)" stroke-width="15" stroke-linecap="round" fill="none"/>
      <path class="cover__eye-signal" d="M 256 148 C 273 164 302 173 372 181" stroke="#fffbe0" stroke-width="3" stroke-linecap="round" fill="none"/>

      <!-- 반으로 자른 눈알: 흰자위, 망막, 속 -->
      <ellipse cx="214" cy="172" rx="66" ry="7" fill="#070518" opacity="0.55" filter="url(#eye-soft)"/>
      <path d="M 160 56 C 122 70 122 122 160 136 Z" fill="url(#eye-cornea)" stroke="#e8f9ff" stroke-opacity="0.75" stroke-width="1.6"/>
      <circle cx="214" cy="96" r="74" fill="url(#eye-shell)"/>
      <circle cx="214" cy="96" r="67" fill="url(#eye-retina)"/>
      <circle cx="214" cy="96" r="61" fill="url(#eye-inside)"/>
      <g clip-path="url(#eye-in)">
        <path d="M 250 148 C 262 132 270 122 276 104 M 250 148 C 236 154 222 158 204 158 M 258 138 C 266 134 272 128 276 120 M 236 153 C 230 150 224 150 216 152" stroke="#ff7f6e" stroke-opacity="0.55" stroke-width="1.6" stroke-linecap="round" fill="none"/>
        <ellipse cx="252" cy="146" rx="9" ry="5.5" transform="rotate(-42 252 146)" fill="#ffe6b0"/>
      </g>
      <!-- 앞쪽 구멍: 각막 뒤로 홍채가 보이게 흰자위를 비운다 -->
      <path d="M 158 54 C 146 72 146 120 158 138 C 166 120 166 72 158 54 Z" fill="#1c1236"/>

      <!-- 홍채와 동공 -->
      <ellipse cx="154" cy="96" rx="11.5" ry="41" fill="url(#eye-iris)" stroke="#0c3d52" stroke-width="1.4"/>
      <path d="${eyeIris()}" stroke="#c8fff4" stroke-opacity="0.45" stroke-width="0.9" fill="none"/>
      <ellipse class="cover__eye-pupil" cx="154" cy="96" rx="4.6" ry="15.5" fill="#07040f"/>

      <!-- 나무에서 온 빛: 수정체에서 꺾여 위아래가 엇갈린다 -->
      <g class="cover__eye-light">
        <path d="${EYE_FOOT}" fill="url(#eye-foot)"/>
        <path d="${EYE_TOP}" fill="url(#eye-top)"/>
      </g>
      <g class="cover__eye-flow" fill="none" stroke-width="1.8" stroke-linecap="round">
        <path d="M 52 68 L 168 96 L 270 122" stroke="#fff3b0"/>
        <path d="M 52 124 L 168 96 L 270 70" stroke="#c9f6ff"/>
      </g>
      <ellipse class="cover__eye-lens" cx="170" cy="96" rx="10" ry="27" fill="url(#eye-lens)" stroke="#f4fdff" stroke-width="1.4"/>
      <path d="M 170 69 L 172 50 M 170 123 L 172 142" stroke="#f0b0a4" stroke-width="3" stroke-linecap="round"/>

      <!-- 망막에 거꾸로 맺힌 나무 -->
      <ellipse class="cover__eye-glow" cx="266" cy="96" rx="26" ry="42" fill="url(#eye-spot)"/>
      <g transform="translate(268 69) rotate(180) scale(0.62 0.95)">${eyeTree("leaf2")}</g>

      <!-- 유리 같은 각막과 흰자위의 반짝임 -->
      <path d="M 141 78 C 135 87 134 97 136 106" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.9"/>
      <path d="M 172 38 C 188 27 210 23 230 26" stroke="#fff" stroke-width="3.4" stroke-linecap="round" fill="none" opacity="0.85"/>

      <path d="M 300 50 L 280 66" stroke="#fff" stroke-opacity="0.75" stroke-width="1.4" stroke-linecap="round"/>
      <text class="cover__eye-label" x="332" y="44" text-anchor="end">거꾸로!</text>
    </svg>
  </div>`;
