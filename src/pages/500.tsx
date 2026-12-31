import Head from "next/head";

/*
 * What a visitor gets when a page with no cached copy cannot be rendered, mostly while
 * the database does not answer. The App Router has no page for that case, so this static
 * Pages Router page stands in. It is built once and cannot use the app's layout or CSS,
 * and the failed page is not cached: a reload asks again.
 */
export default function ServerErrorPage() {
  return (
    <>
      <Head>
        <title>Tạm thời lỗi · BPM LoL</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{"body{margin:0;background:#0b0e17;color-scheme:dark}"}</style>
      </Head>
      <main
        lang="vi"
        style={{
          fontFamily: "system-ui, sans-serif",
          color: "#eef1f8",
          maxWidth: "28rem",
          margin: "0 auto",
          padding: "20vh 1.5rem",
          textAlign: "center",
        }}
      >
        <h1 style={{ fontSize: "1.5rem" }}>Chưa tải được trang này</h1>
        <p>Máy chủ đang không lấy được dữ liệu. Bạn đợi một chút rồi thử lại.</p>
        <p style={{ display: "flex", gap: "1.5rem", justifyContent: "center" }}>
          {/* An empty address is the page being shown, so this loads it again. */}
          <a href="" style={{ color: "#c8ff3d", padding: "0.75rem 0" }}>
            Thử lại
          </a>
          {/* A full load: this page belongs to another router than the home page. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" style={{ color: "#c8ff3d", padding: "0.75rem 0" }}>
            Về trang chủ
          </a>
        </p>
      </main>
    </>
  );
}
