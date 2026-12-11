class SoundManager {
  private ctx: AudioContext | null = null;

  private init() {
    if (!this.ctx) {
      // @ts-ignore
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
      }
    }
    // Resume context if suspended (common in browsers)
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  // Sound 1: Magical shimmering "Pringggg" (ปริ้งงงง)
  public playSuccessPring() {
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Play three rapid high notes to create a shimmering "Pring" arpeggio
      const notes = [1046.50, 1318.51, 1567.98, 2093.00]; // C6, E6, G6, C7
      notes.forEach((freq, index) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + index * 0.05);

        // Add a slight frequency rise for extra sparkle
        osc.frequency.exponentialRampToValueAtTime(freq * 1.04, now + index * 0.05 + 0.15);

        gain.gain.setValueAtTime(0, now + index * 0.05);
        gain.gain.linearRampToValueAtTime(0.12, now + index * 0.05 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.05 + 0.8);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now + index * 0.05);
        osc.stop(now + index * 0.05 + 0.82);
      });
    } catch (e) {
      console.warn("Failed to play success sound", e);
    }
  }

  // Sound 2: Blocked number warning (เตือนเลขปิดรับ)
  public playBlockedWarning() {
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Two warm/slightly alert warning beeps (triangle wave)
      const beeps = [400, 320]; // D4, E3
      beeps.forEach((freq, index) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        // Use triangle wave for a softer, premium warning alert
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + index * 0.12);

        gain.gain.setValueAtTime(0, now + index * 0.12);
        gain.gain.linearRampToValueAtTime(0.2, now + index * 0.12 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.12 + 0.25);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now + index * 0.12);
        osc.stop(now + index * 0.12 + 0.26);
      });
    } catch (e) {
      console.warn("Failed to play warning sound", e);
    }
  }

  // Sound 3: Copy success sound (คัดลอกสำเร็จ)
  public playCopySuccess() {
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = "sine";
      // Fast pitch sweep up for a very neat "click/pop" success cue
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(1400, now + 0.06);

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.09);
    } catch (e) {
      console.warn("Failed to play copy sound", e);
    }
  }
}

export const sound = new SoundManager();
