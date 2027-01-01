/**
 * Recorded and pending sound hooks (canon §22, D26, Q6):
 * the sound-id catalogue as canon §22 cards (purpose, the 4-part shape
 * prepare / attack / body / tail, size by the action's size, length, bus,
 * priority). Wave-card and realm ids use recorded Firefly components (558/582);
 * UX8 keys use recorded components too (586). xa78 reuses these libraries for
 * the 620 backlog and legacy sword hooks; unmatched ids remain silent.
 * Real sounds come at
 * M0b from recorded CC0 or Audio Lab through the owner's blind listening
 * board, written up in docs/audio/SOUND_LIST.md; never synthesized (no
 * OscillatorNode, createOscillator or any other source here, no import of
 * kit/feedback/audio-cues or kit/audio/dragon-voice: tests/boundary.test.ts,
 * tests/audio/**). ~55 ids in the canon's groups: keys 4, Kiếm 8, Thổ thể 8
 * (M1), beasts by class 14, Vương 6, tide 2, formation 4, UI 4, Tĩnh Tu 5.
 * Owner: Lane 6.
 */
import { componentCard } from "./skill-library";
import type { AUDIO } from "../content/rules";

export type AudioBus = (typeof AUDIO.buses)[number];

/** Size by the action's size (canon §22: a swarm is small; the Vương, an ultimate, Lôi Kiếp are huge). */
export type SoundSize = "tiny" | "small" | "medium" | "large" | "huge";

/** The milestone a sound belongs to (M0a lists them all, silent). */
export type SoundMilestone = "M0a" | "M1" | "Tĩnh Tu";

export interface SoundShape {
  /** Chuẩn bị, phát, thân, đuôi vang (canon §22, Q6). */
  readonly prepare: string;
  readonly attack: string;
  readonly body: string;
  readonly tail: string;
}

export interface SoundCard {
  readonly id: string;
  readonly purpose: string;
  readonly shape: SoundShape;
  readonly size: SoundSize;
  readonly lengthMs: number;
  readonly bus: AudioBus;
  /** 1 highest (canon §22: own pronunciation → warnings, Trận Lực < 30 % → keys → own skills → allies, impacts → swarm, ambience). */
  readonly priority: 1 | 2 | 3 | 4 | 5 | 6;
  readonly milestone: SoundMilestone;
  readonly silent: boolean;
  readonly files?: readonly string[];
  /** Shorter word-completion pool for sustained fast typing (UX8). */
  readonly shortFiles?: readonly string[];
  readonly shortLengthMs?: number;
  /** UI files use −20 LUFS-M; grade/backlash files carry T5 levels. */
  readonly gainDb?: number;
  /** Playback-rate range (default 0.97–1.03); voices keep a narrower 0.98–1.02. */
  readonly pitch?: readonly [number, number];
}

const card = (id: string, purpose: string, shape: [string, string, string, string], size: SoundSize, lengthMs: number, bus: AudioBus, priority: SoundCard["priority"], milestone: SoundMilestone = "M0a", silent = true, gainDb = 0): SoundCard => ({
  id,
  purpose,
  shape: { prepare: shape[0], attack: shape[1], body: shape[2], tail: shape[3] },
  size,
  lengthMs,
  bus,
  priority,
  milestone,
  silent,
  ...(!silent ? { files: [1, 2, 3, 4].map(n => `/assets/immortality-cultivation/audio/sfx/cards/${id}-${n}.ogg`), gainDb } : {}),
});

const REALM_DEFS: Readonly<Record<string, [string, [string, string, string, string], SoundSize, number, AudioBus, SoundCard["priority"], number]>> = {
  "talisman-drop-mortal": ["Phù Phàm rơi", ["lụa chuyển", "ngọc chạm", "dây đàn gảy", "ngân nhẹ"], "small", 660, "world", 5, -6],
  "talisman-drop-spirit": ["Phù Linh rơi", ["lụa chuyển", "ngọc ngân", "dây đàn và chuông", "hào quang tan"], "medium", 820, "world", 4, -3],
  "talisman-drop-heaven": ["Phù Thiên rơi", ["lụa chuyển", "chuông ngọc sáng", "chuông lớn và đàn nhiều lớp", "ngân trời xa"], "large", 960, "world", 3, 0],
  "talisman-pickup": ["Phù vào túi", ["—", "ngọc chạm lụa", "dây đàn ấm", "ngân tắt"], "tiny", 460, "ui", 3, -6],
  "talisman-pouch-full": ["Túi phù đầy hoặc bị chặn", ["—", "bút chạm giấy", "dây trầm ngắn", "tắt êm"], "tiny", 360, "ui", 3, -8],
  "realm-open": ["Dừng trận, mở cuộn Ngộ Đạo Cảnh", ["lụa giãn", "cuộn giấy mở", "đàn và chuông ngọc", "gió trời ngân"], "large", 1140, "ui", 2, -2],
  "realm-close": ["Cuộn giấy khép, trận tiếp tục", ["lụa chuyển", "cuộn giấy khép", "dây đàn hạ", "gió giấy tan"], "small", 750, "ui", 2, -4],
  "scribe-voice": ["Thư Linh ngân không lời bằng chuông và cổ cầm", ["dây đàn rung", "chuông ấm", "ngân trầm hiền", "dư âm trời"], "small", 1140, "ui", 2, -8],
  "trial-key": ["Phím đúng trong thử thách", ["—", "bút chạm giấy", "dây đàn mảnh", "tắt ngắn"], "tiny", 110, "typing", 3, -8],
  "trial-error": ["Phím sai trong thử thách", ["—", "nét bút khựng", "dây đàn trầm", "tắt êm"], "tiny", 210, "typing", 3, -11],
  "trial-tick": ["Nhắc mười giây cuối", ["—", "ngọc chạm nhẹ", "dây đàn đơn", "tắt ngắn"], "tiny", 180, "ui", 2, -10],
  "grade-heaven": ["Hạng Heaven-Sent", ["dây đàn dâng", "đại chuông sáng", "chuông ngọc và hợp âm", "vọng trời dài"], "huge", 1540, "ui", 2, 0],
  "grade-mastery": ["Hạng Mastery", ["dây đàn dâng", "chuông sáng", "hợp âm ngọc", "ngân dài"], "large", 1140, "ui", 2, 0],
  "grade-adept": ["Hạng Adept", ["—", "chuông ngọc", "dây đàn ấm", "ngân vừa"], "medium", 750, "ui", 2, 0],
  "grade-novice": ["Hạng Novice", ["—", "dây đàn gảy", "ngọc ngân ấm", "đuôi mềm"], "small", 460, "ui", 2, 0],
  "backlash": ["Tẩu Hỏa, khí lực đứt nhịp", ["khí chùng", "ấn rạn", "chiêng và dây trầm rền", "ngân đứt tan"], "large", 960, "ui", 2, 0],
  "talisman-seal": ["Phù bị niêm", ["giấy căng", "ấn son chạm", "pháp ấn khép", "ngân tắt"], "small", 570, "self", 3, -5],
  "talisman-burn": ["Phù tan", ["giấy rung", "ấn vỡ", "lụa và ánh ngọc tản", "ngân tan"], "small", 750, "self", 3, -5],
};

