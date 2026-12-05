Feature specifications
ID
	Route / component
	Requirements / states
	F01
	/
	editorial hero, CTAs, discovery cards, story previews, mission, footer; real impact only, no fabricated counters.
	F02
	/food-session
	4 quick steps (meal, budget, time, landmark/radius) + optional preferences; back preserves selection, explicit submit; intended time defaults now, user can change. Required meal has any option. Dietary exclusions available before submit.
	F03
	/results
	0–5 distinct vendors; one matched item with exact price; reason chips; edit filters, explore; no rank by quality. Show actual count, not always 5.
	F04
	server recommendation
	shared gate, item-level filter, relevance bands, exposure-aware ranking; explain rules on /trust.
	F05
	/surprise
	quick limits, reveal one, two rerolls; skip to Food Session anytime. Display remaining rerolls and no-result states. Reduced motion.
	F06
	/explore
	list and map sync; price/category/time/radius; clicking card focuses marker; schedule labels; map error list fallback. No fabricated real coordinates.
	F07
	/vendors/[slug]
	approved photo, name, matched price/menu, hours, point landmark, date/source per field, approved story, directions and reports. Unpublished returns 404/generic unavailable.
	F08
	/trust, dialogs
	explain limits of field observations; structured feedback: purchase yes/no, first discovery yes/no/unknown, info accuracy, rating optional (internal), comments; separate report categories and urgent instructions.
	F09
	/admin/*
	login, overview, vendor CRUD, menu, points/schedules, consent/fieldwork, review queue, audit history, publish/pause/reinstate; prevent accidental publish, validation and preview.
	F10
	admin analytics
	date range and mode filter, coverage, N/I, generation/impression distinction, export de-identified CSV; exclude demo and internal staff from pilot.
	F11
	/about, /privacy, /stories
	mission, opt-out/contact, privacy, source policy, only approved stories and substantiated metrics.
	

All pages: mobile-first, semantic labels, loading/error/empty states, no inert CTA, no mandatory account. Error messages Vietnamese; retain user inputs when recoverable. Public API revalidates eligibility before read, including direct URLs, stories and cached results. No map link in demo.
Vietnamese microcopy
* “Tìm món hợp gu” / “Để Góc Ăn chọn” / “Tự mình khám phá”.
* Empty: “Chưa tìm thấy món phù hợp với các giới hạn bạn chọn. Bạn có thể sửa tiêu chí.”
* Schedule: “Dự kiến đang bán theo lịch” vs “Đã xác nhận lúc …”; never infer confirmed state.
* “Đã ghi nhận thông tin thực địa ngày …; không phải chứng nhận an toàn thực phẩm.”
* “Khoảng cách đường thẳng ước tính; thời gian thực tế có thể khác.”
* Demo: “DỮ LIỆU MÔ PHỎNG – không phải điểm bán thực tế.”