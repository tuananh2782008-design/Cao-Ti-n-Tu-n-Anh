import fs from 'node:fs';
import path from 'node:path';
import {
  validateEnrichedCoordinate,
  type LocationEnrichmentPublicView,
  type LocationMatchLevel,
  type LocationNavigationTargetType,
  type LocationReviewStatus,
} from '../src/lib/location-enrichment-types';
import { normalizeVietnameseSearchText } from '../src/lib/map-data-policy';

/**
 * Demo Real-World Map Activation V4.0 (Decision D38)
 *
 * Legal, Deterministic, Idempotent Real-World Location Enrichment Pipeline
 * for the 127 Bình Thạnh Candidate DB records.
 *
 * Data Sources & Licensing:
 * - Persistent server-only OpenStreetMap ODbL 1.0 reference extract
 *   (`server/data/osm_binh_thanh_odbl_reference.json`, plus optional local cache
 *   `data/.local_backend/osm_bt_*.json`).
 *   Attribution: © OpenStreetMap contributors (ODbL 1.0).
 * - ZERO public Nominatim bulk scraping / autocomplete calls.
 * - ZERO Google Maps scraping or storing Google Geocoding/Places coordinates.
 * - ZERO fabricated GPS, ZERO district centroid fallbacks, ZERO FTU default fallbacks.
 * - NEVER sets `field_verified = true` or `verified_point`.
 */

interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export interface CandidateEnrichmentInput {
  candidateId: string;
  sourceExternalId: string;
  slug: string;
  name: string;
  rawAddress: string;
  locationType: 'mat_tien' | 'trong_hem';
  candidateStatus: string;
  possibleDuplicateOf: string | null;
}

export interface EnrichmentPipelineResultRow {
  candidateId: string;
  vendorId: string;
  originalAddress: string;
  normalizedAddress: string;
  latitude: number | null;
  longitude: number | null;
  locationMatchLevel: LocationMatchLevel;
  geocodingProvider: string;
  locationSourceType: string;
  locationSourceUrl: string | null;
  sourceLicense: string;
  matchedAt: string;
  lastCheckedAt: string;
  reviewStatus: LocationReviewStatus;
  reviewNotes: string;
  fieldVerified: false;
  mapDisplayAllowed: boolean;
  navigationTargetType: LocationNavigationTargetType;
  navigationTarget: string | null;
  landmarkLabel: string | null;
  googlePlaceId: null;
  externalSearchQuery: string;
  coordinateRejectedReason: string | null;
}

interface StreetCanonDef {
  canonical: string;
  displayName: string;
  patterns: readonly string[];
}

const BINH_THANH_STREETS: readonly StreetCanonDef[] = [
  { canonical: 'nguyen gia tri', displayName: 'Nguyễn Gia Trí', patterns: ['nguyen gia tri', 'duong d2', 'd2'] },
  { canonical: 'nguyen van thuong', displayName: 'Nguyễn Văn Thương', patterns: ['nguyen van thuong', 'duong d1', 'd1'] },
  { canonical: 'vo oanh', displayName: 'Võ Oanh', patterns: ['vo oanh', 'duong d3', 'd3'] },
  { canonical: 'd5', displayName: 'Đường D5', patterns: ['duong d5', 'd5'] },
  { canonical: 'xo viet nghe tinh', displayName: 'Xô Viết Nghệ Tĩnh', patterns: ['xo viet nghe tinh', 'xvnt'] },
  { canonical: 'ung van khiem', displayName: 'Ung Văn Khiêm', patterns: ['ung van khiem', 'uvk'] },
  { canonical: 'dien bien phu', displayName: 'Điện Biên Phủ', patterns: ['dien bien phu', 'dbp'] },
  { canonical: 'bui dinh tuy', displayName: 'Bùi Đình Túy', patterns: ['bui dinh tuy', 'bdt'] },
  { canonical: 'no trang long', displayName: 'Nơ Trang Long', patterns: ['no trang long', 'ntl'] },
  { canonical: 'le quang dinh', displayName: 'Lê Quang Định', patterns: ['le quang dinh', 'lqd'] },
  { canonical: 'phan van tri', displayName: 'Phan Văn Trị', patterns: ['phan van tri', 'pvt'] },
  { canonical: 'pham van dong', displayName: 'Phạm Văn Đồng', patterns: ['pham van dong', 'pvd'] },
  { canonical: 'dinh bo linh', displayName: 'Đinh Bộ Lĩnh', patterns: ['dinh bo linh', 'dbl'] },
  { canonical: 'quoc lo 13', displayName: 'Quốc lộ 13', patterns: ['quoc lo 13', 'ql13', 'ql 13'] },
  { canonical: 'binh quoi', displayName: 'Bình Quới', patterns: ['binh quoi'] },
  { canonical: 'binh loi', displayName: 'Bình Lợi', patterns: ['binh loi'] },
  { canonical: 'van kiep', displayName: 'Vạn Kiếp', patterns: ['van kiep'] },
  { canonical: 'nguyen xi', displayName: 'Nguyễn Xí', patterns: ['nguyen xi'] },
  { canonical: 'hoang hoa tham', displayName: 'Hoàng Hoa Thám', patterns: ['hoang hoa tham'] },
  { canonical: 'chu van an', displayName: 'Chu Văn An', patterns: ['chu van an'] },
  { canonical: 'tran binh trong', displayName: 'Trần Bình Trọng', patterns: ['tran binh trong'] },
  { canonical: 'le van duyet', displayName: 'Lê Văn Duyệt', patterns: ['le van duyet', 'dinh tien hoang'] },
  { canonical: 'nguyen huu canh', displayName: 'Nguyễn Hữu Cảnh', patterns: ['nguyen huu canh'] },
  { canonical: 'bach dang', displayName: 'Bạch Đằng', patterns: ['bach dang'] },
  { canonical: 'phan dang luu', displayName: 'Phan Đăng Lưu', patterns: ['phan dang luu'] },
  { canonical: 'nguyen van dau', displayName: 'Nguyễn Văn Đậu', patterns: ['nguyen van dau'] },
  { canonical: 'vu huy tan', displayName: 'Vũ Huy Tấn', patterns: ['vu huy tan'] },
  { canonical: 'truong sa', displayName: 'Trường Sa', patterns: ['truong sa'] },
  { canonical: 'ngo tat to', displayName: 'Ngô Tất Tố', patterns: ['ngo tat to'] },
  { canonical: 'huynh man dat', displayName: 'Huỳnh Mẫn Đạt', patterns: ['huynh man dat'] },
  { canonical: 'nguyen cuu van', displayName: 'Nguyễn Cửu Vân', patterns: ['nguyen cuu van'] },
  { canonical: 'me linh', displayName: 'Mê Linh', patterns: ['me linh'] },
  { canonical: 'pham viet chanh', displayName: 'Phạm Viết Chánh', patterns: ['pham viet chanh'] },
  { canonical: 'tran van ky', displayName: 'Trần Văn Kỷ', patterns: ['tran van ky'] },
  { canonical: 'vo duy ninh', displayName: 'Võ Duy Ninh', patterns: ['vo duy ninh'] },
  { canonical: 'nguyen van lac', displayName: 'Nguyễn Văn Lạc', patterns: ['nguyen van lac'] },
  { canonical: 'nguyen thuong hien', displayName: 'Nguyễn Thượng Hiền', patterns: ['nguyen thuong hien'] },
  { canonical: 'nguyen ngoc phuong', displayName: 'Nguyễn Ngọc Phương', patterns: ['nguyen ngoc phuong'] },
  { canonical: 'bui huu nghia', displayName: 'Bùi Hữu Nghĩa', patterns: ['bui huu nghia'] },
  { canonical: 'vu tung', displayName: 'Vũ Tùng', patterns: ['vu tung'] },
  { canonical: 'phan chu trinh', displayName: 'Phan Chu Trinh', patterns: ['phan chu trinh'] },
  { canonical: 'nguyen thien thuat', displayName: 'Nguyễn Thiện Thuật', patterns: ['nguyen thien thuat'] },
  { canonical: 'phan huy on', displayName: 'Phan Huy Ôn', patterns: ['phan huy on'] },
  { canonical: 'nguyen duy', displayName: 'Nguyễn Duy', patterns: ['nguyen duy'] },
  { canonical: 'tang bat ho', displayName: 'Tăng Bạt Hổ', patterns: ['tang bat ho'] },
  { canonical: 'nguyen lam', displayName: 'Nguyễn Lâm', patterns: ['nguyen lam'] },
  { canonical: 'nguyen binh khiem', displayName: 'Nguyễn Bỉnh Khiêm', patterns: ['nguyen binh khiem'] },
  { canonical: 'nguyen khuyen', displayName: 'Nguyễn Khuyến', patterns: ['nguyen khuyen'] },
  { canonical: 'tran quy cap', displayName: 'Trần Quý Cáp', patterns: ['tran quy cap'] },
  { canonical: 'le truc', displayName: 'Lê Trực', patterns: ['le truc'] },
  { canonical: 'tran ke xuong', displayName: 'Trần Kế Xương', patterns: ['tran ke xuong'] },
  { canonical: 'cu xa thanh da', displayName: 'Cư xá Thanh Đa', patterns: ['cu xa thanh da', 'thanh da'] },
  { canonical: 'duong so 8', displayName: 'Đường Số 8 Chu Văn An', patterns: ['duong so 8'] },
  { canonical: 'dang thuy tram', displayName: 'Đặng Thùy Trâm', patterns: ['dang thuy tram'] },
  { canonical: 'ho xuan huong', displayName: 'Hồ Xuân Hương', patterns: ['ho xuan huong'] },
];

