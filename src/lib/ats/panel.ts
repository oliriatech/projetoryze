/**
 * Cálculos do painel por vaga (interno e do cliente). Funções puras, sem
 * acesso ao banco: recebem as linhas já carregadas e devolvem números
 * prontos para a tela. Ver `loadJobPanel` em ./panel-data.ts.
 *
 * Definições usadas em todo o painel:
 * - Etapa máxima alcançada: o degrau mais alto do funil que a candidatura já
 *   atingiu, pelo histórico de etapas (0031) e pela etapa atual. Uma pessoa
 *   rejeitada depois da entrevista conta como "chegou à entrevista".
 * - Pretensão: a confirmada na abordagem, se houver; senão a do formulário.
 */

import {
  FUNNEL_ORDER,
  REJECTION_GROUP_LABEL,
  REJECTION_REASONS,
  type RejectionGroup,
} from "./pipeline";
import {
  SOURCES,
  ceilingFit,
  formatMoney,
  labelOf,
  percentChange,
  type CeilingFit,
} from "./compensation";

export interface PanelApplication {
  id: string;
  name: string;
  source: string | null;
  pipelineStatus: string;
  rejectionReason: string | null;
  expectedSalary: number | null;
  confirmedExpectedSalary: number | null;
  currentSalary: number | null;
  createdAt: string;
}

export interface PanelEvent {
  applicationId: string;
  toStatus: string;
  changedAt: string;
}

export interface PanelJob {
  title: string;
  createdAt: string;
  clientName: string | null;
  city: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  /** Condições da vaga, já em texto (opcionais: vagas antigas não têm). */
  workModel?: string | null;
  contractType?: string | null;
  benefits?: string[];
  /** aberta | pausada | encerrada */
  status?: string | null;
}

export const FUNNEL_STEPS = [
  { order: 1, label: "Candidaturas" },
  { order: 2, label: "Contato feito" },
  { order: 3, label: "Entrevista Ryze" },
  { order: 4, label: "Finalistas enviados" },
  { order: 5, label: "Contratado" },
] as const;

export interface FunnelRow {
  label: string;
  count: number;
  /** % sobre a etapa anterior. `null` na primeira. */
  conversion: number | null;
}

export interface ChannelRow {
  source: string;
  label: string;
  total: number;
  advanced: number;
  finalists: number;
}

export interface SalaryPoint {
  id: string;
  name: string;
  value: number;
  fit: CeilingFit;
  maxStage: number;
}

export interface ReasonRow {
  key: string;
  label: string;
  count: number;
}

export interface StageDurationRow {
  label: string;
  medianDays: number;
  samples: number;
}

/** Quem parou numa etapa do funil e por quê (ligação funil -> motivos). */
export interface FunnelLoss {
  /** Etapa onde a pessoa parou (1 = triagem ... 4 = enviada ao cliente). */
  stage: number;
  label: string;
  /** Chegaram a esta etapa. */
  reached: number;
  /** Não chegaram à etapa seguinte. */
  lost: number;
  /** Desses, quantos foram descartados (o resto segue em andamento). */
  rejected: number;
  active: number;
  reasons: {
    key: string;
    label: string;
    group: RejectionGroup | null;
    count: number;
  }[];
}

/** Fase da vaga: muda a pergunta que o fim do painel responde. */
export type JobPhase = "buscando" | "finalistas" | "encerrada";

/** Vaga parecida (mesmo cargo, sem o nível) já aberta na Ryze. */
export interface HistoryRow {
  jobId: string;
  title: string;
  clientName: string | null;
  city: string | null;
  createdAt: string;
  salaryMax: number | null;
  informed: number;
  medianExpected: number | null;
  pctAboveCeiling: number | null;
  sameCity: boolean;
}

export interface SuggestedCeiling {
  /** Percentual de candidatos que o teto sugerido alcança. */
  target: number;
  value: number;
  /** "qualificados" = passaram da triagem e não foram descartados por perfil. */
  basis: "qualificados" | "todos";
  sample: number;
  /** Percentual da mesma base que o teto atual alcança. */
  currentCoverage: number | null;
  /** Base abaixo de RELIABLE_SAMPLE: mostrar, mas avisar que pode mudar. */
  smallBase: boolean;
}

