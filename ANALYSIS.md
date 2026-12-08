# Website Frontend Analysis: `/main/home`

## 1. Tech Stack & Architecture
- **Framework**: React Native Web via Expo Web (`/_expo/static/js/web/entry-*.js`)
- **Iconography**: `@expo/vector-icons` (`MaterialCommunityIcons` `.ttf` webfont)
- **Backend / Auth**: Firebase Authentication (`identitytoolkit.googleapis.com/v1/accounts:lookup`) and Cloud Firestore real-time streaming (`firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel` & `Write/channel`)
- **Rendering**: Client-side rendered SPA inside a full-height dark shell (`#08080A`), with a centered `max-width: 720px` scrollable container.

---

## 2. Network Requests Summary
During page load and active session on `/main/home`:
- `GET /main/home` (`text/html`, 200) — SPA HTML shell
- `GET /_expo/static/js/web/entry-*.js` (`application/x-javascript`, 200) — Main Expo Web JS bundle
- `GET /assets/assets/icon.*.png` (`image/webp`, 200) — App icon asset
- `GET /assets/node_modules/@expo/vector-icons/.../MaterialCommunityIcons.*.ttf` (`font/ttf`, 200) — Icon font
- `POST https://identitytoolkit.googleapis.com/v1/accounts:lookup` (`application/json`, 200) — Current user session lookup
- `GET/POST https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel` & `Write/channel` (`text/plain`, 200) — Real-time subscription/user state sync

*(In our frontend clone, all backend/auth/Firestore interactions will be mocked with local state and placeholder data.)*

---

## 3. Layout & DOM Structure

The page uses a single-column vertical layout centered horizontally (`margin: 0 auto`, `max-width: 720px`, `padding: 24px 24px 32px`) on a `#08080A` canvas.

1. **Header (`Navbar` / Top Bar)**
   - **Left**: Brand mark (`44x44px`, `border-radius: 12px`) + Brand title (`26px`, weight `800`) + 1-line tagline (`12.5px`, `rgba(255,255,255,0.42)`).
   - **Right**:
     - `"Get the app"` pill button (`height: 33px`, `padding: 8px 16px`, `gap: 4px`, `border-radius: 12px`, `bg: rgba(255,255,255,0.04)`, `border: 1px solid rgba(255,255,255,0.1)`).
     - Circular icon button (`44x44px`, `border-radius: 22px`, `bg: #191920`, `border: 1px solid rgba(255,255,255,0.1)`).

2. **Primary Action Cards (3 Stacked Hero Cards)**
   - 3 full-width horizontal cards (`height: 84px`, `border-radius: 16px`, `bg: #CBCBD2`, `padding: 8px 16px 8px 8px`, `gap: 16px`, vertical spacing `16px` between cards).
   - Each card contains:
     - Left white icon tile (`68x68px`, `border-radius: 12px`, `bg: #FFFFFF`, centered `30px` dark icon `#0A0A0C`).
     - Right text stack: Title (`22px`, weight `800`, `#0A0A0C`, `letter-spacing: -0.4px`) + Subtitle (`13.5px`, weight `400`, `line-height: 18px`, `rgba(10,10,12,0.62)`).
   - Cards on original:
     1. *Editing* — *"Fine-tune your edit here"*
     2. *Prompt* — *"Build your edit from the transcript"*
     3. *Open the sample* — *"A finished twelve-second piece to take apart"*

3. **Secondary Navigation Rows (2 Stacked List Cards)**
   - Full-width rows (`height: 52px`, `border-radius: 12px`, `bg: #101014`, `border: 1px solid rgba(255,255,255,0.1)`, `padding: 0 16px`, `gap: 8px`, vertical spacing `16px`).
   - Left icon (`20px`, `rgba(255,255,255,0.68)`), middle title (`15px`, weight `600`, `#FFFFFF`) + optional subtitle (`12px`, `rgba(255,255,255,0.42)`), right chevron (`18px`, `rgba(255,255,255,0.42)`).

