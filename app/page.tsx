"use client";

import Image from "next/image";
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  Clock3,
  FileSearch,
  Gauge,
  History,
  ImagePlus,
  LayoutDashboard,
  LoaderCircle,
  Menu,
  Plus,
  RefreshCcw,
  Search,
  ShieldAlert,
  Sparkles,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react";
import { ChangeEvent, DragEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

type View = "dashboard" | "new" | "history" | "result";
type Status = "ANALYZING" | "COMPLETED" | "FAILED";
type FinalResult = "PASSED" | "FAILED" | "MANUAL_REVIEW" | "UNRELATED";

type Finding = {
  id?: string;
  type: string;
  count: number;
  maxSizeMm: number | null;
  severity: string;
  xPercent?: number;
  yPercent?: number;
  widthPercent?: number;
  heightPercent?: number;
  note?: string;
};

type Measurement = { id?: string; name: string; value: number | null; unit: string };

type Inspection = {
  id: string;
  inspectionCode: string;
  weldReference: string | null;
  originalFileName: string;
  imageMimeType?: string;
  status: Status;
  finalResult: FinalResult | null;
  primaryIssue: string | null;
  riskScore: number | null;
  aiConfidence: number | null;
  coverageQuality?: number | null;
  weldQuality?: number | null;
  severity?: string | null;
  problem?: string | null;
  summary?: string | null;
  appliedStandard?: string | null;
  recommendations?: string[];
  findings?: Finding[];
  measurements?: Measurement[];
  errorMessage?: string | null;
  aiModel?: string | null;
  createdAt: string;
  analyzedAt?: string | null;
  imageUrl?: string;
};

const ISSUE_LABELS: Record<string, string> = {
  NO_ISSUE: "بدون عیب", CRACK: "ترک", LACK_OF_FUSION: "عدم ذوب", INCOMPLETE_PENETRATION: "نفوذ ناقص",
  POROSITY: "تخلخل", PIN_HOLE: "حفره سوزنی", SLAG_INCLUSION: "آخال سرباره", EXCESSIVE_REINFORCEMENT: "گرده اضافی",
  INCOMPLETE_FILL: "پر نشدن شیار", MISALIGNMENT: "ناهم‌محوری", BURN_THROUGH: "سوختگی ریشه",
  ROOT_CONCAVITY: "تقعر ریشه", ROOT_UNDERCUT: "بریدگی ریشه", WORMHOLE: "تخلخل کرمی",
  CRATER_CRACK: "ترک گودال", GAS_POCKET: "حفره گازی", UNCLEAR_IMAGE: "تصویر نامشخص", UNKNOWN: "نشانه نامشخص",
};
const STATUS_LABELS: Record<Status, string> = { ANALYZING: "در حال تحلیل", COMPLETED: "تکمیل‌شده", FAILED: "خطا" };
const RESULT_LABELS: Record<FinalResult, string> = { PASSED: "قبول", FAILED: "رد", MANUAL_REVIEW: "نیازمند بررسی", UNRELATED: "تصویر نامرتبط" };
const SEVERITY_LABELS: Record<string, string> = { LOW: "کم", MEDIUM: "متوسط", HIGH: "زیاد", CRITICAL: "بحرانی", ACCEPTABLE: "قابل قبول", CONDITIONAL: "مشروط", REJECT: "رد", UNKNOWN: "نامشخص" };
const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

function unwrapData<T>(payload: unknown): T {
  if (payload && typeof payload === "object" && "data" in payload) return (payload as { data: T }).data;
  return payload as T;
}

function toNumberOrNull(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeInspection(raw: Partial<Inspection> & Record<string, unknown>): Inspection {
  const result = (raw.analysis ?? raw.result ?? {}) as Record<string, unknown>;
  const value = { ...raw, ...result } as Partial<Inspection> & Record<string, unknown>;
  const code = String(value.referenceCode ?? value.inspectionCode ?? value.inspection_id ?? value.code ?? raw.id ?? "—");
  return {
    id: String(raw.id ?? value.id ?? code), inspectionCode: code,
    weldReference: (value.weldReference ?? value.referenceId ?? value.weldId ?? null) as string | null,
    originalFileName: String(value.originalFileName ?? value.imageName ?? "تصویر جوش"),
    imageMimeType: (value.mimeType ?? value.imageMimeType) as string | undefined,
    status: String(value.status ?? "COMPLETED").toUpperCase() as Status,
    finalResult: value.finalResult ? (String(value.finalResult).toUpperCase() as FinalResult) : null,
    primaryIssue: value.primaryIssue ? String(value.primaryIssue).toUpperCase() : null,
    riskScore: toNumberOrNull(value.riskScore), aiConfidence: toNumberOrNull(value.aiConfidence),
    coverageQuality: toNumberOrNull(value.coverageQuality), weldQuality: toNumberOrNull(value.weldQuality ?? value.weldPercent),
    severity: value.severity ? String(value.severity).toUpperCase() : null,
    problem: typeof value.problem === "string" ? value.problem : null,
    summary: typeof value.summary === "string" ? value.summary : null,
    appliedStandard: typeof value.appliedStandard === "string" ? value.appliedStandard : null,
    recommendations: Array.isArray(value.recommendations) ? value.recommendations.filter((item): item is string => typeof item === "string") : Array.isArray(value.repairRecommendations) ? value.repairRecommendations.filter((item): item is string => typeof item === "string") : [],
    findings: Array.isArray(value.findings) ? (value.findings as Finding[]) : [],
    measurements: Array.isArray(value.measurements) ? (value.measurements as Measurement[]) : [],
    errorMessage: typeof value.errorMessage === "string" ? value.errorMessage : null,
    aiModel: typeof value.model === "string" ? value.model : typeof value.aiModel === "string" ? value.aiModel : null,
    createdAt: String(value.createdAt ?? new Date().toISOString()), analyzedAt: typeof value.analyzedAt === "string" ? value.analyzedAt : null,
    imageUrl: typeof value.imageUrl === "string" ? value.imageUrl : `/api/inspections/${raw.id}/image`,
  };
}

function issueLabel(value?: string | null) {
  if (!value) return "—";
  const key = value.toUpperCase().replaceAll("-", "_").replaceAll(" ", "_");
  return ISSUE_LABELS[key] ?? value;
}
function severityLabel(value?: string | null) { return value ? (SEVERITY_LABELS[value.toUpperCase()] ?? value) : "نامشخص"; }
function formatDate(value: string) {
  try { return new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value)); }
  catch { return value; }
}
function resultTone(result?: FinalResult | null, status?: Status) {
  if (status === "FAILED") return "error";
  if (status === "ANALYZING") return "pending";
  if (result === "PASSED") return "pass";
  if (result === "FAILED") return "fail";
  return "review";
}
function resultLabel(inspection: Inspection) {
  if (inspection.status !== "COMPLETED") return STATUS_LABELS[inspection.status] ?? inspection.status;
  return inspection.finalResult ? RESULT_LABELS[inspection.finalResult] : "تکمیل‌شده";
}

