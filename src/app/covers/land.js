/* 「땅의 변화」 묶음 레슨들의 카드 표지 (SVG). 묶음 카드 표지는 묶음 안 첫 레슨의 표지를 쓴다 */

import { coverStars, textureHref } from "./shared.js";
import "../../styles/covers/land.css";

/** a~b 사이에서 0→1 로 부드럽게 바뀐다 */
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const XS = Array.from({ length: 39 }, (_, i) => -10 + i * 10);
/** 높이 함수 f(x)를 왼쪽→오른쪽(뒤집으면 오른쪽→왼쪽) 점들로 */
const trace = (f, back = false) => (back ? [...XS].reverse() : XS).map((x) => `${x} ${f(x).toFixed(1)}`).join(" L ");
/** 위 경계와 아래 경계 사이의 띠 */
const band = (top, bottom) => `M ${trace(top)} L ${trace(bottom, true)} Z`;
/** 살짝 물결치는 지층 경계 */
const wavy = (y, phase, amp = 2.4) => (x) => y + amp * Math.sin(x / 46 + phase);

/** 띠마다 색을 칠하고 경계에 어두운 줄·밝은 줄을 그어 층이 도드라지게 */
const rockBands = (edges, colors) => `
  ${colors.map((c, i) => `<path d="${band(edges[i], edges[i + 1])}" fill="${c}"/>`).join("")}
  <g fill="none" stroke-width="1">
    ${edges.slice(1, -1).map((f) => `<path d="M ${trace(f)}" stroke="#2e231b" stroke-opacity="0.4"/><path d="M ${trace(f)}" transform="translate(0 1.3)" stroke="#fff" stroke-opacity="0.2"/>`).join("")}
  </g>`;

/** 조개 화석: 아래 경첩에서 부채꼴로 퍼진 줄무늬 */
const clam = ([x, y, k = 1, turn = 0], shine = "str-bone") => `
  <g transform="translate(${x} ${y}) rotate(${turn}) scale(${k})">
    <path d="M -9 1 Q 0 -15 9 1 Q 0 5 -9 1 Z" fill="#3d3026" opacity="0.35" transform="translate(0.8 1.2)"/>
    <path d="M -9 1 Q 0 -15 9 1 Q 0 5 -9 1 Z" fill="url(#${shine})"/>
    <path d="M 0 3 L -6.5 -3 M 0 3 L -3.4 -6 M 0 3 L 0 -7 M 0 3 L 3.4 -6 M 0 3 L 6.5 -3" stroke="#9a8064" stroke-width="0.9" stroke-linecap="round"/>
    <rect x="-2.2" y="1.6" width="4.4" height="2.4" rx="1" fill="#b89c7a"/>
  </g>`;

/** 암모나이트: 바깥으로 갈수록 넓어지는 나선과 주름 */
function ammonite(cx, cy, R) {
  const end = Math.PI * 4.5;
  const r = (t) => R * Math.exp(-0.153 * (end - t));
  const at = (t, k = 1) => `${(cx + r(t) * k * Math.cos(t)).toFixed(1)} ${(cy + r(t) * k * Math.sin(t)).toFixed(1)}`;
  const spiral = Array.from({ length: 72 }, (_, i) => at((end * i) / 71)).join(" L ");
  const ribs = Array.from({ length: 22 }, (_, i) => end - 0.05 - i * 0.29).map((t) => `M ${at(t)} L ${at(t, Math.exp(-0.153 * Math.PI * 2))}`).join(" ");
  return `
    <circle cx="${cx + 1}" cy="${cy + 1.4}" r="${R + 1.2}" fill="#3d3026" opacity="0.4"/>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#str-bone)"/>
    <path d="${ribs}" stroke="#8c7054" stroke-width="0.8" opacity="0.75"/>
    <path d="M ${spiral}" fill="none" stroke="#6a5038" stroke-width="1.3" stroke-linecap="round"/>`;
}

/** 물고기 뼈 화석: 등뼈, 갈비뼈, 머리, 꼬리 */
const fishBones = (x, y) => `
  <g transform="translate(${x} ${y}) rotate(-4)" stroke-linecap="round" fill="none">
    <g stroke="#2b221c" stroke-opacity="0.45" stroke-width="2.4" transform="translate(0.8 1)">
      <path d="M -24 0 L 16 0"/>
    </g>
    <g stroke="url(#str-bonestroke)" stroke-width="1.3">
      ${[-17, -12, -7, -2, 3, 8, 13].map((bx, i) => { const h = 4 + Math.min(i, 4) * 1.1; return `<path d="M ${bx} 0 q -2 ${-h / 2} -3.5 ${-h}"/><path d="M ${bx} 0 q -2 ${h / 2} -3.5 ${h}"/>`; }).join("")}
      <path d="M -24 0 L -32 -7 M -24 0 L -32 7 M -24 0 L -33 -2 M -24 0 L -33 2.5"/>
    </g>
    <path d="M -24 0 L 16 0" stroke="#f3e8d2" stroke-width="2"/>
    <path d="M 15 -6 Q 27 -5 29 1 Q 26 7 15 6 Q 18 0 15 -6 Z" fill="url(#str-bone)" stroke="#9a8064" stroke-width="0.8"/>
    <circle cx="22" cy="-0.6" r="2" fill="#5a4636"/>
  </g>`;

// 땅 표면: 왼쪽은 풀밭, 오른쪽으로 가면 얕은 바다 밑으로 내려간다
const STRATA_SURFACE = (x) => 60 + 20 * smooth(186, 246, x) + 1.2 * Math.sin(x / 23);
// 지층 경계: 바다 쪽(오른쪽)으로 살짝 휘어 내려간다
const STRATA_EDGES = [[84, 0.4], [102, 1.7], [128, 2.9], [144, 4.1], [168, 5.3], [182, 0.9]].map(([y, p], i) => {
  const f = wavy(y, p);
  return (x) => f(x) + (6 - i) * smooth(186, 246, x);
});
const STRATA_COLORS = ["#c9a274", "#e4c682", "#9c8e7e", "#b98c66", "#7e7164", "#d6b98a", "#625750"];

