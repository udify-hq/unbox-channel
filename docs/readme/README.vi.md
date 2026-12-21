# Unbox: Channel Teardown

[English](../../README.md) · **Tiếng Việt**

[![npm version](https://img.shields.io/npm/v/unbox-channel?style=flat-square)](https://www.npmjs.com/package/unbox-channel) [![npm downloads](https://img.shields.io/npm/dm/unbox-channel?style=flat-square)](https://www.npmjs.com/package/unbox-channel) [![CI](https://img.shields.io/github/actions/workflow/status/udify-hq/unbox-channel/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/udify-hq/unbox-channel/actions/workflows/ci.yml) [![license](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](../../LICENSE) [![sister project: unslop-channel](https://img.shields.io/badge/sister_project-unslop--channel-8A2BE2?style=flat-square)](https://github.com/udify-hq/unslop-channel) [![unbox-channel MCP server – quality and maintenance score on Glama](https://glama.ai/mcp/servers/udify-hq/unbox-channel/badges/score.svg)](https://glama.ai/mcp/servers/udify-hq/unbox-channel)

**Phân tích một kênh YouTube công khai từ các trang công khai — miễn phí, chạy trên máy, không cần khóa API.**

![Báo cáo HTML của kênh hư cấu Volt Bench Repairs: thẻ DNA kênh, so sánh mở đầu 30 giây, và hai tab Bản thiết kế video tiếp theo cùng Dựng bản thiết kế kênh](../../.github/assets/report-v050.png)

<sub>Báo cáo HTML từ bản dựng này, trên một kênh hư cấu. Bản hiện tại: 0.5.3.</sub>

## Bạn nhận được gì

- **Thấy rõ điểm chung của các video nhiều lượt xem.** Chủ đề, mẫu tiêu đề, độ dài, thumbnail, nhịp đăng và 30 giây mở đầu, kể cả mở đầu kiểu kể chuyện. Video chưa đủ 7 ngày không vào nhóm mở đầu thấp và không kéo ghi chú tụt view. Tự điều chỉnh theo quy mô kênh, kèm ghi chú cỡ mẫu khi kênh còn ít video.
- **Đọc khán giả từ bình luận.** Câu hỏi của người xem, chủ đề họ muốn xem, điều họ thích, và khoảng trống so với kênh tham chiếu.
- **Biến nhận xét thành việc làm trong 1 lần bấm.** 3 tiêu đề nháp theo mẫu tiêu đề đã đo, một prompt sản xuất video, và bản thiết kế kênh mà mỗi ô mở kênh có một tiêu đề làm việc.
- **Số thật, miễn phí, chạy trên máy.** Không cần khóa API, không có số do AI bịa, và lần chạy sau nêu thay đổi từ lần trước.

## Ba cách dùng

### 1. Tiện ích Chrome

Cách nhanh nhất nếu bạn không quen dòng lệnh. Mở trang kênh YouTube, rồi chạy phân tích từ bảng bên cạnh.

Cài từ [Chrome Web Store](https://chromewebstore.google.com/detail/unbox-channel/benjnmihbcnkngplhhhdldedhbdhldba).

<details>
<summary>Hoặc tự dựng từ mã nguồn</summary>

```bash
npm run build:extension
```

Trong Chrome, mở `chrome://extensions`, bật Developer mode, chọn Load unpacked, rồi chọn `dist-extension/chromium`.

</details>

### 2. Trợ lý AI

Dán cấu hình này vào Claude, Cursor, hoặc một máy khách MCP khác, rồi nhờ phân tích kênh:

```json
{
  "mcpServers": {
    "unbox-channel": {
      "command": "npx",
      "args": ["-y", "unbox-channel", "mcp"]
    }
  }
}
```

Claude Code cũng cài được plugin:

```text
/plugin marketplace add udify-hq/unbox-channel
/plugin install unbox-channel@unbox
```

### 3. Dòng lệnh

<a id="try-it"></a>

```bash
npx unbox-channel @handle
```

Cần Node 22 trở lên. Báo cáo HTML tự mở khi chạy xong, gồm tiếng Anh và tiếng Việt.

## Xem thêm

- [Tài liệu tham chiếu](../reference.md) — lệnh, cờ, công cụ MCP, và cách tính mỗi con số (tiếng Anh). Phong cách hình nói vì sao chưa đọc storyboard khi YouTube yêu cầu kiểm tra bot, xác nhận tuổi, hoặc đăng nhập.
- [Lộ trình](../../ROADMAP.md)
- [Yêu cầu sản phẩm](../PRD.md)
- [Đóng góp](../../CONTRIBUTING.md)

Apache-2.0. Không liên kết với YouTube hay Google.

---

Bản dịch này theo [README.md](../../README.md) tiếng Anh. Khi hai bản khác nhau, bản tiếng Anh là bản đúng.
