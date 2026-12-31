export type BracketLanguage = "ar" | "en";

export type BracketParticipant = {
  seed: number;
  displayName: string;
};

export type BracketSlot =
  | {
      kind: "ENTRY";
      participant: BracketParticipant;
    }
  | {
      kind: "BYE";
    }
  | {
      kind: "TBD";
    };

export type BracketMatchView = {
  matchNumber: number;
  status: "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "BYE";
  slotA: BracketSlot;
  slotB: BracketSlot;
  winnerSlot: "A" | "B" | null;
};

export type BracketRoundView = {
  roundNumber: number;
  matches: BracketMatchView[];
};

export type TournamentBracketViewProps = {
  language: BracketLanguage;
  rounds: BracketRoundView[];
};

const COPY = {
  en: {
    emptyTitle: "The bracket is not ready yet",
    emptyDescription:
      "The tournament bracket will appear here once it has been generated.",
    round: "ROUND",
    match: "MATCH",
    final: "FINAL",
    semiFinal: "SEMI-FINAL",
    quarterFinal: "QUARTER-FINAL",
    roundOf: (count: number) => `ROUND OF ${count}`,
    scheduled: "Scheduled",
    inProgress: "In progress",
    completed: "Completed",
    bye: "BYE",
    byeSeat: "BYE — Automatic advance",
    tbd: "TBD — Awaiting participant",
    winner: "Confirmed winner",
    position: "Position",
  },
  ar: {
    emptyTitle: "البراكت غير جاهز بعد",
    emptyDescription:
      "سيظهر براكت البطولة هنا بعد اكتمال توليده.",
    round: "الجولة",
    match: "المباراة",
    final: "النهائي",
    semiFinal: "نصف النهائي",
    quarterFinal: "ربع النهائي",
    roundOf: (count: number) => `دور الـ ${count}`,
    scheduled: "مجدولة",
    inProgress: "جارية",
    completed: "منتهية",
    bye: "تجاوز تلقائي",
    byeSeat: "BYE — تأهل تلقائي",
    tbd: "TBD — بانتظار تحديد المشارك",
    winner: "الفائز المعتمد",
    position: "الموضع",
  },
} as const;

function getRoundLabel(
  roundNumber: number,
  totalRounds: number,
  language: BracketLanguage,
): string {
  const t = COPY[language];
  const distanceFromFinal = totalRounds - roundNumber;

  if (distanceFromFinal === 0) return t.final;
  if (distanceFromFinal === 1) return t.semiFinal;
  if (distanceFromFinal === 2) return t.quarterFinal;

  const participants = 2 ** (distanceFromFinal + 1);

  return distanceFromFinal >= 3
    ? t.roundOf(participants)
    : `${t.round} ${roundNumber}`;
}

function getStatusLabel(
  status: BracketMatchView["status"],
  language: BracketLanguage,
): string {
  const t = COPY[language];

  switch (status) {
    case "IN_PROGRESS":
      return t.inProgress;
    case "COMPLETED":
      return t.completed;
    case "BYE":
      return t.bye;
    case "SCHEDULED":
    default:
      return t.scheduled;
  }
}

function getMatchCountLabel(
  count: number,
  language: BracketLanguage,
): string {
  if (language === "en") {
    return count === 1 ? "MATCH" : "MATCHES";
  }

  if (count === 1) return "مباراة";
  if (count === 2) return "مباراتان";
  if (count >= 3 && count <= 10) return "مباريات";
  return "مباراة";
}

function SlotContent({
  slot,
  language,
  isWinner,
}: {
  slot: BracketSlot;
  language: BracketLanguage;
  isWinner: boolean;
}) {
  const t = COPY[language];

  if (slot.kind === "BYE") {
    return (
      <div className="bracket-slot bracket-slot-special">
        <span className="bracket-slot-marker" aria-hidden="true">
          BYE
        </span>
        <span className="bracket-slot-description">
          {t.byeSeat}
        </span>
      </div>
    );
  }

  if (slot.kind === "TBD") {
    return (
      <div className="bracket-slot bracket-slot-special">
        <span className="bracket-slot-marker" aria-hidden="true">
          TBD
        </span>
        <span className="bracket-slot-description">
          {t.tbd}
        </span>
      </div>
    );
  }

  return (
    <div
      className={[
        "bracket-slot",
        isWinner ? "bracket-slot-winner" : "",
      ].filter(Boolean).join(" ")}
    >
      <span className="bracket-seed">
        {slot.participant.seed}
      </span>

      <span className="bracket-participant-name">
        {slot.participant.displayName}
      </span>

      {isWinner && (
        <span className="bracket-winner-label">
          {t.winner}
        </span>
      )}
    </div>
  );
}

