import { NOTES, stringLength } from "../../../shared/sound.js";

export default {
  stageLabel: "나무 상자에 걸린 줄을 튕기면 줄이 떨리고, 소리가 물결처럼 공기 속으로 퍼져 나가는 3D 화면. 실제 소리도 나요.",
  badge: "한 줄 기타 실험실",
  hint: "오른쪽 위 버튼으로 줄을 튕겨 보세요 🔈 아래 막대로 줄 길이를 바꾸면 소리 높이가 달라져요.",
  loading: "줄을 조이는 중…",
  slider: {
    label: "줄 길이",
    min: 0,
    max: NOTES.length - 1,
    step: 1,
    value: 0,
    pause: false, // 음을 바꿔도 떨리던 줄은 계속 떨린다
    fixedValue: true,
    format: (v) => {
      const note = NOTES[Math.round(v)];
      return `${note.name}\n${Math.round(stringLength(note.hz))}cm`;
    },
  },

  missions: [
    { id: "loud-soft", text: "살살, 세게 튕겨서 소리 크기 비교하기" },
    { id: "high", text: "줄을 가장 짧게 해서 높은 도 소리 내기" },
    { id: "low", text: "줄을 가장 길게 해서 낮은 도 소리 내기" },
  ],

  principle: {
    lead: "소리는 물체가 <strong>떨려서</strong> 생겨요. 줄을 튕기면 줄이 빠르게 떨리고, 그 떨림이 <strong>공기</strong>를 타고 우리 귀까지 전해져요.",
    points: [
      "줄을 <strong>세게</strong> 튕기면 줄이 크게 떨려서 <strong>큰 소리</strong>가, 살살 튕기면 작게 떨려서 <strong>작은 소리</strong>가 나요. 이것을 소리의 <strong>세기</strong>라고 해요.",
      "떨리는 줄이 <strong>짧을수록</strong> 더 빠르게 떨려서 <strong>높은 소리</strong>가 나요. 줄이 길면 느리게 떨려서 낮은 소리가 나요. 이것을 소리의 <strong>높낮이</strong>라고 해요.",
      "높은 도는 낮은 도보다 1초에 두 배 많이 떨려요. 그래서 줄 길이도 절반이에요.",
    ],
    think:
      "생각해 보기 — 실로폰은 짧은 막대일수록 높은 소리가 나요. 팬파이프는 어느 관을 불어야 높은 소리가 날까요?",
    note: "실제 줄은 1초에 수백 번 떨려서 눈으로 따라가기 어려워요. 화면에서는 떨림을 아주 느리게 보여 줘요. 소리 물결의 간격은 실제처럼 높은 소리일수록 좁아요.",
  },

  narration: [
    "소리는 물체가 떨려서 생겨요.",
    "줄을 튕기면 줄이 떨리고, 그 떨림이 공기를 타고 퍼져서 우리 귀에 들려요.",
    "세게 튕기면 크게 떨려서 큰 소리가 나고, 살살 튕기면 작은 소리가 나요.",
    "떨리는 줄이 짧을수록 빠르게 떨려서 높은 소리가 나요.",
    "막대로 줄 길이를 바꾸고, 버튼으로 줄을 튕겨 보세요.",
  ],

  quiz: [
    {
      q: "소리는 어떻게 생길까요?",
      options: ["물체가 떨려서", "물체가 뜨거워져서", "물체가 빛나서"],
      answer: 0,
      explain: "물체가 떨리면 소리가 나요. 소리가 나는 물체에 손을 대면 떨림을 느낄 수 있어요.",
    },
    {
      q: "같은 줄로 더 높은 소리를 내려면 어떻게 할까요?",
      options: ["떨리는 줄을 길게 한다", "떨리는 줄을 짧게 한다", "줄을 살살 튕긴다"],
      answer: 1,
      explain: "떨리는 줄이 짧을수록 빠르게 떨려서 높은 소리가 나요.",
    },
    {
      q: "줄을 세게 튕기면 무엇이 달라질까요?",
      options: ["소리가 높아진다", "소리가 커진다", "소리가 사라진다"],
      answer: 1,
      explain: "세게 튕기면 줄이 크게 떨려서 큰 소리가 나요. 소리의 높이는 그대로예요.",
    },
  ],
};
