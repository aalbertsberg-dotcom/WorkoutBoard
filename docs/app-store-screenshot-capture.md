# WorkSet App Store screenshot capture

Use the actual accepted iOS build and a dedicated synthetic review account. No invented screens, personal information, real routes, or unshipped features. Capture after interface acceptance; retain original screenshots. No public upload authorized yet.

| Order | Screen | Suggested caption (optional) | Synthetic setup |
| --- | --- | --- | --- |
| 1 | Today | Your training. Your way. | Program day and daily workout available |
| 2 | Active strength session | Track every set | Sample exercise, sets, reps and weights |
| 3 | Plan | Follow a training program | Week preview with scheduled sessions |
| 4 | Progress | See your strength improve | Synthetic completed workouts and trends |
| 5 | Food & Water | Fuel your fitness | Sample food and hydration entries |
| 6 | Together | Train together | Consenting synthetic friend and optional shared workout |

Use genuine device or iOS simulator capture of the final app, not Android or desktop browser screenshots. Apple's current required iPhone display category is Dynamic Island (medium): 1179×2556 or 1206×2622 portrait. Capture all six at one of those native sizes. Optional large Dynamic Island set: 1260×2736, 1290×2796 or 1320×2868. If the final archive supports iPad, capture the six screens at 2064×2752 or 2048×2732 (13-inch). Use matching native sizes and consistent portrait orientation. Apple permits PNG/JPEG without alpha or transparency. Recheck the current upload requirements, including iPhone Duo requirements for iOS 27.1 SDK builds starting April 2027. Do not stretch small captures into misleading device images. Optional marketing text must not obscure UI; do not use fabricated activity.

Before uploading: check actual pixels, no alerts/keyboard unless intentionally shown, no real names/emails/photos/routes, no secrets, no outdated build labels or claims. Check App Store Connect product page preview. App previews are optional. Store raw images outside public Git unless approved; review final assets with owner.

Reference: https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications

## Asset validation

Place six original, opaque PNG or JPEG captures in a local `iphone-medium` subdirectory, optionally `iphone-large`, and `ipad-13` when supported. File stems in listing order: `01-today`, `02-active-workout`, `03-plan`, `04-progress`, `05-food-water`, `06-together`. From the repository after npm ci, run:

```sh
node scripts/verify-app-store-assets.mjs /path/to/captures --ipad
```

Omit --ipad only if the accepted app bundle is iPhone-only. Validator checks file format, pixel dimensions, consistency, alpha, EXIF orientation, decoding and all six expected names. It does not establish that the screenshot is genuine or free of personal information; visually inspect all captures and confirm App Store Connect acceptance. Do not resize captures merely to pass this script.
