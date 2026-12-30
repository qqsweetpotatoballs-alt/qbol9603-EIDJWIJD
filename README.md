# PhotoShare（時光迴廊）

匿名分享照片與回憶的網站。同一個地點、不同時間拍下的照片會被放在一起對照（Echoes），讓曾經站在同一個地方的陌生人產生共鳴。

- 主頁面：`/`（PhotoShare，美式藝術風格、墨水流體、空間式換頁）
- 次頁面：`/pixel.html`（像素風「時光迴廊」）

## 使用技術

| 項目 | 技術 |
|---|---|
| 伺服器 | Node.js 22 + Express 4 |
| 資料庫 | MongoDB（官方 driver），部署時使用 MongoDB Atlas 免費方案 |
| 動態內容 | Vue 3（留言板清單、Echoes 地點清單），資料來自 `/api` |
| 即時更新 | Server-Sent Events（`/api/events`） |
| AI | 使用者自己的 API 金鑰：Anthropic Claude、OpenAI、Google Gemini、OpenRouter；沒有金鑰時用離線推測 |
| 動畫 | GSAP 3.13 + ScrollTrigger + Observer、WebGL 墨水 |
| 部署 | GitHub → Render Web Service |

## 專案結構

```
photoshare/
├─ server/                 伺服器程式（瀏覽器讀不到）
│  ├─ index.js             啟動：讀環境變數、連 MongoDB、監聽 PORT
│  ├─ app.js               Express 設定與所有 /api
│  ├─ db.js                MongoDB 連線與索引
│  └─ lib/
│     ├─ auth.js           scrypt 密碼雜湊、登入狀態（HttpOnly cookie）
│     ├─ security.js       安全標頭、CSRF、次數限制
│     ├─ sse.js            即時更新（Server-Sent Events）
│     └─ validate.js       所有輸入的型別與長度檢查
├─ public/                 網頁檔案（只有這個資料夾會公開）
│  ├─ index.html  pixel.html
│  ├─ css/  assets/
│  └─ js/
│     ├─ data-service.js   網頁和 /api 之間唯一的出入口
│     ├─ ps-vue.js         Vue 3 元件
│     ├─ ai-keys.js        AI 設定：使用者輸入自己的 API 金鑰
│     ├─ ai.js             AI 一鍵填寫、解析拍法、回聲短文
│     ├─ ps-gsap.js        GSAP / ScrollTrigger 動畫
│     ├─ place-city.js     縣市判斷（網頁與伺服器共用）
│     └─ …
├─ test/api-check.js       API 自動檢查（權限、匿名、隱私）
├─ package.json            start 指令與 Node 版本
├─ render.yaml             Render Blueprint（選用）
├─ .env.example            環境變數範例（只有範例值）
└─ .gitignore              排除 node_modules 與 .env
```

## 環境變數

| 名稱 | 說明 |
|---|---|
| `MONGODB_URI` | MongoDB Atlas 連線字串 |
| `SESSION_SECRET` | 至少 32 個字元的隨機文字 |
| `NODE_ENV` | 正式環境填 `production`（開啟 Secure cookie、HSTS、強制 https） |
| `PORT` | Render 會自動提供 |
| `MONGODB_DB` | 選填，資料庫名稱，預設 `photoshare` |

密碼、連線字串、金鑰都不寫在程式碼裡，只放在 Render 的 Environment 頁面，或自己電腦上的 `.env`。

---

## 部署教學（一步一步）

### 一、註冊 MongoDB Atlas 免費方案

1. 打開 <https://www.mongodb.com/cloud/atlas/register>，用 Google 帳號或 Email 註冊。
2. 登入後會詢問要建立哪一種叢集（Cluster），選 **Free**（免費）。
3. 雲端供應商選 AWS 或 Google Cloud 都可以，地區選離台灣近的（例如 Tokyo、Singapore、Hong Kong）。
4. 叢集名稱用預設的 `Cluster0` 即可，按 **Create Deployment**，等幾十秒建立完成。

