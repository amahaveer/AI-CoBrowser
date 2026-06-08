import { useState, useRef, useEffect, useCallback, KeyboardEvent } from "react";
import { trpc } from "@/lib/trpc";
import { Streamdown } from "streamdown";
import {
  Globe,
  Send,
  Loader2,
  AlertTriangle,
  ExternalLink,
  ChevronRight,
  Bot,
  User,
  RefreshCw,
  X,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

interface PageContext {
  url: string;
  title: string;
  description: string;
  text: string;
  iframeBlocked: boolean;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 animate-message-in">
      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shrink-0 shadow-lg">
        <Bot className="w-3.5 h-3.5 text-white" />
      </div>
      <div className="glass rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5">
        {[0, 160, 320].map((delay) => (
          <span
            key={delay}
            className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse-dot"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === "user";
  return (
    <div
      className={cn(
        "flex items-start gap-3 animate-message-in",
        isUser && "flex-row-reverse"
      )}
    >
      {/* Avatar */}
      <div
        className={cn(
          "w-7 h-7 rounded-full flex items-center justify-center shrink-0 shadow-md",
          isUser
            ? "bg-gradient-to-br from-slate-500 to-slate-600"
            : "bg-gradient-to-br from-violet-500 to-indigo-600"
        )}
      >
        {isUser ? (
          <User className="w-3.5 h-3.5 text-white" />
        ) : (
          <Bot className="w-3.5 h-3.5 text-white" />
        )}
      </div>

      {/* Bubble */}
      <div
        className={cn(
          "max-w-[82%] rounded-2xl px-4 py-3 text-sm shadow-sm",
          isUser
            ? "bg-gradient-to-br from-violet-600 to-indigo-700 text-white rounded-tr-sm"
            : "glass text-foreground rounded-tl-sm"
        )}
      >
        {isUser ? (
          <p className="leading-relaxed whitespace-pre-wrap">{message.content}</p>
        ) : (
          <div className="prose-chat">
            <Streamdown>{message.content}</Streamdown>
          </div>
        )}
        <p
          className={cn(
            "text-[0.68rem] mt-1.5 select-none",
            isUser ? "text-violet-200/70 text-right" : "text-muted-foreground"
          )}
        >
          {message.timestamp.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      </div>
    </div>
  );
}

function WelcomeState() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-6 px-6 text-center select-none">
      <div className="relative">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500/20 to-indigo-600/20 border border-violet-500/20 flex items-center justify-center">
          <Sparkles className="w-7 h-7 text-violet-400" />
        </div>
        <div className="absolute -inset-3 rounded-3xl bg-violet-500/5 -z-10 blur-xl" />
      </div>
      <div className="space-y-2">
        <h3 className="text-base font-semibold text-foreground">
          AI Page Assistant
        </h3>
        <p className="text-sm text-muted-foreground leading-relaxed max-w-[220px]">
          Enter a URL above to load a webpage, then ask me anything about its
          content.
        </p>
      </div>
      <div className="flex flex-col gap-2 w-full max-w-[220px]">
        {[
          "Summarise this page",
          "What are the key points?",
          "Explain this in simple terms",
        ].map((hint) => (
          <div
            key={hint}
            className="text-xs text-muted-foreground/60 border border-border/40 rounded-lg px-3 py-2 text-left"
          >
            {hint}
          </div>
        ))}
      </div>
    </div>
  );
}

function IframeBlockedState({
  url,
  title,
}: {
  url: string;
  title: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-5 px-8 text-center">
      <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
        <AlertTriangle className="w-6 h-6 text-amber-400" />
      </div>
      <div className="space-y-2">
        <h3 className="text-base font-semibold text-foreground">
          Preview Unavailable
        </h3>
        <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
          <strong className="text-foreground/80">{title || url}</strong> has
          restricted iframe embedding for security reasons. The AI has still
          read the page content and can answer your questions.
        </p>
      </div>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 text-sm text-violet-400 hover:text-violet-300 transition-colors border border-violet-500/30 hover:border-violet-500/50 rounded-lg px-4 py-2"
      >
        <ExternalLink className="w-3.5 h-3.5" />
        Open in new tab
      </a>
      <p className="text-xs text-muted-foreground/50 max-w-[260px]">
        The chat panel on the left is fully functional — the AI has already
        extracted and understood the page content.
      </p>
    </div>
  );
}

function IframeLoadingState() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4">
      <div className="w-12 h-12 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center">
        <Globe className="w-5 h-5 text-violet-400 animate-pulse" />
      </div>
      <div className="space-y-2 text-center">
        <p className="text-sm font-medium text-foreground">Loading page…</p>
        <p className="text-xs text-muted-foreground">
          Fetching content for the AI
        </p>
      </div>
      <div className="flex gap-1.5 mt-1">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="w-1.5 h-1.5 rounded-full bg-violet-500/60 animate-pulse"
            style={{ animationDelay: `${i * 200}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

function EmptyIframeState() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 select-none">
      <div className="w-16 h-16 rounded-2xl bg-surface-raised border border-border/60 flex items-center justify-center">
        <Globe className="w-7 h-7 text-muted-foreground/40" />
      </div>
      <div className="space-y-1.5 text-center">
        <p className="text-sm font-medium text-muted-foreground/70">
          No page loaded
        </p>
        <p className="text-xs text-muted-foreground/40 max-w-[200px]">
          Enter a URL in the bar above to start browsing
        </p>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function CoBrowse() {
  const [urlInput, setUrlInput] = useState("");
  const [activeUrl, setActiveUrl] = useState("");
  const [pageContext, setPageContext] = useState<PageContext | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const extractMutation = trpc.cobrowse.extract.useMutation();
  const chatMutation = trpc.cobrowse.chat.useMutation();

  // Auto-scroll chat to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatMutation.isPending]);

  // Auto-resize textarea
  const resizeTextarea = useCallback(() => {
    const el = chatInputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, []);

  const handleLoadUrl = useCallback(async () => {
    const raw = urlInput.trim();
    if (!raw) return;

    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

    setIsExtracting(true);
    setExtractError(null);
    setIframeLoaded(false);
    setPageContext(null);

    try {
      const result = await extractMutation.mutateAsync({ url });

      if (result.error) {
        setExtractError(result.error);
        setIsExtracting(false);
        return;
      }

      setPageContext({
        url: result.url,
        title: result.title,
        description: result.description,
        text: result.text,
        iframeBlocked: result.iframeBlocked,
      });

      setActiveUrl(result.iframeBlocked ? "" : url);
      setIsExtracting(false);

      // Add a system-style message to the chat
      const sysMsg: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: `I've read **${result.title || url}**. ${
          result.description ? `\n\n> ${result.description}\n\n` : "\n\n"
        }Ask me anything about this page — I can summarise it, explain concepts, find specific information, or answer any questions you have.`,
        timestamp: new Date(),
      };
      setMessages([sysMsg]);
    } catch {
      setExtractError("Failed to fetch the page. Please check the URL and try again.");
      setIsExtracting(false);
    }
  }, [urlInput, extractMutation]);

  const handleUrlKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleLoadUrl();
  };

  const handleSendMessage = useCallback(async () => {
    const text = chatInput.trim();
    if (!text || chatMutation.isPending) return;

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setChatInput("");
    if (chatInputRef.current) {
      chatInputRef.current.style.height = "auto";
    }

    const historyForApi = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      const response = await chatMutation.mutateAsync({
        url: pageContext?.url ?? "",
        pageTitle: pageContext?.title ?? "",
        pageText: pageContext?.text ?? "",
        history: historyForApi,
        message: text,
      });

      const aiMsg: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: String(response.content),
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      const errMsg: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: "I encountered an error generating a response. Please try again.",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errMsg]);
    }
  }, [chatInput, chatMutation, messages, pageContext]);

  const handleChatKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleClearChat = () => {
    setMessages([]);
    setPageContext(null);
    setActiveUrl("");
    setUrlInput("");
    setExtractError(null);
    setIframeLoaded(false);
  };

  const showIframe =
    activeUrl && pageContext && !pageContext.iframeBlocked && !isExtracting;
  const showBlocked =
    pageContext?.iframeBlocked && !isExtracting;
  const showEmpty = !isExtracting && !pageContext && !extractError;

  return (
    <div className="flex flex-col h-screen bg-background overflow-hidden">
      {/* ── Top Bar ── */}
      <header className="shrink-0 border-b border-border/60 bg-surface/80 backdrop-blur-xl">
        <div className="flex items-center gap-3 px-4 py-3">
          {/* Brand */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-md">
              <Sparkles className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="text-sm font-semibold text-foreground hidden sm:block">
              AI Co-Browse
            </span>
          </div>

          <div className="w-px h-5 bg-border/60 shrink-0 hidden sm:block" />

          {/* URL Input */}
          <div className="flex-1 flex items-center gap-2">
            <div
              className={cn(
                "flex-1 flex items-center gap-2 rounded-xl border px-3 py-2 transition-all duration-200",
                "bg-input/60 border-border/60",
                "focus-within:border-violet-500/60 focus-within:bg-input focus-within:shadow-[0_0_0_3px_oklch(0.68_0.18_265/0.12)]"
              )}
            >
              <Globe className="w-4 h-4 text-muted-foreground/60 shrink-0" />
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={handleUrlKeyDown}
                placeholder="Enter a URL to browse — e.g. https://example.com"
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/40 outline-none min-w-0"
                disabled={isExtracting}
              />
              {urlInput && (
                <button
                  onClick={() => setUrlInput("")}
                  className="text-muted-foreground/40 hover:text-muted-foreground transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              onClick={handleLoadUrl}
              disabled={!urlInput.trim() || isExtracting}
              className={cn(
                "flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-150",
                "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md",
                "hover:from-violet-500 hover:to-indigo-500 hover:shadow-violet-500/25 hover:shadow-lg",
                "active:scale-[0.97]",
                "disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100"
              )}
            >
              {isExtracting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {isExtracting ? "Loading…" : "Load"}
              </span>
            </button>
          </div>

          {/* Page info pill */}
          {pageContext && (
            <div className="hidden lg:flex items-center gap-2 shrink-0 max-w-[220px]">
              <div className="flex items-center gap-1.5 bg-surface-raised border border-border/60 rounded-lg px-2.5 py-1.5 min-w-0">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                <span className="text-xs text-muted-foreground truncate">
                  {pageContext.title || pageContext.url}
                </span>
              </div>
            </div>
          )}

          {/* Clear button */}
          {(pageContext || messages.length > 0) && (
            <button
              onClick={handleClearChat}
              className="shrink-0 p-2 rounded-lg text-muted-foreground/60 hover:text-muted-foreground hover:bg-surface-raised transition-all"
              title="Clear session"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Error bar */}
        {extractError && (
          <div className="px-4 pb-2.5">
            <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2 text-xs text-destructive">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{extractError}</span>
              <button
                onClick={() => setExtractError(null)}
                className="ml-auto text-destructive/60 hover:text-destructive"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ── Main Split View ── */}
      <main className="flex-1 flex overflow-hidden">
        {/* ── Left: Chat Panel ── */}
        <aside className="w-[380px] min-w-[320px] max-w-[420px] flex flex-col border-r border-border/60 bg-surface/40 shrink-0">
          {/* Chat header */}
          <div className="shrink-0 px-4 py-3 border-b border-border/40 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-violet-500/20 to-indigo-600/20 border border-violet-500/20 flex items-center justify-center">
                <Bot className="w-3 h-3 text-violet-400" />
              </div>
              <span className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">
                AI Assistant
              </span>
            </div>
            {messages.length > 0 && (
              <span className="text-[0.65rem] text-muted-foreground/50">
                {messages.length} message{messages.length !== 1 ? "s" : ""}
              </span>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {messages.length === 0 ? (
              <WelcomeState />
            ) : (
              messages.map((msg) => (
                <MessageBubble key={msg.id} message={msg} />
              ))
            )}
            {chatMutation.isPending && <TypingIndicator />}
            <div ref={messagesEndRef} />
          </div>

          {/* Chat input */}
          <div className="shrink-0 p-3 border-t border-border/40">
            <div
              className={cn(
                "flex items-end gap-2 rounded-xl border px-3 py-2 transition-all duration-200",
                "bg-input/60 border-border/60",
                "focus-within:border-violet-500/60 focus-within:bg-input focus-within:shadow-[0_0_0_3px_oklch(0.68_0.18_265/0.12)]"
              )}
            >
              <textarea
                ref={chatInputRef}
                value={chatInput}
                onChange={(e) => {
                  setChatInput(e.target.value);
                  resizeTextarea();
                }}
                onKeyDown={handleChatKeyDown}
                placeholder={
                  pageContext
                    ? "Ask about this page…"
                    : "Load a URL first, then ask questions…"
                }
                rows={1}
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/40 outline-none resize-none leading-relaxed min-h-[24px]"
                disabled={chatMutation.isPending}
              />
              <button
                onClick={handleSendMessage}
                disabled={!chatInput.trim() || chatMutation.isPending}
                className={cn(
                  "shrink-0 w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-150",
                  "bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm",
                  "hover:from-violet-500 hover:to-indigo-500 hover:shadow-md",
                  "active:scale-[0.92]",
                  "disabled:opacity-30 disabled:cursor-not-allowed disabled:active:scale-100"
                )}
              >
                {chatMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            <p className="text-[0.65rem] text-muted-foreground/35 mt-1.5 px-1">
              Press Enter to send · Shift+Enter for new line
            </p>
          </div>
        </aside>

        {/* ── Right: Iframe Viewer ── */}
        <section className="flex-1 flex flex-col bg-background overflow-hidden relative">
          {/* Iframe toolbar */}
          {pageContext && !pageContext.iframeBlocked && (
            <div className="shrink-0 flex items-center gap-2 px-3 py-2 border-b border-border/40 bg-surface/60">
              <div className="flex gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
                <div className="w-2.5 h-2.5 rounded-full bg-amber-500/60" />
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/60" />
              </div>
              <div className="flex-1 flex items-center gap-2 bg-input/40 border border-border/40 rounded-lg px-2.5 py-1 min-w-0">
                <Globe className="w-3 h-3 text-muted-foreground/50 shrink-0" />
                <span className="text-xs text-muted-foreground/70 truncate">
                  {pageContext.url}
                </span>
              </div>
              <a
                href={pageContext.url}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 p-1.5 rounded-lg text-muted-foreground/50 hover:text-muted-foreground hover:bg-surface-raised transition-all"
                title="Open in new tab"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {/* Content area */}
          <div className="flex-1 relative overflow-hidden">
            {/* Empty state */}
            {showEmpty && <EmptyIframeState />}

            {/* Extracting state */}
            {isExtracting && <IframeLoadingState />}

            {/* Blocked state */}
            {showBlocked && (
              <IframeBlockedState
                url={pageContext!.url}
                title={pageContext!.title}
              />
            )}

            {/* Iframe */}
            {showIframe && (
              <>
                {!iframeLoaded && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center bg-background">
                    <IframeLoadingState />
                  </div>
                )}
                <iframe
                  ref={iframeRef}
                  src={activeUrl}
                  onLoad={() => setIframeLoaded(true)}
                  className={cn(
                    "w-full h-full border-0 transition-opacity duration-300",
                    iframeLoaded ? "opacity-100" : "opacity-0"
                  )}
                  title={pageContext?.title ?? "Loaded page"}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
                />
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
