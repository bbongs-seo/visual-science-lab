/* 번개와 천둥 레슨용 순수 함수 (three.js 없이 테스트 가능) */

export const SOUND_M_PER_S = 340; // 15°C 공기에서 소리 빠르기
export const LIGHT_M_PER_S = 299792458;
export const BOLT_C = 30000; // 번개가 지나가는 길의 공기 온도
export const SUN_SURFACE_C = 5500; // 태양 표면 온도

/** 번개가 km 만큼 떨어진 곳에 쳤을 때 천둥이 들리기까지 걸리는 시간(초) */
export const thunderDelay = (km) => (km * 1000) / SOUND_M_PER_S;

/** 같은 거리를 빛이 오는 데 걸리는 시간(초): 너무 짧아 '바로' 보인다 */
export const lightDelay = (km) => (km * 1000) / LIGHT_M_PER_S;

/** 번쩍한 뒤 천둥이 들리기까지 센 초 → 번개까지 거리(km) */
export const distanceFromDelay = (seconds) => (seconds * SOUND_M_PER_S) / 1000;

/** 소리는 3초에 약 1km 간다: 아이가 머릿속으로 셈하는 어림 */
export const roughKm = (seconds) => seconds / 3;

/** 번개 길이 태양 표면보다 몇 배 뜨거운지 */
export const boltVsSun = () => BOLT_C / SUN_SURFACE_C;
