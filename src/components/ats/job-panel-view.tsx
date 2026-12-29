import { formatMoney } from "@/lib/ats/compensation";
import { MIN_GROUP, type FunnelLoss, type JobPanel } from "@/lib/ats/panel";
import type { RejectionGroup } from "@/lib/ats/pipeline";
import {
  Briefcase,
  Check,
  ChevronDown,
  FileText,
  Filter,
  Gift,
  HelpCircle,
  Lightbulb,
  MapPin,
  Phone,
  Star,
  UserMinus,
  Users,
  Video,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

/**
 * Painel por vaga, contado como uma história: a vaga -> quem se candidatou ->
 * até onde chegaram -> por que saíram -> o salário pesou? -> o que
 * recomendamos. Cada bloco tem uma frase tirada dos números e um gráfico.
 * Visual (direção B aprovada pelo Thiago em 28/12): faixa escura no topo com
 * a frase-resumo e os números do funil, cartões claros por baixo, laranja
 * da Ryze só no que importa.
 *
 * `variant="cliente"` é a versão aberta por link, sem login: só números
 * agregados, sem nome de candidato, canais só com o total, motivos agrupados
 * e sem comparação com vagas de outros clientes.
 */
export function JobPanelView({
  panel,
  variant,
  brand = false,
  updatedAt,
}: {
  panel: JobPanel;
  variant: "interno" | "cliente";
  /** Mostra o logo da Ryze na faixa escura (página do cliente). */
  brand?: boolean;
  updatedAt?: string;
}) {
  const internal = variant === "interno";
  const compact = !internal && panel.phase !== "buscando";
  return (
    <div className="flex flex-col">
      <Hero
        panel={panel}
        internal={internal}
        brand={brand}
        updatedAt={updatedAt}
      />
      <div className="relative -mt-12 flex flex-col gap-4 px-3 sm:px-6">
        {compact ? (
          <ClientSummary panel={panel} />
        ) : (
          <>
            <Applicants panel={panel} internal={internal} />
            <FunnelStep panel={panel} internal={internal} />
            <ExitsStep panel={panel} internal={internal} />
            <SalaryStep panel={panel} internal={internal} />
            {panel.phase === "finalistas" ? (
              <DeliveryStep panel={panel} internal={internal} />
            ) : (
              <RecommendationStep panel={panel} internal={internal} />
            )}
          </>
        )}
        {!internal && <Glossary panel={panel} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Estrutura                                                           */
/* ------------------------------------------------------------------ */

function money(value: number | null): string {
  return value === null ? "—" : `R$ ${formatMoney(Math.round(value))}`;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Grupo pequeno demais para mostrar com número ao cliente (1 ou 2 pessoas). */
function isSmall(n: number): boolean {
  return n > 0 && n < MIN_GROUP;
}

/** Número para o cliente: abaixo de 3 pessoas vira "menos de 3". */
function safe(n: number, internal: boolean): string {
  return !internal && isSmall(n) ? `menos de ${MIN_GROUP}` : String(n);
}

/**
 * "alcança 8 dos 13 candidatos com perfil". Para o cliente, nem quem é
 * alcançado nem quem fica de fora pode ser um grupo de 1 ou 2 pessoas.
 */
function reachText(
  reached: number,
  sample: number,
  baseLabel: string,
  internal: boolean,
): string {
  const left = sample - reached;
  if (!internal && isSmall(reached))
    return `alcança menos de ${MIN_GROUP} dos ${sample} ${baseLabel}`;
  if (!internal && isSmall(left))
    return `alcança quase todos os ${sample} ${baseLabel} (ficam de fora menos de ${MIN_GROUP})`;
  return `alcança ${reached} dos ${sample} ${baseLabel}`;
}

const STEP_ICON: Record<number, LucideIcon> = {
  1: Users,
  2: Filter,
  3: UserMinus,
  4: Wallet,
  5: Lightbulb,
};

const CARD =
  "rounded-2xl bg-[#fffdf9] p-5 shadow-[0_8px_24px_rgba(46,44,42,0.08)] sm:p-6 dark:bg-bg-surface";

function Step({
  n,
  title,
  lead,
  icon,
  children,
}: {
  n: number;
  title: string;
  lead: React.ReactNode;
  icon?: LucideIcon;
  children?: React.ReactNode;
}) {
  const Icon = icon ?? STEP_ICON[n] ?? Star;
  return (
    <section className={CARD}>
      <h2 className="flex items-center gap-2 font-display text-body font-semibold text-fg">
        <Icon className="h-5 w-5 text-accent-500" aria-hidden="true" />
        <span className="text-fg-muted">{n}.</span> {title}
      </h2>
      <p className="mt-2 max-w-2xl text-body text-fg">{lead}</p>
      {children && <div className="mt-6">{children}</div>}
    </section>
  );
}

function Hi({ children }: { children: React.ReactNode }) {
  return <span className="font-semibold text-accent-500">{children}</span>;
}

/** Texto com o degradê laranja da Ryze (usado na faixa escura). */
function Grad({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="bg-clip-text text-transparent"
      style={{ backgroundImage: "var(--gradient-ryze)" }}
    >
      {children}
    </span>
  );
}

function More({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <details className="mt-6 text-body-sm">
      <summary className="cursor-pointer text-fg-muted">{label}</summary>
      <div className="mt-3 text-fg-muted">{children}</div>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* Faixa escura: a vaga, a frase-resumo e os números do funil           */
/* ------------------------------------------------------------------ */

const PHASE_LABEL = {
  buscando: "Buscando candidatos",
  finalistas: "Finalistas enviados",
  encerrada: "Vaga encerrada",
} as const;

const POSITION_SENTENCE = {
  dentro: "Sua faixa salarial está dentro do que os candidatos desta vaga pedem.",
  abaixo: "Sua faixa salarial está abaixo do que os candidatos desta vaga pedem.",
  acima: "Sua faixa salarial está acima do que os candidatos desta vaga pedem.",
} as const;

function Hero({
  panel,
  internal,
  brand,
  updatedAt,
}: {
  panel: JobPanel;
  internal: boolean;
  brand: boolean;
  updatedAt?: string;
}) {
  const { job, totals, funnel, phase, salary } = panel;
  const days =
    totals.daysToLastFinalist ?? totals.daysToFirstFinalist ?? totals.daysOpen;
  const position = salary.market?.position ?? null;
  // Na busca, se há teto sugerido acima do atual, o topo fala do alcance da
  // faixa (e não "dentro do mercado"), para não contradizer a recomendação.
  const current = salary.ceilingOptions.find((o) => o.kind === "atual");
  const suggested = salary.ceilingOptions.find((o) => o.kind === "sugerido");
  const reachTail =
    phase === "buscando" &&
    current &&
    suggested &&
    suggested.value > current.value
      ? `Sua faixa ${reachText(
          current.reached,
          current.sample,
          salary.suggestedCeiling?.basis === "todos"
            ? "candidatos"
            : "candidatos com perfil",
          internal,
        )}.`
      : null;
  const daysNote =
    totals.applications === 0 || phase === "encerrada"
      ? null
      : phase === "finalistas"
        ? "Dias contados da primeira candidatura até o último finalista enviado."
        : "Dias contados desde a primeira candidatura.";
  const tail =
    totals.applications === 0
      ? ""
      : (reachTail ?? (position ? POSITION_SENTENCE[position] : ""));

  let headline: React.ReactNode;
  if (totals.applications === 0)
    headline = `Vaga aberta há ${plural(totals.daysOpen, "dia", "dias")}. As candidaturas aparecem aqui.`;
  else if (phase === "finalistas")
    headline = (
      <>
        Entregamos{" "}
        <Grad>
          {plural(totals.finalists, "finalista", "finalistas")}{" "}
          {days === 0 ? "no mesmo dia" : `em ${plural(days, "dia", "dias")}`}
        </Grad>
        .
      </>
    );
  else if (phase === "encerrada")
    headline = (
      <>
        Vaga encerrada com{" "}
        <Grad>
          {plural(
            totals.finalists,
            "finalista entregue",
            "finalistas entregues",
          )}
        </Grad>
        .
      </>
    );
  else
    headline = (
      <>
        <Grad>
          {plural(totals.applications, "candidatura", "candidaturas")}
        </Grad>{" "}
        em {plural(totals.daysOpen, "dia", "dias")}.
      </>
    );

  const meta: { icon: LucideIcon; text: string }[] = [];
  if (job.salaryMax !== null)
    meta.push({
      icon: Wallet,
      text: `${job.salaryMin !== null ? `${money(job.salaryMin)} a ` : "até "}${money(job.salaryMax)}`,
    });
  const regime = [job.contractType, job.workModel].filter(Boolean).join(" · ");
  if (regime) meta.push({ icon: Briefcase, text: regime });
  if (job.city) meta.push({ icon: MapPin, text: job.city });
  if (job.benefits && job.benefits.length > 0)
    meta.push({ icon: Gift, text: job.benefits.join(" · ") });

  const kpis = [
    { v: funnel[0]?.count ?? totals.applications, l: "candidaturas" },
    { v: funnel[1]?.count ?? 0, l: "conversas" },
    { v: funnel[2]?.count ?? 0, l: "entrevistas" },
    {
      v: totals.finalists,
      l: totals.finalists === 1 ? "finalista" : "finalistas",
    },
  ];

  return (
    <section className="rounded-3xl bg-[#2e2c2a] px-5 pb-20 pt-5 text-[#f3f0ea] sm:px-8 sm:pt-7">
      {(brand || updatedAt) && (
        <div className="mb-6 flex items-center justify-between gap-4">
          {brand ? <Logo size="sm" tone="dark-bg" /> : <span />}
          {updatedAt && (
            <span className="text-caption text-[#ada396]">
              Atualizado em {updatedAt}
            </span>
          )}
        </div>
      )}
      <p className="text-caption font-medium uppercase tracking-wider text-[#ada396]">
        {[job.title, internal ? job.clientName : null, PHASE_LABEL[phase]]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <h2 className="mt-2 max-w-3xl font-display text-heading-lg font-semibold leading-tight sm:text-display-md">
        {headline} {tail}
      </h2>
      {daysNote && (
        <p className="mt-2 text-caption text-[#ada396]">{daysNote}</p>
      )}
      {meta.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-body-sm text-[#c9c1b3]">
          {meta.map((m) => (
            <li key={m.text} className="flex items-center gap-1.5">
              <m.icon className="h-4 w-4 text-accent-400" aria-hidden="true" />
              {m.text}
            </li>
          ))}
        </ul>
      )}
      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-[#443e36] sm:grid-cols-4">
        {kpis.map((k, i) => (
          <div key={k.l} className="bg-[#3a3633] px-4 py-4 sm:px-5">
            <dt className="sr-only">{k.l}</dt>
            <dd
              className={cn(
                "font-display text-display-md font-semibold tabular-nums leading-none",
                i === kpis.length - 1 && "text-accent-400",
              )}
            >
              {k.v}
            </dd>
            <p className="mt-1.5 text-body-sm text-[#c9c1b3]">{k.l}</p>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Quem se candidatou                                               */
/* ------------------------------------------------------------------ */

function Applicants({
  panel,
  internal,
}: {
  panel: JobPanel;
  internal: boolean;
}) {
  const { totals } = panel;
  // Para o cliente, canais com 1 ou 2 candidaturas entram juntos em "Outros
  // canais", para ninguém ser reconhecido pelo canal (uma indicação, por ex.).
  const channels = internal ? panel.channels : foldSmallChannels(panel.channels);
  const top = channels[0];
  const topFinalists = Math.max(0, ...channels.map((c) => c.finalists));
  const leaders = channels.filter(
    (c) => c.finalists === topFinalists && topFinalists > 0,
  );
  // Só destaca um canal quando ele sozinho trouxe mais finalistas.
  const best = leaders.length === 1 ? leaders[0] : undefined;
  const max = Math.max(1, ...channels.map((c) => c.total));

  const lead =
    totals.applications === 0 ? (
      "Ainda não há candidaturas."
    ) : (
      <>
        {plural(totals.applications, "candidatura", "candidaturas")} em{" "}
        {plural(totals.daysOpen, "dia", "dias")}.
        {top &&
          channels.length > 1 &&
          ` ${top.label} trouxe mais (${top.total}).`}
        {internal && best && top && best.source !== top.source && (
          <>
            {" "}
            Mas os finalistas vieram mais do <Hi>{best.label}</Hi>.
          </>
        )}
      </>
    );

  return (
    <Step n={1} title="Quem se candidatou" lead={lead}>
      {channels.length > 0 && (
        <ul className="flex flex-col gap-3">
          {channels.map((c) => (
            <li
              key={c.source}
              className="grid grid-cols-[7rem_1fr_auto] items-center gap-4 sm:grid-cols-[9rem_1fr_12rem]"
            >
              <span className="text-body-sm text-fg">{c.label}</span>
              <div className="h-2 rounded-full bg-bg-surface-2">
                <div
                  className={cn(
                    "h-2 rounded-full",
                    internal && best?.source === c.source
                      ? "bg-accent-500"
                      : "bg-neutral-400 dark:bg-neutral-500",
                  )}
                  style={{ width: `${(c.total / max) * 100}%` }}
                />
              </div>
              <span className="text-right text-body-sm tabular-nums text-fg">
                {c.total}
                {internal && (
                  <span className="text-fg-muted">
                    {" "}
                    · {c.finalists}{" "}
                    {c.finalists === 1 ? "finalista" : "finalistas"}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Step>
  );
}

function foldSmallChannels(rows: JobPanel["channels"]): JobPanel["channels"] {
  const kept = rows.filter((c) => !isSmall(c.total));
  const folded = rows.filter((c) => isSmall(c.total));
  if (folded.length === 0) return rows;
  const other = {
    source: "outros",
    label: "Outros canais",
    total: folded.reduce((s, c) => s + c.total, 0),
    advanced: folded.reduce((s, c) => s + c.advanced, 0),
    finalists: folded.reduce((s, c) => s + c.finalists, 0),
  };
  return [...kept, other];
}

/* ------------------------------------------------------------------ */
/* 2. Até onde chegaram                                                */
/* ------------------------------------------------------------------ */

const STAGE_NAME: Record<number, string> = {
  1: "na triagem",
  2: "no contato",
  3: "na entrevista Ryze",
  4: "no cliente",
};

/**
 * Etapa (triagem, contato ou entrevista) onde mais gente saiu de fato:
 * conta só os descartados, nunca quem ainda está em andamento. Maior
 * proporção primeiro; empate fica com a que perdeu mais pessoas.
 */
function biggestLoss(losses: FunnelLoss[]): FunnelLoss | null {
  const candidates = losses.filter(
    (l) => l.stage <= 3 && l.reached > 0 && l.rejected > 0,
  );
  if (candidates.length === 0) return null;
  return candidates.sort(
    (a, b) =>
      b.rejected * a.reached - a.rejected * b.reached ||
      b.rejected - a.rejected,
  )[0];
}

function FunnelStep({
  panel,
  internal,
}: {
  panel: JobPanel;
  internal: boolean;
}) {
  const { funnel, losses, totals, stageDurations } = panel;
  if (totals.applications === 0) return null;
  const worst = biggestLoss(losses);
  const top = Math.max(1, funnel[0]?.count ?? 1);

  const lead = (
    <>
      {totals.finalists > 0
        ? `${plural(totals.finalists, "finalista enviado", "finalistas enviados")} ao cliente.`
        : "Nenhum finalista enviado ainda."}
      {worst && (
        <>
          {" "}
          A maior perda foi <Hi>{STAGE_NAME[worst.stage]}</Hi>: {worst.rejected}{" "}
          de {worst.reached} saíram do processo.
        </>
      )}
    </>
  );

  return (
    <Step n={2} title="Até onde chegaram" lead={lead}>
      <ol className="flex flex-col gap-3">
        {funnel.map((f, i) => {
          // Cada linha mostra o que aconteceu NAQUELA etapa: quantos saíram
          // nela e quantos ainda estão nela (não confundir com a próxima).
          const here = losses[i];
          const isWorst = here && worst && here.stage === worst.stage;
          return (
            <li key={f.label}>
              <div className="grid grid-cols-[8rem_1fr] items-center gap-4 sm:grid-cols-[10rem_1fr]">
                <span className="text-right text-body-sm text-fg">
                  {f.label}
                </span>
                <div className="flex items-center gap-3">
                  <div
                    className="h-7 rounded-md bg-neutral-300 dark:bg-neutral-600"
                    style={{
                      width: `${Math.max(f.count > 0 ? 3 : 0.5, (f.count / top) * 85)}%`,
                    }}
                  />
                  <span className="text-body-sm font-semibold tabular-nums text-fg">
                    {f.count}
                  </span>
                </div>
              </div>
              {here && here.lost > 0 && (
                <p className="pl-[9rem] pt-1 text-caption tabular-nums text-fg-muted sm:pl-[11rem]">
                  {here.rejected > 0 && (
                    <span
                      className={cn(isWorst && "font-semibold text-accent-500")}
                    >
                      {here.rejected}{" "}
                      {here.rejected === 1 ? "saiu" : "saíram"} nesta etapa
                    </span>
                  )}
                  {here.rejected > 0 && here.active > 0 && " · "}
                  {here.active > 0 &&
                    `${here.active} ${here.active === 1 ? "ainda está" : "ainda estão"} nela`}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {internal && stageDurations.length > 0 && (
        <p className="mt-6 text-body-sm text-fg-muted">
          Tempo típico em cada etapa:{" "}
          {stageDurations
            .map(
              (d) =>
                `${d.label} ${String(d.medianDays).replace(".", ",")} ${d.medianDays === 1 ? "dia" : "dias"}`,
            )
            .join(" · ")}
          .
        </p>
      )}
    </Step>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Por que saíram                                                   */
/* ------------------------------------------------------------------ */

const GROUP_SHORT: Record<RejectionGroup, string> = {
  perfil: "perfil",
  mercado: "condições da vaga",
  candidato: "desistência do candidato",
  cliente: "decisão do cliente",
};

const STOP_LABEL: Record<number, string> = {
  1: "Na triagem",
  2: "No contato",
  3: "Na entrevista Ryze",
  4: "No cliente",
};

function ExitsStep({
  panel,
  internal,
}: {
  panel: JobPanel;
  internal: boolean;
}) {
  const { losses, rejected, reasonGroups } = panel;
  const rows = losses.filter((l) => l.lost > 0);
  if (rows.length === 0) return null;
  const max = Math.max(1, ...rows.map((r) => r.lost));
  // Cliente: motivo só aparece com nome quando soma 3 pessoas ou mais; o
  // resto vira "outros motivos". Por etapa ele vê só quantos saíram, sem o
  // motivo, para não dar para cruzar etapa e motivo e chegar a uma pessoa.
  const visibleGroups = reasonGroups.filter(
    (g) => g.count > 0 && (internal || !isSmall(g.count)),
  );
  const otherCount =
    rejected - visibleGroups.reduce((sum, g) => sum + g.count, 0);
  const mainGroups = visibleGroups.slice(0, 2);

  const lead =
    rejected === 0 ? (
      "Ninguém foi descartado até agora: quem não avançou ainda está em andamento."
    ) : (
      <>
        {plural(rejected, "pessoa descartada", "pessoas descartadas")}
        {mainGroups.length > 0 && (
          <>
            , principalmente por{" "}
            {mainGroups.map((g, i) => (
              <span key={g.key}>
                {i > 0 && " e "}
                {g.key === "mercado" ? (
                  <Hi>{GROUP_SHORT.mercado}</Hi>
                ) : (
                  GROUP_SHORT[g.key as RejectionGroup]
                )}{" "}
                ({g.count})
              </span>
            ))}
          </>
        )}
        .
      </>
    );

  return (
    <Step n={3} title="Por que saíram" lead={lead}>
      <ul className="flex flex-col gap-5">
        {rows.map((l) => {
          const market = l.reasons
            .filter((r) => r.group === "mercado")
            .reduce((s, r) => s + r.count, 0);
          const marketShown = internal ? market : 0;
          const otherRejected = l.rejected - marketShown;
          const details = internal
            ? l.reasons.map((r) => `${r.label} (${r.count})`)
            : [];
          const head =
            l.rejected > 0
              ? `${l.rejected} ${l.rejected === 1 ? "saiu" : "saíram"} nesta etapa`
              : null;
          if (l.active > 0)
            details.push(
              `${l.active} ${l.active === 1 ? "ainda está" : "ainda estão"} nela`,
            );
          return (
            <li
              key={l.stage}
              className="grid grid-cols-[8rem_1fr] gap-4 sm:grid-cols-[10rem_1fr]"
            >
              <span className="text-right text-body-sm text-fg">
                {STOP_LABEL[l.stage]}
              </span>
              <div>
                <div
                  className="flex h-2 gap-0.5"
                  style={{ width: `${(l.lost / max) * 85}%` }}
                >
                  {marketShown > 0 && (
                    <div
                      className="h-2 rounded-full bg-accent-500"
                      style={{ flex: marketShown }}
                    />
                  )}
                  {otherRejected > 0 && (
                    <div
                      className="h-2 rounded-full bg-neutral-400 dark:bg-neutral-500"
                      style={{ flex: otherRejected }}
                    />
                  )}
                  {l.active > 0 && (
                    <div
                      className="h-2 rounded-full bg-bg-surface-2"
                      style={{ flex: l.active }}
                    />
                  )}
                </div>
                <p className="mt-1.5 text-body-sm text-fg">
                  {head && (
                    <span className="font-semibold tabular-nums">{head}</span>
                  )}
                  <span className="text-fg-muted">
                    {head && details.length > 0 ? " · " : ""}
                    {details.join(" · ")}
                  </span>
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      {internal ? (
        <div className="mt-5 flex flex-wrap gap-5 text-caption text-fg-muted">
          <Swatch className="bg-accent-500" text="Condições da vaga" />
          <Swatch
            className="bg-neutral-400 dark:bg-neutral-500"
            text="Outros motivos"
          />
          <Swatch className="bg-bg-surface-2" text="Ainda na etapa" />
        </div>
      ) : (
        <>
          {rejected > 0 && (
            <p className="mt-5 text-body-sm text-fg">
              <span className="text-fg-muted">Motivos no processo todo: </span>
              {[
                ...visibleGroups.map(
                  (g) =>
                    `${capitalize(GROUP_SHORT[g.key as RejectionGroup] ?? g.label)} (${g.count})`,
                ),
                ...(otherCount > 0 ? [`Outros motivos (${otherCount})`] : []),
              ].join(" · ")}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-5 text-caption text-fg-muted">
            <Swatch
              className="bg-neutral-400 dark:bg-neutral-500"
              text="Saíram"
            />
            <Swatch className="bg-bg-surface-2" text="Ainda na etapa" />
          </div>
        </>
      )}
    </Step>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Swatch({ className, text }: { className: string; text: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        className={cn("inline-block h-2 w-4 rounded-full", className)}
        aria-hidden="true"
      />
      {text}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* 4. O salário pesou?                                                 */
/* ------------------------------------------------------------------ */

interface Bucket {
  lo: number;
  hi: number;
  count: number;
  above: boolean;
}

/**
 * Faixas de R$ 500 (ou 1.000 se a dispersão for grande), alinhadas ao teto.
 * Cada faixa vai de "mais que lo" até "hi" inclusive; a primeira começa
 * exatamente na menor pretensão.
 */
function salaryBuckets(values: number[], ceiling: number | null): Bucket[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const step = max - min > 6000 ? 1000 : 500;
  const anchor = ceiling ?? 0;
  const lo = anchor - step * Math.ceil((anchor - min) / step);
  const out: Bucket[] = [];
  for (let start = lo; start < max; start += step) {
    out.push({
      lo: start,
      hi: start + step,
      count: values.filter(
        (v) => (v > start || (start === lo && v === lo)) && v <= start + step,
      ).length,
      above: ceiling !== null && start >= ceiling,
    });
  }
  return out;
}

/**
 * Para o cliente: junta faixas vizinhas do mesmo lado do teto até cada uma
 * ter 0 ou pelo menos 3 pessoas. Se um lado inteiro tem só 1 ou 2, devolve
 * null e o gráfico não é mostrado (o número sairia por subtração).
 */
function safeBuckets(buckets: Bucket[]): Bucket[] | null {
  const out: Bucket[] = [];
  for (const side of [false, true]) {
    const list = buckets.filter((b) => b.above === side).map((b) => ({ ...b }));
    const total = list.reduce((sum, b) => sum + b.count, 0);
    if (isSmall(total)) return null;
    let i = list.findIndex((b) => isSmall(b.count));
    while (i !== -1) {
      const left = i > 0 ? list[i - 1] : null;
      const right = i < list.length - 1 ? list[i + 1] : null;
      const j =
        left && (!right || left.count <= right.count) ? i - 1 : i + 1;
      const [a, b] = j < i ? [list[j], list[i]] : [list[i], list[j]];
      const merged = { lo: a.lo, hi: b.hi, count: a.count + b.count, above: side };
      list.splice(Math.min(i, j), 2, merged);
      i = list.findIndex((x) => isSmall(x.count));
    }
    out.push(...list);
  }
  return out;
}

function thousands(v: number): string {
  return (v / 1000).toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function SalaryStep({
  panel,
  internal,
}: {
  panel: JobPanel;
  internal: boolean;
}) {
  const { salary, job, losses } = panel;
  if (salary.informed === 0) {
    return (
      <Step
        n={4}
        title="O salário pesou?"
        lead="Nenhum candidato informou pretensão ainda."
      />
    );
  }
  const ceiling = job.salaryMax;
  const values = salary.points.map((p) => p.value);
  const rawBuckets = salaryBuckets(values, ceiling);
  const buckets = internal ? rawBuckets : (safeBuckets(rawBuckets) ?? []);
  const peak = Math.max(1, ...buckets.map((b) => b.count));
  const above = ceiling !== null ? values.filter((v) => v > ceiling).length : 0;
  const nearAbove = salary.fitCounts.ate_10;
  const salaryRejections = losses
    .flatMap((l) => l.reasons)
    .filter((r) => r.key === "pretensao_acima")
    .reduce((s, r) => s + r.count, 0);

  const lead =
    ceiling === null ? (
      "Cadastre a faixa da vaga para comparar com o que os candidatos pedem."
    ) : above === 0 ? (
      <>
        Todos os {salary.informed} candidatos que informaram pretensão pedem até{" "}
        {money(ceiling)}. O salário não afastou ninguém.
      </>
    ) : (
      <>
        Dos {salary.informed} que informaram pretensão,{" "}
        <Hi>
          {safe(above, internal)} {above === 1 && internal ? "pede" : "pedem"}{" "}
          mais que {money(ceiling)}
        </Hi>
        , o teto da vaga.
        {salaryRejections > 0 &&
          (!internal && isSmall(salaryRejections)
            ? ` Menos de ${MIN_GROUP} foram descartados por isso.`
            : ` ${plural(salaryRejections, "foi descartado", "foram descartados")} por isso.`)}
      </>
    );

  return (
    <Step
      n={4}
      title={
        panel.phase === "buscando"
          ? "O salário pesou?"
          : "O que os candidatos pedem"
      }
      lead={lead}
    >
      {salary.market && ceiling !== null && (
        <div className="mb-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-body-sm text-fg-muted">
              A maioria pede entre{" "}
              <b className="text-fg">
                {money(salary.market.low)} e {money(salary.market.high)}
              </b>
              .
            </p>
            {salary.market.position && (
              <PositionBadge position={salary.market.position} />
            )}
          </div>
          <MarketChart
            low={salary.market.low}
            mid={salary.market.mid}
            high={salary.market.high}
            min={job.salaryMin}
            max={ceiling}
          />
        </div>
      )}
      {buckets.length === 0 ? (
        <p className="text-body-sm text-fg-muted">
          O gráfico por faixa de salário aparece quando cada grupo tiver pelo
          menos {MIN_GROUP} pessoas, para ninguém ser identificado.
        </p>
      ) : (
      <>
      <p className="mb-3 text-body-sm font-medium text-fg">
        Quantos pedem cada faixa de salário
      </p>
      <div
        className="flex items-end gap-2"
        style={{ height: "11rem" }}
        role="img"
        aria-label="Quantos candidatos pedem cada faixa de salário"
      >
        {buckets.map((b) => (
          <div
            key={b.lo}
            className="flex h-full flex-1 flex-col items-center justify-end gap-1"
          >
            <span className="text-body-sm font-semibold tabular-nums text-fg">
              {b.count > 0 ? b.count : ""}
            </span>
            <div
              className={cn(
                "w-full rounded-t-md",
                b.above
                  ? "bg-accent-500"
                  : "bg-neutral-300 dark:bg-neutral-600",
              )}
              style={{
                height: `${(b.count / peak) * 100}%`,
                minHeight: b.count > 0 ? "4px" : 0,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2 border-t border-border pt-2">
        {buckets.map((b) => (
          <span
            key={b.lo}
            className="flex-1 text-center text-caption tabular-nums text-fg-muted"
          >
            {thousands(b.lo)} a {thousands(b.hi)} mil
          </span>
        ))}
      </div>
      {ceiling !== null && (
        <div className="mt-4 flex flex-wrap gap-5 text-caption text-fg-muted">
          <Swatch
            className="bg-neutral-300 dark:bg-neutral-600"
            text={`Dentro da faixa (até ${money(ceiling)})`}
          />
          <Swatch className="bg-accent-500" text="Acima do teto" />
        </div>
      )}
      </>
      )}
      <More label="Como lemos esses números">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Pretensão mensal informada no formulário. Quando foi confirmada na
            abordagem, vale a confirmada. {salary.informed} de{" "}
            {panel.totals.applications} candidaturas informaram.
          </li>
          {internal && nearAbove > 0 && ceiling !== null && (
            <li>
              {plural(nearAbove, "pessoa pede", "pessoas pedem")} até 10% acima
              do teto (até {money(Math.round(ceiling * 1.1))}), margem que
              costuma ser negociável.
            </li>
          )}
          <li>
            Metade dos candidatos pede até {money(salary.medianExpected)}.
          </li>
        </ul>
      </More>
    </Step>
  );
}

/* ------------------------------------------------------------------ */
/* 5. O que recomendamos                                               */
/* ------------------------------------------------------------------ */

function Dots({
  total,
  filled,
  extra = 0,
}: {
  total: number;
  filled: number;
  extra?: number;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn(
            "inline-block h-4 w-4 rounded-full",
            i < filled
              ? "bg-neutral-400 dark:bg-neutral-500"
              : i < filled + extra
                ? "bg-accent-500"
                : "border border-fg-muted/40",
          )}
        />
      ))}
    </div>
  );
}

function RecommendationStep({
  panel,
  internal,
}: {
  panel: JobPanel;
  internal: boolean;
}) {
  const { salary, job } = panel;
  const sc = salary.suggestedCeiling;
  const current = salary.ceilingOptions.find((o) => o.kind === "atual");
  // Cliente vê um cenário neutro, não uma recomendação: cobramos sobre o
  // salário, então "suba o teto" pareceria interesse nosso (André, 29/12).
  // O cenário do cliente sempre mexe com grupos de 3 pessoas ou mais.
  const suggested = internal
    ? salary.ceilingOptions.find((o) => o.kind === "sugerido")
    : (salary.clientScenario ?? undefined);
  const baseLabel =
    sc?.basis === "todos" ? "candidatos" : "candidatos com perfil para a vaga";
  const closed = panel.phase === "encerrada";
  const shouldRaise = !!(
    current &&
    suggested &&
    suggested.value > current.value
  );

  let lead: React.ReactNode;
  if (!internal) {
    if (job.salaryMax === null || !sc || !current)
      lead =
        "Ainda há poucas pretensões para comparar faixas salariais. Este quadro aparece com mais candidatos.";
    else if (!suggested)
      lead = `Com o teto atual de ${money(current.value)}, a vaga ${reachText(current.reached, current.sample, baseLabel, false)}.`;
    else
      lead = (
        <>
          Com o teto atual de {money(current.value)}, a vaga{" "}
          {reachText(current.reached, current.sample, baseLabel, false)}. Com{" "}
          {money(suggested.value)}, {closed ? "teria alcançado" : "alcançaria"}{" "}
          {isSmall(suggested.sample - suggested.reached)
            ? `quase todos (ficam de fora menos de ${MIN_GROUP})`
            : suggested.reached}
          . A decisão sobre a faixa é sua: os números servem
          só para comparar.
        </>
      );
  } else if (job.salaryMax === null)
    lead = "Com a faixa da vaga cadastrada, recomendamos um teto aqui.";
  else if (!sc || !current)
    lead =
      "Ainda há poucas pretensões para recomendar um teto. Voltamos a olhar com mais candidatos.";
  else if (!suggested || suggested.value <= current.value)
    lead = (
      <>
        O teto atual já alcança {current.reached} dos {current.sample}{" "}
        {baseLabel}. O salário não é o obstáculo: o foco é nos outros motivos de
        saída.
      </>
    );
  else if (closed)
    lead = (
      <>
        Para a próxima vaga parecida: com teto de{" "}
        <Hi>{money(suggested.value)}</Hi>, esta vaga teria alcançado{" "}
        {suggested.reached} dos {suggested.sample} {baseLabel},{" "}
        {suggested.reached - current.reached} a mais.
      </>
    );
  else
    lead = (
      <>
        Subir o teto para <Hi>{money(suggested.value)}</Hi> alcançaria{" "}
        {suggested.reached} dos {suggested.sample} {baseLabel},{" "}
        {plural(suggested.reached - current.reached, "a mais", "a mais")} que
        hoje.
      </>
    );

  return (
    <Step
      n={5}
      title={
        !internal
          ? "Cenários de faixa salarial"
          : closed
            ? "O que levar para a próxima vaga"
            : "Vale ajustar a vaga?"
      }
      lead={lead}
    >
      {internal && !closed && shouldRaise && sc && !sc.smallBase && (
        <p className="mb-6 border-l-2 border-accent-500 pl-3 text-body-sm text-fg">
          Já há {sc.sample} pretensões de {baseLabel}: é uma boa hora para
          conversar com o cliente sobre o teto, antes de enviar os finalistas.
        </p>
      )}
      {sc?.smallBase && (
        <p className="mb-6 text-body-sm text-fg-muted">
          Base ainda pequena ({sc.sample} candidatos): o número pode mudar
          bastante com as próximas candidaturas.
        </p>
      )}
      {current && (
        <div className="flex flex-col gap-5">
          <div className="grid gap-2 sm:grid-cols-[12rem_1fr] sm:items-center">
            <div>
              <p className="text-body-sm text-fg-muted">Teto atual</p>
              <p className="text-body font-semibold tabular-nums text-fg">
                {money(current.value)}{" "}
                <span className="font-normal text-fg-muted">
                  · {internal || (!isSmall(current.reached) && !isSmall(current.sample - current.reached))
                    ? `${current.reached} de ${current.sample}`
                    : `de ${current.sample}`}
                </span>
              </p>
            </div>
            {(internal ||
              (!isSmall(current.reached) &&
                !isSmall(current.sample - current.reached))) && (
              <Dots total={current.sample} filled={current.reached} />
            )}
          </div>
          {suggested && suggested.value > current.value && (
            <div className="grid gap-2 sm:grid-cols-[12rem_1fr] sm:items-center">
              <div>
                <p className="text-body-sm text-fg-muted">
                  {internal ? "Teto sugerido" : "Outro cenário"}
                </p>
                <p className="text-body font-semibold tabular-nums text-fg">
                  {money(suggested.value)}{" "}
                  <span className="font-normal text-fg-muted">
                    ·{" "}
                    {internal || !isSmall(suggested.sample - suggested.reached)
                      ? `${suggested.reached} de ${suggested.sample}`
                      : `quase todos os ${suggested.sample}`}
                  </span>
                </p>
              </div>
              {(internal ||
                !isSmall(suggested.sample - suggested.reached)) && (
                <Dots
                  total={suggested.sample}
                  filled={current.reached}
                  extra={suggested.reached - current.reached}
                />
              )}
            </div>
          )}
        </div>
      )}
      {sc && (
        <More label="Como calculamos">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Cada bolinha é um candidato.{" "}
              {sc.basis === "todos"
                ? "Ainda há poucos candidatos qualificados, então usamos todos que informaram pretensão."
                : "Contamos quem passou da triagem e não foi descartado por perfil."}
            </li>
            <li>
              {internal
                ? `O teto sugerido é o menor valor pedido que alcança pelo menos ${sc.target}% deles.`
                : `O outro cenário é um valor pedido pelos candidatos que alcança pelo menos ${MIN_GROUP} pessoas a mais que o teto atual. Grupos com menos de ${MIN_GROUP} pessoas não aparecem, para ninguém ser identificado.`}
            </li>
          </ul>
        </More>
      )}
      {internal && panel.history.length > 0 && (
        <More label="Comparar com vagas parecidas (uso interno)">
          <ul className="flex flex-col gap-2">
            {panel.history.map((h) => (
              <li key={h.jobId} className="text-fg">
                {h.title}
                <span className="text-fg-muted">
                  {" "}
                  · {[h.clientName, h.city].filter(Boolean).join(", ")} · teto{" "}
                  {money(h.salaryMax)} · metade pede até{" "}
                  {money(h.medianExpected)}
                  {h.pctAboveCeiling !== null
                    ? ` · ${h.pctAboveCeiling}% acima do teto`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        </More>
      )}
    </Step>
  );
}

/* ------------------------------------------------------------------ */
/* 5 (finalistas enviados). O trabalho entregue                        */
/* ------------------------------------------------------------------ */

/**
 * Depois dos finalistas o painel vira prestação de contas: o que a Ryze
 * fez e o mercado que encontrou. Sem recomendação de teto (ela só vale
 * enquanto a busca está aberta) e sem comparar finalistas, que ficam no
 * relatório.
 */
function DeliveryStep({
  panel,
  internal,
}: {
  panel: JobPanel;
  internal: boolean;
}) {
  const { totals, funnel, salary } = panel;
  const days = totals.daysToFirstFinalist ?? totals.daysOpen;
  const values = salary.points.map((p) => p.value);
  const steps = [
    {
      value: funnel[0]?.count ?? totals.applications,
      label: "candidaturas analisadas",
    },
    { value: funnel[1]?.count ?? 0, label: "conversas com candidatos" },
    { value: funnel[2]?.count ?? 0, label: "entrevistas Ryze" },
    {
      value: totals.finalists,
      label:
        totals.finalists === 1 ? "finalista entregue" : "finalistas entregues",
    },
  ];

  return (
    <Step
      n={5}
      title="O trabalho entregue"
      lead={
        <>
          <Hi>
            {plural(
              totals.finalists,
              "finalista entregue",
              "finalistas entregues",
            )}
          </Hi>{" "}
          {days === 0 ? "no mesmo dia" : `em ${plural(days, "dia", "dias")}`},
          depois de analisar{" "}
          {plural(totals.applications, "candidatura", "candidaturas")}.
        </>
      }
    >
      <ol className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        {steps.map((st, i) => (
          <li key={st.label}>
            <p
              className={cn(
                "font-display text-display-md font-semibold tabular-nums",
                i === steps.length - 1 ? "text-accent-500" : "text-fg",
              )}
            >
              {st.value}
            </p>
            <p className="text-body-sm text-fg-muted">{st.label}</p>
          </li>
        ))}
      </ol>
      {values.length > 0 && (
        <p className="mt-8 text-body text-fg">
          Pretensões encontradas: de {money(Math.min(...values))} a{" "}
          {money(Math.max(...values))}. Metade pede até{" "}
          {money(salary.medianExpected)}.
        </p>
      )}
      {internal && (
        <More label="Se o cliente pedir mais opções (uso interno)">
          <TetoHint panel={panel} />
        </More>
      )}
    </Step>
  );
}

/** Na fase de finalistas o teto sugerido vira nota interna, não recomendação. */
function TetoHint({ panel }: { panel: JobPanel }) {
  const current = panel.salary.ceilingOptions.find((o) => o.kind === "atual");
  const suggested = panel.salary.ceilingOptions.find(
    (o) => o.kind === "sugerido",
  );
  if (!current || !suggested || suggested.value <= current.value) {
    return (
      <p>
        O teto atual já alcança a maior parte dos candidatos com perfil: buscar
        mais gente não depende de salário.
      </p>
    );
  }
  return (
    <p>
      Se for preciso reabrir a busca, um teto de {money(suggested.value)}{" "}
      alcançaria {suggested.reached} dos {suggested.sample} candidatos com
      perfil (hoje são {current.reached}).
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Cliente depois dos finalistas: três mensagens, uma tela              */
/* ------------------------------------------------------------------ */

const POSITION_TEXT = {
  dentro: "Dentro do que os candidatos pedem",
  abaixo: "Abaixo do que os candidatos pedem",
  acima: "Acima do que os candidatos pedem",
} as const;

/**
 * Painel do cliente depois que os finalistas foram enviados: prestação de
 * contas, sem recomendação. 1) onde o mercado está, 2) onde a faixa da vaga
 * fica em relação a ele, 3) os finalistas entregues. O resto fica recolhido.
 */
function ClientSummary({ panel }: { panel: JobPanel }) {
  const { job, salary, totals, funnel } = panel;
  const m = salary.market;
  const path: { v: number; l: string; icon: LucideIcon }[] = [
    {
      v: funnel[0]?.count ?? totals.applications,
      l: "candidaturas",
      icon: Users,
    },
    { v: funnel[1]?.count ?? 0, l: "conversas", icon: Phone },
    { v: funnel[2]?.count ?? 0, l: "entrevistas", icon: Video },
    {
      v: totals.finalists,
      l: totals.finalists === 1 ? "finalista" : "finalistas",
      icon: Star,
    },
  ];

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <section className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-body font-semibold text-fg">
              <Wallet className="h-5 w-5 text-accent-500" aria-hidden="true" />O
              que os candidatos pedem e a sua vaga
            </h2>
            {m?.position && <PositionBadge position={m.position} />}
          </div>
          {m && job.salaryMax !== null ? (
            <>
              <p className="mt-2 text-body-sm text-fg-muted">
                A maioria dos candidatos pede entre{" "}
                <b className="text-fg">
                  {money(m.low)} e {money(m.high)}
                </b>
                .
              </p>
              <MarketChart
                low={m.low}
                mid={m.mid}
                high={m.high}
                min={job.salaryMin}
                max={job.salaryMax}
              />
              <p className="mt-3 text-caption text-fg-muted">
                A faixa cinza junta as pretensões dos {m.sample} candidatos
                desta vaga, sem os valores mais baixos e mais altos (a metade do
                meio). Não é uma pesquisa salarial do mercado todo. A vaga fica
                dentro quando o valor do meio está entre o piso e o teto dela.
              </p>
            </>
          ) : (
            <p className="mt-2 text-body-sm text-fg-muted">
              Ainda não há pretensões suficientes para comparar com a vaga.
            </p>
          )}
        </section>

        <section className={CARD}>
          <h2 className="flex items-center gap-2 font-display text-body font-semibold text-fg">
            <Star className="h-5 w-5 text-accent-500" aria-hidden="true" />O
            caminho até os finalistas
          </h2>
          <ol className="relative mt-6 grid grid-cols-4">
            <span
              className="absolute left-[12.5%] right-[12.5%] top-[21px] h-0.5 bg-border"
              aria-hidden="true"
            />
            {path.map((p, i) => {
              const last = i === path.length - 1;
              return (
                <li
                  key={p.l}
                  className="relative flex flex-col items-center text-center"
                >
                  <span
                    className={cn(
                      "flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-[#fffdf9] dark:border-bg-surface",
                      last ? "text-white" : "bg-bg-surface-2 text-fg-muted",
                    )}
                    style={
                      last
                        ? { backgroundImage: "var(--gradient-ryze)" }
                        : undefined
                    }
                  >
                    <p.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span
                    className={cn(
                      "mt-2 font-display text-heading-lg font-semibold tabular-nums",
                      last ? "text-accent-500" : "text-fg",
                    )}
                  >
                    {p.v}
                  </span>
                  <span className="text-caption text-fg-muted">{p.l}</span>
                </li>
              );
            })}
          </ol>
          <p className="mt-5 text-caption text-fg-muted">
            O perfil e a comparação dos finalistas estão no relatório enviado.
          </p>
        </section>
      </div>

      <details className={cn(CARD, "group py-4 sm:py-4")}>
        <summary className="flex cursor-pointer list-none items-center justify-between text-body-sm text-fg-muted">
          <span className="flex items-center gap-2">
            <FileText className="h-4 w-4" aria-hidden="true" />
            Ver o processo completo
          </span>
          <ChevronDown
            className="h-4 w-4 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="mt-4 flex flex-col divide-y divide-border [&>section]:rounded-none [&>section]:bg-transparent [&>section]:px-0 [&>section]:py-6 [&>section]:shadow-none">
          <Applicants panel={panel} internal={false} />
          <FunnelStep panel={panel} internal={false} />
          <ExitsStep panel={panel} internal={false} />
          <SalaryStep panel={panel} internal={false} />
        </div>
      </details>
    </>
  );
}

/** Termos do painel em linguagem simples, para o cliente ler sozinho. */
function Glossary({ panel }: { panel: JobPanel }) {
  const terms: [string, string][] = [
    [
      "Funil",
      "As etapas do processo, da candidatura ao finalista. Em cada etapa fica menos gente.",
    ],
    [
      "Pretensão",
      "O salário mensal bruto que o candidato pede. Quando ele confirmou o valor na conversa com a Ryze, vale o confirmado.",
    ],
    ["Teto", "O maior salário da faixa que a vaga oferece."],
    [
      "Candidatos com perfil",
      "Quem passou da análise do currículo e não foi descartado por falta de experiência ou de requisitos técnicos.",
    ],
    [
      "O que os candidatos pedem",
      "A metade do meio das pretensões dos candidatos desta vaga: tira os valores mais baixos e os mais altos. Não é uma pesquisa do mercado todo.",
    ],
    [
      "Busca ativa",
      "Pessoas que a Ryze procurou e convidou, por exemplo no LinkedIn, em vez de esperar a candidatura.",
    ],
    [
      "Dias",
      panel.phase === "buscando"
        ? "Contados desde a primeira candidatura."
        : "Contados da primeira candidatura até o último finalista enviado.",
    ],
    [
      "Menos de 3",
      "Grupos com 1 ou 2 pessoas não aparecem com número, para ninguém ser identificado.",
    ],
  ];
  return (
    <details className={cn(CARD, "group py-4 sm:py-4")}>
      <summary className="flex cursor-pointer list-none items-center justify-between text-body-sm text-fg-muted">
        <span className="flex items-center gap-2">
          <HelpCircle className="h-4 w-4" aria-hidden="true" />
          Como ler este painel
        </span>
        <ChevronDown
          className="h-4 w-4 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <dl className="mt-4 grid gap-x-6 gap-y-3 text-body-sm sm:grid-cols-2">
        {terms.map(([term, text]) => (
          <div key={term}>
            <dt className="font-semibold text-fg">{term}</dt>
            <dd className="text-fg-muted">{text}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function PositionBadge({
  position,
}: {
  position: "dentro" | "abaixo" | "acima";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-body-sm font-semibold",
        position === "dentro"
          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
          : "bg-accent-500/15 text-accent-600 dark:text-accent-400",
      )}
    >
      {position === "dentro" && (
        <Check className="h-4 w-4" aria-hidden="true" />
      )}
      {POSITION_TEXT[position]}
    </span>
  );
}

/** Duas barras na mesma régua em reais: onde o mercado se concentra e a faixa da vaga. */
function MarketChart({
  low,
  mid,
  high,
  min,
  max,
}: {
  low: number;
  mid: number;
  high: number;
  min: number | null;
  max: number;
}) {
  const from = min ?? Math.min(low, max);
  const lo = Math.floor((Math.min(low, from) * 0.9) / 100) * 100;
  const hi = Math.ceil((Math.max(high, max) * 1.08) / 100) * 100;
  const x = (v: number) => ((v - lo) / Math.max(1, hi - lo)) * 100;
  return (
    <div
      className="mt-4 flex flex-col gap-2"
      role="img"
      aria-label={`Candidatos pedem de ${money(low)} a ${money(high)}; vaga de ${money(from)} a ${money(max)}`}
    >
      <RangeRow
        x={x}
        label="Candidatos"
        a={low}
        b={high}
        className="bg-neutral-300 dark:bg-neutral-600"
        tick={mid}
      />
      <RangeRow
        x={x}
        label="Sua vaga"
        a={from}
        b={max}
        style={{ backgroundImage: "var(--gradient-ryze)" }}
      />
    </div>
  );
}

function RangeRow({
  x,
  label,
  a,
  b,
  className,
  style,
  tick,
}: {
  x: (v: number) => number;
  label: string;
  a: number;
  b: number;
  className?: string;
  style?: React.CSSProperties;
  tick?: number;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[7rem_1fr] sm:items-center sm:gap-4">
      <span className="-mb-3 text-body-sm font-medium text-fg sm:mb-0">
        {label}
      </span>
      <div className="relative h-[60px]">
        <div
          className={cn("absolute top-[22px] h-3.5 rounded-full", className)}
          style={{ left: `${x(a)}%`, width: `${x(b) - x(a)}%`, ...style }}
        />
        {tick !== undefined && (
          <>
            <div
              className="absolute top-4 h-[26px] w-0.5 rounded bg-fg"
              style={{ left: `${x(tick)}%` }}
              aria-hidden="true"
            />
            <span
              className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-caption font-semibold tabular-nums text-fg"
              style={{ left: `${x(tick)}%` }}
            >
              meio {money(tick)}
            </span>
          </>
        )}
        <span
          className="absolute top-10 -translate-x-1/2 whitespace-nowrap text-caption tabular-nums text-fg-muted"
          style={{ left: `${x(a)}%` }}
        >
          {money(a)}
        </span>
        <span
          className="absolute top-10 -translate-x-1/2 whitespace-nowrap text-caption tabular-nums text-fg-muted"
          style={{ left: `${x(b)}%` }}
        >
          {money(b)}
        </span>
      </div>
    </div>
  );
}
