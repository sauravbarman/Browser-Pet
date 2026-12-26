# Changelog

All notable changes to the **Little Lovebug (Browser Pet)** Chrome extension are documented in this file.

## [1.8.2] - 2026-12-27

- Consolidated accessory correction: retain Mimi’s approved bow, collar and name charm on stable front-facing poses; hide the accessories during walking, side turns and active/occluded poses.
- Remove the pink collar and name charm throughout all eight petting and happy gesture frames, avoiding overlaps with paws and cheek fur. Stable idle collar, sprite geometry, animation timings and features unchanged.
- Verification: focused outfit and gesture-animation tests passed on Windows Chrome; the earlier v1.8.1 release remains available.

## [1.8.1] - 2026-12-27

- Keep Mimi’s pink collar and script name on stable front-facing poses. Hide them during walking, side turns and complex active poses to avoid per-frame collar jitter. Artwork geometry, animation timings and interaction features are unchanged.
- Keep the ear bow on stable front-facing poses; hide it during active movement and angled poses to prevent apparent ear-hopping.
- Verification: seven targeted Windows Chrome regression tests passed, including all eight walking poses and side turns; the original silhouette and animation timings are preserved.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.8.0] - 2026-12-27

### Added
* Mimi's pink right-ear bow, slim pink collar and petite matte-pink cursive name charm. Updated the 99 occupied HD animation cells, popup portrait and toolbar icon while preserving the original poses, dimensions and motion timings. Fur, paws and props naturally obscure accessories when appropriate.
* A dedicated **Rename kitten** action in the extension popup, independent of website keyboard shortcuts.

### Fixed
* The care-menu rename field no longer bubbles its typing events into ordinary website keyboard shortcuts or triggers Quiet Mode. Names can be saved by clicking Save or pressing Enter; the existing webpage typing-hide behavior is preserved.

### Verification
* Windows Chrome: all 29 local regression tests passed, including the rename interaction, Quiet Mode, movement, play, care and HD outfit rendering. Inspected the actual browser at 1× and 2× density. Physical macOS testing is pending. Permissions and local-only storage remain unchanged.

## [1.7.0] - 2026-12-26

### Added
* Gently stroke the kitten with a mouse in small back-and-forth movements to make her lean toward the pointer and reward affectionate care once per interaction cooldown.
* Optional, default-off purr generated locally through Web Audio after a trusted kitten click. No audio is forced; browser media activation may be required again after inactivity or changing tabs.
* A separate Feather wand quick action: drag its handle or feathers, watch her crouch, pursue and attempt a paw catch, lift to prompt an accessible jump, and release to let it float down into varied catches.
* Occasional nearby pointer-responsive glances and a natural sleepy blink, yawn, front-leg stretch and settle sequence on waking. When an autonomous nap is due, she can choose a short safe walk toward a recent nearby pointer, remaining clear of it.

* New transparent HD pickup and cardboard-box atlases. A deliberate drag now shows natural dangling paws, directional head poses and a brief landing sequence without altering manual placement.
* A manually selected **Cozy box**: a temporary local visit including an actual approach walk, climb inside, sleepy peek, playful paw, curled rest, and exit; no shared sleep, care reward, or position changes.
* Gentle welcome-back stretching and affectionate gestures after a meaningful absence, with a cooldown and priority for manual sleep, care, Quiet Mode, and reduced motion.

### Privacy and compatibility
* The pointer is sampled only locally around the kitten for optional transient reactions. The latest nearby point expires within 15 seconds, and there is no pointer history, transmission, tracking, new permission, or external audio request. Existing care settings and manual home remain unchanged.
### Verification
* Windows Chrome: 26/26 local regression tests passed. A ten-minute headed observation captured 563 frames, 25 walks, 11 distinct destinations, four completed naps and zero runtime errors. Physical macOS testing is pending.

## [1.6.0] - 2026-12-26

### Added
* Drag the yarn ball to lead the kitten across the screen; lift the toy and Lovebug will look up, crouch, spring and reach when the target is accessible. Letting go returns the ball to the floor for a catch and settle.
* Actual sniff, bite, chew and lip-lick feeding poses with a floor-aligned bowl, independent of affectionate feedback.
* Distinct drawn affection, paw-batting, airborne-toy reaching, four resting poses, and full-frame tail swish art.

### Changed
* Player-controlled chase follows the live toy direction with bounded acceleration and deceleration. Holding unreachable prey prompts attention rather than repeated impossible jumps.
* Manual care, Hide/Sleep, Quiet Mode, reduced motion, viewport bounds and tab state remain priorities; interactive play never overwrites the shared manual placement.
* Original art, local-only storage, and existing permission set are preserved. Optional sprite atlases warm one at a time while the tab is visible and focused.

