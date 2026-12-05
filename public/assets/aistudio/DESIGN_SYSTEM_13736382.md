Design system
Visual basis: references/design/01-original-website.png supplied by user. Keep street-food editorial identity; reference labels/data are not real listings. Mobile-first, clear actions before large banner. No generic SaaS on public site, glossy AI imagery or excessive animation.


Token
	HEX
	Use
	primary
	#35482E
	hero, primary CTA, dark green headings
	background
	#F5EEDC
	warm paper
	accent
	#B96D43
	decorative terracotta, not small white text unless contrast verified
	secondary
	#79865A
	muted olive, decorative
	highlight
	#D4AD59
	highlights, black text
	text
	#302C25
	main body
	surface
	#FFFAF0
	cards
	action-accent
	#934B2B
	darker action with white text (verify contrast)
	error
	#9B2929
	warning copy, no safety grade
	

Typography Be Vietnam Pro 400–900; optional Lora for story quotes if Vietnamese glyphs work; self-host only with valid license or system fallback. Body 16px, label 14px, H1 mobile 32–40px desktop 48–64px; hierarchy consistent. Spacing 4/8px grid, 8–12px radius, subtle border/shadow. Touch targets 44px preferred. Verify WCAG 2.2 AA contrast and focus; keyboard/screen reader labels, reduced-motion, 200% zoom, no horizontal overflow.
Component inventory
Header/mobile nav; EditorialHero; CTA card; PreferenceStep; FilterChips; ResultCard; VendorCard; ProvenancePanel; ScheduleStatus; StoryCard; MapList; Empty/Error/Loading; FeedbackDialog; ReportDialog; AdminTable; StatusPill; ConfirmDialog; DashboardMetric.
Breakpoints
<640px one column, map/list toggle; 640–1023px two cards; >=1024px results grid or split map/list. Header nav collapses. Photo crop 4:3 cards, 16:9 hero; descriptive alt text, no photos of real vendors without consent. Use local synthetic SVG assets from public/images/demo until approved originals. Admin data tables responsive with horizontal scroll confined to table.
Screen references
See references/design/README.md. UI content: price + meal first, then location/time and reason, then story. Do not give “verified safe” visual cues; source label is plain text with explanation. Demo badge visible on every demo surface.