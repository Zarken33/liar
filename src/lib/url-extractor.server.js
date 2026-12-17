// Server-only helper to safely resolve public metadata, captions, thumbnails,
// and embed/playback URLs for Instagram, YouTube, TikTok, Vimeo, and direct video links.

function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function fetchThumbnailDataUrl(imageUrl) {
  if (!imageUrl) return "";
  try {
    const res = await fetchWithTimeout(
      imageUrl,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        },
      },
      6000,
    );
    if (!res.ok) return "";
    const contentType = res.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) return "";
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > 350_000) return "";
    return `data:${contentType.split(";")[0]};base64,${arrayBufferToBase64(buf)}`;
  } catch {
    return "";
  }
}

async function checkInstagramEmbedPlayable(embedUrl) {
  try {
    const res = await fetchWithTimeout(
      embedUrl,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        },
      },
      5000,
    );
    if (!res.ok) return false;
    const html = await res.text();
    if (/may be broken|may have been removed|EmbedBroken/i.test(html)) return false;
    return /EmbeddedMediaImage|WatchOnInstagram|video_url/i.test(html);
  } catch {
    return false;
  }
}

function decodeHtmlEntities(str = "") {
  return String(str)
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#0?39;|&#x27;/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .trim();
}

function isBlockedHost(hostname = "") {
  const h = hostname.toLowerCase();
  if (!h || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  if (h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) return true;
  return false;
}

// Fast linear-time <meta> scanner (no regex backtracking on large HTML pages)
function extractMeta(html, attrName, attrVal) {
  const headSlice = html.slice(0, 120000);
  const target = attrVal.toLowerCase();
  const attrRe = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i");
  const contentRe = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
  const metaTags = headSlice.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaTags) {
    const m = tag.match(attrRe);
    const val = (m?.[1] ?? m?.[2] ?? "").toLowerCase();
    if (val === target) {
      const c = tag.match(contentRe);
      if (c) return decodeHtmlEntities(c[1] ?? c[2] ?? "");
    }
  }
  return "";
}

function parseYouTubeId(urlObj) {
  const host = urlObj.hostname.toLowerCase();
  if (host.includes("youtu.be")) {
    return urlObj.pathname.replace(/^\//, "").split("/")[0] || "";
  }
  if (host.includes("youtube.com")) {
    if (urlObj.searchParams.get("v")) return urlObj.searchParams.get("v");
    const shorts = urlObj.pathname.match(/\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{6,})/);
    if (shorts) return shorts[1];
  }
  return "";
}

