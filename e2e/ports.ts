/**
 * Ports for the browser tests and their stand-in servers. The app's two ports can be moved with
 * E2E_APP_PORT and E2E_AUTH_APP_PORT when something else on the computer uses them.
 *
 * E2E_COPY (1, 2, …) moves every port and the data folders, so several copies of the tests, each
 * with files of its own, run side by side: `E2E_COPY=1 npx playwright test -c e2e/playwright.config.ts text`.
 */
const port = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};
export const E2E_COPY = port('E2E_COPY', 0);
const shift = E2E_COPY * 100;
export const E2E_APP_PORT = port('E2E_APP_PORT', 3100 + shift);
export const E2E_MOCK_PORTS = [18891 + shift, 18892 + shift] as const;
export const E2E_CLOUD_PORTS = [18911 + shift, 18912 + shift, 18913 + shift] as const;
export const E2E_LMSTUDIO_PORT = 18915 + shift;
export const E2E_OLLAMA_PORT = 18916 + shift;
/** An OpenAI-compatible server that answers as llama.cpp's llama-server. */
export const E2E_COMPAT_PORT = 18917 + shift;
/** Nothing may listen here: the machines spec adds a machine at this port to see the error. */
export const E2E_UNUSED_PORT = 18899 + shift;
/** A second copy of the app with a password, for the sign-in test. */
export const E2E_AUTH_APP_PORT = port('E2E_AUTH_APP_PORT', 3101 + shift);
export const E2E_PASSWORD = 'e2e-test-password';
