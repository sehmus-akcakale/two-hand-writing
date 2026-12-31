import { check, sleep } from 'k6';
import http from 'k6/http';

export const BASE_URL = __ENV.BASE_URL || 'http://nginx:8080';
const API = `${BASE_URL}/api/v1`;

/** Headers a browser adds to requests from our own pages. The API refuses writes without them. */
const SAME_ORIGIN = {
  Origin: __ENV.PUBLIC_ORIGIN || 'http://localhost:8080',
  'Sec-Fetch-Site': 'same-origin',
};

/**
 * All virtual users come from one address. With compose.load.yaml nginx believes this header,
 * so that each visit has the rate limits of its own address. Without it, it is ignored.
 */
function visitor() {
  if (typeof __ITER === 'undefined') return '10.255.0.1'; // setup() runs outside a visit
  return `10.${(__VU >> 8) & 255}.${__VU & 255}.${__ITER % 250}`;
}

function params(name, headers = {}) {
  return {
    headers: { 'X-Load-Test-Client': visitor(), ...headers },
    tags: { name, kind: name.startsWith('page') ? 'page' : 'api' },
  };
}

export function page(path, name) {
  const response = http.get(`${BASE_URL}${path}`, params(`page ${name}`));
  check(response, {
    'page answers 200': (r) => r.status === 200,
    'page has a request id': (r) => /^[0-9a-f]{32}$/.test(r.headers['X-Request-Id']),
  });
  return response;
}

export function read(path, name, status = 200) {
  const response = http.get(`${API}${path}`, params(name));
  check(response, { [`${name} answers ${status}`]: (r) => r.status === status });
  return response;
}

function write(path, name, body, status) {
  const headers = { ...SAME_ORIGIN, 'Content-Type': 'application/json' };
  const response = http.post(`${API}${path}`, JSON.stringify(body), params(name, headers));
  check(response, { [`${name} answers ${status}`]: (r) => r.status === status });
  return response;
}

/** Short exercises, so that a visit fits into a one-minute run. Called once, before the test. */
export function findExercises() {
  const { items } = http.get(`${API}/lessons?limit=100`, params('lessons')).json();
  const short = [];
  for (const { slug, exercises } of items) {
    for (const { id, length } of exercises) {
      if (length <= 260) short.push({ lesson: slug, exercise: id, length });
    }
  }
  if (short.length === 0) throw new Error('No short exercise found');
  return short.map((entry) => {
    const detail = http.get(`${API}/lessons/${entry.lesson}`, params('lesson')).json();
    return { ...entry, revision: detail.exerciseRevisions[entry.exercise] };
  });
}

/** Starts an attempt, waits as long as typing takes, and sends a result that adds up. */
export function practise({ lesson, exercise, revision, length }) {
  const settings = { stage: 'shadow', layout: 'us-qwerty', errorPolicy: 'advance' };
  const started = write(
    '/attempts',
    'attempt start',
    { lesson, exercise, revision, ...settings },
    201,
  );
  if (started.status !== 201) return;
  const { attemptId, ticket } = started.json();

  // The API compares the claimed time with the real one, so this time really passes. 250 words
  // a minute is faster than people type, but below the limit of 350.
  const startedAt = Date.now();
  sleep(Math.max(3, (length / 5 / 250) * 60) + Math.random() * 2);
  const durationMs = Date.now() - startedAt;

  const misses = 1;
  const result = {
    ticket,
    durationMs,
    correct: length,
    incorrect: misses,
    hintsUsed: 0,
    consistency: 70,
    keyStats: { a: { hits: length, misses, totalMs: durationMs } },
  };
  const finished = write(`/attempts/${attemptId}/finish`, 'attempt finish', result, 200);
  check(finished, { 'result belongs to the attempt': (r) => r.json('attemptId') === attemptId });

  // Now and then the answer gets lost and the browser sends the result again.
  if (Math.random() < 0.05) {
    const again = write(`/attempts/${attemptId}/finish`, 'attempt finish', result, 200);
    check(again, {
      'sending twice gives the same result': (r) => r.json('wpm') === finished.json('wpm'),
    });
  }
}

/** The targets from docs/architecture.md. */
export const SLO = {
  'http_req_failed{kind:api}': ['rate<0.001'],
  'http_req_duration{name:attempt finish}': ['p(99)<300'],
  checks: ['rate>0.999'],
};
