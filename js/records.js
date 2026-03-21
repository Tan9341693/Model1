import { getAllRecords, deleteRecord, clearAllRecords, showToast } from "./db.js";

// ===== Format date =====
function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString("th-TH", {
    year: "numeric", month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit"
  });
}

// ===== Escape HTML to prevent XSS =====
function escapeHTML(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// ===== Render records =====
async function render() {
  const records = await getAllRecords();
  const list = document.getElementById("recordsList");
  const empty = document.getElementById("emptyState");
  const clearBtn = document.getElementById("clearAllBtn");

  list.innerHTML = "";

  if (records.length === 0) {
    empty.classList.remove("hidden");
    clearBtn.classList.add("hidden");
    return;
  }

  empty.classList.add("hidden");
  clearBtn.classList.remove("hidden");

  records.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  for (const r of records) {
    const card = document.createElement("div");
    card.className = "bg-white rounded-xl shadow p-4 flex items-start justify-between gap-3";
    card.innerHTML = `
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2 mb-1">
          <span class="text-lg font-bold text-green-800">${escapeHTML(r.lccClass)}</span>
          <span class="text-sm text-gray-500">${r.confidence}%</span>
          <span class="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">${escapeHTML(r.model)}</span>
        </div>
        <p class="text-sm text-gray-600 truncate">${escapeHTML(r.recommendation)}</p>
        <p class="text-xs text-gray-400 mt-1">${formatDate(r.timestamp)}</p>
      </div>
      <button data-id="${r.id}" class="delete-btn text-red-400 hover:text-red-600 transition p-1 shrink-0" title="ลบ">
        <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
      </button>`;
    list.appendChild(card);
  }
}

// ===== Event delegation for delete buttons =====
document.getElementById("recordsList").addEventListener("click", async (e) => {
  const btn = e.target.closest(".delete-btn");
  if (!btn) return;
  const id = Number(btn.dataset.id);
  if (!confirm("ต้องการลบบันทึกนี้?")) return;
  await deleteRecord(id);
  showToast("ลบสำเร็จ!");
  await render();
});

document.getElementById("clearAllBtn").addEventListener("click", async () => {
  if (!confirm("ต้องการลบบันทึกทั้งหมด?")) return;
  await clearAllRecords();
  showToast("ลบทั้งหมดสำเร็จ!");
  await render();
});

// ===== Init =====
render();
