const transform = {
  "^.+\\.ts$": ["ts-jest", { tsconfig: "tsconfig.test.json" }],
};

module.exports = {
  collectCoverageFrom: [
    "src/**/*.ts",
    "!src/server.ts",
    "!src/database/migrations/**",
    "!src/**/*.d.ts",
  ],
  projects: [
    {
      displayName: "unit",
      testEnvironment: "node",
      roots: ["<rootDir>/test"],
      testPathIgnorePatterns: [
        "/node_modules/",
        "/dist/",
        "/test/integration/",
      ],
      setupFiles: ["<rootDir>/test/setup-env.ts"],
      resetMocks: true,
      transform,
    },
    {
      displayName: "integration",
      testEnvironment: "node",
      roots: ["<rootDir>/test/integration"],
      setupFiles: ["<rootDir>/test/integration/setup-env.ts"],
      transform,
    },
  ],
};
