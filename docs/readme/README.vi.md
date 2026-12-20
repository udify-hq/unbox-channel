# Unbox: Channel Teardown

[English](../../README.md) · **Tiếng Việt**

[![npm version](https://img.shields.io/npm/v/unbox-channel?style=flat-square)](https://www.npmjs.com/package/unbox-channel) [![npm downloads](https://img.shields.io/npm/dm/unbox-channel?style=flat-square)](https://www.npmjs.com/package/unbox-channel) [![CI](https://img.shields.io/github/actions/workflow/status/udify-hq/unbox-channel/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/udify-hq/unbox-channel/actions/workflows/ci.yml) [![license](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](../../LICENSE) [![sister project: unslop-channel](https://img.shields.io/badge/sister_project-unslop--channel-8A2BE2?style=flat-square)](https://github.com/udify-hq/unslop-channel) [![unbox-channel MCP server – quality and maintenance score on Glama](https://glama.ai/mcp/servers/udify-hq/unbox-channel/badges/score.svg)](https://glama.ai/mcp/servers/udify-hq/unbox-channel)

**Học từ các kênh hàng đầu mà không trở thành bản sao.**

![Bản mẫu phần tóm tắt Unbox trong khung chat Claude, trên một kênh hư cấu: câu kết luận, bốn con số chính, ý tưởng video tiếp theo, nên học và không được chép, mỗi dòng kèm "thấy ở N trên M"](../../.github/assets/chat-summary.png)

<sub>Bản mẫu phần tóm tắt trong chat, trên một kênh hư cấu.</sub>

- **Điều lặp lại, và điều cần đổi.** Mỗi dòng nói nó được thấy bao nhiêu lần ("thấy ở 7 trên 10 video"), và điều bạn đổi để kênh của mình khác biệt.
- **So với mức thường ngày của chính kênh đó.** Lượt xem so với mức thường ngày được gắn nhãn "Unbox estimate · not YouTube data". Từ 3.0× trở lên, nhãn là "outperformer (provisional)".
- **Con số do mã tính.** Cùng một snapshot công khai cho cùng một kết quả. Mô hình ngôn ngữ có thể giải thích; nó không tạo ra con số.
- **Một báo cáo để đọc, hoặc để agent đọc.** Một tệp HTML gồm tiếng Anh và tiếng Việt. Trong bản 0.3.0, `teardown_channel` trả JSON của kênh, và `break_down_channel` trả phần tóm tắt trong chat và ghi tệp HTML cùng PNG thẻ chia sẻ mà không mở trình duyệt. `teardown_video` và `check_differentiation` có trên máy chủ MCP.

## Dùng thử

```bash
npx unbox-channel channel @somechannel
```

Cần Node 22 trở lên. Lệnh này đọc trang công khai và không cần khóa. Trong bản 0.3.0, lệnh mặc định là breakdown: `unbox-channel @somechannel`. Báo cáo HTML tự mở khi lần chạy xong. `channel` ở trên không mở trình duyệt. Các lệnh khác, cờ, câu lỗi và cách tính mỗi con số nằm trong [tài liệu tham chiếu](../reference.md) (tiếng Anh).

## Bạn nhận được gì

- **Một kênh, được mổ xẻ.** Video dài nhiều lượt xem nhất và mới nhất, dạng tiêu đề, nhóm chủ đề, độ dài, thumbnail, nhịp đăng và lần đăng dài đầu tiên. Kênh 1–2 video dài hiện Tín hiệu sớm và liệt kê từng video. Kênh 3–9 video dài hiện Tín hiệu sớm và so mỗi video với mức đứng giữa của các video còn lại. Kênh từ 10 video dài và dưới 20 video đủ điều kiện hiện Mẫu nhỏ. Kênh có ít nhất 20 video đủ điều kiện giữ cách so chặt hơn. Báo cáo gọi tên kênh, kèm `@handle` khi kênh có, và gắn liên kết tên đó tới YouTube. Tối đa 5 kênh cạnh nhau. Khi so từ 2 kênh, mục Khoảng trống cơ hội nêu chủ đề kênh kia đã làm mà kênh đầu chưa có, khác biệt về độ dài và nhịp đăng so với kênh có video nổi bật, và góc tiêu đề gặp nhiều hơn ở video nổi bật của kênh kia. Thiếu số đo thì không thêm dòng. Độ dài nói khoảng mà phần lớn video nằm trong. Mốc thời gian của breakdown in theo đồng hồ. Khi các video mới nhất có ít lượt xem hơn hẳn video đứng đầu, một câu nêu các số đó. Lần chạy sau của cùng một kênh so với bản lưu gọn trên máy và, gần đầu báo cáo, nêu thay đổi từ lần chạy trước. Lần chạy đầu không hiện mục này.
- **Công thức kéo view, và khuôn mẫu kênh.** `breakdown` đọc transcript của các video đã chọn, rồi khung hình xem trước storyboard công khai của chúng trừ khi lần đi đó dừng vì bị từ chối, và in Công thức kéo view và Khuôn mẫu & dấu ấn kênh. Mỗi dòng có một số đếm. Mức lặp lại vẫn provisional cho đến khi hiệu chỉnh. Sửa ngày 2026-12-19.
- **Một video.** `video` đo hook, cấu trúc, nhịp độ, và phong cách hình ảnh từ khung hình xem trước công khai: nhịp dựng, loại cảnh quay, khung hình, chữ trên màn hình và màu sắc.
- **Tiêu đề nháp của bạn.** `diff` kiểm tra tiêu đề với các bản phân tích đã lưu. Chỉ tiêu đề. Lệnh không đọc YouTube, và không viết hướng.
- **Ý tưởng video tiếp theo.** `breakdown` in tối đa 3 hướng từ những dòng đã đo. Khi không có câu của người gọi, mã tự viết hướng đi. Báo cáo HTML hiện mục này ở cột thứ ba. Mọi mục thu gọn mở sẵn. Sửa ngày 2026-12-19.
- **Bản thiết kế video tiếp theo.** Mỗi ý có thêm 3 tiêu đề nháp từ mẫu tiêu đề đã đo, hướng mở đầu 30 giây khi đã so mở đầu, độ dài mục tiêu khi đã đo khoảng độ dài, và bốn prompt sản xuất. Số chưa đo thì bỏ qua. HTML và tiện ích chép được tiêu đề hoặc prompt. Đây là việc cho từng video, không phải lộ trình cả kênh.
- **Dựng bản thiết kế kênh A→Z.** Sau khi phân tích kênh, tab 2 là kế hoạch mở kênh: định vị, hệ sản xuất, chuỗi tối đa 10 video, và một prompt. Mỗi dòng dùng số đã đo. Số chưa đo thì bỏ qua. HTML và tiện ích chép được prompt.
- **Kênh của bạn cạnh kênh tham chiếu.** Trong bản 0.3.0, `breakdown --mine <snapshot.json>` thêm kênh của bạn thành một cột cạnh kênh tham chiếu. Lệnh nhận một tệp snapshot và không lấy kênh trực tiếp. `channel` từ chối `--mine`. Breakdown là lệnh mặc định trong bản 0.3.0.
- **Người xem nói gì.** `channel` in Góc nhìn người xem sau phần video top so với phần còn lại: câu hỏi nhiều nhất, chủ đề người xem đòi làm, điều người xem khen, và chỗ người xem chê hoặc góp ý. Một câu hỏi lặp lại có thể thành ý tưởng video tiếp theo đầu tiên. Bình luận là điều một số người xem đã viết, không phải cả khán giả. Kênh ít bình luận hoặc đã tắt bình luận không bịa ra nhận xét. Các mức cắt mới vẫn provisional cho đến khi hiệu chỉnh.

- **DNA kênh.** Báo cáo HTML, Markdown, phần tóm tắt trong chat và tiện ích mở rộng đặt thẻ DNA kênh ở đầu: mẫu tiêu đề lặp lại nhiều nhất, độ dài vàng, video nổi bật, nhịp đăng, và ghi chú tụt view khi ghi chú đó có. Mục chưa đo được thì bỏ qua. Thẻ HTML có thể sao chép tóm tắt, tải ảnh PNG vẽ ngay trên trang, và mở liên kết chia sẻ lên X, Facebook và LinkedIn. Các nút đó ở trên trang và không gọi mạng.
- **Mở đầu video.** Khi breakdown có transcript đọc được, báo cáo so phần mở đầu của video nhiều lượt xem hơn với video ít lượt xem hơn: 2 hoặc 3 câu đầu trong 30 giây đầu, tiêu đề, lượt xem, và một câu nêu khác biệt mà mã đo được. Từ 6 transcript trở lên thì so 3 với 3. Từ 2 đến 5 thì nhóm nhỏ hơn và ghi đúng số lượng. Dưới 2 thì bỏ mục này.

`channel` lưu một báo cáo HTML trong thư mục cache và in đường dẫn. `share` vẽ một thẻ từ báo cáo gần nhất, về điều bạn học được. Thẻ không hiện lượt xem hay tỷ lệ.

**Tình trạng: bản 0.4.0, phát hành sớm.** Đây là phần đã nằm trên main sau 0.3.0: câu chữ dễ đọc, báo cáo tiếng Việt đầy đủ, chế độ ít video, và tiêu đề dẫn bằng một phát hiện. Sau đó, báo cáo dùng Công thức kéo view, Khuôn mẫu & dấu ấn kênh, và Ý tưởng video tiếp theo, và mọi mục thu gọn mở sẵn. Chân trang ghi Làm bằng Unbox 0.4.0. Lần hiệu chỉnh đầu trên 5 kênh thật giữ nguyên các ngưỡng. Issue #17 chưa xong. Dấu "provisional" vẫn giữ. Các lệnh nằm trong [tài liệu tham chiếu](../reference.md#status) (tiếng Anh) và trong [ROADMAP.md](../../ROADMAP.md).

**Dự án anh em:** [Unslop: AI Channel Check](https://github.com/udify-hq/unslop-channel) kiểm tra kênh của chính bạn theo chính sách của YouTube về nội dung lặp lại và dùng lại, trước khi bạn đăng. Dùng Unbox để học từ kênh khác, và Unslop để chắc rằng kênh của bạn không bị lặp lại.

## Vì sao bạn có thể tin con số

- Mọi con số đều do mã tính từ dữ liệu công khai. Mô hình ngôn ngữ có thể giải thích một kết quả; nó không bao giờ tạo ra con số.
- Cùng một đầu vào cho cùng một đầu ra.
- Kết quả mô tả điểm chung giữa các video ("thấy ở N trên M"), không bao giờ nói điều gì gây ra lượt xem. Không có điểm viral, không dự đoán lượt xem hay doanh thu.
- Khi chưa hiệu chỉnh trên kênh thật, mọi nhãn (ví dụ "outperformer" ở mức 3× mức thường ngày) đều ghi "provisional" (tạm thời).
- Khi dưới mức dữ liệu tối thiểu, phần đó ghi "Not measured" (không đo được), kèm lý do.
- Những con số so sánh một video với mức thường ngày của kênh được gắn nhãn "Unbox estimate · not YouTube data" (ước tính của Unbox, không phải dữ liệu YouTube).

## Dùng từ agent của bạn

Trong bản 0.3.0, `unbox-channel mcp` có năm công cụ: `break_down_channel`, `teardown_channel`, `explain_signal`, `teardown_video` và `check_differentiation`. `teardown_channel` ghi một bản lưu gọn trên máy của mỗi kênh. `break_down_channel` trả phần tóm tắt tiếng Anh cố định trong chat, và ghi báo cáo HTML cùng PNG thẻ chia sẻ mà không mở trình duyệt. Con số chính thứ tư của phần tóm tắt là transcript đã đọc (`N of M`, "transcripts read for the breakdown"), hoặc "transcripts read not measured" khi chưa đọc transcript nào. Cùng phần tóm tắt đó là `--format chat` trên breakdown. `teardown_video` và `check_differentiation` trả cùng JSON với `video --json` và `diff --json`. Phần này có trong bản 0.3.0. Giới hạn nằm trong [tài liệu tham chiếu](../reference.md#agent-tools) (tiếng Anh).

Plugin Claude Code cài các skill và máy chủ:

```text
/plugin marketplace add udify-hq/unbox-channel
/plugin install unbox-channel@unbox
```

Plugin khởi động máy chủ bằng `npx -y github:udify-hq/unbox-channel mcp`. Lệnh đó cài nhánh mặc định, nơi có lệnh `mcp`. Bản 0.3.0 có lệnh `mcp`. Bản phát hành này giữ nguyên dòng khởi động đó và không ghim `unbox-channel@0.3.0`. Xem [ROADMAP.md](../../ROADMAP.md).

![Báo cáo Unbox mẫu cho một kênh hư cấu, Volt Bench Repairs: một câu kết luận, bốn con số chính, lượt xem từng video so với mức thường ngày của kênh với ba video nổi bật màu hồng đậm, và ba cột: Giữ lại, Thay đổi để khác biệt, Làm tiếp theo, mỗi dòng kèm "N trên 9" (ảnh bằng tiếng Anh)](../../.github/assets/report.png)

<sub>Bản mẫu báo cáo HTML, trên một kênh hư cấu.</sub>

## Dữ liệu của bạn

- Unbox chạy trên máy của bạn. Không cần tài khoản, không có telemetry.
- Nó đọc các trang YouTube công khai (`www.youtube.com`), và chỉ đọc YouTube Data API (`www.googleapis.com`) khi có đặt `YOUTUBE_API_KEY`. Nó cũng đọc ảnh thumbnail công khai và khung hình xem trước storyboard của mỗi video (`i.ytimg.com`) để đo chúng. Trong bản 0.3.0, một lần chạy `channel` trực tiếp còn đọc trang bình luận đầu tiên của mỗi video đã đo có trên snapshot. `--from` không lấy bình luận.
- Nó lưu đệm danh sách video công khai, và transcript đọc từ các trang video công khai, trên máy bạn tối đa 7 ngày (đặt `UNBOX_CACHE_DIR` để đổi chỗ lưu). Lần chạy sau của cùng một kênh còn giữ một bản lưu gọn của kênh đó trong cùng bộ nhớ đệm, để lần sau nêu được thay đổi. Ảnh thumbnail cũng được giữ trong bộ nhớ đệm đó trong 7 ngày và không bao giờ rời khỏi máy bạn; chỉ những con số đo từ chúng mới vào báo cáo. Sheet storyboard từ `i.ytimg.com` được giữ trong cache khung hình trên máy trong 7 ngày, và chỉ những con số và nhãn mới vào báo cáo. Bình luận từ lần chạy `channel` trực tiếp ở trong cache trên máy. Báo cáo hiện câu trọn vẹn của mỗi bình luận mang chủ đề đó. Sửa ngày 2026-12-16: không còn mức tối đa 2 đoạn trích và không còn mức tối đa 10 từ liên tiếp, kể cả đoạn mô tả. Không có tên tác giả. Một @handle hoặc URL kênh của một người trong câu được hiện là "@…". Tên chủ đề vẫn từ 1 đến 10 từ. Bộ nhớ đệm không bao giờ rời khỏi máy bạn, và báo cáo không bao giờ chứa hình ảnh.
- Nó không bao giờ tải video hay âm thanh, không bao giờ đăng nhập, và dừng ngay ở lần đầu tiên YouTube từ chối.

Đọc trang công khai ngoài API chính thức là một rủi ro mà chúng tôi chấp nhận và nói rõ.

## Những gì nó sẽ không làm

- Dự đoán lượt xem, khả năng lan truyền hay doanh thu.
- Giúp bạn bắt chước một kênh khác, hay chép lại kịch bản của nhà sáng tạo khác. Nó chỉ trích một câu ngắn làm bằng chứng (một câu, vài câu mỗi video, kèm mốc thời gian).
- Công bố bảng xếp hạng các kênh.
- Chấm điểm rủi ro chính sách cho kênh của nhà sáng tạo khác.
- Phân tích Shorts.

## Cách nó được xây dựng

TypeScript, Node 22 trở lên. Phần đọc trang công khai được chép từ [Unslop: AI Channel Check](https://github.com/udify-hq/unslop-channel), một công cụ anh em giúp kiểm tra kênh của chính bạn theo chính sách nội dung lặp lại của YouTube (xem [NOTICE](../../NOTICE)). Đóng góp: [CONTRIBUTING.md](../../CONTRIBUTING.md) và [AGENTS.md](../../AGENTS.md).

## Lộ trình

Kế hoạch theo thứ tự nằm trong [ROADMAP.md](../../ROADMAP.md), và các yêu cầu đằng sau nằm trong [docs/PRD.md](../PRD.md).

- [x] 0.1.0: lệnh `channel` (video dài nhiều lượt xem nhất và mới nhất, lượt xem so với mức thường ngày của kênh, được sắp xếp, chưa gắn nhãn)
- [x] 0.2.0: nhãn "outperformer (provisional)", so video top với phần còn lại (độ dài, dạng tiêu đề, nhóm chủ đề, thumbnail), báo cáo HTML và thẻ chia sẻ
- [x] 0.3.0: `explain` in cách mỗi con số được tính và các ngưỡng nó dùng
- [x] 0.3.0: nhiều kênh cạnh nhau (tối đa 5; từ hai kênh trở lên, một cột mỗi kênh và "thấy ở N trên M kênh")
- [x] 0.3.0: báo cáo HTML là một tệp tiếng Anh và tiếng Việt; `--lang en|vi` chọn ngôn ngữ được đánh dấu (mặc định `en`)
- [x] 0.3.0: nhịp đăng và lần đăng dài đầu tiên (10 video dài có ngày; hình nhịp đăng trong HTML không đổi)
- [x] 0.3.0: máy chủ MCP (`unbox-channel mcp`) với `teardown_channel` và `explain_signal`
- [x] 0.3.0: `breakdown --from` in danh sách đã chọn (tối đa 5 video dài nhiều lượt xem nhất trong 365 ngày gần đây và tối đa 5 video mới nhất, không lặp video id) cùng các nguồn transcript, rồi đọc những transcript đó và in phần giữ lại, thay đổi để khác biệt, và không được chép. `--confirm` thoát với mã 0 trước lần đọc. Mức sàn là 6 transcript đọc được, dù danh sách chọn dài bao nhiêu. Bước kiểm tra dùng chung cho câu trích dẫn bằng chứng đã có trên `main` sau #94. Sửa ngày 2026-12-16: câu trích dẫn là một câu trọn vẹn, không còn mức số nào, và chỉ dòng Keep mang câu đó. Dòng Keep mang câu đó. Mức lặp lại chỉ nằm trên dòng giữ lại và vẫn provisional. Lệnh mặc định và `break_down_channel` nằm ở mục một lệnh bên dưới
- [x] 0.2.0: Mổ xẻ kênh: dạng tiêu đề, nhóm chủ đề, độ dài
- [ ] Trích dẫn trong phần phân tích (bước kiểm tra dùng chung đã có trên `main` sau #94; các câu này vẫn để trống cho đến khi một caller gắn một câu), và tên series
- [x] 0.3.0: `unbox-channel video` đo hook, cấu trúc và nhịp độ của một video. Câu trích dẫn chỉ đến từ `selectQuotes`, theo nguyên tắc 8 đã sửa ngày 2026-12-16: một câu trọn vẹn. Câu trích dẫn là một câu trọn vẹn, không còn mức số nào. `teardown_video` có trên máy chủ MCP, và không có báo cáo HTML cho video. Tệp số đã lưu không chứa transcript, không chứa chữ trích dẫn và không chứa hình
- [x] 0.3.0: phong cách hình ảnh từ khung hình xem trước công khai (nhịp dựng, loại cảnh quay, khung hình, chữ trên màn hình, màu sắc). Sheet từ `i.ytimg.com` ở trong cache khung hình trên máy trong 7 ngày. Một báo cáo giữ số và nhãn, không giữ hình
- [x] 0.3.0: `unbox-channel diff` kiểm tra tiêu đề nháp với các bản phân tích đã lưu. Chỉ tiêu đề. Dòng phần trăm chỉ được in từ 70 trở lên, và ngưỡng đó ghi provisional cho đến khi hiệu chỉnh (#17). Lệnh không viết hướng. Lệnh không đọc YouTube. `check_differentiation` có trên máy chủ MCP. Bản phân tích đã lưu có `longFormTitles` và các đặc điểm tiêu đề đã báo. Tệp không có `longFormTitles` thoát với mã 2. Mười video đã chọn không phải phương án dự phòng
- [x] 0.3.0: `breakdown` in `## Next video ideas` sau phần không được chép. Tối đa 3 hướng: một chủ đề đã báo, một góc tiêu đề đã báo từ so sánh video top với phần còn lại của bản mổ kênh, hoặc một dòng giữ lại mà caller đánh dấu `hook: true`. Nếu không còn hướng nào trong ba loại đó, một dòng giữ lại ở mức lặp lại medium hoặc high có thể là ý tưởng. Một chủ đề hoặc một đặc điểm tiêu đề là đủ. Lệnh không viết câu hướng. Lệnh in `Direction: an agent writes this sentence. This command does not.` Dưới mức tối thiểu, câu bắt đầu bằng `No idea with enough evidence`. Khi so sánh top với phần còn lại chưa được đo, câu chưa đo được của phép so sánh đứng tiếp theo. Khi phép so sánh đã được đo mà không còn hướng nào, câu tiếp theo là `No topic or title trait is more common among top videos, and no keep line has recurrence medium or high.` Câu kết là `More channels, or the same breakdown with --more 10, would add evidence.` `--json` và tệp phân tích đã lưu có `nextVideoIdeas`. Báo cáo HTML chưa hiện mục này. Phần tóm tắt trong chat thì có, trong bản 0.3.0. CLI không nhận cờ cho keep flag hay dấu hook
- [x] 0.3.0: `breakdown --mine <snapshot.json>` thêm kênh của bạn thành một cột cạnh đúng một kênh tham chiếu mà `breakdown` đã in. Lệnh nhận một tệp JSON snapshot và không lấy kênh trực tiếp. Channel id, @handle, hoặc URL kênh hay URL video bị từ chối: `breakdown does not fetch --mine. Give a snapshot JSON file. A live fetch is a later command.` Mục là `## Your channel`, sau ý tưởng video tiếp theo. Dưới 5 video dài, lệnh in câu Not measured, bắt đầu bằng `Not measured: <count> long-form videos, 5 needed.`, và không có verdict. `--json` và tệp phân tích đã lưu có `mine`. `--confirm` thoát trước mục này. Lệnh không lấy transcript của người dùng và không truyền nhãn beat order. Openings và late turn vẫn là Not measured. Báo cáo HTML và phần tóm tắt trong chat không hiện cột này. `channel` từ chối `--mine`. Breakdown là lệnh mặc định trong bản 0.3.0. `explain mine` in cách cột này được tính
- [x] 0.3.0: `channel` từng in chủ đề bình luận. Sửa ngày 2026-12-19 (#215): mục in ra là `## Viewer insights`, sau `## Top videos vs the rest` và trước `## Limits`. Bốn nhóm: Khán giả đang hỏi gì nhiều nhất, Khán giả đang đòi làm chủ đề nào, Khán giả khen gì nhất, và Khán giả chê / góp ý gì. Một mục là lặp lại khi có từ 2 bình luận. Mỗi mục hiện tối đa 2 câu mẫu. Không có tên tác giả. Một @handle hoặc URL kênh của một người trong câu được hiện là "@…". Lần chạy `channel` trực tiếp đọc trang bình luận đầu tiên của mỗi video dài. Breakdown trực tiếp và extension vẫn đọc bình luận trên các video đã chọn. `--from` không lấy bình luận. Bình luận đã tắt, chưa đọc bình luận, hoặc không có nhóm nào đủ 2 bình luận thì mục nói một câu, không bịa nhận xét. Phép so từ khóa vẫn nằm trên JSON với tên `commentThemes`. Một câu hỏi lặp lại có thể là ý tưởng video tiếp theo đầu tiên. Các mức cắt mới vẫn provisional cho đến khi hiệu chỉnh.
- [x] 0.3.0: lệnh mặc định là breakdown (`unbox-channel @somechannel`, hoặc `breakdown` với một kênh hoặc một `--from`). Báo cáo HTML tự mở khi lần chạy xong. `channel` không mở trình duyệt. `setup` kiểm tra máy và không liên hệ YouTube. `break_down_channel` trả phần tóm tắt trong chat, ghi tệp HTML cùng PNG thẻ chia sẻ, và không mở trình duyệt. Phần này có trong bản 0.3.0
- [x] 0.3.0: skill `channel-breakdown` và `video-teardown` (chỉ diễn đạt kết quả; không tạo ra con số), và plugin Claude Code cài chúng cùng máy chủ MCP. `channel-breakdown` gọi `break_down_channel` và trả phần tóm tắt nguyên văn
- [x] 0.3.0: phần tóm tắt cố định trong chat. `--format chat` trên breakdown mặc định và trên lệnh `breakdown` in nó ra stdout. Giá trị duy nhất được nhận là `chat`. `break_down_channel` trả phần đó, ghi báo cáo HTML và PNG thẻ chia sẻ, và không mở trình duyệt. Phần tóm tắt bằng tiếng Anh, nêu tên kênh, có ý tưởng video tiếp theo và Góc nhìn người xem, và không có cột `--mine`. Báo cáo HTML vẫn chưa hiện ý tưởng video tiếp theo hay cột `--mine`. Khi không có ý tưởng, câu bắt đầu bằng `No idea with enough evidence`. Markdown trên mọi bề mặt. Không có widget MCP App. Phần này có trong bản 0.3.0
- [x] 0.3.0: `teardown_video` và `check_differentiation` có trên máy chủ MCP. `teardown_video` trả cùng JSON với `unbox-channel video ... --json`. Mã thoát 2 của lệnh là lỗi MCP kèm stderr của lệnh đó. `--transcript -` không phải đối số của công cụ, vì stdin của máy chủ MCP là giao thức. Đường dẫn `.srt`, `.vtt` hoặc `.txt` thì có. `check_differentiation` trả cùng JSON với `unbox-channel diff ... --json`. Mã thoát 2 của lệnh là lỗi MCP kèm stderr của lệnh đó. Hai công cụ này có trong bản 0.3.0
- [x] 0.4.0: câu chữ dễ đọc, báo cáo tiếng Việt đầy đủ, chế độ ít video, và tiêu đề dẫn bằng một phát hiện. Chân trang ghi Làm bằng Unbox 0.4.0. Manifest của tiện ích vẫn là 0.4.0
- [ ] Hiệu chỉnh trên máy của người bảo trì (issue #17) chưa xong. Dấu "provisional" vẫn giữ.

## Các công cụ có trước

vidIQ Outliers, 1of10, OutlierKit, NexLev, Subscribr và kirbah/mcp-youtube so sánh video với mức trung bình của kênh hoặc chấm điểm bằng AI. Unbox là mã nguồn mở, chạy cục bộ, công bố cách tính, và thêm phần "thay đổi để khác biệt". Chi tiết trong [docs/PRD.md](../PRD.md#12-prior-art-and-the-gap).

## Đóng góp

Bạn thấy một kết quả sai? Mở một [báo cáo kết quả sai](https://github.com/udify-hq/unbox-channel/issues/new?template=wrong-call.md). Các trường hợp sai đã xác nhận sẽ thành fixture kiểm thử, luôn là dữ liệu hư cấu.

Nơi tốt để bắt đầu là các kênh ví dụ hư cấu, câu chữ và bản dịch. Xem [CONTRIBUTING.md](../../CONTRIBUTING.md) và [AGENTS.md](../../AGENTS.md).

## Giấy phép

Apache-2.0. Không liên kết với YouTube hay Google.

---

Bản dịch này theo [README.md](../../README.md) tiếng Anh. Khi hai bản khác nhau, bản tiếng Anh là bản đúng.
