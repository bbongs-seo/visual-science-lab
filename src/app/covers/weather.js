/* 「물과 공기, 열」 묶음 레슨들의 카드 표지 (SVG). 묶음 카드 표지는 묶음 안 첫 레슨의 표지를 쓴다 */

import "../../styles/covers/weather.css";

const WATER_JARS = [62, 180, 298];

/** 유리병 하나: 투명한 몸통, 왼쪽 반사광, 아래 이름 */
const jar = (x, label, color) => `
  <rect x="${x - 42}" y="38" width="84" height="104" rx="14" fill="#fff" fill-opacity="0.06" stroke="#d4ecff" stroke-opacity="0.5" stroke-width="1.5"/>
  <rect x="${x - 36}" y="46" width="5" height="84" rx="2.5" fill="#fff" opacity="0.16"/>
  <text x="${x}" y="164" text-anchor="middle" fill="${color}">${label}</text>`;

const bead = ([x, y], fill, cls = "", style = "") => `<circle${cls ? ` class="${cls}"` : ""}${style ? ` style="${style}"` : ""} cx="${x}" cy="${y}" r="7.5" fill="url(#wat-${fill})"/>`;

/** 물의 세 모습: 얼음은 알갱이가 줄지어 붙잡고, 물은 모여서 움직이고, 수증기는 멀리 흩어져 빠르게 날아다닌다. 열을 받을수록 오른쪽으로 */
function waterCover() {
  const [a, b, c] = WATER_JARS;
  const ice = [0, 1, 2, 3].flatMap((r) => [-1, 0, 1].map((k) => [a + k * 19, 76 + r * 18]));
  const bonds = ice
    .flatMap(([x, y]) => [[x + 19, y], [x, y + 18]].filter(([nx, ny]) => ice.some(([px, py]) => px === nx && py === ny)).map(([nx, ny]) => `<line x1="${x}" y1="${y}" x2="${nx}" y2="${ny}"/>`))
    .join("");
  const water = [[-24, 128], [-8, 130], [8, 128], [24, 129], [-17, 114], [0, 115], [17, 113], [-26, 104], [-8, 101], [10, 102], [26, 106]].map(([dx, y]) => [b + dx, y]);
  const steam = [[-22, 56], [18, 50], [-4, 80], [24, 96], [-24, 112], [6, 126]].map(([dx, y]) => [c + dx, y]);
  const heat = (x, text) => `
    <g transform="translate(${x} 92)">
      <path d="M -8 -8 L 0 0 L -8 8 M 0 -8 L 8 0 L 0 8" fill="none" stroke="url(#wat-heat)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <text y="-16" text-anchor="middle" class="cover__temp">${text}</text>
    </g>`;
  return `
    <div class="cover cover--water" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="wat-ice" cx="0.35" cy="0.32"><stop offset="0" stop-color="#ffffff"/><stop offset="0.5" stop-color="#d4f0ff"/><stop offset="1" stop-color="#79b8e6"/></radialGradient>
          <radialGradient id="wat-water" cx="0.35" cy="0.32"><stop offset="0" stop-color="#bfe8ff"/><stop offset="0.45" stop-color="#3fa6f2"/><stop offset="1" stop-color="#1a5cb4"/></radialGradient>
          <radialGradient id="wat-steam" cx="0.35" cy="0.32"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#eef6fc"/><stop offset="1" stop-color="#a9c4da"/></radialGradient>
          <linearGradient id="wat-pool" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fb0ff" stop-opacity="0.35"/><stop offset="1" stop-color="#2a72d0" stop-opacity="0.55"/></linearGradient>
          <linearGradient id="wat-heat" x1="0" x2="1"><stop offset="0" stop-color="#ffd166"/><stop offset="1" stop-color="#ff6a3d"/></linearGradient>
        </defs>
        ${jar(a, "얼음", "#d4f0ff")}${jar(b, "물", "#8fd0ff")}${jar(c, "수증기", "#f2f8ff")}
        <g stroke="#bfe6ff" stroke-opacity="0.55" stroke-width="2">${bonds}</g>
        ${ice.map((p) => bead(p, "ice")).join("")}
        <path d="M ${b - 40} 94 q 10 -3 20 0 t 20 0 t 20 0 t 20 0 L ${b + 40} 128 q 0 12 -12 12 L ${b - 28} 140 q -12 0 -12 -12 Z" fill="url(#wat-pool)"/>
        ${water.map((p, i) => bead(p, "water", "cover__jiggle", `animation-delay:${(-i * 0.23).toFixed(2)}s`)).join("")}
        ${steam.map(([x, y], i) => `<g class="cover__steam cover__steam--${i % 3}"><path d="M ${x - 20} ${y} h 10 M ${x - 18} ${y + 4} h 7" stroke="#fff" stroke-opacity="0.35" stroke-width="1.5" stroke-linecap="round"/>${bead([x, y], "steam")}</g>`).join("")}
        ${heat((a + b) / 2, "0℃")}${heat((b + c) / 2, "100℃")}
      </svg>
    </div>`;
}

