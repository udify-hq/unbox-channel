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

test("Vietnamese filler words never become topic keywords", () => {
  const filler = [
    "Tại sao mình không làm được những điều này",
    "Người ta làm gì khi không có ai",
    "Mình đã làm lại từ đầu như thế nào",
    "Những người mình gặp lúc khó khăn",
    "Sao mình lại không nói ra được",
    "Làm sao để người khác hiểu mình",
    "Có những lúc mình không biết làm gì",
    "Người của những ngày cũ",
    "Mình không làm lại được nữa",
    "Những người làm mình nhớ mãi",
    "Lúc người ta không còn làm gì",
    "Sao những người đó lại làm vậy",
  ];
  const snap: ChannelSnapshot = {
    channel: { id: "UCfictionalfillerwords0001", title: "Fictional Filler" },
    source: "file",
    videos: filler.map((title, i) => ({ id: `fictfil${String(i).padStart(4, "0")}`, title, durationSeconds: 900, views: 1000 + i })),
  };
  const keywords = topicGroups(snap, { ratios: new Map() }).groups.flatMap((g) => g.keywords);
  for (const word of ["không", "mình", "minh", "người", "làm", "của", "những", "lại", "lúc", "sao"]) {
    assert.ok(!keywords.includes(word), `"${word}" is a filler word, got ${keywords.join(", ")}`);
  }
});

test("a Vietnamese subject gets Vietnamese title templates, an English one keeps English", async () => {
  const { traitTitle } = await import("../src/signals/next-video-blueprint.ts");
  assert.equal(traitTitle("colon-or-dash", "sống gọn nhẹ xanh"), "Sống gọn nhẹ xanh: từ bước đầu tiên");
  assert.equal(traitTitle("question", "sống gọn nhẹ xanh"), "Điều gì thay đổi ở sống gọn nhẹ xanh?");
  assert.equal(traitTitle("colon-or-dash", "kettle care"), "kettle care, from the first step");
  assert.equal(traitTitle("colon-or-dash", "haveasip", true), "Haveasip: từ bước đầu tiên", "a Vietnamese channel's plain-letter subject");
});

test("a mostly Vietnamese channel counts as Vietnamese for title drafts; one Vietnamese title on an English channel does not", async () => {
  const { vietnameseChannel } = await import("../src/signals/next-video-blueprint.ts");
  const { teardownChannel } = await import("../src/teardown.ts");
  const make = (list: string[]) =>
    teardownChannel({
      channel: { id: "UCfictionallanguage000001", title: "Fictional Language" },
      source: "file",
      videos: list.map((title, i) => ({ id: `fictlng${String(i).padStart(4, "0")}`, title, durationSeconds: 900, views: 1000 + i })),
    });
  assert.equal(vietnameseChannel(make(titles)), true);
  const english = ["Kettle repair at dawn", "Fixing a lamp cord", "Bench grinder basics", "Ngủ trưa có cần thiết", "Old radio rescue"];
  assert.equal(vietnameseChannel(make(english)), false);
});
