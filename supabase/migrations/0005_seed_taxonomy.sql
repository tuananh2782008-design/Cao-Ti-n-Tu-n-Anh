-- ============================================================================
-- GÓC ĂN NGON — Phase 5A Migration 0005: Seed 2-Level Food Taxonomy
-- Matches FILTER specification (6 Level-1 + 17 Level-2 categories)
-- ============================================================================

INSERT INTO public.food_categories (id, parent_id, level, label_vi, sort_order) VALUES
  ('com', NULL, 1, 'Cơm', 1),
  ('bun_pho', NULL, 1, 'Bún, Phở & Món nước', 2),
  ('chay', NULL, 1, 'Chay', 3),
  ('lau_nuong', NULL, 1, 'Lẩu & Nướng', 4),
  ('an_vat', NULL, 1, 'Đồ ăn vặt', 5),
  ('nuoc_uong', NULL, 1, 'Nước uống', 6),

  ('com_phan', 'com', 2, 'Cơm phần', 11),
  ('com_tam', 'com', 2, 'Cơm tấm', 12),
  ('com_ga', 'com', 2, 'Cơm gà', 13),

  ('pho', 'bun_pho', 2, 'Phở', 21),
  ('bun', 'bun_pho', 2, 'Bún', 22),
  ('hu_tieu_mi', 'bun_pho', 2, 'Hủ tiếu / Mì', 23),

  ('com_chay', 'chay', 2, 'Cơm chay', 31),
  ('mon_nuoc_chay', 'chay', 2, 'Món nước chay', 32),
  ('lau_chay', 'chay', 2, 'Lẩu chay', 33),
  ('banh_mi_chay', 'chay', 2, 'Bánh mì chay', 34),

  ('lau', 'lau_nuong', 2, 'Lẩu', 41),
  ('nuong', 'lau_nuong', 2, 'Nướng', 42),

  ('do_chien', 'an_vat', 2, 'Đồ chiên', 51),
  ('do_lanh', 'an_vat', 2, 'Đồ lạnh', 52),
  ('an_vat_khac', 'an_vat', 2, 'Ăn vặt khác', 53),

  ('ca_phe_tra_sua', 'nuoc_uong', 2, 'Cà phê & Trà sữa', 61),
  ('nuoc_giai_khat', 'nuoc_uong', 2, 'Nước ép, Sinh tố & Giải khát', 62)
ON CONFLICT (id) DO UPDATE SET
  label_vi = EXCLUDED.label_vi,
  sort_order = EXCLUDED.sort_order;
