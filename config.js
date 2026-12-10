/**
 * 立体纸艺电子贺卡 · 中央配置文件
 * ------------------------------------------------------------
 * 后续填入旋转木马照片时，在 layer3.facets 对应项填入 photoUrl 即可。
 */

export const CARD_CONFIG = {
  // 彩蛋：角落正方体礼盒内的小卡片文案
  giftBox: {
    en: "More surprises await — just come find Brittany in person!",
    zh: "更多惊喜等着你，记得亲自来找萝北哦！",
  },

  // 第一层：立体纸艺生日蛋糕文案
  layer1: {
    en: "Happy Birthday to My Dearest Mom!",
    zh: "祝老妈生日快乐！",
  },

  // 第二层：海洋、灯塔、时间与星光 · 信笺（上板块全英文，下板块全中文）
  layer2: {
    titleEn: "To the One Who Has Always Been My Harbor",
    titleZh: "致永远给我温暖的港湾",
    enParagraphs: [
      {
        text: "“The fountains mingle with the river, and the rivers with the ocean; the winds of heaven mix for ever with a sweet emotion.” — Like Percy Bysshe Shelley wrote of waters drawn irresistibly toward one another, every tide of my drifting days has always known its way back to you.",
        poet: "Percy Bysshe Shelley · Love’s Philosophy",
      },
      {
        text: "“She walks in beauty, like the night of cloudless climes and starry skies; and all that’s best of dark and bright meet in her aspect and her eyes.” — In Lord Byron’s gentle cadence, I see the quiet radiance you carry through time: neither hurried by the years nor dimmed by the distance.",
        poet: "Lord Byron · She Walks in Beauty",
      },
      {
        text: "“It has been found again. What? — Eternity. It is the sea gone off with the sun.” — Arthur Rimbaud once glimpsed eternity where the sea meets the light; for me, that eternity lives in the warm glow of your lighthouse, standing steadfast above every dark wave so my small boat may always sail home.",
        poet: "Arthur Rimbaud · Eternity",
      },
      {
        text: "In the spirit of Jorge Luis Borges, who saw time as a river of stars and quiet miracles, and Hermann Hesse, who whispered that love is the stillness lighting our inward sky: no matter how far the currents carry me beneath shifting constellations, your tenderness remains my compass, my shore, and my unfailing harbor.",
        poet: "Borges & Hesse · Time, Starlight & Homecoming",
      },
    ],
    zhParagraphs: [
      {
        text: "“泉水总是汇入江河，江河终将奔向大海；天穹的微风也永远与甜蜜的深情相拥。”——正如雪莱笔下水与海彼此奔赴的宿命，无论我的日子驶向何方，潮汐与归途永远认得回到你身边的方向。",
        poet: "雪莱《爱的哲学》",
      },
      {
        text: "“她走在美的光彩里，像无云的夜空与繁星闪烁；明暗交织中最温润的一切，都凝汇在她的神采与双眸。”——借拜伦清澄的诗行，我看见你在时光里始终从容的微光：不被岁月催促，亦不被山海冲淡。",
        poet: "拜伦《她走在美的光彩里》",
      },
      {
        text: "“它被重新寻回了。什么？——是永恒。那是大海与太阳一同远去的光影。”——兰波曾在海天交汇处瞥见永恒；而对我而言，永恒就住在你那座永不熄灭的灯塔里，守望在每一重波浪之上，让我的小船总有归航的港湾。",
        poet: "兰波《永恒》",
      },
      {
        text: "宛如博尔赫斯笔下流淌着星辰与奇迹的时间之河，也似黑塞轻声诉说的那束照亮心海的微光：无论星图如何流转、海风将我带往多远的地方，你的温柔始终是我不变的罗盘、彼岸与温暖港湾。",
        poet: "致意博尔赫斯与黑塞 · 时间、星光与归航",
      },
    ],
  },

  // 第三层：立体纸艺旋转木马照片墙（6面独立马卡龙分色，竖版 4:3 相框）
  layer3: {
    titleEn: "Treasured Moments",
    titleZh: "时光珍藏",
    facets: [
      {
        name: "Blush Strawberry",
        color: "#F6C8D2",
        accent: "#E395A7",
        photoUrl: "./assets/photos/01-blush-pink.jpg",
        caption: "",
      },
      {
        name: "Buttercream Lemon",
        color: "#F8ECC0",
        accent: "#DFC372",
        photoUrl: "./assets/photos/02-buttercream.jpg",
        caption: "",
      },
      {
        name: "Baby Sky Blue",
        color: "#C4E2F3",
        accent: "#83B6D6",
        photoUrl: "./assets/photos/03-sky-blue.jpg",
        caption: "",
      },
      {
        name: "Pistachio Mint",
        color: "#C8EAD9",
        accent: "#81C1A3",
        photoUrl: "./assets/photos/04-pistachio-mint.jpg",
        caption: "",
      },
      {
        name: "Lavender Lilac",
        color: "#DFCEF3",
        accent: "#AD8ED5",
        photoUrl: "./assets/photos/05-lavender.jpg",
        caption: "",
      },
      {
        name: "Apricot Sorbet",
        color: "#F9D6BF",
        accent: "#E3A17B",
        photoUrl: "./assets/photos/06-apricot.jpg",
        caption: "",
      },
    ],
  },
};
