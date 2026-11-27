/* =====================================================
   FixIt Campus | js/app.js   (Activity 8 version)
   Connects the page (index.html) to the API through data.js.
   Sections:
     1. Imports
     2. Page elements + app state
     3. Small helpers
     4. Messages + form errors
     5. Drawing the page (stats, list, loading, errors)
     6. Form: add / edit / cancel (with busy state)
     7. View details
     8. Delete (with confirmation)
     9. Event listeners + start-up
   ===================================================== */


/* ---------- 1. IMPORTS ---------- */
import { recordService, validateRecord } from "./data.js";


/* ---------- 2. PAGE ELEMENTS + APP STATE ---------- */

// Shortcut: find an element by its id
const $ = (id) => document.getElementById(id);

// Every element we need, collected in one place
const els = {
  form:         $("record-form"),
  formTitle:    $("form-title"),
  editBanner:   $("edit-banner"),
  submitBtn:    $("submit-btn"),
  cancelBtn:    $("cancel-edit-btn"),
  counter:      $("description-counter"),
  message:      $("message"),
  search:       $("search"),
  filter:       $("filter-status"),
  resultCount:  $("result-count"),
  list:         $("record-list"),
  emptyState:   $("empty-state"),
  viewDialog:   $("view-dialog"),
  viewDetails:  $("view-details"),
  deleteDialog: $("delete-dialog"),
  deleteText:   $("delete-text"),
  deleteYes:    $("delete-confirm-btn"),
  deleteNo:     $("delete-cancel-btn")
};

// The four editable fields (same names as the data agreement)
const FIELDS = ["title", "category", "description", "status"];

// App state: what the page is currently doing
let records = [];          // records loaded from the API
let editingId = null;      // id being edited (null = adding a new record)
let deleteId = null;       // id waiting for delete confirmation
let messageTimer = null;   // timer that hides the message box
let isLoading = false;     // true while the list is being fetched
let isSaving = false;      // true while a save request is running


/* ---------- 3. SMALL HELPERS ---------- */

// Create an element safely. textContent means user text can never run as HTML.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Turn a status into a short word used by our CSS classes
function statusKey(status) {
  if (status === "Pending") return "pending";
  if (status === "In progress") return "progress";
  return "completed";
}


/* ---------- 4. MESSAGES + FORM ERRORS ---------- */

// Show a notice at the top of Manage Records. type: "success" or "error"
function showMessage(text, type = "success") {
  els.message.textContent = text;
  els.message.className = `message message--${type}`;
  els.message.hidden = false;

  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { els.message.hidden = true; }, 6000);
}

// Show (or clear) the red error under each field
function showFieldErrors(errors = {}) {
  FIELDS.forEach((field) => {
    const input = $(field);
    const hasError = Boolean(errors[field]);
    $(`${field}-error`).textContent = errors[field] || "";
    input.classList.toggle("is-invalid", hasError);
    input.setAttribute("aria-invalid", String(hasError));
  });
}

// Read the current values typed into the form
function readForm() {
  return {
    title:       $("title").value,
    category:    $("category").value,
    description: $("description").value,
    status:      $("status").value
  };
}

// Update the "0 / 300" counter under the description box
function updateCounter() {
  els.counter.textContent = `${$("description").value.length} / 300`;
}


/* ---------- 5. DRAWING THE PAGE ---------- */

// The four statistic boxes on the Home section
function renderStats() {
  $("stat-total").textContent     = records.length;
  $("stat-pending").textContent   = records.filter((r) => r.status === "Pending").length;
  $("stat-progress").textContent  = records.filter((r) => r.status === "In progress").length;
  $("stat-completed").textContent = records.filter((r) => r.status === "Completed").length;
}

// When records could not be loaded, show a dash instead of a wrong number
function clearStats() {
  ["stat-total", "stat-pending", "stat-progress", "stat-completed"]
    .forEach((id) => { $(id).textContent = "-"; });
}

// Apply the search box + status filter to the loaded records
function getVisibleRecords() {
  const term = els.search.value.trim().toLowerCase();
  const status = els.filter.value;

  return records.filter((r) => {
    const matchesTitle  = r.title.toLowerCase().includes(term);
    const matchesStatus = status === "All" || r.status === status;
    return matchesTitle && matchesStatus;
  });
}

