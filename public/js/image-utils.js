/* 圖片工具：上傳前在瀏覽器端縮圖、壓縮成 JPEG（避免超過資料庫單筆大小上限） */
window.TC = window.TC || {};

TC.img = {
  /**
   * @param {File} file
   * @param {{maxSide?:number, maxChars?:number}} opt
   * @returns {Promise<string>} data URL
   */
  async compress(file, opt = {}) {
    const maxSide = opt.maxSide || 1280;
    const maxChars = opt.maxChars || 700000;
    if (!file || !/^image\//.test(file.type)) throw new Error("請選擇圖片檔（JPG、PNG、GIF、WebP）");
    if (file.size > 15 * 1024 * 1024) throw new Error("圖片太大了，請選 15MB 以下的檔案");

    const url = URL.createObjectURL(file);
    try {
      if (opt.pixel) return await TC.img.pixelate(url, opt.pixelSide || 160);
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error("無法讀取這張圖片"));
        i.src = url;
      });
      let side = maxSide;
      let quality = 0.82;
      let out = "";
      for (let k = 0; k < 7; k++) {
        const s = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * s));
        const h = Math.max(1, Math.round(img.naturalHeight * s));
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        out = c.toDataURL("image/jpeg", quality);
        if (out.length <= maxChars) return out;
        side *= 0.8;
        quality = Math.max(0.5, quality - 0.08);
      }
      return out;
    } finally {
      URL.revokeObjectURL(url);
    }
  },

  /** 像素濾鏡：縮到很小（最長邊 side px）、減少顏色層次，存成 PNG；顯示時用 image-rendering: pixelated 放大 */
  async pixelate(src, side) {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("無法讀取這張圖片"));
      i.src = src;
    });
    const s = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * s));
    const h = Math.max(1, Math.round(img.naturalHeight * s));
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h);
    const step = 32; // 每個色版只留 8 階，做出 8-bit 色感
    for (let i = 0; i < d.data.length; i += 4) {
      d.data[i] = Math.min(255, Math.round(d.data[i] / step) * step);
      d.data[i + 1] = Math.min(255, Math.round(d.data[i + 1] / step) * step);
      d.data[i + 2] = Math.min(255, Math.round(d.data[i + 2] / step) * step);
      d.data[i + 3] = 255;
    }
    ctx.putImageData(d, 0, 0);
    return c.toDataURL("image/png");
  },

  /** 圖片載入後，如果原圖很小（像素圖），就用像素方式放大 */
  markPixel(img) {
    const check = () => { if (img.naturalWidth && img.naturalWidth <= 320) img.classList.add("pixel"); };
    if (img.complete) check(); else img.addEventListener("load", check, { once: true });
  }
};
