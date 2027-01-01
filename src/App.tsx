import React, { useState, useEffect, useMemo } from 'react';
import { 
  Product, 
  ProductType, 
  ProductCategory, 
  Order, 
  UserProfile, 
  CartItem,
  StoreConfig
} from './types';
import { 
  getStoredProducts, 
  getStoredOrders, 
  getRegisteredUsers, 
  getStoredCart, 
  saveStoredCart, 
  getStoredWishlist, 
  saveStoredWishlist,
  getCurrentUser,
  saveCurrentUser,
  sortProductsNewestFirst,
  migrateExistingProductsToR2Cdn,
  hasUserPurchasedProduct,
  getStoredStoreConfig,
  isProductPubliclyVisible,
  refreshProductsFromDatabase
} from './lib/storage';
import { auth, onAuthStateChanged, isUserAdmin, fbSignOut } from './lib/firebase';
import { Header } from './components/Header';
import { HeroBanner } from './components/HeroBanner';
import { FormatSelectionSection } from './components/FormatSelectionSection';
import { FormatListingView } from './components/FormatListingView';
import { NewsletterFooter } from './components/NewsletterFooter';
import { BottomNavigation, ActiveNavScreen } from './components/BottomNavigation';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { OrdersView } from './components/OrdersView';
import { PdfPurchasesView } from './components/PdfPurchasesView';
import { AccountView } from './components/AccountView';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { InvoiceModal } from './components/InvoiceModal';
import { PdfReaderModal } from './components/PdfReaderModal';
import { SupportModal } from './components/SupportModal';
import { WishlistModal } from './components/WishlistModal';
import { WishlistSectionView } from './components/WishlistSectionView';
import { SoftCopyPdfPortal } from './components/SoftCopyPdfPortal';
import { HomeHeroSection } from './components/HomeHeroSection';
import { HomeCategoryCards } from './components/HomeCategoryCards';
import { 
  PopularPhysicalBooksSection, 
  DigitalStudyMaterialSection, 
  FeaturedMockTestsSection, 
  ConnectWithUsSection 
} from './components/HomeImage1Sections';
import { TrustBadges } from './components/TrustBadges';
import { MockTestsListingView } from './components/MockTestsListingView';
import { CbtTestInterface } from './components/CbtTestInterface';
import { MockTestResultView } from './components/MockTestResultView';
import { MockTestLeaderboardModal } from './components/MockTestLeaderboardModal';
import { MockTest, MockTestAttempt, NeetFullCourseConfig } from './types';
import { saveStoredMockPurchase, getStoredMockTests, syncAllMockTestsFromSources, hasUserPurchasedMockTest } from './lib/mockTestData';
import { HomeFullCourseCard } from './components/HomeFullCourseCard';
import { FullCourseDetailView } from './components/FullCourseDetailView';
import { 
  getFullCourseConfig, 
  syncFullCourseConfigFromBackend, 
  convertCourseToCartProduct, 
  COURSE_ID 
} from './lib/fullCourseData';
import { CheckCircle2, Package } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { reportSiteError } from './lib/errorReporter';
import { FreeTrialPopup } from './components/FreeTrialPopup';
import { FreeTrialConfig, SeoConfig } from './types';
import {
  DEFAULT_FREE_TRIAL_CONFIG,
  authorizeFreeTrialStart,
  fetchFreeTrialState,
  fetchSeoConfig,
  markFreeTrialPopupDismissed,
  recordFreeTrialAttempt,
  shouldShowFreeTrialPopup
} from './lib/freeTrialData';
import { applyGscVerificationMeta, updatePageSeo, updateProductSeo } from './lib/seo';
import { NotificationsView } from './components/NotificationsView';
import { LatestUpdatesView } from './components/LatestUpdatesView';
import { ContactSupportView } from './components/ContactSupportView';
import { AboutUsView } from './components/AboutUsView';

