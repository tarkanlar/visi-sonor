# Visi-Sonor

Play a version of Magnifico’s instrument from *Foundation* on your Mac trackpad. Put two fingers down, twist them like a dial, then sweep a third finger between them to pluck a note. The brass keys, light trails and sound respond together.

**[Play in your browser](https://visi-sonor.pumpit.app/)** · **[Download for Mac](https://github.com/tarkanlar/visi-sonor/releases/latest/download/Visi-Sonor-macOS-universal.zip)** · [Build from source](#build-from-source)

![The Visi-Sonor's animated hands playing a chord beside the glowing instrument](docs/duet.jpg)

## Try the demo

Click **Demo** to watch both hands play an original piece. Switch voices mid-phrase to hear the difference. **Aria** blends breath and strings, **Cipher** adds mechanical echoes and **Abyss** brings in low brass. Press **Esc** to stop.

In a browser, drag on the instrument, touch the screen or play the middle row of your keyboard. Direct multi-finger Mac trackpad input and haptic feedback need the Mac app. For offline browser use, download [Visi-Sonor.html](https://github.com/tarkanlar/visi-sonor/releases/latest/download/Visi-Sonor.html) and open it locally.

The public build includes three synthesized voices, the animated lessons and original music. The comparison video uses a sampled voice created from a scene. The show's footage, sampled voice and transcription are excluded from this release.

## Play on a Mac

The [universal download](https://github.com/tarkanlar/visi-sonor/releases/latest) targets macOS 13 or later on Apple silicon and Intel. Unzip it and open **Visi-Sonor.app**. The app is ad hoc signed and has no Apple notarization. If macOS blocks the download, you can build it locally below or play in your browser.

1. Press **T** in the focused app. The cursor hides. Touch the pad anywhere without clicking.
2. Hold a finger near the left edge for bass. Play higher notes with your right hand.
3. Glide sideways to bend pitch. Move toward the keyboard to brighten the tone.
4. Press **Esc** to release the trackpad and silence the instrument.

The app processes touches on your Mac. The optional private MultitouchSupport framework provides contact area and pressure signals on compatible devices. Pressure is an estimate and some devices share the reading between fingers. The AppKit fallback uses a fixed intensity. System gestures and hardware affect how many touches register.

## Controls

| Gesture or key | Result |
| --- | --- |
| Twist or spread two fingers | Change the tone or widen the harmony |
| Press more firmly on a supported pad | Swell a note |
| Sweep a third finger across two held touches | Pluck the invisible string |
| **1** / **2** / **3** | Select Aria, Cipher or Abyss |
| **B** / **Shift+B** | Run the one-hand lesson or two-hand demo |
| **Enter** | Play or stop the synth study |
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

The hosted website uses Pumpit artwork separate from the MIT-licensed code. `npm run deploy` includes `pumpit-motion.svg` and `pumpit-lockup.svg` from `local/brand/` when available. Other builds display the website link as text in the browser.

The standard build ignores `local/`. An optional developer target, `npm run mac:local`, can load personal recordings and analysis data prepared in the formats described in [scripts/notices.mjs](scripts/notices.mjs). This embeds the provided media in the app. Keep such builds private unless you have permission to distribute those files.

## Tests

```sh
npx playwright install chromium
npm test
bash mac/check.sh
```

The Mac-only command checks native touch handling and loads the built instrument in WebKit. Two optional media tests skip when their local inputs are absent. Hardware sensitivity needs a physical trackpad.

## Credits

An unofficial fan project by [Tarkan Anlar](https://github.com/tarkanlar). Inspired by *Foundation* and built after [Handpan](https://github.com/tarkanlar/handpan). No affiliation with the series.

Code is available under the [MIT license](LICENSE). The animated hands use the [WebXR generic hand](https://github.com/immersive-web/webxr-input-profiles/tree/main/packages/assets/profiles/generic-hand) with its [MIT notice](src/lesson/LICENSE-hand.txt). The build includes notices for Three.js, Lucide and the bundled fonts.
