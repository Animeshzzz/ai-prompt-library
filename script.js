// --- State & Storage --------------------------------------------------------

const STORAGE_KEY = "ai_prompt_library_v1";

let prompts = [];
let editingId = null;

function loadPrompts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch (e) {
    console.error("Failed to parse stored prompts", e);
    return [];
  }
}

function savePrompts() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prompts));
}

// --- DOM Elements ----------------------------------------------------------

const promptForm = document.getElementById("promptForm");
const titleInput = document.getElementById("title");
const promptTextInput = document.getElementById("promptText");
const tagsInput = document.getElementById("tags");

const saveBtn = document.getElementById("saveBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const clearAllBtn = document.getElementById("clearAllBtn");

const searchInput = document.getElementById("search");
const tagFilterSelect = document.getElementById("tagFilter");

const promptListEl = document.getElementById("promptList");
const promptCountEl = document.getElementById("promptCount");

const toastEl = document.getElementById("toast");

// --- Helpers ----------------------------------------------------------------

function createId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function parseTags(str) {
  if (!str) return [];
  return str
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  requestAnimationFrame(() => {
    toastEl.classList.add("show");
  });
  setTimeout(() => {
    toastEl.classList.remove("show");
    setTimeout(() => {
      toastEl.hidden = true;
    }, 200);
  }, 1800);
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const temp = document.createElement("textarea");
      temp.value = text;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand("copy");
      document.body.removeChild(temp);
    }
    showToast("Prompt copied to clipboard");
  } catch (e) {
    console.error("Copy failed", e);
    showToast("Could not copy");
  }
}

// --- Rendering --------------------------------------------------------------

function renderTagFilter() {
  const tags = new Set();
  prompts.forEach((p) => p.tags.forEach((t) => tags.add(t)));

  const currentValue = tagFilterSelect.value;
  tagFilterSelect.innerHTML = "";
  const allOption = document.createElement("option");
  allOption.value = "";
  allOption.textContent = "All tags";
  tagFilterSelect.appendChild(allOption);

  Array.from(tags)
    .sort((a, b) => a.localeCompare(b))
    .forEach((tag) => {
      const opt = document.createElement("option");
      opt.value = tag;
      opt.textContent = tag;
      tagFilterSelect.appendChild(opt);
    });

  if (Array.from(tags).includes(currentValue)) {
    tagFilterSelect.value = currentValue;
  } else {
    tagFilterSelect.value = "";
  }
}

function renderPrompts() {
  const searchQuery = searchInput.value.toLowerCase().trim();
  const tagFilter = tagFilterSelect.value;

  const filtered = prompts.filter((p) => {
    const matchesSearch =
      !searchQuery ||
      (p.title && p.title.toLowerCase().includes(searchQuery)) ||
      p.text.toLowerCase().includes(searchQuery);

    const matchesTag = !tagFilter || p.tags.includes(tagFilter);

    return matchesSearch && matchesTag;
  });

  promptListEl.innerHTML = "";

  if (filtered.length === 0) {
    const emptyEl = document.createElement("div");
    emptyEl.className = "prompt-empty";
    emptyEl.textContent = "No prompts yet. Add your first one on the left!";
    promptListEl.appendChild(emptyEl);
  } else {
    filtered
      .slice()
      .reverse() // latest first
      .forEach((prompt) => {
        const li = document.createElement("li");
        li.className = "prompt-card";

        const header = document.createElement("div");
        header.className = "prompt-header";

        const titleEl = document.createElement("div");
        titleEl.className = "prompt-title";
        titleEl.textContent = prompt.title || "Untitled prompt";

        const metaEl = document.createElement("div");
        metaEl.className = "prompt-meta";
        metaEl.textContent = prompt.tags.length
          ? `${prompt.tags.length} tag${prompt.tags.length > 1 ? "s" : ""}`
          : "No tags";

        header.appendChild(titleEl);
        header.appendChild(metaEl);

        const body = document.createElement("div");
        body.className = "prompt-body";
        body.textContent = prompt.text;

        const tagList = document.createElement("div");
        tagList.className = "tag-list";
        prompt.tags.forEach((tag) => {
          const span = document.createElement("span");
          span.className = "tag";
          span.textContent = tag;
          tagList.appendChild(span);
        });

        const actions = document.createElement("div");
        actions.className = "prompt-actions";

        const copyBtn = document.createElement("button");
        copyBtn.className = "btn-icon primary";
        copyBtn.innerHTML = "Copy";

        copyBtn.addEventListener("click", () => {
          copyToClipboard(prompt.text);
        });

        const editBtn = document.createElement("button");
        editBtn.className = "btn-icon";
        editBtn.textContent = "Edit";
        editBtn.addEventListener("click", () => {
          startEditing(prompt.id);
        });

        const delBtn = document.createElement("button");
        delBtn.className = "btn-icon";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", () => {
          deletePrompt(prompt.id);
        });

        actions.appendChild(copyBtn);
        actions.appendChild(editBtn);
        actions.appendChild(delBtn);

        li.appendChild(header);
        li.appendChild(body);
        if (prompt.tags.length) {
          li.appendChild(tagList);
        }
        li.appendChild(actions);

        promptListEl.appendChild(li);
      });
  }

  promptCountEl.textContent = `${filtered.length} prompt${
    filtered.length === 1 ? "" : "s"
  } shown`;
}

