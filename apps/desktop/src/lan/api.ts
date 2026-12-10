import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";

export type Policy = "7d" | "30d" | "always_ask_on_reboot";

export interface Peer {
  device_id: string;
  device_name: string;
  cert_fingerprint_sha256: string;
  paired_at: number;
  last_seen_at: number;
}

export interface PairingPrompt {
  sessionId: string;
  deviceName: string;
  sas: string;
  expiresAt: number;
}

export interface Snapshot {
  phase: "starting" | "ready" | "connected" | "unavailable";
  hasLan: boolean;
  peer: Peer | null;
  pairing: PairingPrompt | null;
  pairingResult: string | null;
  deviceStatus: {
    batteryLevel: number;
    isCharging: boolean;
    deviceName: string;
    freeStorageBytes: number;
    features?: Array<"notifications" | "clipboard" | "links" | "transfer" | "media" | "input" | "ring">;
  } | null;
  latencyMs: number | null;
}

export interface Grant {
  qr: { v: number; id: string; name: string; ips: string[]; port: number; fp: string; token: string; exp: number };
  ips: string[];
  port: number;
  expiresAt: number;
  manualPin: string;
}

const initial: Snapshot = {
  phase: "starting", hasLan: false, peer: null, pairing: null, pairingResult: null,
  deviceStatus: null, latencyMs: null,
};

export function useLan() {
  const [snapshot, setSnapshot] = useState(initial);
  useEffect(() => {
    if (!isTauri()) {
      setSnapshot({ ...initial, phase: "unavailable" });
      return;
    }
    let disposed = false;
    let revision = 0;
    let stop: (() => void) | undefined;
    void (async () => {
      try {
        stop = await listen<Snapshot>("lan:connection-changed", ({ payload }) => {
          revision++;
          if (!disposed) setSnapshot(payload);
        });
        if (disposed) {
          stop();
          return;
        }
        const requestRevision = revision;
        const current = await invoke<Snapshot>("get_connection_state");
        if (!disposed && revision === requestRevision) setSnapshot(current);
      } catch {
        if (!disposed) setSnapshot({ ...initial, phase: "unavailable" });
      }
    })();
    return () => {
      disposed = true;
      stop?.();
    };
  }, []);
  return snapshot;
}

export function errorKey(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  switch (code) {
    case "NO_LAN": return "lan.noLan";
    case "BUSY": return "lan.busy";
    case "SESSION_ENDED": return "lan.sessionEnded";
    case "NOT_CONNECTED": return "lan.notConnected";
    case "STORAGE_FAILED": return "lan.storageFailed";
    case "FEATURE_UNAVAILABLE": return "exchange.updatePeer";
    case "INVALID_LINK": return "exchange.invalidLink";
    case "CLIPBOARD_UNAVAILABLE": return "exchange.invalidClipboard";
    case "INVALID_ACTION": return "exchange.invalidAction";
    case "TRANSFER_FAILED": return "phase3.failed";
    default: return "lan.unavailable";
  }
}
