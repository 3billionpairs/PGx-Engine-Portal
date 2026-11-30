"use client";

import { useEffect } from "react";

/**
 * Most of these errors are passing: a page's code that no longer exists after a new version went
 * live, or a dropped connection while switching pages. A fresh load fixes them, so reload once by
 * ourselves; only if it fails again within 30 s show the error.
 */
export default function GlobalError({ error }: { error: unknown }) {
  useEffect(() => {
    console.error(error);
    try {
      const last = Number(sessionStorage.getItem("reloadedAt") ?? 0);
      if (Date.now() - last > 30_000) {
        sessionStorage.setItem("reloadedAt", String(Date.now()));
        location.reload();
      }
    } catch {} // storage blocked: just show the message
  }, [error]);

  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0 }}>
        <main style={{ maxWidth: 360, padding: 16 }}>
          <h1 style={{ fontSize: 20 }}>This page couldn’t load</h1>
          <p>Check your internet connection, then reload. If it keeps happening, contact PGx Engine support.</p>
          <button onClick={() => location.reload()} style={{ padding: "8px 16px", fontSize: 15, cursor: "pointer" }}>
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}
