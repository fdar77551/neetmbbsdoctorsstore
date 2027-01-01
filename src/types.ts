export type ProductType = 'book' | 'pdf';

export type ProductCategory = 'All' | 'Physics' | 'Chemistry' | 'Biology' | 'Full NEET Combo' | 'PYQ' | 'Mock Tests';

export type NeetSubject = 'Biology' | 'Chemistry' | 'Physics' | 'Complete PCB';

export type NeetMaterialType = 
  | 'Notes'
  | 'PYQs'
  | 'MCQs'
  | 'Formulas'
  | 'Revision Material'
  | 'Tests'
  | 'Short Notes'
  | 'NCERT Content'
  | 'New Content';

export type NeetPassPlan = 'monthly' | 'yearly' | 'lifetime';
export type NeetPassSubjectKey = 'biology' | 'chemistry' | 'physics' | 'pcb';

export interface UserNeetPass {
  id: string;
  subjectKey: NeetPassSubjectKey;
  subjectName: string;
  plan: NeetPassPlan;
  planName: string;
  price: number;
  startDate: string;
  expiryDate: string; // ISO date string or 'lifetime'
  orderId: string;
  active: boolean;
}

export interface DownloadHistoryItem {
  id: string;
  productId: string;
  title: string;
  subject?: string;
  materialType?: string;
  pdfUrl: string;
  downloadedAt: string;
}

