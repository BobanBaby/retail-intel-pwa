"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Camera,
  CheckCircle2,
  MapPin,
  Plus,
  Store as StoreIcon,
  X,
  Sparkles,
  ChevronRight,
  TrendingUp,
  Package,
  Search,
  Check,
  Compass,
  Navigation,
  Phone,
  User,
  SlidersHorizontal,
  AlertTriangle,
  Mic,
  Square,
} from "lucide-react";
import {
  AuditRecord,
  CustomBrandEntry,
  CustomCategoryEntry,
  KERALA_DISTRICTS,
  normalizeKeralaDistrict,
  PRODUCT_CATEGORIES,
  ProductCategoryConfig,
  ShelfPosition,
  Store,
  StoreType,
  TurnoverSpeed,
  UnitType,
} from "@/lib/types";
import { compressImage, buildMergedProductCategories } from "@/lib/storage";

interface AuditFormProps {
  stores: Store[];
  onAddStore: (store: Store) => void;
  onSubmitAudit: (audit: AuditRecord) => void;
  repName: string;
  preselectedStoreId?: string;
  customCategories?: CustomCategoryEntry[];
  customBrands?: CustomBrandEntry[];
  onAddCustomCategory?: (cat: CustomCategoryEntry) => void;
  onAddCustomBrand?: (brand: CustomBrandEntry) => void;
  allAudits?: AuditRecord[];
  allowRepAddCategory?: boolean;
}

const COMMON_TAGS = [
  "Top Category Mover",
  "Wants Smaller Pocket Pack",
  "Demands >25% Margin",
  "Retailer Sells Below MRP",
  "Active Trade Scheme (Buy 10+1)",
  "Heavy Walk-in Demand",
  "Premium Salon / Specialist Pick",
  "Frequently Out of Stock",
];

const SHELF_POSITIONS: ShelfPosition[] = [
  "Eye Level (Prime)",
  "Top Shelf",
  "Middle Shelf",
  "Bottom Shelf",
  "Behind / On Counter",
];

const TURNOVER_SPEEDS: TurnoverSpeed[] = [
  "Not Assessed / Unknown",
  "Fast (>5 units/wk)",
  "Moderate (2-5 units/wk)",
  "Slow (<2 units/wk)",
];

const STORE_TYPES: StoreType[] = [
  "Salon / Parlour",
  "Cosmetic Specialist",
  "Chemist / Pharmacy",
  "Supermarket / Modern Trade",
  "Kirana / General Store",
  "Wholesale / Distributor",
];

const UNITS: UnitType[] = ["ml", "gm", "pcs / sachet", "kg", "litres"];

