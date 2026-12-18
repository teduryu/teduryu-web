import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/postbuild/**/*.test.ts'],
    environment: 'node',
  },
});