### Fixed
* An already sleeping kitten can stay held through a nap deadline or unrelated state update, then wake after release.

### Verification
* Windows Chrome: 20/20 local regression tests passed, including live yarn drag, jumping, independent eating, gestures, resting and foreground-only prewarming. A ten-minute headed observation captured 562 screenshots, 26 walks, 12 distinct destinations and four completed naps with no runtime errors. Physical macOS testing is pending.

## [1.5.0] - 2026-12-26

### Changed
* Added a reference-based HD remaster with 384-pixel sprite cells at the original 192 CSS-pixel layout size; the old atlas remains untouched.
* Eight independently drawn walking poses follow distance travelled, with drawn turn-to-walk / walk-to-sit transitions and gentle acceleration and deceleration. Yarn and peekaboo tracks also synchronize gait with travel.
* Hand-drawn stretch, yawn, grooming, and curious poses replace several whole-body distortions; high-density popup art and toolbar icon are matched.
* Autonomous exploration now visits varied locations within the viewport using the existing walking artwork and settles in place.
* Connected routines progress from walking to curiosity, grooming or play, rest, and occasional timed naps. Calm travels less; Normal balances companionship and exploration; Playful makes more frequent, longer excursions.
* Autonomous movement stays local to the foreground tab. A deliberate drag remains the shared manual placement across tabs and restarts. Manual care, Sleep/Hide, Quiet Mode, and reduced motion retain priority.

### Verification
* Added unpacked Chrome regressions for genuine exploration, manual placement, cross-tab interruption, activity presets, resize, and reduced motion.
* Verified on Windows Chrome: 14/14 local regression tests passed, including all eight HD walking frames and drawn turns at emulated 2× display density. A real ten-minute foreground observation confirmed 16 independent exploration routines, nine distinct stops, four completed naps, and no runtime exceptions. Physical macOS testing is pending.

## [1.4.0] - 2026-12-25

### Added
* Choose Calm, Normal, or Playful in the popup. Normal is the default, and the setting persists across tabs and browser restarts.
* Lovebug grooms her paws, yawns, swishes her tail, and tilts her head using the existing artwork. Idle gestures respect reduced motion and Quiet Mode.

### Fixed
* Recover stalled activities when timers or animation frames are missed. A position update from another tab releases an interrupted yarn chase, and a timed nap retries waking after you release a drag.

### Verification
* Tested in unpacked Chrome on Windows, including a ten-minute foreground observation of the reviewed implementation in Normal mode. Physical macOS testing is pending.

## [1.3.5] - 2026-12-25

### Added
* Temporarily hide Lovebug in the current tab during fullscreen or while an editable text field has focus.
* Add curious tilts, a wake-up stretch, and varied petting reactions using the existing sprites. Reduced motion keeps feedback static.

### Fixed
* Apply the saved Hide setting to the kitten on the page and keep explicit naps active until you wake her.
* Cover position, happiness, sleep, and visibility across tabs and a browser restart in unpacked Chrome tests.

## [1.3.4] - 2026-12-25

### Changed
* Made Lovebug about 15% smaller on webpages and in the popup.
* Blended the dark outer edge into the fur across every animation frame. The popup and Chrome toolbar use the matching sitting frame.

## [1.3.3] - 2026-11-08

### Added & Enhanced
* **Dynamic Multi-Phase Yarn Chase Behavior**:
  * Completely overhauled `playYarn()` into a realistic, multi-phase cat play sequence where the kitten actively runs and chases the rolling yarn ball across the screen.
  * **Phase 1 (Spotting)**: Kitten spots the yarn ball dropped on the floor and perks up looking toward it.
  * **Phase 2 (Trot & Bat)**: Kitten trots forward to catch up with the ball and gives it a playful front-paw swat (`.batting` pounce gesture).
  * **Phase 3 (Roll & Chase)**: Yarn ball rolls 100–180px away with physical roll rotation (`transform: rotate(...)`); kitten immediately runs after it.
  * **Phase 4 (Second Bat & Return)**: Kitten reaches the ball, swats it again with realistic bounce and return vectors.
  * **Phase 5 (Bonus Chase Round)**: 55% chance of an additional energetic chase round before settling down.
  * **Phase 6 (Slowing & Fade)**: Ball wobbles to a gentle stop on the floor and gently fades out.
* **Realistic Yarn Ball Styling**:
  * Enhanced `.toy-yarn` with a delicate woven wool texture (`radial-gradient` + cross-hatch fibers) and a trailing curled strand of unraveled yarn (`::after`).
  * Spinning rotation dynamically calculated from roll distance so the ball visibly rolls along the floor.
