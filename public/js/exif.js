/*
 * 照片資料讀取（EXIF）：在瀏覽器端直接解析 JPEG 檔裡的拍攝資訊，不需要任何套件。
 * 必須讀「原始檔案」：圖片經過壓縮或像素濾鏡後，EXIF 會被清掉。
 *
 * TC.exif.read(file) → Promise<{
 *   takenAt?: "2026-06-12T17:42",   拍攝時間（相機的本地時間）
 *   gps?: {lat, lng},                GPS 座標
 *   camera?, lens?, focal?, focal35?, aperture?, shutter?, iso?,
 *   width?, height?, orientation?
 * }>  讀不到就回傳 {}
 */
window.TC = window.TC || {};

TC.exif = (function () {
  const TAGS = {
    0x010F: "make", 0x0110: "model", 0x0112: "orientation", 0x0132: "dateTime",
    0x8769: "exifIFD", 0x8825: "gpsIFD",
    0x829A: "exposureTime", 0x829D: "fNumber", 0x8827: "iso", 0x9003: "dateTimeOriginal",
    0x920A: "focalLength", 0xA405: "focal35", 0xA434: "lensModel", 0xA002: "pixelX", 0xA003: "pixelY"
  };
  const GPS = { 1: "latRef", 2: "lat", 3: "lngRef", 4: "lng" };

  function readIFD(view, tiff, offset, little, map, out) {
    if (offset + 2 > view.byteLength) return;
    const n = view.getUint16(offset, little);
    for (let i = 0; i < n; i++) {
      const e = offset + 2 + i * 12;
      if (e + 12 > view.byteLength) break;
      const tag = view.getUint16(e, little);
      const name = map[tag];
      if (!name) continue;
      const type = view.getUint16(e + 2, little);
      const count = view.getUint32(e + 4, little);
      const size = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8, 11: 4, 12: 8 }[type] || 1;
      const ptr = size * count > 4 ? tiff + view.getUint32(e + 8, little) : e + 8;
      if (ptr + size * count > view.byteLength) continue;
      const one = k => {
        const p = ptr + k * size;
        switch (type) {
          case 1: case 7: return view.getUint8(p);
          case 3: return view.getUint16(p, little);
          case 4: return view.getUint32(p, little);
          case 9: return view.getInt32(p, little);
          case 5: { const d = view.getUint32(p + 4, little); return d ? view.getUint32(p, little) / d : 0; }
          case 10: { const d = view.getInt32(p + 4, little); return d ? view.getInt32(p, little) / d : 0; }
          case 11: return view.getFloat32(p, little);
          case 12: return view.getFloat64(p, little);
          default: return 0;
        }
      };
      let v;
      if (type === 2) {
        let s = "";
        for (let k = 0; k < count; k++) { const c = view.getUint8(ptr + k); if (!c) break; s += String.fromCharCode(c); }
        v = s.trim();
      } else if (count === 1) v = one(0);
      else v = Array.from({ length: Math.min(count, 8) }, (_, k) => one(k));
      out[name] = v;
    }
  }

  function parse(buf) {
    const view = new DataView(buf);
    if (view.byteLength < 4 || view.getUint16(0) !== 0xFFD8) return null;
    let off = 2;
    while (off + 4 < view.byteLength) {
      const marker = view.getUint16(off);
      const len = view.getUint16(off + 2);
      if (marker === 0xFFE1 && view.getUint32(off + 4) === 0x45786966) { // "Exif"
        const tiff = off + 10;
        const little = view.getUint16(tiff) === 0x4949;
        const raw = {};
        readIFD(view, tiff, tiff + view.getUint32(tiff + 4, little), little, TAGS, raw);
        if (raw.exifIFD) readIFD(view, tiff, tiff + raw.exifIFD, little, TAGS, raw);
        if (raw.gpsIFD) readIFD(view, tiff, tiff + raw.gpsIFD, little, GPS, raw);
        return raw;
      }
      if ((marker & 0xFF00) !== 0xFF00 || marker === 0xFFDA) break;
      off += 2 + len;
    }
    return null;
  }

  function dms(a, ref) {
    if (!Array.isArray(a) || a.length < 3) return null;
    let d = a[0] + a[1] / 60 + a[2] / 3600;
    if (ref === "S" || ref === "W") d = -d;
    return Math.round(d * 1e6) / 1e6;
  }
  function isoTime(s) {
    const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/.exec(s || "");
    return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : "";
  }
  function shutter(t) {
    if (!t) return "";
    if (t >= 1) return (Math.round(t * 10) / 10) + "s";
    return "1/" + Math.round(1 / t) + "s";
  }

  async function read(file) {
    try {
      if (!file || !/jpe?g/i.test(file.type || file.name || "")) return {};
      const buf = await file.slice(0, 256 * 1024).arrayBuffer();
      const r = parse(buf);
      if (!r) return {};
      const out = {};
      const t = isoTime(r.dateTimeOriginal || r.dateTime);
      if (t) out.takenAt = t;
      const lat = dms(r.lat, r.latRef), lng = dms(r.lng, r.lngRef);
      if (lat != null && lng != null && (lat || lng)) out.gps = { lat, lng };
      const make = (r.make || "").replace(/\s+/g, " ");
      let model = (r.model || "").replace(/\s+/g, " ");
      if (make && model && !model.toLowerCase().startsWith(make.toLowerCase().split(" ")[0])) model = make + " " + model;
      if (model || make) out.camera = model || make;
      if (r.lensModel) out.lens = r.lensModel;
      if (r.focalLength) out.focal = Math.round(r.focalLength * 10) / 10 + "mm";
      if (r.focal35) out.focal35 = r.focal35 + "mm";
      if (r.fNumber) out.aperture = "f/" + (Math.round(r.fNumber * 10) / 10);
      if (r.exposureTime) out.shutter = shutter(r.exposureTime);
      if (r.iso) out.iso = "ISO " + (Array.isArray(r.iso) ? r.iso[0] : r.iso);
      if (r.pixelX && r.pixelY) { out.width = r.pixelX; out.height = r.pixelY; }
      if (r.orientation) out.orientation = r.orientation;
      return out;
    } catch (e) {
      console.warn("EXIF 讀取失敗", e);
      return {};
    }
  }

  return { read, parse };
})();