function MatchCard({
  match,
  language,
}: {
  match: BracketMatchView;
  language: BracketLanguage;
}) {
  const t = COPY[language];

  const statusLabel = getStatusLabel(match.status, language);

  const statusClass = {
    SCHEDULED: "is-scheduled",
    IN_PROGRESS: "is-live",
    COMPLETED: "is-completed",
    BYE: "is-bye",
  }[match.status];

  const confirmedWinner =
    match.status === "COMPLETED"
      ? match.winnerSlot
      : null;

  return (
    <article
      className="bracket-match"
      aria-label={`${t.match} ${match.matchNumber}`}
    >
      <header className="bracket-match-header">
        <span className="bracket-match-position">
          {t.position} {match.matchNumber}
        </span>

        <span
          className={`bracket-match-status ${statusClass}`}
        >
          <span
            className="bracket-status-indicator"
            aria-hidden="true"
          />
          {statusLabel}
        </span>
      </header>

      <div className="bracket-match-slots">
        <SlotContent
          slot={match.slotA}
          language={language}
          isWinner={confirmedWinner === "A"}
        />

        <div
          className="bracket-match-divider"
          aria-hidden="true"
        />

        <SlotContent
          slot={match.slotB}
          language={language}
          isWinner={confirmedWinner === "B"}
        />
      </div>
    </article>
  );
}

