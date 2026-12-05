import {RecoveryBoundary} from "./components/RecoveryBoundary";
import { StrictMode, lazy } from "react";
import { createRoot } from "react-dom/client";
import { AuthProvider } from "./auth/AuthProvider";
import { Application } from "./Application";
import { BrowserRouter } from "react-router-dom";
import "./styles.css";

try {
  sessionStorage.removeItem("comunica-demo-auth-v1");
  localStorage.removeItem("comunica-react-auth");
  localStorage.removeItem("comunica-preferences");
} catch { /* Storage may be disabled. */ }
const Workspace = lazy(() => import("./Workspace"));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <RecoveryBoundary><Application workspace={Workspace} /></RecoveryBoundary>
      </BrowserRouter>
    </AuthProvider>
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
    // Online communication remains available when installation is blocked.
  });
}
