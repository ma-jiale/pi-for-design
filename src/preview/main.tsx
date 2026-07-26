import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { GeneratedPage } from "./GeneratedPage";
import { installPreviewBridge } from "./selectionBridge";
import "./preview.css";

const rootElement = document.getElementById("preview-root");

if (!rootElement) {
  throw new Error("Preview root element was not found");
}

createRoot(rootElement).render(
  <StrictMode>
    <GeneratedPage />
  </StrictMode>,
);

const disposePreviewBridge = installPreviewBridge();

if (import.meta.hot) {
  import.meta.hot.dispose(disposePreviewBridge);
}
