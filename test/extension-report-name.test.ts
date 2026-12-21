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