/** Realm recordings have their own directory and variant count; keep card() unchanged. */
const realm = (id: string, count: 3 | 4): SoundCard => {
  const [purpose, shape, size, lengthMs, bus, priority, gainDb] = REALM_DEFS[id]!;
  return { id, purpose, shape: { prepare: shape[0], attack: shape[1], body: shape[2], tail: shape[3] },
    size, lengthMs, bus, priority, gainDb, milestone: "M0a", silent: false,
    files: Array.from({ length: count }, (_, n) => `/assets/immortality-cultivation/audio/sfx/realm/${id}-${n + 1}.ogg`) };
};

/** Keys share card semantics but keep their recordings and short tails in keys/. */
const key = (id: string, shape: [string, string, string, string], lengthMs: number, gainDb: number): SoundCard => ({
  id, purpose: { "key-letter": "Phím chữ đúng trên Bàn Quyết", "key-wrong": "Phím sai", "key-lock": "Phím đầu khóa một ô", "key-word": "Chữ cuối: từ thành nét thư pháp" }[id]!,
  shape: { prepare: shape[0], attack: shape[1], body: shape[2], tail: shape[3] },
  size: id === "key-word" ? "small" : "tiny", lengthMs, gainDb, bus: "typing", priority: 3, milestone: "M0a", silent: false,
  files: [1, 2, 3, 4].map(n => `/assets/immortality-cultivation/audio/sfx/keys/${id}-${n}.ogg`),
  ...(id === "key-word" ? { shortLengthMs: 220, shortFiles: [1, 2, 3, 4].map(n => `/assets/immortality-cultivation/audio/sfx/keys/key-word-short-${n}.ogg`) } : {}),
});

