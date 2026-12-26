import type { AudioSource, AudioSourceHandlers, RealtimeResult, RecordOptions, Recording, SonioxClient } from "@soniox/client";

// "절약 모드" 녹음: 말소리가 있을 때만 Soniox에 연결한다.
// Soniox 실시간 인식은 연결이 열려 있는 시간만큼 요금이 나간다(일시정지해도 과금, SDK 경고 문구로 확인).
// 그래서 마이크는 계속 켜 두고 휴대폰 안에서 말소리를 감지해서
//  - 말이 시작되면 연결을 새로 열고, 시작 직전 1.5초 소리(첫 음절이 잘리지 않게)부터 보내고
//  - 말이 4초 넘게 끊기면 남은 결과를 받은 뒤 연결을 닫는다.
// 감지가 애매하면 "말소리"로 본다: 돈이 조금 더 나가는 쪽이 말을 놓치는 쪽보다 낫다.

const TARGET_RATE = 16000;
const PREROLL_MS = 1500;
const HANGOVER_MS = 4000;      // 이만큼 조용하면 연결을 닫는다
const SPEECH_MARGIN_DB = 6;    // 주변 소음(바닥값)보다 이만큼 크면 말소리로 본다
const ABS_MIN_DB = -62;        // 이보다 작으면 무조건 조용함
const FLOOR_WINDOW_MS = 4000;  // 주변 소음 바닥값을 잡는 구간

type Listener = (chunk: ArrayBuffer) => void;

/** 마이크를 열어 16kHz PCM으로 바꾸고, 말소리 시작/끝을 알려준다 */
class SpeechGate {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private node: ScriptProcessorNode | null = null;
  private preroll: { chunk: ArrayBuffer; ms: number }[] = [];
  private prerollMs = 0;
  private dbHistory: { db: number; ms: number }[] = [];
  private recent: boolean[] = [];
  private lastSpeechAt = 0;
  speaking = false;
  private listener: Listener | null = null;

  constructor(private readonly events: { onSpeechStart: () => void; onSpeechEnd: () => void }) {}

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      // Soniox 기본 마이크 설정과 같게 (음성 처리 끄기: 인식 정확도에 더 좋음)
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    });
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC();
    if (this.ctx.state === "suspended") await this.ctx.resume().catch(() => {});
    // 아이폰에서 카메라(영상 촬영)를 열면 소리 처리가 멈출 수 있어, 멈추면 다시 켠다
    const ctx = this.ctx;
    ctx.onstatechange = () => { if (ctx.state !== "running" && ctx.state !== "closed") ctx.resume().catch(() => {}); };
    document.addEventListener("visibilitychange", this.onVisible);
    const src = this.ctx.createMediaStreamSource(this.stream);
    // ScriptProcessor는 오래된 방식이지만 iOS 사파리 포함 어디서나 동작한다
    this.node = this.ctx.createScriptProcessor(4096, 1, 1);
    const rate = this.ctx.sampleRate;
    this.node.onaudioprocess = (e) => this.process(e.inputBuffer.getChannelData(0), rate);
    src.connect(this.node);
    // 출력으로 연결해야 처리 콜백이 돈다 (소리는 0으로 내보냄)
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    this.node.connect(mute);
    mute.connect(this.ctx.destination);
  }

  private readonly onVisible = () => {
    if (document.visibilityState === "visible" && this.ctx && this.ctx.state !== "running") this.ctx.resume().catch(() => {});
  };

  stop() {
    document.removeEventListener("visibilitychange", this.onVisible);
    this.node?.disconnect();
    if (this.node) this.node.onaudioprocess = null;
    this.ctx?.close().catch(() => {});
    this.stream?.getTracks().forEach((t) => t.stop());
    this.node = null; this.ctx = null; this.stream = null;
    this.listener = null;
  }

  /** Soniox 연결이 열리면 붙는다: 쌓아 둔 직전 소리부터 보내고 이후 실시간 소리를 계속 보낸다 */
  attach(listener: Listener) {
    for (const p of this.preroll) listener(p.chunk);
    this.preroll = []; this.prerollMs = 0;
    this.listener = listener;
  }
  detach(listener: Listener) { if (this.listener === listener) this.listener = null; }

  private process(input: Float32Array, rate: number) {
    const pcm = resampleToPcm16(input, rate);
    const ms = (input.length / rate) * 1000;
    const now = performance.now();

    // 소리 크기(dB)와 주변 소음 바닥값(최근 4초의 하위 10%)
    let sum = 0;
    for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
    const db = 10 * Math.log10(sum / input.length + 1e-12);
    this.dbHistory.push({ db, ms: now });
    while (this.dbHistory.length && now - this.dbHistory[0].ms > FLOOR_WINDOW_MS) this.dbHistory.shift();
    const sorted = this.dbHistory.map((h) => h.db).sort((a, b) => a - b);
    const floor = sorted[Math.floor(sorted.length * 0.1)] ?? db;
    const isSpeech = db > ABS_MIN_DB && db > floor + SPEECH_MARGIN_DB;

    this.recent.push(isSpeech);
    if (this.recent.length > 3) this.recent.shift();
    if (isSpeech) this.lastSpeechAt = now;

    if (!this.speaking && this.recent.filter(Boolean).length >= 2) {
      this.speaking = true;
      this.events.onSpeechStart();
    } else if (this.speaking && now - this.lastSpeechAt > HANGOVER_MS) {
      this.speaking = false;
      this.events.onSpeechEnd();
    }

    if (this.listener) {
      this.listener(pcm);
    } else {
      this.preroll.push({ chunk: pcm, ms });
      this.prerollMs += ms;
      while (this.prerollMs > PREROLL_MS && this.preroll.length > 1) this.prerollMs -= this.preroll.shift()!.ms;
    }
  }
}