// Build one record card (View / Edit / Delete buttons included)
function createCard(record) {
  const key = statusKey(record.status);
  const card = el("article", `record-card record-card--${key}`);

  // Top row: id + status badge
  const top = el("div", "record-top");
  top.append(el("span", "record-id", `#${record.id}`));
  top.append(el("span", `badge badge--${key}`, record.status));

  // Buttons: data-action tells the click handler what to do
  const actions = el("div", "record-actions");
  [
    ["View",   "btn btn-small btn-ghost",  "view"],
    ["Edit",   "btn btn-small btn-ghost",  "edit"],
    ["Delete", "btn btn-small btn-danger", "delete"]
  ].forEach(([label, classes, action]) => {
    const btn = el("button", classes, label);
    btn.type = "button";
    btn.dataset.action = action;
    btn.dataset.id = record.id;
    btn.setAttribute("aria-label", `${label} request: ${record.title}`);
    actions.append(btn);
  });

  card.append(
    top,
    el("h4", "record-title", record.title),
    el("span", "record-category", record.category),
    el("p", "record-desc", record.description),
    actions
  );
  return card;
}

// Redraw the list, the count and the empty-state message
function renderList() {
  if (isLoading) return;          // do not redraw while the loading text is showing

  const visible = getVisibleRecords();
  els.list.replaceChildren(...visible.map(createCard));

  // Count of the records currently displayed
  els.resultCount.textContent =
    `Showing ${visible.length} of ${records.length} request${records.length === 1 ? "" : "s"}`;

  // Empty-list messages
  if (visible.length === 0) {
    els.emptyState.textContent = records.length === 0
      ? "No requests yet. Use the form to add the first one."
      : "No requests match your search or filter.";
    els.emptyState.hidden = false;
  } else {
    els.emptyState.hidden = true;
  }
}

// The backend could not be reached: show a REAL error with a retry button
function showLoadError(text) {
  records = [];
  els.list.replaceChildren();
  clearStats();
  els.resultCount.textContent = "Records could not be loaded.";

  const retry = el("button", "btn btn-small btn-primary", "Try again");
  retry.type = "button";
  retry.addEventListener("click", loadRecords);
  retry.style.marginTop = "0.8rem";

  els.emptyState.replaceChildren(
    el("span", "", `Could not load the records. ${text}`),
    el("br"),
    retry
  );
  els.emptyState.hidden = false;
}

// Fetch the records from the API, then draw everything
async function loadRecords() {
  isLoading = true;
  els.list.replaceChildren();
  els.resultCount.textContent = "Loading records...";
  els.emptyState.textContent = "Loading records...";
  els.emptyState.hidden = false;

  // After 4 seconds, explain that a free server can be slow to wake up
  const slowTimer = setTimeout(() => {
    els.emptyState.textContent =
      "Still loading... the free server may be waking up. This can take up to a minute.";
  }, 4000);

  try {
    records = await recordService.list();
    isLoading = false;
    renderStats();
    renderList();
  } catch (error) {
    isLoading = false;
    showLoadError(error.message);
  } finally {
    clearTimeout(slowTimer);
    isLoading = false;
  }
}


/* ---------- 6. FORM: ADD / EDIT / CANCEL ---------- */

// Put the form back into "add new request" mode
function resetForm() {
  editingId = null;
  els.form.reset();
  showFieldErrors();             // clears all red errors
  updateCounter();
  els.formTitle.textContent = "Add a new request";
  els.submitBtn.textContent = "Save request";
  els.editBanner.hidden = true;
  els.cancelBtn.hidden = true;
}

// Disable the buttons while a request is running (and restore them after)
function setSaving(flag) {
  isSaving = flag;
  els.submitBtn.disabled = flag;
  els.cancelBtn.disabled = flag;
  els.submitBtn.textContent = flag
    ? "Saving..."
    : (editingId === null ? "Save request" : "Update request");
}

// Fill the form with a record and switch to "edit" mode
async function startEdit(id) {
  const record = await recordService.get(id);   // fresh copy from the API

  editingId = record.id;                        // remember WHICH record (id never changes)
  FIELDS.forEach((field) => { $(field).value = record[field]; });
  showFieldErrors();
  updateCounter();

  els.formTitle.textContent = "Edit request";
  els.editBanner.textContent = `Editing request #${record.id}. The id cannot be changed.`;
  els.editBanner.hidden = false;
  els.submitBtn.textContent = "Update request";
  els.cancelBtn.hidden = false;

  els.formTitle.scrollIntoView({ behavior: "smooth", block: "center" });
  $("title").focus();
}