* **Instant & Prioritized Playtime**:
  * Clicking **"🐾 Play"** in the extension popup or the kitten's care menu now immediately launches an active yarn ball chase session.
  * Prioritized yarn ball chasing as the premier toy in autonomous idle play cycles.
* **Interactive Playground Updates**:
  * Updated `test.html` playground toy buttons so **🧶 Yarn**, **🦋 Butterfly**, and **🎈 Heart** trigger their respective toys on demand.

## [1.3.2] - 2026-11-08

### Fixed & Enhanced
* **Sleep Mode Auto-Wakeup**:
  * Fixed an issue where the kitten would fall asleep during idle and remain asleep indefinitely across all tabs.
  * Added automatic catnap wake-up: autonomous naps now last ~16–24 seconds before the kitten wakes up on its own with a gentle sparkle burst (`react('waking')`), restoring idle activities.
* **Instant First Surprise Gift**:
  * The first surprise gift (flower 🌸, heart 💗, star ⭐, or wrapped present 🎁) is now ready within ~8–12 seconds of opening a page instead of waiting several minutes.
* **Toy Positioning & Visibility Fixes**:
  * Fixed yarn ball placement (`playYarn`) so it spawns neatly beside the kitten's paws within the screen instead of getting clamped behind the kitten sprite or rendered off-screen.
  * Clamped butterfly (`playButterfly`) and heart balloon (`playHeart`) coordinates so they never spawn above the top of the monitor when the kitten is stationed near the upper viewport.
  * Significantly increased autonomous toy frequency (playing with yarn, butterflies, or heart balloons during idle cycles).
* **Wider Peekaboo Edge Activation**:
  * Increased Peekaboo trigger distance from 380px to up to 550px, allowing the kitten to initiate Peekaboo across a much broader portion of the screen.
* **Toolbar Popup "Play peekaboo" Action**:
  * Added a dedicated **"🙈 Play peekaboo"** quick-action button in the extension popup for immediate on-demand peekaboo testing.

---

## [1.3.1] - 2026-11-05

### Added
* **Care Menu "Play" Action**:
  * Added an interactive **Play** button directly into the kitten's care menu (`callbacks['Play']`) that immediately launches a toy (rolling yarn ball, fluttering butterfly, or floating heart balloon) and boosts happiness (+6).
* **On-Demand Toolbar Popup Quick Actions**:
  * Added **"🎁 Deliver gift now"** and **"🐾 Play with toy"** buttons to `popup.html` and `popup.js`, allowing instant testing and playtime on any active tab via `chrome.storage.local` synchronization.
  * Updated popup gift frequency options to realistic intervals: *Rare (8–16m)*, *Normal (3–6m)*, and *Frequent (2–4m)*.

### Changed
* **Lively Autonomous Timers & Cooldowns**:
  * **Love Notes / Greetings**: Reduced page-load delay from 3 minutes to ~15–30 seconds, repeating every 45–75 seconds instead of remaining silent for several minutes.
  * **Surprise Gifts (Feature 6)**: Reduced default cooldown from 25–35 minutes to 3–6 minutes, with the first gift arriving within ~45–60 seconds on page load.
  * **Edge Peekaboo**: Reduced cooldown from 8–15 minutes to 1–2 minutes when positioned near viewport edges.
  * **Idle Toys**: Increased toy frequency to trigger every 5 idle ticks (~25 seconds) instead of 18 ticks (~2 minutes).
* **Natural Walking Stride**:
  * Replaced the rigid 65px step during normal browsing with natural strides of 110–200px and scaled durations.
* **Improved Click & Drag Responsiveness**:
  * Increased pointer drag threshold from 5px to 9px to prevent slight mouse sensor jitter from suppressing single-click care menu activation.
  * Adjusted care menu button layout in `pet.css` into a balanced 2-column grid.

---

## [1.3.0] - 2026-11-05

