/* 「생명과 우리 몸」 반응 속도 표지 (SVG). life.js 가 묶음 표지들을 모아 내보낸다.
   몸이 투명한 친구가 뜨거운 컵에서 손을 홱 뗀 순간: 주황 신호가 감각 신경을 타고 척수로,
   하늘빛 명령이 운동 신경을 타고 팔 근육으로 간다. 분홍 신호는 그제야 척수를 타고 뇌로 올라가 '앗!' 한다 */

import "../../styles/covers/life-rfx.css";

// 오른팔 뼈대: 어깨 → 팔꿈치 → 손목 (손은 손목에서 위로 들려 있다)
const RFX_ARM = "M 140 114 L 176 146 L 212 114";
// 감각 신경: 손끝 → 손목 → 팔꿈치 → 어깨 → 척수 (팔 위쪽 가장자리를 따라)
const RFX_SENSORY = "M 236 92 Q 224 102 212 110 L 177 140 L 141 109 Q 128 106 116 108";
// 운동 신경: 척수 → 어깨 → 위팔 근육 (팔 아래쪽 가장자리를 따라)
const RFX_MOTOR = "M 116 116 Q 128 118 138 120 L 154 134";
// 손: 손목을 원점으로 손끝이 +x 를 향하는 벙어리장갑 모양
const RFX_HAND = "M -3 -10 C 8 -14 24 -15 33 -11 C 41 -8 42 6 34 10 C 24 13 8 12 -3 10 Z";
const RFX_THUMB = "M 5 -10 C 7 -19 17 -22 21 -15 C 22 -12 18 -10 13 -9 Z";

/** 멀리 흐릿하게 떠 있는 빛 알갱이 (신경 세포 느낌) */
const rfxSpark = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;

