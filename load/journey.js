// Can it carry the load? New visitors arrive at a steady rate, read, type and finish.
//
//   docker compose -f compose.yaml -f compose.load.yaml up -d nginx
//   docker compose -f compose.yaml -f compose.load.yaml run --rm k6 run journey.js
//
// RATE is the number of visits started per second (default 10). Each makes 5 or 6 API calls
// and asks for 4 pages. The estimate for 2 million monthly users is a peak of 58 to 232 finished
// attempts per second (docs/research/03-platform-and-scale.md).
import { sleep } from 'k6';
import { findExercises, page, practise, read, SLO } from './lib.js';

const RATE = Number(__ENV.RATE || 10);

export const options = {
  scenarios: {
    visits: {
      executor: 'ramping-arrival-rate',
      startRate: 1,
      timeUnit: '1s',
      stages: [
        { target: RATE, duration: '10s' },
        { target: RATE, duration: '40s' },
      ],
      preAllocatedVUs: RATE * 12,
      maxVUs: RATE * 20,
      gracefulStop: '15s',
    },
  },
  thresholds: {
    ...SLO,
    'http_req_duration{kind:api}': ['p(99)<1000'],
    'http_req_duration{kind:page}': ['p(95)<500'],
    // The load generator could not keep up: the result says nothing about the site.
    dropped_iterations: ['count==0'],
  },
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
};

export const setup = findExercises;

export default function (exercises) {
  const exercise = exercises[Math.floor(Math.random() * exercises.length)];
  page('/', 'home');
  read('/me', 'me');
  sleep(1);
  page('/learn', 'learn');
  sleep(1);
  page(`/learn/${exercise.lesson}`, 'lesson');
  practise(exercise);
  page('/progress', 'progress');
  read('/me/progress', 'progress');
  read('/me/stats', 'stats');
}