/** 바닷가 바람(낮): 햇볕에 땅이 먼저 데워져 공기가 솟고, 시원한 바다 공기가 그 자리로 불어 들어온다 */
function breezeCover() {
  // 땅 위로 솟는 아지랑이
  const shimmer = [104, 128, 150].map((x, i) => `<path class="cover__breeze-rise" style="animation-delay:${(-i * 0.9).toFixed(1)}s" d="M ${x} 124 q -5 -7 0 -14 t 0 -14 t 0 -14" fill="none" stroke="#ff9a3d" stroke-width="2.4" stroke-linecap="round"/>`).join("");
  // 공기가 도는 길(바다 → 땅 → 위 → 바다 → 아래)
  const loop = "M 284 70 L 284 94 Q 284 114 264 114 L 102 114 Q 82 114 82 94 L 82 68 Q 82 48 102 48 L 264 48 Q 284 48 284 68";
  // 해가 오른쪽 위에 있으니 덤불도 오른쪽 위가 밝다
  const bush = ([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="0" cy="3" rx="11" ry="2.5" fill="#2f5a22" opacity="0.4"/><circle cx="-5" cy="-2" r="6" fill="url(#brz-bush)"/><circle cx="4" cy="-4" r="7" fill="url(#brz-bush)"/></g>`;
  const head = (x, y, deg, color) => `<path d="M -7 -6 L 3 0 L -7 6" transform="translate(${x} ${y}) rotate(${deg})" fill="none" stroke="${color}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `
    <div class="cover cover--breeze" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="brz-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f8fe0"/><stop offset="0.7" stop-color="#9fd0f6"/><stop offset="1" stop-color="#d8eefc"/></linearGradient>
          <radialGradient id="brz-sun"><stop offset="0" stop-color="#fffbe0"/><stop offset="0.22" stop-color="#ffe27a"/><stop offset="0.32" stop-color="#ffd25a" stop-opacity="0.75"/><stop offset="1" stop-color="#ffd25a" stop-opacity="0"/></radialGradient>
          <radialGradient id="brz-heat" cx="0.5" cy="1" r="0.9"><stop offset="0" stop-color="#ff9a3d" stop-opacity="0.45"/><stop offset="1" stop-color="#ff9a3d" stop-opacity="0"/></radialGradient>
          <linearGradient id="brz-land" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8cc45a"/><stop offset="1" stop-color="#4f8a35"/></linearGradient>
          <linearGradient id="brz-sand" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e2a8"/><stop offset="1" stop-color="#d9b96e"/></linearGradient>
          <linearGradient id="brz-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3aa0e6"/><stop offset="1" stop-color="#14508f"/></linearGradient>
          <linearGradient id="brz-air" gradientUnits="userSpaceOnUse" x1="82" y1="0" x2="284" y2="0"><stop offset="0" stop-color="#ff8a3d"/><stop offset="0.5" stop-color="#fff3e6"/><stop offset="1" stop-color="#2f8dff"/></linearGradient>
          <linearGradient id="brz-roof" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a5a"/><stop offset="1" stop-color="#b83a2a"/></linearGradient>
          <radialGradient id="brz-bush" cx="0.65" cy="0.3"><stop offset="0" stop-color="#8fd06a"/><stop offset="0.6" stop-color="#3f8a32"/><stop offset="1" stop-color="#25601f"/></radialGradient>
          <linearGradient id="brz-trunk" x1="0" x2="1"><stop offset="0" stop-color="#b07a46"/><stop offset="1" stop-color="#6f4522"/></linearGradient>
        </defs>
        <rect width="360" height="190" fill="url(#brz-sky)"/>
        <circle cx="322" cy="22" r="54" fill="url(#brz-sun)"/>
        <!-- 솟은 공기가 식어 땅 위에 구름이 생긴다 -->
        <g fill="#fff">
          <ellipse cx="74" cy="30" rx="30" ry="9" opacity="0.95"/><ellipse cx="62" cy="24" rx="13" ry="10"/><ellipse cx="82" cy="20" rx="15" ry="13"/><ellipse cx="98" cy="27" rx="11" ry="8"/>
          <ellipse cx="80" cy="36" rx="30" ry="4" fill="#c9dbee" opacity="0.7"/>
        </g>
        <g fill="#fff" opacity="0.7"><ellipse cx="200" cy="22" rx="16" ry="4"/><ellipse cx="208" cy="19" rx="8" ry="4.5"/></g>
        <!-- 바다: 수평선 아래로 깊어지는 물, 잔물결 -->
        <rect y="132" width="360" height="58" fill="url(#brz-sea)"/>
        <path d="M 0 132 H 360" stroke="#d6efff" stroke-width="1.2" opacity="0.8"/>
        <g class="cover__breeze-ripple" fill="none" stroke="#d6efff" stroke-linecap="round" stroke-width="1.4" opacity="0.65">
          <path d="M 236 150 q 6 -3 12 0 q 6 3 12 0"/><path d="M 290 166 q 6 -3 12 0 q 6 3 12 0"/><path d="M 236 178 q 6 -3 12 0 q 6 3 12 0"/><path d="M 300 142 q 5 -2 10 0"/>
        </g>
        <!-- 돛단배: 돛이 땅 쪽(왼쪽)으로 부푼다 -->
        <g transform="translate(330 140)">
          <path d="M -13 0 L 13 0 L 8 6 L -8 6 Z" fill="#7a4a2a"/>
          <path d="M 2 -1 L 2 -28" stroke="#5a3a20" stroke-width="1.4"/>
          <path d="M 1 -27 Q -15 -15 -9 -3 L 1 -3 Z" fill="#fff"/><path d="M 3 -22 Q 9 -13 8 -3 L 3 -3 Z" fill="#ffd9c4"/>
        </g>
        <!-- 햇볕에 먼저 데워지는 땅과 모래사장 -->
        <ellipse cx="80" cy="128" rx="120" ry="40" fill="url(#brz-heat)"/>
        <path d="M 0 124 Q 90 116 160 126 Q 196 132 214 146 Q 222 168 206 190 L 0 190 Z" fill="url(#brz-sand)"/>
        <path d="M 0 126 Q 80 118 146 128 Q 170 134 178 148 Q 184 170 172 190 L 0 190 Z" fill="url(#brz-land)"/>
        <path d="M 214 146 Q 222 168 206 190" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>
        <path d="M 222 150 Q 228 168 216 188" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity="0.45"/>
        <path d="M 0 126 Q 80 118 146 128 Q 166 132 174 140" fill="none" stroke="#b6e07a" stroke-width="2" opacity="0.7"/>
        ${[[124, 142, 1], [140, 150, 0.8], [16, 150, 1.1], [62, 168, 1.3], [104, 176, 1.2]].map(bush).join("")}
        <!-- 집 -->
        <g transform="translate(26 98)">
          <rect x="0" y="12" width="34" height="22" fill="#fdf3dc"/><rect x="0" y="12" width="10" height="22" fill="#e8d9b8"/>
          <path d="M -5 14 L 17 -2 L 39 14 Z" fill="url(#brz-roof)"/>
          <rect x="21" y="17" width="8" height="7" fill="#7ec6f0" stroke="#fff" stroke-width="1"/><rect x="11" y="21" width="7" height="13" fill="#9a5a32"/>
        </g>
        <!-- 야자수: 바닷바람에 잎이 땅 쪽으로 쏠린다 -->
        <path d="M 192 142 Q 190 120 178 100" fill="none" stroke="url(#brz-trunk)" stroke-width="5" stroke-linecap="round"/>
        <g class="cover__breeze-palm" fill="#2f8a3a">
          <path d="M 178 100 Q 160 90 146 100 Q 162 94 178 102 Z"/><path d="M 178 100 Q 164 82 148 84 Q 164 86 178 101 Z"/>
          <path d="M 178 100 Q 178 84 168 76 Q 176 86 179 101 Z" fill="#3fa04a"/><path d="M 178 100 Q 188 88 196 90 Q 188 92 179 102 Z" fill="#3fa04a"/>
          <path d="M 178 100 Q 158 102 154 114 Q 164 104 178 102 Z"/>
          <circle cx="180" cy="103" r="2.6" fill="#7a4a22"/><circle cx="176" cy="104" r="2.4" fill="#6a3e1c"/>
        </g>
        ${shimmer}
        <!-- 공기의 순환: 땅 위는 따뜻해 솟고, 바다 위는 시원해 가라앉는다 -->
        <path d="${loop}" fill="none" stroke="#0b3a70" stroke-opacity="0.16" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
        <path class="cover__breeze-flow" d="${loop}" fill="none" stroke="url(#brz-air)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="10 7"/>
        ${head(82, 78, -90, "#ff8a3d")}${head(184, 48, 0, "#ffffff")}${head(284, 86, 90, "#3f9dff")}
        <path d="M 214 114 L 184 114" stroke="#2f8dff" stroke-width="5" stroke-linecap="round"/>
        ${head(182, 114, 180, "#2f8dff")}
        <text x="234" y="104" text-anchor="middle" class="cover__breeze-label">바닷바람</text>
      </svg>
    </div>`;
}

/** 열의 이동: 불에 닿은 프라이팬 바닥부터 금속 손잡이까지 열이 번지고, 나무 손잡이는 열을 잘 전하지 않아 잡을 수 있다 */
function heatCover() {
  // 가스 불꽃: 바깥은 주황, 속은 파랑
  const flame = (x, h, i) => `
    <g class="cover__heat-flame" style="animation-delay:${(-i * 0.13).toFixed(2)}s">
      <path d="M ${x - 6} 158 Q ${x - 8} ${158 - h * 0.55} ${x} ${158 - h} Q ${x + 8} ${158 - h * 0.55} ${x + 6} 158 Z" fill="url(#heat-flame)"/>
      <path d="M ${x - 3.5} 158 Q ${x - 4} ${158 - h * 0.4} ${x} ${158 - h * 0.62} Q ${x + 4} ${158 - h * 0.4} ${x + 3.5} 158 Z" fill="#5aa8ff" opacity="0.9"/>
    </g>`;
  const flames = [[82, 14], [94, 18], [106, 21], [120, 23], [134, 21], [146, 18], [158, 14]].map(([x, h], i) => flame(x, h, i)).join("");
  // 손잡이 쇠막대를 따라 나무 쪽으로 번지는 열
  const pulse = [0, 1, 2].map((i) => `<path class="cover__heat-pulse" style="animation-delay:${(i * 0.35).toFixed(2)}s" d="M ${194 + i * 12} 99 l 5 4.5 l -5 4.5" fill="none" stroke="#fff6d8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
  const steam = [100, 122, 142].map((x, i) => `<path class="cover__heat-steam" style="animation-delay:${(-i * 0.8).toFixed(1)}s" d="M ${x} 92 q -6 -8 0 -16 t 0 -16" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`).join("");
  return `
    <div class="cover cover--heat" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="heat-bg" gradientUnits="userSpaceOnUse" cx="120" cy="165" r="260"><stop offset="0" stop-color="#5a2a18"/><stop offset="0.35" stop-color="#2a1a22"/><stop offset="1" stop-color="#10131f"/></radialGradient>
          <radialGradient id="heat-glow"><stop offset="0" stop-color="#ff9a3d" stop-opacity="0.75"/><stop offset="0.5" stop-color="#ff6a2a" stop-opacity="0.25"/><stop offset="1" stop-color="#ff6a2a" stop-opacity="0"/></radialGradient>
          <radialGradient id="heat-cool"><stop offset="0" stop-color="#6ab8ff" stop-opacity="0.35"/><stop offset="1" stop-color="#6ab8ff" stop-opacity="0"/></radialGradient>
          <linearGradient id="heat-flame" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#3d7bff"/><stop offset="0.35" stop-color="#ffb347"/><stop offset="1" stop-color="#ffe9a0"/></linearGradient>
          <radialGradient id="heat-pan" gradientUnits="userSpaceOnUse" cx="120" cy="152" r="92"><stop offset="0" stop-color="#ffe08a"/><stop offset="0.22" stop-color="#ff8a2a"/><stop offset="0.48" stop-color="#d8361e"/><stop offset="0.75" stop-color="#6a2c2a"/><stop offset="1" stop-color="#3c404a"/></radialGradient>
          <radialGradient id="heat-inside" gradientUnits="userSpaceOnUse" cx="120" cy="112" r="72"><stop offset="0" stop-color="#9a4630"/><stop offset="0.55" stop-color="#4e3a3c"/><stop offset="1" stop-color="#3a3f4a"/></radialGradient>
          <linearGradient id="heat-rim" x1="0" x2="1"><stop offset="0" stop-color="#8d939e"/><stop offset="0.4" stop-color="#e6eaf0"/><stop offset="1" stop-color="#ff9a5a"/></linearGradient>
          <linearGradient id="heat-stem" gradientUnits="userSpaceOnUse" x1="186" y1="0" x2="236" y2="0"><stop offset="0" stop-color="#ff6a2a"/><stop offset="0.45" stop-color="#d0603a"/><stop offset="1" stop-color="#9aa1ad"/></linearGradient>
          <linearGradient id="heat-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6ad6a"/><stop offset="0.45" stop-color="#bf7c3a"/><stop offset="1" stop-color="#7a4620"/></linearGradient>
          <radialGradient id="heat-yolk" cx="0.38" cy="0.35"><stop offset="0" stop-color="#fff2a0"/><stop offset="0.5" stop-color="#ffc21a"/><stop offset="1" stop-color="#f08a00"/></radialGradient>
          <linearGradient id="heat-stove" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4f5a"/><stop offset="0.15" stop-color="#2c3038"/><stop offset="1" stop-color="#17191f"/></linearGradient>
        </defs>
        <rect width="360" height="190" fill="url(#heat-bg)"/>
        <g stroke="#fff" stroke-opacity="0.04">${[40, 80, 120].map((y) => `<path d="M 0 ${y} H 360"/>`).join("")}${[60, 120, 180, 240, 300].map((x) => `<path d="M ${x} 0 V 158"/>`).join("")}</g>
        <!-- 가스레인지 -->
        <rect y="158" width="360" height="32" fill="url(#heat-stove)"/>
        <ellipse cx="120" cy="160" rx="48" ry="7" fill="#22252c" stroke="#5a606c" stroke-width="1"/>
        <ellipse cx="120" cy="159" rx="32" ry="4.5" fill="#4a4f5a"/>
        <ellipse class="cover__heat-glow" cx="120" cy="146" rx="86" ry="34" fill="url(#heat-glow)"/>
        ${flames}
        <g fill="#2a2d34"><rect x="62" y="140" width="4" height="20" rx="1"/><rect x="174" y="140" width="4" height="20" rx="1"/></g>
        <!-- 손잡이: 쇠막대는 달아오르고 나무 손잡이는 시원하다 -->
        <g transform="rotate(-7 190 104)">
          <ellipse cx="286" cy="103" rx="62" ry="22" fill="url(#heat-cool)"/>
          <ellipse cx="206" cy="103" rx="34" ry="13" fill="url(#heat-glow)" opacity="0.7"/>
          <rect x="184" y="98.5" width="54" height="10" rx="3" fill="url(#heat-stem)"/>
          <rect x="184" y="99.5" width="54" height="2" rx="1" fill="#fff" opacity="0.3"/>
          ${pulse}
          <rect x="232" y="94" width="104" height="18" rx="9" fill="url(#heat-wood)"/>
          <g fill="none" stroke="#6b3a16" stroke-opacity="0.4" stroke-width="1" stroke-linecap="round">
            <path d="M 250 100 q 20 -3 40 0 t 34 0"/><path d="M 246 106 q 24 3 46 0 t 30 1"/>
          </g>
          <rect x="240" y="96" width="90" height="3" rx="1.5" fill="#fff" opacity="0.22"/>
          <rect x="230" y="93" width="9" height="20" rx="2.5" fill="#a9afba"/><rect x="231" y="94" width="7" height="3" rx="1" fill="#e6eaf0" opacity="0.7"/>
          <ellipse cx="324" cy="103" rx="4.5" ry="3" fill="#2a1a10"/>
          <text x="210" y="90" text-anchor="middle" class="cover__heat-label cover__heat-label--hot">금속</text>
          <text x="288" y="86" text-anchor="middle" class="cover__heat-label cover__heat-label--cool">나무</text>
        </g>
        <!-- 프라이팬: 불에 닿은 바닥부터 붉게 달아오른다 -->
        <path d="M 46 104 L 60 134 A 60 12 0 0 0 180 134 L 194 104 Z" fill="url(#heat-pan)"/>
        <path d="M 52 110 L 62 132" stroke="#fff" stroke-opacity="0.18" stroke-width="3" stroke-linecap="round"/>
        <ellipse cx="120" cy="104" rx="74" ry="19" fill="url(#heat-rim)"/>
        <ellipse cx="120" cy="105.5" rx="69" ry="16" fill="url(#heat-inside)"/>
        <!-- 달걀이 지글지글 익는다 -->
        <path d="M 92 106 Q 88 96 104 95 Q 116 90 130 95 Q 146 97 140 107 Q 136 116 116 115 Q 94 116 92 106 Z" fill="#fbf8ef"/>
        <ellipse cx="114" cy="110" rx="20" ry="3" fill="#e3d9c4" opacity="0.6"/>
        <circle cx="117" cy="103" r="7.5" fill="url(#heat-yolk)"/>
        <circle cx="114.5" cy="100.5" r="2" fill="#fff" opacity="0.8"/>
        <g fill="#fff" opacity="0.55"><circle cx="88" cy="104" r="1.3"/><circle cx="144" cy="102" r="1.1"/><circle cx="142" cy="110" r="1.4"/><circle cx="98" cy="114" r="1"/></g>
        ${steam}
      </svg>
    </div>`;
}

/* 열기구 풍선 옆모습: 입구(아래)에서 꼭대기(0, 0)까지의 오른쪽 윤곽. f(-1~1)를 곱하면 앞에서 본 경선이 된다 */
const meridianUp = (f) => `M ${11 * f} 114 C ${26 * f} 94 ${54 * f} 78 ${54 * f} 52 C ${54 * f} 20 ${28 * f} 0 0 0`;
const meridianDown = (f) => `C ${28 * f} 0 ${54 * f} 20 ${54 * f} 52 C ${54 * f} 78 ${26 * f} 94 ${11 * f} 114`;
const ENVELOPE = `${meridianUp(-1)} ${meridianDown(1)} Z`;

/** 열기구 하나: 세로 천 조각을 번갈아 칠하고 허리띠·불에 강한 아래 천·꼭대기 덮개를 두른다 (꼭대기가 원점, 입구가 y=114) */
function balloonShape(id, palette, band, { burner = false } = {}) {
  const edges = Array.from({ length: 9 }, (_, i) => Math.sin(((i - 4) / 8) * Math.PI));
  const gores = edges
    .slice(0, -1)
    .map((f, i) => `<path d="${meridianUp(f)} ${meridianDown(edges[i + 1])} Z" fill="${palette[i % palette.length]}"/>`)
    .join("");
  const zig = Array.from({ length: 13 }, (_, i) => `${-54 + i * 9} ${i % 2 ? 46 : 54}`).join(" L ");
  return `
    <defs><clipPath id="bln-clip-${id}"><path d="${ENVELOPE}"/></clipPath></defs>
    ${burner ? `<ellipse class="cover__bln-glow" cx="0" cy="104" rx="30" ry="22" fill="url(#bln-fire)"/>` : ""}
    <g stroke="#3a2a2a" stroke-width="0.9" opacity="0.8"><path d="M -10 114 L -8 130 M 10 114 L 8 130 M -4 114 L -3 130 M 4 114 L 3 130"/></g>
    ${burner ? `<path class="cover__bln-flame" d="M -3.5 125 Q -5 117 0 108 Q 5 117 3.5 125 Z" fill="url(#bln-flame)"/>` : ""}
    <rect x="-6" y="124" width="12" height="3" rx="1" fill="#9aa1ad"/>
    <g clip-path="url(#bln-clip-${id})">
      ${gores}
      <rect x="-60" y="43" width="120" height="14" fill="${band}"/>
      <path d="M ${zig}" fill="none" stroke="#fff3dc" stroke-width="1.6" stroke-linejoin="round"/>
      <rect x="-60" y="105" width="120" height="12" fill="#3e383c"/>
      <ellipse cx="0" cy="-2" rx="22" ry="7" fill="${band}"/>
      <path d="${ENVELOPE}" fill="url(#bln-shade)"/>
    </g>
    <path d="${ENVELOPE}" fill="none" stroke="#2a1a2a" stroke-opacity="0.35" stroke-width="1.2"/>
    <rect x="-9" y="130" width="18" height="13" rx="2.5" fill="url(#bln-basket)"/>
    <rect x="-10" y="129" width="20" height="3" rx="1.5" fill="#5a3a22"/>`;
}

/* 큰 열기구의 자리와 크기 (표지 좌표). 어떤 카드 폭에서도 잘리지 않게 안전 구역(y 16~174) 안에 둔다 */
const BLN_X = 186;
const BLN_Y = 22;
const BLN_K = 1.04;

/* 풍선 앞쪽을 잘라 낸 창: 위아래는 아래에서 올려다본 위도선, 양옆은 경선을 따른다 (풍선 좌표) */
const BLN_WINDOW = "M -29 30 Q 0 21 29 30 C 35 46 34 68 24 86 Q 0 79 -24 86 C -34 68 -35 46 -29 30 Z";

/** 알갱이 하나: 빛을 받는 쪽(왼쪽 위)이 밝은 구슬 */
const blnBead = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#bln-${fill})"/>`;

/** 풍선 속 데워진 알갱이: 띄엄띄엄 있고, 꼬리를 끌며 빠르게 날아다닌다 */
function blnHotAir() {
  const hot = [[-15, 44, 200], [13, 37, 160], [-2, 60, 300], [17, 66, 20], [-17, 75, 330]];
  return hot
    .map(([x, y, deg], i) => {
      const a = (deg * Math.PI) / 180;
      const tail = (len) => `${(x - Math.cos(a) * len).toFixed(1)} ${(y - Math.sin(a) * len).toFixed(1)}`;
      return `<g class="cover__bln-zip" style="animation-delay:${(-i * 0.13).toFixed(2)}s">
        <path d="M ${x} ${y} L ${tail(13)}" stroke="#ffd68a" stroke-width="3.4" stroke-linecap="round" opacity="0.28"/>
        <path d="M ${x} ${y} L ${tail(7)}" stroke="#ffe6b0" stroke-width="2.6" stroke-linecap="round" opacity="0.5"/>
        ${blnBead(x, y, 3.6, "hot")}
      </g>`;
    })
    .join("");
}

/** 바깥의 차가운 공기 알갱이: 풍선 둘레에 빽빽하게, 멀어질수록 옅게. 풍선과 바구니 자리는 비운다 */
function blnCoolAir() {
  const hash = (n) => {
    const s = Math.sin(n * 127.1) * 43758.5453;
    return s - Math.floor(s);
  };
  const beads = [];
  for (let gy = 0; gy < 10; gy += 1) {
    for (let gx = 0; gx < 22; gx += 1) {
      const n = gy * 22 + gx;
      const x = 30 + gx * 14.5 + (gy % 2) * 7 + (hash(n) - 0.5) * 9;
      const y = 26 + gy * 14.5 + (hash(n + 500) - 0.5) * 9;
      const ex = (x - BLN_X) / 62;
      const ey = (y - (BLN_Y + 60 * BLN_K)) / 70;
      const inBalloon = ex * ex + ey * ey < 1 || (Math.abs(x - BLN_X) < 20 && y > 130 && y < 176);
      const far = ((x - BLN_X) / 120) ** 2 + ((y - 88) / 76) ** 2;
      if (inBalloon || far > 1 || x < 26 || x > 334 || y > 160) continue;
      beads.push({ x, y, o: Math.min(0.95, (1 - far) * 1.5), g: n % 3 });
    }
  }
  return [0, 1, 2]
    .map((g) => `<g class="cover__bln-jig" style="animation-delay:${(-g * 0.7).toFixed(1)}s">${beads
      .filter((b) => b.g === g)
      .map((b) => `<circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="2.3" fill="url(#bln-cool)" opacity="${b.o.toFixed(2)}"/>`)
      .join("")}</g>`)
    .join("");
}

/** 주인공 열기구: 버너 불빛이 천을 속에서 밝히고, 낮은 해가 왼쪽 가장자리를 비춘다. 앞쪽 창으로 성긴 뜨거운 공기가 보이고, 입구로 알갱이가 빠져나간다 */
function blnMainBalloon() {
  const palette = ["#d8323a", "#ffb12e", "#ff7a2a", "#fff0d2"];
  const edges = Array.from({ length: 9 }, (_, i) => Math.sin(((i - 4) / 8) * Math.PI));
  const gores = edges
    .slice(0, -1)
    .map((f, i) => `<path d="${meridianUp(f)} ${meridianDown(edges[i + 1])} Z" fill="${palette[i % palette.length]}"/>`)
    .join("");
  const seams = edges.slice(1, -1).map((f) => `<path d="${meridianUp(f)}"/>`).join("");
  const zig = Array.from({ length: 13 }, (_, i) => `${-54 + i * 9} ${i % 2 ? 46 : 54}`).join(" L ");
  const backSeams = [-0.62, -0.22, 0.22, 0.62].map((f) => `<path d="${meridianUp(f)}"/>`).join("");
  const escape = [["l", -7, 0], ["r", 7, -0.8], ["l", -4, -1.6]]
    .map(([side, x, delay]) => `<g class="cover__bln-escape cover__bln-escape--${side}" style="animation-delay:${delay}s">${blnBead(x, 113, 3, "hot")}</g>`)
    .join("");
  return `
    <!-- 버너 불빛이 입구 둘레 공기를 물들인다 -->
    <ellipse class="cover__bln-glow" cx="0" cy="116" rx="34" ry="22" fill="url(#bln-fire)"/>
    <g stroke="#3a2630" stroke-width="0.9" opacity="0.85"><path d="M -10 114 L -8 130 M 10 114 L 8 130 M -4 114 L -3 124 M 4 114 L 3 124"/></g>
    <!-- 풍선 천 -->
    <g clip-path="url(#bln-clip-hero)">
      ${gores}
      <rect x="-60" y="43" width="120" height="14" fill="#23407e"/>
      <path d="M ${zig}" fill="none" stroke="#ffe7bf" stroke-width="1.6" stroke-linejoin="round"/>
      <rect x="-60" y="105" width="120" height="12" fill="#4a3236"/>
      <ellipse cx="0" cy="-2" rx="22" ry="7" fill="#23407e"/>
      <g fill="none" stroke="#5a1a20" stroke-opacity="0.22" stroke-width="0.8">${seams}</g>
      <path class="cover__bln-glow" d="${ENVELOPE}" fill="url(#bln-inglow)"/>
      <path d="${ENVELOPE}" fill="url(#bln-side)"/>
      <path d="${ENVELOPE}" fill="url(#bln-top)"/>
      <path d="${meridianUp(-1)}" fill="none" stroke="url(#bln-rim)" stroke-width="5"/>
      <!-- 잘라 낸 창: 안쪽 뒷벽이 불빛에 달아올랐다 -->
      <path d="${BLN_WINDOW}" fill="url(#bln-inside)"/>
      <g clip-path="url(#bln-clip-window)">
        <g fill="none" stroke="#5a1418" stroke-opacity="0.35" stroke-width="1">${backSeams}</g>
        <ellipse class="cover__bln-glow" cx="0" cy="92" rx="34" ry="30" fill="url(#bln-fire)"/>
        <path d="M -40 20 Q 0 12 40 20 L 40 36 Q 0 28 -40 36 Z" fill="#3a0a14" opacity="0.4"/>
        ${blnHotAir()}
      </g>
      <path d="${BLN_WINDOW}" fill="none" stroke="#fff1d6" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M -24 86 Q 0 79 24 86" fill="none" stroke="#b8542a" stroke-width="1" opacity="0.7"/>
    </g>
    <path d="${ENVELOPE}" fill="none" stroke="#2a1226" stroke-opacity="0.4" stroke-width="1.1"/>
    <text x="0" y="101" text-anchor="middle" class="cover__bln-label cover__bln-label--hot">뜨거운 공기</text>
    <path d="${meridianUp(-1)}" fill="none" stroke="#ffe9b8" stroke-opacity="0.75" stroke-width="1"/>
    <!-- 입구: 속이 불빛으로 환하다. 데워져 늘어난 공기가 빠져나간다 -->
    <ellipse cx="0" cy="114" rx="10.5" ry="3" fill="#ffc46a"/>
    ${escape}
    <path class="cover__bln-flame" d="M -4 126 Q -6 117 0 104 Q 6 117 4 126 Z" fill="url(#bln-flame)"/>
    <rect x="-7" y="124" width="14" height="3" rx="1" fill="#8a8f9a"/><rect x="-7" y="124" width="5" height="1.2" fill="#e6eaf0" opacity="0.6"/>
    <!-- 바구니: 해가 왼쪽에 있어 왼쪽 면이 밝다 -->
    <path d="M -10 130 L 10 130 L 9 144 Q 0 146 -9 144 Z" fill="url(#bln-basket)"/>
    <g stroke="#5a3418" stroke-opacity="0.45" stroke-width="0.7"><path d="M -9.5 135 H 9.5 M -9.2 139.5 H 9.2 M -4 130 V 145 M 2 130 V 145"/></g>
    <rect x="-11" y="129" width="22" height="3" rx="1.5" fill="#5a3a22"/>
    <path d="M -10 130.5 L -9 144" stroke="#ffd9a0" stroke-width="1" opacity="0.7"/>`;
}

/** 열기구: 해 뜰 무렵 골짜기 위로 열기구가 떠오른다. 버너가 데운 풍선 속 공기는 알갱이가 띄엄띄엄 빠르게 날고, 바깥 찬 공기는 알갱이가 빽빽하다 */
function balloonCover() {
  const trees = [[16, 176, 1.1], [30, 180, 1.4], [46, 178, 1], [312, 178, 1.2], [328, 174, 1.5], [344, 180, 1.1], [290, 182, 0.9]]
    .map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M 0 -18 L 7 -3 L 4 -3 L 9 6 L -9 6 L -4 -3 L -7 -3 Z"/><rect x="-1" y="6" width="2" height="5"/></g>`)
    .join("");
  const rays = [-28, -16, -6, 4].map((deg) => `<path d="M 0 0 L 420 -16 L 420 16 Z" transform="translate(52 136) rotate(${deg})"/>`).join("");
  return `
    <div class="cover cover--balloon" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="bln-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2a5e"/><stop offset="0.38" stop-color="#5a4f8e"/><stop offset="0.62" stop-color="#c97a86"/><stop offset="0.8" stop-color="#ffb070"/><stop offset="1" stop-color="#ffd59a"/></linearGradient>
          <radialGradient id="bln-sun" gradientUnits="userSpaceOnUse" cx="52" cy="136" r="150"><stop offset="0" stop-color="#fffbe6"/><stop offset="0.05" stop-color="#fff0b8"/><stop offset="0.12" stop-color="#ffd27a" stop-opacity="0.8"/><stop offset="0.45" stop-color="#ffa060" stop-opacity="0.28"/><stop offset="1" stop-color="#ff9060" stop-opacity="0"/></radialGradient>
          <linearGradient id="bln-ray" x1="0" x2="1"><stop offset="0" stop-color="#fff0c0" stop-opacity="0.22"/><stop offset="1" stop-color="#fff0c0" stop-opacity="0"/></linearGradient>
          <linearGradient id="bln-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98c9c"/><stop offset="1" stop-color="#e8a894"/></linearGradient>
          <linearGradient id="bln-mid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5f86"/><stop offset="1" stop-color="#9a7a8c"/></linearGradient>
          <linearGradient id="bln-near" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2f52"/><stop offset="1" stop-color="#1c1830"/></linearGradient>
          <linearGradient id="bln-river" x1="0" x2="1"><stop offset="0" stop-color="#fff3c8"/><stop offset="0.6" stop-color="#ffc888"/><stop offset="1" stop-color="#d89a9a"/></linearGradient>
          <radialGradient id="bln-mist" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffe6d6" stop-opacity="0.8"/><stop offset="1" stop-color="#ffe6d6" stop-opacity="0"/></radialGradient>
          <radialGradient id="bln-shade" cx="0.36" cy="0.3" r="0.75"><stop offset="0" stop-color="#fff" stop-opacity="0.3"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#2a0a2a" stop-opacity="0.45"/></radialGradient>
          <radialGradient id="bln-fire"><stop offset="0" stop-color="#ffe08a" stop-opacity="0.95"/><stop offset="0.45" stop-color="#ff9a3a" stop-opacity="0.4"/><stop offset="1" stop-color="#ff8a3a" stop-opacity="0"/></radialGradient>
          <linearGradient id="bln-flame" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#5aa8ff"/><stop offset="0.3" stop-color="#ffb347"/><stop offset="1" stop-color="#fff6c8"/></linearGradient>
          <linearGradient id="bln-basket" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d89a58"/><stop offset="1" stop-color="#6e4422"/></linearGradient>
          <radialGradient id="bln-inglow" gradientUnits="userSpaceOnUse" cx="0" cy="118" r="112"><stop offset="0" stop-color="#ffe9a8" stop-opacity="0.75"/><stop offset="0.3" stop-color="#ffb04a" stop-opacity="0.42"/><stop offset="0.65" stop-color="#ff7a2a" stop-opacity="0.1"/><stop offset="1" stop-color="#ff7a2a" stop-opacity="0"/></radialGradient>
          <linearGradient id="bln-side" gradientUnits="userSpaceOnUse" x1="-54" y1="0" x2="54" y2="0"><stop offset="0" stop-color="#ffe2a8" stop-opacity="0.35"/><stop offset="0.3" stop-color="#ffe2a8" stop-opacity="0"/><stop offset="0.55" stop-color="#2a0b38" stop-opacity="0"/><stop offset="1" stop-color="#2a0b38" stop-opacity="0.62"/></linearGradient>
          <linearGradient id="bln-top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1a4a" stop-opacity="0.3"/><stop offset="0.35" stop-color="#3a1a4a" stop-opacity="0"/></linearGradient>
          <linearGradient id="bln-rim" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="114"><stop offset="0" stop-color="#fff4d0" stop-opacity="0.5"/><stop offset="0.5" stop-color="#ffe0a0" stop-opacity="0.9"/><stop offset="1" stop-color="#ffb060" stop-opacity="0.4"/></linearGradient>
          <radialGradient id="bln-inside" gradientUnits="userSpaceOnUse" cx="0" cy="96" r="76"><stop offset="0" stop-color="#ffcf7a"/><stop offset="0.35" stop-color="#f0702e"/><stop offset="0.75" stop-color="#a42a2a"/><stop offset="1" stop-color="#5a1424"/></radialGradient>
          <radialGradient id="bln-hot" cx="0.38" cy="0.35"><stop offset="0" stop-color="#fffbe0"/><stop offset="0.45" stop-color="#ffd25a"/><stop offset="1" stop-color="#ff8a1a"/></radialGradient>
          <radialGradient id="bln-cool" cx="0.38" cy="0.35"><stop offset="0" stop-color="#f2fbff"/><stop offset="0.5" stop-color="#8fd0ff"/><stop offset="1" stop-color="#3a86e0"/></radialGradient>
          <clipPath id="bln-clip-hero"><path d="${ENVELOPE}"/></clipPath>
          <clipPath id="bln-clip-window"><path d="${BLN_WINDOW}"/></clipPath>
        </defs>
        <rect width="360" height="190" fill="url(#bln-sky)"/>
        <rect width="360" height="190" fill="url(#bln-sun)"/>
        <g fill="url(#bln-ray)">${rays}</g>
        <!-- 아래쪽만 햇빛을 받은 엷은 구름 -->
        <g opacity="0.75"><ellipse cx="290" cy="30" rx="46" ry="3.5" fill="#f6b0a0"/><ellipse cx="300" cy="28" rx="30" ry="2" fill="#ffd8b8"/><ellipse cx="64" cy="40" rx="34" ry="3" fill="#e6a0a8"/><ellipse cx="70" cy="38.5" rx="20" ry="1.6" fill="#ffd0b0"/></g>
        <!-- 멀리 떠 있는 다른 열기구들: 멀수록 아침 안개에 흐려진다 -->
        <g class="cover__bln-drift" transform="translate(300 60) scale(0.24)" opacity="0.9">${balloonShape("far1", ["#2f8ae0", "#ffffff", "#4cc38a", "#ffffff"], "#ff6a3d")}</g>
        <g class="cover__bln-drift cover__bln-drift--slow" transform="translate(78 62) scale(0.17)" opacity="0.75">${balloonShape("far2", ["#8e4fd0", "#ffd34a"], "#ffffff")}</g>
        <g transform="translate(322 120) scale(0.1)" opacity="0.6">${balloonShape("far3", ["#ff7f2a", "#fff1d6"], "#23407e")}</g>
        <!-- 골짜기: 먼 산, 강물에 비친 해, 안개, 가까운 언덕 -->
        <path d="M 0 140 Q 30 128 58 136 Q 92 120 130 132 Q 170 116 214 130 Q 256 118 300 128 Q 332 120 360 126 L 360 190 L 0 190 Z" fill="url(#bln-far)"/>
        <ellipse class="cover__bln-mist" cx="110" cy="142" rx="160" ry="11" fill="url(#bln-mist)"/>
        <path d="M 0 156 Q 50 140 110 152 Q 170 164 236 146 Q 300 136 360 150 L 360 190 L 0 190 Z" fill="url(#bln-mid)"/>
        <path d="M 0 164 Q 60 158 120 162 Q 180 166 250 160 Q 300 157 360 162" fill="none" stroke="url(#bln-river)" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>
        <ellipse class="cover__bln-mist cover__bln-mist--b" cx="260" cy="160" rx="130" ry="9" fill="url(#bln-mist)"/>
        <path d="M 0 176 Q 70 166 150 174 Q 240 182 360 170 L 360 190 L 0 190 Z" fill="url(#bln-near)"/>
        <path d="M 0 176 Q 70 166 150 174" fill="none" stroke="#ffc890" stroke-width="1.2" opacity="0.55"/>
        <g fill="#1c1830">${trees}</g>
        <!-- 풍선 둘레의 차가운 공기 -->
        ${blnCoolAir()}
        <text x="290" y="112" text-anchor="middle" class="cover__bln-label cover__bln-label--cool">찬 공기</text>
        <!-- 버너로 데운 열기구가 떠오른다 -->
        <g transform="translate(${BLN_X} ${BLN_Y}) scale(${BLN_K})"><g class="cover__bln-float">${blnMainBalloon()}</g></g>
      </svg>
    </div>`;
}

/* 번개 표지: 번개가 떨어진 자리(언덕 위)와 번개 길 */
const BOLT_HIT = [146, 146];
const BOLT_MAIN = "M 178 76 L 172 86 L 181 95 L 166 106 L 171 114 L 157 126 L 162 134 L 150 141 L 146 146";
const BOLT_BRANCHES = ["M 181 95 L 194 104 L 190 111 L 203 121", "M 166 106 L 150 113 L 153 119 L 139 128", "M 171 114 L 183 122 L 181 128", "M 157 126 L 147 130 L 149 135"];
/* 쌘비구름 덩어리 [cx, cy, rx, ry]: 넓게 퍼진 모루, 솟은 탑, 평평한 밑면 (뒤에서 앞 순서) */
const BOLT_PUFFS = [
  [196, 26, 150, 12], [120, 31, 70, 10], [272, 30, 78, 9], [190, 25, 16, 16],
  [206, 41, 24, 24], [172, 46, 26, 26], [233, 54, 22, 22], [146, 58, 22, 22], [120, 67, 15, 15], [258, 65, 16, 16], [190, 57, 30, 30],
  [186, 72, 106, 11], [92, 73, 9, 9], [284, 73, 10, 10],
];
const boltPuffs = (fill, cls = "") => BOLT_PUFFS.map(([cx, cy, rx, ry]) => `<ellipse${cls ? ` class="${cls}"` : ""} cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"/>`).join("");

/** 번개가 친 곳에서 퍼지는 소리 물결 (집 쪽 오른쪽 위만 그린다) */
function boltSoundArc(r, i) {
  const [cx, cy] = BOLT_HIT;
  const at = (deg) => `${(cx + r * Math.cos((deg * Math.PI) / 180)).toFixed(1)} ${(cy + r * Math.sin((deg * Math.PI) / 180)).toFixed(1)}`;
  return `<path class="cover__bolt-wave" style="animation-delay:${(i * 0.22).toFixed(2)}s" d="M ${at(-68)} A ${r} ${r} 0 0 1 ${at(-6)}" stroke-opacity="${(0.85 - i * 0.22).toFixed(2)}"/>`; // opacity 는 애니메이션이 덮어써서 선 투명도로 멀수록 흐리게 한다
}

/** 번개와 천둥: 한밤 쌘비구름 속에서 번개가 번쩍여 구름을 안에서 밝히고, 언덕에 떨어진 자리에서 소리 물결이 피뢰침 단 집 쪽으로 퍼져 간다 */
function lightningCover() {
  const bolt = (width, branchWidth) => `
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="${BOLT_MAIN}" stroke-width="${width}"/>
      ${BOLT_BRANCHES.map((d) => `<path d="${d}" stroke-width="${branchWidth}"/>`).join("")}
    </g>`;
  const trees = [[244, 166, 0.9], [306, 163, 1.1], [320, 166, 0.8], [36, 170, 1], [52, 172, 0.8]]
    .map(([x, y, k]) => `<path transform="translate(${x} ${y}) scale(${k})" d="M 0 -16 L 6 -3 L 3 -3 L 8 5 L -8 5 L -3 -3 L -6 -3 Z"/>`)
    .join("");
  return `
    <div class="cover cover--bolt" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="bolt-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#060918"/><stop offset="0.55" stop-color="#141a3e"/><stop offset="0.8" stop-color="#262b5a"/><stop offset="1" stop-color="#1a1d3e"/></linearGradient>
          <radialGradient id="bolt-skyglow" gradientUnits="userSpaceOnUse" cx="170" cy="96" r="190"><stop offset="0" stop-color="#9c94ff" stop-opacity="0.55"/><stop offset="0.45" stop-color="#5a56c8" stop-opacity="0.18"/><stop offset="1" stop-color="#3a3a9a" stop-opacity="0"/></radialGradient>
          <linearGradient id="bolt-cloud" gradientUnits="userSpaceOnUse" x1="0" y1="10" x2="0" y2="84"><stop offset="0" stop-color="#7178a8"/><stop offset="0.45" stop-color="#3c4274"/><stop offset="1" stop-color="#171a36"/></linearGradient>
          <radialGradient id="bolt-inner" gradientUnits="userSpaceOnUse" cx="176" cy="74" r="120"><stop offset="0" stop-color="#ffffff"/><stop offset="0.25" stop-color="#d6d0ff" stop-opacity="0.75"/><stop offset="0.6" stop-color="#7a72e8" stop-opacity="0.28"/><stop offset="1" stop-color="#5a52c8" stop-opacity="0"/></radialGradient>
          <radialGradient id="bolt-hitglow"><stop offset="0" stop-color="#ffffff"/><stop offset="0.3" stop-color="#d6d0ff" stop-opacity="0.7"/><stop offset="1" stop-color="#8a80ff" stop-opacity="0"/></radialGradient>
          <radialGradient id="bolt-window"><stop offset="0" stop-color="#ffd27a" stop-opacity="0.8"/><stop offset="1" stop-color="#ffb040" stop-opacity="0"/></radialGradient>
          <linearGradient id="bolt-rainfade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.2" stop-color="#fff" stop-opacity="0.9"/><stop offset="1" stop-color="#fff" stop-opacity="0.15"/></linearGradient>
          <pattern id="bolt-rain" width="27" height="28" patternUnits="userSpaceOnUse"><path d="M 5 1 L 3 8 M 15 9 L 13 16 M 24 3 L 22 10 M 9 18 L 7 25 M 20 20 L 18 27" stroke="#aab6ea" stroke-width="0.8" stroke-linecap="round"/></pattern>
          <radialGradient id="bolt-puff-lit" cx="0.5" cy="0.95" r="0.7"><stop offset="0" stop-color="#e8e4ff" stop-opacity="0.75"/><stop offset="0.6" stop-color="#9a92ff" stop-opacity="0.15"/><stop offset="1" stop-color="#9a92ff" stop-opacity="0"/></radialGradient>
          <radialGradient id="bolt-puff-rim" cx="0.38" cy="0.18" r="0.6"><stop offset="0" stop-color="#b8bee8" stop-opacity="0.45"/><stop offset="1" stop-color="#b8bee8" stop-opacity="0"/></radialGradient>
          <mask id="bolt-rainmask"><rect x="84" y="70" width="210" height="104" fill="url(#bolt-rainfade)"/></mask>
          <filter id="bolt-blur" x="-50%" y="-20%" width="200%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
          <clipPath id="bolt-clip">${boltPuffs("#000")}</clipPath>
          <clipPath id="bolt-rainclip"><path d="M 84 70 H 294 L 286 174 H 76 Z"/></clipPath>
        </defs>
        <rect width="360" height="190" fill="url(#bolt-sky)"/>
        <rect class="cover__bolt-flash" width="360" height="190" fill="url(#bolt-skyglow)"/>
        <!-- 쌘비구름: 번개가 속에서 번쩍여 아래쪽부터 환해진다 -->
        ${boltPuffs("url(#bolt-cloud)")}
        <g clip-path="url(#bolt-clip)">
          ${boltPuffs("url(#bolt-puff-rim)")}
          <g class="cover__bolt-flash">${boltPuffs("url(#bolt-puff-lit)")}</g>
          <rect class="cover__bolt-flash" x="40" y="0" width="300" height="90" fill="url(#bolt-inner)"/>
          <path d="M 40 12 Q 196 4 350 14" fill="none" stroke="#c8ccf0" stroke-opacity="0.35" stroke-width="5"/>
        </g>
        <!-- 비 -->
        <g clip-path="url(#bolt-rainclip)" mask="url(#bolt-rainmask)" opacity="0.55"><rect class="cover__bolt-rain" x="30" y="46" width="330" height="140" fill="url(#bolt-rain)"/></g>
        <!-- 먼 언덕: 번쩍임에 능선이 드러난다 -->
        <path d="M 0 146 Q 40 136 82 142 Q 118 134 146 146 Q 200 138 250 144 Q 300 134 360 142 L 360 190 L 0 190 Z" fill="#151a38"/>
        <path class="cover__bolt-flash" d="M 0 146 Q 40 136 82 142 Q 118 134 146 146 Q 200 138 250 144 Q 300 134 360 142" fill="none" stroke="#a49cff" stroke-width="1.2" stroke-opacity="0.7"/>
        <!-- 번개: 퍼진 빛, 보랏빛 테두리, 하얀 심 -->
        <g class="cover__bolt-strike">
          <g class="cover__bolt-flash" stroke="#9a8cff" opacity="0.8" filter="url(#bolt-blur)">${bolt(10, 5)}</g>
          <g stroke="#d6d0ff">${bolt(4.8, 2.6)}</g>
          <g stroke="#ffffff">${bolt(2.3, 1.2)}</g>
          <ellipse class="cover__bolt-flash" cx="${BOLT_HIT[0]}" cy="${BOLT_HIT[1]}" rx="26" ry="8" fill="url(#bolt-hitglow)"/>
        </g>
        <!-- 소리 물결: 1초에 340m 씩 집 쪽으로 -->
        <g fill="none" stroke="#ffc861" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="4 4">${[46, 72, 98].map(boltSoundArc).join("")}</g>
        <!-- 가까운 들판과 피뢰침 단 집 -->
        <path d="M 0 166 Q 90 156 180 162 Q 270 168 360 158 L 360 190 L 0 190 Z" fill="#0b0e20"/>
        <path class="cover__bolt-flash" d="M 0 166 Q 90 156 180 162 Q 270 168 360 158" fill="none" stroke="#8a84e0" stroke-width="1" stroke-opacity="0.6"/>
        <g fill="#0b0e20">${trees}</g>
        <ellipse cx="268" cy="156" rx="22" ry="12" fill="url(#bolt-window)"/>
        <rect x="258" y="148" width="31" height="17" fill="#272842"/>
        <path d="M 254 149.5 L 273.5 136 L 293 149.5 Z" fill="#4a2632"/>
        <path class="cover__bolt-flash" d="M 254 149.5 L 273.5 136 M 258 149 L 258 165" fill="none" stroke="#c4bcff" stroke-width="1.1" stroke-opacity="0.8"/>
        <rect x="263" y="152" width="9" height="7" rx="1" fill="#ffc865"/><path d="M 267.5 152 V 159 M 263 155.5 H 272" stroke="#7a4a20" stroke-width="0.8"/>
        <rect x="278" y="155" width="6" height="10" fill="#151222"/>
        <path d="M 273.5 136 L 293 149.5 L 290.5 149.5 L 290.5 165.5" fill="none" stroke="#c88050" stroke-width="0.9"/>
        <path d="M 273.5 136.5 V 122" stroke="#dfe6f6" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M 271.8 124 L 273.5 119.5 L 275.2 124 Z" fill="#f4f7ff"/>
        <text x="104" y="104" text-anchor="middle" class="cover__bolt-label cover__bolt-label--flash">번쩍!</text>
        <text x="300" y="112" text-anchor="middle" class="cover__bolt-label cover__bolt-label--boom">3초 뒤 쾅!</text>
      </svg>
    </div>`;
}

/* 태풍 표지: 눈의 자리와 나선 팔 */
const TYP = { x: 186, y: 100 };
const TYP_ARMS = [0.35, 0.35 + (Math.PI * 2) / 3, 0.35 + (Math.PI * 4) / 3];

/** 나선 위 한 점: 바깥으로 갈수록 시계 방향으로 감긴다 (안으로 들어가는 바람은 시계 반대 방향) */
const typAt = (a0, t, dx = 0, dy = 0) => {
  const r = 18 * Math.exp(0.29 * t);
  return [TYP.x + dx + r * Math.cos(a0 + t), TYP.y + dy + r * Math.sin(a0 + t)];
};

/** 끝으로 갈수록 가늘어지는 나선 팔 하나 (닫힌 띠) */
function typArm(a0, length, width, dx = 0, dy = 0) {
  const side = (sign) =>
    Array.from({ length: 41 }, (_, i) => {
      const t = (i / 40) * length;
      const [x, y] = typAt(a0, t, dx, dy);
      const u = t / length;
      const w = width * Math.sin(Math.PI * (0.1 + 0.9 * u)) ** 0.6 * (0.6 + u); // 안쪽 끝은 가운데 구름에 묻히고 바깥 끝은 가늘게
      const a = a0 + t + Math.PI / 2;
      return `${(x + Math.cos(a) * w * sign).toFixed(1)} ${(y + Math.sin(a) * w * sign).toFixed(1)}`;
    });
  return `M ${side(1).join(" L ")} L ${side(-1).reverse().join(" L ")} Z`;
}

/** 나선 팔 위 구름 덩이와 결: 고정된 씨앗으로 매번 같은 자리 */
function typPuffs(seed) {
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  return TYP_ARMS.map((a0) =>
    Array.from({ length: 22 }, (_, i) => {
      const t = 0.3 + (i / 22) * 4.6 + random() * 0.15;
      const [x, y] = typAt(a0, t, (random() - 0.5) * 6, (random() - 0.5) * 6);
      const r = 5 + t * 2.4 + random() * 3;
      return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${r.toFixed(1)}" ry="${(r * 0.7).toFixed(1)}" transform="rotate(${(((a0 + t) * 180) / Math.PI + 90).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" opacity="${(0.35 + random() * 0.45).toFixed(2)}"/>`;
    }).join("")
  ).join("");
}

/** 나선 팔을 따라 흐르는 가는 결 (위성 사진의 줄무늬 구름) */
const typStreaks = () =>
  TYP_ARMS.flatMap((a0) =>
    [-0.25, 0.2].map((shift) => {
      const pts = Array.from({ length: 24 }, (_, i) => typAt(a0 + shift, 0.6 + (i / 23) * 3.6).map((v) => v.toFixed(1)).join(" "));
      return `<path d="M ${pts.join(" L ")}"/>`;
    })
  ).join("");

/** 태풍: 우주에서 내려다본 따뜻한 바다 위 거대한 소용돌이 구름. 나선 팔이 시계 반대 방향으로 천천히 돌고, 한가운데 눈은 맑게 뚫려 바다가 보인다 */
function typhoonCover() {
  const { x, y } = TYP;
  const arms = (dx, dy) => TYP_ARMS.map((a0, i) => `<path d="${typArm(a0, 5.3 - i * 0.35, 19 + i * 2, dx, dy)}"/>`).join("");
  const body = (dx, dy) => `${arms(dx, dy)}<circle cx="${x + dx}" cy="${y + dy}" r="46"/>`;
  // 멀리 바다 위에 흩어진 엷은 구름 덩이 (태풍만큼 크지 않아 흐릿하다)
  const patches = [[34, 44, 22, 9, -18], [52, 128, 16, 6, 24], [318, 46, 20, 7, 30], [330, 150, 24, 8, -14], [286, 176, 16, 5, 8], [96, 178, 14, 4, -6]]
    .map(([px, py, rx, ry, deg]) => `<ellipse cx="${px}" cy="${py}" rx="${rx}" ry="${ry}" transform="rotate(${deg} ${px} ${py})"/>`)
    .join("");
  return `
    <div class="cover cover--typhoon" aria-hidden="true">
      <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="typ-sea" x1="0" y1="0" x2="0.5" y2="1"><stop offset="0" stop-color="#2a86c4"/><stop offset="0.5" stop-color="#14609e"/><stop offset="1" stop-color="#0a3c70"/></linearGradient>
          <radialGradient id="typ-glint" gradientUnits="userSpaceOnUse" cx="46" cy="34" r="130"><stop offset="0" stop-color="#c8ecff" stop-opacity="0.55"/><stop offset="0.35" stop-color="#7cc4f0" stop-opacity="0.22"/><stop offset="1" stop-color="#4a9ad8" stop-opacity="0"/></radialGradient>
          <radialGradient id="typ-warm" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y + 20}" r="170"><stop offset="0" stop-color="#20b6c0" stop-opacity="0.4"/><stop offset="1" stop-color="#20b6c0" stop-opacity="0"/></radialGradient>
          <radialGradient id="typ-cdo" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="52"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#f6f9fd"/><stop offset="0.82" stop-color="#e4ecf6" stop-opacity="0.8"/><stop offset="1" stop-color="#e4ecf6" stop-opacity="0"/></radialGradient>
          <radialGradient id="typ-puff"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#f4f8fc" stop-opacity="0.75"/><stop offset="1" stop-color="#e2eaf4" stop-opacity="0"/></radialGradient>
          <linearGradient id="typ-light" gradientUnits="userSpaceOnUse" x1="${x - 70}" y1="${y - 70}" x2="${x + 70}" y2="${y + 70}"><stop offset="0" stop-color="#fffdf4" stop-opacity="0.5"/><stop offset="0.45" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#1c3c66" stop-opacity="0.55"/></linearGradient>
          <radialGradient id="typ-eye" gradientUnits="userSpaceOnUse" cx="${x + 1}" cy="${y + 1}" r="9"><stop offset="0" stop-color="#0c4a84"/><stop offset="0.6" stop-color="#1a5e98"/><stop offset="1" stop-color="#7f9cbc"/></radialGradient>
          <filter id="typ-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>
          <filter id="typ-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4.5"/></filter>
          <mask id="typ-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="360" height="190"><g class="cover__typ-spin" fill="#fff" filter="url(#typ-soft)">${body(0, 0)}</g></mask>
        </defs>
        <rect width="360" height="190" fill="url(#typ-sea)"/>
        <rect width="360" height="190" fill="url(#typ-warm)"/>
        <rect width="360" height="190" fill="url(#typ-glint)"/>
        <g fill="#eaf4ff" opacity="0.28" filter="url(#typ-blur)">${patches}</g>
        <!-- 우주와 맞닿은 지구 가장자리: 엷은 공기층이 푸르게 빛난다 -->
        <path d="M 0 0 H 360 V 9 Q 180 -7 0 9 Z" fill="#02050f"/>
        <path d="M 0 9 Q 180 -7 360 9" fill="none" stroke="#7cc8ff" stroke-width="8" stroke-opacity="0.22"/>
        <path d="M 0 9 Q 180 -7 360 9" fill="none" stroke="#d6f0ff" stroke-width="1.4" stroke-opacity="0.8"/>
        <!-- 구름 그림자: 해가 왼쪽 위에 있어 오른쪽 아래 바다에 진다 -->
        <g class="cover__typ-spin cover__typ-spin--shadow" fill="#03203f" opacity="0.5" filter="url(#typ-blur)">${body(6, 7)}</g>
        <!-- 시계 반대 방향으로 천천히 도는 나선 팔과 짙은 가운데 구름 -->
        <g class="cover__typ-spin">
          <g fill="#f2f6fb" filter="url(#typ-soft)">${arms(0, 0)}</g>
          <g fill="url(#typ-puff)">${typPuffs(7)}</g>
          <g fill="none" stroke="#9fb4ce" stroke-width="1" stroke-linecap="round" opacity="0.3">${typStreaks()}</g>
          <circle cx="${x}" cy="${y}" r="52" fill="url(#typ-cdo)"/>
          <g fill="none" stroke="#b4c4da" stroke-width="1.2" stroke-linecap="round" opacity="0.4">
            ${TYP_ARMS.map((a0) => `<path d="M ${Array.from({ length: 12 }, (_, i) => typAt(a0 + 1.2, -0.3 + i * 0.17).map((v) => v.toFixed(1)).join(" ")).join(" L ")}"/>`).join("")}
          </g>
        </g>
        <!-- 빛과 그늘: 구름 모양으로만 칠해 해 쪽은 밝고 반대쪽은 어둡다 (빛은 돌지 않는다) -->
        <rect width="360" height="190" fill="url(#typ-light)" mask="url(#typ-mask)"/>
        <!-- 태풍의 눈: 맑게 뚫려 바다가 보이고, 햇빛 받은 안쪽 벽이 오른쪽 아래에서 빛난다 -->
        <circle cx="${x}" cy="${y}" r="11" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.85" filter="url(#typ-soft)"/>
        <circle cx="${x}" cy="${y}" r="8.4" fill="url(#typ-eye)"/>
        <path d="M ${x + 7.2} ${y - 3.4} A 8 8 0 0 1 ${x - 3.9} ${y + 7}" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.9"/>
        <path d="M ${x - 7.2} ${y + 3.3} A 8 8 0 0 1 ${x + 3.7} ${y - 7.1}" fill="none" stroke="#06223f" stroke-width="1.8" stroke-linecap="round" opacity="0.55"/>
        <path d="M ${x + 10} ${y - 8} L ${x + 46} ${y - 46} H ${x + 62}" fill="none" stroke="#fff" stroke-width="1.2" stroke-opacity="0.9"/>
        <circle cx="${x + 10}" cy="${y - 8}" r="1.7" fill="#fff"/>
        <text x="${x + 66}" y="${y - 42}" class="cover__typ-label">태풍의 눈</text>
        <text x="30" y="170" class="cover__typ-label cover__typ-label--sea">따뜻한 바다 28°C</text>
      </svg>
    </div>`;
}

/** cover.kind → 표지 HTML */
export const covers = {
  water: waterCover,
  breeze: breezeCover,
  heat: heatCover,
  balloon: balloonCover,
  lightning: lightningCover,
  typhoon: typhoonCover,
};
