/* 「생명과 우리 몸」 씨앗과 새싹 표지 (SVG). life.js 가 묶음 표지들을 모아 내보낸다 */

import "../../styles/covers/life-spr.css";

/* 씨앗 표지 좌표. 새싹과 뿌리는 밑동 높이 SPR_DRAWN 을 기준으로 그린 뒤, 흙 윗면 SPR_GROUND 에 맞춰 옮긴다 */
const SPR_GROUND = 120;
const SPR_DRAWN = 104;
const SPR_SPROUT = `translate(178 ${SPR_GROUND}) scale(1.3) translate(-178 ${-SPR_DRAWN})`; // 땅 위 새싹은 1.3배
const SPR_UNDER = `translate(0 ${SPR_GROUND}) scale(1 0.88) translate(0 ${-SPR_DRAWN})`; // 흙 속은 얕아진 흙 띠에 맞게 살짝 눌러 담는다
const SPR_NODE = [177, 67]; // 떡잎이 붙은 마디
const SPR_TOP = [179, 47]; // 본잎이 붙은 마디

const f1 = (n) => n.toFixed(1);

/** 0~1 사이 고른 난수 (같은 n 이면 늘 같은 값) */
const sprHash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** 3차 베지어 위의 점과 접선 */
function sprBez([p0, p1, p2, p3], t) {
  const u = 1 - t;
  const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
  const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
  const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
  const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
  const len = Math.hypot(dx, dy) || 1;
  return { x, y, nx: -dy / len, ny: dx / len };
}

/** 베지어를 따라 굵기가 w0 → w1 로 가늘어지는 면 (뿌리·줄기) */
function sprTaper(curve, w0, w1, n = 16) {
  const left = [];
  const right = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const p = sprBez(curve, t);
    const w = (w0 + (w1 - w0) * t) / 2;
    left.push(`${f1(p.x + p.nx * w)} ${f1(p.y + p.ny * w)}`);
    right.push(`${f1(p.x - p.nx * w)} ${f1(p.y - p.ny * w)}`);
  }
  return `M ${left.join(" L ")} L ${right.reverse().join(" L ")} Z`;
}

/** 하트 모양 본잎: 잎자루 붙는 곳이 원점, 잎 끝이 (0, -L) */
const sprHeart = (L, W) =>
  `M 0 0 C ${f1(-0.36 * W)} ${f1(0.1 * L)} ${f1(-0.64 * W)} ${f1(-0.12 * L)} ${f1(-0.5 * W)} ${f1(-0.44 * L)} ` +
  `C ${f1(-0.38 * W)} ${f1(-0.72 * L)} ${f1(-0.12 * W)} ${f1(-0.9 * L)} 0 ${-L} ` +
  `C ${f1(0.12 * W)} ${f1(-0.9 * L)} ${f1(0.38 * W)} ${f1(-0.72 * L)} ${f1(0.5 * W)} ${f1(-0.44 * L)} ` +
  `C ${f1(0.64 * W)} ${f1(-0.12 * L)} ${f1(0.36 * W)} ${f1(0.1 * L)} 0 0 Z`;

/** 본잎 하나: 햇빛이 비쳐 속이 환하고, 잎맥과 해 쪽 가장자리가 밝다 */
function sprLeaf(id, L, W, angle, lit) {
  const veins = [0.16, 0.34, 0.52, 0.7]
    .map((t) => {
      const y0 = -t * L;
      const y1 = -(t + 0.2) * L;
      const x = 0.36 * W * (1 - t * 0.55);
      return `M 0 ${f1(y0)} Q ${f1(x * 0.5)} ${f1(y0 - 0.06 * L)} ${f1(x)} ${f1(y1)} M 0 ${f1(y0)} Q ${f1(-x * 0.5)} ${f1(y0 - 0.06 * L)} ${f1(-x)} ${f1(y1)}`;
    })
    .join(" ");
  const shape = sprHeart(L, W);
  return `
    <g transform="translate(${SPR_TOP[0]} ${SPR_TOP[1]}) rotate(${angle})"><g class="cover__spr-leaf cover__spr-leaf--${id}">
      <path d="${shape}" fill="url(#spr-leaf-${lit ? "lit" : "shade"})"/>
      <path d="${shape}" fill="url(#spr-leaf-glow)"/>
      <path d="M 0 -2 L 0 ${f1(-0.95 * L)}" stroke="#eaffc0" stroke-width="1.3" stroke-linecap="round" opacity="0.75"/>
      <path d="${veins}" fill="none" stroke="#e4fbb4" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/>
      <path d="${shape}" fill="none" stroke="${lit ? "url(#spr-rim)" : "#3e7a26"}" stroke-width="${lit ? 1.4 : 0.8}" stroke-opacity="${lit ? 1 : 0.6}"/>
    </g></g>`;
}

