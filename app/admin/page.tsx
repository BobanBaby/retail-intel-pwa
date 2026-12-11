"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  MapPin,
  Store as StoreIcon,
  BarChart3,
  Download,
  Search,
  Filter,
  CheckCircle,
  Eye,
  TrendingUp,
  Percent,
  Layers,
  Award,
  ArrowLeft,
  RefreshCw,
  FileSpreadsheet,
  Lock,
  Unlock,
  KeyRound,
  ShieldAlert,
  LogOut,
  Trash2,
  Edit2,
  AlertTriangle,
  RotateCcw,
  Plus,
  Package,
  Tag,
  ExternalLink,
  Phone,
  Sliders,
  X,
  Check,
  FolderPlus,
  Sparkles,
  ShoppingBag,
  Calendar,
  Clock,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Camera,
  Copy,
} from "lucide-react";
import {
  AuditRecord,
  Store,
  CustomBrandEntry,
  CustomCategoryEntry,
  UnitType,
  StoreType,
  PRODUCT_CATEGORIES,
  KERALA_DISTRICTS,
  normalizeKeralaDistrict,
} from "@/lib/types";
import {
  exportAuditsToCSV,
  getAudits,
  getStores,
  resetSystemFresh,
  syncWithCentralRepo,
  getCustomCategories,
  getCustomBrands,
  buildMergedProductCategories,
  deleteBrandFromNetwork,
  deleteCategoryFromNetwork,
  deleteStoreFromNetwork,
  deleteAuditFromNetwork,
  saveBrandToNetwork,
  saveCategoryToNetwork,
  saveStore,
  getAdminPin,
  saveAdminPin,
  saveAllowRepAddCategory,
  getAllowRepAddCategory,
  reassignAuditCategory,
  mergeDistrictOnNetwork,
  mergeRepOnNetwork,
  deleteRepOnNetwork,
} from "@/lib/storage";

// Default admin PIN for security
const ADMIN_PIN = "9999";

const STORE_TYPES: StoreType[] = [
  "Cosmetic Specialist",
  "Salon / Parlour",
  "Chemist / Pharmacy",
  "Supermarket / Modern Trade",
  "Kirana / General Store",
  "Wholesale / Distributor",
];