### 二、建立資料庫使用者

1. 建立叢集後通常會直接跳出「Connect to Cluster0」的設定視窗；若沒有，左側選 **Security → Database Access → Add New Database User**。
2. 驗證方式選 **Password**。
3. 使用者名稱自己取，例如 `photoshare-app`。
4. 密碼按 **Autogenerate Secure Password** 自動產生，並**先複製到自己的密碼管理工具或記事本**（等一下要用，不要貼到任何聊天或公開的地方）。
5. 權限選 **Read and write to any database**，按 **Add User**。

### 三、設定網路存取

Render 免費方案的對外 IP 不固定，所以要允許任何位置連線，靠「資料庫使用者的密碼」保護：

1. 左側選 **Security → Network Access → Add IP Address**。
2. 按 **Allow Access from Anywhere**（會填入 `0.0.0.0/0`），按 **Confirm**。
3. 因為開放了所有 IP，第二步的密碼一定要用自動產生的長密碼。

### 四、取得連線字串

1. 左側選 **Database（Clusters）**，在 Cluster0 按 **Connect → Drivers**。
2. Driver 選 **Node.js**，複製畫面上的連線字串，長得像：
   `mongodb+srv://photoshare-app:<db_password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`
3. 把 `<db_password>` 換成第二步的密碼（不要留 `< >`）。這整串就是 `MONGODB_URI`，**只貼到 Render，不要貼到任何檔案或對話**。

### 五、上傳到 GitHub

1. 在 GitHub 建立新的 repository（可以是 Public）。
2. 把這個專案**最外層的所有檔案和資料夾**上傳：`server/`、`public/`、`test/`、`package.json`、`render.yaml`、`.env.example`、`.gitignore`、`README.md`（以及 `package-lock.json`，見下方說明）。
   - 網頁上傳時，`.gitignore` 和 `.env.example` 是以點開頭的檔案，Windows 可能預設隱藏，請在檔案總管開啟「顯示隱藏的項目」。
   - **不要**上傳 `.env` 或 `node_modules/`。
3. 確認 GitHub 上看得到 `package.json` 在最外層。

**關於 package-lock.json**：這個檔案要由 npm 在安裝套件時自動產生，不能手寫。若電腦有安裝 Node.js，在專案資料夾執行一次 `npm install`，就會產生 `package-lock.json`，把它一起上傳即可。沒有產生也能部署：Render 的建置指令 `npm install` 會照 `package.json` 安裝套件。

### 六、在 Render 建立 Web Service

1. 打開 <https://render.com>，用 GitHub 帳號登入。
2. 按 **New → Web Service**，選剛才的 repository（第一次需要授權 Render 讀取 GitHub）。
3. 設定：
   - **Language / Runtime**：Node
   - **Branch**：main
   - **Root Directory**：留空
   - **Build Command**：`npm install`
   - **Start Command**：`npm start`
   - **Instance Type**：Free
4. 在 **Environment Variables** 加入：
   - `MONGODB_URI`：第四步的連線字串
   - `SESSION_SECRET`：一串至少 32 個字元的隨機文字（可用密碼管理工具產生，或在電腦執行 `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`）
   - `NODE_ENV`：`production`
5. 展開 **Advanced**，**Health Check Path** 填 `/healthz`。
6. 按 **Create Web Service**，等待建置完成（看到 `PhotoShare 已啟動` 的紀錄）。

> 也可以改用 **New → Blueprint**，選這個 repository，Render 會依 `render.yaml` 自動建立，`SESSION_SECRET` 會自動產生，只需要填 `MONGODB_URI`。

### 七、確認網站正常

1. 打開 Render 提供的網址（`https://你的名稱.onrender.com`）。
2. 打開 `https://你的名稱.onrender.com/healthz`，應顯示 `{"ok":true}`。
3. 註冊一個帳號、投稿一張照片。
4. 用另一個瀏覽器（或無痕視窗）註冊第二個帳號，確認：
   - 第一個視窗投稿後，第二個視窗**不用重新整理**就出現新照片。
   - 互寄私訊、已讀標記正常。
   - 第二個帳號不能編輯第一個帳號的投稿。
