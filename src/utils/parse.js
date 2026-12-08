// multipart/form-data sends arrays as strings, so accept a real array,
// a JSON string like '["A","B"]', or a comma separated string "A,B".
export function toArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // not JSON, fall through to comma split
  }
  return value.split(",").map((v) => v.trim()).filter(Boolean);
}

// Page/limit from the query string with safe bounds.
export function getPagination(query) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 50);
  return { page, limit, skip: (page - 1) * limit };
}

// Escapes user text before it goes into a RegExp, so searching "a.b(" cannot break
// the query or be used for regex tricks.
export const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Builds a { $gte, $lte } range from ?from=YYYY-MM-DD&to=YYYY-MM-DD. "to" includes the whole day.
export function dateRange(query) {
  const range = {};
  if (query.from) {
    const from = new Date(query.from);
    if (!Number.isNaN(from.getTime())) range.$gte = from;
  }
  if (query.to) {
    const to = new Date(query.to);
    if (!Number.isNaN(to.getTime())) {
      to.setHours(23, 59, 59, 999);
      range.$lte = to;
    }
  }
  return Object.keys(range).length ? range : null;
}