/** Other legacy M0a ids stay silent; recorded cards, realm and keys are audible. */
const BASE_SOUNDS: readonly SoundCard[] = [
  // Leave room for the slowest pitch and Vorbis decoder padding in the UX8 time caps.
  key("key-letter", ["—", "gõ gỗ khô", "nét bút và dây đàn mảnh", "đuôi thấp rất ngắn"], 100, -12),
  key("key-wrong", ["—", "gõ sơn mài trầm", "tiếng gỗ tắt nhanh", "đuôi thấp tắt êm"], 80, -6),
  key("key-lock", ["—", "chạm mộc", "rung dây ngắn", "đuôi thấp"], 150, -10),
  key("key-word", ["hít khí ngắn", "nét bút quét", "vệt khí bay", "đuôi vang thấp"], 390, -10),
  // Kiếm (8).
  card("kiem-auto", "Phi Kiếm (đánh nền)", ["rút kiếm khẽ", "vút", "kiếm xé gió", "đuôi gió ngắn"], "small", 380, "self", 4),
  card("kiem-volley", "Ngự Kiếm Quyết: băng 3 kiếm", ["ngân kim loại", "ba tiếng vút nối nhau", "kiếm lượn", "đuôi hẻm núi"], "medium", 900, "self", 4),
  card("kiem-line", "Nhất Tuyến Xuyên Vân", ["tụ khí", "phóng thẳng", "xé dài theo tuyến", "vọng hẻm núi"], "medium", 1100, "self", 4),
  card("kiem-ward", "Hồi Kiếm Hộ Thân: vòng hộ thân", ["kiếm xoay", "khóa vòng", "ngân đều", "tắt êm"], "medium", 900, "self", 4),
  card("kiem-ward-block", "Hộ thân đỡ một đòn", ["—", "va kim loại dày", "ngân rền", "đuôi vang vừa"], "medium", 700, "self", 4),
  card("kiem-dash", "Lưu Quang Bộ", ["dồn chân", "lướt", "vệt gió", "đuôi ngắn"], "small", 450, "self", 4),
  card("kiem-zone", "Lạc Kiếm Trận: vùng kiếm rơi", ["kiếm bay lên", "mưa kiếm cắm đất", "nhịp kiếm rơi", "đuôi đất vọng"], "large", 5000, "self", 4),
  card("kiem-ultimate", "Thiên Hà Kiếm Vũ: vạn kiếm", ["vạn kiếm ngân dần", "ba loạt rơi", "kiếm trút như mưa", "vọng hẻm núi dài"], "huge", 2600, "self", 4),
  // Thổ thể (8, M1).
  card("tho-auto", "Trấn Quyền (đánh nền)", ["co tay", "quyền nện", "đất rung nhẹ", "đuôi thấp"], "small", 400, "self", 4, "M1"),
  card("tho-cone", "Chấn Địa Quyền", ["dồn lực", "đấm nón", "đất vỡ", "đuôi đất"], "medium", 700, "self", 4, "M1"),
  card("tho-palm", "Phá Sơn Chưởng", ["gồng 0,4 s", "chưởng nặng", "đá nứt", "vọng sâu"], "large", 1000, "self", 4, "M1"),
  card("tho-guard", "Kim Cương Thân", ["hít sâu", "thân hóa đá", "rền thấp", "tắt dần"], "medium", 900, "self", 4, "M1"),
  card("tho-wall", "Thạch Bích dựng tường", ["đất chuyển", "tường trồi", "đá kết", "bụi lắng"], "large", 1200, "self", 4, "M1"),
  card("tho-wall-break", "Thạch Bích vỡ", ["nứt", "sụp", "đá lăn", "bụi"], "large", 1000, "self", 4, "M1"),
  card("tho-ultimate", "Sơn Hà Trấn", ["núi rền", "nện đất r 7 m", "sóng đất lan", "vọng hẻm núi dài"], "huge", 2400, "self", 4, "M1"),
  card("tho-taunt", "Điểm khiêu khích", ["—", "gõ đá", "ngân thấp", "ngắn"], "small", 500, "self", 4, "M1"),
  // Beasts by class (14).
  card("tide-swarm", "Lớp nền triều bầy theo mật độ (xa, gần, sát)", ["—", "—", "bầy rì rào", "lặp liền"], "medium", 4000, "enemies", 6),
  card("death-chain", "Chuỗi tan khói của nhiều thú chết gần nhau", ["—", "khói mực tan", "chuỗi xì khói", "đuôi gió"], "small", 600, "enemies", 6),
  card("beast-hit-small", "Thú nhỏ trúng đòn", ["—", "vệt mực chém", "rách gió", "ngắn"], "tiny", 200, "world", 5),
  card("beast-hit-medium", "Thú vừa trúng đòn", ["—", "va thịt dày", "gầm ngắn", "đuôi thấp"], "small", 350, "world", 5),
  card("beast-death-small", "Thú nhỏ tan khói", ["—", "khói phụt", "tan", "đuôi gió"], "small", 500, "enemies", 6),
  card("beast-death-medium", "Thú vừa tan khói", ["rên", "đổ", "khói mực bốc", "vọng"], "medium", 900, "enemies", 5),
  card("lang-howl", "Phong Lang hú", ["hít", "hú", "vọng núi", "đuôi dài"], "medium", 1400, "enemies", 5),
  card("lang-bite", "Sói cắn mép Trận Tâm", ["—", "cắn", "giằng", "ngắn"], "small", 400, "enemies", 5),
  card("nha-dive", "Hỏa Nha bổ nhào", ["kêu cao", "lao xuống", "cánh xé gió", "chạm đất"], "medium", 900, "enemies", 5),
  card("vien-throw", "Nham Viên ném đá", ["gầm gồng", "quăng", "đá bay", "đá vỡ"], "medium", 1200, "enemies", 5),
  card("tru-ram", "Thiết Giáp Trư húc", ["cào đất", "lao", "giáp nện", "đất rung"], "large", 1300, "enemies", 5),
  card("tru-capture", "Thiết Giáp Trư chiếm nhãn", ["—", "đè nhãn", "rền", "tắt"], "medium", 1000, "enemies", 2),
  card("elite-aura", "Tinh anh lộ diện", ["—", "khí ngân", "rung nền", "ngắn"], "small", 800, "enemies", 5),
  card("general-howl", "Lang Đầu Đàn Tru Đàn", ["hít sâu", "tru dài", "đàn đáp", "vọng hẻm núi"], "large", 2000, "warnings", 2),
  // Thú Vương (6).
  card("vuong-roar", "Thiết Bối Lang Vương gầm chuyển pha", ["hít rền", "gầm", "núi rung", "vọng rất dài"], "huge", 2500, "warnings", 2),
  card("vuong-voxe", "Vồ Xé (nón 6 m)", ["gồng vuốt", "vồ", "xé", "đuôi đất"], "large", 1200, "enemies", 2),
  card("vuong-charge", "Thiết Bối Xung: nạp và húc", ["cào đất dài", "lao", "giáp sắt nện", "đất vỡ vọng"], "huge", 2200, "warnings", 2),
  card("vuong-pillar", "Vương đâm Trận Trụ", ["—", "đá sắt va", "đá nứt", "vọng"], "huge", 1500, "world", 2),
  card("vuong-call", "Gọi Đàn", ["hít", "tru gọi", "đàn đáp xa", "vọng"], "large", 1800, "warnings", 2),
  card("vuong-fall", "Thú Vương ngã", ["rên dài", "đổ", "khói mực bốc", "lặng"], "huge", 3000, "world", 2),
  // Tide (2).
  card("wave-warning", "Báo đợt (5 s)", ["trống xa", "trống dồn", "tiếng cổng", "đuôi trống"], "medium", 1600, "warnings", 2),
  card("wave-end", "Hết đợt", ["—", "chiêng nhỏ", "ngân", "đuôi dài êm"], "medium", 1800, "ui", 5),
  // Formation (4).
  card("heart-hit", "Trận Tâm bị cắn, mất Trận Lực", ["—", "đá rung", "ngân trận", "ngắn"], "small", 400, "formation", 5),
  card("heart-low", "Trận Lực dưới 30 %", ["—", "trận rền", "nhịp cảnh báo", "lặp thưa"], "medium", 1500, "warnings", 2),
  card("node-off", "Tâm nhãn tắt (bị chiếm)", ["—", "trận vỡ nhịp", "rè", "tắt"], "medium", 900, "formation", 2),
  card("node-on", "Tâm nhãn sáng lại; Linh Dịch", ["—", "trận ngân", "sáng dần", "đuôi êm"], "medium", 1000, "formation", 4),
  // UI (4).
  card("ui-buy", "Mua, đặt, nâng cơ quan, đan phù", ["—", "gỗ chạm", "ngân nhỏ", "ngắn"], "tiny", 300, "ui", 5),
  card("ui-sell", "Bán cơ quan", ["—", "gỗ trượt", "ngắn", "—"], "tiny", 250, "ui", 5),
  card("ui-reject", "Lệnh bị từ chối", ["—", "gõ gỗ trầm", "ngắn", "—"], "tiny", 200, "ui", 5),
  card("ui-panel", "Mở, đóng bảng (cửa hàng, menu)", ["—", "giấy lật", "ngắn", "—"], "tiny", 250, "ui", 5),
  // Wave cards: reusable paper / jade / shimmer and elemental components, never synthesis.
  card("card-reveal-common", "Lộ bộ thẻ bậc Thường", ["giấy chuyển", "mép thẻ lật", "giấy lướt", "gió giấy tắt êm"], "small", 580, "ui", 5, "M0a", false, -6),
  card("card-reveal-rare", "Lộ bộ thẻ có bậc Hiếm", ["giấy chuyển", "mép thẻ lật", "ngọc ngân sáng", "hào quang tan"], "small", 900, "ui", 5, "M0a", false, -4),
  card("card-reveal-legendary", "Lộ bộ thẻ có bậc Huyền", ["giấy chuyển", "mép thẻ lật", "ngọc vàng ngân nhiều lớp", "hào quang ngân xa"], "medium", 1150, "ui", 4, "M0a", false, -2),
  card("card-pick", "Nhận thẻ đã gõ đúng", ["—", "ngọc chạm", "khí sáng nhập thẻ", "ngân tắt êm"], "small", 700, "ui", 4, "M0a", false, -5),
  card("card-renew", "Đổi bộ ba thẻ", ["giấy cuộn", "lật giấy", "khí sáng đảo chiều", "ngân tan"], "small", 750, "ui", 5, "M0a", false, -6),
  card("card-pass", "Bỏ qua lượt thẻ", ["—", "cuộn giấy đóng", "giấy trượt xa", "gió giấy tắt"], "tiny", 400, "ui", 5, "M0a", false, -10),
  card("proc-burn", "Hỏa Mặc bén lửa trên đích", ["—", "lửa bén sắc", "than cháy rít", "tàn lửa sáng tan"], "small", 460, "self", 5, "M0a", false, -10),
  card("proc-chain", "Lôi Khí nhảy qua đích", ["—", "sét nứt", "điện xé nhánh", "tia điện ngân tan"], "small", 460, "self", 5, "M0a", false, -10),
  card("proc-shield", "Khiên thẻ kết thành", ["khí tụ", "vòng hộ thân khép", "khiên ngân", "ánh kim tan"], "small", 460, "self", 5, "M0a", false, -10),
  card("proc-heal", "Thẻ hồi Sinh lực", ["—", "linh dịch nhập thân", "khí ấm dâng", "đốm sáng tan"], "small", 460, "self", 5, "M0a", false, -12),
  // 620: event contracts only; no files or synthesized substitutes.
  card("still-mind-layer-1", "Tĩnh Tâm Hộ Thể lên tầng 1", ["khí tụ mảnh", "ngọc kết vòng", "ngân ấm một lớp", "ánh ngọc tan"], "small", 500, "self", 4, "M0a", true),
  card("still-mind-layer-2", "Tĩnh Tâm Hộ Thể lên tầng 2", ["khí tụ", "ngọc kết vòng kép", "ngân ấm dày hơn", "ánh ngọc lan tan"], "medium", 600, "self", 4, "M0a", true),
  card("still-mind-layer-3", "Tĩnh Tâm Hộ Thể lên tầng 3", ["khí dâng", "ba vòng ngọc khép", "hợp âm ngọc sáng", "hào quang ngân tan"], "medium", 700, "self", 4, "M0a", true),
  card("still-mind-lost", "Tĩnh Tâm Hộ Thể mất tầng", ["khí chùng", "vòng ngọc mở", "ngân hạ mảnh", "khí tan êm"], "small", 400, "self", 4, "M0a", true),
  card("still-mind-pulse", "Tĩnh Tâm Hộ Thể đẩy bầy", ["vòng khí nén", "ngọc ngân lan tròn", "sóng khí mở rộng", "vọng sáng tan"], "medium", 600, "self", 4, "M0a", true),
  card("slot-unlocked", "Mở ô kỹ năng", ["ấn ngọc rung", "khóa ấn mở", "dây đàn dâng sáng", "ngân đón ô mới"], "medium", 700, "ui", 4, "M0a", true),
  card("slot-upgraded", "Nâng bậc ô kỹ năng", ["nét ấn tụ", "ngọc khắc thêm nét", "hợp âm nâng bậc", "ngân sáng tắt êm"], "small", 600, "ui", 4, "M0a", true),
  card("slot-maxed", "Các ô kỹ năng đã đầy bậc", ["ấn ngọc rung", "ấn khép trọn", "hợp âm ổn định", "ngân ấm ngắn"], "small", 450, "ui", 4, "M0a", true),
  card("trial-backspace", "Sửa nét bằng Backspace trong thử thách", ["—", "bút lùi trên giấy", "sợi giấy lướt mảnh", "tắt êm rất ngắn"], "tiny", 100, "typing", 3, "M0a", true),
  card("trial-submit", "Nộp một mục thử thách", ["nét bút khép", "chấm mực xác nhận", "dây đàn ngọc mảnh", "ngân ngắn êm"], "tiny", 250, "typing", 3, "M0a", true),
  card("proc-echo-thread", "Thẻ Echo Thread phát đòn vọng", ["dây khí kéo", "kiếm vọng nối nhịp", "ngân kim mảnh", "vệt kiếm tan"], "small", 450, "self", 5, "M0a", true),
  card("proc-scholars-echo", "Thẻ Scholar's Echo phát kiếm phụ", ["nét chữ tụ", "kiếm phụ rời nét", "ngân ngọc mảnh", "ánh chữ tan"], "small", 450, "self", 5, "M0a", true),
  card("proc-grand-lexicon", "Thẻ Grand Lexicon mở sóng chữ", ["chữ tụ thành vòng", "sóng thư pháp mở", "hợp âm ngọc lan rộng", "vọng chữ sáng tan"], "medium", 700, "self", 5, "M0a", true),
  card("proc-shatter-armor", "Thẻ Shatter Armor làm rạn giáp", ["—", "giáp rạn sắc", "kim loại rung tách lớp", "ngân kim tan"], "small", 400, "self", 5, "M0a", true),
  card("proc-scribes-blessing", "Thẻ Scribe's Blessing hồi Sinh lực", ["nét chữ tụ", "linh dịch nhập thân", "khí ngọc ấm dâng", "ánh chữ ngân tan"], "small", 460, "self", 5, "M0a", true),
  realm("talisman-drop-mortal", 3), realm("talisman-drop-spirit", 3), realm("talisman-drop-heaven", 3),
  realm("talisman-pickup", 3), realm("talisman-pouch-full", 3), realm("realm-open", 3), realm("realm-close", 3),
  realm("scribe-voice", 3), realm("trial-key", 4), realm("trial-error", 3), realm("trial-tick", 3),
  realm("grade-heaven", 3), realm("grade-mastery", 3), realm("grade-adept", 3), realm("grade-novice", 3),
  realm("backlash", 3), realm("talisman-seal", 3), realm("talisman-burn", 3),
  // Tĩnh Tu (5, the trial page).
  card("tt-leaf", "Lá phù hiện trên mặt nước", ["—", "nước gợn", "lá trôi", "đuôi nước"], "small", 900, "ambience", 6, "Tĩnh Tu"),
  card("tt-minh", "Gõ xong một từ Minh", ["—", "chuông đá nhỏ", "ngân", "đuôi êm"], "small", 1200, "typing", 3, "Tĩnh Tu"),
  card("tt-thuong", "Gõ xong một từ Thường", ["—", "gõ mộc", "ngắn", "đuôi nước"], "tiny", 600, "typing", 3, "Tĩnh Tu"),
  card("tt-tam-ma", "Chọn nhầm Tâm ma", ["—", "nước đục", "trầm", "tắt"], "small", 700, "typing", 3, "Tĩnh Tu"),
  card("tt-enlighten", "Lĩnh ngộ (100 điểm)", ["khí tụ", "chuông ngân", "sáng dần", "vọng dài"], "large", 3000, "ui", 4, "Tĩnh Tu"),
];

