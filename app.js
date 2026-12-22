const $ = id => document.getElementById(id);
let lesson, recorder, starting = false, take = 0;
const list = a => "<ul>" + a.map(([e,z,x]) => `<li><b lang="en">${e}</b><span>${z}</span><small lang="en">${x}</small></li>`).join("") + "</ul>";
function show(i){
  lesson = LESSONS[i];
  speechSynthesis.cancel();
  resetRecording();
  $("words").innerHTML = "<h2>語塊</h2>"+list(lesson.chunks)+"<h2>基礎</h2>"+list(lesson.basic)+"<h2>進階</h2>"+list(lesson.advanced);
  $("text").textContent = lesson.text;
  $("speak").textContent = lesson.speak;
  $("dictation").value = "";
  document.querySelectorAll("details").forEach(d => d.open = false);
}
// 換課時：停掉錄音、清掉上一課的回放
function resetRecording(){
  take++;
  if (recorder?.state === "recording") recorder.stop();
  if ($("player").src) URL.revokeObjectURL($("player").src);
  $("player").removeAttribute("src");
  $("player").hidden = true;
  $("rec").textContent = "開始錄音";
  $("recMsg").textContent = "";
}
// 選單依「工作／日常／面試」分組
const groups = {};
LESSONS.forEach((l,i) => {
  const [cat, name] = l.topic.split("：");
  if (!groups[cat]) { groups[cat] = document.createElement("optgroup"); groups[cat].label = cat; $("pick").append(groups[cat]); }
  groups[cat].append(new Option(l.topic, i));
});
$("pick").onchange = e => show(e.target.value);
// 用本地日期換主題（半夜 12 點換）
const now = new Date();
const today = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())/86400000) % LESSONS.length;
$("pick").value = today; show(today);
// 聲音選單：清單來自裝置本身，選過的會記住
const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Organ|Pipe Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/;
let voices = [], savedVoice = "";
try { savedVoice = localStorage.getItem("voice") || ""; } catch {}
function loadVoices(){
  voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith("en") && !NOVELTY.test(v.name));
  $("voice").replaceChildren(new Option("自動", ""), ...voices.map(v => new Option(`${v.name}（${v.lang}）`, v.voiceURI)));
  $("voice").value = voices.some(v => v.voiceURI === savedVoice) ? savedVoice : "";
}
loadVoices();
speechSynthesis.onvoiceschanged = loadVoices; // 有些手機的清單會晚一點才載入
function speak(rate){
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(lesson.text);
  const v = voices.find(v => v.voiceURI === $("voice").value);
  if (v) u.voice = v;
  u.lang = v ? v.lang : "en-US"; u.rate = rate;
  speechSynthesis.speak(u);
}
$("voice").onchange = e => {
  savedVoice = e.target.value;
  try { localStorage.setItem("voice", savedVoice); } catch {}
  speak(0.95); // 選完直接試聽
};
document.querySelectorAll("[data-rate]").forEach(b => b.onclick = () => speak(+b.dataset.rate));
$("rec").onclick = async () => {
  if (recorder?.state === "recording") { recorder.stop(); return; }
  if (starting) return;            // 避免連點開出兩路麥克風
  starting = true;
  speechSynthesis.cancel();        // 避免把課文朗讀錄進去
  const myTake = take;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({audio:true});
    const mic = stream, chunks = [];
    if (myTake !== take) { mic.getTracks().forEach(t => t.stop()); return; }
    recorder = new MediaRecorder(mic);
    recorder.ondataavailable = e => chunks.push(e.data);
    recorder.onstop = e => {
      mic.getTracks().forEach(t => t.stop());
      if (myTake !== take) return; // 已換課，丟掉這段
      if ($("player").src) URL.revokeObjectURL($("player").src);
      $("player").src = URL.createObjectURL(new Blob(chunks,{type:e.target.mimeType}));
      $("player").hidden = false; $("rec").textContent = "重新錄音";
      document.dispatchEvent(new Event("practised")); // 錄完一次算練習過
    };
    recorder.start(); $("rec").textContent = "停止錄音"; $("recMsg").textContent = "";
  } catch {
    stream?.getTracks().forEach(t => t.stop());
    $("recMsg").textContent = "無法使用麥克風，請確認瀏覽器權限。";
  } finally { starting = false; }
};
try { $("mistakes").value = localStorage.getItem("mistakes") || ""; } catch {}
$("mistakes").oninput = e => { try { localStorage.setItem("mistakes", e.target.value); } catch {} };
// 外觀：自動（跟著系統）／淺色／夜間
$("theme").value = document.documentElement.dataset.theme || "";
$("theme").onchange = e => {
  const t = e.target.value;
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  try { localStorage.setItem("theme", t); } catch {}
};
