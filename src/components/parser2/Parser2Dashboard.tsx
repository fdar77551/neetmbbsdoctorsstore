import React, { useState, useEffect, useRef } from 'react';
import {
  Layers,
  Plus,
  Settings2,
  Play,
  Pause,
  RotateCcw,
  Trash2,
  Send,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  FileText,
  Sparkles,
  Search,
  Filter,
  Crop,
  Terminal,
  Activity,
  ShieldCheck,
  Image as ImageIcon,
  ExternalLink,
  Columns,
  ZoomIn,
  ZoomOut,
  Key,
  Clock,
  RefreshCw,
  Upload,
  X,
  Table as TableIcon,
  Files,
  Eye,
  EyeOff,
  Database
} from 'lucide-react';
import { AdminD1SqlModal, AdminD1SqlModalState } from '../AdminD1SqlModal';
import { buildD1BulkDeleteSql, buildD1CountAndIdsSql, buildD1SingleDeleteSql, computeIdCounts } from '../../lib/d1SqlHelper';
import {
  Parser2Job,
  Parser2JobStatus,
  Parser2Page,
  Parser2Question,
  Parser2Figure,
  Parser2ValidationReport,
  Parser2ProcessingLog,
  Parser2ImagePlacement,
  isPlaceholderOption,
  isPageCompletedStatus
} from '../../services/parser2/types';
import { syncAllMockTestsFromSources, hasSuspiciousMathNotation } from '../../lib/mockTestData';
import { getAdminRequestHeaders } from '../../lib/firebase';
import { Parser2JobCreator } from './Parser2JobCreator';
import { Parser2QuestionCard } from './Parser2QuestionCard';
import { Parser2QuestionEditModal } from './Parser2QuestionEditModal';
import { Parser2CropModal } from './Parser2CropModal';
import { Parser2ValidationModal } from './Parser2ValidationModal';
import { Parser2SettingsModal } from './Parser2SettingsModal';
import { Parser2PublishModal } from './Parser2PublishModal';
import { Parser2AnswerKeyModal } from './Parser2AnswerKeyModal';
import { Parser2ManualImportModal } from './Parser2ManualImportModal';
import { Parser2DiagnosticsPanel } from './Parser2DiagnosticsPanel';
import { Parser2BatchDashboard } from './Parser2BatchDashboard';

