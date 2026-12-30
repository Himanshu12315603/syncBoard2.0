import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("WebSocket URL configuration", () => {
  it("adds the board socket path when an environment URL contains only a host", async () => {
    vi.stubEnv("VITE_API_URL", "https://syncboard2-0.onrender.com");
    vi.stubEnv("VITE_WS_URL", "wss://syncboard2-0.onrender.com");
    vi.resetModules();
    const { WS_URL } = await import("@/lib/api");
    expect(WS_URL).toBe("wss://syncboard2-0.onrender.com/ws");
  });

  it("derives a secure socket URL from the API URL", async () => {
    vi.stubEnv("VITE_API_URL", "https://syncboard2-0.onrender.com");
    vi.stubEnv("VITE_WS_URL", "");
    vi.resetModules();
    const { WS_URL } = await import("@/lib/api");
    expect(WS_URL).toBe("wss://syncboard2-0.onrender.com/ws");
  });
});