export const reflex = () => `
  <div class="cover cover--reflex" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="rfx-sky" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#262d6e"/><stop offset="0.6" stop-color="#171c4c"/><stop offset="1" stop-color="#0d1030"/></linearGradient>
        <radialGradient id="rfx-heat" gradientUnits="userSpaceOnUse" cx="278" cy="140" r="84"><stop offset="0" stop-color="#ff8a3a" stop-opacity="0.62"/><stop offset="0.45" stop-color="#ff5a1a" stop-opacity="0.18"/><stop offset="1" stop-color="#ff5a1a" stop-opacity="0"/></radialGradient>
        <radialGradient id="rfx-spot" gradientUnits="userSpaceOnUse" cx="118" cy="96" r="110"><stop offset="0" stop-color="#8f86ff" stop-opacity="0.42"/><stop offset="0.55" stop-color="#6a5cff" stop-opacity="0.1"/><stop offset="1" stop-color="#6a5cff" stop-opacity="0"/></radialGradient>
        <radialGradient id="rfx-head" cx="0.38" cy="0.3" r="0.8"><stop offset="0" stop-color="#fff1e8" stop-opacity="0.95"/><stop offset="0.6" stop-color="#ffc4a2" stop-opacity="0.82"/><stop offset="1" stop-color="#e08f72" stop-opacity="0.85"/></radialGradient>
        <linearGradient id="rfx-body" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e3977a" stop-opacity="0.72"/><stop offset="0.45" stop-color="#ffd6c0" stop-opacity="0.6"/><stop offset="1" stop-color="#f0ae90" stop-opacity="0.75"/></linearGradient>
        <linearGradient id="rfx-skin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe2d0"/><stop offset="1" stop-color="#e39d7e"/></linearGradient>
        <radialGradient id="rfx-brain" cx="0.4" cy="0.35" r="0.75"><stop offset="0" stop-color="#ffe0f0"/><stop offset="0.55" stop-color="#ff9ccc"/><stop offset="1" stop-color="#e0609e"/></radialGradient>
        <linearGradient id="rfx-cord" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a796ff"/><stop offset="0.5" stop-color="#f6f2ff"/><stop offset="1" stop-color="#9a88f4"/></linearGradient>
        <linearGradient id="rfx-mug" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c4bed4"/><stop offset="0.35" stop-color="#ffffff"/><stop offset="0.75" stop-color="#ece8f4"/><stop offset="1" stop-color="#a49eb8"/></linearGradient>
        <linearGradient id="rfx-band" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d8492a"/><stop offset="0.4" stop-color="#ff7a48"/><stop offset="1" stop-color="#c23e22"/></linearGradient>
        <linearGradient id="rfx-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3ad78"/><stop offset="0.22" stop-color="#bb7c4a"/><stop offset="1" stop-color="#6a3e24"/></linearGradient>
        <radialGradient id="rfx-dot"><stop offset="0" stop-color="#fff"/><stop offset="0.35" stop-color="#fff" stop-opacity="0.85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <radialGradient id="rfx-brainglow"><stop offset="0" stop-color="#ff8ad8" stop-opacity="0.8"/><stop offset="1" stop-color="#ff8ad8" stop-opacity="0"/></radialGradient>
        <filter id="rfx-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
        <filter id="rfx-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2"/></filter>
      </defs>
      <rect width="360" height="190" fill="url(#rfx-sky)"/>
      <rect width="360" height="190" fill="url(#rfx-spot)"/>
      <rect class="cover__rfx-heat" width="360" height="190" fill="url(#rfx-heat)"/>
      <g filter="url(#rfx-blur)" opacity="0.5">
        ${rfxSpark(28, 34, 4, "#9fb4ff")}${rfxSpark(198, 28, 3, "#ffb0e0")}${rfxSpark(320, 70, 3.5, "#9fe8ff")}${rfxSpark(40, 150, 5, "#b7a6ff")}${rfxSpark(236, 42, 2.5, "#fff0b0")}
      </g>

      <!-- 바닥 그림자와 탁자 -->
      <ellipse cx="112" cy="188" rx="52" ry="7" fill="#05061a" opacity="0.6" filter="url(#rfx-blur)"/>
      <path d="M 206 166 L 360 162 L 360 190 L 200 190 Z" fill="url(#rfx-wood)"/>
      <path d="M 206 166 L 360 162" stroke="#ffd7a6" stroke-opacity="0.75" stroke-width="1.6"/>

      <!-- 투명한 몸: 왼팔, 몸통, 척수 -->
      <path d="M 86 116 C 76 132 72 148 72 162" fill="none" stroke="url(#rfx-skin)" stroke-opacity="0.7" stroke-width="15" stroke-linecap="round"/>
      <path d="M 80 118 C 80 102 94 96 112 96 C 130 96 144 102 144 118 L 148 196 L 76 196 Z" fill="url(#rfx-body)"/>
      <path d="M 80 118 C 80 102 94 96 112 96 C 130 96 144 102 144 118" fill="none" stroke="#fff1e6" stroke-opacity="0.55" stroke-width="1.5"/>
      <path d="M 86 118 C 86 140 78 156 72 162" fill="none" stroke="#b9a8ff" stroke-opacity="0.45" stroke-width="1.6"/>
      <rect x="108" y="86" width="8" height="110" rx="4" fill="url(#rfx-cord)"/>

      <!-- 머리: 투명한 머리 속에 뇌가 보인다. 눈은 컵 쪽을 본다 -->
      <circle cx="112" cy="58" r="37" fill="url(#rfx-head)"/>
      <circle class="cover__rfx-brainglow" cx="112" cy="48" r="30" fill="url(#rfx-brainglow)"/>
      <g>
        <ellipse cx="102" cy="47" rx="13" ry="11" fill="url(#rfx-brain)"/>
        <ellipse cx="122" cy="47" rx="13" ry="11" fill="url(#rfx-brain)"/>
        <path d="M 94 44 q 4 -4 8 0 t 8 0 M 96 51 q 3 3 6 0 t 6 0 M 114 44 q 4 -4 8 0 t 8 0 M 116 51 q 3 3 6 0 t 6 0" fill="none" stroke="#c84a86" stroke-opacity="0.6" stroke-width="1.3" stroke-linecap="round"/>
        <ellipse cx="98" cy="42" rx="4" ry="2" fill="#fff" opacity="0.7"/>
      </g>
      <circle cx="101" cy="70" r="6.5" fill="#fff"/><circle cx="123" cy="70" r="6.5" fill="#fff"/>
      <circle cx="103.5" cy="70" r="3.4" fill="#232650"/><circle cx="125.5" cy="70" r="3.4" fill="#232650"/>
      <circle cx="104.6" cy="68.6" r="1.1" fill="#fff"/><circle cx="126.6" cy="68.6" r="1.1" fill="#fff"/>
      <ellipse cx="114" cy="84" rx="3.2" ry="3.8" fill="#9c3550"/>
      <ellipse cx="92" cy="80" rx="5" ry="3" fill="#ff8fa6" opacity="0.55"/><ellipse cx="134" cy="80" rx="5" ry="3" fill="#ff8fa6" opacity="0.55"/>
      <path d="M 77 38 C 84 26 98 20 112 21" fill="none" stroke="#fff4ec" stroke-opacity="0.65" stroke-width="2" stroke-linecap="round"/>

      <!-- 오른팔과 손: 컵에서 홱 들어 올렸다 -->
      <path d="${RFX_ARM}" fill="none" stroke="url(#rfx-skin)" stroke-opacity="0.78" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${RFX_ARM}" fill="none" stroke="#fff3ea" stroke-opacity="0.4" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(-2 -7)"/>
      <ellipse class="cover__rfx-muscle" cx="157" cy="130" rx="11" ry="5.5" transform="rotate(42 157 130)" fill="#ff5a6e"/>
      <g transform="translate(212 113) rotate(-40)">
        <path d="${RFX_THUMB}" fill="url(#rfx-skin)" stroke="#fff1e6" stroke-opacity="0.6" stroke-width="1"/>
        <path d="${RFX_HAND}" fill="url(#rfx-skin)" stroke="#fff1e6" stroke-opacity="0.7" stroke-width="1.2"/>
        <path d="M 22 -5 h 12 M 23 0 h 13 M 22 5 h 11" stroke="#c07c5e" stroke-opacity="0.6" stroke-width="1.1" stroke-linecap="round"/>
      </g>
      <!-- 컵에서 손이 떨어져 나간 자국 -->
      <g class="cover__rfx-whoosh" fill="none" stroke="#ffe8b0" stroke-linecap="round" stroke-width="2.2">
        <path d="M 252 112 Q 256 98 248 88" opacity="0.85"/>
        <path d="M 260 116 Q 266 100 258 90" opacity="0.5"/>
      </g>

      <!-- 신경: 흐린 길 위로 밝은 신호가 달린다 -->
      <path d="${RFX_SENSORY}" fill="none" stroke="#ffa23a" stroke-opacity="0.7" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${RFX_MOTOR}" fill="none" stroke="#3ad8ff" stroke-opacity="0.75" stroke-width="2.2" stroke-linecap="round"/>
      <path class="cover__rfx-pulse cover__rfx-pulse--in" d="${RFX_SENSORY}" pathLength="100" fill="none" stroke="#ffc46a" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" filter="url(#rfx-glow)"/>
      <path class="cover__rfx-pulse cover__rfx-pulse--in" d="${RFX_SENSORY}" pathLength="100" fill="none" stroke="#fff6e0" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="cover__rfx-pulse cover__rfx-pulse--out" d="${RFX_MOTOR}" pathLength="100" fill="none" stroke="#7fe6ff" stroke-width="7" stroke-linecap="round" filter="url(#rfx-glow)"/>
      <path class="cover__rfx-pulse cover__rfx-pulse--out" d="${RFX_MOTOR}" pathLength="100" fill="none" stroke="#efffff" stroke-width="2.6" stroke-linecap="round"/>
      <!-- 느낌 신호는 그제야 척수를 타고 뇌로 -->
      <path class="cover__rfx-pulse cover__rfx-pulse--up" d="M 112 108 L 112 58" pathLength="100" fill="none" stroke="#ff8ad8" stroke-width="6" stroke-linecap="round" filter="url(#rfx-glow)"/>
      <circle class="cover__rfx-junction" cx="112" cy="112" r="11" fill="url(#rfx-dot)"/>
      <circle cx="236" cy="92" r="6" fill="url(#rfx-dot)" opacity="0.85"/>

      <!-- 뇌가 늦게 알아챈다 -->
      <g class="cover__rfx-ouch">
        <path d="M 40 22 h 30 a 8 8 0 0 1 8 8 v 4 a 8 8 0 0 1 -8 8 h -16 l -6 6 l 0 -6 h -8 a 8 8 0 0 1 -8 -8 v -4 a 8 8 0 0 1 8 -8 Z" fill="#fff" opacity="0.95"/>
        <text class="cover__rfx-ouch-text" x="55" y="37" text-anchor="middle">앗!</text>
      </g>

      <!-- 앞: 김이 나는 뜨거운 컵 -->
      <g class="cover__rfx-steam" fill="none" stroke="#fff4ec" stroke-linecap="round" stroke-width="3.6" filter="url(#rfx-glow)">
        <path d="M 270 112 C 264 100 278 92 272 80 C 268 72 276 64 274 56"/>
        <path d="M 288 114 C 294 102 282 94 288 82 C 292 74 286 68 289 60"/>
      </g>
      <g class="cover__rfx-steam cover__rfx-steam--late" fill="none" stroke="#fff4ec" stroke-linecap="round" stroke-width="3" filter="url(#rfx-glow)">
        <path d="M 279 110 C 284 98 274 90 280 78 C 284 70 278 62 281 54"/>
      </g>
      <ellipse cx="280" cy="168" rx="34" ry="5" fill="#1a0c06" opacity="0.5" filter="url(#rfx-blur)"/>
      <path d="M 306 128 C 324 128 326 154 306 154" fill="none" stroke="url(#rfx-mug)" stroke-width="6" stroke-linecap="round"/>
      <path d="M 254 118 L 306 118 L 304 158 C 303 166 296 168 280 168 C 264 168 257 166 256 158 Z" fill="url(#rfx-mug)"/>
      <path d="M 255 134 L 305 134 L 304.6 146 L 255.4 146 Z" fill="url(#rfx-band)"/>
      <ellipse cx="280" cy="118" rx="26" ry="5.5" fill="#f4f0fa"/>
      <ellipse cx="280" cy="119" rx="22" ry="4" fill="#5a2e18"/>
      <path d="M 260 124 L 260 156" stroke="#fff" stroke-opacity="0.75" stroke-width="3" stroke-linecap="round"/>

      <text class="cover__rfx-label" x="334" y="34" text-anchor="end">생각보다 손이 먼저!</text>
    </svg>
  </div>`;
