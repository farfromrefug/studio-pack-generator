import { assertEquals, assertThrows } from "@std/assert";
import { buildFrameArgs, buildYtDlpArgs, normalizeYoutubeUrl, youtubeFolderName } from "./youtube.ts";

Deno.test("normalizeYoutubeUrl : a video of a playlist is the playlist", () => {
  assertEquals(
    normalizeYoutubeUrl(
      "https://www.youtube.com/watch?v=qCG5fkOXs-8&list=PLDBKGEFONgtQbGYUZCvDZtUK-Dzed1aVo&pp=mAUB",
    ),
    "https://www.youtube.com/playlist?list=PLDBKGEFONgtQbGYUZCvDZtUK-Dzed1aVo",
  );
});

Deno.test("normalizeYoutubeUrl : single video and short url are kept", () => {
  assertEquals(
    normalizeYoutubeUrl("https://youtu.be/qCG5fkOXs-8"),
    "https://youtu.be/qCG5fkOXs-8",
  );
});

Deno.test("normalizeYoutubeUrl : only YouTube urls", () => {
  assertThrows(() => normalizeYoutubeUrl("https://example.com/watch?v=a"));
  assertThrows(() => normalizeYoutubeUrl("not a url"));
});

Deno.test("youtubeFolderName", () => {
  assertEquals(
    youtubeFolderName("https://www.youtube.com/playlist?list=PL_a-b"),
    "youtube-PL_a-b",
  );
  assertEquals(youtubeFolderName("https://youtu.be/qCG5fkOXs-8"), "youtube-qCG5fkOXs-8");
  assertEquals(
    youtubeFolderName("https://www.youtube.com/watch?v=qCG5fkOXs-8"),
    "youtube-qCG5fkOXs-8",
  );
});

Deno.test("buildYtDlpArgs", () => {
  const args = buildYtDlpArgs("URL", "/out", { rssMinDuration: 0 });
  assertEquals(args.slice(-5), ["-o", "%(id)s.%(ext)s", "-P", "/out", "URL"]);
  assertEquals(args.includes("--match-filters"), false);
  const filtered = buildYtDlpArgs("URL", "/out", { rssMinDuration: 180 }, "/ff");
  assertEquals(filtered[filtered.indexOf("--match-filters") + 1], "duration>=180");
  assertEquals(filtered[filtered.indexOf("--ffmpeg-location") + 1], "/ff");
});

Deno.test("buildFrameArgs : first video of the playlist, first seconds only", () => {
  const args = buildFrameArgs("https://www.youtube.com/playlist?list=PL1", "/out");
  assertEquals(args.slice(0, 2), ["--playlist-items", "1"]);
  assertEquals(args[args.indexOf("--download-sections") + 1], "*0-2");
  assertEquals(args.at(-1), "https://www.youtube.com/playlist?list=PL1");
});