/** 지층: 잘린 절벽에 색이 다른 층이 차곡차곡. 층 사이에 조개·암모나이트·물고기 화석, 오른쪽 바다 밑에는 지금도 흙이 가라앉아 쌓인다 */
function strataCover() {
  const edges = [STRATA_SURFACE, ...STRATA_EDGES, () => 200];
  const mid = (i, x) => (edges[i](x) + edges[i + 1](x)) / 2;
  const pebbles = Array.from({ length: 24 }, (_, i) => {
    const x = -4 + i * 16 + 5 * Math.sin(i * 2.3);
    return [x, mid(3, x) + 3 * Math.sin(i * 1.7), 2.4 + 1.4 * ((i * 7) % 3) / 2, ["#d9cbb4", "#8a7a6c", "#c49a74"][i % 3]];
  });
  const land = `M ${trace(STRATA_SURFACE)} L 370 200 L -10 200 Z`;
  return `
  <div class="cover cover--strata" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="str-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f93dc"/><stop offset="1" stop-color="#c4e2f8"/></linearGradient>
        <radialGradient id="str-sun"><stop offset="0" stop-color="#fffbe0"/><stop offset="0.25" stop-color="#fff1a8" stop-opacity="0.9"/><stop offset="1" stop-color="#fff1a8" stop-opacity="0"/></radialGradient>
        <linearGradient id="str-sea" gradientUnits="userSpaceOnUse" x1="0" y1="62" x2="0" y2="84"><stop offset="0" stop-color="#6cc0f0"/><stop offset="1" stop-color="#2a74c0"/></linearGradient>
        <linearGradient id="str-light" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#fff" stop-opacity="0.14"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.22"/>
        </linearGradient>
        <linearGradient id="str-deep" gradientUnits="userSpaceOnUse" x1="0" y1="60" x2="0" y2="190"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.3"/></linearGradient>
        <pattern id="str-grain" width="11" height="9" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.7" fill="#5a4630" opacity="0.35"/><circle cx="7.5" cy="5.5" r="0.6" fill="#fff" opacity="0.4"/><circle cx="4" cy="7.4" r="0.5" fill="#5a4630" opacity="0.3"/>
        </pattern>
        <radialGradient id="str-peb" cx="0.36" cy="0.3" r="0.8"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#1e140c" stop-opacity="0.45"/></radialGradient>
        <radialGradient id="str-bone" cx="0.35" cy="0.3" r="0.85"><stop offset="0" stop-color="#fffaf0"/><stop offset="0.55" stop-color="#ead8b8"/><stop offset="1" stop-color="#b8996e"/></radialGradient>
        <linearGradient id="str-bonestroke" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6e4"/><stop offset="1" stop-color="#cdb48e"/></linearGradient>
      </defs>
      <rect width="360" height="90" fill="url(#str-sky)"/>
      <circle cx="44" cy="22" r="40" fill="url(#str-sun)"/>
      <g fill="#fff" opacity="0.85">
        <ellipse cx="248" cy="24" rx="22" ry="6"/><ellipse cx="260" cy="19" rx="12" ry="7"/><ellipse cx="318" cy="38" rx="15" ry="4"/>
      </g>
      <rect x="150" y="62" width="220" height="40" fill="url(#str-sea)"/>
      <g class="cover__strata-sink" fill="#e9d3a2">
        ${[[232, 66], [252, 69], [268, 64], [286, 68], [304, 65], [322, 70], [340, 66], [260, 72], [314, 73], [296, 71]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${1 + (i % 3) * 0.35}" style="animation-delay:${(-i * 0.47).toFixed(2)}s"/>`).join("")}
      </g>
      ${rockBands(edges, STRATA_COLORS)}
      ${[0, 1, 5].map((i) => `<path d="${band(edges[i], edges[i + 1])}" fill="url(#str-grain)"/>`).join("")}
      ${pebbles.map(([x, y, r, c]) => `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(r * 1.3).toFixed(1)}" ry="${r.toFixed(1)}" fill="${c}"/><ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(r * 1.3).toFixed(1)}" ry="${r.toFixed(1)}" fill="url(#str-peb)"/>`).join("")}
      ${ammonite(96, 114, 11.5)}
      <g transform="translate(204 156) scale(1.15) translate(-204 -156)">${fishBones(204, 156)}</g>
      ${[[150, 93, 1, -12], [46, 94, 0.85, 14], [280, 104, 0.9, 8]].map((c) => clam(c)).join("")}
      <path d="${land}" fill="url(#str-light)"/>
      <path d="${land}" fill="url(#str-deep)"/>
      ${clam([304, 79, 0.75, -6])}
      <g fill="none" stroke-linecap="round">
        <path d="M ${XS.filter((x) => x >= 170 && x <= 240).map((x) => `${x} ${STRATA_SURFACE(x).toFixed(1)}`).join(" L ")}" stroke="#ecd6a0" stroke-width="3"/>
        <path d="M ${XS.filter((x) => x <= 200).map((x) => `${x} ${(STRATA_SURFACE(x) + 2.4).toFixed(1)}`).join(" L ")}" stroke="#3f7f32" stroke-width="1.6"/>
        <path d="M ${XS.filter((x) => x <= 200).map((x) => `${x} ${STRATA_SURFACE(x).toFixed(1)}`).join(" L ")}" stroke="#6cb84e" stroke-width="4.5"/>
        <g stroke="#4f9a3c" stroke-width="1.2">
          ${[12, 30, 58, 76, 104, 128, 172, 186].map((x) => { const y = STRATA_SURFACE(x) - 1; return `<path d="M ${x} ${y} l -2 -5 M ${x + 2} ${y} l 0.5 -6 M ${x + 4} ${y} l 2 -4.5"/>`; }).join("")}
        </g>
        <path d="M 230 62.5 q 5 -1.6 10 0 M 262 63 q 6 -1.8 12 0 M 300 62.5 q 5 -1.6 10 0 M 334 63 q 5 -1.6 10 0" stroke="#e6f6ff" stroke-width="1.1" opacity="0.8"/>
      </g>
      ${tree([128, 57, 2.4])}${tree([24, 58, 1.6])}
    </svg>
  </div>`;
}

// 화산재 구름 덩어리: [x, y, 반지름]
const VOLCANO_ASH = [[288, 32, 11], [272, 24, 14], [254, 32, 13], [250, 16, 13], [232, 24, 16], [212, 17, 15], [192, 22, 14], [172, 28, 12], [156, 34, 9], [226, 40, 11], [206, 38, 13], [188, 42, 12], [172, 44, 9]];

/** 반으로 자른 화산: 땅속 마그마가 화도를 따라 올라와 꼭대기에서 뿜어지고, 용암이 비탈로 흘러내린다. 오른쪽 땅속에는 어긋난 단층(지진) */
const volcanoCover = () => `
  <div class="cover cover--volcano" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="vol-sky" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="128">
          <stop offset="0" stop-color="#1b1234"/><stop offset="0.55" stop-color="#55224a"/><stop offset="1" stop-color="#c85a36"/>
        </linearGradient>
        <linearGradient id="vol-cone" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7c5e4e"/><stop offset="0.5" stop-color="#5a4236"/><stop offset="1" stop-color="#34241f"/></linearGradient>
        <linearGradient id="vol-rock" gradientUnits="userSpaceOnUse" x1="0" y1="124" x2="0" y2="190"><stop offset="0" stop-color="#5b4639"/><stop offset="1" stop-color="#241918"/></linearGradient>
        <radialGradient id="vol-magma" cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stop-color="#fff4b8"/><stop offset="0.35" stop-color="#ffb52e"/><stop offset="0.75" stop-color="#ff5a14"/><stop offset="1" stop-color="#a3200c"/>
        </radialGradient>
        <linearGradient id="vol-pipe" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c2320e"/><stop offset="0.5" stop-color="#ffd166"/><stop offset="1" stop-color="#c2320e"/></linearGradient>
        <radialGradient id="vol-glow"><stop offset="0" stop-color="#ffb040" stop-opacity="0.85"/><stop offset="0.5" stop-color="#ff6a1a" stop-opacity="0.35"/><stop offset="1" stop-color="#ff5a14" stop-opacity="0"/></radialGradient>
                <clipPath id="vol-cone-clip"><path d="M 40 126 C 110 118 150 84 164 56 L 196 56 C 210 84 250 118 320 126 Z"/></clipPath>
      </defs>
      <rect width="360" height="130" fill="url(#vol-sky)"/>
      ${coverStars(5, 26, [0, 360, 0, 50])}
      <path d="M -10 128 L -10 104 Q 14 92 34 106 Q 46 112 60 118 L 60 128 Z M 300 128 Q 318 104 340 100 Q 356 98 370 106 L 370 128 Z" fill="#3a2040"/>
      <circle cx="180" cy="52" r="60" fill="url(#vol-glow)" opacity="0.55"/>
      <g class="cover__volcano-ash">
        ${[["#4a3e44", 1, 0, 0, 1], ["#7a6c70", 0.82, -1.6, -2.4, 1], ["#b4a8a4", 0.5, -3, -4.4, 0.45]].map(([c, k, dx, dy, o]) => VOLCANO_ASH.map(([x, y, r]) => `<circle cx="${x + dx}" cy="${y + dy}" r="${(r * k).toFixed(1)}" fill="${c}" fill-opacity="${o}"/>`).join("")).join("")}
      </g>
      <rect y="124" width="360" height="66" fill="url(#vol-rock)"/>
      <g fill="none" stroke-width="1.2" stroke="#7a6252" stroke-opacity="0.45">
        <path d="M -10 140 Q 100 136 200 141 T 306 140"/><path d="M -10 156 Q 90 152 200 157 T 312 156"/><path d="M -10 174 Q 100 170 200 175 T 320 174"/>
        <path d="M 306 146 Q 340 144 370 147 M 313 162 Q 340 160 370 163 M 320 180 Q 344 178 370 181"/>
      </g>
      <path d="M 300 124 L 306 140 L 303 150 L 312 162 L 310 172 L 318 190" fill="none" stroke="#1a1010" stroke-width="2"/>
      <path d="M 301 124 L 307 140 L 304 150 L 313 162 L 311 172 L 319 190" fill="none" stroke="#a88a74" stroke-width="0.8" stroke-opacity="0.5"/>
      <g class="cover__volcano-quake">
        <path d="M 296 158 q -4 4 0 8 M 291 155 q -7 7 0 14 M 320 158 q 4 4 0 8 M 325 155 q 7 7 0 14" fill="none" stroke="#ffd34d" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M 308 157 l 1.6 3.4 3.6 -0.6 -2.4 2.8 1.8 3.2 -3.4 -1.2 -2.6 2.6 0.2 -3.6 -3.4 -1.6 3.6 -1 z" fill="#ffe27a"/>
      </g>
      <ellipse cx="180" cy="168" rx="92" ry="30" fill="url(#vol-glow)"/>
      <ellipse class="cover__volcano-magma" cx="180" cy="170" rx="62" ry="17" fill="url(#vol-magma)"/>
      <g fill="#fff3c0" opacity="0.7"><circle cx="160" cy="168" r="1.6"/><circle cx="196" cy="172" r="2"/><circle cx="178" cy="176" r="1.3"/><circle cx="210" cy="166" r="1.2"/></g>
      <path d="M 40 126 C 110 118 150 84 164 56 L 196 56 C 210 84 250 118 320 126 Z" fill="url(#vol-cone)"/>
      <g clip-path="url(#vol-cone-clip)" fill="none" stroke-width="5">
        ${[10, 22, 34, 46, 58].map((d, i) => `<path d="M 40 ${126 + d} C 110 ${118 + d} 150 ${84 + d} 164 ${56 + d} L 196 ${56 + d} C 210 ${84 + d} 250 ${118 + d} 320 ${126 + d}" stroke="${i % 2 ? "#8a6a56" : "#3e2c26"}" stroke-opacity="0.45"/>`).join("")}
      </g>
      <path d="M 40 126 C 110 118 150 84 164 56" fill="none" stroke="#c49478" stroke-width="1.4" stroke-opacity="0.6"/>
      <path d="M 196 160 C 192 130 188 108 186 64 L 174 64 C 172 108 166 130 164 160 Z" fill="#ff6a1a" opacity="0.35"/>
      <path d="M 186 102 C 200 98 214 92 236 92" fill="none" stroke="#ff7a1a" stroke-width="4" stroke-linecap="round"/>
      <path d="M 186 102 C 200 98 214 92 236 92" fill="none" stroke="#ffd166" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M 172 160 C 168 130 176 100 172 56 L 188 56 C 184 100 192 130 188 160 Z" fill="url(#vol-pipe)"/>
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="M 168 58 C 156 78 146 92 130 102 S 102 116 90 123" stroke="#ff7a1a" stroke-width="10" stroke-opacity="0.3"/>
        <path d="M 192 58 C 204 74 214 88 230 98 S 256 112 270 121" stroke="#ff7a1a" stroke-width="10" stroke-opacity="0.3"/>
        <path d="M 168 58 C 156 78 146 92 130 102 S 102 116 90 123" stroke="#ff6a14" stroke-width="4.6"/>
        <path d="M 192 58 C 204 74 214 88 230 98 S 256 112 270 121" stroke="#ff6a14" stroke-width="4.6"/>
        <path class="cover__volcano-flow" d="M 168 58 C 156 78 146 92 130 102 S 102 116 90 123" stroke="#ffe27a" stroke-width="1.8"/>
        <path class="cover__volcano-flow" d="M 192 58 C 204 74 214 88 230 98 S 256 112 270 121" stroke="#ffe27a" stroke-width="1.8"/>
      </g>
      <circle cx="180" cy="50" r="30" fill="url(#vol-glow)"/>
      <g class="cover__volcano-fountain">
        <path d="M 172 58 Q 168 40 160 30 Q 172 36 178 56 Z M 188 58 Q 194 40 204 32 Q 192 38 182 56 Z M 176 58 Q 178 34 182 24 Q 186 36 184 58 Z" fill="#ff8a1e"/>
        <path d="M 178 58 Q 179 40 182 32 Q 184 42 182 58 Z" fill="#ffe27a"/>
        <circle cx="158" cy="26" r="2.6" fill="#ffb02e"/><circle cx="208" cy="28" r="2.2" fill="#ffb02e"/><circle cx="190" cy="16" r="2" fill="#ffd166"/><circle cx="168" cy="14" r="1.6" fill="#ffd166"/>
      </g>
    </svg>
  </div>`;

// 지구 속 층: [바깥 반지름, 이름]. 지각은 실제보다 두껍게 그려 보이게 한다
const EARTH = { x: 150, y: 96, r: 78 };
const EARTH_LAYERS = [[78, "지각"], [71, "맨틀"], [46, "외핵"], [25, "내핵"]];

/** 지구 속 네 층: 실제 지구 사진에서 한 조각을 잘라내 지각·맨틀·외핵·내핵을 보여 준다 */
function layersCover() {
  const { x, y, r } = EARTH;
  const at = (rr, deg) => [x + rr * Math.cos((deg * Math.PI) / 180), y + rr * Math.sin((deg * Math.PI) / 180)];
  const sector = (a, b) => {
    const [x1, y1] = at(r, a);
    const [x2, y2] = at(r, b);
    return `M ${x} ${y} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
  };
  const labels = EARTH_LAYERS.map(([outer, name], i) => {
    const inner = EARTH_LAYERS[i + 1]?.[0] ?? 0;
    const [px, py] = at((outer + inner) / 2, -18);
    const ly = 30 + i * 26;
    return `<path d="M ${px.toFixed(1)} ${py.toFixed(1)} L 248 ${ly - 4}" stroke="#fff" stroke-opacity="0.75" stroke-width="0.9"/>
      <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="1.8" fill="#fff"/>
      <text x="252" y="${ly}" class="cover__layers-label">${name}</text>`;
  }).join("");
  return `
  <div class="cover cover--layers" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="lay-air"><stop offset="0.8" stop-color="#6fb4ff" stop-opacity="0.5"/><stop offset="1" stop-color="#6fb4ff" stop-opacity="0"/></radialGradient>
        <radialGradient id="lay-shade" cx="0.32" cy="0.34" r="0.85" fx="0.26" fy="0.28">
          <stop offset="0" stop-color="#fff" stop-opacity="0.22"/><stop offset="0.35" stop-color="#fff" stop-opacity="0"/>
          <stop offset="0.72" stop-color="#000814" stop-opacity="0.2"/><stop offset="1" stop-color="#000814" stop-opacity="0.7"/>
        </radialGradient>
        <radialGradient id="lay-cut" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r}">
          <stop offset="0" stop-color="#fffdf0"/><stop offset="0.16" stop-color="#ffe680"/><stop offset="0.32" stop-color="#ffc23a"/>
          <stop offset="0.32" stop-color="#ffa424"/><stop offset="0.59" stop-color="#e8641a"/>
          <stop offset="0.59" stop-color="#d84a1e"/><stop offset="0.91" stop-color="#8a2414"/>
          <stop offset="0.91" stop-color="#8a6644"/><stop offset="1" stop-color="#5e4430"/>
        </radialGradient>
        <radialGradient id="lay-core"><stop offset="0" stop-color="#fff" stop-opacity="0.9"/><stop offset="0.4" stop-color="#fff3a0" stop-opacity="0.5"/><stop offset="1" stop-color="#ffd040" stop-opacity="0"/></radialGradient>
        <clipPath id="lay-earth"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>
        <clipPath id="lay-wedge"><path d="${sector(-90, 0)}"/></clipPath>
      </defs>
      ${coverStars(23, 70)}
      <circle cx="${x}" cy="${y}" r="${r + 12}" fill="url(#lay-air)"/>
      <image href="${textureHref("earth-day.webp")}" x="${x - 2.9 * r}" y="${y - 1.2 * r}" width="${4.8 * r}" height="${2.4 * r}" preserveAspectRatio="none" clip-path="url(#lay-earth)"/>
      <circle cx="${x}" cy="${y}" r="${r}" fill="url(#lay-shade)"/>
      <circle cx="${x}" cy="${y}" r="${r + 0.5}" fill="none" stroke="#9fd0ff" stroke-opacity="0.55" stroke-width="1.4"/>
      <path d="${sector(-90, 0)}" fill="#120604" opacity="0.5" transform="translate(-3 3)"/>
      <path d="${sector(-90, 0)}" fill="url(#lay-cut)"/>
      <g clip-path="url(#lay-wedge)">
        <path d="${sector(-45, 0)}" fill="#200800" opacity="0.3"/>
        <path d="${sector(-90, -45)}" fill="#fff" opacity="0.06"/>
        <circle class="cover__layers-core" cx="${x}" cy="${y}" r="34" fill="url(#lay-core)"/>
        <g fill="none" stroke="#ffd8b0" stroke-opacity="0.4" stroke-width="1.1" stroke-linecap="round">
          <path d="M ${at(64, -78).map((v) => v.toFixed(1)).join(" ")} A 64 64 0 0 1 ${at(64, -56).map((v) => v.toFixed(1)).join(" ")} m -3.6 -0.6 l 3.6 0.6 l -0.4 -3.6"/>
          <path d="M ${at(53, -22).map((v) => v.toFixed(1)).join(" ")} A 53 53 0 0 0 ${at(53, -44).map((v) => v.toFixed(1)).join(" ")} m 3.4 -1.4 l -3.4 1.4 l 0.9 3.4"/>
        </g>
      </g>
      <path d="M ${x} ${y - r} L ${x} ${y} L ${x + r} ${y}" fill="none" stroke="#ffe6c4" stroke-opacity="0.55" stroke-width="1"/>
      <path d="M ${x} ${y} L ${at(r, -45).map((v) => v.toFixed(1)).join(" ")}" stroke="#fff" stroke-opacity="0.25" stroke-width="0.8"/>
      ${labels}
    </svg>
  </div>`;
}

