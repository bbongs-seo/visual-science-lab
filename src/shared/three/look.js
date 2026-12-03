/* 장면을 고급스럽게 꾸미는 공용 도구: 하늘 그라데이션, 반사용 환경광, 절차적 질감(캔버스), 먼지 알갱이.
   그림자는 렌더러에서 켜 두었으니 light.castShadow / mesh.castShadow·receiveShadow 만 켜면 된다. */

import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { getRenderer } from "./stage.js";

let roomEnvironment = null;

/** 은은한 방 조명을 반사로 비춘다: 금속·유리·플라스틱이 입체적으로 보인다. 모든 레슨이 하나를 나눠 쓴다 */
export function useStudioLight(scene, intensity = 0.5) {
  if (!roomEnvironment) {
    const pmrem = new THREE.PMREMGenerator(getRenderer());
    roomEnvironment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  }
  scene.environment = roomEnvironment;
  scene.environmentIntensity = intensity;
}

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 top;
  uniform vec3 horizon;
  uniform vec3 bottom;
  uniform float exponent;
  uniform vec3 sunDir;
  uniform vec3 sunColor;
  uniform float sunSize;
  uniform float sunGlow;
  uniform float haze;
  varying vec3 vDir;
  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    vec3 color = h > 0.0 ? mix(horizon, top, pow(h, exponent)) : mix(horizon, bottom, pow(min(-h * 6.0, 1.0), 0.5));
    float facing = max(dot(dir, normalize(sunDir)), 0.0);
    color += sunColor * (smoothstep(1.0 - sunSize, 1.0 - sunSize * 0.6, facing) + sunGlow * pow(facing, 24.0) + haze * pow(facing, 4.0));
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

/** 카메라를 따라다니는 하늘 공: 위·지평선·아래 세 색 그라데이션과 해(빛 번짐 포함).
   sunSize 는 해가 하늘에서 차지하는 크기(0이면 해 없음), sunGlow 는 해 둘레 빛 번짐, haze 는 공기가 해 쪽 하늘을 넓게 밝히는 정도(진공이면 0) */
export function createSkyDome({ top, horizon, bottom = horizon, exponent = 0.6, sunDir = [0, 1, 0], sunColor = 0xffffff, sunSize = 0, sunGlow = 0, haze = 0 } = {}) {
  const uniforms = {
    top: { value: new THREE.Color(top) },
    horizon: { value: new THREE.Color(horizon) },
    bottom: { value: new THREE.Color(bottom) },
    exponent: { value: exponent },
    sunDir: { value: new THREE.Vector3(...sunDir).normalize() },
    sunColor: { value: new THREE.Color(sunColor) },
    sunSize: { value: sunSize },
    sunGlow: { value: sunGlow },
    haze: { value: haze },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(300, 48, 24),
    new THREE.ShaderMaterial({ uniforms, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, side: THREE.BackSide, depthWrite: false })
  );
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  dome.onBeforeRender = (renderer, scene, camera) => dome.position.copy(camera.position);
  dome.userData.uniforms = uniforms;
  return dome;
}

/* ---------------- 절차적 질감 ---------------- */

export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 가로세로 period 칸마다 되풀이되는 값 노이즈(0~1). 질감을 이어 붙여도 이음매가 보이지 않는다 */
export function tileNoise(seed, period = 16) {
  const random = seededRandom(seed);
  const grid = Float32Array.from({ length: period * period }, random);
  const at = (x, y) => grid[(((y % period) + period) % period) * period + (((x % period) + period) % period)];
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smooth(x - x0);
    const fy = smooth(y - y0);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
    return a + (b - a) * fy;
  };
}

