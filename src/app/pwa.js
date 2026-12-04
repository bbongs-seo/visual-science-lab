/* 오프라인 캐시(서비스 워커). 새 버전이 배포되면 바로 바꾸거나, 레슨 중이면 알림을 띄우고 앱을 벗어날 때 바꾼다 */

import { registerSW } from "virtual:pwa-register";
import { showToast } from "../shared/toast.js";
import { parseHash } from "./router.js";

export function setupPwa() {
  if (!("serviceWorker" in navigator)) return;
  let waiting = false;
  const updateSW = registerSW({
    onNeedRefresh() {
      // 레슨 밖(홈·묶음)이거나 화면이 안 보일 때는 잃을 게 없으니 바로 새 버전으로 다시 불러온다
      if (document.hidden || parseHash(window.location.hash).name !== "lesson") {
        updateSW(true);
        return;
      }
      waiting = true;
      showToast("새로운 탐험 내용이 도착했어요.", {
        action: "새로 고침",
        onAction: () => updateSW(true),
        duration: 0,
      });
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // 설치한 앱은 백그라운드에서 돌아올 때 페이지를 다시 읽지 않아 새 버전을 못 본다: 돌아올 때마다 확인한다
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) registration.update().catch(() => {});
        else if (waiting) updateSW(true);
      });
    },
  });
}