export interface Product {
  id: string;
  title: string;
  author: string;
  type: ProductType;
  category: string;
  subject?: NeetSubject | string;
  materialType?: NeetMaterialType | string;
  passTier?: 'biology' | 'chemistry' | 'physics' | 'pcb' | 'all' | 'free' | 'none';
  chapterName?: string;
  isFreeResource?: boolean;
  includedInPass?: boolean;
  downloadCount?: number;
  price: number;
  originalPrice: number;
  rating: number;
  reviewsCount: number;
  coverImage: string;
  sampleImages?: string[];
  pdfUrl?: string; // For instant PDF download
  description: string;
  features: string[];
  tags?: string[]; // Product tags uploaded by admin for fast interactive search
  pages?: number;
  edition?: string;
  isbn?: string;
  language?: string;
  inStock?: boolean;
  isBestSeller?: boolean;
  isActive?: boolean;
  isPublished?: boolean;
  isHidden?: boolean;
  isDeleted?: boolean;
  codAvailable?: boolean; // For physical books: true by default when undefined
  status?: 'published' | 'draft' | 'inactive' | 'archived' | 'deleted';
  visibility?: 'public' | 'draft' | 'private' | 'unlisted' | 'hidden';
  shippingCost?: number; // Configurable per product (0 = Free Shipping)
  isFreeShipping?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface BannerSlide {
  id: string;
  titleLine1: string;
  titleLine2: string;
  titleLine3: string;
  subtitle: string;
  buttonText: string;
  badge: string;
  type: ProductType;
  imageUrl?: string; // Uploaded to Cloudflare R2 or direct link
  active: boolean;
}

export interface ShippingAddress {
  fullName: string;
  phoneNumber: string;
  addressLine1: string;
  addressLine2: string;
  state: string;
  district: string;
  pincode: string;
  landmark?: string;
}

export type OrderStatus = 'new' | 'accepted' | 'delivered' | 'cancelled';

export interface OrderItem {
  productId: string;
  title: string;
  author: string;
  type: ProductType;
  price: number;
  quantity: number;
  coverImage: string;
  pdfUrl?: string;
}

export interface Order {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  items: OrderItem[];
  totalAmount: number;
  subtotal?: number;
  shippingCost?: number;
  discountAmount?: number;
  paymentId: string;
  razorpayOrderId: string;
  paymentStatus: 'paid' | 'pending' | 'failed' | 'cod' | 'paid_sandbox';
  shippingAddress?: ShippingAddress;
  status: OrderStatus;
  orderDate: string;
  estimatedDelivery?: string;
  deliveredDate?: string;
  invoiceNumber: string;
  notes?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  avatarUrl?: string;
  phoneNumber?: string;
  role: 'user' | 'admin';
  createdAt: string;
  totalOrders?: number;
  totalSpent?: number;
  savedAddresses?: ShippingAddress[];
  neetPasses?: UserNeetPass[];
}

export interface CloudflareR2Config {
  accountId: string;
  bucketName: string;
  accessKeyId: string;
  secretAccessKey: string; // 64-character hex
  s3Endpoint: string;
  publicDevUrl: string;
  customCdnDomain?: string;
  storageMode?: 'proxy' | 'direct_r2' | 'custom_cdn';
  apiToken?: string;
  d1DatabaseId?: string;
  d1Name?: string;
}

export interface StoreConfig {
  storeName: string;
  tagline: string;
  supportEmails: string[];
  supportPhones: string[];
  whatsappNumber: string;
  whatsappUrl?: string;
  telegramUsername: string; // e.g. @neetmbbsdoctors or link
  telegramLink: string;
  telegramUrl?: string;
  instagramUrl?: string;
  youtubeUrl?: string;
  hardcopyCardImage?: string;
  softcopyCardImage?: string;
  popularBookIds?: string[];
  featuredPdfIds?: string[];
  websiteUrl: string;
  companyLegalName: string;
  gstin: string;
  storeAddress: string;
  hideDigitalPassSection?: boolean;
  pdfSimpleLayout?: boolean;
  hideCoursesSection?: boolean;
}

export interface SiteErrorReport {
  id: string;
  source: 'cbt_empty_test' | 'cbt_load_error' | 'runtime_crash' | 'network_error' | 'general';
  title: string;
  message: string;
  testId?: string;
  testTitle?: string;
  userEmail?: string;
  path?: string;
  stack?: string;
  createdAt: string;
  resolved?: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface SupportMessage {
  id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  createdAt: string;
  status: 'unread' | 'read' | 'replied';
}

export type ReviewProductType = 'book' | 'pdf' | 'mock_test' | 'course' | 'all' | 'general';

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percentage' | 'flat'; // 'percentage' (%) or 'flat' (₹)
  discountValue: number;
  minAmount?: number;
  maxDiscount?: number; // Cap for percentage discount
  startDate?: string;
  expiryDate?: string;
  totalUsageLimit?: number;
  perUserUsageLimit?: number;
  currentUsageCount?: number;
  active: boolean;
  applicableProductTypes: ('book' | 'pdf' | 'mock_test' | 'course' | 'all')[];
  applicableProductIds?: string[];
  createdAt: string;
}

export interface CouponUsageRecord {
  id: string;
  couponCode: string;
  discountAmount: number;
  originalAmount: number;
  finalAmount: number;
  userId: string;
  userEmail: string;
  orderId: string;
  productType?: string;
  productId?: string;
  usedAt: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  productType: ReviewProductType;
  productTitle?: string;
  userId: string;
  userEmail: string;
  userName: string;
  userAvatar?: string;
  rating: number; // 1 to 5 stars
  comment: string;
  isVerifiedPurchase?: boolean;
  isHidden?: boolean;
  createdAt: string;
}

export interface PdfAccessRecord {
  id: string;
  userId: string;
  userEmail: string;
  productId: string;
  productTitle: string;
  pdfUrl: string;
  orderId: string;
  grantedAt: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  paymentId: string;
  gateway: string;
  amount: number;
  status: string;
  signature?: string;
  createdAt: string;
}

// ==========================================
// MOCK TEST SYSTEM TYPES
// ==========================================

export type MockTestType = 
  | 'full_syllabus' 
  | 'part_test' 
  | 'chapter_test' 
  | 'subject_test' 
  | 'pyq_based' 
  | 'custom';

export type MockTestCategory =
  | 'chapter_wise'
  | 'full_subject'
  | 'full_syllabus'
  | 'cbt_mock'
  | 'pyq'
  | 'custom_practice'
  | (string & {});

export type TestCategoryThemePreset =
  | 'blue'
  | 'purple'
  | 'amber'
  | 'emerald'
  | 'rose'
  | 'indigo'
  | 'violet'
  | 'cyan'
  | 'teal'
  | 'slate';

export type TestVisibility = 'public' | 'unlisted' | 'draft';

export interface TestCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  bannerImageUrl?: string;
  themePreset?: TestCategoryThemePreset;
  displayOrder: number;
  isVisible: boolean;
  isDefault: boolean;
  badgeText?: string;
  accentTags?: string[];
  ctaText?: string;
  createdAt: string;
  updatedAt: string;
}

export type MockSubject = 'Physics' | 'Chemistry' | 'Biology';

