import type { Runaway } from "../sim/living/runaway";
import { WORD_GARDEN } from "../content/data/garden";
import { gameStorage } from "./storage";
import { rememberBook, saveReview } from "./garden-book";
import { bridgeSender, createLearningQueue, recallEvent, typedWordEvent,
  type MatchWord, type IcLearningEvent } from "./learning";

// One sense per semantic group, usable without the portal or a second language pack.
export const meanings: Record<string,string> = {
  cat:"mèo",dog:"chó",fox:"cáo",wolf:"sói",bear:"gấu",fish:"cá",bird:"chim",horse:"ngựa",lion:"sư tử",snake:"rắn",tiger:"hổ",
  red:"đỏ",blue:"xanh dương",green:"xanh lá",yellow:"vàng",black:"đen",white:"trắng",pink:"hồng",orange:"màu cam",
  purple:"tím",silver:"màu bạc",gold:"vàng óng",hide:"ẩn nấp",climb:"leo trèo",fall:"rơi",break:"làm vỡ",sing:"hát",
  whisper:"thì thầm",dance:"khiêu vũ",spin:"xoay tròn",jump:"nhảy lên",run:"chạy",grow:"lớn lên",
  brave:"dũng cảm",fast:"nhanh",slow:"chậm",calm:"bình tĩnh",shy:"nhút nhát",strong:"mạnh mẽ",proud:"tự hào",
  quick:"nhanh nhẹn",light:"nhẹ",heavy:"nặng",cold:"lạnh",wind:"gió",fire:"lửa",water:"nước",rain:"mưa",snow:"tuyết",
  storm:"bão",ice:"nước đá",cloud:"mây",sun:"mặt trời",moon:"mặt trăng",tree:"cây",
};

export function runawayLearning(send?: (e: IcLearningEvent) => void, save = rememberBook) {
  const bridge = send ? null : bridgeSender();
  const queue = createLearningQueue(send ?? bridge!.send);
  const words = new Map<string,MatchWord>();
  const escaped = new Set<string>();
  let start = 0, dirty = false, pendingReview = false;
  function consume(s: Runaway) {
    for (const e of s.events) {
      if (e.type === "struggle") start = s.tick;
      if (e.type !== "catch" && e.type !== "miss") continue;
      const text = e.word;
      const word: MatchWord = words.get(text) ?? { wordId:text, text, isNew:false, wasDue:false, wave:0,
        count:0, errors:0, sloppy:false, hintUsed:false };
      word.seenAt = Date.now();
      if (e.type === "miss") {
        word.missedAt = word.seenAt;
        word.errors++;
        word.sloppy = true;
        if (e.reason === "escape") escaped.add(text);
      } else word.count++;
      // First scored attempt only (§17). Keep every later mistake in the local book.
      if (!words.has(text)) {
        const keyTicks = e.type === "miss" && e.reason === "escape" ? 0 : s.tick-start;
        queue.push(typedWordEvent({ type:"word-complete", tick:s.tick, seat:0, word:words.size, wordId:text, text,
          grade:word.errors ? "sloppy" : "perfect", errors:word.errors, keyTicks, responseMs:keyTicks*1000/60,
          activity:"typing-skill", scored:true, hintUsed:false, channel:"typing" },new Date().toISOString()));
      }
      words.set(text,word);
      dirty = true;
    }
  }
  function flush() {
    if (pendingReview) pendingReview = !saveReview([], gameStorage);
    if (!dirty) return;
    const all = [...words.values()];
    const saved = save(all.map(w => ({ wordId:w.text, text:w.text, vi:meanings[w.text],
      kind:w.errors ? "mistyped" : "new" })), all);
    // The journal already queued the attempt. Retry without counting it twice.
    dirty = !saved && save !== rememberBook;
    if (!saved && save === rememberBook) pendingReview = true;
  }
  return {
    words, escaped, consume, flush,
    three() {
      const errors = [...words.values()].filter(w => w.errors).map(w => w.text);
      return [...new Set([...escaped,...errors,...words.keys()])].slice(0,3);
    },
    review(text: string, answer: string, responseMs: number) {
      flush();
      // On a timestamp tie a mistake wins. This review follows the escape.
      const at = Math.max(Date.now(), (words.get(text)?.missedAt ?? 0) + 1), correct = text === answer;
      const saved = saveReview([{wordId:text,text,vi:meanings[text]!,missed:!correct,wrote:correct,
        last:at,due:correct ? at+WORD_GARDEN.reviewMs : 0}],gameStorage);
      // saveReview now owns the queued match and the newer answer. Replaying
      // the old escape here would turn a correct review back into a mistake.
      if (save === rememberBook) dirty = false;
      pendingReview = !saved;
      queue.push(recallEvent({ text,wordId:text },correct,{ activity:"review-card",hintUsed:true,
        responseMs,userAnswer:answer,occurredAt:new Date(at).toISOString() }));
      return saved;
    },
    dispose() { flush(); bridge?.dispose(); },
  };
}
