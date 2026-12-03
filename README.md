# Pitchbook

[Open the vocal practice room](https://darthwillis.github.io/vocal-practice-app/)

Each section has a bookmarkable URL: [Warm-up](https://darthwillis.github.io/vocal-practice-app/#warm-up), [Technique](https://darthwillis.github.io/vocal-practice-app/#technique), [Ear training](https://darthwillis.github.io/vocal-practice-app/#ear-training) and [Song work](https://darthwillis.github.io/vocal-practice-app/#song-work). Refresh restores the tab, not a recording or timer; Back and Forward move between visited tabs.

Pitchbook is a small, browser-based voice notebook. Pick a comfortable Do and octave, listen, then sing **without a live tuner**. Open the same link on a phone, tablet or computer; no sign-in is needed.

All four sections start on **C3** and support root octaves **1–5**. The default reference plays local recordings of a Yamaha C5 grand piano from [Alexander Holm’s Salamander Grand Piano](site/piano-credits.txt). Select **Simple tone** in Setup if you prefer the original sound.

| Section | Practice |
| --- | --- |
| Warm-up | Sing along with a transposing piano pattern, with or without recording. Optionally check sustained pitches after a guided take; open/free-time warm-ups have no target score. |
| Technique | Read all eight movable-Do patterns in solfège or on a treble staff, with rests and octave shifts marked. Choose a full phrase or Do-only cue. |
| Ear training & sight singing | Read 27 Do/Re/Mi triples in chart order or a shuffled deck, as solfège or on a treble staff. **Only Do** sounds before you sing. From review, **Next phrase & start take** advances in the selected order and plays Do for the next attempt; after the last card, the button explicitly offers to restart the deck. |
| Song work | Import a MIDI melody, loop selected bars on piano, and compare a recorded retry or imported solo vocal with that passage. Without a reference, listen back without a grade. |

In **Major & minor sequence** and **Thirds round trip**, consecutive identical syllables at pattern joins are separated by one beat of rest. Sing both notes (for example, **Do · Rest · Do**). The reference leaves that beat silent, the metronome keeps counting, and the rest does not affect your score or practice log.

### Piano-guided warm-ups

Pick a vocal exercise and piano pattern, then set **Note hold** to **1 beat per note** (default) or **2 beats per note**. This choice carries across exercises and patterns during your session. **Vee vaa vee** suggests the **Do–Sol–Do** fifth slide without changing the hold. Other options include the major triad **Do–Mi–Sol–Mi–Do**, three- and five-note scales, and the descending five-note scale. The displayed **sung range** includes every note of the pattern. The route selectors set the roots, not the top and bottom notes of your voice.

Choose **Start → end** for an ascending or descending run, **Start → end → start** for a round trip, or **Turn → pass start → finish** to continue past your starting key. For example, start at C3, turn at E3 and finish at A2. With a **two-beat hold**, the current chord sounds during the second beat of the last note. On the fifth slide, that means **Do on 1–2, Sol on 3–4, Do on 5–6**; hear the current chord on **6**, the new chord on **7**, and breathe on **8**. With a **one-beat hold**, finish singing first, then hear **current chord, new chord, breath** on three consecutive beats. There is no doubled turning root or closing transition. Equal start/end plays just one key on a one-way or round trip. Choose **Free time** for an unaccompanied listen-back.

**Play warm-up** starts with a single starting-key chord and one breath beat, then plays the route without asking for the mic. **Start take** opens the microphone and counts four: hear the starting chord on beat 3, breathe on 4, then sing on 1. The count-in isn’t recorded. Wear headphones so the guide doesn’t bleed into the mic. After **Done & review**, switch **Include piano on playback** on or off, even mid-note. The guide is recreated from the route, not baked into the recording; **Save WAV** exports only the mic. Guided recordings allow up to eight minutes (subject to a 24-million-sample budget at the device’s sample rate); longer routes can be played without recording. Free-time takes retain their two-minute limit.

Open **Check sustained notes** in a guided warm-up review and choose a recorded pass. Each sung note is checked once against its target in that pass’s key, using the same stable-pitch criteria as Technique. The two-beat fifth slide has three targets, not six. Chord cues, breath beats and unrecorded passes do not create extra targets. This is optional feedback on microphone pitch, not a judgment of a glide, trill, or vocal technique. It does not write to the practice log.

**Teaching references:** [Cardon Studios’ scale library](https://cardonstudios.com/vocal-exercises/) describes triads, stepwise scales and a 1–5–1 fifth glide. The piano plays distinct guide notes; you can glide between them. [Brenda Earle Stokes’ piano guide](https://pianoandvoicewithbrenda.com/piano-for-singers-how-to-play-voice-exercises-on-piano/) describes taking the same pattern up or down by half steps. [Cardon Studios](https://cardonstudios.com/straw-phonation/) and [Cambridge University Hospitals](https://www.cuh.nhs.uk/patient-information/semi-occluded-vocal-tract-exercises/) discuss straw phonation, including gentle pitch movement. Syllables, gestures and the exact route are practice choices, not a prescribed vocal-health protocol. Use a comfortable range and your teacher’s guidance.

Each section has a separately controlled stopwatch; changing sections pauses it. For graded practice, press **Start take**, allow microphone access, hear the reference, wait for the four-beat visual count-in, and sing one note per highlighted beat. Press **Done & review** to see each note's pitch and signed difference in cents. Compare the correct phrase with your take. The microphone stops automatically one beat after the phrase; feedback still waits for Done.

For a **Do-only** take, the mic opens first. Do sounds once, on **1** of the four-beat count-in, even with the audible metronome off. Count **2–3–4**, then sing on the following **1**, when recording begins. This applies to Ear training, Technique with **Do only**, free-time warm-ups and Song work. A **full-phrase** Technique reference still plays before the microphone opens, so device setup cannot interrupt it. Switch on **Audible metronome** in graded practice for unpitched clicks during the count-in and singing beats.

Standalone **Play Do** and **Play phrase** previews still swing back to the left before stopping. On full-phrase takes, that left landing starts the count-in once the mic is ready. Do-only takes start directly on count-in **1**, with no preceding preview or return beat. In Technique and Ear training the visual metronome keeps swinging as you sing. With reduced motion enabled, the numbered indicator keeps counting without the moving needle. With the audible metronome off, the singing cue uses the recording clock directly. On graded takes the level graph marks when the app drew the sing cue and when it first detected a pitch; these are estimates, not a measurement of device latency.

### Reading feedback

#### Practicing a song with MIDI

1. In **Song work → Import MIDI reference**, choose a local Standard MIDI file (`.mid` or `.midi`, format 0/1, beat-based timing, up to 1 MiB). **Reference track** shows track names or instrument names and MIDI channel. The initial suggestion is a non-percussion, single-note part if available; audition it to confirm. Instruments are rendered on the local practice piano, not with the arrangement’s original synthesizers.
2. Choose **Start bar** and **End bar** (inclusive), **Transpose target** and **Practice speed**. **Play MIDI phrase** auditions the selection; **Loop phrase playback** repeats it. Tempo and meter changes and rests are retained. The transpose setting changes both playback and grading. Percussion or chordal passages are not sung targets. Work in sections of at most 120 seconds and 256 notes.
3. **Start take** gives the first melody pitch on beat one of a one-bar count-in in the starting meter. Sing the phrase from the next one; review after Done. Or use **Import vocal take** for a solo recording (browser-supported WAV/MP3/M4A etc., at most 50 MiB and eight minutes). Drag the shaded waveform region or set the vocal start/end in seconds. **Play vocal excerpt** lets you hear or loop that selection before comparing. The song and recording can have different start times.
4. **Review selected excerpt** compares only that portion with the MIDI bars. By default notes follow the selected practice speed; **Fit MIDI timing to excerpt length** stretches or compresses the reference timing uniformly without changing pitch. The target piano and review use the same transposition. The table locates each note by bar, and silence, very short notes and unclear pitch can be unscored. This is phrase-level rhythmic alignment, not an automatic match for arbitrary rubato or missing verses. Narrow the bars and vocal selection to isolate a problem. The original imported vocal remains available when you record a retry; you can return to the latest recorded retry for the same target.

**Timing guides:** In Song work, the visual metronome is on by default and the audible click is optional. During MIDI preview, recording and reviewed playback, the phrase view shows bar lines, beat lines and a moving cursor with the current bar and beat. Pulses use the MIDI meter’s written beat unit (e.g. eighth notes in 6/8), follow tempo changes and practice speed, and repeat with the loop. The click is not mixed into exported audio; wear headphones to avoid microphone bleed. Without MIDI, select a tempo for the four-beat count-in and free-time recording. **Play vocal excerpt** previews the raw audio without assuming a matching beat grid.

All MIDI and vocal reads, decoding, waveform regions and comparisons happen locally; no files or song scores go into the practice log. Reloading clears imports and retries. This milestone uses MIDI as the source of target notes: it does not yet transcribe or grade against a reference vocal/piano audio file. Files without a MIDI target can still be recorded/imported, excerpted and replayed without a pitch grade. Local dependencies: [@tonejs/midi](https://github.com/Tonejs/Midi) and [WaveSurfer Regions](https://wavesurfer.xyz/examples/?regions.js); notices are in `site/vendor/`.

In the review tables and practice log, green marks in-tune results, blue means low or narrow, and amber means high or wide. A different note or octave (or a reversed interval) is red; the difference column still indicates which direction you went. Gray marks unscored beats and ungraded rests, not pitch errors. The labels and signed differences remain readable without color.

On a graded take, open **Compare with Pitchy** after **Done & review** to see Pitchy and YIN side by side for each beat. Both use the same recorded samples, final beat alignment, volume gate and grading rules. Pitchy uses the McLeod Pitch Method; the trial rejects low-clarity frames. Neither detector is ground truth. The timeline and the one saved log entry still use YIN. Pitchy runs only when requested, on-device, from a bundled copy of [Pitchy](https://github.com/ianprime0509/pitchy) and FFT.js (licenses in `site/vendor/`).

After **Done & review**, the take timeline shows the recorded input level and detected pitches from start to stop. Play your take to follow the cursor. On a graded phrase, vertical boundaries mark the first and last analysis frames for each target, including any entry adjustment; the dashed horizontal line marks its pitch. Green circles are within ±25 cents, yellow diamonds are 26–49 cents off and red crosses are at least 50 cents off. Gray points provide pitch context outside scored windows or on unscored beats; gaps indicate no reliable pitch. Without a MIDI reference, song takes have no target; **Use as vocal source** lets you keep the recorded audio in the phrase selector and add a reference later. Guided warm-up pitch checks appear in a separate per-key table. Only Technique and Ear training summaries are saved, not the timeline or recording.

100 cents is one semitone; within ±25 cents counts as in tune. The estimator looks for a stable, periodic pitch in several windows in the middle of each scheduled beat. Silence, weak input and inconsistent pitch can be **unscored** rather than counted as mistakes. Missing a beat doesn't shift the rest of the phrase. Beat slots can measure pitch across repeated notes but cannot tell a held note from two separately articulated ones. The app expects one voice, not accompaniment, and does not transcribe freely timed singing. Use headphones and a quiet room; Bluetooth latency, microphone processing, vibrato and other pitched sound can affect the result.

Detection adapts to the level of the take: a quiet but periodic voice can be scored, while noise, near-silence and incomplete beats remain unscored. Review shows the target and the nearest detected note. A different note or octave is reported separately, not counted as in tune or included in sharp/flat averages. If your whole phrase is an octave away, try moving the selected Do to a more comfortable octave.

If the fixed grid misses the first note but a sustained voice starts within beat one, review can align the grid to that entry. It reports the timing adjustment, keeps the selected tempo, and does not search for an offset that matches the target pitches. A wholly missing first beat stays unscored. The WAV and playback always retain the original timing.

### Privacy and storage

On iPhone, opening the mic can temporarily switch audio to the receiver or a headset’s call mode. Pitchbook stops its microphone tracks when a take ends or is cancelled and, on browsers with the Audio Session API, requests media playback again before listen-back. This also applies if you leave the take or deny mic permission. The browser and iOS choose the physical speaker or headphones; the app does not override your output selection.

Web Audio processes sound on-device; the static app has no accounts, analytics, backend or external runtime dependencies. The latest take is kept in memory only, replaced by a new take or a change of exercise/settings, and lost on reload. The practice log stores only the most recent 200 graded takes' timestamps, roots, sections and numerical note results in this browser's local storage. It shows sharp/flat counts and average error by degree, interval direction and first vs. later notes. **It does not sync across devices or browsers.** Clearing browser data or the log removes it. Microphone capture requires a modern browser, HTTPS (or localhost), and permission. Tone playback and the section timers work without microphone permission.

After review, **Save WAV** downloads only that take to your device, at its original level. Its filename identifies the exercise, root and (for graded takes) tempo so you can troubleshoot one recording without sharing the practice log. There is no automatic export or upload.

In **Practice log**, the title, **Close** button and graded-take summary stay visible while the trends and recent takes scroll below. Click outside the dialog, press Escape, or use **Close** to return to practice.

**Practice log → Interval width** uses consecutive scored notes from existing saved takes. It groups minor thirds (3 semitones), major thirds (4), and perfect fifths (7) by intended direction. It measures the jump itself, not the landing note: two notes equally sharp form an in-tune interval. Counts show narrow, in tune (±25 cents), wide, and reversed jumps. The average excludes reversed jumps and is blank without observations. Missing notes break the pair. The current exercises have direct thirds but no direct fifths; an arpeggio spanning a fifth does not count as a fifth jump.

### Run or test locally

The deployable app is entirely in `site/`; no build is needed. To regenerate the checked-in bundles and license notices, run `npm ci` followed by `npm run vendor:pitchy`, `npm run vendor:midi`, and `npm run vendor:waveform`.

```sh
npm start                         # Python 3 static server at http://127.0.0.1:4173
npm test                          # Node 22+; exact patterns and synthetic audio checks
npm ci && npx playwright install chromium
npm run test:browser              # Chromium, synthetic microphone, no physical input needed
```

GitHub Pages is configured for **GitHub Actions**. Pushes to `main` run unit and browser tests and deploy only the `site/` artifact. To run the browser checks against an existing deployment, set `PRACTICE_URL` to its HTTPS URL including the trailing slash.
