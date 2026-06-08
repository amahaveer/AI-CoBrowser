# AI Co-Browse — Project TODO

## Backend
- [x] Install cheerio and node-fetch for HTML parsing
- [x] Create /api/extract endpoint: fetch URL, parse readable text with cheerio, return title + text
- [x] Create tRPC chat procedure: accept URL + message + history, extract content, call LLM with page context
- [x] Handle iframe-blocking detection (X-Frame-Options / CSP headers) in extract endpoint
- [x] Graceful error handling for unreachable URLs

## Frontend
- [x] Design global theme: dark sophisticated palette, refined typography (Inter font), smooth animations
- [x] Build URL input bar component with loading state and validation
- [x] Build split-screen layout (left chat, right iframe)
- [x] Build iframe viewer panel with graceful fallback UI for blocked sites
- [x] Build AI chat panel with message history (user + AI styled distinctly)
- [x] Integrate markdown rendering for AI responses (streamdown)
- [x] Loading skeletons for URL fetch and AI response generation
- [x] Wire URL input → iframe load + content extraction simultaneously
- [x] Wire chat input → tRPC chat mutation → display AI response
- [x] Smooth scroll to latest message in chat

## Polish
- [x] Micro-interactions: button press scale, input focus glow, message entrance animation
- [x] Empty/welcome state for chat before first URL is loaded
- [x] Page title and favicon
- [x] Iframe browser chrome toolbar (traffic lights, URL bar, open-in-new-tab)
- [x] Error bar for failed URL fetches

## Tests
- [x] Vitest: extract endpoint returns title and text for a valid URL
- [x] Vitest: iframe blocked detection (DENY / SAMEORIGIN)
- [x] Vitest: error handling for unreachable URLs
- [x] Vitest: protocol normalisation (no https://)
- [x] Vitest: chat procedure returns a response given context
- [x] Vitest: chat works with empty context
- [x] Vitest: conversation history is passed to LLM
