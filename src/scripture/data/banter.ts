/**
 * What they say when they have been watching: about the word just written, the place they run through,
 * a story that goes on from page to page, and sayings worth keeping. "{word}" is the player's own word,
 * "{spelled}" the same word letter by letter. Loaded with the swordsman, never with the page.
 */
import type { Place } from "../store";
import { scenes, type Who } from "./talk";

export type Exchange = readonly (readonly [Who, string])[];

/** About words. */
export const ON_WORDS = {
  /** A word went wrong. */
  slip: scenes(`
    t: "{word}" is {spelled}! | h: I knew that!
    l: Dear, "{word}" is {spelled}. | t: Even I knew that one!
    t: {spelled}! It is not that hard! | h: Then you type it!
    l: Say it slowly: {spelled}. | h: I have no time for slowly!
    h: Who invented "{word}"? | t: Not you, clearly!
    t: "{word}"? I failed that one too! | l: At last, something in common.
    h: My finger said "{word}". My hand disagreed.
    l: "{word}" is a shy word. Try it once more.
    t: I will put "{word}" on your statue! | l: Spelled right, please.
    h: "{word}" and I are not friends. | l: Then visit it more often.
    t: One point to "{word}"! | h: Nobody is counting! | t: I am!
    l: A slip on "{word}". It happens to scholars, too.
    h: I will practise "{word}" later. | t: That is what I said about honest work!
    l: {spelled}. Now it is yours for ever. | h: And my knee is sore for ever.
  `),
  /** A word missed before is right now. */
  again: scenes(`
    h: "{word}"! Got you this time! | t: Beginner's luck!
    l: He learned "{word}"! | t: I liked him better before!
    h: "{word}", my old enemy. We are even.
    l: "{word}", clean! You see? It only needed a second visit.
    t: He missed "{word}" before! How? | l: It is called learning. Try it.
    h: Ha! "{word}"! I even dreamed of it! | l: That is a little sad.
    t: So now he can write "{word}". What is next, manners?
    l: "{word}" the second time. That is how everybody does it.
  `),
  /** A long word, clean. */
  long: scenes(`
    t: "{word}"? That is half a sentence! | h: And I did not even blink!
    l: "{word}"! Such a big word for a straw hat!
    t: "{word}"! Bless you! | h: It is a word! | t: I know! Still!
    h: "{word}"! I need to sit down. | l: After the rescue, please.
    t: Who says "{word}" while running? | l: A gentleman.
    l: "{word}". Say it again, it sounds rich.
    t: My whole family has fewer letters than "{word}"!
    h: "{word}"! One breath! | t: Show-off!
  `),
  /** Many clean words in a row. */
  streak: scenes(`
    l: He has not missed once! | t: Somebody distract him!
    t: Is he a monk now? | l: He is concentrating. You should see it.
    h: I feel like a river! | t: A river with a sword!
    l: Listen to those keys. It is like rain. | t: It is like rent day!
    t: Cough, cough! Look, a dragon! | h: Nice try!
    h: Do not talk to me. I am perfect. | l: And humble.
    t: Miss one! Just one! For an old man! | l: You are thirty.
    l: Every letter in its place! | t: I have never been in my place!
  `),
} as const satisfies Record<string, readonly Exchange[]>;