// 진원과 지진 관측소
const FOCUS = { x: 72, y: 152 };
const STATION = { x: 300, y: 72 };
// 지진계 종이 위 기록이 지나가는 자리
const SEIS = { x0: 172, x1: 336, base: 29, p: 206, s: 256 };
/** 지진계 기록: 조용하다가 P파가 오면 작게, 조금 뒤 S파가 오면 크게 흔들린다 */
const seisAt = (x) => {
  if (x < SEIS.p) return 0;
  if (x < SEIS.s) return 4.2 * Math.exp(-(x - SEIS.p) / 24) * Math.sin((x - SEIS.p) * 1.7);
  return 12.5 * Math.exp(-(x - SEIS.s) / 26) * Math.sin((x - SEIS.s) * 1.15) + 0.6 * Math.sin((x - SEIS.p) * 1.7);
};
const seisPath = (a, b) => Array.from({ length: Math.round((b - a) / 0.8) + 1 }, (_, i) => a + i * 0.8).map((x, i) => `${i ? "L" : "M"} ${x.toFixed(1)} ${(SEIS.base - seisAt(x)).toFixed(1)}`).join(" ");

/** 진원을 둘러싼 물결 모양 원(S파 파면) */
const wavyRing = (R) => {
  const n = Math.round((2 * Math.PI * R) / 13);
  return `M ${Array.from({ length: 361 }, (_, i) => {
    const t = (i / 360) * 2 * Math.PI;
    const rr = R + 2.6 * Math.sin(n * t);
    return `${(FOCUS.x + rr * Math.cos(t)).toFixed(1)} ${(FOCUS.y + rr * Math.sin(t)).toFixed(1)}`;
  }).join(" L ")} Z`;
};

