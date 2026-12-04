/* 표지 그림이 함께 쓰는 도구 */

// CSS 변수 안의 상대 url()은 CSS 파일 기준으로 풀리므로 문서 기준 절대 주소로 넘긴다
export const textureHref = (file) => new URL(`${import.meta.env.BASE_URL}textures/${file}`, document.baseURI).href;
export const texture = (file) => `url(${textureHref(file)})`;

/** 표지 배경 별: 매번 같은 자리에 찍히도록 고정된 씨앗으로 [x0, x1] × [y0, y1] 안에 뿌린다. 아홉 개에 하나는 반짝인다 */
export function coverStars(seed, count, [x0, x1, y0, y1] = [0, 360, 0, 190]) {
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  return Array.from({ length: count }, (_, i) => {
    const [x, y, r, o] = [x0 + random() * (x1 - x0), y0 + random() * (y1 - y0), 0.3 + random() * 0.8, 0.25 + random() * 0.6];
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="#fff" opacity="${o.toFixed(2)}"${i % 9 ? "" : ` class="cover__twinkle" style="animation-delay:${(-i * 0.37).toFixed(2)}s"`}/>`;
  }).join("");
}