/** 떡잎 한 장: 씨를 반으로 가른 듯 도톰하다. 붙는 곳이 원점, +x 로 뻗는다 */
function sprCotyledon(flip) {
  const d = "M 0 -2.5 C 7 -8.5 19 -9 26 -4.5 C 30.5 -1.5 29.5 4 25 5.5 C 18 7.5 8 6.5 0 3 Z";
  return `
    <g transform="translate(${SPR_NODE[0]} ${SPR_NODE[1]}) ${flip ? "scale(-1 1) rotate(-14)" : "rotate(12)"}">
      <path d="${d}" fill="url(#spr-cot)"/>
      <path d="M 2 2.2 C 9 5.2 18 6 25 4.2" fill="none" stroke="#7f9a2e" stroke-width="1" opacity="0.55"/>
      <path d="M 1.5 -2.6 C 8 -7.6 18 -8 24.5 -4.6" fill="none" stroke="#fbffd6" stroke-width="1.1" stroke-linecap="round" opacity="${flip ? 0.85 : 0.45}"/>
    </g>`;
}

/** 흙 속 뿌리: 원뿌리 하나에 곁뿌리가 양옆으로 퍼지고, 끝 가까이에 솜털 같은 뿌리털이 난다 */
function sprRoots() {
  const main = [[182, 127], [185, 142], [179, 156], [184, 172]];
  const tail = [[184, 172], [187, 182], [185, 190], [188, 198]];
  const laterals = [
    [0.12, -1, 34, 0.5],
    [0.2, 1, 38, 0.45],
    [0.38, -1, 30, 0.7],
    [0.48, 1, 33, 0.65],
    [0.66, -1, 24, 0.9],
    [0.78, 1, 22, 0.95],
  ];
  const hairs = [];
  const roots = laterals
    .map(([t, side, len, drop], i) => {
      const p = sprBez(main, t);
      const end = [p.x + side * len, p.y + len * drop];
      const curve = [[p.x, p.y], [p.x + side * len * 0.35, p.y + 2], [end[0] - side * len * 0.25, end[1] - len * 0.25], end];
      // 뿌리털: 곁뿌리 끝 쪽 절반에 짧은 솜털
      for (let k = 0; k < 7; k += 1) {
        const q = sprBez(curve, 0.5 + k * 0.07);
        const s = k % 2 ? 1 : -1;
        const h = 1.6 + sprHash(i * 10 + k) * 1.6;
        hairs.push(`M ${f1(q.x)} ${f1(q.y)} l ${f1(q.nx * h * s)} ${f1(q.ny * h * s)}`);
      }
      // 잔뿌리 하나
      const m = sprBez(curve, 0.55);
      const twig = [[m.x, m.y], [m.x + side * 3, m.y + 3], [m.x + side * 4, m.y + 7], [m.x + side * 3, m.y + 11]];
      return `<path d="${sprTaper(curve, 2.2, 0.5)}"/><path d="${sprTaper(twig, 1, 0.3, 6)}"/>`;
    })
    .join("");
  for (let k = 0; k < 10; k += 1) {
    const q = sprBez(main, 0.62 + k * 0.035);
    const s = k % 2 ? 1 : -1;
    hairs.push(`M ${f1(q.x)} ${f1(q.y)} l ${f1(q.nx * 3 * s)} ${f1(q.ny * 3 * s)}`);
  }
  return `
    <g fill="url(#spr-root)">${roots}
      <path d="${sprTaper(main, 4, 2.2)}"/>
      <path d="${sprTaper(tail, 2.2, 1)}"/>
    </g>
    <path d="${hairs.join(" ")}" stroke="#fff6e2" stroke-width="0.45" stroke-linecap="round" opacity="0.7"/>`;
}