export type MockQuestionDifficulty = 'Easy' | 'Moderate' | 'Hard';

export interface MockQuestionOption {
  label: 'A' | 'B' | 'C' | 'D';
  type: 'text' | 'image' | 'text_and_image';
  value?: string;
  imageUrl?: string;
}

export interface MockQuestionContentBlock {
  type: 'text' | 'image';
  value?: string;
  imageUrl?: string;
}

export interface MockMatchTableRow {
  leftKey: string;
  leftText: string;
  leftImageUrl?: string;
  rightKey: string;
  rightText: string;
  rightImageUrl?: string;
}

export interface MockMatchTable {
  column1Header: string;
  column2Header: string;
  leftTableImageUrl?: string;
  rightTableImageUrl?: string;
  showBorders?: boolean;
  rows: MockMatchTableRow[];
}

export interface MockStructuredTableCellMeta {
  rowSpan?: number;
  colSpan?: number;
  hidden?: boolean;
  imageUrl?: string;
  align?: 'left' | 'center' | 'right';
}

export interface MockStructuredTable {
  headers: string[];
  rows: string[][];
  caption?: string;
  showBorders?: boolean;
  alignment?: 'left' | 'center' | 'right';
  cellMeta?: Record<string, MockStructuredTableCellMeta>;
}

export interface MockQuestionImageAttachment {
  id: string;
  url: string;
  placement:
    | 'before_question'
    | 'between_paragraphs'
    | 'after_question'
    | 'option_A'
    | 'option_B'
    | 'option_C'
    | 'option_D'
    | 'match_left_table'
    | 'match_right_table'
    | 'table_cell'
    | 'assertion_reason'
    | 'explanation'
    | 'answer_key_explanation';
  paragraphIndex?: number;
  tableRow?: number;
  tableCol?: number;
  caption?: string;
  altText?: string;
  alignment?: 'left' | 'center' | 'right';
  widthPercent?: number;
  rotation?: number;
}

export interface MockQuestionLanguageContent {
  questionText: string;
  options: MockQuestionOption[];
  explanation?: string;
  explanationImageUrl?: string;
  figureUrl?: string;
  matchTable?: MockMatchTable;
  structuredTable?: MockStructuredTable;
}

export interface MockQuestion {
  id: string;
  testId?: string;
  questionNumber: number;
  subject: MockSubject;
  chapter?: string;
  difficulty?: MockQuestionDifficulty;
  // Bilingual representations: One question, multiple language versions
  languages?: {
    en: MockQuestionLanguageContent;
    hi?: MockQuestionLanguageContent;
  };
  // Match-the-column table & structured data table
  matchTable?: MockMatchTable;
  structuredTable?: MockStructuredTable;
  // Figures
  figures?: string[];
  figureUrl?: string;
  questionImageUrl?: string; // Backwards-compatible alias for primary figure
  imageAttachments?: MockQuestionImageAttachment[];
  hasFigure?: boolean;
  sourcePageNumber?: number;
  questionText: string;
  options: MockQuestionOption[];
  explanation?: string;
  explanationImageUrl?: string;
  questionContent?: MockQuestionContentBlock[];
  // Diagram hints & cropping flags for admin phone-gallery workflow
  needsDiagramCrop?: boolean;
  diagramHint?: string;
  figureDescription?: string;
  optionsWithFigures?: any;
  // Option figures (e.g. chemical structures for A, B, C, D)
  optionFigures?: {
    A?: string;
    B?: string;
    C?: string;
    D?: string;
  };
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  answerStatus?: 'matched' | 'answer_missing' | 'manual' | 'inferred';
  marks?: number;
  negativeMarks?: number;
  pdfPageNumber?: number;
  pdfPageRange?: string;
  sourcePageEnd?: number;
  sourcePages?: number[];
  sourcePageRange?: string;
  figureCropInfo?: {
    box?: number[];
    pageNumber?: number;
    cropUrl?: string;
    isManualCrop?: boolean;
    confidence?: number;
    label?: string;
  };
  sourceMetadata?: {
    pdfId?: string;
    pdfName?: string;
    pageNumber?: number;
    questionNumber?: number;
    targetType?: 'question' | 'option_A' | 'option_B' | 'option_C' | 'option_D' | 'matchTable';
    box?: [number, number, number, number];
    cropUrl?: string;
    storagePath?: string;
  };
  needsReview?: boolean;
  reviewReason?: string;
  validationStatus?: 'verified' | 'needs_review' | 'failed';
  validationIssues?: string[];
  stem?: {
    en?: string;
    hi?: string;
  };
}