/** About the place. */
export const ON_PLACES: Partial<Record<Place, readonly Exchange[]>> = {
  pine: scenes(`
    t: I know this forest! | l: We passed that tree twice.
    l: Is that an owl? | t: No, it is my landlord.
    h: These pines all look alike! | t: Good! Get lost!
    t: Sh! Trees have ears! | l: They have bark. So do you.
    l: It smells lovely here. | t: Thank you! | l: I meant the pines.
    h: If a bandit falls in a forest... | t: He makes a noise! I have checked!
    l: My grandmother talks to trees. | t: Do they answer? | l: They listen. It is rare.
    t: Mushrooms! Dinner! | l: Red ones with dots? | t: Your dinner.
  `),
  town: scenes(`
    l: Oh, silk! Turn around! | t: We are being chased! | l: It is half price!
    t: Everybody is staring! | l: You are carrying a lady. Smile.
    h: Stop him! | t: Nobody stop me! | l: Somebody buy him a comb!
    t: I owe money in this town. | l: How much? | t: Run faster, me!
    l: A shop on a cloud! How do they get customers? | t: They drop in.
    h: Did anyone see a bandit? | t: No! Nobody did!
    t: Free samples! | l: Those are paint. | t: Ah. Salty.
    l: Haggle with him, hero! | h: One lady, please! | t: Two hundred! | l: Only?
  `),
  wisteria: scenes(`
    l: These flowers are two hundred years old. | t: So is my back.
    t: Achoo! | h: I can hear you! | t: That was a bird! Achoo!
    l: Somebody should write a poem here. | t: Roses are red. I am tired. The end.
    h: Petals in my eyes! | t: Fight the flowers! I will wait ahead!
    t: Who sweeps all this? | l: Someone kinder than you.
    l: Run slower, it is beautiful. | t: So is freedom!
    h: I could nap here. | l: After me. I mean, after you save me.
    t: A bee! A bee! | l: You steal people and fear a bee? | t: It has a sword!
  `),
  rice: scenes(`
    t: Good day, farmer! Lovely rice! | l: He is hiding behind his buffalo.
    l: That buffalo is smarter than you. | t: It is also slower! | l: It is not in trouble.
    h: My sandals are full of mud! | t: Welcome to farming!
    t: My father grew rice. | l: And you? | t: I grew sideways.
    l: One bowl of rice, a whole year of work. | t: Now I feel bad about lunch.
    h: The scarecrow is pointing at you! | t: Traitor! I gave it that hat!
    t: Ducks! Out of the way! | l: They were here first.
    l: Plant a word today... | h: ...and harvest it tomorrow! | t: Is that how it works?
  `),
  palace: scenes(`
    t: Do I bow? Should I bow? | l: You should go to prison.
    l: I danced here last spring. | t: With whom? | l: Someone who washes.
    h: Guards! Guards! | t: They are asleep! | l: They are statues.
    t: So much marble! And nobody to mop it!
    l: Wipe your feet! | t: I am stealing you! | l: With clean feet!
    h: The moon is huge tonight! | t: It is helping you look for me! Rude!
    t: How many rooms? | l: Ninety-nine. | t: And one bathroom, I bet.
    l: Whisper. The Emperor sleeps. | h: STOP, THIEF! | l: Well. Slept.
  `),
  city: scenes(`
    l: Oh, lanterns! Can we slow down? | t: This is a kidnapping, not a tour!
    t: Each lantern is a wish. | l: What is yours? | t: Shorter streets.
    h: Make way! Make way! | t: Yes, make way! For me! I am first!
    l: I smell dumplings. | t: So do I. | h: So do I! Truce? | t: Never! Maybe.
    t: A riddle on a lantern! | l: Read it! | t: I cannot read and run!
    h: Which way did he go? | l: Left! | t: Whose side are you on?
    l: What gets bigger the more you take away? | h: A hole! | t: My bill!
    t: Nice town. Very bright. Terrible for crime.
  `),
  ghost: scenes(`
    t: I am not afraid of ghosts! | l: One is on your shoulder. | t: AAAH! | l: It is me.
    l: They look friendly. | t: They look through me! | l: Everyone does.
    h: Boo! | t: That is not funny! | h: It was a little funny!
    t: Why is it so cold? | l: They died waiting for your apology.
    l: Good evening, sir. | t: Who are you talking to? | l: Nobody you can see.
    h: This road gives me the creeps! | t: Then go home! | h: Creeps are free!
    t: Ghosts cannot hurt you. | l: No. But they remember your spelling.
    h: Excuse me, madam ghost! Did a bandit pass? | t: Do not answer her!
  `),
};

