import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ChatProvider } from "./hooks/useChat";
import "./index.css";
import { startTracking, track } from "./lib/track";
import { capabilities, capabilityLabel } from "./lib/capabilities";

startTracking();
// once per page load: what this device supports (decides voice/face tiers later)
track("vm_action", { label: `Device · ${capabilityLabel()}`, props: capabilities() });

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ChatProvider>
      <App />
    </ChatProvider>
  </React.StrictMode>
);