export interface MockTest {
  id: string;
  testNumber: string; // e.g. "Test 01" or "#01"
  code?: string; // e.g. "01" or "#01"
  title: string;
  description: string;
  shortDescription?: string;
  fullDescription?: string;
  folderId?: string;
  folderName?: string;
  testTypeCategory?: MockTestCategory; // Legacy / primary category slug
  categoryIds?: string[]; // Dynamic multi-category assignments
  isStandalone?: boolean; // Published independently without category listing
  visibility?: 'public' | 'unlisted' | 'draft' | 'hidden';
  isHidden?: boolean;
  sourceJobId?: string; // Back-link to Parser 2.0/3.0 job
  thumbnailUrl?: string;
  language?: 'en' | 'hi' | 'bilingual';
  subject?: MockSubject | 'Combined'; // 'Physics' | 'Chemistry' | 'Biology' | 'Combined'
  chapter?: string; // Chapter name (e.g. "Laws of Motion", "Chemical Bonding")
  orderIndex?: number;
  type: MockTestType;
  subjects: (MockSubject | string)[];
  totalQuestions: number;
  durationMinutes: number; // e.g. 180
  totalMarks?: number;
  maxMarks: number; // e.g. 720
  correctMarks: number; // +4
  negativeMarks: number; // -1
  price: number; // e.g. 99 (0 for free)
  isFree?: boolean;
  isPaid?: boolean;
  isPurchased?: boolean;
  originalPrice?: number; // e.g. 299
  discountedPrice?: number;
  razorpayPlanId?: string;
  difficulty?: MockQuestionDifficulty;
  status: 'draft' | 'published';
  syllabus?: string;
  instructions?: string[];
  languages?: ('en' | 'hi')[]; // ['en', 'hi']
  isBilingual?: boolean;
  attemptLimit?: 'once' | 'multiple' | 'unlimited';
  allowMultipleAttempts: boolean;
  showLeaderboard: boolean;
  createdAt: string;
  updatedAt?: string;
  startDate?: string;
  endDate?: string;
  scheduledAt?: string;
  questionsCount?: number;
  questions?: MockQuestion[];
  purchasesCount?: number;
  completionsCount?: number;
  pdfUrl?: string;
  answerKeyStatus?: 'pending' | 'reviewed' | 'published';
}

export interface MockTestPackagePricing {
  // 1. Chapter-wise Subject Packages
  chapterWiseBiologyPrice: number;
  chapterWiseChemistryPrice: number;
  chapterWisePhysicsPrice: number;
  // 2. Whole 3 Subjects (Full Subject Tests - PCB Combined)
  fullSubjectAll3Price: number;
  // 3. Full Syllabus Grand Tests
  fullSyllabusAllPrice: number;
  // Optional original comparison prices
  chapterWiseBiologyOriginalPrice?: number;
  chapterWiseChemistryOriginalPrice?: number;
  chapterWisePhysicsOriginalPrice?: number;
  fullSubjectAll3OriginalPrice?: number;
  fullSyllabusAllOriginalPrice?: number;
}

export interface MockTestPurchase {
  id: string;
  testId: string;
  userId: string;
  userEmail: string;
  userName?: string;
  orderId: string;
  paymentId: string;
  amount: number;
  purchaseDate: string;
  status: 'active' | 'completed';
  packageType?: 'individual' | 'chapter_wise_Biology' | 'chapter_wise_Chemistry' | 'chapter_wise_Physics' | 'full_subject' | 'full_syllabus';
}

export interface SubjectScoreBreakdown {
  correct: number;
  incorrect: number;
  unanswered: number;
  score: number;
  totalMarks: number;
  questionsCount: number;
}