/** 집 한 채 */
const house = ([x, y, roof]) => `<g><rect x="${x - 6}" y="${y - 9}" width="12" height="9" fill="#f2e6d0"/><path d="M ${x - 8} ${y - 8} L ${x} ${y - 15} L ${x + 8} ${y - 8} Z" fill="${roof}"/><rect x="${x - 1.6}" y="${y - 5}" width="3.2" height="5" fill="#7a5a3c"/></g>`;

/** 지진파: 땅속 진원에서 P파(파랑, 앞뒤로 빽빽)가 먼저, S파(주황, 위아래 물결)가 뒤따라 퍼진다. 관측소 지진계에는 작은 P 흔들림 뒤 큰 S 흔들림이 찍힌다 */
function wavesCover() {
  const edges = [() => STATION.y, wavy(96, 0.6, 2), wavy(120, 2.1, 2), wavy(146, 3.4, 2), wavy(170, 4.8, 2), () => 200];
  const [ux, uy] = [STATION.x - FOCUS.x, STATION.y - FOCUS.y].map((v, _, a) => v / Math.hypot(...a));
  const along = (d, k) => [FOCUS.x + ux * d, FOCUS.y + uy * d].map((v, i) => (v + k * (i ? ux : -uy)).toFixed(1));
  const arrow = (a, b, color, id) => `<path d="M ${a.join(" ")} L ${b.join(" ")}" stroke="${color}" stroke-width="2.2" marker-start="url(#${id})" marker-end="url(#${id})"/>`;
  return `
  <div class="cover cover--waves" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="wv-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c4f8e"/><stop offset="1" stop-color="#8dbbe6"/></linearGradient>
        <linearGradient id="wv-deep" gradientUnits="userSpaceOnUse" x1="0" y1="72" x2="0" y2="190"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></linearGradient>
        <radialGradient id="wv-focus"><stop offset="0" stop-color="#fffbe0"/><stop offset="0.3" stop-color="#ffd24a" stop-opacity="0.9"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient>
        <linearGradient id="wv-paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset="1" stop-color="#ece4d2"/></linearGradient>
        <clipPath id="wv-ground"><rect y="${STATION.y}" width="360" height="130"/></clipPath>
        <clipPath id="wv-sheet"><rect x="${SEIS.x0}" y="8" width="${SEIS.x1 - SEIS.x0}" height="40"/></clipPath>
        <marker id="wv-head-p" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="3.4" markerHeight="3.4" orient="auto-start-reverse"><path d="M 0 0 L 6 3 L 0 6 Z" fill="#8fd8ff"/></marker>
        <marker id="wv-head-s" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="3.4" markerHeight="3.4" orient="auto-start-reverse"><path d="M 0 0 L 6 3 L 0 6 Z" fill="#ffb060"/></marker>
      </defs>
      <rect width="360" height="${STATION.y + 4}" fill="url(#wv-sky)"/>
      ${coverStars(31, 14, [0, 160, 0, 50])}
      ${rockBands(edges, ["#a37c58", "#8e6c50", "#7a5c48", "#664c40", "#553f37"])}
      <rect y="${STATION.y}" width="360" height="120" fill="url(#wv-deep)"/>
      <rect y="${STATION.y - 3}" width="360" height="4" fill="#5fae4a"/>
      <rect y="${STATION.y + 1}" width="360" height="1.4" fill="#3d7a30"/>
      <g clip-path="url(#wv-ground)" fill="none">
        <path d="M ${FOCUS.x} ${FOCUS.y} L ${STATION.x} ${STATION.y}" stroke="#fff" stroke-opacity="0.35" stroke-dasharray="3 4"/>
        <g class="cover__waves-s" stroke="#ff9a3c" stroke-width="2.4">
          <path d="${wavyRing(84)}"/><path d="${wavyRing(108)}" stroke-opacity="0.7"/>
        </g>
        <g class="cover__waves-p" stroke="#7fd0ff">
          ${[168, 196, 224].map((rr, i) => `<g stroke-opacity="${1 - i * 0.18}"><circle cx="${FOCUS.x}" cy="${FOCUS.y}" r="${rr}" stroke-width="1.2"/><circle cx="${FOCUS.x}" cy="${FOCUS.y}" r="${rr + 3.4}" stroke-width="2.4"/><circle cx="${FOCUS.x}" cy="${FOCUS.y}" r="${rr + 6.8}" stroke-width="1.2"/></g>`).join("")}
        </g>
      </g>
      ${arrow(along(179, 0), along(197, 0), "#8fd8ff", "wv-head-p")}
      ${arrow(along(96, -9), along(96, 9), "#ffb060", "wv-head-s")}
      <text x="${along(206, 14)[0]}" y="${along(206, 14)[1]}" class="cover__waves-label" fill="#a9e2ff">P파</text>
      <text x="${along(112, 16)[0]}" y="${along(112, 16)[1]}" class="cover__waves-label" fill="#ffc080">S파</text>
      <circle class="cover__waves-focus" cx="${FOCUS.x}" cy="${FOCUS.y}" r="20" fill="url(#wv-focus)"/>
      <path d="M ${FOCUS.x} ${FOCUS.y - 7} l 2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 z" fill="#fffbe0"/>
      <text x="${FOCUS.x}" y="${FOCUS.y + 24}" text-anchor="middle" class="cover__waves-label" fill="#ffe6a0">진원</text>
      <g class="cover__waves-shake">${[[62, STATION.y - 2, "#d8583c"], [84, STATION.y - 2, "#4a78c8"]].map(house).join("")}</g>
      <g transform="translate(${STATION.x} ${STATION.y - 2})">
        <path d="M 0 -18 L 0 -30" stroke="#d9dee8" stroke-width="1.4"/>
        <rect x="-10" y="-12" width="20" height="12" fill="#dfe5ee"/><rect x="-10" y="-12" width="6" height="12" fill="#fff" opacity="0.5"/>
        <path d="M -12 -11 L 0 -19 L 12 -11 Z" fill="#8a96aa"/>
        <rect x="-2.4" y="-7" width="4.8" height="7" fill="#5a6578"/>
      </g>
      <rect x="${SEIS.x0 - 6}" y="4" width="${SEIS.x1 - SEIS.x0 + 12}" height="46" rx="6" fill="#000" opacity="0.25" transform="translate(1.6 2)"/>
      <rect x="${SEIS.x0 - 6}" y="4" width="${SEIS.x1 - SEIS.x0 + 12}" height="46" rx="6" fill="url(#wv-paper)"/>
      <g stroke="#c9d4e4" stroke-width="0.6">${[11, 20, 29, 38, 47].map((gy) => `<path d="M ${SEIS.x0} ${gy} H ${SEIS.x1}"/>`).join("")}</g>
      <g clip-path="url(#wv-sheet)" fill="none" stroke-linejoin="round">
        <path d="${seisPath(SEIS.x0, SEIS.p)}" stroke="#3a3f52" stroke-width="1.4"/>
        <path d="${seisPath(SEIS.p, SEIS.s)}" stroke="#2a8fd8" stroke-width="1.6"/>
        <path d="${seisPath(SEIS.s, SEIS.x1)}" stroke="#ef6a1a" stroke-width="1.6"/>
        <g class="cover__waves-pen"><rect x="${SEIS.x0}" y="6" width="${SEIS.x1 - SEIS.x0 + 4}" height="44" fill="#f8f4ea"/><path d="M ${SEIS.x0} 8 V 48" stroke="#e2553e" stroke-width="1.2"/></g>
      </g>
      <text x="${SEIS.p - 3}" y="21" text-anchor="end" class="cover__waves-tag" fill="#2a8fd8">P파</text>
      <text x="${SEIS.s - 3}" y="21" text-anchor="end" class="cover__waves-tag" fill="#ef6a1a">S파</text>
      <path d="M ${STATION.x} ${STATION.y - 32} V 52" stroke="#d9dee8" stroke-width="1.2" stroke-dasharray="2 2"/>
    </svg>
  </div>`;
}

