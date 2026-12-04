/* 홈: 과목별 레슨 카드. 카드 그림은 실제 지구·달 사진을 CSS로 돌려 WebGL 없이 가볍게 보여 준다 */

import { gradeOrder, LESSONS, SUBJECTS } from "../catalog.js";
import { lessonStars, totalStars } from "../shared/progress.js";
import { groupHref, lessonHref } from "./router.js";
import { covers as spaceCovers } from "./covers/space.js";
import { covers as cosmosCovers } from "./covers/cosmos.js";
import { covers as landCovers } from "./covers/land.js";
import { covers as physicsCovers } from "./covers/physics.js";
import { covers as weatherCovers } from "./covers/weather.js";
import { covers as lifeCovers } from "./covers/life.js";

const COVERS = { ...spaceCovers, ...cosmosCovers, ...landCovers, ...physicsCovers, ...weatherCovers, ...lifeCovers };

function renderCover(cover) {
  return COVERS[cover.kind]?.(cover) ?? `<div class="cover"></div>`;
}

function renderStars(earned, max) {
  return `<span class="stars" aria-label="별 ${max}개 중 ${earned}개">${"★".repeat(earned)}<span class="stars__empty">${"★".repeat(Math.max(0, max - earned))}</span></span>`;
}

function renderCard(lesson, next) {
  const earned = Math.min(lessonStars(lesson.id), lesson.stars);
  return `
    <a class="lesson-card${earned >= lesson.stars ? " is-complete" : ""}${next ? " is-next" : ""}" href="${lessonHref(lesson.id)}">
      ${renderCover(lesson.cover)}
      <div class="lesson-card__body">
        <p class="lesson-card__tag"><span class="term-tag${lesson.grade === "심화" ? " term-tag--extra" : lesson.grade.startsWith("중학교") ? " term-tag--middle" : ""}">${lesson.grade}</span> ${lesson.unit}</p>
        <h3 class="lesson-card__title">${lesson.title}</h3>
        <p class="lesson-card__question">${lesson.question}</p>
        <div class="lesson-card__foot">
          ${renderStars(earned, lesson.stars)}
          <span class="lesson-card__go">${earned ? "이어서 탐험" : "탐험 시작"} <span aria-hidden="true">→</span></span>
        </div>
      </div>
    </a>`;
}

function installTip() {
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone;
  if (standalone) return "";
  const ios = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  return ios
    ? "Safari 아래쪽 공유 버튼에서 <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있어요."
    : "브라우저 메뉴에서 <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있어요.";
}

/** 묶음 카드: 첫 레슨 그림을 표지로 쓰고, 묶음 안 별을 모두 더해 보여 준다 */
function renderGroupCard(group, next) {
  const max = group.lessons.reduce((sum, l) => sum + l.stars, 0);
  const earned = group.lessons.reduce((sum, l) => sum + Math.min(lessonStars(l.id), l.stars), 0);
  return `
    <a class="lesson-card${earned >= max ? " is-complete" : ""}${group.lessons.includes(next) ? " is-next" : ""}" href="${groupHref(group.id)}">
      ${renderCover(group.lessons[0].cover)}
      <div class="lesson-card__body">
        <p class="lesson-card__tag">탐험 ${group.lessons.length}개</p>
        <h3 class="lesson-card__title">${group.title}</h3>
        <p class="lesson-card__question lesson-card__question--clamp">${group.lessons.map((l) => l.title).join(" · ")}</p>
        <div class="lesson-card__foot">
          <span class="stars" aria-label="별 ${max}개 중 ${earned}개">★ ${earned}<span class="stars__empty"> / ${max}</span></span>
          <span class="lesson-card__go">${earned ? "이어서 탐험" : "들어가 보기"} <span aria-hidden="true">→</span></span>
        </div>
      </div>
    </a>`;
}