function StatusBadge({ inspection }: { inspection: Inspection }) {
  const tone = resultTone(inspection.finalResult, inspection.status);
  const Icon = tone === "pass" ? CheckCircle2 : tone === "pending" ? Clock3 : tone === "review" ? AlertCircle : XCircle;
  return <span className={`status-badge ${tone}`}><Icon size={15} aria-hidden />{resultLabel(inspection)}</span>;
}

function EmptyState({ onNew }: { onNew: () => void }) {
  return <div className="empty-state"><div className="empty-illustration"><FileSearch size={34} /></div><h3>هنوز بازرسی‌ای ثبت نشده است</h3><p>اولین تصویر رادیوگرافی جوش را ارسال کنید تا نتیجه اینجا نمایش داده شود.</p><button className="primary-button compact" type="button" onClick={onNew}><Plus size={18} />بازرسی جدید</button></div>;
}

function MetricRing({ label, value, tone }: { label: string; value: number | null | undefined; tone: string }) {
  const safeValue = Math.max(0, Math.min(100, Math.round(value ?? 0)));
  return <div className="metric-card"><div className={`metric-ring ${tone}`} style={{ "--metric": `${safeValue * 3.6}deg` } as React.CSSProperties}><span>{safeValue}%</span></div><div><strong>{label}</strong><small>از ۱۰۰</small></div></div>;
}

