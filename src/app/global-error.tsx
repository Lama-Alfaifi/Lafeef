"use client";


export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ar" dir="rtl">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, background: "#f6f1e7", color: "#0c2623" }}>
        <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
          <div style={{ maxWidth: 420 }}>
            <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>لفيف غير متاح مؤقتاً</h1>
            <p style={{ color: "#43534f", margin: "0 0 20px" }}>صار خطأ أثناء تحميل التطبيق. حاول مرة ثانية.</p>
            <h2 dir="ltr" lang="en" style={{ fontSize: 16, margin: "0 0 4px", fontWeight: 600 }}>Lafeef is temporarily unavailable</h2>
            <p dir="ltr" lang="en" style={{ color: "#43534f", margin: "0 0 20px", fontSize: 14 }}>Something went wrong while loading the application. Please try again.</p>
            <button onClick={reset} style={{ background: "#14524c", color: "white", border: 0, borderRadius: 10, padding: "10px 18px", fontSize: 14, cursor: "pointer" }}>حاول مرة ثانية · Try again</button>
          </div>
        </main>
      </body>
    </html>
  );
}