export class AudioController {
  private ctx: AudioContext | null = null;
  private isPlayingBgm = false;
  private nextNoteTime = 0;
  private noteIndex = 0;
  private timerID: number | null = null;

  // Simplified Mario Overworld Theme (BPM 180 = ~333ms per beat)
  // Length in beats: 1 beat = 0.333s. 0.5 beat = 0.166s.
  private bgmNotes = [
    { f: 659.25, b: 0.5 }, { f: 0, b: 0.25 }, // E5
    { f: 659.25, b: 0.5 }, { f: 0, b: 0.5 },  // E5
    { f: 659.25, b: 0.5 }, { f: 0, b: 0.5 },  // E5
    { f: 523.25, b: 0.5 },                    // C5
    { f: 659.25, b: 0.5 }, { f: 0, b: 0.5 },  // E5
    { f: 783.99, b: 1.0 }, { f: 0, b: 1.0 },  // G5
    { f: 392.00, b: 1.0 }, { f: 0, b: 1.0 },  // G4
  ];

  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  private scheduleNextBGMNote() {
    if (!this.isPlayingBgm || !this.ctx) return;

    // Schedule items 0.1s ahead
    while (this.nextNoteTime < this.ctx.currentTime + 0.1) {
      this.playNote(this.bgmNotes[this.noteIndex], this.nextNoteTime);
      this.nextNoteTime += this.bgmNotes[this.noteIndex].b * 0.333; // 180bpm
      
      this.noteIndex++;
      if (this.noteIndex >= this.bgmNotes.length) {
        this.noteIndex = 0;
      }
    }
    this.timerID = requestAnimationFrame(() => this.scheduleNextBGMNote());
  }

  private playNote(note: {f: number, b: number}, time: number) {
    if (note.f === 0 || !this.ctx) return;
    
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'square';
    osc.frequency.value = note.f;
    
    // soft envelope
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.04, time + 0.01); // max volume
    gain.gain.setValueAtTime(0.04, time + note.b * 0.333 - 0.02);
    gain.gain.linearRampToValueAtTime(0, time + note.b * 0.333 - 0.005);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    
    osc.start(time);
    osc.stop(time + note.b * 0.333);
  }

  playBGM() {
    try {
      this.init();
      if (!this.ctx) return;
      this.stopBGM();
      
      this.isPlayingBgm = true;
      this.noteIndex = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.1;
      this.scheduleNextBGMNote();
    } catch(e) {
      console.warn("Audio play failed", e);
    }
  }

  stopBGM() {
    this.isPlayingBgm = false;
    if (this.timerID !== null) {
      cancelAnimationFrame(this.timerID);
      this.timerID = null;
    }
  }

  playWinSound(pan: number = 0) {
    try {
      this.init();
      if (!this.ctx) return;
      
      // Mario coin sound (B5 -> E6)
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      let outputNode: AudioNode = gain;
      if (typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.value = pan;
        gain.connect(panner);
        outputNode = panner;
      }
      
      osc.connect(gain);
      outputNode.connect(this.ctx.destination);
      
      osc.type = 'square';
      osc.frequency.setValueAtTime(987.77, this.ctx.currentTime); // B5
      osc.frequency.setValueAtTime(1318.51, this.ctx.currentTime + 0.08); // E6
      
      gain.gain.setValueAtTime(0, this.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.1, this.ctx.currentTime + 0.02);
      gain.gain.setValueAtTime(0.1, this.ctx.currentTime + 0.08); // keep high
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.4);
      
      osc.start(this.ctx.currentTime);
      osc.stop(this.ctx.currentTime + 0.5);
    } catch(e) {}
  }

  playEmptySound(pan: number = 0) {
    try {
      this.init();
      if (!this.ctx) return;
      
      // Mario block bump (thud)
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      let outputNode: AudioNode = gain;
      if (typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.value = pan;
        gain.connect(panner);
        outputNode = panner;
      }
      
      osc.connect(gain);
      outputNode.connect(this.ctx.destination);
      
      osc.type = 'sine'; // Sine works better for a dull thud, or we can use square with low pass filter, but sine is simpler
      osc.frequency.setValueAtTime(150, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(50, this.ctx.currentTime + 0.15); // pitch drops quickly
      
      gain.gain.setValueAtTime(0, this.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.15, this.ctx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);
      
      osc.start(this.ctx.currentTime);
      osc.stop(this.ctx.currentTime + 0.2);
    } catch(e) {}
  }
}

export const audioController = new AudioController();
