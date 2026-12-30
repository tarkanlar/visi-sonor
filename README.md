# Visi-Sonor

Play a version of Magnifico’s instrument from *Foundation* on your Mac trackpad. Put two fingers down, twist them like a dial, then sweep a third finger between them to pluck a note. The brass keys, light trails and sound respond together.

**[Play in your browser](https://visi-sonor.pumpit.app/)** · **[Download for Mac](https://github.com/tarkanlar/visi-sonor/releases/latest/download/Visi-Sonor.dmg)** · [Mac setup](#play-on-a-mac) · [Build from source](#build-from-source)

![The Visi-Sonor's animated hands playing a chord beside the glowing instrument](docs/duet.jpg)

## Try the demo

The [website](https://visi-sonor.pumpit.app/) and [Mac app](https://visi-sonor.pumpit.app/#mac) start on **Original**, a playable voice sampled from Magnifico’s performance in *Foundation*. Select **Magnifico** to play over the scene with your own notes. Select **Instrument** to return to the 3D view.

- **Demo** plays the recorded opening solo. In the 3D view, the scene, light trails and animated hands follow the same clock. Switch views, scrub or play along without restarting.
- **Shift+Enter** plays the longer scene. **P** plays the same part through the instrument using the selected voice. On a touchscreen, open **?** and choose **Full scene** or **Play on instrument**.
- Press **Esc** to stop. For a different sound, try **Aria** for breath and strings, **Cipher** for mechanical echoes or **Abyss** for low brass.

In a browser, drag on the instrument, touch the screen or play the middle row of your keyboard. Use the Mac app for direct multi-finger trackpad input and haptic feedback. The [standalone HTML](https://github.com/tarkanlar/visi-sonor/releases/latest/download/Visi-Sonor.html) is a lightweight offline edition with the three synth voices and two-hand lesson. The Mac download includes the sampled voice and videos for offline use.

## Play on a Mac

Requires macOS 13 or later on Apple silicon or Intel. The [ZIP](https://github.com/tarkanlar/visi-sonor/releases/latest/download/Visi-Sonor-macOS-universal.zip) contains the same app.

1. [Download Visi-Sonor.dmg](https://github.com/tarkanlar/visi-sonor/releases/latest/download/Visi-Sonor.dmg), open it and drag **Visi-Sonor** to **Applications**.
2. Open **Visi-Sonor** from Applications.
3. Press **T** to play. Touch the trackpad anywhere without clicking. Press **Esc** to get your cursor back.

**If macOS can’t verify Visi-Sonor**, the app is ad hoc signed and Apple hasn’t notarized it. Only proceed if you trust this download. After trying to open it, go to **System Settings → Privacy & Security**, find Visi-Sonor, choose **Open Anyway** if available and confirm. Stop if macOS reports damage or malware. See [Apple’s guide to opening apps](https://support.apple.com/en-us/102445).

Hold a finger near the left edge for bass and play higher notes with your right hand. Glide sideways to bend pitch. Move toward the keyboard to brighten the tone.

The app processes touches on your Mac. The optional private MultitouchSupport framework provides contact area and pressure signals on compatible devices. Pressure is an estimate and some devices share the reading between fingers. The AppKit fallback uses a fixed intensity. System gestures and hardware affect how many touches register.

## Controls

| Gesture or key | Result |
| --- | --- |
| Twist or spread two fingers | Change the tone or widen the harmony |
| Press more firmly on a supported pad | Swell a note |
| Sweep a third finger across two held touches | Pluck the invisible string |
| **1** / **2** / **3** | Select Aria, Cipher or Abyss |
| **B** / **Shift+B** | Run the one-hand lesson or two-hand demo |
| **Enter** / **Shift+Enter** | Play the solo / full scene, or stop playback |
| **4** / **M** | Select Original / switch between Magnifico and the 3D instrument |
| **V** / **P** | Toggle split view during playback / play the transcription on the instrument |
| **A S D F G H J K L** / **Space** | Play notes / sustain |
| **R** | Start and finish a gesture loop of up to 24 seconds |
| **Shift+L** | Play or stop the loop |
| **?** | Show the playing guide |

The bottom-left tuning panel controls the key, scale, pitch snap, space and Mac haptics. Loops live in memory until you clear them or close the app.

## Build from source

Use Node.js 24 or later with npm. Mac builds also need the Xcode Command Line Tools.

```sh
git clone https://github.com/tarkanlar/visi-sonor.git
cd visi-sonor
npm ci
npm run mac
open Visi-Sonor.app
```

`npm run mac` builds for the current Mac. Use `npm run mac:universal` for both architectures. For the browser, use `npm run dev` or `npm run build` to create a standalone `dist/index.html`.

To package the universal app as a disk image, run `bash mac/dmg.sh` with `uvx` installed. It uses `dmgbuild` 2.0.0, checks both architectures and their ad hoc signatures, and verifies `release/Visi-Sonor.dmg` after mounting it.

The hosted website uses Pumpit artwork separate from the MIT-licensed code. `npm run deploy` includes `pumpit-motion.svg` and `pumpit-lockup.svg` from `local/brand/` when available. Other builds display the website link as text in the browser.

The source checkout contains the synth, the 3D instrument and the hand lessons. A standard build ignores `local/` and uses the two-hand lesson for **Demo**. With your own recordings and analysis in the formats described in [scripts/notices.mjs](scripts/notices.mjs), `npm run mac:local` can include optional media.

The performance build requires the complete asset set in `local/`, including the guide portrait `Magnifico.jpg`, the sample bank, the timing and fingering files, and the three video clips. Use `npm run test:magnifico` to build and test this version, or `npm run mac:magnifico` to package a universal app. The hosted deployment uses the same performance build.

## Tests

```sh
npx playwright install chromium
npm test
bash mac/check.sh
```

The Mac-only command checks native touch handling and loads the built instrument in WebKit. Two optional media tests skip when their local inputs are absent. Hardware sensitivity needs a physical trackpad.

## Credits

An unofficial fan project by [Tarkan Anlar](https://github.com/tarkanlar). Inspired by *Foundation* and built after [Handpan](https://github.com/tarkanlar/handpan). No affiliation with the series.

Code is available under the [MIT license](LICENSE). The *Foundation* clips, samples and music in the website and Mac release are separate from the source code and excluded from that license. The animated hands use the [WebXR generic hand](https://github.com/immersive-web/webxr-input-profiles/tree/main/packages/assets/profiles/generic-hand) with its [MIT notice](src/lesson/LICENSE-hand.txt). The build includes notices for Three.js, Lucide and the bundled fonts.
