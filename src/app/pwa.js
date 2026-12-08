import { onRouteChange } from "./router.js";

export function setupPwa() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

  const workers = navigator.serviceWorker;
  const notice = document.querySelector(".update-notice");
  const message = notice.querySelector("[role=status]");
  const button = notice.querySelector("button");
  let registration;
  let controller = workers.controller;
  let inLesson = false;
  let applying = false;
  let activated = false;

  function applyUpdate() {
    if (activated) {
      window.location.reload();
    } else if (registration?.waiting && !applying) {
      applying = true;
      registration.waiting.postMessage({ type: "SKIP_WAITING" });
    }
  }

  function showUpdate() {
    notice.hidden = !activated && !registration?.waiting && !applying;
    if (notice.hidden) return;
    if (!inLesson && !document.hidden) applyUpdate();
    message.textContent = applying ? "새 버전을 적용하고 있어요…" : "새 탐험 내용이 준비됐어요.";
    button.disabled = applying;
  }

  function checkForUpdate() {
    if (document.hidden) return;
    showUpdate();
    registration?.update().catch(() => {}); // 오프라인이면 다음에 다시 확인한다.
  }

  function watchInstall() {
    registration.installing?.addEventListener("statechange", showUpdate);
  }

  button.addEventListener("click", () => {
    applyUpdate();
    showUpdate();
  });
  onRouteChange((route) => {
    inLesson = route.name === "lesson";
    showUpdate();
  });
  workers.addEventListener("controllerchange", () => {
    const previous = controller;
    controller = workers.controller;
    if (!controller || controller === previous || (!previous && !applying)) return;
    activated = true;
    if (applying) window.location.reload();
    else showUpdate();
  });
  document.addEventListener("visibilitychange", checkForUpdate);
  window.addEventListener("online", checkForUpdate);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) checkForUpdate();
  });

  workers.register("./sw.js", { updateViaCache: "none" }).then((result) => {
    registration = result;
    registration.addEventListener("updatefound", watchInstall);
    watchInstall();
    showUpdate();
  }).catch((error) => console.warn("오프라인 탐험을 준비하지 못했어요.", error));
}