/** 강가 나무 한 그루 */
const tree = ([x, y, k = 1]) => `
  <g transform="translate(${x} ${y}) scale(${k})">
    <rect x="-0.9" y="-2" width="1.8" height="5" fill="#6b4a2a"/>
    <circle cy="-5" r="4.6" fill="#356b2c"/><circle cx="-1.4" cy="-6.4" r="2.4" fill="#5c9c46"/>
  </g>`;

// 위에서 아래로 갈수록 넓어지는 강: [길, 물줄기 굵기]
const RIVER = [
  ["M 92 80 C 98 96 78 104 88 116", 3.4],
  ["M 88 116 C 98 128 150 118 168 134", 6],
  ["M 168 134 C 186 150 230 146 270 165", 9.5],
];

/** 강물: 산골짜기에서 출발해 들판을 굽이굽이 흘러 바다로. 하류일수록 넓어지고 바다 앞에 모래톱이 쌓인다 */
const riverCover = () => `
  <div class="cover cover--river" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="riv-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9db4d4"/><stop offset="1" stop-color="#b9cde4"/></linearGradient>
        <linearGradient id="riv-hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6da552"/><stop offset="1" stop-color="#3f7a33"/></linearGradient>
        <linearGradient id="riv-plain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ccc6a"/><stop offset="1" stop-color="#6aa64c"/></linearGradient>
        <linearGradient id="riv-sea" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4aa4e8"/><stop offset="1" stop-color="#1c5aa8"/></linearGradient>
        <radialGradient id="riv-sun"><stop offset="0" stop-color="#fffbe0"/><stop offset="0.25" stop-color="#fff1a8" stop-opacity="0.9"/><stop offset="1" stop-color="#fff1a8" stop-opacity="0"/></radialGradient>
      </defs>
      <circle cx="300" cy="30" r="46" fill="url(#riv-sun)"/>
      <g fill="#fff" opacity="0.85">
        <ellipse cx="62" cy="26" rx="22" ry="6"/><ellipse cx="74" cy="21" rx="12" ry="7"/>
        <ellipse cx="214" cy="40" rx="18" ry="4.5"/><ellipse cx="222" cy="36" rx="9" ry="5"/>
      </g>
      <path d="M 0 96 L 28 60 L 52 78 L 86 36 L 120 70 L 150 50 L 186 84 L 230 76 L 270 92 L 360 96 L 360 130 L 0 130 Z" fill="url(#riv-far)"/>
      <path d="M 86 36 L 78 47 L 83 45 L 87 49 L 91 45 L 95 47 Z M 150 50 L 144 58 L 149 56 L 153 59 L 157 57 Z M 28 60 L 23 67 L 28 65 L 33 67 Z" fill="#f4f8fc"/>
      <path d="M 0 112 L 36 74 L 70 98 L 92 72 L 112 96 L 140 82 L 176 108 Q 260 110 360 116 L 360 190 L 0 190 Z" fill="url(#riv-hill)"/>
      <path d="M 92 72 L 112 96 L 100 100 Z M 36 74 L 70 98 L 52 100 Z" fill="#2f5f27" opacity="0.35"/>
      <path d="M 0 128 Q 150 108 360 122 L 360 190 L 0 190 Z" fill="url(#riv-plain)"/>
      <path d="M 236 190 Q 262 150 360 138 L 360 190 Z" fill="#ead39a"/>
      <path d="M 248 190 Q 272 156 360 144 L 360 190 Z" fill="url(#riv-sea)"/>
      <g fill="none" stroke="#d6ecff" stroke-linecap="round" opacity="0.6" stroke-width="1.2">
        <path d="M 300 160 q 6 -2 12 0"/><path d="M 324 170 q 6 -2 12 0"/><path d="M 290 178 q 6 -2 12 0"/><path d="M 336 152 q 5 -2 10 0"/>
      </g>
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        ${RIVER.map(([d, w]) => `<path d="${d}" stroke="#c9b27a" stroke-width="${w + 3.5}"/>`).join("")}
        ${RIVER.map(([d, w]) => `<path d="${d}" stroke="#2f86dc" stroke-width="${w}"/>`).join("")}
        ${RIVER.map(([d, w]) => `<path class="cover__flow" d="${d}" stroke="#bfe2ff" stroke-width="${(w * 0.3).toFixed(1)}" opacity="0.75"/>`).join("")}
      </g>
      <ellipse cx="274" cy="169" rx="13" ry="3.6" fill="#f0dca6"/>
      <ellipse cx="160" cy="137" rx="7" ry="2" fill="#e6d29a"/>
      ${[[40, 136], [52, 140, 0.8], [124, 147, 0.9], [204, 130], [216, 134, 0.8], [228, 158, 1.1], [66, 160, 1.2], [140, 172, 1.3], [112, 104, 0.6], [124, 110, 0.7]].map(tree).join("")}
    </svg>
  </div>`;