const VENUE_STOPWORDS = new Set([
  'quan', 'com', 'bun', 'pho', 'lau', 'nuong', 'bo', 'ga', 'chay', 'tam', 'rieu',
  'binh', 'thanh', 'cn', 'chi', 'nhanh', 'tiem', 'an', 'vat', 'tra', 'ca', 'phe',
  'banh', 'mi', 'oc', 'hai', 'san', 'nam', 'thien', 'huong', 'ngon', 'gia', 'dinh',
  'sua', 'nuoc', 'ep', 'sinh', 'to', 'nha', 'hang', 'bbq', 'buffet', 'cu', 'xa',
  'duong', 'hem', 'so', 'cua', 'co', 'chu', 'anh', 'ba', 'hai', 'mot', 'bon', 'tu',
  'ut', 'be', 'khu', 'vuc', 'le', 'dia', 'phuong', 'van', 'phong', 'ho', 'chi',
  'minh', 'tp', 'hcm', 'sai', 'gon', 'hue', 'nam', 'vang', 'hu', 'tieu', 'quang',
  'bot', 'chien', 'ca', 'vien', 'goi', 'cuon', 'xoi', 'che', 'kem', 'ly', 'mut',
  'trai', 'cay', 'dao', 'tac', 'bet', 'que', 'thao', 'moc', 'am', 'thuc', 'nem',
  'sot', 'hau', 'vinh', 'the', 'gioi', 'nguyen', 'tri', 'viet', 'nghe', 'tinh',
  'ung', 'khiem', 'dien', 'bien', 'phu', 'phan', 'dinh', 'loi', 'quoi', 'd5', 'd2',
]);

interface OsmIndexedItem {
  osmType: 'node' | 'way' | 'relation';
  osmId: number;
  osmUrl: string;
  lat: number;
  lng: number;
  name: string;
  normName: string;
  houseNumber: string;
  streetCanon: string;
  tags: Record<string, string>;
}

interface LandmarkRule {
  id: string;
  label: string;
  /** Keywords in candidate rawAddress or name that identify this public landmark */
  addressPatterns: readonly string[];
  /** Keywords to locate the exact real OSM element inside our ODbL extracts */
  osmNameMatch: (normName: string, tags: Record<string, string>, item: OsmIndexedItem) => boolean;
}