/** Uma simulação de teto: quantos da base ele alcança. */
export interface CeilingOption {
  kind: "atual" | "mais_10" | "sugerido";
  value: number;
  reached: number;
  sample: number;
  pct: number;
}

export interface JobPanel {
  job: PanelJob;
  phase: JobPhase;
  totals: {
    applications: number;
    finalists: number;
    hired: number;
    applicationsPerFinalist: number | null;
    daysOpen: number;
    daysToFirstFinalist: number | null;
    /** Da primeira candidatura até o último finalista enviado. */
    daysToLastFinalist: number | null;
  };
  funnel: FunnelRow[];
  losses: FunnelLoss[];
  channels: ChannelRow[];
  salary: {
    informed: number;
    medianExpected: number | null;
    medianExpectedInterviewed: number | null;
    medianCurrent: number | null;
    medianRaisePct: number | null;
    pctAboveCeiling: number | null;
    pctWithin10: number | null;
    points: SalaryPoint[];
    suggestedCeiling: SuggestedCeiling | null;
    /** Quantas pretensões cabem na faixa, ficam até 10% acima ou mais de 10% acima. */
    fitCounts: { dentro: number; ate_10: number; acima_10: number };
    /**
     * Onde o mercado (os candidatos desta vaga) se concentra: metade do meio
     * das pretensões (do 25º ao 75º percentil) e o valor do meio. `position`
     * compara a faixa da vaga com o valor do meio.
     */
    market: {
      low: number;
      mid: number;
      high: number;
      sample: number;
      position: "dentro" | "abaixo" | "acima" | null;
    } | null;
    /** "Se o teto for X, alcança Y% da base" para o teto atual, +10% e o sugerido. */
    ceilingOptions: CeilingOption[];
    /**
     * Cenário para o painel do cliente: o menor teto, a partir do sugerido,
     * que alcança pelo menos MIN_GROUP pessoas a mais que o atual. Quem fica
     * de fora, se for 1 ou 2, a tela mostra como "menos de 3".
     */
    clientScenario: CeilingOption | null;
  };
  reasons: ReasonRow[];
  reasonGroups: ReasonRow[];
  stageDurations: StageDurationRow[];
  rejected: number;
  /** Preenchido pelo loader (panel-data.ts): vagas parecidas anteriores. */
  history: HistoryRow[];
  /** Frases de leitura do painel, geradas a partir dos números (sem IA). */
  insights: string[];
}

export const SUGGESTED_CEILING_TARGET = 70;
const MIN_QUALIFIED_SAMPLE = 5;
/** A partir daqui o teto sugerido já é base para conversar com o cliente. */
export const RELIABLE_SAMPLE = 8;
/**
 * Menor grupo que o painel do cliente mostra com número. Abaixo disso vira
 * "menos de 3" ou entra em "outros", para que ninguém seja identificado em
 * vagas pequenas (sugestão do André, 29/12).
 */
export const MIN_GROUP = 3;

/** Percentil pelo método do posto mais próximo (valor que alcança p% da base). */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1];
}

/** Cargo sem nível nem complementos: "Analista Financeiro Jr (Vitória)" → "analista financeiro". */
export function normalizeRoleTitle(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(
      (w) =>
        w &&
        ![
          "jr",
          "junior",
          "pl",
          "pleno",
          "sr",
          "senior",
          "i",
          "ii",
          "iii",
          "de",
          "da",
          "do",
          "e",
        ].includes(w),
    )
    .join(" ");
}

const PROFILE_REJECTIONS = new Set(
  REJECTION_REASONS.filter((r) => r.group === "perfil").map((r) => r.value),
);

const DAY_MS = 24 * 60 * 60 * 1000;

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function daysBetween(from: string, to: string | Date): number {
  return Math.max(
    0,
    Math.round((new Date(to).getTime() - new Date(from).getTime()) / DAY_MS),
  );
}

function pct(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}

