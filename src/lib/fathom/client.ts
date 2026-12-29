import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Integração com o Fathom (gravador de reuniões). Único ponto de acesso à
 * API externa do Fathom. Documentação: https://developers.fathom.ai
 *
 * Variáveis de ambiente:
 * - FATHOM_WEBHOOK_SECRET: o `secret` (whsec_...) devolvido ao criar o
 *   webhook. Sem ele, o webhook recusa tudo.
 * - FATHOM_API_KEY: chave da API (Configurações > API Access no Fathom).
 *   Só é usada para buscar resumo/transcrição quando uma reunião é ligada
 *   à mão a um candidato. Pessoal: é a chave de quem grava as entrevistas.
 */

const API_BASE = "https://api.fathom.ai/external/v1";

export interface FathomTranscriptItem {
  speaker?: { display_name?: string | null } | null;
  text?: string | null;
  timestamp?: string | null;
}

export interface FathomInvitee {
  name?: string | null;
  email?: string | null;
  is_external?: boolean | null;
}

/** Campos do objeto Meeting que usamos (payload de "new meeting content ready"). */
export interface FathomMeeting {
  recording_id: number;
  title?: string | null;
  meeting_title?: string | null;
  share_url?: string | null;
  url?: string | null;
  recording_start_time?: string | null;
  calendar_invitees?: FathomInvitee[] | null;
  recorded_by?: { name?: string | null; email?: string | null } | null;
  transcript?: FathomTranscriptItem[] | null;
  default_summary?: { markdown_formatted?: string | null } | null;
}

/**
 * Verificação de assinatura do Fathom (padrão "Standard Webhooks"):
 * HMAC-SHA256 de `${webhook-id}.${webhook-timestamp}.${corpo bruto}`, com a
 * parte do segredo depois de `whsec_` decodificada de base64. O cabeçalho
 * `webhook-signature` traz uma ou mais assinaturas "v1,<base64>" separadas
 * por espaço. Rejeita timestamps a mais de 5 minutos do relógio.
 */
export function verifyFathomSignature(
  rawBody: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return false;

  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > 300) return false;

  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${rawBody}`).digest();

  return signature.split(" ").some((part) => {
    const [, sig] = part.split(",", 2);
    if (!sig) return false;
    const given = Buffer.from(sig, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/** Nome sem acento, maiúscula nem pontuação, para comparar pessoas. */
export function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Quem falou na reunião além de quem gravou, pelos nomes da transcrição. */
export function otherSpeakers(meeting: FathomMeeting): string[] {
  const recorder = normalizeName(meeting.recorded_by?.name ?? "");
  const byKey = new Map<string, string>();
  for (const item of meeting.transcript ?? []) {
    const name = item.speaker?.display_name?.trim();
    const key = name ? normalizeName(name) : "";
    if (name && key && key !== recorder && !byKey.has(key)) byKey.set(key, name);
  }
  return [...byKey.values()];
}

/** Título das reuniões sem convite na agenda; a tela de pendentes lê os nomes de volta. */
const SPEAKERS_TITLE_PREFIX = "Conversa com ";

export function titleFromSpeakers(names: string[]): string | null {
  return names.length > 0 ? SPEAKERS_TITLE_PREFIX + names.join(", ") : null;
}

/**
 * Candidato sugerido para uma reunião pendente: nome e sobrenome de quem falou
 * aparecem no nome da candidatura. Só sugere quando há um único possível; quem
 * confirma é o recrutador, porque nome igual não garante que é a pessoa.
 */
export function suggestByName<T extends { id: string; name: string }>(title: string | null, people: T[]): T | null {
  if (!title?.startsWith(SPEAKERS_TITLE_PREFIX)) return null;
  const speakers = title
    .slice(SPEAKERS_TITLE_PREFIX.length)
    .split(", ")
    .map((n) => normalizeName(n).split(" "))
    .filter((tokens) => tokens.length >= 2);
  const found = people.filter((p) => {
    const tokens = new Set(normalizeName(p.name).split(" "));
    return speakers.some((s) => s.every((t) => tokens.has(t)));
  });
  return found.length === 1 ? found[0] : null;
}

/** Transcrição em texto corrido: "[00:01:23] Nome: fala". */
export function transcriptToText(items: FathomTranscriptItem[] | null | undefined): string | null {
  if (!items || items.length === 0) return null;
  return items
    .map((t) => `[${t.timestamp ?? ""}] ${t.speaker?.display_name ?? "?"}: ${t.text ?? ""}`.trim())
    .join("\n");
}

async function fathomGet<T>(path: string): Promise<T | null> {
  const apiKey = process.env.FATHOM_API_KEY;
  if (!apiKey) {
    console.warn("[fathom] FATHOM_API_KEY não configurada.");
    return null;
  }
  const res = await fetch(`${API_BASE}${path}`, { headers: { "X-Api-Key": apiKey }, cache: "no-store" });
  if (!res.ok) {
    console.error(`[fathom] ${path} respondeu ${res.status}`);
    return null;
  }
  return (await res.json()) as T;
}

/** Resumo e transcrição de uma gravação, para quando ela é ligada à mão. */
export async function fetchRecordingContent(
  recordingId: number
): Promise<{ summary: string | null; transcript: string | null }> {
  const [summary, transcript] = await Promise.all([
    fathomGet<{ summary?: { markdown_formatted?: string | null } }>(`/recordings/${recordingId}/summary`),
    fathomGet<{ transcript?: FathomTranscriptItem[] }>(`/recordings/${recordingId}/transcript`),
  ]);
  return {
    summary: summary?.summary?.markdown_formatted ?? null,
    transcript: transcriptToText(transcript?.transcript),
  };
}
