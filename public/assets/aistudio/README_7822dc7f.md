# GÓC ĂN NGON — Motion & Interaction Reference Pack V1.0

Source: user-uploaded 1795592072328_858773229804839980_8054839027614720526.mp4 (22.036 s, 576×1024, ~29.97 fps, H.264). Video films a laptop showing a café website, then a TikTok outro. The browser appears to show a local file, not a verified public URL. The original clip includes the visible creator watermark @sitebuilt.tiktok. All extracts are internal research references only, not production assets. Do not publish, strip attribution, or embed them in the website.

## How to use with Codex
Copy this directory into `references/motion/` in the existing repository, preserving subdirectories. Send the text in `MASTER_MOTION_PROMPT.md` to the existing Codex conversation, together with the established V3.2 design prompt / documents. If GIF cannot be read as animation, the timestamped JPEG contact sheets and JSON supply the relevant sequence and parameters. Do not upload a ZIP to a UI that rejects ZIPs; extract locally first.

- `MOTION_DESIGN_SYSTEM.md`: source observations, adaptation, implementation guidance, limits.
- `ANIMATION_SPEC.json`: proposed motion tokens and per-pattern technical specification, NOT extracted CSS.
- `MASTER_MOTION_PROMPT.md`: execution prompt.
- `ACCEPTANCE_TESTS.md`: acceptance and regression tests.
- `storyboard/detail0.jpg` (0–3s), `detail1.jpg` (3–8s), `detail2.jpg` (8–13s), `detail3.jpg` (13–18s): cropped timestamped source frames.
- `motion_clips/`: 5 GIFs sampled at 10 fps, cropped to screen region; preserve visible attribution where present. Each GIF replays a segment of the source, not a newly implemented animation. Cropping may omit watermark outside the screen crop; original attribution remains stated here and in each file's context.

## Limitations
Actual website DOM, CSS, JS, animation library, fonts, hover behaviors, mobile behavior and exact durations are not accessible from this filmed clip. Motion blur, doubled text, camera shake and possible video editing are not reliable evidence of website effects. Proposed numbers are implementation defaults, not measurements of source animations. Do not reproduce mismatched menu labels and photos in the original. User has not yet approved the latest homepage, Starife license/glyph coverage, or final preview assets. No repository changes were made or code tested here.