export default function App() {
  // Navigation & View States
  const [currentScreen, setCurrentScreen] = useState<ActiveNavScreen>('home');
  const [selectedFormat, setSelectedFormat] = useState<ProductType>('book');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Mock Test System States
  const [activeMockTest, setActiveMockTest] = useState<MockTest | null>(null);
  const [activeMockTestAttempt, setActiveMockTestAttempt] = useState<MockTestAttempt | null>(null);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [leaderboardMockTest, setLeaderboardMockTest] = useState<MockTest | null>(null);
  const [mockTestsList, setMockTestsList] = useState<MockTest[]>(() => getStoredMockTests());

  // Free Trial Promotional Popup States
  const [freeTrialConfig, setFreeTrialConfig] = useState<FreeTrialConfig>({ ...DEFAULT_FREE_TRIAL_CONFIG });
  const [seoConfig, setSeoConfig] = useState<SeoConfig | null>(null);
  const [freeTrialTest, setFreeTrialTest] = useState<MockTest | null>(null);
  const [isFreeTrialPopupOpen, setIsFreeTrialPopupOpen] = useState(false);
  const [isStartingFreeTrial, setIsStartingFreeTrial] = useState(false);
  const [freeTrialError, setFreeTrialError] = useState<string | null>(null);
  const [activeTrialSession, setActiveTrialSession] = useState<{
    trialAttemptId: string;
    testId: string;
    durationOverrideMinutes: number | null;
  } | null>(null);

  // NEET Full Course State
  const [fullCourseConfig, setFullCourseConfig] = useState<NeetFullCourseConfig>(() => getFullCourseConfig());

  // Data States
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() => getCurrentUser());
  const [storeConfig, setStoreConfig] = useState<StoreConfig>(() => getStoredStoreConfig());

  // Modal States
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>('login');
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [activeInvoiceOrder, setActiveInvoiceOrder] = useState<Order | null>(null);
  const [pdfReaderData, setPdfReaderData] = useState<{ url: string; title: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Initialize data, listeners & Deep-Link Product Check
  useEffect(() => {
    try {
      migrateExistingProductsToR2Cdn();
    } catch (e) {}

    const loadedProducts = getStoredProducts();
    setProducts(loadedProducts);
    setOrders(getStoredOrders());
    setUsers(getRegisteredUsers());
    setCart(getStoredCart());
    setWishlist(getStoredWishlist());
    setStoreConfig(getStoredStoreConfig());

    const savedUser = getCurrentUser();
    if (savedUser) {
      setUserProfile(savedUser);
    }

    // Check URL parameters for direct deep-linking
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const sharedProdId = urlParams.get('product') || (window.location.hash.startsWith('#product-') ? window.location.hash.replace('#product-', '') : null);
      if (sharedProdId) {
        const found = loadedProducts.find(p => p.id === sharedProdId && isProductPubliclyVisible(p));
        if (found) {
          setSelectedProduct(found);
        }
      }

      const invoiceId = urlParams.get('invoice') || urlParams.get('order');
      if (invoiceId) {
        const rawInv = invoiceId.trim().replace(/^#/, '');
        const loadedOrders = getStoredOrders();
        const foundOrder = loadedOrders.find(o => 
          o.id === rawInv || 
          o.id === `ORD-${rawInv}` || 
          o.invoiceNumber === rawInv ||
          o.invoiceNumber === `INV-${rawInv}` ||
          o.id.replace(/^ORD-/, '') === rawInv
        );
        if (foundOrder) {
          setActiveInvoiceOrder(foundOrder);
        }
      }
    } catch (e) {}

    const handleProductsUpdate = () => {
      const prods = getStoredProducts();
      setProducts(prods);
    };
    const handleOrdersUpdate = () => setOrders(getStoredOrders());
    const handleUsersUpdate = () => {
      const allUsers = getRegisteredUsers();
      setUsers(allUsers);
      const current = getCurrentUser();
      if (current && current.email) {
        const currentEmail = current.email.toLowerCase().trim();
        const matched = allUsers.find(u => (u?.email || '').toLowerCase().trim() === currentEmail);
        if (matched) {
          setUserProfile(matched);
          saveCurrentUser(matched);
        }
      }
    };
    const handleCartUpdate = () => setCart(getStoredCart());
    const handleWishlistUpdate = () => setWishlist(getStoredWishlist());
    const handleCurrentUserUpdate = () => {
      setUserProfile(getCurrentUser());
    };
    const handleStoreConfigUpdate = () => {
      setStoreConfig(getStoredStoreConfig());
    };
    const handleCourseConfigUpdate = (e: any) => {
      if (e?.detail) setFullCourseConfig(e.detail);
      else setFullCourseConfig(getFullCourseConfig());
    };
    const handleMockTestsUpdate = () => {
      setMockTestsList(getStoredMockTests());
    };

    window.addEventListener('neetmbbs_products_updated', handleProductsUpdate);
    window.addEventListener('neetmbbs_orders_updated', handleOrdersUpdate);
    window.addEventListener('neetmbbs_users_updated', handleUsersUpdate);
    window.addEventListener('neetmbbs_cart_updated', handleCartUpdate);
    window.addEventListener('neetmbbs_wishlist_updated', handleWishlistUpdate);
    window.addEventListener('neetmbbs_current_user_updated', handleCurrentUserUpdate);
    window.addEventListener('neetmbbs_store_config_updated', handleStoreConfigUpdate);
    window.addEventListener('neetmbbs_course_config_updated', handleCourseConfigUpdate);
    window.addEventListener('neetmbbs_mock_tests_updated', handleMockTestsUpdate);

    // Initial background sync for mock tests from Cloudflare D1 & Firebase
    syncAllMockTestsFromSources().then(synced => {
      if (synced && synced.length > 0) {
        setMockTestsList(synced);
      }
    }).catch(() => {});

    // Initial authoritative sync for products from D1/backend API
    refreshProductsFromDatabase('all').catch(() => {});

    // Initial background sync with backend course endpoint
    syncFullCourseConfigFromBackend(isUserAdmin(userProfile?.email)).then(cfg => {
      if (cfg) setFullCourseConfig(cfg);
    }).catch(() => {});

    // Check deep linking for full course & shared mock test links
    try {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get('testId') || urlParams.get('mockTest')) {
        setCurrentScreen('mock-tests');
      } else if (urlParams.get('course') === 'neet-full-course' || window.location.hash === '#full-course' || window.location.hash === '#neet-full-course') {
        setCurrentScreen('neet-full-course');
      }
    } catch (e) {}

    // Lightweight global error reporter (ignores benign ResizeObserver/HMR noise)
    const handleWindowError = (event: ErrorEvent) => {
      const msg = String(event?.message || '');
      if (!msg || /ResizeObserver|WebSocket|HMR|Script error/i.test(msg)) return;
      reportSiteError({
        category: 'runtime_crash',
        title: 'Unhandled Browser Error',
        message: msg,
        screen: window.location.pathname + window.location.search
      });
    };
    window.addEventListener('error', handleWindowError);

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser && fbUser.email) {
        const cleanFbEmail = fbUser.email.toLowerCase().trim();
        const registered = getRegisteredUsers().find(
          u => (u?.email || '').toLowerCase().trim() === cleanFbEmail
        );
        const isAdmin = isUserAdmin(fbUser.email);
        const resolvedProfile: UserProfile = registered || {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || fbUser.email.split('@')[0],
          role: isAdmin ? 'admin' : 'user',
          createdAt: new Date().toISOString()
        };
        setUserProfile(resolvedProfile);
        saveCurrentUser(resolvedProfile);
      }
    });

    const handleNavigateMockTests = () => {
      syncAllMockTestsFromSources().then(synced => {
        if (synced && synced.length > 0) {
          setMockTestsList(synced);
        }
      }).catch(() => {});
      setCurrentScreen('mock-tests');
    };
    window.addEventListener('neetmbbs_navigate_mock_tests', handleNavigateMockTests);

    return () => {
      window.removeEventListener('neetmbbs_products_updated', handleProductsUpdate);
      window.removeEventListener('neetmbbs_orders_updated', handleOrdersUpdate);
      window.removeEventListener('neetmbbs_users_updated', handleUsersUpdate);
      window.removeEventListener('neetmbbs_cart_updated', handleCartUpdate);
      window.removeEventListener('neetmbbs_wishlist_updated', handleWishlistUpdate);
      window.removeEventListener('neetmbbs_current_user_updated', handleCurrentUserUpdate);
      window.removeEventListener('neetmbbs_store_config_updated', handleStoreConfigUpdate);
      window.removeEventListener('neetmbbs_course_config_updated', handleCourseConfigUpdate);
      window.removeEventListener('neetmbbs_mock_tests_updated', handleMockTestsUpdate);
      window.removeEventListener('neetmbbs_navigate_mock_tests', handleNavigateMockTests);
      window.removeEventListener('error', handleWindowError);
      unsubscribe();
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const isAdmin = isUserAdmin(userProfile?.email);
  const publicProducts = useMemo(() => products.filter(isProductPubliclyVisible), [products]);

  // Cart Handlers
  const handleAddToCart = (product: Product) => {
    let updatedCart: CartItem[];

    if (product.id.startsWith('pass-')) {
      const parts = product.id.split('-');
      const subjectKey = parts[1];
      // Filter out any conflicting plan for the same subject
      const withoutSubjectPass = cart.filter(item => {
        if (!item.product.id.startsWith('pass-')) return true;
        const itemSubject = item.product.id.split('-')[1];
        return itemSubject !== subjectKey;
      });
      updatedCart = [{ product, quantity: 1 }, ...withoutSubjectPass];
    } else {
      const existingIndex = cart.findIndex(item => item.product.id === product.id);
      if (existingIndex > -1) {
        updatedCart = [...cart];
        updatedCart[existingIndex].quantity += 1;
      } else {
        updatedCart = [...cart, { product, quantity: 1 }];
      }
    }

    setCart(updatedCart);
    saveStoredCart(updatedCart);
    showToast(`Added to cart!`);
  };

  const handleUpdateQuantity = (productId: string, delta: number) => {
    const updated = cart.map(item => {
      if (item.product.id === productId) {
        const newQty = item.quantity + delta;
        return newQty > 0 ? { ...item, quantity: newQty } : null;
      }
      return item;
    }).filter(Boolean) as CartItem[];

    setCart(updated);
    saveStoredCart(updated);
  };

  const handleRemoveFromCart = (productId: string) => {
    const updated = cart.filter(item => item.product.id !== productId);
    setCart(updated);
    saveStoredCart(updated);
  };

  // Wishlist Handlers
  const handleToggleWishlist = (productId: string) => {
    let updated: string[];
    if (wishlist.includes(productId)) {
      updated = wishlist.filter(id => id !== productId);
      showToast('Removed from wishlist');
    } else {
      updated = [...wishlist, productId];
      showToast('Saved to wishlist ❤️');
    }
    setWishlist(updated);
    saveStoredWishlist(updated);
  };

  // Quick Buy
  const handleQuickBuy = (product: Product) => {
    if (!userProfile) {
      setAuthInitialMode('signup');
      setIsAuthOpen(true);
      showToast('Please login or create an account to proceed with purchase');
      return;
    }
    setCart([{ product, quantity: 1 }]);
    saveStoredCart([{ product, quantity: 1 }]);
    setIsCheckoutOpen(true);
  };

  // NEET (11th & 12th) Full Course Enrollment
  const handleEnrollFullCourse = () => {
    if (!userProfile) {
      setAuthInitialMode('signup');
      setIsAuthOpen(true);
      showToast('Please sign in or create an account to enroll in the Full Course');
      return;
    }
    const courseProduct = convertCourseToCartProduct(fullCourseConfig);
    handleQuickBuy(courseProduct);
  };

  // Sign Out
  const handleSignOut = async () => {
    try {
      await fbSignOut(auth);
    } catch (e) {}
    saveCurrentUser(null);
    setUserProfile(null);
    if (currentScreen === 'admin') {
      setCurrentScreen('home');
    }
    showToast('Logged out successfully');
  };

  // Format Selection Handlers
  const handleSelectFormat = (format: ProductType) => {
    setSelectedFormat(format);
    setSelectedCategoryFilter('all');
    setCurrentScreen('format-listing');
    const nextPath = format === 'pdf' ? '/study-materials' : '/products';
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({ screen: 'format-listing', format }, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategory = (cat: string) => {
    if (cat === 'Books') {
      setSelectedFormat('book');
      setSelectedCategoryFilter('all');
    } else {
      setSelectedCategoryFilter(cat);
    }
    setCurrentScreen('format-listing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cartTotalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  // Sync route with browser history & URL paths
  useEffect(() => {
    const syncRouteFromLocation = () => {
      const path = window.location.pathname.replace(/^\/+|\/+$/g, '');
      const urlParams = new URLSearchParams(window.location.search);
      const testParam = urlParams.get('testId') || urlParams.get('mockTest');

      if (testParam || path === 'mock-tests' || path === 'mock-test' || path === 'categories') {
        setCurrentScreen('mock-tests');
      } else if (path === 'neet-full-course' || path === 'course' || path === 'courses' || path.startsWith('course/')) {
        setCurrentScreen('neet-full-course');
      } else if (path === 'neet-pass' || path === 'pass') {
        setSelectedFormat('pdf');
        setCurrentScreen('neet-pass');
      } else if (path === 'notifications') {
        setCurrentScreen('notifications');
      } else if (path === 'updates') {
        setCurrentScreen('updates');
      } else if (path === 'contact' || path === 'contact-us') {
        setCurrentScreen('contact');
      } else if (path === 'about' || path === 'about-us') {
        setCurrentScreen('about');
      } else if (path === 'orders' || path === 'my-orders') {
        setCurrentScreen('orders');
      } else if (path === 'my-pdfs') {
        setCurrentScreen('pdfs');
      } else if (path === 'study-materials' || path === 'pdfs' || path === 'pdf-materials' || path === 'softcopy-pdf' || path === 'notes') {
        setSelectedFormat('pdf');
        setCurrentScreen('format-listing');
      } else if (path === 'account' || path === 'profile') {
        setCurrentScreen('account');
      } else if (path === 'admin') {
        setCurrentScreen('admin');
      } else if (path === 'books' || path === 'products') {
        setSelectedFormat('book');
        setCurrentScreen('format-listing');
      } else if (path === 'login' || path === 'signup') {
        setCurrentScreen('home');
        setAuthInitialMode(path === 'signup' ? 'signup' : 'login');
        setIsAuthOpen(true);
      } else if (!path) {
        setCurrentScreen('home');
      }
    };

    syncRouteFromLocation();

    const handlePopState = (e: PopStateEvent) => {
      // Close modals if open first
      if (selectedProduct) {
        setSelectedProduct(null);
        return;
      }
      if (isCartOpen) {
        setIsCartOpen(false);
        return;
      }
      if (isCheckoutOpen) {
        setIsCheckoutOpen(false);
        return;
      }
      if (isAuthOpen) {
        setIsAuthOpen(false);
        return;
      }
      if (isLeaderboardOpen) {
        setIsLeaderboardOpen(false);
        return;
      }
      if (pdfReaderData) {
        setPdfReaderData(null);
        return;
      }

      if (e.state && e.state.screen) {
        setCurrentScreen(e.state.screen);
      } else {
        syncRouteFromLocation();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [selectedProduct, isCartOpen, isCheckoutOpen, isAuthOpen, isLeaderboardOpen, pdfReaderData]);

  const handleNavigateScreen = (screen: ActiveNavScreen) => {
    setCurrentScreen(screen);
    if (screen === 'home' || screen === 'format-listing' || screen === 'neet-pass' || screen === 'admin' || screen === 'wishlist' || screen === 'pdfs') {
      refreshProductsFromDatabase('all').catch(() => {});
    }
    let path = screen === 'home' ? '/' : `/${screen}`;
    if (screen === 'pdfs') path = '/my-pdfs';
    else if (screen === 'format-listing') path = selectedFormat === 'pdf' ? '/study-materials' : '/products';
    else if (screen === 'neet-full-course') path = '/courses';
    else if (screen === 'mock-test-cbt') path = '/mock-tests/cbt';
    else if (screen === 'mock-test-result') path = '/mock-tests/result';
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({ screen }, '', path);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleFooterNavigate = (rawPath: string) => {
    if (typeof window === 'undefined') return;
    const targetUrl = new URL(rawPath, window.location.origin);
    const clean = targetUrl.pathname.replace(/^\/+|\/+$/g, '');
    const cat = targetUrl.searchParams.get('category');
    let nextHref = `${targetUrl.pathname}${targetUrl.search}`;

    if (clean === 'login') {
      setAuthInitialMode('login');
      setIsAuthOpen(true);
      updatePageSeo('login', undefined, seoConfig);
      if (window.location.pathname !== '/login') {
        window.history.pushState({ screen: 'home' }, '', '/login');
      }
      return;
    }

    if (clean === 'study-materials' || clean === 'pdf-materials' || clean === 'pdfs' || clean === 'notes' || clean === 'softcopy-pdf') {
      setSelectedFormat('pdf');
      setSelectedCategoryFilter('all');
      setCurrentScreen('format-listing');
      nextHref = `/study-materials${targetUrl.search}`;
    } else if (clean === 'products' || clean === 'books') {
      setSelectedFormat('book');
      setSelectedCategoryFilter('all');
      setCurrentScreen('format-listing');
      nextHref = `/products${targetUrl.search}`;
    } else if (clean === 'mock-tests' || clean === 'categories') {
      setCurrentScreen('mock-tests');
    } else if (clean === 'courses' || clean === 'course') {
      setCurrentScreen('neet-full-course');
      nextHref = `/courses${targetUrl.search}`;
    } else if (clean === 'notifications') {
      setCurrentScreen('notifications');
    } else if (clean === 'updates') {
      setCurrentScreen('updates');
    } else if (clean === 'contact' || clean === 'contact-us') {
      setCurrentScreen('contact');
      nextHref = '/contact';
    } else if (clean === 'about' || clean === 'about-us') {
      setCurrentScreen('about');
      nextHref = '/about';
    } else if (clean === 'account' || clean === 'profile') {
      setCurrentScreen('account');
      nextHref = '/account';
    } else {
      setCurrentScreen('home');
    }

    if (window.location.pathname + window.location.search !== nextHref) {
      window.history.pushState({ screen: clean || 'home', category: cat }, '', nextHref);
    }
    if (cat) {
      window.dispatchEvent(new CustomEvent('neetmbbs_select_mock_category', { detail: { category: cat } }));
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  // Support deep links to genuine product detail pages (/?productId=...)
  useEffect(() => {
    if (typeof window === 'undefined' || products.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const pid = params.get('productId') || params.get('product');
    if (pid && !selectedProduct) {
      const match = products.find((p) => p.id === pid);
      if (match) setSelectedProduct(match);
    }
  }, [products]);

  // Sync dynamic page-level & product-level SEO metadata on every route/modal change
  useEffect(() => {
    if (selectedProduct) {
      updateProductSeo(selectedProduct, seoConfig);
      return;
    }
    const path = typeof window !== 'undefined' ? window.location.pathname.replace(/^\/+|\/+$/g, '') : '';
    const cat = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('category') : null;
    if (isAuthOpen && path === 'login') {
      updatePageSeo('login', undefined, seoConfig);
      return;
    }
    if (currentScreen === 'format-listing') {
      updatePageSeo(selectedFormat === 'pdf' ? 'study-materials' : 'books', undefined, seoConfig);
      return;
    }
    if (currentScreen === 'mock-tests') {
      if (path === 'categories') {
        updatePageSeo('categories', undefined, seoConfig);
      } else if (cat === 'chapter_wise') {
        updatePageSeo('chapter-wise-tests', undefined, seoConfig);
      } else if (cat === 'full_subject') {
        updatePageSeo('full-subject-tests', undefined, seoConfig);
      } else if (cat === 'full_syllabus') {
        updatePageSeo('full-syllabus-tests', undefined, seoConfig);
      } else {
        updatePageSeo('mock-tests', undefined, seoConfig);
      }
      return;
    }
    updatePageSeo(currentScreen, undefined, seoConfig);
  }, [currentScreen, selectedFormat, selectedProduct, seoConfig, isAuthOpen]);

  // Apply saved Google Search Console verification meta tag & SEO overrides
  useEffect(() => {
    fetchSeoConfig()
      .then((res) => {
        if (res.success && res.config) {
          setSeoConfig(res.config);
          if (res.config.gscVerificationCode) {
            applyGscVerificationMeta(res.config.gscVerificationCode);
          }
        }
      })
      .catch(() => {});
  }, []);

  // Auto-load & show Free Trial popup on Home and Mock Tests screens only
  useEffect(() => {
    if (currentScreen !== 'home' && currentScreen !== 'mock-tests') {
      setIsFreeTrialPopupOpen(false);
      return;
    }
    let cancelled = false;
    fetchFreeTrialState()
      .then(res => {
        if (cancelled) return;
        setFreeTrialConfig(res.config);
        setFreeTrialTest(res.test);
        if (res.available && res.test && shouldShowFreeTrialPopup(res.config, currentScreen)) {
          setFreeTrialError(null);
          setIsFreeTrialPopupOpen(true);
        } else {
          setIsFreeTrialPopupOpen(false);
        }
      })
      .catch(() => {
        if (!cancelled) setIsFreeTrialPopupOpen(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentScreen]);

  const handleCloseFreeTrialPopup = () => {
    markFreeTrialPopupDismissed(freeTrialConfig);
    setFreeTrialError(null);
    setIsFreeTrialPopupOpen(false);
  };

  const handleStartFreeTrial = async (test: MockTest) => {
    setIsStartingFreeTrial(true);
    setFreeTrialError(null);
    try {
      const authRes = await authorizeFreeTrialStart(test.id, userProfile);
      if (!authRes.authorized || !authRes.trialAttemptId) {
        setFreeTrialError(authRes.error || 'This free trial test is currently unavailable.');
        return;
      }
      markFreeTrialPopupDismissed(freeTrialConfig);
      setIsFreeTrialPopupOpen(false);
      setActiveTrialSession({
        trialAttemptId: authRes.trialAttemptId,
        testId: (authRes.test || test).id,
        durationOverrideMinutes: authRes.durationOverrideMinutes ?? null
      });
      setActiveMockTest(authRes.test || test);
      setActiveMockTestAttempt(null);
      setCurrentScreen('mock-test-cbt');
      if (window.location.pathname !== '/mock-tests/cbt') {
        window.history.pushState({ screen: 'mock-test-cbt' }, '', '/mock-tests/cbt');
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (err: any) {
      setFreeTrialError(err?.message || 'Unable to start free trial right now.');
    } finally {
      setIsStartingFreeTrial(false);
    }
  };

  // Mock Test System Handlers
  const handleStartMockTest = (test: MockTest) => {
    // Check if test is free or if user purchased it
    const isFree = test.isFree || test.price === 0;
    const isPurchased = hasUserPurchasedMockTest(userProfile?.uid, userProfile?.email, test.id);

    // Admins can test any mock test anytime; non-admin users must pay for premium tests
    if (!isAdmin && !isFree && !isPurchased) {
      handleBuyMockTest(test);
      return;
    }

    setActiveTrialSession(null);
    setActiveMockTest(test);
    setActiveMockTestAttempt(null);
    setCurrentScreen('mock-test-cbt');
    if (window.location.pathname !== '/mock-tests/cbt') {
      window.history.pushState({ screen: 'mock-test-cbt' }, '', '/mock-tests/cbt');
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleBuyMockTest = (test: MockTest) => {
    if (!userProfile) {
      setAuthInitialMode('signup');
      setIsAuthOpen(true);
      showToast('Please login or create an account to enroll');
      return;
    }
    const testProduct: Product = {
      id: test.id,
      title: test.title,
      author: 'NEET MBBS Team',
      type: 'pdf',
      category: 'Mock Test' as any,
      price: test.price,
      originalPrice: test.originalPrice || test.price + 200,
      rating: 4.9,
      reviewsCount: 142,
      coverImage: 'https://images.unsplash.com/photo-1606326608606-aa0b62935f2b?auto=format&fit=crop&q=80&w=800',
      description: test.description,
      features: [
        `${test.totalQuestions} NTA NEET Mock Questions`,
        `${test.durationMinutes} Minutes Real CBT Timer`,
        `All India Rank Leaderboard`,
        `Instant Answer Key & Explanations`
      ],
      tags: ['Mock Test', 'CBT', 'NEET UG', ...test.subjects],
      pages: test.totalQuestions,
      edition: '2025 Edition',
      inStock: true,
      isBestSeller: true,
      createdAt: new Date().toISOString()
    };
    setCart([{ product: testProduct, quantity: 1 }]);
    saveStoredCart([{ product: testProduct, quantity: 1 }]);
    setIsCheckoutOpen(true);
  };

  const handleSubmitMockTest = (attempt: MockTestAttempt) => {
    const isTrial = Boolean(attempt.isTrialAttempt || (activeTrialSession && activeTrialSession.testId === attempt.testId));
    setActiveMockTestAttempt(attempt);
    setCurrentScreen('mock-test-result');
    if (window.location.pathname !== '/mock-tests/result') {
      window.history.pushState({ screen: 'mock-test-result' }, '', '/mock-tests/result');
    }
    showToast(isTrial ? 'Free Trial Submitted! Viewing Scorecard 📊' : 'Mock Test Submitted! Viewing Scorecard 📊');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (isTrial) {
      recordFreeTrialAttempt({
        id: attempt.trialAttemptId || activeTrialSession?.trialAttemptId || attempt.id,
        testId: attempt.testId,
        testTitle: activeMockTest?.title || attempt.testTitle || 'Free Trial Test',
        userId: userProfile?.uid || attempt.userId || 'guest-trial-user',
        userEmail: userProfile?.email || attempt.userEmail || '',
        userName: userProfile?.displayName || userProfile?.name || attempt.userName || 'NEET Aspirant',
        status: attempt.status === 'timed_out' ? 'timed_out' : 'submitted',
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt || new Date().toISOString(),
        score: attempt.score,
        correctCount: attempt.correctCount,
        incorrectCount: attempt.incorrectCount,
        unansweredCount: attempt.unansweredCount,
        accuracy: attempt.accuracy,
        timeSpentSeconds: attempt.timeSpentSeconds
      }).catch(() => {});
      setActiveTrialSession(null);
    }

    // Send Telegram Admin Alert
    fetch('/api/telegram/notify-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'mock_test_completed',
        title: `${isTrial ? '[FREE TRIAL] ' : ''}${activeMockTest?.title || 'NEET Mock Test'}`,
        studentName: userProfile?.displayName || userProfile?.name || 'Enrolled Aspirant',
        studentEmail: userProfile?.email || 'N/A',
        details: {
          'Type': isTrial ? 'Free Trial Attempt' : 'Standard Mock Test',
          'Test Number': activeMockTest?.testNumber || 'NEET-MOCK',
          'Score': `${attempt.score} / ${activeMockTest?.maxMarks || 720}`,
          'Accuracy': `${attempt.accuracy || 0}%`,
          'Correct': attempt.correctCount || 0,
          'Incorrect': attempt.incorrectCount || 0,
          'Time Taken': `${Math.floor((attempt.timeSpentSeconds || 0) / 60)} mins`
        }
      })
    }).catch(() => {});
  };

  const handleOpenLeaderboard = (test: MockTest) => {
    setLeaderboardMockTest(test);
    setIsLeaderboardOpen(true);
  };

  // Purchased IDs for current user
  const purchasedProductIds = useMemo(() => {
    if (!userProfile) return [];
    const ids = new Set<string>();
    orders.forEach(o => {
      const uEmail = (userProfile?.email || '').toLowerCase().trim();
      const oEmail = (o.customerEmail || (o as any).userEmail || '').toLowerCase().trim();
      if (
        (o.userId && userProfile?.uid && o.userId === userProfile.uid) ||
        (uEmail && oEmail && oEmail === uEmail)
      ) {
        if (o.status !== 'cancelled') {
          (o.items || []).forEach(it => {
            if (it.productId) ids.add(it.productId);
          });
        }
      }
    });
    return Array.from(ids);
  }, [userProfile, orders]);

  const isCbtMode = currentScreen === 'mock-test-cbt';
  const useSimplePdfLayout = Boolean(storeConfig.pdfSimpleLayout || storeConfig.hideDigitalPassSection);
  const hideCourses = Boolean(storeConfig.hideCoursesSection);

  return (
    <div className="min-h-screen bg-slate-100 font-['Plus_Jakarta_Sans',sans-serif] flex justify-center selection:bg-blue-600 selection:text-white">
      {/* Responsive Mobile / Tablet / Desktop Shell */}
      <div className={`w-full ${isCbtMode ? 'max-w-full' : 'max-w-6xl xl:max-w-7xl'} bg-white min-h-screen flex flex-col relative shadow-sm border-x border-slate-100 transition-all duration-200`}>
        
        {/* App Header (Sticky) - Hidden during full-screen CBT examination */}
        {!isCbtMode && (
          <Header
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            cartCount={cartTotalItems}
            wishlistCount={wishlist.length}
            onOpenCart={() => setIsCartOpen(true)}
            onOpenWishlist={() => handleNavigateScreen('wishlist')}
            onOpenAuth={() => {
              setAuthInitialMode('login');
              setIsAuthOpen(true);
            }}
            userEmail={userProfile?.email}
            isAdmin={isAdmin}
            onSelectCategory={handleSelectCategory}
            onSelectFormat={handleSelectFormat}
            isHomeView={currentScreen === 'home'}
            currentScreen={currentScreen}
            onNavigate={handleNavigateScreen}
            onNavigateLink={handleFooterNavigate}
            hideDigitalPassSection={useSimplePdfLayout}
          />
        )}

        {/* Dynamic Main Body */}
        <main className={`flex-1 ${isCbtMode ? 'pb-0' : 'pb-20 sm:pb-28'} bg-slate-50`}>
          <ErrorBoundary
            scope={currentScreen}
            userEmail={userProfile?.email}
            onGoBack={() => handleNavigateScreen(currentScreen === 'mock-test-cbt' || currentScreen === 'mock-test-result' ? 'mock-tests' : 'home')}
            onGoHome={() => handleNavigateScreen('home')}
          >
          {/* ================= 1. REDESIGNED HOME SCREEN ================= */}
          {currentScreen === 'home' && (
            <div className="max-w-7xl mx-auto space-y-3 sm:space-y-5 lg:space-y-6 p-2 sm:p-4 lg:p-6 pb-16 sm:pb-20">
              {/* 1. Brand Hero Section: "Prepare Smarter. Practice Better. Achieve Your NEET Goal." (Banners hidden) */}
              <HomeHeroSection
                activeTab={selectedFormat}
                onExploreBooks={(type) => {
                  if (type) handleSelectFormat(type);
                  else handleSelectFormat('book');
                }}
                onExploreMockTests={() => handleNavigateScreen('mock-tests')}
              />

              {/* 2. "Everything You Need for NEET Preparation" line: Physical Books, Digital Study Material, Mock Tests in same horizontal */}
              <HomeCategoryCards
                onSelectFormat={handleSelectFormat}
                onNavigateMockTests={() => handleNavigateScreen('mock-tests')}
                onNavigatePasses={() => {
                  setSelectedFormat('pdf');
                  handleNavigateScreen(useSimplePdfLayout ? 'format-listing' : 'neet-pass');
                }}
                onNavigateFreeResources={() => {
                  setSelectedFormat('pdf');
                  handleNavigateScreen(useSimplePdfLayout ? 'format-listing' : 'neet-pass');
                }}
                onSelectCategory={handleSelectCategory}
              />

              {/* 2B. NEET (11th & 12th) Full Course Premium Section (Hidden when Admin toggles hideCoursesSection) */}
              {!hideCourses && (
                <HomeFullCourseCard
                  config={fullCourseConfig}
                  userProfile={userProfile}
                  orders={orders}
                  onViewCourse={() => handleNavigateScreen('neet-full-course')}
                  onQuickBuy={handleEnrollFullCourse}
                  onRequireAuth={() => {
                    setAuthInitialMode('login');
                    setIsAuthOpen(true);
                  }}
                />
              )}

              {/* 3. Popular Physical Books (Horizontal scroll / desktop grid, chosen by admin) */}
              <PopularPhysicalBooksSection
                products={publicProducts}
                popularBookIds={storeConfig.popularBookIds}
                onSelectProduct={(p) => setSelectedProduct(p)}
                onAddToCart={handleAddToCart}
                onViewAll={() => {
                  handleSelectFormat('book');
                  handleNavigateScreen('format-listing');
                }}
              />

              {/* 4. Digital Study Material (Horizontal scroll / desktop grid, chosen by admin) */}
              <DigitalStudyMaterialSection
                products={publicProducts}
                featuredPdfIds={storeConfig.featuredPdfIds}
                purchasedProductIds={purchasedProductIds}
                onSelectProduct={(p) => setSelectedProduct(p)}
                onAddToCart={handleAddToCart}
                onQuickBuy={handleQuickBuy}
                onOpenPdfReader={(url, title) => setPdfReaderData({ url, title })}
                onViewAll={() => {
                  handleSelectFormat('pdf');
                  handleNavigateScreen('format-listing');
                }}
              />

              {/* 5. Featured Mock Tests (Real CBT Mock Tests) */}
              <FeaturedMockTestsSection
                tests={mockTestsList}
                onExploreMockTests={() => handleNavigateScreen('mock-tests')}
                onSelectTest={handleStartMockTest}
                userProfile={userProfile}
              />

              {/* 6. Connect With Us Section */}
              <ConnectWithUsSection
                storeConfig={storeConfig}
                onSupportClick={() => setIsSupportOpen(true)}
              />
            </div>
          )}

          {/* ================= NOTIFICATIONS SECTION ================= */}
          {currentScreen === 'notifications' && (
            <NotificationsView
              tests={mockTestsList}
              products={publicProducts}
              freeTrialConfig={freeTrialConfig}
              onNavigateLink={handleFooterNavigate}
            />
          )}

          {/* ================= LATEST UPDATES SECTION ================= */}
          {currentScreen === 'updates' && (
            <LatestUpdatesView
              tests={mockTestsList}
              products={publicProducts}
              onNavigateLink={handleFooterNavigate}
            />
          )}

          {/* ================= CONTACT & SUPPORT SECTION ================= */}
          {currentScreen === 'contact' && (
            <ContactSupportView
              userProfile={userProfile}
              onNavigateLink={handleFooterNavigate}
            />
          )}

          {/* ================= ABOUT US SECTION ================= */}
          {currentScreen === 'about' && (
            <AboutUsView
              onNavigateLink={handleFooterNavigate}
            />
          )}

          {/* ================= MOCK TESTS SECTION ================= */}
          {currentScreen === 'mock-tests' && (
            <div className="px-1.5 py-2 sm:p-5 pb-16">
              <MockTestsListingView
                userProfile={userProfile}
                isAdmin={isAdmin}
                freeTrialConfig={freeTrialConfig}
                freeTrialTest={freeTrialTest}
                onStartFreeTrial={handleStartFreeTrial}
                isStartingFreeTrial={isStartingFreeTrial}
                onStartTest={handleStartMockTest}
                onViewResult={(test, attempt) => {
                  setActiveMockTest(test);
                  setActiveMockTestAttempt(attempt);
                  handleNavigateScreen('mock-test-result');
                }}
                onBuyTest={handleBuyMockTest}
                onOpenAuth={() => {
                  setAuthInitialMode('login');
                  setIsAuthOpen(true);
                }}
                onOpenLeaderboard={handleOpenLeaderboard}
                onBackToHome={() => handleNavigateScreen('home')}
              />
            </div>
          )}

          {/* ================= CBT EXAM INTERFACE ================= */}
          {currentScreen === 'mock-test-cbt' && activeMockTest && (
            <ErrorBoundary
              scope={`cbt:${activeMockTest.id}`}
              userEmail={userProfile?.email}
              onGoBack={() => handleNavigateScreen('mock-tests')}
              onGoHome={() => handleNavigateScreen('home')}
            >
              <CbtTestInterface
                test={activeMockTest}
                userProfile={userProfile}
                onSubmitTest={handleSubmitMockTest}
                onExitTest={() => {
                  setActiveTrialSession(null);
                  handleNavigateScreen('mock-tests');
                }}
                isTrialMode={Boolean(activeTrialSession && activeTrialSession.testId === activeMockTest.id)}
                trialAttemptId={activeTrialSession && activeTrialSession.testId === activeMockTest.id ? activeTrialSession.trialAttemptId : undefined}
                durationOverrideMinutes={activeTrialSession && activeTrialSession.testId === activeMockTest.id ? activeTrialSession.durationOverrideMinutes : null}
              />
            </ErrorBoundary>
          )}

          {/* ================= MOCK TEST RESULTS & SCORECARD ================= */}
          {currentScreen === 'mock-test-result' && activeMockTestAttempt && (
            <div className="p-3.5 sm:p-6 pb-16">
              <MockTestResultView
                attempt={activeMockTestAttempt}
                test={activeMockTest}
                questions={activeMockTest?.questions}
                onRetakeTest={() => {
                  if (activeMockTest) {
                    handleStartMockTest(activeMockTest);
                  } else {
                    handleNavigateScreen('mock-tests');
                  }
                }}
                onOpenLeaderboard={() => {
                  if (activeMockTest) {
                    handleOpenLeaderboard(activeMockTest);
                  }
                }}
                onBackToTests={() => handleNavigateScreen('mock-tests')}
              />
            </div>
          )}

          {/* ================= 2. FORMAT LISTING DEDICATED VIEW / SOFTCOPY PORTAL ================= */}
          {currentScreen === 'format-listing' && (
            <div className="p-2.5 sm:p-4 pb-12">
              {selectedFormat === 'pdf' && !useSimplePdfLayout ? (
                <SoftCopyPdfPortal
                  products={publicProducts}
                  orders={orders}
                  userProfile={userProfile}
                  onAddToCart={handleAddToCart}
                  onQuickBuy={handleQuickBuy}
                  onOpenPdfReader={(url, title) => setPdfReaderData({ url, title })}
                  onOpenAuth={(mode) => {
                    setAuthInitialMode(mode || 'login');
                    setIsAuthOpen(true);
                  }}
                  onOpenInvoice={(order) => setActiveInvoiceOrder(order)}
                  onBackToHome={() => setCurrentScreen('home')}
                  initialTab="pass"
                  hideDigitalPassPlans={Boolean(storeConfig.hideDigitalPassSection)}
                />
              ) : (
                <FormatListingView
                  initialFormat={selectedFormat}
                  products={publicProducts}
                  wishlist={wishlist}
                  purchasedPdfs={purchasedProductIds}
                  onBackToHome={() => setCurrentScreen('home')}
                  onSelectProduct={(p) => setSelectedProduct(p)}
                  onAddToCart={handleAddToCart}
                  onQuickBuy={handleQuickBuy}
                  onToggleWishlist={handleToggleWishlist}
                  onOpenPdfReader={(url, title) => setPdfReaderData({ url, title })}
                  initialCategory={selectedCategoryFilter}
                />
              )}
            </div>
          )}

          {/* ================= 2B. DIRECT NEET PASS / DIGITAL SUITE SCREEN ================= */}
          {currentScreen === 'neet-pass' && (
            <div className="p-2.5 sm:p-4 pb-12">
              {useSimplePdfLayout ? (
                <FormatListingView
                  initialFormat="pdf"
                  products={publicProducts}
                  wishlist={wishlist}
                  purchasedPdfs={purchasedProductIds}
                  onBackToHome={() => setCurrentScreen('home')}
                  onSelectProduct={(p) => setSelectedProduct(p)}
                  onAddToCart={handleAddToCart}
                  onQuickBuy={handleQuickBuy}
                  onToggleWishlist={handleToggleWishlist}
                  onOpenPdfReader={(url, title) => setPdfReaderData({ url, title })}
                  initialCategory="all"
                />
              ) : (
                <SoftCopyPdfPortal
                  products={publicProducts}
                  orders={orders}
                  userProfile={userProfile}
                  onAddToCart={handleAddToCart}
                  onQuickBuy={handleQuickBuy}
                  onOpenPdfReader={(url, title) => setPdfReaderData({ url, title })}
                  onOpenAuth={(mode) => {
                    setAuthInitialMode(mode || 'login');
                    setIsAuthOpen(true);
                  }}
                  onOpenInvoice={(order) => setActiveInvoiceOrder(order)}
                  onBackToHome={() => setCurrentScreen('home')}
                  initialTab="pass"
                  hideDigitalPassPlans={Boolean(storeConfig.hideDigitalPassSection)}
                />
              )}
            </div>
          )}

          {/* ================= 2B. DEDICATED WISHLIST SCREEN ================= */}
          {currentScreen === 'wishlist' && (
            <WishlistSectionView
              wishlistIds={wishlist}
              products={publicProducts}
              onToggleWishlist={handleToggleWishlist}
              onAddToCart={handleAddToCart}
              onInstantBuy={(p) => {
                handleAddToCart(p);
                setIsCartOpen(true);
              }}
              onOpenProduct={(p) => setSelectedProduct(p)}
              onBackToHome={() => handleNavigateScreen('home')}
              onClearWishlist={() => {
                setWishlist([]);
                saveStoredWishlist([]);
                showToast('Wishlist cleared');
              }}
            />
          )}

          {/* ================= 3. ORDERS SCREEN ================= */}
          {currentScreen === 'orders' && (
            <OrdersView
              orders={orders}
              userEmail={userProfile?.email}
              isAdmin={isAdmin}
              onOpenInvoiceModal={(order) => setActiveInvoiceOrder(order)}
              onOpenPdfReader={(url, title) => setPdfReaderData({ url, title })}
              onExplore={() => setCurrentScreen('home')}
              onOpenFullCourse={() => handleNavigateScreen('neet-full-course')}
            />
          )}

          {/* ================= 4. MY PDFS DIGITAL LIBRARY SCREEN ================= */}
          {currentScreen === 'pdfs' && (
            <PdfPurchasesView
              orders={orders}
              products={publicProducts}
              userProfile={userProfile}
              onOpenAuth={(mode) => {
                setAuthInitialMode(mode || 'login');
                setIsAuthOpen(true);
              }}
              onOpenPdfReader={(url, title) => setPdfReaderData({ url, title })}
              onOpenInvoice={(order) => setActiveInvoiceOrder(order)}
              onExploreStore={() => setCurrentScreen('home')}
              onOpenDigitalPortal={() => {
                setSelectedFormat('pdf');
                setCurrentScreen(useSimplePdfLayout ? 'format-listing' : 'neet-pass');
              }}
            />
          )}

          {/* ================= 4B. NEET (11th & 12th) FULL COURSE DETAILS PAGE ================= */}
          {currentScreen === 'neet-full-course' && (
            hideCourses && !isAdmin ? (
              <div className="p-8 text-center max-w-md mx-auto space-y-3">
                <h3 className="text-base font-black text-slate-900">Courses Currently Unavailable</h3>
                <p className="text-xs text-slate-500">
                  Courses are currently hidden by the store administrator. Explore our Books, PDFs, and Mock Tests instead.
                </p>
                <button
                  type="button"
                  onClick={() => handleNavigateScreen('home')}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Return Home
                </button>
              </div>
            ) : (
              <FullCourseDetailView
                config={fullCourseConfig}
                userProfile={userProfile}
                orders={orders}
                onBack={() => handleNavigateScreen('home')}
                onEnrollCourse={handleEnrollFullCourse}
                onOpenAuth={(mode) => {
                  setAuthInitialMode(mode || 'login');
                  setIsAuthOpen(true);
                }}
                onOpenSupport={() => setIsSupportOpen(true)}
              />
            )
          )}

          {/* ================= 5. ACCOUNT PROFILE SCREEN ================= */}
          {currentScreen === 'account' && (
            <AccountView
              userProfile={userProfile}
              orders={orders}
              onOpenAuth={(mode) => {
                setAuthInitialMode(mode || 'login');
                setIsAuthOpen(true);
              }}
              onSignOut={handleSignOut}
              onNavigateToOrders={() => setCurrentScreen('orders')}
              onOpenWishlist={() => handleNavigateScreen('wishlist')}
              onOpenSupport={() => setIsSupportOpen(true)}
              onNavigateToAdmin={() => setCurrentScreen('admin')}
              onOpenPdfLibrary={() => setCurrentScreen('pdfs')}
              onOpenNeetPass={() => {
                setSelectedFormat('pdf');
                setCurrentScreen(useSimplePdfLayout ? 'format-listing' : 'neet-pass');
              }}
              onOpenFullCourse={() => handleNavigateScreen('neet-full-course')}
              isAdmin={isAdmin}
            />
          )}

          {/* ================= 6. ADMIN CONTROL CENTER ================= */}
          {currentScreen === 'admin' && (
            isAdmin ? (
              <AdminPanel
                products={products}
                orders={orders}
                users={users}
                onOpenInvoiceModal={(order) => setActiveInvoiceOrder(order)}
                onOpenPdfReader={(url, title) => setPdfReaderData({ url, title })}
                adminEmail={userProfile?.email || 'admin@neetmbbs.in'}
              />
            ) : (
              <div className="p-8 text-center space-y-4">
                <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
                  <Package className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-800">Admin Authorization Required</h3>
                <p className="text-xs text-slate-500">
                  Please sign in using an authorized administrator account to access store controls.
                </p>
                <button
                  onClick={() => {
                    setAuthInitialMode('login');
                    setIsAuthOpen(true);
                  }}
                  className="px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Admin Sign In
                </button>
              </div>
            )
          )}
          </ErrorBoundary>
        </main>

        {/* Crawlable Site Directory Footer (Hidden during CBT exam & Admin) */}
        {!isCbtMode && currentScreen !== 'admin' && (
          <NewsletterFooter
            storeConfig={storeConfig}
            onNavigateLink={handleFooterNavigate}
          />
        )}

        {/* Fixed Bottom Navigation (Hidden during CBT exam) */}
        {!isCbtMode && (
          <BottomNavigation
            currentScreen={currentScreen}
            onNavigate={handleNavigateScreen}
            isAdmin={isAdmin}
            wishlistBadgeCount={wishlist.length}
            orderBadgeCount={orders.filter(o => o.status === 'new' && (o.items || []).some(it => it.type !== 'pdf')).length}
          />
        )}

        {/* ================= MODALS & DRAWERS ================= */}

        {/* Product Detail Modal */}
        <ProductDetailModal
          product={selectedProduct}
          currentUser={userProfile}
          userProfile={userProfile}
          onRequireAuth={() => setIsAuthOpen(true)}
          onClose={() => {
            setSelectedProduct(null);
            if (window.history.replaceState) {
              const url = new URL(window.location.href);
              url.searchParams.delete('product');
              url.searchParams.delete('productId');
              window.history.replaceState({}, '', `${url.pathname}${url.search}`);
            }
          }}
          onAddToCart={handleAddToCart}
          onQuickBuy={handleQuickBuy}
          isPurchased={selectedProduct ? hasUserPurchasedProduct(selectedProduct.id, userProfile, orders) : false}
          onOpenPdfReader={(url, title) => {
            setSelectedProduct(null);
            setPdfReaderData({ url, title });
          }}
        />

        {/* Cart Drawer */}
        <CartDrawer
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          cart={cart}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveItem={handleRemoveFromCart}
          onProceedToCheckout={() => {
            setIsCartOpen(false);
            if (!userProfile) {
              setAuthInitialMode('signup');
              setIsAuthOpen(true);
              showToast('Please sign in or create an account to checkout');
              return;
            }
            setIsCheckoutOpen(true);
          }}
        />

        {/* Checkout Modal */}
        <CheckoutModal
          isOpen={isCheckoutOpen}
          onClose={() => setIsCheckoutOpen(false)}
          items={cart}
          userEmail={userProfile?.email}
          userName={userProfile?.displayName}
          onRequireAuth={() => {
            setIsCheckoutOpen(false);
            setAuthInitialMode('signup');
            setIsAuthOpen(true);
            showToast('Please sign in or sign up to complete your purchase');
          }}
          onOrderSuccess={(order) => {
            // Check if any item is a mock test and unlock it
            (order.items || []).forEach(it => {
              if (it.category === 'Mock Test' || it.type === 'pdf') {
                saveStoredMockPurchase({
                  id: `mp_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
                  testId: it.productId,
                  orderId: order.id,
                  paymentId: (order as any).paymentId || 'upi_verified',
                  userId: userProfile?.uid || order.userId || 'guest',
                  userEmail: userProfile?.email || order.customerEmail || '',
                  userName: userProfile?.displayName || order.userName || '',
                  amount: Number(it.price) || 0,
                  purchaseDate: new Date().toISOString(),
                  status: 'active'
                });
              }
            });
            setCart([]);
            saveStoredCart([]);
            showToast('Order Placed Successfully! 🎉');
            const hasMock = (order.items || []).some(it => it.category === 'Mock Test');
            if (hasMock) {
              handleNavigateScreen('mock-tests');
            } else {
              handleNavigateScreen('orders');
            }
          }}
          onOpenDigitalLibrary={() => {
            setSelectedFormat('pdf');
            setCurrentScreen(useSimplePdfLayout ? 'format-listing' : 'neet-pass');
          }}
        />

        {/* Auth Modal */}
        <AuthModal
          isOpen={isAuthOpen}
          onClose={() => setIsAuthOpen(false)}
          onLoginSuccess={(profile) => {
            saveCurrentUser(profile);
            setUserProfile(profile);
            showToast(`Welcome, ${profile.displayName}!`);
            if (profile.role === 'admin') {
              setCurrentScreen('admin');
            }
          }}
          initialMode={authInitialMode}
        />

        {/* Invoice Modal */}
        <InvoiceModal
          order={activeInvoiceOrder}
          onClose={() => setActiveInvoiceOrder(null)}
        />

        {/* PDF Reader Modal */}
        {pdfReaderData && (
          <PdfReaderModal
            pdfUrl={pdfReaderData.url}
            title={pdfReaderData.title}
            onClose={() => setPdfReaderData(null)}
          />
        )}

        {/* Mock Test Leaderboard Modal */}
        {isLeaderboardOpen && leaderboardMockTest && (
          <MockTestLeaderboardModal
            test={leaderboardMockTest}
            isOpen={isLeaderboardOpen}
            onClose={() => {
              setIsLeaderboardOpen(false);
              setLeaderboardMockTest(null);
            }}
          />
        )}

        {/* Support Modal */}
        <SupportModal
          isOpen={isSupportOpen}
          onClose={() => setIsSupportOpen(false)}
        />

        {/* Wishlist Modal */}
        <WishlistModal
          isOpen={isWishlistOpen}
          onClose={() => setIsWishlistOpen(false)}
          wishlistIds={wishlist}
          products={publicProducts}
          onRemoveWishlist={handleToggleWishlist}
          onAddToCart={handleAddToCart}
        />

        {/* Free Trial Test Promotional Popup */}
        <FreeTrialPopup
          isOpen={isFreeTrialPopupOpen && (currentScreen === 'home' || currentScreen === 'mock-tests')}
          config={freeTrialConfig}
          test={freeTrialTest}
          onClose={handleCloseFreeTrialPopup}
          onStartTrial={handleStartFreeTrial}
          isStarting={isStartingFreeTrial}
          errorMessage={freeTrialError}
        />

        {/* Toast Notification */}
        {toastMessage && (
          <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-full shadow-2xl border border-slate-700 flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

      </div>
    </div>
  );
}