5. 到 Atlas 的 **Browse Collections**，可以看到 `users`、`posts`、`images` 等集合；`users` 裡的密碼是 `scrypt$…` 開頭的雜湊值，不是明文。
6. 在 Render 按 **Manual Deploy → Restart service** 重新啟動後，資料仍在。

### 注意事項

- Render 免費方案在 15 分鐘沒有人瀏覽後會進入休眠，下一次開啟需要等大約一分鐘喚醒；喚醒期間網頁上方會顯示連線提示，連上後會自動更新。
- Atlas 免費叢集的儲存空間有限（約 512 MB），照片會在瀏覽器壓縮後才上傳（每張最大 1 MB）。

---

## 在自己電腦上執行（選用）

需要 Node.js 22 與一個 MongoDB（可以用同一個 Atlas，或另建一個測試用的資料庫）。

```bash
npm install
cp .env.example .env     # 再用編輯器把 .env 裡的值改成自己的
npm run dev              # 開啟 http://localhost:3000
```

自動檢查（請只對本機或測試用的資料庫執行，會建立測試帳號）：

```bash
node test/api-check.js http://localhost:3000
```

## AI：使用自己的 API 金鑰

網站本身不提供 AI 額度，也沒有任何 AI 金鑰。使用者在「🔑 AI 金鑰」（投稿表單的 AI 按鈕旁、右下選單的「AI 設定」）輸入自己的金鑰後，AI 一鍵填寫、解析拍法、回聲短文就會用他選的服務運算，費用算在他自己的帳號。

| 服務 | 預設模型（可在設定裡改） | 取得金鑰 |
|---|---|---|
| Anthropic Claude | `claude-sonnet-5-5` | Claude 開發者平台（Anthropic Console）→ API keys |
| OpenAI | `gpt-6.2-sol` | OpenAI Platform → API keys |
| Google Gemini | `gemini-3.8-flash` | Google AI Studio → Get API key |
| OpenRouter | `openrouter/auto` | OpenRouter → Keys（一把金鑰可用多家模型） |

- 金鑰只存在使用者的瀏覽器：預設關閉分頁就清除，勾選「記住在這台裝置」才會保留。
- 金鑰不會送到本站伺服器，也不會存進 MongoDB；瀏覽器直接連到使用者選的 AI 服務（CSP 只放行這四家）。
- 送出去的內容：縮小後的照片、使用者的提示、照片資料（GPS 只保留到約 1 公里）。
- 沒有設定金鑰、金鑰錯誤或額度用完時，自動改用離線推測，投稿不會中斷。

## 安全與隱私

- 密碼以 scrypt 雜湊保存；登入狀態放在 HttpOnly、SameSite=Lax 的 cookie（正式環境另加 Secure），資料庫只存 token 的雜湊。
- 公開投稿與交流留言的 API 不回傳作者 id、暱稱或 Email；即時更新只通知「哪類資料變了」，不帶內容。
- 交流留言的「旅人 A / B」代號與「作者」標記由伺服器計算。
- 只有本人能編輯、刪除自己的投稿與留言；私訊（含圖片）只有寄件人和收件人能讀，寄件人名稱由伺服器決定。
- 不儲存 GPS；地點預設只存縣市，勾選「公開詳細地點」才存完整地點。看不出縣市時會請使用者補上。
- 所有輸入檢查型別與長度（防 NoSQL injection）；登入、註冊、寫入有次數限制；寫入請求有 CSRF 保護。
- HTTP 標頭：CSP（含 `frame-ancestors 'none'`，沒有 `unsafe-eval`、`unsafe-inline`；`connect-src` 只允許本站與四家 AI 服務）、X-Frame-Options、X-Content-Type-Options、Referrer-Policy、HSTS（正式環境），並關閉 X-Powered-By。