export interface MockTestAttempt {
  id: string;
  testId: string;
  testTitle?: string;
  attemptNumber?: number; // 1, 2, 3...
  userId: string;
  userEmail: string;
  userName: string;
  startedAt: string; // ISO timestamp
  expiresAt: string; // ISO timestamp
  submittedAt?: string; // ISO timestamp
  endTime?: string; // ISO timestamp
  timeTakenFormatted?: string; // e.g. "2h 41m"
  rank?: number;
  status: 'in_progress' | 'submitted' | 'timed_out';
  answers: Record<number, 'A' | 'B' | 'C' | 'D'>; // questionNumber -> chosen option
  markedForReview: number[]; // array of question numbers
  visited: number[]; // array of question numbers
  timeSpentSeconds: number;
  score?: number;
  maxMarks?: number;
  correctCount?: number;
  incorrectCount?: number;
  unansweredCount?: number;
  accuracy?: number; // percentage
  subjectScores?: {
    Physics: SubjectScoreBreakdown;
    Chemistry: SubjectScoreBreakdown;
    Biology: SubjectScoreBreakdown;
  };
  isTrialAttempt?: boolean;
  attemptType?: 'standard' | 'free_trial';
  trialAttemptId?: string;
}

export type FreeTrialFrequency =
  | 'always'
  | 'every_visit'
  | 'once_per_session'
  | 'once_per_day'
  | 'twice_per_24h'
  | 'once_ever'
  | 'custom';
export type FreeTrialAttemptPolicy = 'unlimited' | 'once_per_user' | 'once_per_day';
export type FreeTrialStatus = 'ACTIVE' | 'DISABLED' | 'TEST_UNAVAILABLE';

export interface FreeTrialConfig {
  enabled: boolean;
  selectedTestId: string | null;
  promoTitle: string;
  promoDescription: string;
  badgeLabel: string;
  ctaText: string;
  bannerImageUrl: string;
  bannerObjectPosition?: string;
  durationOverrideMinutes?: number | null;
  frequency: FreeTrialFrequency;
  maxShowsPer24h?: number; // Used when frequency === 'custom'
  attemptPolicy: FreeTrialAttemptPolicy;
  status?: FreeTrialStatus;
  autoDisabled?: boolean;
  warning?: string | null;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SeoPageOverride {
  title?: string;
  description?: string;
  indexable?: boolean;
}

export interface SeoConfig {
  gscVerificationCode: string;
  defaultTitle: string;
  defaultDescription: string;
  defaultOgImage: string;
  pages?: Record<string, SeoPageOverride>;
  updatedAt?: string;
  updatedBy?: string;
}

export interface FreeTrialAttempt {
  id: string;
  testId: string;
  testTitle: string;
  userId: string;
  userEmail: string;
  userName: string;
  startedAt: string;
  submittedAt?: string;
  status: 'in_progress' | 'submitted' | 'timed_out';
  score?: number;
  maxMarks?: number;
  correctCount?: number;
  incorrectCount?: number;
  unansweredCount?: number;
  accuracy?: number;
  timeSpentSeconds?: number;
}

export interface MockTestLeaderboardEntry {
  rank: number;
  userId: string;
  userName: string;
  score: number;
  maxMarks: number;
  accuracy: number;
  timeSpentSeconds: number;
  submittedAt: string;
  testId?: string;
  testTitle?: string;
  photoURL?: string;
  avatarUrl?: string;
}

export interface CombinedLeaderboardUser {
  rank: number;
  userId: string;
  userName: string;
  score: number; // Combined or best score
  totalScore: number;
  bestScore: number;
  averageScore: number;
  testsAttempted: number;
  accuracy: number;
  lastAttemptDate: string;
  photoURL?: string;
  avatarUrl?: string;
}

// ==========================================
// NEET (11th & 12th) FULL COURSE SYSTEM TYPES
// ==========================================

export interface NeetFullCourseConfig {
  id: string; // 'neet-full-course-11-12' or 'course-class-6', 'course-class-7', etc.
  title: string;
  subtitle: string;
  description: string;
  targetClass?: string; // 'Class 6th', 'Class 7th', 'Class 8th', 'Class 9th', 'Class 10th', 'Class 11th', 'Class 12th', 'NEET (11th & 12th)', 'Dropper'
  badgeText?: string;
  price: number;
  originalPrice: number;
  sampleDriveLink: string;
  mainCourseDriveLink?: string; // Private - only exposed upon verified purchase
  isActive: boolean;
  features?: string[];
  highlights?: string[];
}

export interface NeetFullCoursePurchase {
  id: string;
  courseId: string;
  userId: string;
  userEmail: string;
  userName?: string;
  orderId: string;
  paymentId: string;
  amount: number;
  purchaseDate: string;
  status: 'active' | 'completed';
}

