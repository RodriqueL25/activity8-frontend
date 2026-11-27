/* =====================================================
   FixIt Campus | js/data.js   (Activity 8 version)
   Reads and changes records through the backend API.
   There is NO localStorage and NO demo seeding here.

   Sections:
     1. Imports + constants
     2. Browser-side validation (quick feedback only;
        the backend checks every request again)
     3. request(): sends one API call and checks the answer
     4. recordService: list, get, create, update, remove
   ===================================================== */


/* ---------- 1. IMPORTS + CONSTANTS ---------- */
import { API_BASE_URL } from "./config.js";

// The three exact status values from the data agreement
export const STATUSES = ["Pending", "In progress", "Completed"];

// A sleeping free server can need up to about a minute to wake up
const TIMEOUT_MS = 60000;


/* ---------- 2. BROWSER-SIDE VALIDATION ---------- */

// Trim spaces from the start and end BEFORE checking length
export function cleanRecord(record) {
  return {
    title:       String(record.title ?? "").trim(),
    category:    String(record.category ?? "").trim(),
    description: String(record.description ?? "").trim(),
    status:      String(record.status ?? "").trim()
  };
}

// Returns an object of messages; an EMPTY object means valid
export function validateRecord(record) {
  const r = cleanRecord(record);
  const errors = {};

  if (r.title.length < 3 || r.title.length > 80) {
    errors.title = "Title must be 3 to 80 characters.";
  }
  if (r.category.length < 2 || r.category.length > 40) {
    errors.category = "Category must be 2 to 40 characters.";
  }
  if (r.description.length < 5 || r.description.length > 300) {
    errors.description = "Description must be 5 to 300 characters.";
  }
  if (!STATUSES.includes(r.status)) {
    errors.status = "Please choose Pending, In progress or Completed.";
  }
  return errors;
}


/* ---------- 3. THE REQUEST HELPER ----------
   fetch does NOT reject on HTTP 400/404/500, so we check response.ok
   ourselves and turn every problem into a clear Error message. */
async function request(path, method = "GET", body) {
  const options = { method };

  // Only requests with a body (POST, PUT) need the JSON header
  if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }

  // Give up after TIMEOUT_MS so the page never waits forever
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  options.signal = controller.signal;

  // 1) Send the request. A failure here means the server was not reached.
  let response;
  try {
    response = await fetch(API_BASE_URL + path, options);
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("The server took too long to respond. Please try again.");
    }
    throw new Error("Cannot reach the server. Check your internet connection and try again.");
  } finally {
    clearTimeout(timer);
  }

  // 2) Read the JSON answer
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("The server sent an unexpected response.");
  }

  // 3) HTTP 400 / 404 / 500: use the message the backend sent
  if (!response.ok) {
    throw new Error(data.message || "The request failed.");
  }
  return data;
}


/* ---------- 4. THE DATA SERVICE ----------
   Same five method names as Activity 6. Each one calls the API.
   create/update send ONLY the four editable fields (never the id). */
export const recordService = {

  // GET all: returns an array
  async list() {
    return request("/api/records");
  },

  // GET one: returns one record
  async get(id) {
    return request(`/api/records/${id}`);
  },

  // POST: returns the saved record, including its new id
  async create(record) {
    return request("/api/records", "POST", cleanRecord(record));
  },

  // PUT: returns the updated record with its original id
  async update(id, record) {
    return request(`/api/records/${id}`, "PUT", cleanRecord(record));
  },

  // DELETE: returns { message: "Record deleted." }
  async remove(id) {
    return request(`/api/records/${id}`, "DELETE");
  }
};