// STUB by T00, owned by T11, which replaces this file: the radio, the voices, the mix and the beat
// (plans/T11-audio.md). While sound runs, audio writes the beat into F from an update with the
// engine's beat(b, energy); otherwise the engine's clock stands.

/** Called inside a user gesture. The first call sets navigator.audioSession.type to 'playback'
 *  where it exists, creates the one AudioContext and the graph, and starts the station in
 *  S[S_STATION] muted or not by S[S_SOUND]; later calls resume a suspended context. */
export function audioStart(): void {}

/** Mutes (true) or unmutes; the music and the beat keep running. Before start: remembered. */
export function audioMute(on: boolean): void {
  void on;
}

/** Switches to station i (0 <= i < STATIONS, dial order). Before start: remembered. */
export function audioStation(i: number): void {
  void i;
}

/** Suspends (true) or resumes the sound for a hidden or shown page. Before start: nothing. */
export function audioHidden(hidden: boolean): void {
  void hidden;
}