// --- CRUD Operations --------------------------------------------------------

function addPrompt({ title, text, tags }) {
  const newPrompt = {
    id: createId(),
    title: title || "",
    text,
    tags,
    createdAt: Date.now(),
  };
  prompts.push(newPrompt);
  savePrompts();
  renderTagFilter();
  renderPrompts();
}

function updatePrompt(id, { title, text, tags }) {
  const idx = prompts.findIndex((p) => p.id === id);
  if (idx === -1) return;
  prompts[idx] = { ...prompts[idx], title, text, tags };
  savePrompts();
  renderTagFilter();
  renderPrompts();
}

function deletePrompt(id) {
  if (!confirm("Delete this prompt?")) return;
  prompts = prompts.filter((p) => p.id !== id);
  savePrompts();
  renderTagFilter();
  renderPrompts();

  if (editingId === id) {
    resetForm();
  }
}

function clearAll() {
  if (!prompts.length) return;
  if (!confirm("Clear all prompts? This cannot be undone.")) return;
  prompts = [];
  savePrompts();
  renderTagFilter();
  renderPrompts();
  resetForm();
}

// --- Editing mode -----------------------------------------------------------

function startEditing(id) {
  const prompt = prompts.find((p) => p.id === id);
  if (!prompt) return;

  editingId = id;
  titleInput.value = prompt.title;
  promptTextInput.value = prompt.text;
  tagsInput.value = prompt.tags.join(", ");

  saveBtn.textContent = "Update Prompt";
  cancelEditBtn.hidden = false;
}

function resetForm() {
  editingId = null;
  promptForm.reset();
  saveBtn.textContent = "Save Prompt";
  cancelEditBtn.hidden = true;
}

// --- Event Listeners --------------------------------------------------------

promptForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = titleInput.value.trim();
  const text = promptTextInput.value.trim();
  const tags = parseTags(tagsInput.value);

  if (!text) {
    showToast("Prompt text cannot be empty");
    return;
  }

  if (editingId) {
    updatePrompt(editingId, { title, text, tags });
    showToast("Prompt updated");
  } else {
    addPrompt({ title, text, tags });
    showToast("Prompt saved");
  }

  resetForm();
});

cancelEditBtn.addEventListener("click", () => {
  resetForm();
});

clearAllBtn.addEventListener("click", clearAll);
searchInput.addEventListener("input", renderPrompts);
tagFilterSelect.addEventListener("change", renderPrompts);

// --- Init -------------------------------------------------------------------

(function init() {
  prompts = loadPrompts();
  renderTagFilter();
  renderPrompts();

  if (!prompts.length) {
    // seed example (optional)
    addPrompt({
      title: "YouTube Script Idea Generator",
      text:
        "You are a seasoned YouTube content strategist. I will give you a niche and audience. " +
        "Generate 10 video ideas with clickable titles and one-line hooks that feel native to YouTube in 2025.",
      tags: ["youtube", "content", "ideas"],
    });
  }
})();