// 레슨이 하나도 없는 묶음은 빼고, 묶음이 없는 과목은 이름 없는 묶음 하나로 다룬다. 묶음 안은 저학년부터(같은 학년은 목록 순서대로)
function subjectGroups(subject) {
  const lessons = LESSONS.filter((lesson) => lesson.subject === subject.id).sort((a, b) => gradeOrder(a.grade) - gradeOrder(b.grade));
  const groups = subject.categories
    ? subject.categories.map((c) => ({ ...c, lessons: lessons.filter((l) => l.category === c.id) }))
    : [{ lessons }];
  return groups.filter((group) => group.lessons.length);
}

const firstUnfinished = (lessons) => lessons.find((lesson) => lessonStars(lesson.id) < lesson.stars);

const starChip = () =>
  `<p class="star-chip" aria-label="모은 별 전체"><span aria-hidden="true">★</span> <b>${totalStars()}</b></p>`;

export function renderHome(root) {
  // 다음에 할 탐험 하나만 강조한다: 목록 순서대로 별을 다 모으지 않은 첫 레슨이 든 묶음
  const next = firstUnfinished(LESSONS);
  const page = document.createElement("div");
  page.className = "home";
  const tip = installTip();

  page.innerHTML = `
    <header class="app-bar">
      <a class="brand" href="#/"><span class="brand__mark" aria-hidden="true"></span>과학 놀이터</a>
      ${starChip()}
    </header>

    <section class="hero">
      <p class="hero__eyebrow">눈으로 보고, 손으로 돌려 보는</p>
      <h1 class="hero__title">오늘은 어떤 비밀을<br />탐험해 볼까요?</h1>
      <p class="hero__lede">미션을 해내고 퀴즈를 맞히면 별을 모을 수 있어요.</p>
    </section>

    ${SUBJECTS.map((subject) => {
      const groups = subjectGroups(subject);
      if (!groups.length) return "";
      const cards = subject.categories
        ? groups.map((group) => renderGroupCard(group, next))
        : groups[0].lessons.map((lesson) => renderCard(lesson, lesson === next));
      return `
        <section class="subject" aria-labelledby="subject-${subject.id}">
          <div class="subject__head">
            <h2 id="subject-${subject.id}"><span aria-hidden="true">${subject.icon}</span> ${subject.title}</h2>
            <p>${subject.blurb}</p>
          </div>
          <div class="lesson-list">${cards.join("")}</div>
        </section>`;
    }).join("")}

    <footer class="foot">
      ${tip ? `<p class="foot__tip">📱 ${tip}</p>` : ""}
      <p>이 앱은 이름이나 연락처 같은 정보를 전혀 모으지 않아요. 모은 별은 이 기기에만 저장돼요.</p>
      <p>지구·달 사진: NASA (퍼블릭 도메인)</p>
    </footer>`;

  root.append(page);
  return { unmount: () => page.remove() };
}

/** 묶음 화면: 그 묶음의 레슨 카드만. 없는 묶음이면 null 을 돌려 홈으로 보낸다 */
export function renderGroup(root, id) {
  const subject = SUBJECTS.find((s) => s.categories?.some((c) => c.id === id));
  const group = subject && subjectGroups(subject).find((g) => g.id === id);
  if (!group) return null;
  const next = firstUnfinished(group.lessons);
  const page = document.createElement("div");
  page.className = "home";

  page.innerHTML = `
    <header class="app-bar">
      <a class="back" href="#/" aria-label="처음 화면으로 돌아가기"><span aria-hidden="true">←</span> 처음으로</a>
      ${starChip()}
    </header>

    <section class="subject" aria-labelledby="group-title">
      <div class="subject__head">
        <h1 id="group-title" class="group-title"><span aria-hidden="true">${subject.icon}</span> ${group.title}</h1>
        <p>탐험 ${group.lessons.length}개</p>
      </div>
      <div class="lesson-list">${group.lessons.map((lesson) => renderCard(lesson, lesson === next)).join("")}</div>
    </section>`;

  root.append(page);
  return { title: group.title, unmount: () => page.remove() };
}