function parseInstagramCode(urlObj) {
  const m = urlObj.pathname.match(/\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
  if (!m) return null;
  const kind = m[1].toLowerCase() === "reels" ? "reel" : m[1].toLowerCase();
  return { kind, code: m[2] };
}

function parseTikTokId(urlObj) {
  const m = urlObj.pathname.match(/\/video\/(\d+)/i);
  return m ? m[1] : "";
}

export async function extractVideoLinkMetadata(rawUrl) {
  let urlObj;
  try {
    urlObj = new URL(rawUrl.trim());
  } catch {
    throw new Error("Invalid URL format. Please enter a valid http(s) video link.");
  }

  if (urlObj.protocol !== "http:" && urlObj.protocol !== "https:") {
    throw new Error("Only http and https URLs are supported.");
  }
  if (isBlockedHost(urlObj.hostname)) {
    throw new Error("Private or local network URLs are not allowed.");
  }

  const cleanUrl = urlObj.toString();
  const host = urlObj.hostname.toLowerCase();
  const isDirectVideo = /\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i.test(urlObj.pathname);

  if (isDirectVideo) {
    const fileName = decodeURIComponent(urlObj.pathname.split("/").pop() || "Web Video");
    return {
      source_url: cleanUrl,
      platform: "direct_video",
      title: fileName,
      author: urlObj.hostname,
      caption: "",
      thumbnail_url: "",
      thumbnail_data_url: "",
      embed_url: "",
      embed_playable: false,
      direct_video_url: cleanUrl,
      metadata_note: "Direct playable video stream detected — supports live 68-point motion-capture overlay.",
    };
  }

  // 1. YouTube
  const ytId = parseYouTubeId(urlObj);
  if (ytId) {
    let title = `YouTube Video (${ytId})`;
    let author = "YouTube Creator";
    let caption = "";
    const thumbnailUrl = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;

    try {
      const oembedRes = await fetchWithTimeout(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ytId}`)}&format=json`,
      );
      if (oembedRes.ok) {
        const o = await oembedRes.json();
        if (o?.title) title = String(o.title);
        if (o?.author_name) author = String(o.author_name);
      }
    } catch {
      // continue
    }

    try {
      const pageRes = await fetchWithTimeout(`https://www.youtube.com/watch?v=${ytId}`, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
      });
      if (pageRes.ok) {
        const html = await pageRes.text();
        const desc =
          extractMeta(html, "property", "og:description") ||
          extractMeta(html, "name", "description");
        const shortDescMatch = html.match(/"shortDescription":"((?:\\.|[^"\\])*)"/);
        let fullDesc = desc;
        if (shortDescMatch) {
          try {
            fullDesc = JSON.parse(`"${shortDescMatch[1]}"`);
          } catch {
            // fallback
          }
        }
        caption = String(fullDesc || "").slice(0, 3500);
      }
    } catch {
      // ignore
    }

    return {
      source_url: cleanUrl,
      platform: "youtube",
      title,
      author,
      caption,
      thumbnail_url: thumbnailUrl,
      thumbnail_data_url: "",
      embed_url: `https://www.youtube.com/embed/${ytId}?autoplay=0&rel=0`,
      embed_playable: true,
      direct_video_url: "",
      metadata_note: `YouTube video resolved (${author}).`,
    };
  }

  // 2. Instagram Reel / Post
  const ig = parseInstagramCode(urlObj);
  if (host.includes("instagram.com") && ig) {
    const canonical = `https://www.instagram.com/${ig.kind}/${ig.code}/`;
    const embedUrl = `https://www.instagram.com/${ig.kind}/${ig.code}/embed/captioned/`;
    let title = `Instagram ${ig.kind.toUpperCase()} (${ig.code})`;
    let author = "Instagram Creator";
    let caption = "";
    let thumbnailUrl = "";
    let directVideoUrl = "";

    const [pageResult, embedPlayable] = await Promise.all([
      fetchWithTimeout(canonical, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
          "Accept-Language": "en-US,en;q=0.9",
        },
        redirect: "follow",
      }).catch(() => null),
      checkInstagramEmbedPlayable(embedUrl),
    ]);

    if (pageResult && pageResult.ok) {
      const html = await pageResult.text();
      const ogTitle = extractMeta(html, "property", "og:title");
      const ogDesc = extractMeta(html, "property", "og:description") || extractMeta(html, "name", "description");
      const ogImg = extractMeta(html, "property", "og:image");
      const ogVid =
        extractMeta(html, "property", "og:video:secure_url") ||
        extractMeta(html, "property", "og:video");

      if (ogImg) thumbnailUrl = ogImg;
      if (ogVid) directVideoUrl = ogVid;

      const authorMatch = ogTitle.match(/^(.+?)\s+on Instagram:/i);
      if (authorMatch) author = authorMatch[1].trim();
      const handleMatch = ogDesc.match(/-\s+([A-Za-z0-9._]+)\s+on\s+([A-Za-z]+\s+\d+,\s+\d{4}):/i);
      if (handleMatch && author === "Instagram Creator") {
        author = `@${handleMatch[1]}`;
      }

      const quotedFromTitle = ogTitle.match(/:\s*"([\s\S]*)"$/);
      const quotedFromDesc = ogDesc.match(/:\s*"([\s\S]*)"\.?$/);
      const extractedCaption = (quotedFromDesc?.[1] || quotedFromTitle?.[1] || ogDesc || ogTitle || "").trim();

      caption = extractedCaption.slice(0, 4000);
      const firstLine = extractedCaption.split(/\r?\n/)[0]?.trim() || "";
      title = firstLine
        ? `${author}: ${firstLine.slice(0, 72)}${firstLine.length > 72 ? "…" : ""}`
        : `${author} — Instagram ${ig.kind.toUpperCase()}`;
    }

    // Proxy the cover JPEG as a base64 data URL when inline IG embed is blocked by Meta
    const thumbnailDataUrl = !embedPlayable && thumbnailUrl ? await fetchThumbnailDataUrl(thumbnailUrl) : "";

    return {
      source_url: cleanUrl,
      platform: "instagram",
      title,
      author,
      caption,
      thumbnail_url: thumbnailUrl,
      thumbnail_data_url: thumbnailDataUrl,
      embed_url: embedPlayable ? embedUrl : "",
      embed_playable: embedPlayable,
      direct_video_url: directVideoUrl,
      metadata_note: embedPlayable
        ? `Instagram ${ig.kind} resolved (${author}) with live embed.`
        : `Instagram disabled inline iframe embedding on this ${ig.kind}; displaying proxied cover frame & full live claim analysis.`,
    };
  }

  // 3. TikTok / Vimeo / General Web Video
  const tiktokId = host.includes("tiktok.com") ? parseTikTokId(urlObj) : "";
  const platform = host.includes("tiktok.com")
    ? "tiktok"
    : host.includes("vimeo.com")
      ? "vimeo"
      : host.includes("x.com") || host.includes("twitter.com")
        ? "x"
        : "web";

  let title = `${urlObj.hostname} Video`;
  let author = urlObj.hostname;
  let caption = "";
  let thumbnailUrl = "";
  let directVideoUrl = "";
  let embedUrl = tiktokId ? `https://www.tiktok.com/embed/v2/${tiktokId}` : "";

  try {
    const res = await fetchWithTimeout(cleanUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
    });
    if (res.ok) {
      const html = await res.text();
      const ogTitle = extractMeta(html, "property", "og:title") || extractMeta(html, "name", "twitter:title");
      const ogDesc =
        extractMeta(html, "property", "og:description") ||
        extractMeta(html, "name", "twitter:description") ||
        extractMeta(html, "name", "description");
      const ogImg = extractMeta(html, "property", "og:image") || extractMeta(html, "name", "twitter:image");
      const ogVid =
        extractMeta(html, "property", "og:video:secure_url") ||
        extractMeta(html, "property", "og:video");
      const htmlTitle = html.slice(0, 60000).match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];

      if (ogTitle || htmlTitle) title = decodeHtmlEntities(ogTitle || htmlTitle).slice(0, 110);
      if (ogDesc) caption = ogDesc.slice(0, 4000);
      if (ogImg) thumbnailUrl = ogImg;
      if (ogVid && /\.(mp4|webm|mov)(\?.*)?$/i.test(ogVid)) directVideoUrl = ogVid;
      if (ogVid && !embedUrl && !directVideoUrl) embedUrl = ogVid;
    }
  } catch {
    // proceed with URL-level web search context
  }

  const thumbnailDataUrl = !embedUrl && !directVideoUrl && thumbnailUrl ? await fetchThumbnailDataUrl(thumbnailUrl) : "";

  return {
    source_url: cleanUrl,
    platform,
    title,
    author,
    caption,
    thumbnail_url: thumbnailUrl,
    thumbnail_data_url: thumbnailDataUrl,
    embed_url: embedUrl,
    embed_playable: Boolean(embedUrl),
    direct_video_url: directVideoUrl,
    metadata_note: caption
      ? `Resolved ${platform.toUpperCase()} metadata (${caption.length} chars).`
      : `Resolved ${platform.toUpperCase()} link for live web verification.`,
  };
}
