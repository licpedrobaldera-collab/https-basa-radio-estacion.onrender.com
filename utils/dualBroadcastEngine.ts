import fs from 'node:fs';
import path from 'node:path';

export type BroadcastOperationMode = 'simultaneous' | 'independent' | 'auto_failover';

export interface BroadcastLineState {
  lineId: 'A' | 'B';
  name: string;
  studioLabel: string;
  status: 'ON_AIR' | 'RECORDING_LIVE' | 'STANDBY' | 'OFFLINE_FAULT';
  healthy: boolean;
  isRecording: boolean;
  isPlaying: boolean;
  autonomousMode: boolean;
  currentTitle: string;
  currentFormat: string;
  currentMediaUrl: string;
  currentMediaType: 'video' | 'audio';
  posterUrl: string;
  queueCount: number;
  cyclesCompleted: number;
  uptimeSec: number;
  lastHeartbeatAt: string;
}

export interface BroadcastFailoverEvent {
  id: string;
  timestamp: string;
  type: 'failover' | 'recovery' | 'mode_change' | 'live_record_air';
  sourceLine: 'A' | 'B' | 'SYSTEM';
  targetLine: 'A' | 'B' | 'BOTH';
  message: string;
}

export interface DualBroadcastSnapshot {
  operationMode: BroadcastOperationMode;
  activeMasterLine: 'A' | 'B' | 'BOTH';
  failoverBackupReady: boolean;
  lineA: BroadcastLineState;
  lineB: BroadcastLineState;
  events: BroadcastFailoverEvent[];
}

