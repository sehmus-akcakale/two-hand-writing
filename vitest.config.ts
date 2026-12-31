import { configDefaults, defineConfig } from 'vitest/config';

/** The browser tests in e2e/ belong to Playwright: `npm run test:e2e`. */
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
});
