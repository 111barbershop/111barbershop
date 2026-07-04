import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type GraphMediaItem = {
  id: string;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM" | string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  caption?: string;
};

type GraphMediaResponse = {
  data?: GraphMediaItem[];
};

type InstagramMediaOutput = {
  id: string;
  mediaUrl: string;
  permalink: string;
  caption?: string;
};

function parseLimit(raw: string | null): number {
  const numeric = Number(raw);
  if (!Number.isFinite(numeric)) {
    return 30;
  }
  return Math.max(3, Math.min(60, Math.floor(numeric)));
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const limit = parseLimit(url.searchParams.get("limit"));

  const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim() ?? "";
  const userId = process.env.INSTAGRAM_USER_ID?.trim() ?? "";
  if (!accessToken) {
    return NextResponse.json(
      { items: [] as InstagramMediaOutput[] },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } },
    );
  }

  const endpoint = userId
    ? `https://graph.instagram.com/${encodeURIComponent(userId)}/media`
    : "https://graph.instagram.com/me/media";
  const params = new URLSearchParams({
    fields: "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp",
    access_token: accessToken,
    limit: String(limit),
  });

  try {
    const response = await fetch(`${endpoint}?${params.toString()}`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return NextResponse.json(
        { items: [] as InstagramMediaOutput[] },
        { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" } },
      );
    }

    const data = (await response.json()) as GraphMediaResponse;
    const items = (data.data ?? []).reduce<InstagramMediaOutput[]>((acc, item) => {
        const mediaUrl = item.media_url || item.thumbnail_url;
        if (!mediaUrl || !item.permalink) {
          return acc;
        }
        if (!["IMAGE", "VIDEO", "CAROUSEL_ALBUM"].includes(item.media_type)) {
          return acc;
        }
        acc.push({
          id: item.id,
          mediaUrl,
          permalink: item.permalink,
          caption: item.caption,
        });
        return acc;
      }, []);

    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } },
    );
  } catch {
    return NextResponse.json(
      { items: [] as InstagramMediaOutput[] },
      { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" } },
    );
  }
}