/** A card by id (undefined when the catalogue has no such id). */
export function soundCard(id: string): SoundCard | undefined {
  return SOUNDS.find((entry) => entry.id === id) ?? backlogCard(id) ?? actionById.get(id) ?? menuById.get(id) ?? reviewById.get(id);
}




// xa25 generated: file library; absent runtime events stay pending in audio-backlog.
const BACKLOG_DEFS = {
  "foe-wolf-howl": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-howl-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-howl-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-howl-3.ogg"],"lengthMs":2400,"bus":"enemies","major":false},
  "foe-wolf-snarl": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-snarl-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-snarl-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-snarl-3.ogg"],"lengthMs":600,"bus":"enemies","major":false},
  "foe-wolf-bite": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-bite-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-bite-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-bite-3.ogg"],"lengthMs":400,"bus":"enemies","major":false},
  "foe-wolf-hurt": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-hurt-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-hurt-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-hurt-3.ogg"],"lengthMs":396,"bus":"enemies","major":false},
  "foe-wolf-death": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-death-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-death-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-death-3.ogg"],"lengthMs":1100,"bus":"enemies","major":false},
  "foe-boar-spawn": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-spawn-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-spawn-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-spawn-3.ogg"],"lengthMs":1198,"bus":"enemies","major":false},
  "foe-boar-charge": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-charge-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-charge-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-charge-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "foe-boar-ram": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-ram-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-ram-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-ram-3.ogg"],"lengthMs":450,"bus":"enemies","major":false},
  "foe-boar-hurt": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-hurt-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-hurt-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-hurt-3.ogg"],"lengthMs":400,"bus":"enemies","major":false},
  "foe-boar-death": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-death-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-death-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-death-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "foe-rat-spawn": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-spawn-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-spawn-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-spawn-3.ogg"],"lengthMs":1000,"bus":"enemies","major":false},
  "foe-rat-gnaw": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-gnaw-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-gnaw-3.ogg"],"lengthMs":376,"bus":"enemies","major":false},
  "foe-rat-hurt": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-hurt-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-hurt-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-hurt-3.ogg"],"lengthMs":400,"bus":"enemies","major":false},
  "foe-rat-death": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-death-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-death-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-death-3.ogg"],"lengthMs":886,"bus":"enemies","major":false},
  "foe-crow-cry": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-cry-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-cry-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-cry-3.ogg"],"lengthMs":599,"bus":"enemies","major":false},
  "foe-crow-dive": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-dive-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-dive-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-dive-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "foe-crow-dive-hit": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-dive-hit-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-dive-hit-3.ogg"],"lengthMs":282,"bus":"enemies","major":false},
  "foe-crow-hurt": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-hurt-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-hurt-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-hurt-3.ogg"],"lengthMs":400,"bus":"enemies","major":false},
  "foe-crow-death": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-death-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-death-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-death-3.ogg"],"lengthMs":1055,"bus":"enemies","major":false},
  "foe-ape-roar": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-roar-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-roar-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-roar-3.ogg"],"lengthMs":2000,"bus":"enemies","major":false},
  "foe-ape-throw": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-throw-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-throw-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-throw-3.ogg"],"lengthMs":528,"bus":"enemies","major":false},
  "foe-ape-rock-flight": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-rock-flight-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-rock-flight-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-rock-flight-3.ogg"],"lengthMs":700,"bus":"enemies","major":false},
  "foe-ape-rock-hit": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-rock-hit-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-rock-hit-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-rock-hit-3.ogg"],"lengthMs":450,"bus":"enemies","major":false},
  "foe-ape-hurt": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-hurt-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-hurt-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-hurt-3.ogg"],"lengthMs":400,"bus":"enemies","major":false},
  "foe-ape-death": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-death-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-death-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-death-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "foe-ink-dissolve": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-ink-dissolve-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ink-dissolve-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ink-dissolve-3.ogg"],"lengthMs":605,"bus":"enemies","major":false},
  "foe-dissolve-chain": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-dissolve-chain-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-dissolve-chain-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-dissolve-chain-3.ogg"],"lengthMs":1582,"bus":"enemies","major":false},
  "foe-roar-canyon-tail": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-roar-canyon-tail-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-roar-canyon-tail-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-roar-canyon-tail-3.ogg"],"lengthMs":1478,"bus":"enemies","major":false},
  "foe-telegraph-circle": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-telegraph-circle-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-telegraph-circle-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-telegraph-circle-3.ogg"],"lengthMs":1200,"bus":"warnings","major":false},
  "foe-telegraph-cone": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-telegraph-cone-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-telegraph-cone-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-telegraph-cone-3.ogg"],"lengthMs":1000,"bus":"warnings","major":false},
  "foe-telegraph-line": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-telegraph-line-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-telegraph-line-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-telegraph-line-3.ogg"],"lengthMs":1000,"bus":"warnings","major":false},
  "foe-telegraph-sting": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-telegraph-sting-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-telegraph-sting-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-telegraph-sting-3.ogg"],"lengthMs":600,"bus":"warnings","major":false},
  "foe-strike-circle": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-strike-circle-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-strike-circle-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-strike-circle-3.ogg"],"lengthMs":600,"bus":"enemies","major":false},
  "foe-strike-cone": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-strike-cone-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-strike-cone-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-strike-cone-3.ogg"],"lengthMs":500,"bus":"enemies","major":false},
  "foe-strike-line": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-strike-line-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-strike-line-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-strike-line-3.ogg"],"lengthMs":600,"bus":"enemies","major":false},
  "foe-attack-cancelled": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-attack-cancelled-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-attack-cancelled-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-attack-cancelled-3.ogg"],"lengthMs":600,"bus":"enemies","major":false},
  "foe-elite-reveal": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-reveal-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-reveal-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-reveal-3.ogg"],"lengthMs":1600,"bus":"enemies","major":false},
  "foe-elite-roar": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-roar-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-roar-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-roar-3.ogg"],"lengthMs":1800,"bus":"enemies","major":false},
  "foe-elite-hit": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-hit-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-hit-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-hit-3.ogg"],"lengthMs":400,"bus":"enemies","major":false},
  "foe-elite-armor-break": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-armor-break-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-armor-break-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-armor-break-3.ogg"],"lengthMs":103,"bus":"enemies","major":false},
  "foe-elite-stagger": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-stagger-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-stagger-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-stagger-3.ogg"],"lengthMs":900,"bus":"enemies","major":false},
  "foe-elite-death": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-death-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-death-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-death-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "foe-elite-seal-appear": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-seal-appear-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-seal-appear-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-seal-appear-3.ogg"],"lengthMs":1000,"bus":"enemies","major":false},
  "foe-elite-seal-break": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-seal-break-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-seal-break-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-seal-break-3.ogg"],"lengthMs":526,"bus":"enemies","major":false},
  "foe-captain-entrance": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-entrance-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-entrance-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-entrance-3.ogg"],"lengthMs":1600,"bus":"enemies","major":false},
  "foe-captain-howl": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-howl-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-howl-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-howl-3.ogg"],"lengthMs":2400,"bus":"enemies","major":false},
  "foe-captain-summon-arrive": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-summon-arrive-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-summon-arrive-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-summon-arrive-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "foe-captain-death": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-death-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-death-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-death-3.ogg"],"lengthMs":1500,"bus":"enemies","major":false},
  "foe-boss-entrance-roar": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-entrance-roar-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-entrance-roar-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-entrance-roar-3.ogg"],"lengthMs":2400,"bus":"warnings","major":true},
  "foe-boss-footstep": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-footstep-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-footstep-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-footstep-3.ogg"],"lengthMs":600,"bus":"enemies","major":false},
  "foe-boss-seal-appear": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-seal-appear-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-seal-appear-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-seal-appear-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "foe-boss-charge-launch": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-charge-launch-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-charge-launch-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-charge-launch-3.ogg"],"lengthMs":976,"bus":"enemies","major":false},
  "foe-boss-charge-impact": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-charge-impact-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-charge-impact-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-charge-impact-3.ogg"],"lengthMs":1600,"bus":"enemies","major":true},
  "foe-boss-rend-windup": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-rend-windup-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-rend-windup-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "foe-boss-rend-strike": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-rend-strike-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-rend-strike-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-rend-strike-3.ogg"],"lengthMs":900,"bus":"enemies","major":true},
  "foe-boss-pillar-crash": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-pillar-crash-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-pillar-crash-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-pillar-crash-3.ogg"],"lengthMs":2000,"bus":"enemies","major":false},
  "foe-boss-hit-heavy": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-hit-heavy-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-hit-heavy-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-hit-heavy-3.ogg"],"lengthMs":600,"bus":"enemies","major":false},
  "foe-boss-stagger": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-stagger-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-stagger-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-stagger-3.ogg"],"lengthMs":1600,"bus":"enemies","major":false},
  "foe-boss-phase-shockwave": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-phase-shockwave-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-phase-shockwave-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-phase-shockwave-3.ogg"],"lengthMs":1600,"bus":"warnings","major":true},
  "foe-boss-phase2-roar": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-phase2-roar-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-phase2-roar-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-phase2-roar-3.ogg"],"lengthMs":2400,"bus":"warnings","major":true},
  "foe-boss-phase3-frenzy": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-phase3-frenzy-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-phase3-frenzy-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-phase3-frenzy-3.ogg"],"lengthMs":2400,"bus":"warnings","major":true},
  "foe-boss-summon-howl": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-summon-howl-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-summon-howl-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-summon-howl-3.ogg"],"lengthMs":2000,"bus":"warnings","major":false},
  "foe-boss-death": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-death-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-death-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-death-3.ogg"],"lengthMs":3000,"bus":"enemies","major":true},
  "foe-boss-death-dissolve": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-death-dissolve-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-death-dissolve-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-death-dissolve-3.ogg"],"lengthMs":3000,"bus":"enemies","major":true},
  "foe-wolf-spawn": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-spawn-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-spawn-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-spawn-3.ogg"],"lengthMs":836,"bus":"enemies","major":false},
  "foe-crow-spawn": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-spawn-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-spawn-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-spawn-3.ogg"],"lengthMs":861,"bus":"enemies","major":false},
  "foe-ape-spawn": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-spawn-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-spawn-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-spawn-3.ogg"],"lengthMs":856,"bus":"enemies","major":false},
  "foe-boar-roar": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-roar-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-roar-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-roar-3.ogg"],"lengthMs":973,"bus":"enemies","major":false},
  "foe-wolf-hurt-heavy": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-hurt-heavy-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-wolf-hurt-heavy-3.ogg"],"lengthMs":450,"bus":"enemies","major":false},
  "foe-boar-hurt-heavy": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-hurt-heavy-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-hurt-heavy-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boar-hurt-heavy-3.ogg"],"lengthMs":352,"bus":"enemies","major":false},
  "foe-rat-hurt-heavy": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-hurt-heavy-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-hurt-heavy-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-rat-hurt-heavy-3.ogg"],"lengthMs":446,"bus":"enemies","major":false},
  "foe-crow-hurt-heavy": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-hurt-heavy-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-hurt-heavy-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-crow-hurt-heavy-3.ogg"],"lengthMs":450,"bus":"enemies","major":false},
  "foe-ape-hurt-heavy": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-hurt-heavy-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-hurt-heavy-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-ape-hurt-heavy-3.ogg"],"lengthMs":437,"bus":"enemies","major":false},
  "foe-elite-wolf-roar": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-wolf-roar-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-wolf-roar-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-wolf-roar-3.ogg"],"lengthMs":1800,"bus":"enemies","major":false},
  "foe-elite-crow-roar": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-crow-roar-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-crow-roar-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-crow-roar-3.ogg"],"lengthMs":1800,"bus":"enemies","major":false},
  "foe-elite-boar-roar": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-boar-roar-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-boar-roar-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-boar-roar-3.ogg"],"lengthMs":1687,"bus":"enemies","major":false},
  "foe-elite-ape-roar": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-ape-roar-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-ape-roar-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-ape-roar-3.ogg"],"lengthMs":1800,"bus":"enemies","major":false},
  "foe-elite-rat-roar": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-rat-roar-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-rat-roar-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-elite-rat-roar-3.ogg"],"lengthMs":1674,"bus":"enemies","major":false},
  "foe-captain-wolf-call": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-wolf-call-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-wolf-call-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-wolf-call-3.ogg"],"lengthMs":1733,"bus":"enemies","major":false},
  "foe-captain-crow-call": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-crow-call-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-crow-call-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-crow-call-3.ogg"],"lengthMs":1962,"bus":"enemies","major":false},
  "foe-captain-boar-call": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-boar-call-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-boar-call-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-boar-call-3.ogg"],"lengthMs":1941,"bus":"enemies","major":false},
  "foe-captain-ape-call": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-ape-call-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-ape-call-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-ape-call-3.ogg"],"lengthMs":1839,"bus":"enemies","major":false},
  "foe-captain-rat-call": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-rat-call-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-rat-call-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-captain-rat-call-3.ogg"],"lengthMs":1965,"bus":"enemies","major":false},
  "foe-boss-charge-launch-clean": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-charge-launch-clean-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-charge-launch-clean-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-charge-launch-clean-3.ogg"],"lengthMs":976,"bus":"enemies","major":false},
  "foe-boss-boar-king-bellow": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-boar-king-bellow-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-boar-king-bellow-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-boar-king-bellow-3.ogg"],"lengthMs":2935,"bus":"enemies","major":false},
  "foe-boss-boar-king-charge": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-boar-king-charge-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-boar-king-charge-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-boar-king-charge-3.ogg"],"lengthMs":1912,"bus":"enemies","major":false},
  "foe-boss-boar-king-death": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-boar-king-death-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-boar-king-death-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/foe-boss-boar-king-death-3.ogg"],"lengthMs":2992,"bus":"enemies","major":false},
  "mech-seal-net-bind": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/mech-seal-net-bind-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/mech-seal-net-bind-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/mech-seal-net-bind-3.ogg"],"lengthMs":1200,"bus":"formation","major":false},
  "mech-sword-stake-slice": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/mech-sword-stake-slice-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/mech-sword-stake-slice-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/mech-sword-stake-slice-3.ogg"],"lengthMs":1187,"bus":"formation","major":false},
  "mech-thunder-post-chain": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/mech-thunder-post-chain-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/mech-thunder-post-chain-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/mech-thunder-post-chain-3.ogg"],"lengthMs":1200,"bus":"formation","major":false},
  "meditation-enlighten": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/meditation-enlighten-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/meditation-enlighten-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/meditation-enlighten-3.ogg"],"lengthMs":2500,"bus":"ui","major":false},
  "meditation-heart-demon": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/meditation-heart-demon-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/meditation-heart-demon-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/meditation-heart-demon-3.ogg"],"lengthMs":1200,"bus":"ui","major":false},
  "meditation-leaf-arrive": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/meditation-leaf-arrive-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/meditation-leaf-arrive-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/meditation-leaf-arrive-3.ogg"],"lengthMs":1200,"bus":"ui","major":false},
  "meditation-water-loop": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/meditation-water-loop-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/meditation-water-loop-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/meditation-water-loop-3.ogg"],"lengthMs":4000,"bus":"ui","major":false},
  "reward-beast-core-drop": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/reward-beast-core-drop-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-beast-core-drop-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-beast-core-drop-3.ogg"],"lengthMs":1200,"bus":"ui","major":false},
  "reward-beast-core-pickup": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/reward-beast-core-pickup-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-beast-core-pickup-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-beast-core-pickup-3.ogg"],"lengthMs":1200,"bus":"ui","major":false},
  "reward-cultivation-fill": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/reward-cultivation-fill-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-cultivation-fill-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-cultivation-fill-3.ogg"],"lengthMs":1200,"bus":"ui","major":false},
  "reward-dao-fruit-reveal": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/reward-dao-fruit-reveal-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-dao-fruit-reveal-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-dao-fruit-reveal-3.ogg"],"lengthMs":2355,"bus":"ui","major":false},
  "reward-elixir-drop": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/reward-elixir-drop-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-elixir-drop-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-elixir-drop-3.ogg"],"lengthMs":1200,"bus":"ui","major":false},
  "reward-linh-sa-burst": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/reward-linh-sa-burst-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-linh-sa-burst-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-linh-sa-burst-3.ogg"],"lengthMs":1200,"bus":"ui","major":false},
  "reward-linh-sa-pickup": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/reward-linh-sa-pickup-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-linh-sa-pickup-3.ogg"],"lengthMs":897,"bus":"ui","major":false},
  "reward-rare-drop": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/reward-rare-drop-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-rare-drop-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-rare-drop-3.ogg"],"lengthMs":2373,"bus":"ui","major":false},
  "reward-star-award": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/reward-star-award-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-star-award-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-star-award-3.ogg"],"lengthMs":1200,"bus":"ui","major":false},
  "reward-tally-tick": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/reward-tally-tick-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-tally-tick-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-tally-tick-3.ogg"],"lengthMs":1200,"bus":"ui","major":false},
  "reward-tally-total": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/reward-tally-total-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-tally-total-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/reward-tally-total-3.ogg"],"lengthMs":993,"bus":"ui","major":false},
  "trib-breakthrough": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/trib-breakthrough-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-breakthrough-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-breakthrough-3.ogg"],"lengthMs":2500,"bus":"enemies","major":false},
  "trib-lightning-strike": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/trib-lightning-strike-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-lightning-strike-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-lightning-strike-3.ogg"],"lengthMs":2500,"bus":"enemies","major":true},
  "trib-passed": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/trib-passed-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-passed-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-passed-3.ogg"],"lengthMs":2500,"bus":"enemies","major":false},
  "trib-shade-appear": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/trib-shade-appear-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-shade-appear-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-shade-appear-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "trib-shade-dissolve": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/trib-shade-dissolve-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-shade-dissolve-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-shade-dissolve-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "trib-shade-reach-heart": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/trib-shade-reach-heart-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-shade-reach-heart-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-shade-reach-heart-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "trib-shade-whisper-loop": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/trib-shade-whisper-loop-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-shade-whisper-loop-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-shade-whisper-loop-3.ogg"],"lengthMs":4000,"bus":"enemies","major":false},
  "trib-sky-darken": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/trib-sky-darken-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-sky-darken-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-sky-darken-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "trib-strike-warning": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/trib-strike-warning-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-strike-warning-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "trib-thunder-roll-loop": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/trib-thunder-roll-loop-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-thunder-roll-loop-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/trib-thunder-roll-loop-3.ogg"],"lengthMs":4000,"bus":"enemies","major":false},
  "ui-back": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-back-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-back-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-back-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-card-deal": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-card-deal-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-card-deal-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-card-deal-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-confirm": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-confirm-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-confirm-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-countdown-go": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-countdown-go-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-countdown-go-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-countdown-go-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-countdown-tick": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-countdown-tick-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-countdown-tick-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-countdown-tick-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-cursor-move": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-cursor-move-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-cursor-move-2.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-notify": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-notify-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-notify-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-notify-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-panel-close": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-panel-close-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-panel-close-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-panel-close-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-panel-open": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-panel-open-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-panel-open-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-panel-open-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-place-mechanism": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-place-mechanism-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-place-mechanism-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-place-mechanism-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-reject": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-reject-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-reject-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-reject-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-sell": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-sell-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-sell-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-shop-buy": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-shop-buy-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-shop-buy-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-shop-buy-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-skill-ready": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-skill-ready-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-skill-ready-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-skill-ready-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-ultimate-gauge-full": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-ultimate-gauge-full-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-ultimate-gauge-full-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-ultimate-gauge-full-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "ui-upgrade": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/ui-upgrade-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-upgrade-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/ui-upgrade-3.ogg"],"lengthMs":650,"bus":"ui","major":false},
  "world-heart-low-pulse": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/world-heart-low-pulse-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/world-heart-low-pulse-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/world-heart-low-pulse-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "world-node-off": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/world-node-off-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/world-node-off-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/world-node-off-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "world-node-on": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/world-node-on-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/world-node-on-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/world-node-on-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "world-wave-clear": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/world-wave-clear-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/world-wave-clear-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/world-wave-clear-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
  "world-wave-warning": {"files":["/assets/immortality-cultivation/audio/sfx/backlog/world-wave-warning-1.ogg","/assets/immortality-cultivation/audio/sfx/backlog/world-wave-warning-2.ogg","/assets/immortality-cultivation/audio/sfx/backlog/world-wave-warning-3.ogg"],"lengthMs":1200,"bus":"enemies","major":false},
} as const;
// Recorded combat feedback. Keep it in the existing preload and voice budget.
function combatTake(id: string, purpose: string, shape: [string, string, string, string],
  lengthMs: number, gainDb: number, count: 2 | 3): SoundCard {
  return {
    ...card(id, purpose, shape, count === 2 ? "large" : "small", lengthMs, "warnings", 2),
    silent: false, gainDb, pitch: [.98, 1.02],
    files: Array.from({ length: count }, (_, i) => `/assets/immortality-cultivation/audio/sfx/xs16/${id}-${i + 1}.ogg`),
  };
}
const COMBAT_TAKES = [
  combatTake("hero-hit", "Mất máu", ["—", "lưỡi chạm", "thân chịu lực", "tắt nhanh"], 420, -7, 3),
  combatTake("hero-block", "Khiên đỡ trọn", ["—", "đỡ đòn", "khí nứt", "rung tắt"], 620, -7, 3),
  combatTake("hero-down", "Gục", ["—", "khí vỡ", "rơi xuống đá", "ánh khí tắt dần"], 2100, -4, 2),
  combatTake("world-defeat", "Thua trận", ["trận rạn", "đá vỡ", "khí tàn", "vọng xa"], 3500, -3, 2),
];
export const BACKLOG_SOUNDS: readonly SoundCard[] = [...COMBAT_TAKES, ...Object.entries(BACKLOG_DEFS).map(([id, e]): SoundCard => ({
  id, purpose: "Existing recording " + id, shape: { prepare: "recorded onset", attack: "action contact", body: "recorded material", tail: "recorded decay" },
  size: e.major ? "huge" : id.startsWith("foe-boss") ? "large" : /^foe-(elite|captain)/.test(id) ? "medium" : "small", lengthMs: e.lengthMs, bus: e.bus, priority: e.major || e.bus === "warnings" || /^foe-(boss|captain)/.test(id) ? 2 : id.startsWith("foe-elite") ? 3 : 5,
  milestone: "M0a", silent: false, files: e.files, gainDb: e.major ? -3 : id.startsWith("foe-boss") ? -7 : -5,
}))];
export const backlogCard = (id: string): SoundCard | undefined => BACKLOG_SOUNDS.find(c => c.id === id);
export const backlogMajor = (id: string): boolean => BACKLOG_DEFS[id as keyof typeof BACKLOG_DEFS]?.major ?? false;
// xa25 end

