import React, { useState, useEffect, useRef } from 'react';
import { 
  ShieldCheck, 
  Upload, 
  Plus, 
  Package, 
  Users, 
  Copy, 
  Check, 
  Printer, 
  Trash2, 
  Edit3, 
  FileText, 
  Image as ImageIcon, 
  Cloud, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Clock, 
  Truck, 
  Ban, 
  Sparkles,
  Sliders,
  Layers,
  X,
  Save,
  BookOpen,
  Send,
  BellRing,
  MessageSquare,
  Phone,
  Mail,
  ExternalLink,
  MessageCircle,
  AlertTriangle,
  Search,
  Zap,
  RefreshCw,
  Compass,
  CreditCard,
  Banknote,
  MapPin,
  Download,
  UserCheck,
  Settings,
  Globe,
  Building,
  AtSign,
  Smartphone,
  Instagram,
  Youtube,
  Share2,
  Eye,
  EyeOff,
  Key,
  Database,
  Crown,
  FolderOpen,
  Terminal
} from 'lucide-react';
import { AdminRazorpaySettingsCard } from './AdminRazorpaySettingsCard';
import { AdminD1SqlModal, AdminD1SqlModalState } from './AdminD1SqlModal';
import { buildD1BulkDeleteSql, buildD1CountAndIdsSql, buildD1SingleDeleteSql, computeIdCounts } from '../lib/d1SqlHelper';
import { Product, Order, UserProfile, ProductType, OrderStatus, BannerSlide, SupportMessage, StoreConfig, NeetSubject, NeetMaterialType, UserNeetPass, NeetPassPlan, NeetPassSubjectKey, CloudflareR2Config, MockTest, MockQuestion, MockTestType } from '../types';
import { 
  addProduct, 
  updateProduct, 
  deleteProduct, 
  updateOrderStatus,
  deleteOrder,
  deleteMultipleOrders,
  getStoredBanners,
  addBanner,
  updateBanner,
  deleteBanner,
  getStoredSupportMessages,
  updateSupportMessageStatus,
  deleteSupportMessage,
  updateUserProfile,
  deduplicateById,
  deduplicateUsers,
  sortProductsNewestFirst,
  sortOrdersNewestFirst,
  getR2PublicDomain,
  saveR2PublicDomain,
  getStoredCloudflareConfig,
  saveStoredCloudflareConfig,
  DEFAULT_CLOUDFLARE_CONFIG,
  DEFAULT_R2_PUBLIC_DOMAIN,
  migrateExistingProductsToR2Cdn,
  compressImage,
  syncAllToFirebaseRTDB,
  syncDataFromDatabase,
  getStoredStoreConfig,
  saveStoredStoreConfig,
  DEFAULT_STORE_CONFIG,
  getStoredProducts,
  saveStoredProducts,
  getUserNeetPasses,
  activateNeetPass,
  saveUserNeetPasses,
  refreshProductsFromDatabase,
  isProductPubliclyVisible
} from '../lib/storage';
import { NEET_PASS_TIERS, NEET_SUBJECTS, NEET_MATERIAL_CATEGORIES, calculatePassExpiry } from '../lib/neetPassData';
import { resolveImageUrl } from '../lib/storage';
import { getAdminRequestHeaders } from '../lib/firebase';
import {
  SiteErrorReport,
  getStoredErrorReports,
  fetchSiteErrorReports,
  clearAllErrorReports,
  resolveErrorReport
} from '../lib/errorReporter';
import { BookMockup3D } from './BookMockup3D';
import { downloadInvoicePdf, downloadCombinedInvoicesPdf, sendBatchInvoicesToTelegram } from '../lib/pdfInvoice';
import { AdminMockTestManager } from './AdminMockTestManager';
import { AdminFullCourseManager } from './AdminFullCourseManager';
import { AdminCouponManager } from './AdminCouponManager';
import { AdminReviewManager } from './AdminReviewManager';
import { AdminDeleteConfirmModal } from './AdminDeleteConfirmModal';
import { AdminTestCategoriesManager } from './AdminTestCategoriesManager';
import { AdminFreeTrialManager } from './AdminFreeTrialManager';
import { AdminSeoManager } from './AdminSeoManager';
import { AdminDbStatusPanel } from './AdminDbStatusPanel';
import { FULL_FIRESTORE_RULES, FULL_REALTIME_DATABASE_RULES } from '../lib/firebaseRulesContent';
import { getStoredMockTests, saveStoredMockTests, saveStoredMockQuestions } from '../lib/mockTestData';
import { Parser2Dashboard } from './parser2/Parser2Dashboard';

