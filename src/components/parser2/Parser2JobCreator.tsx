import React, { useState, useRef } from 'react';
import {
  X,
  UploadCloud,
  FileText,
  Cpu,
  AlertCircle,
  Layers,
  Key,
  Files,
  Plus,
  Trash2,
  RefreshCw,
  CheckCircle2,
  Loader2,
  ArrowRight
} from 'lucide-react';
import { Parser2Subject, Parser2OcrEngine, Parser2Job } from '../../services/parser2/types';
import { getAdminRequestHeaders } from '../../lib/firebase';

const MAX_BATCH_FILES = 3;

type BatchUploadItemStatus = 'inspecting' | 'ready' | 'uploading' | 'uploaded' | 'failed';

interface BatchQueueItem {
  localId: string;
  file: File;
  testName: string;
  subject: Parser2Subject;
  pageCount: number | null;
  uploadStatus: BatchUploadItemStatus;
  errorMessage?: string;
  createdJobId?: string;
}

interface Parser2JobCreatorProps {
  onClose: () => void;
  onJobCreated: (newJob: Parser2Job) => void;
  initialMode?: 'single' | 'batch';
  onBatchCreated?: (createdJobs: Parser2Job[], batchId: string) => void;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Lightweight client-side PDF signature check & page count estimator.
 * Never blocks upload; exact page count is also confirmed server-side via pdfjs on upload.
 */
async function inspectPdfFile(file: File): Promise<{ validPdf: boolean; pageCount: number | null }> {
  try {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const headLen = Math.min(bytes.length, 1024);
    let headStr = '';
    for (let i = 0; i < headLen; i++) {
      headStr += String.fromCharCode(bytes[i]);
    }
    if (!headStr.includes('%PDF-')) {
      return { validPdf: false, pageCount: null };
    }

    // For very large PDFs (> 40MB), skip full text scan in browser and let server count pages
    if (bytes.length > 40 * 1024 * 1024) {
      return { validPdf: true, pageCount: null };
    }

    const decoder = new TextDecoder('latin1');
    const text = decoder.decode(bytes);

    // Check /Type /Pages ... /Count N (often gives exact root page tree count even with compressed streams)
    let maxPagesTreeCount = 0;
    const pagesTreeRegex = /\/Type\s*\/Pages\b[\s\S]{0,400}?\/Count\s+(\d+)/g;
    let m: RegExpExecArray | null;
    while ((m = pagesTreeRegex.exec(text)) !== null) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n) && n > maxPagesTreeCount && n < 5000) {
        maxPagesTreeCount = n;
      }
    }
    if (maxPagesTreeCount > 0) {
      return { validPdf: true, pageCount: maxPagesTreeCount };
    }

    // Fallback: count individual /Type /Page objects
    const leafMatches = text.match(/\/Type\s*\/Page(?![sA-Za-z0-9_])/g);
    if (leafMatches && leafMatches.length > 0 && leafMatches.length < 5000) {
      return { validPdf: true, pageCount: leafMatches.length };
    }

    return { validPdf: true, pageCount: null };
  } catch {
    return { validPdf: true, pageCount: null };
  }
}