/** xa78: reuse recorded ingredients at the existing authoritative event hooks. */
export const BACKLOG_WIRING: Readonly<Record<string, { source: string; tier: number; gainDb: number }>> = {
  "kiem-auto": { source: "component:cast", tier: 2, gainDb: -15 },
  "kiem-volley": { source: "component:cast", tier: 3, gainDb: -10 },
  "kiem-line": { source: "component:cast", tier: 4, gainDb: -7 },
  "kiem-ward": { source: "proc-shield", tier: 3, gainDb: -8 },
  "kiem-ward-block": { source: "component:impact-spirit", tier: 3, gainDb: -10 },
  "kiem-dash": { source: "component:cast-wind", tier: 2, gainDb: -12 },
  "kiem-zone": { source: "component:cast", tier: 4, gainDb: -6 },
  "kiem-ultimate": { source: "component:impact-spirit", tier: 6, gainDb: 2 },
  "heart-hit": { source: "component:impact-stone-earth", tier: 3, gainDb: -10 },
  "still-mind-layer-1": { source: "proc-shield", tier: 2, gainDb: -13 },
  "still-mind-layer-2": { source: "proc-shield", tier: 2, gainDb: -11 },
  "still-mind-layer-3": { source: "proc-shield", tier: 3, gainDb: -9 },
  "still-mind-lost": { source: "talisman-burn", tier: 1, gainDb: -12 },
  "still-mind-pulse": { source: "proc-shield", tier: 3, gainDb: -10 },
  "slot-unlocked": { source: "ui-upgrade", tier: 1, gainDb: -5 },
  "slot-upgraded": { source: "ui-upgrade", tier: 1, gainDb: -7 },
  "slot-maxed": { source: "ui-confirm", tier: 1, gainDb: -8 },
  "trial-backspace": { source: "trial-key", tier: 0, gainDb: -12 },
  "trial-submit": { source: "trial-key", tier: 0, gainDb: -8 },
  "proc-echo-thread": { source: "component:cast", tier: 3, gainDb: -12 },
  "proc-scholars-echo": { source: "component:cast", tier: 3, gainDb: -13 },
  "proc-grand-lexicon": { source: "proc-shield", tier: 3, gainDb: -9 },
  "proc-shatter-armor": { source: "foe-elite-armor-break", tier: 3, gainDb: -7 },
  "proc-scribes-blessing": { source: "proc-heal", tier: 2, gainDb: -12 },
};
export const SOUNDS: readonly SoundCard[] = BASE_SOUNDS.map(card => {
  const route = BACKLOG_WIRING[card.id];
  if (!route) return card;
  const source = BASE_SOUNDS.find(entry => entry.id === route.source) ?? backlogCard(route.source) ?? componentCard(route.source);
  if (!source?.files?.length) throw new Error("Missing xa78 recording: " + card.id);
  return { ...card, silent: false, files: source.files.slice(0, 3), gainDb: route.gainDb,
    lengthMs: Math.min(card.lengthMs, source.lengthMs) };
});