// Form submitted: check, send to the API, then reload the list
async function handleSubmit(event) {
  event.preventDefault();                       // stop the page reloading
  if (isSaving) return;                         // ignore double clicks

  // Quick browser check (the backend checks again)
  const values = readForm();
  const errors = validateRecord(values);
  if (Object.keys(errors).length > 0) {
    showFieldErrors(errors);
    showMessage("Please fix the highlighted fields and try again.", "error");
    return;
  }

  setSaving(true);
  try {
    if (editingId === null) {
      const created = await recordService.create(values);
      showMessage(`Request #${created.id} was added successfully.`);   // only AFTER the backend confirms
    } else {
      const updated = await recordService.update(editingId, values);
      showMessage(`Request #${updated.id} was updated successfully.`);
    }
    resetForm();
  } catch (error) {
    // Failure: keep what the user typed so they can try again
    showMessage(error.message, "error");
    return;
  } finally {
    setSaving(false);                           // always restore the button
  }

  await loadRecords();                          // show the saved data from the database
}


/* ---------- 7. VIEW DETAILS ---------- */

async function openView(id) {
  const record = await recordService.get(id);

  // Label + value pairs shown in the dialog
  const rows = [
    ["ID", `#${record.id}`],
    ["Title", record.title],
    ["Category", record.category],
    ["Description", record.description],
    ["Status", record.status]
  ];

  els.viewDetails.replaceChildren();
  rows.forEach(([label, value]) => {
    els.viewDetails.append(el("dt", "", label), el("dd", "", value));
  });
  els.viewDialog.showModal();
}


/* ---------- 8. DELETE (WITH CONFIRMATION) ---------- */

// Step 1: ask "are you sure?"
async function askDelete(id) {
  const record = await recordService.get(id);
  deleteId = record.id;
  els.deleteText.textContent =
    `"${record.title}" (request #${record.id}) will be removed permanently.`;
  els.deleteDialog.showModal();
}

// Step 2: user confirmed, so delete through the API
async function confirmDelete() {
  // Lock both dialog buttons while the request runs
  els.deleteYes.disabled = true;
  els.deleteNo.disabled = true;
  els.deleteYes.textContent = "Deleting...";

  try {
    const result = await recordService.remove(deleteId);
    if (editingId === deleteId) resetForm();    // do not keep editing a deleted record
    showMessage(result.message);                // the backend's own confirmation
  } catch (error) {
    showMessage(error.message, "error");
  } finally {
    els.deleteYes.disabled = false;
    els.deleteNo.disabled = false;
    els.deleteYes.textContent = "Yes, delete";
    els.deleteDialog.close();
    deleteId = null;
  }

  await loadRecords();                          // reload so the list matches the database
}


/* ---------- 9. EVENT LISTENERS + START-UP ---------- */

function init() {
  // Form
  els.form.addEventListener("submit", handleSubmit);
  els.cancelBtn.addEventListener("click", () => {
    resetForm();
    showMessage("Edit cancelled. No changes were saved.");
  });
  $("description").addEventListener("input", updateCounter);

  // Remove a field's red error as soon as the user starts fixing it
  FIELDS.forEach((field) => {
    $(field).addEventListener("input", () => {
      $(field).classList.remove("is-invalid");
      $(`${field}-error`).textContent = "";
    });
  });

  // Search + filter redraw the list instantly (no new API call needed)
  els.search.addEventListener("input", renderList);
  els.filter.addEventListener("change", renderList);

  // One listener for ALL View / Edit / Delete buttons (event delegation)
  els.list.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const id = Number(button.dataset.id);

    try {
      if (button.dataset.action === "view")   await openView(id);
      if (button.dataset.action === "edit")   await startEdit(id);
      if (button.dataset.action === "delete") await askDelete(id);
    } catch (error) {
      showMessage(error.message, "error");
    }
  });

  // Dialog buttons
  $("view-close-btn").addEventListener("click", () => els.viewDialog.close());
  els.deleteNo.addEventListener("click", () => {
    deleteId = null;
    els.deleteDialog.close();
  });
  els.deleteYes.addEventListener("click", confirmDelete);

  // Load the live records from the API
  loadRecords();
}

init();