/** 흙 알갱이·작은 돌·하얀 질석 */
function sprSoil() {
  const grains = [];
  for (let i = 0; i < 150; i += 1) {
    const x = sprHash(i) * 360;
    const y = SPR_GROUND + 4 + sprHash(i + 400) * 90;
    const r = 0.5 + sprHash(i + 800) * 1.2;
    const light = sprHash(i + 1200);
    const fill = light > 0.9 ? "#f2eadc" : light > 0.55 ? "#9a7050" : "#2a1810";
    grains.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${fill}" opacity="${light > 0.9 ? 0.85 : 0.55}"/>`);
  }
  const pebbles = [[38, 148, 7, 4.5], [70, 172, 5, 3.5], [292, 140, 8, 5], [318, 168, 6, 4], [118, 182, 5, 3], [246, 186, 6, 3.6]]
    .map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#spr-pebble)"/><ellipse cx="${x - rx * 0.3}" cy="${y - ry * 0.4}" rx="${f1(rx * 0.35)}" ry="${f1(ry * 0.25)}" fill="#fff" opacity="0.35"/>`)
    .join("");
  return grains.join("") + pebbles;
}

/** 흐릿한 뒤뜰: 빛 동그라미와 커다란 강낭콩 잎 그림자 */
function sprBackdrop() {
  const bokeh = [[44, 54, 14, "#fffbe0", 0.55], [92, 34, 9, "#fff3c0", 0.5], [262, 44, 16, "#e6f7c4", 0.45], [322, 70, 12, "#fffbe0", 0.45], [128, 82, 8, "#f6ffd8", 0.4], [236, 86, 10, "#fff7d0", 0.4], [300, 22, 7, "#fffbe8", 0.5]]
    .map(([x, y, r, c, o]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`)
    .join("");
  const leaves = (list) => list.map(([x, y, a, L, W]) => `<path transform="translate(${x} ${y}) rotate(${a})" d="${sprHeart(L, W)}"/>`).join("");
  // 멀리 있는 잎은 옅게, 양옆 가까운 잎은 짙게 그려 가운데 새싹을 액자처럼 감싼다
  const far = leaves([[96, 118, -24, 40, 30], [262, 120, 22, 44, 32], [228, 122, -8, 30, 24]]);
  const near = leaves([[14, 124, -34, 70, 52], [52, 128, 16, 58, 44], [-6, 70, -70, 52, 40], [348, 126, 30, 72, 54], [310, 130, -14, 56, 42], [370, 64, 66, 54, 40]]);
  return `
    <g filter="url(#spr-blur)">${bokeh}</g>
    <g fill="#5f9a44" opacity="0.55" filter="url(#spr-blur)">${far}</g>
    <g fill="url(#spr-frame)" filter="url(#spr-blur)">${near}</g>`;
}

/** 강낭콩 새싹: 흙 속 씨 껍질에서 뿌리가 아래로 퍼지고, 떡잎 두 장과 하트 모양 본잎 두 장이 햇빛 쪽으로 펼쳐진다 */
export const sprout = () => {
  const rays = [-4, 8, 19, 30]
    .map((deg, i) => `<path class="cover__spr-ray" style="animation-delay:${-i * 1.3}s" d="M 0 0 L 460 -14 L 460 ${14 + i * 4} Z" transform="translate(6 -6) rotate(${deg})"/>`)
    .join("");
  const motes = [[96, 62, 1.2], [128, 40, 0.9], [214, 58, 1.1], [150, 20, 0.8], [242, 30, 1], [70, 86, 0.9]]
    .map(([x, y, r], i) => `<circle class="cover__spr-mote" style="animation-delay:${(-i * 1.7).toFixed(1)}s" cx="${x}" cy="${y}" r="${r}" fill="#fffbe0"/>`)
    .join("");
  // 흙 부스러기: 대부분 흩어져 있고, 새싹이 밀고 나온 자리 둘레에 굵은 덩이가 몰려 있다
  const crumbs = Array.from({ length: 40 }, (_, i) => {
    const near = i < 12;
    const x = near ? 178 + (sprHash(i + 50) - 0.5) * 56 : sprHash(i + 50) * 360;
    const big = near ? 1.4 : 1;
    const rx = (1.2 + sprHash(i + 90) ** 2 * 3.2) * big;
    const ry = rx * (0.45 + sprHash(i + 110) * 0.3);
    const y = SPR_GROUND - ry * 0.6 + sprHash(i + 70) * 1.2;
    return `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(ry)}" transform="rotate(${f1((sprHash(i + 130) - 0.5) * 30)} ${f1(x)} ${f1(y)})" fill="${sprHash(i + 150) > 0.7 ? "#6e4a30" : "#3e2618"}"/>`;
  }).join("");
  const hypocotylUnder = [[183, 128], [182, 120], [178, 112], [178, 104]];
  const hypocotyl = [[178, 106], [179.5, 92], [175.5, 80], [177, 66]];
  const epicotyl = [[177, 68], [178.5, 60], [178, 53], [179, 46]];
  return `
  <div class="cover cover--sprout" aria-hidden="true">
    <svg viewBox="0 0 360 190" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="spr-sky" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="#fff3cc"/><stop offset="0.4" stop-color="#f7e6a2"/><stop offset="0.8" stop-color="#c4d886"/><stop offset="1" stop-color="#86b45a"/></linearGradient>
        <linearGradient id="spr-frame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4c8a36"/><stop offset="1" stop-color="#24521f"/></linearGradient>
        <radialGradient id="spr-sun" gradientUnits="userSpaceOnUse" cx="18" cy="-4" r="230"><stop offset="0" stop-color="#fffdf0"/><stop offset="0.12" stop-color="#fff2bc" stop-opacity="0.9"/><stop offset="0.45" stop-color="#ffe08a" stop-opacity="0.25"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/></radialGradient>
        <linearGradient id="spr-ray" x1="0" x2="1"><stop offset="0" stop-color="#fffbe0" stop-opacity="0.5"/><stop offset="0.7" stop-color="#fffbe0" stop-opacity="0.08"/><stop offset="1" stop-color="#fffbe0" stop-opacity="0"/></linearGradient>
        <linearGradient id="spr-grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fa84a"/><stop offset="1" stop-color="#2f5e26"/></linearGradient>
        <linearGradient id="spr-soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5234"/><stop offset="0.35" stop-color="#5a3a24"/><stop offset="1" stop-color="#2a170e"/></linearGradient>
        <radialGradient id="spr-under" gradientUnits="userSpaceOnUse" cx="182" cy="150" r="110"><stop offset="0" stop-color="#ffcf8a" stop-opacity="0.22"/><stop offset="1" stop-color="#ffcf8a" stop-opacity="0"/></radialGradient>
        <linearGradient id="spr-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.09"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <radialGradient id="spr-pebble" cx="0.4" cy="0.35"><stop offset="0" stop-color="#b8a690"/><stop offset="1" stop-color="#5e5044"/></radialGradient>
        <linearGradient id="spr-root" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#ecdcbc"/></linearGradient>
        <radialGradient id="spr-tip"><stop offset="0" stop-color="#fffbe8" stop-opacity="0.9"/><stop offset="1" stop-color="#fffbe8" stop-opacity="0"/></radialGradient>
        <linearGradient id="spr-stem" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b6e070"/><stop offset="0.45" stop-color="#74b23c"/><stop offset="1" stop-color="#3c7622"/></linearGradient>
        <linearGradient id="spr-stem-under" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#e2d4b2"/></linearGradient>
        <linearGradient id="spr-cot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e4ec74"/><stop offset="0.55" stop-color="#b0c440"/><stop offset="1" stop-color="#7c9628"/></linearGradient>
        <linearGradient id="spr-leaf-lit" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#2f7d1c"/><stop offset="0.6" stop-color="#5cb032"/><stop offset="1" stop-color="#9ad84e"/></linearGradient>
        <linearGradient id="spr-leaf-shade" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#256a18"/><stop offset="0.6" stop-color="#43922a"/><stop offset="1" stop-color="#74bc3e"/></linearGradient>
        <radialGradient id="spr-leaf-glow" cx="0.45" cy="0.4" r="0.6"><stop offset="0" stop-color="#f4ffb0" stop-opacity="0.3"/><stop offset="1" stop-color="#f4ffb0" stop-opacity="0"/></radialGradient>
        <linearGradient id="spr-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbffd8"/><stop offset="0.5" stop-color="#d8f59a" stop-opacity="0.6"/><stop offset="1" stop-color="#d8f59a" stop-opacity="0"/></linearGradient>
        <radialGradient id="spr-halo" gradientUnits="userSpaceOnUse" cx="176" cy="48" r="86"><stop offset="0" stop-color="#fbffcf" stop-opacity="0.55"/><stop offset="0.5" stop-color="#f4ffc0" stop-opacity="0.2"/><stop offset="1" stop-color="#fbffcf" stop-opacity="0"/></radialGradient>
        <radialGradient id="spr-coat" cx="0.4" cy="0.35"><stop offset="0" stop-color="#a8405a"/><stop offset="1" stop-color="#5e1a2a"/></radialGradient>
        <radialGradient id="spr-drop" cx="0.35" cy="0.3"><stop offset="0" stop-color="#ffffff"/><stop offset="0.4" stop-color="#dff6ff" stop-opacity="0.7"/><stop offset="1" stop-color="#9ed8ff" stop-opacity="0.35"/></radialGradient>
        <filter id="spr-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
        <filter id="spr-soft" x="-30%" y="-100%" width="160%" height="300%"><feGaussianBlur stdDeviation="1.6"/></filter>
      </defs>

      <!-- 뒤뜰: 왼쪽 위에서 아침 햇살이 비친다 -->
      <rect width="360" height="190" fill="url(#spr-sky)"/>
      <rect width="360" height="190" fill="url(#spr-sun)"/>
      ${sprBackdrop()}
      <path d="M 0 ${SPR_GROUND - 7} Q 60 ${SPR_GROUND - 12} 120 ${SPR_GROUND - 8} T 240 ${SPR_GROUND - 8} T 360 ${SPR_GROUND - 10} L 360 ${SPR_GROUND + 2} L 0 ${SPR_GROUND + 2} Z" fill="url(#spr-grass)" opacity="0.85" filter="url(#spr-soft)"/>
      <g fill="url(#spr-ray)">${rays}</g>
      <circle cx="176" cy="48" r="86" fill="url(#spr-halo)"/>

      <!-- 유리 너머로 보이는 흙 단면 -->
      <path d="M 0 ${SPR_GROUND} Q 90 ${SPR_GROUND - 1.5} 180 ${SPR_GROUND} T 360 ${SPR_GROUND} L 360 190 L 0 190 Z" fill="url(#spr-soil)"/>
      <rect y="${SPR_GROUND}" width="360" height="${190 - SPR_GROUND}" fill="url(#spr-under)"/>
      ${sprSoil()}
      <g transform="${SPR_UNDER}">
      ${sprRoots()}
      <circle class="cover__spr-tip" cx="185" cy="176" r="7" fill="url(#spr-tip)"/>
      <circle class="cover__spr-tip" style="animation-delay:-1.2s" cx="148" cy="156" r="5" fill="url(#spr-tip)"/>
      <circle class="cover__spr-tip" style="animation-delay:-2.1s" cx="219" cy="150" r="5" fill="url(#spr-tip)"/>
      <!-- 흙 속에 남은 씨 껍질 -->
      <g transform="translate(195 130) rotate(-18)">
        <path d="M -12 -1 C -11 -8 -2 -10 6 -8 C 12 -6 14 0 11 4 C 9 1 4 -2 -2 -2 C -6 -2 -9 0 -12 -1 Z" fill="url(#spr-coat)"/>
        <g fill="#f1dcc0" opacity="0.85"><ellipse cx="-4" cy="-6.5" rx="2.6" ry="0.9" transform="rotate(-10 -4 -6.5)"/><ellipse cx="4" cy="-6.6" rx="1.8" ry="0.8"/><ellipse cx="9" cy="-2.5" rx="1.2" ry="0.7" transform="rotate(50 9 -2.5)"/></g>
        <path d="M -10 -3 C -7 -8 1 -9.5 7 -7.5" fill="none" stroke="#ffd6e0" stroke-width="0.8" opacity="0.6"/>
      </g>
      <path d="${sprTaper(hypocotylUnder, 5.4, 5.6, 8)}" fill="url(#spr-stem-under)"/>
      </g>
      <!-- 흙 윗면: 부스러기와 새싹 그림자 -->
      <ellipse cx="180" cy="${SPR_GROUND + 1}" rx="44" ry="3.6" fill="#1a0e08" opacity="0.4" filter="url(#spr-soft)"/>
      <path d="M 156 ${SPR_GROUND + 0.5} Q 168 ${SPR_GROUND - 4} 178 ${SPR_GROUND - 4.5} Q 190 ${SPR_GROUND - 4} 202 ${SPR_GROUND + 0.5} Z" fill="#5e3e26"/>
      <g fill="#3e2618">${crumbs}</g>
      <path d="M 0 ${SPR_GROUND + 0.6} Q 90 ${SPR_GROUND - 0.9} 180 ${SPR_GROUND + 0.6} T 360 ${SPR_GROUND + 0.6}" fill="none" stroke="#fff7e0" stroke-width="0.9" opacity="0.45"/>
      <!-- 유리에 비친 빛 -->
      <path d="M 248 ${SPR_GROUND} L 282 ${SPR_GROUND} L 236 190 L 202 190 Z" fill="url(#spr-glass)"/>
      <path d="M 300 ${SPR_GROUND} L 310 ${SPR_GROUND} L 264 190 L 254 190 Z" fill="url(#spr-glass)"/>

      <!-- 새싹: 바람에 살랑인다 -->
      <g class="cover__spr-sway"><g transform="${SPR_SPROUT}">
        <path d="${sprTaper(hypocotyl, 4.8, 4, 10)}" fill="url(#spr-stem)"/>
        <path d="${sprTaper(epicotyl, 3.2, 2.4, 8)}" fill="url(#spr-stem)"/>
        ${sprCotyledon(true)}
        ${sprCotyledon(false)}
        ${sprLeaf("l", 44, 31, -60, true)}
        ${sprLeaf("r", 41, 29, 56, false)}
        <path d="M ${SPR_TOP[0]} ${SPR_TOP[1]} C 177 41 179 36 181 33 C 183 37 182 42 ${SPR_TOP[0] + 0.6} ${SPR_TOP[1]} Z" fill="#9ad65a"/>
        <g class="cover__spr-drop" transform="translate(207.5 33)"><ellipse rx="2.6" ry="2.2" fill="url(#spr-drop)"/><circle cx="-0.8" cy="-0.8" r="0.7" fill="#fff"/></g>
      </g></g>
      ${motes}
      <text x="117" y="68" text-anchor="middle" class="cover__spr-label cover__spr-label--leaf">떡잎</text>
      <text x="240" y="168" text-anchor="middle" class="cover__spr-label cover__spr-label--root">뿌리</text>
    </svg>
  </div>`;
};
