import type { Config } from 'jest';

/** Unit tests: fast, no DB. Files next to the code as *.spec.ts. */
const config: Config = {
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
  moduleFileExtensions: ['ts', 'js', 'json'],
  testEnvironment: 'node',
};

export default config;