function InspectionTable({ inspections, onSelect, limit }: { inspections: Inspection[]; onSelect: (inspection: Inspection) => void; limit?: number }) {
  const rows = typeof limit === "number" ? inspections.slice(0, limit) : inspections;
  return <div className="table-wrap">
    <table className="inspection-table"><thead><tr><th>شناسه بازرسی</th><th>تصویر / مرجع جوش</th><th>تاریخ</th><th>عیب اصلی</th><th>ریسک</th><th>نتیجه</th><th aria-label="مشاهده" /></tr></thead>
      <tbody>{rows.map((inspection, index) => <tr key={inspection.id} onClick={() => onSelect(inspection)}>
        <td><span className="code-text" dir="ltr">{inspection.inspectionCode}</span></td>
        <td><div className="image-cell"><div className="tiny-thumb"><Image src={inspection.imageUrl ?? `/api/inspections/${inspection.id}/image`} alt="" fill sizes="43px" loading={index === 0 ? "eager" : "lazy"} unoptimized /></div><div><strong>{inspection.weldReference || "بدون شناسه مرجع"}</strong><small dir="ltr">{inspection.originalFileName}</small></div></div></td>
        <td>{formatDate(inspection.createdAt)}</td><td>{issueLabel(inspection.primaryIssue)}</td><td><span className={`risk-value ${resultTone(inspection.finalResult, inspection.status)}`}>{inspection.riskScore ?? "—"}</span></td><td><StatusBadge inspection={inspection} /></td><td><ChevronLeft size={18} /></td>
      </tr>)}</tbody></table>
    <div className="mobile-inspection-list">{rows.map((inspection, index) => <button type="button" className="mobile-inspection-card" key={inspection.id} onClick={() => onSelect(inspection)}><div className="tiny-thumb"><Image src={inspection.imageUrl ?? `/api/inspections/${inspection.id}/image`} alt="" fill sizes="43px" loading={index === 0 ? "eager" : "lazy"} unoptimized /></div><div className="mobile-card-copy"><strong dir="ltr">{inspection.inspectionCode}</strong><span>{inspection.weldReference || issueLabel(inspection.primaryIssue)}</span><small>{formatDate(inspection.createdAt)}</small></div><StatusBadge inspection={inspection} /></button>)}</div>
  </div>;
}