export function computeJobPanel(
  job: PanelJob,
  applications: PanelApplication[],
  events: PanelEvent[],
  now: Date = new Date(),
): JobPanel {
  const eventsByApp = new Map<string, PanelEvent[]>();
  for (const e of events) {
    const list = eventsByApp.get(e.applicationId) ?? [];
    list.push(e);
    eventsByApp.set(e.applicationId, list);
  }
  for (const list of eventsByApp.values()) {
    list.sort(
      (a, b) =>
        new Date(a.changedAt).getTime() - new Date(b.changedAt).getTime(),
    );
  }

  const maxStage = new Map<string, number>();
  for (const app of applications) {
    let stage = 1;
    for (const e of eventsByApp.get(app.id) ?? [])
      stage = Math.max(stage, FUNNEL_ORDER[e.toStatus] ?? 1);
    stage = Math.max(stage, FUNNEL_ORDER[app.pipelineStatus] ?? 1);
    maxStage.set(app.id, stage);
  }
  const reached = (n: number) =>
    applications.filter((a) => (maxStage.get(a.id) ?? 1) >= n).length;

  // Funil
  const funnel: FunnelRow[] = FUNNEL_STEPS.map((step, i) => {
    const count = reached(step.order);
    const prev = i === 0 ? null : reached(FUNNEL_STEPS[i - 1].order);
    return {
      label: step.label,
      count,
      conversion: prev === null ? null : pct(count, prev),
    };
  });

  // Onde cada pessoa parou e por quê
  const LOSS_LABEL: Record<number, string> = {
    1: "Pararam na triagem",
    2: "Pararam no contato",
    3: "Pararam na entrevista Ryze",
    4: "Pararam no cliente",
  };
  const losses: FunnelLoss[] = [1, 2, 3, 4].map((stage) => {
    const stopped = applications.filter(
      (a) => (maxStage.get(a.id) ?? 1) === stage,
    );
    const rejectedHere = stopped.filter(
      (a) => a.pipelineStatus === "rejeitado",
    );
    const byReason = new Map<string, number>();
    for (const a of rejectedHere) {
      const k = a.rejectionReason ?? "sem_motivo";
      byReason.set(k, (byReason.get(k) ?? 0) + 1);
    }
    return {
      stage,
      label: LOSS_LABEL[stage],
      reached: reached(stage),
      lost: stopped.length,
      rejected: rejectedHere.length,
      active: stopped.length - rejectedHere.length,
      reasons: [...byReason.entries()]
        .map(([key, count]) => {
          const r = REJECTION_REASONS.find((x) => x.value === key);
          return {
            key,
            label: r?.label ?? "Sem motivo registrado",
            group: r?.group ?? null,
            count,
          };
        })
        .sort((a, b) => b.count - a.count),
    };
  });

  // Totais. O processo começa na abertura da vaga ou na primeira candidatura,
  // o que vier antes (vagas cadastradas depois de já haver candidatos).
  const processStart = [
    job.createdAt,
    ...applications.map((a) => a.createdAt),
  ].sort()[0];
  const finalists = reached(4);
  const phase: JobPhase =
    job.status === "encerrada"
      ? "encerrada"
      : finalists > 0
        ? "finalistas"
        : "buscando";
  const hired = reached(5);
  const firstFinalistAt = events
    .filter((e) => FUNNEL_ORDER[e.toStatus] === 4)
    .map((e) => e.changedAt)
    .sort()[0];
  // Quando o último finalista chegou: para cada finalista, a primeira vez que
  // entrou na etapa; depois, a mais recente entre elas.
  const finalistEntry = new Map<string, string>();
  for (const e of events) {
    if (FUNNEL_ORDER[e.toStatus] !== 4) continue;
    const prev = finalistEntry.get(e.applicationId);
    if (!prev || e.changedAt < prev) finalistEntry.set(e.applicationId, e.changedAt);
  }
  const lastFinalistAt = [...finalistEntry.values()].sort().at(-1);

  // Canais
  const channelMap = new Map<string, ChannelRow>();
  for (const app of applications) {
    const key = app.source ?? "nao_informado";
    const row =
      channelMap.get(key) ??
      ({
        source: key,
        label: app.source
          ? (labelOf(SOURCES, app.source) ?? app.source)
          : "Não informado",
        total: 0,
        advanced: 0,
        finalists: 0,
      } satisfies ChannelRow);
    row.total += 1;
    if ((maxStage.get(app.id) ?? 1) >= 2) row.advanced += 1;
    if ((maxStage.get(app.id) ?? 1) >= 4) row.finalists += 1;
    channelMap.set(key, row);
  }
  const channels = [...channelMap.values()].sort((a, b) => b.total - a.total);

  // Salário
  const effective = (a: PanelApplication) =>
    a.confirmedExpectedSalary ?? a.expectedSalary;
  const withExpected = applications.filter((a) => effective(a) !== null);
  const expectedValues = withExpected.map((a) => effective(a) as number);
  const fits = withExpected.map((a) => ceilingFit(effective(a), job.salaryMax));
  const comparable = fits.filter((f) => f !== "sem_dado").length;
  const raises = applications
    .map((a) => percentChange(a.currentSalary, effective(a)))
    .filter((v): v is number => v !== null);

  const points: SalaryPoint[] = withExpected.map((a) => ({
    id: a.id,
    name: a.name,
    value: effective(a) as number,
    fit: ceilingFit(effective(a), job.salaryMax),
    maxStage: maxStage.get(a.id) ?? 1,
  }));

  // Motivos
  const reasonCount = new Map<string, number>();
  const groupCount = new Map<RejectionGroup, number>();
  let rejected = 0;
  for (const app of applications) {
    if (app.pipelineStatus !== "rejeitado") continue;
    rejected += 1;
    const key = app.rejectionReason ?? "sem_motivo";
    reasonCount.set(key, (reasonCount.get(key) ?? 0) + 1);
    const group = REJECTION_REASONS.find(
      (r) => r.value === app.rejectionReason,
    )?.group;
    if (group) groupCount.set(group, (groupCount.get(group) ?? 0) + 1);
  }
  const reasons: ReasonRow[] = [...reasonCount.entries()]
    .map(([key, count]) => ({
      key,
      label:
        key === "sem_motivo"
          ? "Sem motivo registrado"
          : (REJECTION_REASONS.find((r) => r.value === key)?.label ?? key),
      count,
    }))
    .sort((a, b) => b.count - a.count);
  const reasonGroups: ReasonRow[] = [...groupCount.entries()]
    .map(([key, count]) => ({ key, label: REJECTION_GROUP_LABEL[key], count }))
    .sort((a, b) => b.count - a.count);

  // Tempo em cada etapa: do evento que entrou na etapa até o próximo evento.
  const durations = new Map<string, number[]>();
  for (const list of eventsByApp.values()) {
    for (let i = 0; i < list.length - 1; i++) {
      const stage =
        list[i].toStatus === "entrevista_rh"
          ? "finalista_enviado"
          : list[i].toStatus;
      const d =
        (new Date(list[i + 1].changedAt).getTime() -
          new Date(list[i].changedAt).getTime()) /
        DAY_MS;
      const arr = durations.get(stage) ?? [];
      arr.push(d);
      durations.set(stage, arr);
    }
  }
  const stageLabels: Record<string, string> = {
    triagem: "Triagem",
    contato: "Contato",
    entrevista_ryze: "Entrevista Ryze",
    finalista_enviado: "Finalista enviado",
  };
  const stageDurations: StageDurationRow[] = Object.entries(stageLabels)
    .filter(([key]) => (durations.get(key)?.length ?? 0) > 0)
    .map(([key, label]) => ({
      label,
      medianDays:
        Math.round((median(durations.get(key) as number[]) as number) * 10) /
        10,
      samples: (durations.get(key) as number[]).length,
    }));

  // Teto sugerido: valor que alcança 70% dos qualificados (passaram da
  // triagem e não caíram por perfil). Com poucos qualificados, usa todos.
  const qualified = withExpected.filter(
    (a) =>
      (maxStage.get(a.id) ?? 1) >= 2 &&
      !(
        a.pipelineStatus === "rejeitado" &&
        a.rejectionReason &&
        PROFILE_REJECTIONS.has(a.rejectionReason)
      ),
  );
  const basisApps =
    qualified.length >= MIN_QUALIFIED_SAMPLE ? qualified : withExpected;
  const basisValues = basisApps.map((a) => effective(a) as number);
  const p70 = percentile(basisValues, SUGGESTED_CEILING_TARGET);
  const suggestedCeiling: SuggestedCeiling | null =
    p70 !== null && basisValues.length >= MIN_QUALIFIED_SAMPLE
      ? {
          target: SUGGESTED_CEILING_TARGET,
          value: Math.ceil(p70 / 100) * 100,
          basis: basisApps === qualified ? "qualificados" : "todos",
          sample: basisValues.length,
          smallBase: basisValues.length < RELIABLE_SAMPLE,
          currentCoverage:
            job.salaryMax !== null
              ? pct(
                  basisValues.filter((v) => v <= (job.salaryMax as number))
                    .length,
                  basisValues.length,
                )
              : null,
        }
      : null;

  const ceilingOptions: CeilingOption[] = [];
  if (basisValues.length >= MIN_QUALIFIED_SAMPLE) {
    const option = (
      kind: CeilingOption["kind"],
      value: number,
    ): CeilingOption => {
      const reachedCount = basisValues.filter((v) => v <= value).length;
      return {
        kind,
        value,
        reached: reachedCount,
        sample: basisValues.length,
        pct: pct(reachedCount, basisValues.length) as number,
      };
    };
    if (job.salaryMax !== null) {
      ceilingOptions.push(option("atual", job.salaryMax));
      const plus10 = Math.ceil((job.salaryMax * 1.1) / 100) * 100;
      if (!suggestedCeiling || Math.abs(plus10 - suggestedCeiling.value) >= 100)
        ceilingOptions.push(option("mais_10", plus10));
    }
    if (
      suggestedCeiling &&
      (job.salaryMax === null || suggestedCeiling.value !== job.salaryMax)
    ) {
      ceilingOptions.push(option("sugerido", suggestedCeiling.value));
    }
    ceilingOptions.sort((a, b) => a.value - b.value);
  }

  let clientScenario: CeilingOption | null = null;
  const currentOption = ceilingOptions.find((o) => o.kind === "atual");
  const suggestedOption = ceilingOptions.find((o) => o.kind === "sugerido");
  if (currentOption && suggestedOption && suggestedOption.value > currentOption.value) {
    const sorted = [...basisValues].sort((a, b) => a - b);
    const candidates = [
      suggestedOption.value,
      ...sorted
        .filter((v) => v > suggestedOption.value)
        .map((v) => Math.ceil(v / 100) * 100),
    ];
    for (const value of candidates) {
      const reachedCount = sorted.filter((v) => v <= value).length;
      if (reachedCount - currentOption.reached >= MIN_GROUP) {
        clientScenario = {
          kind: "sugerido",
          value,
          reached: reachedCount,
          sample: sorted.length,
          pct: pct(reachedCount, sorted.length) as number,
        };
        break;
      }
    }
  }

  const interviewedExpected = withExpected
    .filter((a) => (maxStage.get(a.id) ?? 1) >= 3)
    .map((a) => effective(a) as number);

  return {
    job,
    phase,
    totals: {
      applications: applications.length,
      finalists,
      hired,
      applicationsPerFinalist:
        finalists > 0
          ? Math.round((applications.length / finalists) * 10) / 10
          : null,
      daysOpen: daysBetween(processStart, now),
      daysToFirstFinalist: firstFinalistAt
        ? daysBetween(processStart, firstFinalistAt)
        : null,
      daysToLastFinalist: lastFinalistAt
        ? daysBetween(processStart, lastFinalistAt)
        : null,
    },
    funnel,
    losses,
    channels,
    salary: {
      informed: withExpected.length,
      medianExpected: median(expectedValues),
      medianExpectedInterviewed: median(interviewedExpected),
      medianCurrent: median(
        applications
          .map((a) => a.currentSalary)
          .filter((v): v is number => v !== null),
      ),
      medianRaisePct: median(raises),
      pctAboveCeiling: comparable
        ? pct(
            fits.filter((f) => f === "acima_10" || f === "ate_10").length,
            comparable,
          )
        : null,
      pctWithin10: comparable
        ? pct(fits.filter((f) => f === "ate_10").length, comparable)
        : null,
      points,
      suggestedCeiling,
      fitCounts: {
        dentro: fits.filter((f) => f === "dentro").length,
        ate_10: fits.filter((f) => f === "ate_10").length,
        acima_10: fits.filter((f) => f === "acima_10").length,
      },
      ceilingOptions,
      clientScenario,
      market: marketBand(expectedValues, job.salaryMin, job.salaryMax),
    },
    reasons,
    reasonGroups,
    stageDurations,
    rejected,
    history: [],
    insights: [],
  };
}

