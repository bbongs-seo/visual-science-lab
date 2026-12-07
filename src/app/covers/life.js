/* 「생명과 우리 몸」 묶음 레슨들의 카드 표지 (SVG). 묶음 카드 표지는 묶음 안 첫 레슨의 표지를 쓴다.
   표지 하나가 길어서 표지마다 파일(life-<접두어>.js + 같은 이름의 css)을 따로 두고 여기서 모은다 */

import { dino } from "./life-dino.js";
import { sprout } from "./life-spr.js";
import { heart } from "./life-hrt.js";
import { abyss } from "./life-aby.js";
import { bones } from "./life-bon.js";
import { digest } from "./life-dig.js";
import { eye } from "./life-eye.js";
import { reflex } from "./life-rfx.js";

export const covers = { dino, sprout, heart, abyss, bones, digest, eye, reflex };