### Added
* **Surprise Gifts 🎁💗 (Feature 6)**:
  * The kitten occasionally brings the user tiny presents accompanied by sweet romantic messages.
  * **Four Adorable Gift Types**:
    * **Tiny Flower 🌸**: Discovers a pastel pink flower, holds it between paws, and presents it with gentle sway.
    * **Floating Heart 💗**: Presents a tiny layered heart that gently floats upward with rising mini-hearts.
    * **Shining Star ⭐**: Discovers a twinkling golden star with a soft pulse and radiant sparkle particles.
    * **Wrapped Present 🎁**: Brings a tiny pastel gift box with ribbon and bow that playfully wiggles.
  * **Interactive Gift Opening**:
    * Clicking or keyboard-activating (`Enter` / `Space`) the wrapped present plays a gentle lid-opening animation, revealing a randomly selected surprise (flower, heart, or star), bursting sparkle particles, kitten happy reaction, and affectionate reveal message.
    * Clicking flower, heart, or star triggers warm kitten acceptance reaction and sweet thank-you note.
    * Proper event handling (`stopPropagation`) prevents gift interactions from triggering kitten dragging or opening the care menu.
  * **Romantic Gift Messages**: Over 30 warm, romantic messages across dedicated gift categories in [`messages.js`](messages.js).
  * **Safe Expiration & Zero Penalty**: Ignored gifts gently fade away after 12.5 seconds without decreasing happiness or scolding.
  * **Surprise Gifts Settings**: Added settings in toolbar popup (`popup.html` / `popup.js`) to enable/disable gifts, set frequency (Rare, Normal, Frequent), and toggle romantic messages, stored in `chrome.storage.local` with cross-tab synchronization.
  * **Reduced Motion Support**: Conforms to `prefers-reduced-motion: reduce` with static accessible presentation and zero flashing.
  * **Automated Test Suite**: Added [`tests/surprise-gifts.test.cjs`](tests/surprise-gifts.test.cjs) covering rendering, interactions, keyboard accessibility, safe interruptions, settings, and reduced motion.

---

## [1.2.0] - 2026-11-05

### Added
* **Edge Peekaboo Mode**:
  * When stationed near the viewport edges, the kitten playfully ducks behind the browser border and peeks back out to surprise the user.
  * Preserves visible position and gracefully stops on user drag, menu interaction, sleep, or reduced-motion.
* **Interactive Idle Toys**:
  * **Rolling Yarn Ball**: The kitten plays with a rolling yarn ball during idle periods.
  * **Fluttering Butterfly**: A soft butterfly flutters around the kitten before flying away.
  * **Floating Heart & Sparkles**: A floating heart balloon floats up and bursts into sparkling particles.
  * Automatic toy cycling with anti-repeat logic (`tryStartToy`) and safe cancellation on user interaction, drag, tab switch, or sleep.
* **Double-Click Quick-Pet**:
  * Double-clicking or double-tapping the kitten triggers an immediate petting reaction with rising hearts (`♥ ♡ ♥`) without opening the care menu.
  * Keyboard navigation (`Enter` / `Space`) retains instantaneous 0ms menu activation.
* **Time-of-Day Aware Care Notes & Greetings**:
  * Context-aware messages tailored to her local time of day:
    * **Morning (5:00 AM – 11:59 AM)**: Warm breakfast reminders, morning hugs, coffee/tea cheer.
    * **Afternoon (12:00 PM – 4:59 PM)**: Hydration reminders, posture & jaw relaxation checks, afternoon hugs.
    * **Evening (5:00 PM – 8:59 PM)**: Dinner reminders, decompression praise, cozy evening cuddles.
    * **Night (9:00 PM – 4:59 AM)**: Reminders not to stay up too late, sweet dreams, cozy blanket wishes.
  * Weaves dynamically with anytime romantic love notes.
* **Dynamic Sleep / Wake Up Button**:
  * The menu button dynamically displays **Sleep** when the kitten is awake, and transforms into **Wake up** when asleep.
  * Added balanced `.actions button.action-hide` styling so the menu grid remains symmetrical.

### Changed
* **Non-Repeating Love Notes (PR #8)**:
  * Merged PR #8 into `fix/idle-poses-and-walk-position`.
  * The speech bubble selection now remembers the previously shown note and selects an alternative to avoid immediate consecutive duplicates.
* **Test Suite Expansion**:
  * Updated [`tests/animation.test.cjs`](tests/animation.test.cjs) to test non-repeating notes, short message lists, dynamic Sleep/Wake button states, and time-of-day pools.

---

## [1.1.0] - 2026-10-30

### Added
* Pixel-art kitten sprite sheet atlas (768×960 transparent PNG, 4 columns × 5 rows of 192px cells).
* Idle animation system: gentle breathing, blinking, ear twitches, looking around, cat stretching, and short strolls.
* Interrupted walking memory: kitten preserves its exact visible position when interrupted by dragging, menu interactions, sleep, or tab switching.
* Interaction menu: Pet (+5 happiness), Feed (+8 happiness with munching bowl), Sleep/Wake, Rename, and Hide.
* Dragging system with normalized viewport memory across varying window sizes and multiple monitors.
* Shared Chrome storage sync across open tabs for happiness, name, sleep state, and visibility.
* Toolbar popup (`popup.html`) with kitten portrait, name display, and show/hide switch.
* Reduced-motion accessibility support via `prefers-reduced-motion`.

---

## [1.0.0] - 2026-10-29

### Added
* Initial project release of Little Lovebug Manifest V3 Chrome Extension.
* Standalone offline architecture: zero external services, zero tracking, and local-only storage.
