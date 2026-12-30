"use client";

import { useCallback, useMemo, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import styles from "@/app/(admin)/admin/payouts/payouts.module.css";

type Batch = { id: string; batchKey: string; status: string; assetType: string; approvedAt: string | null; createdAt: string; updatedAt: string };
type PayoutItem = { id: string; batchId: string; assetType: "POINTS" | "CASH" | "GAME_CURRENCY"; currencyCode: string | null; gameCurrencyName: string | null; amount: string | number; status: string; paidAt: string | null; createdAt: string; updatedAt: string; gamePlayerIdConfirmed: boolean };
type Operation = { id: string; batchId: string; kind: "PAYOUT" | "REVERSAL"; status: string; externalTransferState: string; createdAt: string; updatedAt: string; completedAt: string | null; cancelledAt: string | null };
type Page<T> = { data: T[]; pagination: { page: number; limit: number; total: number; totalPages: number } };
type SafeAuditMetadata = Record<string, string | number | boolean | null>;
type AuditLog = {
  event: string;
  outcome: string;
  createdAt: string;
  targetType: string;
  metadata: SafeAuditMetadata;
};
type Monitoring = {
  staleProcessingCount: number;
  staleProcessingThresholdMinutes: number;
  failedCount: number;
  unknownCount: number;
};
type Payload = {
  batches: Page<Batch>;
  items: Page<PayoutItem>;
  operations: Page<Operation>;
  monitoring: Monitoring;
  auditLogs: AuditLog[];
};
type ProofDraft = { provider: string; externalReference: string; evidenceReference: string; amount: string };
type CompleteProof = {
  payoutItemId: string;
  proofKind: "PAYOUT" | "REFUND";
  provider: string;
  assetType: PayoutItem["assetType"];
  currencyCode: string | null;
  gameCurrencyName: string | null;
  externalReference: string;
  evidenceReference: string;
  amount: string | number;
};

const PAGE_SIZE = 100;
const COPY = {
  ar: {
    eyebrow: "MT ARENA · إدارة المنصة", title: "إدارة عمليات الصرف",
    description: "إدارة دفعات المكافآت والتحويلات اليدوية وإثباتاتها. لا يتم تنفيذ أي تحويل خارجي تلقائياً.",
    refresh: "تحديث البيانات", loading: "جارٍ تحميل جميع الصفحات والتحقق من اكتمالها…",
    loadError: "تعذر تحميل بيانات الصرف بأمان. تحقق من صلاحية مالك المنصة ثم أعد المحاولة.",
    allItemsNotLoaded: "لم يتم تحميل جميع عناصر الصرف والتحقق من اكتمال الصفحات وثباتها. تم منع إكمال العملية.",
    batches: "دفعات الصرف", items: "عناصر الصرف المحمّلة", operations: "العمليات",
    batch: "الدفعة", asset: "نوع الأصل", status: "الحالة", created: "تاريخ الإنشاء", actions: "الإجراءات",
    approve: "اعتماد الدفعة", execute: "بدء عملية الصرف", reason: "سبب العملية",
    reasonPlaceholder: "أدخل سبباً موثقاً للعملية", startTransfer: "تسجيل بدء التحويل اليدوي",
    unknownTransfer: "تسجيل حالة تحويل غير معروفة", noTransfer: "تأكيد عدم حدوث التحويل",
    noTransferEvidence: "مرجع إثبات عدم التحويل", complete: "إكمال العملية وتسجيل الإثباتات",
    fail: "تسجيل فشل العملية", cancel: "إلغاء العملية", reverse: "بدء عملية عكس",
    failureReason: "سبب الفشل", cancellationReason: "سبب الإلغاء", provider: "اسم مزود التحويل الفعلي",
    externalReference: "مرجع التحويل الخارجي", evidenceReference: "مرجع الإثبات الموثق",
    amount: "المبلغ", proofHeading: "إثبات التحويل الفعلي لكل عنصر",
    proofHint: "أدخل بيانات الإثبات بعد تنفيذ التحويل خارج المنصة. لا تستخدم بيانات افتراضية أو مزوداً وهمياً.",
    noProof: "لا تتطلب عناصر النقاط إثبات تحويل خارجي.", gameIdConfirmed: "تأكيد Game ID من اللاعب",
    confirmed: "مؤكد من اللاعب", notConfirmed: "غير مؤكد من اللاعب", busy: "جارٍ تنفيذ الطلب…",
    success: "تم تنفيذ الطلب بنجاح.", confirmApprove: "تأكيد اعتماد الدفعة؟",
    confirmExecute: "تأكيد بدء عملية الصرف؟",
    confirmStart: "تأكيد تسجيل بدء التحويل اليدوي؟ يجب أن يبدأ التحويل الفعلي خارج المنصة.",
    confirmComplete: "تأكيد إكمال العملية؟ لا يمكن التراجع عن تسجيل الإكمال.",
    confirmFail: "تأكيد تسجيل فشل العملية؟", confirmCancel: "تأكيد إلغاء العملية؟",
    confirmReverse: "تأكيد بدء عملية عكس؟", confirmUnknown: "تأكيد تسجيل أن حالة التحويل غير معروفة؟",
    confirmNoTransfer: "تأكيد موثق بأن التحويل لم يحدث؟",
    required: "أكمل جميع حقول الإثبات المطلوبة لكل عنصر غير النقاط.",
    failed: "تعذر تنفيذ الطلب. لم يتم تأكيد نجاح العملية.", emptyReason: "أدخل السبب المطلوب أولاً.",
    paginationChanged: "تغيرت البيانات أثناء التحميل. أعد تحديث الصفحة قبل تنفيذ أي إجراء.",
    batchCount: "الدفعات", itemCount: "العناصر", operationCount: "العمليات", transferState: "حالة التحويل الخارجي",
    proofItem: "العنصر", points: "نقاط", cash: "نقد", gameCurrency: "عملة داخل اللعبة",
    payout: "صرف", reversal: "عكس", completed: "مكتملة", failedStatus: "فاشلة", cancelled: "ملغاة",
    noData: "لا توجد بيانات.", refreshHint: "يتم جلب جميع صفحات الدفعات والعناصر والعمليات. تُعطّل الإجراءات إذا لم يكتمل التحميل.",
    monitoring: "مراقبة عمليات الصرف",
    pendingOperations: "عمليات عالقة",
    staleThreshold: "حد التعليق بالدقائق",
    failedOperations: "عمليات فاشلة",
    unknownOperations: "تحويلات بحالة غير معروفة",
    monitoringWarning: "توجد عمليات تحتاج إلى مراجعة.",
    auditLog: "سجل التدقيق",
    auditEvent: "الحدث",
    auditOutcome: "النتيجة",
    auditTime: "الوقت",
    auditTarget: "نوع الهدف",
    auditMetadata: "البيانات الآمنة",
    noAuditLogs: "لا توجد سجلات تدقيق لعرضها."
  },
  en: {
    eyebrow: "MT ARENA · PLATFORM ADMIN", title: "Payout operations",
    description: "Manage reward batches, manual transfers, and evidence. No external transfer is executed automatically.",
    refresh: "Refresh data", loading: "Loading every page and verifying completeness…",
    loadError: "Payout data could not be loaded safely. Verify platform-owner access and try again.",
    allItemsNotLoaded: "Not all payout items were loaded and page completeness and stability could not be verified. Operation completion was blocked.",
    batches: "Payout batches", items: "Loaded payout items", operations: "Operations",
    batch: "Batch", asset: "Asset", status: "Status", created: "Created", actions: "Actions",
    approve: "Approve batch", execute: "Begin payout operation", reason: "Operation reason",
    reasonPlaceholder: "Enter a documented operation reason", startTransfer: "Record manual transfer started",
    unknownTransfer: "Record unknown transfer state", noTransfer: "Confirm no transfer occurred",
    noTransferEvidence: "No-transfer evidence reference", complete: "Complete operation and record evidence",
    fail: "Record operation failure", cancel: "Cancel operation", reverse: "Begin reversal",
    failureReason: "Failure reason", cancellationReason: "Cancellation reason", provider: "Actual transfer provider name",
    externalReference: "External transfer reference", evidenceReference: "Documented evidence reference",
    amount: "Amount", proofHeading: "Actual transfer evidence for every item",
    proofHint: "Enter evidence after the transfer has taken place outside the platform. Do not use placeholder data or a fictitious provider.",
    noProof: "Points items do not require external transfer evidence.", gameIdConfirmed: "Player Game ID confirmation",
    confirmed: "Confirmed by player", notConfirmed: "Not confirmed by player", busy: "Submitting request…",
    success: "Request completed successfully.", confirmApprove: "Confirm batch approval?",
    confirmExecute: "Confirm starting the payout operation?",
    confirmStart: "Confirm recording that the manual transfer has started? The actual transfer must take place outside the platform.",
    confirmComplete: "Confirm operation completion? Recording completion cannot be undone.",
    confirmFail: "Confirm recording operation failure?", confirmCancel: "Confirm operation cancellation?",
    confirmReverse: "Confirm starting a reversal operation?", confirmUnknown: "Confirm recording that the transfer state is unknown?",
    confirmNoTransfer: "Confirm with evidence that no transfer occurred?",
    required: "Complete every required evidence field for each non-points item.",
    failed: "The request failed. Operation success was not confirmed.", emptyReason: "Enter the required reason first.",
    paginationChanged: "Data changed while loading. Refresh the page before taking any action.",
    batchCount: "Batches", itemCount: "Items", operationCount: "Operations", transferState: "External transfer state",
    proofItem: "Item", points: "Points", cash: "Cash", gameCurrency: "In-game currency",
    payout: "Payout", reversal: "Reversal", completed: "Completed", failedStatus: "Failed", cancelled: "Cancelled",
    noData: "No data.", refreshHint: "Every batch, item, and operation page is fetched. Actions remain disabled if loading is incomplete.",
    monitoring: "Payout monitoring",
    pendingOperations: "Stale operations",
    staleThreshold: "Stale threshold (minutes)",
    failedOperations: "Failed operations",
    unknownOperations: "Unknown transfer states",
    monitoringWarning: "Operations requiring review were found.",
    auditLog: "Audit log",
    auditEvent: "Event",
    auditOutcome: "Outcome",
    auditTime: "Time",
    auditTarget: "Target type",
    auditMetadata: "Safe metadata",
    noAuditLogs: "There are no audit records to display."
  }
} as const;

type PayoutCopy = { [Key in keyof typeof COPY.en]: string };
const COPY_BY_LANGUAGE: Record<"ar" | "en", PayoutCopy> = COPY;

const SAFE_ERRORS: Record<string, keyof PayoutCopy> = {
  UNAUTHENTICATED: "loadError", NOT_PLATFORM_OWNER: "loadError",
  PLATFORM_OWNER_NOT_CONFIGURED: "loadError", PLATFORM_OWNER_AUTH_CHECK_FAILED: "loadError",
  INVALID_CSRF_REQUEST: "failed", PAYOUT_EXECUTOR_NOT_CURRENT_OWNER: "loadError",
  MISSING_REQUIRED_PAYOUT_PROOF: "required", INVALID_PAYOUT_PROOF: "required",
  INVALID_PAYOUT_PROOFS: "required"
};

function validPage<T>(value: unknown, page: number): value is Page<T> {
  if (!value || typeof value !== "object") return false;
  const p = value as Page<T>;
  return Array.isArray(p.data) && !!p.pagination &&
    p.pagination.page === page && p.pagination.limit === PAGE_SIZE &&
    Number.isSafeInteger(p.pagination.total) && p.pagination.total >= 0 &&
    Number.isSafeInteger(p.pagination.totalPages) && p.pagination.totalPages >= 0 &&
    p.pagination.totalPages === Math.ceil(p.pagination.total / PAGE_SIZE);
}
function sameMeta<T>(a: Page<T>, b: Page<T>) {
  return a.pagination.total === b.pagination.total &&
    a.pagination.totalPages === b.pagination.totalPages &&
    a.pagination.limit === b.pagination.limit;
}
function dateText(value: string | null, locale: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
}
function assetText(value: string, t: PayoutCopy) {
  if (value === "POINTS") return t.points;
  if (value === "CASH") return t.cash;
  if (value === "GAME_CURRENCY") return t.gameCurrency;
  return "—";
}
function statusText(value: string, t: PayoutCopy) {
  if (value === "COMPLETED") return t.completed;
  if (value === "FAILED") return t.failedStatus;
  if (value === "CANCELLED") return t.cancelled;
  return value.replaceAll("_", " ");
}

export default function AdminPayoutsPanel() {
  const { language } = useLanguage();
  const rtl = language === "ar";
  const t: PayoutCopy = rtl ? COPY_BY_LANGUAGE.ar : COPY_BY_LANGUAGE.en;
  const [batches, setBatches] = useState<Batch[]>([]);
  const [items, setItems] = useState<PayoutItem[]>([]);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [monitoring, setMonitoring] = useState<Monitoring | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [allLoaded, setAllLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reason, setReason] = useState("");
  const [failureReason, setFailureReason] = useState("");
  const [cancellationReason, setCancellationReason] = useState("");
  const [noTransferEvidence, setNoTransferEvidence] = useState("");
  const [drafts, setDrafts] = useState<Record<string, ProofDraft>>({});
  const grouped = useMemo(() => {
    const map = new Map<string, PayoutItem[]>();
    for (const item of items) map.set(item.batchId, [...(map.get(item.batchId) || []), item]);
    return map;
  }, [items]);

  const readPage = useCallback(async <T,>(kind: "batches" | "items" | "operations", page: number): Promise<Page<T>> => {
    const params = new URLSearchParams({
      batchPage: String(kind === "batches" ? page : 1),
      itemPage: String(kind === "items" ? page : 1),
      operationPage: String(kind === "operations" ? page : 1),
      limit: String(PAGE_SIZE)
    });
    const response = await fetch("/api/admin/rewards/payouts?" + params.toString(), {
      method: "GET", cache: "no-store", credentials: "same-origin",
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw new Error("READ_FAILED");
    const payload = await response.json() as Payload;
    setMonitoring(payload.monitoring);
    setAuditLogs(payload.auditLogs);
    const result = payload[kind];
    if (!validPage<T>(result, page)) throw new Error("INVALID_PAGE");
    return result;
  }, []);

  const loadAll = useCallback(async () => {
    if (loading) return;
    setLoading(true);
    setAllLoaded(false);
    setError("");
    setNotice("");
    try {
      const first = await Promise.all([
        readPage<Batch>("batches", 1),
        readPage<PayoutItem>("items", 1),
        readPage<Operation>("operations", 1)
      ]);
      const collect = async <T,>(kind: "batches" | "items" | "operations", initial: Page<T>): Promise<T[]> => {
        const result = [...initial.data];
        for (let page = 2; page <= initial.pagination.totalPages; page += 1) {
          const next = await readPage<T>(kind, page);
          if (!sameMeta(initial, next)) throw new Error("PAGINATION_CHANGED");
          result.push(...next.data);
        }
        if (result.length !== initial.pagination.total) throw new Error("INCOMPLETE_PAGES");
        const ids = result.map((row) => (row as { id?: unknown }).id);
        if (ids.some((id) => typeof id !== "string") || new Set(ids).size !== ids.length) throw new Error("DUPLICATE_PAGE_DATA");
        const verify = await readPage<T>(kind, 1);
        if (!sameMeta(initial, verify) || verify.data.length !== initial.data.length ||
          verify.data.some((row, index) => (row as { id?: unknown }).id !== (initial.data[index] as { id?: unknown }).id)) {
          throw new Error("PAGINATION_CHANGED");
        }
        return result;
      };
      const [b, i, o] = await Promise.all([
        collect("batches", first[0]), collect("items", first[1]), collect("operations", first[2])
      ]);
      setBatches(b); setItems(i); setOperations(o); setAllLoaded(true);
    } catch (caught) {
      setBatches([]); setItems([]); setOperations([]); setAllLoaded(false);
      setMonitoring(null); setAuditLogs([]);
      setError(caught instanceof Error && caught.message === "PAGINATION_CHANGED" ? t.paginationChanged : t.loadError);
    } finally {
      setLoading(false);
    }
  }, [loading, readPage, t.loadError, t.paginationChanged]);

  const post = useCallback(async (path: string, body?: unknown) => {
    const response = await fetch(path, {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "Content-Type": "application/json", "X-MT-Arena-CSRF": "1", Accept: "application/json" },
      body: JSON.stringify(body ?? {})
    });
    let payload: { error?: string } = {};
    try { payload = await response.json() as { error?: string }; } catch { payload = {}; }
    if (!response.ok) {
      const key = payload.error ? SAFE_ERRORS[payload.error] : undefined;
      throw new Error(key ? t[key] : t.failed);
    }
  }, [t]);

  const run = useCallback(async (action: () => Promise<void>, confirmText: string) => {
    if (busy || loading) return;
    if (!allLoaded) { setError(t.allItemsNotLoaded); return; }
    if (!window.confirm(confirmText)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await action();
      setNotice(t.success);
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t.failed);
    } finally {
      setBusy(false);
    }
  }, [allLoaded, busy, loading, loadAll, t]);

  const updateDraft = (item: PayoutItem, field: keyof ProofDraft, value: string) => {
    setDrafts((current) => {
      const previous = current[item.id] || { provider: "", externalReference: "", evidenceReference: "", amount: String(item.amount) };
      return { ...current, [item.id]: { ...previous, [field]: value } };
    });
  };

  const completeOperation = async (operation: Operation) => {
    if (!allLoaded) { setError(t.allItemsNotLoaded); return; }
    const operationItems = grouped.get(operation.batchId) || [];
    if (!operationItems.length || !items.some((item) => item.batchId === operation.batchId)) {
      setError(t.allItemsNotLoaded); return;
    }
    const proofs: CompleteProof[] = [];
    for (const item of operationItems.filter((entry) => entry.assetType !== "POINTS")) {
      const draft = drafts[item.id];
      if (!draft || !draft.provider.trim() || !draft.externalReference.trim() ||
        !draft.evidenceReference.trim() || !draft.amount.trim()) {
        setError(t.required); return;
      }
      proofs.push({
        payoutItemId: item.id,
        proofKind: operation.kind === "PAYOUT" ? "PAYOUT" : "REFUND",
        provider: draft.provider.trim(),
        assetType: item.assetType,
        currencyCode: item.currencyCode,
        gameCurrencyName: item.gameCurrencyName,
        externalReference: draft.externalReference.trim(),
        evidenceReference: draft.evidenceReference.trim(),
        amount: draft.amount.trim()
      });
    }
    await run(() => post("/api/admin/rewards/operations/" + encodeURIComponent(operation.id) + "/complete", { proofs }), t.confirmComplete);
  };

  const batchAction = (batch: Batch) => (
    <div className={styles.actions}>
      {batch.status === "PREPARED" && <button className={styles.button} type="button" disabled={busy || loading || !allLoaded}
        onClick={() => void run(() => post("/api/admin/rewards/batches/" + encodeURIComponent(batch.id) + "/approve"), t.confirmApprove)}>{t.approve}</button>}
      {batch.status === "APPROVED" && <button className={styles.button} type="button" disabled={busy || loading || !allLoaded || !reason.trim()}
        onClick={() => {
          if (!reason.trim()) { setError(t.emptyReason); return; }
          void run(() => post("/api/admin/rewards/batches/" + encodeURIComponent(batch.id) + "/execute", {
            idempotencyKey: crypto.randomUUID(), reason: reason.trim()
          }), t.confirmExecute);
        }}>{t.execute}</button>}
    </div>
  );

  const operationAction = (operation: Operation) => {
    const external = (grouped.get(operation.batchId) || []).some((item) => item.assetType !== "POINTS");
    const base = "/api/admin/rewards/operations/" + encodeURIComponent(operation.id);
    return (
      <div className={styles.actions}>
        {operation.status === "PROCESSING" && external && operation.externalTransferState === "NOT_STARTED" &&
          <button className={styles.secondaryButton} type="button" disabled={busy || loading || !allLoaded}
            onClick={() => void run(() => post(base + "/external-transfer-started"), t.confirmStart)}>{t.startTransfer}</button>}
        {operation.status === "PROCESSING" && external && operation.externalTransferState === "STARTED" &&
          <button className={styles.secondaryButton} type="button" disabled={busy || loading || !allLoaded}
            onClick={() => void run(() => post(base + "/transfer-state", { state: "UNKNOWN" }), t.confirmUnknown)}>{t.unknownTransfer}</button>}
        {operation.status === "PROCESSING" && external && ["NOT_STARTED", "UNKNOWN"].includes(operation.externalTransferState) &&
          <button className={styles.secondaryButton} type="button" disabled={busy || loading || !allLoaded || !noTransferEvidence.trim()}
            onClick={() => void run(() => post(base + "/transfer-state", { state: "NO_TRANSFER_CONFIRMED", evidence: noTransferEvidence.trim() }), t.confirmNoTransfer)}>{t.noTransfer}</button>}
        {operation.status === "PROCESSING" &&
          <>
            <button className={styles.button} type="button" disabled={busy || loading || !allLoaded}
              onClick={() => void completeOperation(operation)}>{t.complete}</button>
            <button className={styles.dangerButton} type="button" disabled={busy || loading || !allLoaded || !failureReason.trim()}
              onClick={() => void run(() => post(base + "/fail", { failureReason: failureReason.trim() }), t.confirmFail)}>{t.fail}</button>
            {operation.kind === "PAYOUT" &&
              <button className={styles.dangerButton} type="button" disabled={busy || loading || !allLoaded || !cancellationReason.trim()}
                onClick={() => void run(() => post(base + "/cancel", { cancellationReason: cancellationReason.trim() }), t.confirmCancel)}>{t.cancel}</button>}
          </>}
        {operation.kind === "PAYOUT" && operation.status === "COMPLETED" &&
          <button className={styles.dangerButton} type="button" disabled={busy || loading || !allLoaded || !reason.trim()}
            onClick={() => void run(() => post(base + "/reverse", { idempotencyKey: crypto.randomUUID(), reason: reason.trim() }), t.confirmReverse)}>{t.reverse}</button>}
      </div>
    );
  };

  return (
    <main className={styles.page} dir={rtl ? "rtl" : "ltr"} lang={language}>
      <header className={styles.heading}>
        <div className={styles.headingCopy}>
          <p className={styles.eyebrow}>{t.eyebrow}</p>
          <h1 className={styles.title}>{t.title}</h1>
          <p className={styles.description}>{t.description}</p>
        </div>
        <div className={styles.actions}>
          <button className={styles.secondaryButton} type="button" disabled={loading || busy} onClick={() => void loadAll()}>{loading ? t.loading : t.refresh}</button>
        </div>
      </header>
      <p className={styles.description}>{t.refreshHint}</p>
      {loading && <p className={styles.loading} role="status">{t.loading}</p>}
      {busy && <p className={styles.loading} role="status">{t.busy}</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {notice && <p className={styles.notice} role="status">{notice}</p>}

      <section className={styles.section} aria-labelledby="payout-batches-heading">
        <div className={styles.sectionHeading}><h2 id="payout-batches-heading">{t.batches}</h2><span className={styles.status}>{t.batchCount}: {batches.length}</span></div>
        <div className={styles.field}><label htmlFor="payout-reason">{t.reason}</label>
          <input id="payout-reason" className={styles.input} value={reason} maxLength={1000} disabled={busy || loading} placeholder={t.reasonPlaceholder} onChange={(event) => setReason(event.target.value)} /></div>
        {!batches.length && !loading ? <p className={styles.empty}>{t.noData}</p> :
          <div className={styles.tableWrap}><table className={styles.table}>
            <thead><tr><th>{t.batch}</th><th>{t.asset}</th><th>{t.status}</th><th>{t.created}</th><th>{t.actions}</th></tr></thead>
            <tbody>{batches.map((batch) => <tr key={batch.id}>
              <td><strong>{batch.batchKey}</strong></td><td>{assetText(batch.assetType, t)}</td>
              <td><span className={styles.status}>{statusText(batch.status, t)}</span></td>
              <td>{dateText(batch.createdAt, rtl ? "ar" : "en")}</td><td>{batchAction(batch)}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>

      <section className={styles.section} aria-labelledby="payout-items-heading">
        <div className={styles.sectionHeading}><h2 id="payout-items-heading">{t.items}</h2><span className={styles.status}>{t.itemCount}: {items.length}</span></div>
        {!items.length && !loading ? <p className={styles.empty}>{t.noData}</p> :
          <div className={styles.tableWrap}><table className={styles.table}>
            <thead><tr><th>{t.batch}</th><th>{t.asset}</th><th>{t.amount}</th><th>{t.status}</th><th>{t.gameIdConfirmed}</th></tr></thead>
            <tbody>{items.map((item, index) => <tr key={item.id}>
              <td>{batches.find((batch) => batch.id === item.batchId)?.batchKey || "—"} · {t.proofItem} {index + 1}</td>
              <td>{assetText(item.assetType, t)}</td><td>{String(item.amount)} {item.currencyCode || item.gameCurrencyName || ""}</td>
              <td><span className={styles.status}>{statusText(item.status, t)}</span></td>
              <td>{item.gamePlayerIdConfirmed ? t.confirmed : t.notConfirmed}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>

      <section className={styles.section} aria-labelledby="payout-operations-heading">
        <div className={styles.sectionHeading}><h2 id="payout-operations-heading">{t.operations}</h2><span className={styles.status}>{t.operationCount}: {operations.length}</span></div>
        <div className={styles.formGrid}>
          <div className={styles.field}><label htmlFor="payout-failure-reason">{t.failureReason}</label>
            <input id="payout-failure-reason" className={styles.input} value={failureReason} maxLength={1000} disabled={busy || loading} onChange={(event) => setFailureReason(event.target.value)} /></div>
          <div className={styles.field}><label htmlFor="payout-cancellation-reason">{t.cancellationReason}</label>
            <input id="payout-cancellation-reason" className={styles.input} value={cancellationReason} maxLength={1000} disabled={busy || loading} onChange={(event) => setCancellationReason(event.target.value)} /></div>
          <div className={styles.field}><label htmlFor="payout-no-transfer-evidence">{t.noTransferEvidence}</label>
            <input id="payout-no-transfer-evidence" className={styles.input} value={noTransferEvidence} maxLength={1000} disabled={busy || loading} onChange={(event) => setNoTransferEvidence(event.target.value)} /></div>
        </div>
        {!operations.length && !loading ? <p className={styles.empty}>{t.noData}</p> :
          operations.map((operation, operationIndex) => {
            const batchItems = grouped.get(operation.batchId) || [];
            const externalItems = batchItems.filter((item) => item.assetType !== "POINTS");
            return <article className={styles.formSection} key={operation.id}>
              <div className={styles.itemHeading}><strong>{t.operations} {operationIndex + 1} · {operation.kind === "PAYOUT" ? t.payout : t.reversal}</strong>
                <span className={styles.status}>{statusText(operation.status, t)}</span></div>
              <p className={styles.sectionDescription}>{t.transferState}: {statusText(operation.externalTransferState, t)}</p>
              {operation.status === "PROCESSING" && externalItems.length > 0 &&
                <div className={styles.formSection}><h3>{t.proofHeading}</h3><p className={styles.formSectionDescription}>{t.proofHint}</p>
                  {externalItems.map((item, itemIndex) => {
                    const draft = drafts[item.id] || { provider: "", externalReference: "", evidenceReference: "", amount: String(item.amount) };
                    return <div className={styles.item} key={item.id}>
                      <div className={styles.itemHeading}><strong>{t.proofItem} {itemIndex + 1} · {assetText(item.assetType, t)}</strong></div>
                      <div className={styles.formGrid}>
                        <div className={styles.field}><label>{t.provider}</label><input className={styles.input} value={draft.provider} maxLength={200} disabled={busy || loading} onChange={(event) => updateDraft(item, "provider", event.target.value)} /></div>
                        <div className={styles.field}><label>{t.externalReference}</label><input className={styles.input} value={draft.externalReference} maxLength={500} disabled={busy || loading} onChange={(event) => updateDraft(item, "externalReference", event.target.value)} /></div>
                        <div className={styles.field}><label>{t.evidenceReference}</label><input className={styles.input} value={draft.evidenceReference} maxLength={1000} disabled={busy || loading} onChange={(event) => updateDraft(item, "evidenceReference", event.target.value)} /></div>
                        <div className={styles.field}><label>{t.amount}</label><input className={styles.input} value={draft.amount} maxLength={40} disabled={busy || loading} onChange={(event) => updateDraft(item, "amount", event.target.value)} /></div>
                      </div>
                    </div>;
                  })}
                </div>}
              {operation.status === "PROCESSING" && externalItems.length === 0 && <p className={styles.notice}>{t.noProof}</p>}
              {operationAction(operation)}
            </article>;
          })}
      </section>

      <section className={styles.section} aria-labelledby="payout-monitoring-heading">
        <div className={styles.sectionHeading}>
          <h2 id="payout-monitoring-heading">{t.monitoring}</h2>
        </div>
        {monitoring && (
          <>
            {(monitoring.staleProcessingCount > 0 ||
              monitoring.failedCount > 0 ||
              monitoring.unknownCount > 0) && (
              <p className={styles.error} role="status">
                {t.monitoringWarning}
              </p>
            )}
            <div className={styles.formGrid}>
              <div className={styles.item}>
                <strong>{t.pendingOperations}</strong>
                <p className={styles.sectionDescription}>
                  {monitoring.staleProcessingCount}
                </p>
                <p className={styles.sectionDescription}>
                  {t.staleThreshold}: {monitoring.staleProcessingThresholdMinutes}
                </p>
              </div>
              <div className={styles.item}>
                <strong>{t.failedOperations}</strong>
                <p className={styles.sectionDescription}>
                  {monitoring.failedCount}
                </p>
              </div>
              <div className={styles.item}>
                <strong>{t.unknownOperations}</strong>
                <p className={styles.sectionDescription}>
                  {monitoring.unknownCount}
                </p>
              </div>
            </div>
          </>
        )}
      </section>

      <section className={styles.section} aria-labelledby="payout-audit-heading">
        <div className={styles.sectionHeading}>
          <h2 id="payout-audit-heading">{t.auditLog}</h2>
          <span className={styles.status}>{auditLogs.length}</span>
        </div>
        {!auditLogs.length && !loading ? (
          <p className={styles.empty}>{t.noAuditLogs}</p>
        ) : auditLogs.length > 0 ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{t.auditEvent}</th>
                  <th>{t.auditOutcome}</th>
                  <th>{t.auditTime}</th>
                  <th>{t.auditTarget}</th>
                  <th>{t.auditMetadata}</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log, index) => {
                  const metadataText = Object.entries(log.metadata)
                    .map(([key, value]) => `${key}: ${String(value)}`)
                    .join(" · ");
                  return (
                    <tr key={`${log.createdAt}-${log.event}-${index}`}>
                      <td>{log.event}</td>
                      <td>{log.outcome}</td>
                      <td>{dateText(log.createdAt, rtl ? "ar" : "en")}</td>
                      <td>{log.targetType}</td>
                      <td>{metadataText || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </main>
  );
}