function resampleToPcm16(input: Float32Array, rate: number): ArrayBuffer {
  const ratio = rate / TARGET_RATE;
  const n = Math.floor(input.length / ratio);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * ratio, i0 = Math.floor(x), f = x - i0;
    const v = (input[i0] ?? 0) * (1 - f) + (input[i0 + 1] ?? input[i0] ?? 0) * f;
    const s = Math.max(-1, Math.min(1, v));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out.buffer;
}

/** Soniox SDK에 넘기는 오디오 소스: 마이크 대신 SpeechGate에서 소리를 받는다 */
class GateSource implements AudioSource {
  private handlers: AudioSourceHandlers | null = null;
  private readonly onData = (chunk: ArrayBuffer) => this.handlers?.onData(chunk);
  constructor(private readonly gate: SpeechGate) {}
  async start(handlers: AudioSourceHandlers) { this.handlers = handlers; this.gate.attach(this.onData); }
  stop() { this.gate.detach(this.onData); this.handlers = null; }
}

type Events = {
  connected: () => void;
  result: (r: RealtimeResult) => void;
  endpoint: () => void;
  error: (err: Error) => void;
};

/**
 * 기존 Recording처럼 쓰는 절약 모드 녹음 (on/stop/cancel만 지원).
 * 말소리 구간마다 Soniox 연결을 새로 열고 닫는다.
 */
export class GatedRecording {
  private gate: SpeechGate;
  private current: Recording | null = null;
  private closing = new Set<Promise<void>>();
  private handlers: Partial<{ [K in keyof Events]: Events[K][] }> = {};
  private stopped = false;
  private failures = 0;
  private startedAt = performance.now();
  private openSince: number | null = null;
  private openTotalMs = 0;

  constructor(private readonly client: SonioxClient, private readonly options: RecordOptions) {
    this.gate = new SpeechGate({ onSpeechStart: () => this.open(), onSpeechEnd: () => this.close() });
    this.gate.start().then(
      () => this.emit("connected"),
      (err) => {
        const name = err instanceof DOMException ? err.name : "";
        this.emit("error", new Error(
          name === "NotAllowedError" ? "마이크 권한이 필요해요. 브라우저 설정에서 마이크를 허용해 주세요."
            : name === "NotFoundError" ? "마이크를 찾을 수 없어요."
              : "마이크를 열 수 없어요",
        ));
      },
    );
  }

  on<K extends keyof Events>(event: K, handler: Events[K]) {
    (this.handlers[event] ??= [] as never[]).push(handler as never);
  }
  private emit<K extends keyof Events>(event: K, ...args: Parameters<Events[K]>) {
    for (const h of this.handlers[event] ?? []) (h as (...a: unknown[]) => void)(...args);
  }

  /** 녹음 시간 중 Soniox에 연결돼 있던 비율 (요금이 나간 비율) */
  get openRatio() {
    const total = performance.now() - this.startedAt;
    const open = this.openTotalMs + (this.openSince != null ? performance.now() - this.openSince : 0);
    return total > 0 ? open / total : 0;
  }

  private open() {
    if (this.stopped || this.current) return;
    const rec = this.client.realtime.record({
      ...this.options,
      source: new GateSource(this.gate),
      audio_format: "pcm_s16le",
      sample_rate: TARGET_RATE,
      num_channels: 1,
    });
    this.current = rec;
    this.openSince = performance.now();
    rec.on("result", (r) => { this.failures = 0; this.emit("result", r); });
    rec.on("endpoint", () => this.emit("endpoint"));
    rec.on("error", (err) => {
      console.error("절약 모드 녹음 구간 오류:", err);
      if (this.current === rec) { this.current = null; this.markClosed(); }
      // 한두 번 끊기는 건 다음 말소리에서 다시 연결한다. 계속 실패하면 녹음을 멈추고 알린다
      if (++this.failures >= 3) this.emit("error", err);
    });
  }

  private markClosed() {
    if (this.openSince != null) this.openTotalMs += performance.now() - this.openSince;
    this.openSince = null;
  }

  private close() {
    const rec = this.current;
    if (!rec) return;
    this.current = null;
    this.markClosed();
    // 문장 경계: 다음 말은 새 문장으로
    const p = rec.stop().catch((err) => console.error("절약 모드 구간 종료 오류:", err)).finally(() => {
      this.closing.delete(p);
      this.emit("endpoint");
    });
    this.closing.add(p);
  }

  /** 마이크를 끄고, 열려 있는 구간의 남은 결과까지 받은 뒤 끝낸다 */
  async stop() {
    this.stopped = true;
    this.close();
    this.gate.stop();
    await Promise.all([...this.closing]);
  }

  cancel() {
    this.stopped = true;
    this.current?.cancel();
    this.current = null;
    this.markClosed();
    this.gate.stop();
  }
}