export class DualBroadcastController {
  private statePath: string;
  private snapshot: DualBroadcastSnapshot;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.statePath = path.join(dataDir, 'dual_broadcast_state.json');
    this.snapshot = this.loadInitialState();
  }

  private defaultSnapshot(): DualBroadcastSnapshot {
    const now = new Date().toISOString();
    return {
      operationMode: 'simultaneous',
      activeMasterLine: 'BOTH',
      failoverBackupReady: true,
      lineA: {
        lineId: 'A',
        name: 'ESTUDIO A · CANAL BASA PRINCIPAL',
        studioLabel: 'Señal A (Música 48kHz, Documentales & Radio 24/7)',
        status: 'ON_AIR',
        healthy: true,
        isRecording: true,
        isPlaying: true,
        autonomousMode: true,
        currentTitle: 'EL LÁPIZ PESA MÁS QUE EL PICO',
        currentFormat: 'Documental / Música RD',
        currentMediaUrl: '/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4',
        currentMediaType: 'video',
        posterUrl: '/assets/aistudio/y_tu_que_decides__2__2e5cf85b.jpeg',
        queueCount: 6,
        cyclesCompleted: 1,
        uptimeSec: 120,
        lastHeartbeatAt: now,
      },
      lineB: {
        lineId: 'B',
        name: 'ESTUDIO B · HOLLYWOOD ULTRA 8K STUDIO',
        studioLabel: 'Señal B (Cine 8K, Series, Telenovelas & Muñequitos 2D/3D)',
        status: 'ON_AIR',
        healthy: true,
        isRecording: true,
        isPlaying: true,
        autonomousMode: true,
        currentTitle: 'EL FORENSE: CÓDIGO EN LA CONSOLA (8K)',
        currentFormat: 'Cine / Series / Animación IA',
        currentMediaUrl: '/media/el_lapiz_video1_motivacion_9x16.mp4',
        currentMediaType: 'video',
        posterUrl: '/src/assets/images/poster_el_forense_film_1796523355870.jpg',
        queueCount: 4,
        cyclesCompleted: 1,
        uptimeSec: 120,
        lastHeartbeatAt: now,
      },
      events: [
        {
          id: `evt-${Date.now()}`,
          timestamp: now,
          type: 'mode_change',
          sourceLine: 'SYSTEM',
          targetLine: 'BOTH',
          message: 'Estudio A y Estudio B iniciados en producción simultánea 24/7 con respaldo autónomo activo.',
        },
      ],
    };
  }

  private loadInitialState(): DualBroadcastSnapshot {
    try {
      if (fs.existsSync(this.statePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.statePath, 'utf-8')) as DualBroadcastSnapshot;
        if (parsed?.lineA && parsed?.lineB) return parsed;
      }
    } catch {
      // use clean defaults
    }
    return this.defaultSnapshot();
  }

  private persist() {
    try {
      fs.writeFileSync(this.statePath, JSON.stringify(this.snapshot, null, 2), 'utf-8');
    } catch {
      // ignore disk failure
    }
  }

  private pushEvent(evt: Omit<BroadcastFailoverEvent, 'id' | 'timestamp'>) {
    this.snapshot.events.unshift({
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...evt,
    });
    this.snapshot.events = this.snapshot.events.slice(0, 40);
  }

  public getSnapshot(): DualBroadcastSnapshot {
    return this.snapshot;
  }

  public setOperationMode(mode: BroadcastOperationMode): DualBroadcastSnapshot {
    this.snapshot.operationMode = mode;
    if (mode === 'simultaneous') {
      if (this.snapshot.lineA.healthy && this.snapshot.lineB.healthy) {
        this.snapshot.activeMasterLine = 'BOTH';
        this.snapshot.lineA.status = this.snapshot.lineA.isRecording ? 'RECORDING_LIVE' : 'ON_AIR';
        this.snapshot.lineB.status = this.snapshot.lineB.isRecording ? 'RECORDING_LIVE' : 'ON_AIR';
      }
    } else if (mode === 'auto_failover') {
      this.evaluateFailover();
    }
    this.pushEvent({
      type: 'mode_change',
      sourceLine: 'SYSTEM',
      targetLine: this.snapshot.activeMasterLine,
      message:
        mode === 'simultaneous'
          ? 'Modo Simultáneo activado: Estudio A y Estudio B graban y emiten al aire en paralelo.'
          : mode === 'independent'
          ? 'Modo Independiente activado: cada estudio opera sus colas y transportes por separado.'
          : 'Modo Automático + Failover Autónomo activado: protección ante caída instantánea.',
    });
    this.persist();
    return this.snapshot;
  }

  public simulateLineFault(lineId: 'A' | 'B', fault: boolean): DualBroadcastSnapshot {
    const line = lineId === 'A' ? this.snapshot.lineA : this.snapshot.lineB;
    const other = lineId === 'A' ? this.snapshot.lineB : this.snapshot.lineA;

    line.healthy = !fault;
    if (fault) {
      line.status = 'OFFLINE_FAULT';
      line.isPlaying = false;
      if (other.healthy) {
        other.isPlaying = true;
        other.status = 'ON_AIR';
        this.snapshot.activeMasterLine = other.lineId;
        this.pushEvent({
          type: 'failover',
          sourceLine: lineId,
          targetLine: other.lineId,
          message: `¡Caída detectada en Estudio ${lineId}! Respaldo autónomo conmutó emisión 100% hacia Estudio ${other.lineId} sin corte al aire.`,
        });
      }
    } else {
      line.status = line.isRecording ? 'RECORDING_LIVE' : 'ON_AIR';
      line.isPlaying = true;
      line.lastHeartbeatAt = new Date().toISOString();
      if (this.snapshot.operationMode === 'simultaneous' && other.healthy) {
        this.snapshot.activeMasterLine = 'BOTH';
      }
      this.pushEvent({
        type: 'recovery',
        sourceLine: lineId,
        targetLine: this.snapshot.activeMasterLine,
        message: `Estudio ${lineId} recuperado en línea; transmisión reintegrada en modo ${this.snapshot.operationMode}.`,
      });
    }
    this.persist();
    return this.snapshot;
  }

  public updateLineState(
    lineId: 'A' | 'B',
    patch: Partial<
      Pick<
        BroadcastLineState,
        | 'isRecording'
        | 'isPlaying'
        | 'autonomousMode'
        | 'currentTitle'
        | 'currentFormat'
        | 'currentMediaUrl'
        | 'currentMediaType'
        | 'posterUrl'
        | 'queueCount'
      >
    >
  ): DualBroadcastSnapshot {
    const line = lineId === 'A' ? this.snapshot.lineA : this.snapshot.lineB;
    Object.assign(line, patch);
    line.lastHeartbeatAt = new Date().toISOString();
    if (line.healthy) {
      line.status = line.isRecording ? 'RECORDING_LIVE' : line.isPlaying ? 'ON_AIR' : 'STANDBY';
    }
    this.evaluateFailover();
    this.persist();
    return this.snapshot;
  }

  public pushToAirWhileRecording(params: {
    lineId: 'A' | 'B';
    title: string;
    format: string;
    mediaUrl: string;
    mediaType: 'video' | 'audio';
    posterUrl?: string;
    queueCount?: number;
  }): DualBroadcastSnapshot {
    const line = params.lineId === 'A' ? this.snapshot.lineA : this.snapshot.lineB;
    if (!line.healthy) {
      // Autonomous failover redirects new broadcast to healthy backup line automatically!
      const backup = params.lineId === 'A' ? this.snapshot.lineB : this.snapshot.lineA;
      backup.currentTitle = params.title;
      backup.currentFormat = `${params.format} (Respaldo ${params.lineId}->${backup.lineId})`;
      backup.currentMediaUrl = params.mediaUrl;
      backup.currentMediaType = params.mediaType;
      if (params.posterUrl) backup.posterUrl = params.posterUrl;
      backup.isPlaying = true;
      backup.status = 'ON_AIR';
      backup.cyclesCompleted += 1;
      backup.lastHeartbeatAt = new Date().toISOString();
      this.pushEvent({
        type: 'failover',
        sourceLine: params.lineId,
        targetLine: backup.lineId,
        message: `Estudio ${params.lineId} fuera de línea; "${params.title}" lanzado automáticamente al aire por Estudio ${backup.lineId}.`,
      });
    } else {
      line.currentTitle = params.title;
      line.currentFormat = params.format;
      line.currentMediaUrl = params.mediaUrl;
      line.currentMediaType = params.mediaType;
      if (params.posterUrl) line.posterUrl = params.posterUrl;
      if (typeof params.queueCount === 'number') line.queueCount = params.queueCount;
      line.isPlaying = true;
      line.cyclesCompleted += 1;
      line.lastHeartbeatAt = new Date().toISOString();
      line.status = line.isRecording ? 'RECORDING_LIVE' : 'ON_AIR';
      this.pushEvent({
        type: 'live_record_air',
        sourceLine: params.lineId,
        targetLine: params.lineId,
        message: `Estudio ${params.lineId} transmitiendo al aire mientras graba: "${params.title}".`,
      });
    }
    this.persist();
    return this.snapshot;
  }

  public tickHeartbeat() {
    const now = new Date().toISOString();
    if (this.snapshot.lineA.healthy) {
      this.snapshot.lineA.uptimeSec += 5;
      this.snapshot.lineA.lastHeartbeatAt = now;
    }
    if (this.snapshot.lineB.healthy) {
      this.snapshot.lineB.uptimeSec += 5;
      this.snapshot.lineB.lastHeartbeatAt = now;
    }
    this.evaluateFailover();
  }

  private evaluateFailover() {
    const aOk = this.snapshot.lineA.healthy;
    const bOk = this.snapshot.lineB.healthy;
    if (aOk && bOk) {
      this.snapshot.activeMasterLine =
        this.snapshot.operationMode === 'simultaneous'
          ? 'BOTH'
          : this.snapshot.activeMasterLine === 'B'
          ? 'B'
          : 'A';
    } else if (aOk && !bOk) {
      this.snapshot.activeMasterLine = 'A';
      this.snapshot.lineA.isPlaying = true;
    } else if (!aOk && bOk) {
      this.snapshot.activeMasterLine = 'B';
      this.snapshot.lineB.isPlaying = true;
    }
  }
}