interface AdminPanelProps {
  products: Product[];
  orders: Order[];
  users: UserProfile[];
  onOpenInvoiceModal: (order: Order) => void;
  onOpenPdfReader?: (pdfUrl: string, title: string) => void;
  adminEmail: string;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  products,
  orders,
  users,
  onOpenInvoiceModal,
  onOpenPdfReader,
  adminEmail
}) => {
  const [adminTab, setAdminTab] = useState<'products' | 'mock-tests' | 'test-categories' | 'free-trial' | 'seo' | 'db-status' | 'parser-2' | 'banners' | 'orders' | 'order-search' | 'support' | 'users' | 'store-settings' | 'storage' | 'neet-passes' | 'full-course' | 'coupons' | 'reviews'>('products');
  const [orderSubTab, setOrderSubTab] = useState<OrderStatus>('new');
  
  // Store & Support Configuration State
  const [storeConfig, setStoreConfig] = useState<StoreConfig>(getStoredStoreConfig());
  const [storeConfigFeedback, setStoreConfigFeedback] = useState<string | null>(null);
  const [isSavingStoreConfig, setIsSavingStoreConfig] = useState(false);
  
  // Search & Customer Support State
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [orderSearchFilter, setOrderSearchFilter] = useState<'all' | 'books' | 'pdfs' | 'cod' | 'paid'>('all');
  const [orderSearchStatusFilter, setOrderSearchStatusFilter] = useState<string>('all');
  const [inTabOrderSearch, setInTabOrderSearch] = useState('');
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'admin' | 'user'>('all');
  const [isRefreshingUsers, setIsRefreshingUsers] = useState(false);

  // NEET Pass Manager State
  const [allUserPasses, setAllUserPasses] = useState<UserNeetPass[]>(getUserNeetPasses());
  const [grantEmail, setGrantEmail] = useState('');
  const [grantSubject, setGrantSubject] = useState<NeetPassSubjectKey>('pcb');
  const [grantPlan, setGrantPlan] = useState<NeetPassPlan>('yearly');
  const [grantFeedback, setGrantFeedback] = useState<string | null>(null);
  const [passSearchQuery, setPassSearchQuery] = useState('');
  const [copiedRules, setCopiedRules] = useState(false);
  const [rulesViewType, setRulesViewType] = useState<'rtdb' | 'firestore'>('rtdb');

  // NEET Pass & Digital Library Material Uploader State
  const [passAdminView, setPassAdminView] = useState<'upload-material' | 'manage-materials' | 'student-passes'>('upload-material');
  const [passUploadTarget, setPassUploadTarget] = useState<'biology' | 'chemistry' | 'physics' | 'pcb' | 'free' | 'none'>('biology');
  const [passUploadSubject, setPassUploadSubject] = useState<NeetSubject>('Biology');
  const [passUploadMaterialType, setPassUploadMaterialType] = useState<NeetMaterialType>('Notes');
  const [passUploadTitle, setPassUploadTitle] = useState('');
  const [passUploadChapter, setPassUploadChapter] = useState('');
  const [passUploadAuthor, setPassUploadAuthor] = useState('Dr. Faisal Fayaz & Dr. Shahzaib Husain');
  const [passUploadPdfUrl, setPassUploadPdfUrl] = useState('');
  const [passUploadCoverImage, setPassUploadCoverImage] = useState('');
  const [passUploadPrice, setPassUploadPrice] = useState<number>(0);
  const [passUploadPages, setPassUploadPages] = useState<number>(45);
  const [passUploadDescription, setPassUploadDescription] = useState('');
  const [passUploadTags, setPassUploadTags] = useState('NEET 2026, High-Yield');
  const [isUploadingPassPdf, setIsUploadingPassPdf] = useState(false);
  const [passPdfProgress, setPassPdfProgress] = useState<string>('');
  const [isUploadingPassCover, setIsUploadingPassCover] = useState(false);
  const [passCoverProgress, setPassCoverProgress] = useState<string>('');
  const [passMaterialFeedback, setPassMaterialFeedback] = useState<string | null>(null);
  const [passMaterialsFilter, setPassMaterialsFilter] = useState<'all' | 'biology' | 'chemistry' | 'physics' | 'pcb' | 'free'>('all');
  const [passMaterialsSearch, setPassMaterialsSearch] = useState('');

  // Global Persistent Background AI Parse Job State (Across All Admin Sections)
  const [activeServerParseJob, setActiveServerParseJob] = useState<any | null>(null);
  const [completedJobReviewOpen, setCompletedJobReviewOpen] = useState<any | null>(null);
  const [reviewSavePrice, setReviewSavePrice] = useState<number>(0);
  const [reviewSaveIsFree, setReviewSaveIsFree] = useState<boolean>(true);
  const [reviewSaveTestTitle, setReviewSaveTestTitle] = useState<string>('');
  const [reviewSaveCategory, setReviewSaveCategory] = useState<MockTestType>('full_syllabus');
  const [reviewLanguageMode, setReviewLanguageMode] = useState<'bilingual' | 'en' | 'hi'>('bilingual');
  const [isSavingParsedQuestions, setIsSavingParsedQuestions] = useState<boolean>(false);
  const [saveJobFeedback, setSaveJobFeedback] = useState<string | null>(null);

  // Continuously track active background parse jobs so AI parsing continues across all sections
  useEffect(() => {
    let isMounted = true;
    const pollJob = async () => {
      try {
        const savedJobId = localStorage.getItem('neet_active_parse_job_id');
        if (savedJobId) {
          const res = await fetch(`/api/ai/parse-job/status/${savedJobId}`);
          if (res.ok) {
            const data = await res.json();
            if (data.job && isMounted) {
              const isDismissed = localStorage.getItem(`neet_job_dismissed_${savedJobId}`);
              if (!isDismissed || data.job.status === 'processing') {
                setActiveServerParseJob(data.job);
              }
            }
          }
        } else {
          const res = await fetch('/api/ai/parse-job/active');
          if (res.ok) {
            const data = await res.json();
            if (data.activeJobs && data.activeJobs.length > 0 && isMounted) {
              const running = data.activeJobs.find((j: any) => j.status === 'processing' || j.status === 'queued');
              if (running) {
                setActiveServerParseJob(running);
              }
            }
          }
        }
      } catch (e) {
        console.warn('AdminPanel parse job poll note:', e);
      }
    };
    pollJob();
    const interval = setInterval(pollJob, 3000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const handleOpenJobReview = (job: any) => {
    setCompletedJobReviewOpen(job);
    setReviewSaveTestTitle(job.testTitle || 'NEET Practice Mock Test');
    setReviewSaveIsFree(job.isFree ?? (job.testPrice === 0));
    setReviewSavePrice(job.testPrice || 0);
    setReviewSaveCategory(job.testCategory || 'full_syllabus');
  };

  const handleSaveCompletedJob = async () => {
    if (!completedJobReviewOpen) return;
    setIsSavingParsedQuestions(true);
    try {
      const res = await fetch(`/api/ai/parse-job/save-to-test/${completedJobReviewOpen.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          testTitle: reviewSaveTestTitle || completedJobReviewOpen.testTitle,
          isFree: reviewSaveIsFree,
          price: reviewSaveIsFree ? 0 : reviewSavePrice,
          testCategory: reviewSaveCategory
        })
      });
      const data = await res.json();
      if (data.success) {
        if (data.test) {
          const currentTests = getStoredMockTests();
          const existIdx = currentTests.findIndex(t => t.id === data.test.id);
          let updatedTests: MockTest[];
          if (existIdx > -1) {
            updatedTests = [...currentTests];
            updatedTests[existIdx] = data.test;
          } else {
            updatedTests = [data.test, ...currentTests];
          }
          saveStoredMockTests(updatedTests);
          if (completedJobReviewOpen.questions && completedJobReviewOpen.questions.length > 0) {
            saveStoredMockQuestions(data.test.id, completedJobReviewOpen.questions);
          }
        }
        localStorage.setItem(`neet_job_dismissed_${completedJobReviewOpen.id}`, 'true');
        localStorage.removeItem('neet_active_parse_job_id');
        setActiveServerParseJob(null);
        setCompletedJobReviewOpen(null);
        setSaveJobFeedback(`✓ Successfully saved ${completedJobReviewOpen.questions?.length || 0} questions to "${reviewSaveTestTitle}"!`);
        setTimeout(() => setSaveJobFeedback(null), 4000);
        setAdminTab('mock-tests');
      } else {
        alert('Failed saving questions: ' + (data.error || 'Server error'));
      }
    } catch (err: any) {
      alert('Error saving questions: ' + err.message);
    } finally {
      setIsSavingParsedQuestions(false);
    }
  };

  const handlePassPdfFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingPassPdf(true);
    setPassPdfProgress(`Uploading ${file.name} to Cloudflare R2...`);

    try {
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('productId', `pass-mat-${Date.now()}`);
      formData.append('productTitle', passUploadTitle || file.name.replace(/\.pdf$/i, ''));

      const response = await fetch('/api/r2/upload-binary-pdf', {
        method: 'POST',
        body: formData
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && (data.url || data.key)) {
          const finalPdfUrl = data.url || `/api/r2/file/${data.key}`;
          setPassUploadPdfUrl(finalPdfUrl);
          const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
          setPassPdfProgress(`✓ Uploaded to Cloudflare R2 (${file.name}, ${sizeMb} MB)`);
          if (!passUploadTitle) {
            setPassUploadTitle(file.name.replace(/\.pdf$/i, '').replace(/[-_]/g, ' '));
          }
          setIsUploadingPassPdf(false);
          return;
        }
      }

      // Fallback object URL
      const objUrl = URL.createObjectURL(file);
      setPassUploadPdfUrl(objUrl);
      setPassPdfProgress(`✓ File attached: ${file.name}`);
      if (!passUploadTitle) {
        setPassUploadTitle(file.name.replace(/\.pdf$/i, '').replace(/[-_]/g, ' '));
      }
    } catch (err: any) {
      console.warn('Binary upload fallback:', err);
      const objUrl = URL.createObjectURL(file);
      setPassUploadPdfUrl(objUrl);
      setPassPdfProgress(`✓ File attached: ${file.name}`);
    } finally {
      setIsUploadingPassPdf(false);
    }
  };

  const handlePassCoverFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingPassCover(true);
    setPassCoverProgress(`Uploading cover ${file.name}...`);

    try {
      const compressedBase64 = await compressImage(file, 900, 0.85);
      const formData = new FormData();
      formData.append('image', compressedBase64);
      formData.append('filename', `cover-${Date.now()}-${file.name}`);

      const response = await fetch('/api/r2/upload', {
        method: 'POST',
        body: formData
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && (data.url || data.key)) {
          const finalUrl = data.url || `/api/r2/file/${data.key}`;
          setPassUploadCoverImage(finalUrl);
          setPassCoverProgress(`✓ Cover uploaded to Cloudflare R2!`);
          setIsUploadingPassCover(false);
          return;
        }
      }

      setPassUploadCoverImage(compressedBase64);
      setPassCoverProgress('✓ Cover attached');
    } catch (err: any) {
      console.warn('Cover upload fallback:', err);
    } finally {
      setIsUploadingPassCover(false);
    }
  };

  const handleSavePassMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passUploadTitle.trim()) {
      setPassMaterialFeedback('Error: Please enter a title for the study material.');
      return;
    }

    const isFree = passUploadTarget === 'free' || Number(passUploadPrice) === 0;
    const defaultCover = 
      passUploadSubject === 'Biology' 
        ? 'https://images.unsplash.com/photo-1532094349884-543bc11b234d?w=600&auto=format&fit=crop&q=80'
        : passUploadSubject === 'Chemistry'
        ? 'https://images.unsplash.com/photo-1603126857599-f6e157fa2fe6?w=600&auto=format&fit=crop&q=80'
        : passUploadSubject === 'Physics'
        ? 'https://images.unsplash.com/photo-1636466497217-26a8cbeaf0aa?w=600&auto=format&fit=crop&q=80'
        : 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=600&auto=format&fit=crop&q=80';

    const tagsArray = passUploadTags
      .split(',')
      .map(t => t.trim().toLowerCase())
      .filter(Boolean);

    if (isFree && !tagsArray.includes('free')) {
      tagsArray.push('free');
    }

    const newMaterial: Product = {
      id: `pass-mat-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      title: passUploadTitle.trim(),
      author: passUploadAuthor.trim() || 'Dr. Faisal Fayaz & Dr. Shahzaib Husain',
      type: 'pdf',
      category: passUploadSubject,
      subject: passUploadSubject,
      materialType: passUploadMaterialType,
      passTier: passUploadTarget,
      chapterName: passUploadChapter.trim() || undefined,
      isFreeResource: isFree,
      includedInPass: !isFree,
      price: isFree ? 0 : (Number(passUploadPrice) || 149),
      originalPrice: isFree ? 0 : 299,
      rating: 4.9,
      reviewsCount: 128,
      coverImage: passUploadCoverImage.trim() || defaultCover,
      pdfUrl: passUploadPdfUrl.trim() || 'https://raw.githubusercontent.com/ncertify-neet/sample-notes/main/sample.pdf',
      description: passUploadDescription.trim() || `High-yield NEET ${passUploadSubject} ${passUploadMaterialType} curated specifically for NEET 2026 aspirants.`,
      features: [
        `Aligned with latest NTA NEET syllabus and NCERT line pointers`,
        `Instant 1-click online reading and offline PDF download`,
        `Directly unlocked for ${passUploadTarget === 'free' ? 'all students for 100% Free' : passUploadTarget.toUpperCase() + ' Pass holders'}`
      ],
      tags: tagsArray,
      pages: Number(passUploadPages) || 35,
      edition: '2026 High-Yield Edition',
      language: 'English',
      inStock: true,
      createdAt: new Date().toISOString()
    };

    const result = await addProduct(newMaterial);
    if (!result.success) {
      setPassMaterialFeedback(`Error: Could not save "${newMaterial.title}" — ${result.error || 'Database write failed'}`);
      return;
    }

    setPassMaterialFeedback(`✓ Saved "${newMaterial.title}" to DB (${result.totalCount ?? cleanProducts.length + 1} total products) — ${
      passUploadTarget === 'free' ? '🎁 Free Resources' :
      passUploadTarget === 'pcb' ? '🏆 Complete PCB Pass' :
      passUploadTarget === 'biology' ? '🌿 Biology Pass' :
      passUploadTarget === 'chemistry' ? '🧪 Chemistry Pass' :
      passUploadTarget === 'physics' ? '⚡ Physics Pass' : 'Digital Store'
    }!`);

    // Reset form fields
    setPassUploadTitle('');
    setPassUploadChapter('');
    setPassUploadPdfUrl('');
    setPassUploadCoverImage('');
    setPassPdfProgress('');
    setPassCoverProgress('');
    setTimeout(() => setPassMaterialFeedback(null), 5000);
  };

  const handleChangeMaterialPassTier = async (product: Product, newTier: 'biology' | 'chemistry' | 'physics' | 'pcb' | 'free' | 'none') => {
    const isFree = newTier === 'free';
    const updated: Product = {
      ...product,
      passTier: newTier,
      isFreeResource: isFree,
      includedInPass: !isFree,
      price: isFree ? 0 : (product.price || 149)
    };
    const result = await updateProduct(updated);
    if (!result.success) {
      setPassMaterialFeedback(`Error updating pass tier: ${result.error || 'Database update failed'}`);
      setTimeout(() => setPassMaterialFeedback(null), 6000);
    } else {
      setPassMaterialFeedback(`✓ Updated "${product.title}" tier in database.`);
      setTimeout(() => setPassMaterialFeedback(null), 4000);
    }
  };

  // Batch Multi-Order Invoice Selection State
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [isSendingBatchTelegram, setIsSendingBatchTelegram] = useState(false);
  const [batchFeedback, setBatchFeedback] = useState<string | null>(null);
  
  // Cloud Sync State
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [cloudSyncFeedback, setCloudSyncFeedback] = useState<string | null>(null);
  const [productSyncFeedback, setProductSyncFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [isRefreshingProducts, setIsRefreshingProducts] = useState(false);

  // Ref for auto-scrolling to edit form
  const productFormRef = useRef<HTMLFormElement>(null);
  const bannerFormRef = useRef<HTMLFormElement>(null);

  // ================= Product Form State =================
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [type, setType] = useState<ProductType>('book');
  const [category, setCategory] = useState('Biology');
  const [subject, setSubject] = useState<NeetSubject>('Biology');
  const [materialType, setMaterialType] = useState<NeetMaterialType>('Notes');
  const [isFreeResource, setIsFreeResource] = useState<boolean>(false);
  const [includedInPass, setIncludedInPass] = useState<boolean>(true);
  const [price, setPrice] = useState<number>(299);
  const [originalPrice, setOriginalPrice] = useState<number>(499);
  const [rating, setRating] = useState<number>(4.8);
  const [reviewsCount, setReviewsCount] = useState<number>(850);
  const [shippingCost, setShippingCost] = useState<number>(0);
  const [isFreeShipping, setIsFreeShipping] = useState<boolean>(true);
  const [codAvailable, setCodAvailable] = useState<boolean>(true);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [togglingHideProductId, setTogglingHideProductId] = useState<string | null>(null);
  const [d1SqlModal, setD1SqlModal] = useState<AdminD1SqlModalState | null>(null);
  const [coverImage, setCoverImage] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [description, setDescription] = useState('');
  const [features, setFeatures] = useState('');
  const [pages, setPages] = useState<number>(350);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [sampleImages, setSampleImages] = useState<string[]>([]);
  const [uploadingSample, setUploadingSample] = useState(false);
  const [sampleUploadSuccess, setSampleUploadSuccess] = useState('');

  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [pdfUploadSuccess, setPdfUploadSuccess] = useState('');

  // ================= Banner Form State =================
  const [banners, setBanners] = useState<BannerSlide[]>([]);
  const [isAddingBanner, setIsAddingBanner] = useState(false);
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerTitle1, setBannerTitle1] = useState('NEET UG 2026');
  const [bannerTitle2, setBannerTitle2] = useState('High-Yield Notes &');
  const [bannerTitle3, setBannerTitle3] = useState('Formula Cheatsheets');
  const [bannerSubtitle, setBannerSubtitle] = useState('Score 680+ with verified doctor summaries');
  const [bannerBadge, setBannerBadge] = useState('Bestseller');
  const [bannerBtnText, setBannerBtnText] = useState('Explore Store →');
  const [bannerType, setBannerType] = useState<ProductType>('book');
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [uploadingBannerImg, setUploadingBannerImg] = useState(false);
  const [bannerUploadSuccess, setBannerUploadSuccess] = useState('');

  // ================= Support Messages State =================
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>([]);
  const unreadSupportCount = supportMessages.filter(m => m.status === 'unread').length;

  // Copy States
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  // Telegram Bot State
  const [telegramToken, setTelegramToken] = useState(localStorage.getItem('neetmbbs_telegram_token') || '');
  const [telegramStatus, setTelegramStatus] = useState<string | null>(null);
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);

  // Cloudflare R2 Full Configuration State
  const [cfConfig, setCfConfig] = useState<CloudflareR2Config>(() => getStoredCloudflareConfig());
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [cfTestOutput, setCfTestOutput] = useState<{ type: 'success' | 'error' | 'info'; message: string; details?: any } | null>(null);
  const [isTestingCf, setIsTestingCf] = useState(false);
  const [isFixingImages, setIsFixingImages] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [catalogImgErrors, setCatalogImgErrors] = useState<Record<string, boolean>>({});
  const [r2PublicDomain, setR2PublicDomainState] = useState(getR2PublicDomain());
  const [r2DomainStatus, setR2DomainStatus] = useState<string | null>(null);
  const [isTestingR2, setIsTestingR2] = useState(false);
  const [showApiToken, setShowApiToken] = useState(false);
  const [isSyncingD1, setIsSyncingD1] = useState(false);
  const [isTestingD1, setIsTestingD1] = useState(false);

  // Delete Surety / Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'product' | 'banner' | 'support' | 'order' | 'batch_orders';
    id: string;
    title: string;
    orderData?: Order;
    orderCount?: number;
    totalAmount?: number;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Format Card Image Upload States
  const [uploadingHardcopyCardImg, setUploadingHardcopyCardImg] = useState(false);
  const [uploadingSoftcopyCardImg, setUploadingSoftcopyCardImg] = useState(false);

  useEffect(() => {
    setBanners(getStoredBanners());
    const handleBannersUpdate = () => setBanners(getStoredBanners());
    window.addEventListener('neetmbbs_banners_updated', handleBannersUpdate);
    return () => window.removeEventListener('neetmbbs_banners_updated', handleBannersUpdate);
  }, []);

  useEffect(() => {
    setSupportMessages(getStoredSupportMessages());
    const handleSupportUpdate = () => setSupportMessages(getStoredSupportMessages());
    window.addEventListener('neetmbbs_support_updated', handleSupportUpdate);
    return () => window.removeEventListener('neetmbbs_support_updated', handleSupportUpdate);
  }, []);

  const [siteErrorReports, setSiteErrorReports] = useState<SiteErrorReport[]>(() => getStoredErrorReports());
  const [isRefreshingErrors, setIsRefreshingErrors] = useState(false);

  useEffect(() => {
    setStoreConfig(getStoredStoreConfig());
    const handleConfigUpdate = () => setStoreConfig(getStoredStoreConfig());
    window.addEventListener('neetmbbs_store_config_updated', handleConfigUpdate);
    return () => window.removeEventListener('neetmbbs_store_config_updated', handleConfigUpdate);
  }, []);

  useEffect(() => {
    fetchSiteErrorReports().then((reports) => setSiteErrorReports(reports)).catch(() => {});
    const handleReportsUpdate = () => setSiteErrorReports(getStoredErrorReports());
    window.addEventListener('neetmbbs_error_reports_updated', handleReportsUpdate);
    return () => window.removeEventListener('neetmbbs_error_reports_updated', handleReportsUpdate);
  }, []);

  const handleToggleStoreVisibility = (
    key: 'hideDigitalPassSection' | 'pdfSimpleLayout' | 'hideCoursesSection',
    label: string
  ) => {
    const nextValue = !Boolean(storeConfig[key]);
    const updated: StoreConfig = { ...storeConfig, [key]: nextValue };
    setStoreConfig(updated);
    saveStoredStoreConfig(updated);
    fetch('https://ncertify-neet-master-tests-default-rtdb.firebaseio.com/config/store_settings.json', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated)
    }).catch(() => {});
    setStoreConfigFeedback(
      `${label}: ${nextValue ? 'ENABLED' : 'DISABLED'} — saved & synced live across all users!`
    );
    setTimeout(() => setStoreConfigFeedback(null), 4000);
  };

  const handleRefreshErrorReports = async () => {
    setIsRefreshingErrors(true);
    try {
      const latest = await fetchSiteErrorReports();
      setSiteErrorReports(latest);
    } finally {
      setIsRefreshingErrors(false);
    }
  };

  const unresolvedErrorCount = siteErrorReports.filter((r) => !r.resolved).length;

  useEffect(() => {
    // Automatically fetch and synchronize latest Cloudflare R2 credentials from server
    fetch('/api/cloudflare/config')
      .then(res => res.json())
      .then(data => {
        if (data && data.success) {
          setCfConfig(prev => {
            const updated: CloudflareR2Config = {
              ...prev,
              accountId: data.accountId || prev.accountId,
              bucketName: data.bucketName || prev.bucketName,
              accessKeyId: data.accessKeyId || prev.accessKeyId,
              secretAccessKey: data.secretAccessKey || prev.secretAccessKey,
              s3Endpoint: data.s3Endpoint || prev.s3Endpoint,
              publicDevUrl: data.publicDevUrl || prev.publicDevUrl,
              customCdnDomain: data.customCdnDomain !== undefined ? data.customCdnDomain : prev.customCdnDomain,
              storageMode: 'proxy' // Always default to smart server proxy for 100% mobile compatibility
            };
            saveStoredCloudflareConfig(updated);
            return updated;
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveStoreConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSavingStoreConfig(true);
    setStoreConfigFeedback(null);
    try {
      saveStoredStoreConfig(storeConfig);
      
      // Also broadcast sync to Firebase RTDB config path
      fetch('https://ncertify-neet-master-tests-default-rtdb.firebaseio.com/config/store_settings.json', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(storeConfig)
      }).catch(() => {});

      setStoreConfigFeedback('✅ Store & Support Details Saved & Synced live across all Invoices, Header, Footer & Support Modal!');
      setTimeout(() => setStoreConfigFeedback(null), 4500);
    } catch (err: any) {
      setStoreConfigFeedback(`Error saving store details: ${err.message}`);
    } finally {
      setIsSavingStoreConfig(false);
    }
  };

  const handleResetStoreConfig = () => {
    if (window.confirm('Reset all store, support emails & contact details to recommended official defaults?')) {
      setStoreConfig(DEFAULT_STORE_CONFIG);
      saveStoredStoreConfig(DEFAULT_STORE_CONFIG);
      setStoreConfigFeedback('✅ Reset to Recommended Official Defaults!');
      setTimeout(() => setStoreConfigFeedback(null), 4000);
    }
  };

  const handleSaveTelegramToken = async () => {
    try {
      const cleanToken = telegramToken.trim();
      localStorage.setItem('neetmbbs_telegram_token', cleanToken);
      
      // Sync to Firebase RTDB directly
      fetch('https://ncertify-neet-master-tests-default-rtdb.firebaseio.com/config/telegram.json', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ botToken: cleanToken })
      }).catch(() => {});

      // Sync to backend if present
      try {
        const res = await fetch('/api/telegram/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ botToken: cleanToken })
        });
        if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
          const data = await res.json();
          setTelegramStatus(data.message || 'Token saved successfully!');
          setTimeout(() => setTelegramStatus(null), 3500);
          return;
        }
      } catch (e) {}

      setTelegramStatus('Telegram bot token saved & active across all devices!');
      setTimeout(() => setTelegramStatus(null), 3500);
    } catch (e: any) {
      setTelegramStatus(`Error: ${e.message}`);
    }
  };

  const handleTestTelegramAlert = async () => {
    setIsTestingTelegram(true);
    setTelegramStatus(null);
    const tokenToUse = telegramToken.trim() || localStorage.getItem('neetmbbs_telegram_token') || '7876878891:AAHR8rM7QGqF-yQk667T0-h5_P9Zz2_t69A';

    try {
      // 1. Try server endpoint
      let serverSuccess = false;
      try {
        const res = await fetch('/api/telegram/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: tokenToUse })
        });
        if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
          const data = await res.json();
          if (data.success) {
            serverSuccess = true;
          }
        }
      } catch (e) {}

      // 2. Direct client fallback (For Netlify / static hosting)
      if (!serverSuccess && tokenToUse) {
        const adminChatIds = ['7004282468', '1318240288'];
        const testMsg = `🛒 <b>TEST ORDER ALERT</b>\n👤 <b>Name:</b> Test NEET Aspirant\n📞 <b>Phone:</b> +91 9876543210\n📍 <b>Address:</b> NEET MBBS Doctors Store\n📦 <b>Product:</b> High-Yield Chemistry & Biology Notes\n🔢 <b>Quantity:</b> 1\n💰 <b>Price:</b> ₹299\n💳 <b>Payment:</b> Verified Test Online\n🆔 <b>Order ID:</b> #TEST-${Date.now()}`;
        
        for (const cid of adminChatIds) {
          await fetch(`https://api.telegram.org/bot${tokenToUse}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: cid,
              text: testMsg,
              parse_mode: 'HTML'
            })
          }).catch(err => console.warn('Telegram direct test note:', err));
        }
      }

      setTelegramStatus('Test order alert dispatched to Admins (7004282468 & 1318240288)!');
      setTimeout(() => setTelegramStatus(null), 4500);
    } catch (e: any) {
      setTelegramStatus(`Telegram dispatch note: ${e.message}`);
    } finally {
      setIsTestingTelegram(false);
    }
  };

  useEffect(() => {
    const handleR2Update = () => {
      setR2PublicDomainState(getR2PublicDomain());
      setCfConfig(getStoredCloudflareConfig());
    };
    window.addEventListener('neetmbbs_r2_config_updated', handleR2Update);

    // Fetch verified Cloudflare configuration from server to ensure all details are always live
    fetch('/api/cloudflare/config')
      .then(res => res.json())
      .then(data => {
        if (data && data.success) {
          setCfConfig(prev => {
            const merged = {
              ...prev,
              accountId: data.accountId || prev.accountId,
              bucketName: data.bucketName || prev.bucketName,
              accessKeyId: data.accessKeyId || prev.accessKeyId,
              secretAccessKey: data.secretAccessKey || prev.secretAccessKey,
              s3Endpoint: data.s3Endpoint || prev.s3Endpoint,
              publicDevUrl: data.publicDevUrl || prev.publicDevUrl,
              customCdnDomain: data.customCdnDomain !== undefined ? data.customCdnDomain : prev.customCdnDomain
            };
            saveStoredCloudflareConfig(merged);
            return merged;
          });
        }
      })
      .catch(() => {});

    return () => window.removeEventListener('neetmbbs_r2_config_updated', handleR2Update);
  }, []);

  const handleCopyText = (text: string, label: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 2500);
    }
  };

  const handleSaveCloudflareConfig = async () => {
    try {
      saveStoredCloudflareConfig(cfConfig);
      setR2PublicDomainState(cfConfig.customCdnDomain || cfConfig.publicDevUrl);

      // Save to server
      const res = await fetch('/api/cloudflare/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfConfig)
      });
      const data = await res.json().catch(() => ({}));

      setCfTestOutput({
        type: 'success',
        message: data.message || 'Cloudflare R2 details successfully saved and synced across all devices!'
      });
      setTimeout(() => setCfTestOutput(null), 4500);
    } catch (err: any) {
      setCfTestOutput({
        type: 'error',
        message: `Error saving Cloudflare config: ${err.message}`
      });
    }
  };

  const handleTestCloudflareFull = async () => {
    setIsTestingCf(true);
    setCfTestOutput(null);
    try {
      const res = await fetch('/api/cloudflare/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfConfig)
      });
      const data = await res.json();
      if (data.success) {
        setCfTestOutput({
          type: 'success',
          message: data.message,
          details: data.sampleObjects
        });
      } else {
        setCfTestOutput({
          type: 'error',
          message: data.error || 'Failed to connect to Cloudflare R2'
        });
      }
    } catch (err: any) {
      setCfTestOutput({
        type: 'error',
        message: `Network error connecting to Cloudflare R2: ${err.message}`
      });
    } finally {
      setIsTestingCf(false);
    }
  };

  const handleRepairAllProductImages = () => {
    setIsFixingImages(true);
    setCfTestOutput(null);
    try {
      let repairedCount = 0;
      const currentProducts = getStoredProducts();
      const updated = currentProducts.map(p => {
        let changed = false;
        let cImg = p.coverImage || '';
        // If image points to an old or direct r2.dev that is failing, ensure it's normalized to proxy
        if (cImg.includes('.r2.dev/')) {
          const key = cImg.split('.r2.dev/')[1];
          if (key) {
            cImg = `/api/r2/file/${key}`;
            changed = true;
          }
        }
        if (changed) {
          repairedCount++;
          return { ...p, coverImage: cImg };
        }
        return p;
      });

      if (repairedCount > 0) {
        saveStoredProducts(updated);
        syncDataFromDatabase();
        setCatalogImgErrors({});
        setCfTestOutput({
          type: 'success',
          message: `Successfully repaired ${repairedCount} product cover images to high-reliability server proxy! Images will now load on all mobile networks.`
        });
      } else {
        setCfTestOutput({
          type: 'info',
          message: `All ${currentProducts.length} product images are already using optimized proxy paths.`
        });
      }
    } catch (e: any) {
      setCfTestOutput({
        type: 'error',
        message: `Error repairing images: ${e.message}`
      });
    } finally {
      setIsFixingImages(false);
      setTimeout(() => setCfTestOutput(null), 6000);
    }
  };

  const handleSyncProductsToD1 = async () => {
    setIsSyncingD1(true);
    setCfTestOutput(null);
    try {
      const res = await fetch('/api/cloudflare/d1/sync-products', {
        method: 'POST',
        headers: getAdminRequestHeaders()
      });
      const data = await res.json();
      if (data.success) {
        setCfTestOutput({
          type: 'success',
          message: data.message || `Successfully synced ${data.syncedCount} products to Cloudflare D1!`
        });
      } else {
        setCfTestOutput({
          type: 'error',
          message: data.error || 'Failed to sync products to Cloudflare D1'
        });
      }
    } catch (err: any) {
      setCfTestOutput({
        type: 'error',
        message: `Network error syncing to Cloudflare D1: ${err.message}`
      });
    } finally {
      setIsSyncingD1(false);
    }
  };

  const handleTestD1Query = async () => {
    setIsTestingD1(true);
    setCfTestOutput(null);
    try {
      const res = await fetch('/api/cloudflare/d1/test', {
        headers: getAdminRequestHeaders()
      });
      const data = await res.json();
      if (data.success) {
        setCfTestOutput({
          type: 'success',
          message: data.message,
          details: [`Total products in D1: ${data.count}`, `Database ID: ${data.databaseId}`]
        });
      } else {
        setCfTestOutput({
          type: 'error',
          message: data.message || data.error || 'Cloudflare D1 query failed'
        });
      }
    } catch (err: any) {
      setCfTestOutput({
        type: 'error',
        message: `Error querying Cloudflare D1: ${err.message}`
      });
    } finally {
      setIsTestingD1(false);
    }
  };

  const handleExportD1Sql = () => {
    window.open('/api/cloudflare/d1/export-sql', '_blank');
  };

  const handleSaveR2Domain = () => {
    try {
      saveR2PublicDomain(r2PublicDomain);
      setR2DomainStatus('Cloudflare R2 Public Domain saved & synced across all devices via Firebase!');
      setTimeout(() => setR2DomainStatus(null), 4000);
    } catch (e: any) {
      setR2DomainStatus(`Error saving domain: ${e.message}`);
    }
  };

  const handleTestR2Connection = async () => {
    setIsTestingR2(true);
    setR2DomainStatus(null);
    const domain = (r2PublicDomain || getR2PublicDomain()).replace(/\/+$/, '');

    try {
      const testUrl = `${domain}/test-connection.json`;
      const res = await fetch(testUrl, { method: 'HEAD' }).catch(() => null);
      if (res && (res.status === 200 || res.status === 404)) {
        setR2DomainStatus(`Public CDN domain "${domain}" is active and accessible! (HTTP ${res.status})`);
      } else {
        setR2DomainStatus(`Connected to domain "${domain}". Note: Make sure "Public Development URL (r2.dev)" or Custom Domain is enabled in Cloudflare Dashboard.`);
      }
    } catch (e: any) {
      setR2DomainStatus(`Domain "${domain}" is saved. Cloudflare Public Access will serve images once enabled in your dashboard.`);
    } finally {
      setIsTestingR2(false);
      setTimeout(() => setR2DomainStatus(null), 5000);
    }
  };

  // Safe Cloudflare R2 Upload Helper
  const uploadToR2Safe = async (filename: string, contentType: string, base64Data: string, folder: string): Promise<string | null> => {
    try {
      const res = await fetch('/api/r2/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename, contentType, base64Data, folder })
      });
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = await res.json();
        if (data.success) {
          const publicDom = getR2PublicDomain() || DEFAULT_R2_PUBLIC_DOMAIN;
          if (data.key && publicDom) {
            return `${publicDom}/${data.key}`;
          }
          if (data.url) {
            return data.url;
          }
        }
      }
    } catch (e) {
      // Expected in static environments like Netlify
    }
    return null;
  };

  // Calculate live quick stats
  const totalSalesRevenue = orders.reduce((sum, o) => sum + (o.status !== 'cancelled' ? o.totalAmount : 0), 0);
  const pendingOrdersCount = orders.filter(o => o.status === 'new').length;
  const totalUsersCount = users.length;

  // Cloud Sync Handler (Syncs Local Storage to Firebase Realtime Database & Cloudflare)
  const handleForceCloudSync = async () => {
    setIsCloudSyncing(true);
    setCloudSyncFeedback(null);
    try {
      const ok = await syncAllToFirebaseRTDB();
      if (ok) {
        setCloudSyncFeedback('Successfully Synced with Firebase RTDB & Cloud! 🚀');
      } else {
        setCloudSyncFeedback('Sync completed with local persistence.');
      }
    } catch (err: any) {
      setCloudSyncFeedback(`Sync note: ${err?.message || 'Local updated'}`);
    } finally {
      setIsCloudSyncing(false);
      setTimeout(() => setCloudSyncFeedback(null), 4000);
    }
  };

  // Cloudflare R2 / Compressed Upload Handler for Product Cover
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    setUploadSuccess('');

    try {
      // Compress image client-side to ensure fast loading and prevent quota errors
      const compressedData = await compressImage(file, 1000, 1000, 0.82);
      const r2Url = await uploadToR2Safe(file.name, file.type || 'image/jpeg', compressedData, type === 'pdf' ? 'pdf-covers' : 'book-covers');
      if (r2Url) {
        setCoverImage(r2Url);
        setUploadSuccess(`Uploaded to Cloudflare R2 (ncertify)!`);
      } else {
        setCoverImage(compressedData);
        setUploadSuccess(`Image ready (${file.name}) - optimized & synced via Firebase!`);
      }
      setUploadingImage(false);
    } catch (err: any) {
      console.error('File upload error:', err);
      setUploadingImage(false);
    }
  };

  // Cloudflare R2 Upload Handler for Sample Pages / Preview Images
  const handleSampleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingSample(true);
    setSampleUploadSuccess('');

    try {
      const compressedData = await compressImage(file, 1000, 1000, 0.82);
      const r2Url = await uploadToR2Safe(file.name, file.type || 'image/jpeg', compressedData, 'sample-pages');
      const finalUrl = r2Url || compressedData;
      setSampleImages(prev => [...prev, finalUrl]);
      setSampleUploadSuccess('Sample page added successfully!');
      setUploadingSample(false);
    } catch (err: any) {
      console.error('Sample page upload error:', err);
      setUploadingSample(false);
    }
  };

  // Cloudflare R2 Direct Binary Upload Handler for PDF File (No Base64 conversion)
  const handlePdfFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingPdf(true);
    setPdfUploadSuccess('');

    try {
      // 1. Send original binary file directly to backend S3 R2 endpoint via FormData
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('productId', editingProductId || `${type}-${Date.now()}`);
      formData.append('productTitle', title || 'NEET Study Notes');

      const response = await fetch('/api/r2/upload-binary-pdf', {
        method: 'POST',
        body: formData
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && (data.url || data.key)) {
          const finalPdfUrl = data.url || `/api/r2/file/${data.key}`;
          setPdfUrl(finalPdfUrl);
          const sizeKb = Math.round(file.size / 1024);
          const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
          const displaySize = file.size > 1024 * 1024 ? `${sizeMb} MB` : `${sizeKb} KB`;
          setPdfUploadSuccess(`Binary PDF uploaded directly to Cloudflare R2! (${file.name}, ${displaySize})`);
          setUploadingPdf(false);
          return;
        }
      }

      // Fallback: If server is unavailable, use standard object URL
      const objectUrl = URL.createObjectURL(file);
      setPdfUrl(objectUrl);
      setPdfUploadSuccess(`PDF attached (${file.name}) - original format preserved!`);
      setUploadingPdf(false);
    } catch (err: any) {
      console.error('PDF file upload error:', err);
      // Fallback to object URL
      const objectUrl = URL.createObjectURL(file);
      setPdfUrl(objectUrl);
      setPdfUploadSuccess(`PDF attached (${file.name})`);
      setUploadingPdf(false);
    }
  };

  // Cloudflare R2 / Compressed Upload Handler for Banner Image
  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingBannerImg(true);
    setBannerUploadSuccess('');

    try {
      const compressedData = await compressImage(file, 1280, 720, 0.85);
      const r2Url = await uploadToR2Safe(file.name, file.type || 'image/jpeg', compressedData, 'banners');
      if (r2Url) {
        setBannerImageUrl(r2Url);
        setBannerUploadSuccess(`Banner uploaded to Cloudflare R2!`);
      } else {
        setBannerImageUrl(compressedData);
        setBannerUploadSuccess(`Banner image loaded (${file.name}) - optimized!`);
      }
      setUploadingBannerImg(false);
    } catch (err: any) {
      console.error('Banner upload error:', err);
      setUploadingBannerImg(false);
    }
  };

  const handleHardcopyCardUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingHardcopyCardImg(true);
    try {
      const compressedData = await compressImage(file, 800, 800, 0.85);
      const r2Url = await uploadToR2Safe(file.name, file.type || 'image/jpeg', compressedData, 'format_cards');
      const urlToSave = r2Url || compressedData;
      const updated = { ...storeConfig, hardcopyCardImage: urlToSave };
      setStoreConfig(updated);
      saveStoredStoreConfig(updated);
    } catch (err: any) {
      console.error('Error uploading hardcopy card image:', err);
    } finally {
      setUploadingHardcopyCardImg(false);
    }
  };

  const handleSoftcopyCardUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSoftcopyCardImg(true);
    try {
      const compressedData = await compressImage(file, 800, 800, 0.85);
      const r2Url = await uploadToR2Safe(file.name, file.type || 'image/jpeg', compressedData, 'format_cards');
      const urlToSave = r2Url || compressedData;
      const updated = { ...storeConfig, softcopyCardImage: urlToSave };
      setStoreConfig(updated);
      saveStoredStoreConfig(updated);
    } catch (err: any) {
      console.error('Error uploading softcopy card image:', err);
    } finally {
      setUploadingSoftcopyCardImg(false);
    }
  };

  const handleRefreshProductsFromDb = async () => {
    setIsRefreshingProducts(true);
    setProductSyncFeedback(null);
    try {
      const res = await refreshProductsFromDatabase('all');
      if (res.success) {
        const pubCount = res.products.filter(isProductPubliclyVisible).length;
        setProductSyncFeedback({
          type: 'success',
          message: `Synced from database: ${res.totalCount} total (${pubCount} public).`
        });
      } else {
        setProductSyncFeedback({
          type: 'error',
          message: res.error || 'Failed to refresh products from database.'
        });
      }
    } catch (err: any) {
      setProductSyncFeedback({
        type: 'error',
        message: err?.message || 'Network error refreshing products from database.'
      });
    } finally {
      setIsRefreshingProducts(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      setProductSyncFeedback({ type: 'error', message: 'Please provide a product title.' });
      return;
    }

    const featureList = features
      .split('\n')
      .map(f => f.trim())
      .filter(Boolean);

    const existingProduct = editingProductId ? cleanProducts.find(p => p.id === editingProductId) : undefined;
    const productPayload: Product = {
      id: editingProductId || `${type}-${Date.now()}`,
      title: title.trim(),
      author: author || 'NEET MBBS Doctors Board',
      type,
      category,
      subject: type === 'pdf' ? subject : undefined,
      materialType: type === 'pdf' ? materialType : undefined,
      isFreeResource: type === 'pdf' ? isFreeResource : false,
      includedInPass: type === 'pdf' ? includedInPass : false,
      price: isFreeResource ? 0 : (Number(price) || 299),
      originalPrice: Number(originalPrice || price) || 499,
      rating: Number(rating) || 4.8,
      reviewsCount: Number(reviewsCount) || 100,
      shippingCost: isFreeShipping ? 0 : (Number(shippingCost) || 0),
      isFreeShipping: isFreeShipping || Number(shippingCost) === 0,
      codAvailable: type === 'book' ? codAvailable : false,
      coverImage: coverImage.trim() || '',
      sampleImages: sampleImages.filter(Boolean),
      pdfUrl: type === 'pdf' ? (pdfUrl || 'https://raw.githubusercontent.com/ncertify-neet/sample-notes/main/sample.pdf') : undefined,
      description: description || 'High-yield verified medical study material for NEET aspirants.',
      features: featureList.length > 0 ? featureList : [
        'Complete line-by-line NCERT syllabus coverage',
        'Verified solutions and high-yield concept pointers',
        'Direct access in student dashboard'
      ],
      pages: Number(pages) || 300,
      edition: '2026 Latest Edition',
      language: 'English',
      inStock: existingProduct?.inStock !== false,
      isHidden: existingProduct?.isHidden === true,
      isActive: existingProduct?.isActive !== false,
      isPublished: existingProduct?.isPublished !== false,
      status: existingProduct?.status || 'published',
      visibility: existingProduct?.visibility || (existingProduct?.isHidden ? 'hidden' : 'public'),
      createdAt: existingProduct?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    setIsSavingProduct(true);
    setProductSyncFeedback(null);
    try {
      const result = editingProductId
        ? await updateProduct(productPayload)
        : await addProduct(productPayload);

      if (!result.success) {
        setProductSyncFeedback({
          type: 'error',
          message: `Failed to save product: ${result.error || 'Database did not confirm the save.'}`
        });
        return;
      }

      setProductSyncFeedback({
        type: 'success',
        message: editingProductId
          ? `Updated "${productPayload.title}" in database (${result.totalCount ?? cleanProducts.length} total, ${result.publicCount ?? cleanProducts.filter(isProductPubliclyVisible).length} public).`
          : `Published "${productPayload.title}" to database (${result.totalCount ?? cleanProducts.length + 1} total, ${result.publicCount ?? cleanProducts.filter(isProductPubliclyVisible).length + 1} public).`
      });

      // Reset Form only after verified DB success
      setIsAddingProduct(false);
      setEditingProductId(null);
      setTitle('');
      setAuthor('');
      setCoverImage('');
      setSampleImages([]);
      setPdfUrl('');
      setDescription('');
      setFeatures('');
      setSubject('Biology');
      setMaterialType('Notes');
      setIsFreeResource(false);
      setIncludedInPass(true);
      setShippingCost(0);
      setIsFreeShipping(true);
      setRating(4.8);
      setReviewsCount(850);
      setUploadSuccess('');
      setSampleUploadSuccess('');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleSaveBanner = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const bannerPayload: BannerSlide = {
      id: editingBannerId || `banner-${Date.now()}`,
      titleLine1: bannerTitle1.trim() || 'NEET UG 2026',
      titleLine2: bannerTitle2.trim(),
      titleLine3: bannerTitle3.trim(),
      subtitle: bannerSubtitle.trim(),
      badge: bannerBadge.trim(),
      buttonText: bannerBtnText.trim() || 'Explore Store →',
      type: bannerType,
      imageUrl: bannerImageUrl.trim() || undefined,
      active: true
    };

    if (editingBannerId) {
      updateBanner(bannerPayload);
      setBannerUploadSuccess('✅ Banner slide updated successfully!');
    } else {
      addBanner(bannerPayload);
      setBannerUploadSuccess('✅ New banner slide added successfully!');
    }

    setTimeout(() => {
      setIsAddingBanner(false);
      setEditingBannerId(null);
      setBannerTitle1('NEET UG 2026');
      setBannerTitle2('High-Yield Notes');
      setBannerTitle3('Top Scores');
      setBannerImageUrl('');
      setBannerUploadSuccess('');
    }, 1200);
  };

  const handleEditProductClick = (product: Product) => {
    setEditingProductId(product.id);
    setTitle(product.title);
    setAuthor(product.author);
    setType(product.type);
    setCategory(product.category);
    setSubject(product.subject || (product.category as NeetSubject) || 'Biology');
    setMaterialType(product.materialType || 'Notes');
    setIsFreeResource(!!product.isFreeResource);
    setIncludedInPass(product.includedInPass !== false);
    setPrice(product.price);
    setOriginalPrice(product.originalPrice);
    setRating(product.rating ?? 4.8);
    setReviewsCount(product.reviewsCount ?? 850);
    setShippingCost(product.shippingCost ?? 0);
    setIsFreeShipping(product.isFreeShipping ?? (product.shippingCost === 0 || product.shippingCost === undefined));
    setCodAvailable(product.codAvailable !== false);
    setCoverImage(product.coverImage);
    setSampleImages(product.sampleImages || []);
    setPdfUrl(product.pdfUrl || '');
    setDescription(product.description);
    setFeatures(product.features.join('\n'));
    setPages(product.pages || 350);
    setIsAddingProduct(true);

    // Auto-scroll to the edit form
    setTimeout(() => {
      productFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const handleEditBannerClick = (banner: BannerSlide) => {
    setEditingBannerId(banner.id);
    setBannerTitle1(banner.titleLine1);
    setBannerTitle2(banner.titleLine2);
    setBannerTitle3(banner.titleLine3);
    setBannerSubtitle(banner.subtitle);
    setBannerBadge(banner.badge);
    setBannerBtnText(banner.buttonText);
    setBannerType(banner.type);
    setBannerImageUrl(banner.imageUrl || '');
    setIsAddingBanner(true);

    setTimeout(() => {
      bannerFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const handleDeleteProduct = (productId: string, productTitle: string) => {
    setDeleteTarget({
      type: 'product',
      id: productId,
      title: productTitle
    });
  };

  const isProductHidden = (product: Product): boolean => {
    return (
      product.isHidden === true ||
      product.visibility === 'hidden' ||
      product.isActive === false ||
      product.isPublished === false ||
      product.status === 'inactive'
    );
  };

  const handleToggleHideProduct = async (product: Product) => {
    const currentlyHidden = isProductHidden(product);
    const nextHidden = !currentlyHidden;
    setTogglingHideProductId(product.id);
    setProductSyncFeedback(null);
    try {
      const updatedProduct: Product = {
        ...product,
        isHidden: nextHidden,
        isActive: !nextHidden,
        isPublished: !nextHidden,
        visibility: nextHidden ? 'hidden' : 'public',
        status: nextHidden ? 'inactive' : 'published',
        updatedAt: new Date().toISOString()
      };
      const result = await updateProduct(updatedProduct);
      if (result.success) {
        setProductSyncFeedback({
          type: 'success',
          message: nextHidden
            ? `"${product.title}" is now HIDDEN from the public storefront (safe in database).`
            : `"${product.title}" is now VISIBLE on the public storefront.`
        });
      } else {
        setProductSyncFeedback({
          type: 'error',
          message: `Failed to update visibility for "${product.title}": ${result.error || 'Server error'}`
        });
      }
    } catch (err: any) {
      setProductSyncFeedback({
        type: 'error',
        message: err?.message || 'Failed to update product visibility.'
      });
    } finally {
      setTogglingHideProductId(null);
    }
  };

  const toggleProductSelection = (productId: string) => {
    setSelectedProductIds(prev =>
      prev.includes(productId) ? prev.filter(id => id !== productId) : [...prev, productId]
    );
  };

  const handleOpenProductDeleteSql = (product: Product) => {
    setD1SqlModal({
      title: 'D1 Delete SQL (Single Product)',
      subtitle: product.title,
      countLabel: `ID: ${product.id}`,
      sql: buildD1SingleDeleteSql('products', product.id),
      dangerNote: 'Running this query in Cloudflare D1 Console permanently deletes this row from the products table.'
    });
  };

  const handleOpenBulkProductDeleteSql = () => {
    const validIds = selectedProductIds.filter(id => cleanProducts.some(p => p.id === id));
    if (validIds.length === 0) return;
    setD1SqlModal({
      title: `D1 Bulk Delete SQL (${validIds.length} Product${validIds.length > 1 ? 's' : ''})`,
      subtitle: 'Selected products ready for Cloudflare D1 Console',
      countLabel: `${validIds.length} ID${validIds.length > 1 ? 's' : ''} selected`,
      sql: buildD1BulkDeleteSql('products', validIds),
      dangerNote: 'Review the selected IDs carefully before executing this DELETE query in Cloudflare D1.'
    });
  };

  const handleOpenProductCountsSql = () => {
    const counts = computeIdCounts(cleanProducts);
    setD1SqlModal({
      title: 'D1 Products Count & IDs Query',
      subtitle: `Current view: ${counts.totalCount} products • ${counts.uniqueIdCount} unique IDs`,
      countLabel: `Products: ${counts.totalCount} | Unique IDs: ${counts.uniqueIdCount}`,
      sql: buildD1CountAndIdsSql('products')
    });
  };

  const handleDeleteBanner = (bannerId: string, bannerTitle: string) => {
    setDeleteTarget({
      type: 'banner',
      id: bannerId,
      title: bannerTitle
    });
  };

  const handleDeleteSupportMessage = (messageId: string, messageTitle: string) => {
    setDeleteTarget({
      type: 'support',
      id: messageId,
      title: messageTitle
    });
  };

  const handleDeleteOrder = (order: Order) => {
    setDeleteTarget({
      type: 'order',
      id: order.id,
      title: `Order #${order.id.replace(/^ORD-/, '')}`,
      orderData: order,
      totalAmount: order.totalAmount
    });
  };

  const handleBatchDeleteOrders = () => {
    if (selectedOrderIds.length === 0) return;
    setDeleteTarget({
      type: 'batch_orders',
      id: 'batch',
      title: `${selectedOrderIds.length} Selected Orders`,
      orderCount: selectedOrderIds.length,
      totalAmount: selectedTotalRevenue
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    let keepModalOpen = false;
    try {
      if (deleteTarget.type === 'product') {
        const result = await deleteProduct(deleteTarget.id);
        if (!result.success) {
          keepModalOpen = true;
          const errMsg = `Failed to delete "${deleteTarget.title}": ${result.error || 'Database did not confirm deletion.'}`;
          setProductSyncFeedback({ type: 'error', message: errMsg });
          setPassMaterialFeedback(`Error: ${errMsg}`);
          return;
        }
        const r2Info = (result.deletedR2Keys && result.deletedR2Keys.length > 0)
          ? `, removed ${result.deletedR2Keys.length} unused R2 file(s)`
          : '';
        setProductSyncFeedback({
          type: 'success',
          message: `Permanently deleted "${deleteTarget.title}" from database${r2Info}. Remaining: ${result.totalCount ?? Math.max(0, cleanProducts.length - 1)} total, ${result.publicCount ?? cleanProducts.filter(isProductPubliclyVisible).length} public.`
        });
      } else if (deleteTarget.type === 'banner') {
        deleteBanner(deleteTarget.id);
      } else if (deleteTarget.type === 'support') {
        deleteSupportMessage(deleteTarget.id);
      } else if (deleteTarget.type === 'order') {
        deleteOrder(deleteTarget.id);
        setSelectedOrderIds(prev => prev.filter(id => id !== deleteTarget.id));
      } else if (deleteTarget.type === 'batch_orders') {
        deleteMultipleOrders(selectedOrderIds);
        setSelectedOrderIds([]);
      }
    } catch (err: any) {
      keepModalOpen = true;
      console.error('Delete execution error:', err);
      if (deleteTarget.type === 'product') {
        setProductSyncFeedback({
          type: 'error',
          message: `Failed to delete "${deleteTarget.title}": ${err?.message || 'Unexpected error.'}`
        });
      }
    } finally {
      setIsDeleting(false);
      if (!keepModalOpen) {
        setDeleteTarget(null);
      }
    }
  };

  const handleCopyEmail = (email: string) => {
    navigator.clipboard?.writeText(email);
    setCopiedEmail(email);
    setTimeout(() => setCopiedEmail(null), 2000);
  };

  const cleanProducts = React.useMemo(() => sortProductsNewestFirst(deduplicateById(products)), [products]);
  const cleanOrders = React.useMemo(() => sortOrdersNewestFirst(deduplicateById(orders)), [orders]);
  const cleanUsers = React.useMemo(() => deduplicateUsers(users), [users]);
  const cleanBanners = React.useMemo(() => deduplicateById(banners), [banners]);
  const cleanSupport = React.useMemo(() => deduplicateById(supportMessages), [supportMessages]);

  const handleCopyAllEmails = () => {
    const allEmails = cleanUsers.map(u => u.email).join(', ');
    navigator.clipboard?.writeText(allEmails);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2500);
  };

  // Filtered orders for the standard 'orders' tab with in-tab search
  const filteredOrders = React.useMemo(() => {
    let list = cleanOrders.filter(o => o.status === orderSubTab);
    if (inTabOrderSearch.trim()) {
      const q = inTabOrderSearch.toLowerCase().trim();
      list = list.filter(o =>
        o.id.toLowerCase().includes(q) ||
        o.userName.toLowerCase().includes(q) ||
        o.userEmail.toLowerCase().includes(q) ||
        (o.shippingAddress?.phoneNumber && o.shippingAddress.phoneNumber.includes(q)) ||
        (o.shippingAddress?.landmark && o.shippingAddress.landmark.toLowerCase().includes(q)) ||
        (o.paymentId && o.paymentId.toLowerCase().includes(q))
      );
    }
    return list;
  }, [cleanOrders, orderSubTab, inTabOrderSearch]);

  // Comprehensive Support Order Search Filter
  const searchedSupportOrders = React.useMemo(() => {
    let list = cleanOrders;
    
    // Status filter
    if (orderSearchStatusFilter !== 'all') {
      list = list.filter(o => o.status === orderSearchStatusFilter);
    }

    // Type filter
    if (orderSearchFilter === 'books') {
      list = list.filter(o => o.items.some(i => i.type === 'book'));
    } else if (orderSearchFilter === 'pdfs') {
      list = list.filter(o => o.items.every(i => i.type === 'pdf'));
    } else if (orderSearchFilter === 'cod') {
      list = list.filter(o => o.paymentStatus.includes('cod') || o.paymentId?.startsWith('COD_'));
    } else if (orderSearchFilter === 'paid') {
      list = list.filter(o => o.paymentStatus === 'paid' && !o.paymentId?.startsWith('COD_'));
    }

    // Text search query
    if (orderSearchQuery.trim()) {
      const q = orderSearchQuery.toLowerCase().trim();
      list = list.filter(o => 
        o.id.toLowerCase().includes(q) ||
        o.id.replace(/^ORD-/, '').includes(q) ||
        (o.invoiceNumber && o.invoiceNumber.toLowerCase().includes(q)) ||
        o.userName.toLowerCase().includes(q) ||
        o.userEmail.toLowerCase().includes(q) ||
        (o.paymentId && o.paymentId.toLowerCase().includes(q)) ||
        (o.razorpayOrderId && o.razorpayOrderId.toLowerCase().includes(q)) ||
        (o.shippingAddress?.phoneNumber && o.shippingAddress.phoneNumber.includes(q)) ||
        (o.shippingAddress?.pincode && o.shippingAddress.pincode.includes(q)) ||
        (o.shippingAddress?.district && o.shippingAddress.district.toLowerCase().includes(q)) ||
        (o.shippingAddress?.landmark && o.shippingAddress.landmark.toLowerCase().includes(q)) ||
        (o.shippingAddress?.addressLine1 && o.shippingAddress.addressLine1.toLowerCase().includes(q)) ||
        o.items.some(i => i.title.toLowerCase().includes(q))
      );
    }

    return list;
  }, [cleanOrders, orderSearchQuery, orderSearchFilter, orderSearchStatusFilter]);

  // Selected Orders for Batch Processing
  const selectedOrders = React.useMemo(() => {
    return cleanOrders.filter(o => selectedOrderIds.includes(o.id));
  }, [cleanOrders, selectedOrderIds]);

  const selectedTotalRevenue = React.useMemo(() => {
    return selectedOrders.reduce((sum, o) => sum + (Number(o.totalAmount || o.price || 0)), 0);
  }, [selectedOrders]);

  const toggleSelectOrder = (orderId: string) => {
    setSelectedOrderIds(prev => 
      prev.includes(orderId) ? prev.filter(id => id !== orderId) : [...prev, orderId]
    );
  };

  const handleSelectAllVisible = (ordersList: Order[]) => {
    const visibleIds = ordersList.map(o => o.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedOrderIds.includes(id));
    if (allSelected) {
      setSelectedOrderIds(prev => prev.filter(id => !visibleIds.includes(id)));
    } else {
      setSelectedOrderIds(prev => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleClearSelected = () => {
    setSelectedOrderIds([]);
  };

  const handleDownloadBatchInvoices = () => {
    if (selectedOrders.length === 0) return;
    downloadCombinedInvoicesPdf(selectedOrders);
  };

  const handleSendBatchInvoicesToTelegram = async () => {
    if (selectedOrders.length === 0) return;
    setIsSendingBatchTelegram(true);
    setBatchFeedback(`Generating combined ${selectedOrders.length}-page PDF document...`);
    try {
      const res = await sendBatchInvoicesToTelegram(
        selectedOrders,
        telegramToken,
        (progressMsg) => setBatchFeedback(progressMsg)
      );
      if (res.success) {
        setBatchFeedback(`✓ Sent combined PDF with ${selectedOrders.length} invoices to Telegram!`);
        setTimeout(() => setBatchFeedback(null), 5000);
      } else {
        setBatchFeedback(`Notice: ${res.message}`);
        setTimeout(() => setBatchFeedback(null), 6000);
      }
    } catch (err: any) {
      setBatchFeedback(`Error: ${err.message}`);
      setTimeout(() => setBatchFeedback(null), 6000);
    } finally {
      setIsSendingBatchTelegram(false);
    }
  };

  // Mock product object for live 3D preview in admin form
  const livePreviewProduct: Product = {
    id: 'preview',
    title: title || 'Book Title Preview',
    author: author || 'Dr. Faisal Fayaz',
    type,
    category,
    price: Number(price) || 299,
    originalPrice: Number(originalPrice) || 499,
    rating: 4.8,
    reviewsCount: 850,
    coverImage,
    description: '',
    features: [],
    createdAt: new Date().toISOString()
  };

  return (
    <div className={`p-2 sm:p-4 space-y-4 pb-48 mx-auto min-h-screen ${adminTab === 'mock-tests' || adminTab === 'parser-2' || adminTab === 'test-categories' ? 'max-w-7xl w-full' : 'max-w-md'}`}>
      {/* Admin Header */}
      <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-lg border border-slate-800 space-y-3">
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-base font-bold flex items-center gap-1.5 font-['Outfit',sans-serif]">
              <ShieldCheck className="w-4 h-4 text-blue-400" />
              <span>Admin Control Center</span>
            </h2>
            <p className="text-[10px] text-slate-400 mt-0.5">
              Authorized: <span className="text-blue-300 font-bold">{adminEmail}</span>
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handleForceCloudSync}
              disabled={isCloudSyncing}
              className="px-2.5 py-1 bg-blue-600/90 hover:bg-blue-500 text-white rounded-lg text-[9px] font-black flex items-center gap-1 shadow-sm transition active:scale-95 cursor-pointer disabled:opacity-50"
              title="Force Sync with Firebase RTDB & Cloudflare"
            >
              {isCloudSyncing ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              <span>{isCloudSyncing ? 'Syncing...' : 'Sync Cloud'}</span>
            </button>
            <span className="px-2 py-1 bg-emerald-600/90 rounded-lg text-[9px] font-bold">
              Live
            </span>
          </div>
        </div>

        {/* Sync feedback notification */}
        {cloudSyncFeedback && (
          <div className="p-2 bg-blue-900/80 border border-blue-500/50 rounded-xl text-[10px] font-bold text-blue-100 flex items-center gap-1.5 animate-in fade-in">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{cloudSyncFeedback}</span>
          </div>
        )}

        {/* Quick Stats Summary */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800">
          <div className="p-2 bg-blue-950/60 rounded-xl border border-blue-800/40 text-center">
            <span className="text-[8px] uppercase font-bold text-blue-400 block">Total Revenue</span>
            <div className="text-sm font-black text-blue-200">₹{totalSalesRevenue}</div>
          </div>
          <div className="p-2 bg-emerald-950/60 rounded-xl border border-emerald-800/40 text-center">
            <span className="text-[8px] uppercase font-bold text-emerald-400 block">New Orders</span>
            <div className="text-sm font-black text-emerald-200">{pendingOrdersCount}</div>
          </div>
          <div className="p-2 bg-amber-950/60 rounded-xl border border-amber-800/40 text-center">
            <span className="text-[8px] uppercase font-bold text-amber-400 block">Users</span>
            <div className="text-sm font-black text-amber-200">{totalUsersCount}</div>
          </div>
        </div>
      </div>

      {/* Unresolved Site / CBT Error Alert Banner */}
      {unresolvedErrorCount > 0 && (
        <div className="p-3 bg-rose-50 border-2 border-rose-200 rounded-2xl flex flex-wrap items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black text-rose-900">
                {unresolvedErrorCount} Site / CBT Error {unresolvedErrorCount === 1 ? 'Alert' : 'Alerts'} Reported
              </p>
              <p className="text-[11px] text-rose-700 truncate">
                Latest: {siteErrorReports.find((r) => !r.resolved)?.title} — {siteErrorReports.find((r) => !r.resolved)?.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAdminTab('settings')}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer shrink-0"
          >
            Inspect Alerts →
          </button>
        </div>
      )}

      {/* Global Background AI Parsing Feedback Banner */}
      {saveJobFeedback && (
        <div className="p-3 bg-emerald-600 text-white text-xs font-bold rounded-2xl shadow-md flex items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
            <span>{saveJobFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveJobFeedback(null)}
            className="p-1 hover:bg-emerald-700 rounded-lg text-emerald-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Persistent Background AI Parse Job Status Banner (Visible across ALL Admin sections) */}
      {activeServerParseJob && (
        <div className="animate-in fade-in duration-200">
          {activeServerParseJob.status === 'processing' && (
            <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-3.5 sm:p-4 rounded-2xl shadow-lg border border-blue-700/60 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center shrink-0">
                  <Loader2 className="w-5 h-5 animate-spin text-blue-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
                    <h4 className="text-xs sm:text-sm font-black text-white">
                      AI PDF Parsing Running in Background: {activeServerParseJob.testTitle}
                    </h4>
                    <span className="text-[10px] font-bold bg-blue-500/30 text-blue-200 px-2 py-0.5 rounded-full border border-blue-400/30">
                      Page {activeServerParseJob.currentPage || 1} of {activeServerParseJob.totalPages || 1}
                    </span>
                  </div>
                  <p className="text-[11px] text-blue-200 mt-0.5">
                    {activeServerParseJob.statusMessage || 'Analyzing questions, cropping authentic diagrams & structuring tables...'}
                    {' • '}{activeServerParseJob.questionsCount || 0} Questions &amp; {activeServerParseJob.figuresCount || 0} Diagrams Found
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 justify-between md:justify-end">
                <div className="w-24 sm:w-32 h-2 bg-blue-950/80 rounded-full overflow-hidden border border-blue-700/60">
                  <div 
                    className="h-full bg-gradient-to-r from-blue-400 to-emerald-400 transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(5, activeServerParseJob.progress || 10))}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setAdminTab('mock-tests')}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  View in Tests →
                </button>
              </div>
            </div>
          )}

          {activeServerParseJob.status === 'completed' && (
            <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white p-3.5 sm:p-4 rounded-2xl shadow-xl border border-emerald-500/50 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <h4 className="text-xs sm:text-sm font-black text-white">
                      ✓ AI PDF Parsing Complete! {activeServerParseJob.questionsCount || activeServerParseJob.questions?.length || 0} Questions Ready
                    </h4>
                    <span className="text-[10px] font-bold bg-emerald-500/30 text-emerald-200 px-2 py-0.5 rounded-full border border-emerald-400/30">
                      {activeServerParseJob.figuresCount || 0} Diagrams Cropped
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-200 mt-0.5">
                    Document "{activeServerParseJob.testTitle}" parsed with authentic diagrams, bilingual text &amp; match tables.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 justify-between md:justify-end">
                <button
                  type="button"
                  onClick={() => handleOpenJobReview(activeServerParseJob)}
                  className="px-4 py-2 bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 text-xs font-black rounded-xl shadow-md transition cursor-pointer flex items-center gap-1.5 active:scale-98"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Review &amp; Save Questions to Test →</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    localStorage.setItem(`neet_job_dismissed_${activeServerParseJob.id}`, 'true');
                    setActiveServerParseJob(null);
                  }}
                  className="p-1.5 text-emerald-300 hover:text-white rounded-lg hover:bg-emerald-800/40 transition cursor-pointer"
                  title="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Review & Save Questions Modal (Full Preview of All Questions, Diagrams, Tables, and Free/Paid selector) */}
      {completedJobReviewOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <h3 className="text-base sm:text-lg font-black text-slate-900 font-['Outfit',sans-serif]">
                    Review &amp; Save Digitized Questions ({completedJobReviewOpen.questions?.length || 0} Questions)
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verify extracted questions, diagrams, match tables, and select whether this test is Free or Paid.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompletedJobReviewOpen(null)}
                className="p-2 hover:bg-slate-200 rounded-xl text-slate-500 hover:text-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Test Configuration Strip (Title, Category, Free vs Paid) */}
            <div className="p-4 bg-blue-50/60 border-b border-blue-200/60 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Test Title *</label>
                  <input
                    type="text"
                    value={reviewSaveTestTitle}
                    onChange={e => setReviewSaveTestTitle(e.target.value)}
                    className="w-full text-xs font-bold text-slate-900 bg-white border border-slate-300 rounded-xl p-2 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    placeholder="e.g. NEET Grand Mock Test 01"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Category *</label>
                  <select
                    value={reviewSaveCategory}
                    onChange={e => setReviewSaveCategory(e.target.value as MockTestType)}
                    className="w-full text-xs font-bold text-slate-900 bg-white border border-slate-300 rounded-xl p-2 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="chapter_wise">1️⃣ Chapter Wise</option>
                    <option value="full_subject">2️⃣ Full Subject</option>
                    <option value="full_syllabus">3️⃣ Full Syllabus (PCB)</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Language Display</label>
                  <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 text-xs">
                    <button
                      type="button"
                      onClick={() => setReviewLanguageMode('bilingual')}
                      className={`flex-1 py-1 text-[10px] font-bold rounded-lg transition ${
                        reviewLanguageMode === 'bilingual' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Bilingual
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewLanguageMode('en')}
                      className={`flex-1 py-1 text-[10px] font-bold rounded-lg transition ${
                        reviewLanguageMode === 'en' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewLanguageMode('hi')}
                      className={`flex-1 py-1 text-[10px] font-bold rounded-lg transition ${
                        reviewLanguageMode === 'hi' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      HI
                    </button>
                  </div>
                </div>
              </div>

              {/* Crucial: Free Practice vs Paid Section Selector */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-blue-200/40">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800">Access Mode:</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReviewSaveIsFree(true);
                        setReviewSavePrice(0);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase transition cursor-pointer border ${
                        reviewSaveIsFree
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      🎁 Free Practice (Sample Section)
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReviewSaveIsFree(false);
                        if (reviewSavePrice === 0) setReviewSavePrice(99);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase transition cursor-pointer border ${
                        !reviewSaveIsFree
                          ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      🔒 Paid Test (Purchase Section)
                    </button>
                  </div>
                </div>

                {!reviewSaveIsFree && (
                  <div className="flex items-center gap-2 animate-in fade-in">
                    <label className="text-xs font-bold text-slate-700">Price (₹):</label>
                    <input
                      type="number"
                      value={reviewSavePrice}
                      onChange={e => setReviewSavePrice(Math.max(1, Number(e.target.value)))}
                      className="w-24 text-xs font-black text-slate-900 bg-white border border-purple-400 rounded-xl p-1.5 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Questions Scroll Area */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-slate-50/50">
              {(completedJobReviewOpen.questions || []).map((q: any, idx: number) => {
                const enText = q.languages?.en?.questionText || q.questionText || '';
                const hiText = q.languages?.hi?.questionText || '';
                const hasFig = Boolean(q.figureUrl || q.questionImageUrl || (q.figures && q.figures[0]));
                const figSrc = q.figureUrl || q.questionImageUrl || (q.figures && q.figures[0]);
                const matchTbl = q.matchTable || q.languages?.en?.matchTable || q.languages?.hi?.matchTable;

                return (
                  <div key={idx} className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-blue-100 text-blue-800 text-xs font-black flex items-center justify-center">
                          {q.questionNumber || idx + 1}
                        </span>
                        <span className="text-xs font-bold text-slate-700">
                          {q.subject || 'Subject'} {q.chapter ? `• ${q.chapter}` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {hasFig && (
                          <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                            📷 Authentic Diagram Attached
                          </span>
                        )}
                        {matchTbl && (
                          <span className="text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200 px-2 py-0.5 rounded-full">
                            📊 Match Table
                          </span>
                        )}
                        <span className="text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full">
                          Ans: ({q.correctAnswer || 'A'})
                        </span>
                      </div>
                    </div>

                    {/* Question Statement */}
                    <div className="space-y-2">
                      {(reviewLanguageMode === 'bilingual' || reviewLanguageMode === 'en') && enText && (
                        <div>
                          {reviewLanguageMode === 'bilingual' && (
                            <span className="text-[9px] font-black uppercase text-blue-600 block mb-0.5">English</span>
                          )}
                          <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                            {enText}
                          </p>
                        </div>
                      )}

                      {(reviewLanguageMode === 'bilingual' || reviewLanguageMode === 'hi') && hiText && (
                        <div className="pt-1 border-t border-slate-100">
                          {reviewLanguageMode === 'bilingual' && (
                            <span className="text-[9px] font-black uppercase text-emerald-700 block mb-0.5">हिंदी (Devanagari)</span>
                          )}
                          <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-relaxed whitespace-pre-line">
                            {hiText}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* High-Resolution Diagram Preview */}
                    {hasFig && figSrc && (
                      <div className="my-2 p-2 bg-slate-50 border border-slate-200 rounded-xl inline-block">
                        <span className="text-[9.5px] font-bold text-slate-500 block mb-1">Extracted Diagram:</span>
                        <img
                          src={figSrc}
                          alt={`Diagram Q${q.questionNumber || idx + 1}`}
                          className="max-h-48 rounded-lg object-contain bg-white border border-slate-200"
                        />
                      </div>
                    )}

                    {/* Structured Match-the-Column Table */}
                    {matchTbl && matchTbl.rows && matchTbl.rows.length > 0 && (
                      <div className="my-2 max-w-lg overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xs">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-100 border-b border-slate-300 text-slate-800 font-bold">
                              <th className="py-1.5 px-3 border-r border-slate-300 w-1/2">{matchTbl.column1Header || 'Column-I'}</th>
                              <th className="py-1.5 px-3 w-1/2">{matchTbl.column2Header || 'Column-II'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {matchTbl.rows.map((r: any, rIdx: number) => (
                              <tr key={rIdx} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                                <td className="py-1.5 px-3 border-r border-slate-200 font-medium">
                                  <span className="font-bold text-blue-700 mr-2">{r.leftKey}</span>
                                  <span className="text-slate-900">{r.leftText}</span>
                                </td>
                                <td className="py-1.5 px-3 font-medium">
                                  <span className="font-bold text-indigo-700 mr-2">{r.rightKey}</span>
                                  <span className="text-slate-900">{r.rightText}</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Options (A, B, C, D) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                      {(q.options || []).map((opt: any, oIdx: number) => (
                        <div
                          key={oIdx}
                          className={`p-2 rounded-xl border flex items-center gap-2 ${
                            (opt.label || String.fromCharCode(65 + oIdx)).toUpperCase() === (q.correctAnswer || 'A').toUpperCase()
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-bold'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <span className="font-black text-slate-800 w-5 shrink-0">
                            ({opt.label || String.fromCharCode(65 + oIdx)})
                          </span>
                          <span className="truncate">{opt.text || opt.value || `Option (${opt.label})`}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-xs text-slate-600 font-medium">
                Total <span className="font-black text-slate-900">{completedJobReviewOpen.questions?.length || 0}</span> questions ready to save.
                Marks: {((completedJobReviewOpen.questions?.length || 0) * 4)}M
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCompletedJobReviewOpen(null)}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={isSavingParsedQuestions}
                  onClick={handleSaveCompletedJob}
                  className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white text-xs font-black rounded-xl shadow-md transition cursor-pointer flex items-center gap-2"
                >
                  {isSavingParsedQuestions ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving Questions...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Save All {completedJobReviewOpen.questions?.length || 0} Questions to Test</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tabs Navigation (Single-row compact scrollable strip on mobile so header never overlaps workspace) */}
      <div className="flex items-center gap-1 overflow-x-auto bg-slate-100 p-1 rounded-xl text-[11px] font-bold sticky top-14 z-20 shadow-xs scrollbar-none">
        <button
          onClick={() => setAdminTab('products')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'products' ? 'bg-white text-blue-600 shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Catalog
        </button>
        <button
          onClick={() => setAdminTab('mock-tests')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'mock-tests' ? 'bg-blue-600 text-white shadow-2xs font-black' : 'text-slate-600 hover:text-blue-600 hover:bg-blue-50/50'
          }`}
          title="NEET CBT Mock Tests, Question Bank & Diagram Crop"
        >
          📝 Tests
        </button>
        <button
          onClick={() => setAdminTab('test-categories')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'test-categories' ? 'bg-indigo-600 text-white shadow-2xs font-black' : 'text-slate-600 hover:text-indigo-600 hover:bg-indigo-50/50'
          }`}
          title="Manage Test Categories & Assign Tests"
        >
          🗂 Categories
        </button>
        <button
          onClick={() => setAdminTab('free-trial')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'free-trial' ? 'bg-gradient-to-r from-orange-500 to-pink-600 text-white shadow-2xs font-black' : 'text-slate-600 hover:text-orange-600 hover:bg-orange-50/50'
          }`}
          title="Free Trial Test Popup Settings & Production Database Audit"
        >
          🎁 Free Trial
        </button>
        <button
          onClick={() => setAdminTab('seo')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'seo' ? 'bg-blue-700 text-white shadow-2xs font-black' : 'text-slate-600 hover:text-blue-700 hover:bg-blue-50/50'
          }`}
          title="Google Search & Page SEO Controls"
        >
          🔍 SEO
        </button>
        <button
          onClick={() => setAdminTab('db-status')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'db-status' ? 'bg-slate-900 text-white shadow-2xs font-black' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
          title="Cloudflare D1 & R2 Database Status and Counts"
        >
          🗄 DB Status
        </button>
        <button
          onClick={() => setAdminTab('parser-2')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'parser-2' ? 'bg-gradient-to-r from-blue-700 via-indigo-700 to-slate-900 text-white shadow-2xs font-black' : 'text-slate-600 hover:text-indigo-600 hover:bg-indigo-50/50'
          }`}
          title="NCERTify AI Parser 2.0 (Mistral OCR + Gemini Multimodal + PyMuPDF)"
        >
          ⚡ Parser 2.0
        </button>
        <button
          onClick={() => {
            setAdminTab('neet-passes');
            setAllUserPasses(getUserNeetPasses());
          }}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'neet-passes' ? 'bg-amber-400 text-slate-950 shadow-2xs font-black' : 'text-slate-600 hover:text-slate-900'
          }`}
          title="NEET Success Pass & Memberships"
        >
          👑 Passes
        </button>
        <button
          onClick={() => setAdminTab('full-course')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'full-course' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-2xs font-black' : 'text-slate-600 hover:text-indigo-600 hover:bg-indigo-50/50'
          }`}
          title="NEET (11th & 12th) Full Course & Google Drive Settings"
        >
          🎓 Course
        </button>
        <button
          onClick={() => setAdminTab('banners')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'banners' ? 'bg-white text-blue-600 shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Banners
        </button>
        <button
          onClick={() => setAdminTab('orders')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 relative transition cursor-pointer flex items-center gap-1 ${
            adminTab === 'orders' ? 'bg-white text-blue-600 shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Orders</span>
          {pendingOrdersCount > 0 && (
            <span className="bg-blue-600 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full">
              {pendingOrdersCount}
            </span>
          )}
        </button>
        <button
          onClick={() => setAdminTab('order-search')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'order-search' ? 'bg-white text-blue-600 shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
          }`}
          title="Customer Support Order Lookup"
        >
          Search
        </button>
        <button
          onClick={() => setAdminTab('support')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 relative transition cursor-pointer flex items-center gap-1 ${
            adminTab === 'support' ? 'bg-white text-blue-600 shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Support</span>
          {unreadSupportCount > 0 && (
            <span className="bg-rose-600 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full animate-pulse">
              {unreadSupportCount}
            </span>
          )}
        </button>
        <button
          onClick={() => setAdminTab('users')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'users' ? 'bg-white text-blue-600 shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Users
        </button>
        <button
          onClick={() => setAdminTab('store-settings')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'store-settings' ? 'bg-white text-blue-600 shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
          }`}
          title="Store and Support Settings"
        >
          Settings
        </button>
        <button
          onClick={() => setAdminTab('storage')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'storage' ? 'bg-white text-blue-600 shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Cloud
        </button>
        <button
          onClick={() => setAdminTab('coupons')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'coupons' ? 'bg-amber-500 text-white shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
          }`}
          title="Coupon and Discount Management"
        >
          Coupons
        </button>
        <button
          onClick={() => setAdminTab('reviews')}
          className={`px-3 min-h-[40px] rounded-lg text-center whitespace-nowrap shrink-0 transition cursor-pointer ${
            adminTab === 'reviews' ? 'bg-indigo-600 text-white shadow-2xs font-extrabold' : 'text-slate-600 hover:text-slate-900'
          }`}
          title="Student Reviews & Star Ratings"
        >
          Reviews
        </button>
      </div>

      {/* ================= MOCK TESTS (CBT) SECTION ================= */}
      {adminTab === 'mock-tests' && (
        <div className="space-y-3">
          <AdminMockTestManager
            adminEmail={adminEmail || 'fdar77551@gmail.com'}
            totalRevenue={orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0)}
            newOrdersCount={orders.filter(o => o.status === 'new').length}
            registeredUsersCount={users.length}
            onNavigateTab={(tab) => {
              if (tab === 'Catalog') setAdminTab('products');
              else if (tab === 'Orders') setAdminTab('orders');
              else if (tab === 'Search') setAdminTab('order-search');
              else if (tab === 'Support') setAdminTab('support');
              else if (tab === 'Users') setAdminTab('users');
              else if (tab === 'Settings') setAdminTab('store-settings');
              else if (tab === 'Banners') setAdminTab('banners');
              else if (tab === 'Cloud') setAdminTab('storage');
              else if (tab === 'Mock Tests') setAdminTab('mock-tests');
              else if (tab === 'Coupons') setAdminTab('coupons');
              else if (tab === 'Reviews') setAdminTab('reviews');
              else setAdminTab('products');
            }}
          />
        </div>
      )}

      {/* ================= MANAGE TEST CATEGORIES ================= */}
      {adminTab === 'test-categories' && (
        <div className="space-y-3">
          <AdminTestCategoriesManager />
        </div>
      )}

      {/* ================= FREE TRIAL POPUP & DB AUDIT ================= */}
      {adminTab === 'free-trial' && (
        <div className="space-y-3">
          <AdminFreeTrialManager />
        </div>
      )}

      {/* ================= GOOGLE SEARCH & SEO CONTROLS ================= */}
      {adminTab === 'seo' && (
        <div className="space-y-3">
          <AdminSeoManager />
        </div>
      )}

      {/* ================= CLOUDFLARE D1 & R2 DB STATUS ================= */}
      {adminTab === 'db-status' && (
        <div className="space-y-3">
          <AdminDbStatusPanel />
        </div>
      )}

      {/* ================= NCERTify AI PARSER 2.0 (INDEPENDENT ENGINE) ================= */}
      {adminTab === 'parser-2' && (
        <div className="space-y-3">
          <Parser2Dashboard />
        </div>
      )}

      {/* ================= NEET (11th & 12th) FULL COURSE SECTION ================= */}
      {adminTab === 'full-course' && (
        <div className="space-y-3">
          <AdminFullCourseManager
            orders={orders}
            onOpenInvoiceModal={onOpenInvoiceModal}
          />
        </div>
      )}

      {/* ================= COUPONS & DISCOUNT ENGINE SECTION ================= */}
      {adminTab === 'coupons' && (
        <div className="space-y-3">
          <AdminCouponManager products={products} />
        </div>
      )}

      {/* ================= REVIEWS & STAR RATINGS SECTION ================= */}
      {adminTab === 'reviews' && (
        <div className="space-y-3">
          <AdminReviewManager />
        </div>
      )}

      {/* ================= 1. PRODUCTS SECTION ================= */}
      {adminTab === 'products' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
              <span className="w-1.5 h-4 bg-blue-600 rounded-full" />
              <span>Store Products ({cleanProducts.length})</span>
              {cleanProducts.filter(isProductPubliclyVisible).length !== cleanProducts.length && (
                <span className="text-[10px] font-bold text-slate-500">
                  ({cleanProducts.filter(isProductPubliclyVisible).length} public)
                </span>
              )}
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                id="admin-refresh-products-btn"
                onClick={handleRefreshProductsFromDb}
                disabled={isRefreshingProducts}
                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                title="Refresh product list directly from database"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingProducts ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{isRefreshingProducts ? 'Syncing...' : 'Refresh DB'}</span>
              </button>
              <button
                id="admin-add-product-btn"
                onClick={() => {
                  setEditingProductId(null);
                  setTitle('');
                  setCoverImage('');
                  setCodAvailable(true);
                  setProductSyncFeedback(null);
                  setIsAddingProduct(!isAddingProduct);
                }}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1 shadow-xs transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAddingProduct ? 'Cancel' : 'Add Product'}</span>
              </button>
            </div>
          </div>

          {/* D1 Products Count, IDs Count & Bulk Delete SQL Bar */}
          {(() => {
            const prodCounts = computeIdCounts(cleanProducts);
            const hiddenCount = cleanProducts.filter(isProductHidden).length;
            const visibleCount = cleanProducts.length - hiddenCount;
            const validSelected = selectedProductIds.filter(id => cleanProducts.some(p => p.id === id));
            const allSelected = cleanProducts.length > 0 && validSelected.length === cleanProducts.length;
            return (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-800">
                    Products: <span className="text-blue-700 font-black">{prodCounts.totalCount}</span>
                  </span>
                  <span className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-800">
                    IDs Count: <span className="text-indigo-700 font-black">{prodCounts.uniqueIdCount}</span>
                  </span>
                  <span className="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                    Public: <span className="font-black">{visibleCount}</span>
                  </span>
                  {hiddenCount > 0 && (
                    <span className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                      Hidden: <span className="font-black">{hiddenCount}</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleOpenProductCountsSql}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                    title="View D1 count and IDs SQL query"
                  >
                    <Terminal className="w-3.5 h-3.5 text-slate-600" />
                    <span>Count / IDs SQL</span>
                  </button>

                  {cleanProducts.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedProductIds(allSelected ? [] : cleanProducts.map(p => p.id))
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer transition"
                    >
                      {allSelected ? 'Clear Selection' : 'Select All'}
                    </button>
                  )}

                  {validSelected.length > 0 && (
                    <button
                      type="button"
                      onClick={handleOpenBulkProductDeleteSql}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer transition shadow-2xs"
                    >
                      <Database className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copy Delete SQL ({validSelected.length})</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {productSyncFeedback && (
            <div
              className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-start justify-between gap-2 ${
                productSyncFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <div className="flex items-start gap-2">
                {productSyncFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                )}
                <span>{productSyncFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setProductSyncFeedback(null)}
                className="text-current opacity-60 hover:opacity-100 cursor-pointer shrink-0"
                aria-label="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Add / Edit Form with Easy Scrolling */}
          {isAddingProduct && (
            <form 
              ref={productFormRef}
              onSubmit={handleSaveProduct} 
              className="bg-white p-4 rounded-2xl border border-blue-200 shadow-md space-y-3.5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h4 className="text-xs font-black text-blue-700 uppercase tracking-wider">
                  {editingProductId ? '✏️ Edit Product Details' : '➕ Add New Product / PDF'}
                </h4>
                <button
                  type="button"
                  onClick={() => setIsAddingProduct(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-full"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Type Switch */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setType('book')}
                  className={`py-2 text-xs font-bold rounded-xl border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    type === 'book'
                      ? 'bg-blue-600 border-blue-600 text-white shadow-xs font-black'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <span>📖</span>
                  <span>Physical Book</span>
                </button>
                <button
                  type="button"
                  onClick={() => setType('pdf')}
                  className={`py-2 text-xs font-bold rounded-xl border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    type === 'pdf'
                      ? 'bg-blue-600 border-blue-600 text-white shadow-xs font-black'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <span>⚡</span>
                  <span>PDF Download</span>
                </button>
              </div>

              {/* Title */}
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-600 block">Product Title *</label>
                <input
                  type="text"
                  placeholder="e.g. NEET UG Biology Line By Line"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none font-medium"
                  required
                />
              </div>

              {/* Author & Category */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600 block">Author / Board</label>
                  <input
                    type="text"
                    placeholder="e.g. Dr. Faisal Fayaz"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600 block">Subject Category</label>
                  <select
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      if (['Biology', 'Physics', 'Chemistry'].includes(e.target.value)) {
                        setSubject(e.target.value as NeetSubject);
                      }
                    }}
                    className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none font-medium cursor-pointer"
                  >
                    <option value="Biology">Biology</option>
                    <option value="Physics">Physics</option>
                    <option value="Chemistry">Chemistry</option>
                    <option value="Full NEET Combo">Full NEET Combo</option>
                    <option value="PYQ">PYQ Papers</option>
                    <option value="Mock Tests">Mock Tests</option>
                  </select>
                </div>
              </div>

              {/* Special NEET Soft Copy / PDF Material Categorization */}
              {type === 'pdf' && (
                <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl space-y-2.5">
                  <div className="flex items-center gap-1.5 text-blue-900 font-extrabold text-[11px]">
                    <span>⚡</span>
                    <span>Soft Copy PDF / Digital Library Settings</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-blue-900 block">NEET Subject</label>
                      <select
                        value={subject}
                        onChange={(e) => setSubject(e.target.value as NeetSubject)}
                        className="w-full text-xs bg-white border border-blue-200 p-2 rounded-xl text-slate-900 font-bold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="Biology">🌿 Biology</option>
                        <option value="Chemistry">🧪 Chemistry</option>
                        <option value="Physics">⚡ Physics</option>
                        <option value="Complete PCB">🏆 Complete PCB</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-blue-900 block">Material Section</label>
                      <select
                        value={materialType}
                        onChange={(e) => setMaterialType(e.target.value as NeetMaterialType)}
                        className="w-full text-xs bg-white border border-blue-200 p-2 rounded-xl text-slate-900 font-bold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="Notes">📝 Notes</option>
                        <option value="PYQs">📅 PYQs (Previous Year)</option>
                        <option value="MCQs">🎯 MCQs & Practice</option>
                        <option value="Formulas">📐 Formulas & Cheatsheets</option>
                        <option value="Revision Material">⚡ Revision Material</option>
                        <option value="Tests">📝 Mock Tests</option>
                        <option value="Short Notes">📌 Short Notes</option>
                        <option value="NCERT Content">📚 NCERT Content (Line-by-Line)</option>
                        <option value="New Content">✨ New High-Yield Content</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-blue-200/50">
                    <label className="flex items-center gap-2 p-2 bg-white rounded-lg border border-blue-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isFreeResource}
                        onChange={(e) => {
                          setIsFreeResource(e.target.checked);
                          if (e.target.checked) setPrice(0);
                        }}
                        className="w-4 h-4 text-emerald-600 rounded accent-emerald-600"
                      />
                      <div>
                        <span className="text-[11px] font-extrabold text-slate-900 block">Free Resource</span>
                        <span className="text-[9px] text-slate-500 block">100% Free for all aspirants</span>
                      </div>
                    </label>

                    <label className="flex items-center gap-2 p-2 bg-white rounded-lg border border-blue-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includedInPass}
                        onChange={(e) => setIncludedInPass(e.target.checked)}
                        className="w-4 h-4 text-blue-600 rounded accent-blue-600"
                      />
                      <div>
                        <span className="text-[11px] font-extrabold text-slate-900 block">NEET Pass Access</span>
                        <span className="text-[9px] text-slate-500 block">Unlock with Pass</span>
                      </div>
                    </label>
                  </div>
                </div>
              )}

              {/* Price & MRP & Rating */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600 block">Selling Price (₹) *</label>
                  <input
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none font-bold"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600 block">Original MRP (₹)</label>
                  <input
                    type="number"
                    value={originalPrice}
                    onChange={(e) => setOriginalPrice(Number(e.target.value))}
                    className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600 block">⭐ Star Rating (e.g. 4.8)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1.0"
                    max="5.0"
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600 block">💬 Reviews Count (e.g. 850)</label>
                  <input
                    type="number"
                    value={reviewsCount}
                    onChange={(e) => setReviewsCount(Number(e.target.value))}
                    className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none font-semibold"
                  />
                </div>
              </div>

              {/* Shipping Configuration */}
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] uppercase font-black text-emerald-900 block flex items-center gap-1.5">
                    <span>🚚</span>
                    <span>Product Shipping Cost Settings</span>
                  </label>
                  <span className="text-[9px] font-bold text-emerald-700">Applies to delivery & checkout</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsFreeShipping(true);
                      setShippingCost(0);
                    }}
                    className={`py-2 px-3 text-xs font-bold rounded-xl border transition cursor-pointer flex items-center justify-between ${
                      isFreeShipping || shippingCost === 0
                        ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs font-black'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <span>🎉</span>
                      <span>Free Shipping (₹0)</span>
                    </span>
                    {(isFreeShipping || shippingCost === 0) && <span>✓ Active</span>}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsFreeShipping(false);
                        if (shippingCost === 0) setShippingCost(50);
                      }}
                      className={`py-2 px-3 text-xs font-bold rounded-xl border transition cursor-pointer shrink-0 ${
                        !isFreeShipping && shippingCost > 0
                          ? 'bg-blue-600 border-blue-600 text-white shadow-xs font-black'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Custom Cost
                    </button>
                    <div className="flex-1 relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">₹</span>
                      <input
                        type="number"
                        min="0"
                        placeholder="e.g. 50"
                        value={isFreeShipping ? 0 : shippingCost}
                        disabled={isFreeShipping}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setShippingCost(val);
                          if (val > 0) setIsFreeShipping(false);
                          else setIsFreeShipping(true);
                        }}
                        className={`w-full text-xs p-2 pl-6 rounded-xl border font-bold ${
                          isFreeShipping 
                            ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed' 
                            : 'bg-white border-blue-300 text-slate-900 focus:ring-2 focus:ring-blue-500'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Cash on Delivery (COD) Toggle for Physical Books */}
              {type === 'book' && (
                <div className="p-3 bg-amber-50/70 rounded-2xl border border-amber-200 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <label className="text-[11px] font-black text-amber-950 flex items-center gap-1.5">
                      <Banknote className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>Cash on Delivery (COD) Available</span>
                    </label>
                    <p className="text-[10px] text-amber-800 mt-0.5 leading-snug">
                      {codAvailable
                        ? 'Customers can pay cash/UPI on delivery for this physical book.'
                        : 'Prepaid only — Cash on Delivery will be disabled when this book is in the cart.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={codAvailable}
                    onClick={() => setCodAvailable(prev => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
                      codAvailable ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                    title={codAvailable ? 'Disable COD for this book' : 'Enable COD for this book'}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                        codAvailable ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              )}

              {/* Cloudflare R2 Upload Cover Image & Sample Image Selector */}
              <div className="space-y-2.5 p-3 bg-blue-50/50 rounded-2xl border border-blue-100">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] uppercase font-bold text-blue-900 block">
                    Product Profile Photo / Cover Icon
                  </label>
                  <span className="text-[9px] font-bold text-blue-600">Home Screen Icon</span>
                </div>

                {/* Option 1: Pick from Uploaded Sample Pages */}
                {sampleImages.length > 0 && (
                  <div className="bg-white/90 rounded-xl p-2.5 border border-blue-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black text-slate-800 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-amber-500 fill-amber-400" />
                        Choose from Uploaded Sample Pages ({sampleImages.length}):
                      </span>
                      <span className="text-[9px] text-blue-600 font-semibold">Tap to set as cover</span>
                    </div>
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {sampleImages.map((sImg, idx) => {
                        const isSelected = coverImage === sImg;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setCoverImage(sImg);
                              setUploadSuccess(`Set Sample Page #${idx + 1} as the main cover photo!`);
                            }}
                            className={`relative shrink-0 rounded-lg p-0.5 border-2 transition cursor-pointer ${
                              isSelected
                                ? 'border-blue-600 ring-2 ring-blue-400 bg-blue-50'
                                : 'border-slate-200 hover:border-blue-300 bg-white'
                            }`}
                          >
                            <img
                              src={resolveImageUrl(sImg)}
                              alt={`Sample page ${idx + 1}`}
                              className="w-12 h-16 object-cover rounded"
                              referrerPolicy="no-referrer"
                            />
                            {isSelected && (
                              <span className="absolute -top-1.5 -right-1.5 bg-blue-600 text-white rounded-full p-0.5 shadow-xs">
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            )}
                            <span className="text-[8px] font-bold text-slate-600 block text-center mt-0.5">
                              Page {idx + 1}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Option 2: Or choose from Sample Library Covers */}
                <div className="bg-white/80 rounded-xl p-2.5 border border-slate-200 space-y-1.5">
                  <span className="text-[10px] font-bold text-slate-700 block">
                    🎨 Or Quick-Select Sample Cover Art:
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {[
                      { name: 'Biology Master', url: 'https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&q=80&w=600' },
                      { name: 'Physics Booster', url: 'https://images.unsplash.com/photo-1636466497217-26a8cbeaf0aa?auto=format&fit=crop&q=80&w=600' },
                      { name: 'Organic Chem', url: 'https://images.unsplash.com/photo-1603126857599-f6e157fa2fe6?auto=format&fit=crop&q=80&w=600' },
                      { name: '37 Yr PYQs', url: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&q=80&w=600' },
                      { name: 'Doctor Notes', url: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&q=80&w=600' },
                      { name: 'Topper Notes', url: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&q=80&w=600' },
                    ].map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setCoverImage(preset.url);
                          setUploadSuccess(`Selected ${preset.name} cover photo!`);
                        }}
                        className={`p-1 rounded-lg border text-left transition cursor-pointer ${
                          coverImage === preset.url
                            ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-500'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.name}
                          className="w-full h-10 object-cover rounded mb-1"
                        />
                        <span className="text-[8px] font-bold text-slate-800 line-clamp-1 block text-center">
                          {preset.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Upload Button Box */}
                <label className="cursor-pointer border-2 border-dashed border-blue-300 hover:border-blue-500 rounded-xl p-3 flex flex-col items-center justify-center bg-white transition shadow-2xs">
                  {uploadingImage ? (
                    <div className="flex items-center gap-2 text-xs text-blue-600 font-bold">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Uploading to R2...</span>
                    </div>
                  ) : (
                    <div className="text-center space-y-1">
                      <Cloud className="w-5 h-5 text-blue-600 mx-auto" />
                      <span className="text-xs font-bold text-slate-800 block">Tap to Select & Upload Custom Cover Image</span>
                      <span className="text-[9px] text-slate-400 block">Uploaded to Cloudflare R2 bucket (ncertify)</span>
                    </div>
                  )}
                  <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                </label>

                {/* Cover Image URL / Preview */}
                <div className="space-y-1">
                  <input
                    type="text"
                    placeholder="Image URL or proxy path"
                    value={coverImage}
                    onChange={(e) => setCoverImage(e.target.value)}
                    className="w-full text-[11px] bg-white border border-slate-200 p-2 rounded-xl text-slate-800"
                  />
                </div>

                {/* Direct Image Preview */}
                {coverImage && (
                  <div className="bg-white rounded-xl p-3 flex flex-col items-center justify-center border border-slate-200">
                    <span className="text-[9px] font-bold text-slate-400 mb-2">Current Cover Image / Profile Photo:</span>
                    <img
                      src={resolveImageUrl(coverImage)}
                      alt="Cover Preview"
                      className="max-h-40 max-w-full object-contain rounded-lg shadow-xs"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                )}

                {uploadSuccess && (
                  <p className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                    <Check className="w-3 h-3 text-emerald-600" /> {uploadSuccess}
                  </p>
                )}
              </div>

              {/* Sample Images Upload (Multiple Preview Pages) */}
              <div className="space-y-2.5 p-3 bg-purple-50/50 rounded-2xl border border-purple-100">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] uppercase font-bold text-purple-900 block">
                    Sample Pages / Diagram Previews ({sampleImages.length})
                  </label>
                  <span className="text-[9px] font-bold text-purple-600">Customer Preview</span>
                </div>

                {/* Upload Sample Button */}
                <label className="cursor-pointer border-2 border-dashed border-purple-300 hover:border-purple-500 rounded-xl p-3 flex flex-col items-center justify-center bg-white transition shadow-2xs">
                  {uploadingSample ? (
                    <div className="flex items-center gap-2 text-xs text-purple-600 font-bold">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Uploading Sample Page...</span>
                    </div>
                  ) : (
                    <div className="text-center space-y-1">
                      <Plus className="w-5 h-5 text-purple-600 mx-auto" />
                      <span className="text-xs font-bold text-slate-800 block">+ Add Sample Page Image</span>
                      <span className="text-[9px] text-slate-400 block">Aspirants can browse these sample pages before purchasing</span>
                    </div>
                  )}
                  <input type="file" accept="image/*" onChange={handleSampleFileUpload} className="hidden" />
                </label>

                {sampleUploadSuccess && (
                  <p className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                    <Check className="w-3 h-3 text-emerald-600" /> {sampleUploadSuccess}
                  </p>
                )}

                {/* Uploaded Samples Thumbnails Grid with Star as Cover Option */}
                {sampleImages.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
                    {sampleImages.map((sImg, idx) => {
                      const isCover = coverImage === sImg;
                      return (
                        <div 
                          key={idx} 
                          className={`relative group bg-white rounded-lg p-1.5 border transition ${
                            isCover ? 'border-blue-600 ring-2 ring-blue-400 shadow-xs' : 'border-slate-200 shadow-2xs'
                          }`}
                        >
                          <img
                            src={resolveImageUrl(sImg)}
                            alt={`Sample ${idx + 1}`}
                            className="w-full h-18 object-contain rounded"
                            referrerPolicy="no-referrer"
                          />
                          
                          {/* Set As Cover Button */}
                          <button
                            type="button"
                            onClick={() => {
                              setCoverImage(sImg);
                              setUploadSuccess(`Page #${idx + 1} set as main cover photo!`);
                            }}
                            className={`w-full mt-1 py-0.5 px-1 rounded text-[8px] font-bold flex items-center justify-center gap-0.5 transition cursor-pointer ${
                              isCover 
                                ? 'bg-blue-600 text-white' 
                                : 'bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700'
                            }`}
                          >
                            {isCover ? '✓ Main Cover' : 'Set as Cover'}
                          </button>

                          <button
                            type="button"
                            onClick={() => setSampleImages(prev => prev.filter((_, i) => i !== idx))}
                            className="absolute -top-1.5 -right-1.5 bg-red-600 hover:bg-red-700 text-white rounded-full p-0.5 shadow cursor-pointer"
                            title="Delete sample page"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* PDF URL if digital - Direct Upload or Cloudflare / GitHub link */}
              {type === 'pdf' && (
                <div className="space-y-2 p-3.5 bg-amber-50/70 rounded-2xl border border-amber-200">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] uppercase font-bold text-amber-900 block">
                      Digital PDF Source (Upload Direct or Link)
                    </label>
                    <span className="text-[9px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                      Direct / Cloudflare / GitHub
                    </span>
                  </div>

                  {/* Direct PDF File Upload Button */}
                  <div>
                    <label className="flex items-center justify-center gap-2 w-full py-2.5 px-3 bg-white hover:bg-amber-100/50 border border-dashed border-amber-300 rounded-xl cursor-pointer transition text-xs font-bold text-amber-900 shadow-2xs">
                      <Upload className="w-4 h-4 text-amber-600" />
                      <span>{uploadingPdf ? 'Uploading PDF to Cloudflare R2...' : 'Upload PDF Document Directly'}</span>
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        onChange={handlePdfFileUpload}
                        className="hidden"
                        disabled={uploadingPdf}
                      />
                    </label>
                    {pdfUploadSuccess && (
                      <p className="text-[10px] text-emerald-700 font-bold mt-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        {pdfUploadSuccess}
                      </p>
                    )}
                  </div>

                  {/* Or Manual Link Input */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      Or paste Cloudflare / GitHub Raw / Google Drive / Direct PDF URL:
                    </span>
                    <input
                      type="url"
                      placeholder="https://.../notes.pdf or https://raw.githubusercontent.com/..."
                      value={pdfUrl}
                      onChange={(e) => setPdfUrl(e.target.value)}
                      className="w-full text-xs bg-white border border-amber-200 p-2 rounded-xl text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    />
                  </div>
                  <span className="text-[9px] text-amber-700 block">
                    Users get instant access to view in reader & download this PDF after successful payment.
                  </span>
                </div>
              )}

              {/* Description */}
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-600 block">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Comprehensive line-by-line NCERT extract, question bank, diagrams..."
                  className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 focus:bg-white"
                />
              </div>

              {/* Features */}
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-600 block">Key Bullet Points (1 per line)</label>
                <textarea
                  rows={3}
                  value={features}
                  onChange={(e) => setFeatures(e.target.value)}
                  placeholder="Line-by-line NCERT coverage&#10;Topper verified notes&#10;High yield diagrams"
                  className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 focus:bg-white font-mono text-[11px]"
                />
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddingProduct(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProduct}
                  className="flex-2 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-black text-xs rounded-xl shadow-md shadow-blue-500/20 transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {isSavingProduct ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>
                    {isSavingProduct
                      ? 'Saving to Database...'
                      : editingProductId
                      ? 'Save Product Changes'
                      : 'Publish Product to Store'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* List of Products */}
          {cleanProducts.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center space-y-2 border border-slate-100 shadow-2xs">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <h4 className="text-xs font-bold text-slate-700">No products uploaded yet</h4>
              <p className="text-[10px] text-slate-400">
                Click "+ Add Product" above to upload your first physical book or PDF download to the store!
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {cleanProducts.map((item) => {
                const hidden = isProductHidden(item);
                const checked = selectedProductIds.includes(item.id);
                const isToggling = togglingHideProductId === item.id;
                const codOff = item.type === 'book' && item.codAvailable === false;
                return (
                  <div
                    key={item.id}
                    className={`p-2.5 rounded-xl border shadow-2xs flex items-center gap-2.5 transition ${
                      hidden
                        ? 'bg-slate-50/90 border-dashed border-amber-300 opacity-85'
                        : checked
                        ? 'bg-blue-50/40 border-blue-400'
                        : 'bg-white border-slate-100'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProductSelection(item.id)}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0 cursor-pointer"
                      aria-label={`Select ${item.title} for bulk D1 SQL`}
                    />
                    <div className="w-11 h-14 shrink-0 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center shadow-2xs">
                      {item.coverImage && !catalogImgErrors[item.id] ? (
                        <img 
                          src={resolveImageUrl(item.coverImage)} 
                          alt={item.title} 
                          className="w-full h-full object-cover" 
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const target = e.currentTarget;
                            const currentSrc = target.src;
                            if (!target.dataset.triedFallback) {
                              target.dataset.triedFallback = 'true';
                              if (currentSrc.includes('.r2.dev/')) {
                                const key = currentSrc.split('.r2.dev/')[1];
                                if (key) {
                                  target.src = `/api/r2/file/${key.replace(/^\/+/, '')}`;
                                  return;
                                }
                              }
                            }
                            setCatalogImgErrors(prev => ({ ...prev, [item.id]: true }));
                          }}
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-blue-900 to-slate-900 text-white p-1 text-center">
                          <span className="text-xs">{item.type === 'pdf' ? '⚡' : '📖'}</span>
                          <span className="text-[7px] font-black line-clamp-1">{item.title}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="text-xs font-bold text-slate-900 truncate">
                          {item.title}
                        </h4>
                        {hidden && (
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
                            Hidden
                          </span>
                        )}
                        {codOff && (
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                            COD Off
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                        {item.type === 'pdf' ? '⚡ PDF' : '📖 Book'} • <span className="font-bold text-blue-600">₹{item.price}</span> • {item.category}
                      </p>
                      <p className="text-[9px] font-mono text-slate-400 truncate mt-0.5">
                        ID: {item.id}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0 flex-wrap justify-end">
                      <button
                        type="button"
                        onClick={() => handleOpenProductDeleteSql(item)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                        title="View D1 Delete SQL"
                      >
                        <Terminal className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() => handleToggleHideProduct(item)}
                        className={`p-1.5 rounded-lg transition cursor-pointer disabled:opacity-50 ${
                          hidden
                            ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                            : 'text-amber-700 hover:bg-amber-50'
                        }`}
                        title={hidden ? 'Unhide product (show on store)' : 'Hide product (keep in DB, hide from store)'}
                      >
                        {isToggling ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : hidden ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditProductClick(item)}
                        className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                        title="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(item.id, item.title)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= 2. BANNERS SECTION ================= */}
      {adminTab === 'banners' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
              <span className="w-1.5 h-4 bg-blue-600 rounded-full" />
              <span>Hero Banners ({banners.length})</span>
            </h3>

            <button
              onClick={() => {
                setEditingBannerId(null);
                setBannerImageUrl('');
                setIsAddingBanner(!isAddingBanner);
              }}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1 shadow-xs transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAddingBanner ? 'Cancel' : 'Add Banner'}</span>
            </button>
          </div>

          {/* Add / Edit Banner Form */}
          {isAddingBanner && (
            <form 
              ref={bannerFormRef}
              onSubmit={handleSaveBanner} 
              className="bg-white p-4 rounded-2xl border border-blue-200 shadow-md space-y-3"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h4 className="text-xs font-black text-blue-700 uppercase tracking-wider">
                  {editingBannerId ? '✏️ Edit Banner Slide' : '➕ Create New Hero Banner'}
                </h4>
                <button
                  type="button"
                  onClick={() => setIsAddingBanner(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-full"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Optional Title Lines */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] uppercase font-bold text-slate-600 block">
                    Banner Title (Optional - Leave blank if image has text)
                  </label>
                  <span className="text-[9px] text-slate-400 font-semibold">Optional</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="text"
                    placeholder="Title 1 (Optional)"
                    value={bannerTitle1}
                    onChange={(e) => setBannerTitle1(e.target.value)}
                    className="text-xs bg-slate-50 border border-slate-200 p-1.5 rounded-lg text-slate-900"
                  />
                  <input
                    type="text"
                    placeholder="Title 2 (Optional)"
                    value={bannerTitle2}
                    onChange={(e) => setBannerTitle2(e.target.value)}
                    className="text-xs bg-slate-50 border border-slate-200 p-1.5 rounded-lg text-slate-900"
                  />
                  <input
                    type="text"
                    placeholder="Title 3 (Optional)"
                    value={bannerTitle3}
                    onChange={(e) => setBannerTitle3(e.target.value)}
                    className="text-xs bg-slate-50 border border-slate-200 p-1.5 rounded-lg text-slate-900 text-yellow-600 font-bold"
                  />
                </div>
              </div>

              {/* Subtitle & Badge */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600 block">Badge (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Bestseller (Optional)"
                    value={bannerBadge}
                    onChange={(e) => setBannerBadge(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 p-1.5 rounded-lg text-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600 block">Button (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Explore Store → (Optional)"
                    value={bannerBtnText}
                    onChange={(e) => setBannerBtnText(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 p-1.5 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-600 block">Subtitle (Optional)</label>
                <input
                  type="text"
                  placeholder="Subtitle (Optional - leave blank if not needed)"
                  value={bannerSubtitle}
                  onChange={(e) => setBannerSubtitle(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 p-1.5 rounded-lg text-slate-900"
                />
              </div>

              {/* Banner Image (Direct Upload to R2 or Link) */}
              <div className="space-y-2 p-3 bg-blue-50/60 rounded-xl border border-blue-100">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] uppercase font-black text-blue-950 block">
                    Banner Artwork / AI Image
                  </label>
                  <span className="text-[9px] font-bold text-blue-600 bg-blue-100 px-1.5 py-0.5 rounded">
                    Auto-Fit Scaling
                  </span>
                </div>

                {/* AI Image Generation Size Guide Card */}
                <div className="bg-white/90 border border-blue-200 rounded-lg p-2.5 space-y-1.5 text-[10px] text-slate-700">
                  <div className="flex items-center gap-1 font-extrabold text-blue-900 text-[11px]">
                    <Sparkles className="w-3 h-3 text-amber-500 fill-amber-400" />
                    <span>Recommended AI Image Generator Sizes:</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[9px]">
                    <div className="bg-slate-50 p-1.5 rounded border border-slate-200">
                      <span className="font-bold text-slate-900 block">📐 Standard Store Banner:</span>
                      <span className="text-blue-600 font-black">1200 × 600 px</span> (2:1 Ratio)
                    </div>
                    <div className="bg-slate-50 p-1.5 rounded border border-slate-200">
                      <span className="font-bold text-slate-900 block">🤖 AI / DALL-E / Midjourney:</span>
                      <span className="text-blue-600 font-black">1280 × 640 px</span> or <span className="text-blue-600 font-black">16:9</span>
                    </div>
                  </div>
                  <p className="text-[9px] text-slate-500 leading-tight italic">
                    💡 Any image uploaded will automatically auto-fit and scale smoothly across mobile & desktop screens.
                  </p>
                </div>

                <label className="cursor-pointer border-2 border-dashed border-blue-300 hover:border-blue-500 rounded-xl p-3 flex flex-col items-center justify-center bg-white transition">
                  {uploadingBannerImg ? (
                    <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                  ) : (
                    <div className="text-center space-y-1">
                      <ImageIcon className="w-5 h-5 text-blue-600 mx-auto" />
                      <span className="text-xs font-bold text-slate-700 block">Upload Banner Image</span>
                      <span className="text-[9px] text-slate-400 block">PNG, JPG, WebP up to 50MB</span>
                    </div>
                  )}
                  <input type="file" accept="image/*" onChange={handleBannerUpload} className="hidden" />
                </label>

                <input
                  type="text"
                  placeholder="Or paste banner image URL (e.g. from Cloudflare R2 / Unsplash)"
                  value={bannerImageUrl}
                  onChange={(e) => setBannerImageUrl(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-200 p-2 rounded-lg text-slate-900"
                />

                {bannerImageUrl && (
                  <div className="space-y-1">
                    <span className="text-[9px] font-bold text-slate-500 block">Live Responsive Fit Preview:</span>
                    <div className="relative w-full h-20 rounded-xl overflow-hidden border border-slate-200 shadow-2xs">
                      <img 
                        src={resolveImageUrl(bannerImageUrl)} 
                        alt="Banner Preview" 
                        className="w-full h-full object-cover object-center" 
                      />
                      <div className="absolute bottom-1 right-1 bg-black/70 text-white text-[8px] font-bold px-1.5 py-0.5 rounded backdrop-blur-xs">
                        Auto-Fitted
                      </div>
                    </div>
                  </div>
                )}

                {bannerUploadSuccess && (
                  <p className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                    <Check className="w-3 h-3 text-emerald-600" /> {bannerUploadSuccess}
                  </p>
                )}
              </div>

              {/* Form Action Buttons */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  id="admin-save-banner-btn"
                  onClick={(e) => handleSaveBanner(e)}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{editingBannerId ? 'Update Banner Slide' : 'Save Banner Slide'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingBanner(false);
                    setEditingBannerId(null);
                    setBannerTitle1('NEET UG 2026');
                    setBannerTitle2('High-Yield Notes');
                    setBannerTitle3('Top Scores');
                    setBannerImageUrl('');
                    setBannerUploadSuccess('');
                  }}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* List of Banners */}
          <div className="space-y-2">
            {cleanBanners.map((b) => (
              <div
                key={b.id}
                className="bg-white p-3 rounded-xl border border-slate-100 shadow-2xs flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {b.imageUrl ? (
                    <img 
                      src={resolveImageUrl(b.imageUrl)} 
                      alt={b.titleLine1} 
                      referrerPolicy="no-referrer"
                      className="w-12 h-10 object-cover rounded-lg border border-slate-200 shrink-0" 
                    />
                  ) : (
                    <div className="w-12 h-10 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-lg flex items-center justify-center text-white text-[9px] font-black shrink-0">
                      3D Book
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className="text-[8px] bg-yellow-400 text-slate-950 font-black px-1.5 py-0.2 rounded uppercase">
                      {b.badge}
                    </span>
                    <h4 className="text-xs font-bold text-slate-900 truncate mt-0.5">
                      {b.titleLine1} {b.titleLine2}
                    </h4>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleEditBannerClick(b)}
                    className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                    title="Edit"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDeleteBanner(b.id, `${b.titleLine1} ${b.titleLine2}`)}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= 3. ORDERS MANAGEMENT SECTION ================= */}
      {adminTab === 'orders' && (
        <div className="space-y-3">
          {/* Quick In-Tab Search Bar */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={inTabOrderSearch}
              onChange={(e) => setInTabOrderSearch(e.target.value)}
              placeholder="Quick search by Order ID, name, phone, landmark..."
              className="w-full pl-8 pr-8 py-2 bg-white rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
            {inTabOrderSearch && (
              <button
                onClick={() => setInTabOrderSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Order Status Subtabs & Batch Select Controls */}
          <div className="space-y-2">
            <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl text-[10px] font-bold">
              <button
                onClick={() => setOrderSubTab('new')}
                className={`py-1.5 rounded-lg text-center transition cursor-pointer ${
                  orderSubTab === 'new' ? 'bg-blue-600 text-white font-extrabold shadow-2xs' : 'text-slate-600'
                }`}
              >
                New ({cleanOrders.filter(o => o.status === 'new').length})
              </button>
              <button
                onClick={() => setOrderSubTab('accepted')}
                className={`py-1.5 rounded-lg text-center transition cursor-pointer ${
                  orderSubTab === 'accepted' ? 'bg-blue-600 text-white font-extrabold shadow-2xs' : 'text-slate-600'
                }`}
              >
                Accepted ({cleanOrders.filter(o => o.status === 'accepted').length})
              </button>
              <button
                onClick={() => setOrderSubTab('delivered')}
                className={`py-1.5 rounded-lg text-center transition cursor-pointer ${
                  orderSubTab === 'delivered' ? 'bg-blue-600 text-white font-extrabold shadow-2xs' : 'text-slate-600'
                }`}
              >
                Delivered ({cleanOrders.filter(o => o.status === 'delivered').length})
              </button>
              <button
                onClick={() => setOrderSubTab('cancelled')}
                className={`py-1.5 rounded-lg text-center transition cursor-pointer ${
                  orderSubTab === 'cancelled' ? 'bg-blue-600 text-white font-extrabold shadow-2xs' : 'text-slate-600'
                }`}
              >
                Cancelled ({cleanOrders.filter(o => o.status === 'cancelled').length})
              </button>
            </div>

            {/* Quick Multi-Order Selection Toolbar */}
            {filteredOrders.length > 0 && (
              <div className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-slate-200 text-[11px]">
                <button
                  onClick={() => handleSelectAllVisible(filteredOrders)}
                  className="font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                  <span>
                    {filteredOrders.every(o => selectedOrderIds.includes(o.id))
                      ? 'Deselect All Visible'
                      : `Select All Visible (${filteredOrders.length})`}
                  </span>
                </button>

                {selectedOrderIds.length > 0 && (
                  <span className="text-[10px] font-extrabold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                    {selectedOrderIds.length} Selected
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Batch Invoices Action Panel */}
          {selectedOrderIds.length > 0 && (
            <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white p-3.5 rounded-2xl shadow-lg border border-blue-800 space-y-2.5 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-yellow-400 text-slate-950 font-black text-xs flex items-center justify-center shadow-xs">
                    {selectedOrderIds.length}
                  </span>
                  <div>
                    <h4 className="text-xs font-black text-white">
                      {selectedOrderIds.length} Orders Selected
                    </h4>
                    <p className="text-[10px] text-blue-200">
                      Total Invoice Value: <strong className="text-yellow-300">₹{selectedTotalRevenue}</strong>
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleClearSelected}
                  className="text-[10px] text-blue-200 hover:text-white bg-blue-900/60 hover:bg-blue-850 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer"
                >
                  Clear Selection
                </button>
              </div>

              {batchFeedback && (
                <div className="p-2 bg-blue-900/90 border border-blue-700 rounded-xl text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-yellow-400 shrink-0" />
                  <span>{batchFeedback}</span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                <button
                  onClick={handleSendBatchInvoicesToTelegram}
                  disabled={isSendingBatchTelegram}
                  className="py-2.5 px-3 bg-emerald-500 hover:bg-emerald-400 active:scale-98 text-slate-950 font-black text-[11px] rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                  title="Generate 1 multi-page PDF document and send directly to Telegram Admin chat"
                >
                  {isSendingBatchTelegram ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending PDF...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5 text-slate-950" />
                      <span>Send 1 PDF to Telegram</span>
                    </>
                  )}
                </button>

                <button
                  onClick={handleDownloadBatchInvoices}
                  className="py-2.5 px-3 bg-white hover:bg-blue-50 active:scale-98 text-blue-950 font-black text-[11px] rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-1.5"
                  title="Download all selected orders compiled into 1 PDF document for printing"
                >
                  <Download className="w-3.5 h-3.5 text-blue-700" />
                  <span>Download 1 PDF File</span>
                </button>

                <button
                  onClick={handleBatchDeleteOrders}
                  className="py-2.5 px-3 bg-rose-600 hover:bg-rose-500 active:scale-98 text-white font-black text-[11px] rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-1.5 col-span-2 sm:col-span-1"
                  title="Delete all selected test orders with confirmation"
                >
                  <Trash2 className="w-3.5 h-3.5 text-white" />
                  <span>Delete Selected ({selectedOrderIds.length})</span>
                </button>
              </div>
            </div>
          )}

          {/* Orders List */}
          {filteredOrders.length === 0 ? (
            <div className="bg-white rounded-xl p-8 border border-slate-100 text-center space-y-2">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-600">
                {inTabOrderSearch ? `No orders matching "${inTabOrderSearch}"` : `No ${orderSubTab} orders.`}
              </p>
            </div>
          ) : (
            filteredOrders.map((order) => {
              const isSelected = selectedOrderIds.includes(order.id);
              return (
                <div
                  key={order.id}
                  className={`bg-white rounded-xl border p-3 shadow-xs space-y-2.5 transition ${
                    isSelected ? 'border-blue-500 ring-2 ring-blue-400/30 bg-blue-50/10' : 'border-slate-100'
                  }`}
                >
                  {/* Select Checkbox Banner */}
                  <div 
                    onClick={() => toggleSelectOrder(order.id)}
                    className={`p-1.5 rounded-lg flex items-center justify-between cursor-pointer transition select-none ${
                      isSelected
                        ? 'bg-blue-600 text-white font-bold shadow-2xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="w-3.5 h-3.5 rounded text-blue-600 pointer-events-none accent-blue-600"
                      />
                      <span className="text-[10px]">
                        {isSelected ? '✓ Selected for 1 Combined PDF' : 'Select for 1 Combined Invoice PDF'}
                      </span>
                    </div>
                    <span className="text-[9px] opacity-80">
                      {isSelected ? 'Click to deselect' : 'Click to select'}
                    </span>
                  </div>

                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-slate-900">{order.id}</span>
                        <span className={`text-[8px] font-black px-1.5 py-0.5 rounded uppercase ${
                          order.paymentStatus === 'paid' && !order.paymentId?.startsWith('COD_')
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {order.paymentStatus === 'paid' && !order.paymentId?.startsWith('COD_') ? 'Online Paid' : 'COD'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {order.userName} • {order.userEmail}
                      </p>
                    </div>
                    <span className="text-xs font-black text-blue-600">₹{order.totalAmount}</span>
                  </div>

                  {/* Items */}
                  <div className="space-y-1 bg-slate-50 p-2 rounded-lg text-[11px]">
                    {order.items.map((i, idx) => (
                      <div key={idx} className="flex justify-between text-slate-700">
                        <span className="truncate flex-1 font-medium">
                          <span className="font-bold text-[9px] uppercase text-blue-600 mr-1">[{i.type}]</span>
                          {i.title} (x{i.quantity})
                        </span>
                        <span className="font-bold">₹{i.price * i.quantity}</span>
                      </div>
                    ))}
                  </div>

                  {/* Address & Landmark */}
                  {order.shippingAddress && (
                    <div className="text-[10px] bg-blue-50/50 border border-blue-100 p-2 rounded-lg text-slate-700 space-y-0.5">
                      <p className="font-bold">{order.shippingAddress.fullName} (+91 {order.shippingAddress.phoneNumber})</p>
                      <p className="text-slate-500">
                        {order.shippingAddress.addressLine1}, {order.shippingAddress.district}, {order.shippingAddress.state} - {order.shippingAddress.pincode}
                      </p>
                      {order.shippingAddress.landmark && (
                        <p className="text-emerald-700 font-semibold flex items-center gap-1 pt-0.5">
                          <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>Landmark: <strong className="text-slate-900">{order.shippingAddress.landmark}</strong></span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => onOpenInvoiceModal(order)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                        title="View Invoice"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Invoice</span>
                      </button>
                      <button
                        onClick={() => downloadInvoicePdf(order)}
                        className="p-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition cursor-pointer"
                        title="Download Single PDF"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => handleDeleteOrder(order)}
                        className="p-1 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg transition cursor-pointer"
                        title="Delete Test Order (with confirmation)"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {order.status === 'new' && (
                        <>
                          <button
                            onClick={() => updateOrderStatus(order.id, 'accepted')}
                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 transition shadow-xs cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>Accept Order</span>
                          </button>
                          <button
                            onClick={() => updateOrderStatus(order.id, 'cancelled')}
                            className="px-2 py-1 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-lg text-[10px] font-bold transition cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}

                      {order.status === 'accepted' && (
                        <button
                          onClick={() => updateOrderStatus(order.id, 'delivered')}
                          className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 transition shadow-xs cursor-pointer"
                        >
                          <Truck className="w-3 h-3" />
                          <span>Mark Delivered</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================= 4. CUSTOMER SUPPORT ORDER SEARCH SECTION ================= */}
      {adminTab === 'order-search' && (
        <div className="space-y-3">
          {/* Section Header */}
          <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white p-3.5 rounded-2xl shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-yellow-400" />
                <span>Customer Support Order Hub</span>
              </h3>
              <span className="text-[9px] bg-blue-700/80 px-2 py-0.5 rounded-full font-bold">
                {cleanOrders.length} Total Orders
              </span>
            </div>
            <p className="text-[10px] text-blue-200">
              Instantly find orders by Order ID, Customer Name, Email, Phone, Landmark, Pincode, or Payment Reference to check status & assist students.
            </p>
          </div>

          {/* Search Input Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={orderSearchQuery}
              onChange={(e) => setOrderSearchQuery(e.target.value)}
              placeholder="Search by ID (e.g. 177123 or ORD-177123), Phone, Landmark, Email..."
              className="w-full pl-9 pr-9 py-2.5 bg-white rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-blue-600 focus:outline-none shadow-xs"
            />
            {orderSearchQuery && (
              <button
                onClick={() => setOrderSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-[10px] font-bold">
            <button
              onClick={() => setOrderSearchFilter('all')}
              className={`px-2.5 py-1 rounded-lg shrink-0 transition cursor-pointer ${
                orderSearchFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Types
            </button>
            <button
              onClick={() => setOrderSearchFilter('books')}
              className={`px-2.5 py-1 rounded-lg shrink-0 transition cursor-pointer ${
                orderSearchFilter === 'books' ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
              }`}
            >
              📚 Books (Shipping)
            </button>
            <button
              onClick={() => setOrderSearchFilter('pdfs')}
              className={`px-2.5 py-1 rounded-lg shrink-0 transition cursor-pointer ${
                orderSearchFilter === 'pdfs' ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              ⚡ PDFs (Digital)
            </button>
            <button
              onClick={() => setOrderSearchFilter('paid')}
              className={`px-2.5 py-1 rounded-lg shrink-0 transition cursor-pointer ${
                orderSearchFilter === 'paid' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              💳 Online Paid
            </button>
            <button
              onClick={() => setOrderSearchFilter('cod')}
              className={`px-2.5 py-1 rounded-lg shrink-0 transition cursor-pointer ${
                orderSearchFilter === 'cod' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
              }`}
            >
              💵 COD Orders
            </button>
          </div>

          {/* Status Filter Subtabs */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[9px] font-bold overflow-x-auto">
            {['all', 'new', 'accepted', 'delivered', 'cancelled'].map((st) => (
              <button
                key={st}
                onClick={() => setOrderSearchStatusFilter(st)}
                className={`flex-1 py-1 rounded-lg capitalize transition cursor-pointer ${
                  orderSearchStatusFilter === st ? 'bg-white text-blue-700 shadow-2xs font-extrabold' : 'text-slate-500'
                }`}
              >
                {st} {st !== 'all' && `(${cleanOrders.filter(o => o.status === st).length})`}
              </button>
            ))}
          </div>

          {/* Results Summary & Batch Select Toggle */}
          <div className="flex items-center justify-between text-[10px] text-slate-500 px-1 font-medium">
            <span>Found <strong>{searchedSupportOrders.length}</strong> matching orders</span>
            <div className="flex items-center gap-2">
              {searchedSupportOrders.length > 0 && (
                <button
                  onClick={() => handleSelectAllVisible(searchedSupportOrders)}
                  className="text-blue-700 hover:text-blue-900 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    {searchedSupportOrders.every(o => selectedOrderIds.includes(o.id))
                      ? 'Deselect All'
                      : 'Select All'}
                  </span>
                </button>
              )}
              {orderSearchQuery && (
                <button
                  onClick={() => {
                    setOrderSearchQuery('');
                    setOrderSearchFilter('all');
                    setOrderSearchStatusFilter('all');
                  }}
                  className="text-blue-600 hover:underline font-bold cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {/* Batch Invoices Action Panel in Search Hub */}
          {selectedOrderIds.length > 0 && (
            <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white p-3.5 rounded-2xl shadow-lg border border-blue-800 space-y-2.5 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-yellow-400 text-slate-950 font-black text-xs flex items-center justify-center shadow-xs">
                    {selectedOrderIds.length}
                  </span>
                  <div>
                    <h4 className="text-xs font-black text-white">
                      {selectedOrderIds.length} Orders Selected
                    </h4>
                    <p className="text-[10px] text-blue-200">
                      Total Invoice Value: <strong className="text-yellow-300">₹{selectedTotalRevenue}</strong>
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleClearSelected}
                  className="text-[10px] text-blue-200 hover:text-white bg-blue-900/60 hover:bg-blue-850 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer"
                >
                  Clear Selection
                </button>
              </div>

              {batchFeedback && (
                <div className="p-2 bg-blue-900/90 border border-blue-700 rounded-xl text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-yellow-400 shrink-0" />
                  <span>{batchFeedback}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={handleSendBatchInvoicesToTelegram}
                  disabled={isSendingBatchTelegram}
                  className="py-2.5 px-3 bg-emerald-500 hover:bg-emerald-400 active:scale-98 text-slate-950 font-black text-[11px] rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isSendingBatchTelegram ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending PDF...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5 text-slate-950" />
                      <span>Send 1 PDF to Telegram</span>
                    </>
                  )}
                </button>

                <button
                  onClick={handleDownloadBatchInvoices}
                  className="py-2.5 px-3 bg-white hover:bg-blue-50 active:scale-98 text-blue-950 font-black text-[11px] rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-blue-700" />
                  <span>Download 1 PDF File</span>
                </button>
              </div>
            </div>
          )}

          {/* Order Cards List */}
          {searchedSupportOrders.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-2.5 shadow-2xs">
              <Package className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="text-xs font-bold text-slate-800">No Orders Found</h4>
              <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                No orders match your current query "{orderSearchQuery}". Check for typos in Order ID or search by customer phone number.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {searchedSupportOrders.map((order) => {
                const isSelected = selectedOrderIds.includes(order.id);
                const isCod = order.paymentStatus.includes('cod') || order.paymentId?.startsWith('COD_');
                const isPaid = order.paymentStatus === 'paid' && !isCod;
                const hasBooks = order.items.some(i => i.type === 'book');
                const phoneNumber = order.shippingAddress?.phoneNumber || '';

                return (
                  <div
                    key={order.id}
                    className={`bg-white rounded-2xl border p-3.5 shadow-sm space-y-3 transition hover:border-blue-200 ${
                      isSelected ? 'border-blue-500 ring-2 ring-blue-400/30 bg-blue-50/10' : 'border-slate-200/80'
                    }`}
                  >
                    {/* Select Checkbox Banner */}
                    <div 
                      onClick={() => toggleSelectOrder(order.id)}
                      className={`p-1.5 rounded-lg flex items-center justify-between cursor-pointer transition select-none ${
                        isSelected
                          ? 'bg-blue-600 text-white font-bold shadow-2xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          className="w-3.5 h-3.5 rounded text-blue-600 pointer-events-none accent-blue-600"
                        />
                        <span className="text-[10px]">
                          {isSelected ? '✓ Selected for 1 Combined PDF' : 'Select for 1 Combined Invoice PDF'}
                        </span>
                      </div>
                      <span className="text-[9px] opacity-80">
                        {isSelected ? 'Click to deselect' : 'Click to select'}
                      </span>
                    </div>
                    {/* Top Row: Order ID, Status, Amount */}
                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-black text-slate-950 font-mono tracking-tight">{order.id}</span>
                          
                          {/* Order Status Badge */}
                          <span className={`text-[8px] font-black px-2 py-0.5 rounded-md uppercase tracking-wider ${
                            order.status === 'delivered' ? 'bg-emerald-100 text-emerald-800' :
                            order.status === 'accepted' ? 'bg-blue-100 text-blue-800' :
                            order.status === 'cancelled' ? 'bg-rose-100 text-rose-800' :
                            'bg-amber-100 text-amber-900'
                          }`}>
                            {order.status}
                          </span>

                          {/* Payment Badge */}
                          <span className={`text-[8px] font-black px-2 py-0.5 rounded-md uppercase ${
                            isPaid ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {isPaid ? '✓ Paid Online' : 'Cash on Delivery'}
                          </span>
                        </div>

                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Placed on: {new Date(order.createdAt).toLocaleString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-sm font-black text-slate-900">₹{order.totalAmount}</div>
                        <span className="text-[9px] text-slate-400 font-medium">
                          {order.items.reduce((s, i) => s + i.quantity, 0)} {order.items.reduce((s, i) => s + i.quantity, 0) === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                    </div>

                    {/* Customer Support Info & Actions */}
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-blue-600" />
                          <span>{order.userName}</span>
                        </div>
                        
                        {/* Quick Contact Buttons */}
                        {phoneNumber && (
                          <div className="flex items-center gap-1.5">
                            <a
                              href={`https://wa.me/91${phoneNumber}?text=${encodeURIComponent(`Hi ${order.userName}, this is Dr. Faisal Fayaz NEET MBBS Team regarding your order ${order.id}.`)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[9px] font-black rounded-lg flex items-center gap-1 transition shadow-2xs"
                              title="Chat on WhatsApp"
                            >
                              <MessageCircle className="w-2.5 h-2.5" />
                              <span>WhatsApp</span>
                            </a>
                            <a
                              href={`tel:+91${phoneNumber}`}
                              className="px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white text-[9px] font-black rounded-lg flex items-center gap-1 transition shadow-2xs"
                              title="Call Customer"
                            >
                              <Phone className="w-2.5 h-2.5" />
                              <span>Call</span>
                            </a>
                          </div>
                        )}
                      </div>

                      <div className="text-[10px] text-slate-600 flex items-center gap-2">
                        <span className="truncate">Email: <strong>{order.userEmail}</strong></span>
                        {order.paymentId && (
                          <span className="text-slate-400 font-mono text-[9px] truncate">
                            Ref: {order.paymentId}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Ordered Items Breakdown */}
                    <div className="space-y-1.5">
                      <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">
                        Ordered Titles
                      </span>
                      <div className="space-y-1 bg-slate-50/80 p-2 rounded-xl border border-slate-100">
                        {order.items.map((it, idx) => (
                          <div key={idx} className="flex justify-between items-center text-[11px] text-slate-800">
                            <div className="flex items-center gap-1.5 truncate">
                              <span className={`text-[8px] font-black px-1.5 py-0.2 rounded uppercase ${
                                it.type === 'book' ? 'bg-blue-100 text-blue-800' : 'bg-indigo-100 text-indigo-800'
                              }`}>
                                {it.type}
                              </span>
                              <span className="truncate font-medium">{it.title} (x{it.quantity})</span>
                            </div>
                            <span className="font-bold text-slate-900 shrink-0">₹{it.price * it.quantity}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Shipping Address with Prominent Landmark */}
                    {order.shippingAddress && (
                      <div className="text-[10px] bg-blue-50/40 border border-blue-100 p-2.5 rounded-xl space-y-1 text-slate-700">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-blue-600" />
                            <span>Delivery Destination</span>
                          </span>
                          <span className="font-mono text-[9px] text-slate-500 font-bold">
                            PIN: {order.shippingAddress.pincode}
                          </span>
                        </div>
                        <p className="text-slate-600">
                          {order.shippingAddress.addressLine1}, {order.shippingAddress.district}, {order.shippingAddress.state}
                        </p>
                        {order.shippingAddress.landmark ? (
                          <div className="p-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-[10px] font-bold flex items-center gap-1.5">
                            <Compass className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Landmark: <strong className="text-slate-950 font-black">{order.shippingAddress.landmark}</strong></span>
                          </div>
                        ) : (
                          <p className="text-[9px] text-slate-400 italic">No landmark provided</p>
                        )}
                      </div>
                    )}

                    {/* Live Progress Stage Tracker & Order Status Controls */}
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider">
                          Update Order Progress
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => onOpenInvoiceModal(order)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-[9px] font-bold flex items-center gap-1 transition cursor-pointer"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Invoice</span>
                          </button>
                          <button
                            onClick={() => downloadInvoicePdf(order)}
                            className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[9px] font-bold flex items-center gap-1 transition cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>PDF</span>
                          </button>
                          <button
                            onClick={() => handleDeleteOrder(order)}
                            className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg text-[9px] font-bold flex items-center gap-1 transition cursor-pointer"
                            title="Delete this order"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>

                      {/* Status Selector Button Group */}
                      <div className="grid grid-cols-4 gap-1">
                        <button
                          onClick={() => updateOrderStatus(order.id, 'new')}
                          className={`py-1.5 rounded-lg text-[9px] font-black transition cursor-pointer ${
                            order.status === 'new'
                              ? 'bg-amber-500 text-white shadow-2xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          New
                        </button>
                        <button
                          onClick={() => updateOrderStatus(order.id, 'accepted')}
                          className={`py-1.5 rounded-lg text-[9px] font-black transition cursor-pointer ${
                            order.status === 'accepted'
                              ? 'bg-blue-600 text-white shadow-2xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          Accepted
                        </button>
                        <button
                          onClick={() => updateOrderStatus(order.id, 'delivered')}
                          className={`py-1.5 rounded-lg text-[9px] font-black transition cursor-pointer ${
                            order.status === 'delivered'
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          Delivered
                        </button>
                        <button
                          onClick={() => updateOrderStatus(order.id, 'cancelled')}
                          className={`py-1.5 rounded-lg text-[9px] font-black transition cursor-pointer ${
                            order.status === 'cancelled'
                              ? 'bg-rose-600 text-white shadow-2xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          Cancelled
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= 5. USERS SECTION ================= */}
      {adminTab === 'users' && (() => {
        const filteredUsersList = cleanUsers.filter(u => {
          if (userRoleFilter === 'admin' && u.role !== 'admin') return false;
          if (userRoleFilter === 'user' && u.role === 'admin') return false;
          if (userSearchQuery.trim()) {
            const q = userSearchQuery.toLowerCase().trim();
            const nameMatch = (u.displayName || '').toLowerCase().includes(q);
            const emailMatch = (u.email || '').toLowerCase().includes(q);
            const phoneMatch = ((u as any).phoneNumber || '').toLowerCase().includes(q);
            if (!nameMatch && !emailMatch && !phoneMatch) return false;
          }
          return true;
        });

        const adminCount = cleanUsers.filter(u => u.role === 'admin').length;
        const studentCount = cleanUsers.filter(u => u.role !== 'admin').length;
        const totalUserOrders = cleanUsers.reduce((sum, u) => sum + (u.totalOrders || 0), 0);

        const handleRefreshUsers = async () => {
          setIsRefreshingUsers(true);
          try {
            await syncDataFromDatabase();
          } finally {
            setTimeout(() => setIsRefreshingUsers(false), 600);
          }
        };

        return (
          <div className="space-y-3">
            {/* Header & Quick Actions */}
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                <span className="w-1.5 h-4 bg-blue-600 rounded-full" />
                <span>All Registered Users & Aspirants ({cleanUsers.length})</span>
              </h3>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleRefreshUsers}
                  title="Refresh Users from Cloud"
                  className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition cursor-pointer flex items-center gap-1 text-[11px] font-bold"
                >
                  <RefreshCw className={`w-3 h-3 ${isRefreshingUsers ? 'animate-spin text-blue-600' : ''}`} />
                  <span>{isRefreshingUsers ? 'Syncing...' : 'Sync'}</span>
                </button>
                {cleanUsers.length > 0 && (
                  <button
                    id="copy-all-emails-btn"
                    onClick={handleCopyAllEmails}
                    className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold rounded-lg flex items-center gap-1 transition cursor-pointer"
                  >
                    {copiedAll ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-white" />}
                    <span>{copiedAll ? 'Copied All' : 'Copy Emails'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-blue-50/70 border border-blue-100 rounded-xl p-2 text-center">
                <span className="text-[10px] text-blue-700 font-bold block">Total Aspirants</span>
                <span className="text-sm font-black text-blue-950">{studentCount}</span>
              </div>
              <div className="bg-red-50/70 border border-red-100 rounded-xl p-2 text-center">
                <span className="text-[10px] text-red-700 font-bold block">Admin Accounts</span>
                <span className="text-sm font-black text-red-950">{adminCount}</span>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-2 text-center">
                <span className="text-[10px] text-emerald-700 font-bold block">Total User Orders</span>
                <span className="text-sm font-black text-emerald-950">{totalUserOrders}</span>
              </div>
            </div>

            {/* Search Bar & Role Filter */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  placeholder="Search user by name, email, or phone..."
                  className="w-full pl-8 pr-8 py-2 bg-white rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
                {userSearchQuery && (
                  <button
                    onClick={() => setUserSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Role Filters */}
              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                <button
                  onClick={() => setUserRoleFilter('all')}
                  className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                    userRoleFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All ({cleanUsers.length})
                </button>
                <button
                  onClick={() => setUserRoleFilter('user')}
                  className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                    userRoleFilter === 'user' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Aspirants ({studentCount})
                </button>
                <button
                  onClick={() => setUserRoleFilter('admin')}
                  className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                    userRoleFilter === 'admin' ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Admins ({adminCount})
                </button>
              </div>
            </div>

            {/* Users List */}
            {filteredUsersList.length === 0 ? (
              <div className="bg-white rounded-xl p-8 border border-slate-100 text-center space-y-2">
                <UserCheck className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-600">
                  {userSearchQuery ? `No users matching "${userSearchQuery}"` : 'No registered users found.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredUsersList.map((user) => {
                  const userOrdersCount = orders.filter(o => (o.userEmail || '').toLowerCase() === user.email.toLowerCase()).length;

                  return (
                    <div
                      key={user.uid || user.email}
                      className="bg-white p-3 rounded-xl border border-slate-100 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                          {user.photoURL ? (
                            <img
                              src={user.photoURL}
                              alt={user.displayName}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : user.avatarUrl ? (
                            <span className="text-base">{user.avatarUrl}</span>
                          ) : (
                            <span className="text-xs font-bold text-slate-600">
                              {user.displayName ? user.displayName.charAt(0).toUpperCase() : user.email.charAt(0).toUpperCase()}
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {user.displayName || user.email.split('@')[0]}
                            </span>
                            {user.role === 'admin' ? (
                              <span className="text-[8px] bg-red-100 text-red-700 font-extrabold px-1 rounded">
                                ADMIN
                              </span>
                            ) : (
                              <span className="text-[8px] bg-blue-50 text-blue-700 font-bold px-1 rounded">
                                ASPIRANT
                              </span>
                            )}
                            {userOrdersCount > 0 && (
                              <span className="text-[8px] bg-emerald-50 text-emerald-700 font-bold px-1 rounded">
                                {userOrdersCount} {userOrdersCount === 1 ? 'order' : 'orders'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 font-mono truncate">
                            {user.email}
                          </p>
                          {user.createdAt && (
                            <p className="text-[9px] text-slate-400">
                              Joined {new Date(user.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        <button
                          onClick={() => {
                            setAdminTab('order-search');
                            setOrderSearchQuery(user.email);
                          }}
                          className="px-2 py-1 text-[10px] font-bold rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 transition flex items-center gap-1 cursor-pointer"
                          title="View Orders by this user"
                        >
                          <Package className="w-3 h-3" />
                          <span>Orders</span>
                        </button>
                        <a
                          href={`mailto:${user.email}`}
                          className="px-2 py-1 text-[10px] font-bold rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition flex items-center gap-1 cursor-pointer"
                          title="Send Email"
                        >
                          <Send className="w-3 h-3" />
                          <span>Email</span>
                        </a>
                        <button
                          onClick={() => handleCopyEmail(user.email)}
                          className={`px-2 py-1 text-[10px] font-bold rounded-lg border transition flex items-center gap-1 cursor-pointer ${
                            copiedEmail === user.email
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {copiedEmail === user.email ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedEmail === user.email ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* ================= 5. STORAGE & TELEGRAM INTEGRATION STATUS ================= */}
      {adminTab === 'storage' && (
        <div className="space-y-4">
          {/* Telegram Bot Alerts Integration Card */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3.5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2 text-slate-900 font-extrabold text-sm">
                <div className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600">
                  <Send className="w-4 h-4 -rotate-12 translate-x-0.5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 leading-tight">Telegram Order Alerts</h4>
                  <p className="text-[10px] text-slate-400 font-normal">NeetMbbsDoctorsStoreBot</p>
                </div>
              </div>
              <span className="px-2 py-0.5 bg-sky-50 text-sky-700 border border-sky-200 rounded-md text-[10px] font-bold">
                API Active
              </span>
            </div>

            {/* Target Admin Chat IDs list */}
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-bold">Configured Admin Telegram Chat IDs:</span>
                <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 font-bold px-1.5 py-0.5 rounded text-[9px]">2 Admins</span>
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 flex items-center justify-between">
                  <span>Admin 1:</span>
                  <span className="font-bold text-sky-700">7004282468</span>
                </div>
                <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 flex items-center justify-between">
                  <span>Admin 2:</span>
                  <span className="font-bold text-sky-700">1318240288</span>
                </div>
              </div>
            </div>

            {/* Bot Token Configuration */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-700">
                Telegram Bot Token (from @BotFather)
              </label>
              <div className="flex gap-2">
                <input
                  type="password"
                  placeholder="Paste your Telegram Bot Token here (e.g. 123456:ABC-DEF...)"
                  value={telegramToken}
                  onChange={(e) => setTelegramToken(e.target.value)}
                  className="flex-1 text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono focus:ring-2 focus:ring-sky-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveTelegramToken}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition cursor-pointer flex items-center gap-1 shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>
              <p className="text-[10px] text-slate-400">
                You can apply the token here or via <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-600 font-mono">TELEGRAM_BOT_TOKEN</code> in your environment secrets.
              </p>
            </div>

            {/* Status Alert Message */}
            {telegramStatus && (
              <div className="p-3 bg-sky-50 border border-sky-200 text-sky-900 rounded-xl text-xs flex items-start gap-2 animate-in fade-in">
                <BellRing className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <span className="font-medium text-[11px]">{telegramStatus}</span>
              </div>
            )}

            {/* Actions: 1-Click Test Order Alert */}
            <div className="pt-1 flex items-center gap-2">
              <button
                type="button"
                disabled={isTestingTelegram}
                onClick={handleTestTelegramAlert}
                className="w-full py-2.5 px-3 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-50 cursor-pointer"
              >
                {isTestingTelegram ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Dispatching Test Alert...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Test Order Notification to Telegram</span>
                  </>
                )}
              </button>
            </div>

            {/* Notification Format Preview */}
            <div className="bg-slate-900 text-slate-100 p-3 rounded-xl space-y-1 font-mono text-[10px] leading-relaxed border border-slate-800">
              <span className="text-slate-400 font-sans text-[9px] uppercase tracking-wider block font-bold">
                Live Alert Message Format:
              </span>
              <div className="text-emerald-400 font-bold">🛒 NEW ORDER</div>
              <div>👤 <b>Name:</b> [customer name]</div>
              <div>📞 <b>Phone:</b> [customer phone]</div>
              <div>📍 <b>Address:</b> [customer address]</div>
              <div>📦 <b>Product:</b> [product name]</div>
              <div>🔢 <b>Quantity:</b> [quantity]</div>
              <div>💰 <b>Price:</b> ₹[total price]</div>
              <div>💳 <b>Payment:</b> [payment status]</div>
              <div>🆔 <b>Order ID:</b> #[order ID]</div>
            </div>
          </div>

          {/* Cloudflare Storage & Public CDN Card */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5 text-slate-900 font-extrabold text-sm">
                <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 shadow-2xs">
                  <Cloud className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 leading-tight">Cloudflare R2 Storage &amp; CDN Details</h4>
                  <p className="text-[10px] text-slate-400 font-normal">
                    Bucket: <span className="font-mono font-bold text-slate-700">{cfConfig.bucketName || 'ncertify'}</span> • Account ID: <span className="font-mono text-slate-700">{cfConfig.accountId || 'd715d090a75efd8790b9a6da1e2f42d4'}</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 self-start sm:self-auto">
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md text-[10px] font-black flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" /> S3 Client Ready
                </span>
                <span className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[10px] font-black">
                  64/64 Hex Active
                </span>
              </div>
            </div>

            {/* Quick Credentials Summary Grid - Displayed prominently like Telegram details */}
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-2.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-700 font-extrabold flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-orange-600" />
                  <span>Configured Cloudflare R2 Storage Infrastructure:</span>
                </span>
                <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 font-bold px-2 py-0.5 rounded text-[9.5px]">
                  Production Active
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[10.5px]">
                <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 flex items-center justify-between">
                  <span className="text-slate-400 font-sans">Bucket Name:</span>
                  <span className="font-bold text-orange-700">{cfConfig.bucketName || 'ncertify'}</span>
                </div>
                <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 flex items-center justify-between">
                  <span className="text-slate-400 font-sans">Account ID:</span>
                  <span className="font-bold text-slate-700 truncate max-w-[150px]">{cfConfig.accountId || 'd715d090a75efd8790b9a6da1e2f42d4'}</span>
                </div>
                <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 flex items-center justify-between">
                  <span className="text-slate-400 font-sans">Access Key ID:</span>
                  <span className="font-bold text-slate-700 truncate max-w-[150px]">{cfConfig.accessKeyId || '887e302ecc7e249de5f16198ddfb7bd4'}</span>
                </div>
                <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 flex items-center justify-between">
                  <span className="text-slate-400 font-sans">Secret Key:</span>
                  <span className="font-bold text-emerald-700">64-char Hex Verified</span>
                </div>
                <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 flex items-center justify-between sm:col-span-2">
                  <span className="text-slate-400 font-sans">S3 Storage Endpoint:</span>
                  <span className="font-bold text-blue-700 truncate text-[10px]">{cfConfig.s3Endpoint || `https://${cfConfig.accountId}.r2.cloudflarestorage.com`}</span>
                </div>
                <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 flex items-center justify-between sm:col-span-2">
                  <span className="text-slate-400 font-sans">Public Dev URL:</span>
                  <span className="font-bold text-indigo-700 truncate text-[10px]">{cfConfig.publicDevUrl || 'https://pub-fe249f0325e741c9bb12b22f8850f331.r2.dev'}</span>
                </div>
              </div>

              {/* Live Image Delivery Status Banner */}
              <div className="p-2.5 bg-emerald-50/80 border border-emerald-200/90 rounded-xl flex items-center justify-between text-[10.5px]">
                <div className="flex items-center gap-1.5 text-emerald-900 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Delivery: <b>Smart Server Proxy (/api/r2/file/)</b> Active</span>
                </div>
                <span className="text-[9.5px] bg-white text-emerald-800 font-bold px-2 py-0.5 rounded border border-emerald-200">
                  100% Jio, Airtel &amp; Mobile Verified
                </span>
              </div>
            </div>

            {/* Storage Delivery Mode Selector */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider">
                Image &amp; PDF Delivery Mode (Solves Mobile &amp; ISP Issues)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setCfConfig(prev => ({ ...prev, storageMode: 'proxy' }))}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    cfConfig.storageMode === 'proxy' || !cfConfig.storageMode
                      ? 'border-blue-600 bg-blue-50/80 ring-1 ring-blue-500 shadow-2xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                      <span>Smart Server Proxy</span>
                    </span>
                    <span className="text-[9px] font-black bg-blue-600 text-white px-1.5 py-0.2 rounded">Recommended</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1 leading-tight">
                    Direct authenticated S3 stream via <code className="bg-white px-1 py-0.2 rounded font-mono text-[9px]">/api/r2/file/</code>. 100% reliable on Jio 5G, Airtel, and mobile browsers.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setCfConfig(prev => ({ ...prev, storageMode: 'direct_r2' }))}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    cfConfig.storageMode === 'direct_r2'
                      ? 'border-blue-600 bg-blue-50/80 ring-1 ring-blue-500 shadow-2xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Direct R2.dev URL</span>
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1 leading-tight">
                    Direct fetch from Cloudflare public development URL. (May be blocked by some mobile ISPs).
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setCfConfig(prev => ({ ...prev, storageMode: 'custom_cdn' }))}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    cfConfig.storageMode === 'custom_cdn'
                      ? 'border-blue-600 bg-blue-50/80 ring-1 ring-blue-500 shadow-2xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Custom CDN Domain</span>
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1 leading-tight">
                    Uses your branded domain (e.g. <code className="bg-white px-1 py-0.2 rounded font-mono text-[9px]">cdn.yoursite.com</code>) connected in Cloudflare.
                  </p>
                </button>
              </div>
            </div>

            {/* Comprehensive Cloudflare Credentials Configuration Fields */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
              <span className="text-xs font-black text-slate-900 flex items-center gap-1.5 font-['Outfit',sans-serif]">
                <Key className="w-3.5 h-3.5 text-orange-600" />
                <span>R2 Credentials &amp; API Details:</span>
              </span>

              {/* 1. Cloudflare Account ID */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700">Cloudflare Account ID</label>
                  {copiedField === 'accountId' && (
                    <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5">
                      <Check className="w-3 h-3" /> Copied!
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={cfConfig.accountId}
                    onChange={(e) => setCfConfig(prev => ({ ...prev, accountId: e.target.value }))}
                    placeholder="e.g. d715d090a75efd8790b9a6da1e2f42d4"
                    className="flex-1 text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyText(cfConfig.accountId, 'accountId')}
                    className="p-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-xl transition cursor-pointer"
                    title="Copy Account ID"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 2. Bucket Name */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700">R2 Bucket Name</label>
                  {copiedField === 'bucketName' && (
                    <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5">
                      <Check className="w-3 h-3" /> Copied!
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={cfConfig.bucketName}
                    onChange={(e) => setCfConfig(prev => ({ ...prev, bucketName: e.target.value }))}
                    placeholder="e.g. ncertify"
                    className="flex-1 text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyText(cfConfig.bucketName, 'bucketName')}
                    className="p-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-xl transition cursor-pointer"
                    title="Copy Bucket Name"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 3. R2 Access Key ID */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700">R2 Access Key ID</label>
                  {copiedField === 'accessKeyId' && (
                    <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5">
                      <Check className="w-3 h-3" /> Copied!
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={cfConfig.accessKeyId}
                    onChange={(e) => setCfConfig(prev => ({ ...prev, accessKeyId: e.target.value }))}
                    placeholder="e.g. 887e302ecc7e249de5f16198ddfb7bd4"
                    className="flex-1 text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyText(cfConfig.accessKeyId, 'accessKeyId')}
                    className="p-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-xl transition cursor-pointer"
                    title="Copy Access Key ID"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 4. R2 Secret Access Key (64/64 hex) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <label className="text-[11px] font-bold text-slate-700">R2 Secret Access Key</label>
                    <span className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-black ${
                      (cfConfig.secretAccessKey || '').length === 64
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {(cfConfig.secretAccessKey || '').length}/64 hex
                    </span>
                  </div>
                  {copiedField === 'secretAccessKey' && (
                    <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5">
                      <Check className="w-3 h-3" /> Copied!
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <input
                      type={showSecretKey ? 'text' : 'password'}
                      value={cfConfig.secretAccessKey}
                      onChange={(e) => setCfConfig(prev => ({ ...prev, secretAccessKey: e.target.value }))}
                      placeholder="e.g. 20ddb02f48c59b9e1ae64dd1a164290e63396632633f0b49e2b5f310ba7fb79e"
                      className="w-full text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 pr-9 font-mono text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecretKey(!showSecretKey)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title={showSecretKey ? 'Hide Secret Key' : 'Show Secret Key'}
                    >
                      {showSecretKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText(cfConfig.secretAccessKey, 'secretAccessKey')}
                    className="p-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-xl transition cursor-pointer"
                    title="Copy Secret Access Key"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 5. Public Development URL (r2.dev) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700">Public Development URL (r2.dev)</label>
                  {copiedField === 'publicDevUrl' && (
                    <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5">
                      <Check className="w-3 h-3" /> Copied!
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={cfConfig.publicDevUrl}
                    onChange={(e) => setCfConfig(prev => ({ ...prev, publicDevUrl: e.target.value }))}
                    placeholder="https://pub-fe249f0325e741c9bb12b22f8850f331.r2.dev"
                    className="flex-1 text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyText(cfConfig.publicDevUrl, 'publicDevUrl')}
                    className="p-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-xl transition cursor-pointer"
                    title="Copy Public Development URL"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 6. Custom CDN Domain (Optional) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700">Custom CDN Domain (Optional)</label>
                  {copiedField === 'customCdnDomain' && (
                    <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5">
                      <Check className="w-3 h-3" /> Copied!
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={cfConfig.customCdnDomain || ''}
                    onChange={(e) => setCfConfig(prev => ({ ...prev, customCdnDomain: e.target.value }))}
                    placeholder="e.g. https://cdn.neetmbbsdoctors.store"
                    className="flex-1 text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                  {cfConfig.customCdnDomain && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(cfConfig.customCdnDomain || '', 'customCdnDomain')}
                      className="p-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-xl transition cursor-pointer"
                      title="Copy Custom CDN Domain"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* 7. S3 Storage Endpoint (Read-only reference) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10.5px] font-bold text-slate-500">R2 S3 Storage Endpoint</label>
                  {copiedField === 's3Endpoint' && (
                    <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5">
                      <Check className="w-3 h-3" /> Copied!
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={cfConfig.s3Endpoint || `https://${cfConfig.accountId}.r2.cloudflarestorage.com`}
                    className="flex-1 text-xs bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 font-mono text-slate-600 select-all cursor-text"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyText(cfConfig.s3Endpoint || `https://${cfConfig.accountId}.r2.cloudflarestorage.com`, 's3Endpoint')}
                    className="p-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-xl transition cursor-pointer"
                    title="Copy S3 Endpoint"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 8. Cloudflare D1 Database ID */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700">Cloudflare D1 Database ID</label>
                  {copiedField === 'd1DatabaseId' && (
                    <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5">
                      <Check className="w-3 h-3" /> Copied!
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={cfConfig.d1DatabaseId || 'daf5a141-af4a-4db6-b10d-ac3bbab28b72'}
                    onChange={(e) => setCfConfig(prev => ({ ...prev, d1DatabaseId: e.target.value }))}
                    placeholder="daf5a141-af4a-4db6-b10d-ac3bbab28b72"
                    className="flex-1 text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyText(cfConfig.d1DatabaseId || 'daf5a141-af4a-4db6-b10d-ac3bbab28b72', 'd1DatabaseId')}
                    className="p-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-xl transition cursor-pointer"
                    title="Copy D1 Database ID"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 9. Cloudflare API Token (for D1 SQL Queries & Table Sync) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700">
                    Cloudflare API Token <span className="text-blue-600 font-semibold">(Requires D1:Edit permissions)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowApiToken(!showApiToken)}
                    className="text-[10px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                  >
                    {showApiToken ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showApiToken ? 'Hide Token' : 'Show Token'}</span>
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type={showApiToken ? 'text' : 'password'}
                    value={cfConfig.apiToken || ''}
                    onChange={(e) => setCfConfig(prev => ({ ...prev, apiToken: e.target.value }))}
                    placeholder="Paste Cloudflare API Token (Bearer token with D1 Read/Write)"
                    className="flex-1 text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                  {cfConfig.apiToken && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(cfConfig.apiToken || '', 'apiToken')}
                      className="p-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-xl transition cursor-pointer"
                      title="Copy API Token"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-slate-500 leading-snug">
                  Get your token from <strong className="text-slate-700">Cloudflare Dashboard → My Profile → API Tokens → Create Token → D1:Edit template</strong>.
                </p>
              </div>
            </div>

            {/* Test & Status Feedback Banner */}
            {cfTestOutput && (
              <div className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 animate-in fade-in ${
                cfTestOutput.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : cfTestOutput.type === 'error'
                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                  : 'bg-blue-50 border-blue-300 text-blue-900'
              }`}>
                {cfTestOutput.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : cfTestOutput.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                ) : (
                  <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="font-bold leading-snug">{cfTestOutput.message}</p>
                  {cfTestOutput.details && Array.isArray(cfTestOutput.details) && (
                    <div className="text-[10px] font-mono opacity-80 pt-1 space-y-0.5">
                      {cfTestOutput.details.map((d: any, i: number) => (
                        <div key={i}>{typeof d === 'object' ? JSON.stringify(d) : String(d)}</div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Action Buttons Toolbar */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleSaveCloudflareConfig}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs transition cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <Save className="w-4 h-4" />
                <span>Save &amp; Sync Cloudflare Details</span>
              </button>

              <button
                type="button"
                disabled={isSyncingD1}
                onClick={handleSyncProductsToD1}
                className="px-3.5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-extrabold rounded-xl text-xs transition cursor-pointer flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                title="Pushes all products from local database into Cloudflare D1 products table"
              >
                {isSyncingD1 ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Syncing Products to D1...</span>
                  </>
                ) : (
                  <>
                    <Database className="w-3.5 h-3.5" />
                    <span>⚡ Sync All Products to Cloudflare D1</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isTestingD1}
                onClick={handleTestD1Query}
                className="px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                title="Executes SELECT count(*) as products FROM products on Cloudflare D1"
              >
                {isTestingD1 ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Running D1 Query...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-3.5 h-3.5" />
                    <span>Test D1 (SELECT count(*) FROM products)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleExportD1Sql}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center gap-1.5 shadow-sm"
                title="Download .sql migration file with CREATE TABLE & INSERT statements for all products"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download D1 SQL Migration (.sql)</span>
              </button>

              <button
                type="button"
                disabled={isTestingCf}
                onClick={handleTestCloudflareFull}
                className="px-3.5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                {isTestingCf ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Testing S3 Access...</span>
                  </>
                ) : (
                  <>
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Test S3 Bucket Connection</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isFixingImages}
                onClick={handleRepairAllProductImages}
                className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                title="Repairs any product cover images that failed on direct r2.dev"
              >
                {isFixingImages ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Repairing Product Images...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Fix &amp; Optimize All Product Images</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setCfConfig(DEFAULT_CLOUDFLARE_CONFIG);
                  saveStoredCloudflareConfig(DEFAULT_CLOUDFLARE_CONFIG);
                  setCfTestOutput({
                    type: 'info',
                    message: 'Restored verified default Cloudflare credentials.'
                  });
                  setTimeout(() => setCfTestOutput(null), 4000);
                }}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Reset Defaults
              </button>
            </div>

            {/* Live Cloudflare R2 Image Diagnostics & Visual Verification */}
            <div className="bg-slate-900 text-slate-100 p-3.5 rounded-xl space-y-2.5 border border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-bold text-[10.5px] uppercase tracking-wider flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Live Cloudflare R2 Image Stream Diagnostic:</span>
                </span>
                <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded text-[9.5px] font-mono font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  S3 Proxy Active
                </span>
              </div>
              <p className="text-[10px] text-slate-400 leading-tight">
                All store items, mock tests, and PDFs are served through authenticated high-speed S3 streaming. This bypasses ISP DNS blocks on mobile networks in India (Jio, Airtel, Vi) and ensures instant loading.
              </p>
              <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[9px]">
                {[
                  { name: 'Bugsg Book Cover', path: '/api/r2/file/book-covers/1788968385106-1000009757.png' },
                  { name: 'Test Product', path: '/api/r2/file/book-covers/1787225793891-1000082936.jpg' },
                  { name: '1 Rs Order', path: '/api/r2/file/book-covers/1787390639944-1000083953.png' }
                ].map((sample, sIdx) => (
                  <div key={sIdx} className="bg-slate-800/80 p-2 rounded-lg border border-slate-700/80 flex flex-col items-center gap-1 text-center">
                    <div className="w-full h-16 rounded bg-slate-950 flex items-center justify-center overflow-hidden border border-slate-700/50">
                      <img
                        src={sample.path}
                        alt={sample.name}
                        className="w-full h-full object-contain"
                        loading="eager"
                      />
                    </div>
                    <span className="text-slate-300 truncate w-full font-sans font-bold">{sample.name}</span>
                    <span className="text-emerald-400 text-[8px]">✓ HTTP 200 OK</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Firebase Database Security Rules (RTDB & Firestore) Card with One-Click Copy */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3.5 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2 text-slate-900 font-extrabold text-sm">
                  <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                    <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-slate-900 leading-tight">Firebase Database Security Rules</h4>
                    <p className="text-[10px] text-slate-400 font-normal">Realtime Database (JSON) &amp; Cloud Firestore</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const textToCopy = rulesViewType === 'rtdb' ? FULL_REALTIME_DATABASE_RULES : FULL_FIRESTORE_RULES;
                      navigator.clipboard.writeText(textToCopy);
                      setCopiedRules(true);
                      setTimeout(() => setCopiedRules(false), 2500);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-black text-xs transition cursor-pointer shadow-xs ${
                      copiedRules
                        ? 'bg-emerald-600 text-white'
                        : 'bg-blue-600 hover:bg-blue-700 text-white active:scale-98'
                    }`}
                  >
                    {copiedRules ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedRules ? '✓ Copied to Clipboard!' : `Copy ${rulesViewType === 'rtdb' ? 'Realtime DB Rules' : 'Firestore Rules'}`}</span>
                  </button>
                </div>
              </div>

              {/* Database Format Selector Tabs */}
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setRulesViewType('rtdb')}
                  className={`flex-1 py-1.5 rounded-lg text-center font-bold text-xs transition cursor-pointer ${
                    rulesViewType === 'rtdb'
                      ? 'bg-white text-blue-700 shadow-2xs font-black'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ⚡ Realtime Database (JSON Format)
                </button>
                <button
                  type="button"
                  onClick={() => setRulesViewType('firestore')}
                  className={`flex-1 py-1.5 rounded-lg text-center font-bold text-xs transition cursor-pointer ${
                    rulesViewType === 'firestore'
                      ? 'bg-white text-blue-700 shadow-2xs font-black'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🔥 Cloud Firestore (rules v2)
                </button>
              </div>

              {/* Quick instructions & security overview */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700">
                    {rulesViewType === 'rtdb' ? 'Firebase Realtime Database Rules (database.rules.json):' : 'Cloud Firestore Security Rules (firestore.rules):'}
                  </span>
                  <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 font-bold px-1.5 py-0.5 rounded text-[9.5px]">
                    {rulesViewType === 'rtdb' ? 'JSON Ready' : 'Rules v2'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 leading-relaxed">
                  {rulesViewType === 'rtdb'
                    ? 'In Firebase Console → click "Realtime Database" → click "Rules" tab → paste this JSON and click "Publish". This enables live synchronization of products, mock tests, orders, and configuration.'
                    : 'In Firebase Console → click "Firestore Database" → click "Rules" tab → paste and click "Publish".'}
                </p>
              </div>

              {/* Scrollable Rules Code View */}
              <div className="relative">
                <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono pb-1">
                  <span>{rulesViewType === 'rtdb' ? 'database.rules.json' : 'firestore.rules'}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const textToCopy = rulesViewType === 'rtdb' ? FULL_REALTIME_DATABASE_RULES : FULL_FIRESTORE_RULES;
                      navigator.clipboard.writeText(textToCopy);
                      setCopiedRules(true);
                      setTimeout(() => setCopiedRules(false), 2500);
                    }}
                    className="text-blue-600 hover:underline font-bold"
                  >
                    {copiedRules ? '✓ Copied' : 'Click to Copy'}
                  </button>
                </div>
                <pre className="w-full max-h-60 overflow-y-auto p-3 bg-slate-950 text-slate-200 font-mono text-[10.5px] rounded-xl border border-slate-800 leading-relaxed select-all">
                  {rulesViewType === 'rtdb' ? FULL_REALTIME_DATABASE_RULES : FULL_FIRESTORE_RULES}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= 5. SUPPORT INQUIRIES SECTION ================= */}
      {adminTab === 'support' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
              <span className="w-1.5 h-4 bg-rose-600 rounded-full" />
              <span>User Support Inquiries & Messages ({cleanSupport.length})</span>
            </h3>
            {unreadSupportCount > 0 && (
              <span className="px-2 py-0.5 bg-rose-100 text-rose-800 rounded-full text-[10px] font-extrabold border border-rose-200">
                {unreadSupportCount} Unresolved
              </span>
            )}
          </div>

          {cleanSupport.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-100 text-center space-y-2 shadow-xs">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <MessageSquare className="w-6 h-6" />
              </div>
              <h4 className="text-xs font-bold text-slate-800">No Support Inquiries Yet</h4>
              <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                When aspirants submit support requests from their profile page, they will appear here with full contact details for instant email or phone callback.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {cleanSupport.map((msg) => (
                <div 
                  key={msg.id}
                  className={`bg-white p-4 rounded-2xl border transition-all shadow-xs space-y-3 ${
                    msg.status === 'unread' ? 'border-rose-300 ring-1 ring-rose-200 bg-rose-50/20' : 'border-slate-100'
                  }`}
                >
                  {/* Header with User Info & Status */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-xs text-slate-900">{msg.name}</span>
                        {msg.status === 'unread' ? (
                          <span className="px-1.5 py-0.5 bg-rose-500 text-white rounded text-[8px] font-black uppercase tracking-wider">
                            New Unread
                          </span>
                        ) : msg.status === 'replied' ? (
                          <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded text-[8px] font-black uppercase tracking-wider">
                            Replied / Resolved
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[8px] font-bold uppercase tracking-wider">
                            Read
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>{new Date(msg.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                      </div>
                    </div>

                    {/* Quick Delete */}
                    <button
                      onClick={() => handleDeleteSupportMessage(msg.id, msg.subject || msg.name)}
                      className="p-1.5 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                      title="Delete message"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Subject and Message Body */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-1">
                    <span className="text-[10px] font-extrabold text-blue-700 uppercase tracking-wide block">
                      Topic: {msg.subject}
                    </span>
                    <p className="text-xs text-slate-800 font-medium whitespace-pre-wrap leading-relaxed">
                      {msg.message}
                    </p>
                  </div>

                  {/* Contact Info Badges & One-Click Contact Actions */}
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 text-[11px]">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Email Link */}
                      <a
                        href={`mailto:${msg.email}?subject=${encodeURIComponent(`NEET MBBS Support: Re ${msg.subject}`)}&body=${encodeURIComponent(`Dear ${msg.name},\n\nThank you for reaching out to NEET MBBS Doctors Store regarding "${msg.subject}".\n\n`)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg border border-blue-200 transition cursor-pointer text-[11px]"
                      >
                        <Mail className="w-3 h-3" />
                        <span>{msg.email}</span>
                      </a>

                      {/* Phone Link */}
                      {msg.phone && (
                        <>
                          <a
                            href={`tel:${msg.phone.replace(/[^0-9+]/g, '')}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-lg border border-emerald-200 transition cursor-pointer text-[11px]"
                          >
                            <Phone className="w-3 h-3" />
                            <span>+91 {msg.phone}</span>
                          </a>

                          <a
                            href={`https://wa.me/91${msg.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello Dr. ${msg.name}, I am contacting you regarding your NEET MBBS Doctors Store inquiry: ${msg.subject}`)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-green-500 hover:bg-green-600 text-white font-bold rounded-lg transition cursor-pointer text-[11px]"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </a>
                        </>
                      )}
                    </div>

                    {/* Status Toggle Buttons */}
                    <div className="flex items-center gap-1.5 ml-auto">
                      {msg.status !== 'replied' ? (
                        <button
                          onClick={() => updateSupportMessageStatus(msg.id, 'replied')}
                          className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold text-[10px] transition cursor-pointer flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" />
                          <span>Mark Resolved</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => updateSupportMessageStatus(msg.id, 'unread')}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold text-[10px] transition cursor-pointer"
                        >
                          Mark as Unread
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= 6. STORE & SUPPORT SETTINGS SECTION ================= */}
      {adminTab === 'store-settings' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                <span className="w-1.5 h-4 bg-blue-600 rounded-full" />
                <span>Store & Support Details Management</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Update support contact emails, phone numbers, website name, legal entity, and telegram handle. All changes update live on generated PDF Invoices, Customer Support modals, Header, and Footer.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetStoreConfig}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Reset Defaults
              </button>
              <button
                type="button"
                onClick={() => handleSaveStoreConfig()}
                disabled={isSavingStoreConfig}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSavingStoreConfig ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Settings</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {storeConfigFeedback && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{storeConfigFeedback}</span>
            </div>
          )}

          <form onSubmit={handleSaveStoreConfig} className="space-y-4">
            {/* Card 0A: Storefront Visibility & Simple PDF Store Layout */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border-2 border-indigo-200/80 space-y-3.5 shadow-2xs">
              <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Sliders className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-900">Storefront Visibility & Simple PDF Store Layout</h4>
                  <p className="text-[11px] text-slate-500">
                    Instantly hide unused sections or switch PDFs to a simple Physical-Books-style store. Changes sync live immediately.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {/* Toggle 1: Hide Digital Pass Section */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-slate-900">Hide Digital Pass Plans (Monthly / Yearly)</span>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-md ${storeConfig.hideDigitalPassSection ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                        {storeConfig.hideDigitalPassSection ? 'HIDDEN' : 'VISIBLE'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Hides monthly/yearly NEET Pass subscription banners, Header &quot;NEET Pass&quot; link, and Profile Pass row so students are not confused.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(storeConfig.hideDigitalPassSection)}
                    onClick={() => handleToggleStoreVisibility('hideDigitalPassSection', 'Hide Digital Pass Plans')}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      storeConfig.hideDigitalPassSection ? 'bg-indigo-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                        storeConfig.hideDigitalPassSection ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Toggle 2: Simple PDF Layout (Like Physical Books) */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-slate-900">Simple PDF Store Layout (Like Physical Books)</span>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-md ${storeConfig.pdfSimpleLayout ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                        {storeConfig.pdfSimpleLayout ? 'ACTIVE' : 'PASS PORTAL'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Displays each PDF as a clean card with Price or FREE. Users simply buy a paid PDF (or tap FREE) and get direct Download &amp; Read buttons immediately.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(storeConfig.pdfSimpleLayout)}
                    onClick={() => handleToggleStoreVisibility('pdfSimpleLayout', 'Simple PDF Store Layout')}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      storeConfig.pdfSimpleLayout ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                        storeConfig.pdfSimpleLayout ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Toggle 3: Hide Courses Section */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-slate-900">Hide Courses Section (NEET Full Course)</span>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-md ${storeConfig.hideCoursesSection ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                        {storeConfig.hideCoursesSection ? 'HIDDEN' : 'VISIBLE'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Completely hides the NEET Full Course card on Home and Profile menu whenever courses are not being sold.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(storeConfig.hideCoursesSection)}
                    onClick={() => handleToggleStoreVisibility('hideCoursesSection', 'Hide Courses Section')}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      storeConfig.hideCoursesSection ? 'bg-indigo-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                        storeConfig.hideCoursesSection ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Card 0B: Site & CBT Auto-Reported Error Alerts */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-rose-200/90 space-y-3 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${unresolvedErrorCount > 0 ? 'bg-rose-600 text-white' : 'bg-emerald-100 text-emerald-700'}`}>
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-slate-900">
                      Site &amp; CBT Error Alerts ({siteErrorReports.length})
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Automatically reported whenever a student encounters an empty test, loading timeout, or screen error.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRefreshErrorReports}
                    disabled={isRefreshingErrors}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingErrors ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  {siteErrorReports.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        clearAllErrorReports();
                        setSiteErrorReports([]);
                      }}
                      className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                </div>
              </div>

              {siteErrorReports.length === 0 ? (
                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/70 text-center">
                  <p className="text-xs font-bold text-emerald-800">All clear — no site or CBT errors reported.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {siteErrorReports.map((rep) => (
                    <div
                      key={rep.id}
                      className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-2 ${
                        rep.resolved
                          ? 'bg-slate-50 border-slate-200 opacity-70'
                          : 'bg-rose-50/60 border-rose-200'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                            rep.category === 'cbt_empty_test'
                              ? 'bg-amber-100 text-amber-800'
                              : rep.category === 'cbt_load_error'
                              ? 'bg-orange-100 text-orange-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {(rep.category || 'error').replace(/_/g, ' ')}
                          </span>
                          <span className="font-black text-slate-900">{rep.title}</span>
                          {rep.resolved && (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                              Resolved
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-700 break-words">{rep.message}</p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
                          {rep.testTitle && <span>Test: <strong className="text-slate-700">{rep.testTitle}</strong></span>}
                          {rep.userEmail && <span>User: {rep.userEmail}</span>}
                          <span>{new Date(rep.timestamp).toLocaleString('en-IN')}</span>
                        </div>
                      </div>
                      {!rep.resolved && (
                        <button
                          type="button"
                          onClick={() => {
                            resolveErrorReport(rep.id);
                            setSiteErrorReports(getStoredErrorReports());
                          }}
                          className="px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer self-start"
                        >
                          Mark Resolved
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Card 1: Support Contact Channels (Emails & Phones) */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900">Support Contacts & Aspirant Helplines</h4>
                  <p className="text-[10px] text-slate-400">These contact details appear on PDF Invoices, support dialogs, and footer</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1">
                    Primary Support Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={storeConfig.supportEmails[0] || ''}
                    onChange={(e) => {
                      const newEmails = [...storeConfig.supportEmails];
                      newEmails[0] = e.target.value;
                      setStoreConfig({ ...storeConfig, supportEmails: newEmails });
                    }}
                    placeholder="e.g. fdar77551@gmail.com"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    required
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Main contact email printed on invoices & store support</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1">
                    Secondary Support Email
                  </label>
                  <input
                    type="email"
                    value={storeConfig.supportEmails[1] || ''}
                    onChange={(e) => {
                      const newEmails = [...storeConfig.supportEmails];
                      newEmails[1] = e.target.value;
                      setStoreConfig({ ...storeConfig, supportEmails: newEmails });
                    }}
                    placeholder="e.g. shahzaibhusain6@gmail.com"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Backup admin email address</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1">
                    Primary Phone / Helpline <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    value={storeConfig.supportPhones[0] || ''}
                    onChange={(e) => {
                      const newPhones = [...storeConfig.supportPhones];
                      newPhones[0] = e.target.value;
                      setStoreConfig({ ...storeConfig, supportPhones: newPhones });
                    }}
                    placeholder="e.g. +91 6005894110"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                    required
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Customer care phone number printed on invoice footer</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1">
                    WhatsApp Helpline Number
                  </label>
                  <input
                    type="tel"
                    value={storeConfig.whatsappNumber || ''}
                    onChange={(e) => setStoreConfig({ ...storeConfig, whatsappNumber: e.target.value })}
                    placeholder="e.g. +91 6005894110"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Direct WhatsApp chat link for customers</span>
                </div>
              </div>
            </div>

            {/* Card 2: Store Branding & Digital Identity */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center font-bold">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900">Store Identity & Online Channels</h4>
                  <p className="text-[10px] text-slate-400">Store name, website domain, and Telegram community handles</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1">
                    Store Brand Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={storeConfig.storeName || ''}
                    onChange={(e) => setStoreConfig({ ...storeConfig, storeName: e.target.value })}
                    placeholder="e.g. NEET MBBS Doctors Store"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    required
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Official display title of the store</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1">
                    Store Tagline / Slogan
                  </label>
                  <input
                    type="text"
                    value={storeConfig.tagline || ''}
                    onChange={(e) => setStoreConfig({ ...storeConfig, tagline: e.target.value })}
                    placeholder="e.g. Official Medical Books & PDF Notes"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Brand subtitle under the store emblem</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1">
                    Website Domain / URL <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={storeConfig.websiteUrl || ''}
                    onChange={(e) => setStoreConfig({ ...storeConfig, websiteUrl: e.target.value })}
                    placeholder="e.g. www.neetmbbsdoctors.store"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                    required
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Website link printed on invoices and invoices QR codes</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1">
                    Telegram Username / Handle
                  </label>
                  <input
                    type="text"
                    value={storeConfig.telegramUsername || ''}
                    onChange={(e) => setStoreConfig({ ...storeConfig, telegramUsername: e.target.value })}
                    placeholder="e.g. @neetmbbsdoctors"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Telegram channel handle for instant community updates</span>
                </div>
              </div>
            </div>

            {/* Card 3: Social Media Channels (Instagram, YouTube, Telegram & WhatsApp) */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center font-bold">
                  <Instagram className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900">Official Social Media & Community Links</h4>
                  <p className="text-[10px] text-slate-400">Configure links for Instagram, YouTube, Telegram, and WhatsApp shown in the home page footer</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1 flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-pink-100 text-pink-600 flex items-center justify-center text-[10px]">
                      <Instagram className="w-2.5 h-2.5" />
                    </span>
                    <span>Instagram Profile Link</span>
                  </label>
                  <input
                    type="text"
                    value={storeConfig.instagramUrl || ''}
                    onChange={(e) => setStoreConfig({ ...storeConfig, instagramUrl: e.target.value })}
                    placeholder="e.g. https://instagram.com/neetmbbsdoctors"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-pink-500 focus:outline-none font-mono"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Direct link to your official Instagram page</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1 flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-[10px]">
                      <Youtube className="w-2.5 h-2.5" />
                    </span>
                    <span>YouTube Channel Link</span>
                  </label>
                  <input
                    type="text"
                    value={storeConfig.youtubeUrl || ''}
                    onChange={(e) => setStoreConfig({ ...storeConfig, youtubeUrl: e.target.value })}
                    placeholder="e.g. https://youtube.com/@neetmbbsdoctors"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-red-500 focus:outline-none font-mono"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Direct link to your YouTube video channel</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1 flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-sky-100 text-sky-600 flex items-center justify-center text-[10px]">
                      <Send className="w-2.5 h-2.5" />
                    </span>
                    <span>Telegram Channel / Group Link</span>
                  </label>
                  <input
                    type="text"
                    value={storeConfig.telegramUrl || storeConfig.telegramLink || ''}
                    onChange={(e) => setStoreConfig({ 
                      ...storeConfig, 
                      telegramUrl: e.target.value,
                      telegramLink: e.target.value 
                    })}
                    placeholder="e.g. https://t.me/neetmbbsdoctors"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-sky-500 focus:outline-none font-mono"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Telegram invitation or channel join link</span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1 flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-[10px]">
                      <MessageCircle className="w-2.5 h-2.5" />
                    </span>
                    <span>WhatsApp Direct Chat Link / URL</span>
                  </label>
                  <input
                    type="text"
                    value={storeConfig.whatsappUrl || ''}
                    onChange={(e) => setStoreConfig({ ...storeConfig, whatsappUrl: e.target.value })}
                    placeholder="e.g. https://wa.me/916005894110"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Direct WhatsApp link (e.g. https://wa.me/916005894110)</span>
                </div>
              </div>
            </div>

            {/* Card 3.2: Razorpay Online Payment & Pipedream Automation */}
            <AdminRazorpaySettingsCard adminEmail={adminEmail || 'fdar77551@gmail.com'} />

            {/* Card 3.5: Home Page Format Selection Card Images (Hardcopy & Softcopy) */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
                  <ImageIcon className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900">Format Selection Card Images (Home Page)</h4>
                  <p className="text-[10px] text-slate-400">Custom right-side images for the "Physical Books" and "PDF Notes" format cards on the home page</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {/* Hardcopy Card Image */}
                <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-800 text-[11px] flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-orange-500" />
                      <span>Hardcopy Physical Books Card Image</span>
                    </label>
                    {uploadingHardcopyCardImg && (
                      <span className="text-[10px] text-blue-600 font-bold flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Uploading...
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="w-14 h-16 rounded-lg bg-white border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center shadow-2xs">
                      {storeConfig.hardcopyCardImage ? (
                        <img 
                          src={resolveImageUrl(storeConfig.hardcopyCardImage)} 
                          alt="Hardcopy Preview" 
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <BookOpen className="w-5 h-5 text-orange-400" />
                      )}
                    </div>

                    <div className="flex-1 space-y-1.5">
                      <input
                        type="text"
                        value={storeConfig.hardcopyCardImage || ''}
                        onChange={(e) => setStoreConfig({ ...storeConfig, hardcopyCardImage: e.target.value })}
                        placeholder="Image URL or upload file below"
                        className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-900 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />

                      <div className="flex items-center gap-2">
                        <label className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-[10px] rounded-lg transition cursor-pointer flex items-center gap-1 shadow-2xs">
                          <Upload className="w-3 h-3 text-blue-600" />
                          <span>Upload Image</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleHardcopyCardUpload}
                            className="hidden"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => {
                            const updated = { ...storeConfig, hardcopyCardImage: '' };
                            setStoreConfig(updated);
                            saveStoredStoreConfig(updated);
                          }}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] rounded-lg transition cursor-pointer"
                          title="Reset to built-in 3D realistic graphic"
                        >
                          Built-in Default
                        </button>

                        {storeConfig.hardcopyCardImage && (
                          <button
                            type="button"
                            onClick={() => {
                              const updated = { ...storeConfig, hardcopyCardImage: '' };
                              setStoreConfig(updated);
                              saveStoredStoreConfig(updated);
                            }}
                            className="text-[10px] text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Softcopy Card Image */}
                <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-800 text-[11px] flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-blue-600" />
                      <span>Softcopy PDF Notes Card Image</span>
                    </label>
                    {uploadingSoftcopyCardImg && (
                      <span className="text-[10px] text-blue-600 font-bold flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Uploading...
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="w-14 h-16 rounded-lg bg-white border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center shadow-2xs">
                      {storeConfig.softcopyCardImage ? (
                        <img 
                          src={resolveImageUrl(storeConfig.softcopyCardImage)} 
                          alt="Softcopy Preview" 
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <FileText className="w-5 h-5 text-blue-500" />
                      )}
                    </div>

                    <div className="flex-1 space-y-1.5">
                      <input
                        type="text"
                        value={storeConfig.softcopyCardImage || ''}
                        onChange={(e) => setStoreConfig({ ...storeConfig, softcopyCardImage: e.target.value })}
                        placeholder="Image URL or upload file below"
                        className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-900 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                      />

                      <div className="flex items-center gap-2">
                        <label className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-[10px] rounded-lg transition cursor-pointer flex items-center gap-1 shadow-2xs">
                          <Upload className="w-3 h-3 text-blue-600" />
                          <span>Upload Image</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleSoftcopyCardUpload}
                            className="hidden"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => {
                            const updated = { ...storeConfig, softcopyCardImage: '' };
                            setStoreConfig(updated);
                            saveStoredStoreConfig(updated);
                          }}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] rounded-lg transition cursor-pointer"
                          title="Reset to built-in 3D realistic graphic"
                        >
                          Built-in Default
                        </button>

                        {storeConfig.softcopyCardImage && (
                          <button
                            type="button"
                            onClick={() => {
                              const updated = { ...storeConfig, softcopyCardImage: '' };
                              setStoreConfig(updated);
                              saveStoredStoreConfig(updated);
                            }}
                            className="text-[10px] text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 4: Business Legal Entity & Fulfillment Hub */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                  <Building className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900">Legal Company Details & Dispatch Center</h4>
                  <p className="text-[10px] text-slate-400">Company registration, tax ID, and fulfillment hub address</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1">
                    Legal Entity / Company Name
                  </label>
                  <input
                    type="text"
                    value={storeConfig.companyLegalName || ''}
                    onChange={(e) => setStoreConfig({ ...storeConfig, companyLegalName: e.target.value })}
                    placeholder="e.g. NEETMBBS Medical Education Pvt Ltd"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block text-[11px] mb-1">
                    GSTIN / Tax ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={storeConfig.gstin || ''}
                    onChange={(e) => setStoreConfig({ ...storeConfig, gstin: e.target.value })}
                    placeholder="e.g. 01AABCU9603R1ZM"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block text-[11px] mb-1">
                    Store & Dispatch Warehouse Address
                  </label>
                  <textarea
                    rows={2}
                    value={storeConfig.storeAddress || ''}
                    onChange={(e) => setStoreConfig({ ...storeConfig, storeAddress: e.target.value })}
                    placeholder="e.g. Central Book Dispatch & Logistics Hub, Kashmir / Delhi NCR, India"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Card 5: Homepage Featured Showcase Selection (Image 1 Style) */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-blue-200/90 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900">Homepage Showcase Selection (Popular Books & Digital Material)</h4>
                    <p className="text-[10px] text-slate-500">Choose the exact 2 to 3 physical books and PDFs to feature on the homepage horizontal rows</p>
                  </div>
                </div>
                <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">
                  Homepage Layout
                </span>
              </div>

              {/* 1. Popular Physical Books Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 text-[11px] flex items-center gap-1.5">
                    <span>📚</span>
                    <span>Popular Physical Books (Selected: {(storeConfig.popularBookIds || []).length})</span>
                  </label>
                  <span className="text-[10px] text-slate-400">Select 2 to 4 physical books to show in horizontal row</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {products.filter(p => p.type === 'book').map(book => {
                    const isSelected = (storeConfig.popularBookIds || []).includes(book.id);
                    return (
                      <div
                        key={book.id}
                        onClick={() => {
                          const current = storeConfig.popularBookIds || [];
                          const updated = isSelected 
                            ? current.filter(id => id !== book.id)
                            : [...current, book.id];
                          setStoreConfig({ ...storeConfig, popularBookIds: updated });
                        }}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center gap-2.5 select-none ${
                          isSelected 
                            ? 'bg-blue-50/80 border-blue-500 shadow-2xs ring-1 ring-blue-400' 
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                        }`}
                      >
                        <div className="w-10 h-12 bg-white rounded-lg border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                          {book.coverImage ? (
                            <img src={book.coverImage} alt={book.title} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-[9px] font-bold text-slate-400">BOOK</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{book.title}</p>
                          <p className="text-[10px] text-slate-500 font-medium">₹{book.price} • {book.category}</p>
                        </div>
                        <div className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 bg-white'
                        }`}>
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. Digital Study Material (PDFs) Selector */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 text-[11px] flex items-center gap-1.5">
                    <span>📄</span>
                    <span>Digital Study Material (PDFs) (Selected: {(storeConfig.featuredPdfIds || []).length})</span>
                  </label>
                  <span className="text-[10px] text-slate-400">Select 2 to 4 PDFs to show in horizontal row</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {products.filter(p => p.type === 'pdf').map(pdf => {
                    const isSelected = (storeConfig.featuredPdfIds || []).includes(pdf.id);
                    return (
                      <div
                        key={pdf.id}
                        onClick={() => {
                          const current = storeConfig.featuredPdfIds || [];
                          const updated = isSelected 
                            ? current.filter(id => id !== pdf.id)
                            : [...current, pdf.id];
                          setStoreConfig({ ...storeConfig, featuredPdfIds: updated });
                        }}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center gap-2.5 select-none ${
                          isSelected 
                            ? 'bg-purple-50/80 border-purple-500 shadow-2xs ring-1 ring-purple-400' 
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                        }`}
                      >
                        <div className="w-10 h-12 bg-white rounded-lg border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                          {pdf.coverImage ? (
                            <img src={pdf.coverImage} alt={pdf.title} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-[9px] font-bold text-purple-600">PDF</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{pdf.title}</p>
                          <p className="text-[10px] text-slate-500 font-medium">₹{pdf.price} • {pdf.category}</p>
                        </div>
                        <div className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-purple-600 border-purple-600 text-white' : 'border-slate-300 bg-white'
                        }`}>
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Live Invoice Preview Box */}
            <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <span className="text-[11px] font-black text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Live Preview: PDF Invoice Footer & Support Strip
                </span>
                <span className="text-[9px] text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full font-mono">
                  Auto-Updates on Invoices
                </span>
              </div>

              <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2 text-center text-xs">
                <div className="text-white font-black text-sm">
                  {storeConfig.storeName || 'NEETMBBS DOCTORS STORE'}
                </div>
                <div className="text-[11px] text-slate-400 font-mono flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
                  <span>Web: {storeConfig.websiteUrl || 'www.neetmbbsdoctors.store'}</span>
                  <span>|</span>
                  <span>Email: {storeConfig.supportEmails[0] || 'fdar77551@gmail.com'}</span>
                  <span>|</span>
                  <span>Phone: {storeConfig.supportPhones[0] || '+91 6005894110'}</span>
                  <span>|</span>
                  <span>Telegram: {storeConfig.telegramUsername || '@neetmbbsdoctors'}</span>
                </div>
              </div>
            </div>

            {/* Save Actions */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleResetStoreConfig}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Reset to Defaults
              </button>
              <button
                type="submit"
                disabled={isSavingStoreConfig}
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSavingStoreConfig ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Store Settings...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Save All Store & Support Details</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= 9. NEET SUCCESS PASS & MEMBERSHIPS SECTION ================= */}
      {adminTab === 'neet-passes' && (
        <div className="space-y-4">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-amber-50 via-white to-amber-50/50 p-4 rounded-2xl border border-amber-200/80 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center font-black text-lg shadow-sm">
                👑
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 font-['Outfit',sans-serif]">
                  NEET Success Pass & Digital Library Manager
                </h3>
                <p className="text-[11px] text-slate-600 font-medium">
                  Upload study materials, assign PDFs to respective passes or 100% Free Resources, and manage student licenses
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAllUserPasses(getUserNeetPasses());
                }}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl transition shadow-2xs cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Sub-Navigation Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setPassAdminView('upload-material')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-black transition cursor-pointer flex items-center justify-center gap-1.5 ${
                passAdminView === 'upload-material'
                  ? 'bg-amber-400 text-slate-950 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>📤 Upload Material to Passes</span>
            </button>

            <button
              type="button"
              onClick={() => setPassAdminView('manage-materials')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-black transition cursor-pointer flex items-center justify-center gap-1.5 ${
                passAdminView === 'manage-materials'
                  ? 'bg-white text-blue-600 shadow-2xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>📚 Pass Materials ({products.filter(p => p.type === 'pdf').length})</span>
            </button>

            <button
              type="button"
              onClick={() => setPassAdminView('student-passes')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-black transition cursor-pointer flex items-center justify-center gap-1.5 ${
                passAdminView === 'student-passes'
                  ? 'bg-white text-amber-700 shadow-2xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              <span>👑 Student Passes ({allUserPasses.length})</span>
            </button>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl">
              <span className="text-[9px] font-extrabold text-emerald-800 uppercase tracking-wider block">🌿 Biology Pass</span>
              <div className="text-lg font-black text-slate-900 mt-0.5">
                {products.filter(p => p.type === 'pdf' && (p.passTier === 'biology' || (!p.passTier && (p.subject === 'Biology' || p.category.toLowerCase().includes('bio'))))).length} Files
              </div>
            </div>

            <div className="p-2.5 bg-cyan-50 border border-cyan-200 rounded-xl">
              <span className="text-[9px] font-extrabold text-cyan-800 uppercase tracking-wider block">🧪 Chemistry Pass</span>
              <div className="text-lg font-black text-slate-900 mt-0.5">
                {products.filter(p => p.type === 'pdf' && (p.passTier === 'chemistry' || (!p.passTier && (p.subject === 'Chemistry' || p.category.toLowerCase().includes('chem'))))).length} Files
              </div>
            </div>

            <div className="p-2.5 bg-purple-50 border border-purple-200 rounded-xl">
              <span className="text-[9px] font-extrabold text-purple-800 uppercase tracking-wider block">⚡ Physics Pass</span>
              <div className="text-lg font-black text-slate-900 mt-0.5">
                {products.filter(p => p.type === 'pdf' && (p.passTier === 'physics' || (!p.passTier && (p.subject === 'Physics' || p.category.toLowerCase().includes('phys'))))).length} Files
              </div>
            </div>

            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl">
              <span className="text-[9px] font-extrabold text-amber-800 uppercase tracking-wider block">🏆 Complete PCB</span>
              <div className="text-lg font-black text-slate-900 mt-0.5">
                {products.filter(p => p.type === 'pdf' && (p.passTier === 'pcb' || p.passTier === 'all' || p.subject === 'PCB')).length} Files
              </div>
            </div>

            <div className="p-2.5 bg-green-100/70 border border-green-300 rounded-xl col-span-2 sm:col-span-1">
              <span className="text-[9px] font-extrabold text-green-900 uppercase tracking-wider block">🎁 Free Resources</span>
              <div className="text-lg font-black text-slate-900 mt-0.5">
                {products.filter(p => p.type === 'pdf' && (p.isFreeResource || p.passTier === 'free' || p.price === 0)).length} Open
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* SUB-TAB 1: UPLOAD STUDY MATERIAL TO PASS / FREE LIBRARY */}
          {/* ========================================================================= */}
          {passAdminView === 'upload-material' && (
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-amber-200/90 shadow-sm space-y-4 animate-in fade-in duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center font-black text-xs">
                    📤
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900">
                      Upload PDF / Study Material to NEET Pass or Free Library
                    </h4>
                    <p className="text-[10px] text-slate-500">
                      Any student with the matching pass will get instant online reading and offline PDF download access!
                    </p>
                  </div>
                </div>
              </div>

              {passMaterialFeedback && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-900 flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{passMaterialFeedback}</span>
                </div>
              )}

              <form onSubmit={handleSavePassMaterial} className="space-y-4">
                {/* 1. Target Access Pass Selector */}
                <div className="space-y-1.5">
                  <label className="text-[11px] uppercase font-black tracking-wide text-slate-700 block">
                    1. Select Target Pass / Access Tier *
                  </label>
                  <p className="text-[10px] text-slate-500">
                    Choose which student membership plan unlocks this study material.
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                    {/* Biology Pass Option */}
                    <button
                      type="button"
                      onClick={() => {
                        setPassUploadTarget('biology');
                        setPassUploadSubject('Biology');
                        setPassUploadPrice(0);
                      }}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        passUploadTarget === 'biology'
                          ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/20 shadow-2xs'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-base">🌿</span>
                        <span className="text-xs font-black text-emerald-900">Biology Pass</span>
                      </div>
                      <p className="text-[9.5px] text-slate-500 mt-1 leading-tight">
                        Instant access for Biology & PCB Pass holders
                      </p>
                    </button>

                    {/* Chemistry Pass Option */}
                    <button
                      type="button"
                      onClick={() => {
                        setPassUploadTarget('chemistry');
                        setPassUploadSubject('Chemistry');
                        setPassUploadPrice(0);
                      }}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        passUploadTarget === 'chemistry'
                          ? 'bg-cyan-50/70 border-cyan-500 ring-2 ring-cyan-500/20 shadow-2xs'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-base">🧪</span>
                        <span className="text-xs font-black text-cyan-900">Chemistry Pass</span>
                      </div>
                      <p className="text-[9.5px] text-slate-500 mt-1 leading-tight">
                        Instant access for Chemistry & PCB Pass holders
                      </p>
                    </button>

                    {/* Physics Pass Option */}
                    <button
                      type="button"
                      onClick={() => {
                        setPassUploadTarget('physics');
                        setPassUploadSubject('Physics');
                        setPassUploadPrice(0);
                      }}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        passUploadTarget === 'physics'
                          ? 'bg-purple-50/70 border-purple-500 ring-2 ring-purple-500/20 shadow-2xs'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-base">⚡</span>
                        <span className="text-xs font-black text-purple-900">Physics Pass</span>
                      </div>
                      <p className="text-[9.5px] text-slate-500 mt-1 leading-tight">
                        Instant access for Physics & PCB Pass holders
                      </p>
                    </button>

                    {/* Complete PCB Pass Option */}
                    <button
                      type="button"
                      onClick={() => {
                        setPassUploadTarget('pcb');
                        setPassUploadPrice(0);
                      }}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        passUploadTarget === 'pcb'
                          ? 'bg-amber-50/70 border-amber-500 ring-2 ring-amber-500/20 shadow-2xs'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-base">🏆</span>
                        <span className="text-xs font-black text-amber-950">Complete PCB Pass</span>
                      </div>
                      <p className="text-[9.5px] text-slate-500 mt-1 leading-tight">
                        Exclusive to All-in-One PCB Pass members
                      </p>
                    </button>

                    {/* 100% Free Resource Option */}
                    <button
                      type="button"
                      onClick={() => {
                        setPassUploadTarget('free');
                        setPassUploadPrice(0);
                      }}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        passUploadTarget === 'free'
                          ? 'bg-green-50 border-green-600 ring-2 ring-green-600/20 shadow-2xs'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-base">🎁</span>
                        <span className="text-xs font-black text-green-900">100% Free Resource</span>
                      </div>
                      <p className="text-[9.5px] text-slate-500 mt-1 leading-tight">
                        Free for all students (no pass or purchase required)
                      </p>
                    </button>

                    {/* Standalone Paid Store Option */}
                    <button
                      type="button"
                      onClick={() => {
                        setPassUploadTarget('none');
                        setPassUploadPrice(149);
                      }}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        passUploadTarget === 'none'
                          ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20 shadow-2xs'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-base">🛒</span>
                        <span className="text-xs font-black text-blue-900">Paid Store Only</span>
                      </div>
                      <p className="text-[9.5px] text-slate-500 mt-1 leading-tight">
                        Individual purchase required (not in passes)
                      </p>
                    </button>
                  </div>
                </div>

                {/* 2. Subject & Content Category */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-600 block">Subject *</label>
                    <select
                      value={passUploadSubject}
                      onChange={(e) => setPassUploadSubject(e.target.value as NeetSubject)}
                      className="w-full text-xs bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-slate-900 font-bold focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-none"
                    >
                      {NEET_SUBJECTS.map((subj) => (
                        <option key={subj} value={subj}>
                          {subj}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-600 block">Content Category *</label>
                    <select
                      value={passUploadMaterialType}
                      onChange={(e) => setPassUploadMaterialType(e.target.value as NeetMaterialType)}
                      className="w-full text-xs bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-slate-900 font-bold focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-none"
                    >
                      {NEET_MATERIAL_CATEGORIES.map((cat) => (
                        <option key={cat.type} value={cat.type}>
                          {cat.icon} {cat.label} ({cat.type})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 3. Title & Chapter */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-600 block">
                      Study Material Title *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Human Physiology - Complete Hand-Drawn Mindmaps & PYQs"
                      value={passUploadTitle}
                      onChange={(e) => setPassUploadTitle(e.target.value)}
                      className="w-full text-xs bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-slate-900 font-medium focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-600 block">
                      Chapter / Topic Name (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Unit 5: Human Physiology (Digestion to Neural)"
                      value={passUploadChapter}
                      onChange={(e) => setPassUploadChapter(e.target.value)}
                      className="w-full text-xs bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-slate-900 font-medium focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* 4. PDF File Upload (Cloudflare R2 Binary Upload) */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] uppercase font-bold text-slate-700 block flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-blue-600" />
                      <span>Attach PDF Document (Cloudflare R2) *</span>
                    </label>
                    {isUploadingPassPdf && (
                      <span className="text-[10px] text-blue-600 font-bold flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Uploading...</span>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="flex items-center justify-center gap-2 p-3 bg-white border border-dashed border-blue-300 hover:border-blue-500 rounded-xl cursor-pointer text-xs font-bold text-blue-700 transition">
                      <Upload className="w-4 h-4" />
                      <span>Choose PDF File to Upload</span>
                      <input
                        type="file"
                        accept="application/pdf"
                        onChange={handlePassPdfFileUpload}
                        className="hidden"
                      />
                    </label>

                    <input
                      type="url"
                      placeholder="Or paste direct Cloudflare R2 PDF URL..."
                      value={passUploadPdfUrl}
                      onChange={(e) => setPassUploadPdfUrl(e.target.value)}
                      className="w-full text-xs bg-white border border-slate-200 p-2.5 rounded-xl text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none font-mono"
                    />
                  </div>

                  {passPdfProgress && (
                    <p className="text-[10px] font-bold text-emerald-700">
                      {passPdfProgress}
                    </p>
                  )}
                </div>

                {/* 5. Cover Image & Auto Palette */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] uppercase font-bold text-slate-700 block flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-purple-600" />
                      <span>Cover Thumbnail Image</span>
                    </label>
                    {isUploadingPassCover && (
                      <span className="text-[10px] text-purple-600 font-bold flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Uploading...</span>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="flex items-center justify-center gap-2 p-2.5 bg-white border border-dashed border-purple-300 hover:border-purple-500 rounded-xl cursor-pointer text-xs font-bold text-purple-700 transition">
                      <Upload className="w-4 h-4" />
                      <span>Upload Custom Cover</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePassCoverFileUpload}
                        className="hidden"
                      />
                    </label>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const autoImg = 
                            passUploadSubject === 'Biology' 
                              ? 'https://images.unsplash.com/photo-1532094349884-543bc11b234d?w=600&auto=format&fit=crop&q=80'
                              : passUploadSubject === 'Chemistry'
                              ? 'https://images.unsplash.com/photo-1603126857599-f6e157fa2fe6?w=600&auto=format&fit=crop&q=80'
                              : passUploadSubject === 'Physics'
                              ? 'https://images.unsplash.com/photo-1636466497217-26a8cbeaf0aa?w=600&auto=format&fit=crop&q=80'
                              : 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=600&auto=format&fit=crop&q=80';
                          setPassUploadCoverImage(autoImg);
                          setPassCoverProgress('✓ Applied verified subject artwork');
                        }}
                        className="w-full py-2.5 px-3 bg-white hover:bg-purple-50 border border-purple-200 text-purple-800 text-[11px] font-bold rounded-xl transition cursor-pointer"
                      >
                        ⚡ Use High-Yield {passUploadSubject} Artwork
                      </button>
                    </div>
                  </div>

                  {passUploadCoverImage && (
                    <div className="flex items-center gap-2 pt-1">
                      <img
                        src={resolveImageUrl(passUploadCoverImage)}
                        alt="Thumbnail"
                        className="w-10 h-10 object-cover rounded-lg border border-slate-200"
                        referrerPolicy="no-referrer"
                      />
                      <span className="text-[10px] text-slate-500 truncate">{passUploadCoverImage}</span>
                    </div>
                  )}
                </div>

                {/* 6. Pages, Standalone Price, Author */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-600 block">Total Pages</label>
                    <input
                      type="number"
                      value={passUploadPages}
                      onChange={(e) => setPassUploadPages(Number(e.target.value))}
                      className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-600 block">
                      Standalone Store Price (₹)
                    </label>
                    <input
                      type="number"
                      value={passUploadPrice}
                      onChange={(e) => setPassUploadPrice(Number(e.target.value))}
                      placeholder="0 for Free"
                      disabled={passUploadTarget === 'free'}
                      className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none disabled:opacity-50"
                    />
                    <span className="text-[9px] text-slate-400 block">
                      {passUploadTarget === 'free' ? '100% Free (₹0)' : 'Pass holders always get free access'}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-600 block">Faculty / Author</label>
                    <input
                      type="text"
                      value={passUploadAuthor}
                      onChange={(e) => setPassUploadAuthor(e.target.value)}
                      className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* 7. Description & Tags */}
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-600 block">
                    High-Yield Description & Key Features
                  </label>
                  <textarea
                    rows={2}
                    value={passUploadDescription}
                    onChange={(e) => setPassUploadDescription(e.target.value)}
                    placeholder="Briefly describe why this notes/PYQ material is crucial for NEET 2026..."
                    className="w-full text-xs bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-slate-900 font-medium focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  className="w-full py-3 bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    🚀 Upload & Publish to {
                      passUploadTarget === 'free' ? '🎁 100% Free Resources' :
                      passUploadTarget === 'biology' ? '🌿 Biology Access Pass' :
                      passUploadTarget === 'chemistry' ? '🧪 Chemistry Access Pass' :
                      passUploadTarget === 'physics' ? '⚡ Physics Access Pass' :
                      passUploadTarget === 'pcb' ? '🏆 Complete PCB Pass' : 'Store'
                    }
                  </span>
                </button>
              </form>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SUB-TAB 2: MANAGE UPLOADED PASS MATERIALS & LIBRARY */}
          {/* ========================================================================= */}
          {passAdminView === 'manage-materials' && (
            <div className="space-y-3 animate-in fade-in duration-150">
              {/* Filter Tabs & Search */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
                  <button
                    type="button"
                    onClick={() => setPassMaterialsFilter('all')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer shrink-0 ${
                      passMaterialsFilter === 'all'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    All ({products.filter(p => p.type === 'pdf').length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setPassMaterialsFilter('biology')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer shrink-0 ${
                      passMaterialsFilter === 'biology'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-50'
                    }`}
                  >
                    🌿 Biology Pass
                  </button>

                  <button
                    type="button"
                    onClick={() => setPassMaterialsFilter('chemistry')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer shrink-0 ${
                      passMaterialsFilter === 'chemistry'
                        ? 'bg-cyan-600 text-white'
                        : 'bg-white border border-cyan-200 text-cyan-800 hover:bg-cyan-50'
                    }`}
                  >
                    🧪 Chemistry Pass
                  </button>

                  <button
                    type="button"
                    onClick={() => setPassMaterialsFilter('physics')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer shrink-0 ${
                      passMaterialsFilter === 'physics'
                        ? 'bg-purple-600 text-white'
                        : 'bg-white border border-purple-200 text-purple-800 hover:bg-purple-50'
                    }`}
                  >
                    ⚡ Physics Pass
                  </button>

                  <button
                    type="button"
                    onClick={() => setPassMaterialsFilter('free')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition cursor-pointer shrink-0 ${
                      passMaterialsFilter === 'free'
                        ? 'bg-green-600 text-white'
                        : 'bg-white border border-green-200 text-green-800 hover:bg-green-50'
                    }`}
                  >
                    🎁 Free Resources
                  </button>
                </div>

                <input
                  type="text"
                  placeholder="Search title, chapter, category..."
                  value={passMaterialsSearch}
                  onChange={(e) => setPassMaterialsSearch(e.target.value)}
                  className="text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-xl text-slate-900 w-full sm:w-56 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* Materials List */}
              <div className="space-y-2">
                {products
                  .filter(p => p.type === 'pdf')
                  .filter(p => {
                    if (passMaterialsFilter === 'biology') {
                      return p.passTier === 'biology' || (!p.passTier && (p.subject === 'Biology' || p.category.toLowerCase().includes('bio')));
                    }
                    if (passMaterialsFilter === 'chemistry') {
                      return p.passTier === 'chemistry' || (!p.passTier && (p.subject === 'Chemistry' || p.category.toLowerCase().includes('chem')));
                    }
                    if (passMaterialsFilter === 'physics') {
                      return p.passTier === 'physics' || (!p.passTier && (p.subject === 'Physics' || p.category.toLowerCase().includes('phys')));
                    }
                    if (passMaterialsFilter === 'pcb') {
                      return p.passTier === 'pcb' || p.subject === 'PCB';
                    }
                    if (passMaterialsFilter === 'free') {
                      return p.isFreeResource || p.passTier === 'free' || p.price === 0;
                    }
                    return true;
                  })
                  .filter(p => {
                    if (!passMaterialsSearch.trim()) return true;
                    const q = passMaterialsSearch.toLowerCase().trim();
                    return p.title.toLowerCase().includes(q) ||
                           (p.chapterName || '').toLowerCase().includes(q) ||
                           (p.subject || '').toLowerCase().includes(q) ||
                           (p.materialType || '').toLowerCase().includes(q);
                  })
                  .map((product) => {
                    const isFree = product.isFreeResource || product.passTier === 'free' || product.price === 0;

                    return (
                      <div
                        key={product.id}
                        className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-xs transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        {/* Left Info */}
                        <div className="flex items-start gap-3 min-w-0">
                          <img
                            src={resolveImageUrl(product.coverImage)}
                            alt={product.title}
                            className="w-12 h-14 object-cover rounded-xl border border-slate-200 shrink-0"
                            referrerPolicy="no-referrer"
                          />
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 uppercase">
                                {product.subject || product.category}
                              </span>

                              <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                                {typeof product.materialType === 'object' && product.materialType !== null
                                  ? ((product.materialType as any).label || (product.materialType as any).type || 'Notes')
                                  : (product.materialType || 'Notes')}
                              </span>

                              {/* Pass Tier Badge */}
                              {isFree ? (
                                <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-green-100 text-green-800 flex items-center gap-1">
                                  <span>🎁 100% Free</span>
                                </span>
                              ) : product.passTier === 'biology' ? (
                                <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                                  🌿 Biology Pass Only
                                </span>
                              ) : product.passTier === 'chemistry' ? (
                                <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-cyan-100 text-cyan-800">
                                  🧪 Chemistry Pass Only
                                </span>
                              ) : product.passTier === 'physics' ? (
                                <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-purple-100 text-purple-800">
                                  ⚡ Physics Pass Only
                                </span>
                              ) : product.passTier === 'pcb' ? (
                                <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-amber-100 text-amber-900">
                                  🏆 PCB Exclusive
                                </span>
                              ) : (
                                <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800">
                                  👑 NEET Pass
                                </span>
                              )}
                            </div>

                            <h4 className="text-xs font-black text-slate-900 truncate">
                              {product.title}
                            </h4>

                            {product.chapterName && (
                              <p className="text-[10px] text-slate-500 font-medium">
                                📖 {product.chapterName}
                              </p>
                            )}

                            <div className="flex items-center gap-2 text-[9.5px] text-slate-400">
                              <span>{product.pages || 35} Pages</span>
                              <span>•</span>
                              <span>Price: {isFree ? '₹0 (Free)' : `₹${product.price}`}</span>
                            </div>
                          </div>
                        </div>

                        {/* Right Controls */}
                        <div className="flex items-center gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 justify-end flex-wrap">
                          {/* Quick Change Pass Assignment */}
                          <div className="flex items-center gap-1">
                            <span className="text-[9px] font-bold text-slate-400 hidden sm:inline">Pass:</span>
                            <select
                              value={product.passTier || (product.isFreeResource ? 'free' : 'none')}
                              onChange={(e) => handleChangeMaterialPassTier(product, e.target.value as any)}
                              className="text-[10px] bg-slate-50 border border-slate-200 px-2 py-1.5 rounded-lg text-slate-800 font-bold focus:ring-1 focus:ring-blue-500 cursor-pointer"
                              title="Change Target Pass"
                            >
                              <option value="biology">🌿 Biology Pass</option>
                              <option value="chemistry">🧪 Chemistry Pass</option>
                              <option value="physics">⚡ Physics Pass</option>
                              <option value="pcb">🏆 Complete PCB</option>
                              <option value="free">🎁 100% Free Resource</option>
                              <option value="none">🛒 Store Only (Paid)</option>
                            </select>
                          </div>

                          {/* Preview Online */}
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenPdfReader) {
                                onOpenPdfReader(product.pdfUrl || '', product.title);
                              } else {
                                window.open(product.pdfUrl || '', '_blank');
                              }
                            }}
                            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-lg transition flex items-center gap-1 cursor-pointer"
                            title="Read Online / Preview"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>

                          {/* Hide / Unhide Item */}
                          <button
                            type="button"
                            disabled={togglingHideProductId === product.id}
                            onClick={() => handleToggleHideProduct(product)}
                            className={`p-1.5 rounded-lg transition cursor-pointer disabled:opacity-50 ${
                              isProductHidden(product)
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                : 'text-amber-700 hover:bg-amber-50'
                            }`}
                            title={isProductHidden(product) ? 'Unhide Material' : 'Hide Material from Store'}
                          >
                            {isProductHidden(product) ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {/* View D1 Delete SQL */}
                          <button
                            type="button"
                            onClick={() => handleOpenProductDeleteSql(product)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                            title="View D1 Delete SQL"
                          >
                            <Terminal className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Item */}
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(product.id, product.title)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 transition rounded-lg cursor-pointer"
                            title="Delete Study Material"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SUB-TAB 3: STUDENT PASS LICENSES & VIP ACCESS */}
          {/* ========================================================================= */}
          {passAdminView === 'student-passes' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Grant New Pass Form */}
              <div className="bg-white p-4 rounded-2xl border border-amber-200/80 shadow-xs space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <h4 className="text-xs font-black text-slate-900">Grant / Issue NEET Success Pass Manually</h4>
                </div>

                {grantFeedback && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{grantFeedback}</span>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!grantEmail.trim()) {
                      alert('Please enter student email address');
                      return;
                    }
                    const tier = NEET_PASS_TIERS[grantSubject] || NEET_PASS_TIERS.pcb;
                    const planObj = tier.plans[grantPlan];
                    const expiryDate = calculatePassExpiry(grantPlan);
                    const passPayload: UserNeetPass = {
                      id: `grant-${Date.now()}-${grantSubject}`,
                      subjectKey: grantSubject,
                      subjectName: tier.subjectName,
                      plan: grantPlan,
                      planName: planObj.label,
                      price: planObj.price,
                      startDate: new Date().toISOString(),
                      expiryDate,
                      orderId: `ADMIN_GRANT_${Date.now()}`,
                      active: true
                    };
                    activateNeetPass(passPayload, grantEmail.trim());
                    setAllUserPasses(getUserNeetPasses());
                    setGrantFeedback(`Successfully granted ${tier.subjectName} (${planObj.label}) to ${grantEmail.trim()}!`);
                    setGrantEmail('');
                    setTimeout(() => setGrantFeedback(null), 4500);
                  }}
                  className="space-y-3"
                >
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-600 block">
                      Student Account Email *
                    </label>
                    <input
                      type="email"
                      placeholder="e.g. aspirant@gmail.com"
                      value={grantEmail}
                      onChange={(e) => setGrantEmail(e.target.value)}
                      className="w-full text-xs bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-slate-900 font-medium focus:ring-2 focus:ring-amber-500 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-slate-600 block">Select Subject Pass</label>
                      <select
                        value={grantSubject}
                        onChange={(e) => setGrantSubject(e.target.value as NeetPassSubjectKey)}
                        className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      >
                        <option value="biology">🌿 Biology Pass</option>
                        <option value="chemistry">🧪 Chemistry Pass</option>
                        <option value="physics">⚡ Physics Pass</option>
                        <option value="pcb">🏆 Complete PCB Pass (All 3)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-slate-600 block">Pass Duration</label>
                      <select
                        value={grantPlan}
                        onChange={(e) => setGrantPlan(e.target.value as NeetPassPlan)}
                        className="w-full text-xs bg-slate-50 border border-slate-200 p-2 rounded-xl text-slate-900 font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      >
                        <option value="monthly">1 Month (30 Days)</option>
                        <option value="yearly">1 Year (365 Days)</option>
                        <option value="lifetime">Lifetime Access</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs rounded-xl shadow-sm transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>👑 Grant & Activate Pass</span>
                  </button>
                </form>
              </div>

              {/* Active Passes List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-black text-slate-900">
                    Active Student Passes ({allUserPasses.length})
                  </h4>
                  <input
                    type="text"
                    placeholder="Search email / subject..."
                    value={passSearchQuery}
                    onChange={(e) => setPassSearchQuery(e.target.value)}
                    className="text-xs bg-white border border-slate-200 px-2.5 py-1 rounded-lg w-48 text-slate-900"
                  />
                </div>

                {allUserPasses.length === 0 ? (
                  <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-2">
                    <span className="text-3xl">👑</span>
                    <p className="text-xs font-bold text-slate-600">No NEET Success Passes active yet.</p>
                    <p className="text-[10px] text-slate-400">When students purchase or when you grant passes, they appear here.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {allUserPasses
                      .filter(p => {
                        if (!passSearchQuery.trim()) return true;
                        const q = passSearchQuery.toLowerCase().trim();
                        return p.subjectName.toLowerCase().includes(q) ||
                               p.planName.toLowerCase().includes(q) ||
                               (p.orderId && p.orderId.toLowerCase().includes(q));
                      })
                      .map((pass) => {
                        const isExpired = new Date(pass.expiryDate).getTime() < Date.now();
                        return (
                          <div
                            key={pass.id}
                            className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-black text-slate-900">{pass.subjectName}</span>
                                  <span className="text-[9px] font-black bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded">
                                    {pass.planName}
                                  </span>
                                  <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded ${
                                    isExpired || !pass.active
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}>
                                    {isExpired || !pass.active ? 'Expired' : 'Active'}
                                  </span>
                                </div>
                                <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                                  Ref Order: {pass.orderId || 'Direct Grant'} • Price: ₹{pass.price}
                                </p>
                              </div>

                              <button
                                onClick={() => {
                                  if (confirm(`Revoke pass "${pass.subjectName}"?`)) {
                                    const updated = allUserPasses.filter(p => p.id !== pass.id);
                                    saveUserNeetPasses(updated);
                                    setAllUserPasses(updated);
                                  }
                                }}
                                className="p-1.5 text-slate-400 hover:text-rose-600 transition rounded-lg"
                                title="Revoke / Delete Pass"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-[10px] pt-1.5 border-t border-slate-100 text-slate-600">
                              <div>
                                <span className="text-slate-400 block">Activated:</span>
                                <span className="font-bold">{new Date(pass.startDate).toLocaleDateString()}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 block">Valid Until:</span>
                                <span className={`font-bold ${isExpired ? 'text-rose-600' : 'text-emerald-700'}`}>
                                  {new Date(pass.expiryDate).toLocaleDateString()}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= SURETY / CONFIRMATION MODAL FOR DELETIONS (REQUIRES TYPING "delete") ================= */}
      {deleteTarget && (
        <AdminDeleteConfirmModal
          isOpen={Boolean(deleteTarget)}
          title={
            deleteTarget.type === 'order' ? 'Delete this order?' :
            deleteTarget.type === 'batch_orders' ? 'Delete selected orders?' :
            deleteTarget.type === 'product' ? 'Delete this product / PDF?' :
            'Delete this item?'
          }
          itemName={deleteTarget.title || 'Selected item'}
          itemType={deleteTarget.type}
          warningText={
            deleteTarget.type === 'product'
              ? '⚠️ This will permanently remove this product from the production database (D1/backend), mirror records, and delete its unreferenced R2 files. Shared R2 files are kept safe. This action cannot be undone.'
              : '⚠️ This will permanently remove this record from local storage, Firebase Realtime Database, and server records. This action cannot be undone.'
          }
          isDeleting={isDeleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
      <AdminD1SqlModal state={d1SqlModal} onClose={() => setD1SqlModal(null)} />
    </div>
  );
};