// 판 표지: 비스듬히 보이는 윗면(y 50~60) 아래로 자른 단면. 가운데 해령(x=PLT_RIDGE)이 주인공
const PLT_RIDGE = 200;
/** 해령에서 멀수록 0→1 (판이 식으며 깊어지고 두꺼워지는 정도) */
const pltAge = (x) => Math.sqrt(Math.min(Math.abs(x - PLT_RIDGE), 130) / 130);
/** 바다 밑바닥(판 윗면) 높이 */
const pltFloor = (x) => 94 + 16 * pltAge(x);
/** 판 아랫면 높이 */
const pltBase = (x) => pltFloor(x) + 3 + 18 * pltAge(x);
/** x0→x1 을 따라 높이 f(x) 점들 */
const pltLine = (x0, x1, f, n = 14) => Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n).map((x) => `${x.toFixed(1)} ${f(x).toFixed(1)}`).join(" L ");
/** 판이 움직이는 방향 화살표 (x0 꼬리 → x1 머리) */
const pltArrow = (x0, x1, y) => {
  const s = Math.sign(x1 - x0);
  const h = x1 - s * 9;
  return `M ${x0} ${y - 2.4} L ${h} ${y - 2.4} L ${h} ${y - 6.5} L ${x1} ${y} L ${h} ${y + 6.5} L ${h} ${y + 2.4} L ${x0} ${y + 2.4} Z`;
};
// 맨틀 대류 두 바퀴: 해령 밑에서 올라와 위에서 바깥으로, 아래에서 다시 안으로 (끝에 화살촉)
const PLT_CELLS = ["M 252.2 174.7 A 58 22 0 1 1 316.4 168.1", "M 155.1 175.7 A 47 21 0 1 0 103 169.5"];
// 해구로 들어가는 판의 윗면(해구 x=82 에서 왼쪽 아래로)
const PLT_SLAB_TOP = "C 66 134 40 162 22 196";

/** 대륙을 움직이는 판: 가운데 해령에서 마그마가 솟아 두 판이 양쪽으로 갈라지고, 그 아래 맨틀이 빙글빙글 돈다. 왼쪽 해구에서는 바다판이 대륙 밑으로 들어가 화산이 생긴다 */
function platesCover() {
  // 왼쪽 판: 해령 → 해구에서 꺾여 대륙 밑으로
  const leftPlate = `M 22 196 C 40 162 66 134 82 124 Q 90 116 96 ${pltFloor(96).toFixed(1)} L ${pltLine(96, 197, pltFloor)} L ${pltLine(197, 96, pltBase)} C 86 142 66 170 50 196 Z`;
  const rightPlate = `M ${pltLine(203, 370, pltFloor)} L ${pltLine(370, 203, pltBase)} Z`;
  const water = `M -10 60 L 370 60 L ${pltLine(370, 96, pltFloor)} Q 90 116 82 126 L -10 126 Z`;
  return `
  <div class="cover cover--plates" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="plt-sky" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="52"><stop offset="0" stop-color="#0d1834"/><stop offset="1" stop-color="#2c4c80"/></linearGradient>
        <linearGradient id="plt-sea-top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3e78b4"/><stop offset="1" stop-color="#6bb0e4"/></linearGradient>
        <linearGradient id="plt-water" gradientUnits="userSpaceOnUse" x1="0" y1="60" x2="0" y2="118"><stop offset="0" stop-color="#2f7cc0"/><stop offset="1" stop-color="#0b2a58"/></linearGradient>
        <linearGradient id="plt-mantle" gradientUnits="userSpaceOnUse" x1="0" y1="96" x2="0" y2="190"><stop offset="0" stop-color="#d8602a"/><stop offset="0.45" stop-color="#a8341a"/><stop offset="1" stop-color="#4a100c"/></linearGradient>
        <linearGradient id="plt-rock" gradientUnits="userSpaceOnUse" x1="0" y1="94" x2="0" y2="134"><stop offset="0" stop-color="#5c5462"/><stop offset="1" stop-color="#2e2832"/></linearGradient>
        <linearGradient id="plt-land" gradientUnits="userSpaceOnUse" x1="0" y1="58" x2="0" y2="190"><stop offset="0" stop-color="#b48a64"/><stop offset="0.45" stop-color="#7a5642"/><stop offset="1" stop-color="#3a2420"/></linearGradient>
        <linearGradient id="plt-land-top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#557a3c"/><stop offset="1" stop-color="#7ea456"/></linearGradient>
        <linearGradient id="plt-cone" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a3a36"/><stop offset="0.6" stop-color="#3a2c2a"/><stop offset="1" stop-color="#5e3e30"/></linearGradient>
        <linearGradient id="plt-magma" gradientUnits="userSpaceOnUse" x1="0" y1="96" x2="0" y2="190"><stop offset="0" stop-color="#fff4c0"/><stop offset="0.25" stop-color="#ffc24a"/><stop offset="0.7" stop-color="#ff6a1a"/><stop offset="1" stop-color="#c2320e" stop-opacity="0.6"/></linearGradient>
        <linearGradient id="plt-hot" gradientUnits="userSpaceOnUse" x1="130" y1="0" x2="270" y2="0"><stop offset="0" stop-color="#8a8090" stop-opacity="0.5"/><stop offset="0.38" stop-color="#ff7a2a"/><stop offset="0.5" stop-color="#ffe08a"/><stop offset="0.62" stop-color="#ff7a2a"/><stop offset="1" stop-color="#8a8090" stop-opacity="0.5"/></linearGradient>
        <marker id="plt-head" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="3.4" markerHeight="3.4" orient="auto"><path d="M 0 0 L 6 3 L 0 6 Z" fill="#ffdcaa"/></marker>
        <radialGradient id="plt-glow"><stop offset="0" stop-color="#ffd27a" stop-opacity="0.95"/><stop offset="0.45" stop-color="#ff7a24" stop-opacity="0.4"/><stop offset="1" stop-color="#ff5a14" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="360" height="60" fill="url(#plt-sky)"/>
      ${coverStars(11, 14, [70, 360, 0, 40])}

      <!-- 맨틀과 해령 밑에서 솟는 뜨거운 기둥 -->
      <rect y="90" width="360" height="100" fill="url(#plt-mantle)"/>
      <ellipse cx="${PLT_RIDGE}" cy="150" rx="70" ry="76" fill="url(#plt-glow)" class="cover__plt-glow"/>
      <!-- 맨틀 대류: 해령 밑에서 올라와 양쪽으로 갈라진다 -->
      <g fill="none" stroke-linecap="round">
        <path d="M 214 154 A 58 22 0 1 1 330 154 A 58 22 0 1 1 214 154 M 186 156 A 47 21 0 1 0 92 156 A 47 21 0 1 0 186 156" stroke="#ffb35a" stroke-width="9" stroke-opacity="0.18"/>
        ${PLT_CELLS.map((d) => `<path d="${d}" stroke="#ffdcaa" stroke-width="2.6" stroke-opacity="0.8" marker-end="url(#plt-head)"/><path class="cover__plt-flow" d="${d}" stroke="#fff6dc" stroke-width="2.6"/>`).join("")}
      </g>
      <!-- 바다 -->
      <path d="${water}" fill="url(#plt-water)"/>
      <!-- 해령은 바다 밑 산맥: 뒤로 이어지는 봉우리 -->
      <path d="M 104 110 L 136 101 L 158 96 L 174 90 L 186 87 L 194 89 L 204 82 L 214 87 L 230 90 L 250 97 L 276 103 L 310 110 Z" fill="#5a9ad2" opacity="0.35"/>
      <path d="M 180 192 C 192 166 186 138 195 112 Q 198 102 197 96 L 203 96 Q 202 102 205 112 C 214 138 208 166 220 192 Z" fill="url(#plt-magma)"/>
      <path d="M 194 192 C 199 160 196 130 199 100 L 201 100 C 204 130 201 160 206 192 Z" fill="#ffe7a0" opacity="0.6" class="cover__plt-glow"/>
      <g class="cover__plt-rise" fill="#fff4c8">
        ${[[199, 3], [202, 2.4], [198, 2]].map(([x, r], i) => `<circle cx="${x}" cy="182" r="${r}" style="animation-delay:${(-i * 0.8).toFixed(1)}s"/>`).join("")}
      </g>

      <!-- 두 바다판: 해령에서 새로 생겨 양쪽으로 밀려난다 -->
      <path d="${leftPlate}" fill="url(#plt-rock)"/>
      <path d="${rightPlate}" fill="url(#plt-rock)"/>
      <g fill="none" stroke-linecap="round">
        <path d="M ${pltLine(96, 197, pltBase)} M ${pltLine(203, 370, pltBase)} M 96 ${pltBase(96).toFixed(1)} C 86 142 66 170 50 196" stroke="#ff9a5a" stroke-width="1.2" stroke-opacity="0.55"/>
        <path d="M 82 124 Q 90 116 96 ${pltFloor(96).toFixed(1)} L ${pltLine(96, 197, pltFloor)} M ${pltLine(203, 370, pltFloor)}" stroke="url(#plt-hot)" stroke-width="2.4"/>
      </g>
      <ellipse cx="${PLT_RIDGE}" cy="95" rx="40" ry="24" fill="url(#plt-glow)" opacity="0.75" class="cover__plt-glow"/>
      <ellipse cx="${PLT_RIDGE}" cy="95" rx="5" ry="2.6" fill="#fff0b0"/>

      <!-- 왼쪽 대륙: 해구로 들어간 판 위에서 마그마가 올라와 화산이 된다 -->
      <path d="M -10 58 L 56 58 C 64 62 72 96 82 124 ${PLT_SLAB_TOP} L -10 196 Z" fill="url(#plt-land)"/>
      <path d="M 56 58 C 64 62 72 96 82 124" fill="none" stroke="#ffc08a" stroke-width="1.4" stroke-opacity="0.45"/>
      <g fill="none" stroke="#e0b890" stroke-opacity="0.18"><path d="M -10 74 Q 30 72 62 75"/><path d="M -10 90 Q 30 88 68 92"/></g>
      <circle cx="54" cy="148" r="16" fill="url(#plt-glow)" class="cover__plt-glow"/>
      <path d="M 54 148 C 46 124 54 100 42 80 S 36 64 36 40" fill="none" stroke="#ff7a1a" stroke-width="5" stroke-opacity="0.3"/>
      <path d="M 54 148 C 46 124 54 100 42 80 S 36 64 36 40" fill="none" stroke="#ffc04a" stroke-width="1.8"/>

      <!-- 오른쪽 대륙: 판에 실려 함께 움직인다 -->
      <path d="M 288 108 C 300 100 306 64 320 58 L 370 58 L 370 126 Q 330 122 288 108 Z" fill="url(#plt-land)"/>
      <path d="M 288 108 C 300 100 306 64 320 58" fill="none" stroke="#ffc08a" stroke-width="1.4" stroke-opacity="0.45"/>

      <!-- 윗면: 바다와 땅을 비스듬히 본 모습 -->
      <path d="M 52 60 L 370 60 L 378 50 L 60 50 Z" fill="url(#plt-sea-top)"/>
      <path d="M -10 58 L 56 58 L 64 48 L -2 48 Z M 320 58 L 370 58 L 378 48 L 328 48 Z" fill="url(#plt-land-top)"/>
      <path d="M -10 60 H 370" stroke="#cfeaff" stroke-width="1" stroke-opacity="0.6"/>
      <path d="M 8 56 L 30 30 Q 36 25 42 30 L 66 56 Z" fill="url(#plt-cone)"/>
      <path d="M 42 30 L 66 56" stroke="#ff9a4a" stroke-width="1.4" stroke-opacity="0.6"/>
      <path d="M 36 31 L 36 56" stroke="#ffb43a" stroke-width="2"/>
      <circle cx="36" cy="28" r="12" fill="url(#plt-glow)"/>
      <g class="cover__plt-smoke" fill="#9a929c">
        ${[[0, 0, 4], [5, -6, 5.2], [12, -12, 6.2]].map(([x, y, r], i) => `<circle cx="${38 + x}" cy="${21 + y}" r="${r}" style="animation-delay:${(-i * 0.8).toFixed(1)}s"/>`).join("")}
      </g>

      <!-- 판이 갈라지는 방향 -->
      <g class="cover__plt-push">
        <path d="${pltArrow(180, 140, 80)}" fill="#fff" stroke="#ffcf7a" stroke-opacity="0.35" stroke-width="4" stroke-linejoin="round" paint-order="stroke"/>
        <path d="${pltArrow(220, 260, 80)}" fill="#fff" stroke="#ffcf7a" stroke-opacity="0.35" stroke-width="4" stroke-linejoin="round" paint-order="stroke"/>
      </g>
      <text x="${PLT_RIDGE}" y="84" text-anchor="middle" class="cover__plt-label">해령</text>
      <text x="102" y="104" text-anchor="middle" class="cover__plt-label">해구</text>
    </svg>
  </div>`;
}