const PUBLIC_LANDMARK_RULES: readonly LandmarkRule[] = [
  {
    id: 'ftu_cs2',
    label: 'Trường ĐH Ngoại thương Cơ sở II (15 Đường D5)',
    addressPatterns: ['ngoai thuong', 'ftu', 'cum truong dai hoc'],
    osmNameMatch: (n) => n.includes('dai hoc ngoai thuong') || n.includes('ngoai thuong'),
  },
  {
    id: 'hutech_dbp',
    label: 'Trường ĐH HUTECH (Trục Điện Biên Phủ – Nguyễn Gia Trí)',
    addressPatterns: ['hutech'],
    osmNameMatch: (n) => n.includes('hutech'),
  },
  {
    id: 'gtvt_vo_oanh',
    label: 'Trường ĐH Giao thông Vận tải TP.HCM (Đường Võ Oanh)',
    addressPatterns: ['giao thong van tai', 'gtvt'],
    osmNameMatch: (n) => n.includes('dai hoc giao thong van tai') && !n.includes('ki tuc xa'),
  },
  {
    id: 'nga_tu_hang_xanh',
    label: 'Ngã tư Hàng Xanh (Xô Viết Nghệ Tĩnh – Điện Biên Phủ)',
    addressPatterns: ['hang xanh'],
    osmNameMatch: (n) => n === 'nga tu hang xanh' || n.includes('nga tu hang xanh'),
  },
  {
    id: 'cho_ba_chieu',
    label: 'Chợ Bà Chiểu (Bình Thạnh)',
    addressPatterns: ['ba chieu'],
    osmNameMatch: (n) => n === 'cho ba chieu' || n.includes('cho ba chieu'),
  },
  {
    id: 'cong_vien_thanh_da',
    label: 'Công viên Thanh Đa – Khu vực bờ sông Thanh Đa',
    addressPatterns: ['bo song thanh da', 'cong vien bo song thanh da', 'cong vien thanh da', 'tam vu'],
    osmNameMatch: (n, _tags, item) =>
      item.lng >= 106.715 &&
      (n.includes('cong vien thanh da') || n.includes('cong vien tam vu') || n.includes('ben thanh da')),
  },
  {
    id: 'cho_thanh_da',
    label: 'Chợ Thanh Đa – Cư xá Thanh Đa',
    addressPatterns: ['cho thanh da', 'cu xa thanh da', 'nga tu thanh da'],
    osmNameMatch: (n, _tags, item) =>
      item.lng >= 106.715 &&
      (n === 'cho thanh da' || n.includes('cho thanh da') || n.includes('chung cu thanh da')),
  },
  {
    id: 'cho_cay_queo',
    label: 'Chợ Cây Quéo (Hoàng Hoa Thám – Phan Văn Trị)',
    addressPatterns: ['cay queo'],
    osmNameMatch: (n) => n.includes('cho cay queo') || n.includes('nga tu cay queo'),
  },
  {
    id: 'hoc_vien_can_bo',
    label: 'Học viện Cán bộ TP.HCM (Chu Văn An)',
    addressPatterns: ['hoc vien can bo', 'cu xa chu van an'],
    osmNameMatch: (n) => n.includes('hoc vien can bo'),
  },
  {
    id: 'richmond_thuy_loi',
    label: 'Chung cư Richmond City – Thủy Lợi 4 (Nguyễn Xí)',
    addressPatterns: ['richmond', 'thuy loi 4'],
    osmNameMatch: (n) => n.includes('richmond city') || n.includes('thuy loi 4'),
  },
  {
    id: 'ben_xe_mien_dong_cu',
    label: 'Khu vực Bến xe Miền Đông cũ (Đinh Bộ Lĩnh)',
    addressPatterns: ['ben xe mien dong'],
    osmNameMatch: (n) => n.includes('ben xe mien dong'),
  },
  {
    id: 'cau_thi_nghe',
    label: 'Cầu Thị Nghè (Xô Viết Nghệ Tĩnh)',
    addressPatterns: ['cau thi nghe', 'cho thi nghe'],
    osmNameMatch: (n) => n === 'cau thi nghe' || n.includes('cau thi nghe'),
  },
  {
    id: 'cau_sai_gon',
    label: 'Khu vực Công viên Cầu Sài Gòn – Ung Văn Khiêm',
    addressPatterns: ['cau sai gon', 'vong xoay cau sai gon'],
    osmNameMatch: (n) => n.includes('cong vien cau sai gon'),
  },
  {
    id: 'cau_binh_loi',
    label: 'Khu vực Cầu Bình Lợi – Trục Bình Lợi',
    addressPatterns: ['cau binh loi', 'duong ray xe lua', 'binh loi trung', 'tuyen duong binh loi', 'truc duong binh loi', 'khu dan cu binh loi'],
    osmNameMatch: (n) => n === 'cau binh loi' || n.includes('cau binh loi'),
  },
  {
    id: 'cau_bui_dinh_tuy',
    label: 'Khu vực Cầu Bùi Đình Túy – Ngã tư Chu Văn An',
    addressPatterns: ['cau bui dinh tuy', 'giao lo bui dinh tuy'],
    osmNameMatch: (n) => n.includes('cau bui dinh tuy') || n.includes('nga tu chu van an'),
  },
  {
    id: 'van_thanh',
    label: 'Khu vực Văn Thánh – Điện Biên Phủ',
    addressPatterns: ['van thanh'],
    osmNameMatch: (n) => n.includes('van thanh'),
  },
  {
    id: 'coop_chu_van_an',
    label: 'Ngã tư Chu Văn An – Co.opmart Chu Văn An',
    addressPatterns: ['chu van an'],
    osmNameMatch: (n) => n.includes('co op mart chu van an') || n.includes('nga tu chu van an'),
  },
  {
    id: 'nga_tu_le_quang_dinh_pvt',
    label: 'Khu vực giao lộ Phan Văn Trị – Lê Quang Định',
    addressPatterns: ['phan van tri'],
    osmNameMatch: (n) => n.includes('cho cay queo') || n.includes('nga tu cay queo'),
  },
];

