import heroSaigonPhoto from '../assets/images/hero_saigon_clean_1795588660597.jpg';
import storySaigonVendorPhoto from '../assets/images/story_saigon_vendor_1795588628691.jpg';
import dishXoiManPhoto from '../assets/images/dish_xoi_man_1795588628631.jpg';
import dishBanhMiPhoto from '../assets/images/dish_banh_mi_1795588630183.jpg';
import dishComPhanPhoto from '../assets/images/dish_com_phan_clean_1795588662257.jpg';
import dishBunRieuPhoto from '../assets/images/dish_bun_rieu_1795588664053.jpg';
import dishBanhCuonPhoto from '../assets/images/dish_banh_cuon_1795588662910.jpg';
import dishComDauPhuPhoto from '../assets/images/dish_com_dau_phu_1795588664887.jpg';
import dishChePhoto from '../assets/images/dish_che_1795588687301.jpg';
import dishPhoPhoto from '../assets/images/dish_pho_1795588688276.jpg';

/**
 * User-supplied homepage background collage poster (uploaded directly by Product Owner).
 * Referenced directly via its local /assets/aistudio/... public path.
 */
export const USER_HERO_COLLAGE_IMAGE = {
  src: '/assets/aistudio/1795588190185_8609346808131520700_g3684632974194283748_9664acd5bc5bfeb86368ac057babc33b_a593d9d5.jpg',
  alt: 'Ảnh nền ghép khung cảnh ẩm thực đường phố Việt Nam — Góc Ăn Ngon: Hỏi đâu cho xa, quán ngon sát "nhà"',
} as const;

/**
 * Permitted private-preview imagery for GÓC ĂN NGON (APP_DATA_MODE=demo).
 *
 * Governance note:
 * - These documentary-style images are temporary private-preview visuals
 *   used to evaluate real layout, typography, cropping, and cultural atmosphere.
 * - They are NOT fieldwork evidence and do NOT depict actual participating vendors.
 */
export const PREVIEW_HERO_IMAGE = {
  src: heroSaigonPhoto,
  alt: 'Người bán chuẩn bị bánh mì bên xe đẩy vỉa hè Sài Gòn trong nắng chiều ấm áp (ảnh minh họa xem trước)',
} as const;

export const PREVIEW_STORY_IMAGE = {
  src: storySaigonVendorPhoto,
  alt: 'Cô bán hàng múc nước lèo nóng bên quầy ăn vỉa hè Sài Gòn buổi chiều (ảnh minh họa xem trước)',
} as const;

const VENDOR_PREVIEW_PHOTO_MAP: Record<string, string> = {
  v01: dishXoiManPhoto,
  v02: dishBanhMiPhoto,
  v03: dishComPhanPhoto,
  v04: dishBunRieuPhoto,
  v05: dishBanhCuonPhoto,
  v06: dishComDauPhuPhoto,
  v07: dishChePhoto,
  v08: dishPhoPhoto,
};

export function getVendorPreviewPhoto(vendorId: string, fallbackUrl: string): string {
  return VENDOR_PREVIEW_PHOTO_MAP[vendorId] ?? fallbackUrl;
}

export function getBinhThanhCategoryPhoto(photoKey: string): string {
  if (photoKey === 'story') return storySaigonVendorPhoto;
  return VENDOR_PREVIEW_PHOTO_MAP[photoKey] ?? dishComPhanPhoto;
}
