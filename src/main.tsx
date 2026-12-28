import "@fontsource-variable/rubik";
import "./styles.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./app.js";
import { queryClient } from "./lib/api.js";
import { LangProvider } from "./lib/lang.js";
import { ToastProvider } from "./ui/toast.js";

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing");
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <LangProvider>
        <ToastProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </ToastProvider>
      </LangProvider>
    </QueryClientProvider>
  </StrictMode>
);
