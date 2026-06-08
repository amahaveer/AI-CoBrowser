import { z } from "zod";
import * as cheerio from "cheerio";
import { publicProcedure, router } from "../_core/trpc";
import { invokeLLM } from "../_core/llm";
import { TRPCError } from "@trpc/server";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ExtractResult {
  url: string;
  title: string;
  description: string;
  text: string;
  iframeBlocked: boolean;
  error?: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Normalise a raw URL string: add https:// if no protocol is present.
 */
function normaliseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/**
 * Fetch a URL and extract readable text content using cheerio.
 * Returns title, meta-description, cleaned body text, and whether the page
 * blocks iframe embedding via X-Frame-Options or Content-Security-Policy.
 */
async function extractPageContent(url: string): Promise<ExtractResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; AICoBrowseBot/1.0; +https://manus.im)",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
      redirect: "follow",
    });

    clearTimeout(timeout);

    // Detect iframe blocking headers
    const xfo = response.headers.get("x-frame-options") ?? "";
    const csp = response.headers.get("content-security-policy") ?? "";
    const iframeBlocked =
      /deny|sameorigin/i.test(xfo) ||
      /frame-ancestors\s+['"]?none['"]?/i.test(csp) ||
      (csp.includes("frame-ancestors") && !csp.includes("*"));

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return {
        url,
        title: url,
        description: "",
        text: `[Non-HTML content: ${contentType}]`,
        iframeBlocked,
      };
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    // Remove noise elements
    $(
      "script, style, noscript, nav, footer, header, aside, [role='navigation'], [role='banner'], [role='complementary'], .cookie-banner, .ad, .advertisement, #cookie, #banner"
    ).remove();

    const title =
      $("title").first().text().trim() ||
      $("h1").first().text().trim() ||
      url;

    const description =
      $('meta[name="description"]').attr("content")?.trim() ||
      $('meta[property="og:description"]').attr("content")?.trim() ||
      "";

    // Extract main content — prefer semantic elements
    let mainEl = $("main, article, [role='main'], #main, #content, .content, .post, .article");
    if (!mainEl.length) mainEl = $("body");

    // Walk text nodes and collapse whitespace
    const lines: string[] = [];
    mainEl.find("h1,h2,h3,h4,h5,h6,p,li,td,th,blockquote,pre,code,dt,dd").each((_, el) => {
      const tag = (el as { tagName?: string }).tagName?.toLowerCase() ?? "";
      const text = $(el).text().replace(/\s+/g, " ").trim();
      if (!text) return;
      if (/^h[1-6]$/.test(tag)) {
        lines.push(`\n## ${text}`);
      } else if (tag === "li") {
        lines.push(`- ${text}`);
      } else {
        lines.push(text);
      }
    });

    const text = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();

    return {
      url,
      title,
      description,
      text: text.slice(0, 20_000), // cap at 20k chars to keep LLM context manageable
      iframeBlocked,
    };
  } catch (err: unknown) {
    clearTimeout(timeout);
    const message = err instanceof Error ? err.message : String(err);
    return {
      url,
      title: url,
      description: "",
      text: "",
      iframeBlocked: false,
      error: message.includes("abort") ? "Request timed out after 15 seconds." : message,
    };
  }
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const cobrowseRouter = router({
  /**
   * Extract readable content from a URL.
   * Called when the user loads a new URL — feeds both the iframe and the AI context.
   */
  extract: publicProcedure
    .input(z.object({ url: z.string().min(1) }))
    .mutation(async ({ input }) => {
      const url = normaliseUrl(input.url);
      const result = await extractPageContent(url);
      return result;
    }),

  /**
   * Chat with the AI about the currently loaded page.
   * Accepts the full conversation history so the AI can maintain context.
   */
  chat: publicProcedure
    .input(
      z.object({
        url: z.string(),
        pageTitle: z.string(),
        pageText: z.string(),
        history: z.array(
          z.object({
            role: z.enum(["user", "assistant"]),
            content: z.string(),
          })
        ),
        message: z.string().min(1),
      })
    )
    .mutation(async ({ input }) => {
      const { url, pageTitle, pageText, history, message } = input;

      const hasContext = pageText.trim().length > 0;

      const systemPrompt = hasContext
        ? `You are an intelligent AI assistant helping a user understand and explore a webpage they are currently viewing.

Page URL: ${url}
Page Title: ${pageTitle}

--- PAGE CONTENT START ---
${pageText}
--- PAGE CONTENT END ---

Your role:
- Answer questions accurately based on the page content above.
- If the answer is clearly present in the content, cite it directly and concisely.
- If the question goes beyond the page content, say so honestly and offer what you do know.
- Use markdown formatting in your responses: **bold**, *italic*, \`code\`, lists, and headers where appropriate.
- Be conversational, helpful, and precise. Keep responses focused and readable.`
        : `You are an intelligent AI assistant. The user has not loaded any webpage yet, or the page content could not be extracted. 
Encourage them to enter a URL in the bar above to get started, and let them know you'll be ready to answer questions about the page once it loads.`;

      const messages = [
        { role: "system" as const, content: systemPrompt },
        ...history.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
        { role: "user" as const, content: message },
      ];

      try {
        const response = await invokeLLM({ messages });
        const content =
          response?.choices?.[0]?.message?.content ?? "I'm sorry, I couldn't generate a response. Please try again.";
        return { content };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `AI service error: ${message}`,
        });
      }
    }),
});
