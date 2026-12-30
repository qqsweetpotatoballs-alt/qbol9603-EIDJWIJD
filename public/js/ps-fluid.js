/*
 * PhotoShare 墨水流體
 *  - WebGL 畫一整片「黑色、半透明的墨水在水中暈開」（domain-warped noise），整個世界是連續的，不會被切掉
 *  - 每一頁對應世界裡的一個位置；換頁時「鏡頭」用彈簧平滑移動過去，帶一點擺動與旋轉，像攝影機在水中移動
 *  - 投稿照片變成很小、大小不一的顆粒（像水裡的沙），被墨水的流動帶著走；滑鼠移上去會放大並顯示地點時間
 *  - 每頁可以指定一塊「清澈區」，墨水在那裡變淡，文字才清楚
 *  沒有 WebGL 時退回柔和的漸層，不影響其他功能
 */
window.TC = window.TC || {};

TC.fluid = (function () {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let gl, prog, cv, U = {}, W = 1, H = 1, dpr = 1, ok = false;
  let time = 0;
  // 鏡頭（彈簧）：位置、速度、目標
  const cam = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, rot: 0, zoom: 1, tzoom: 1, vz: 0 };
  const clear = { cur: [0, 0, 0, 0], tgt: [0, 0, 0, 0] };   // 清澈區（畫面 0..1）
  // 每一頁在墨水世界裡的位置（x, y, 縮放）
  const SPOTS = [[0.0, 0.0, 1.0], [-0.55, 2.3, 1.15], [0.6, 4.4, 0.9], [-0.1, 6.6, 1.05]];

  /* ---------------- 著色器 ---------------- */
  const VS = `attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}`;
  const FS = `precision highp float;
varying vec2 v;
uniform vec2 uRes;uniform float uT;uniform vec2 uCam;uniform float uRot;uniform float uZoom;uniform vec2 uVel;uniform vec4 uClear;uniform float uMob;
vec3 permute(vec3 x){return mod(((x*34.)+1.)*x,289.);}
float sn(vec2 v){const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
 vec2 i=floor(v+dot(v,C.yy));vec2 x0=v-i+dot(i,C.xx);vec2 i1=(x0.x>x0.y)?vec2(1.,0.):vec2(0.,1.);
 vec4 x12=x0.xyxy+C.xxzz;x12.xy-=i1;i=mod(i,289.);
 vec3 p=permute(permute(i.y+vec3(0.,i1.y,1.))+i.x+vec3(0.,i1.x,1.));
 vec3 m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.);m=m*m;m=m*m;
 vec3 x=2.*fract(p*C.www)-1.;vec3 h=abs(x)-.5;vec3 ox=floor(x+.5);vec3 a0=x-ox;
 m*=1.79284291400159-.85373472095314*(a0*a0+h*h);
 vec3 g;g.x=a0.x*x0.x+h.x*x0.y;g.yz=a0.yz*x12.xz+h.yz*x12.yw;return 130.*dot(m,g);}
float fbm(vec2 p){float f=0.,a=.5;mat2 r=mat2(.8,.6,-.6,.8);for(int i=0;i<5;i++){f+=a*sn(p);p=r*p*2.02+vec2(1.7,9.2);a*=.5;}return f;}
float pathX(float y){return .42*sin(y*1.05+.6)+.16*sin(y*2.3+1.3);}
void main(){
 vec2 uv=v; float asp=uRes.x/uRes.y;
 vec2 p=(uv-.5)*vec2(asp,1.);
 float c=cos(uRot),s=sin(uRot); p=mat2(c,-s,s,c)*p; p/=uZoom; p.y=-p.y; p+=uCam;
 float t=uT*.05;
 vec2 drag=uVel*.35;
 vec2 P=p*.52;
 // 兩層扭曲 → 像墨水在水裡被慢慢攪開
 vec2 q=vec2(fbm(P+vec2(0.,t)+drag),fbm(P+vec2(5.2,1.3)-t*.7));
 vec2 r=vec2(fbm(P+2.1*q+vec2(1.7,9.2)+t*1.2),fbm(P+2.1*q+vec2(8.3,2.8)-t*.9));
 float f=fbm(P*1.05+2.3*r);
 // 主墨流：沿著一條在世界裡蜿蜒的路徑，邊緣被水流撕開
 float w=.30+.10*sin(p.y*.8+1.)+(uMob*.06);
 float d=(p.x-pathX(p.y)-.32*(r.x-.1))/w;
 float plume=exp(-d*d*1.4);
 float d2=(p.x+pathX(p.y*.7+3.)*1.1+1.0)/(w*.7);
 float plume2=exp(-d2*d2*1.8)*.5;
 float pl=plume+plume2;
 float n=f*.5+.5;
 float body=smoothstep(.3,.95,n+pl*.25-.06)*pl;
 // 細細的墨絲，只在墨流附近
 float fil=smoothstep(.025,0.,abs(f-.12))*.22*smoothstep(.2,.7,pl);
 float haze=smoothstep(.2,1.,pl)*.12;
 float dens=clamp(body*1.15+fil+haze,0.,1.);
 vec3 paper=vec3(.953,.933,.902);
 vec3 thin=vec3(.36,.37,.40); vec3 ink=vec3(.03,.03,.035);
 vec3 col=mix(thin,ink,smoothstep(.2,.85,dens));
 float alpha=pow(dens,1.1)*.8;
 // 清澈區：文字所在的地方墨水變淡
 vec2 sc=v; sc.y=1.-sc.y;
 vec2 e=vec2(.06,.08);
 float inX=smoothstep(uClear.x-e.x,uClear.x+e.x*.3,sc.x)*(1.-smoothstep(uClear.z-e.x*.3,uClear.z+e.x,sc.x));
 float inY=smoothstep(uClear.y-e.y,uClear.y+e.y*.3,sc.y)*(1.-smoothstep(uClear.w-e.y*.3,uClear.w+e.y,sc.y));
 alpha*=1.-.86*inX*inY*step(.001,uClear.z-uClear.x);
 // 紙的細微紋理
 float grain=(sn(uv*uRes*.55)*.5+.5)*.025;
 gl_FragColor=vec4(mix(paper-grain,col,alpha),1.);
}`;

  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  function setupGL() {
    try { gl = cv.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: true }); } catch (e) { gl = null; }
    if (!gl) return false;
    const vs = compile(gl.VERTEX_SHADER, VS), fs = compile(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return false;
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    ["uRes", "uT", "uCam", "uRot", "uZoom", "uVel", "uClear", "uMob"].forEach(n => { U[n] = gl.getUniformLocation(prog, n); });
    return true;
  }
  function size() {
    W = innerWidth; H = innerHeight;
    dpr = Math.min(devicePixelRatio || 1, 2) * (W * H > 1600 * 900 ? .5 : .62);   // 墨水用較低解析度畫，交給 CSS 柔和放大
    cv.width = Math.max(2, Math.round(W * dpr)); cv.height = Math.max(2, Math.round(H * dpr));
    if (gl) gl.viewport(0, 0, cv.width, cv.height);
    grains.size();
  }

  /* ---------------- 鏡頭（彈簧，帶一點擺動） ---------------- */
  function camStep(dt) {
    const k = 9, damp = 5.4;   // 稍微欠阻尼 → 到位前會輕輕晃一下，像手持攝影機
    const ax = (cam.tx - cam.x) * k - cam.vx * damp;
    const ay = (cam.ty - cam.y) * k - cam.vy * damp;
    cam.vx += ax * dt; cam.vy += ay * dt;
    cam.x += cam.vx * dt; cam.y += cam.vy * dt;
    const az = (cam.tzoom - cam.zoom) * 7 - cam.vz * 4.6;
    cam.vz += az * dt; cam.zoom += cam.vz * dt;
    const trot = Math.max(-.12, Math.min(.12, cam.vx * .05 - cam.vy * .018)) + Math.sin(time * .21) * .012;
    cam.rot += (trot - cam.rot) * Math.min(1, dt * 3);
    for (let i = 0; i < 4; i++) clear.cur[i] += (clear.tgt[i] - clear.cur[i]) * Math.min(1, dt * 4);
  }
  function draw() {
    if (!ok) return;
    gl.uniform2f(U.uRes, cv.width, cv.height);
    gl.uniform1f(U.uT, time);
    gl.uniform2f(U.uCam, cam.x, cam.y);
    gl.uniform1f(U.uRot, cam.rot);
    gl.uniform1f(U.uZoom, cam.zoom);
    gl.uniform2f(U.uVel, cam.vx * .25, cam.vy * .25);
    gl.uniform4f(U.uClear, clear.cur[0], clear.cur[1], clear.cur[2], clear.cur[3]);
    gl.uniform1f(U.uMob, W < 860 ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /* ---------------- 照片顆粒（像水裡的沙） ---------------- */
  const pathX = y => .42 * Math.sin(y * 1.05 + .6) + .16 * Math.sin(y * 2.3 + 1.3);
  const grains = {
    cv: null, ctx: null, list: [], imgs: [], posts: [], hover: null, open: null, sc: 1,
    size() {
      if (!this.cv) return;
      this.sc = Math.min(devicePixelRatio || 1, 2);
      this.cv.width = Math.round(W * this.sc); this.cv.height = Math.round(H * this.sc);
    },
    set(posts, onOpen) {
      this.open = onOpen;
      const imgs = posts.filter(p => p.type === "image").slice(0, 24);
      const sig = imgs.map(p => p.id).join(",");
      if (sig === this.sig) return;
      this.sig = sig; this.posts = imgs;
      this.imgs = imgs.map(p => { const i = new Image(); i.src = p.image; return i; });
      const N = Math.min(150, Math.max(60, imgs.length * 7));
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      this.list = Array.from({ length: imgs.length ? N : 0 }, (_, i) => {
        const y = -1.2 + rnd() * 9.4;
        const big = rnd() < .14;
        return {
          k: i % imgs.length, y, ox: (rnd() - .5) * 1.1, ph: rnd() * 6.28,
          s: big ? 24 + rnd() * 14 : 7 + Math.pow(rnd(), 1.4) * 16,   // 大部分很小，少數稍大
          sp: .02 + rnd() * .05, rot: (rnd() - .5) * .6, a: .55 + rnd() * .45
        };
      });
    },
    toScreen(wx, wy) {
      // 跟著色器同一套鏡頭換算（世界 → 畫面）
      const asp = W / H;
      let x = wx - cam.x, y = -(wy - cam.y);
      x *= cam.zoom; y *= cam.zoom;
      const c = Math.cos(-cam.rot), s = Math.sin(-cam.rot);
      const rx = c * x - s * y, ry = s * x + c * y;
      return [(rx / asp + .5) * W, (.5 - ry) * H];
    },
    step(dt) {
      if (!this.ctx) return;
      const ctx = this.ctx, sc = this.sc, u = Math.min(W, H) / 1080 * (W < 860 ? 1.5 : 1);
      ctx.setTransform(sc, 0, 0, sc, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const t = time;
      this.drawn = [];
      for (const g of this.list) {
        // 被墨水帶著走：順著墨流慢慢往下漂，加上漩渦般的擺動；鏡頭移動時會落後一點（懸浮感）
        g.y += g.sp * dt * .35;
        if (g.y > 8.4) g.y -= 9.6;
        const swirl = Math.sin(t * .35 + g.ph + g.y * 2.1) * .12 + Math.sin(t * .17 + g.ph * 2) * .08;
        const wx = pathX(g.y) + g.ox * (.55 + .2 * Math.sin(g.y + g.ph)) + swirl - cam.vx * .02;
        const wy = g.y + Math.cos(t * .3 + g.ph) * .05 - cam.vy * .015;
        const [x, y] = this.toScreen(wx, wy);
        if (x < -60 || x > W + 60 || y < -60 || y > H + 60) continue;
        const im = this.imgs[g.k];
        if (!im || !im.complete || !im.naturalWidth) continue;
        const hov = this.hover === g;
        const s = g.s * u * (hov ? 4.2 : 1);
        ctx.save();
        ctx.translate(x, y); ctx.rotate(g.rot + Math.sin(t * .4 + g.ph) * .15);
        ctx.globalAlpha = hov ? 1 : g.a;
        if (s > 14) { ctx.fillStyle = "#fbf8f3"; ctx.fillRect(-s / 2 - 2, -s * .375 - 2, s + 4, s * .75 + 4); }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(im, -s / 2, -s * .375, s, s * .75);
        ctx.restore();
        this.drawn.push({ g, x, y, s });
      }
      if (this.hover) {
        const d = this.drawn.find(o => o.g === this.hover);
        if (d) {
          const p = this.posts[this.hover.k];
          const label = [p.meta && p.meta.place ? TC.tr(p.meta.place) : TC.L("Anonymous", "匿名"), p.meta && p.meta.takenAt ? TC.places.fmtTime(p) : ""].filter(Boolean).join(" · ");
          ctx.font = `italic ${Math.round(15 * Math.max(.9, u))}px "PS Serif", Georgia, serif`;
          const tw = ctx.measureText(label).width;
          const lx = Math.min(W - tw - 24, d.x + d.s * .55), ly = d.y + d.s * .45 + 22;
          ctx.globalAlpha = .95; ctx.fillStyle = "#fbf8f3"; ctx.fillRect(lx - 10, ly - 18, tw + 20, 28);
          ctx.fillStyle = "#1b1a18"; ctx.fillText(label, lx, ly);
        }
      }
    },
    hit(x, y) {
      let best = null, bd = 1e9;
      for (const o of this.drawn || []) {
        const r = Math.max(10, o.s * .7), d = Math.hypot(o.x - x, o.y - y);
        if (d < r && d < bd) { bd = d; best = o.g; }
      }
      return best;
    }
  };

  /* ---------------- 主迴圈 ---------------- */
  let last = 0;
  function loop(now) {
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    if (!document.hidden) {
      time += dt;
      camStep(dt);
      draw();
      grains.step(dt);
    }
    requestAnimationFrame(loop);
  }

  function init() {
    cv = document.getElementById("fluid");
    grains.cv = document.getElementById("grains");
    if (grains.cv) grains.ctx = grains.cv.getContext("2d");
    if (!cv) return;
    ok = setupGL();
    if (!ok) document.body.classList.add("no-webgl");
    size();
    addEventListener("resize", size);
    // 滑鼠移到顆粒上：放大、顯示地點時間；點一下打開
    const interactive = el => el && el.closest && el.closest("a,button,input,textarea,select,label,form,.paper-card,.sheet,.drawer,.dock,.top,.grid,.echo-stage,.echo-info,.river-items,.places,.board-bar");
    addEventListener("pointermove", e => {
      if (interactive(e.target)) { grains.hover = null; document.body.style.cursor = ""; return; }
      grains.hover = grains.hit(e.clientX, e.clientY);
      document.body.style.cursor = grains.hover ? "pointer" : "";
    }, { passive: true });
    addEventListener("click", e => {
      if (interactive(e.target)) return;
      const g = grains.hit(e.clientX, e.clientY);
      if (g && grains.open) grains.open(grains.posts[g.k]);
    });
    if (reduce) { const tick = () => { camStep(1); cam.x = cam.tx; cam.y = cam.ty; cam.zoom = cam.tzoom; draw(); grains.step(0); }; tick(); setInterval(tick, 1200); }
    else requestAnimationFrame(t => { last = t; loop(t); });
  }

  /** 換頁：鏡頭移到第 i 頁的位置 */
  function goTo(i, instant) {
    const s = SPOTS[Math.max(0, Math.min(SPOTS.length - 1, i))];
    cam.tx = s[0] * (W < 860 ? .35 : 1); cam.ty = s[1]; cam.tzoom = s[2];
    if (instant) { cam.x = cam.tx; cam.y = cam.ty; cam.zoom = cam.tzoom; cam.vx = cam.vy = cam.vz = 0; }
  }
  /** 清澈區：傳入 DOM 元素（或 null），墨水在那塊變淡 */
  function setClear(elm, instant) {
    if (!elm) { clear.tgt = [0, 0, 0, 0]; }
    else {
      const r = elm.getBoundingClientRect();
      clear.tgt = [r.left / W, r.top / H, r.right / W, r.bottom / H];
    }
    if (instant) clear.cur = clear.tgt.slice();
  }
  /** 截圖 / 測試：直接把畫面推進到某個狀態 */
  function settle(sec) {
    time = sec || time;
    cam.x = cam.tx; cam.y = cam.ty; cam.zoom = cam.tzoom; cam.vx = cam.vy = cam.vz = 0; cam.rot = Math.sin(time * .21) * .012;
    clear.cur = clear.tgt.slice();
    draw(); grains.step(0);
  }

  return { init, goTo, setClear, setGrains: (p, o) => grains.set(p, o), settle, get cam() { return cam; } };
})();
