// Fictional Vietnamese titles only.
import assert from "node:assert/strict";
import { test } from "node:test";
import { largeTextVi } from "../src/report/wording.ts";
import { topicName } from "../src/signals/next-video-blueprint.ts";
import { topicGroups } from "../src/signals/topics.ts";
import type { ChannelSnapshot } from "../src/types.ts";

const titles = [
  "Đi bộ có chắc là khỏe | Sống Gọn - Nhẹ - Xanh EP2",
  "Ăn chay có chắc là tốt | Sống Gọn - Nhẹ - Xanh EP1",
  "Ngủ trưa có cần thiết | Sống Gọn - Nhẹ - Xanh EP3",
  "Uống nước có đủ chưa | Sống Gọn - Nhẹ - Xanh EP4",
  "Thành phố đêm nay",
  "Một ngày ở chợ",
  "Câu chuyện người lái đò",
  "Bến cảng lúc bình minh",
  "Phiên chợ nổi cuối tuần",
  "Chiếc xe đạp của ông",
  "Hàng cây trước cổng trường",
  "Mùa nước nổi miền Tây",
];
const snapshot: ChannelSnapshot = {
  channel: { id: "UCfictionalgonnhexanh0001", title: "Fictional Gọn Nhẹ" },
  source: "file",
  videos: titles.map((title, i) => ({ id: `fictgon${String(i).padStart(4, "0")}`, title, durationSeconds: 900, views: 1000 + i })),
};

test("a topic group is named by the run of title words its titles share, not by sorted keywords", () => {
  const group = topicGroups(snapshot, { ratios: new Map() }).groups.find((g) => g.keywords.includes("xanh"));
  assert.ok(group);
  assert.deepEqual(group.keywords, ["gọn", "nhẹ", "sống", "xanh"], "the keywords stay sorted for the id");
  assert.equal(group.phrase, "sống gọn nhẹ xanh");
  assert.equal(topicName(group), "sống gọn nhẹ xanh");
  assert.equal(topicName({ keywords: ["kettle"] }), "kettle");
});

test("the large-text count reads with the count first in Vietnamese", () => {
  assert.equal(largeTextVi(0, 15), "không ảnh thu nhỏ nào có chữ lớn (0 trên 15)");
  assert.equal(largeTextVi(6, 20), "6 trên 20 ảnh thu nhỏ có chữ lớn");
});