4. **Quick Resource Grid (3-Column Row)**
   - 3 equal-width columns (`gap: 8px`–`12px`), each containing:
     - Rounded square/rectangular tile (`height: 104px`, `border-radius: 16px`, `bg: #191920`, `border: 1px solid rgba(255,255,255,0.1)`), centered `30px` icon (`rgba(255,255,255,0.68)`).
     - Centered label below tile (`13.5px`, weight `600`, `rgba(255,255,255,0.68)`, `margin-top: 4px`).
   - Items: *Tutorial*, *Guide*, *Version*.

5. **Support / CTA Banner (Footer Card)**
   - Full-width card (`min-height: 73px`, `border-radius: 16px`, `bg: #101014`, `border: 1px solid rgba(255, 159, 67, 0.42)`, `padding: 16px`, `gap: 8px`).
   - Left circular badge (`40x40px`, `border-radius: 20px`, `bg: rgba(255, 159, 67, 0.14)`) with `22px` `#FF9F43` heart icon.
   - Middle text: Title (`15px`, weight `700`, `#FFFFFF`) + Subtitle (`12.5px`, `rgba(255,255,255,0.42)`).
   - Right pill CTA button (`height: 40px`, `padding: 0 16px`, `border-radius: 9999px`, `bg: #FF9F43`, text `14px` weight `800` `#0A0A0C`).

---

## 4. Design Tokens

### Colors
| Token | Value | Usage |
|---|---|---|
| `--bg-canvas` | `#08080A` | Root page background |
| `--bg-row` | `#101014` | Secondary list rows & support banner |
| `--bg-tile` | `#191920` | 3-col resource tiles & circular header button |
| `--bg-pill` | `rgba(255, 255, 255, 0.04)` | "Get the app" header pill |
| `--bg-card-primary` | `#CBCBD2` | Primary action cards |
| `--bg-card-icon` | `#FFFFFF` | White icon box inside primary cards |
| `--border-subtle` | `rgba(255, 255, 255, 0.10)` | Hairline borders on dark cards/buttons |
| `--border-accent` | `rgba(255, 159, 67, 0.42)` | Support banner border |
| `--text-primary` | `#FFFFFF` | Headings & primary dark-mode labels |
| `--text-secondary` | `rgba(255, 255, 255, 0.68)` | Icons & 3-col labels |
| `--text-muted` | `rgba(255, 255, 255, 0.42)` | Tagline, subtitles, chevrons |
| `--text-on-light` | `#0A0A0C` | Primary card titles, icons, Support button text |
| `--text-on-light-muted` | `rgba(10, 10, 12, 0.62)` | Primary card subtitles |
| `--accent-orange` | `#FF9F43` | Support CTA button & heart icon |
| `--accent-orange-tint` | `rgba(255, 159, 67, 0.14)` | Support heart circle background |

### Typography
- **Font Family**: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`
- **Brand Title**: `26px`, weight `800`, tracking `-0.6px`
- **Primary Card Title**: `22px`, weight `800`, tracking `-0.4px`
- **Primary Card Subtitle**: `13.5px`, weight `400`, line-height `18px`
- **Row Title / Banner Title**: `15px`, weight `600`–`700`
- **CTA Pill Text**: `14px`, weight `800`
- **Tile Label / Header Pill**: `13px`–`13.5px`, weight `600`
- **Tagline / Row Subtitle**: `12px`–`12.5px`, weight `400`

### Shadows & Borders
- Flat dark elevation system: **no drop shadows** (`box-shadow: none`).
- Depth is communicated via surface luminance steps (`#08080A` -> `#101014` -> `#191920` -> `#CBCBD2`) and `1px` (`0.74px` hairline) translucent borders.

---

## 5. Animations & Interactions
- Every interactive button/card has `transition: all` (CSS transitions for opacity/background/transform on hover and active press).
- Subtle press feedback (scale down slightly / opacity shift on active tap) and smooth hover brightening on dark cards and subtle darkening/lift on light primary cards.
- Staggered entrance fade-up on initial load for crisp modern feel.
- Responsive behavior:
  - **Mobile (`400px`)**: Full-width cards inside `24px` horizontal padding; long subtitles wrap cleanly to 2 lines.
  - **Desktop (`1280px+`)**: Container stays centered with `max-width: 720px` (672px inner content width), surrounded by `#08080A` negative space.