function extractOsmLatLng(el: OsmElement): { lat: number; lng: number } | null {
  const lat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
  const lng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  const check = validateEnrichedCoordinate({
    latitude: lat,
    longitude: lng,
    sourceLicense: 'ODbL-1.0',
    geocodingProvider: 'osm_odbl_local_extract',
  });
  if (!check.valid) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

export function detectCanonicalStreet(rawText: string): StreetCanonDef | null {
  const norm = normalizeVietnameseSearchText(rawText);
  if (!norm) return null;
  const padded = ` ${norm} `;
  for (const st of BINH_THANH_STREETS) {
    for (const pat of st.patterns) {
      if (padded.includes(` ${pat} `) || norm === pat) {
        return st;
      }
    }
  }
  return null;
}

/**
 * Extracts a clean fixed house number if present at the start of the address
 * (e.g. "40 D5" -> "40", "168/35 Nguyễn Gia Trí" -> "168/35", "Hẻm 168/38D ..." -> "168/38d",
 *  "304–306 Xô Viết Nghệ Tĩnh" -> "304-306", "035 Lô L, Cư xá Thanh Đa" -> "035 lo l").
 * Returns null for corridor/area/vague descriptions ("Phạm vi dọc...", "Khu vực vỉa hè...", "Đường Nguyễn Xí").
 */
export function extractFixedHouseNumber(rawAddress: string): {
  rawToken: string;
  normalizedNumber: string;
  rootAlleyNumber: string | null;
  isSlashAlley: boolean;
  blockCode: string | null;
} | null {
  const trimmed = rawAddress.trim();
  if (!trimmed) return null;

  // Reject vague / area / corridor descriptions immediately
  const norm = normalizeVietnameseSearchText(trimmed);
  if (
    /^(khu vuc|pham vi|nam doc|doc duong|doc tuyen|quanh |gan |via he|duong |tuyen )/.test(norm) &&
    !/^duong so 8\/\d+/.test(norm)
  ) {
    return null;
  }

  // Special Cư xá Thanh Đa block pattern: "035 Lô L, Cư xá Thanh Đa" or "Lô H, Cư xá Thanh Đa"
  const blockMatch = trimmed.match(/^(?:(\d+[A-Za-z]?)\s+)?Lô\s+([A-Z0-9]+)\b/i);
  if (blockMatch) {
    const unit = blockMatch[1] ? `${blockMatch[1]} ` : '';
    const block = blockMatch[2].toUpperCase();
    return {
      rawToken: `${unit}Lô ${block}`.trim(),
      normalizedNumber: normalizeVietnameseSearchText(`${unit}lo ${block}`),
      rootAlleyNumber: null,
      isSlashAlley: false,
      blockCode: block,
    };
  }

  // Special "Đường Số 8/12 Chu Văn An" pattern
  const so8Match = trimmed.match(/^Đường\s+Số\s+8\/(\d+[A-Za-z]?)\b/i);
  if (so8Match) {
    return {
      rawToken: `Đường Số 8/${so8Match[1]}`,
      normalizedNumber: `8/${so8Match[1].toLowerCase()}`,
      rootAlleyNumber: '8',
      isSlashAlley: true,
      blockCode: null,
    };
  }

  // Standard house number or alley house number: "40", "337C", "168/38D", "140/11B", "304–306", "Hẻm 168 Nguyễn Gia Trí"
  const standardMatch = trimmed.match(
    /^(?:(?:Hẻm|Số)\s+)?(\d+[A-Za-z]?(?:[\/\-–]\d+[A-Za-z]?)*)\b/i
  );
  if (!standardMatch) return null;

  const rawToken = standardMatch[1];
  const isHemPrefix = /^Hẻm\s+/i.test(trimmed);
  const isSlashAlley = rawToken.includes('/') || isHemPrefix;
  const rootAlleyNumber = isSlashAlley ? rawToken.split(/[\/\-–]/)[0].toLowerCase() : null;

  return {
    rawToken: isHemPrefix ? `Hẻm ${rawToken}` : rawToken,
    normalizedNumber: rawToken.toLowerCase().replace(/–/g, '-'),
    rootAlleyNumber,
    isSlashAlley,
    blockCode: null,
  };
}

/**
 * Produces a clean, standardized Vietnamese address suitable for Google Maps URLs
 * without mutating the original source `raw_address`.
 */
export function normalizeBinhThanhAddress(rawAddress: string): string {
  let clean = rawAddress
    .replace(/\s+/g, ' ')
    .trim();

  // Remove parenthetical informal remarks only when they aren't the main address
  clean = clean
    .replace(/\s*\(Cơm Tấm D5\)/gi, '')
    .replace(/\s*\(gần [^)]+\)/gi, '')
    .replace(/\s*\(ngay [^)]+\)/gi, '')
    .replace(/\s*\(khu vực [^)]+\)/gi, '')
    .replace(/\bĐ\.\s*/g, 'Đường ')
    .replace(/\bQL13\b/gi, 'Quốc lộ 13')
    .replace(/\bXVNT\b/gi, 'Xô Viết Nghệ Tĩnh')
    .replace(/\bUVK\b/gi, 'Ung Văn Khiêm')
    .replace(/\bĐBP\b/gi, 'Điện Biên Phủ')
    .replace(/\s+,/g, ',')
    .replace(/,\s*,+/g, ',')
    .trim();

  // Expand bare "40 D5" -> "40 Đường D5"
  clean = clean.replace(/^(\d+[A-Za-z]?(?:\/\d+[A-Za-z]?)?)\s+D5\b/i, '$1 Đường D5');

  const norm = normalizeVietnameseSearchText(clean);
  if (!norm.includes('binh thanh')) {
    clean = `${clean}, Quận Bình Thạnh`;
  }
  if (!norm.includes('ho chi minh') && !norm.includes('tphcm') && !norm.includes('tp hcm')) {
    clean = `${clean}, TP. Hồ Chí Minh`;
  }
  return clean;
}

export function buildExternalSearchQuery(vendorName: string, rawAddress: string): string {
  const street = detectCanonicalStreet(rawAddress);
  const house = extractFixedHouseNumber(rawAddress);
  const parts: string[] = [vendorName.trim()];
  if (house && street) {
    parts.push(`${house.rawToken} ${street.displayName}`);
  } else if (street) {
    parts.push(street.displayName);
  } else if (rawAddress.trim().length > 0 && rawAddress.trim().length <= 80) {
    parts.push(rawAddress.trim());
  }
  parts.push('Bình Thạnh, TP. Hồ Chí Minh');
  return parts.join(', ').replace(/\s+/g, ' ').trim();
}

export interface LoadedOsmCatalog {
  pois: OsmIndexedItem[];
  addressMap: Map<string, OsmIndexedItem>;
  blockMap: Map<string, OsmIndexedItem>;
  alleyMap: Map<string, OsmIndexedItem>;
  landmarks: OsmIndexedItem[];
  sourceFilesLoaded: string[];
}

