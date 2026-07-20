import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

// Thin wrapper over Supabase's PostgREST API — no SDK dependency, just fetch.
// The `snake_scores` table has RLS allowing public SELECT and INSERT only.
const REST = `${SUPABASE_URL}/rest/v1/snake_scores`;
const HEADERS = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
};

export const TOP_N = 10;

// Highest scores first, oldest-first as the tie-breaker so an earlier run keeps
// the higher rank. Resolves to an array of { name, score, level }.
export async function fetchTop(limit = TOP_N) {
  const url =
    `${REST}?select=name,score,level` +
    `&order=score.desc,created_at.asc&limit=${limit}`;
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`leaderboard fetch failed: ${res.status}`);
  return res.json();
}

// Records one run on the global board. Rejects on network/HTTP error so the
// caller can decide how to degrade — it never throws synchronously.
export async function submit({ name, score, level }) {
  const res = await fetch(REST, {
    method: 'POST',
    headers: {
      ...HEADERS,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ name, score, level }),
  });
  if (!res.ok) throw new Error(`leaderboard submit failed: ${res.status}`);
}