/**
 * xa108: the four approved Firefly Speech callouts (docs/work/tasks/callouts.md), two
 * mastered takes each (scripts/audio/build-callouts.py: -16 LUFS-I, <= -1 dBTP). They sit
 * on the pronunciation bus (the voice slider) at the top priority, outside SOUNDS so the
 * canon §22 groups keep their counts. The trims put each line ~3 LU above its kiem-* cue at
 * the same instant (dash matches k1: the kiem-dash window is near silent). NOT LISTENED.
 */
const callout = (id: string, purpose: string, lengthMs: number, gainDb: number): SoundCard => ({
  id, purpose, shape: { prepare: "—", attack: "recorded voice onset", body: "spoken line", tail: "short room tail" },
  size: "medium", lengthMs, bus: "pronunciation", priority: 1, milestone: "M0a", silent: false, gainDb,
  pitch: [.98, 1.02], files: [1, 2].map(n => `/assets/immortality-cultivation/audio/sfx/callouts/${id}-${n}.ogg`),
});
export const CALLOUT_SOUNDS: readonly SoundCard[] = [
  callout("callout-k1", "Sword Qi, Strike! (ô 1)", 1930, -15.5),
  callout("callout-dash", "Flash Step! (Lưu Quang Bộ)", 1360, -15.5),
  callout("callout-ult", "Milky-Way Sword Rain! (tối thượng)", 1950, -8.3),
  callout("callout-twin", "Twin Dragons, Seize the Pearl! (Song Long)", 2400, -12.5),
];
/** Which callout may cut a sounding one: higher rank wins, equal or lower is dropped. */
export const CALLOUT_RANK: Readonly<Record<string, number>> = { "callout-k1": 1, "callout-dash": 2, "callout-ult": 3, "callout-twin": 3 };
export const calloutCard = (id: string): SoundCard | undefined => CALLOUT_SOUNDS.find(card => card.id === id);

