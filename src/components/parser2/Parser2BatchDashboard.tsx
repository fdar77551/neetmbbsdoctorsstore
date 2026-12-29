import React, { useMemo, useState, useEffect } from 'react';
import {
  Files,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Play,
  Pause,
  RotateCcw,
  Eye,
  ChevronDown,
  ChevronUp,
  Loader2,
  Send
} from 'lucide-react';
import { Parser2Job, Parser2JobStatus } from '../../services/parser2/types';

interface Parser2BatchDashboardProps {
  jobs: Parser2Job[];
  selectedJobId: string | null;
  focusedBatchId?: string | null;
  onSelectJob: (jobId: string) => void;
  onStartResumeJob: (jobId: string) => void;
  onPauseJob: (jobId: string) => void;
  onRetryJob: (jobId: string) => void;
  onStartBatchQueue: (batchId: string) => Promise<void>;
  onRetryFailedBatch: (batchId: string) => Promise<void>;
}

const PROCESSING_STATUSES = new Set<Parser2JobStatus>([
  'starting',
  'uploading',
  'extracting',
  'processing',
  'ocr_in_progress',
  'ocr_completed',
  'question_detection',
  'question_extraction',
  'structuring',
  'figure_extraction',
  'validation',
  'validating',
  'saving',
  'verifying',
  'retry_waiting'
]);

const WIDTH_STEPS = [
  'w-0',
  'w-[5%]',
  'w-[10%]',
  'w-[15%]',
  'w-[20%]',
  'w-[25%]',
  'w-[30%]',
  'w-[35%]',
  'w-[40%]',
  'w-[45%]',
  'w-[50%]',
  'w-[55%]',
  'w-[60%]',
  'w-[65%]',
  'w-[70%]',
  'w-[75%]',
  'w-[80%]',
  'w-[85%]',
  'w-[90%]',
  'w-[95%]',
  'w-full'
];

function pctToWidthClass(pct: number): string {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const idx = Math.round(clamped / 5);
  return WIDTH_STEPS[idx] || 'w-0';
}

interface BatchGroup {
  batchId: string;
  batchName: string;
  createdAt: string;
  jobs: Parser2Job[];
  completedCount: number;
  processingCount: number;
  queuedCount: number;
  failedCount: number;
  pausedCount: number;
  totalPages: number;
  completedPages: number;
  totalQuestions: number;
}

function getJobStatusMeta(job: Parser2Job): {
  label: string;
  tone: 'completed' | 'published' | 'review' | 'processing' | 'queued' | 'paused' | 'failed';
  barColor: string;
} {
  if (job.status === 'published') {
    return { label: 'Published', tone: 'published', barColor: 'bg-purple-600' };
  }
  if (job.status === 'completed') {
    return { label: 'Completed', tone: 'completed', barColor: 'bg-emerald-600' };
  }
  if (job.status === 'review_required') {
    return { label: 'Completed (Review)', tone: 'review', barColor: 'bg-orange-500' };
  }
  if (job.status === 'failed' || job.status === 'stalled' || job.status === 'dead_letter') {
    return {
      label: job.status === 'stalled' ? 'Stalled' : 'Failed',
      tone: 'failed',
      barColor: 'bg-rose-500'
    };
  }
  if (job.status === 'paused') {
    return { label: 'Paused', tone: 'paused', barColor: 'bg-slate-400' };
  }
  if (PROCESSING_STATUSES.has(job.status)) {
    return { label: 'Processing', tone: 'processing', barColor: 'bg-blue-600' };
  }
  return { label: 'Queued', tone: 'queued', barColor: 'bg-slate-300' };
}

