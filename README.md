<div align="center">
  <h1><img src="docs/media/lovebug-hero.png" width="1280" alt="Little Lovebug. A little love, always. A cream-and-taupe pixel-art kitten for Chrome."></h1>

  A tiny kitten who keeps you company on ordinary webpages. She walks, naps, plays, and leaves the occasional love note.

  [![Download Little Lovebug v1.8.2](https://img.shields.io/badge/Download%20v1.8.2-974464?style=for-the-badge&logo=googlechrome&logoColor=white)](https://github.com/sauravbarman/Browser-Pet/releases/download/v1.8.2/Little-Lovebug-v1.8.2.zip)

  [Latest release](https://github.com/sauravbarman/Browser-Pet/releases/latest) · [Changelog](CHANGELOG.md) · [Installation](#install-in-chrome)

  [![Extension tests on main](https://github.com/sauravbarman/Browser-Pet/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/sauravbarman/Browser-Pet/actions/workflows/test.yml?query=branch%3Amain)
  [![Version 1.8.2](https://img.shields.io/badge/version-1.8.2-974464)](https://github.com/sauravbarman/Browser-Pet/releases/tag/v1.8.2)
</div>

## Meet Lovebug

<img src="docs/media/mimi-preview.png" width="230" alt="Mimi: Little Lovebug in Chrome with her pink ear bow, collar and pink cursive name charm.">

**New in v1.8.2:** Mimi's pink bow, collar and cursive name charm remain on stable front-facing poses. They are hidden during walking, side turns, petting, happy and other active poses to avoid shifting accessories and intersections with fur or paws. The original animation timing and poses are unchanged. Rename from either the care menu or extension popup; the decorative charm still reads Mimi.

<img src="docs/media/lovebug-preview.gif" width="720" alt="Little Lovebug turns, walks using the HD sprites, and settles in a new spot.">

Sampled directly from a 2× display-density Chrome test of the HD walking artwork introduced in v1.5.0 and shown here before the v1.8.0 accessory update. The GIF is a sampled preview, not the live animation frame rate. [View the still image](docs/media/lovebug-preview-still.png).

## Install in Chrome

1. [Download the v1.8.2 ZIP](https://github.com/sauravbarman/Browser-Pet/releases/download/v1.8.2/Little-Lovebug-v1.8.2.zip) and extract it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked**, then select the extracted folder containing `manifest.json`.
4. Refresh an ordinary HTTP(S) webpage. To reach the controls quickly, open Chrome's **Extensions** menu and pin **Little Lovebug**.

To update an unpacked installation, extract the new package into the same folder Chrome already uses, then click **Reload** on Little Lovebug at `chrome://extensions` and refresh open webpages. Keeping the installation path helps Chrome keep the same extension identity and local settings.

## What she does

- **Keeps you company.** Watch her groom a paw, yawn, swish her tail, or tilt her head. Choose **Calm**, **Normal**, or **Playful** in the popup. Normal is the default, and the setting follows you across tabs and restarts.
- **Plays and brings gifts.** Start a yarn chase and drag the ball to lead her around. Lift the ball to make her crouch, leap, and reach for it; release it to let her catch it. Deliver a gift or try peekaboo near a viewport edge. She can also play with a butterfly or heart balloon and leave occasional, time-of-day love notes.
- **Responds to care.** Click her to open the care menu, double-click for a quick pet, or drag her to a favorite spot. Pet, Feed, and Play add 5, 8, and 6 happiness points respectively. Happiness caps at 100 and never decays. You can also rename her in the care menu or from the extension popup, put her to sleep, and hide or show her.
- **Gives you space.** Quiet Mode temporarily hides her in the current tab during webpage fullscreen or while an editable text field has focus. Reduced-motion preferences suppress automatic gestures. The care menu supports keyboard navigation, and `Escape` closes it.

## Privacy and permissions

Little Lovebug is a Manifest V3 extension with one named permission, `storage`. It uses Chrome's local extension storage for preferences and state such as name, position, happiness, visibility, sleep, and activity. A content script is injected on ordinary HTTP(S) webpages to display the kitten and check whether an editable element has focus or the page is fullscreen.

The extension checks focus without reading what you type. It does not collect or transmit personal or browsing data, track users, run analytics, or make external network requests. It needs no account, API key, build step, or runtime dependencies.

## Testing and compatibility

v1.8.2 passed targeted artwork and gesture animation checks on Windows Chrome, with all eight petting and happy frames verified. v1.8.1 passed seven targeted Windows Chrome tests, covering the revised artwork and existing gait, care, eating, pickup and resting animations. v1.8.0 was verified in unpacked Chrome on Windows with 29 passing local regression tests, including real keyboard input, Quiet Mode, the popup rename option and the updated HD artwork at 1× and 2× display density. The v1.7.0 ten-minute foreground observation remains documented in the changelog. The CI badge reports the current main-branch workflow. Physical macOS testing is pending.

With Node.js 24 and Chrome installed, run the tests from the repository root:

```sh
node --test --test-concurrency=1 tests/*.test.cjs
```

The suite covers popup actions, animation, Quiet Mode, reduced motion, state across tabs and browser restarts, and recovery from interrupted activity. Set `LOVEBUG_TEST_BROWSER` to the full Chrome executable path for a nonstandard installation. Run `node tests/observe-idle.cjs` for the separate ten-minute observation in a disposable profile. Set `LOVEBUG_IDLE_REPORT` to save its timeline. For a local test, set `LOVEBUG_HEADED=1` to run in a real visible Chrome window (keep that disposable window foreground), and `LOVEBUG_VISUAL_DIR` to capture timestamped screenshots.

## HD animation and autonomous exploration

Lovebug can now explore different locations and settle there. She investigates a destination before grooming, playing, or resting. Calm favors quieter gestures and infrequent visits, Normal balances exploration with calm moments, and Playful explores and plays more. Autonomous visits remain local to the foreground tab; only manual drag placement follows other tabs and browsing restarts. The HD update remasters the same cream-and-taupe kitten design at 384px per sprite cell (192 CSS px on screen), with eight distance-synchronized walk poses, drawn turns, stretches and yawns. The original sprite and portrait files are retained; care and other settings are unchanged.

## Interactive play and care

<img src="docs/media/lovebug-play-and-care.jpg" width="600" alt="Six real Chrome test captures: jumping for yarn, batting the ball, taking a bite, happy affection, curled nap and belly-up nap.">

Drag the yarn ball and she follows its direction. Lift it within reach to see her spring upward, then land and catch the released toy. Feeding has dedicated sniff, bite, chew and lip-lick poses, while petting and resting have their own gestures. Four distinct sleeping poses and natural tail movement give her more variety. No extra browser permissions or external network requests are required.

## Interactive companionship

v1.7.0 adds more ways to interact with Lovebug. Move your mouse gently back and forth across her head or body (without holding a button) to see directional affection. To hear the optional soft purr, turn on **Purr while petting** in the popup and click the kitten to unlock Web Audio for that tab. A fresh click may be needed after inactivity or a tab switch. The default remains silent. The separate **Feather wand** button starts manual play: drag its handle or lure, lift it within reach, and release it to let her catch it. New personality behaviors include occasional drawn glances toward nearby cursor movement, a sleepy blink/yawn/stretch when waking, and short local walks to settle for naps near recent nearby movement without crowding the pointer. Only a single nearby pointer position is held in tab memory for at most 15 seconds; no cursor history or personal data is stored or transmitted. When dragging her, the kitten now shows independently drawn dangling paws and lands into a soft crouch before settling. **Cozy box** starts a temporary cardboard hideout visit: she walks over, climbs inside, peeks and plays, curls up briefly, then exits. A short, friendly stretch and affectionate greeting may appear when returning after at least 110 seconds away, with a five-minute cooldown per tab. It never wakes a manually sleeping kitten or awards care points. The box and greetings do not save any new position or activity history.

## Customize

- Edit [messages.js](messages.js) to personalize notes and time-of-day greetings.
- [pet-sprites-hd.png](pet-sprites-hd.png) is the remastered 1536 × 3840 atlas with 40 384 × 384 tiles, including eight walk poses and dedicated turn and gesture rows. [pet-sitting-hd.png](pet-sitting-hd.png) is its high-density popup portrait.
- [pet-sprites.png](pet-sprites.png) is the 768 × 960 atlas with twenty 192 × 192 frames. [pet-sitting.png](pet-sitting.png) is the matching popup and toolbar portrait.
- [pet.css](pet.css) controls presentation and movement. Open [test.html](test.html) locally in Chrome for the interactive playground.

## License status

The repository currently has no explicit license. Reuse and redistribution terms have not been specified.
