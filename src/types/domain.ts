export type DataMode = 'demo' | 'production';
export type VendorStatus = 'draft' | 'pending' | 'published' | 'paused' | 'rejected';
export type VendorType = 'street_cart' | 'small_stall' | 'family_eatery';
export type MealCategory = 'full_meal' | 'light' | 'snack';
export type ServiceMode = 'any' | 'takeaway' | 'dine_in';

export interface DemoVendorRecord {
  id: string;
  slug: string;
  name: string;
  vendor_type: VendorType;
  description: string;
  story: string | null;
  story_approved: boolean;
  status: VendorStatus;
  is_demo: boolean;
  screening_status: 'clear' | 'pending' | 'flagged';
  blocking_flag: boolean;
  verified_at: string;
  expires_at: string;
  service_minutes: number | null;
  takeaway: boolean;
  dine_in: boolean;
  approved_photo_keys: string[];
}

export interface DemoMenuItemRecord {
  id: string;
  vendor_id: string;
  name: string;
  price_vnd: number;
  category: MealCategory;
  taste_tags: string[];
  ingredients: string[];
  ingredients_complete: boolean;
  cross_contact_known: boolean;
  cross_contact_ingredients: string[];
  vegetarian: boolean | null;
  available: boolean;
}

export interface DemoSellingPointRecord {
  id: string;
  vendor_id: string;
  label: string;
  lat: number;
  lng: number;
  is_public_approved: boolean;
  location_reviewed: boolean;
  is_demo: boolean;
}

export interface DemoScheduleRecord {
  id: string;
  point_id: string;
  weekday_iso: number;
  start_local: string;
  end_local: string;
  active: boolean;
  confirmed_at: string | null;
  confirmed_until: string | null;
  override_status: 'closed' | 'sold_out' | null;
}

export interface DemoConsentRecord {
  id: string;
  vendor_id: string;
  scope: {
    profile: boolean;
    point: boolean;
    photos: boolean;
    story: boolean;
  };
  granted_at: string;
  expires_at: string | null;
  revoked_at: string | null;
  is_demo: boolean;
}

export interface DemoLandmark {
  id: string;
  label: string;
  lat: number;
  lng: number;
  is_demo: boolean;
}

export interface DemoContext {
  data_mode: DataMode;
  now: string;
  landmarks: DemoLandmark[];
  notice: string;
}

export interface PublicMenuProjection {
  id: string;
  name: string;
  priceVnd: number;
  category: MealCategory;
  tasteTags: string[];
  vegetarian: boolean | null;
  ingredients: string[];
  ingredientsComplete: boolean;
  crossContactKnown: boolean;
  crossContactIngredients: string[];
}

/**
 * Explicit safe public projection — excludes all private fieldwork,
 * internal reviewer IDs, consent evidence, and unapproved stories/photos.
 */
export interface PublicVendorSummary {
  id: string;
  slug: string;
  name: string;
  vendorType: VendorType;
  description: string;
  approvedStory: string | null;
  photoUrl: string;
  isDemo: boolean;
  verifiedAt: string;
  expiresAt: string;
  serviceMinutes: number | null;
  takeaway: boolean;
  dineIn: boolean;
  pointLabel: string;
  pointCoords: { lat: number; lng: number };
  distanceMeters: number;
  estimatedMinutes: number | null;
  scheduleSummary: string;
  isScheduledOpenNow: boolean;
  featuredItem: PublicMenuProjection;
  menuItems: PublicMenuProjection[];
  minPriceVnd: number;
  maxPriceVnd: number;
  sourceLabel: string;
}

export interface LandingQuickFilter {
  category: 'all' | MealCategory;
  maxPriceVnd: number | null;
  serviceMode: ServiceMode;
}
