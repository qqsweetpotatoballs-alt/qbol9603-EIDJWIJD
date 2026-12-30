/*
 * 語言與匿名顯示（兩種風格共用）
 *  - TC.lang：'zh' | 'en'。像素風固定中文；PhotoShare 可在右上切換，記在 localStorage
 *  - TC.L(en, zh)：依語言回傳文字
 *  - TC.tr(text)：把示範內容的地點、標籤翻成英文（只有英文模式、而且字典裡有才翻）
 *  - TC.anon.post(p) / TC.anon.comment(c, post, list)：公開內容一律匿名
 */
window.TC = window.TC || {};

(function () {
  let saved = null;
  try { saved = localStorage.getItem("tc_lang"); } catch (e) {}
  TC.lang = document.documentElement.dataset.fixedLang || saved || document.documentElement.dataset.defaultLang || "zh";
  TC.L = (en, zh) => (TC.lang === "en" ? en : zh);
  TC.setLang = function (l) {
    TC.lang = l;
    try { localStorage.setItem("tc_lang", l); } catch (e) {}
    document.documentElement.lang = l === "en" ? "en" : "zh-Hant";
  };

  // 示範內容與常見標籤的英文
  const EN = {
    "台南市 · 安平觀夕平台": "Anping Sunset Deck, Tainan", "台中市 · 大慶車站旁平交道": "Daqing Rail Crossing, Taichung",
    "南投縣 · 清境農場山坡": "Cingjing Hillside, Nantou", "南投縣 · 合歡山武嶺": "Wuling, Hehuan Mountain",
    "花蓮縣 · 富里向日葵田": "Fuli Sunflower Field, Hualien", "學校 · 三年二班教室": "Classroom 3-2, School",
    "台北市 · 信義區": "Xinyi District, Taipei",
    "清晨": "Dawn", "上午": "Morning", "中午": "Noon", "下午": "Afternoon", "傍晚": "Dusk", "夜晚": "Night", "白天": "Daytime",
    "三分法": "Rule of thirds", "水平線構圖": "Horizon line", "引導線": "Leading lines", "對稱": "Symmetry", "框景": "Framing",
    "留白": "Negative space", "前景襯托": "Foreground interest", "對角線": "Diagonal", "置中構圖": "Centered", "剪影": "Silhouette",
    "天地二分": "Half sky, half land", "一點透視": "One-point perspective", "層次": "Layering", "地景襯托": "Landscape base",
    "逆光": "Backlight", "順光": "Front light", "長曝光": "Long exposure", "淺景深": "Shallow depth of field", "低角度": "Low angle",
    "黃金時刻": "Golden hour", "黃金時刻光線": "Golden-hour light", "夜景模式": "Night mode", "高調": "High key", "柔光": "Soft light",
    "腳架": "Tripod", "高 ISO": "High ISO", "偏光鏡": "Polarizer", "窗光": "Window light", "手持穩定": "Handheld",
    "雨天反光": "Rain reflections", "曝光補償 -0.7": "Exposure −0.7", "曝光補償 +1": "Exposure +1", "低角度地平線": "Low horizon",
    "高 ISO / 長曝光": "High ISO / long exposure",
    "風景": "Landscape", "夕陽": "Sunset", "海邊": "Seaside", "街景": "Street", "夜景": "Night scene", "花卉": "Flowers",
    "人像": "Portrait", "校園": "Campus", "星空": "Stars", "天空": "Sky", "城市": "City", "鐵道": "Railway", "室內": "Interior",
    "春天": "Spring", "夏天": "Summer", "冬天": "Winter", "山景": "Mountains", "動物": "Animals", "生活": "Everyday",
    "平視 · 遠景 · 橫幅": "Eye level · Wide · Landscape", "平視 · 中景 · 橫幅": "Eye level · Medium · Landscape",
    "低角度 · 中景 · 橫幅": "Low angle · Medium · Landscape", "低角度 · 遠景 · 橫幅": "Low angle · Wide · Landscape",
    "仰角 · 大遠景 · 橫幅": "Upward · Extra wide · Landscape", "俯角 · 大遠景 · 橫幅": "High angle · Extra wide · Landscape",
    "構圖": "Composition", "光線": "Light", "手法": "Technique", "器材": "Gear", "後製": "Editing", "提問": "Question", "共鳴": "Echo",
    // 示範投稿的說明
    "放學後騎車到海邊，夕陽剛好落進海裡。": "Rode to the sea after school, just as the sun slipped into the water.",
    "高二那年的夏天，社團教室的電風扇一直喀喀響，大家還是待到很晚。": "That summer in eleventh grade, the club-room fan kept rattling, and we stayed late anyway.",
    "那晚的流星雨，許了三個願望。": "The meteor shower that night — I made three wishes.",
    "畢業典禮那天，山坡上的櫻花全開了。": "On graduation day, every cherry tree on the hill was in bloom.",
    "如果能回到某一天，我想回到第一次上台唱歌的那個下午。": "If I could return to one day, it would be the afternoon I first sang on stage.",
    "平交道的鈴聲響起，等車的時候天空變成橘色。": "The crossing bell rang, and while we waited the sky turned orange.",
    "超大的積雨雲和一整片向日葵。": "A towering summer cloud over a field of sunflowers.",
    "謝謝那時候陪我走回家的你。": "Thank you for walking me home back then.",
    "空無一人的教室，窗簾被風吹起來。": "An empty classroom, the curtains lifting in the wind.",
    "加班回家的路上，城市還亮著。": "On the way home from a late shift, the city was still awake.",
    "今天也有好好吃飯，給明天的自己一點勇氣。": "Ate well today. A little courage for tomorrow's me.",
    "期末週加油！熬過去就是寒假了。": "Hang in there for finals week — winter break is just ahead.",
    "中午的安平好藍，海風超大。": "Anping at noon — impossibly blue, and the wind was wild.",
    "聖誕夜的海邊，月亮代替了夕陽。": "Christmas Eve by the sea; the moon took the sunset's place.",
    "早上第一班車之前，平交道好安靜。": "Before the first train of the morning, the crossing was so quiet.",
    "下雨的晚上，號誌燈的光暈好漂亮。": "A rainy night, and the signal lights glowed beautifully.",
    "暑假再回來，櫻花樹變成一大片綠蔭。": "Back in summer, the cherry tree had become a wide green shade.",
    "寒流來的早上，整片山坡都結霜了。": "The morning the cold front came, the whole hillside was frosted.",
    "嗨！這張是聖誕夜在安平拍的月亮，只寄給你看。歡迎加入～": "Hi! I took this moon at Anping on Christmas Eve — just for you. Welcome aboard.",
    "地平線壓在下 1/3，天空的漸層整個出來了，好會！": "Putting the horizon on the lower third really lets the gradient sing. Lovely.",
    "請問逆光的時候是點哪裡對焦？我拍都一片黑。": "Where do you focus when shooting into the light? Mine always come out dark.",
    "點天空亮的地方再把曝光往下拉一點，夕陽顏色就會留住～": "Tap the bright sky, then pull exposure down a little — the sunset colours stay.",
    "原來中午的安平長這樣！我只看過傍晚的。": "So this is Anping at noon! I'd only ever seen it at dusk.",
    "8 秒曝光是用腳架嗎？手機有辦法嗎？": "Was the 8-second exposure on a tripod? Can a phone do it?",
    "我用小腳架。手機可以開夜景模式，靠在欄杆上也行。": "A small tripod. On a phone, use night mode and rest it on the railing.",
    "我也拍過同一個平交道！早上跟傍晚完全不一樣。": "I've shot this same crossing! Morning and dusk feel completely different.",
    "我畢業那天拍的就是這棵樹，夏天居然這麼綠。": "This is the tree I shot on graduation day — I had no idea it got this green.",
    "星空有後製嗎？顏色好乾淨。": "Did you edit the stars? The colours are so clean."
  };
  TC.tr = function (text) {
    if (TC.lang !== "en" || !text) return text;
    if (EN[text]) return EN[text];
    if (text.includes(" · ")) return text.split(" · ").map(x => EN[x] || x).join(" · ");
    return text;
  };
  TC.trList = arr => (arr || []).map(TC.tr);

  /* ---------- 匿名 ---------- */
  const mine = p => !!(TC.data && TC.data.user && p && p.mine);
  TC.anon = {
    post(p) { return mine(p) ? TC.L("You", "你") : TC.L("Anonymous", "匿名"); },
    initial(p) { return mine(p) ? TC.L("Y", "你") : TC.L("A", "匿"); },
    /** 交流留言：作者本人 →「作者」；其他人依第一次留言的順序 → 旅人 A、旅人 B… */
    comment(c, post, list) {
      // 只用「是否作者」與每則投稿各自的代號 alias，不需要、也拿不到 uid
      if (c.isAuthor) return TC.L("Author", "作者");
      const order = [];
      (list || []).forEach(x => { if (x.postId === c.postId && !x.isAuthor && !order.includes(x.alias)) order.push(x.alias); });
      const i = Math.max(0, order.indexOf(c.alias));
      const tag = String.fromCharCode(65 + (i % 26));
      const name = TC.L("Traveler " + tag, "旅人 " + tag);
      return TC.data && TC.data.user && c.mine ? name + TC.L(" (you)", "（你）") : name;
    }
  };
})();
