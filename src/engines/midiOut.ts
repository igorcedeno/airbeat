/**
 * AirBeat — optional Web MIDI output (drive a DAW / hardware drum module from air drumming)
 * © 2026 Igor Cedeno, Quintana Roo, Mexico. All Rights Reserved.
 */
export interface MidiPort {
  id: string;
  name: string;
}

export class MidiOut {
  private access: MIDIAccess | null = null;
  private port: MIDIOutput | null = null;

  get supported() {
    return typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator;
  }

  async connect(): Promise<MidiPort[]> {
    if (!this.supported) return [];
    this.access = await navigator.requestMIDIAccess({ sysex: false });
    return this.ports();
  }

  ports(): MidiPort[] {
    if (!this.access) return [];
    return [...this.access.outputs.values()].map((o) => ({ id: o.id, name: o.name ?? o.id }));
  }

  select(id: string | null) {
    this.port = id && this.access ? this.access.outputs.get(id) ?? null : null;
  }

  get active() {
    return !!this.port;
  }

  /** channel 0-15 (9 = GM drums) */
  note(channel: number, note: number, velocity: number, durationMs = 90) {
    if (!this.port) return;
    const n = Math.max(0, Math.min(127, Math.round(note)));
    const v = Math.max(1, Math.min(127, Math.round(velocity * 127)));
    this.port.send([0x90 | channel, n, v]);
    this.port.send([0x80 | channel, n, 0], performance.now() + durationMs);
  }
}
