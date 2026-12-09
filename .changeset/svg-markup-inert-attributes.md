---
'@flamboyantengineer/ui-components': minor
---

`SvgMarkup` keeps untrusted drawings inert and inside their box. Parsed markup no longer keeps `data-*` attributes, ARIA attributes other than `aria-label`, `aria-labelledby`, `aria-describedby` and `aria-hidden`, or roles other than `img`, `graphics-*`, `presentation` and `none`, so a drawing inside a row, card or slide cannot redirect the press and drag handlers that read them. Animations written directly in the root may no longer change the root's overflow, transform, opacity, size or other attributes the root itself may not keep. A refused `begin` becomes `indefinite` instead of starting the animation at once, an animation whose `end` is refused is dropped, `repeat(n)` and `accessKey(c)` timing is kept, and only `expression(` (not the word) refuses a value.