/** Told in order, one part at a time, now and then; the next page goes on where the last one stopped. */
export const STORIES: readonly (readonly Exchange[])[] = [
  // The trade of a bandit.
  scenes(`
    l: How is business, by the way? | t: Terrible. You are my first customer.
    l: Do you at least have a shop? | t: I have a cave. It is very damp.
    l: What was your plan after the door? | t: Running. This is all of it.
    l: You need a plan. | t: Can you make one? | l: I am expensive.
    t: All right. How much for a plan? | l: One carriage home. | t: That is the opposite of a plan!
    l: Rule one: never kidnap your adviser. | t: Now you tell me!
    t: I would be a good cook, I think. | l: Then stop here, and open a kitchen.
    t: If he catches me, will you eat at my place? | l: If you wash. Deal.
  `),
  // The hat.
  scenes(`
    t: Hey, hero! Who made that hat? | h: My master! | t: Was he angry with you?
    h: My master wore it for forty years! | t: It smells like forty-one!
    h: He said: keep it on, and keep going. | l: That is a good thing to say.
    t: What did he teach you? Falling? | h: Falling first. Then getting up.
    l: Where is your master now? | h: Ahead of me. He always was.
    t: My master taught me to run away. | h: And I can see you practised!
    h: One day I will give this hat to somebody. | t: Not me! | h: Ask me after you have been good!
  `),
  // The letter home.
  scenes(`
    l: I am writing to my mother. | t: Now? In your head? | l: "Dear Mother. I am upside down."
    l: "The food is one bun. I had to share it." | t: It was MY bun!
    l: "The bandit is not as bad as he looks." | t: Thank you! | l: "He looks dreadful."
    t: Tell her I said hello. | l: "He says hello. He has manners, somewhere."
    l: "A man in a hat is coming. He spells well." | h: Most of the time!
    t: Ask her if she needs a cook. | l: "P.S. Hide the silver."
    l: "I will be home for supper. Set two more plates." | t: Two?
  `),
  // English lessons on a shoulder.
  scenes(`
    t: Teach me a clever word. | l: "Regret." | t: What does it mean? | l: You will see.
    t: I used my word today! | l: How? | t: I regret the stairs.
    l: Another one: "however". | t: I am a thief. However, I am tired.
    l: Very good! Now: "nevertheless". | t: That is three words! | l: Nevertheless, it is one.
    t: Why is "knee" spelled with a K? | l: To hurt twice.
    t: And "ghost"? Why the H? | l: It is haunted.
    t: "Queue" is just Q and four letters waiting! | l: Now you are truly learning.
    t: I can say a whole sentence! "I am sorry." | l: That is the hardest one of all.
  `),
  // The old wager.
  scenes(`
    t: Let us bet, hero! Catch me and I carry you home! | h: Deal!
    h: Wait. And if I do not catch you? | t: Then you buy dinner!
    l: So either way I get dinner? | t: How did you win this bet?
    t: I raise it! Dinner AND dessert! | h: I have four coins!
    l: I will have the fish. | h: I have FOUR COINS!
    t: Type faster, hero! The kitchen closes! | h: Why are you helping me?
    t: Running alone is no fun, you know. | l: Well. That was almost sweet.
  `),
  // The chicken.
  scenes(`
    t: Do not look now, a chicken is following us. | l: I like her.
    l: I will call her General. | t: We are not keeping a chicken!
    h: Did you two see a chicken? | l: She is ahead of you! | h: How?
    t: The General looked at me. She knows things. | l: She knows you owe her an egg.
    h: The chicken is faster than me! | t: The chicken spells better, too!
    l: The General has gone home. | t: Oh. I got used to her.
    t: If you see the General, say hello. | l: You are a soft man. | t: Tell nobody!
  `),
];

/** A saying, who says it, what it means in Vietnamese, and what another one makes of it. */
export interface Saying { readonly who: Who; readonly text: string; readonly vi: string; readonly reply?: readonly [Who, string] }

const WHO = { h: "hero", t: "thief", l: "lady" } as const;
/** "who: saying = meaning | who: reply". */
const sayings = (text: string): readonly Saying[] => text.trim().split("\n").map((row) => {
  const [first, reply] = row.trim().split(" | ") as [string, string?];
  const [said, vi] = first.slice(3).split(" = ") as [string, string];
  const who = (part: string) => WHO[part[0] as keyof typeof WHO];
  return { who: who(first), text: said, vi, ...(reply === undefined ? {} : { reply: [who(reply), reply.slice(3)] as const }) };
});

