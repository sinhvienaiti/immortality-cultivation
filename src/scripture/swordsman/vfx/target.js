// Một tờ hai hàng. Mỗi hàng lấy hình nguyên ở ô đầu trong ba ô.
// fireX, fireY theo tỉ lệ rộng, cao tính từ tâm, chiều dương hướng lên.
// tint và edge là độ nóng trên bảng màu flow, từ 0 tới 1.
export const defaultTarget = {
  label:"Lantern", sheet:"den", preview:2,
  small:{cell:"lamp",width:65,fireX:0,fireY:-.06,fireSize:.56},
  large:{cell:"big",width:103,fireX:0,fireY:-.07,fireSize:.56},
  tint:.28, edge:.95, bob:24, tilt:.078,
  chips:["paper","paper2","paper3"]
}