export const Parser2JobCreator: React.FC<Parser2JobCreatorProps> = ({
  onClose,
  onJobCreated,
  initialMode = 'single',
  onBatchCreated
}) => {
  const [mode, setMode] = useState<'single' | 'batch'>(initialMode);

  // Shared Parsing & Verification Engine settings
  const [subject, setSubject] = useState<Parser2Subject>('Combined');
  const [ocrEngine, setOcrEngine] = useState<Parser2OcrEngine>('gemini');
  const [geminiModel, setGeminiModel] = useState('gemini-4-hydrogen');
  const [enableGeminiVerification, setEnableGeminiVerification] = useState(true);
  const [autoScanAnswerKey, setAutoScanAnswerKey] = useState(true);
  const [allowProviderFallback, setAllowProviderFallback] = useState(true);

  // Single-PDF Mode state (preserved identically)
  const [testName, setTestName] = useState('');
  const [chapter, setChapter] = useState('');
  const [questionRange, setQuestionRange] = useState('');
  const [questionPdfFile, setQuestionPdfFile] = useState<File | null>(null);
  const [solutionPdfFile, setSolutionPdfFile] = useState<File | null>(null);
  const [answerKeyFile, setAnswerKeyFile] = useState<File | null>(null);
  const [answerKeyText, setAnswerKeyText] = useState('');

  // Batch Upload Mode state (2–3 independent PDFs)
  const [batchName, setBatchName] = useState('');
  const [batchItems, setBatchItems] = useState<BatchQueueItem[]>([]);
  const [isDraggingBatch, setIsDraggingBatch] = useState(false);
  const [replacingItemId, setReplacingItemId] = useState<string | null>(null);

  // Submission state
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const qFileInputRef = useRef<HTMLInputElement>(null);
  const solFileInputRef = useRef<HTMLInputElement>(null);
  const akFileInputRef = useRef<HTMLInputElement>(null);
  const batchFileInputRef = useRef<HTMLInputElement>(null);
  const replaceFileInputRef = useRef<HTMLInputElement>(null);

  const addFilesToBatch = async (incomingFiles: FileList | File[]) => {
    setError(null);
    const list = Array.from(incomingFiles || []);
    if (list.length === 0) return;

    const remainingSlots = MAX_BATCH_FILES - batchItems.length;
    if (remainingSlots <= 0) {
      setError(`Batch upload supports up to ${MAX_BATCH_FILES} PDFs at a time. Remove or replace a PDF first.`);
      return;
    }

    const pdfOnly = list.filter(
      f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfOnly.length === 0) {
      setError('Only PDF files (.pdf) can be added to a batch.');
      return;
    }

    if (pdfOnly.length > remainingSlots) {
      setError(
        `You selected ${pdfOnly.length} PDFs, but only ${remainingSlots} slot(s) remain (max ${MAX_BATCH_FILES} PDFs per batch). Added the first ${remainingSlots}.`
      );
    }

    const accepted = pdfOnly.slice(0, remainingSlots);
    const staged: BatchQueueItem[] = accepted.map((file, idx) => ({
      localId: `bitem-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      testName: file.name.replace(/\.pdf$/i, '').trim() || `NEET Test ${batchItems.length + idx + 1}`,
      subject,
      pageCount: null,
      uploadStatus: 'inspecting'
    }));

    setBatchItems(prev => [...prev, ...staged]);

    // Inspect PDF header & page count asynchronously for each staged file
    for (const item of staged) {
      const info = await inspectPdfFile(item.file);
      setBatchItems(prev =>
        prev.map(existing => {
          if (existing.localId !== item.localId) return existing;
          if (!info.validPdf) {
            return {
              ...existing,
              pageCount: null,
              uploadStatus: 'failed',
              errorMessage: 'Invalid PDF header. Replace or remove this file.'
            };
          }
          return {
            ...existing,
            pageCount: info.pageCount,
            uploadStatus: 'ready',
            errorMessage: undefined
          };
        })
      );
    }
  };

  const handleReplaceBatchFile = async (localId: string, file: File) => {
    setError(null);
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Replacement file must be a valid .pdf document.');
      return;
    }

    setBatchItems(prev =>
      prev.map(item =>
        item.localId === localId
          ? {
              ...item,
              file,
              testName: file.name.replace(/\.pdf$/i, '').trim() || item.testName,
              pageCount: null,
              uploadStatus: 'inspecting',
              errorMessage: undefined
            }
          : item
      )
    );

    const info = await inspectPdfFile(file);
    setBatchItems(prev =>
      prev.map(item => {
        if (item.localId !== localId) return item;
        if (!info.validPdf) {
          return {
            ...item,
            pageCount: null,
            uploadStatus: 'failed',
            errorMessage: 'Invalid PDF header. Choose another PDF file.'
          };
        }
        return {
          ...item,
          pageCount: info.pageCount,
          uploadStatus: 'ready',
          errorMessage: undefined
        };
      })
    );
  };

  const handleRemoveBatchItem = (localId: string) => {
    setBatchItems(prev => prev.filter(item => item.localId !== localId));
    setError(null);
  };

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionPdfFile) {
      setError('Please upload the question paper PDF.');
      return;
    }

    setIsUploading(true);
    setError(null);
    setUploadProgress('Uploading PDF & optional keys to secure storage...');

    try {
      const formData = new FormData();
      formData.append('testName', testName.trim() || questionPdfFile.name.replace(/\.pdf$/i, ''));
      formData.append('subject', subject);
      formData.append('chapter', chapter.trim());
      formData.append('questionRange', questionRange.trim());
      formData.append('ocrEngine', ocrEngine);
      formData.append('geminiModel', geminiModel);
      formData.append('enableGeminiVerification', String(enableGeminiVerification));
      formData.append('autoScanAnswerKey', String(autoScanAnswerKey));
      formData.append('allowProviderFallback', String(allowProviderFallback));
      formData.append('questionPdf', questionPdfFile);

      if (solutionPdfFile) {
        formData.append('solutionPdf', solutionPdfFile);
      }
      if (answerKeyFile) {
        formData.append('answerKeyFile', answerKeyFile);
      }
      if (answerKeyText.trim()) {
        formData.append('answerKeyText', answerKeyText.trim());
      }

      setUploadProgress('Creating persistent job & starting background extraction...');

      const res = await fetch('/api/parser2/jobs', {
        method: 'POST',
        headers: getAdminRequestHeaders(),
        body: formData
      });

      const data = await res.json();
      if (data.success && data.job) {
        onJobCreated(data.job);
        onClose();
      } else {
        setError(data.error || 'Failed to create parsing job.');
      }
    } catch (err: any) {
      setError(err.message || 'Error communicating with server.');
    } finally {
      setIsUploading(false);
      setUploadProgress('');
    }
  };

  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (batchItems.length === 0) {
      setError('Please select 2–3 PDF files to upload in batch mode.');
      return;
    }
    const invalidItems = batchItems.filter(i => i.uploadStatus === 'failed' && !i.createdJobId);
    if (invalidItems.length > 0) {
      setError('Remove or replace invalid PDF files before starting the batch.');
      return;
    }

    setIsUploading(true);
    setError(null);

    const batchId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const batchCreatedAt = new Date().toISOString();
    const resolvedBatchName =
      batchName.trim() ||
      `Batch (${batchItems.length} PDF${batchItems.length === 1 ? '' : 's'}) — ${new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short'
      })}`;

    const createdJobs: Parser2Job[] = [];
    let failedCount = 0;

    try {
      // Step 1: Upload each PDF separately into its own independent Parser2Job (NEVER merge PDFs)
      for (let idx = 0; idx < batchItems.length; idx++) {
        const item = batchItems[idx];
        setUploadProgress(`Uploading PDF ${idx + 1} of ${batchItems.length}: ${item.file.name}...`);
        setBatchItems(prev =>
          prev.map(x => (x.localId === item.localId ? { ...x, uploadStatus: 'uploading', errorMessage: undefined } : x))
        );

        try {
          const formData = new FormData();
          formData.append('testName', item.testName.trim() || item.file.name.replace(/\.pdf$/i, ''));
          formData.append('subject', item.subject);
          formData.append('chapter', '');
          formData.append('questionRange', '');
          formData.append('ocrEngine', ocrEngine);
          formData.append('geminiModel', geminiModel);
          formData.append('enableGeminiVerification', String(enableGeminiVerification));
          formData.append('autoScanAnswerKey', String(autoScanAnswerKey));
          formData.append('allowProviderFallback', String(allowProviderFallback));
          formData.append('questionPdf', item.file);
          formData.append('batchId', batchId);
          formData.append('batchName', resolvedBatchName);
          formData.append('batchOrder', String(idx + 1));
          formData.append('batchTotal', String(batchItems.length));
          formData.append('batchCreatedAt', batchCreatedAt);
          formData.append('deferStart', 'true');

          const res = await fetch('/api/parser2/jobs', {
            method: 'POST',
            headers: getAdminRequestHeaders(),
            body: formData
          });
          const data = await res.json();

          if (res.ok && data.success && data.job) {
            createdJobs.push(data.job);
            setBatchItems(prev =>
              prev.map(x =>
                x.localId === item.localId
                  ? {
                      ...x,
                      uploadStatus: 'uploaded',
                      pageCount: data.job.totalPages || x.pageCount,
                      createdJobId: data.job.id,
                      errorMessage: undefined
                    }
                  : x
              )
            );
          } else {
            failedCount++;
            setBatchItems(prev =>
              prev.map(x =>
                x.localId === item.localId
                  ? { ...x, uploadStatus: 'failed', errorMessage: data.error || `Upload failed (HTTP ${res.status})` }
                  : x
              )
            );
          }
        } catch (itemErr: any) {
          failedCount++;
          setBatchItems(prev =>
            prev.map(x =>
              x.localId === item.localId
                ? { ...x, uploadStatus: 'failed', errorMessage: itemErr?.message || 'Network error during upload' }
                : x
            )
          );
        }
      }

      if (createdJobs.length === 0) {
        setError('None of the selected PDFs could be uploaded. Please check the errors above and retry.');
        return;
      }

      // Step 2: Start sequential batch processing (strictly 1 PDF at a time)
      setUploadProgress('All files uploaded. Starting PDF #1 sequentially (remaining PDFs queued)...');
      await fetch(`/api/parser2/batches/${encodeURIComponent(batchId)}/start`, {
        method: 'POST',
        headers: getAdminRequestHeaders()
      }).catch(() => {});

      if (onBatchCreated) {
        onBatchCreated(createdJobs, batchId);
      } else if (createdJobs[0]) {
        onJobCreated(createdJobs[0]);
      }

      if (failedCount === 0) {
        onClose();
      } else {
        setError(
          `Started batch for ${createdJobs.length} uploaded PDF(s), but ${failedCount} PDF(s) failed to upload. You can close this dialog to monitor the uploaded tests.`
        );
      }
    } finally {
      setIsUploading(false);
      setUploadProgress('');
    }
  };

  const hasInvalidBatchItems = batchItems.some(i => i.uploadStatus === 'failed' && !i.createdJobId);
  const isInspectingBatch = batchItems.some(i => i.uploadStatus === 'inspecting');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full flex flex-col shadow-2xl overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150 max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black shadow-xs shrink-0">
              {mode === 'batch' ? <Files className="w-5 h-5" /> : <Layers className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black text-slate-900 font-['Outfit',sans-serif] truncate">
                {mode === 'batch'
                  ? 'Batch Upload Mode — 2–3 Separate PDF Jobs'
                  : 'New Parsing Job — NCERTify AI Parser 3.0'}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {mode === 'batch'
                  ? 'Upload 2–3 PDFs together; each PDF runs sequentially as its own independent test job'
                  : 'Persistent background extraction with Mistral OCR + Gemini Vision + PyMuPDF'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            className="p-2 min-h-[40px] min-w-[40px] text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-xl transition cursor-pointer flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher Bar */}
        <div className="px-5 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 w-full sm:w-auto">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => {
                setMode('single');
                setError(null);
              }}
              className={`flex-1 sm:flex-none min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                mode === 'single'
                  ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              <span>Single PDF</span>
            </button>

            <button
              type="button"
              disabled={isUploading}
              onClick={() => {
                setMode('batch');
                setError(null);
              }}
              className={`flex-1 sm:flex-none min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                mode === 'batch'
                  ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Files className="w-3.5 h-3.5 text-indigo-600" />
              <span>Batch Upload (2–3 PDFs)</span>
            </button>
          </div>

          {mode === 'batch' && (
            <span className="hidden sm:inline-block text-[11px] font-bold text-slate-500 tabular-nums whitespace-nowrap">
              Selected: {batchItems.length} / {MAX_BATCH_FILES} PDFs
            </span>
          )}
        </div>

        {error && (
          <div className="px-5 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'single' ? (
          /* ======================== SINGLE PDF FORM (PRESERVED) ======================== */
          <form onSubmit={handleSingleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Test Name & Subject */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Test Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={testName}
                  onChange={e => setTestName(e.target.value)}
                  required
                  className="w-full bg-white text-slate-900 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-blue-500 outline-hidden placeholder-slate-400"
                  placeholder="e.g. NEET UG Major Test-09"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Subject Scope</label>
                <select
                  value={subject}
                  onChange={e => setSubject(e.target.value as Parser2Subject)}
                  className="w-full bg-white text-slate-900 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-blue-500 outline-hidden"
                >
                  <option value="Combined">Combined (Physics + Chemistry + Biology - 180 Qs)</option>
                  <option value="Physics">Physics (45 Qs)</option>
                  <option value="Chemistry">Chemistry (45 Qs)</option>
                  <option value="Biology">Biology (90 Qs)</option>
                </select>
              </div>
            </div>

            {/* Chapter & Question Range */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Chapter / Topic (Optional)</label>
                <input
                  type="text"
                  value={chapter}
                  onChange={e => setChapter(e.target.value)}
                  className="w-full bg-white text-slate-900 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-blue-500 outline-hidden placeholder-slate-400"
                  placeholder="e.g. Full Syllabus or Laws of Motion"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Expected Question Range <span className="text-slate-400 font-normal">(Optional — Auto-detect)</span>
                </label>
                <input
                  type="text"
                  value={questionRange}
                  onChange={e => setQuestionRange(e.target.value)}
                  className="w-full bg-white text-slate-900 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-blue-500 outline-hidden placeholder-slate-400"
                  placeholder="Auto-detect from PDF (or e.g. 1-45, 1-180)"
                />
              </div>
            </div>

            {/* Upload Question PDF Box */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Upload Question Paper PDF <span className="text-rose-500">*</span>
              </label>
              <div
                onClick={() => qFileInputRef.current?.click()}
                className={`p-4 border-2 border-dashed rounded-2xl text-center cursor-pointer transition ${
                  questionPdfFile
                    ? 'border-emerald-500 bg-emerald-50/30'
                    : 'border-slate-300 hover:border-blue-500 bg-slate-50/50 hover:bg-blue-50/20'
                }`}
              >
                <input
                  ref={qFileInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={e => {
                    if (e.target.files && e.target.files[0]) {
                      setQuestionPdfFile(e.target.files[0]);
                      if (!testName) setTestName(e.target.files[0].name.replace(/\.pdf$/i, ''));
                    }
                  }}
                />
                <UploadCloud className={`w-8 h-8 mx-auto mb-1.5 ${questionPdfFile ? 'text-emerald-600' : 'text-slate-400'}`} />
                {questionPdfFile ? (
                  <div>
                    <div className="text-xs font-black text-emerald-800">{questionPdfFile.name}</div>
                    <div className="text-[11px] text-emerald-600 font-semibold">
                      {formatFileSize(questionPdfFile.size)} · Ready for durable background processing
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="text-xs font-bold text-slate-700">Click to upload Question PDF</div>
                    <div className="text-[11px] text-slate-500">Supports multi-column, scanned, or bilingual NEET papers up to 150MB</div>
                  </div>
                )}
              </div>
            </div>

            {/* Upload Solution PDF & Separate Answer Key (Optional) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Solution PDF (Optional)
                </label>
                <div
                  onClick={() => solFileInputRef.current?.click()}
                  className={`p-3 border border-dashed rounded-xl text-center cursor-pointer transition min-h-[60px] flex items-center justify-center ${
                    solutionPdfFile
                      ? 'border-emerald-500 bg-emerald-50/30'
                      : 'border-slate-300 hover:border-blue-500 bg-slate-50/30'
                  }`}
                >
                  <input
                    ref={solFileInputRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    className="hidden"
                    onChange={e => {
                      if (e.target.files && e.target.files[0]) {
                        setSolutionPdfFile(e.target.files[0]);
                      }
                    }}
                  />
                  {solutionPdfFile ? (
                    <div className="flex items-center justify-between w-full px-1 text-xs font-bold text-emerald-800">
                      <span className="truncate">{solutionPdfFile.name}</span>
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          setSolutionPdfFile(null);
                        }}
                        className="text-slate-400 hover:text-rose-600 ml-2 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Attach Solutions PDF</span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Answer Key PDF / Image / TXT (Optional)
                </label>
                <div
                  onClick={() => akFileInputRef.current?.click()}
                  className={`p-3 border border-dashed rounded-xl text-center cursor-pointer transition min-h-[60px] flex items-center justify-center ${
                    answerKeyFile
                      ? 'border-emerald-500 bg-emerald-50/30'
                      : 'border-slate-300 hover:border-blue-500 bg-slate-50/30'
                  }`}
                >
                  <input
                    ref={akFileInputRef}
                    type="file"
                    accept=".pdf,application/pdf,image/*,.txt"
                    className="hidden"
                    onChange={e => {
                      if (e.target.files && e.target.files[0]) {
                        setAnswerKeyFile(e.target.files[0]);
                      }
                    }}
                  />
                  {answerKeyFile ? (
                    <div className="flex items-center justify-between w-full px-1 text-xs font-bold text-emerald-800">
                      <span className="truncate">{answerKeyFile.name}</span>
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          setAnswerKeyFile(null);
                        }}
                        className="text-slate-400 hover:text-rose-600 ml-2 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Upload Answer Key PDF / Image / TXT</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Paste Answer Key Text */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Paste Answer Key Text (Optional — supports 1. (A), 2: B, 3-C, or 1-4 numbering)
              </label>
              <textarea
                rows={2}
                value={answerKeyText}
                onChange={e => setAnswerKeyText(e.target.value)}
                className="w-full bg-white text-slate-900 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono focus:ring-2 focus:ring-blue-500 outline-hidden placeholder-slate-400 resize-none"
                placeholder="e.g. 1. A, 2. C, 3. (2), 4-D ... (Leave blank if no separate key yet; missing answers are safely flagged without guessing)"
              />
            </div>

            {/* Engine & Verification Options */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
              <span className="text-xs font-black uppercase tracking-wider text-slate-600 block">
                Parsing &amp; Verification Engine
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Primary Extraction Provider</label>
                  <select
                    value={ocrEngine}
                    onChange={e => setOcrEngine(e.target.value as Parser2OcrEngine)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-hidden"
                  >
                    <option value="gemini">Gemini Vision Direct (Recommended)</option>
                    <option value="hybrid">Hybrid (Mistral OCR + Gemini Verification)</option>
                    <option value="mistral">Mistral OCR Only</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Gemini Model</label>
                  <select
                    value={geminiModel}
                    onChange={e => setGeminiModel(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-hidden"
                  >
                    <option value="gemini-4-hydrogen">gemini-4-hydrogen (Fast Multimodal)</option>
                    <option value="gemini-4-argon">gemini-4-argon</option>
                    <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableGeminiVerification}
                    onChange={e => setEnableGeminiVerification(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span>Enable Gemini multimodal verification for formulas, symbols &amp; structures</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoScanAnswerKey}
                    onChange={e => setAutoScanAnswerKey(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span>Auto-scan entire PDF for inline or end-of-document Answer Keys</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowProviderFallback}
                    onChange={e => setAllowProviderFallback(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span>Allow explicit logged fallback on provider/model rate limits (never silent)</span>
                </label>
              </div>
            </div>

            {/* Upload Progress Bar */}
            {isUploading && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between text-xs font-black text-blue-900">
                  <span>{uploadProgress}</span>
                  <span>In Progress</span>
                </div>
                <div className="w-full bg-blue-200 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-blue-600 h-full w-2/3 animate-pulse" />
                </div>
              </div>
            )}

            {/* Footer Controls */}
            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isUploading}
                className="min-h-[42px] px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isUploading || !questionPdfFile}
                className="min-h-[42px] px-6 py-2.5 text-xs font-black text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl transition shadow-xs cursor-pointer flex items-center gap-2"
              >
                <Cpu className="w-4 h-4" />
                {isUploading ? 'Queueing Job...' : 'Start Background Pipeline'}
              </button>
            </div>
          </form>
        ) : (
          /* ======================== BATCH UPLOAD FORM (2–3 INDEPENDENT PDFs) ======================== */
          <form onSubmit={handleBatchSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Hidden file inputs */}
            <input
              ref={batchFileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              multiple
              className="hidden"
              onChange={e => {
                if (e.target.files && e.target.files.length > 0) {
                  addFilesToBatch(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <input
              ref={replaceFileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={e => {
                if (replacingItemId && e.target.files && e.target.files[0]) {
                  handleReplaceBatchFile(replacingItemId, e.target.files[0]);
                }
                setReplacingItemId(null);
                e.target.value = '';
              }}
            />

            {/* Batch Name & Default Subject */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Batch Label <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={batchName}
                  onChange={e => setBatchName(e.target.value)}
                  disabled={isUploading}
                  className="w-full bg-white text-slate-900 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-blue-500 outline-hidden placeholder-slate-400"
                  placeholder="e.g. Sunday Major Series (3 Tests)"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Default Subject for New PDFs</label>
                <select
                  value={subject}
                  onChange={e => setSubject(e.target.value as Parser2Subject)}
                  disabled={isUploading}
                  className="w-full bg-white text-slate-900 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-blue-500 outline-hidden"
                >
                  <option value="Combined">Combined (Physics + Chemistry + Biology)</option>
                  <option value="Physics">Physics</option>
                  <option value="Chemistry">Chemistry</option>
                  <option value="Biology">Biology</option>
                </select>
              </div>
            </div>

            {/* Multi-PDF Drop Zone (visible while fewer than 3 PDFs selected) */}
            {batchItems.length < MAX_BATCH_FILES && (
              <div
                onClick={() => !isUploading && batchFileInputRef.current?.click()}
                onDragOver={e => {
                  e.preventDefault();
                  if (!isUploading) setIsDraggingBatch(true);
                }}
                onDragLeave={() => setIsDraggingBatch(false)}
                onDrop={e => {
                  e.preventDefault();
                  setIsDraggingBatch(false);
                  if (!isUploading && e.dataTransfer.files?.length) {
                    addFilesToBatch(e.dataTransfer.files);
                  }
                }}
                className={`p-4 border-2 border-dashed rounded-xl text-center transition ${
                  isUploading
                    ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                    : isDraggingBatch
                    ? 'border-blue-600 bg-blue-50/50 cursor-pointer'
                    : 'border-slate-300 hover:border-blue-500 bg-slate-50/50 hover:bg-blue-50/20 cursor-pointer'
                }`}
              >
                <UploadCloud className="w-7 h-7 mx-auto mb-1.5 text-blue-600" />
                <div className="text-xs font-bold text-slate-800">
                  {batchItems.length === 0
                    ? 'Click or drop 2–3 Question Paper PDFs here'
                    : `Add another PDF (${batchItems.length}/${MAX_BATCH_FILES} selected)`}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Each PDF creates its own separate parsing job and runs sequentially (1 at a time) for maximum accuracy
                </div>
              </div>
            )}

            {/* Selected Batch Queue */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-800">
                  Batch Queue ({batchItems.length} / {MAX_BATCH_FILES} PDFs)
                </span>
                {batchItems.length > 0 && batchItems.length < MAX_BATCH_FILES && !isUploading && (
                  <button
                    type="button"
                    onClick={() => batchFileInputRef.current?.click()}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Another PDF</span>
                  </button>
                )}
              </div>

              {batchItems.length === 0 ? (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 text-xs text-slate-500 text-center">
                  No PDFs queued yet. Select up to 3 test PDFs to parse them separately in sequence.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
                  {batchItems.map((item, idx) => (
                    <div key={item.localId} className="p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 h-6 rounded-md bg-slate-900 text-white text-[11px] font-black flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate" title={item.file.name}>
                              {item.file.name}
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                              <span>{formatFileSize(item.file.size)}</span>
                              <span>·</span>
                              <span>
                                {item.uploadStatus === 'inspecting'
                                  ? 'Counting pages...'
                                  : item.pageCount
                                  ? `${item.pageCount} page${item.pageCount === 1 ? '' : 's'}`
                                  : 'Page count on upload'}
                              </span>
                              <span>·</span>
                              <span
                                className={`font-bold ${
                                  item.uploadStatus === 'uploaded'
                                    ? 'text-emerald-700'
                                    : item.uploadStatus === 'uploading'
                                    ? 'text-blue-700'
                                    : item.uploadStatus === 'failed'
                                    ? 'text-rose-700'
                                    : 'text-slate-600'
                                }`}
                              >
                                {item.uploadStatus === 'inspecting'
                                  ? 'Inspecting...'
                                  : item.uploadStatus === 'ready'
                                  ? idx === 0
                                    ? 'Ready (Starts 1st)'
                                    : `Ready (Queued #${idx + 1})`
                                  : item.uploadStatus === 'uploading'
                                  ? 'Uploading...'
                                  : item.uploadStatus === 'uploaded'
                                  ? 'Uploaded · Queued'
                                  : 'Failed'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {item.uploadStatus === 'uploading' ? (
                            <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                          ) : item.uploadStatus === 'uploaded' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isUploading}
                                onClick={() => {
                                  setReplacingItemId(item.localId);
                                  replaceFileInputRef.current?.click();
                                }}
                                className="min-h-[34px] px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                title="Replace this PDF"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Replace</span>
                              </button>
                              <button
                                type="button"
                                disabled={isUploading}
                                onClick={() => handleRemoveBatchItem(item.localId)}
                                className="min-h-[34px] min-w-[34px] p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                                title="Remove PDF from batch"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {item.errorMessage && (
                        <div className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                          {item.errorMessage}
                        </div>
                      )}

                      {/* Per-PDF Test Name & Subject */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="sm:col-span-2">
                          <input
                            type="text"
                            value={item.testName}
                            disabled={isUploading || item.uploadStatus === 'uploaded'}
                            onChange={e =>
                              setBatchItems(prev =>
                                prev.map(x => (x.localId === item.localId ? { ...x, testName: e.target.value } : x))
                              )
                            }
                            placeholder={`Test ${idx + 1} Name`}
                            className="w-full bg-slate-50 text-slate-900 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold focus:bg-white focus:ring-2 focus:ring-blue-500 outline-hidden"
                          />
                        </div>
                        <div>
                          <select
                            value={item.subject}
                            disabled={isUploading || item.uploadStatus === 'uploaded'}
                            onChange={e =>
                              setBatchItems(prev =>
                                prev.map(x =>
                                  x.localId === item.localId
                                    ? { ...x, subject: e.target.value as Parser2Subject }
                                    : x
                                )
                              )
                            }
                            className="w-full bg-slate-50 text-slate-900 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold focus:bg-white focus:ring-2 focus:ring-blue-500 outline-hidden"
                          >
                            <option value="Combined">Combined</option>
                            <option value="Physics">Physics</option>
                            <option value="Chemistry">Chemistry</option>
                            <option value="Biology">Biology</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sequential Guarantee Notice */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 leading-relaxed flex items-start gap-2">
              <ArrowRight className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-900">Separate Sequential Processing:</strong> All selected PDFs upload first into separate job IDs (never merged). PDF #1 parses completely before PDF #2 starts automatically. If any PDF fails, its progress is preserved and the next PDF continues automatically.
              </span>
            </div>

            {/* Shared Engine & Verification Options */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
              <span className="text-xs font-black uppercase tracking-wider text-slate-600 block">
                Parsing &amp; Verification Engine (Applied to Each Job)
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Primary Extraction Provider</label>
                  <select
                    value={ocrEngine}
                    onChange={e => setOcrEngine(e.target.value as Parser2OcrEngine)}
                    disabled={isUploading}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-hidden"
                  >
                    <option value="gemini">Gemini Vision Direct (Recommended)</option>
                    <option value="hybrid">Hybrid (Mistral OCR + Gemini Verification)</option>
                    <option value="mistral">Mistral OCR Only</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Gemini Model</label>
                  <select
                    value={geminiModel}
                    onChange={e => setGeminiModel(e.target.value)}
                    disabled={isUploading}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-hidden"
                  >
                    <option value="gemini-4-hydrogen">gemini-4-hydrogen (Fast Multimodal)</option>
                    <option value="gemini-4-argon">gemini-4-argon</option>
                    <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableGeminiVerification}
                    onChange={e => setEnableGeminiVerification(e.target.checked)}
                    disabled={isUploading}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span>Enable Gemini multimodal verification for formulas, symbols &amp; structures</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoScanAnswerKey}
                    onChange={e => setAutoScanAnswerKey(e.target.checked)}
                    disabled={isUploading}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span>Auto-scan each PDF independently for inline or end-of-document Answer Keys</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowProviderFallback}
                    onChange={e => setAllowProviderFallback(e.target.checked)}
                    disabled={isUploading}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span>Allow explicit logged fallback on provider/model rate limits</span>
                </label>
              </div>
            </div>

            {/* Batch Upload Progress */}
            {isUploading && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between text-xs font-black text-blue-900">
                  <span className="truncate">{uploadProgress}</span>
                  <span className="shrink-0 ml-2">Uploading</span>
                </div>
                <div className="w-full bg-blue-200 h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`bg-blue-600 h-full transition-all duration-300 ${
                      batchItems.length === 0
                        ? 'w-0'
                        : batchItems.filter(i => i.uploadStatus === 'uploaded').length >= batchItems.length
                        ? 'w-full'
                        : batchItems.filter(i => i.uploadStatus === 'uploaded').length === 2
                        ? 'w-2/3'
                        : batchItems.filter(i => i.uploadStatus === 'uploaded').length === 1
                        ? batchItems.length === 2
                          ? 'w-1/2'
                          : 'w-1/3'
                        : 'w-1/6'
                    }`}
                  />
                </div>
              </div>
            )}

            {/* Footer Controls */}
            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isUploading}
                className="min-h-[42px] px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isUploading || batchItems.length === 0 || hasInvalidBatchItems || isInspectingBatch}
                className="min-h-[42px] px-6 py-2.5 text-xs font-black text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl transition shadow-xs cursor-pointer flex items-center gap-2 whitespace-nowrap"
              >
                <Files className="w-4 h-4" />
                {isUploading
                  ? 'Uploading Batch...'
                  : `Upload & Queue ${batchItems.length || ''} PDF${batchItems.length === 1 ? '' : 's'} Sequentially`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
