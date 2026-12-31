// Does everything work? Two visitors for about a minute; works with the normal limits.
//   docker compose run --rm k6
import { sleep } from 'k6';
import { findExercises, page, practise, read, SLO } from './lib.js';

export const options = {
  vus: 2,
  duration: '50s',
  thresholds: { ...SLO, checks: ['rate==1'] },
};

export const setup = findExercises;

export default function (exercises) {
  const exercise = exercises[__ITER % exercises.length];
  page('/', 'home');
  page('/learn', 'learn');
  page(`/learn/${exercise.lesson}`, 'lesson');
  page('/about', 'about');
  read('/packs', 'packs');
  read('/lessons', 'lessons');
  read('/me', 'me');
  practise(exercise);
  read('/me/progress', 'progress');
  read('/me/stats', 'stats');
  page('/progress', 'progress');
  sleep(1);
}