export default function Page() {
  const [view, setView] = useState<View>("dashboard");
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [selectedInspection, setSelectedInspection] = useState<Inspection | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [weldReference, setWeldReference] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchInspections = useCallback(async () => {
    setIsLoading(true); setLoadError("");
    try {
      const response = await fetch("/api/inspections", { cache: "no-store" });
      const payload = (await response.json()) as unknown;
      if (!response.ok) { const message = (payload as { error?: { message?: string } | string })?.error; throw new Error(typeof message === "string" ? message : message?.message || "دریافت سوابق ممکن نشد."); }
      const data = unwrapData<Inspection[] | { inspections: Inspection[] }>(payload);
      const list = Array.isArray(data) ? data : data.inspections ?? [];
      setInspections(list.map((item) => normalizeInspection(item as Inspection & Record<string, unknown>)));
    } catch (error) { setLoadError(error instanceof Error ? error.message : "دریافت سوابق ممکن نشد."); }
    finally { setIsLoading(false); }
  }, []);

  useEffect(() => { void fetchInspections(); }, [fetchInspections]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const stats = useMemo(() => ({
    total: inspections.length,
    passed: inspections.filter((item) => item.finalResult === "PASSED").length,
    failed: inspections.filter((item) => item.finalResult === "FAILED").length,
    review: inspections.filter((item) => item.finalResult === "MANUAL_REVIEW" || item.status === "ANALYZING").length,
  }), [inspections]);
  const filteredInspections = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fa");
    if (!query) return inspections;
    return inspections.filter((item) => [item.inspectionCode, item.weldReference, item.originalFileName, issueLabel(item.primaryIssue)].filter(Boolean).some((value) => String(value).toLocaleLowerCase("fa").includes(query)));
  }, [inspections, search]);

  const navigate = (nextView: View) => { setView(nextView); setIsSidebarOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const chooseFile = (file?: File) => {
    setSubmitError(""); if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) { setSubmitError("فرمت تصویر باید JPEG، PNG یا WebP باشد."); return; }
    if (file.size > MAX_IMAGE_SIZE) { setSubmitError("حجم تصویر باید حداکثر ۸ مگابایت باشد."); return; }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file); setPreviewUrl(URL.createObjectURL(file));
  };
  const onFileInput = (event: ChangeEvent<HTMLInputElement>) => chooseFile(event.target.files?.[0]);
  const onDrop = (event: DragEvent<HTMLDivElement>) => { event.preventDefault(); setIsDragging(false); chooseFile(event.dataTransfer.files?.[0]); };
  const clearFile = () => { if (previewUrl) URL.revokeObjectURL(previewUrl); setSelectedFile(null); setPreviewUrl(""); if (fileInputRef.current) fileInputRef.current.value = ""; };

  const submitInspection = async (event: FormEvent) => {
    event.preventDefault(); if (!selectedFile || isSubmitting) return;
    setIsSubmitting(true); setSubmitError("");
    const body = new FormData(); body.append("image", selectedFile); if (weldReference.trim()) body.append("referenceId", weldReference.trim());
    try {
      const response = await fetch("/api/inspections", { method: "POST", body });
      const payload = (await response.json()) as unknown;
      if (!response.ok) { const errorValue = (payload as { error?: { message?: string } | string })?.error; throw new Error(typeof errorValue === "string" ? errorValue : errorValue?.message || "تحلیل تصویر انجام نشد."); }
      const created = normalizeInspection(unwrapData<Inspection>(payload) as Inspection & Record<string, unknown>);
      setInspections((current) => [created, ...current.filter((item) => item.id !== created.id)]); setSelectedInspection(created); clearFile(); setWeldReference(""); navigate("result");
    } catch (error) { setSubmitError(error instanceof Error ? error.message : "تحلیل تصویر انجام نشد. دوباره تلاش کنید."); void fetchInspections(); }
    finally { setIsSubmitting(false); }
  };

  const openInspection = async (inspection: Inspection) => {
    setSelectedInspection(inspection); navigate("result");
    try {
      const response = await fetch(`/api/inspections/${inspection.id}`, { cache: "no-store" }); if (!response.ok) return;
      const detail = normalizeInspection(unwrapData<Inspection>(await response.json()) as Inspection & Record<string, unknown>);
      setSelectedInspection(detail); setInspections((items) => items.map((item) => item.id === detail.id ? detail : item));
    } catch { /* Summary remains usable if the detail request fails. */ }
  };

  const renderDashboard = () => <div className="content-stack">
    <section className="hero-card"><div className="hero-copy"><h1>تصویر جوش توسط هوش مصنوعی بررسی و نتیجه ارسال می‌شود</h1><button className="primary-button" type="button" onClick={() => navigate("new")}><ImagePlus size={20} />شروع بازرسی جدید<ArrowLeft size={18} /></button></div><div className="hero-visual" aria-hidden><div className="scan-line" /><div className="weld-seam" /><span className="scan-marker one">۱</span><span className="scan-marker two">۲</span><div className="ai-pill"><Sparkles size={15} /> تحلیل AI</div></div></section>
    <section className="stats-grid"><article className="stat-card total"><span><ClipboardCheck size={20} /></span><div><small>کل بازرسی‌ها</small><strong>{stats.total.toLocaleString("fa-IR")}</strong></div></article><article className="stat-card passed"><span><CheckCircle2 size={20} /></span><div><small>جوش قابل قبول</small><strong>{stats.passed.toLocaleString("fa-IR")}</strong></div></article><article className="stat-card failed"><span><XCircle size={20} /></span><div><small>جوش ردشده</small><strong>{stats.failed.toLocaleString("fa-IR")}</strong></div></article><article className="stat-card review"><span><ShieldAlert size={20} /></span><div><small>نیازمند بررسی</small><strong>{stats.review.toLocaleString("fa-IR")}</strong></div></article></section>
    <section className="surface-card"><div className="section-heading"><div><span>نمای کلی</span><h2>آخرین بازرسی‌ها</h2></div>{inspections.length > 0 ? <button className="text-button" type="button" onClick={() => navigate("history")}>مشاهده همه <ArrowLeft size={16} /></button> : null}</div>{isLoading ? <LoadingBlock label="در حال دریافت سوابق..." /> : loadError ? <ErrorBlock message={loadError} onRetry={fetchInspections} /> : inspections.length ? <InspectionTable inspections={inspections} limit={5} onSelect={openInspection} /> : <EmptyState onNew={() => navigate("new")} />}</section>
  </div>;

  const renderNewInspection = () => <div className="content-stack narrow-stack">
    <section className="page-heading"><span className="eyebrow"><ImagePlus size={16} /> بازرسی جدید</span><h1>ارسال تصویر رادیوگرافی جوش</h1><p>یک تصویر واضح انتخاب کنید. نتیجه تحلیل و محل عیوب پس از پردازش نمایش داده می‌شود.</p></section>
    <form className="new-inspection-card" onSubmit={submitInspection}>
      <div className={`drop-zone ${isDragging ? "dragging" : ""} ${previewUrl ? "has-preview" : ""}`} onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={() => setIsDragging(false)} onDrop={onDrop}>
        {previewUrl ? <><Image src={previewUrl} alt="پیش‌نمایش تصویر انتخاب‌شده" fill sizes="(max-width: 840px) 100vw, 780px" className="selected-preview" unoptimized /><button type="button" className="remove-image" onClick={clearFile} aria-label="حذف تصویر"><X size={18} /></button><div className="preview-overlay"><CheckCircle2 size={18} /> تصویر آماده ارسال است</div></> : <button className="drop-content" type="button" onClick={() => fileInputRef.current?.click()}><span className="upload-icon"><UploadCloud size={30} /></span><strong>تصویر جوش را اینجا رها کنید</strong><span>یا برای انتخاب فایل کلیک کنید</span><small>JPEG، PNG یا WebP — حداکثر ۸ مگابایت</small></button>}
        <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={onFileInput} hidden />
      </div>
      {selectedFile ? <div className="file-strip"><div className="file-icon"><FileSearch size={19} /></div><div><strong dir="ltr">{selectedFile.name}</strong><small>{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</small></div><CheckCircle2 size={19} className="success-icon" /></div> : null}
      <div className="form-field"><label htmlFor="weld-reference">شناسه بازرسی <span>اختیاری؛ در صورت خالی بودن خودکار ساخته می‌شود</span></label><input id="weld-reference" value={weldReference} onChange={(event) => setWeldReference(event.target.value)} placeholder="WR-20260826-001" dir="ltr" maxLength={15} pattern="WR-[0-9]{8}-[0-9]{3}" /></div>
      <div className="safety-note"><ShieldAlert size={19} /><p><strong>یادآوری ایمنی</strong> نتیجه هوش مصنوعی غربالگری اولیه است؛ تصمیم نهایی باید توسط بازرس دارای صلاحیت تأیید شود.</p></div>
      {submitError ? <p className="form-error"><AlertCircle size={17} />{submitError}</p> : null}
      <button className="primary-button submit-button" type="submit" disabled={!selectedFile || isSubmitting}>{isSubmitting ? <><LoaderCircle className="spin" size={20} /> در حال ارسال و تحلیل تصویر...</> : <><Sparkles size={20} /> ارسال و تحلیل با هوش مصنوعی</>}</button>
    </form>
  </div>;

  const renderHistory = () => <div className="content-stack"><section className="page-heading inline-heading"><div><span className="eyebrow"><History size={16} /> آرشیو</span><h1>سوابق بازرسی</h1><p>همه نتایج ثبت‌شده در PostgreSQL.</p></div><button className="primary-button compact" type="button" onClick={() => navigate("new")}><Plus size={18} /> بازرسی جدید</button></section><section className="surface-card"><div className="history-tools"><label className="search-box"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="جست‌وجوی شناسه، نام فایل یا عیب..." /></label><button className="icon-button" type="button" onClick={fetchInspections} aria-label="به‌روزرسانی"><RefreshCcw size={18} /></button></div>{isLoading ? <LoadingBlock label="در حال دریافت سوابق..." /> : loadError ? <ErrorBlock message={loadError} onRetry={fetchInspections} /> : filteredInspections.length ? <InspectionTable inspections={filteredInspections} onSelect={openInspection} /> : inspections.length ? <div className="empty-search">نتیجه‌ای برای این جست‌وجو پیدا نشد.</div> : <EmptyState onNew={() => navigate("new")} />}</section></div>;
  const renderResult = () => selectedInspection ? <ResultView inspection={selectedInspection} onNew={() => navigate("new")} onBack={() => navigate("history")} /> : <EmptyState onNew={() => navigate("new")} />;

  return <main className="app-shell">
    <aside className={`sidebar ${isSidebarOpen ? "open" : ""}`}><div className="brand"><strong>بررسی رادیوگرافی جوش</strong></div><nav className="main-nav"><button className={view === "dashboard" ? "active" : ""} type="button" onClick={() => navigate("dashboard")}><LayoutDashboard size={20} /><span>داشبورد</span></button><button className={view === "new" ? "active" : ""} type="button" onClick={() => navigate("new")}><ImagePlus size={20} /><span>بازرسی جدید</span></button><button className={view === "history" || view === "result" ? "active" : ""} type="button" onClick={() => navigate("history")}><History size={20} /><span>سوابق بازرسی</span>{inspections.length ? <b>{inspections.length.toLocaleString("fa-IR")}</b> : null}</button></nav><div className="sidebar-foot"><div className="ai-status"><span /><div><strong>مدل تحلیل</strong><small dir="ltr">GPT-5.6 Luna Pro</small></div></div><p>ابزار کمک‌تصمیم برای بازرس NDT</p></div></aside>
    {isSidebarOpen ? <button type="button" className="sidebar-scrim" aria-label="بستن منو" onClick={() => setIsSidebarOpen(false)} /> : null}
    <div className="app-main"><header className="topbar"><button className="mobile-menu" type="button" onClick={() => setIsSidebarOpen(true)} aria-label="باز کردن منو"><Menu size={22} /></button><div className="topbar-title"><span>{view === "dashboard" ? "داشبورد" : view === "new" ? "بازرسی جدید" : view === "history" ? "سوابق بازرسی" : "نتیجه بازرسی"}</span><small>سامانه تحلیل رادیوگرافی جوشکاری لوله</small></div><div className="system-ready"><span /><div><strong>سامانه آماده است</strong><small>ذخیره امن در PostgreSQL</small></div></div></header><div className="page-content">{view === "dashboard" ? renderDashboard() : view === "new" ? renderNewInspection() : view === "history" ? renderHistory() : renderResult()}</div></div>
  </main>;
}

