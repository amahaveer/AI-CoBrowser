import { describe, expect, it, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// ─── Mock fetch globally ──────────────────────────────────────────────────────
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

// ─── Mock invokeLLM ───────────────────────────────────────────────────────────
vi.mock("./_core/llm", () => ({
  invokeLLM: vi.fn().mockResolvedValue({
    choices: [
      {
        message: {
          content: "This is a test AI response about the page.",
        },
      },
    ],
  }),
}));

// ─── Helpers ──────────────────────────────────────────────────────────────────
function createPublicContext(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {
      clearCookie: vi.fn(),
    } as unknown as TrpcContext["res"],
  };
}

function makeHtmlResponse(
  html: string,
  headers: Record<string, string> = {}
) {
  return {
    ok: true,
    status: 200,
    headers: {
      get: (key: string) => headers[key.toLowerCase()] ?? null,
    },
    text: async () => html,
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────
describe("cobrowse.extract", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("extracts title and text from a valid HTML page", async () => {
    mockFetch.mockResolvedValueOnce(
      makeHtmlResponse(
        `<html><head><title>Test Page</title></head>
         <body><main><p>Hello world content</p></main></body></html>`,
        { "content-type": "text/html" }
      )
    );

    const caller = appRouter.createCaller(createPublicContext());
    const result = await caller.cobrowse.extract({ url: "https://example.com" });

    expect(result.title).toBe("Test Page");
    expect(result.text).toContain("Hello world content");
    expect(result.iframeBlocked).toBe(false);
    expect(result.error).toBeUndefined();
  });

  it("detects X-Frame-Options: DENY as iframe blocked", async () => {
    mockFetch.mockResolvedValueOnce(
      makeHtmlResponse(
        `<html><head><title>Secure Site</title></head><body><p>Content</p></body></html>`,
        {
          "content-type": "text/html",
          "x-frame-options": "DENY",
        }
      )
    );

    const caller = appRouter.createCaller(createPublicContext());
    const result = await caller.cobrowse.extract({ url: "https://secure.com" });

    expect(result.iframeBlocked).toBe(true);
    expect(result.title).toBe("Secure Site");
  });

  it("detects X-Frame-Options: SAMEORIGIN as iframe blocked", async () => {
    mockFetch.mockResolvedValueOnce(
      makeHtmlResponse(
        `<html><head><title>Same Origin</title></head><body><p>Content</p></body></html>`,
        {
          "content-type": "text/html",
          "x-frame-options": "SAMEORIGIN",
        }
      )
    );

    const caller = appRouter.createCaller(createPublicContext());
    const result = await caller.cobrowse.extract({ url: "https://sameorigin.com" });

    expect(result.iframeBlocked).toBe(true);
  });

  it("returns error message when fetch fails", async () => {
    mockFetch.mockRejectedValueOnce(new Error("Network error"));

    const caller = appRouter.createCaller(createPublicContext());
    const result = await caller.cobrowse.extract({ url: "https://unreachable.com" });

    expect(result.error).toBeTruthy();
    expect(result.text).toBe("");
  });

  it("prepends https:// when protocol is missing", async () => {
    mockFetch.mockResolvedValueOnce(
      makeHtmlResponse(
        `<html><head><title>No Protocol</title></head><body><p>Content</p></body></html>`,
        { "content-type": "text/html" }
      )
    );

    const caller = appRouter.createCaller(createPublicContext());
    const result = await caller.cobrowse.extract({ url: "example.com" });

    expect(result.url).toBe("https://example.com");
    expect(result.title).toBe("No Protocol");
  });
});

describe("cobrowse.chat", () => {
  it("returns an AI response given page context and a message", async () => {
    const caller = appRouter.createCaller(createPublicContext());
    const result = await caller.cobrowse.chat({
      url: "https://example.com",
      pageTitle: "Example Domain",
      pageText: "This domain is for use in illustrative examples in documents.",
      history: [],
      message: "What is this page about?",
    });

    expect(result.content).toBeTruthy();
    expect(typeof result.content).toBe("string");
  });

  it("works with empty page context (no URL loaded)", async () => {
    const caller = appRouter.createCaller(createPublicContext());
    const result = await caller.cobrowse.chat({
      url: "",
      pageTitle: "",
      pageText: "",
      history: [],
      message: "Hello",
    });

    expect(result.content).toBeTruthy();
  });

  it("includes conversation history in context", async () => {
    const { invokeLLM } = await import("./_core/llm");
    const spy = vi.mocked(invokeLLM);

    const caller = appRouter.createCaller(createPublicContext());
    await caller.cobrowse.chat({
      url: "https://example.com",
      pageTitle: "Test",
      pageText: "Some content",
      history: [
        { role: "user", content: "First question" },
        { role: "assistant", content: "First answer" },
      ],
      message: "Follow-up question",
    });

    const callArgs = spy.mock.calls[spy.mock.calls.length - 1]?.[0];
    const messages = callArgs?.messages ?? [];
    // Should have: system + 2 history + 1 user = 4 messages
    expect(messages.length).toBeGreaterThanOrEqual(4);
  });
});
