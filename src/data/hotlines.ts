export type Hotline = {
  name: string;
  phone: string;
  hours: string;
  note: string;
};

export const VIETNAM_HOTLINES: Hotline[] = [
  { name: 'Đường dây nóng tâm lý 111', phone: '111', hours: '24/7', note: 'Hỗ trợ sức khỏe tâm thần, miễn phí.' },
  { name: 'Cấp cứu', phone: '115', hours: '24/7', note: 'Khi có nguy hiểm khẩn cấp về sức khỏe/tính mạng.' },
  { name: 'Công an', phone: '113', hours: '24/7', note: 'Khi có nguy hiểm về an ninh/trật tự.' },
  { name: 'Tổng đài bảo vệ trẻ em', phone: '111', hours: '24/7', note: 'Hỗ trợ trẻ em, gia đình và người cần can thiệp bảo vệ.' },
];

export const HOTLINES_DISCLAIMER = 'Danh sách mang tính tham khảo. Nếu bạn hoặc người khác đang gặp nguy hiểm, hãy gọi số khẩn cấp tại nơi bạn ở.';