/**
 * Faixa do mercado e posição da vaga. Regra do selo, pelo valor do meio
 * (metade dos candidatos pede menos, metade pede mais): teto da vaga abaixo
 * dele = "abaixo"; piso da vaga acima dele = "acima"; senão "dentro".
 */
function marketBand(
  values: number[],
  min: number | null,
  max: number | null,
): JobPanel["salary"]["market"] {
  if (values.length < MIN_QUALIFIED_SAMPLE) return null;
  const mid = median(values) as number;
  const position =
    max === null
      ? null
      : max < mid
        ? "abaixo"
        : min !== null && min > mid
          ? "acima"
          : "dentro";
  return {
    low: percentile(values, 25) as number,
    mid,
    high: percentile(values, 75) as number,
    sample: values.length,
    position,
  };
}

function brl(v: number): string {
  return `R$ ${formatMoney(Math.round(v))}`;
}

/**
 * Frases de leitura para o topo do painel. Regras fixas sobre os números,
 * sem IA. `internal` libera frases com comparação entre vagas de outros
 * clientes (nunca mostradas ao cliente).
 */
export function buildInsights(panel: JobPanel, internal: boolean): string[] {
  const out: string[] = [];
  const { salary, job, reasonGroups, rejected, channels, totals, history } =
    panel;

  if (salary.pctAboveCeiling !== null && job.salaryMax !== null) {
    out.push(
      `${salary.pctAboveCeiling}% dos candidatos que informaram pretensão pedem acima do teto de ${brl(job.salaryMax)}` +
        (salary.pctWithin10
          ? `, sendo ${salary.pctWithin10}% até 10% acima (faixa negociável).`
          : "."),
    );
  }
  const sc = salary.suggestedCeiling;
  if (
    sc &&
    job.salaryMax !== null &&
    sc.currentCoverage !== null &&
    sc.value > job.salaryMax
  ) {
    out.push(
      `O teto atual alcança ${sc.currentCoverage}% dos ${sc.basis === "qualificados" ? "candidatos qualificados" : "candidatos"}. Para alcançar ${sc.target}%, precisaria ser de cerca de ${brl(sc.value)}.`,
    );
  } else if (sc && job.salaryMax !== null && sc.currentCoverage !== null) {
    out.push(
      `O teto atual já alcança ${sc.currentCoverage}% dos ${sc.basis === "qualificados" ? "candidatos qualificados" : "candidatos"}: a remuneração não é o gargalo.`,
    );
  }
  const conditions = reasonGroups.find((g) => g.key === "mercado");
  if (conditions && rejected > 0) {
    const share = pct(conditions.count, rejected) as number;
    if (share >= 20)
      out.push(
        `${share}% dos descartes foram por condições da vaga (salário, benefícios, regime ou local).`,
      );
  }
  const best = [...channels]
    .filter((c) => c.finalists > 0)
    .sort((a, b) => b.finalists - a.finalists)[0];
  const biggest = channels[0];
  if (internal && best && biggest && best.source !== biggest.source) {
    out.push(
      `${biggest.label} trouxe mais candidaturas, mas ${best.label} trouxe mais finalistas.`,
    );
  }
  if (totals.applicationsPerFinalist !== null) {
    out.push(
      `Foram analisadas ${String(totals.applicationsPerFinalist).replace(".", ",")} candidaturas para cada finalista apresentado.`,
    );
  }
  const histMedians = history
    .map((h) => h.medianExpected)
    .filter((v): v is number => v !== null);
  const histMedian = median(histMedians);
  if (
    histMedian !== null &&
    salary.medianExpected !== null &&
    histMedians.length > 0
  ) {
    const diff = Math.round(
      ((salary.medianExpected - histMedian) / histMedian) * 100,
    );
    const word =
      diff > 0
        ? `${diff}% acima`
        : diff < 0
          ? `${-diff}% abaixo`
          : "em linha com a";
    out.push(
      `A pretensão mediana desta vaga (${brl(salary.medianExpected)}) está ${word}${diff === 0 ? "" : " da"} mediana de ${histMedians.length} vaga${histMedians.length > 1 ? "s" : ""} parecida${histMedians.length > 1 ? "s" : ""} já conduzida${histMedians.length > 1 ? "s" : ""} pela Ryze (${brl(histMedian)}).`,
    );
  }
  return out;
}
