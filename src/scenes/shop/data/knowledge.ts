import { shuffle } from "../../utils";

export interface KnowledgeItem {
  text: string;
  isCorrect: boolean;
}

export const correctKnowledge: KnowledgeItem[] = [
  { text: "脊柱侧弯的手术矫正不需要追求完成直的脊柱", isCorrect: true },
  { text: "脊柱侧弯可以拍片，多拍并不会得恶性疾病", isCorrect: true },
  { text: "脊柱侧弯不只影响外观，可能会导致心肺受压等问题", isCorrect: true },
  { text: "遗传因素有可能影响脊柱侧弯", isCorrect: true },
];


export const wrongKnowledge: KnowledgeItem[] = [
  { text: "脊柱侧弯只是坐姿、站姿还有睡姿不正确造成的", isCorrect: false },
  { text: "孩子挺肚子、撅屁股就是骨盆前倾了", isCorrect: false },
  { text: "长期佩戴带背背佳可以改善脊柱侧弯", isCorrect: false },
  { text: "脊柱侧弯只影响外观，不影响治疗", isCorrect: false },
  // { text: "脊柱侧弯是由于遗传因素导致的", isCorrect: false },
];


