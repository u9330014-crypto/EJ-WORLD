const KEY = 'family-finance.v1';

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

export function save(data) {
  localStorage.setItem(KEY, JSON.stringify(data));
}
