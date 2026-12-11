module.exports = {
  moduleFileExtensions: ['js', 'ts'],
  testMatch: ['**/test/**/*.(ts|js)'],
  testEnvironment: 'node',
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }],
  },
};