function readOsmElementsFile(filePath: string): OsmElement[] {
  if (!fs.existsSync(filePath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as { elements?: OsmElement[] };
    return Array.isArray(parsed.elements) ? parsed.elements : [];
  } catch {
    return [];
  }
}

function isTaggedOutsideBinhThanh(tags: Record<string, string>): boolean {
  const districtNorm = normalizeVietnameseSearchText(tags['addr:district'] ?? '');
  if (!districtNorm) return false;
  if (districtNorm.includes('binh thanh')) return false;
  return (
    districtNorm.includes('phu nhuan') ||
    districtNorm.includes('go vap') ||
    districtNorm.includes('thu duc') ||
    districtNorm.includes('tan binh') ||
    districtNorm.includes('quan 1') ||
    districtNorm.includes('quan 3') ||
    districtNorm.includes('district 1') ||
    districtNorm.includes('district 3')
  );
}

export function loadLocalOsmOdblCatalog(rootDir: string = process.cwd()): LoadedOsmCatalog {
  const serverDataFile = path.resolve(rootDir, 'server', 'data', 'osm_binh_thanh_odbl_reference.json');
  const baseDir = path.resolve(rootDir, 'data', '.local_backend');
  const candidateSources: Array<{ label: string; fullPath: string }> = [
    { label: 'server/data/osm_binh_thanh_odbl_reference.json', fullPath: serverDataFile },
    { label: 'osm_bt_combined_odbl.json', fullPath: path.join(baseDir, 'osm_bt_combined_odbl.json') },
    { label: 'osm_bt_pois.json', fullPath: path.join(baseDir, 'osm_bt_pois.json') },
    { label: 'osm_bt_addresses.json', fullPath: path.join(baseDir, 'osm_bt_addresses.json') },
    { label: 'osm_bt_landmarks.json', fullPath: path.join(baseDir, 'osm_bt_landmarks.json') },
    { label: 'osm_bt_alleys_extra.json', fullPath: path.join(baseDir, 'osm_bt_alleys_extra.json') },
  ];

  const sourceFilesLoaded: string[] = [];
  const seen = new Set<string>();
  const allItems: OsmIndexedItem[] = [];

  for (const src of candidateSources) {
    if (!fs.existsSync(src.fullPath)) continue;
    sourceFilesLoaded.push(src.label);
    const elements = readOsmElementsFile(src.fullPath);
    for (const el of elements) {
      const key = `${el.type}/${el.id}`;
      if (seen.has(key)) continue;
      const coords = extractOsmLatLng(el);
      if (!coords) continue;
      const tags = el.tags ?? {};
      if (isTaggedOutsideBinhThanh(tags)) continue;
      seen.add(key);

      const name = (tags.name ?? '').trim();
      const normName = normalizeVietnameseSearchText(name);
      const houseNumber = normalizeVietnameseSearchText(tags['addr:housenumber'] ?? '');
      const streetDef = detectCanonicalStreet(
        `${tags['addr:street'] ?? ''} ${tags['addr:full'] ?? ''} ${name}`
      );

      allItems.push({
        osmType: el.type,
        osmId: el.id,
        osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
        lat: coords.lat,
        lng: coords.lng,
        name,
        normName,
        houseNumber,
        streetCanon: streetDef?.canonical ?? '',
        tags,
      });
    }
  }

  const pois: OsmIndexedItem[] = [];
  const addressMap = new Map<string, OsmIndexedItem>();
  const blockMap = new Map<string, OsmIndexedItem>();
  const alleyMap = new Map<string, OsmIndexedItem>();
  const landmarks: OsmIndexedItem[] = [];

  for (const item of allItems) {
    const t = item.tags;
    const isFoodPoi =
      Boolean(item.name) &&
      (Boolean(t.amenity && /^(restaurant|fast_food|cafe|pub|bar|ice_cream|food_court|biergarten)$/i.test(t.amenity)) ||
        Boolean(t.shop && /^(bakery|beverages|coffee|tea|pastry|deli|food|seafood)$/i.test(t.shop)));
    if (isFoodPoi) {
      pois.push(item);
    }

    // Never index alley-scoped addr:street (e.g. "Hẻm 468 Phan Văn Trị") as a main-street house number
    const rawAddrStreetNorm = normalizeVietnameseSearchText(t['addr:street'] ?? '');
    const isAlleyAddressTag = /^hem\s+\d+/.test(rawAddrStreetNorm);
    if (item.houseNumber && item.streetCanon && !isAlleyAddressTag) {
      const addrKey = `${item.houseNumber}|${item.streetCanon}`;
      if (!addressMap.has(addrKey)) {
        addressMap.set(addrKey, item);
      }
    }

    // Exact Cư xá Thanh Đa block nodes/ways ("Lô H, Cư xá Thanh Đa", "Lô L, Cư xá Thanh Đa", ...)
    const blockMatch = item.normName.match(/\blo\s+([a-z0-9]+)\b/);
    if (blockMatch && item.normName.includes('thanh da')) {
      const bKey = blockMatch[1].toUpperCase();
      if (!blockMap.has(bKey)) {
        blockMap.set(bKey, item);
      }
    }

    // Named alleys: "Hẻm 168 Nguyễn Gia Trí" -> "168|nguyen gia tri"
    if (t.highway && item.normName.startsWith('hem ')) {
      const m = item.normName.match(/^hem\s+(\d+[a-z]?)\s+(.+)$/);
      if (m) {
        const st = detectCanonicalStreet(m[2]);
        if (st) {
          const alleyKey = `${m[1]}|${st.canonical}`;
          if (!alleyMap.has(alleyKey)) {
            alleyMap.set(alleyKey, item);
          }
        }
      }
    }

    if (item.name) {
      landmarks.push(item);
    }
  }

  return {
    pois,
    addressMap,
    blockMap,
    alleyMap,
    landmarks,
    sourceFilesLoaded,
  };
}

function matchVenuePoiStrict(
  candidate: CandidateEnrichmentInput,
  streetCanon: string,
  houseNumber: string | null,
  pois: readonly OsmIndexedItem[]
): OsmIndexedItem | null {
  if (!streetCanon) return null;

  const candTokens = normalizeVietnameseSearchText(candidate.name)
    .split(' ')
    .filter((w) => w.length >= 3 && !VENUE_STOPWORDS.has(w));
  if (candTokens.length === 0) return null;

  let best: { item: OsmIndexedItem; score: number } | null = null;

  for (const poi of pois) {
    if (!poi.normName) continue;

    // Require street agreement (or exact house number + street agreement) to NEVER match wrong branch!
    const streetMatches = poi.streetCanon === streetCanon;
    if (!streetMatches) continue;

    // If both have explicit house numbers and they disagree -> reject immediately (wrong branch / wrong address!)
    if (houseNumber && poi.houseNumber) {
      const candRoot = houseNumber.split(/[\/\-]/)[0];
      const poiRoot = poi.houseNumber.split(/[\/\-]/)[0];
      if (candRoot !== poiRoot) continue;
    }

    const poiWords = new Set(poi.normName.split(' ').filter((w) => w.length >= 2));
    const overlap = candTokens.filter((tok) => poiWords.has(tok) || (tok.length >= 5 && poi.normName.includes(tok)));

    // Require strong distinctive token overlap:
    // - exact house number + >= 1 distinctive token, OR
    // - >= 2 distinctive tokens on the exact same street
    const exactHouseMatch = Boolean(houseNumber && poi.houseNumber && houseNumber === poi.houseNumber);
    const qualified =
      (exactHouseMatch && overlap.length >= 1) ||
      overlap.length >= 2;

    if (!qualified) continue;

    const score = overlap.length * 10 + (exactHouseMatch ? 25 : 0);
    if (!best || score > best.score) {
      best = { item: poi, score };
    }
  }

  return best?.item ?? null;
}

function matchPublicLandmark(
  candidate: CandidateEnrichmentInput,
  landmarks: readonly OsmIndexedItem[]
): { rule: LandmarkRule; osmItem: OsmIndexedItem } | null {
  const combinedNorm = normalizeVietnameseSearchText(`${candidate.rawAddress} ${candidate.name}`);
  for (const rule of PUBLIC_LANDMARK_RULES) {
    const matchedPattern = rule.addressPatterns.some((pat) => combinedNorm.includes(pat));
    if (!matchedPattern) continue;

    const osmItem = landmarks.find((item) => rule.osmNameMatch(item.normName, item.tags, item));
    if (osmItem) {
      return { rule, osmItem };
    }
  }
  return null;
}

/**
 * Deterministic enrichment of all candidate records against local OpenStreetMap ODbL 1.0 data.
 */
export function runDeterministicLocationEnrichment(
  candidates: readonly CandidateEnrichmentInput[],
  osmCatalog: LoadedOsmCatalog,
  nowIso: string = new Date().toISOString()
): EnrichmentPipelineResultRow[] {
  const results: EnrichmentPipelineResultRow[] = [];

  // Track exact OSM coordinate reuse for Level B to guard against unintended collisions
  const levelBCoordUsage = new Map<string, string[]>();

  for (const cand of candidates) {
    const originalAddress = cand.rawAddress.trim();
    const normalizedAddress = normalizeBinhThanhAddress(originalAddress);
    const externalSearchQuery = buildExternalSearchQuery(cand.name, originalAddress);
    const normAddr = normalizeVietnameseSearchText(originalAddress);
    const streetDef = detectCanonicalStreet(originalAddress);
    const houseInfo = extractFixedHouseNumber(originalAddress);

    // ---------------------------------------------------------------------
    // GUARD 1: Duplicate review candidate (e.g. bt-035) -> Level D
    // Never merge branches or guess coordinates while duplicate review is open.
    // ---------------------------------------------------------------------
    if (cand.candidateStatus === 'duplicate_review') {
      results.push({
        candidateId: cand.candidateId,
        vendorId: cand.sourceExternalId,
        originalAddress,
        normalizedAddress,
        latitude: null,
        longitude: null,
        locationMatchLevel: 'level_d_unresolved_or_review_required',
        geocodingProvider: 'osm_odbl_local_extract',
        locationSourceType: 'duplicate_review_hold',
        locationSourceUrl: null,
        sourceLicense: 'none',
        matchedAt: nowIso,
        lastCheckedAt: nowIso,
        reviewStatus: 'needs_review',
        reviewNotes: `Hồ sơ đang ở trạng thái duplicate_review (nghi trùng tên với ${cand.possibleDuplicateOf ?? 'hồ sơ khác'} nhưng khác địa chỉ chi nhánh). Không tự gộp và không gắn pin suy đoán.`,
        fieldVerified: false,
        mapDisplayAllowed: false,
        navigationTargetType: 'search_only',
        navigationTarget: externalSearchQuery,
        landmarkLabel: null,
        googlePlaceId: null,
        externalSearchQuery,
        coordinateRejectedReason: 'DUPLICATE_REVIEW_PENDING',
      });
      continue;
    }

    // ---------------------------------------------------------------------
    // GUARD 2: Ambiguous dual / alternative addresses ("hoặc") -> Level D
    // ---------------------------------------------------------------------
    if (/\bhoặc\b/i.test(originalAddress)) {
      results.push({
        candidateId: cand.candidateId,
        vendorId: cand.sourceExternalId,
        originalAddress,
        normalizedAddress,
        latitude: null,
        longitude: null,
        locationMatchLevel: 'level_d_unresolved_or_review_required',
        geocodingProvider: 'osm_odbl_local_extract',
        locationSourceType: 'ambiguous_multi_address',
        locationSourceUrl: null,
        sourceLicense: 'none',
        matchedAt: nowIso,
        lastCheckedAt: nowIso,
        reviewStatus: 'needs_review',
        reviewNotes:
          'Địa chỉ gốc chứa 2 phương án số nhà khác nhau ("hoặc ..."). Cần xác minh số nhà chính xác trước khi ghim bản đồ hoặc chỉ đường trực tiếp.',
        fieldVerified: false,
        mapDisplayAllowed: false,
        navigationTargetType: 'search_only',
        navigationTarget: externalSearchQuery,
        landmarkLabel: null,
        googlePlaceId: null,
        externalSearchQuery,
        coordinateRejectedReason: 'AMBIGUOUS_ALTERNATIVE_ADDRESSES',
      });
      continue;
    }

    // ---------------------------------------------------------------------
    // LEVEL A: Strict OSM ODbL Venue Match (Name + Street + House check)
    // ---------------------------------------------------------------------
    if (streetDef && houseInfo) {
      const matchedPoi = matchVenuePoiStrict(
        cand,
        streetDef.canonical,
        houseInfo.normalizedNumber,
        osmCatalog.pois
      );
      if (matchedPoi) {
        results.push({
          candidateId: cand.candidateId,
          vendorId: cand.sourceExternalId,
          originalAddress,
          normalizedAddress,
          latitude: matchedPoi.lat,
          longitude: matchedPoi.lng,
          locationMatchLevel: 'level_a_online_matched_venue',
          geocodingProvider: 'osm_odbl_local_extract',
          locationSourceType: 'osm_poi_odbl',
          locationSourceUrl: matchedPoi.osmUrl,
          sourceLicense: 'ODbL-1.0',
          matchedAt: nowIso,
          lastCheckedAt: nowIso,
          reviewStatus: 'auto_matched',
          reviewNotes: `Khớp quán trực tuyến trên OpenStreetMap: "${matchedPoi.name}" (${matchedPoi.osmType}/${matchedPoi.osmId}). Chưa khảo sát thực địa.`,
          fieldVerified: false,
          mapDisplayAllowed: true,
          navigationTargetType: 'coordinate_dir',
          navigationTarget: `${matchedPoi.lat.toFixed(6)},${matchedPoi.lng.toFixed(6)}`,
          landmarkLabel: null,
          googlePlaceId: null,
          externalSearchQuery,
          coordinateRejectedReason: null,
        });
        continue;
      }
    }

    // ---------------------------------------------------------------------
    // LEVEL B: Fixed Single House Number (or Exact Apartment Block) + Street
    // ---------------------------------------------------------------------
    if (streetDef && houseInfo) {
      // 1) Check exact house-number OSM node/way
      const exactOsmAddr =
        osmCatalog.addressMap.get(`${houseInfo.normalizedNumber}|${streetDef.canonical}`) ??
        (houseInfo.blockCode ? osmCatalog.blockMap.get(houseInfo.blockCode) : undefined);

      if (exactOsmAddr) {
        const coordKey = `${exactOsmAddr.lat.toFixed(5)},${exactOsmAddr.lng.toFixed(5)}`;
        const usedBy = levelBCoordUsage.get(coordKey) ?? [];
        usedBy.push(cand.sourceExternalId);
        levelBCoordUsage.set(coordKey, usedBy);

        results.push({
          candidateId: cand.candidateId,
          vendorId: cand.sourceExternalId,
          originalAddress,
          normalizedAddress,
          latitude: exactOsmAddr.lat,
          longitude: exactOsmAddr.lng,
          locationMatchLevel: 'level_b_address_matched',
          geocodingProvider: 'osm_odbl_local_extract',
          locationSourceType: houseInfo.blockCode ? 'osm_block_odbl' : 'osm_address_odbl',
          locationSourceUrl: exactOsmAddr.osmUrl,
          sourceLicense: 'ODbL-1.0',
          matchedAt: nowIso,
          lastCheckedAt: nowIso,
          reviewStatus: 'auto_matched',
          reviewNotes: `Khớp địa chỉ/lô nhà trên OpenStreetMap (${exactOsmAddr.osmType}/${exactOsmAddr.osmId}). Không xác nhận tên quán thực địa.`,
          fieldVerified: false,
          mapDisplayAllowed: true,
          navigationTargetType: 'coordinate_dir',
          navigationTarget: `${exactOsmAddr.lat.toFixed(6)},${exactOsmAddr.lng.toFixed(6)}`,
          landmarkLabel: houseInfo.blockCode ? `Lô ${houseInfo.blockCode}, Cư xá Thanh Đa` : null,
          googlePlaceId: null,
          externalSearchQuery,
          coordinateRejectedReason: null,
        });
        continue;
      }

      // 2) For slash-alley addresses ("168/35 Nguyễn Gia Trí", "Hẻm 168 Nguyễn Gia Trí", "42/36 Ung Văn Khiêm"):
      //    If the exact OSM alley way ("Hẻm 168 Nguyễn Gia Trí") exists, mark honestly as Level C (Alley Entrance Reference)
      //    when only the alley entrance is known (Section 29: "nếu chỉ khớp đầu hẻm thì hiển thị đúng mức tham khảo,
      //    không gắn như cửa hàng mặt tiền chính xác"), while preserving normalized address in metadata!
      if (houseInfo.isSlashAlley && houseInfo.rootAlleyNumber) {
        const alleyWay = osmCatalog.alleyMap.get(`${houseInfo.rootAlleyNumber}|${streetDef.canonical}`);
        if (alleyWay) {
          const alleyLabel = `Đầu Hẻm ${houseInfo.rootAlleyNumber} ${streetDef.displayName}`;
          results.push({
            candidateId: cand.candidateId,
            vendorId: cand.sourceExternalId,
            originalAddress,
            normalizedAddress,
            latitude: alleyWay.lat,
            longitude: alleyWay.lng,
            locationMatchLevel: 'level_c_landmark_or_area_matched',
            geocodingProvider: 'osm_odbl_local_extract',
            locationSourceType: 'osm_alley_entrance_odbl',
            locationSourceUrl: alleyWay.osmUrl,
            sourceLicense: 'ODbL-1.0',
            matchedAt: nowIso,
            lastCheckedAt: nowIso,
            reviewStatus: 'auto_matched',
            reviewNotes: `Địa chỉ trong hẻm chỉ khớp được tọa độ đại diện tuyến hẻm trên OpenStreetMap (${alleyWay.name || alleyLabel}, ${alleyWay.osmType}/${alleyWay.osmId}); hiển thị mức tham khảo đầu hẻm, không phải số nhà hay cửa quán chính xác.`,
            fieldVerified: false,
            mapDisplayAllowed: true,
            navigationTargetType: 'landmark_dir',
            navigationTarget: `${alleyWay.lat.toFixed(6)},${alleyWay.lng.toFixed(6)}`,
            landmarkLabel: alleyLabel,
            googlePlaceId: null,
            externalSearchQuery,
            coordinateRejectedReason: null,
          });
          continue;
        }
      }

      // 3) Clean, unambiguous house number + recognized Bình Thạnh street,
      //    but no exact OSM address node exists yet -> Level B Address-Only!
      //    ZERO fabricated coordinates (`lat = null, lng = null, mapDisplayAllowed = false`),
      //    enables Google Maps "Chỉ đường đến địa chỉ" (`address_dir`).
      results.push({
        candidateId: cand.candidateId,
        vendorId: cand.sourceExternalId,
        originalAddress,
        normalizedAddress,
        latitude: null,
        longitude: null,
        locationMatchLevel: 'level_b_address_matched',
        geocodingProvider: 'address_normalizer_local',
        locationSourceType: 'normalized_fixed_address_no_osm_node',
        locationSourceUrl: null,
        sourceLicense: 'none',
        matchedAt: nowIso,
        lastCheckedAt: nowIso,
        reviewStatus: 'auto_matched',
        reviewNotes:
          'Địa chỉ số nhà và tuyến đường tại Bình Thạnh rõ ràng, đã chuẩn hóa cho chỉ đường Google Maps. OpenStreetMap chưa có nút số nhà chính xác nên không tự bịa tọa độ ghim pin trên bản đồ.',
        fieldVerified: false,
        mapDisplayAllowed: false,
        navigationTargetType: 'address_dir',
        navigationTarget: normalizedAddress,
        landmarkLabel: null,
        googlePlaceId: null,
        externalSearchQuery,
        coordinateRejectedReason: 'NO_EXACT_OSM_ADDRESS_NODE',
      });
      continue;
    }

    // ---------------------------------------------------------------------
    // LEVEL C: Street Vendors / Corridors / Areas with Real OSM Public Landmark
    // ---------------------------------------------------------------------
    const isStreetOnlyWithoutLandmark =
      !houseInfo &&
      originalAddress.length <= 45 &&
      !/quanh|gần|cổng|chợ|ngã tư|cầu|trường|đh|chung cư|cư xá|bến xe|học viện|công viên|bờ sông|vòng xoay|hẻm|đường ray/i.test(
        originalAddress
      );

    if (!isStreetOnlyWithoutLandmark) {
      const lmMatch = matchPublicLandmark(cand, osmCatalog.landmarks);
      if (lmMatch) {
        results.push({
          candidateId: cand.candidateId,
          vendorId: cand.sourceExternalId,
          originalAddress,
          normalizedAddress,
          latitude: lmMatch.osmItem.lat,
          longitude: lmMatch.osmItem.lng,
          locationMatchLevel: 'level_c_landmark_or_area_matched',
          geocodingProvider: 'osm_odbl_local_extract',
          locationSourceType: 'osm_public_landmark_odbl',
          locationSourceUrl: lmMatch.osmItem.osmUrl,
          sourceLicense: 'ODbL-1.0',
          matchedAt: nowIso,
          lastCheckedAt: nowIso,
          reviewStatus: 'auto_matched',
          reviewNotes: `Khớp mốc công cộng / khu vực bán tham khảo trên OpenStreetMap: "${lmMatch.rule.label}" (${lmMatch.osmItem.osmType}/${lmMatch.osmItem.osmId}). Vị trí thực tế có thể thay đổi theo khung giờ.`,
          fieldVerified: false,
          mapDisplayAllowed: true,
          navigationTargetType: 'landmark_dir',
          navigationTarget: `${lmMatch.osmItem.lat.toFixed(6)},${lmMatch.osmItem.lng.toFixed(6)}`,
          landmarkLabel: lmMatch.rule.label,
          googlePlaceId: null,
          externalSearchQuery,
          coordinateRejectedReason: null,
        });
        continue;
      }
    }

    // ---------------------------------------------------------------------
    // LEVEL D: Unresolved / Street-only without house number or landmark
    // ---------------------------------------------------------------------
    const reasonDetail =
      normAddr.length === 0
        ? 'Thiếu thông tin địa chỉ.'
        : 'Địa chỉ chỉ nêu tên tuyến đường hoặc quá chung chung, chưa có số nhà hay mốc công cộng rõ ràng. Không ghim pin suy đoán.';

    results.push({
      candidateId: cand.candidateId,
      vendorId: cand.sourceExternalId,
      originalAddress,
      normalizedAddress,
      latitude: null,
      longitude: null,
      locationMatchLevel: 'level_d_unresolved_or_review_required',
      geocodingProvider: 'osm_odbl_local_extract',
      locationSourceType: 'unresolved_address',
      locationSourceUrl: null,
      sourceLicense: 'none',
      matchedAt: nowIso,
      lastCheckedAt: nowIso,
      reviewStatus: 'unresolved',
      reviewNotes: reasonDetail,
      fieldVerified: false,
      mapDisplayAllowed: false,
      navigationTargetType: 'search_only',
      navigationTarget: externalSearchQuery,
      landmarkLabel: null,
      googlePlaceId: null,
      externalSearchQuery,
      coordinateRejectedReason: 'VAGUE_OR_STREET_ONLY_ADDRESS',
    });
  }

  return results;
}

export function mapDbEnrichmentRowToPublicView(
  row: Record<string, unknown>,
  isDuplicateReview?: boolean
): LocationEnrichmentPublicView {
  const level = String(
    row.location_match_level ?? 'level_d_unresolved_or_review_required'
  ) as LocationMatchLevel;
  const lat = typeof row.latitude === 'number' ? row.latitude : null;
  const lng = typeof row.longitude === 'number' ? row.longitude : null;
  const license = String(row.source_license ?? 'none');
  const provider = String(row.geocoding_provider ?? 'unknown');

  const coordCheck =
    lat !== null && lng !== null
      ? validateEnrichedCoordinate({
          latitude: lat,
          longitude: lng,
          sourceLicense: license,
          geocodingProvider: provider,
        })
      : { valid: false, reason: 'MISSING_COORDINATES' };

  const reviewStatus = String(row.review_status ?? 'unresolved') as LocationReviewStatus;
  const mapDisplayAllowed =
    Boolean(row.map_display_allowed) &&
    reviewStatus !== 'revoked' &&
    level !== 'level_d_unresolved_or_review_required' &&
    coordCheck.valid;

  return {
    vendorId: String(row.vendor_id ?? ''),
    originalAddress: String(row.original_address ?? ''),
    normalizedAddress: String(row.normalized_address ?? ''),
    latitude: mapDisplayAllowed ? lat : lat !== null && coordCheck.valid ? lat : null,
    longitude: mapDisplayAllowed ? lng : lng !== null && coordCheck.valid ? lng : null,
    locationMatchLevel: level,
    geocodingProvider: provider,
    locationSourceType: String(row.location_source_type ?? 'unresolved'),
    locationSourceUrl:
      typeof row.location_source_url === 'string' && row.location_source_url.trim()
        ? row.location_source_url.trim()
        : null,
    sourceLicense: license,
    matchedAt: String(row.matched_at ?? ''),
    lastCheckedAt: String(row.last_checked_at ?? ''),
    reviewStatus,
    reviewNotes: String(row.review_notes ?? ''),
    // Hard invariant: online enrichment NEVER asserts field verification
    fieldVerified: false,
    mapDisplayAllowed,
    navigationTargetType: String(
      row.navigation_target_type ?? 'search_only'
    ) as LocationNavigationTargetType,
    navigationTarget:
      typeof row.navigation_target === 'string' && row.navigation_target.trim()
        ? row.navigation_target.trim()
        : null,
    landmarkLabel:
      typeof row.landmark_label === 'string' && row.landmark_label.trim()
        ? row.landmark_label.trim()
        : null,
    googlePlaceId:
      typeof row.google_place_id === 'string' && row.google_place_id.trim()
        ? row.google_place_id.trim()
        : null,
    externalSearchQuery: String(row.external_search_query ?? ''),
    coordinateRejectedReason:
      typeof row.coordinate_rejected_reason === 'string' && row.coordinate_rejected_reason.trim()
        ? row.coordinate_rejected_reason.trim()
        : null,
    isDuplicateReview,
  };
}
