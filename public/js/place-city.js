/*
 * 地點隱私：從地點文字判斷「縣市」
 *   瀏覽器（TC.placeCity）與伺服器（require）共用同一份規則，結果一致。
 *   - 先找台灣 22 個縣市（中文「台／臺」皆可，或英文名稱）
 *   - 再找開頭是「○○市 / ○○縣」的寫法（例如國外的「京都市」）
 *   - 判斷不出來 → 回傳空字串，由呼叫端提示使用者補上縣市或勾選「公開詳細地點」
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.TC = root.TC || {}; root.TC.placeCity = api.placeCity; root.TC.placeCityInfo = api; }
})(typeof self !== "undefined" ? self : this, function () {
  const ZH = ["臺北市", "新北市", "桃園市", "臺中市", "臺南市", "高雄市", "基隆市", "新竹市", "嘉義市",
    "新竹縣", "苗栗縣", "彰化縣", "南投縣", "雲林縣", "嘉義縣", "屏東縣", "宜蘭縣", "花蓮縣", "臺東縣", "澎湖縣", "金門縣", "連江縣"];
  // 英文名稱 → 中文縣市（較長的名稱放前面，避免 "Taipei" 搶先比對到 "New Taipei"）
  const EN = [
    ["new taipei", "新北市"], ["taipei", "臺北市"], ["taoyuan", "桃園市"], ["taichung", "臺中市"], ["tainan", "臺南市"],
    ["kaohsiung", "高雄市"], ["keelung", "基隆市"], ["hsinchu county", "新竹縣"], ["hsinchu", "新竹市"],
    ["chiayi county", "嘉義縣"], ["chiayi", "嘉義市"], ["miaoli", "苗栗縣"], ["changhua", "彰化縣"], ["nantou", "南投縣"],
    ["yunlin", "雲林縣"], ["pingtung", "屏東縣"], ["yilan", "宜蘭縣"], ["hualien", "花蓮縣"], ["taitung", "臺東縣"],
    ["penghu", "澎湖縣"], ["kinmen", "金門縣"], ["lienchiang", "連江縣"], ["matsu", "連江縣"]
  ];

  function placeCity(place) {
    const p = String(place || "").trim();
    if (!p) return "";
    const zh = p.replace(/台/g, "臺");
    // 「臺北市」與「新北市」：新北市要先比對（"新北市" 不含 "臺北市"，兩者互不包含，但依出現位置取最前面的）
    let best = null;
    ZH.forEach(c => { const i = zh.indexOf(c); if (i >= 0 && (!best || i < best.i)) best = { c, i }; });
    if (best) return p.includes("台" + best.c.slice(1)) ? "台" + best.c.slice(1) : best.c;
    const low = p.toLowerCase();
    for (const [k, v] of EN) {
      if (new RegExp("(^|[^a-z])" + k.replace(" ", "\\s+") + "([^a-z]|$)").test(low)) return v;
    }
    const head = p.match(/^[^·・,，\s\d]{1,5}?[市縣]/);
    if (head) return head[0];
    return "";
  }

  return { placeCity, CITIES: ZH };
});
