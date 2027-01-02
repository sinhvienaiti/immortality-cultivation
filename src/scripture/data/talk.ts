/**
 * What the three of them shout at each other on the road. One line a row, short enough to be read
 * out of the corner of the eye. Loaded with the swordsman, never with the page.
 */
export type Who = "hero" | "thief" | "lady";

const rows = (text: string): readonly string[] => text.trim().split("\n").map((row) => row.trim());

export const LINES = {
  hero: {
    /** The bandit comes into view. */
    see: rows(`
      There you are!
      Stop right there, thief!
      Found you, potato sack!
      Hey! That lady is not luggage!
      Put her down and fight me!
      I can smell your socks from here!
      You left footprints. Big ones.
      Turn around and look at my hat!
      I see you! And I see your belly!
      Stop! In the name of my straw hat!
      Nice day for a beating!
      Did you miss me?
      You run like a boiled dumpling!
      Halt! Please! I am asking nicely!
      I have been practising this shout!
      You forgot something: me!
      Give her back and I keep my temper!
      Ha! The road is a straight line!
      Your patches are easy to spot!
      One more step and I get angry!
    `),
    /** Close behind him. */
    near: rows(`
      I can almost touch your hood!
      Say goodbye to your head start!
      My sword says hello!
      You are slowing down, big man!
      Two more words and you are mine!
      Hand over the lady, gently!
      I can hear your knees crying!
      Almost! Stay exactly like that!
      Breathe, my friend. You look purple.
      I eat thieves for breakfast!
      Look behind you. No, really, look!
      Your rope belt is coming loose!
      Here comes the hat!
      You sweat like a teapot!
      One good jump and it is over!
      Give up! I have snacks!
      Do you hear that? It is justice!
      My fingers are on fire today!
      Closer! Closer! Closer!
      Hold still, this will be quick!
    `),
    /** He has run far ahead. */
    far: rows(`
      Where did he go?
      How is he so fast with those legs?
      I am not lost. I am thinking.
      Come back! I was not ready!
      Is that dust, or is that him?
      He cannot run forever. Can he?
      My grandmother would catch him.
      All right, legs. Talk to me.
      I need faster fingers and a nap.
      Keep running! I enjoy the view!
      Follow the smell of old socks.
      Left foot, right foot, next word.
      He is bigger than me! How?
      I will get there. Probably by noon.
    `),
    /** A wrong key put him on the ground. */
    fall: rows(`
      I meant to do that.
      The ground started it!
      Who put a road here?
      My hat! My pride!
      Just checking the soil.
      That letter moved! I saw it!
      Ow. Spelling hurts.
      Nobody saw that. Good.
      I was looking for a coin.
      New move! It is called the turnip.
      My finger slipped. My foot agreed.
      Stupid alphabet!
      Twenty-six letters and I hit that one.
      Gravity one, hero nil.
      The dirt here tastes fresh.
      I am fine. My knee is not.
      It is a stretching exercise.
      These sandals are on his side!
      One moment. I am greeting an ant.
      Do not laugh! I can hear you laugh!
    `),
    /** Up again. */
    rise: rows(`
      I am up! I am up!
      Now I am awake!
      Watch this jump!
      Back to business!
      That was the warm-up!
      Dust off, sword out!
      You will regret that laugh!
      Seven times down, eight times up!
      Hat on. Anger on.
      Round two!
      The hat is still on! So am I!
      Nothing broken but my patience!
      Run, little thief, run!
      I fell forward. It saves time.
      Who is laughing now? Still you? Fine.
      Up like a spring roll!
    `),
    /** A monster is down. */
    foe: rows(`
      Next!
      Out of my way, please!
      Sliced. Like a radish.
      I said excuse me!
      That one could not spell.
      Too slow, too ugly!
      Sorry! I am in a hurry!
      My sword needed a stretch.
      Tell your friends about me!
      One word was enough.
      That is how you punctuate!
      Full stop!
      Shoo!
      Was that all?
      No time for a bow!
      I do not even slow down!
    `),
    /** A monster hit him. */
    hurt: rows(`
      Ow! That was my good sleeve!
      Hey! I was typing!
      It bites! Why does it bite?
      That one is trained!
      Not the hat! Anything but the hat!
      I will remember your face!
      Rude!
      Fine. Now it is personal.
      Who feeds these things?
      I felt that in my vowels!
      Let me finish the word first!
      Time out! Time out!
    `),
    /** A trap threw him back. */
    trapped: rows(`
      Who digs a hole in a road?
      That was not on the map!
      I walked that part already!
      Very funny, potato!
      A net? Am I a fish?
      I hate mushrooms!
      Everything hurts, and it is his fault!
      Backwards is also a direction.
      I saw it. I just did not believe it.
      That trap had bad manners!
      He had time to dig? HOW?
      My sandals are still in there!
      I am putting this on his bill!
      I liked this stretch. I will do it twice.
    `),
    /** He jumped a trap. */
    jumped: rows(`
      Nice try!
      Too easy!
      My grandmother digs better holes!
      Hop!
      I jump, therefore I am.
      Keep your mushrooms!
      That one was for the lady!
      Traps are for rabbits!
      Did you see that? Tell me you saw it!
      Light as a feather, angry as a goose!
      You missed a spot!
      Over it. In every way.
    `),
    drink: rows(`
      Bottoms up!
      Oh, that is strong!
      Now my feet have feet!
      Bless this gourd!
      I can see every letter at once!
      It tastes like thunder!
      Hold my hat! No, wait, I need it!
      Too fast! No, just right!
      Warm belly, quick fingers!
      Who needs a horse?
      Medicine! It is medicine!
      Here comes the wind!
    `),
    /** He picked up something good. */
    gift: rows(`
      For me? You should not have!
      Finders keepers!
      My lady, you have good aim!
      Shiny!
      Today is a good day!
      I knew she liked me!
      Into the sleeve it goes!
      I will buy a new hat with this!
      Lunch and justice!
      Thank you! Keep them coming!
      Do not tell the tax man!
      It even smells nice!
    `),
    /** It went by. */
    missed: rows(`
      No! That was mine!
      I did not want it anyway. I did.
      Butterfingers!
      Wait! Can we go back?
      It was probably empty. Probably.
      My sleeve has a hole!
      A moment of silence, please.
      I will dream about that one.
    `),
    /** The player has stopped. */
    idle: rows(`
      I am not resting. I am planning.
      Breathe in. Think of dumplings.
      The fastest stone is the quiet one.
      He will get tired first. Surely.
      Ohm. Ohm. Is it lunch yet?
      One does not hurry a great mind.
      I am one with the road. And my back hurts.
      Any time you like, fingers.
      Somebody should press a key.
      Such peace. Such silence. Such hunger.
    `),
    win: rows(`
      Ha ha! Light as a cloud!
      Got you! Safe and sound!
      Told you I was coming!
      My lady, your ride is here!
      Who is the turnip now?
      Ha ha ha! What a run!
      Nobody steals on my road!
      I practised this part at home!
    `),
    /** The bandit, in the player's hands, has tripped. */
    mock: rows(`
      Ha! Mind the pebble!
      Lovely! Do it again!
      Gravity is on my side today!
      Careful! You are carrying a lady!
      Two left feet, and both are mine now!
      I did not even push you!
      That is called karma!
      Was that the letter Q again?
      Slow down! No, really, please do!
      The road likes me better!
      Trip once, shame on the stone!
      I will wait. No, I will not!
    `),
  },
  thief: {
    /** He has noticed the swordsman. */
    seen: rows(`
      Oh no. The hat is back.
      Not you again!
      How do you run in those sandals?
      Go home! It is dinner time!
      Nobody here but us potatoes!
      I was here first!
      She is my cousin! My very elegant cousin!
      Do you ever sleep?
      I left no clues! Who told you?
      You again? I had such a nice day.
      This is not what it looks like!
      I am only carrying her to her carriage!
      Go and save a cat or something!
      Is that a sword or are you happy to see me run?
      Stop following me, I am shy!
      I thought I lost you at the bridge!
    `),
    /** An answer to his shouting. */
    answer: rows(`
      Make me, straw head!
      I cannot hear you, I am winning!
      Say please!
      Your hat has a hole in it!
      Yell louder, the birds missed it!
      My mother runs faster than you!
      No! And that is my final answer!
      You want her? Learn to spell!
      Big words from a small hat!
      Write me a letter about it!
      That is not very polite!
      I have a licence for this! Almost!
      Shouting burns breath, you know!
      Come closer and say that! No, do not!
      Your sword is longer than your legs!
      Ask nicely in triplicate!
      Talk less, type more!
      Keep shouting, I run to the rhythm!
    `),
    /** The swordsman is at his heels. */
    near: rows(`
      Too close! Too close!
      Legs, do not fail me now!
      Help! Somebody! Police! No, wait!
      Let us talk about this!
      I have a bad back, have mercy!
      I will give you half a lady!
      My belly is slowing me down!
      I skipped breakfast for this!
      Is it hot, or is it only me?
      Do not poke! I am ticklish!
      I can hear him breathing!
      Why is he smiling? Why?
      My life is passing by. So is he!
      I should have stolen a horse!
      Stay back! I bite! I have four teeth!
      I want to go home!
      I only wanted some company!
      This never happens with chickens!
    `),
    /** Far ahead and pleased with himself. */
    far: rows(`
      Is he still there? I am bored.
      Shall I walk? I think I shall walk.
      Yoo-hoo! Over here!
      I could run backwards at this speed!
      Slow and steady loses the lady!
      Did you stop for tea?
      I am starting to feel lonely!
      Look at me go! Nobody is looking.
      I had time to tie my shoe. Twice.
      The great hero, ladies and gentlemen!
      Should I leave you a map?
      Even my shadow is faster than him!
      I win! Do I get a ribbon?
      I will send you a postcard!
      Too quiet. I miss the shouting.
      Blink twice if you need a rest!
    `),
    /** The swordsman has fallen on his face. */
    fall: rows(`
      Ha ha ha! Did the road hit you?
      Ten points for the landing!
      Was that a move? Teach me that move!
      Mind the ground! Oh, too late!
      How is the dirt? Salty?
      That is not how you spell it!
      Bless you! Oh, that was your face.
      Shall I come back and help? No!
      The hat is flying, the hero is lying!
      Take a nap, you have earned it!
      Is that the famous turtle style?
      I nearly dropped her laughing!
      Do it again, she missed it!
      So graceful! Like a falling piano!
      Your fingers are drunk!
      Did the letter bite you?
      Down he goes! What a show!
      I did not even touch him!
      Say hello to the worms!
      A hero? That is a doormat!
      Hee hee! Look at his little legs!
      Stay down! It suits you!
      My grandmother fell better, and she is 90!
      Wrong key, right nose!
      The ants send their regards!
      Somebody paint this!
      You dropped something: yourself!
      That sound! Like a wet fish!
      Oh, I needed that laugh!
      Is there a school for falling?
      Kissing the road again? She is jealous!
      Spell ouch! O, U, C, H!
      I will wait! Just kidding!
      That was the best part of my day!
      Slippery fingers, slippery hero!
      Careful! That road is an antique!
    `),
    /** He drops a trap. */
    drop: rows(`
      A little present for you!
      Mind the gap! Hee hee!
      I made this one myself!
      Oops! Did I drop that?
      Step right here, please!
      Free mushrooms! Very fresh!
      This one is called Surprise!
      I read about this in a book!
      Do not look down!
      Special delivery!
    `),
    /** The swordsman is in it. */
    trapped: rows(`
      It works! It really works!
      Ha! Caught a big one today!
      I told you not to look down!
      Mother, I did it!
      That took me all night to build!
      Hero soup! Hero soup!
      Back to the start with you!
      Fly, little hat, fly!
      And they said I was not clever!
      Boing! What a lovely sound!
      Did it pinch? I hope it pinched!
      I should sell these!
    `),
    /** A monster hit the swordsman. */
    hurt: rows(`
      Good monster! Good!
      I like that one! What is its name?
      It bit him! I love nature!
      Eat the hat! Eat the hat!
      That one works for me now!
      Ouch! Even I felt that!
      See? The forest is on my side!
      Five stars for the monster!
      Give him a kiss from me!
      Do you need a bandage? Too bad!
    `),
    /** A monster has been cut down. */
    slain: rows(`
      That was my favourite one!
      Do you know how hard it is to find those?
      He cuts them like noodles!
      Please do not do that to me!
      That poor thing had a family!
      I have to run faster. Much faster.
      All right, that was a little bit cool.
      Was the sword always that sharp?
      I am suddenly in a hurry!
      Note to self: bigger monsters.
    `),
    /** The swordsman has emptied his gourd. */
    drunk: rows(`
      That is cheating!
      What is in that gourd?
      Running and drinking is not allowed!
      No fair! I only have water!
      Why is he glowing? I do not glow!
      I want one of those too!
      Somebody take that bottle away!
      He is fast now! I hate fast!
    `),
    /** The lady throws something back. */
    tossed: rows(`
      Hey! What did you throw?
      Stop feeding him!
      That was in my pocket!
      Whose side are you on?
      My treasure! My lunch!
      You are a terrible hostage!
      I worked hard to steal that!
      Hands inside the bandit, please!
      No littering on my road!
      Did you just tip him?
      I am telling your father!
      That came out of my share!
    `),
    /** Her slipper hits him. */
    hit: rows(`
      Ow! Was that a shoe?
      My ear! My only good ear!
      Not the face! It is all I have!
      Who throws a shoe?
      You have a second one. I am scared.
      That is a very hard slipper!
      I am being robbed! Me!
      Stars! Little stars!
    `),
    /** Nobody is running. */
    idle: rows(`
      Hello? Are you still there?
      Did he fall asleep?
      Is he sitting down? He is sitting down!
      I can wait. I brought a bun.
      Nobody is chasing me. I feel empty.
      Is this a trick? It smells like a trick.
      Wake up! You are bad for my image!
      Shall I come back later?
      Fine. I will chase myself.
      Meditation? In the middle of a chase?
    `),
    /** To nobody, on the way. */
    road: rows(`
      You are heavier than you look, my lady.
      My knee predicts rain.
      I used to be a baker, you know.
      Left at the tree. Which tree?
      After this I am buying a donkey.
      The pay is bad, but I see the world.
      Who carries whom, really?
      I should have read the contract.
      One, two, breathe. One, two, breathe.
      Is that a castle or a big rock?
      Nobody tells you about the running.
      My doctor said I should walk more.
      This patch? I sewed it myself.
      I do have feelings, you know.
      Next time I steal a pillow.
    `),
    down: rows(`
      Everything is spinning. Pretty.
      I surrender! I surrendered an hour ago!
      Can I keep the slipper?
      My legs quit first!
      Good run. Same time tomorrow?
      I want my mother.
      So many little birds!
      Fine! She was too heavy anyway!
    `),
    /** The player is the bandit and has tripped. */
    trip: rows(`
      Oof! Who tied my feet together?
      Stupid pebble!
      Hold on tight, my lady!
      My toe! My good toe!
      Almost dropped you there!
      That letter was a trap!
      I am top-heavy today!
      Keep going, keep going!
      I run, I trip, I run again!
      My sandal is trying to leave me!
      Nobody panic! I am panicking!
      I hate this alphabet!
      Was that me? That was me.
      Slippery. Very slippery.
    `),
    /** The player is the bandit and is getting away. */
    free: rows(`
      Ha! Smell my dust!
      Faster than my reputation!
      I am a deer! A big, round deer!
      Nobody catches these legs!
      Look at my fingers go!
      Tell them how fast I was!
      The wind is jealous of me!
      I could do this all day! Nearly!
      Bye-bye, little hat!
      They should name a road after me!
    `),
  },
  lady: {
    /** She sees the swordsman. */
    see: rows(`
      Finally! What took you so long?
      Over here! The one in white!
      Is that him? He is shorter than I thought.
      Nice hat! Now run!
      I have been waving for an hour!
      You are late, and I am upside down!
      Hurry, my hair is coming loose!
      Hero! Left! No, my left!
      I would like to change my ride, please!
      Did you bring anything to eat?
      Please do not fall this time.
      Yes, run! Like that, but faster!
      I told him you would come. He laughed.
      My father will pay you in noodles!
      Look serious! He is scared of serious!
      At last, a man with a hat!
    `),
    /** He is close. */
    near: rows(`
      Almost! Stretch your arm!
      You can do it! I think!
      A little more! Use the good leg!
      I can see your nose hair! So close!
      Do not stop now, I packed already!
      He is puffing like a kettle! Go!
      Grab his belt! No, not that end!
      Now! Now! Why not now?
      I am practising my thank-you speech!
      Quick, before he finds his second wind!
      Yes! No! Yes! Keep typing!
      If you catch him, mind my hair!
      I have my arms ready!
      This is the best part! Do not spoil it!
    `),
    /** He has fallen. */
    fall: rows(`
      Oh, for heaven's sake.
      Was that the plan?
      I am being saved by a turnip.
      Get up! People are watching!
      My last hero did not fall so much.
      Is he dead? He is waving. Good.
      Wonderful. I will be home by winter.
      It was the letter next to it, dear.
      I felt that from up here.
      Shall I save myself, perhaps?
      Did you trip over your own hat?
      Not on the face! I was starting to like it!
      Even the bandit felt sorry for you.
      Breathe. Look. Then press.
      Eyes on the word, not on me!
      I am not angry. I am disappointed.
      That was the easy word!
      Should I ask for another hero?
      Nine out of ten for drama.
      Do you need a cushion?
    `),
    /** Back on his feet. */
    rise: rows(`
      That is the spirit!
      There he goes! Good jump!
      Better! Now keep standing!
      I knew you would get up. Mostly.
      See? Typing is easy!
      Much nicer from the front!
      I take back the turnip.
      Up, up, and no more naps!
      He bounces! How charming!
      Straighten your hat and run!
    `),
    /** He is far away. */
    far: rows(`
      Is he coming or is that a bush?
      He was right behind us a minute ago.
      Hello? I am still kidnapped!
      I could have walked home by now.
      Shall I leave a trail of hairpins?
      He is saving his strength. I hope.
      Less thinking, more fingers!
      Somebody tell him it is urgent!
      I can hardly see the hat!
      Dear diary: still on a shoulder.
      Do heroes come with a guarantee?
      Did he take the scenic road?
    `),
    /** On the shoulder. */
    road: rows(`
      You smell of onions, sir.
      Could you run a bit smoother?
      I get seasick, you should know.
      Your hood needs washing.
      Left! You missed the pretty road!
      I had a dance lesson today.
      Is this your first kidnapping?
      You should really stretch first.
      My cousin was kidnapped by a handsome one.
      Mind the branch! Thank you.
      Do you do this every weekend?
      I am giving this ride two stars.
      How about a break? No? Fine.
      Your shoulder is very bony.
      The moon is lovely upside down.
      Do you take requests? Slower, please.
      I left the kettle on.
      Could we stop at that inn?
      You are limping. New shoes?
      I would like to speak to your boss.
    `),
    /** She throws a present. */
    toss: rows(`
      Psst! Catch!
      A little something for you!
      Here! He will never notice!
      From me, with love and speed!
      Eat something, you look thin!
      Heads up, hero!
      I borrowed this from his pocket!
      Type the golden word, it is yours!
      Quick, pick it up!
      Do not drop it! It is the good one!
      It fell. By accident. Wink.
      Present! No returns!
      A hero should not run hungry!
      Now you owe me a dance!
    `),
    /** He has picked it up. */
    gift: rows(`
      You are welcome!
      I have excellent aim, I know!
      That was my favourite, so use it well!
      Good catch! I am impressed!
      See? I am helping!
      We make a good team!
      There is more where that came from!
      Put it to good use, hat man!
      Now run like you mean it!
      Well typed!
      My taste is perfect, is it not?
      He caught it! He caught something!
    `),
    /** He has not. */
    missed: rows(`
      That was my last one!
      You ran right past it!
      I threw it at your feet!
      It had gold on it. Gold!
      Fine. I will eat the next one.
      Do you know what that cost?
      My beautiful throw, wasted!
      It was the golden word, dear. Golden.
      The crows will enjoy it.
      Shall I aim for your head next time?
    `),
    /** Something lies on the road. */
    trap: rows(`
      Watch your step!
      Trap! Spell it right!
      Look down, hero!
      He put something there!
      Careful! Purple is bad!
      Slowly now. Letter by letter.
      That hole was not there before!
      Do not step on that!
      I would jump, if I were you!
      He giggled. That is never good!
    `),
    trapped: rows(`
      I said watch out!
      He flew! Backwards! Is that normal?
      You had one job: not that!
      Well, now you know where it is.
      That looked expensive.
      Next time, use the other letter!
      I did warn him. Twice.
      Are all your parts still there?
      At least you flew with style.
      I am adding an hour to my diary.
    `),
    /** The sword has done its work. */
    foe: rows(`
      Oh, that was neat!
      Nicely chopped!
      Very tidy! Do it again!
      I felt the wind of that one!
      Good arm! Now the legs, please!
      That thing was ugly. Thank you.
      My hero! On that word, at least.
      Can you do that to his belt?
      Clean spelling, clean cut!
      Mark that one in your book!
    `),
    hurt: rows(`
      Hit it back! With spelling!
      It is smaller than you, hero!
      Red words first, dear! Red!
      Do not pet it! Cut it!
      That bird has better manners than you two!
      Is it winning? It looks like winning!
      Use the pointy end!
      Finish the word and it goes away!
    `),
    drink: rows(`
      Was that the whole bottle?
      Look at him go!
      Save me a sip!
      Now that is a hero!
      Whoa! Who lit your sandals?
      I can see his fingers smoke!
      Responsible drinking, everyone!
      Oh, he is fast when he is happy!
    `),
    idle: rows(`
      Is he praying? Now?
      Excuse me! Rescue in progress?
      I will count to ten. Then I faint.
      Wake him up, somebody!
      Even the bandit is waiting for you!
      It is very peaceful. I hate it.
      Take your time. I am only kidnapped.
      He looks so wise when he does nothing.
      Any key, dear. Any key at all.
      I am growing old up here!
    `),
    win: rows(`
      You did it! You actually did it!
      My hero! Mind the hair.
      Home, please. And then noodles!
      I never doubted you! Much.
      Ha ha! Look at his face!
      Now this is a proper carry!
      Best rescue of the week!
      You may keep the hat on.
    `),
    /** The bandit, in the player's hands, has tripped. */
    trip: rows(`
      I am a lady, not a sack of rice!
      Careful! I am up here!
      Do you even look where you run?
      My hero trips less than you!
      That was my elbow!
      Ha! Serves you right!
      Put me down before you fall down!
      I bit my tongue, thank you very much!
      Shall I carry you instead?
      Trip again! He is almost here!
      One more and I walk!
      You run like you spell!
    `),
  },
} as const satisfies Record<Who, Record<string, readonly string[]>>;