// Secondary uses share already decoded sources, without changing their original cards.
function action(id: string, source: string, purpose: string, gainDb: number, bus: AudioBus, priority: SoundCard["priority"]): SoundCard {
  const base = BASE_SOUNDS.find(c => c.id === source) ?? componentCard(source);
  if (!base?.files || base.files.length < 2) throw new Error("Missing action takes: " + id);
  return { ...base, id, purpose, bus, priority, gainDb, files: base.files.slice(0, 3) };
}
const actionById = new Map([
  action("talisman-spent", "component:world-close-light", "Dùng hết bùa", -12, "self", 4),
  action("talisman-fade", "component:world-close-wind", "Bùa tan trên đất", -18, "world", 6),
  action("sword-splash", "component:impact-spirit", "Kiếm nổ lan", -13, "self", 5),
  action("foe-drain", "component:cast-void", "Tiêu hao chân nguyên", -9, "enemies", 3),
  action("foe-relay", "component:cast-wind", "Truyền tốc độ cho đàn", -11, "enemies", 4),
  action("foe-tunnel", "component:impact-stone-earth", "Độn thổ", -10, "enemies", 4),
  action("item-heal", "proc-heal", "Hồi máu", -8, "self", 4),
  action("item-guard", "proc-shield", "Dựng khiên", -8, "self", 4),
  action("foe-guard", "proc-shield", "Quái dựng giáp", -12, "enemies", 4),
  action("item-blast", "component:impact-spirit-thunder", "Lôi Hoả Phù nổ", -7, "self", 3),
  action("portal-open", "component:cast-dark", "Cổng quái mở", -17, "world", 6),
  action("hero-revive", "component:cast-light", "Hồi sinh", -6, "warnings", 2),
].map(c => [c.id, c]));