export const SAYINGS = sayings(`
  l: Haste makes waste. = Dục tốc bất đạt. | t: Tell him that, not me!
  h: Practice makes perfect! = Có công mài sắt, có ngày nên kim. | t: Then practise somewhere else!
  h: Better late than never! = Muộn còn hơn không. | l: I would prefer early.
  t: Out of sight, out of mind! = Xa mặt cách lòng. | h: I can still see you!
  l: Actions speak louder than words. = Nói hay không bằng làm tốt. | h: I am acting! I am acting!
  t: No pain, no gain! = Có khó mới có miếng ăn. | l: I have the pain. Who has the gain?
  l: Don't judge a book by its cover. = Đừng trông mặt mà bắt hình dong. | t: See? I am a lovely book!
  h: Slow and steady wins the race! = Chậm mà chắc. | t: Then please be slow!
  l: Two heads are better than one. = Hai cái đầu hơn một cái đầu. | t: His hat does not count!
  t: Every dog has his day! = Ai rồi cũng có lúc gặp thời. | l: Yours was yesterday.
  l: A friend in need is a friend indeed. = Hoạn nạn mới biết bạn hiền. | t: Does he need a friend?
  h: Where there is a will, there is a way! = Có chí thì nên. | t: Where there is a way, there is me!
  l: You reap what you sow. = Gieo gì gặt nấy. | t: I sowed footprints!
  t: The early bird catches the worm! = Trâu chậm uống nước đục. | l: And who wants the worm?
  h: Rome wasn't built in a day! = Việc lớn không thể xong trong một ngày. | t: Neither was my belly!
  l: Honesty is the best policy. = Thật thà là hơn cả. | t: Honestly, I am tired.
  t: Look before you leap! = Cẩn tắc vô áy náy. | h: I was busy looking at the keys!
  h: Never put off till tomorrow what you can do today! = Việc hôm nay chớ để ngày mai. | t: Then pay me today!
  l: Many hands make light work. = Chung tay thì việc nhẹ. | t: So carry yourself!
  t: Easy come, easy go. = Của thiên trả địa. | l: I am not going anywhere easily.
  l: Kill two birds with one stone. = Một mũi tên trúng hai đích. | h: I have a sword and one very loud bird.
  h: When in Rome, do as the Romans do! = Nhập gia tùy tục. | t: When on a road, run!
  l: All that glitters is not gold. = Không phải cứ lấp lánh là vàng. | h: But the golden words are!
  t: It's a piece of cake! = Dễ như ăn bánh. | l: Where? I am hungry.
  t: Hold your horses! = Từ từ đã nào! | h: I have no horse! That is the problem!
  l: Break a leg! = Chúc may mắn nhé! | h: I nearly did, twice!
  t: It is raining cats and dogs! = Mưa như trút nước. | l: It is not raining at all.
  h: I am on cloud nine! = Tôi vui như lên mây. | t: Come down! No, wait, stay there!
  t: I am under the weather today. = Hôm nay tôi không được khỏe. | l: You are under me, too.
  l: Better safe than sorry. = Cẩn thận vẫn hơn. | t: I chose sorry!
  h: Once in a blue moon I do not fall! = Năm thì mười họa. | l: Is the moon blue today?
  l: The ball is in your court now. = Giờ tới lượt anh quyết định. | h: I thought it was a race!
  t: I let the cat out of the bag! = Lỡ tiết lộ bí mật. | l: You let a lady into one.
  l: Time flies. = Thời gian thấm thoắt thoi đưa. | t: I wish I did!
  h: Speak of the devil! = Vừa nhắc Tào Tháo, Tào Tháo tới. | t: Were you talking about me?
  l: He is down to earth. = Người giản dị, thực tế. | t: He is down to earth every five words!
  h: I will not give up! = Tôi sẽ không bỏ cuộc! | t: I was afraid of that!
  h: It is now or never! = Bây giờ hoặc không bao giờ! | t: I vote never!
  t: I am in hot water. = Tôi gặp rắc rối rồi. | l: Good. You need a bath.
  l: Good things take time. = Điều tốt đẹp cần thời gian. | t: So do bad ones, I notice!
  l: Mistakes are proof that you are trying. = Có sai tức là có cố gắng. | h: I am trying very hard, then!
  h: Fall seven times, stand up eight! = Ngã bảy lần, đứng dậy tám lần. | t: I have been counting. It is nine!
  l: Little by little, one goes far. = Kiến tha lâu cũng đầy tổ. | t: He goes little. I go far!
  l: A journey of a thousand miles begins with a single step. = Đường ngàn dặm bắt đầu từ một bước chân. | t: Mine began with your door.
  l: Knowledge is power. = Tri thức là sức mạnh. | t: Then why do my legs do all the work?
`);
