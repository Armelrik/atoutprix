import "server-only";
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const shareSize = { width: 1200, height: 630 };
/** Aperçu des liens partagés (WhatsApp, Facebook…) : jamais de prix. */
export async function shareImage({
  title,
  accent,
  details,
}: {
  title: string;
  accent?: string;
  details: string;
}) {
  const logo = await readFile(
    join(process.cwd(), "public/brand/atoutprix-original.png"),
    "base64",
  );
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#0b4a44",
        color: "white",
        padding: "64px 72px",
      }}
    >
      <div
        style={{
          display: "flex",
          background: "white",
          borderRadius: 20,
          padding: "4px 16px",
          alignSelf: "flex-start",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`data:image/png;base64,${logo}`}
          width={300}
          height={120}
          alt=""
        />
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          fontSize: title.length > 45 ? 58 : 72,
          lineHeight: 1.15,
        }}
      >
        <div style={{ display: "flex" }}>{title}</div>
        {accent && (
          <div style={{ display: "flex", color: "#5eead4" }}>{accent}</div>
        )}
      </div>
      <div style={{ display: "flex", fontSize: 32, color: "#cfe5e0" }}>
        {details}
      </div>
    </div>,
    {
      ...shareSize,
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    },
  );
}