function LoadingBlock({ label }: { label: string }) { return <div className="loading-block"><LoaderCircle className="spin" size={24} /><span>{label}</span></div>; }
function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) { return <div className="error-block"><AlertCircle size={24} /><div><strong>خطا در ارتباط با سرور</strong><p>{message}</p></div><button type="button" onClick={onRetry}><RefreshCcw size={16} /> تلاش دوباره</button></div>; }

function ResultView({ inspection, onNew, onBack }: { inspection: Inspection; onNew: () => void; onBack: () => void }) {
  const findings = inspection.findings ?? [], measurements = inspection.measurements ?? [], recommendations = inspection.recommendations ?? [];
  const tone = resultTone(inspection.finalResult, inspection.status);
  if (inspection.status === "FAILED") return <div className="content-stack narrow-stack"><section className="result-error-card"><XCircle size={36} /><h1>تحلیل این تصویر کامل نشد</h1><p>{inspection.errorMessage || "درخواست هوش مصنوعی با خطا روبه‌رو شد. تصویر در سوابق ثبت شده است."}</p><div><button className="primary-button compact" type="button" onClick={onNew}><RefreshCcw size={18} /> تلاش با تصویر جدید</button><button className="secondary-button" type="button" onClick={onBack}>بازگشت به سوابق</button></div></section></div>;
  return <div className="content-stack result-stack">
    <section className="result-header"><div><button className="back-link" type="button" onClick={onBack}><ChevronLeft size={17} /> بازگشت به سوابق</button><div className="result-title-line"><h1 dir="ltr">{inspection.inspectionCode}</h1><StatusBadge inspection={inspection} /></div><p>{inspection.weldReference ? `مرجع جوش: ${inspection.weldReference} · ` : ""}{formatDate(inspection.createdAt)}</p></div><button className="primary-button compact" type="button" onClick={onNew}><Plus size={18} /> بازرسی جدید</button></section>
    <section className="report-layout"><div className="viewer-card"><div className="viewer-head"><div><span>تصویر رادیوگرافی</span><strong dir="ltr">{inspection.originalFileName}</strong></div><div className="viewer-legend"><i /> نشانه تشخیص‌داده‌شده</div></div><div className="radiograph-frame"><Image src={inspection.imageUrl ?? `/api/inspections/${inspection.id}/image`} alt="تصویر رادیوگرافی بررسی‌شده" fill sizes="(max-width: 1120px) 100vw, 70vw" loading="eager" unoptimized />{findings.filter((finding) => finding.xPercent !== undefined && finding.yPercent !== undefined).map((finding, index) => <span className="finding-marker" key={finding.id ?? `${finding.type}-${index}`} style={{ left: `${finding.xPercent}%`, top: `${finding.yPercent}%`, width: `${Math.max(5, finding.widthPercent ?? 9)}%`, height: `${Math.max(6, finding.heightPercent ?? 12)}%` }} title={finding.note || issueLabel(finding.type)}><b>{index + 1}</b></span>)}</div><div className="viewer-foot"><span><FileSearch size={16} /> {inspection.appliedStandard || "غربالگری اولیه رادیوگرافی"}</span><span><Sparkles size={16} /> {inspection.aiModel || "GPT-5.6 Luna Pro"}</span></div></div>
      <aside className="analysis-column"><section className={`decision-card ${tone}`}><div className="decision-icon">{tone === "pass" ? <CheckCircle2 /> : tone === "review" ? <AlertCircle /> : <XCircle />}</div><span>نتیجه غربالگری هوش مصنوعی</span><strong>{inspection.finalResult ? RESULT_LABELS[inspection.finalResult] : STATUS_LABELS[inspection.status]}</strong><p>{inspection.problem || "نتیجه تحلیل ساختاریافته برای این تصویر ثبت شد."}</p></section><div className="result-metrics"><MetricRing label="امتیاز ریسک" value={inspection.riskScore} tone="orange" /><MetricRing label="اطمینان هوش مصنوعی" value={inspection.aiConfidence} tone="blue" /><MetricRing label="کیفیت پوشش" value={inspection.coverageQuality} tone="green" /><MetricRing label="کیفیت جوش" value={inspection.weldQuality} tone={tone === "pass" ? "green" : "orange"} /></div><section className="panel-card defect-panel"><div className="panel-title"><span><ShieldAlert size={18} /> عیوب شناسایی‌شده</span><b>{findings.reduce((total, finding) => total + (finding.count || 1), 0).toLocaleString("fa-IR")} نشانه</b></div>{findings.length ? <div className="defect-list">{findings.map((finding, index) => <div key={finding.id ?? `${finding.type}-${index}`}><span className="defect-index">{index + 1}</span><strong>{issueLabel(finding.type)}</strong><small>{finding.maxSizeMm != null ? `${finding.maxSizeMm} mm` : `${finding.count || 1} مورد`}</small><em className={`severity ${finding.severity?.toLowerCase()}`}>{severityLabel(finding.severity)}</em></div>)}</div> : <div className="no-defect"><CheckCircle2 size={18} /> عیب مشخصی گزارش نشده است.</div>}</section></aside>
    </section>
    <section className="report-bottom-grid"><article className="panel-card recommendations-card"><div className="panel-title"><span><ClipboardCheck size={18} /> توصیه‌های بعدی</span></div>{recommendations.length ? <ol>{recommendations.map((item) => <li key={item}>{item}</li>)}</ol> : <p>توصیه تعمیر خاصی ثبت نشده است. نتیجه را بازرس واجد صلاحیت تأیید کند.</p>}</article><article className="panel-card"><div className="panel-title"><span><Gauge size={18} /> اندازه‌گیری‌ها</span></div><div className="measurement-list">{measurements.length ? measurements.map((item) => <p key={item.id ?? item.name}><span>{item.name}</span><strong dir="ltr">{item.value == null ? "—" : `${item.value} ${item.unit}`}</strong></p>) : <p><span>شدت ارزیابی</span><strong>{severityLabel(inspection.severity)}</strong></p>}</div></article><article className="panel-card summary-card"><div className="panel-title"><span><BarChart3 size={18} /> خلاصه بازرسی</span></div><p>{inspection.summary || "خلاصه‌ای برای این بازرسی ثبت نشده است."}</p><div className="human-review"><ShieldAlert size={17} /><span>این نتیجه جایگزین نظر نهایی بازرس NDT نیست.</span></div></article></section>
  </div>;
}