/* 자수정 정동: 반으로 쪼갠 돌 속에 보라색 결정이 안쪽을 향해 빽빽하게 자랐다.
   단면은 비스듬히 본 타원이라 단위 원 좌표(u, v)로 결정을 만든 뒤 기울어진 타원으로 옮긴다 */
const CRY = { x: 182, y: 92, rx: 90, ry: 66, tilt: -8 };
const CRY_LIGHT = [-0.6, -0.8]; // 빛은 왼쪽 위에서

function crystalCover() {
  let seed = 4242;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const between = (a, b) => a + rand() * (b - a);
  const { x: cx, y: cy, rx, ry } = CRY;
  const t = (CRY.tilt * Math.PI) / 180;
  const at = (u, v) => [cx + u * rx * Math.cos(t) - v * ry * Math.sin(t), cy + u * rx * Math.sin(t) + v * ry * Math.cos(t)];
  const pt = ([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`;
  const poly = (pts, fill, extra = "") => `<path d="M ${pts.map(pt).join(" L ")} Z" fill="${fill}"${extra}/>`;
  /** 단면 둘레를 닮은 울퉁불퉁한 고리. dy 만큼 아래로 내리면 돌의 두께(옆면)가 된다 */
  const radius = (a, k, rough) => k * (1 + rough * (0.5 * Math.sin(a * 3 + 1.3) + 0.35 * Math.sin(a * 7 + 0.4) + 0.25 * Math.sin(a * 13 + 2.1) + 0.15 * Math.sin(a * 23)));
  const blob = (k, rough, dy = 0) =>
    Array.from({ length: 48 }, (_, i) => {
      const a = (i / 48) * Math.PI * 2;
      const r = radius(a, k, rough);
      const [px, py] = at(Math.cos(a) * r, Math.sin(a) * r);
      return [px, py + dy];
    });
  /** 화면에서 이 방향이 빛을 받는 쪽인가 */
  const lit = (nu, nv) => {
    const [ax, ay] = at(nu, nv);
    return (ax - cx) * CRY_LIGHT[0] + (ay - cy) * CRY_LIGHT[1] > 0;
  };

  /** 벽에서 가운데를 향해 자란 결정 하나: 육각기둥 두 면 + 뾰족한 끝 두 면 */
  const crystal = (angle, base, length, width, shades, shine) => {
    const bend = angle + between(-0.14, 0.14);
    const [du, dv] = [-Math.cos(bend), -Math.sin(bend)];
    const [nu, nv] = [-dv, du];
    const B = [Math.cos(angle) * base, Math.sin(angle) * base];
    const along = (k, side) => [B[0] + du * length * k + nu * width * side, B[1] + dv * length * k + nv * width * side];
    const [BL, BM, BR, SL, SM, SR, T] = [along(0, -1), along(0, 0), along(0, 1), along(0.66, -1), along(0.66, 0), along(0.66, 1), along(1, 0)].map(([u, v]) => at(u, v));
    const leftLit = lit(-nu, -nv);
    const [bodyL, bodyR, tipL, tipR] = leftLit ? shades : [shades[1], shades[0], shades[3], shades[2]];
    const edge = shine ? `<path d="M ${pt(leftLit ? SL : SR)} L ${pt(T)}" stroke="#fff" stroke-width="0.9" stroke-opacity="0.75" stroke-linecap="round"/>` : "";
    return poly([BL, BM, SM, SL], bodyL) + poly([BM, BR, SR, SM], bodyR) + poly([SL, SM, T], tipL) + poly([SM, SR, T], tipR) + edge;
  };

  /** 동굴 안쪽 벽(멀리 있는 결정): 끝이 이쪽을 향해 육각형 꽃처럼 보인다 */
  const tipOn = (u, v, r, light, dark) =>
    Array.from({ length: 6 }, (_, i) => {
      const a0 = (i / 6) * Math.PI * 2 + 0.3;
      const a1 = a0 + Math.PI / 3;
      const mid = (a0 + a1) / 2;
      return poly([at(u, v), at(u + r * Math.cos(a0), v + r * Math.sin(a0)), at(u + r * Math.cos(a1), v + r * Math.sin(a1))], lit(Math.cos(mid), Math.sin(mid)) ? light : dark);
    }).join("");

  const rows = [
    // [개수, 벽에서 시작하는 반지름, 길이, 굵기, 색(밝은 기둥, 어두운 기둥, 밝은 끝, 어두운 끝)]
    [11, 0.55, [0.16, 0.26], [0.06, 0.085], ["#7c49c4", "#2f1060", "#a477e6", "#3c1474"]],
    [15, 0.77, [0.2, 0.34], [0.07, 0.1], ["#9a62e0", "#40177e", "#c9a2ff", "#5a24a6"]],
    [19, 0.97, [0.24, 0.46], [0.08, 0.12], ["#c8a6f4", "#5d2aa8", "#f1e2ff", "#7a3cc8"]],
  ];
  const sparks = [];
  const crystals = rows
    .map(([n, base, len, wid, shades], row) =>
      Array.from({ length: n }, (_, i) => {
        const angle = ((i + row * 0.37 + between(-0.35, 0.35)) / n) * Math.PI * 2;
        const length = between(...len);
        const shine = row === 2 && rand() < 0.45;
        if (row === 2 && i % 5 === 2) {
          const tipR = base - length;
          sparks.push(at(Math.cos(angle) * tipR, Math.sin(angle) * tipR));
        }
        return crystal(angle, base, length, between(...wid), shades, shine);
      }).join("")
    )
    .join("");
  const center = [[0, 0, 0.11], [0.17, -0.1, 0.085], [-0.16, 0.06, 0.09], [0.06, 0.2, 0.08], [-0.05, -0.22, 0.075], [0.24, 0.13, 0.07], [-0.26, -0.12, 0.07]]
    .map(([u, v, r]) => tipOn(u, v, r, "#8e58d6", "#2a0c56"))
    .join("");
  const star = ([x, y], i) =>
    `<path class="cover__cry-spark" style="animation-delay:${(-i * 0.7).toFixed(1)}s;transform-origin:${x.toFixed(1)}px ${y.toFixed(1)}px" d="M ${x.toFixed(1)} ${(y - 6).toFixed(1)} Q ${(x + 0.8).toFixed(1)} ${(y - 0.8).toFixed(1)} ${(x + 6).toFixed(1)} ${y.toFixed(1)} Q ${(x + 0.8).toFixed(1)} ${(y + 0.8).toFixed(1)} ${x.toFixed(1)} ${(y + 6).toFixed(1)} Q ${(x - 0.8).toFixed(1)} ${(y + 0.8).toFixed(1)} ${(x - 6).toFixed(1)} ${y.toFixed(1)} Q ${(x - 0.8).toFixed(1)} ${(y - 0.8).toFixed(1)} ${x.toFixed(1)} ${(y - 6).toFixed(1)} Z" fill="#fff"/>`;
  // 바깥 껍질의 잔 얼룩
  const speckles = Array.from({ length: 46 }, () => {
    const a = rand() * Math.PI * 2;
    const k = radius(a, between(1.17, 1.235), 0.07);
    const [px, py] = at(Math.cos(a) * k, Math.sin(a) * k);
    return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${between(0.5, 1.3).toFixed(2)}" fill="${rand() < 0.5 ? "#3e3028" : "#d8c6b2"}" opacity="0.6"/>`;
  }).join("");
  const bands = [
    [1.25, "url(#cry-rind)"],
    [1.15, "#6f7896"],
    [1.1, "#eeeaf3"],
    [1.07, "#97a3c8"],
    [1.035, "#f4eefc"],
  ];

  return `
  <div class="cover cover--crystal" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="cry-bg" cx="0.5" cy="0.46" r="0.75"><stop offset="0" stop-color="#2c1356"/><stop offset="0.55" stop-color="#110a26"/><stop offset="1" stop-color="#05030c"/></radialGradient>
        <radialGradient id="cry-halo"><stop offset="0" stop-color="#a86bff" stop-opacity="0.55"/><stop offset="0.5" stop-color="#7a3cff" stop-opacity="0.18"/><stop offset="1" stop-color="#7a3cff" stop-opacity="0"/></radialGradient>
        <linearGradient id="cry-shell" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#6e5a4c"/><stop offset="0.6" stop-color="#3a2c25"/><stop offset="1" stop-color="#1a1310"/></linearGradient>
        <linearGradient id="cry-rind" x1="0.1" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#b19a86"/><stop offset="1" stop-color="#5e4c40"/></linearGradient>
        <radialGradient id="cry-cave" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#e6c8ff"/><stop offset="0.3" stop-color="#8a4ee0"/><stop offset="1" stop-color="#1c0838"/></radialGradient>
        <radialGradient id="cry-core"><stop offset="0" stop-color="#f6e8ff" stop-opacity="0.9"/><stop offset="0.4" stop-color="#c79bff" stop-opacity="0.35"/><stop offset="1" stop-color="#9a5cff" stop-opacity="0"/></radialGradient>
        <linearGradient id="cry-face" x1="0.15" y1="0.05" x2="0.8" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.14"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#140a1e" stop-opacity="0.5"/></linearGradient>
        <radialGradient id="cry-floor"><stop offset="0" stop-color="#000" stop-opacity="0.7"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="360" height="190" fill="url(#cry-bg)"/>
      ${coverStars(57, 22)}
      <ellipse class="cover__cry-halo" cx="${cx}" cy="${cy}" rx="170" ry="120" fill="url(#cry-halo)"/>
      <ellipse cx="${cx}" cy="${cy + 86}" rx="130" ry="12" fill="url(#cry-floor)"/>
      ${poly(blob(1.27, 0.09, 22), "url(#cry-shell)")}
      ${bands.map(([k, fill]) => poly(blob(k, 0.07), fill)).join("")}
      <path d="M ${blob(1.25, 0.07).slice(22, 37).map(pt).join(" L ")}" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="1.2" stroke-linecap="round"/>
      ${speckles}
      ${poly(blob(1.25, 0.07), "url(#cry-face)")}
      ${poly(blob(1, 0.07), "url(#cry-cave)")}
      ${center}
      <ellipse class="cover__cry-core" cx="${cx}" cy="${cy}" rx="44" ry="30" fill="url(#cry-core)"/>
      ${crystals}
      <ellipse cx="${cx - 8}" cy="${cy - 6}" rx="64" ry="46" fill="url(#cry-core)" opacity="0.45" style="mix-blend-mode:screen"/>
      ${sparks.map(star).join("")}
    </svg>
  </div>`;
}

/** cover.kind → 표지 HTML */
export const covers = {
  volcano: volcanoCover,
  strata: strataCover,
  layers: layersCover,
  waves: wavesCover,
  river: riverCover,
  plates: platesCover,
  crystal: crystalCover,
};
