import MODELS from "../models.json" with { type: "json" };
import { saveRecord, showToast } from "./db.js";

let model, webcam, maxPredictions;
let lastLabel = null, stableCount = 0;
let currentModelId = null;
let currentBest = null;

// ===== Model helpers =====
function getModelById(id) {
  return MODELS.find(m => m.id === id);
}

function getAutoModel() {
  const h = new Date().getHours();
  const match = MODELS.find(m => h >= m.startHour && h <= m.endHour);
  return match || MODELS[0];
}

function getSelectedModel() {
  const val = document.querySelector('input[name="model"]:checked').value;
  if (val === "auto") return getAutoModel();
  return getModelById(Number(val));
}

function updateModelInfo() {
  const m = getSelectedModel();
  const el = document.getElementById("modelInfo");
  const val = document.querySelector('input[name="model"]:checked').value;
  if (val === "auto") {
    el.textContent = `เลือกอัตโนมัติ → ใช้โมเดล "${m.name}" (ตามเวลาปัจจุบัน)`;
  } else {
    el.textContent = `ใช้โมเดล "${m.name}"`;
  }
}

// ===== Render model radio buttons from JSON =====
function renderModelOptions() {
  const container = document.getElementById("modelOptions");
  container.querySelectorAll(".model-dynamic").forEach(el => el.remove());
  for (const m of MODELS) {
    const label = document.createElement("label");
    label.className = "model-dynamic flex items-center gap-2 border rounded-lg px-3 py-2 cursor-pointer has-[:checked]:bg-green-50 has-[:checked]:border-green-500";
    label.innerHTML = `<input type="radio" name="model" value="${m.id}" class="accent-green-600" /><span>${m.name} (${m.startHour}–${m.endHour} น.)</span>`;
    container.appendChild(label);
  }
  container.querySelectorAll('input[name="model"]').forEach(radio => {
    radio.addEventListener("change", onModelChange);
  });
}

// ===== Recommendation =====
function recommendationFromLCC(label) {
  const n = parseInt(label.replace(/\D/g, ""), 10);
  if (n <= 2) return "ขาดไนโตรเจน (ควรพิจารณาใส่ปุ๋ย N เพิ่ม)";
  if (n === 3) return "ขาดเล็กน้อย (ใส่เพิ่มเล็กน้อยตามคำแนะนำ)";
  if (n === 4) return "เพียงพอ (ไม่จำเป็นต้องใส่เพิ่ม)";
  if (n === 5) return "มาก (หลีกเลี่ยงการใส่เพิ่ม)";
  return "มากเกินไป (ไม่ควรใส่เพิ่ม)";
}

// ===== Load model =====
async function loadModel(m) {
  const url = m.url;
  model = await tmImage.load(url + "model.json", url + "metadata.json");
  maxPredictions = model.getTotalClasses();
  currentModelId = m.id;
  lastLabel = null;
  stableCount = 0;
  currentBest = null;
  document.getElementById("saveBtn").disabled = true;
}

// ===== Init webcam & model =====
async function init() {
  const m = getSelectedModel();
  await loadModel(m);

  const flip = false;
  webcam = new tmImage.Webcam(320, 240, flip);
  await webcam.setup({ facingMode: "environment" });
  await webcam.play();

  const container = document.getElementById("webcam-container");
  container.innerHTML = "";
  container.classList.remove("hidden");
  container.appendChild(webcam.canvas);

  document.getElementById("resultCard").classList.remove("hidden");
  document.getElementById("labelCard").classList.remove("hidden");

  window.requestAnimationFrame(loop);
}

async function loop() {
  webcam.update();
  await predict();
  window.requestAnimationFrame(loop);
}

async function predict() {
  const prediction = await model.predict(webcam.canvas);
  let best = prediction[0];
  for (const p of prediction) if (p.probability > best.probability) best = p;

  const currentLabel2 = best.className;
  if (currentLabel2 === lastLabel) stableCount++;
  else { stableCount = 0; lastLabel = currentLabel2; }

  const labelContainer = document.getElementById("label-container");
  labelContainer.innerHTML = "";
  for (const p of prediction) {
    const pct = (p.probability * 100).toFixed(1);
    labelContainer.innerHTML += `
      <div class="flex items-center gap-2">
        <span class="w-14 text-right font-mono">${p.className}</span>
        <div class="flex-1 bg-gray-200 rounded-full h-4 overflow-hidden">
          <div class="bg-green-500 h-4 rounded-full transition-all" style="width:${pct}%"></div>
        </div>
        <span class="w-14 text-right font-mono">${pct}%</span>
      </div>`;
  }

  if (stableCount >= 5) {
    currentBest = { className: best.className, probability: best.probability };
    document.getElementById("result").textContent =
      `ผลทำนาย: ${best.className} (${(best.probability * 100).toFixed(0)}%)`;
    document.getElementById("recommend").textContent =
      `คำแนะนำ: ${recommendationFromLCC(best.className)}`;
    document.getElementById("saveBtn").disabled = false;
  }
}

// ===== Model change handler =====
async function onModelChange() {
  updateModelInfo();
  if (webcam && currentModelId) {
    const m = getSelectedModel();
    if (m.id !== currentModelId) {
      document.getElementById("result").textContent = "กำลังโหลดโมเดลใหม่...";
      document.getElementById("recommend").textContent = "";
      document.getElementById("saveBtn").disabled = true;
      await loadModel(m);
    }
  }
}

// ===== Event listeners =====
document.getElementById("startBtn").addEventListener("click", async () => {
  const btn = document.getElementById("startBtn");
  btn.disabled = true;
  btn.textContent = "กำลังโหลด...";
  try {
    await init();
    btn.textContent = "กล้องเปิดอยู่";
  } catch (e) {
    alert("เปิดกล้องไม่สำเร็จ: " + e);
    btn.disabled = false;
    btn.textContent = "📷 เริ่มเปิดกล้อง";
  }
});

document.getElementById("saveBtn").addEventListener("click", async () => {
  if (!currentBest) return;
  const currentModel = getModelById(currentModelId);
  const record = {
    lccClass: currentBest.className,
    confidence: Math.round(currentBest.probability * 100),
    recommendation: recommendationFromLCC(currentBest.className),
    model: currentModel ? currentModel.name : String(currentModelId),
    timestamp: new Date().toISOString()
  };
  try {
    await saveRecord(record);
    showToast("บันทึกสำเร็จ!");
  } catch (e) {
    alert("บันทึกไม่สำเร็จ: " + e);
  }
});

// ===== Bootstrap =====
renderModelOptions();
updateModelInfo();
