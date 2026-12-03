# TEM hero media asset handoff

The three-product hero uses three independent source assets:

- `public/assets/bread-loaf.webp` — existing bread product image.
- `public/assets/coca-cola-can.webp` — existing cropped, transparent Coca-Cola image. Keep it as a partial product reveal; it is intentionally layered behind the bread and chips rather than stretched or reconstructed.
- `public/assets/tem-chips.mp4` — the supplied chips footage. This binary asset must be added at this exact path for the scroll-scrubbed video layer to render.

The hero's GSAP ScrollTrigger timeline reveals the Coca-Cola image first, brings the bread forward, then fades and scrubs the chips video before the R49 combination reveal. The video is muted and inline to keep the hero silent and mobile-friendly.

Before merging, verify the video asset returns HTTP 200, test the full scroll sequence on desktop and mobile, and check the reduced-motion experience.