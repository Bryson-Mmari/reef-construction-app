import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    // Tests share one database, so run files one after another
    fileParallelism: false,
    testTimeout: 20000,
    // Password hashing in the factories can be slow on a loaded machine.
    hookTimeout: 30000,
  },
});