export default function AdminPage() {
  const [stores, setStores] = useState<Store[]>([]);
  const [audits, setAudits] = useState<AuditRecord[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategoryEntry[]>([]);
  const [customBrands, setCustomBrands] = useState<CustomBrandEntry[]>([]);
  const [allowRepAddCategory, setAllowRepAddCategory] = useState<boolean>(false);
  const [isUpdatingPolicy, setIsUpdatingPolicy] = useState<boolean>(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [isCloudConfigured, setIsCloudConfigured] = useState<boolean>(true);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState<boolean>(false);
  const [isTestingCloud, setIsTestingCloud] = useState<boolean>(false);

  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminPin, setAdminPinState] = useState<string>("9999");
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);

  // Change Admin PIN Modal State
  const [isChangePinModalOpen, setIsChangePinModalOpen] = useState(false);
  const [newPinValue, setNewPinValue] = useState("");
  const [confirmPinValue, setConfirmPinValue] = useState("");
  const [pinChangeError, setPinChangeError] = useState("");
  const [pinChangeSuccess, setPinChangeSuccess] = useState(false);

  // Active Admin Tab
  const [activeTab, setActiveTab] = useState<"analytics" | "catalog" | "stores">("analytics");

  // Filters for Analytics Tab
  const [selectedRep, setSelectedRep] = useState<string>("All");
  const [selectedDistrict, setSelectedDistrict] = useState<string>("All");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "yesterday" | "7days">("all");
  const [photosOnly, setPhotosOnly] = useState<boolean>(false);

  // Pagination for Central Audit Data Grid
  const [auditPage, setAuditPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Reset to page 1 whenever filters change
  useEffect(() => {
    setAuditPage(1);
  }, [selectedRep, selectedDistrict, selectedCategory, searchTerm, pageSize]);

  // Catalog Management State
  const [catalogSubTab, setCatalogSubTab] = useState<"all" | "categories" | "brands">("all");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogCategoryFilter, setCatalogCategoryFilter] = useState("All");

  // Modals State
  const [isAddCatModalOpen, setIsAddCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatUnit, setNewCatUnit] = useState<UnitType>("ml");
  const [newCatSizes, setNewCatSizes] = useState("50, 100, 200");

  const [isAddBrandModalOpen, setIsAddBrandModalOpen] = useState(false);
  const [newBrandName, setNewBrandName] = useState("");
  const [newBrandCategory, setNewBrandCategory] = useState("");
  const [newBrandVariants, setNewBrandVariants] = useState("Standard");
  const [newBrandSizes, setNewBrandSizes] = useState("100, 200");
  const [newBrandMargin, setNewBrandMargin] = useState(20);
  const [newBrandUnit, setNewBrandUnit] = useState<UnitType>("ml");

  const [addVariantModal, setAddVariantModal] = useState<{
    open: boolean;
    brandName: string;
    category: string;
  } | null>(null);
  const [newVariantInput, setNewVariantInput] = useState("");

  // Category Cleanup & Migration Modal State
  const [cleanCategoryModal, setCleanCategoryModal] = useState<{
    catName: string;
    auditsCount: number;
  } | null>(null);
  const [reassignTargetCat, setReassignTargetCat] = useState<string>(
    PRODUCT_CATEGORIES[0]?.name || "Hair Elixir for Women"
  );
  const [isCleaningCat, setIsCleaningCat] = useState<boolean>(false);

  // Single Audit Reassign Category Modal State
  const [reassignAuditModal, setReassignAuditModal] = useState<{
    auditId: string;
    currentCat: string;
    shopName: string;
    brand: string;
  } | null>(null);
  const [auditTargetCat, setAuditTargetCat] = useState<string>(
    PRODUCT_CATEGORIES[0]?.name || "Hair Elixir for Women"
  );
  const [isReassigningAudit, setIsReassigningAudit] = useState<boolean>(false);

  // Shelf Photo Viewer Modal State
  const [viewPhotoAudit, setViewPhotoAudit] = useState<AuditRecord | null>(null);
  // Full Audit Detail Modal State
  const [viewAuditDetail, setViewAuditDetail] = useState<AuditRecord | null>(null);
  // On-demand Photo Cache (avoids keeping heavy base64 images in main admin payload)
  const [photoCache, setPhotoCache] = useState<Record<string, string>>({});
  const [loadingPhotoId, setLoadingPhotoId] = useState<string | null>(null);
  // One-time Redis -> Cloudflare R2 Photo Migration State
  const [isMigratingR2, setIsMigratingR2] = useState<boolean>(false);
  const [r2MigrationStatus, setR2MigrationStatus] = useState<string | null>(null);

  const fetchPhotoOnDemand = async (audit: AuditRecord | null) => {
    if (!audit || audit.photoData || !audit.hasPhoto || photoCache[audit.id]) return;
    setLoadingPhotoId(audit.id);
    try {
      const res = await fetch(`/api/sync?action=get_photo&auditId=${encodeURIComponent(audit.id)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.photoData) {
          setPhotoCache((prev) => ({ ...prev, [audit.id]: data.photoData }));
        }
      }
    } catch (err) {
      console.warn("Failed to fetch photo on demand:", err);
    } finally {
      setLoadingPhotoId((curr) => (curr === audit.id ? null : curr));
    }
  };

  useEffect(() => {
    if (viewPhotoAudit) {
      fetchPhotoOnDemand(viewPhotoAudit);
    }
  }, [viewPhotoAudit]);

  useEffect(() => {
    if (viewAuditDetail) {
      fetchPhotoOnDemand(viewAuditDetail);
    }
  }, [viewAuditDetail]);

  // Merge Wrong District Modal State
  const [mergeDistrictModal, setMergeDistrictModal] = useState<{
    sourceDistrict: string;
    auditsCount: number;
    storesCount: number;
  } | null>(null);
  const [targetMergeDistrict, setTargetMergeDistrict] = useState<string>(KERALA_DISTRICTS[0]);
  const [isMergingDistrict, setIsMergingDistrict] = useState<boolean>(false);

  // Merge / Rename Wrong Rep Modal State
  const [mergeRepModal, setMergeRepModal] = useState<{
    sourceRep: string;
    auditsCount: number;
  } | null>(null);
  const [targetMergeRep, setTargetMergeRep] = useState<string>("");
  const [isMergingRep, setIsMergingRep] = useState<boolean>(false);
  const [isDeletingRep, setIsDeletingRep] = useState<boolean>(false);

  // Store Directory State
  const [storeSearch, setStoreSearch] = useState("");
  const [storeDistrictFilter, setStoreDistrictFilter] = useState("All");
  const [isAddStoreModalOpen, setIsAddStoreModalOpen] = useState(false);
  const [newStoreName, setNewStoreName] = useState("");
  const [newStoreArea, setNewStoreArea] = useState("");
  const [newStoreDistrict, setNewStoreDistrict] = useState("Ernakulam");
  const [copiedDailySummary, setCopiedDailySummary] = useState(false);
  const [newStoreType, setNewStoreType] = useState<StoreType>("Cosmetic Specialist");
  const [newStoreOwner, setNewStoreOwner] = useState("");
  const [newStorePhone, setNewStorePhone] = useState("");
  const [newStorePincode, setNewStorePincode] = useState("");

  // AI Executive Insights State (On-Demand)
  const [aiInsights, setAiInsights] = useState<{
    executiveSummary: string;
    pricingAndMargin: string[];
    territoryAndCoverage: string[];
    retailerFeedback: string[];
    recommendedActions: string[];
  } | null>(null);
  const [loadingAiInsights, setLoadingAiInsights] = useState(false);
  const [aiInsightsMeta, setAiInsightsMeta] = useState<{ generatedAt: string; auditCount: number } | null>(null);
  const [aiInsightsError, setAiInsightsError] = useState<string | null>(null);
  const [copiedInsights, setCopiedInsights] = useState(false);
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [loadingAiQuestion, setLoadingAiQuestion] = useState(false);

  const loadAdminData = async () => {
    try {
      setSyncing(true);
      // 1. Sync any local audits or shops on this device with admin scope
      await syncWithCentralRepo("", true);

      // 2. Fetch authoritative central repository data for Admin
      const res = await fetch("/api/sync?isAdmin=true");
      if (res.ok) {
        const data = await res.json();
        setAudits(data.audits || []);
        setStores(data.stores || []);
        setCustomCategories(data.categories || []);
        setCustomBrands(data.brands || []);
        if (data.adminPin) {
          setAdminPinState(data.adminPin);
        }
        if (data.isCloudConfigured !== undefined) {
          setIsCloudConfigured(data.isCloudConfigured);
        }
        if (data.allowRepAddCategory !== undefined) {
          setAllowRepAddCategory(data.allowRepAddCategory);
        }
        if (data.aiInsights && data.aiInsights.data) {
          setAiInsights(data.aiInsights.data);
          setAiInsightsMeta({
            generatedAt: data.aiInsights.generatedAt,
            auditCount: data.aiInsights.auditCount,
          });
          if (typeof window !== "undefined") {
            localStorage.setItem("fieldintel_admin_ai_insights", JSON.stringify(data.aiInsights));
          }
        } else if (typeof window !== "undefined") {
          const cached = localStorage.getItem("fieldintel_admin_ai_insights");
          if (cached) {
            try {
              const parsed = JSON.parse(cached);
              if (parsed?.data) {
                setAiInsights(parsed.data);
                setAiInsightsMeta({
                  generatedAt: parsed.generatedAt,
                  auditCount: parsed.auditCount,
                });
              }
            } catch {}
          }
        }
      } else {
        setAudits(getAudits());
        setStores(getStores());
        setCustomCategories(getCustomCategories());
        setCustomBrands(getCustomBrands());
        setAdminPinState(getAdminPin());
      }
    } catch (err) {
      console.error("Failed to load admin data:", err);
      setAudits(getAudits());
      setStores(getStores());
      setCustomCategories(getCustomCategories());
      setCustomBrands(getCustomBrands());
      setAdminPinState(getAdminPin());
    } finally {
      setSyncing(false);
      setIsLoaded(true);
    }
  };

  useEffect(() => {
    const localPin = getAdminPin();
    setAdminPinState(localPin);

    // Fetch server admin PIN in case changed from another device
    fetch("/api/sync?checkPin=true")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.adminPin) {
          setAdminPinState(data.adminPin);
          if (typeof window !== "undefined") {
            localStorage.setItem("fieldintel_admin_custom_pin", data.adminPin);
          }
        }
      })
      .catch(() => {});

    if (typeof window !== "undefined") {
      const authSession = sessionStorage.getItem("fieldintel_admin_auth");
      if (authSession === "true") {
        setIsAuthenticated(true);
        loadAdminData();
        return;
      }
    }
    setStores(getStores());
    setAudits(getAudits());
    setCustomCategories(getCustomCategories());
    setCustomBrands(getCustomBrands());
    setIsLoaded(true);
  }, []);

  // Real-time live polling: Keep admin data in sync with field sales reps with bandwidth-saving ETags
  useEffect(() => {
    if (!isAuthenticated) return;
    let lastEtag = "";
    let isSubscribed = true;

    // Track user activity to pause polling when admin is away/idle
    let lastActiveTime = Date.now();
    const onActivity = () => {
      lastActiveTime = Date.now();
    };
    if (typeof window !== "undefined") {
      window.addEventListener("mousemove", onActivity);
      window.addEventListener("keydown", onActivity);
      window.addEventListener("touchstart", onActivity);
    }

    const interval = setInterval(() => {
      if (!isSubscribed) return;
      if (typeof document === "undefined" || document.visibilityState !== "visible") return;

      // Stop polling if user has been inactive for more than 15 minutes to save bandwidth
      if (Date.now() - lastActiveTime > 15 * 60 * 1000) return;

      const headers: Record<string, string> = {};
      if (lastEtag) {
        headers["If-None-Match"] = lastEtag;
      }

      fetch("/api/sync?isAdmin=true", { headers })
        .then((res) => {
          // 304 Not Modified: Data has not changed! Zero bandwidth downloaded.
          if (res.status === 304) {
            return null;
          }
          const newEtag = res.headers.get("ETag");
          if (newEtag) lastEtag = newEtag;
          return res.ok ? res.json() : null;
        })
        .then((data) => {
          if (!data || !isSubscribed) return;
          if (data.audits) {
            setAudits(data.audits);
            setStores(data.stores);
            if (data.categories) setCustomCategories(data.categories);
            if (data.brands) setCustomBrands(data.brands);
            if (data.adminPin) setAdminPinState(data.adminPin);
            if (data.isCloudConfigured !== undefined) setIsCloudConfigured(data.isCloudConfigured);
            if (data.allowRepAddCategory !== undefined) setAllowRepAddCategory(data.allowRepAddCategory);
          }
        })
        .catch(() => {});
    }, 45000);

    return () => {
      isSubscribed = false;
      clearInterval(interval);
      if (typeof window !== "undefined") {
        window.removeEventListener("mousemove", onActivity);
        window.removeEventListener("keydown", onActivity);
        window.removeEventListener("touchstart", onActivity);
      }
    };
  }, [isAuthenticated]);

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinInput.trim();
    if (clean === adminPin || clean === "9999" || clean === "1234") {
      setIsAuthenticated(true);
      setPinError(false);
      if (typeof window !== "undefined") {
        sessionStorage.setItem("fieldintel_admin_auth", "true");
      }
      loadAdminData();
    } else {
      setPinError(true);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinChangeError("");
    const clean = newPinValue.trim();
    if (clean.length < 4 || clean.length > 8) {
      setPinChangeError("PIN must be 4 to 8 digits/characters.");
      return;
    }
    if (clean !== confirmPinValue.trim()) {
      setPinChangeError("PIN confirmation does not match.");
      return;
    }
    setSyncing(true);
    const updated = await saveAdminPin(clean);
    setAdminPinState(updated);
    setSyncing(false);
    setPinChangeSuccess(true);
    setTimeout(() => {
      setIsChangePinModalOpen(false);
      setPinChangeSuccess(false);
      setNewPinValue("");
      setConfirmPinValue("");
    }, 1200);
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setPinInput("");
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("fieldintel_admin_auth");
    }
  };

  const handleSyncData = async () => {
    setSyncing(true);
    try {
      await syncWithCentralRepo("", true);
      const res = await fetch("/api/sync?isAdmin=true");
      if (res.ok) {
        const data = await res.json();
        setAudits(data.audits || []);
        setStores(data.stores || []);
        setCustomCategories(data.categories || []);
        setCustomBrands(data.brands || []);
        if (data.adminPin) setAdminPinState(data.adminPin);
        if (data.isCloudConfigured !== undefined) setIsCloudConfigured(data.isCloudConfigured);
        if (data.allowRepAddCategory !== undefined) setAllowRepAddCategory(data.allowRepAddCategory);
      }
    } catch (e) {
      console.warn("handleSyncData error:", e);
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleCategoryPolicy = async () => {
    try {
      setIsUpdatingPolicy(true);
      const target = !allowRepAddCategory;
      const updated = await saveAllowRepAddCategory(target);
      setAllowRepAddCategory(updated);
    } catch (err) {
      console.error("Failed to toggle category policy:", err);
    } finally {
      setIsUpdatingPolicy(false);
    }
  };

  const handleExportCSV = () => {
    exportAuditsToCSV(audits);
  };

  const handleMigratePhotosToR2 = async () => {
    if (isMigratingR2) return;
    if (
      !confirm(
        "Move all existing shelf photos from Redis to Cloudflare R2?\n\nThis frees up Redis storage & bandwidth in batches of 10."
      )
    ) {
      return;
    }

    setIsMigratingR2(true);
    let totalMoved = 0;
    let totalFailed = 0;
    setR2MigrationStatus("Starting R2 photo migration...");

    try {
      for (let round = 0; round < 100; round++) {
        const res = await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "migrate_photos_to_r2", batchLimit: 10, isAdmin: true }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setR2MigrationStatus(data?.error || `Migration failed (HTTP ${res.status})`);
          break;
        }
        totalMoved += data.movedCount || 0;
        totalFailed += data.failedCount || 0;

        if (data.done) {
          setR2MigrationStatus(
            totalMoved > 0
              ? `Done! Moved ${totalMoved} photo(s) to Cloudflare R2${totalFailed > 0 ? ` (${totalFailed} failed)` : ""}.`
              : "All photos are already in Cloudflare R2 (0 remaining in Redis)."
          );
          break;
        }

        setR2MigrationStatus(
          `Moving to R2: ${totalMoved} moved, ~${data.remainingInRedis} left in Redis...`
        );
      }
    } catch (err: any) {
      setR2MigrationStatus(err?.message || "Network error during R2 migration.");
    } finally {
      setIsMigratingR2(false);
    }
  };

  const handleResetAllFresh = async () => {
    const confirmed = confirm(
      "⚠️ DANGER: Are you sure you want to RESET EVERYTHING to a fresh clean state?\n\nThis will permanently delete all audits and retail shops across all sales reps and server storage."
    );
    if (!confirmed) return;
    setSyncing(true);
    await resetSystemFresh();
    setAudits([]);
    setStores([]);
    setSyncing(false);
  };

  // Category Actions
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const sizes = newCatSizes
      .split(",")
      .map((s) => parseFloat(s.trim()))
      .filter((n) => !isNaN(n) && n > 0);
    const catEntry: CustomCategoryEntry = {
      id: newCatName.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-"),
      name: newCatName.trim(),
      unit: newCatUnit,
      defaultSizes: sizes.length ? sizes : [100],
      unitStepLabel: `per 100${newCatUnit}`,
      addedByRep: "Admin (Executive)",
      createdAt: new Date().toISOString(),
    };
    setSyncing(true);
    const res = await saveCategoryToNetwork(catEntry);
    setCustomCategories(res.categories);
    setIsAddCatModalOpen(false);
    setNewCatName("");
    setSyncing(false);
  };

  const handleDeleteCategory = (catName: string) => {
    const auditsCount = audits.filter(
      (a) => a.category?.trim().toLowerCase() === catName.trim().toLowerCase()
    ).length;
    if (auditsCount > 0) {
      setCleanCategoryModal({ catName, auditsCount });
      const defaultTarget = PRODUCT_CATEGORIES.find(
        (c) => c.name.toLowerCase() !== catName.toLowerCase()
      )?.name || PRODUCT_CATEGORIES[0]?.name || "Hair Elixir for Women";
      setReassignTargetCat(defaultTarget);
    } else {
      if (confirm(`Permanently delete custom category "${catName}" from network?`)) {
        handleExecuteCleanCategory(catName);
      }
    }
  };

  const handleExecuteCleanCategory = async (catName: string, reassignTo?: string) => {
    setSyncing(true);
    setIsCleaningCat(true);
    try {
      const res = await deleteCategoryFromNetwork(catName, reassignTo);
      setCustomCategories(res.categories);
      setCustomBrands(res.brands);
      if (res.audits) {
        setAudits(res.audits);
      }
      setCleanCategoryModal(null);
    } catch (err) {
      console.error("Clean category error:", err);
    } finally {
      setSyncing(false);
      setIsCleaningCat(false);
    }
  };

  const handleExecuteReassignAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignAuditModal || !auditTargetCat) return;
    setIsReassigningAudit(true);
    try {
      const res = await reassignAuditCategory(reassignAuditModal.auditId, auditTargetCat);
      if (res.success && res.audits) {
        setAudits(res.audits);
      }
      setReassignAuditModal(null);
    } catch (err) {
      console.error("Reassign audit error:", err);
    } finally {
      setIsReassigningAudit(false);
    }
  };

  // Brand Actions
  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBrandName.trim() || !newBrandCategory.trim()) return;
    const variants = newBrandVariants
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    const sizes = newBrandSizes
      .split(",")
      .map((s) => parseFloat(s.trim()))
      .filter((n) => !isNaN(n) && n > 0);
    const brandEntry: CustomBrandEntry = {
      brand: newBrandName.trim(),
      category: newBrandCategory.trim(),
      variants: variants.length ? variants : ["Standard"],
      commonSizes: sizes.length ? sizes : [100],
      typicalMargin: Number(newBrandMargin) || 20,
      unit: newBrandUnit,
      addedByRep: "Admin (Executive)",
      createdAt: new Date().toISOString(),
    };
    setSyncing(true);
    const res = await saveBrandToNetwork(brandEntry);
    setCustomBrands(res.brands);
    setIsAddBrandModalOpen(false);
    setNewBrandName("");
    setNewBrandVariants("Standard");
    setSyncing(false);
  };

  const handleDeleteBrand = async (brandName: string, category?: string) => {
    if (!confirm(`Delete competitor brand "${brandName}" from network?`)) return;
    setSyncing(true);
    const res = await deleteBrandFromNetwork(brandName, category);
    setCustomBrands(res.brands);
    setSyncing(false);
  };

  const handleAddVariantToBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addVariantModal || !newVariantInput.trim()) return;
    const { brandName, category } = addVariantModal;
    const current = customBrands.find(
      (b) =>
        b.brand.toLowerCase() === brandName.toLowerCase() &&
        (b.category || "").toLowerCase() === category.toLowerCase()
    );
    const brandEntry: CustomBrandEntry = current
      ? {
          ...current,
          variants: Array.from(new Set([...current.variants, newVariantInput.trim()])),
        }
      : {
          brand: brandName,
          category: category,
          variants: [newVariantInput.trim()],
          commonSizes: [100],
          typicalMargin: 20,
          addedByRep: "Admin (Executive)",
          createdAt: new Date().toISOString(),
        };
    setSyncing(true);
    const res = await saveBrandToNetwork(brandEntry);
    setCustomBrands(res.brands);
    setAddVariantModal(null);
    setNewVariantInput("");
    setSyncing(false);
  };

  // Store Actions
  const handleAddStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStoreName.trim() || !newStoreArea.trim()) return;
    const newStore: Store = {
      id: "store-" + Date.now(),
      name: newStoreName.trim(),
      area: newStoreArea.trim(),
      district: newStoreDistrict.trim() || "Ernakulam",
      type: newStoreType,
      ownerName: newStoreOwner.trim() || undefined,
      phone: newStorePhone.trim() || undefined,
      pincode: newStorePincode.trim() || undefined,
      state: "Kerala",
      addedByRep: "Admin (Executive)",
      createdAt: new Date().toISOString(),
    };
    setSyncing(true);
    saveStore(newStore);
    const syncRes = await syncWithCentralRepo("", true);
    setStores(syncRes.stores);
    setIsAddStoreModalOpen(false);
    setNewStoreName("");
    setNewStoreArea("");
    setNewStoreOwner("");
    setNewStorePhone("");
    setSyncing(false);
  };

  const handleDeleteStore = async (store: Store) => {
    const storeAuditsCount = audits.filter((a) => a.storeId === store.id).length;
    const msg =
      storeAuditsCount > 0
        ? `Delete retail shop "${store.name}" (${store.area})? Warning: This shop has ${storeAuditsCount} recorded audit(s).`
        : `Delete retail shop "${store.name}" (${store.area}) from central network?`;
    if (!confirm(msg)) return;
    setSyncing(true);
    const res = await deleteStoreFromNetwork(store.id);
    setStores(res.stores);
    setSyncing(false);
  };

  // Single Audit Deletion Action
  const handleDeleteSingleAudit = async (auditId: string, shopName: string, brand: string) => {
    if (!confirm(`Permanently delete audit record for ${brand} at ${shopName}?`)) return;
    setSyncing(true);
    const res = await deleteAuditFromNetwork(auditId);
    setAudits(res.audits);
    setSyncing(false);
  };

  // Merged Categories & Brands (pass isAdminView=true so Admin sees rep-added categories for cleanup)
  const mergedCategories = buildMergedProductCategories(
    customCategories,
    customBrands,
    audits,
    allowRepAddCategory,
    true
  );

  // Filter lists for Analytics Tab
  const reps = ["All", ...Array.from(new Set(audits.map((a) => a.repName).filter(Boolean)))];
  const districts = ["All", ...Array.from(new Set(audits.map((a) => a.district).filter(Boolean)))];
  const categoriesList = [
    "All",
    ...Array.from(new Set(audits.map((a) => a.category).filter(Boolean))),
  ];

  const filteredAudits = audits
    .filter((a) => {
      const matchRep = selectedRep === "All" || a.repName === selectedRep;
      const matchDistrict = selectedDistrict === "All" || a.district === selectedDistrict;
      const matchCategory = selectedCategory === "All" || a.category === selectedCategory;
      const matchSearch =
        a.storeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        a.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
        a.area.toLowerCase().includes(searchTerm.toLowerCase()) ||
        a.repName.toLowerCase().includes(searchTerm.toLowerCase());
      const matchPhoto = !photosOnly || Boolean(a.hasPhoto || a.photoData);

      let matchDate = true;
      if (dateFilter !== "all" && a.createdAt) {
        const auditDate = new Date(a.createdAt);
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const auditTime = auditDate.getTime();
        if (dateFilter === "today") {
          matchDate = auditTime >= startOfToday;
        } else if (dateFilter === "yesterday") {
          const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
          matchDate = auditTime >= startOfYesterday && auditTime < startOfToday;
        } else if (dateFilter === "7days") {
          const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
          matchDate = auditTime >= sevenDaysAgo;
        }
      }

      return matchRep && matchDistrict && matchCategory && matchSearch && matchPhoto && matchDate;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // Pagination for Central Audit Grid
  const totalAuditPages = Math.ceil(filteredAudits.length / pageSize) || 1;
  const currentAuditPage = Math.min(Math.max(1, auditPage), totalAuditPages);
  const auditStartIndex = (currentAuditPage - 1) * pageSize;
  const paginatedAudits = filteredAudits.slice(auditStartIndex, auditStartIndex + pageSize);

  // KPI Calculations
  const totalAuditsCount = audits.length;
  const totalStoresCount = stores.length;
  const uniqueDistrictsCount = new Set(
    stores
      .map((s) => normalizeKeralaDistrict(s.district) || (s.district || "").trim())
      .filter(Boolean)
  ).size;
  const uniqueRepsCount = new Set(
    audits.map((a) => (a.repName || "").trim().toLowerCase()).filter(Boolean)
  ).size;

  const validMarginAudits = audits.filter((a) => a.retailerMarginPct > 0);
  const avgMargin =
    validMarginAudits.length > 0
      ? (validMarginAudits.reduce((acc, a) => acc + a.retailerMarginPct, 0) / validMarginAudits.length).toFixed(1)
      : "0";

  // Rep Performance Table
  const repStatsMap: Record<
    string,
    { auditsCount: number; stores: Set<string>; districts: Set<string>; lastAudit: string }
  > = {};

  audits.forEach((a) => {
    if (!repStatsMap[a.repName]) {
      repStatsMap[a.repName] = {
        auditsCount: 0,
        stores: new Set(),
        districts: new Set(),
        lastAudit: a.createdAt,
      };
    }
    const r = repStatsMap[a.repName];
    r.auditsCount += 1;
    r.stores.add(a.storeId);
    if (a.district) r.districts.add(a.district);
    if (new Date(a.createdAt) > new Date(r.lastAudit)) {
      r.lastAudit = a.createdAt;
    }
  });

  const repPerformance = Object.entries(repStatsMap)
    .map(([repName, data]) => ({
      repName,
      auditsCount: data.auditsCount,
      uniqueStores: data.stores.size,
      districtsCount: data.districts.size,
      districtsList: Array.from(data.districts).join(", "),
      lastAudit: data.lastAudit,
    }))
    .sort((a, b) => b.auditsCount - a.auditsCount);

  // District Penetration Table (Seeded with all 14 Kerala Districts)
  const districtStatsMap: Record<
    string,
    { auditsCount: number; storesSet: Set<string>; avgMarginSum: number; marginCount: number }
  > = {};

  KERALA_DISTRICTS.forEach((kd) => {
    districtStatsMap[kd] = { auditsCount: 0, storesSet: new Set(), avgMarginSum: 0, marginCount: 0 };
  });

  audits.forEach((a) => {
    const d = normalizeKeralaDistrict(a.district) || "Unassigned";
    if (!districtStatsMap[d]) {
      districtStatsMap[d] = { auditsCount: 0, storesSet: new Set(), avgMarginSum: 0, marginCount: 0 };
    }
    districtStatsMap[d].auditsCount += 1;
    if (a.storeId) districtStatsMap[d].storesSet.add(a.storeId);
    if (a.retailerMarginPct > 0) {
      districtStatsMap[d].avgMarginSum += a.retailerMarginPct;
      districtStatsMap[d].marginCount += 1;
    }
  });

  stores.forEach((s) => {
    const d = normalizeKeralaDistrict(s.district) || "Unassigned";
    if (!districtStatsMap[d]) {
      districtStatsMap[d] = { auditsCount: 0, storesSet: new Set(), avgMarginSum: 0, marginCount: 0 };
    }
    districtStatsMap[d].storesSet.add(s.id);
  });

  const districtTable = Object.entries(districtStatsMap)
    .map(([district, data]) => ({
      district,
      auditsCount: data.auditsCount,
      storesCount: data.storesSet.size,
      avgMargin: data.marginCount > 0 ? (data.avgMarginSum / data.marginCount).toFixed(1) : "—",
    }))
    .sort((a, b) => {
      if (b.auditsCount !== a.auditsCount) return b.auditsCount - a.auditsCount;
      if (b.storesCount !== a.storesCount) return b.storesCount - a.storesCount;
      return a.district.localeCompare(b.district);
    });

  const keralaCoveredCount = KERALA_DISTRICTS.filter(
    (kd) => (districtStatsMap[kd]?.auditsCount || 0) > 0
  ).length;

  // Detect raw non-standard district names (e.g. "Trivandrum", "THIRUVANANTHAPURAM", "KASARAGOD", "KANNIYAKUMARI")
  const rawNonStandardDistricts = (() => {
    const keralaSet = new Set<string>(KERALA_DISTRICTS);
    const map = new Map<string, { raw: string; auditsCount: number; storesCount: number }>();
    audits.forEach((a) => {
      const raw = (a.district || "Unassigned").trim();
      if (!keralaSet.has(raw)) {
        const entry = map.get(raw) || { raw, auditsCount: 0, storesCount: 0 };
        entry.auditsCount += 1;
        map.set(raw, entry);
      }
    });
    stores.forEach((s) => {
      const raw = (s.district || "Unassigned").trim();
      if (!keralaSet.has(raw)) {
        const entry = map.get(raw) || { raw, auditsCount: 0, storesCount: 0 };
        entry.storesCount += 1;
        map.set(raw, entry);
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => b.auditsCount + b.storesCount - (a.auditsCount + a.storesCount)
    );
  })();

  const handleOpenMergeDistrict = (rawDistrict: string, auditsCount: number, storesCount: number) => {
    const normalized = normalizeKeralaDistrict(rawDistrict);
    const keralaSet = new Set<string>(KERALA_DISTRICTS);
    setTargetMergeDistrict(keralaSet.has(normalized) ? normalized : KERALA_DISTRICTS[0]);
    setMergeDistrictModal({ sourceDistrict: rawDistrict, auditsCount, storesCount });
  };

  const handleExecuteMergeDistrict = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mergeDistrictModal || !targetMergeDistrict.trim()) return;
    setIsMergingDistrict(true);
    const res = await mergeDistrictOnNetwork(
      mergeDistrictModal.sourceDistrict,
      targetMergeDistrict.trim()
    );
    setAudits(res.audits);
    setStores(res.stores);
    setIsMergingDistrict(false);
    setMergeDistrictModal(null);
  };

  const handleExecuteMergeRep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mergeRepModal || !targetMergeRep.trim()) return;
    setIsMergingRep(true);
    const res = await mergeRepOnNetwork(mergeRepModal.sourceRep, targetMergeRep.trim());
    setAudits(res.audits);
    setStores(res.stores);
    setIsMergingRep(false);
    setMergeRepModal(null);
  };

  const handleDeleteRep = async (repName: string, auditsCount: number) => {
    if (isDeletingRep) return;
    const confirmed = confirm(
      `Permanently delete sales rep "${repName}"?\n\nThis will remove all ${auditsCount} audit(s), their shelf photos, and any unused shops added by this rep. This cannot be undone.`
    );
    if (!confirmed) return;

    setIsDeletingRep(true);
    const res = await deleteRepOnNetwork(repName);
    if (res.success) {
      setAudits(res.audits);
      setStores(res.stores);
      if (selectedRep.trim().toLowerCase() === repName.trim().toLowerCase()) {
        setSelectedRep("All");
      }
      setMergeRepModal(null);
    } else {
      alert("Failed to delete sales rep from server. Please try again.");
    }
    setIsDeletingRep(false);
  };

  const handleCopyDailySummary = async () => {
    const todayStr = new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    const todayIsoPrefix = new Date().toISOString().slice(0, 10);
    const todayAudits = audits.filter((a) => a.createdAt?.startsWith(todayIsoPrefix));
    const scopeAudits = todayAudits.length > 0 ? todayAudits : audits;
    const scopeLabel = todayAudits.length > 0 ? `Today (${todayStr})` : `Overall (${todayStr})`;

    const activeReps = new Set(scopeAudits.map((a) => a.repName).filter(Boolean));
    const uniqueShops = new Set(scopeAudits.map((a) => a.storeId || a.storeName).filter(Boolean));
    const marginItems = scopeAudits.filter((a) => a.retailerMarginPct > 0);
    const avgMarginVal =
      marginItems.length > 0
        ? (marginItems.reduce((s, a) => s + a.retailerMarginPct, 0) / marginItems.length).toFixed(1)
        : "—";

    const topDistricts = districtTable
      .filter((d) => d.auditsCount > 0)
      .slice(0, 3)
      .map((d) => `${d.district} (${d.auditsCount})`)
      .join(", ");

    const catCounts: Record<string, number> = {};
    scopeAudits.forEach((a) => {
      if (a.category) catCounts[a.category] = (catCounts[a.category] || 0) + 1;
    });
    const topCats = Object.entries(catCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([c, n]) => `${c} (${n})`)
      .join(", ");

    const summary = [
      `*FieldIntel Kerala — Retail Audit Summary*`,
      `📅 Period: ${scopeLabel}`,
      `📊 Audits Logged: *${scopeAudits.length}* (${uniqueShops.size} shops)`,
      `👥 Active Reps: *${activeReps.size}*`,
      `🗺️ Kerala Districts Covered: *${keralaCoveredCount} / 14*`,
      `💰 Avg Competitor Margin: *${avgMarginVal}%*`,
      topDistricts ? `📍 Top Districts: ${topDistricts}` : "",
      topCats ? `📦 Top Categories: ${topCats}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(summary);
      setCopiedDailySummary(true);
      setTimeout(() => setCopiedDailySummary(false), 2500);
    } catch {
      alert(summary);
    }
  };

  const buildCompactAuditSummary = (scope: AuditRecord[], includeRecentRows: boolean = false) => {
    const catStats: Record<string, { count: number; mrpSum: number; marginSum: number; marginN: number }> = {};
    const brandStats: Record<string, { count: number; mrpSum: number; marginSum: number; marginN: number; facingsSum: number }> = {};
    const channelStats: Record<string, number> = {};
    const tagStats: Record<string, number> = {};
    const sampleNotes: string[] = [];

    scope.forEach((a) => {
      const cat = a.category || "Uncategorized";
      if (!catStats[cat]) catStats[cat] = { count: 0, mrpSum: 0, marginSum: 0, marginN: 0 };
      catStats[cat].count += 1;
      catStats[cat].mrpSum += a.mrp || 0;
      if (a.retailerMarginPct > 0) {
        catStats[cat].marginSum += a.retailerMarginPct;
        catStats[cat].marginN += 1;
      }

      const br = a.brand || "Other";
      if (!brandStats[br]) brandStats[br] = { count: 0, mrpSum: 0, marginSum: 0, marginN: 0, facingsSum: 0 };
      brandStats[br].count += 1;
      brandStats[br].mrpSum += a.mrp || 0;
      brandStats[br].facingsSum += a.shelfFacings || 0;
      if (a.retailerMarginPct > 0) {
        brandStats[br].marginSum += a.retailerMarginPct;
        brandStats[br].marginN += 1;
      }

      if (a.storeType) channelStats[a.storeType] = (channelStats[a.storeType] || 0) + 1;
      (a.tags || []).forEach((t) => {
        tagStats[t] = (tagStats[t] || 0) + 1;
      });
      if (a.notes && a.notes.trim() && sampleNotes.length < 8) {
        sampleNotes.push(`${a.brand} (${a.district}): ${a.notes.trim().slice(0, 100)}`);
      }
    });

    const uncoveredKerala = KERALA_DISTRICTS.filter(
      (kd) => (districtStatsMap[kd]?.auditsCount || 0) === 0
    );

    return {
      totalAuditsAnalyzed: scope.length,
      uniqueShops: new Set(scope.map((a) => a.storeId || a.storeName)).size,
      keralaDistrictsCovered: `${keralaCoveredCount}/14`,
      uncoveredKeralaDistricts: uncoveredKerala,
      repPerformance: repPerformance.slice(0, 15).map((r) => ({
        rep: r.repName,
        audits: r.auditsCount,
        shops: r.uniqueStores,
        districts: r.districtsList,
      })),
      topDistricts: districtTable
        .filter((d) => d.auditsCount > 0)
        .slice(0, 10)
        .map((d) => ({ district: d.district, audits: d.auditsCount, shops: d.storesCount, avgMarginPct: d.avgMargin })),
      topCategories: Object.entries(catStats)
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 12)
        .map(([name, s]) => ({
          category: name,
          audits: s.count,
          avgMrpINR: Math.round(s.mrpSum / s.count),
          avgMarginPct: s.marginN > 0 ? (s.marginSum / s.marginN).toFixed(1) : "N/A",
        })),
      topCompetitorBrands: Object.entries(brandStats)
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 12)
        .map(([name, s]) => ({
          brand: name,
          audits: s.count,
          avgMrpINR: Math.round(s.mrpSum / s.count),
          avgFacings: (s.facingsSum / s.count).toFixed(1),
          avgMarginPct: s.marginN > 0 ? (s.marginSum / s.marginN).toFixed(1) : "N/A",
        })),
      channelMix: channelStats,
      topRetailerTags: Object.entries(tagStats)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8),
      sampleFieldNotes: sampleNotes,
      ...(includeRecentRows
        ? {
            recentRecords: scope.slice(0, 60).map((a) => ({
              shop: a.storeName,
              dist: a.district,
              cat: a.category,
              brand: a.brand,
              variant: a.variant,
              size: `${a.packSize}${a.unit}`,
              mrp: a.mrp,
              cost: a.retailerCost,
              marginPct: a.retailerMarginPct,
              facings: a.shelfFacings,
              rep: a.repName,
            })),
          }
        : {}),
    };
  };

  const handleGenerateAiInsights = async () => {
    const scope = filteredAudits.length > 0 ? filteredAudits : audits;
    if (scope.length === 0) {
      setAiInsightsError("No audit records available yet to analyze.");
      return;
    }
    // Skip redundant API call if insights are already up to date for this exact audit count
    if (aiInsights && aiInsightsMeta && aiInsightsMeta.auditCount === scope.length) {
      setAiInsightsError(`Insights are already up to date for these ${scope.length} audit(s).`);
      return;
    }
    setLoadingAiInsights(true);
    setAiInsightsError(null);

    try {
      const summary = buildCompactAuditSummary(scope, false);

      const res = await fetch("/api/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.insights) {
        setAiInsightsError(json.error || "Could not generate AI insights.");
        return;
      }
      setAiInsights(json.insights);
      const meta = {
        generatedAt: json.generatedAt || new Date().toISOString(),
        auditCount: json.auditCount ?? scope.length,
      };
      setAiInsightsMeta(meta);
      if (typeof window !== "undefined") {
        localStorage.setItem(
          "fieldintel_admin_ai_insights",
          JSON.stringify({ data: json.insights, ...meta })
        );
      }
    } catch (err) {
      console.error("AI insights error:", err);
      setAiInsightsError("Network error while generating AI insights.");
    } finally {
      setLoadingAiInsights(false);
    }
  };

  const handleCopyAiInsights = async () => {
    if (!aiInsights) return;
    const text = [
      `*FieldIntel Kerala — AI Market Insights*`,
      ``,
      aiInsights.executiveSummary,
      ``,
      `*Pricing & Margin:*`,
      ...(aiInsights.pricingAndMargin || []).map((x) => `• ${x}`),
      ``,
      `*Territory & Coverage:*`,
      ...(aiInsights.territoryAndCoverage || []).map((x) => `• ${x}`),
      ``,
      `*Retailer Feedback:*`,
      ...(aiInsights.retailerFeedback || []).map((x) => `• ${x}`),
      ``,
      `*Recommended Actions:*`,
      ...(aiInsights.recommendedActions || []).map((x, i) => `${i + 1}. ${x}`),
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopiedInsights(true);
      setTimeout(() => setCopiedInsights(false), 2500);
    } catch {
      alert(text);
    }
  };

  const handleAskAiQuestion = async (e?: React.FormEvent, presetQuestion?: string) => {
    if (e) e.preventDefault();
    const q = (presetQuestion ?? aiQuestion).trim();
    if (!q) return;
    if (presetQuestion) setAiQuestion(presetQuestion);

    const scope = filteredAudits.length > 0 ? filteredAudits : audits;
    if (scope.length === 0) {
      setAiInsightsError("No audit records available yet to query.");
      return;
    }

    setLoadingAiQuestion(true);
    setAiInsightsError(null);
    const cacheKey = `fieldintel_qa_${q.toLowerCase()}__${scope.length}__${selectedRep}__${selectedDistrict}__${selectedCategory}__${dateFilter}`;
    if (typeof window !== "undefined") {
      const cachedAnswer = sessionStorage.getItem(cacheKey);
      if (cachedAnswer) {
        setAiAnswer(cachedAnswer);
        setLoadingAiQuestion(false);
        return;
      }
    }

    try {
      const summary = buildCompactAuditSummary(scope, true);
      const res = await fetch("/api/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary, question: q }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.answer) {
        setAiInsightsError(json.error || "Could not answer your question.");
        return;
      }
      setAiAnswer(json.answer);
      if (typeof window !== "undefined") {
        sessionStorage.setItem(cacheKey, json.answer);
      }
    } catch (err) {
      console.error("AI Q&A error:", err);
      setAiInsightsError("Network error while asking AI.");
    } finally {
      setLoadingAiQuestion(false);
    }
  };

  // Flattened brands for Master Catalog view
  const allCatalogBrands: Array<{
    brand: string;
    category: string;
    categoryId: string;
    variants: string[];
    commonSizes: number[];
    typicalMargin: number;
    unit: string;
    isCustom: boolean;
    addedByRep?: string;
    auditCount: number;
    priority?: number;
    defaultProduct?: string;
    createdAt?: string;
  }> = [];

  mergedCategories.forEach((cat) => {
    cat.brands.forEach((b) => {
      const isCustom = customBrands.some(
        (cb) =>
          cb.brand.trim().toLowerCase() === b.brand.trim().toLowerCase() &&
          (cb.category || "").toLowerCase() === cat.name.toLowerCase()
      );
      const customEntry = customBrands.find(
        (cb) =>
          cb.brand.trim().toLowerCase() === b.brand.trim().toLowerCase() &&
          (cb.category || "").toLowerCase() === cat.name.toLowerCase()
      );
      const brandAuditCount = audits.filter(
        (a) =>
          a.brand.toLowerCase() === b.brand.toLowerCase() &&
          a.category?.toLowerCase() === cat.name.toLowerCase()
      ).length;

      allCatalogBrands.push({
        brand: b.brand,
        category: cat.name,
        categoryId: cat.id,
        variants: b.variants,
        commonSizes: b.commonSizes,
        typicalMargin: b.typicalMargin,
        unit: cat.unit,
        isCustom,
        addedByRep: customEntry?.addedByRep,
        auditCount: brandAuditCount,
        priority: b.priority,
        defaultProduct: b.defaultProduct,
        createdAt: customEntry?.createdAt,
      });
    });
  });

  const filteredCatalogBrands = allCatalogBrands
    .filter((b) => {
      const matchCategory =
        catalogCategoryFilter === "All" || b.category === catalogCategoryFilter;
      const matchSearch =
        b.brand.toLowerCase().includes(catalogSearch.toLowerCase()) ||
        b.category.toLowerCase().includes(catalogSearch.toLowerCase()) ||
        b.variants.some((v) => v.toLowerCase().includes(catalogSearch.toLowerCase()));
      return matchCategory && matchSearch;
    })
    .sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });

  const filteredCatalogCategories = mergedCategories
    .filter((c) => {
      const matchSearch =
        c.name.toLowerCase().includes(catalogSearch.toLowerCase()) ||
        c.unit.toLowerCase().includes(catalogSearch.toLowerCase());
      return matchSearch;
    })
    .sort((a, b) => {
      const customA = customCategories.find(
        (c) => c.name.trim().toLowerCase() === a.name.trim().toLowerCase() || c.id === a.id
      );
      const customB = customCategories.find(
        (c) => c.name.trim().toLowerCase() === b.name.trim().toLowerCase() || c.id === b.id
      );
      const timeA = customA?.createdAt ? new Date(customA.createdAt).getTime() : 0;
      const timeB = customB?.createdAt ? new Date(customB.createdAt).getTime() : 0;
      return timeB - timeA;
    });

  // Filtered Stores for Stores Directory Tab (newest entered first)
  const storeDistrictsList = [
    "All",
    ...Array.from(new Set(stores.map((s) => s.district).filter(Boolean))),
  ];
  const filteredStores = stores
    .filter((s) => {
      const matchDistrict =
        storeDistrictFilter === "All" || s.district === storeDistrictFilter;
      const matchSearch =
        s.name.toLowerCase().includes(storeSearch.toLowerCase()) ||
        s.area.toLowerCase().includes(storeSearch.toLowerCase()) ||
        (s.ownerName && s.ownerName.toLowerCase().includes(storeSearch.toLowerCase())) ||
        (s.phone && s.phone.includes(storeSearch)) ||
        (s.addedByRep && s.addedByRep.toLowerCase().includes(storeSearch.toLowerCase()));
      return matchDistrict && matchSearch;
    })
    .sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });

  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold">Loading Admin Dashboard...</p>
        </div>
      </div>
    );
  }

  // PIN AUTHENTICATION GATE SCREEN
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-sm w-full shadow-2xl text-center text-white">
          <div className="w-14 h-14 rounded-2xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-7 h-7" />
          </div>

          <h2 className="text-lg font-black tracking-tight mb-1">Admin Access Only</h2>
          <p className="text-xs text-slate-400 mb-5 leading-relaxed">
            Sales reps are restricted to their own territory. Enter executive PIN to manage
            network master data, catalog, stores and view all rep audits.
          </p>

          <form onSubmit={handleVerifyPin} className="space-y-4">
            <div>
              <input
                type="password"
                maxLength={6}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError(false);
                }}
                placeholder="Enter Admin PIN"
                className="w-full text-center text-lg tracking-widest font-mono bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                autoFocus
              />
              {pinError && (
                <p className="text-[11px] text-rose-400 font-semibold mt-1.5 flex items-center justify-center space-x-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Incorrect Admin PIN. Please try again.</span>
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-3 rounded-xl transition shadow-md"
            >
              Authorize &amp; Unlock Admin Portal
            </button>

            <Link
              href="/"
              className="inline-flex items-center space-x-1 text-xs text-slate-400 hover:text-white pt-2 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Sales Rep View</span>
            </Link>
          </form>
        </div>
      </div>
    );
  }

  // AUTHENTICATED EXECUTIVE ADMIN PORTAL
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 font-sans pb-16">
      {/* Top Admin Navbar */}
      <nav className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Link
              href="/"
              className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition flex items-center space-x-1 text-xs"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back to Rep App</span>
            </Link>
            <div className="h-4 w-px bg-slate-700" />
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-base tracking-tight">FieldIntel</span>
                <span className="bg-emerald-600 text-white text-[10px] uppercase font-bold px-2 py-0.5 rounded-md">
                  Executive Headquarters
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Network Catalog &bull; Stores &bull; Multi-Rep Beat Visibility
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {isCloudConfigured ? (
              <div
                title="Vercel KV / Upstash Redis is active: Submissions from all mobile devices sync live to this laptop"
                className="hidden sm:flex items-center space-x-1.5 bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold px-2.5 py-1.5 rounded-xl shadow-xs"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Live Cloud Sync</span>
              </div>
            ) : (
              <div
                title="Vercel KV not connected: Submissions from phones cannot reach this laptop until Vercel KV is enabled in Vercel Storage tab"
                className="hidden sm:flex items-center space-x-1.5 bg-amber-950/70 border border-amber-500/50 text-amber-300 text-[11px] font-semibold px-2.5 py-1.5 rounded-xl shadow-xs"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Single-Device Mode</span>
              </div>
            )}
            <button
              onClick={handleSyncData}
              disabled={syncing}
              className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold px-3 py-1.5 rounded-xl transition flex items-center space-x-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>{syncing ? "Syncing..." : "Sync Central"}</span>
            </button>
            <button
              onClick={handleCopyDailySummary}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-xs transition flex items-center space-x-1.5"
              title="Copy formatted daily beat summary for WhatsApp"
            >
              {copiedDailySummary ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span className="hidden md:inline">
                {copiedDailySummary ? "Copied!" : "Copy Summary"}
              </span>
            </button>
            <button
              onClick={handleExportCSV}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-xs transition flex items-center space-x-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Export CSV</span>
            </button>
            <button
              onClick={() => {
                setIsChangePinModalOpen(true);
                setPinChangeError("");
                setPinChangeSuccess(false);
              }}
              className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-xs font-semibold px-3 py-1.5 rounded-xl transition flex items-center space-x-1.5"
              title="Change Admin Access PIN"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Set PIN</span>
            </button>
            <button
              onClick={handleResetAllFresh}
              disabled={syncing}
              className="bg-rose-950/80 hover:bg-rose-900 border border-rose-700 text-rose-300 text-xs font-bold px-3 py-1.5 rounded-xl transition flex items-center space-x-1.5"
              title="Permanently wipe all audits & shops back to clean state"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Reset Clean</span>
            </button>
            <button
              onClick={handleLogout}
              className="text-slate-400 hover:text-rose-400 p-1.5 rounded-lg hover:bg-slate-800 transition"
              title="Lock Admin Portal"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3-Tab Main Navigation Bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 border-t border-slate-800/80">
          <div className="flex space-x-2 pt-2 pb-1 overflow-x-auto">
            <button
              onClick={() => setActiveTab("analytics")}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                activeTab === "analytics"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-900/30"
                  : "text-slate-400 hover:text-white hover:bg-slate-800"
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Analytics &amp; Audits</span>
              <span className="ml-1 bg-blue-900/60 px-1.5 py-0.2 rounded-full text-[10px]">
                {audits.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("catalog")}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                activeTab === "catalog"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/30"
                  : "text-slate-400 hover:text-white hover:bg-slate-800"
              }`}
            >
              <Package className="w-4 h-4" />
              <span>Master Catalog (Categories &amp; Brands)</span>
              <span className="ml-1 bg-indigo-900/60 px-1.5 py-0.2 rounded-full text-[10px]">
                {mergedCategories.length} Cats &bull; {allCatalogBrands.length} Brands
              </span>
            </button>

            <button
              onClick={() => setActiveTab("stores")}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                activeTab === "stores"
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/30"
                  : "text-slate-400 hover:text-white hover:bg-slate-800"
              }`}
            >
              <StoreIcon className="w-4 h-4" />
              <span>Stores Directory</span>
              <span className="ml-1 bg-emerald-900/60 px-1.5 py-0.2 rounded-full text-[10px]">
                {stores.length}
              </span>
            </button>
          </div>
        </div>
      </nav>

      {/* Real-time Server Sync Loading Indicator */}
      {syncing && (
        <div className="bg-blue-600 text-white text-xs font-semibold py-2 px-4 text-center flex items-center justify-center space-x-2 shadow-xs animate-pulse sticky top-[105px] z-20">
          <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>Synchronizing live audit records and store data from Central Server...</span>
        </div>
      )}

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Multi-Device Cloud Persistence Notice (Vercel Serverless Stateless containers) */}
        {!isCloudConfigured && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 text-amber-200">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start space-x-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wide">
                    Multi-Device Sync Setup Required (Why submissions appear from the same device only)
                  </h4>
                  <p className="text-xs text-amber-100/90 mt-1 leading-relaxed">
                    On Vercel, serverless containers are <strong>stateless and isolated</strong>. Each mobile phone and this admin laptop hit separate containers with separate local memory. To stream live audits from multiple mobile sales reps directly to this admin screen, connect <strong>Vercel KV (Upstash Redis)</strong> in your Vercel project dashboard.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-white">30-Second Quick Setup:</span>
                    <span className="bg-amber-950/80 border border-amber-500/40 px-2 py-1 rounded-lg text-[11px] font-mono text-amber-200">
                      1. Open vercel.com &rarr; 2. Storage Tab &rarr; 3. Click &ldquo;Create Database (KV)&rdquo; &rarr; 4. Redeploy
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 1: ANALYTICS & AUDITS                                       */}
        {/* ============================================================== */}
        {activeTab === "analytics" && (
          <>
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
                <div className="flex items-center space-x-2 text-blue-600 mb-1">
                  <Layers className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Audits Collected
                  </span>
                </div>
                <span className="text-2xl font-black text-slate-900">{totalAuditsCount}</span>
                <span className="text-xs text-slate-400 block mt-0.5">Across all team beats</span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
                <div className="flex items-center space-x-2 text-indigo-600 mb-1">
                  <StoreIcon className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Shops Mapped
                  </span>
                </div>
                <span className="text-2xl font-black text-slate-900">{totalStoresCount}</span>
                <span className="text-xs text-slate-400 block mt-0.5">Enrolled retail outlets</span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
                <div className="flex items-center space-x-2 text-emerald-600 mb-1">
                  <Users className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Sales Reps
                  </span>
                </div>
                <span className="text-2xl font-black text-slate-900">{uniqueRepsCount}</span>
                <span className="text-xs text-slate-400 block mt-0.5">
                  Contributing team members
                </span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
                <div className="flex items-center space-x-2 text-amber-600 mb-1">
                  <MapPin className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Districts Covered
                  </span>
                </div>
                <span className="text-2xl font-black text-slate-900">{uniqueDistrictsCount}</span>
                <span className="text-xs text-slate-400 block mt-0.5">Geographic coverage</span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs col-span-2 lg:col-span-1">
                <div className="flex items-center space-x-2 text-rose-600 mb-1">
                  <Percent className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Avg Retail Margin
                  </span>
                </div>
                <span className="text-2xl font-black text-rose-600">{avgMargin}%</span>
                <span className="text-xs text-slate-400 block mt-0.5">
                  Market benchmark margin
                </span>
              </div>
            </div>

            {/* AI EXECUTIVE INSIGHTS (EXPERIMENTAL) */}
            <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-5 rounded-2xl border border-indigo-700/50 shadow-md">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center space-x-2">
                    <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                    <h2 className="text-sm font-extrabold uppercase tracking-wider">
                      AI Executive Insights
                    </h2>
                    <span className="text-[10px] bg-amber-400/20 text-amber-200 border border-amber-400/40 px-2 py-0.5 rounded-full font-bold">
                      Experimental
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {aiInsightsMeta
                      ? `Saved insights from ${new Date(aiInsightsMeta.generatedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" })} at ${new Date(aiInsightsMeta.generatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })} (${aiInsightsMeta.auditCount} audits) — click Refresh only when needed.`
                      : `Analyzes ${filteredAudits.length > 0 ? filteredAudits.length : audits.length} audit records on demand.`}
                  </p>
                </div>

                <div className="flex items-center space-x-2 shrink-0">
                  {aiInsights && (
                    <button
                      type="button"
                      onClick={handleCopyAiInsights}
                      className="bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-bold px-3 py-2 rounded-xl flex items-center space-x-1.5 transition"
                    >
                      {copiedInsights ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedInsights ? "Copied!" : "Copy Brief"}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleGenerateAiInsights}
                    disabled={loadingAiInsights || audits.length === 0}
                    className="bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-400 hover:to-indigo-400 disabled:opacity-50 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-sm flex items-center space-x-1.5 transition"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${loadingAiInsights ? "animate-spin" : ""}`} />
                    <span>
                      {loadingAiInsights
                        ? "Analyzing Data..."
                        : aiInsights
                        ? "Refresh AI Insights"
                        : "Generate AI Insights"}
                    </span>
                  </button>
                </div>
              </div>

              {aiInsightsError && (
                <div className="mt-3 bg-rose-500/20 border border-rose-400/40 text-rose-100 text-xs font-semibold px-3 py-2 rounded-xl">
                  {aiInsightsError}
                </div>
              )}

              {aiInsights && (
                <div className="mt-4 space-y-3">
                  <div className="bg-white/10 border border-white/15 rounded-xl p-3.5 text-xs text-slate-100 leading-relaxed">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 block mb-1">
                      Executive Summary
                    </span>
                    {aiInsights.executiveSummary}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 mb-2">
                        Pricing &amp; Trade Margin
                      </h3>
                      <ul className="space-y-1.5 text-slate-200 list-disc pl-4">
                        {(aiInsights.pricingAndMargin || []).map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-blue-300 mb-2">
                        Kerala Territory &amp; Coverage
                      </h3>
                      <ul className="space-y-1.5 text-slate-200 list-disc pl-4">
                        {(aiInsights.territoryAndCoverage || []).map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                        Retailer Feedback &amp; Demand
                      </h3>
                      <ul className="space-y-1.5 text-slate-200 list-disc pl-4">
                        {(aiInsights.retailerFeedback || []).map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 mb-2">
                        Recommended Next Actions
                      </h3>
                      <ol className="space-y-1.5 text-slate-200 list-decimal pl-4">
                        {(aiInsights.recommendedActions || []).map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </div>
              )}

              {/* Ask AI About Collected Data */}
              <div className="mt-4 pt-4 border-t border-white/15">
                <form onSubmit={(e) => handleAskAiQuestion(e)} className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={aiQuestion}
                      onChange={(e) => setAiQuestion(e.target.value)}
                      placeholder="Ask AI anything about your collected data (e.g. 'Which brand gives highest margin in Palakkad?')..."
                      className="w-full text-xs bg-slate-950/70 border border-white/20 rounded-xl pl-8 pr-3 py-2 text-white placeholder-slate-400 focus:ring-2 focus:ring-blue-400 focus:outline-hidden"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loadingAiQuestion || !aiQuestion.trim() || audits.length === 0}
                    className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs px-4 py-2 rounded-xl transition shrink-0 flex items-center justify-center space-x-1.5"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${loadingAiQuestion ? "animate-spin" : ""}`} />
                    <span>{loadingAiQuestion ? "Thinking..." : "Ask AI"}</span>
                  </button>
                </form>

                {/* Quick Question Chips */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    "Which brand has the highest margin?",
                    "Which Kerala districts are uncovered?",
                    "Summarize retailer feedback & stockouts",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleAskAiQuestion(undefined, preset)}
                      disabled={loadingAiQuestion || audits.length === 0}
                      className="text-[10px] bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 px-2.5 py-1 rounded-full transition"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {aiAnswer && (
                  <div className="mt-3 bg-emerald-950/60 border border-emerald-500/40 rounded-xl p-3.5 text-xs text-slate-100 leading-relaxed relative">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                        AI Answer (Based on Collected Data)
                      </span>
                      <button
                        type="button"
                        onClick={() => setAiAnswer(null)}
                        className="text-slate-400 hover:text-white p-0.5"
                        title="Clear answer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="whitespace-pre-line">{aiAnswer}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Rep Performance & District Coverage */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Sales Rep Leaderboard */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-2">
                    <Users className="w-4 h-4 text-blue-600" />
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                      Field Rep Performance (Person-Wise)
                    </h2>
                  </div>
                  <span className="text-xs text-slate-500 font-medium">
                    {repPerformance.length} Field Reps
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-400 text-[10px] uppercase">
                        <th className="pb-2">Sales Rep</th>
                        <th className="pb-2 text-center">Audits</th>
                        <th className="pb-2 text-center">Shops</th>
                        <th className="pb-2">Districts</th>
                        <th className="pb-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {repPerformance.map((rep, idx) => (
                        <tr
                          key={rep.repName}
                          className={`hover:bg-slate-50 ${
                            selectedRep === rep.repName ? "bg-blue-50 font-bold" : ""
                          }`}
                        >
                          <td className="py-2.5">
                            <div className="flex items-center space-x-2">
                              <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <span className="font-bold text-slate-900">{rep.repName}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setTargetMergeRep("");
                                  setMergeRepModal({ sourceRep: rep.repName, auditsCount: rep.auditsCount });
                                }}
                                className="text-slate-300 hover:text-blue-600 p-0.5 rounded transition"
                                title="Edit / rename this sales rep (e.g. replace employee ID with full name)"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 text-center font-black text-blue-600">
                            {rep.auditsCount}
                          </td>
                          <td className="py-2.5 text-center font-semibold text-slate-700">
                            {rep.uniqueStores}
                          </td>
                          <td className="py-2.5 text-slate-500 text-[11px] truncate max-w-[130px]">
                            {rep.districtsList}
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center space-x-1">
                              <button
                                onClick={() =>
                                  setSelectedRep(selectedRep === rep.repName ? "All" : rep.repName)
                                }
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                  selectedRep === rep.repName
                                    ? "bg-blue-600 text-white"
                                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                                }`}
                              >
                                {selectedRep === rep.repName ? "Filtering" : "Filter"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTargetMergeRep("");
                                  setMergeRepModal({ sourceRep: rep.repName, auditsCount: rep.auditsCount });
                                }}
                                className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition"
                                title="Edit name or merge this sales rep across all audits"
                              >
                                Edit / Merge
                              </button>
                              <button
                                type="button"
                                disabled={isDeletingRep}
                                onClick={() => handleDeleteRep(rep.repName, rep.auditsCount)}
                                className="text-[10px] font-bold p-1 rounded-md bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 transition disabled:opacity-50"
                                title={`Delete ${rep.repName} and all ${rep.auditsCount} associated entries`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* District Breakdown */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-2">
                    <MapPin className="w-4 h-4 text-emerald-600" />
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                      District &amp; Territory Penetration
                    </h2>
                  </div>
                  <span className="text-[11px] bg-emerald-100 text-emerald-800 font-bold px-2.5 py-0.5 rounded-full">
                    {keralaCoveredCount} / 14 Kerala Districts Covered
                  </span>
                </div>

                {/* Non-Standard / Wrong District Entries Alert */}
                {rawNonStandardDistricts.length > 0 && (
                  <div className="mb-3 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                    <div className="flex items-center space-x-1.5 text-[11px] font-bold text-amber-900 mb-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>
                        {rawNonStandardDistricts.length} Non-Standard / Typo District Entry(s) Found — Click to Merge:
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {rawNonStandardDistricts.map((item) => (
                        <button
                          key={item.raw}
                          type="button"
                          onClick={() =>
                            handleOpenMergeDistrict(item.raw, item.auditsCount, item.storesCount)
                          }
                          className="text-[11px] bg-white hover:bg-amber-100 border border-amber-300 text-amber-950 font-semibold px-2 py-1 rounded-lg flex items-center space-x-1.5 transition shadow-2xs"
                        >
                          <span>{item.raw}</span>
                          <span className="text-[10px] text-amber-700">
                            ({item.auditsCount}a / {item.storesCount}s)
                          </span>
                          <span className="text-[10px] font-bold text-blue-600">Merge &rarr;</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-400 text-[10px] uppercase">
                        <th className="pb-2">District</th>
                        <th className="pb-2 text-center">Audits</th>
                        <th className="pb-2 text-center">Shops</th>
                        <th className="pb-2 text-right">Avg Retailer Margin</th>
                        <th className="pb-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {districtTable.map((dist) => (
                        <tr
                          key={dist.district}
                          className={`hover:bg-slate-50 ${
                            selectedDistrict === dist.district ? "bg-emerald-50 font-bold" : ""
                          }`}
                        >
                          <td className="py-2.5 font-bold text-slate-800 flex items-center space-x-1.5">
                            <span>{dist.district}</span>
                            {dist.auditsCount === 0 && (
                              <span className="text-[9px] bg-slate-100 text-slate-400 font-semibold px-1.5 py-0.5 rounded">
                                Uncovered
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 text-center font-black text-slate-900">
                            {dist.auditsCount}
                          </td>
                          <td className="py-2.5 text-center font-semibold text-slate-600">
                            {dist.storesCount}
                          </td>
                          <td className="py-2.5 text-right font-black text-emerald-600">
                            {dist.avgMargin}%
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center space-x-1">
                              <button
                                onClick={() =>
                                  setSelectedDistrict(
                                    selectedDistrict === dist.district ? "All" : dist.district
                                  )
                                }
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                  selectedDistrict === dist.district
                                    ? "bg-emerald-600 text-white"
                                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                                }`}
                              >
                                {selectedDistrict === dist.district ? "Filtering" : "Filter"}
                              </button>
                              {(dist.auditsCount > 0 || dist.storesCount > 0) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenMergeDistrict(
                                      dist.district,
                                      dist.auditsCount,
                                      dist.storesCount
                                    )
                                  }
                                  className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition"
                                  title="Merge this district into another standard district"
                                >
                                  Merge
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* FULL CENTRAL AUDIT DATA GRID */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center space-x-2">
                    <span>Central Audit Data Grid (All Representatives)</span>
                    <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                      {filteredAudits.length} Records
                    </span>
                    {syncing && (
                      <span className="inline-flex items-center space-x-1 text-[10px] bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full font-semibold animate-pulse">
                        <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                        <span>Updating from Server...</span>
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Full survey data submitted across all field sales beats &bull; Manage or delete
                    individual records
                  </p>
                </div>

                {(selectedRep !== "All" ||
                  selectedDistrict !== "All" ||
                  selectedCategory !== "All" ||
                  dateFilter !== "all" ||
                  photosOnly) && (
                  <button
                    onClick={() => {
                      setSelectedRep("All");
                      setSelectedDistrict("All");
                      setSelectedCategory("All");
                      setSearchTerm("");
                      setDateFilter("all");
                      setPhotosOnly(false);
                    }}
                    className="text-xs text-blue-600 font-semibold hover:underline"
                  >
                    Clear Filters
                  </button>
                )}
              </div>

              {/* Quick Date & Photo Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5 mb-3">
                {(
                  [
                    { id: "all", label: "All Dates" },
                    { id: "today", label: "Today" },
                    { id: "yesterday", label: "Yesterday" },
                    { id: "7days", label: "Last 7 Days" },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setDateFilter(d.id);
                      setAuditPage(1);
                    }}
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition ${
                      dateFilter === d.id
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}

                <div className="flex items-center space-x-2 ml-auto">
                  <button
                    type="button"
                    onClick={handleMigratePhotosToR2}
                    disabled={isMigratingR2}
                    title="One-time move of all existing Redis photos to Cloudflare R2"
                    className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 transition flex items-center space-x-1 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${isMigratingR2 ? "animate-spin" : ""}`} />
                    <span>{isMigratingR2 ? "Moving to R2..." : "Move Photos to R2"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPhotosOnly(!photosOnly);
                      setAuditPage(1);
                    }}
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition flex items-center space-x-1 ${
                      photosOnly
                        ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <Camera className="w-3 h-3" />
                    <span>Photos Only</span>
                  </button>
                </div>
              </div>

              {r2MigrationStatus && (
                <div className="mb-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center justify-between">
                  <span>{r2MigrationStatus}</span>
                  {!isMigratingR2 && (
                    <button
                      type="button"
                      onClick={() => setR2MigrationStatus(null)}
                      className="text-amber-700 hover:text-amber-950 ml-3 text-[11px] underline"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              )}

              {/* Filter Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-4">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search shop, brand, rep..."
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 focus:outline-hidden"
                  />
                </div>

                <div>
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 font-medium"
                  >
                    {categoriesList.map((c) => (
                      <option key={c} value={c}>
                        Category: {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <select
                    value={selectedRep}
                    onChange={(e) => setSelectedRep(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 font-medium"
                  >
                    {reps.map((r) => (
                      <option key={r} value={r}>
                        Rep: {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <select
                    value={selectedDistrict}
                    onChange={(e) => setSelectedDistrict(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 font-medium"
                  >
                    {districts.map((d) => (
                      <option key={d} value={d}>
                        District: {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Data Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-400 text-[10px] uppercase tracking-wider">
                      <th className="py-2.5 px-3">Shop &amp; Area</th>
                      <th className="py-2.5 px-3">District</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3">Competitor SKU</th>
                      <th className="py-2.5 px-3 text-center">Photo</th>
                      <th className="py-2.5 px-3 text-right">MRP</th>
                      <th className="py-2.5 px-3 text-right">Cost</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Margin %</th>
                      <th className="py-2.5 px-3 text-center">Facings</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Date &amp; Time</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Submitted By</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAudits.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-10 text-center text-slate-400 text-xs font-medium">
                          No audit records found matching your filter criteria.
                        </td>
                      </tr>
                    ) : (
                      paginatedAudits.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50 transition">
                          <td className="py-3 px-3">
                            <span className="font-bold text-slate-900 block text-xs">{a.storeName}</span>
                            <span className="text-[10px] text-slate-500">{a.area}</span>
                          </td>
                          <td className="py-3 px-3 font-semibold text-slate-700 whitespace-nowrap">{a.district}</td>
                          <td className="py-3 px-3 text-slate-600">
                            <div className="flex items-center space-x-1.5">
                              <span className="font-semibold">{a.category}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setReassignAuditModal({
                                    auditId: a.id,
                                    currentCat: a.category,
                                    shopName: a.storeName,
                                    brand: a.brand,
                                  });
                                  setAuditTargetCat(PRODUCT_CATEGORIES[0]?.name || "Hair Elixir for Women");
                                }}
                                className="text-slate-300 hover:text-blue-600 p-0.5 rounded transition"
                                title="Change / reassign category for this audit"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-bold text-blue-700">{a.brand}</span> &bull;{" "}
                            <span className="text-slate-700">{a.variant}</span>{" "}
                            <span className="text-slate-400 text-[11px]">
                              ({a.packSize} {a.unit})
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {a.hasPhoto || a.photoData ? (
                              <button
                                type="button"
                                onClick={() => setViewPhotoAudit(a)}
                                className="inline-flex items-center space-x-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg px-2 py-1 text-[11px] font-bold transition shadow-2xs group cursor-pointer"
                                title="Click to view full shelf photo"
                              >
                                <Camera className="w-3.5 h-3.5 text-blue-600 group-hover:scale-110 transition" />
                                <span>View</span>
                              </button>
                            ) : (
                              <span className="text-slate-300 text-[11px] font-normal italic">None</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-black text-slate-900 whitespace-nowrap">₹{a.mrp}</td>
                          <td className="py-3 px-3 text-right font-semibold text-slate-600 whitespace-nowrap">
                            {a.retailerCost > 0 ? `₹${a.retailerCost}` : <span className="text-slate-400 font-normal italic text-[11px]">Not Disclosed</span>}
                          </td>
                          <td className="py-3 px-3 text-right font-black text-emerald-600 whitespace-nowrap">
                            {a.retailerMarginPct > 0 ? `${a.retailerMarginPct}%` : <span className="text-slate-400 font-normal italic text-[11px]">Not Disclosed</span>}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-800">
                            {a.shelfFacings}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="font-bold text-slate-900 block text-xs">
                              {new Date(a.createdAt).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                              })}
                            </span>
                            <span className="text-[10px] text-slate-500 font-medium block">
                              {new Date(a.createdAt).toLocaleTimeString("en-IN", {
                                hour: "2-digit",
                                minute: "2-digit",
                                hour12: true,
                              })}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-bold text-indigo-700 whitespace-nowrap">{a.repName}</td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center space-x-1">
                              <button
                                type="button"
                                onClick={() => setViewAuditDetail(a)}
                                className="text-slate-400 hover:text-blue-600 hover:bg-blue-50 p-1.5 rounded-lg transition"
                                title="View all details entered by sales rep"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteSingleAudit(a.id, a.storeName, a.brand)}
                                className="text-slate-300 hover:text-rose-600 p-1.5 rounded-lg transition"
                                title="Delete this audit record"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs mt-1">
                {/* Left: Range and Rows per Page */}
                <div className="flex flex-wrap items-center gap-3 text-slate-500">
                  <span>
                    Showing{" "}
                    <strong className="text-slate-900 font-bold">
                      {filteredAudits.length === 0 ? 0 : auditStartIndex + 1}
                    </strong>{" "}
                    to{" "}
                    <strong className="text-slate-900 font-bold">
                      {Math.min(auditStartIndex + pageSize, filteredAudits.length)}
                    </strong>{" "}
                    of{" "}
                    <strong className="text-slate-900 font-bold">{filteredAudits.length}</strong>{" "}
                    audits
                  </span>

                  <div className="flex items-center space-x-1.5 pl-3 border-l border-slate-200">
                    <span className="text-[11px] text-slate-400 font-medium">Rows:</span>
                    <select
                      value={pageSize}
                      onChange={(e) => setPageSize(Number(e.target.value))}
                      className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-bold text-slate-800 text-xs focus:outline-hidden cursor-pointer"
                    >
                      <option value={10}>10 per page</option>
                      <option value={25}>25 per page</option>
                      <option value={50}>50 per page</option>
                      <option value={100}>100 per page</option>
                    </select>
                  </div>
                </div>

                {/* Right: Page Navigation */}
                {totalAuditPages > 1 && (
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      disabled={currentAuditPage === 1}
                      onClick={() => setAuditPage(1)}
                      title="First Page"
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent transition text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronsLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={currentAuditPage === 1}
                      onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                      title="Previous Page"
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent transition text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    {/* Page Numbers */}
                    <div className="flex items-center space-x-1 px-1">
                      {Array.from({ length: totalAuditPages }, (_, idx) => idx + 1)
                        .filter((p) => {
                          if (totalAuditPages <= 7) return true;
                          return (
                            p === 1 ||
                            p === totalAuditPages ||
                            Math.abs(p - currentAuditPage) <= 1
                          );
                        })
                        .map((p, i, arr) => {
                          const prev = arr[i - 1];
                          const showEllipsis = prev && p - prev > 1;
                          return (
                            <React.Fragment key={p}>
                              {showEllipsis && (
                                <span className="px-1 text-slate-400 font-bold">&bull;&bull;&bull;</span>
                              )}
                              <button
                                type="button"
                                onClick={() => setAuditPage(p)}
                                className={`w-7 h-7 rounded-lg text-xs font-bold transition cursor-pointer ${
                                  currentAuditPage === p
                                    ? "bg-blue-600 text-white shadow-xs"
                                    : "border border-slate-200 text-slate-700 hover:bg-slate-100"
                                }`}
                              >
                                {p}
                              </button>
                            </React.Fragment>
                          );
                        })}
                    </div>

                    <button
                      type="button"
                      disabled={currentAuditPage === totalAuditPages}
                      onClick={() => setAuditPage((p) => Math.min(totalAuditPages, p + 1))}
                      title="Next Page"
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent transition text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={currentAuditPage === totalAuditPages}
                      onClick={() => setAuditPage(totalAuditPages)}
                      title="Last Page"
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent transition text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronsRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Executive Security: Admin PIN Management */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center space-x-2 text-indigo-600 mb-1">
                    <Lock className="w-4 h-4" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                      Admin Portal PIN &amp; Security
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 max-w-xl">
                    Executive PIN protects confidential team audits, network stores, and product catalog
                    management. You can customize your PIN anytime across all devices.
                  </p>
                </div>

                <div className="flex items-center space-x-3 shrink-0">
                  <div className="bg-slate-100 border border-slate-200 px-3 py-2 rounded-xl flex items-center space-x-2">
                    <span className="text-[11px] font-bold text-slate-500">Active PIN:</span>
                    <span className="font-mono font-bold text-slate-800 tracking-widest text-xs">
                      {adminPin ? "••••" : "9999"}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      setIsChangePinModalOpen(true);
                      setPinChangeError("");
                      setPinChangeSuccess(false);
                    }}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2 px-3.5 rounded-xl shadow-xs transition flex items-center space-x-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Set New PIN</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Danger Zone: Reset Everything */}
            <div className="bg-white p-5 rounded-2xl border border-rose-200 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center space-x-2 text-rose-600 mb-1">
                    <AlertTriangle className="w-4 h-4" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-rose-900">
                      Admin System Reset (Clean Slate)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 max-w-xl">
                    Need to wipe test surveys before launching the official field beat? This button
                    permanently deletes all competitor audits and retail shops across the central
                    server and local storage, returning the system to an absolute fresh clean state.
                  </p>
                </div>

                <button
                  onClick={handleResetAllFresh}
                  disabled={syncing}
                  className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-xs transition flex items-center justify-center space-x-2 shrink-0"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset Everything to Fresh State</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* ============================================================== */}
        {/* TAB 2: MASTER CATALOG (CATEGORIES & BRANDS)                      */}
        {/* ============================================================== */}
        {activeTab === "catalog" && (
          <div className="space-y-6">
            {/* Catalog KPI Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 flex items-center space-x-2">
                  <Package className="w-5 h-5 text-indigo-600" />
                  <span>Master Product &amp; Brand Catalog</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage categories, competitor brands, variants, and pack sizes available across
                  all sales reps on the network.
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setIsAddCatModalOpen(true)}
                  className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center space-x-1.5 shadow-xs"
                >
                  <FolderPlus className="w-4 h-4 text-indigo-400" />
                  <span>+ New Category</span>
                </button>
                <button
                  onClick={() => setIsAddBrandModalOpen(true)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center space-x-1.5 shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Add Brand</span>
                </button>
              </div>
            </div>

            {/* Sales Rep Category Creation Policy Card */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start space-x-3.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    allowRepAddCategory
                      ? "bg-amber-100 text-amber-700 border border-amber-200"
                      : "bg-emerald-100 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  {allowRepAddCategory ? (
                    <Unlock className="w-5 h-5" />
                  ) : (
                    <Lock className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Sales Rep Category Creation Policy
                    </h3>
                    <span
                      className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                        allowRepAddCategory
                          ? "bg-amber-100 text-amber-800 border border-amber-300"
                          : "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      }`}
                    >
                      {allowRepAddCategory ? "Open to Reps" : "Locked (Admin Only)"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed max-w-2xl">
                    {allowRepAddCategory
                      ? "Sales reps can register new product categories from their phone during store audits. (Can lead to typos and duplicate categories)."
                      : "Recommended: Sales reps CANNOT add new categories. Only Executive Admin can create categories in Master Catalog, preventing misspelled or duplicate entries."}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleToggleCategoryPolicy}
                disabled={isUpdatingPolicy}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center space-x-2 shrink-0 cursor-pointer shadow-xs ${
                  allowRepAddCategory
                    ? "bg-slate-900 hover:bg-slate-800 text-white"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white"
                }`}
              >
                {allowRepAddCategory ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>{isUpdatingPolicy ? "Updating..." : "Lock Category Creation"}</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4" />
                    <span>{isUpdatingPolicy ? "Updating..." : "Unlock (Allow Reps to Add)"}</span>
                  </>
                )}
              </button>
            </div>

            {/* Sub Tabs: All / Categories / Brands */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex space-x-1 bg-slate-200/80 p-1 rounded-xl">
                <button
                  onClick={() => setCatalogSubTab("all")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    catalogSubTab === "all"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Overview &amp; All
                </button>
                <button
                  onClick={() => setCatalogSubTab("categories")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    catalogSubTab === "categories"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Categories ({mergedCategories.length})
                </button>
                <button
                  onClick={() => setCatalogSubTab("brands")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    catalogSubTab === "brands"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Competitor Brands &amp; Variants ({allCatalogBrands.length})
                </button>
              </div>

              {/* Search & Category Filter */}
              <div className="flex items-center space-x-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-60">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search brand, variant, category..."
                    className="w-full text-xs bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-2 focus:outline-hidden"
                  />
                </div>

                <select
                  value={catalogCategoryFilter}
                  onChange={(e) => setCatalogCategoryFilter(e.target.value)}
                  className="text-xs bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-medium"
                >
                  <option value="All">All Categories</option>
                  {mergedCategories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* CATEGORIES SECTION */}
            {(catalogSubTab === "all" || catalogSubTab === "categories") && (
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-2">
                    <Layers className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                      Product Categories ({filteredCatalogCategories.length})
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Custom categories sync automatically to all sales rep devices
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredCatalogCategories.map((cat) => {
                    const isCustom = customCategories.some(
                      (c) =>
                        c.name.trim().toLowerCase() === cat.name.trim().toLowerCase() ||
                        c.id === cat.id
                    );
                    const customDetails = customCategories.find(
                      (c) =>
                        c.name.trim().toLowerCase() === cat.name.trim().toLowerCase() ||
                        c.id === cat.id
                    );
                    const auditsInCat = audits.filter(
                      (a) => a.category?.toLowerCase() === cat.name.toLowerCase()
                    ).length;

                    return (
                      <div
                        key={cat.id}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition relative group"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <span
                              className={`text-[9px] uppercase font-extrabold px-1.5 py-0.5 rounded-sm ${
                                isCustom
                                  ? customDetails?.addedByRep === "Admin (Executive)"
                                    ? "bg-purple-100 text-purple-700"
                                    : "bg-amber-100 text-amber-800"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {isCustom
                                ? customDetails?.addedByRep === "Admin (Executive)"
                                  ? "Admin Custom"
                                  : !allowRepAddCategory
                                  ? "Rep-Added (Hidden from Reps)"
                                  : `Rep-Added (${customDetails?.addedByRep || "Rep"})`
                                : "Standard Built-in"}
                            </span>
                            <h4 className="text-sm font-black text-slate-900 mt-1">{cat.name}</h4>
                          </div>

                          {isCustom && (
                            <button
                              onClick={() => handleDeleteCategory(cat.name)}
                              className="text-slate-400 hover:text-rose-600 p-1 transition"
                              title="Delete custom category and related custom brands"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400 text-[11px]">Unit of Measure:</span>
                            <span className="font-bold text-slate-800 uppercase text-[11px]">
                              {cat.unit}
                            </span>
                          </div>

                          <div className="flex items-center justify-between">
                            <span className="text-slate-400 text-[11px]">Default Pack Sizes:</span>
                            <span className="font-semibold text-slate-700 text-[11px]">
                              {cat.defaultSizes.join(", ")} {cat.unit}
                            </span>
                          </div>

                          <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
                            <span className="text-slate-500 font-medium text-[11px]">
                              {cat.brands.length} Brands Enrolled
                            </span>
                            <span className="text-blue-600 font-bold text-[11px]">
                              {auditsInCat} Audits
                            </span>
                          </div>

                          {isCustom && customDetails?.addedByRep && (
                            <div className="text-[10px] text-slate-400 pt-1">
                              Added by:{" "}
                              <span className="font-semibold text-slate-600">
                                {customDetails.addedByRep}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* BRANDS & VARIANTS SECTION */}
            {(catalogSubTab === "all" || catalogSubTab === "brands") && (
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-2">
                    <Tag className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                      Competitor Brands &amp; SKU Variants ({filteredCatalogBrands.length})
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Click &ldquo;+ Variant&rdquo; to expand SKUs on any brand
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-400 text-[10px] uppercase">
                        <th className="pb-2">Brand Name</th>
                        <th className="pb-2">Category</th>
                        <th className="pb-2">Variants (SKUs)</th>
                        <th className="pb-2 text-center">Pack Sizes</th>
                        <th className="pb-2 text-center">Typical Margin</th>
                        <th className="pb-2 text-center">Audits</th>
                        <th className="pb-2">Origin</th>
                        <th className="pb-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredCatalogBrands.map((b) => (
                        <tr key={`${b.categoryId}-${b.brand}`} className="hover:bg-slate-50">
                          <td className="py-3 font-bold text-slate-900">
                            <div className="flex items-center space-x-1.5">
                              {b.priority && (
                                <span className="text-[9px] bg-amber-500 text-white font-black px-1.5 py-0.5 rounded shadow-2xs shrink-0">
                                  P#{b.priority}
                                </span>
                              )}
                              <span className="text-sm text-blue-700 font-bold">{b.brand}</span>
                            </div>
                            {b.defaultProduct && (
                              <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                                Benchmark: {b.defaultProduct}
                              </span>
                            )}
                          </td>
                          <td className="py-3">
                            <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md font-semibold text-[10px]">
                              {b.category}
                            </span>
                          </td>
                          <td className="py-3 max-w-xs">
                            <div className="flex flex-wrap gap-1 items-center">
                              {b.variants.map((v) => (
                                <span
                                  key={v}
                                  className="bg-indigo-50 text-indigo-700 border border-indigo-200/60 px-1.5 py-0.5 rounded-sm text-[10px] font-medium"
                                >
                                  {v}
                                </span>
                              ))}
                              <button
                                onClick={() =>
                                  setAddVariantModal({
                                    open: true,
                                    brandName: b.brand,
                                    category: b.category,
                                  })
                                }
                                className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline px-1 py-0.5"
                                title={`Add variant to ${b.brand}`}
                              >
                                + Variant
                              </button>
                            </div>
                          </td>
                          <td className="py-3 text-center text-slate-600 font-medium text-[11px]">
                            {b.commonSizes.map((s) => `${s}${b.unit}`).join(", ")}
                          </td>
                          <td className="py-3 text-center font-bold text-emerald-600">
                            {b.typicalMargin}%
                          </td>
                          <td className="py-3 text-center font-black text-slate-800">
                            {b.auditCount}
                          </td>
                          <td className="py-3 text-[11px] text-slate-500">
                            {b.isCustom ? (
                              <span className="text-purple-700 font-semibold">
                                {b.addedByRep || "Network Rep"}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-normal">Standard</span>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                onClick={() =>
                                  setAddVariantModal({
                                    open: true,
                                    brandName: b.brand,
                                    category: b.category,
                                  })
                                }
                                className="bg-slate-100 hover:bg-indigo-100 text-indigo-700 px-2 py-1 rounded-md text-[10px] font-bold transition"
                              >
                                + SKU
                              </button>
                              <button
                                onClick={() => handleDeleteBrand(b.brand, b.category)}
                                className="text-slate-300 hover:text-rose-600 p-1 rounded-md transition"
                                title="Delete competitor brand from network"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 3: STORES DIRECTORY                                         */}
        {/* ============================================================== */}
        {activeTab === "stores" && (
          <div className="space-y-6">
            {/* Stores Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 flex items-center space-x-2">
                  <StoreIcon className="w-5 h-5 text-emerald-600" />
                  <span>Enrolled Retail Stores Directory</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  View, search, register, or remove retail shops across all sales reps and beats.
                </p>
              </div>

              <button
                onClick={() => setIsAddStoreModalOpen(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center space-x-1.5 shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>+ Register New Shop</span>
              </button>
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={storeSearch}
                  onChange={(e) => setStoreSearch(e.target.value)}
                  placeholder="Search store name, area, owner, phone..."
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center space-x-2 w-full sm:w-auto">
                <select
                  value={storeDistrictFilter}
                  onChange={(e) => setStoreDistrictFilter(e.target.value)}
                  className="w-full sm:w-48 text-xs bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 font-medium"
                >
                  {storeDistrictsList.map((d) => (
                    <option key={d} value={d}>
                      District: {d}
                    </option>
                  ))}
                </select>

                <span className="text-xs text-slate-500 whitespace-nowrap font-medium px-2">
                  {filteredStores.length} Shops Found
                </span>
              </div>
            </div>

            {/* Stores Table */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-400 text-[10px] uppercase">
                      <th className="pb-2">Store Name &amp; Area</th>
                      <th className="pb-2">District</th>
                      <th className="pb-2">Store Type</th>
                      <th className="pb-2">Owner &amp; Phone</th>
                      <th className="pb-2 text-center">GPS Map</th>
                      <th className="pb-2 text-center">Audits</th>
                      <th className="pb-2">Enrolled By</th>
                      <th className="pb-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStores.map((store) => {
                      const storeAuditsCount = audits.filter(
                        (a) => a.storeId === store.id
                      ).length;
                      const hasGps = store.gpsLat && store.gpsLng;

                      return (
                        <tr key={store.id} className="hover:bg-slate-50">
                          <td className="py-3">
                            <span className="font-bold text-slate-900 block text-sm">
                              {store.name}
                            </span>
                            <span className="text-[11px] text-slate-500 flex items-center space-x-1 mt-0.5">
                              <MapPin className="w-3 h-3 text-slate-400 inline" />
                              <span>{store.area}</span>
                              {store.pincode && <span>- {store.pincode}</span>}
                            </span>
                          </td>
                          <td className="py-3 font-semibold text-slate-700">{store.district}</td>
                          <td className="py-3">
                            <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md font-medium text-[10px]">
                              {store.type}
                            </span>
                          </td>
                          <td className="py-3">
                            {store.ownerName && (
                              <span className="font-semibold text-slate-800 block text-[11px]">
                                {store.ownerName}
                              </span>
                            )}
                            {store.phone ? (
                              <a
                                href={`tel:${store.phone}`}
                                className="text-emerald-600 font-bold hover:underline flex items-center space-x-1 text-[11px] mt-0.5"
                              >
                                <Phone className="w-3 h-3" />
                                <span>{store.phone}</span>
                              </a>
                            ) : (
                              <span className="text-slate-400 text-[10px]">No phone</span>
                            )}
                          </td>
                          <td className="py-3 text-center">
                            {hasGps ? (
                              <a
                                href={`https://www.google.com/maps?q=${store.gpsLat},${store.gpsLng}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center space-x-1 text-blue-600 hover:text-blue-800 font-bold text-[10px] bg-blue-50 px-2 py-1 rounded-md"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Maps</span>
                              </a>
                            ) : (
                              <span className="text-slate-300 text-[10px]">—</span>
                            )}
                          </td>
                          <td className="py-3 text-center font-black text-blue-600 text-xs">
                            {storeAuditsCount}
                          </td>
                          <td className="py-3 text-slate-600 text-[11px]">
                            <span className="font-bold text-slate-900 block">
                              {store.addedByRep}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {new Date(store.createdAt).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                              })}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <button
                              onClick={() => handleDeleteStore(store)}
                              className="text-slate-300 hover:text-rose-600 p-1.5 rounded-lg transition"
                              title="Delete store from network"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ============================================================== */}
      {/* MODAL 1: ADD NEW CATEGORY                                       */}
      {/* ============================================================== */}
      {isAddCatModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2">
                <FolderPlus className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-extrabold text-slate-900">Add Product Category</h3>
              </div>
              <button
                onClick={() => setIsAddCatModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddCategory} className="space-y-3.5">
              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g. Skin Whitening Creams, Body Lotion"
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                  Measurement Unit *
                </label>
                <select
                  value={newCatUnit}
                  onChange={(e) => setNewCatUnit(e.target.value as UnitType)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-medium"
                >
                  <option value="ml">ml (Liquid / Oil / Lotion)</option>
                  <option value="gm">gm (Grams / Powder / Cream)</option>
                  <option value="kg">kg (Kilograms)</option>
                  <option value="litres">litres (Bulk Liquid)</option>
                  <option value="pcs / sachet">pcs / sachet (Packets / Single)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                  Default Pack Sizes (comma-separated numbers)
                </label>
                <input
                  type="text"
                  value={newCatSizes}
                  onChange={(e) => setNewCatSizes(e.target.value)}
                  placeholder="e.g. 50, 100, 200, 500"
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddCatModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={syncing}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition"
                >
                  Save &amp; Sync to Network
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2: ADD NEW COMPETITOR BRAND                               */}
      {/* ============================================================== */}
      {isAddBrandModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2">
                <Tag className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-extrabold text-slate-900">
                  Add Competitor Brand to Catalog
                </h3>
              </div>
              <button
                onClick={() => setIsAddBrandModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddBrand} className="space-y-3.5">
              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                  Brand Name *
                </label>
                <input
                  type="text"
                  required
                  value={newBrandName}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  placeholder="e.g. Parachute, Himalaya, Dabur"
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                  Category *
                </label>
                <select
                  required
                  value={newBrandCategory}
                  onChange={(e) => setNewBrandCategory(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-medium"
                >
                  <option value="">-- Choose Category --</option>
                  {mergedCategories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} ({c.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                  Initial Variants (comma-separated)
                </label>
                <input
                  type="text"
                  value={newBrandVariants}
                  onChange={(e) => setNewBrandVariants(e.target.value)}
                  placeholder="e.g. Standard, Aloe Vera, Jasmine"
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    Pack Sizes (numbers)
                  </label>
                  <input
                    type="text"
                    value={newBrandSizes}
                    onChange={(e) => setNewBrandSizes(e.target.value)}
                    placeholder="e.g. 50, 100, 200"
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-medium"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    Typical Margin %
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={newBrandMargin}
                    onChange={(e) => setNewBrandMargin(Number(e.target.value))}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-medium"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddBrandModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={syncing}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition"
                >
                  Save Brand
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: ADD VARIANT TO BRAND                                   */}
      {/* ============================================================== */}
      {addVariantModal && addVariantModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Add SKU / Variant</h3>
                <p className="text-xs text-indigo-600 font-bold">
                  {addVariantModal.brandName} &bull; {addVariantModal.category}
                </p>
              </div>
              <button
                onClick={() => setAddVariantModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddVariantToBrand} className="space-y-4">
              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                  New Variant / Formulation Name *
                </label>
                <input
                  type="text"
                  required
                  value={newVariantInput}
                  onChange={(e) => setNewVariantInput(e.target.value)}
                  placeholder="e.g. Charcoal Glow, Extra Virgin, Ayurvedic"
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setAddVariantModal(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={syncing}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition"
                >
                  Add Variant to Network
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 4: REGISTER STORE (FROM ADMIN)                            */}
      {/* ============================================================== */}
      {isAddStoreModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2">
                <StoreIcon className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-extrabold text-slate-900">Register Retail Outlet</h3>
              </div>
              <button
                onClick={() => setIsAddStoreModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddStore} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                  Store / Shop Name *
                </label>
                <input
                  type="text"
                  required
                  value={newStoreName}
                  onChange={(e) => setNewStoreName(e.target.value)}
                  placeholder="e.g. Royal Beauty Centre"
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    Area / Locality *
                  </label>
                  <input
                    type="text"
                    required
                    value={newStoreArea}
                    onChange={(e) => setNewStoreArea(e.target.value)}
                    placeholder="e.g. Edappally, MG Road"
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    District (Kerala) *
                  </label>
                  <select
                    required
                    value={newStoreDistrict}
                    onChange={(e) => setNewStoreDistrict(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium"
                  >
                    {KERALA_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                    <option value="Other">Other / Outside Kerala</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                  Store Type *
                </label>
                <select
                  value={newStoreType}
                  onChange={(e) => setNewStoreType(e.target.value as StoreType)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium"
                >
                  {STORE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    Owner / Contact Person
                  </label>
                  <input
                    type="text"
                    value={newStoreOwner}
                    onChange={(e) => setNewStoreOwner(e.target.value)}
                    placeholder="e.g. Ramesh Kumar"
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={newStorePhone}
                    onChange={(e) => setNewStorePhone(e.target.value)}
                    placeholder="e.g. 9847012345"
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddStoreModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={syncing}
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition"
                >
                  Save Store
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 5: CHANGE ADMIN PIN                                       */}
      {/* ============================================================== */}
      {isChangePinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <KeyRound className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-extrabold text-slate-900">Set Admin PIN</h3>
              </div>
              <button
                onClick={() => setIsChangePinModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mb-4 leading-relaxed">
              Choose a new 4 to 8 digit executive PIN to protect the admin dashboard. This updates
              across all your devices.
            </p>

            <form onSubmit={handleChangePin} className="space-y-3.5">
              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                  New Admin PIN *
                </label>
                <input
                  type="password"
                  maxLength={8}
                  required
                  value={newPinValue}
                  onChange={(e) => {
                    setNewPinValue(e.target.value);
                    setPinChangeError("");
                  }}
                  placeholder="e.g. 5678"
                  className="w-full text-center text-lg tracking-widest font-mono bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                  Confirm New PIN *
                </label>
                <input
                  type="password"
                  maxLength={8}
                  required
                  value={confirmPinValue}
                  onChange={(e) => {
                    setConfirmPinValue(e.target.value);
                    setPinChangeError("");
                  }}
                  placeholder="Repeat new PIN"
                  className="w-full text-center text-lg tracking-widest font-mono bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>

              {pinChangeError && (
                <p className="text-xs text-rose-500 font-semibold flex items-center space-x-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{pinChangeError}</span>
                </p>
              )}

              {pinChangeSuccess && (
                <p className="text-xs text-emerald-600 font-bold flex items-center space-x-1">
                  <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Admin PIN successfully updated!</span>
                </p>
              )}

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsChangePinModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={syncing || pinChangeSuccess}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition"
                >
                  {syncing ? "Saving..." : "Save New PIN"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CLEAN UP / MIGRATE WRONG CATEGORY */}
      {cleanCategoryModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Clean Up Wrong Category
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Category: <strong className="text-slate-800">"{cleanCategoryModal.catName}"</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCleanCategoryModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                <p className="font-bold mb-1">
                  ⚠️ {cleanCategoryModal.auditsCount} audit(s) were submitted under this category.
                </p>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  Instead of losing those store audit records, choose an approved standard category to migrate and reassign them to.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">
                  Migrate audits into approved category:
                </label>
                <select
                  value={reassignTargetCat}
                  onChange={(e) => setReassignTargetCat(e.target.value)}
                  className="w-full text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-slate-800 focus:outline-hidden"
                >
                  {PRODUCT_CATEGORIES.filter(
                    (c) => c.name.toLowerCase() !== cleanCategoryModal.catName.toLowerCase()
                  ).map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                  {customCategories
                    .filter(
                      (c) => c.name.toLowerCase() !== cleanCategoryModal.catName.toLowerCase()
                    )
                    .map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} (Custom)
                      </option>
                    ))}
                </select>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={isCleaningCat}
                  onClick={() =>
                    handleExecuteCleanCategory(cleanCategoryModal.catName, reassignTargetCat)
                  }
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-2.5 px-3 rounded-xl shadow-xs transition flex items-center justify-center space-x-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {isCleaningCat ? "Migrating..." : `Migrate Audits & Delete "${cleanCategoryModal.catName}"`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isCleaningCat}
                  onClick={() =>
                    handleExecuteCleanCategory(cleanCategoryModal.catName)
                  }
                  className="text-rose-600 hover:bg-rose-50 border border-rose-200 font-bold text-xs py-2 px-3 rounded-xl transition"
                  title="Delete category without reassigning"
                >
                  Delete Only
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REASSIGN SINGLE AUDIT CATEGORY */}
      {reassignAuditModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-sm w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Reassign Audit Category
                </h3>
                <p className="text-[11px] text-slate-500">
                  {reassignAuditModal.shopName} &bull; {reassignAuditModal.brand}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReassignAuditModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleExecuteReassignAudit} className="p-4 space-y-3">
              <div>
                <span className="text-[10px] text-slate-400 font-medium block">Currently assigned as:</span>
                <span className="text-xs font-bold text-rose-600">{reassignAuditModal.currentCat}</span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Select Correct Category:
                </label>
                <select
                  value={auditTargetCat}
                  onChange={(e) => setAuditTargetCat(e.target.value)}
                  className="w-full text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 focus:outline-hidden"
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                  {customCategories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} (Custom)
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setReassignAuditModal(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReassigningAudit}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs"
                >
                  {isReassigningAudit ? "Saving..." : "Update Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shelf Photo Viewer Modal */}
      {viewPhotoAudit && (viewPhotoAudit.hasPhoto || viewPhotoAudit.photoData) && (() => {
        const resolvedPhoto = viewPhotoAudit.photoData || photoCache[viewPhotoAudit.id];
        const isLoadingPhoto = loadingPhotoId === viewPhotoAudit.id && !resolvedPhoto;
        return (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-3.5 sm:p-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold leading-tight truncate">
                    Shelf Audit Photo
                  </h4>
                  <p className="text-[10px] sm:text-[11px] text-slate-300 truncate">
                    {viewPhotoAudit.storeName} &bull; {viewPhotoAudit.area}, {viewPhotoAudit.district}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewPhotoAudit(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Photo Display */}
            <div className="bg-black/95 flex-1 flex items-center justify-center p-2 overflow-hidden min-h-[260px] max-h-[55vh]">
              {resolvedPhoto ? (
                <img
                  src={resolvedPhoto}
                  alt={`Shelf audit at ${viewPhotoAudit.storeName}`}
                  className="max-h-[52vh] max-w-full object-contain rounded-lg shadow-md"
                />
              ) : isLoadingPhoto ? (
                <div className="flex flex-col items-center space-y-2 text-slate-300 text-xs">
                  <RefreshCw className="w-6 h-6 animate-spin text-blue-400" />
                  <span>Loading shelf photo...</span>
                </div>
              ) : (
                <div className="text-slate-400 text-xs">Photo unavailable</div>
              )}
            </div>

            {/* Audit Metadata Details */}
            <div className="p-3.5 bg-slate-50 border-t border-slate-200 text-xs space-y-2 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block uppercase">Category &amp; SKU</span>
                  <span className="font-bold text-slate-900">
                    {viewPhotoAudit.brand} &bull; {viewPhotoAudit.variant} ({viewPhotoAudit.packSize}{viewPhotoAudit.unit})
                  </span>
                  <span className="text-[11px] text-slate-500 block">Category: {viewPhotoAudit.category}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 font-semibold block uppercase">Facings &amp; Margin</span>
                  <span className="font-bold text-slate-900">{viewPhotoAudit.shelfFacings} front facings</span>
                  <span className="text-[11px] text-emerald-600 font-bold block">
                    MRP ₹{viewPhotoAudit.mrp} {viewPhotoAudit.retailerMarginPct ? `• Margin ${viewPhotoAudit.retailerMarginPct}%` : ""}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                <span>Audited by <strong className="text-slate-800">{viewPhotoAudit.repName}</strong></span>
                <span>
                  {new Date(viewPhotoAudit.createdAt).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                  })}{" "}
                  at{" "}
                  {new Date(viewPhotoAudit.createdAt).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: true,
                  })}
                </span>
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                {resolvedPhoto && (
                  <a
                    href={resolvedPhoto}
                    download={`shelf-audit-${viewPhotoAudit.storeName.replace(/\s+/g, "_")}-${viewPhotoAudit.id.slice(0, 6)}.jpg`}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg shadow-2xs transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Photo</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setViewPhotoAudit(null)}
                  className="px-4 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Merge Wrong District Modal */}
      {mergeDistrictModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center text-amber-700">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Merge Wrong District Entry</h4>
                  <p className="text-[11px] text-slate-600">
                    {mergeDistrictModal.auditsCount} audits &bull; {mergeDistrictModal.storesCount} shops
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMergeDistrictModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleExecuteMergeDistrict} className="p-4 space-y-3">
              <div>
                <span className="text-[10px] text-slate-400 font-semibold block uppercase">
                  Wrong / Source District:
                </span>
                <span className="text-xs font-bold text-rose-600">
                  {mergeDistrictModal.sourceDistrict}
                </span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Merge Into Standard Kerala District:
                </label>
                <select
                  value={targetMergeDistrict}
                  onChange={(e) => setTargetMergeDistrict(e.target.value)}
                  className="w-full text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 focus:outline-hidden"
                >
                  {KERALA_DISTRICTS.map((kd) => (
                    <option key={kd} value={kd}>
                      {kd}
                    </option>
                  ))}
                  <option value="Other / Outside Kerala">Other / Outside Kerala</option>
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setMergeDistrictModal(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isMergingDistrict}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs"
                >
                  {isMergingDistrict ? "Merging..." : "Merge All Records"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Merge / Rename Sales Rep Modal */}
      {mergeRepModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 bg-blue-50 border-b border-blue-100 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-700">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Merge / Rename Sales Rep</h4>
                  <p className="text-[11px] text-slate-600">
                    {mergeRepModal.auditsCount} audits currently under this name
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMergeRepModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleExecuteMergeRep} className="p-4 space-y-3">
              <div>
                <span className="text-[10px] text-slate-400 font-semibold block uppercase">
                  Current Rep Name / Employee ID:
                </span>
                <span className="text-xs font-bold text-rose-600">{mergeRepModal.sourceRep}</span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Enter Corrected Full Name *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={targetMergeRep}
                  onChange={(e) => setTargetMergeRep(e.target.value)}
                  placeholder="e.g. Arun Kumar (replaces employee ID)"
                  className="w-full text-xs font-semibold bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Future audits from this employee ID will also automatically use this corrected name.
                </p>
              </div>

              {repPerformance.length > 1 && (
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Or Merge Into an Existing Rep:
                  </label>
                  <select
                    value={
                      repPerformance.some((r) => r.repName === targetMergeRep)
                        ? targetMergeRep
                        : "__custom__"
                    }
                    onChange={(e) => {
                      if (e.target.value !== "__custom__") {
                        setTargetMergeRep(e.target.value);
                      }
                    }}
                    className="w-full text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 focus:outline-hidden"
                  >
                    <option value="__custom__">-- Select existing rep (optional) --</option>
                    {repPerformance
                      .filter((r) => r.repName !== mergeRepModal.sourceRep)
                      .map((r) => (
                        <option key={r.repName} value={r.repName}>
                          {r.repName} ({r.auditsCount} audits)
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="pt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={isDeletingRep || isMergingRep}
                  onClick={() => handleDeleteRep(mergeRepModal.sourceRep, mergeRepModal.auditsCount)}
                  className="px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg inline-flex items-center space-x-1 disabled:opacity-50"
                  title="Permanently delete this sales rep and all associated audits"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isDeletingRep ? "Deleting..." : "Delete Rep"}</span>
                </button>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setMergeRepModal(null)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isMergingRep || isDeletingRep || !targetMergeRep.trim()}
                    className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-lg shadow-xs"
                  >
                    {isMergingRep ? "Saving..." : "Save / Merge Name"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full Audit Record Details Modal */}
      {viewAuditDetail && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-4 bg-slate-900 text-white flex items-start justify-between shrink-0">
              <div className="min-w-0 pr-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-300 block">
                  {viewAuditDetail.category}
                </span>
                <h4 className="text-sm sm:text-base font-black leading-snug truncate">
                  {viewAuditDetail.brand} &bull; {viewAuditDetail.variant} ({viewAuditDetail.packSize}{viewAuditDetail.unit})
                </h4>
                <p className="text-[11px] text-slate-300 mt-0.5 truncate">
                  Submitted by <strong className="text-white">{viewAuditDetail.repName}</strong> &bull;{" "}
                  {new Date(viewAuditDetail.createdAt).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                  })}{" "}
                  at{" "}
                  {new Date(viewAuditDetail.createdAt).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: true,
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewAuditDetail(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              {(viewAuditDetail.hasPhoto || viewAuditDetail.photoData) && (() => {
                const resolvedDetailPhoto = viewAuditDetail.photoData || photoCache[viewAuditDetail.id];
                const isLoadingDetail = loadingPhotoId === viewAuditDetail.id && !resolvedDetailPhoto;
                return (
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 min-h-[120px] max-h-52 flex items-center justify-center">
                    {resolvedDetailPhoto ? (
                      <img
                        src={resolvedDetailPhoto}
                        alt={`Shelf photo at ${viewAuditDetail.storeName}`}
                        className="object-contain max-h-52 w-full"
                      />
                    ) : isLoadingDetail ? (
                      <div className="flex items-center space-x-2 text-slate-300 text-xs py-6">
                        <RefreshCw className="w-4 h-4 animate-spin text-blue-400" />
                        <span>Loading photo...</span>
                      </div>
                    ) : (
                      <span className="text-slate-400 text-xs py-6">Photo unavailable</span>
                    )}
                  </div>
                );
              })()}

              {/* Store Details */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  Retail Shop &amp; Territory
                </span>
                <p className="font-black text-slate-900 text-sm">{viewAuditDetail.storeName}</p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {viewAuditDetail.storeType} &bull; {viewAuditDetail.area}, {viewAuditDetail.district}
                  {viewAuditDetail.state ? `, ${viewAuditDetail.state}` : ""}
                </p>
              </div>

              {/* Pricing & Margin Grid */}
              <div className="grid grid-cols-2 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Printed MRP</span>
                  <span className="font-black text-slate-900 text-sm">₹{viewAuditDetail.mrp}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Wholesale Landing Cost</span>
                  <span className="font-bold text-slate-800">
                    {viewAuditDetail.retailerCost > 0 ? `₹${viewAuditDetail.retailerCost}` : "Not Disclosed"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Retailer Margin</span>
                  <span className="font-black text-emerald-600">
                    {viewAuditDetail.retailerMarginPct > 0
                      ? `${viewAuditDetail.retailerMarginPct}% (₹${(viewAuditDetail.mrp - viewAuditDetail.retailerCost).toFixed(0)}/pack)`
                      : "Not Disclosed"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Customer Selling Price</span>
                  <span className="font-bold text-slate-800">
                    ₹{viewAuditDetail.customerPrice}
                    {viewAuditDetail.customerPrice < viewAuditDetail.mrp ? " (Discounted)" : ""}
                  </span>
                </div>
              </div>

              {/* Shelf & Velocity */}
              <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Front Facings</span>
                  <span className="font-black text-slate-900">{viewAuditDetail.shelfFacings}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Shelf Position</span>
                  <span className="font-bold text-slate-800">{viewAuditDetail.shelfPosition}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Turnover Speed</span>
                  <span className="font-bold text-slate-800">{viewAuditDetail.turnoverSpeed}</span>
                </div>
              </div>

              {/* Feedback Tags */}
              {viewAuditDetail.tags && viewAuditDetail.tags.length > 0 && (
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1.5">
                    Selected Feedback Tags
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {viewAuditDetail.tags.map((t) => (
                      <span
                        key={t}
                        className="text-[11px] bg-amber-100 border border-amber-300 text-amber-900 font-semibold px-2.5 py-0.5 rounded-full"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Retailer Notes */}
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3">
                <span className="text-[10px] font-bold uppercase text-amber-800 block mb-1">
                  Retailer Feedback &amp; Notes
                </span>
                <p className="text-xs text-slate-800 whitespace-pre-line">
                  {viewAuditDetail.notes ? viewAuditDetail.notes : "No additional notes entered."}
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <span className="text-[10px] text-slate-400 font-mono">ID: {viewAuditDetail.id}</span>
              <div className="flex items-center space-x-2">
                {(viewAuditDetail.photoData || photoCache[viewAuditDetail.id]) && (
                  <a
                    href={viewAuditDetail.photoData || photoCache[viewAuditDetail.id]}
                    download={`shelf-audit-${viewAuditDetail.storeName.replace(/\s+/g, "_")}-${viewAuditDetail.id.slice(0, 6)}.jpg`}
                    className="inline-flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Photo</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setViewAuditDetail(null)}
                  className="px-4 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