// Paper and ink menus. Keep the canon groups and the generated backlog intact.
// Two edited Firefly takes per action, matched at −20 LUFS-M before the UI trim.
function menu(name: string, purpose: string, attack: string, body: string, tail: string,
  lengthMs: number, gainDb: number, cooldownMs: number, priority: SoundCard["priority"] = 5) {
  return {
    ...card("menu-" + name, purpose, ["—", attack, body, tail], "tiny", lengthMs, "ui", priority),
    silent: false, gainDb, cooldownMs, pitch: [.985, 1.015] as const,
    files: [1, 2].map(n => `/assets/immortality-cultivation/audio/sfx/xs13/${name}-${n}.ogg`),
  };
}

export const MENU_SOUNDS = {
  hover: menu("hover", "Trỏ qua mục", "đầu bút", "lướt lụa", "tan rất khẽ", 82, -19, 150, 6),
  "main-tab": menu("main-tab", "Đổi tab chính", "mép giấy", "giấy trượt ngang", "thẻ nằm xuống", 194, -8, 200),
  "sub-tab": menu("sub-tab", "Đổi tab phụ", "bút quét", "tre chạm nhẹ", "lụa tắt", 112, -9.5, 120),
  select: menu("select", "Chọn ô", "thẻ đáp", "ngọc chạm", "ngân gọn", 122, -9, 130),
  open: menu("open", "Mở màn", "giấy bật", "lụa mở", "ngọc ngân lên", 238, -7.5, 250),
  close: menu("close", "Đóng màn", "lụa cuộn", "giấy khép", "mép thẻ hạ", 194, -8, 200),
  buy: menu("buy", "Mua món", "tiền ngọc", "chạm khay", "lụa lắng", 196, -7, 210, 4),
  upgrade: menu("upgrade", "Nâng bậc", "ngọc chạm", "pha lê dâng", "ngân sáng", 240, -7, 250, 4),
  sell: menu("sell", "Bán món", "thẻ gỗ", "trượt khỏi khay", "lụa rút", 187, -8, 200, 4),
  insufficient: menu("insufficient", "Không đủ tiền", "gỗ chặn", "nhịp sau hạ", "bút dừng", 176, -8, 300, 4),
  adjust: menu("adjust", "Chỉnh giá trị", "nấc tre", "bút dịch", "tắt gọn", 81, -10, 95),
  equip: menu("equip", "Trang bị chiêu", "bút lướt", "thẻ vào ô", "ấn ngọc ngân", 216, -7.5, 230, 4),
} as const;
export type MenuSound = keyof typeof MENU_SOUNDS;
const menuById = new Map<string, SoundCard>(Object.values(MENU_SOUNDS).map(entry => [entry.id, entry]));

// Review lives in the match mixer, even while the break clock is stopped.
function review<T extends string>(name: T, purpose: string, attack: string, body: string, tail: string,
  lengthMs: number, gainDb: number, priority: SoundCard["priority"]) {
  const id = `review-${name}` as const;
  return {
    ...card(id, purpose, ["—", attack, body, tail], "small", lengthMs, "ui", priority),
    id, silent: false, gainDb, pitch: [1, 1] as const,
    files: [1, 2].map(n => `/assets/immortality-cultivation/audio/sfx/xs14/${name}-${n}.ogg`),
  };
}
export const REVIEW_SOUNDS = [
  review("open", "Mở nắp lưu ly", "ngọc chạm", "pha lê dâng", "ngân trong", 1080, -8, 4),
  review("idle", "Châu nghỉ", "gió nhẹ", "ánh ngọc rung", "lấp lánh xa", 2150, -23, 6),
  review("right", "Trả lời đúng", "chuông ngọc", "châu bừng", "cánh sen đáp", 790, -7, 3),
  review("wrong", "Ôn lại từ", "chạm nhẹ", "lụa khẽ lướt", "ngọc dịu xuống", 480, -12, 4),
  review("complete", "Xong ba câu", "ngọc chạm", "chuông mở rộng", "sáng dần rồi tan", 900, -6, 3),
  review("close", "Nắp khép", "mép ngọc chạm", "khớp cài", "lụa lắng", 360, -9, 4),
] as const;
const reviewById = new Map<string, SoundCard>(REVIEW_SOUNDS.map(entry => [entry.id, entry]));