/** 여러 크기의 노이즈를 겹친 값(0~1). 구름·바위·흙 무늬의 바탕 */
export function fbm(noise, x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0, f = 1; i < octaves; i += 1, f *= 2) {
    sum += amp * noise(x * f, y * f);
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

const paintedTextures = new Map();

/** 캔버스에 그린 질감. key 로 한 번만 그리고 레슨끼리 나눠 쓴다(레슨을 떠나도 지우지 않는다).
   paint(ctx, size) 로 그리거나, pixel(u, v) => [r, g, b] (0~255) 로 점마다 색을 정한다. u, v 는 0~1 */
export function paintTexture(key, { size = 256, paint, pixel, repeat = 1, color = true } = {}) {
  if (!paintedTextures.has(key)) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (pixel) {
      const image = ctx.createImageData(size, size);
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const [r, g, b] = pixel(x / size, y / size);
          const i = (y * size + x) * 4;
          image.data[i] = r;
          image.data[i + 1] = g;
          image.data[i + 2] = b;
          image.data[i + 3] = 255;
        }
      }
      ctx.putImageData(image, 0, 0);
    }
    paint?.(ctx, size);
    const texture = new THREE.CanvasTexture(canvas);
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    paintedTextures.set(key, texture);
  }
  const texture = paintedTextures.get(key);
  texture.repeat.set(repeat, repeat);
  return texture;
}

/* ---------------- 먼지·연기 알갱이 ---------------- */

const PUFF_VERTEX = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  uniform float pixelRatio;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * pixelRatio * 300.0 / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const PUFF_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(color, a);
    #include <colorspace_fragment>
  }
`;

/** 흩날리는 알갱이 무리(먼지, 연기, 물보라). burst() 로 뿌리고 매 프레임 step(dt, gravity, drag) 을 부른다.
   gravity: 아래로 당기는 가속도(m/s²), drag: 공기 저항(0이면 진공이라 포물선 그대로 날아간다) */
export function createPuffs(count = 120, { color = 0xffffff, size = 0.08, blending = THREE.NormalBlending } = {}) {
  const positions = new Float32Array(count * 3);
  const alphas = new Float32Array(count);
  const sizes = new Float32Array(count).fill(size);
  const velocity = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const maxLife = new Float32Array(count).fill(1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  const uniforms = { color: { value: new THREE.Color(color) }, pixelRatio: { value: 1 } };
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({ uniforms, vertexShader: PUFF_VERTEX, fragmentShader: PUFF_FRAGMENT, transparent: true, depthWrite: false, blending })
  );
  points.frustumCulled = false;
  points.onBeforeRender = (renderer) => (uniforms.pixelRatio.value = renderer.getPixelRatio());
  let cursor = 0;

  return {
    points,
    color: uniforms.color.value,
    /** origin 에서 n 개를 뿌린다. speed(i) => [vx, vy, vz], seconds 동안 보이다 사라진다 */
    burst(origin, n, speed, seconds = 1.2, grow = 1) {
      for (let k = 0; k < n; k += 1) {
        const i = cursor;
        cursor = (cursor + 1) % count;
        positions.set([origin.x, origin.y, origin.z], i * 3);
        velocity.set(speed(k), i * 3);
        life[i] = maxLife[i] = seconds * (0.7 + Math.random() * 0.6);
        sizes[i] = size * (0.6 + Math.random() * 0.8) * grow;
      }
    },
    step(dt, gravity = 0, drag = 0, floor = -Infinity) {
      const keep = Math.exp(-drag * dt);
      for (let i = 0; i < count; i += 1) {
        if (life[i] <= 0) {
          alphas[i] = 0;
          continue;
        }
        life[i] -= dt;
        velocity[i * 3] *= keep;
        velocity[i * 3 + 2] *= keep;
        velocity[i * 3 + 1] = velocity[i * 3 + 1] * keep - gravity * dt;
        positions[i * 3] += velocity[i * 3] * dt;
        positions[i * 3 + 1] = Math.max(positions[i * 3 + 1] + velocity[i * 3 + 1] * dt, floor);
        positions[i * 3 + 2] += velocity[i * 3 + 2] * dt;
        if (positions[i * 3 + 1] === floor) velocity[i * 3] = velocity[i * 3 + 2] = velocity[i * 3 + 1] = 0;
        alphas[i] = Math.min(1, life[i] / (maxLife[i] * 0.5));
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.aAlpha.needsUpdate = true;
      geometry.attributes.aSize.needsUpdate = true;
    },
  };
}
