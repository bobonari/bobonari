# 平安割烹 リアル版 — 残り10シーンの生成プロンプト

完成済み：01 夜明けの厨房／02 朱雀大路で目覚める（`clips/`）。
以下の03〜12は、Canvaの枠リセット後（2027年1月1日 UTC＝日本時間9時）や、Kling・Sora・Veoなど他の動画AIでそのまま使えます。
各15秒・16:9。**主人公の参照画像には `prev/chef_0.8.jpg`（01の健のフレーム）を毎回添付**すると、顔と衣装が揃います。

共通の指定（毎回末尾に付ける）:
> Realistic live-action film look, natural light, no captions, no subtitles, no text or logos anywhere in frame. Same chef as the reference image: Japanese man in his late 40s, grey temples, white chef's jacket, navy apron, white chef's cap.

| # | 場面 | セリフ | プロンプト（英語） |
|---|---|---|---|
| 03 | 味のない宴 | 健「え……味、ないの！？」 | A Heian-era noble's hall with gold folding screens and bamboo blinds; three nobles in court robes and tall black eboshi hats eat plain unseasoned food from black-and-red lacquer trays with a tall cylinder of white rice, dipping each bite into four tiny dishes of salt, vinegar, dark hishio paste and sake. Close-up of a dip. The chef peeks out from behind a gold screen, eyes wide, and whispers in Japanese; the nobles slowly turn to look at him. Warm lamp light. |
| 04 | 東市で開店 | なし | Heian-kyo East Market, dirt lane of thatched wooden stalls. The chef hangs a plain indigo curtain on his tiny stall. A woman pays with a small bag of rice, a farmer with a daikon radish, piled beside a bolt of indigo cloth. Close-up: he weighs the rice bag in his palm and smiles with resolve. Bright late-morning sun. |
| 05 | 夜の一番出汁 | なし | Night at the market stall lit by two orange paper lanterns under a full moon. The chef lifts a wide sheet of kombu from an iron pot over a wood fire just before it boils, then ladles clear golden broth into a dark wooden bowl and sets it on the counter; steam glows gold. |
| 06 | 小鷹の涙 | 小鷹「……おいしい……！」 | Same night stall. A thin Japanese boy about 10 in a patched light-brown hemp robe with a small topknot lifts the wooden bowl with both hands, sips, his eyes fill with tears, he whispers in Japanese, then smiles and hugs the warm bowl. Warm lantern light. |
| 07 | 京じゅうの行列 | なし | Bright midday at the East Market: a long queue of townspeople, nobles and women in layered robes stretches down the lane to the chef's tiny stall. He ladles broth and hands bowls out with both hands, smiling; customers sip in delighted surprise. High wide shot as the queue winds around the corner. |
| 08 | 膳麻呂の怒り | 膳麻呂「格式を乱す市井の料理人め……！」「帝の御前で、白黒つけてくれよう！」 | Grand Heian palace hall with vermilion pillars. A stocky man in his 50s with a thin moustache, deep purple court robe and tall black eboshi (the imperial head chef) strides in furious, shouts in Japanese, points with a swinging sleeve, then bows toward the emperor's lowered bamboo blind. Hard side light. |
| 09 | 山海の珍味百品 | なし | Same palace hall. Servants in white robes stack lacquer trays heaped with grilled sea bream, abalone, prawns and colourful dishes into a tower taller than a person in front of the emperor's dais. Seated nobles lower their fans in awe; the head chef stands beside it with a smug smile. |
| 10 | 一椀の吸い物 | なし | Same hall, dim, a single shaft of daylight. The chef walks across the polished floor carrying one black lacquer lidded bowl, kneels before the dais, sets it on a low stand and lifts the lid: clear golden broth with a white cube of fish, a sliver of yuzu peel and green mitsuba; steam curls up in the light. Silence. |
| 11 | 帝「心の味じゃ」 | 帝「……これは、心の味じゃ。」 | The bamboo blind rolls up to reveal a dignified fictional Heian emperor in a golden-brown robe and black court crown holding the black lacquer bowl. He sips, closes his eyes, smiles and speaks softly in Japanese; his eyes are moist as he gazes at the bowl. Soft warm light. (Fictional emperor, not a real historical figure.) |
| 12 | 千年前の料理書 | なし | Back in the same modern kappo kitchen at dawn (as clip 01). The chef blinks, holding kombu in chopsticks, notices an old string-bound book with a faded brown cover on the counter, opens it to yellowed pages of faded vertical brush ink and a small red seal, then looks up with wet eyes and a soft smile. Soft morning light. |

## 編集で入れるテロップ（`overlay/make.mjs` で作成）
- 08：大膳職 料理長・藤原膳麻呂
- 09：「膳麻呂の料理——山海の珍味、百品。」
- 10：「差し出したのは、一椀の吸い物だけ。」
- 12：「手元に、千年前の料理書。書き残したのは、あの少年だった。」
- エンド：「豪華さではなく、素材の力を引き出すこと。それが、千年変わらない料理の本質。」
