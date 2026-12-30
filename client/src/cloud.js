import { useEffect, useRef, useState } from "react";
import { api } from "./data";
export function useCloud(auth, cap, db, write, empty) {
  const id = auth.user?.id,
    key = "version:" + id,
    flag = "auto:" + id;
  const [enabled, toggle] = useState(
      () => !!id && localStorage.getItem(flag) === "yes",
    ),
    [status, say] = useState(""),
    [problem, report] = useState("");
  const version = useRef(Number(localStorage.getItem(key) || 0)),
    last = useRef(localStorage.getItem("base:" + id)),
    busy = useRef(false),
    latest = useRef(db);
  latest.current = db;
  function accept(v, data) {
    version.current = v;
    last.current = data;
    localStorage.setItem(key, v);
    localStorage.setItem("base:" + id, data);
  }
  function enable(on) {
    localStorage.setItem(flag, on ? "yes" : "no");
    toggle(on);
    say("");
    report("");
  }
  useEffect(() => {
    if (!enabled || !cap.db || !id) return;
    let stopped = false;
    async function go() {
      if (stopped || busy.current) return;
      busy.current = true;
      try {
        const local = JSON.stringify(latest.current);
        const remote = await api("auth/workspace?account=" + id);
        if (stopped || local !== JSON.stringify(latest.current)) return;
        if (remote.version !== version.current) {
          if (
            !remote.payload ||
            (local !== last.current &&
              (last.current !== null || local !== JSON.stringify(empty)) &&
              remote.payload !== local)
          )
            throw Error(
              "Sync paused. Export your edits and review the newer cloud copy before loading it.",
            );
          const next = { ...empty, ...JSON.parse(remote.payload) };
          accept(remote.version, JSON.stringify(next));
          write(next);
        } else if (local !== last.current) {
          const result = await api("auth/workspace?account=" + id, {
            version: version.current,
            payload: local,
          });
          accept(result.version, local);
        }
        report("");
        say("Last synced " + new Date().toLocaleTimeString());
      } catch (e) {
        if (!stopped) {
          say(e.message);
          report("Cloud sync paused. Your local changes are still visible. " + e.message);
        }
      } finally {
        busy.current = false;
      }
    }
    const timeout = setTimeout(go, 2000),
      interval = setInterval(go, 60000);
    return () => {
      stopped = true;
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, [db, enabled, id, cap.db]);
  return { enabled, enable, status, problem, accept, version };
}