export default function TournamentBracketView({
  language,
  rounds,
}: TournamentBracketViewProps) {
  const activeLanguage: BracketLanguage =
    language === "ar" ? "ar" : "en";

  const t = COPY[activeLanguage];

  const orderedRounds = [...rounds]
    .sort((a, b) => a.roundNumber - b.roundNumber)
    .map((round) => ({
      ...round,
      matches: [...round.matches].sort(
        (a, b) => a.matchNumber - b.matchNumber,
      ),
    }));

  const hasMatches = orderedRounds.some(
    (round) => round.matches.length > 0,
  );

  if (!hasMatches) {
    return (
      <section
        className="bracket-view"
        dir={activeLanguage === "ar" ? "rtl" : "ltr"}
        lang={activeLanguage}
        aria-label={t.emptyTitle}
      >
        <div className="bracket-empty">
          <div
            className="bracket-empty-emblem"
            aria-hidden="true"
          >
            <span>✦</span>
          </div>

          <h2>{t.emptyTitle}</h2>

          <p>{t.emptyDescription}</p>
        </div>

        <BracketStyles />
      </section>
    );
  }

  return (
    <section
      className="bracket-view"
      dir={activeLanguage === "ar" ? "rtl" : "ltr"}
      lang={activeLanguage}
      aria-label={
        activeLanguage === "ar"
          ? "براكت البطولة"
          : "Tournament bracket"
      }
    >
      <div
        className="bracket-scroll"
        role="region"
        aria-label={
          activeLanguage === "ar"
            ? "جولات البطولة — يمكن التمرير أفقياً"
            : "Tournament rounds — horizontally scrollable"
        }
        tabIndex={0}
      >
        <div className="bracket-track" dir="ltr">
          {orderedRounds.map((round) => (
            <section
              className="bracket-round"
              key={`round-${round.roundNumber}`}
              aria-label={`${t.round} ${round.roundNumber}: ${getRoundLabel(
                round.roundNumber,
                orderedRounds.length,
                activeLanguage,
              )}`}
              dir={activeLanguage === "ar" ? "rtl" : "ltr"}
            >
              <header className="bracket-round-header">
                <span className="bracket-round-kicker">
                  {t.round} {round.roundNumber}
                </span>

                <h3 className="bracket-round-title">
                  {getRoundLabel(
                    round.roundNumber,
                    orderedRounds.length,
                    activeLanguage,
                  )}
                </h3>

                <span className="bracket-round-count">
                  {round.matches.length}{" "}
                  {getMatchCountLabel(
                    round.matches.length,
                    activeLanguage,
                  )}
                </span>
              </header>

              <div className="bracket-round-matches">
                {round.matches.map((match) => (
                  <MatchCard
                    key={`round-${round.roundNumber}-match-${match.matchNumber}`}
                    match={match}
                    language={activeLanguage}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

      <BracketStyles />
    </section>
  );
}

function BracketStyles() {
  return (
    <style jsx>{`
      .bracket-view {
        --bv-bg: #070708;
        --bv-section: #0D0D10;
        --bv-card: #121216;
        --bv-raised: #17171D;
        --bv-gold: #C9A227;
        --bv-gold-light: #E8C766;
        --bv-text: #F5EFE0;
        --bv-muted: #B8B2A4;
        --bv-border: #2A2A30;
        --bv-border-gold: #6E571E;

        width: 100%;
        min-width: 0;
        color: var(--bv-text);
        background: var(--bv-bg);
        font-family: inherit;
      }

      .bracket-scroll {
        width: 100%;
        min-width: 0;
        overflow-x: auto;
        overflow-y: hidden;
        padding: 5px 3px 18px;
        overscroll-behavior-inline: contain;
        scrollbar-width: thin;
        scrollbar-color: var(--bv-border-gold) var(--bv-section);
        scroll-snap-type: x proximity;
      }

      .bracket-scroll:focus-visible {
        outline: 2px solid var(--bv-gold-light);
        outline-offset: 3px;
        border-radius: 10px;
      }

      .bracket-track {
        display: flex;
        flex-direction: row;
        align-items: stretch;
        gap: 22px;
        width: max-content;
        min-width: 100%;
        padding: 5px 2px 12px;
      }

      .bracket-round {
        position: relative;
        display: flex;
        flex: 0 0 270px;
        flex-direction: column;
        gap: 20px;
        min-width: 0;
        padding: 15px;
        border: 1px solid var(--bv-border);
        border-radius: 15px;
        background:
          radial-gradient(
            ellipse at 50% 0%,
            rgba(201, 162, 39, .07),
            transparent 58%
          ),
          var(--bv-section);
        scroll-snap-align: start;
      }

      .bracket-round-header {
        display: grid;
        gap: 5px;
        padding-bottom: 13px;
        border-bottom: 1px solid var(--bv-border-gold);
      }

      .bracket-round-kicker {
        color: var(--bv-gold-light);
        font-size: 10px;
        font-weight: 900;
        letter-spacing: .13em;
      }

      .bracket-round-title {
        margin: 0;
        color: var(--bv-text);
        font-size: 17px;
        font-weight: 900;
        line-height: 1.5;
      }

      .bracket-round-count {
        color: var(--bv-muted);
        font-size: 10px;
      }

      .bracket-round-matches {
        display: flex;
        flex: 1;
        flex-direction: column;
        justify-content: space-around;
        gap: 19px;
        min-height: 100px;
      }

      .bracket-match {
        position: relative;
        min-width: 0;
        overflow: hidden;
        border: 1px solid var(--bv-border);
        border-radius: 11px;
        background: var(--bv-card);
        box-shadow:
          inset 0 1px rgba(255,255,255,.025),
          0 8px 20px rgba(0,0,0,.22);
      }

      .bracket-match-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        padding: 10px 11px;
        border-bottom: 1px solid var(--bv-border);
        background: var(--bv-raised);
      }

      .bracket-match-position {
        color: var(--bv-muted);
        font-size: 10px;
        font-weight: 800;
      }

      .bracket-match-status {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: var(--bv-text);
        font-size: 10px;
        font-weight: 800;
      }

      .bracket-status-indicator {
        width: 7px;
        height: 7px;
        flex: 0 0 7px;
        border-radius: 50%;
        background: var(--bv-muted);
      }

      .is-scheduled .bracket-status-indicator {
        background: var(--bv-muted);
      }

      .is-live .bracket-status-indicator {
        background: var(--bv-gold-light);
        box-shadow: 0 0 9px rgba(232,199,102,.55);
      }

      .is-completed .bracket-status-indicator {
        background: #A9C6A0;
      }

      .is-bye .bracket-status-indicator {
        background: var(--bv-gold);
      }

      .bracket-match-slots {
        display: grid;
        gap: 0;
        padding: 5px 10px;
      }

      .bracket-slot {
        display: flex;
        min-width: 0;
        min-height: 46px;
        align-items: center;
        gap: 9px;
        padding: 9px 3px;
        color: var(--bv-text);
      }

      .bracket-slot + .bracket-slot {
        border-top: 1px solid var(--bv-border);
      }

      .bracket-seed {
        display: inline-grid;
        width: 27px;
        height: 27px;
        flex: 0 0 27px;
        place-items: center;
        border: 1px solid var(--bv-border-gold);
        border-radius: 7px;
        background: rgba(201,162,39,.07);
        color: var(--bv-gold-light);
        font-size: 11px;
        font-weight: 900;
        font-variant-numeric: tabular-nums;
      }

      .bracket-participant-name {
        min-width: 0;
        overflow-wrap: anywhere;
        color: var(--bv-text);
        font-size: 12px;
        font-weight: 800;
        line-height: 1.6;
      }

      .bracket-slot-winner {
        background:
          linear-gradient(
            90deg,
            rgba(201,162,39,.09),
            transparent
          );
      }

      .bracket-slot-winner .bracket-participant-name {
        color: var(--bv-gold-light);
      }

      .bracket-winner-label {
        margin-inline-start: auto;
        color: var(--bv-gold-light);
        font-size: 9px;
        font-weight: 900;
        white-space: nowrap;
      }

      .bracket-slot-special {
        color: var(--bv-muted);
      }

      .bracket-slot-marker {
        display: inline-grid;
        min-width: 36px;
        min-height: 25px;
        flex: 0 0 auto;
        place-items: center;
        padding: 3px 6px;
        border: 1px solid var(--bv-border-gold);
        border-radius: 6px;
        color: var(--bv-gold-light);
        font-size: 9px;
        font-weight: 900;
        letter-spacing: .04em;
      }

      .bracket-slot-description {
        min-width: 0;
        color: var(--bv-muted);
        font-size: 10px;
        line-height: 1.6;
        overflow-wrap: anywhere;
      }

      .bracket-match-divider {
        height: 1px;
        background: var(--bv-border);
      }

      .bracket-empty {
        display: grid;
        min-height: 230px;
        align-content: center;
        justify-items: center;
        gap: 12px;
        padding: 30px 18px;
        border: 1px solid var(--bv-border);
        border-radius: 15px;
        background:
          radial-gradient(
            ellipse at 50% 0%,
            rgba(201,162,39,.08),
            transparent 65%
          ),
          var(--bv-section);
        text-align: center;
      }

      .bracket-empty-emblem {
        display: grid;
        width: 55px;
        height: 55px;
        place-items: center;
        border: 1px solid var(--bv-border-gold);
        border-radius: 15px;
        background: var(--bv-card);
        color: var(--bv-gold-light);
        font-size: 25px;
      }

      .bracket-empty h2 {
        margin: 0;
        color: var(--bv-text);
        font-size: 18px;
        font-weight: 900;
      }

      .bracket-empty p {
        max-width: 440px;
        margin: 0;
        color: var(--bv-muted);
        font-size: 12px;
        line-height: 1.8;
      }

      @media (max-width: 640px) {
        .bracket-track {
          gap: 13px;
        }

        .bracket-round {
          flex-basis: min(270px, calc(100vw - 55px));
          padding: 12px;
        }

        .bracket-round-matches {
          gap: 14px;
        }

        .bracket-match-header {
          padding: 9px;
        }

        .bracket-slot {
          min-height: 43px;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .bracket-view *,
        .bracket-view *::before,
        .bracket-view *::after {
          scroll-behavior: auto !important;
          animation: none !important;
          transition: none !important;
        }
      }
    `}</style>
  );
}
