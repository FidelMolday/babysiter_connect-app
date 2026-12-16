import { trpc } from "@/lib/trpc";
import { UNAUTHED_ERR_MSG } from "@shared/const";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpLink, TRPCClientError } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import { HelmetProvider } from "react-helmet-async";
import "leaflet/dist/leaflet.css";
import App from "./App";
import "./index.css";

const queryClient = new QueryClient();

// When any query/mutation fails with UNAUTHORIZED, invalidate the cache
// so React components can re-evaluate auth state. The actual redirect
// to /login is handled by <AuthRedirect> in App.tsx using client-side
// navigation, avoiding the full page reload that kills WebSocket.
queryClient.getQueryCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.query.state.error;
    if (
      error instanceof TRPCClientError &&
      error.message === UNAUTHED_ERR_MSG
    ) {
      queryClient.invalidateQueries();
    }
    console.error("[API Query Error]", error);
  }
});

queryClient.getMutationCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.mutation.state.error;
    if (
      error instanceof TRPCClientError &&
      error.message === UNAUTHED_ERR_MSG
    ) {
      queryClient.invalidateQueries();
    }
    console.error("[API Mutation Error]", error);
  }
});

const trpcClient = trpc.createClient({
  links: [
    // Use httpLink for large payloads (file uploads) to avoid batching issues
    httpLink({
      url: "/api/trpc",
      transformer: superjson,
      fetch(input, init) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 60000);
        return globalThis
          .fetch(input, {
            ...(init ?? {}),
            credentials: "include",
            signal: controller.signal,
          })
          .finally(() => clearTimeout(timeoutId));
      },
    }),
  ],
});

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </trpc.Provider>
  </HelmetProvider>
);
