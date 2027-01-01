# Đại tiệc điện ảnh 3D 2027

Mở index.html bằng Chrome hoặc Edge rồi chọn chế độ và Bắt đầu. Chân dung Chủ tịch Hồ Chí Minh có sẵn. Three.js 0.160.0 tải từ CDN. Nếu WebGL không khả dụng hoặc dùng bộ dựng phần mềm, chương trình chạy bản Canvas dự phòng.

## Hành trình

Các cảnh tự chuyển theo thứ tự đếm ngược, pháo hoa bên sông, MC Anh Dê, đường hoa xuân, lễ tưởng niệm, Hứng Lộc, Đập Heo Đất, Đua Thuyền Hoa, Vòng Quay May Mắn, trao giải và thả đèn. Bộ đếm có đúng 10 giây, rồi số 3D vỡ thành hạt giữa lớp sương, ánh vàng và cánh hoa. Người chơi có thể dùng thanh **Sự kiện ▾**, **Tạm dừng** hoặc **Cảnh sau →** ở góc trên bên phải để chuyển nhanh đến bất kỳ màn nào. Hành trình khoảng 4 phút. Đồng hồ dừng khi tab bị ẩn.

## Chơi

- Chọn Thư giãn, Tiêu chuẩn hoặc Thử thách ở màn mở đầu. Tốc độ, tần suất chướng ngại và mục tiêu thay đổi theo chế độ.
- Hứng Lộc: di chuyển chuột, chạm hoặc dùng phím trái/phải hay A/D để điều khiển giỏ. Lì xì tăng điểm và combo. Đồng hồ deadline làm mất combo.
- Đập Heo Đất: chạm heo đang trồi lên hoặc dùng phím 1–9 theo thứ tự từ trái sang phải, trên xuống dưới. Heo vàng được nhiều điểm hơn; đánh liên tiếp có combo nhân điểm.
- Đua Thuyền Hoa: kéo ngang, dùng chuột hoặc phím trái/phải hay A/D để lái. Qua cổng vàng để tăng tốc và lấy điểm, né khúc gỗ để tránh giảm tốc. Về đích trong thời gian còn lại để nhận thưởng.
- Vòng Quay May Mắn: chạm vòng quay hoặc nút Quay để quay sớm. Vòng tự quay sau vài giây và trao một lời chúc hoặc thử thách.
- Khi đạt mục tiêu, màn chơi hiện dấu Đã đạt và hiệu ứng chúc mừng. Bảng trao giải tổng hợp điểm và mục tiêu từng trò. Bảng điểm lưu tối đa năm lượt tốt nhất cho mỗi chế độ trên trình duyệt.
- Cảnh thả đèn hỏi trước khi mở form. Khi đang viết, cảnh dừng tiến cho đến lúc bấm “Tiếp tục hành trình”; màn kết luôn giữ form và không tự chuyển. Lời chúc được dựng thành đèn trong cảnh, đồng thời mở bản nháp Gmail điền sẵn tên và lời chúc để người chơi xem lại rồi bấm Gửi. Nút loa bật và tắt âm thanh. Nhạc nền là bản Tết Đong Đầy do người dùng cung cấp, được cân âm lượng cho web, phát trọn bài 4:03 rồi lặp; trình duyệt có thể yêu cầu thao tác đầu tiên để cho phép tự phát có tiếng. Tệp nhạc nằm tại assets/tet-dong-day.mp3.

## Đồ họa và mã nguồn

scene.js quản lý bộ dựng và âm thanh. director.js điều khiển hành trình. festival-state.js chứa luật chơi. festival-world.js và race-world.js dựng các cảnh 3D. tree-avenue.js dựng đường hoa với thân cây thuôn, rễ, nhánh chia cấp, lá và từng cánh mai/đào bằng instancing; sương, đèn, mặt nước và cánh hoa chuyển động theo camera. festival-effects.js chứa hạt, khói và pháo sân khấu. festival-flat.js là bản dự phòng Canvas. countdown.js và river.js dựng cảnh đếm ngược và sông. ui.jsx và styles.css chứa giao diện React.

Chọn Tự động, Cao hoặc Nhẹ ở mục Đồ họa trên màn mở đầu. Máy đủ mạnh dùng bloom và độ sâu trường ảnh ở các cảnh điện ảnh. Chương trình tự giảm chất lượng khi tốc độ khung hình thấp và tôn trọng thiết lập giảm chuyển động của thiết bị.

Chạy npm install rồi npm run build để tạo lại index.html. Chạy npm start và mở http://localhost:8000 nếu muốn dùng máy chủ cục bộ.

Ảnh chân dung mặc định từ Wikimedia Commons. HDRI Night Bridge của Sergej Majboroda từ Poly Haven thuộc CC0 và được nhúng trong HTML. Các mô hình 3D GLB trong `assets/models/` (Đèn lồng, Thuyền rồng, Hoa sen, Khuê Văn Các, Chùa Một Cột, Lư hương đồng, Bao lì xì, Giỏ mây, Heo đất, Vồ gỗ, Đồng hồ, Cúp vàng, Trống lễ hội, Bonsai hoa đào, Trúc may mắn, Cầu gỗ, Micro sân khấu, Đồng tiền vàng) thuộc giấy phép CC0 1.0 từ thư viện Mint / Poly Haven / Smithsonian Institution. Nếu HDRI hoặc GLB không đọc được, chương trình tự dùng mô hình/môi trường dựng bằng mã dự phòng. Giấy phép phông chữ nằm trong assets.

