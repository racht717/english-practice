// 練習紀錄與同步（Supabase）。網址和金鑰由你在畫面上貼，不寫在程式裡。
const load = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const dayKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;

/* ---------- 練習紀錄：每筆是 "日期|課程id"，同一天同一課只算一次 ---------- */
let practice = load("practice", []);
function renderStats(){
  const days = new Set(practice.map(p => p.split("|")[0]));
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1); // 今天還沒練，連續天數先算到昨天
  let streak = 0;
  while (days.has(dayKey(d))) { streak++; d.setDate(d.getDate() - 1); }
  const times = practice.filter(p => p.split("|")[1] === lesson.id).length;
  $("stats").textContent = `練習了 ${days.size} 天・連續 ${streak} 天・這一課練過 ${times} 次`;
}
document.addEventListener("practised", () => {
  const entry = `${dayKey(new Date())}|${lesson.id}`;
  if (!practice.includes(entry)) { practice.push(entry); store("practice", practice); scheduleSync(); }
  renderStats();
});
$("pick").addEventListener("change", renderStats);

/* ---------- 同步 ---------- */
let config = load("syncConfig", null), timer, running = false, again = false;
const say = t => $("syncMsg").textContent = t;

// 秘密金鑰可以讀寫整個資料庫，絕對不能放在瀏覽器
function isSecretKey(key){
  if (key.startsWith("sb_secret_")) return true;
  try { return JSON.parse(atob(key.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).role === "service_role"; }
  catch { return false; }
}
async function rpc(name, body){
  const headers = { apikey: config.key, "Content-Type": "application/json" };
  if (config.key.startsWith("eyJ")) headers.Authorization = `Bearer ${config.key}`; // 舊版金鑰
  const res = await fetch(`${config.url}/rest/v1/rpc/${name}`, { method: "POST", headers, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(res.status);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}
// 兩台裝置都改過錯誤本時，兩邊的內容都留下
function mergeNotes(local, remote, base){
  if (local === remote || local === base) return remote;
  if (remote === base) return local;
  const have = new Set(remote.split("\n"));
  return [remote, ...local.split("\n").filter(line => line && !have.has(line))].filter(Boolean).join("\n");
}
async function sync(){
  if (!config) return;
  if (running) { again = true; return; }
  running = true; say("同步中…");
  const used = config;
  try {
    const remote = await rpc("get_progress", { p_code: used.code });
    if (used !== config) return;
    const box = $("mistakes");
    // 雲端沒有資料時，以這台裝置的內容為準
    const notes = mergeNotes(box.value, remote?.mistakes ?? "", remote ? load("mistakesBase", "") : "");
    const all = [...new Set([...practice, ...(remote?.practice ?? [])])].sort();
    if (notes !== box.value) { box.value = notes; try { localStorage.setItem("mistakes", notes); } catch {} }
    practice = all; store("practice", all); renderStats();
    const data = { mistakes: notes, practice: all };
    if (!remote || remote.mistakes !== notes || (remote.practice ?? []).length !== all.length)
      await rpc("save_progress", { p_code: used.code, p_data: data });
    if (used !== config) return;
    store("mistakesBase", notes);
    say(`已同步（${new Date().toLocaleTimeString("zh-TW", {hour:"2-digit", minute:"2-digit"})}）`);
  } catch {
    say("同步失敗：請檢查網路和同步設定。紀錄仍存在這台裝置。");
  } finally {
    running = false;
    if (again) { again = false; sync(); }
  }
}
function scheduleSync(){ clearTimeout(timer); timer = setTimeout(sync, 1500); }

function renderConfig(){
  $("sbUrl").value = config?.url ?? "";
  $("sbKey").value = config?.key ?? "";
  $("sbCode").value = config?.code ?? "";
  $("syncNow").hidden = $("syncOff").hidden = !config;
  if (!config) say("尚未設定同步，紀錄只存在這台裝置。");
}
$("syncSave").onclick = () => {
  const url = $("sbUrl").value.trim().replace(/\/+$/,"").replace(/\/rest\/v1$/,"");
  const key = $("sbKey").value.trim(), code = $("sbCode").value.trim();
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) return say("網址應該像 https://xxxx.supabase.co");
  if (!key) return say("請貼上公開金鑰（publishable key）。");
  if (isSecretKey(key)) return say("這是秘密金鑰，請不要貼在這裡。請改用 publishable key。");
  if (code.length < 12) return say("同步碼至少 12 個字。");
  if (code !== config?.code || url !== config?.url) store("mistakesBase", ""); // 換了同步對象，避免覆蓋掉本機內容
  config = { url, key, code }; store("syncConfig", config);
  renderConfig(); sync();
};
$("syncGen").onclick = () => {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  $("sbCode").value = [...crypto.getRandomValues(new Uint8Array(20))].map(n => chars[n % chars.length]).join("");
};
$("syncNow").onclick = sync;
$("syncOff").onclick = () => {
  config = null; try { localStorage.removeItem("syncConfig"); } catch {}
  renderConfig();
};
$("mistakes").addEventListener("input", scheduleSync);
document.addEventListener("visibilitychange", () => sync()); // 打開或離開 App 時
window.addEventListener("online", () => sync());
renderConfig(); renderStats(); sync();
