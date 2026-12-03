# Pitchbook

[Open the vocal practice room](https://darthwillis.github.io/vocal-practice-app/)

Pitchbook is a small, browser-based voice notebook. Pick a comfortable Do and octave, listen, then sing **without a live tuner**. Open the same link on a phone, tablet or computer; no sign-in is needed.

All four sections start on **C3** and support root octaves **1–5**. The default reference plays local recordings of a Yamaha C5 grand piano from [Alexander Holm’s Salamander Grand Piano](site/piano-credits.txt). Select **Simple tone** in Setup if you prefer the original sound.

| Section | Practice |
| --- | --- |
| Warm-up | Sing along with a transposing piano pattern, with or without recording. Choose a lip trill, straw in air or water, hum, syllable exercise, or open warm-up. Nothing is graded. |
| Technique | Read all eight movable-Do patterns in solfège or on a treble staff, with rests and octave shifts marked. Choose a full phrase or Do-only cue. |
| Ear training & sight singing | Read 27 Do/Re/Mi triples in chart order or a shuffled deck, as solfège or on a treble staff. **Only Do** sounds before you sing, whichever note starts the phrase. |
| Song work | Practice a passage in free time. Record and replay up to two minutes without pretending to grade an unknown melody. |

In **Major & minor sequence** and **Thirds round trip**, consecutive identical syllables at pattern joins are separated by one beat of rest. Sing both notes (for example, **Do · Rest · Do**). The reference leaves that beat silent, the metronome keeps counting, and the rest does not affect your score or practice log.

### Piano-guided warm-ups

Pick a vocal exercise independently of the piano pattern. Choices include the major triad **Do–Mi–Sol–Mi–Do**, the fifth **Do–Sol–Do**, three- and five-note scales, and the descending five-note scale. The displayed **sung range** includes every note of the pattern. The route selectors set the roots, not the top and bottom notes of your voice.

Choose **Start → end** for an ascending or descending run, **Start → end → start** for a round trip, or **Turn → pass start → finish** to continue past your starting key. For example, start at C3, turn at E3 and finish at A2. The piano repeats the whole pattern in each key, stepping by one semitone, with one breath beat between keys and no doubled turning root. Equal start/end in a one-way or round trip plays just one key. Choose **Free time** for the original unaccompanied listen-back.

**Play warm-up** plays the entire route without asking for the mic. **Start take** gives the starting Do, waits for the microphone, counts four, then plays the piano while recording only the microphone. Wear headphones so the guide doesn’t bleed into the mic. After **Done & review**, switch **Include piano on playback** on or off, even mid-note. The guide is recreated from the route, not baked into the recording; **Save WAV** exports only the mic. Guided recordings allow up to eight minutes (subject to a 24-million-sample budget at the device’s sample rate); longer routes can be played without recording. Free-time takes retain their two-minute limit.

**Teaching references:** [Cardon Studios’ scale library](https://cardonstudios.com/vocal-exercises/) describes triads, stepwise scales and a 1–5–1 fifth glide. The piano plays distinct guide notes; you can glide between them. [Brenda Earle Stokes’ piano guide](https://pianoandvoicewithbrenda.com/piano-for-singers-how-to-play-voice-exercises-on-piano/) describes taking the same pattern up or down by half steps. [Cardon Studios](https://cardonstudios.com/straw-phonation/) and [Cambridge University Hospitals](https://www.cuh.nhs.uk/patient-information/semi-occluded-vocal-tract-exercises/) discuss straw phonation, including gentle pitch movement. Syllables, gestures and the exact route are practice choices, not a prescribed vocal-health protocol. Use a comfortable range and your teacher’s guidance.

Each section has a separately controlled stopwatch; changing sections pauses it. For graded practice, press **Start take**, allow microphone access, hear the reference, wait for the four-beat visual count-in, and sing one note per highlighted beat. Press **Done & review** to see each note's pitch and signed difference in cents. Compare the correct phrase with your take. The microphone stops automatically one beat after the phrase; feedback still waits for Done.

**Start take** plays the same reference as the preview before opening the microphone, so device setup cannot interrupt the phrase. The full count-in starts once the mic is ready. Switch on **Audible metronome** in Technique or Ear training for unpitched clicks during the count-in and on every singing beat. It is off by default. Headphones keep speaker bleed out of the recording.

The visual metronome swings with every reference, including a single **Do**. Each current reference finishes its last beat at the right edge; the needle then takes one silent beat to swing back left. In a preview it stops there. On **Start take**, that left landing is **1** of a fresh four-beat count-in; sing on the *following* left-hand **1**. If the browser is still opening the mic, the needle waits on the left rather than skipping any count-in beats. In Technique and Ear training it keeps swinging as you sing. With reduced motion enabled, the numbered indicator keeps counting without the moving needle. With the audible metronome off, the singing cue uses the recording clock directly. On graded takes the level graph marks when the app drew the sing cue and when it first detected a pitch; these are estimates, not a measurement of device latency.

### Reading feedback

In the review tables and practice log, green marks in-tune results, blue means low or narrow, and amber means high or wide. A different note or octave (or a reversed interval) is red; the difference column still indicates which direction you went. Gray marks unscored beats and ungraded rests, not pitch errors. The labels and signed differences remain readable without color.

On a graded take, open **Compare with Pitchy** after **Done & review** to see Pitchy and YIN side by side for each beat. Both use the same recorded samples, final beat alignment, volume gate and grading rules. Pitchy uses the McLeod Pitch Method; the trial rejects low-clarity frames. Neither detector is ground truth. The timeline and the one saved log entry still use YIN. Pitchy runs only when requested, on-device, from a bundled copy of [Pitchy](https://github.com/ianprime0509/pitchy) and FFT.js (licenses in `site/vendor/`).

After **Done & review**, the take timeline shows the recorded input level and detected pitches from start to stop. Play your take to follow the cursor. On graded takes, vertical boundaries mark the first and last analysis frames for each target, including any entry adjustment; the dashed horizontal line marks its pitch. Green circles are within ±25 cents, yellow diamonds are 26–49 cents off and red crosses are at least 50 cents off. Gray points provide pitch context outside scored windows or on unscored beats; gaps indicate no reliable pitch. Song work and warm-ups have no target or grade. Only the numerical beat summaries are saved, not the timeline or recording.

100 cents is one semitone; within ±25 cents counts as in tune. The estimator looks for a stable, periodic pitch in several windows in the middle of each scheduled beat. Silence, weak input and inconsistent pitch can be **unscored** rather than counted as mistakes. Missing a beat doesn't shift the rest of the phrase. Beat slots can measure pitch across repeated notes but cannot tell a held note from two separately articulated ones. The app expects one voice, not accompaniment, and does not transcribe freely timed singing. Use headphones and a quiet room; Bluetooth latency, microphone processing, vibrato and other pitched sound can affect the result.

Detection adapts to the level of the take: a quiet but periodic voice can be scored, while noise, near-silence and incomplete beats remain unscored. Review shows the target and the nearest detected note. A different note or octave is reported separately, not counted as in tune or included in sharp/flat averages. If your whole phrase is an octave away, try moving the selected Do to a more comfortable octave.

If the fixed grid misses the first note but a sustained voice starts within beat one, review can align the grid to that entry. It reports the timing adjustment, keeps the selected tempo, and does not search for an offset that matches the target pitches. A wholly missing first beat stays unscored. The WAV and playback always retain the original timing.

### Privacy and storage

Web Audio processes sound on-device; the static app has no accounts, analytics, backend or external runtime dependencies. The latest take is kept in memory only, replaced by a new take or a change of exercise/settings, and lost on reload. The practice log stores only the most recent 200 graded takes' timestamps, roots, sections and numerical note results in this browser's local storage. It shows sharp/flat counts and average error by degree, interval direction and first vs. later notes. **It does not sync across devices or browsers.** Clearing browser data or the log removes it. Microphone capture requires a modern browser, HTTPS (or localhost), and permission. Tone playback and the section timers work without microphone permission.

After review, **Save WAV** downloads only that take to your device, at its original level. Its filename identifies the exercise, root and (for graded takes) tempo so you can troubleshoot one recording without sharing the practice log. There is no automatic export or upload.

**Practice log → Interval width** uses consecutive scored notes from existing saved takes. It groups minor thirds (3 semitones), major thirds (4), and perfect fifths (7) by intended direction. It measures the jump itself, not the landing note: two notes equally sharp form an in-tune interval. Counts show narrow, in tune (±25 cents), wide, and reversed jumps. The average excludes reversed jumps and is blank without observations. Missing notes break the pair. The current exercises have direct thirds but no direct fifths; an arpeggio spanning a fifth does not count as a fifth jump.

### Run or test locally

The deployable app is entirely in `site/`; no build is needed. To regenerate the checked-in Pitchy bundle and license notices, run `npm ci && npm run vendor:pitchy`.

```sh
npm start                         # Python 3 static server at http://127.0.0.1:4173
npm test                          # Node 22+; exact patterns and synthetic audio checks
npm ci && npx playwright install chromium
npm run test:browser              # Chromium, synthetic microphone, no physical input needed
```

GitHub Pages is configured for **GitHub Actions**. Pushes to `main` run unit and browser tests and deploy only the `site/` artifact. To run the browser checks against an existing deployment, set `PRACTICE_URL` to its HTTPS URL including the trailing slash.