/** Little scenes: h, t and l speak in turn. */
export const scenes = (text: string): readonly (readonly (readonly [Who, string])[])[] =>
  rows(text).map((row) => row.split(" | ").map((part) => [{ h: "hero", t: "thief", l: "lady" }[part[0]!] as Who, part.slice(3)] as const));

export const SCENES = {
  see: scenes(`
    h: Put her down! | t: Gently or quickly? | l: Gently!
    h: Stop, thief! | t: Which one? | h: You! The only one here!
    h: Halt! | t: No thank you! | l: At least he is polite.
    h: Let the lady go! | t: She is holding on to me! | l: I am holding my hair!
    h: I will count to three! | t: Can you count that far?
    h: You cannot escape! | t: I am literally escaping! | l: He has a point.
    h: Surrender! | t: Spell it! | h: S, U, R... wait!
    h: Give me the lady! | t: Get your own! | l: I am not a bun!
    h: Any last words? | t: Yes! Bye!
    h: Hey, potato! | t: Hey, scarecrow! | l: Boys, please.
    h: Do you know who I am? | t: A hat with legs?
    h: Fear my blade! | t: Fear my back pain!
    h: I have come for her! | l: With that hat? | h: What is wrong with my hat?
    h: Face me like a man! | t: I am facing you! While running!
    h: This is your last warning! | t: You said that yesterday!
    h: Where are you taking her? | t: I have not decided! | l: I knew it!
  `),
  near: scenes(`
    h: Got you now! | t: Look! A free dumpling! | h: Where?
    h: Nowhere to run! | t: There is a whole road!
    t: Can we rest? | h: You first! | t: No, you first!
    t: Let us split her! | l: Excuse me?
    h: I can reach your belt! | t: Please do not! It is holding everything!
    l: Jump, hero! | t: Do not jump, hero! | h: I am typing, not voting!
    t: I have gold! | h: I have a sword! | l: I have a cramp!
    t: Is he close? | l: He is waving. | t: With what? | l: A sword.
    h: Tired yet? | t: Me? Never! Yes!
    l: He is right behind you! | t: Stop telling me that!
    h: Give up? | t: Give me a minute! | h: No!
    t: My feet hurt! | l: My everything hurts! | h: My fingers hurt!
    h: End of the road! | t: It goes on! Look! | h: I meant it as a figure of speech!
    l: Run slower! | t: Whose side are you on? | l: His! Obviously!
  `),
  far: scenes(`
    t: I think we lost him. | l: He will come. | t: He fell again. | l: He will come slowly.
    l: Do you have water? | t: I have a bun. | l: I will take the bun.
    t: What does he have that I do not? | l: A neck.
    t: Nice and quiet. | l: I can scream, if you like. | t: No, no, quiet is good!
    t: Who pays for all this running? | l: My father. You will meet him.
    l: Are we there yet? | t: No. | l: Are we there yet? | t: I will put you down!
    t: I spy with my little eye... | l: A bandit with no plan?
    h: I can still see you! | t: No, you cannot! | h: How do you know? | t: Oh no.
    t: Do you think he is mad? | l: He has a sword and no lunch.
    l: You could simply stop. | t: And do what? | l: Apologise?
    t: Shall I slow down for him? | l: Would you? | t: Ha! No!
    t: Tell me a story. | l: Once a bandit got caught. The end.
  `),
  road: scenes(`
    l: What is your name? | t: I am a secret bandit! | l: It is sewn on your hood.
    t: Comfortable? | l: No. | t: Good! | l: Your belt is open. | t: WHAT?
    l: Why did you take me? | t: You were near the door.
    t: You talk a lot for a hostage. | l: You listen a lot for a bandit.
    l: Is that your stomach? | t: It is the thunder. | l: The thunder wants dinner.
    t: I had a normal job once. | l: What happened? | t: Running paid better. I thought.
    l: Turn left! | t: Why? | l: There is a shop.
    t: Hold on, bumpy road! | l: It is flat. | t: Then it is my knee.
    l: You have a kind face. | t: Really? | l: No.
    t: Stop waving at him! | l: I am drying my nails!
    l: Were you always this round? | t: I am aerodynamic!
    t: One day they will sing about me! | l: They already do. It is a short song.
  `),
  fall: scenes(`
    t: Ha ha! Look at him! | l: I am looking away. Out of respect.
    t: Did you see that? | l: The whole valley saw that.
    h: I am fine! | t: Nobody asked! | l: I was going to!
    t: Timber! | h: That is for trees! | t: I know what I said!
    h: Who moved the road? | t: I did! With my big feet!
    t: Is that your hero? | l: I have never met him.
    l: Up, hero! | h: Five more minutes! | t: Take ten!
    t: He fell for you! | l: He fell for the alphabet.
    h: Ow! | t: Language! | l: Spelling!
    t: Do you want a hand? | h: Yes! | t: Here it is! I am waving it!
    t: Seven! | h: Seven what? | t: Seven falls! I am counting!
    l: Is he hurt? | t: Only his pride. | l: There was not much of it.
  `),
  /** The player is the bandit: what the two behind and above him say to each other. */
  trip: scenes(`
    h: Ha! Nice landing! | t: I was resting! | l: On me!
    l: Hero, he tripped! | h: I saw! It was beautiful!
    t: Ow! | h: Need help? | t: Yes! No! Go away!
    h: One more like that! | l: Do not give him ideas!
  `),
} as const;
export type Scene = (typeof SCENES)["see"][number];
