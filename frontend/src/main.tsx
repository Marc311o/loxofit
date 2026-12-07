import "@/i18n";
import "@/styles/fonts";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./app/App.tsx";
import { applyFavicon } from "@/components/brand/favicon";

applyFavicon();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