const ACTIVE_STATUS_SET = new Set<Parser2JobStatus>([
  'uploaded',
  'queued',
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

const isJobActiveStatus = (status?: Parser2JobStatus) => Boolean(status && ACTIVE_STATUS_SET.has(status));

const JOBS_PER_PAGE = 6;

export const Parser2Dashboard: React.FC = () => {
  // State
  const [jobs, setJobs] = useState<Parser2Job[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<Parser2Job | null>(null);
  const [jobHistoryFilter, setJobHistoryFilter] = useState<'all' | 'queued' | 'active' | 'completed' | 'published' | 'failed'>('all');
  const [jobsPage, setJobsPage] = useState<number>(1);

  const [pages, setPages] = useState<Parser2Page[]>([]);
  const [questions, setQuestions] = useState<Parser2Question[]>([]);
  const [figures, setFigures] = useState<Parser2Figure[]>([]);
  const [logs, setLogs] = useState<Parser2ProcessingLog[]>([]);
  const [validationReport, setValidationReport] = useState<Parser2ValidationReport | null>(null);

  const [activeTab, setActiveTab] = useState<'questions' | 'figures' | 'comparison' | 'validation' | 'logs' | 'diagnostics'>('questions');
  const [questionFilter, setQuestionFilter] = useState<'all' | 'verified' | 'needs_review' | 'missing_options' | 'missing_table' | 'missing_figure' | 'symbol_review' | 'missing_answer' | 'has_figure' | 'has_table' | 'low_confidence'>('all');
  const [isBulkVerifying, setIsBulkVerifying] = useState(false);
  const [isRepairingPublication, setIsRepairingPublication] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedComparisonPage, setSelectedComparisonPage] = useState<number>(4);
  const [comparisonZoom, setComparisonZoom] = useState<number>(1);

  // Modals
  const [isCreatorOpen, setIsCreatorOpen] = useState(false);
  const [creatorInitialMode, setCreatorInitialMode] = useState<'single' | 'batch'>('single');
  const [focusedBatchId, setFocusedBatchId] = useState<string | null>(null);
  const [isManualImportOpen, setIsManualImportOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isValidationModalOpen, setIsValidationModalOpen] = useState(false);
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [isAnswerKeyModalOpen, setIsAnswerKeyModalOpen] = useState(false);

  const [editingQuestion, setEditingQuestion] = useState<Parser2Question | null>(null);
  const [copyFromPageMode, setCopyFromPageMode] = useState(false);
  const [recroppingQuestion, setRecroppingQuestion] = useState<Parser2Question | null>(null);
  const [recropTargetOption, setRecropTargetOption] = useState<'A' | 'B' | 'C' | 'D' | undefined>(undefined);
  const [recropInitialPlacement, setRecropInitialPlacement] = useState<Parser2ImagePlacement | undefined>(undefined);
  const [reExtractPreview, setReExtractPreview] = useState<{
    questionId: string;
    mode: 'options' | 'question' | 'both';
    before: Parser2Question;
    after: Parser2Question;
    changesSummary: string[];
    wasManuallyEdited: boolean;
    wasVerified: boolean;
    message: string;
  } | null>(null);
  const [isAcceptingReExtract, setIsAcceptingReExtract] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isLoadingJobData, setIsLoadingJobData] = useState(false);
  const [jobDetailError, setJobDetailError] = useState<string | null>(null);
  const [deleteConfirmJobId, setDeleteConfirmJobId] = useState<string | null>(null);
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);
  const [togglingHideJobId, setTogglingHideJobId] = useState<string | null>(null);
  const [d1SqlModal, setD1SqlModal] = useState<AdminD1SqlModalState | null>(null);

  const logEndRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const jobLoadSeqRef = useRef<number>(0);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Resilient JSON fetcher: sends admin headers, disables stale browser cache,
  // and retries briefly on transient HTML wake-up (200 text/html) or 502/503/504 responses.
  const fetchParserJson = async (url: string, maxRetries = 2): Promise<{ ok: boolean; status: number; data: any; error?: string }> => {
    let lastError = 'Parser API did not return valid JSON.';
    let lastStatus = 0;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetch(url, {
          headers: getAdminRequestHeaders(),
          cache: 'no-store',
          credentials: 'same-origin'
        });
        lastStatus = res.status;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        const isJson = ct.includes('application/json');

        if (isJson) {
          const parsed = await res.json();
          if (res.ok) {
            return { ok: true, status: res.status, data: parsed };
          }
          lastError = parsed?.error || `Parser API error (HTTP ${res.status}).`;
          if (res.status < 500 || attempt === maxRetries) {
            return { ok: false, status: res.status, data: parsed, error: lastError };
          }
        } else {
          lastError = `Parser API returned non-JSON response (${res.status}). The backend may be restarting — retrying...`;
          if (attempt === maxRetries) {
            return {
              ok: false,
              status: res.status,
              data: null,
              error: `Parser API returned non-JSON response (${res.status}). Click Retry Sync to reload.`
            };
          }
        }
      } catch (err: any) {
        lastError = `Cannot reach Parser backend: ${err?.message || 'Network error'}`;
        if (attempt === maxRetries) {
          return { ok: false, status: lastStatus, data: null, error: lastError };
        }
      }

      await new Promise(resolve => setTimeout(resolve, 800 * (attempt + 1)));
    }

    return { ok: false, status: lastStatus, data: null, error: lastError };
  };

  // 1. Fetch all jobs (always sorted newest-first from backend)
  const fetchJobs = async (alsoReloadSelected = false) => {
    const result = await fetchParserJson('/api/parser2/jobs', 2);
    if (!result.ok) {
      setApiError(result.error || `Failed to fetch parsing jobs (HTTP ${result.status}).`);
      return;
    }

    const data = result.data;
    if (data?.success && Array.isArray(data.jobs)) {
      const hadError = Boolean(apiError);
      setApiError(null);
      setJobs(data.jobs);

      let nextSelectedId = selectedJobId;
      if (!nextSelectedId || !data.jobs.some((j: Parser2Job) => j.id === nextSelectedId)) {
        nextSelectedId = data.jobs.length > 0 ? data.jobs[0].id : null;
        setSelectedJobId(nextSelectedId);
      }

      if (nextSelectedId) {
        const matched = data.jobs.find((j: Parser2Job) => j.id === nextSelectedId) || null;
        if (matched) {
          setSelectedJob(prev => (prev && prev.id === matched.id ? { ...prev, ...matched } : matched));
        }
        if (alsoReloadSelected || hadError || jobDetailError) {
          loadSelectedJobWorkspace(nextSelectedId, { silent: false });
        }
      } else {
        setSelectedJob(null);
      }
    } else {
      setApiError(data?.error || 'Parser API returned unsuccessful response.');
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  // Poll job list quickly whenever any job is active, otherwise every 15s (stable boolean dep)
  const hasActiveJob = jobs.some(j => isJobActiveStatus(j.status));
  useEffect(() => {
    const timer = setInterval(() => {
      fetchJobs(false);
    }, hasActiveJob ? 3500 : 15000);
    return () => clearInterval(timer);
  }, [hasActiveJob]);

  // 2. Fetch active job details
  const fetchJobDetails = async (jobId: string, seq?: number) => {
    const result = await fetchParserJson(`/api/parser2/jobs/${encodeURIComponent(jobId)}`, 2);
    if (seq !== undefined && seq !== jobLoadSeqRef.current) return false;
    if (!result.ok) {
      setJobDetailError(result.error || 'Failed to load test details.');
      return false;
    }
    const data = result.data;
    if (data?.success && data.job) {
      setJobDetailError(null);
      setSelectedJob(data.job);
      setPages(data.pages || []);
      setLogs(data.logs || []);
      if (data.validationReport) setValidationReport(data.validationReport);
      else setValidationReport(null);
      return true;
    }
    setJobDetailError(data?.error || 'Test details could not be loaded.');
    return false;
  };

  // 3. Fetch questions & figures for selected job
  const fetchJobQuestionsAndFigures = async (jobId: string, seq?: number) => {
    const [qRes, figRes] = await Promise.all([
      fetchParserJson(`/api/parser2/jobs/${encodeURIComponent(jobId)}/questions`, 2),
      fetchParserJson(`/api/parser2/jobs/${encodeURIComponent(jobId)}/figures`, 2)
    ]);
    if (seq !== undefined && seq !== jobLoadSeqRef.current) return false;

    if (!qRes.ok) {
      setJobDetailError(qRes.error || 'Failed to load extracted questions for this test.');
      return false;
    }

    if (qRes.data?.success && Array.isArray(qRes.data.questions)) {
      setQuestions(qRes.data.questions);
      setJobDetailError(null);
    }
    if (figRes.ok && figRes.data?.success && Array.isArray(figRes.data.figures)) {
      setFigures(figRes.data.figures);
    }
    return true;
  };

  const loadSelectedJobWorkspace = async (jobId: string, opts?: { silent?: boolean }) => {
    const seq = ++jobLoadSeqRef.current;
    if (!opts?.silent) {
      setIsLoadingJobData(true);
      setJobDetailError(null);
    }
    try {
      await Promise.all([
        fetchJobDetails(jobId, seq),
        fetchJobQuestionsAndFigures(jobId, seq)
      ]);
    } finally {
      if (seq === jobLoadSeqRef.current && !opts?.silent) {
        setIsLoadingJobData(false);
      }
    }
  };

  const handleSelectJob = (jobId: string, scrollIntoView = true) => {
    const cachedJob = jobs.find(j => j.id === jobId) || null;
    if (jobId !== selectedJobId) {
      setQuestions([]);
      setFigures([]);
      setPages([]);
      setLogs([]);
      setValidationReport(null);
      setJobDetailError(null);
    }
    if (cachedJob) {
      setSelectedJob(cachedJob);
    }
    setSelectedJobId(jobId);
    if (jobId === selectedJobId) {
      loadSelectedJobWorkspace(jobId, { silent: false });
    }
    if (scrollIntoView) {
      setTimeout(() => {
        workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  useEffect(() => {
    if (!selectedJobId) return;

    const cachedJob = jobs.find(j => j.id === selectedJobId);
    if (cachedJob && (!selectedJob || selectedJob.id !== selectedJobId)) {
      setSelectedJob(cachedJob);
    }

    loadSelectedJobWorkspace(selectedJobId, { silent: false });

    const active = isJobActiveStatus(selectedJob?.status || cachedJob?.status);
    if (!active) return;

    const interval = setInterval(() => {
      loadSelectedJobWorkspace(selectedJobId, { silent: true });
    }, 2500);

    return () => clearInterval(interval);
  }, [selectedJobId, selectedJob?.status]);

  // Scroll logs to bottom on update
  useEffect(() => {
    if (activeTab === 'logs' && logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs.length, activeTab]);

  // Pipeline Actions
  const handleStartResume = async (targetJobId?: string) => {
    const id = targetJobId || selectedJobId;
    if (!id) return;
    try {
      const res = await fetch(`/api/parser2/jobs/${id}/start`, {
        method: 'POST',
        headers: getAdminRequestHeaders()
      });
      const data = await res.json();
      if (data.success) {
        triggerToast('Background extraction started / resumed.');
        fetchJobs();
        fetchJobDetails(id);
      } else {
        triggerToast('Start failed: ' + (data.error || `HTTP ${res.status}`));
      }
    } catch (e: any) {
      triggerToast('Error starting pipeline: ' + e.message);
    }
  };

  const handlePause = async (targetJobId?: string) => {
    const id = targetJobId || selectedJobId;
    if (!id) return;
    try {
      const res = await fetch(`/api/parser2/jobs/${id}/pause`, {
        method: 'POST',
        headers: getAdminRequestHeaders()
      });
      const data = await res.json();
      if (data.success) {
        triggerToast('Pipeline paused safely at checkpoint.');
        fetchJobs();
        fetchJobDetails(id);
      }
    } catch (e: any) {
      triggerToast('Error pausing pipeline: ' + e.message);
    }
  };

  const handleRetryFailed = async (targetJobId?: string) => {
    const id = targetJobId || selectedJobId;
    if (!id) return;
    try {
      const res = await fetch(`/api/parser2/jobs/${id}/retry-stage`, {
        method: 'POST',
        headers: getAdminRequestHeaders()
      });
      const data = await res.json();
      if (data.success) {
        triggerToast(data.message || 'Retrying failed stage with fresh extraction...');
        fetchJobs();
        fetchJobDetails(id);
      } else {
        triggerToast('Retry failed: ' + (data.error || `HTTP ${res.status}`));
      }
    } catch (e: any) {
      triggerToast('Error retrying failed stage: ' + e.message);
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      const res = await fetch(`/api/parser2/jobs/${jobId}`, {
        method: 'DELETE',
        headers: getAdminRequestHeaders()
      });
      const data = await res.json();
      if (data.success) {
        triggerToast('Job deleted.');
        setDeleteConfirmJobId(null);
        const remaining = jobs.filter(j => j.id !== jobId);
        setJobs(remaining);
        if (selectedJobId === jobId) {
          setSelectedJobId(remaining.length > 0 ? remaining[0].id : null);
          if (remaining.length === 0) setSelectedJob(null);
        }
      } else {
        triggerToast('Delete failed: ' + (data.error || `HTTP ${res.status}`));
      }
    } catch (e: any) {
      triggerToast('Error deleting job: ' + e.message);
    }
  };

  const isJobHidden = (j: Parser2Job): boolean => j.isHidden === true || j.visibility === 'hidden';

  const handleToggleHideJob = async (job: Parser2Job) => {
    const nextHidden = !isJobHidden(job);
    setTogglingHideJobId(job.id);
    try {
      const res = await fetch(`/api/parser2/jobs/${encodeURIComponent(job.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...getAdminRequestHeaders()
        },
        body: JSON.stringify({
          isHidden: nextHidden,
          visibility: nextHidden ? 'hidden' : 'public'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        const updated = data.job || {
          ...job,
          isHidden: nextHidden,
          visibility: nextHidden ? 'hidden' : 'public'
        };
        setJobs(prev => prev.map(j => (j.id === job.id ? { ...j, ...updated } : j)));
        if (selectedJob?.id === job.id) {
          setSelectedJob({ ...selectedJob, ...updated });
        }
        triggerToast(
          nextHidden
            ? `"${job.testName}" marked Hidden (safe in database).`
            : `"${job.testName}" is now Visible.`
        );
      } else {
        triggerToast(`Failed to update visibility: ${data.error || `HTTP ${res.status}`}`);
      }
    } catch (e: any) {
      triggerToast('Error updating job visibility: ' + e.message);
    } finally {
      setTogglingHideJobId(null);
    }
  };

  const toggleJobSelection = (jobId: string) => {
    setSelectedJobIds(prev =>
      prev.includes(jobId) ? prev.filter(id => id !== jobId) : [...prev, jobId]
    );
  };

  const handleOpenJobDeleteSql = (job: Parser2Job) => {
    setD1SqlModal({
      title: 'D1 Delete SQL (Single Parser Job)',
      subtitle: job.testName,
      countLabel: `ID: ${job.id}`,
      sql: buildD1SingleDeleteSql('parser2_jobs', job.id),
      dangerNote: 'Running this query in Cloudflare D1 Console permanently deletes this job row from parser2_jobs.'
    });
  };

  const handleOpenBulkJobDeleteSql = () => {
    const validIds = selectedJobIds.filter(id => jobs.some(j => j.id === id));
    if (validIds.length === 0) return;
    setD1SqlModal({
      title: `D1 Bulk Delete SQL (${validIds.length} Parser Job${validIds.length > 1 ? 's' : ''})`,
      subtitle: 'Selected parser jobs ready for Cloudflare D1 Console',
      countLabel: `${validIds.length} ID${validIds.length > 1 ? 's' : ''} selected`,
      sql: buildD1BulkDeleteSql('parser2_jobs', validIds),
      dangerNote: 'Review the selected IDs carefully before executing this DELETE query in Cloudflare D1.'
    });
  };

  const handleOpenJobCountsSql = () => {
    const counts = computeIdCounts(jobs);
    setD1SqlModal({
      title: 'D1 Parser Jobs Count & IDs Query',
      subtitle: `Current view: ${counts.totalCount} jobs • ${counts.uniqueIdCount} unique IDs`,
      countLabel: `Jobs: ${counts.totalCount} | Unique IDs: ${counts.uniqueIdCount}`,
      sql: buildD1CountAndIdsSql('parser2_jobs')
    });
  };

  const handleStartBatchQueue = async (batchId: string) => {
    try {
      const res = await fetch(`/api/parser2/batches/${encodeURIComponent(batchId)}/start`, {
        method: 'POST',
        headers: getAdminRequestHeaders()
      });
      const data = await res.json();
      if (data.success) {
        triggerToast(data.message || 'Sequential batch queue resumed.');
        await fetchJobs();
      } else {
        triggerToast('Batch start failed: ' + (data.error || `HTTP ${res.status}`));
      }
    } catch (e: any) {
      triggerToast('Error starting batch queue: ' + e.message);
    }
  };

  const handleRetryFailedBatch = async (batchId: string) => {
    try {
      const res = await fetch(`/api/parser2/batches/${encodeURIComponent(batchId)}/retry-failed`, {
        method: 'POST',
        headers: getAdminRequestHeaders()
      });
      const data = await res.json();
      if (data.success) {
        triggerToast(data.message || 'Failed PDFs queued for sequential retry.');
        await fetchJobs();
      } else {
        triggerToast('Batch retry failed: ' + (data.error || `HTTP ${res.status}`));
      }
    } catch (e: any) {
      triggerToast('Error retrying failed batch PDFs: ' + e.message);
    }
  };


  const handleApproveQuestion = async (qId: string) => {
    if (!selectedJobId) return;
    try {
      const res = await fetch(`/api/parser2/jobs/${selectedJobId}/questions/${qId}`, {
        method: 'PUT',
        headers: getAdminRequestHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ verificationStatus: 'verified', reviewRequired: false, reviewNotes: '' })
      });
      const data = await res.json();
      if (data.success && data.question) {
        setQuestions(prev => prev.map(q => (q.id === qId ? data.question : q)));
        triggerToast('Question marked as verified!');
        fetchJobDetails(selectedJobId);
      } else {
        triggerToast(data.error || 'Cannot verify incomplete question.');
      }
    } catch (e: any) {
      triggerToast('Error approving question: ' + e.message);
    }
  };

  const handleAutoRecrop = async (qId: string, targetOption?: 'A' | 'B' | 'C' | 'D') => {
    if (!selectedJobId) return;
    try {
      const res = await fetch(`/api/parser2/jobs/${selectedJobId}/questions/${qId}/auto-recrop`, {
        method: 'POST',
        headers: getAdminRequestHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ targetOption })
      });
      const data = await res.json();
      if (data.success && data.question) {
        setQuestions(prev => prev.map(q => (q.id === qId ? data.question : q)));
        triggerToast(data.message || 'AI auto-locate completed.');
        fetchJobQuestionsAndFigures(selectedJobId);
        fetchJobDetails(selectedJobId);
      } else {
        triggerToast('AI auto-locate notice: ' + (data.error || 'Could not isolate figure cleanly.'));
      }
    } catch (e: any) {
      triggerToast('AI auto-locate error: ' + e.message);
    }
  };

  const handleDeleteQuestion = async (qId: string) => {
    if (!selectedJobId) return;
    try {
      const res = await fetch(`/api/parser2/jobs/${selectedJobId}/questions/${qId}`, {
        method: 'PUT',
        headers: getAdminRequestHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ isDeleted: true })
      });
      const data = await res.json();
      if (data.success) {
        setQuestions(prev => prev.filter(q => q.id !== qId));
        triggerToast('Question deleted.');
        fetchJobDetails(selectedJobId);
      }
    } catch (e: any) {
      triggerToast('Error deleting question: ' + e.message);
    }
  };

  const handleRemoveFigure = async (qId: string) => {
    if (!selectedJobId) return;
    try {
      const res = await fetch(`/api/parser2/jobs/${selectedJobId}/questions/${qId}`, {
        method: 'PUT',
        headers: getAdminRequestHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          figureUrl: null,
          figures: [],
          figureAssetIds: [],
          reviewNotes: 'Figure removed by reviewer.'
        })
      });
      const data = await res.json();
      if (data.success && data.question) {
        setQuestions(prev => prev.map(q => (q.id === qId ? data.question : q)));
        triggerToast(`Figure removed from Question ${data.question.questionNumber}.`);
        fetchJobDetails(selectedJobId);
      }
    } catch (e: any) {
      triggerToast('Error removing figure: ' + e.message);
    }
  };

  const handleRemoveOptionFigure = async (qId: string, optionLabel: 'A' | 'B' | 'C' | 'D') => {
    if (!selectedJobId) return;
    try {
      const res = await fetch(`/api/parser2/jobs/${selectedJobId}/questions/${qId}/options/${optionLabel}/figure`, {
        method: 'DELETE',
        headers: getAdminRequestHeaders()
      });
      const data = await res.json();
      if (data.success && data.question) {
        setQuestions(prev => prev.map(q => (q.id === qId ? data.question : q)));
        triggerToast(data.message || `Removed image from Option (${optionLabel}).`);
        fetchJobDetails(selectedJobId);
      } else {
        triggerToast(data.error || `Failed to remove Option (${optionLabel}) image.`);
      }
    } catch (e: any) {
      triggerToast('Error removing option image: ' + e.message);
    }
  };

  const handleReExtractQuestion = async (qId: string, mode: 'options' | 'question' | 'both') => {
    if (!selectedJobId) return;
    try {
      const res = await fetch(`/api/parser2/jobs/${selectedJobId}/questions/${qId}/re-extract`, {
        method: 'POST',
        headers: getAdminRequestHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ mode, previewOnly: true })
      });
      const data = await res.json();
      if (data.success && data.preview?.before && data.preview?.after) {
        setReExtractPreview({
          questionId: qId,
          mode,
          before: data.preview.before,
          after: data.preview.after,
          changesSummary: Array.isArray(data.preview.changesSummary) ? data.preview.changesSummary : [],
          wasManuallyEdited: Boolean(data.preview.wasManuallyEdited),
          wasVerified: Boolean(data.preview.wasVerified),
          message: data.message || 'Preview generated from original PDF page.'
        });
      } else if (data.success && data.question) {
        setQuestions(prev => prev.map(q => (q.id === qId ? data.question : q)));
        triggerToast(data.message || 'Re-extraction complete.');
        fetchJobQuestionsAndFigures(selectedJobId);
        fetchJobDetails(selectedJobId);
      } else {
        triggerToast(data.error || 'Re-extraction could not update this question.');
      }
    } catch (e: any) {
      triggerToast('Re-extraction error: ' + e.message);
    }
  };

  const handleConfirmReExtractPreview = async () => {
    if (!selectedJobId || !reExtractPreview || isAcceptingReExtract) return;
    setIsAcceptingReExtract(true);
    try {
      const { questionId, after } = reExtractPreview;
      const res = await fetch(`/api/parser2/jobs/${selectedJobId}/questions/${questionId}`, {
        method: 'PUT',
        headers: getAdminRequestHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          questionText: after.questionText,
          options: after.options,
          optionFigures: after.optionFigures,
          figureUrl: after.figureUrl ?? null,
          figures: after.figures,
          imageAttachments: after.imageAttachments,
          hasDiagram: after.hasDiagram,
          questionType: after.questionType,
          structuredTable: after.structuredTable ?? null,
          matchTable: after.matchTable ?? null,
          verificationStatus: after.verificationStatus,
          reviewRequired: after.reviewRequired,
          reviewNotes: after.reviewNotes,
          confidenceScore: after.confidenceScore,
          componentValidation: after.componentValidation
        })
      });
      const data = await res.json();
      if (data.success && data.question) {
        setQuestions(prev => prev.map(q => (q.id === questionId ? data.question : q)));
        setReExtractPreview(null);
        triggerToast(`Saved re-extracted updates for Question ${data.question.questionNumber}!`);
        fetchJobQuestionsAndFigures(selectedJobId);
        fetchJobDetails(selectedJobId);
      } else {
        triggerToast(data.error || 'Failed to save re-extracted update.');
      }
    } catch (e: any) {
      triggerToast('Error saving re-extracted update: ' + e.message);
    } finally {
      setIsAcceptingReExtract(false);
    }
  };

  const handleRejectQuestion = async (qId: string) => {
    if (!selectedJobId) return;
    try {
      const res = await fetch(`/api/parser2/jobs/${selectedJobId}/questions/${qId}`, {
        method: 'PUT',
        headers: getAdminRequestHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          verificationStatus: 'failed',
          reviewRequired: true,
          reviewNotes: 'Rejected by Admin during review; excluded from publishing until fixed.'
        })
      });
      const data = await res.json();
      if (data.success && data.question) {
        setQuestions(prev => prev.map(q => (q.id === qId ? data.question : q)));
        triggerToast(`Question ${data.question.questionNumber} flagged as Rejected.`);
        fetchJobDetails(selectedJobId);
      } else {
        triggerToast(data.error || 'Failed to reject question.');
      }
    } catch (e: any) {
      triggerToast('Error rejecting question: ' + e.message);
    }
  };

  const handleQuickUploadImage = async (
    qId: string,
    file: File,
    opts?: { placement?: Parser2ImagePlacement; targetOption?: 'A' | 'B' | 'C' | 'D' }
  ) => {
    if (!selectedJobId) return;
    try {
      const formData = new FormData();
      formData.append('figureFile', file);
      if (opts?.placement) formData.append('placement', opts.placement);
      if (opts?.targetOption) formData.append('targetOption', opts.targetOption);
      const res = await fetch(`/api/parser2/jobs/${selectedJobId}/questions/${qId}/upload-figure`, {
        method: 'POST',
        headers: getAdminRequestHeaders(),
        body: formData
      });
      const data = await res.json();
      if (data.success && data.question) {
        setQuestions(prev => prev.map(q => (q.id === qId ? data.question : q)));
        const targetLabel = opts?.targetOption ? `Option (${opts.targetOption}) of ` : '';
        triggerToast(data.message || `Uploaded image to ${targetLabel}Question ${data.question.questionNumber}!`);
        fetchJobQuestionsAndFigures(selectedJobId);
        fetchJobDetails(selectedJobId);
      } else {
        triggerToast(data.error || 'Image upload failed.');
      }
    } catch (e: any) {
      triggerToast('Error uploading image: ' + e.message);
    }
  };

  const handleBulkVerifyEligible = async () => {
    if (!selectedJobId) return;
    setIsBulkVerifying(true);
    try {
      const res = await fetch(`/api/parser2/jobs/${selectedJobId}/questions/bulk-verify`, {
        method: 'POST',
        headers: getAdminRequestHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (data.success) {
        triggerToast(data.message || `Verified ${data.verifiedCount} questions.`);
        await fetchJobQuestionsAndFigures(selectedJobId);
        await fetchJobDetails(selectedJobId);
      } else {
        triggerToast(`Bulk verify failed: ${data.error}`);
      }
    } catch (e: any) {
      triggerToast(`Bulk verify error: ${e.message}`);
    } finally {
      setIsBulkVerifying(false);
    }
  };

  const handleRepairPublication = async (jobId: string) => {
    if (!jobId || isRepairingPublication) return;
    setIsRepairingPublication(true);
    try {
      const res = await fetch(`/api/parser2/jobs/${jobId}/repair-publication`, {
        method: 'POST',
        headers: getAdminRequestHeaders()
      });
      const data = await res.json();
      if (data.success) {
        await syncAllMockTestsFromSources().catch(() => []);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('neetmbbs_mock_tests_updated', { detail: { fromServer: true } }));
          window.dispatchEvent(new Event('neetmbbs_test_categories_updated'));
        }
        triggerToast(data.message || `Publication synced (${data.testId})`);
        fetchJobs();
        fetchJobDetails(jobId);
      } else {
        triggerToast(`Publication sync failed: ${data.error || 'Unknown error'}`);
      }
    } catch (e: any) {
      triggerToast(`Publication sync error: ${e.message}`);
    } finally {
      setIsRepairingPublication(false);
    }
  };

  const getConfidencePct = (q: Parser2Question) =>
    q.confidenceScore == null ? 100 : q.confidenceScore <= 1 ? q.confidenceScore * 100 : q.confidenceScore;

  const hasMissingOptsFn = (q: Parser2Question) =>
    !q.options ||
    q.options.length < 4 ||
    q.options.some(o => {
      const hasImg = Boolean(o.imageUrl || q.optionFigures?.[o.label]);
      if (hasImg) return false;
      const val = (o.value || o.text || '').trim();
      return !val || isPlaceholderOption(val) || /^\[Figure\s+[A-D]\]$/i.test(val);
    });

  const hasMatchTableFn = (q: Parser2Question) =>
    Boolean(
      (q.matchTable && q.matchTable.rows && q.matchTable.rows.length > 0) ||
        (q.structuredTable && q.structuredTable.rows && q.structuredTable.rows.length > 0) ||
        (q.questionText && (q.questionText.includes('Column I') || q.questionText.includes('List-I') || q.questionText.includes('Match the')))
    );

  const hasSymbolReviewFn = (q: Parser2Question) => {
    if (q.adminOverride && q.verificationStatus === 'verified') return false;
    if (q.verificationStatus === 'symbol_review') return true;
    return (
      hasSuspiciousMathNotation(q.questionText).suspect ||
      (q.options || []).some(o => hasSuspiciousMathNotation(o.value || o.text || '').suspect)
    );
  };

  // Filter counts (Admin Override counts cleanly as verified)
  const verifiedCount = questions.filter(
    q => q.verificationStatus === 'verified' && !q.reviewRequired && (q.adminOverride || (!hasMissingOptsFn(q) && !hasSymbolReviewFn(q)))
  ).length;
  const needsReviewCount = questions.filter(
    q =>
      !(q.adminOverride && q.verificationStatus === 'verified') &&
      (q.reviewRequired ||
        q.verificationStatus === 'needs_review' ||
        q.verificationStatus === 'missing_figure' ||
        q.verificationStatus === 'options_incomplete' ||
        q.verificationStatus === 'table_incomplete' ||
        q.verificationStatus === 'text_incomplete' ||
        q.verificationStatus === 'symbol_review' ||
        q.verificationStatus === 'figure_mismatch' ||
        hasMissingOptsFn(q) ||
        hasSymbolReviewFn(q) ||
        getConfidencePct(q) < 80)
  ).length;
  const missingOptionsCount = questions.filter(q => !(q.adminOverride && q.verificationStatus === 'verified') && (hasMissingOptsFn(q) || q.verificationStatus === 'options_incomplete')).length;
  const missingTableCount = questions.filter(q => !(q.adminOverride && q.verificationStatus === 'verified') && q.verificationStatus === 'table_incomplete').length;
  const missingFigureCount = questions.filter(q => !(q.adminOverride && q.verificationStatus === 'verified') && (q.verificationStatus === 'missing_figure' || q.verificationStatus === 'figure_mismatch')).length;
  const symbolReviewCount = questions.filter(hasSymbolReviewFn).length;
  const missingAnswerCount = questions.filter(q => !q.correctAnswer || q.answerStatus === 'answer_missing').length;
  const figuresCount = questions.filter(q => Boolean(q.figureUrl || (q.optionFigures && Object.keys(q.optionFigures).length > 0) || (q.figures && q.figures.length > 0))).length;
  const tablesCount = questions.filter(hasMatchTableFn).length;
  const lowConfidenceCount = questions.filter(q => getConfidencePct(q) < 80).length;

  const filteredQuestions = questions.filter(q => {
    const isOverriddenVerified = Boolean(q.adminOverride && q.verificationStatus === 'verified');
    const hasMissingOption = !isOverriddenVerified && (hasMissingOptsFn(q) || q.verificationStatus === 'options_incomplete');
    const hasMissingTable = !isOverriddenVerified && q.verificationStatus === 'table_incomplete';
    const hasMissingFig = !isOverriddenVerified && (q.verificationStatus === 'missing_figure' || q.verificationStatus === 'figure_mismatch');
    const hasSymReview = hasSymbolReviewFn(q);
    const hasMissingAns = !q.correctAnswer || q.answerStatus === 'answer_missing';
    const hasFig = Boolean(q.figureUrl || (q.optionFigures && Object.keys(q.optionFigures).length > 0) || (q.figures && q.figures.length > 0));
    const hasTable = hasMatchTableFn(q);
    const isLowConfidence = getConfidencePct(q) < 80;

    if (questionFilter === 'verified' && (q.verificationStatus !== 'verified' || q.reviewRequired || (!isOverriddenVerified && (hasMissingOption || hasMissingTable || hasSymReview)))) return false;
    if (
      questionFilter === 'needs_review' &&
      (isOverriddenVerified ||
        (!q.reviewRequired &&
          q.verificationStatus !== 'needs_review' &&
          !hasMissingOption &&
          !hasMissingTable &&
          !hasMissingFig &&
          !hasSymReview &&
          q.verificationStatus !== 'text_incomplete' &&
          !isLowConfidence))
    ) return false;
    if (questionFilter === 'missing_options' && !hasMissingOption) return false;
    if (questionFilter === 'missing_table' && !hasMissingTable) return false;
    if (questionFilter === 'missing_figure' && !hasMissingFig) return false;
    if (questionFilter === 'symbol_review' && !hasSymReview) return false;
    if (questionFilter === 'missing_answer' && !hasMissingAns) return false;
    if (questionFilter === 'has_figure' && !hasFig) return false;
    if (questionFilter === 'has_table' && !hasTable) return false;
    if (questionFilter === 'low_confidence' && !isLowConfidence) return false;

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const matchText = q.questionText.toLowerCase().includes(query);
      const matchNum = String(q.questionNumber).includes(query);
      const matchOpts = q.options?.some(o => (o.value || o.text || '').toLowerCase().includes(query));
      if (!matchText && !matchNum && !matchOpts) return false;
    }

    return true;
  });

  // Job history filtering & pagination
  const filteredJobs = jobs.filter(j => {
    if (jobHistoryFilter === 'queued') return j.status === 'queued' || j.status === 'uploaded';
    if (jobHistoryFilter === 'active') return (isJobActiveStatus(j.status) && j.status !== 'queued' && j.status !== 'uploaded') || j.status === 'paused';
    if (jobHistoryFilter === 'completed') return j.status === 'completed' || j.status === 'review_required';
    if (jobHistoryFilter === 'published') return j.status === 'published' || Boolean(j.publishedTestId);
    if (jobHistoryFilter === 'failed') return j.status === 'failed' || j.status === 'stalled' || j.status === 'dead_letter';
    return true;
  });

  const totalJobPages = Math.max(1, Math.ceil(filteredJobs.length / JOBS_PER_PAGE));
  const safeJobsPage = Math.min(jobsPage, totalJobPages);
  const paginatedJobs = filteredJobs.slice((safeJobsPage - 1) * JOBS_PER_PAGE, safeJobsPage * JOBS_PER_PAGE);

  const reconciliation = validationReport?.reconciliation || selectedJob?.reconciliation;
  const qualityBreakdown = validationReport?.qualityBreakdown || selectedJob?.qualityBreakdown;

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in-50 duration-200">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-20 sm:bottom-6 right-4 z-50 bg-slate-900 text-white text-xs font-bold px-4 py-3 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Hero Header */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white border border-slate-800 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center font-black shadow-lg shadow-blue-500/20 text-white shrink-0">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black font-['Outfit',sans-serif] tracking-tight">
                  NCERTify AI Parser 4.0
                </h1>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30">
                  Durable Queue + Stall Watchdog + Multimodal
                </span>
              </div>
              <p className="text-xs text-slate-300 font-medium mt-0.5">
                PDF extraction · Copy-Paste/MD/DOCX import · 14-slot media &amp; visual tables · Self-diagnostics
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fetchJobs(true)}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
              title="Refresh Job Queue"
            >
              <RefreshCw className="w-4 h-4 text-blue-400" />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
            >
              <Settings2 className="w-4 h-4 text-blue-400" />
              <span className="whitespace-nowrap">Settings</span>
            </button>

            <button
              type="button"
              onClick={() => setIsManualImportOpen(true)}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-md shadow-emerald-600/25 transition cursor-pointer flex items-center gap-1.5"
            >
              <Upload className="w-4 h-4" />
              <span className="whitespace-nowrap">Import Text / MD / File</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCreatorInitialMode('batch');
                setIsCreatorOpen(true);
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black shadow-md shadow-indigo-600/25 transition cursor-pointer flex items-center gap-1.5"
            >
              <Files className="w-4 h-4" />
              <span className="whitespace-nowrap">Batch Upload (2–3 PDFs)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCreatorInitialMode('single');
                setIsCreatorOpen(true);
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black shadow-md shadow-blue-600/30 transition cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span className="whitespace-nowrap">New Parsing Job</span>
            </button>
          </div>
        </div>
      </div>

      {/* Backend API Sync Error Banner (no silent failures) */}
      {apiError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 flex flex-wrap items-center justify-between gap-2 text-xs font-bold shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="truncate sm:whitespace-normal">{apiError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchJobs(true)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer shrink-0"
          >
            Retry Sync
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* BATCH PROGRESS DASHBOARD (SEQUENTIAL MULTI-PDF QUEUE) */}
      {/* ================================================================= */}
      <Parser2BatchDashboard
        jobs={jobs}
        selectedJobId={selectedJobId}
        focusedBatchId={focusedBatchId}
        onSelectJob={jobId => handleSelectJob(jobId, true)}
        onStartResumeJob={jobId => handleStartResume(jobId)}
        onPauseJob={jobId => handlePause(jobId)}
        onRetryJob={jobId => handleRetryFailed(jobId)}
        onStartBatchQueue={handleStartBatchQueue}
        onRetryFailedBatch={handleRetryFailedBatch}
      />

      {/* ================================================================= */}
      {/* PERSISTENT JOB HISTORY & BACKGROUND QUEUE PANEL (NEWEST FIRST) */}
      {/* ================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-black text-slate-900 font-['Outfit',sans-serif]">
              Persistent Parsing Job History ({jobs.length})
            </h2>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
            {(
              [
                { id: 'all', label: `All (${jobs.length})` },
                { id: 'queued', label: `Queued (${jobs.filter(j => j.status === 'queued' || j.status === 'uploaded').length})` },
                { id: 'active', label: `Active (${jobs.filter(j => (isJobActiveStatus(j.status) && j.status !== 'queued' && j.status !== 'uploaded') || j.status === 'paused').length})` },
                { id: 'completed', label: `Completed / Review (${jobs.filter(j => j.status === 'completed' || j.status === 'review_required').length})` },
                { id: 'published', label: `Published (${jobs.filter(j => j.status === 'published' || Boolean(j.publishedTestId)).length})` },
                { id: 'failed', label: `Failed / Stalled (${jobs.filter(j => j.status === 'failed' || j.status === 'stalled' || j.status === 'dead_letter').length})` }
              ] as const
            ).map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setJobHistoryFilter(f.id);
                  setJobsPage(1);
                }}
                className={`px-3 py-1.5 min-h-[34px] rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                  jobHistoryFilter === f.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* D1 Jobs Count, IDs Count & Bulk Delete SQL Bar */}
        {jobs.length > 0 && (() => {
          const jobCounts = computeIdCounts(jobs);
          const hiddenCount = jobs.filter(isJobHidden).length;
          const validSelected = selectedJobIds.filter(id => jobs.some(j => j.id === id));
          const allFilteredSelected =
            filteredJobs.length > 0 && filteredJobs.every(j => validSelected.includes(j.id));
          return (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-800">
                  Jobs: <span className="text-blue-700 font-black">{jobCounts.totalCount}</span>
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-800">
                  IDs Count: <span className="text-indigo-700 font-black">{jobCounts.uniqueIdCount}</span>
                </span>
                {hiddenCount > 0 && (
                  <span className="px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                    Hidden: <span className="font-black">{hiddenCount}</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleOpenJobCountsSql}
                  className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition"
                  title="View D1 count and IDs SQL query"
                >
                  <Terminal className="w-3 h-3 text-slate-600" />
                  <span>Count / IDs SQL</span>
                </button>
                {filteredJobs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (allFilteredSelected) {
                        const s = new Set(filteredJobs.map(j => j.id));
                        setSelectedJobIds(prev => prev.filter(id => !s.has(id)));
                      } else {
                        setSelectedJobIds(prev => Array.from(new Set([...prev, ...filteredJobs.map(j => j.id)])));
                      }
                    }}
                    className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[10.5px] font-bold cursor-pointer transition"
                  >
                    {allFilteredSelected ? 'Clear Selection' : 'Select All'}
                  </button>
                )}
                {validSelected.length > 0 && (
                  <button
                    type="button"
                    onClick={handleOpenBulkJobDeleteSql}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10.5px] font-black flex items-center gap-1 cursor-pointer transition"
                  >
                    <Database className="w-3 h-3 text-emerald-400" />
                    <span>Copy Delete SQL ({validSelected.length})</span>
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {filteredJobs.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
            {apiError
              ? 'Unable to load parsing job history due to API error above.'
              : jobs.length === 0
              ? 'No parsing jobs recorded yet. Click "New Parsing Job" to start background extraction.'
              : 'No jobs match the selected status filter.'}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {paginatedJobs.map(j => {
                const isSelected = j.id === selectedJobId;
                const active = isJobActiveStatus(j.status);
                const pct = j.totalPages > 0 ? Math.round((j.completedPages / j.totalPages) * 100) : 0;
                const savedCount =
                  (typeof j.questionsSaved === 'number' && j.questionsSaved > 0)
                    ? j.questionsSaved
                    : (typeof j.totalQuestions === 'number' && j.totalQuestions > 0)
                    ? j.totalQuestions
                    : 0;
                const needsSyncRepair = Boolean(j.publishedTestId) && (savedCount === 0 || j.savedVerified === false);

                const hidden = isJobHidden(j);
                const checked = selectedJobIds.includes(j.id);

                return (
                  <div
                    key={j.id}
                    onClick={() => handleSelectJob(j.id, true)}
                    className={`p-2.5 sm:p-3 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-1.5 ${
                      hidden
                        ? 'bg-slate-50/90 border-dashed border-amber-300 opacity-85'
                        : checked
                        ? 'bg-blue-50/40 border-blue-500'
                        : isSelected
                        ? 'bg-blue-50/60 border-blue-600 ring-1 ring-blue-600 shadow-xs'
                        : 'bg-slate-50/40 border-slate-200 hover:border-blue-300'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onClick={e => e.stopPropagation()}
                            onChange={() => toggleJobSelection(j.id)}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0 cursor-pointer"
                            aria-label={`Select ${j.testName} for bulk D1 SQL`}
                          />
                          <span className="text-xs font-black text-slate-900 line-clamp-1">
                            {j.testName}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {hidden && (
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                              Hidden
                            </span>
                          )}
                          <span
                            className={`text-[9.5px] font-extrabold uppercase px-2 py-0.5 rounded-full shrink-0 border ${
                              active
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : j.status === 'published'
                                ? 'bg-purple-100 text-purple-800 border-purple-300'
                                : j.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : j.status === 'review_required'
                                ? 'bg-orange-100 text-orange-800 border-orange-300'
                                : j.status === 'failed' || j.status === 'stalled' || j.status === 'dead_letter'
                                ? 'bg-rose-100 text-rose-800 border-rose-300'
                                : 'bg-slate-200 text-slate-700 border-slate-300'
                            }`}
                          >
                            {j.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>

                      <div className="text-[10.5px] text-slate-500 truncate flex items-center gap-1.5">
                        {j.batchId && j.batchOrder && j.batchTotal && (
                          <span className="text-[9.5px] font-extrabold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.2 rounded shrink-0 tabular-nums">
                            Batch #{j.batchOrder}/{j.batchTotal}
                          </span>
                        )}
                        <span className="truncate">
                          PDF: {j.originalPdfFileName || j.sourceQuestionPdfName || 'questions.pdf'} · {j.subject}
                        </span>
                      </div>

                      {j.currentStage && (
                        <div className="text-[10px] font-semibold text-blue-700 truncate">
                          {j.currentStage}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 tabular-nums">
                        <span>
                          Pg {j.completedPages}/{j.totalPages || '?'} · Saved {savedCount}{j.questionsDetected && j.questionsDetected > savedCount ? `/${j.questionsDetected}` : ''} Qs
                          {j.savedVerified && savedCount > 0 ? ' ✓' : ''}
                        </span>
                        <span>
                          {typeof j.qualityScore === 'number' && savedCount > 0
                            ? `Q: ${j.qualityScore}%`
                            : savedCount === 0 && !active
                            ? 'Q: N/A'
                            : `${pct}%`}
                        </span>
                      </div>

                      {j.totalPages > 0 && (
                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              j.status === 'failed' || (!active && savedCount === 0)
                                ? 'bg-rose-500'
                                : active
                                ? 'bg-amber-500'
                                : j.status === 'review_required'
                                ? 'bg-orange-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${j.status === 'failed' && savedCount === 0 ? Math.max(pct, 100) : pct}%` }}
                          />
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-1.5 text-[10px] text-slate-400">
                        <span className="truncate">{new Date(j.createdAt).toLocaleString()}</span>
                        <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                          {needsSyncRepair ? (
                            <button
                              type="button"
                              onClick={() => handleRepairPublication(j.id)}
                              className="px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-extrabold text-[10px] cursor-pointer shrink-0"
                            >
                              Repair Sync
                            </button>
                          ) : j.publishedTestId ? (
                            <span className="font-bold text-purple-700 shrink-0 mr-1">Published</span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => handleOpenJobDeleteSql(j)}
                            className="p-1 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-900 cursor-pointer"
                            title="View D1 Delete SQL"
                          >
                            <Terminal className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={togglingHideJobId === j.id}
                            onClick={() => handleToggleHideJob(j)}
                            className={`p-1 rounded cursor-pointer disabled:opacity-50 ${
                              hidden
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                : 'text-amber-700 hover:bg-amber-100'
                            }`}
                            title={hidden ? 'Unhide Job' : 'Hide Job'}
                          >
                            {hidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmJobId(j.id)}
                            className="p-1 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Delete Job"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {totalJobPages > 1 && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <span className="text-slate-500 font-semibold">
                  Showing {(safeJobsPage - 1) * JOBS_PER_PAGE + 1}–{Math.min(safeJobsPage * JOBS_PER_PAGE, filteredJobs.length)} of {filteredJobs.length} jobs
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeJobsPage <= 1}
                    onClick={() => setJobsPage(p => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 font-bold text-slate-700 cursor-pointer"
                  >
                    Prev
                  </button>
                  <span className="font-bold text-slate-700 px-1.5">
                    {safeJobsPage} / {totalJobPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeJobsPage >= totalJobPages}
                    onClick={() => setJobsPage(p => Math.min(totalJobPages, p + 1))}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 font-bold text-slate-700 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Selected Job Workspace */}
      {selectedJob ? (
        <div ref={workspaceRef} className="space-y-4 scroll-mt-4">
          {jobDetailError && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{jobDetailError}</span>
              </div>
              <button
                type="button"
                onClick={() => selectedJobId && loadSelectedJobWorkspace(selectedJobId, { silent: false })}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer shrink-0"
              >
                Reload Test Questions
              </button>
            </div>
          )}
          {/* Active Job Stats & Control Strip */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-black text-slate-900 font-['Outfit',sans-serif]">
                    {selectedJob.testName}
                  </h2>
                  <span
                    className={`text-[10.5px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${
                      selectedJob.status === 'completed'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : isJobActiveStatus(selectedJob.status)
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : selectedJob.status === 'review_required'
                        ? 'bg-orange-50 text-orange-800 border-orange-300'
                        : selectedJob.status === 'published'
                        ? 'bg-purple-50 text-purple-700 border-purple-200'
                        : selectedJob.status === 'failed' || selectedJob.status === 'stalled' || selectedJob.status === 'dead_letter'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {selectedJob.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Subject: <span className="font-bold text-slate-800">{selectedJob.subject}</span> · Provider:{' '}
                  <span className="font-bold text-slate-800">{selectedJob.ocrEngine.toUpperCase()}</span> · Model:{' '}
                  <span className="font-mono text-slate-700">
                    {selectedJob.ocrEngine === 'mistral'
                      ? `${selectedJob.mistralModel || 'mistral-ocr-latest'}${selectedJob.enableGeminiVerification ? ` + ${selectedJob.geminiModel}` : ''}`
                      : selectedJob.ocrEngine === 'hybrid'
                      ? `${selectedJob.mistralModel || 'mistral-ocr-latest'} + ${selectedJob.geminiModel}`
                      : selectedJob.geminiModel}
                  </span>
                  {pages.some(p => p.fallbackUsed) && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                      Fallback used on {pages.filter(p => p.fallbackUsed).length} pg(s)
                    </span>
                  )}
                  {selectedJob.currentStage ? ` · Stage: ${selectedJob.currentStage}` : ''}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {isJobActiveStatus(selectedJob.status) ? (
                  <button
                    type="button"
                    onClick={() => handlePause()}
                    className="min-h-[40px] px-3.5 py-1.5 text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                  >
                    <Pause className="w-3.5 h-3.5" /> Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleStartResume()}
                    className="min-h-[40px] px-3.5 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />{' '}
                    {selectedJob.status === 'completed' || selectedJob.status === 'published' || selectedJob.status === 'review_required'
                      ? 'Re-run Pipeline'
                      : 'Resume Pipeline'}
                  </button>
                )}

                {(() => {
                  const retryablePagesCount =
                    pages.filter(p => p.status === 'failed' || p.status === 'retry_required').length ||
                    selectedJob.failedPages ||
                    0;
                  const showRetry =
                    selectedJob.status === 'failed' ||
                    selectedJob.status === 'stalled' ||
                    selectedJob.status === 'dead_letter' ||
                    retryablePagesCount > 0 ||
                    (!isJobActiveStatus(selectedJob.status) && questions.length === 0);
                  if (!showRetry) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => handleRetryFailed()}
                      className="min-h-[40px] px-3.5 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />{' '}
                      {retryablePagesCount > 0
                        ? `Retry ${retryablePagesCount} Failed Page(s)`
                        : 'Retry Failed Stage'}
                    </button>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => setIsAnswerKeyModalOpen(true)}
                  className="min-h-[40px] px-3.5 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                >
                  <Key className="w-3.5 h-3.5" /> Manage Answer Key
                </button>

                <button
                  type="button"
                  onClick={() => setIsPublishModalOpen(true)}
                  disabled={questions.length === 0}
                  className="min-h-[40px] px-4 py-1.5 text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />{' '}
                  {selectedJob.publishedTestId ? 'Update Published Test' : 'Publish to CBT'}
                </button>

                {selectedJob.publishedTestId && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleRepairPublication(selectedJob.id)}
                      disabled={isRepairingPublication}
                      className="min-h-[40px] px-3 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 border border-indigo-200 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                      title="Verify and repair publication sync to D1, Store DB, and Firebase RTDB"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRepairingPublication ? 'animate-spin' : ''}`} />
                      {isRepairingPublication ? 'Syncing...' : 'Sync / Repair'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof window !== 'undefined') {
                          window.dispatchEvent(new CustomEvent('neetmbbs_navigate_mock_tests'));
                        }
                      }}
                      className="min-h-[40px] px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> View Published
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => handleOpenJobDeleteSql(selectedJob)}
                  className="min-h-[40px] px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer flex items-center gap-1"
                  title="View D1 Delete SQL"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Delete SQL</span>
                </button>

                <button
                  type="button"
                  disabled={togglingHideJobId === selectedJob.id}
                  onClick={() => handleToggleHideJob(selectedJob)}
                  className={`min-h-[40px] px-2.5 py-1.5 text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1 disabled:opacity-50 ${
                    isJobHidden(selectedJob)
                      ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
                      : 'text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200'
                  }`}
                  title={isJobHidden(selectedJob) ? 'Unhide Job' : 'Hide Job'}
                >
                  {isJobHidden(selectedJob) ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{isJobHidden(selectedJob) ? 'Unhide' : 'Hide'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteConfirmJobId(selectedJob.id)}
                  className="min-h-[40px] min-w-[40px] p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer flex items-center justify-center"
                  title="Delete Job"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {selectedJob.rateLimitStatus?.active && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-black text-amber-900">
                      API Rate Limit / Backoff Active ({selectedJob.rateLimitStatus.provider.toUpperCase()} · Attempt{' '}
                      {selectedJob.rateLimitStatus.attempt}/{selectedJob.rateLimitStatus.maxRetries})
                    </div>
                    <div className="font-medium text-amber-800 break-words">
                      {selectedJob.rateLimitStatus.message}
                      {selectedJob.rateLimitStatus.nextRetryAt
                        ? ` · Next retry at ${new Date(selectedJob.rateLimitStatus.nextRetryAt).toLocaleTimeString()}`
                        : ''}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {(selectedJob.status === 'failed' || selectedJob.status === 'stalled' || selectedJob.status === 'dead_letter' || selectedJob.errorMessage || (!isJobActiveStatus(selectedJob.status) && questions.length === 0)) && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-black text-rose-900">
                      {selectedJob.status === 'stalled'
                        ? 'Watchdog Detected Stalled Job'
                        : selectedJob.status === 'failed' || selectedJob.status === 'dead_letter' || questions.length === 0
                        ? `Extraction Failed${selectedJob.failedStage ? ` (${selectedJob.failedStage.replace(/_/g, ' ')})` : ''}`
                        : 'Pipeline Warning'}
                    </div>
                    <div className="font-medium text-rose-800 break-words">
                      {selectedJob.stallReason ||
                        selectedJob.errorMessage ||
                        '0 questions were extracted or saved for this job. Click Retry Failed Stage to re-run extraction cleanly.'}
                    </div>
                  </div>
                </div>
                {!isJobActiveStatus(selectedJob.status) && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRetryFailed()}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black cursor-pointer flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Retry Failed Stage
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartResume()}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-white hover:bg-rose-100 text-rose-800 border border-rose-300 text-[11px] font-bold cursor-pointer"
                    >
                      Resume Job
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100 text-xs tabular-nums">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10.5px] font-bold text-slate-500 uppercase block">Pages</span>
                <span className="text-base font-black text-slate-900 font-['Outfit',sans-serif]">
                  {selectedJob.completedPages} / {selectedJob.totalPages || '?'}
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10.5px] font-bold text-slate-500 uppercase block">Questions</span>
                <span className="text-base font-black text-blue-600 font-['Outfit',sans-serif]">
                  {questions.length}
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10.5px] font-bold text-slate-500 uppercase block">Figures Extracted</span>
                <span className="text-base font-black text-indigo-600 font-['Outfit',sans-serif]">
                  {figures.length}
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10.5px] font-bold text-slate-500 uppercase block">Needs Review</span>
                <span className="text-base font-black text-amber-600 font-['Outfit',sans-serif]">
                  {needsReviewCount}
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10.5px] font-bold text-slate-500 uppercase block">Quality Score</span>
                {(() => {
                  const qScore = validationReport?.qualityScore ?? selectedJob.qualityScore;
                  const isNA = qScore === null || qScore === undefined || questions.length === 0;
                  return (
                    <span
                      className={`text-base font-black font-['Outfit',sans-serif] ${
                        isNA ? 'text-slate-400' : qScore >= 85 ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {isNA ? 'N/A' : `${qScore}%`}
                    </span>
                  );
                })()}
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10.5px] font-bold text-slate-500 uppercase block">Est. Cost</span>
                <span className="text-base font-black text-slate-800 font-['Outfit',sans-serif]">
                  ${Number(selectedJob.estimatedCostUsd || 0).toFixed(4)}
                </span>
              </div>
            </div>

            {/* Stage 4 Extraction Reconciliation + Honest 6-Dimension Quality Breakdown */}
            {(reconciliation || qualityBreakdown) && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                {reconciliation && (
                  <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                        Stage 4 Extraction Reconciliation
                      </span>
                      <span className="text-[10.5px] font-bold text-slate-500 tabular-nums">
                        Key Coverage:{' '}
                        {reconciliation.answerKeyCoverage === null || reconciliation.answerKeyCoverage === undefined
                          ? 'N/A'
                          : `${reconciliation.answerKeyCoverage}%`}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-4 gap-2 text-center text-xs tabular-nums">
                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] text-slate-500 font-bold">
                          Expected{reconciliation.expectedQuestionsSource === 'manual' ? ' (Manual)' : ' (Auto)'}
                        </div>
                        <div className="font-black text-slate-900">
                          {reconciliation.expectedQuestions != null ? reconciliation.expectedQuestions : 'Auto'}
                        </div>
                      </div>
                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] text-slate-500 font-bold">Extracted</div>
                        <div className="font-black text-blue-700">{reconciliation.extractedQuestions}</div>
                      </div>
                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] text-slate-500 font-bold">Saved</div>
                        <div className={`font-black ${(reconciliation.savedQuestions ?? questions.length) > 0 ? 'text-indigo-700' : 'text-rose-700'}`}>
                          {reconciliation.savedQuestions ?? questions.length}
                        </div>
                      </div>
                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] text-slate-500 font-bold">Valid</div>
                        <div className="font-black text-emerald-700">{reconciliation.validQuestions}</div>
                      </div>
                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] text-slate-500 font-bold">Review</div>
                        <div className="font-black text-amber-700">{reconciliation.reviewRequiredCount}</div>
                      </div>
                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] text-slate-500 font-bold">Missing</div>
                        <div className={`font-black ${reconciliation.missingQuestions != null && reconciliation.missingQuestions > 0 ? 'text-rose-700' : 'text-slate-700'}`}>
                          {reconciliation.missingQuestions != null ? reconciliation.missingQuestions : 'N/A'}
                        </div>
                      </div>
                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] text-slate-500 font-bold">Dupes</div>
                        <div className="font-black text-rose-700">{reconciliation.duplicateCount}</div>
                      </div>
                      <div className="p-2 bg-white rounded-lg border border-slate-200">
                        <div className="text-[10px] text-slate-500 font-bold">No Key</div>
                        <div className="font-black text-orange-700">{reconciliation.missingAnswerCount ?? 0}</div>
                      </div>
                    </div>
                  </div>
                )}

                {qualityBreakdown && (
                  <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200 space-y-2">
                    <div className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                      Honest Quality Breakdown (6 Dimensions)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-bold tabular-nums">
                      {(
                        [
                          ['Text', qualityBreakdown.textExtraction],
                          ['Options', qualityBreakdown.options],
                          ['Figures', qualityBreakdown.figures],
                          ['Chemistry', qualityBreakdown.chemistry],
                          ['Math', qualityBreakdown.mathematics],
                          ['Answer Key', qualityBreakdown.answerKey]
                        ] as const
                      ).map(([label, score]) => {
                        const isZeroJob = questions.length === 0 && (reconciliation?.extractedQuestions ?? 0) === 0;
                        const effectiveScore = isZeroJob ? null : score;
                        const isNA = effectiveScore === null || effectiveScore === undefined;
                        return (
                          <div key={label} className="bg-white p-2 rounded-lg border border-slate-200 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-600">{label}</span>
                              {isNA ? (
                                <span
                                  className="text-slate-400 font-extrabold text-[10.5px]"
                                  title="Not applicable — insufficient extracted data for this dimension"
                                >
                                  N/A
                                </span>
                              ) : (
                                <span className={effectiveScore >= 85 ? 'text-emerald-700' : effectiveScore >= 60 ? 'text-amber-700' : 'text-rose-700'}>
                                  {effectiveScore}%
                                </span>
                              )}
                            </div>
                            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                              {!isNA && (
                                <div
                                  className={`h-full ${effectiveScore >= 85 ? 'bg-emerald-500' : effectiveScore >= 60 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                  style={{ width: `${effectiveScore}%` }}
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Live Progress Bar & Page Matrix */}
            {selectedJob.totalPages > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 tabular-nums">
                  <span>Page-by-Page Ingestion Progress</span>
                  <span>
                    {selectedJob.status === 'failed' || (!isJobActiveStatus(selectedJob.status) && questions.length === 0)
                      ? `Failed (${selectedJob.completedPages}/${selectedJob.totalPages} pages · 0 Qs saved)`
                      : `${Math.round((selectedJob.completedPages / selectedJob.totalPages) * 100)}% Pages Processed`}
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      selectedJob.status === 'failed' || (!isJobActiveStatus(selectedJob.status) && questions.length === 0)
                        ? 'bg-rose-500'
                        : selectedJob.status === 'review_required'
                        ? 'bg-orange-500'
                        : 'bg-blue-600'
                    }`}
                    style={{ width: `${(selectedJob.completedPages / selectedJob.totalPages) * 100}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1 pt-1.5">
                  {pages.map(p => {
                    const isDone = isPageCompletedStatus(p.status);
                    const isFail = p.status === 'failed';
                    const isRetryReq = p.status === 'retry_required';
                    const isProc = p.status === 'processing' || p.status === 'extracted' || p.status === 'validated';
                    const isSkip = p.status === 'skipped';
                    const tooltipParts = [
                      `Page ${p.pageNumber}: ${p.status.replace(/_/g, ' ')}`,
                      typeof p.questionsSavedCount === 'number' ? `${p.questionsSavedCount} Qs saved` : null,
                      p.providerUsed ? `${p.providerUsed}${p.modelUsed ? ` (${p.modelUsed})` : ''}` : null,
                      p.fallbackUsed && p.fallbackReason ? `Fallback: ${p.fallbackReason}` : null,
                      p.errorMessage ? `Error: ${p.errorMessage}` : null
                    ].filter(Boolean);

                    return (
                      <span
                        key={p.pageNumber}
                        className={`text-[10px] font-black px-1.5 py-0.5 rounded transition ${
                          isDone
                            ? 'bg-emerald-100 text-emerald-800'
                            : isFail
                            ? 'bg-rose-100 text-rose-800'
                            : isRetryReq
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : isProc
                            ? 'bg-blue-100 text-blue-800 animate-pulse'
                            : isSkip
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                        title={tooltipParts.join(' · ')}
                      >
                        {p.pageNumber}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Tab Navigation (Scrollable single-row on mobile) */}
          <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={() => setActiveTab('questions')}
              className={`px-4 py-2.5 min-h-[42px] text-xs font-bold transition border-b-2 whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                activeTab === 'questions' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Questions ({questions.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('figures')}
              className={`px-4 py-2.5 min-h-[42px] text-xs font-bold transition border-b-2 whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                activeTab === 'figures' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              <span>Figures ({figures.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('comparison')}
              className={`px-4 py-2.5 min-h-[42px] text-xs font-bold transition border-b-2 whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                activeTab === 'comparison' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Columns className="w-4 h-4" />
              <span>Source Split-View</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('validation')}
              className={`px-4 py-2.5 min-h-[42px] text-xs font-bold transition border-b-2 whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                activeTab === 'validation' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Audit &amp; Quality</span>
              {validationReport && (
                <span
                  className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                    validationReport.qualityScore === null || validationReport.qualityScore === undefined || questions.length === 0
                      ? 'bg-slate-100 text-slate-500'
                      : validationReport.canPublish
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {validationReport.qualityScore === null || validationReport.qualityScore === undefined || questions.length === 0
                    ? 'N/A'
                    : `${validationReport.qualityScore}%`}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`px-4 py-2.5 min-h-[42px] text-xs font-bold transition border-b-2 whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                activeTab === 'logs' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Terminal className="w-4 h-4" />
              <span>Logs ({logs.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('diagnostics')}
              className={`px-4 py-2.5 min-h-[42px] text-xs font-bold transition border-b-2 whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                activeTab === 'diagnostics' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Diagnostics</span>
            </button>
          </div>

          {/* TAB 1: QUESTIONS REVIEW & EDITOR */}
          {activeTab === 'questions' && (
            <div className="space-y-3">
              {/* Search & Filter Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white rounded-xl border border-slate-200">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search question text, equations, or number..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-hidden focus:bg-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                  <Filter className="w-3.5 h-3.5 text-slate-400 mr-0.5" />
                  <button
                    type="button"
                    onClick={() => setQuestionFilter('all')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      questionFilter === 'all' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    All ({questions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionFilter('verified')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      questionFilter === 'verified' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    Verified ({verifiedCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionFilter('needs_review')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      questionFilter === 'needs_review' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <AlertTriangle className="w-3 h-3" />
                    Needs Review ({needsReviewCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionFilter('missing_options')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      questionFilter === 'missing_options' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <AlertCircle className="w-3 h-3" />
                    Missing Options ({missingOptionsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionFilter('missing_table')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      questionFilter === 'missing_table' ? 'bg-rose-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <TableIcon className="w-3 h-3" />
                    Missing Table ({missingTableCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionFilter('missing_answer')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      questionFilter === 'missing_answer' ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Key className="w-3 h-3" />
                    Missing Answer ({missingAnswerCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionFilter('missing_figure')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      questionFilter === 'missing_figure' ? 'bg-fuchsia-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <ImageIcon className="w-3 h-3" />
                    Missing Fig ({missingFigureCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionFilter('symbol_review')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      questionFilter === 'symbol_review' ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    Symbol Review ({symbolReviewCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionFilter('has_figure')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      questionFilter === 'has_figure' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <ImageIcon className="w-3 h-3" />
                    Diagrams ({figuresCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionFilter('has_table')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      questionFilter === 'has_table' ? 'bg-cyan-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Columns className="w-3 h-3" />
                    Tables ({tablesCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionFilter('low_confidence')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      questionFilter === 'low_confidence' ? 'bg-purple-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Activity className="w-3 h-3" />
                    Low Conf ({lowConfidenceCount})
                  </button>
                  <div className="ml-auto pl-2 border-l border-slate-200 flex items-center">
                    <button
                      type="button"
                      onClick={handleBulkVerifyEligible}
                      disabled={isBulkVerifying || questions.length === 0}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg transition flex items-center gap-1 cursor-pointer font-bold shadow-xs text-xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isBulkVerifying ? 'Verifying...' : 'Bulk Verify Eligible'}
                    </button>
                  </div>
                </div>
              </div>

              {filteredQuestions.length === 0 ? (
                <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 space-y-2.5">
                  <FileText className="w-10 h-10 text-slate-300 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-700">
                    {isLoadingJobData
                      ? `Loading questions for "${selectedJob.testName}"...`
                      : jobDetailError
                      ? 'Could not load questions from Parser backend'
                      : 'No questions found matching filter'}
                  </h4>
                  <p className="text-xs text-slate-500">
                    {isLoadingJobData
                      ? 'Fetching saved questions, figures, and verification report.'
                      : jobDetailError
                      ? jobDetailError
                      : 'If the job is currently processing, extracted questions will stream here live.'}
                  </p>
                  {!isLoadingJobData && (jobDetailError || (selectedJob.questionsSaved || selectedJob.totalQuestions || 0) > 0) && (
                    <button
                      type="button"
                      onClick={() => selectedJobId && loadSelectedJobWorkspace(selectedJobId, { silent: false })}
                      className="mt-2 min-h-[38px] px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reload Questions</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredQuestions.map(q => (
                    <Parser2QuestionCard
                      key={q.id}
                      question={q}
                      onEdit={question => {
                        setCopyFromPageMode(false);
                        setEditingQuestion(question);
                      }}
                      onCopyFromPage={question => {
                        setCopyFromPageMode(true);
                        setEditingQuestion(question);
                      }}
                      onRecrop={(question, targetOption) => {
                        setRecropTargetOption(targetOption);
                        setRecroppingQuestion(question);
                      }}
                      onAutoRecrop={handleAutoRecrop}
                      onReExtract={handleReExtractQuestion}
                      onQuickUploadImage={handleQuickUploadImage}
                      onDelete={qId => handleDeleteQuestion(qId)}
                      onMarkVerified={qId => handleApproveQuestion(qId)}
                      onReject={qId => handleRejectQuestion(qId)}
                      onRemoveFigure={qId => handleRemoveFigure(qId)}
                      onRemoveOptionFigure={handleRemoveOptionFigure}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: EXTRACTED FIGURES GALLERY */}
          {activeTab === 'figures' && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
              <div>
                <h3 className="text-sm font-black text-slate-900 font-['Outfit',sans-serif]">
                  Extracted Original Scientific Figures ({figures.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Original vector and bitmap diagrams cropped cleanly from source PDF pages
                </p>
              </div>

              {figures.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs">
                  No diagrams extracted yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {figures.map(fig => (
                    <div key={fig.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                        <span>Q{fig.questionNumber || '?'}</span>
                        <span className="text-[10px] text-slate-400">Page {fig.pageNumber}</span>
                      </div>
                      <img
                        src={fig.figureUrl}
                        alt={`Figure for Q${fig.questionNumber}`}
                        className="h-32 w-full object-contain bg-white rounded-lg p-1.5 border border-slate-200"
                      />
                      <div className="text-[10px] font-medium text-slate-500 truncate">
                        {fig.figureType} · {fig.width}x{fig.height}px
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SOURCE COMPARISON */}
          {activeTab === 'comparison' && (
            <div className="space-y-4">
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-2 overflow-x-auto">
                <span className="text-xs font-bold text-slate-500 shrink-0 mr-1">Select Page:</span>
                {Array.from({ length: selectedJob.totalPages || 45 }, (_, idx) => idx + 1).map(pNum => {
                  const qCount = questions.filter(
                    q => q.sourcePageNumber === pNum || (Array.isArray(q.sourcePages) && q.sourcePages.includes(pNum))
                  ).length;
                  const isSelected = selectedComparisonPage === pNum;
                  return (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => setSelectedComparisonPage(pNum)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 flex items-center gap-1.5 cursor-pointer border ${
                        isSelected
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      <span>Page {pNum}</span>
                      {qCount > 0 && (
                        <span
                          className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                            isSelected ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {qCount}Q
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col">
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                    <div>
                      <h4 className="text-xs font-black uppercase text-slate-500 tracking-wider">Source Document</h4>
                      <div className="text-sm font-bold text-slate-900">Original PDF Page {selectedComparisonPage}</div>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setComparisonZoom(prev => Math.max(0.7, prev - 0.2))}
                        className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 cursor-pointer"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono text-xs font-bold px-1">{Math.round(comparisonZoom * 100)}%</span>
                      <button
                        type="button"
                        onClick={() => setComparisonZoom(prev => Math.min(2.0, prev + 0.2))}
                        className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-auto max-h-[700px] bg-slate-100/60 rounded-xl p-2 border border-slate-200 flex items-center justify-center">
                    <img
                      src={`/api/parser2/jobs/${selectedJob.id}/pages/${selectedComparisonPage}/image`}
                      alt={`Original PDF Page ${selectedComparisonPage}`}
                      className="max-w-full h-auto object-contain shadow-md rounded transition-transform duration-100"
                      style={{ transform: `scale(${comparisonZoom})`, transformOrigin: 'top center' }}
                    />
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span>High-Resolution Vector PDF Render</span>
                    {questions.filter(
                      q => q.sourcePageNumber === selectedComparisonPage || (Array.isArray(q.sourcePages) && q.sourcePages.includes(selectedComparisonPage))
                    ).length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const firstQ = questions.find(
                            q => q.sourcePageNumber === selectedComparisonPage || (Array.isArray(q.sourcePages) && q.sourcePages.includes(selectedComparisonPage))
                          );
                          if (firstQ) setRecroppingQuestion(firstQ);
                        }}
                        className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Crop className="w-3.5 h-3.5" /> Open Precision Cropper
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
                    <h4 className="text-xs font-black uppercase text-slate-500 tracking-wider">Extracted Data</h4>
                    <div className="text-sm font-bold text-slate-900">
                      Questions on Page {selectedComparisonPage} (
                      {questions.filter(
                        q => q.sourcePageNumber === selectedComparisonPage || (Array.isArray(q.sourcePages) && q.sourcePages.includes(selectedComparisonPage))
                      ).length})
                    </div>
                  </div>

                  {questions.filter(
                    q => q.sourcePageNumber === selectedComparisonPage || (Array.isArray(q.sourcePages) && q.sourcePages.includes(selectedComparisonPage))
                  ).length === 0 ? (
                    <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
                      No questions mapped to Page {selectedComparisonPage}.
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[700px] overflow-y-auto pr-1">
                      {questions
                        .filter(
                          q => q.sourcePageNumber === selectedComparisonPage || (Array.isArray(q.sourcePages) && q.sourcePages.includes(selectedComparisonPage))
                        )
                        .map(q => (
                          <Parser2QuestionCard
                            key={q.id}
                            question={q}
                            onEdit={question => {
                              setCopyFromPageMode(false);
                              setEditingQuestion(question);
                            }}
                            onCopyFromPage={question => {
                              setCopyFromPageMode(true);
                              setEditingQuestion(question);
                            }}
                            onRecrop={(question, targetOption) => {
                              setRecropTargetOption(targetOption);
                              setRecroppingQuestion(question);
                            }}
                            onAutoRecrop={handleAutoRecrop}
                            onReExtract={handleReExtractQuestion}
                            onQuickUploadImage={handleQuickUploadImage}
                            onDelete={qId => handleDeleteQuestion(qId)}
                            onMarkVerified={qId => handleApproveQuestion(qId)}
                            onReject={qId => handleRejectQuestion(qId)}
                            onRemoveFigure={qId => handleRemoveFigure(qId)}
                            onRemoveOptionFigure={handleRemoveOptionFigure}
                          />
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: QUALITY & VALIDATION AUDIT */}
          {activeTab === 'validation' && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-slate-900 font-['Outfit',sans-serif]">
                    Examination Quality &amp; Reconciliation Audit
                  </h3>
                  <p className="text-xs text-slate-500">
                    Checks sequence continuity, complete options, STEM symbols, diagrams, and authentic answer keys
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsValidationModalOpen(true)}
                  className="px-3.5 py-1.5 text-xs font-bold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Full Modal
                </button>
              </div>

              {validationReport ? (
                <div className="space-y-3">
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className={`text-2xl font-black font-['Outfit',sans-serif] tabular-nums ${
                        validationReport.qualityScore === null || validationReport.qualityScore === undefined || questions.length === 0
                          ? 'text-slate-500'
                          : validationReport.canPublish
                          ? 'text-emerald-600'
                          : 'text-amber-600'
                      }`}>
                        {validationReport.qualityScore === null || validationReport.qualityScore === undefined || questions.length === 0
                          ? 'Quality Score: N/A'
                          : `${validationReport.qualityScore}% Quality Score`}
                      </div>
                      <p className="text-xs text-slate-600 font-medium mt-0.5">{validationReport.summary}</p>
                    </div>
                    <span
                      className={`text-xs font-black uppercase px-3 py-1 rounded-xl ${
                        validationReport.canPublish ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {validationReport.canPublish ? 'Ready to Publish' : 'Action Required'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {validationReport.checks.map(c => (
                      <div key={c.id} className="p-3 bg-white border border-slate-200 rounded-xl flex items-start gap-2.5 text-xs">
                        {c.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <span className="font-bold text-slate-900">{c.title}: </span>
                          <span className="text-slate-600 font-medium">{c.message}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center text-slate-400 text-xs">
                  Validation report will be generated as questions are processed.
                </div>
              )}
            </div>
          )}

          {/* TAB 5: PROCESSING LOGS */}
          {activeTab === 'logs' && (
            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 text-slate-300 font-mono text-xs max-h-[500px] overflow-y-auto space-y-1">
              <div className="text-slate-500 font-bold border-b border-slate-800 pb-2 mb-2 flex items-center justify-between">
                <span>[NCERTify AI Parser 3.0 Execution Console]</span>
                <span>{logs.length} events logged</span>
              </div>
              {logs.map(log => (
                <div key={log.id} className="flex items-start gap-2 leading-relaxed">
                  <span className="text-slate-600 shrink-0">{new Date(log.timestamp).toLocaleTimeString()}</span>
                  <span
                    className={`shrink-0 font-bold uppercase text-[10px] px-1 rounded ${
                      log.level === 'error'
                        ? 'bg-rose-950 text-rose-400'
                        : log.level === 'warn'
                        ? 'bg-amber-950 text-amber-400'
                        : log.level === 'success'
                        ? 'bg-emerald-950 text-emerald-400'
                        : 'bg-blue-950 text-blue-400'
                    }`}
                  >
                    {log.stage}
                  </span>
                  <span className={log.level === 'error' ? 'text-rose-300' : log.level === 'warn' ? 'text-amber-300' : 'text-slate-200'}>
                    {log.message}
                  </span>
                </div>
              ))}
              <div ref={logEndRef} />
            </div>
          )}

          {/* TAB 6: PARSER 4.0 DIAGNOSTICS & LIVE SELF-TESTS */}
          {activeTab === 'diagnostics' && (
            <Parser2DiagnosticsPanel
              job={selectedJob}
              pages={pages}
              logs={logs}
              onRefreshJob={() => {
                fetchJobs();
                if (selectedJobId) {
                  fetchJobDetails(selectedJobId);
                  fetchJobQuestionsAndFigures(selectedJobId);
                }
              }}
            />
          )}
        </div>
      ) : (
        <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 mx-auto flex items-center justify-center font-black">
            <Layers className="w-6 h-6" />
          </div>
          <h3 className="text-base font-black text-slate-900 font-['Outfit',sans-serif]">
            Welcome to NCERTify AI Parser 4.0
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Upload question PDFs or import Markdown/Text/DOCX/JSON tests with checkpoint recovery, 14-slot image attachments, visual tables, and live diagnostics.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setIsManualImportOpen(true)}
              className="min-h-[42px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-md transition cursor-pointer inline-flex items-center gap-2"
            >
              <Upload className="w-4 h-4" /> Import Text / MD / File
            </button>
            <button
              type="button"
              onClick={() => setIsCreatorOpen(true)}
              className="min-h-[42px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black shadow-md transition cursor-pointer inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> Create First Ingestion Job
            </button>
          </div>
        </div>
      )}

      {/* Answer Key Engine Modal */}
      {isAnswerKeyModalOpen && selectedJob && (
        <Parser2AnswerKeyModal
          job={selectedJob}
          questions={questions}
          onClose={() => setIsAnswerKeyModalOpen(false)}
          onDataUpdated={payload => {
            if (Array.isArray(payload.questions)) setQuestions(payload.questions);
            if (payload.job) setSelectedJob(payload.job);
            if (payload.validationReport) setValidationReport(payload.validationReport);
            if (payload.message) triggerToast(payload.message);
            fetchJobs();
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmJobId && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl border border-slate-200 space-y-4">
            <h4 className="text-base font-black text-slate-900 font-['Outfit',sans-serif]">
              Confirm Delete Job?
            </h4>
            <p className="text-xs text-slate-600">
              Delete this parsing job and its intermediate assets? Already published tests in the student catalog remain intact.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmJobId(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteJob(deleteConfirmJobId)}
                className="px-4 py-2 text-xs font-black text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition shadow-xs cursor-pointer"
              >
                Delete Job
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {isCreatorOpen && (
        <Parser2JobCreator
          initialMode={creatorInitialMode}
          onClose={() => setIsCreatorOpen(false)}
          onJobCreated={newJob => {
            setJobs(prev => [newJob, ...prev.filter(j => j.id !== newJob.id)]);
            setSelectedJob(newJob);
            setSelectedJobId(newJob.id);
            setQuestions([]);
            setFigures([]);
            setPages([]);
            setLogs([]);
            setValidationReport(null);
            triggerToast(`Job "${newJob.testName}" started in background!`);
          }}
          onBatchCreated={(createdJobs, batchId) => {
            const createdIds = new Set(createdJobs.map(j => j.id));
            setJobs(prev => [...createdJobs, ...prev.filter(j => !createdIds.has(j.id))]);
            setFocusedBatchId(batchId);
            if (createdJobs[0]) {
              setSelectedJob(createdJobs[0]);
              setSelectedJobId(createdJobs[0].id);
              setQuestions([]);
              setFigures([]);
              setPages([]);
              setLogs([]);
              setValidationReport(null);
            }
            triggerToast(
              `Uploaded ${createdJobs.length} PDF${createdJobs.length === 1 ? '' : 's'} into separate jobs. Processing PDF #1 sequentially...`
            );
            setTimeout(() => {
              fetchJobs();
            }, 600);
          }}
        />
      )}

      {isSettingsOpen && (
        <Parser2SettingsModal
          onClose={() => setIsSettingsOpen(false)}
          onSaved={() => triggerToast('Settings saved.')}
        />
      )}

      {isValidationModalOpen && validationReport && (
        <Parser2ValidationModal
          report={validationReport}
          onClose={() => setIsValidationModalOpen(false)}
          onSelectQuestion={num => {
            setActiveTab('questions');
            setSearchQuery(String(num));
          }}
        />
      )}

      {isPublishModalOpen && selectedJob && (
        <Parser2PublishModal
          job={selectedJob}
          questions={questions}
          validationReport={validationReport}
          onClose={() => setIsPublishModalOpen(false)}
          onReviewIncomplete={() => {
            setActiveTab('questions');
            setQuestionFilter('needs_review');
          }}
          onSuccess={testId => {
            triggerToast(`Published to Student CBT engine (Test ID: ${testId})!`);
            fetchJobs();
            fetchJobDetails(selectedJob.id);
          }}
        />
      )}

      <Parser2ManualImportModal
        isOpen={isManualImportOpen}
        onClose={() => setIsManualImportOpen(false)}
        existingJobs={jobs}
        activeJobId={selectedJobId || undefined}
        onImportSuccess={importedJob => {
          setJobs(prev => [importedJob, ...prev.filter(j => j.id !== importedJob.id)]);
          setSelectedJob(importedJob);
          setSelectedJobId(importedJob.id);
          fetchJobs();
          fetchJobDetails(importedJob.id);
          fetchJobQuestionsAndFigures(importedJob.id);
          triggerToast(`Imported ${importedJob.totalQuestions} question(s) into "${importedJob.testName}".`);
        }}
      />

      {editingQuestion && selectedJob && (
        <Parser2QuestionEditModal
          jobId={selectedJob.id}
          question={editingQuestion}
          totalPages={selectedJob.totalPages || 100}
          initialShowSourceViewer={copyFromPageMode}
          onClose={() => {
            setEditingQuestion(null);
            setCopyFromPageMode(false);
          }}
          onQuestionSync={syncedQ => {
            setQuestions(prev => prev.map(q => (q.id === syncedQ.id ? syncedQ : q)));
            setEditingQuestion(syncedQ);
            fetchJobQuestionsAndFigures(selectedJob.id);
            fetchJobDetails(selectedJob.id);
          }}
          onOpenCropModal={(q, targetOption, initialPlacement) => {
            setRecropTargetOption(targetOption);
            setRecropInitialPlacement(initialPlacement);
            setRecroppingQuestion(q);
          }}
          onSave={updatedQ => {
            setQuestions(prev => prev.map(q => (q.id === updatedQ.id ? updatedQ : q)));
            setEditingQuestion(null);
            setCopyFromPageMode(false);
            triggerToast(`Saved edits for Question ${updatedQ.questionNumber} (marked Manually Edited).`);
            fetchJobDetails(selectedJob.id);
          }}
        />
      )}

      {recroppingQuestion && selectedJob && (
        <Parser2CropModal
          jobId={selectedJob.id}
          question={recroppingQuestion}
          totalPages={selectedJob.totalPages}
          targetOption={recropTargetOption}
          initialPlacement={recropInitialPlacement}
          onClose={() => {
            setRecroppingQuestion(null);
            setRecropTargetOption(undefined);
            setRecropInitialPlacement(undefined);
          }}
          onQuestionUpdated={updatedQ => {
            setQuestions(prev => prev.map(q => (q.id === updatedQ.id ? updatedQ : q)));
            setRecroppingQuestion(updatedQ);
            if (editingQuestion && editingQuestion.id === updatedQ.id) {
              setEditingQuestion(updatedQ);
            }
            fetchJobQuestionsAndFigures(selectedJob.id);
            fetchJobDetails(selectedJob.id);
          }}
          onSuccess={(newFigUrl, updatedQuestion) => {
            setQuestions(prev =>
              prev.map(q => {
                if (q.id !== recroppingQuestion.id) return q;
                if (updatedQuestion) return updatedQuestion;
                if (recropTargetOption) {
                  return {
                    ...q,
                    optionFigures: { ...(q.optionFigures || {}), [recropTargetOption]: newFigUrl },
                    options: q.options.map(o =>
                      o.label === recropTargetOption ? { ...o, imageUrl: newFigUrl, isVisualOption: true } : o
                    )
                  };
                }
                return { ...q, figureUrl: newFigUrl };
              })
            );
            if (editingQuestion && editingQuestion.id === recroppingQuestion.id && updatedQuestion) {
              setEditingQuestion(updatedQuestion);
            }
            const labelInfo = recropTargetOption ? `Option ${recropTargetOption} of ` : '';
            triggerToast(`Figure cropped & attached to ${labelInfo}Question ${recroppingQuestion.questionNumber}!`);
            setRecroppingQuestion(null);
            setRecropTargetOption(undefined);
            setRecropInitialPlacement(undefined);
            fetchJobQuestionsAndFigures(selectedJob.id);
            fetchJobDetails(selectedJob.id);
          }}
        />
      )}

      {/* Re-extract Preview & Comparison Modal (Never silently overwrites verified/edited questions) */}
      {reExtractPreview && (
        <div className="fixed inset-0 z-[95] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-black font-['Outfit',sans-serif]">
                  Re-extract Preview — Q{reExtractPreview.before.questionNumber} ({reExtractPreview.mode === 'options' ? 'Options Only' : reExtractPreview.mode === 'question' ? 'Question Stem & Diagram' : 'Full Question'})
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Review extracted changes side-by-side before saving. Your database record is untouched until you click Accept.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReExtractPreview(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {(reExtractPreview.wasManuallyEdited || reExtractPreview.wasVerified) && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Protection Notice:</strong> This question was previously{' '}
                    {reExtractPreview.wasManuallyEdited ? 'manually edited' : 'verified'}. Click{' '}
                    <strong>Accept &amp; Save Update</strong> only if the newly extracted version is better.
                  </span>
                </div>
              )}

              {reExtractPreview.changesSummary.length > 0 && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                  <div className="font-bold mb-1">Detected Improvements:</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {reExtractPreview.changesSummary.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Current Version */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wide text-slate-600">Current Saved Version</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                      {reExtractPreview.before.verificationStatus}
                    </span>
                  </div>
                  <div className="text-xs text-slate-800 whitespace-pre-wrap bg-white p-2.5 rounded-lg border border-slate-200">
                    {reExtractPreview.before.questionText || '(Empty stem)'}
                  </div>
                  {reExtractPreview.before.figureUrl && (
                    <img
                      src={reExtractPreview.before.figureUrl}
                      alt="Current figure"
                      className="max-h-32 mx-auto object-contain rounded border border-slate-200 bg-white p-1"
                    />
                  )}
                  <div className="space-y-1.5">
                    {(reExtractPreview.before.options || []).map(opt => {
                      const img = opt.imageUrl || reExtractPreview.before.optionFigures?.[opt.label];
                      const txt = (opt.value || opt.text || '').trim();
                      return (
                        <div key={opt.label} className="text-xs p-2 rounded-lg bg-white border border-slate-200 flex items-start gap-2">
                          <span className="font-black text-slate-500">({opt.label})</span>
                          <div className="flex-1 min-w-0">
                            {txt ? <span>{txt}</span> : !img ? <span className="text-rose-500 italic">Missing</span> : null}
                            {img && <img src={img} alt={`Current Option ${opt.label}`} className="max-h-14 mt-1 object-contain rounded border" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {reExtractPreview.before.structuredTable?.rows?.length ? (
                    <div className="text-[11px] font-semibold text-slate-600">
                      Data Table: {reExtractPreview.before.structuredTable.rows.length} rows
                    </div>
                  ) : null}
                </div>

                {/* Newly Extracted Preview */}
                <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50/40 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wide text-emerald-800">Newly Extracted Preview</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      {reExtractPreview.after.verificationStatus}
                    </span>
                  </div>
                  <div className="text-xs text-slate-900 whitespace-pre-wrap bg-white p-2.5 rounded-lg border border-emerald-200">
                    {reExtractPreview.after.questionText || '(Empty stem)'}
                  </div>
                  {reExtractPreview.after.figureUrl && (
                    <img
                      src={reExtractPreview.after.figureUrl}
                      alt="Extracted figure"
                      className="max-h-32 mx-auto object-contain rounded border border-emerald-200 bg-white p-1"
                    />
                  )}
                  <div className="space-y-1.5">
                    {(reExtractPreview.after.options || []).map(opt => {
                      const img = opt.imageUrl || reExtractPreview.after.optionFigures?.[opt.label];
                      const txt = (opt.value || opt.text || '').trim();
                      return (
                        <div key={opt.label} className="text-xs p-2 rounded-lg bg-white border border-emerald-200 flex items-start gap-2">
                          <span className="font-black text-emerald-700">({opt.label})</span>
                          <div className="flex-1 min-w-0">
                            {txt ? <span>{txt}</span> : !img ? <span className="text-rose-500 italic">Missing</span> : null}
                            {img && <img src={img} alt={`Preview Option ${opt.label}`} className="max-h-14 mt-1 object-contain rounded border" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {reExtractPreview.after.structuredTable?.rows?.length ? (
                    <div className="text-[11px] font-semibold text-emerald-800">
                      Data Table: {reExtractPreview.after.structuredTable.rows.length} rows
                    </div>
                  ) : reExtractPreview.before.structuredTable?.rows?.length ? (
                    <div className="text-[11px] font-semibold text-emerald-700">
                      Bogus duplicate Data Table removed
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isAcceptingReExtract}
                onClick={() => setReExtractPreview(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition cursor-pointer"
              >
                Discard (Keep Existing)
              </button>
              <button
                type="button"
                disabled={isAcceptingReExtract}
                onClick={handleConfirmReExtractPreview}
                className="px-4 py-2 text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition shadow-sm cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isAcceptingReExtract ? 'Saving...' : 'Accept & Save Update'}
              </button>
            </div>
          </div>
        </div>
      )}
      <AdminD1SqlModal state={d1SqlModal} onClose={() => setD1SqlModal(null)} />
    </div>
  );
};
