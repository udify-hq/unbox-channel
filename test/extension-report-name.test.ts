// Fictional channel names only.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { reportFileBase } from "../extension/report-name.ts";

describe("download file names", () => {
  it("name the channel, the video or the compared channels", () => {
    assert.equal(reportFileBase({ channel: "@TidepoolAtlas" }), "unbox-tidepoolatlas");
    assert.equal(reportFileBase({ channel: "https://www.youtube.com/@Bến Cảng Nhỏ" }), "unbox-bến-cảng-nhỏ");
    assert.equal(reportFileBase({ channel: "@a, @b", compared: 2 }), "unbox-compare-a-vs-b");
    assert.equal(reportFileBase({ channel: "@a", video: "abcdefghijk" }), "unbox-video-abcdefghijk");
    assert.equal(reportFileBase({ channel: "" }), "unbox-breakdown");
  });
});

describe("API key wording in the extension", () => {
  it("points to Options instead of an environment variable, in both languages", async () => {
    const { forExtension } = await import("../src/report/unlock.ts");
    assert.equal(forExtension("Set YOUTUBE_API_KEY (free) to read exact dates."), "Add a free YouTube API key in Options to read exact dates.");
    assert.equal(forExtension("Đặt YOUTUBE_API_KEY (miễn phí) để đọc ngày chính xác."), "Thêm API key YouTube miễn phí trong Tùy chọn để đọc ngày chính xác.");
    assert.equal(forExtension("cannot be told apart. Set YOUTUBE_API_KEY to read exact dates."), "cannot be told apart. Add a YouTube API key in Options to read exact dates.");
    assert.doesNotMatch(forExtension("x Đặt YOUTUBE_API_KEY để đọc ngày chính xác"), /YOUTUBE_API_KEY/);
  });
});
