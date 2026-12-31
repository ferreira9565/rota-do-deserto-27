/** Voz do copiloto (speechSynthesis pt-PT) com legendas. */
export class Copilot {
  private voice: SpeechSynthesisVoice | null = null;
  private synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
  constructor(private caption: (text: string) => void, public voiceOn: boolean, public volume = 1) {
    const pick = () => {
      const v = this.synth?.getVoices() ?? [];
      this.voice = v.find((q) => q.lang.replace('_', '-') === 'pt-PT') ?? v.find((q) => q.lang.startsWith('pt')) ?? null;
    };
    try {
      pick();
      this.synth?.addEventListener?.('voiceschanged', pick);
    } catch {
      this.synth = null;
    }
  }

  say(text: string, urgent = false) {
    this.caption(text);
    if (!this.voiceOn || !this.synth || this.volume <= 0) return;
    try {
      if (urgent || this.synth.pending) this.synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'pt-PT';
      if (this.voice) u.voice = this.voice;
      u.rate = 1.18;
      u.volume = this.volume;
      this.synth.speak(u);
    } catch {
      /* sem voz: ficam as legendas */
    }
  }

  stop() {
    try {
      this.synth?.cancel();
    } catch {
      /* nada a parar */
    }
  }
}
