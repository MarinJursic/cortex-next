type PreviewModality = "text" | "audio" | "video" | null | undefined;

export function normalizePreviewUrl(
  url: string | null | undefined,
  modality: PreviewModality,
) {
  if (!url) {
    return null;
  }
  if (modality !== "video") {
    return url;
  }

  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname;
    if (
      parsed.hostname !== "res.cloudinary.com" ||
      !pathname.includes("/video/upload/") ||
      pathname.includes("/video/upload/f_mp4/") ||
      !pathname.toLowerCase().endsWith(".ogv")
    ) {
      return url;
    }

    parsed.pathname = pathname.replace("/video/upload/", "/video/upload/f_mp4/");
    return parsed.toString();
  } catch {
    return url;
  }
}