export const Parser2BatchDashboard: React.FC<Parser2BatchDashboardProps> = ({
  jobs,
  selectedJobId,
  focusedBatchId,
  onSelectJob,
  onStartResumeJob,
  onPauseJob,
  onRetryJob,
  onStartBatchQueue,
  onRetryFailedBatch
}) => {
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [busyAction, setBusyAction] = useState<'start' | 'retry' | null>(null);

  const batches: BatchGroup[] = useMemo(() => {
    const map = new Map<string, Parser2Job[]>();
    for (const job of jobs) {
      if (!job.batchId) continue;
      const list = map.get(job.batchId) || [];
      list.push(job);
      map.set(job.batchId, list);
    }

    const groups: BatchGroup[] = [];
    for (const [batchId, list] of map.entries()) {
      const ordered = [...list].sort((a, b) => {
        const diff = (a.batchOrder ?? 999) - (b.batchOrder ?? 999);
        if (diff !== 0) return diff;
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      });

      const completedCount = ordered.filter(
        j => j.status === 'completed' || j.status === 'review_required' || j.status === 'published'
      ).length;
      const queuedCount = ordered.filter(j => j.status === 'queued' || j.status === 'uploaded').length;
      const failedCount = ordered.filter(
        j => j.status === 'failed' || j.status === 'stalled' || j.status === 'dead_letter'
      ).length;
      const pausedCount = ordered.filter(j => j.status === 'paused').length;
      const processingCount = ordered.filter(j => PROCESSING_STATUSES.has(j.status)).length;

      const totalPages = ordered.reduce((sum, j) => sum + (Number(j.totalPages) || 0), 0);
      const completedPages = ordered.reduce((sum, j) => sum + (Number(j.completedPages) || 0), 0);
      const totalQuestions = ordered.reduce(
        (sum, j) => sum + (Number(j.questionsSaved) || Number(j.totalQuestions) || 0),
        0
      );

      const first = ordered[0];
      const createdAt = first?.batchCreatedAt || first?.createdAt || new Date().toISOString();

      groups.push({
        batchId,
        batchName: first?.batchName || `Batch (${ordered.length} PDFs)`,
        createdAt,
        jobs: ordered,
        completedCount,
        processingCount,
        queuedCount,
        failedCount,
        pausedCount,
        totalPages,
        completedPages,
        totalQuestions
      });
    }

    return groups.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [jobs]);

  useEffect(() => {
    if (focusedBatchId && batches.some(b => b.batchId === focusedBatchId)) {
      setSelectedBatchId(focusedBatchId);
      setIsCollapsed(false);
    }
  }, [focusedBatchId, batches]);

  useEffect(() => {
    if (batches.length === 0) {
      setSelectedBatchId(null);
      return;
    }
    if (!selectedBatchId || !batches.some(b => b.batchId === selectedBatchId)) {
      setSelectedBatchId(batches[0].batchId);
    }
  }, [batches, selectedBatchId]);

  if (batches.length === 0) return null;

  const activeBatch = batches.find(b => b.batchId === selectedBatchId) || batches[0];
  const overallPct =
    activeBatch.totalPages > 0
      ? Math.min(100, Math.round((activeBatch.completedPages / activeBatch.totalPages) * 100))
      : activeBatch.jobs.length > 0
      ? Math.round((activeBatch.completedCount / activeBatch.jobs.length) * 100)
      : 0;

  return (
    <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* Batch Dashboard Header */}
      <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Files className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-black text-slate-900 font-['Outfit',sans-serif]">
                Batch: {activeBatch.jobs.length} PDF{activeBatch.jobs.length === 1 ? '' : 's'}
              </h2>
              <span className="text-xs font-semibold text-slate-500 truncate max-w-[260px]">
                {activeBatch.batchName}
              </span>
            </div>
            <div className="text-[11px] font-semibold text-slate-600 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums mt-0.5">
              <span className="text-emerald-700 font-bold">{activeBatch.completedCount} Completed</span>
              {activeBatch.processingCount > 0 && (
                <span className="text-blue-700 font-bold">{activeBatch.processingCount} Processing</span>
              )}
              {activeBatch.queuedCount > 0 && (
                <span className="text-slate-600 font-bold">{activeBatch.queuedCount} Queued</span>
              )}
              {activeBatch.failedCount > 0 && (
                <span className="text-rose-700 font-bold">{activeBatch.failedCount} Failed</span>
              )}
              <span>·</span>
              <span>
                {activeBatch.completedPages}/{activeBatch.totalPages || '?'} pages
              </span>
              <span>·</span>
              <span>{activeBatch.totalQuestions} questions extracted</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {batches.length > 1 && (
            <select
              value={activeBatch.batchId}
              onChange={e => setSelectedBatchId(e.target.value)}
              aria-label="Select batch"
              className="min-h-[36px] bg-white text-slate-800 border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold outline-hidden cursor-pointer"
            >
              {batches.map(b => (
                <option key={b.batchId} value={b.batchId}>
                  {b.batchName} ({b.completedCount}/{b.jobs.length} done)
                </option>
              ))}
            </select>
          )}

          {activeBatch.failedCount > 0 && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={async () => {
                setBusyAction('retry');
                try {
                  await onRetryFailedBatch(activeBatch.batchId);
                } finally {
                  setBusyAction(null);
                }
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{busyAction === 'retry' ? 'Queuing Retry...' : `Retry Failed (${activeBatch.failedCount})`}</span>
            </button>
          )}

          {activeBatch.queuedCount > 0 && activeBatch.processingCount === 0 && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={async () => {
                setBusyAction('start');
                try {
                  await onStartBatchQueue(activeBatch.batchId);
                } finally {
                  setBusyAction(null);
                }
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{busyAction === 'start' ? 'Starting...' : 'Resume Batch Queue'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsCollapsed(prev => !prev)}
            className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer flex items-center justify-center"
            title={isCollapsed ? 'Expand batch dashboard' : 'Collapse batch dashboard'}
          >
            {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Overall Batch Progress Bar */}
      <div className="px-4 py-2 bg-white border-b border-slate-200 flex items-center gap-3">
        <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">Sequential Progress</span>
        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              activeBatch.failedCount > 0 && activeBatch.processingCount === 0 && activeBatch.queuedCount === 0
                ? 'bg-amber-500'
                : activeBatch.completedCount === activeBatch.jobs.length
                ? 'bg-emerald-600'
                : 'bg-blue-600'
            } ${pctToWidthClass(overallPct)}`}
          />
        </div>
        <span className="text-xs font-black text-slate-800 tabular-nums whitespace-nowrap">{overallPct}%</span>
      </div>

      {/* Individual PDF Rows (Separate Independent Jobs) */}
      {!isCollapsed && (
        <div className="divide-y divide-slate-200">
          {activeBatch.jobs.map((job, idx) => {
            const meta = getJobStatusMeta(job);
            const isSelected = job.id === selectedJobId;
            const savedQs =
              typeof job.questionsSaved === 'number' && job.questionsSaved > 0
                ? job.questionsSaved
                : typeof job.totalQuestions === 'number' && job.totalQuestions > 0
                ? job.totalQuestions
                : 0;
            const pagePct =
              job.totalPages > 0
                ? Math.min(100, Math.round((job.completedPages / job.totalPages) * 100))
                : meta.tone === 'completed' || meta.tone === 'published' || meta.tone === 'review'
                ? 100
                : 0;
            const pdfFileLabel = job.originalPdfFileName || job.sourceQuestionPdfName || `${job.testName}.pdf`;
            const isQueued = meta.tone === 'queued';
            const isProcessing = meta.tone === 'processing';
            const isFailed = meta.tone === 'failed';
            const isPaused = meta.tone === 'paused';

            return (
              <div
                key={job.id}
                className={`px-4 py-3 transition flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                  isSelected ? 'bg-blue-50/50' : 'bg-white hover:bg-slate-50/70'
                }`}
              >
                {/* Left: PDF identity & status summary */}
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <span
                    className={`w-6 h-6 rounded-md text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5 tabular-nums ${
                      meta.tone === 'completed' || meta.tone === 'published'
                        ? 'bg-emerald-100 text-emerald-800'
                        : isProcessing
                        ? 'bg-blue-600 text-white'
                        : isFailed
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {job.batchOrder || idx + 1}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-xs font-black text-slate-900 truncate max-w-[260px]" title={pdfFileLabel}>
                        {pdfFileLabel}
                      </span>
                      <span className="text-slate-300">—</span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-md border whitespace-nowrap ${
                          meta.tone === 'completed'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : meta.tone === 'published'
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : meta.tone === 'review'
                            ? 'bg-orange-50 text-orange-800 border-orange-200'
                            : isProcessing
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : isFailed
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {isProcessing && <Loader2 className="w-3 h-3 animate-spin" />}
                        {(meta.tone === 'completed' || meta.tone === 'review') && <CheckCircle2 className="w-3 h-3" />}
                        {meta.tone === 'published' && <Send className="w-3 h-3" />}
                        {isQueued && <Clock className="w-3 h-3" />}
                        {isFailed && <AlertTriangle className="w-3 h-3" />}
                        <span>{meta.label}</span>
                      </span>

                      <span className="text-xs font-bold text-slate-700 tabular-nums whitespace-nowrap">
                        {isQueued
                          ? job.totalPages > 0
                            ? `Waiting to process · ${job.totalPages} pages`
                            : 'Waiting to process'
                          : `${job.completedPages}/${job.totalPages || '?'} pages · ${savedQs} question${savedQs === 1 ? '' : 's'}`}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-semibold text-slate-700 truncate max-w-[240px]">{job.testName}</span>
                      <span>·</span>
                      <span>{job.subject}</span>
                      {job.currentStage && !isQueued && (
                        <>
                          <span>·</span>
                          <span className="text-blue-700 font-semibold truncate max-w-[280px]">{job.currentStage}</span>
                        </>
                      )}
                    </div>

                    {isFailed && job.errorMessage && (
                      <div className="text-[11px] font-semibold text-rose-700 line-clamp-1">
                        {job.errorMessage}
                      </div>
                    )}

                    {/* Individual Progress Bar */}
                    <div className="flex items-center gap-2 pt-0.5 max-w-md">
                      <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${meta.barColor} ${pctToWidthClass(pagePct)}`}
                        />
                      </div>
                      <span className="text-[10.5px] font-bold text-slate-500 tabular-nums w-8 text-right">
                        {isQueued ? '0%' : `${pagePct}%`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right: Independent Job Controls */}
                <div className="flex items-center gap-2 shrink-0 pl-9 lg:pl-0">
                  {isProcessing && (
                    <button
                      type="button"
                      onClick={() => onPauseJob(job.id)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer flex items-center gap-1 whitespace-nowrap"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </button>
                  )}

                  {isFailed && (
                    <button
                      type="button"
                      onClick={() => onRetryJob(job.id)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry PDF</span>
                    </button>
                  )}

                  {isPaused && (
                    <button
                      type="button"
                      onClick={() => onStartResumeJob(job.id)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1 whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Resume</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectJob(job.id)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      isSelected
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-300 bg-white hover:border-blue-500 hover:text-blue-700 text-slate-800'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{isSelected ? 'Viewing Test' : 'Open & Review'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
