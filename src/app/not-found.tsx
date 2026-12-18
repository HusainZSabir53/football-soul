import Link from "next/link";

export default function NotFound() {
  return (
    <main style={{ maxWidth: 480, margin: "0 auto", minHeight: "100dvh", boxSizing: "border-box", background: "#F1E9D8", padding: "0 20px 24px", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 36, borderBottom: "3px double #17140F", font: "500 10px/1 var(--m)", letterSpacing: "0.06em" }}>
        <span>No. 001 · Season 26/27 · Price: FREE</span>
        <span>PAGE 404</span>
      </div>
      <h1 style={{ margin: "40px 0 0", paddingBottom: 6, borderBottom: "6px solid #17140F", fontFamily: "var(--d)", fontWeight: 900, fontSize: 62, lineHeight: 0.95, textTransform: "uppercase" }}>
        Off<span style={{ color: "#D7262E" }}>side</span>
      </h1>
      <p style={{ margin: "18px 0 0", paddingLeft: 12, borderLeft: "4px solid #17140F", font: "500 16px/1.4 Barlow, sans-serif" }}>
        We can&apos;t find that page. The link may be mangled or out of date.
      </p>
      <Link
        href="/"
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 52, marginTop: 28, borderBottom: "2px solid #17140F", color: "#17140F", textDecoration: "none", font: "700 17px/1 var(--c)", letterSpacing: "0.1em", textTransform: "uppercase" }}
      >
        <span>Find your own football soul</span>
        <span aria-hidden="true">→</span>
      </Link>
    </main>
  );
}
