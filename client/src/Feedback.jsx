import React, { useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { AlertTriangle, X } from "lucide-react";

function Decision({ title, message, action, finish }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const box = ref.current;
    box.showModal();
    box.querySelector(".cancel-action").focus();
    const cancel = () => finish(false);
    window.addEventListener("hashchange", cancel);
    return () => window.removeEventListener("hashchange", cancel);
  }, [finish]);
  return (
    <dialog ref={ref} className="decision" aria-labelledby="decision-title"
      aria-describedby="decision-text" onCancel={e => { e.preventDefault(); finish(false); }}
      onClick={e => { if (e.target === ref.current) finish(false); }}>
      <section>
        <span className="warning-sign"><AlertTriangle size={22}/></span>
        <button type="button" className="icon close" aria-label="Close" onClick={() => finish(false)}><X/></button>
        <h2 id="decision-title">{title}</h2>
        <p id="decision-text">{message}</p>
        <div className="decision-actions">
          <button type="button" className="btn cancel-action" onClick={() => finish(false)}>Cancel</button>
          <button type="button" className="btn danger-action" onClick={() => finish(true)}>{action}</button>
        </div>
      </section>
    </dialog>
  );
}

// A separate top-layer dialog works even when the tracker is already in a modal.
export function decide(title, message, action) {
  const shell = document.querySelector(".shell");
  if (!shell || shell.querySelector(".decision-host")) return Promise.resolve(false);
  const host = document.createElement("div");
  host.className = "decision-host";
  shell.append(host);
  const root = createRoot(host);
  return new Promise(resolve => {
    let done = false;
    function finish(ok) {
      if (done) return;
      done = true;
      host.querySelector("dialog")?.close();
      queueMicrotask(() => {
        root.unmount();
        host.remove();
        resolve(ok);
      });
    }
    root.render(<Decision {...{title, message, action, finish}}/>);
  });
}

let timer;
export function notice(message) {
  const parent = document.querySelector("dialog[open]:not(.decision)") || document.querySelector(".shell");
  if (!parent) return;
  clearTimeout(timer);
  document.querySelector(".trail-notice")?.remove();
  const bar = document.createElement("div");
  bar.className = "trail-notice";
  bar.setAttribute("role","status");
  parent.append(bar);
  bar.textContent = message;
  timer = setTimeout(() => bar.remove(), 3200);
}
