# Logo

| File            | Use it for                                                     |
| --------------- | -------------------------------------------------------------- |
| `mark.png`      | The u alone, on any background                                 |
| `app-icon.png`  | The app icon with the shape and the shadow of an icon on a Mac |
| `mark-flat.svg` | The u without gloss, for print and very large sizes            |
| `mark-mono.svg` | The u in one colour, which is the colour of the text around it |

The colours are violet `#8b5cf6`, rose `#f43f5e`, amber `#fbbf24` and emerald `#34d399`, always in this
order from left to right. The u stands alone, without the name next to it.

The icons of the web app are in `apps/web/public`. All of them come from `mark.png`, with its bubbles, in the
exact middle of the square: change the mark, then run `node docs/brand/make-icons.mjs`. Behind them is
almost white, with a breath of the four colours and a line of light, and the u has a soft shadow, because the glass
around it disappears on white. `icon-180.png` and `icon-maskable.png` fill the whole square, because phones cut the
shape themselves. `logo.png` has nothing behind it.