export default function AuditForm({
  stores,
  onAddStore,
  onSubmitAudit,
  repName,
  preselectedStoreId,
  customCategories = [],
  customBrands = [],
  onAddCustomCategory,
  onAddCustomBrand,
  allAudits = [],
  allowRepAddCategory = false,
}: AuditFormProps) {
  // Store Selection State — NEVER auto-select a shop so reps must consciously pick the shop they are visiting
  const lastStoreKey = `fieldintel_last_store_${(repName || "default").trim().toLowerCase()}`;

  const [selectedStoreId, setSelectedStoreId] = useState<string>(preselectedStoreId || "");

  const selectStore = (storeId: string) => {
    setSelectedStoreId(storeId);
    if (typeof window !== "undefined" && storeId) {
      localStorage.setItem(lastStoreKey, storeId);
    }
  };

  useEffect(() => {
    if (preselectedStoreId) {
      selectStore(preselectedStoreId);
    }
  }, [preselectedStoreId]);

  const normalizeValidSelectDistrict = (raw?: string): string => {
    const norm = normalizeKeralaDistrict(raw);
    if ((KERALA_DISTRICTS as readonly string[]).includes(norm)) return norm;
    if (norm === "Other") return "Other";
    return "Ernakulam";
  };

  const [showNewStoreModal, setShowNewStoreModal] = useState(false);
  const [newStoreName, setNewStoreName] = useState("");
  const [newStoreType, setNewStoreType] = useState<StoreType>("Salon / Parlour");
  const [newStoreDistrict, setNewStoreDistrict] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return normalizeValidSelectDistrict(localStorage.getItem("fieldintel_last_district") || "Ernakulam");
    }
    return "Ernakulam";
  });
  const [newStoreState, setNewStoreState] = useState("Kerala");
  const [newStoreArea, setNewStoreArea] = useState("");
  const [newStoreOwner, setNewStoreOwner] = useState("");
  const [newStorePhone, setNewStorePhone] = useState("");
  const [newStoreGps, setNewStoreGps] = useState<{ lat: number; lng: number } | null>(null);
  const [newStoreError, setNewStoreError] = useState<string | null>(null);
  const newStoreNameRef = useRef<HTMLInputElement>(null);
  const newStoreAreaRef = useRef<HTMLInputElement>(null);
  const submitModeRef = useRef<"normal" | "another_sku">("normal");
  const formTopRef = useRef<HTMLDivElement>(null);
  const mrpInputRef = useRef<HTMLInputElement>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string>("Ready to sync or record next competitor.");

  // Silent GPS capture when opening Add New Shop modal so "Near Me" works automatically
  useEffect(() => {
    if (!showNewStoreModal || typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNewStoreGps({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {},
      { timeout: 4000, maximumAge: 60000 }
    );
  }, [showNewStoreModal]);

  // Fuzzy duplicate shop detection as rep types shop name or phone
  const potentialDuplicateStores = useMemo(() => {
    const cleanName = newStoreName
      .trim()
      .toLowerCase()
      .replace(/\b(store|stores|shop|supermarket|super\s*market|hypermarket|hyper\s*market|market|mart|pharmacy|medicals|salon|parlour|beauty|centre|center)\b/g, "")
      .replace(/[^a-z0-9]/g, "");
    const cleanPhone = newStorePhone.replace(/\D/g, "");
    if (cleanName.length < 3 && cleanPhone.length < 6) return [];

    return stores
      .filter((s) => {
        const sPhone = (s.phone || "").replace(/\D/g, "");
        if (cleanPhone.length >= 6 && sPhone && sPhone.includes(cleanPhone)) return true;
        if (cleanName.length >= 3) {
          const sClean = s.name
            .toLowerCase()
            .replace(/\b(store|stores|shop|supermarket|super\s*market|hypermarket|hyper\s*market|market|mart|pharmacy|medicals|salon|parlour|beauty|centre|center)\b/g, "")
            .replace(/[^a-z0-9]/g, "");
          if (sClean.length >= 3 && (sClean.includes(cleanName) || cleanName.includes(sClean))) return true;
        }
        return false;
      })
      .slice(0, 3);
  }, [newStoreName, newStorePhone, stores]);

  // Search & Filter State for Shops
  const [showStoreSearchModal, setShowStoreSearchModal] = useState(false);
  const [storeSearchQuery, setStoreSearchQuery] = useState("");
  const [searchDistrict, setSearchDistrict] = useState("All");
  const [searchChannel, setSearchChannel] = useState("All");
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [sortByProximity, setSortByProximity] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Resolve last visited shop for optional 1-tap quick-pick chip (never auto-selected)
  const lastVisitedStore = useMemo(() => {
    if (stores.length === 0) return undefined;
    if (typeof window !== "undefined") {
      const savedId = localStorage.getItem(lastStoreKey);
      const found = savedId ? stores.find((s) => s.id === savedId) : undefined;
      if (found) return found;
    }
    if (allAudits.length > 0) {
      const sortedAudits = [...allAudits].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      for (const aud of sortedAudits) {
        const found = aud.storeId ? stores.find((s) => s.id === aud.storeId) : undefined;
        if (found) return found;
      }
    }
    return undefined;
  }, [stores, allAudits, lastStoreKey]);

  // Available unique districts from registered stores
  const availableDistricts = useMemo(() => {
    const set = new Set<string>();
    stores.forEach((s) => {
      if (s.district) set.add(s.district.trim());
    });
    return ["All", ...Array.from(set).sort()];
  }, [stores]);

  // Haversine formula for distance in km
  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // Earth's radius in km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser");
      return;
    }
    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setSortByProximity(true);
        setDetectingGps(false);
      },
      (err) => {
        setDetectingGps(false);
        console.warn("GPS lookup failed", err);
      },
      { timeout: 7000, enableHighAccuracy: true }
    );
  };

  // Filtered & Sorted Stores for Search Modal
  const searchFilteredStores = useMemo(() => {
    const q = storeSearchQuery.trim().toLowerCase();
    let list = stores.filter((s) => {
      const matchText =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.area.toLowerCase().includes(q) ||
        (s.district && s.district.toLowerCase().includes(q)) ||
        (s.ownerName && s.ownerName.toLowerCase().includes(q)) ||
        (s.phone && s.phone.includes(q)) ||
        s.type.toLowerCase().includes(q);

      const matchDistrict =
        searchDistrict === "All" || s.district === searchDistrict;

      const matchChannel =
        searchChannel === "All" || s.type === searchChannel;

      return matchText && matchDistrict && matchChannel;
    });

    if (sortByProximity && userLocation) {
      list = [...list].sort((a, b) => {
        const distA =
          a.gpsLat && a.gpsLng
            ? calculateDistance(userLocation.lat, userLocation.lng, a.gpsLat, a.gpsLng)
            : 999999;
        const distB =
          b.gpsLat && b.gpsLng
            ? calculateDistance(userLocation.lat, userLocation.lng, b.gpsLat, b.gpsLng)
            : 999999;
        return distA - distB;
      });
    } else if (!q) {
      // Surface currently/last selected shop first, then most recently audited/added shops
      const lastAuditTimeByStore = new Map<string, number>();
      allAudits.forEach((a) => {
        const t = new Date(a.createdAt).getTime();
        const prev = lastAuditTimeByStore.get(a.storeId) || 0;
        if (t > prev) lastAuditTimeByStore.set(a.storeId, t);
      });
      list = [...list].sort((a, b) => {
        if (a.id === selectedStoreId) return -1;
        if (b.id === selectedStoreId) return 1;
        const tA = lastAuditTimeByStore.get(a.id) || (a.createdAt ? new Date(a.createdAt).getTime() : 0);
        const tB = lastAuditTimeByStore.get(b.id) || (b.createdAt ? new Date(b.createdAt).getTime() : 0);
        return tB - tA;
      });
    }

    return list;
  }, [stores, storeSearchQuery, searchDistrict, searchChannel, sortByProximity, userLocation, allAudits, selectedStoreId]);

  // Dynamically build categories combining built-in categories, custom categories, custom brands, and audits
  const availableCategories = useMemo(() => {
    return buildMergedProductCategories(customCategories, customBrands, allAudits, allowRepAddCategory);
  }, [customCategories, customBrands, allAudits, allowRepAddCategory]);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");

  const activeCategoryObj = availableCategories.find((c) => c.id === selectedCategoryId) || null;
  const selectedCategory = activeCategoryObj || availableCategories[0] || PRODUCT_CATEGORIES[0];

  const [customCategoryName, setCustomCategoryName] = useState("");

  // Modal State for Registering New Category
  const [showNewCategoryModal, setShowNewCategoryModal] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatUnit, setNewCatUnit] = useState<UnitType>("ml");
  const [newCatSizes, setNewCatSizes] = useState("50, 100, 200");

  // Modal State for Registering New Brand
  const [showNewBrandModal, setShowNewBrandModal] = useState(false);
  const [newBrandName, setNewBrandName] = useState("");
  const [newBrandCategory, setNewBrandCategory] = useState("");
  const [newBrandVariants, setNewBrandVariants] = useState("");
  const [newBrandSizes, setNewBrandSizes] = useState("100, 200");
  const [newBrandMargin, setNewBrandMargin] = useState("20");
  const [newBrandUnit, setNewBrandUnit] = useState<UnitType>("ml");

  // Product / Competitor State — start empty so reps explicitly choose brand & SKU
  const [selectedBrand, setSelectedBrand] = useState<string>("");
  const [customBrand, setCustomBrand] = useState<string>("");
  const [variant, setVariant] = useState<string>("");
  const [packSize, setPackSize] = useState<number>(100);
  const [unit, setUnit] = useState<UnitType>("ml");
  const [customPackSize, setCustomPackSize] = useState<string>("");

  // Brand Search & Modal State (matching store selector pattern)
  const [showBrandSearchModal, setShowBrandSearchModal] = useState(false);
  const [brandSearchQuery, setBrandSearchQuery] = useState<string>("");
  const [brandSearchCategoryFilter, setBrandSearchCategoryFilter] = useState("All");
  const brandSearchInputRef = useRef<HTMLInputElement>(null);

  // All catalog brands flattened for universal search
  const allCatalogBrands = useMemo(() => {
    const list: {
      brand: string;
      categoryName: string;
      categoryId: string;
      variants: string[];
      commonSizes: number[];
      typicalMargin: number;
      unit: UnitType;
      priority?: number;
      defaultProduct?: string;
    }[] = [];
    availableCategories.forEach((cat) => {
      cat.brands.forEach((b) => {
        list.push({
          ...b,
          categoryName: cat.name,
          categoryId: cat.id,
          unit: cat.unit,
          priority: b.priority,
          defaultProduct: b.defaultProduct,
        });
      });
    });
    return list;
  }, [availableCategories]);

  // Filtered brands for brand search modal
  const searchFilteredBrands = useMemo(() => {
    const q = brandSearchQuery.trim().toLowerCase();
    return allCatalogBrands.filter((b) => {
      const matchText =
        !q ||
        b.brand.toLowerCase().includes(q) ||
        b.categoryName.toLowerCase().includes(q) ||
        b.variants.some((v) => v.toLowerCase().includes(q));

      const matchCategory =
        brandSearchCategoryFilter === "All" ||
        b.categoryId === brandSearchCategoryFilter;

      return matchText && matchCategory;
    });
  }, [allCatalogBrands, brandSearchQuery, brandSearchCategoryFilter]);

  // Handle Add New Category
  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const cleanName = newCatName.trim();
    const sizes = newCatSizes
      .split(",")
      .map((s) => parseFloat(s.trim()))
      .filter((s) => !isNaN(s) && s > 0);

    const newCat: CustomCategoryEntry = {
      id: cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      name: cleanName,
      unit: newCatUnit,
      unitStepLabel: `per 100${newCatUnit}`,
      defaultSizes: sizes.length ? sizes : [50, 100, 200],
      addedByRep: repName || "Field Sales Rep",
      createdAt: new Date().toISOString(),
    };

    if (onAddCustomCategory) {
      onAddCustomCategory(newCat);
    }
    setSelectedCategoryId(newCat.id);
    setUnit(newCat.unit);
    setShowNewCategoryModal(false);
    setNewCatName("");
    setNewCatSizes("50, 100, 200");
  };

  // Handle Add New Brand
  const handleCreateBrand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBrandName.trim()) return;
    const cleanBrand = newBrandName.trim();
    const variantsList = newBrandVariants
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    const sizesList = newBrandSizes
      .split(",")
      .map((s) => parseFloat(s.trim()))
      .filter((s) => !isNaN(s) && s > 0);

    const targetCategoryName = newBrandCategory.trim() || selectedCategory.name;

    const brandEntry: CustomBrandEntry = {
      brand: cleanBrand,
      category: targetCategoryName,
      variants: variantsList.length ? variantsList : ["Standard"],
      commonSizes: sizesList.length ? sizesList : [100],
      typicalMargin: parseFloat(newBrandMargin) || 20,
      unit: newBrandUnit || selectedCategory.unit,
      addedByRep: repName || "Field Sales Rep",
      createdAt: new Date().toISOString(),
    };

    if (onAddCustomBrand) {
      onAddCustomBrand(brandEntry);
    }

    const targetCat = availableCategories.find(
      (c) => c.name.toLowerCase() === targetCategoryName.toLowerCase()
    );
    if (targetCat) {
      setSelectedCategoryId(targetCat.id);
      setUnit(targetCat.unit);
    }
    setSelectedBrand(cleanBrand);
    setVariant(brandEntry.variants[0] || "Standard");
    setPackSize(brandEntry.commonSizes[0] || 100);
    setCustomPackSize("");
    setShowNewBrandModal(false);
    setShowBrandSearchModal(false);
    setNewBrandName("");
    setNewBrandVariants("");
  };

  // Select brand from search modal
  const handleSelectBrandFromModal = (item: (typeof allCatalogBrands)[0]) => {
    const targetCat = availableCategories.find((c) => c.id === item.categoryId);
    if (targetCat) {
      setSelectedCategoryId(targetCat.id);
      setUnit(targetCat.unit);
    }
    setSelectedBrand(item.brand);
    setVariant(item.defaultProduct || item.variants[0] || "Standard");
    const defSize = item.commonSizes[0] || targetCat?.defaultSizes[0] || 100;
    setPackSize(defSize);
    setCustomPackSize("");
    setCustomCostInput("");
    setIsDiscounted(false);
    setCustomDiscountPrice("");
    setShowBrandSearchModal(false);
    setBrandSearchQuery("");
  };

  // Custom brand quick select
  const handleUseCustomBrand = (customName: string) => {
    setSelectedBrand("Other");
    setCustomBrand(customName);
    setVariant("");
    setShowBrandSearchModal(false);
    setBrandSearchQuery("");
  };

  // Pricing State — MRP starts empty so rep enters actual packet MRP
  const [mrp, setMrp] = useState<string>("");
  const [costMode, setCostMode] = useState<"benchmark" | "preset_margin" | "exact_cost" | "undisclosed">("benchmark");
  const [marginPreset, setMarginPreset] = useState<number>(20);
  const [customCostInput, setCustomCostInput] = useState<string>("");
  const [isDiscounted, setIsDiscounted] = useState<boolean>(false);
  const [customDiscountPrice, setCustomDiscountPrice] = useState<string>("");

  // Merchandising State
  const [shelfFacings, setShelfFacings] = useState<number>(2);
  const [shelfPosition, setShelfPosition] = useState<ShelfPosition>("Eye Level (Prime)");
  const [turnoverSpeed, setTurnoverSpeed] = useState<TurnoverSpeed>("Not Assessed / Unknown");

  // Photo & Notes
  const [photoData, setPhotoData] = useState<string | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [scanningSku, setScanningSku] = useState(false);
  const [skuScanPhotos, setSkuScanPhotos] = useState<string[]>([]);
  const [skuScanStatus, setSkuScanStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [scanningStore, setScanningStore] = useState(false);
  const [storeScanStatus, setStoreScanStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [notes, setNotes] = useState<string>("");
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [transcribingVoice, setTranscribingVoice] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const voiceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // UI Feedback
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  // Selected Store Object (no fallback to stores[0] so shop is never pre-selected silently)
  const currentStore = selectedStoreId ? stores.find((s) => s.id === selectedStoreId) : undefined;

  // Active Brand in selected category
  const activeBrandConfig = selectedBrand
    ? selectedCategory.brands.find((b) => b.brand === selectedBrand)
    : undefined;
  const benchmarkMargin = activeBrandConfig?.typicalMargin || 20;

  // Handle Category Change — clear brand & MRP so rep picks the actual competitor brand
  const handleSelectCategory = (cat: ProductCategoryConfig) => {
    setSelectedCategoryId(cat.id);
    setUnit(cat.unit);
    setSelectedBrand("");
    setCustomBrand("");
    setVariant("");
    setPackSize(cat.defaultSizes[0] || 100);
    setCustomPackSize("");
    setMrp("");
    setCustomCostInput("");
    setIsDiscounted(false);
    setCustomDiscountPrice("");
  };

  // Handle Brand Selection — do not pre-fill estimated MRP
  const handleSelectBrand = (brandName: string) => {
    setSelectedBrand(brandName);
    const bConfig = selectedCategory.brands.find((b) => b.brand === brandName);
    if (bConfig) {
      setVariant(bConfig.variants[0] || "");
      const defSize = bConfig.commonSizes[0] || selectedCategory.defaultSizes[0] || 100;
      setPackSize(defSize);
      setCustomPackSize("");
      setCustomCostInput("");
      setIsDiscounted(false);
      setCustomDiscountPrice("");
    }
  };

  // Compute MRP & Margins dynamically
  const mrpNum = parseFloat(mrp) || 0;

  let costNum = 0;
  let marginPct = 0;

  if (costMode === "undisclosed") {
    costNum = 0;
    marginPct = 0;
  } else if (costMode === "benchmark") {
    costNum = mrpNum > 0 ? Math.round(mrpNum * (1 - benchmarkMargin / 100)) : 0;
    marginPct = benchmarkMargin;
  } else if (costMode === "preset_margin") {
    costNum = mrpNum > 0 ? Math.round(mrpNum * (1 - marginPreset / 100)) : 0;
    marginPct = marginPreset;
  } else if (costMode === "exact_cost") {
    costNum = parseFloat(customCostInput) || 0;
    marginPct =
      mrpNum > 0 && costNum > 0 && mrpNum >= costNum
        ? ((mrpNum - costNum) / mrpNum) * 100
        : 0;
  }

  // Cost validation guardrail
  const isCostExceedingMrp = costMode === "exact_cost" && costNum > mrpNum && mrpNum > 0;
  const isDiscountInvalid = isDiscounted && parseFloat(customDiscountPrice) > mrpNum && mrpNum > 0;

  // Final selling price
  const customerPriceNum =
    isDiscounted && parseFloat(customDiscountPrice) > 0
      ? parseFloat(customDiscountPrice)
      : mrpNum;

  // Unit rate calculation
  const effectiveSize = packSize === 0 ? parseFloat(customPackSize) || 1 : packSize;
  const unitRate =
    effectiveSize > 0 && mrpNum > 0
      ? ((mrpNum / effectiveSize) * (unit === "kg" || unit === "litres" ? 1 : 100)).toFixed(1)
      : "0";

  const rateLabel =
    unit === "ml"
      ? "per 100ml"
      : unit === "gm"
      ? "per 100g"
      : unit === "kg"
      ? "per kg"
      : unit === "litres"
      ? "per L"
      : "per unit";

  // Handle Photo Selection
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setCompressingPhoto(true);
      const compressedBase64 = await compressImage(file);
      setPhotoData(compressedBase64);
    } catch (err) {
      console.error("Photo compression error", err);
    } finally {
      setCompressingPhoto(false);
    }
  };

  // AI Vision Scan 1: Scan 1–3 Product Photos (only sends new back/MRP photo if Brand+Category already filled)
  const runSkuScanWithPhotos = async (
    photosToScan: string[],
    mrpOnlyMode: boolean = false,
    totalPhotosCount: number = photosToScan.length
  ) => {
    if (photosToScan.length === 0) return;
    setSkuScanStatus(null);
    setScanningSku(true);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "sku",
          images: photosToScan,
          categories: availableCategories.map((c) => c.name),
          selectedCategory: activeCategoryObj?.name,
          mrpOnly: mrpOnlyMode,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        setSkuScanStatus({
          type: "error",
          text: json.error || "Could not read packet. Please enter manually.",
        });
        return;
      }

      const d = json.data as {
        category?: string;
        brand?: string;
        variant?: string;
        packSize?: number | null;
        unit?: UnitType | null;
        mrp?: number | null;
      };

      // 1. Match Category (skip if mrpOnlyMode)
      const matchedCat = !mrpOnlyMode && d.category
        ? availableCategories.find(
            (c) => c.name.trim().toLowerCase() === d.category!.trim().toLowerCase()
          )
        : undefined;
      if (matchedCat) {
        setSelectedCategoryId(matchedCat.id);
        setUnit(matchedCat.unit);
      }

      // 2. Match Brand (skip if mrpOnlyMode)
      const targetCat = matchedCat || selectedCategory;
      if (!mrpOnlyMode && d.brand && d.brand.trim()) {
        const cleanBrand = d.brand.trim();
        const foundBrand = targetCat.brands.find(
          (b) => b.brand.toLowerCase() === cleanBrand.toLowerCase()
        );
        if (foundBrand) {
          setSelectedBrand(foundBrand.brand);
          setCustomBrand("");
        } else {
          setSelectedBrand("Other");
          setCustomBrand(cleanBrand);
        }
      }

      if (!mrpOnlyMode && d.variant) setVariant(d.variant.trim());
      if (d.unit && UNITS.includes(d.unit)) setUnit(d.unit);

      if (d.packSize && d.packSize > 0) {
        if (targetCat.defaultSizes.includes(d.packSize)) {
          setPackSize(d.packSize);
          setCustomPackSize("");
        } else {
          setPackSize(0);
          setCustomPackSize(String(d.packSize));
        }
      }

      if (d.mrp && d.mrp > 0) {
        setMrp(String(Math.round(d.mrp)));
      }

      const summaryParts = mrpOnlyMode
        ? [
            d.mrp ? `MRP ₹${Math.round(d.mrp)}` : "MRP not visible",
            d.packSize ? `${d.packSize}${d.unit || unit}` : "",
          ].filter(Boolean)
        : [
            d.brand || "Brand",
            d.variant || "",
            d.packSize ? `${d.packSize}${d.unit || "ml"}` : "",
            d.mrp ? `MRP ₹${Math.round(d.mrp)}` : "MRP not visible (add back photo or type)",
          ].filter(Boolean);

      setSkuScanStatus({
        type: "success",
        text: `${json.verifiedOnline ? "✓ Verified online" : "Auto-filled"} (${totalPhotosCount} photo${totalPhotosCount > 1 ? "s" : ""}): ${summaryParts.join(" • ")}`,
      });
    } catch (err) {
      console.error("SKU scan error", err);
      setSkuScanStatus({
        type: "error",
        text: "Network error while scanning packet. Please enter manually.",
      });
    } finally {
      setScanningSku(false);
    }
  };

  const handleScanSkuImage = async (e: React.ChangeEvent<HTMLInputElement>, append: boolean = false) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setScanningSku(true);
    try {
      const compressedList = await Promise.all(files.slice(0, 3).map((f) => compressImage(f)));
      const nextPhotos = (append ? [...skuScanPhotos, ...compressedList] : compressedList).slice(0, 3);
      setSkuScanPhotos(nextPhotos);
      if (nextPhotos[0]) {
        setPhotoData(nextPhotos[0]);
      }

      // Optimization: if appending a Back/MRP photo and Category + Brand are already filled, scan ONLY the new photo for MRP/Size
      const canScanMrpOnly = append && Boolean(selectedCategoryId && selectedBrand);
      await runSkuScanWithPhotos(
        canScanMrpOnly ? compressedList : nextPhotos,
        canScanMrpOnly,
        nextPhotos.length
      );
    } catch (err) {
      console.error("Photo compression error", err);
      setScanningSku(false);
    } finally {
      e.target.value = "";
    }
  };

  // AI Vision Scan 2: Scan Shop Board / Visiting Card to auto-fill Store Details
  const handleScanStoreImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStoreScanStatus(null);
    setScanningStore(true);
    try {
      const compressedBase64 = await compressImage(file);
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "store",
          imageBase64: compressedBase64,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        setStoreScanStatus({
          type: "error",
          text: json.error || "Could not read shop board/card. Please type manually.",
        });
        return;
      }

      const d = json.data as {
        name?: string;
        ownerName?: string;
        phone?: string;
        type?: StoreType;
        district?: string;
        area?: string;
      };

      if (d.name) setNewStoreName(d.name.trim());
      if (d.ownerName) setNewStoreOwner(d.ownerName.trim());
      if (d.phone) setNewStorePhone(d.phone.replace(/\D/g, "").slice(0, 12));
      if (d.type && STORE_TYPES.includes(d.type)) setNewStoreType(d.type);
      if (d.district) setNewStoreDistrict(normalizeValidSelectDistrict(d.district));
      if (d.area) setNewStoreArea(d.area.trim());
      setNewStoreState("Kerala");
      setNewStoreError(null);

      setStoreScanStatus({
        type: "success",
        text: "Shop details auto-filled from photo! Please verify and save.",
      });
    } catch (err) {
      console.error("Store scan error", err);
      setStoreScanStatus({
        type: "error",
        text: "Network error while scanning shop photo.",
      });
    } finally {
      setScanningStore(false);
      e.target.value = "";
    }
  };

  // Toggle Tags
  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  // AI Voice Note (Malayalam / English / Manglish -> Clean English Notes + Auto-Tags)
  const stopVoiceRecording = () => {
    if (voiceTimeoutRef.current) {
      clearTimeout(voiceTimeoutRef.current);
      voiceTimeoutRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecordingVoice(false);
  };

  const handleToggleVoiceNote = async () => {
    if (isRecordingVoice) {
      stopVoiceRecording();
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setVoiceStatus({
        type: "error",
        text: "Microphone recording is not supported in this browser.",
      });
      return;
    }

    setVoiceStatus(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size < 500) {
          setVoiceStatus({ type: "error", text: "Recording too short. Please try again." });
          return;
        }

        setTranscribingVoice(true);
        try {
          const base64: string = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("Failed to read audio"));
            reader.readAsDataURL(blob);
          });

          const res = await fetch("/api/voice-note", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: recorder.mimeType || "audio/webm",
              availableTags: COMMON_TAGS,
            }),
          });
          const json = await res.json();
          if (!res.ok || !json.success) {
            setVoiceStatus({
              type: "error",
              text: json.error || "Could not transcribe voice note.",
            });
            return;
          }

          if (json.notes) {
            setNotes((prev) => (prev.trim() ? `${prev.trim()} • ${json.notes}` : json.notes));
          }
          if (Array.isArray(json.tags) && json.tags.length > 0) {
            setSelectedTags((prev) => Array.from(new Set([...prev, ...json.tags])));
          }

          setVoiceStatus({
            type: "success",
            text: `✓ Voice note transcribed${json.tags?.length ? ` & ${json.tags.length} tag(s) selected` : ""}.`,
          });
        } catch (err) {
          console.error("Voice transcription error", err);
          setVoiceStatus({ type: "error", text: "Network error transcribing voice note." });
        } finally {
          setTranscribingVoice(false);
        }
      };

      recorder.start();
      setIsRecordingVoice(true);

      // Auto-stop at 30 seconds to keep audio compact & fast
      voiceTimeoutRef.current = setTimeout(() => {
        stopVoiceRecording();
      }, 30000);
    } catch {
      setVoiceStatus({
        type: "error",
        text: "Microphone permission denied. Please allow mic access in browser settings.",
      });
    }
  };

  // Handle Add New Store (explicit inline validation so mobile browsers never fail silently)
  const handleCreateStore = (e: React.FormEvent) => {
    e.preventDefault();
    setNewStoreError(null);
    if (!newStoreName.trim()) {
      setNewStoreError("Please enter the Shop Name.");
      newStoreNameRef.current?.focus();
      newStoreNameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!newStoreArea.trim()) {
      setNewStoreError("Please enter the Area / Street (e.g. Edappally, Town).");
      newStoreAreaRef.current?.focus();
      newStoreAreaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const chosenDistrict = normalizeValidSelectDistrict(newStoreDistrict);
    const newStore: Store = {
      id: "str-" + Date.now().toString(36),
      name: newStoreName.trim(),
      ownerName: newStoreOwner.trim() || undefined,
      phone: newStorePhone.trim() || undefined,
      type: newStoreType,
      state: newStoreState.trim() || "Kerala",
      district: chosenDistrict,
      area: newStoreArea.trim() || "Area",
      gpsLat: newStoreGps?.lat,
      gpsLng: newStoreGps?.lng,
      addedByRep: repName || "Field Rep",
      createdAt: new Date().toISOString(),
    };
    if (typeof window !== "undefined") {
      localStorage.setItem("fieldintel_last_district", chosenDistrict);
    }
    onAddStore(newStore);
    selectStore(newStore.id);
    setShowNewStoreModal(false);
    setShowStoreSearchModal(false);
    setNewStoreName("");
    setNewStoreArea("");
    setNewStoreState("Kerala");
    setNewStoreOwner("");
    setNewStorePhone("");
    setStoreSearchQuery("");
  };

  // Submit Audit
  const handleSubmitAudit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStore || !selectedCategoryId || !selectedBrand) return;
    if (selectedBrand === "Other" && !customBrand.trim()) return;

    const finalBrand =
      selectedBrand === "Other" && customBrand.trim()
        ? customBrand.trim()
        : selectedBrand;

    const finalCategory =
      selectedCategory.id === "general-fmcg" && customCategoryName.trim()
        ? customCategoryName.trim()
        : selectedCategory.name;

    const finalSize =
      packSize === 0 && customPackSize ? parseFloat(customPackSize) || 100 : packSize;

    const newAudit: AuditRecord = {
      id: "aud-" + Date.now().toString(36),
      category: finalCategory,
      storeId: currentStore.id,
      storeName: currentStore.name,
      storeType: currentStore.type,
      state: currentStore.state || "State",
      district: currentStore.district || "District",
      area: currentStore.area,
      repName: repName || "Field Sales Rep",
      brand: finalBrand,
      variant: variant || "Standard",
      packSize: finalSize,
      unit: unit,
      mrp: mrpNum,
      retailerCost: costNum,
      retailerMarginPct: parseFloat(marginPct.toFixed(2)),
      customerPrice: customerPriceNum,
      shelfFacings: shelfFacings,
      shelfPosition: shelfPosition,
      turnoverSpeed: turnoverSpeed,
      photoData: photoData || undefined,
      tags: selectedTags,
      notes: notes.trim() || undefined,
      createdAt: new Date().toISOString(),
      synced: false,
    };

    onSubmitAudit(newAudit);

    // Auto-save brand, variant & category to Network Catalog so entire network has it
    if (onAddCustomBrand && finalBrand && finalBrand !== "Other") {
      onAddCustomBrand({
        brand: finalBrand,
        category: finalCategory,
        variants: variant ? [variant] : ["Standard"],
        commonSizes: [finalSize],
        typicalMargin: Math.round(marginPct) || 20,
        unit: unit,
        addedByRep: repName || "Field Sales Rep",
        createdAt: new Date().toISOString(),
      });
    }

    if (allowRepAddCategory && onAddCustomCategory && finalCategory) {
      const exists = availableCategories.some(
        (c) => c.name.toLowerCase() === finalCategory.toLowerCase()
      );
      if (!exists) {
        onAddCustomCategory({
          id: finalCategory.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          name: finalCategory,
          unit: unit,
          defaultSizes: [finalSize],
          addedByRep: repName || "Field Sales Rep",
          createdAt: new Date().toISOString(),
        });
      }
    }

    // Persist this store as the rep's last visited shop
    selectStore(currentStore.id);

    const isAnotherSku = submitModeRef.current === "another_sku";
    submitModeRef.current = "normal";

    setSubmittedMessage(
      isAnotherSku
        ? `Saved! Ready for next SKU at ${currentStore.name}`
        : "Ready to sync or record next competitor."
    );
    setSubmittedSuccess(true);
    setPhotoData(null);
    setSkuScanPhotos([]);
    setSkuScanStatus(null);
    setSelectedTags([]);
    setNotes("");

    setMrp("");
    setSelectedBrand("");
    setCustomBrand("");
    setVariant("");
    setCustomCostInput("");
    setIsDiscounted(false);
    setCustomDiscountPrice("");

    if (isAnotherSku) {
      setTimeout(() => {
        formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
      setTimeout(() => {
        mrpInputRef.current?.focus();
      }, 420);
    } else {
      setSelectedStoreId("");
      setSelectedCategoryId("");
      setTimeout(() => {
        formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    }

    setTimeout(() => {
      setSubmittedSuccess(false);
    }, 2500);
  };

  // Recent 3 categories used by this rep for 1-tap quick access
  const recentCategories = useMemo(() => {
    if (allAudits.length === 0) return [];
    const seen = new Set<string>();
    const list: ProductCategoryConfig[] = [];
    const sorted = [...allAudits].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    for (const a of sorted) {
      const catName = (a.category || "").trim().toLowerCase();
      if (!catName || seen.has(catName)) continue;
      const found = availableCategories.find((c) => c.name.trim().toLowerCase() === catName);
      if (found) {
        seen.add(catName);
        list.push(found);
        if (list.length >= 3) break;
      }
    }
    return list;
  }, [allAudits, availableCategories]);

  // Today's audits at the currently selected store (for progress badge & duplicate SKU warning)
  const todayAuditsAtCurrentStore = useMemo(() => {
    if (!currentStore) return [];
    const todayPrefix = new Date().toISOString().slice(0, 10);
    return allAudits.filter(
      (a) => a.storeId === currentStore.id && a.createdAt?.startsWith(todayPrefix)
    );
  }, [allAudits, currentStore]);

  const isDuplicateSkuToday = useMemo(() => {
    if (!currentStore || todayAuditsAtCurrentStore.length === 0) return false;
    const activeBrand = (
      selectedBrand === "Other" && customBrand.trim() ? customBrand.trim() : selectedBrand
    ).toLowerCase();
    const activeVariant = (variant || "Standard").trim().toLowerCase();
    const activeSize =
      packSize === 0 && customPackSize ? parseFloat(customPackSize) || 100 : packSize;

    return todayAuditsAtCurrentStore.some(
      (a) =>
        a.brand.trim().toLowerCase() === activeBrand &&
        (a.variant || "Standard").trim().toLowerCase() === activeVariant &&
        a.packSize === activeSize
    );
  }, [todayAuditsAtCurrentStore, currentStore, selectedBrand, customBrand, variant, packSize, customPackSize]);

  return (
    <div ref={formTopRef} className="pb-24 max-w-xl mx-auto px-4 pt-3">
      {/* Success Notification Banner */}
      {submittedSuccess && (
        <div className="fixed top-14 left-4 right-4 z-50 max-w-sm mx-auto bg-emerald-600 text-white p-3.5 rounded-xl shadow-xl flex items-center space-x-3 animate-bounce">
          <CheckCircle2 className="w-6 h-6 text-emerald-200 shrink-0" />
          <div className="text-xs">
            <p className="font-bold">Audit Saved Locally!</p>
            <p className="text-emerald-100">{submittedMessage}</p>
          </div>
        </div>
      )}

      {/* Page Title */}
      <div className="mb-3">
        <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center space-x-2">
          <span>Retail Competitor Audit</span>
        </h1>
        <p className="text-xs text-slate-500">
          Capture competitor pricing, SKU specs, and wholesale margins in 90 seconds.
        </p>
      </div>

      <form onSubmit={handleSubmitAudit} className="space-y-4">
        {/* AI VISION: SCAN PRODUCT PACKET TO AUTO-FILL */}
        <div className="bg-gradient-to-r from-indigo-600 to-blue-600 text-white p-3.5 rounded-2xl shadow-md">
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center space-x-1.5">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  AI Packet Scan (Experimental)
                </span>
              </div>
              <p className="text-[11px] text-blue-100 mt-0.5 leading-snug">
                Experimental trial — use with caution. Always verify Brand, Size &amp; MRP before saving.
              </p>
            </div>
            <div className="flex items-center space-x-1.5 shrink-0">
              <label
                className={`cursor-pointer bg-white text-blue-700 hover:bg-blue-50 font-bold text-xs px-2.5 py-2 rounded-xl shadow-xs flex items-center space-x-1 transition ${
                  scanningSku ? "opacity-70 pointer-events-none" : ""
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{scanningSku ? "Scanning..." : "Camera"}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => handleScanSkuImage(e, false)}
                  disabled={scanningSku}
                  className="hidden"
                />
              </label>
              <label
                className={`cursor-pointer bg-white/15 hover:bg-white/25 border border-white/30 text-white font-bold text-xs px-2.5 py-2 rounded-xl flex items-center space-x-1 transition ${
                  scanningSku ? "opacity-70 pointer-events-none" : ""
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Gallery</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => handleScanSkuImage(e, false)}
                  disabled={scanningSku}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Multi-Photo Thumbnails + Add Back / MRP Photo */}
          {skuScanPhotos.length > 0 && (
            <div className="mt-2.5 flex items-center flex-wrap gap-2">
              {skuScanPhotos.map((src, idx) => (
                <div
                  key={idx}
                  className="relative w-12 h-12 rounded-lg overflow-hidden border border-white/40 bg-black/30 shrink-0"
                >
                  <img src={src} alt={`Scan ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      const remaining = skuScanPhotos.filter((_, i) => i !== idx);
                      setSkuScanPhotos(remaining);
                      if (remaining.length > 0) {
                        setPhotoData(remaining[0]);
                      } else {
                        setSkuScanStatus(null);
                      }
                    }}
                    className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded-full p-0.5"
                    title="Remove photo"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
              {skuScanPhotos.length < 3 && (
                <div className="flex items-center space-x-1.5">
                  <label
                    className={`cursor-pointer bg-white/15 hover:bg-white/25 border border-dashed border-white/50 text-white text-[11px] font-bold px-2.5 py-2 rounded-lg flex items-center space-x-1 transition ${
                      scanningSku ? "opacity-60 pointer-events-none" : ""
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>+ Back Camera ({skuScanPhotos.length}/3)</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => handleScanSkuImage(e, true)}
                      disabled={scanningSku}
                      className="hidden"
                    />
                  </label>
                  <label
                    className={`cursor-pointer bg-white/15 hover:bg-white/25 border border-dashed border-white/50 text-white text-[11px] font-bold px-2.5 py-2 rounded-lg flex items-center space-x-1 transition ${
                      scanningSku ? "opacity-60 pointer-events-none" : ""
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Gallery</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => handleScanSkuImage(e, true)}
                      disabled={scanningSku}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
          {skuScanStatus && (
            <div
              className={`mt-2.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-xl ${
                skuScanStatus.type === "success"
                  ? "bg-emerald-500/25 border border-emerald-300/50 text-white"
                  : "bg-rose-500/30 border border-rose-300/50 text-rose-100"
              }`}
            >
              {skuScanStatus.text}
            </div>
          )}
        </div>

        {/* SECTION 1: PRODUCT CATEGORY SELECTION */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
              <Package className="w-3.5 h-3.5 text-blue-600" />
              <span>1. Product Category Being Launched / Audited</span>
            </label>
            {allowRepAddCategory && (
              <button
                type="button"
                onClick={() => setShowNewCategoryModal(true)}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ New Category</span>
              </button>
            )}
          </div>

          {recentCategories.length > 0 && (
            <div className="flex items-center flex-wrap gap-1.5 mb-2 pb-2 border-b border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase mr-0.5">Recent:</span>
              {recentCategories.map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <button
                    key={`recent-${cat.id}`}
                    type="button"
                    onClick={() => handleSelectCategory(cat)}
                    className={`text-[11px] px-2.5 py-1 rounded-lg font-semibold transition border ${
                      active
                        ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                        : "bg-blue-50/70 border-blue-200 text-blue-800 hover:bg-blue-100"
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 mb-2">
            {availableCategories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  className={`text-xs px-3 py-1.5 rounded-xl font-semibold transition ${
                    active
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>

          {allowRepAddCategory && (selectedCategory.id === "general-fmcg" || selectedCategory.id === "other-fmcg") && (
            <input
              type="text"
              value={customCategoryName}
              onChange={(e) => setCustomCategoryName(e.target.value)}
              placeholder="Type custom product category (e.g. Toothpaste, Energy Drink, Face Cream)..."
              className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 mt-1 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
          )}
        </div>

        {/* SECTION 2: STORE / RETAILER SELECTION */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
              <StoreIcon className="w-3.5 h-3.5 text-blue-600" />
              <span>2. Retail Shop Visited</span>
            </label>
            <button
              type="button"
              onClick={() => {
                setNewStoreName(storeSearchQuery.trim());
                setShowNewStoreModal(true);
              }}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Add New Shop</span>
            </button>
          </div>

          {stores.length === 0 ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
              <p className="text-xs font-bold text-amber-900 mb-1">No Retail Shops Registered Yet</p>
              <p className="text-[11px] text-amber-700 mb-2">
                You are starting in clean state. Please register the shop you are visiting.
              </p>
              <button
                type="button"
                onClick={() => setShowNewStoreModal(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg inline-flex items-center space-x-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Register Shop Now</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {/* Tap to Search / Change Store Trigger */}
              <button
                type="button"
                onClick={() => {
                  setShowStoreSearchModal(true);
                  setTimeout(() => searchInputRef.current?.focus(), 150);
                }}
                className="w-full text-left bg-slate-50 hover:bg-slate-100 active:bg-slate-200/70 transition p-3.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:outline-hidden group"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex-1 min-w-0">
                    {currentStore ? (
                      <div>
                        {/* Prominent Full Retail Shop Name */}
                        <div className="text-sm sm:text-base font-black text-slate-900 leading-snug break-words">
                          {currentStore.name}
                        </div>

                        {/* Store Channel & Location Details */}
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full shrink-0">
                            {currentStore.type}
                          </span>
                          <span className="text-[11px] text-slate-600 font-medium flex items-center space-x-1">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>
                              {currentStore.district} &bull; {currentStore.area}
                            </span>
                          </span>
                          {todayAuditsAtCurrentStore.length > 0 && (
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full shrink-0">
                              {todayAuditsAtCurrentStore.length} SKU{todayAuditsAtCurrentStore.length > 1 ? "s" : ""} logged today
                            </span>
                          )}
                        </div>

                        {currentStore.ownerName && (
                          <p className="text-[11px] text-slate-500 mt-1">
                            <span className="font-semibold text-slate-600">Owner:</span> {currentStore.ownerName}
                            {currentStore.phone && <span> &bull; Tel: {currentStore.phone}</span>}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div>
                        <div className="text-sm font-bold text-slate-800">
                          Select or Search Retail Shop
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Tap here to search among {stores.length} shops...
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 flex items-center space-x-1 bg-blue-600 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold shadow-xs group-hover:bg-blue-700 transition mt-0.5">
                    <Search className="w-3.5 h-3.5" />
                    <span>{currentStore ? "Change" : "Search"}</span>
                  </div>
                </div>
              </button>

              {/* Optional 1-tap quick-pick for Last Visited Shop (never auto-selected) */}
              {!currentStore && lastVisitedStore && (
                <div className="flex items-center justify-between bg-blue-50/70 border border-blue-200 rounded-xl px-3 py-2">
                  <div className="min-w-0 pr-2">
                    <span className="text-[10px] font-bold text-blue-700 uppercase block">
                      Last Visited Shop
                    </span>
                    <span className="text-xs font-bold text-slate-900 truncate block">
                      {lastVisitedStore.name} &bull; {lastVisitedStore.area}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectStore(lastVisitedStore.id)}
                    className="text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded-lg shrink-0 transition"
                  >
                    Select Shop
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* SECTION 3: COMPETITOR BRAND & SKU */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>3. Competitor Brand &amp; SKU Specs</span>
            </label>
            <button
              type="button"
              onClick={() => {
                setNewBrandCategory(selectedCategory.name);
                setNewBrandUnit(selectedCategory.unit);
                setShowNewBrandModal(true);
              }}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Add Brand</span>
            </button>
          </div>

          <div className="space-y-2">
            {/* Tap to Search / Change Brand Trigger */}
            <button
              type="button"
              onClick={() => {
                setBrandSearchCategoryFilter(selectedCategoryId ? selectedCategory.id : "All");
                setShowBrandSearchModal(true);
                setTimeout(() => brandSearchInputRef.current?.focus(), 150);
              }}
              className="w-full text-left bg-slate-50 hover:bg-slate-100 active:bg-slate-200/70 transition p-3.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:outline-hidden group"
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex-1 min-w-0">
                  {selectedBrand ? (
                    <>
                      {/* Top row: Brand Name & Priority Badge */}
                      <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                        {activeBrandConfig?.priority && (
                          <span className="text-[10px] bg-amber-500 text-white font-black px-2 py-0.5 rounded shadow-2xs shrink-0">
                            Priority #{activeBrandConfig.priority}
                          </span>
                        )}
                        <span className="text-sm sm:text-base font-black text-slate-900 break-words leading-snug">
                          {selectedBrand === "Other"
                            ? (customBrand.trim() || "Custom Competitor Brand")
                            : selectedBrand}
                        </span>
                      </div>

                      {/* Pills row: Category & Typical Margin */}
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full shrink-0">
                          {selectedCategory.name}
                        </span>
                        {activeBrandConfig && (
                          <span className="text-[10px] bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.5 rounded border border-emerald-200 shrink-0">
                            ~{activeBrandConfig.typicalMargin}% Margin
                          </span>
                        )}
                      </div>

                      {/* Variant & Pack Details */}
                      <p className="text-[11px] text-slate-500 mt-1 flex items-center space-x-1">
                        <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                        <span>
                          {selectedBrand === "Other"
                            ? "Custom competitor entry • Enter details below"
                            : `Variant: ${variant || "Standard"} • ${packSize}${unit}`}
                        </span>
                      </p>
                    </>
                  ) : (
                    <div>
                      <div className="text-sm font-bold text-slate-800">
                        Select Competitor Brand
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {selectedCategoryId
                          ? `Tap to choose or search brand in ${selectedCategory.name}`
                          : "Select a product category above or search all brands..."}
                      </p>
                    </div>
                  )}
                </div>

                <div className="shrink-0 flex items-center space-x-1 bg-blue-600 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold shadow-xs group-hover:bg-blue-700 transition mt-0.5">
                  <Search className="w-3.5 h-3.5" />
                  <span>{selectedBrand ? "Change" : "Select"}</span>
                </div>
              </div>
            </button>

            {/* Quick 1-Tap Brand Pills for Selected Category when no brand chosen yet */}
            {selectedCategoryId && !selectedBrand && selectedCategory.brands.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedCategory.brands.slice(0, 6).map((b) => (
                  <button
                    key={b.brand}
                    type="button"
                    onClick={() => handleSelectBrand(b.brand)}
                    className="text-[11px] bg-slate-100 hover:bg-blue-50 hover:border-blue-300 border border-slate-200 text-slate-800 font-semibold px-2.5 py-1 rounded-lg transition"
                  >
                    {b.priority ? `#${b.priority} ` : ""}
                    {b.brand}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBrand("Other");
                    setCustomBrand("");
                  }}
                  className="text-[11px] bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 text-slate-600 font-semibold px-2.5 py-1 rounded-lg transition"
                >
                  + Other Brand
                </button>
              </div>
            )}
          </div>

          {selectedBrand === "Other" && (
            <div className="mt-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <label className="text-xs text-slate-700 font-bold mb-1 block">
                Type Competitor Brand Name *
              </label>
              <input
                type="text"
                value={customBrand}
                onChange={(e) => setCustomBrand(e.target.value)}
                placeholder="e.g. Livon, Streax, Biotique, Mamaearth..."
                className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-medium"
                required
              />
            </div>
          )}

          <div className="mb-3">
            <label className="text-xs text-slate-600 font-medium mb-1 block">Variant / Formulation</label>
            {activeBrandConfig && activeBrandConfig.variants.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-1.5">
                {activeBrandConfig.variants.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVariant(v)}
                    className={`text-[11px] px-2 py-1 rounded-md border transition ${
                      variant === v
                        ? "bg-slate-900 border-slate-900 text-white font-medium"
                        : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            )}
            <input
              type="text"
              value={variant}
              onChange={(e) => setVariant(e.target.value)}
              placeholder="e.g. Anti-Dandruff, Strong Hold, Deep Clean, Aloe Vera"
              className="w-full text-xs border border-slate-300 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs text-slate-600 font-medium">Pack Size &amp; Unit</label>
              <div className="flex items-center space-x-1">
                {UNITS.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold ${
                      unit === u
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            {recentCategories.length > 0 && (
            <div className="flex items-center flex-wrap gap-1.5 mb-2 pb-2 border-b border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase mr-0.5">Recent:</span>
              {recentCategories.map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <button
                    key={`recent-${cat.id}`}
                    type="button"
                    onClick={() => handleSelectCategory(cat)}
                    className={`text-[11px] px-2.5 py-1 rounded-lg font-semibold transition border ${
                      active
                        ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                        : "bg-blue-50/70 border-blue-200 text-blue-800 hover:bg-blue-100"
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 mb-2">
              {selectedCategory.defaultSizes.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => {
                    setPackSize(sz);
                    setCustomPackSize("");
                  }}
                  className={`text-xs py-1 px-2.5 rounded-lg font-semibold border transition ${
                    packSize === sz
                      ? "bg-indigo-50 border-indigo-500 text-indigo-700 shadow-xs"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {sz} {unit}
                </button>
              ))}
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-[11px] text-slate-500">Custom size:</span>
              <input
                type="number"
                inputMode="decimal"
                value={customPackSize}
                onChange={(e) => {
                  setCustomPackSize(e.target.value);
                  setPackSize(0);
                }}
                placeholder="e.g. 120"
                className="w-24 text-xs border border-slate-300 rounded-lg px-2.5 py-1 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              />
              <span className="text-xs text-slate-500 font-semibold">{unit}</span>
            </div>
          </div>
        </div>

        {/* SECTION 4: PRICING & RETAILER MARGIN */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              <span>4. Pricing &amp; Trade Margin</span>
            </span>
            <span className="text-[11px] text-slate-500 font-normal">
              Rate: <span className="font-bold text-slate-800">₹{unitRate}</span> {rateLabel}
            </span>
          </div>

          {/* Primary Field: Printed MRP (Directly read from physical pack) */}
          <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-slate-900 font-bold flex items-center space-x-1">
                <span>Printed MRP on Packet (₹)</span>
                <span className="text-rose-500">*</span>
              </label>
              <span className="text-[10px] text-blue-700 bg-blue-100 border border-blue-200 px-2 py-0.5 rounded-md font-semibold">
                Directly from pack sticker
              </span>
            </div>
            <div className="relative">
              <span className="absolute left-3 top-2 text-slate-400 text-lg font-bold">₹</span>
              <input
                ref={mrpInputRef}
                type="number"
                inputMode="decimal"
                min="1"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                placeholder="199"
                className="w-full text-xl font-black text-slate-900 border border-slate-300 rounded-xl pl-8 pr-3 py-2 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                required
              />
            </div>
          </div>

          {/* Wholesale Cost & Margin Section */}
          <div className="border border-slate-200 rounded-xl p-3 bg-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2.5">
              <div>
                <span className="text-[11px] font-bold text-slate-800 block">
                  Wholesale Cost &amp; Trade Margin
                </span>
                <span className="text-[10px] text-slate-400">
                  Wholesale bill is not on the box. Choose how to record trade terms:
                </span>
              </div>
            </div>

            {/* Mode Selector Chips */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mb-3">
              <button
                type="button"
                onClick={() => setCostMode("benchmark")}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition text-center ${
                  costMode === "benchmark"
                    ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                ✨ Benchmark (~{benchmarkMargin}%)
              </button>

              <button
                type="button"
                onClick={() => setCostMode("undisclosed")}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition text-center ${
                  costMode === "undisclosed"
                    ? "bg-amber-600 border-amber-600 text-white shadow-xs"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                🚫 Not Disclosed
              </button>

              <button
                type="button"
                onClick={() => setCostMode("preset_margin")}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition text-center ${
                  costMode === "preset_margin"
                    ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                🎯 1-Tap Margin %
              </button>

              <button
                type="button"
                onClick={() => setCostMode("exact_cost")}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition text-center ${
                  costMode === "exact_cost"
                    ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                ₹ Invoice Cost
              </button>
            </div>

            {/* Mode Content */}
            {costMode === "benchmark" && (
              <div className="bg-blue-50/60 border border-blue-100 rounded-xl p-2.5">
                <span className="text-[10px] text-blue-700 font-semibold block">
                  Auto-estimated using {activeBrandConfig?.brand || selectedBrand} FMCG benchmark margin (~{benchmarkMargin}%)
                </span>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mt-1">
                  <span className="text-sm font-black text-slate-900">
                    Est. Wholesale Cost: ₹{costNum}
                  </span>
                  <span className="text-xs font-bold text-emerald-600">
                    Retailer Margin: {marginPct}%
                  </span>
                  <span className="text-[11px] text-slate-500">
                    (₹{mrpNum > 0 ? (mrpNum - costNum).toFixed(0) : 0} profit / pack)
                  </span>
                </div>
              </div>
            )}

            {costMode === "undisclosed" && (
              <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-2.5 text-[11px] text-amber-900 leading-snug">
                <span className="font-bold block text-amber-800">
                  ✓ Recorded as Printed MRP only (No Guesswork / No Junk Data)
                </span>
                Wholesale cost was not disclosed by shopkeeper. Margin will be saved as{" "}
                <span className="font-semibold italic">Not Disclosed</span> without polluting analytics or averages.
              </div>
            )}

            {costMode === "preset_margin" && (
              <div>
                <span className="text-[10px] text-slate-500 font-semibold mb-1 block">
                  Tap retailer trade margin (wholesale cost calculates automatically):
                </span>
                {recentCategories.length > 0 && (
            <div className="flex items-center flex-wrap gap-1.5 mb-2 pb-2 border-b border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase mr-0.5">Recent:</span>
              {recentCategories.map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <button
                    key={`recent-${cat.id}`}
                    type="button"
                    onClick={() => handleSelectCategory(cat)}
                    className={`text-[11px] px-2.5 py-1 rounded-lg font-semibold transition border ${
                      active
                        ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                        : "bg-blue-50/70 border-blue-200 text-blue-800 hover:bg-blue-100"
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 mb-2">
                  {[12, 15, 18, 20, 22, 25, 30].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setMarginPreset(pct)}
                      className={`text-xs px-2.5 py-1 rounded-lg border font-bold transition ${
                        marginPreset === pct
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs flex items-center justify-between font-semibold">
                  <span>Computed Landing Cost: <strong className="text-slate-900">₹{costNum}</strong></span>
                  <span className="text-emerald-600">Margin: {marginPreset}%</span>
                </div>
              </div>
            )}

            {costMode === "exact_cost" && (
              <div>
                <label className="text-[11px] text-slate-600 font-semibold mb-1 block">
                  Retailer Wholesale Landing Cost (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-400 text-sm font-semibold">₹</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={customCostInput}
                    onChange={(e) => setCustomCostInput(e.target.value)}
                    placeholder="e.g. 155"
                    className="w-full text-base font-bold text-slate-900 border border-slate-300 rounded-xl pl-7 pr-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>
                {isCostExceedingMrp && (
                  <p className="text-[11px] text-rose-600 font-semibold mt-1 flex items-center space-x-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Wholesale cost (₹{costNum}) cannot exceed Printed MRP (₹{mrpNum}).</span>
                  </p>
                )}
                {costNum > 0 && !isCostExceedingMrp && (
                  <p className="text-[11px] text-emerald-600 font-bold mt-1">
                    Margin: {marginPct.toFixed(1)}% (₹{(mrpNum - costNum).toFixed(0)} / pack)
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Customer Selling Price: Defaults to MRP */}
          <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-xl">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-800 block">
                  Customer Selling Price
                </span>
                <span className="text-[10px] text-slate-500">
                  {isDiscounted
                    ? `Discounted consumer rate: ₹${customerPriceNum}`
                    : `Sold at standard Printed MRP (₹${mrpNum})`}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsDiscounted(!isDiscounted)}
                className={`text-xs px-2.5 py-1 rounded-lg border font-semibold transition ${
                  isDiscounted
                    ? "bg-amber-100 border-amber-300 text-amber-900"
                    : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {isDiscounted ? "Discount Active" : "+ Add Store Discount"}
              </button>
            </div>

            {isDiscounted && (
              <div className="mt-2 pt-2 border-t border-slate-200">
                <label className="text-[10px] text-slate-600 font-semibold mb-1 block">
                  Store Selling Price (₹ below MRP)
                </label>
                <div className="relative max-w-xs">
                  <span className="absolute left-2.5 top-1.5 text-slate-400 text-xs">₹</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={customDiscountPrice}
                    onChange={(e) => setCustomDiscountPrice(e.target.value)}
                    placeholder={String(mrpNum)}
                    className="w-full text-xs font-bold border border-slate-300 rounded-lg pl-6 pr-2 py-1.5 text-slate-900"
                  />
                </div>
                {isDiscountInvalid && (
                  <p className="text-[10px] text-rose-600 font-semibold mt-1">
                    Selling price cannot exceed Printed MRP.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* SECTION 5: SHELF VISIBILITY & SALES VELOCITY */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
            5. Shelf Visibility &amp; Sales Velocity
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Shelf Facings */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] text-slate-600 font-semibold">
                  Shelf Facings (Front Row)
                </label>
                <span className="text-[10px] text-slate-400">Packs facing customer</span>
              </div>
              <div className="flex items-center space-x-1.5 mb-1.5">
                <button
                  type="button"
                  onClick={() => setShelfFacings((c) => Math.max(1, c - 1))}
                  className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-300 text-slate-700 font-bold text-base flex items-center justify-center active:bg-slate-200"
                >
                  -
                </button>
                <span className="flex-1 text-center font-black text-base text-slate-900 bg-slate-50 border border-slate-200 py-1.5 rounded-xl">
                  {shelfFacings} pack{shelfFacings > 1 ? "s" : ""}
                </span>
                <button
                  type="button"
                  onClick={() => setShelfFacings((c) => c + 1)}
                  className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-300 text-blue-700 font-bold text-base flex items-center justify-center active:bg-blue-100"
                >
                  +
                </button>
              </div>
              {/* Quick facing count chips */}
              <div className="flex space-x-1">
                {[1, 2, 3, 4, 6].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setShelfFacings(num)}
                    className={`flex-1 text-[10px] py-0.5 rounded-md border font-semibold ${
                      shelfFacings === num
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>

            {/* Turnover Velocity */}
            <div>
              <label className="text-[11px] text-slate-600 font-semibold mb-1 block">
                Turnover Velocity
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {TURNOVER_SPEEDS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setTurnoverSpeed(sp)}
                    className={`text-[10px] py-1.5 px-2 rounded-lg border font-semibold text-center transition ${
                      turnoverSpeed === sp
                        ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {sp.includes("Not Assessed") ? "Not Assessed" : sp}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Placement Position */}
          <div>
            <label className="text-[11px] text-slate-600 font-semibold mb-1.5 block">
              Placement Position
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {SHELF_POSITIONS.map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setShelfPosition(pos)}
                  className={`text-[11px] py-1.5 px-2 rounded-lg border font-medium text-left truncate transition ${
                    shelfPosition === pos
                      ? "bg-blue-50 border-blue-500 text-blue-700 font-semibold"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {pos}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* SECTION 6: CAMERA PHOTO */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <label className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2 block flex items-center justify-between">
            <span className="flex items-center space-x-1.5">
              <Camera className="w-3.5 h-3.5 text-blue-600" />
              <span>6. Shelf Photo Evidence (Optional)</span>
            </span>
            {compressingPhoto && (
              <span className="text-[11px] text-blue-600 font-semibold animate-pulse">
                Compressing...
              </span>
            )}
          </label>

          {photoData ? (
            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 max-h-48 flex items-center justify-center">
              <img src={photoData} alt="Shelf Audit Preview" className="object-contain max-h-48 w-full" />
              <button
                type="button"
                onClick={() => setPhotoData(null)}
                className="absolute top-2 right-2 bg-black/70 hover:bg-black text-white p-1 rounded-full transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <label className="border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-3 flex flex-col items-center justify-center cursor-pointer bg-slate-50 transition text-center">
                <Camera className="w-5 h-5 text-blue-600 mb-1" />
                <span className="text-xs font-bold text-slate-800">Take Photo</span>
                <span className="text-[10px] text-slate-400">Open Camera</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              <label className="border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-3 flex flex-col items-center justify-center cursor-pointer bg-slate-50 transition text-center">
                <Plus className="w-5 h-5 text-slate-500 mb-1" />
                <span className="text-xs font-bold text-slate-800">Gallery</span>
                <span className="text-[10px] text-slate-400">Choose existing</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>
          )}
        </div>

        {/* SECTION 7: FEEDBACK TAGS & NOTES */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-2">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              7. Retailer Feedback &amp; Trade Schemes
            </label>
            <button
              type="button"
              onClick={handleToggleVoiceNote}
              disabled={transcribingVoice}
              className={`text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center space-x-1 transition shrink-0 ${
                isRecordingVoice
                  ? "bg-rose-600 text-white animate-pulse shadow-xs"
                  : transcribingVoice
                  ? "bg-slate-200 text-slate-500 cursor-not-allowed"
                  : "bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700"
              }`}
              title="Record voice note in Malayalam or English (Experimental)"
            >
              {isRecordingVoice ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop Recording</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  <span>{transcribingVoice ? "Transcribing..." : "Voice Note (AI)"}</span>
                </>
              )}
            </button>
          </div>
          {voiceStatus && (
            <p
              className={`text-[11px] font-semibold mb-2 px-2.5 py-1 rounded-lg ${
                voiceStatus.type === "success"
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-rose-50 text-rose-700 border border-rose-200"
              }`}
            >
              {voiceStatus.text}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5 mb-3">
            {COMMON_TAGS.map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`text-[11px] px-2.5 py-1 rounded-full border transition ${
                    active
                      ? "bg-amber-100 border-amber-400 text-amber-900 font-semibold"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Retailer insights (e.g. 'Customer prefers herbal fragrance' or 'Distributor gives ₹20 cash discount per carton')..."
            rows={2}
            className="w-full text-xs border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
          />
        </div>

        {/* Duplicate SKU Today Notice */}
        {isDuplicateSkuToday && currentStore && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl px-3 py-2 flex items-center space-x-2 text-[11px] text-amber-900 font-semibold">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              You already logged <strong>{selectedBrand}</strong> ({packSize || customPackSize} {unit}) at{" "}
              <strong>{currentStore.name}</strong> today. Tap below only if adding another entry.
            </span>
          </div>
        )}

        {/* SUBMIT BUTTONS */}
        <div className="space-y-2">
          <button
            type="submit"
            onClick={() => {
              submitModeRef.current = "another_sku";
            }}
            disabled={
              stores.length === 0 ||
              !currentStore ||
              !selectedCategoryId ||
              !selectedBrand ||
              (selectedBrand === "Other" && !customBrand.trim()) ||
              mrpNum <= 0 ||
              isCostExceedingMrp ||
              isDiscountInvalid
            }
            className={`w-full font-bold text-xs sm:text-sm py-3 px-4 rounded-2xl border transition flex items-center justify-center space-x-2 ${
              stores.length === 0 ||
              !currentStore ||
              !selectedCategoryId ||
              !selectedBrand ||
              (selectedBrand === "Other" && !customBrand.trim()) ||
              mrpNum <= 0 ||
              isCostExceedingMrp ||
              isDiscountInvalid
                ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                : "bg-indigo-50 hover:bg-indigo-100 border-indigo-300 text-indigo-800 active:scale-[0.99]"
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Save &amp; Audit Another SKU (Same Shop)</span>
          </button>

          <button
            type="submit"
            onClick={() => {
              submitModeRef.current = "normal";
            }}
            disabled={
              stores.length === 0 ||
              !currentStore ||
              !selectedCategoryId ||
              !selectedBrand ||
              (selectedBrand === "Other" && !customBrand.trim()) ||
              mrpNum <= 0 ||
              isCostExceedingMrp ||
              isDiscountInvalid
            }
            className={`w-full font-bold text-sm py-3.5 px-4 rounded-2xl shadow-md transition flex items-center justify-center space-x-2 ${
              stores.length === 0 ||
              !currentStore ||
              !selectedCategoryId ||
              !selectedBrand ||
              (selectedBrand === "Other" && !customBrand.trim()) ||
              mrpNum <= 0 ||
              isCostExceedingMrp ||
              isDiscountInvalid
                ? "bg-slate-300 text-slate-500 cursor-not-allowed"
                : "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white active:scale-[0.99]"
            }`}
          >
            <span>
              {stores.length === 0
                ? "Please Register Shop First"
                : !selectedCategoryId
                ? "1. Select Product Category"
                : !currentStore
                ? "2. Select Retail Shop"
                : !selectedBrand || (selectedBrand === "Other" && !customBrand.trim())
                ? "3. Select Competitor Brand"
                : isCostExceedingMrp
                ? "Wholesale Cost Exceeds MRP"
                : isDiscountInvalid
                ? "Selling Price Exceeds MRP"
                : mrpNum <= 0
                ? "4. Enter Printed MRP"
                : "Save Competitor Audit"}
            </span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </form>

      {/* MODAL: SEARCH & SELECT SHOP (Fast Auto-Complete & District Filters) */}
      {showStoreSearchModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[90vh] sm:max-h-[82vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            {/* Header */}
            <div className="p-3.5 sm:p-4 border-b border-slate-200 shrink-0 bg-slate-50">
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600">
                    <StoreIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Select Retail Shop</h3>
                    <p className="text-[11px] text-slate-500">
                      {stores.length} shops registered across {availableDistricts.length > 1 ? availableDistricts.length - 1 : 1} district(s)
                    </p>
                  </div>
                </div>
                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNewStoreName(storeSearchQuery.trim());
                      setShowNewStoreModal(true);
                    }}
                    className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold px-2.5 py-1.5 rounded-lg flex items-center space-x-1 shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ New Shop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowStoreSearchModal(false)}
                    className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Instant Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={storeSearchQuery}
                  onChange={(e) => setStoreSearchQuery(e.target.value)}
                  placeholder="Search shop name, area, district, owner, phone..."
                  className="w-full text-xs bg-white border border-slate-300 rounded-xl pl-9 pr-8 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-hidden text-slate-900 font-medium placeholder:text-slate-400"
                />
                {storeSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setStoreSearchQuery("")}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Filter Pills: Districts & Channel */}
              <div className="mt-2.5 flex items-center space-x-2 overflow-x-auto pb-1 text-xs scrollbar-none">
                {/* District Filter Pill */}
                <div className="shrink-0 flex items-center space-x-1 bg-white border border-slate-200 rounded-lg px-2 py-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">District:</span>
                  <select
                    value={searchDistrict}
                    onChange={(e) => setSearchDistrict(e.target.value)}
                    className="bg-transparent text-[11px] font-bold text-slate-800 focus:outline-hidden cursor-pointer"
                  >
                    {availableDistricts.map((d) => (
                      <option key={d} value={d}>
                        {d === "All" ? "All Districts" : d}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Channel Filter Pill */}
                <div className="shrink-0 flex items-center space-x-1 bg-white border border-slate-200 rounded-lg px-2 py-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">Type:</span>
                  <select
                    value={searchChannel}
                    onChange={(e) => setSearchChannel(e.target.value)}
                    className="bg-transparent text-[11px] font-bold text-slate-800 focus:outline-hidden cursor-pointer"
                  >
                    <option value="All">All Channels</option>
                    {STORE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Proximity / GPS Sort Button */}
                <button
                  type="button"
                  onClick={handleRequestLocation}
                  className={`shrink-0 flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                    sortByProximity
                      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <Compass className={`w-3.5 h-3.5 ${detectingGps ? "animate-spin text-blue-600" : ""}`} />
                  <span>{detectingGps ? "Locating..." : sortByProximity ? "Sorted: Nearest" : "Near Me (GPS)"}</span>
                </button>
              </div>
            </div>

            {/* Results List */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2 sm:p-3">
              {searchFilteredStores.length === 0 ? (
                <div className="text-center py-10 px-4">
                  <StoreIcon className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-800 mb-1">
                    No shops match {storeSearchQuery ? `"${storeSearchQuery}"` : "the selected filters"}
                  </p>
                  <p className="text-[11px] text-slate-500 mb-3">
                    Can&apos;t find this retailer? You can add them in 15 seconds.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setNewStoreName(storeSearchQuery.trim());
                      setShowNewStoreModal(true);
                    }}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 py-2 rounded-xl inline-flex items-center space-x-1.5 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {storeSearchQuery ? `+ Register "${storeSearchQuery}"` : "+ Register New Shop"}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {searchFilteredStores.map((s) => {
                    const isSelected = s.id === selectedStoreId;
                    const distanceKm =
                      userLocation && s.gpsLat && s.gpsLng
                        ? calculateDistance(userLocation.lat, userLocation.lng, s.gpsLat, s.gpsLng)
                        : null;

                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          selectStore(s.id);
                          setShowStoreSearchModal(false);
                        }}
                        className={`w-full text-left p-3 rounded-xl transition flex items-center justify-between border ${
                          isSelected
                            ? "bg-blue-50/80 border-blue-400 ring-1 ring-blue-400"
                            : "bg-white hover:bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div className="flex-1 min-w-0 pr-3">
                          <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                            <h4 className="text-sm font-extrabold text-slate-900 break-words leading-tight">
                              {s.name}
                            </h4>
                            <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full shrink-0">
                              {s.type}
                            </span>
                          </div>
                          <div className="flex items-center space-x-2 text-[11px] text-slate-500 mt-1 truncate">
                            <span className="flex items-center space-x-1 shrink-0">
                              <MapPin className="w-3 h-3 text-slate-400" />
                              <span className="font-medium text-slate-700">
                                {s.district} &bull; {s.area}
                              </span>
                            </span>
                            {distanceKm !== null && (
                              <span className="text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded text-[10px] shrink-0">
                                {distanceKm < 1
                                  ? `${Math.round(distanceKm * 1000)}m away`
                                  : `${distanceKm.toFixed(1)}km away`}
                              </span>
                            )}
                          </div>
                          {(s.ownerName || s.phone) && (
                            <p className="text-[10px] text-slate-400 mt-0.5 truncate flex items-center space-x-2">
                              {s.ownerName && <span>Owner: {s.ownerName}</span>}
                              {s.phone && <span>Tel: {s.phone}</span>}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0">
                          {isSelected ? (
                            <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </div>
                          ) : (
                            <div className="text-slate-300">
                              <ChevronRight className="w-4 h-4" />
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-500 font-medium">
                Showing {searchFilteredStores.length} of {stores.length} shops
              </span>
              <button
                type="button"
                onClick={() => {
                  setNewStoreName(storeSearchQuery.trim());
                  setShowNewStoreModal(true);
                }}
                className="font-bold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Register New Shop</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SEARCH & SELECT BRAND (Exact same style as Shop selector modal) */}
      {showBrandSearchModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[90vh] sm:max-h-[82vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            {/* Header */}
            <div className="p-3.5 sm:p-4 border-b border-slate-200 shrink-0 bg-slate-50">
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center text-amber-600">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Select Competitor Brand</h3>
                    <p className="text-[11px] text-slate-500">
                      {allCatalogBrands.length} brands cataloged across categories
                    </p>
                  </div>
                </div>
                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNewBrandName(brandSearchQuery.trim());
                      setNewBrandCategory(selectedCategory.name);
                      setNewBrandUnit(selectedCategory.unit);
                      setShowNewBrandModal(true);
                    }}
                    className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold px-2.5 py-1.5 rounded-lg flex items-center space-x-1 shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ New Brand</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBrandSearchModal(false)}
                    className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Instant Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  ref={brandSearchInputRef}
                  type="text"
                  value={brandSearchQuery}
                  onChange={(e) => setBrandSearchQuery(e.target.value)}
                  placeholder="Search brand name, variant, or category..."
                  className="w-full text-xs bg-white border border-slate-300 rounded-xl pl-9 pr-8 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-hidden text-slate-900 font-medium placeholder:text-slate-400"
                />
                {brandSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setBrandSearchQuery("")}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Filter Pills: Categories */}
              <div className="mt-2.5 flex items-center space-x-2 overflow-x-auto pb-1 text-xs scrollbar-none">
                <div className="shrink-0 flex items-center space-x-1 bg-white border border-slate-200 rounded-lg px-2 py-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">Category:</span>
                  <select
                    value={brandSearchCategoryFilter}
                    onChange={(e) => setBrandSearchCategoryFilter(e.target.value)}
                    className="bg-transparent text-[11px] font-bold text-slate-800 focus:outline-hidden cursor-pointer"
                  >
                    <option value="All">All Categories ({allCatalogBrands.length})</option>
                    {availableCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.brands.length})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Results List */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2 sm:p-3">
              {searchFilteredBrands.length === 0 ? (
                <div className="text-center py-10 px-4">
                  <Sparkles className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-800 mb-1">
                    No brands match {brandSearchQuery ? `"${brandSearchQuery}"` : "the selected filters"}
                  </p>
                  <p className="text-[11px] text-slate-500 mb-3">
                    Competitor not in the list? You can record them as custom brand.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleUseCustomBrand(brandSearchQuery.trim())}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 py-2 rounded-xl inline-flex items-center space-x-1.5 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {brandSearchQuery ? `+ Use "${brandSearchQuery}" as Brand` : "+ Custom Brand"}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {/* Quick Custom Option if user has typed something that isn't an exact match */}
                  {brandSearchQuery.trim() &&
                    !searchFilteredBrands.some(
                      (b) => b.brand.toLowerCase() === brandSearchQuery.trim().toLowerCase()
                    ) && (
                      <button
                        type="button"
                        onClick={() => handleUseCustomBrand(brandSearchQuery.trim())}
                        className="w-full text-left p-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-dashed border-amber-300 transition flex items-center justify-between"
                      >
                        <div>
                          <p className="text-xs font-bold text-amber-900">
                            + Use &ldquo;{brandSearchQuery.trim()}&rdquo; as custom brand
                          </p>
                          <p className="text-[10px] text-amber-700">
                            Record this unlisted competitor product
                          </p>
                        </div>
                        <span className="text-xs bg-amber-200 text-amber-800 font-bold px-2.5 py-1 rounded-lg">
                          Select
                        </span>
                      </button>
                    )}

                  {searchFilteredBrands.map((b) => {
                    const isSelected = selectedBrand === b.brand;
                    return (
                      <button
                        key={`${b.categoryId}-${b.brand}`}
                        type="button"
                        onClick={() => handleSelectBrandFromModal(b)}
                        className={`w-full text-left p-3 rounded-xl transition flex items-center justify-between border ${
                          isSelected
                            ? "bg-blue-50/80 border-blue-400 ring-1 ring-blue-400"
                            : "bg-white hover:bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div className="flex-1 min-w-0 pr-3">
                          <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                            {b.priority && (
                              <span className="text-[10px] bg-amber-500 text-white font-black px-2 py-0.5 rounded shadow-2xs shrink-0">
                                Priority #{b.priority}
                              </span>
                            )}
                            <h4 className="text-sm font-extrabold text-slate-900 break-words leading-tight">
                              {b.brand}
                            </h4>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full shrink-0">
                              {b.categoryName}
                            </span>
                            <span className="text-[10px] bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.5 rounded border border-emerald-200 shrink-0">
                              ~{b.typicalMargin}% Margin
                            </span>
                          </div>
                          {b.defaultProduct && (
                            <p className="text-[11px] text-blue-700 font-semibold mt-1 truncate">
                              Benchmark SKU: <span className="font-bold text-slate-800">{b.defaultProduct}</span>
                            </p>
                          )}
                          {b.variants.length > 0 && (
                            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                              <span className="font-medium text-slate-600">Variants:</span>{" "}
                              {b.variants.join(" • ")}
                            </p>
                          )}
                          {b.commonSizes.length > 0 && (
                            <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                              Common sizes: {b.commonSizes.map((s) => `${s}${b.unit}`).join(", ")}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0">
                          {isSelected ? (
                            <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </div>
                          ) : (
                            <div className="text-slate-300">
                              <ChevronRight className="w-4 h-4" />
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-500 font-medium">
                Showing {searchFilteredBrands.length} of {allCatalogBrands.length} brands
              </span>
              <button
                type="button"
                onClick={() => {
                  setNewBrandName(brandSearchQuery.trim());
                  setNewBrandCategory(selectedCategory.name);
                  setNewBrandUnit(selectedCategory.unit);
                  setShowNewBrandModal(true);
                }}
                className="font-bold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Brand</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD SHOP */}
      {showNewStoreModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-4 pb-3 border-b border-slate-100 shrink-0">
              <h3 className="text-sm font-bold text-slate-900">Add New Retail Shop</h3>
              <button
                type="button"
                onClick={() => {
                  setNewStoreError(null);
                  setShowNewStoreModal(false);
                }}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateStore} noValidate className="flex flex-col flex-1 min-h-0">
              <div className="p-4 space-y-3 overflow-y-auto flex-1">
                {/* AI VISION: SCAN SHOP BOARD / VISITING CARD */}
                <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-indigo-900 flex items-center space-x-1">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>Scan Shop Board / Card (Experimental)</span>
                      </span>
                      <span className="text-[10px] text-indigo-700 block">
                        Experimental trial — use with caution. Verify auto-filled details.
                      </span>
                    </div>
                    <div className="flex items-center space-x-1 shrink-0">
                      <label
                        className={`cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold px-2 py-1.5 rounded-lg flex items-center space-x-1 shadow-2xs transition ${
                          scanningStore ? "opacity-70 pointer-events-none" : ""
                        }`}
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{scanningStore ? "..." : "Camera"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleScanStoreImage}
                          disabled={scanningStore}
                          className="hidden"
                        />
                      </label>
                      <label
                        className={`cursor-pointer bg-white hover:bg-indigo-100 border border-indigo-300 text-indigo-800 text-[11px] font-bold px-2 py-1.5 rounded-lg flex items-center space-x-1 transition ${
                          scanningStore ? "opacity-70 pointer-events-none" : ""
                        }`}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Gallery</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleScanStoreImage}
                          disabled={scanningStore}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  {storeScanStatus && (
                    <p
                      className={`mt-1.5 text-[10px] font-semibold ${
                        storeScanStatus.type === "success" ? "text-emerald-700" : "text-rose-600"
                      }`}
                    >
                      {storeScanStatus.text}
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Shop Name *
                  </label>
                  <input
                    ref={newStoreNameRef}
                    type="text"
                    value={newStoreName}
                    onChange={(e) => {
                      setNewStoreName(e.target.value);
                      if (newStoreError) setNewStoreError(null);
                    }}
                    placeholder="e.g. Royal Beauty Centre, City Salon"
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>

                {/* Fuzzy Duplicate Shop Warning */}
                {potentialDuplicateStores.length > 0 && (
                  <div className="bg-amber-50 border border-amber-300 rounded-xl p-2.5 space-y-1.5">
                    <div className="flex items-center space-x-1.5 text-[11px] font-bold text-amber-900">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Possible Existing Shop Found — Tap to Select Instead:</span>
                    </div>
                    <div className="space-y-1">
                      {potentialDuplicateStores.map((dup) => (
                        <button
                          key={dup.id}
                          type="button"
                          onClick={() => {
                            selectStore(dup.id);
                            setNewStoreError(null);
                            setShowNewStoreModal(false);
                            setShowStoreSearchModal(false);
                            setNewStoreName("");
                          }}
                          className="w-full text-left bg-white hover:bg-amber-100/70 border border-amber-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between transition"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="text-xs font-bold text-slate-900 block truncate">
                              {dup.name}
                            </span>
                            <span className="text-[10px] text-slate-500 block truncate">
                              {dup.district} &bull; {dup.area}
                            </span>
                          </div>
                          <span className="text-[10px] font-bold text-blue-600 shrink-0">
                            Use This &rarr;
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                      Owner Name
                    </label>
                    <input
                      type="text"
                      value={newStoreOwner}
                      onChange={(e) => setNewStoreOwner(e.target.value)}
                      placeholder="e.g. Ramesh Kumar"
                      className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                      Phone / Tel
                    </label>
                    <input
                      type="tel"
                      value={newStorePhone}
                      onChange={(e) => setNewStorePhone(e.target.value)}
                      placeholder="e.g. 9847012345"
                      className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Channel Type
                  </label>
                  <select
                    value={newStoreType}
                    onChange={(e) => setNewStoreType(e.target.value as StoreType)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2"
                  >
                    {STORE_TYPES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                      District (Kerala) *
                    </label>
                    <select
                      value={normalizeValidSelectDistrict(newStoreDistrict)}
                      onChange={(e) => setNewStoreDistrict(e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-medium"
                    >
                      {KERALA_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                      <option value="Other">Other / Outside Kerala</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                      State
                    </label>
                    <input
                      type="text"
                      value={newStoreState}
                      onChange={(e) => setNewStoreState(e.target.value)}
                      placeholder="Kerala"
                      className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Area / Street *
                  </label>
                  <input
                    ref={newStoreAreaRef}
                    type="text"
                    value={newStoreArea}
                    onChange={(e) => {
                      setNewStoreArea(e.target.value);
                      if (newStoreError) setNewStoreError(null);
                    }}
                    placeholder="e.g. Edappally, MG Road"
                    className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5"
                  />
                </div>
              </div>

              {/* Sticky Footer with Clear Validation Message */}
              <div className="p-3.5 border-t border-slate-200 bg-slate-50 shrink-0 space-y-2">
                {newStoreError && (
                  <p className="text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                    {newStoreError}
                  </p>
                )}
                <div className="flex justify-end space-x-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNewStoreError(null);
                      setShowNewStoreModal(false);
                    }}
                    className="text-xs px-3 py-2 rounded-lg text-slate-600 hover:bg-slate-200/70 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2 rounded-lg shadow-xs"
                  >
                    Add &amp; Select
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD PRODUCT CATEGORY TO NETWORK */}
      {showNewCategoryModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl p-4 sm:p-5 max-w-sm w-full shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Add Category to Network</h3>
                  <p className="text-[10px] text-slate-500">Available to all sales reps on every device</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNewCategoryModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCategory} className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g. Bath Soap, Toothpaste, Energy Drinks"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-medium"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Unit of Measure *
                </label>
                <select
                  value={newCatUnit}
                  onChange={(e) => setNewCatUnit(e.target.value as UnitType)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 font-semibold"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Common Pack Sizes (comma-separated)
                </label>
                <input
                  type="text"
                  value={newCatSizes}
                  onChange={(e) => setNewCatSizes(e.target.value)}
                  placeholder="e.g. 50, 100, 150, 250"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-medium"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowNewCategoryModal(false)}
                  className="text-xs px-3 py-2 rounded-lg text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-lg shadow-xs"
                >
                  Save Category to Network
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD BRAND TO NETWORK */}
      {showNewBrandModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl p-4 sm:p-5 max-w-sm w-full shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center text-amber-600">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Add Brand to Network</h3>
                  <p className="text-[10px] text-slate-500">Every sales rep can search &amp; select this brand</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNewBrandModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateBrand} className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Competitor Brand Name *
                </label>
                <input
                  type="text"
                  required
                  value={newBrandName}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  placeholder="e.g. Livon, Streax, Biotique, Mamaearth"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-medium"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Product Category *
                </label>
                <select
                  value={newBrandCategory || selectedCategory.name}
                  onChange={(e) => setNewBrandCategory(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 font-semibold"
                >
                  {availableCategories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Variants / Formulations (comma-separated)
                </label>
                <input
                  type="text"
                  value={newBrandVariants}
                  onChange={(e) => setNewBrandVariants(e.target.value)}
                  placeholder="e.g. Keratin Smooth, Damage Protection, Herbal"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Typical Margin %
                  </label>
                  <input
                    type="number"
                    value={newBrandMargin}
                    onChange={(e) => setNewBrandMargin(e.target.value)}
                    placeholder="e.g. 25"
                    className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 font-medium"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Sizes ({selectedCategory.unit})
                  </label>
                  <input
                    type="text"
                    value={newBrandSizes}
                    onChange={(e) => setNewBrandSizes(e.target.value)}
                    placeholder="e.g. 100, 200"
                    className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 font-medium"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowNewBrandModal(false)}
                  className="text-xs px-3 py-2 rounded-lg text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-lg shadow-xs"
                >
                  Save Brand to Network
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
