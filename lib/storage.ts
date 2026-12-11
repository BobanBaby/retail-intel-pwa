import {
  AuditRecord,
  Store,
  CustomBrandEntry,
  CustomCategoryEntry,
  ProductCategoryConfig,
  PRODUCT_CATEGORIES,
} from "./types";

const STORES_STORAGE_KEY = "fieldintel_stores_clean_v3";
const AUDITS_STORAGE_KEY = "fieldintel_audits_clean_v3";
const CUSTOM_CATEGORIES_KEY = "fieldintel_custom_categories_v3";
const CUSTOM_BRANDS_KEY = "fieldintel_custom_brands_v3";
const ADMIN_PIN_STORAGE_KEY = "fieldintel_admin_custom_pin";
const ALLOW_REP_CATEGORY_KEY = "fieldintel_allow_rep_category";

export function getAllowRepAddCategory(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(ALLOW_REP_CATEGORY_KEY) === "true";
  } catch (err) {
    return false;
  }
}

export async function saveAllowRepAddCategory(allowed: boolean): Promise<boolean> {
  if (typeof window !== "undefined") {
    localStorage.setItem(ALLOW_REP_CATEGORY_KEY, allowed ? "true" : "false");
  }
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_category_policy", allowed }),
    });
    if (res.ok) {
      const data = await res.json();
      return Boolean(data.allowRepAddCategory);
    }
  } catch (err) {
    console.warn("Failed to sync category policy to server:", err);
  }
  return allowed;
}

export function getAdminPin(): string {
  if (typeof window === "undefined") return "9999";
  try {
    return localStorage.getItem(ADMIN_PIN_STORAGE_KEY) || "9999";
  } catch (err) {
    return "9999";
  }
}

export async function saveAdminPin(newPin: string): Promise<string> {
  const clean = newPin.trim();
  if (typeof window !== "undefined") {
    localStorage.setItem(ADMIN_PIN_STORAGE_KEY, clean);
  }
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_admin_pin", pin: clean }),
    });
    if (res.ok) {
      const data = await res.json();
      return data.adminPin || clean;
    }
  } catch (err) {
    console.warn("Failed to sync admin PIN to server:", err);
  }
  return clean;
}

export function getCustomCategories(): CustomCategoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CUSTOM_CATEGORIES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

export function saveCustomCategory(cat: CustomCategoryEntry): CustomCategoryEntry[] {
  const current = getCustomCategories();
  const exists = current.find((c) => c.name.trim().toLowerCase() === cat.name.trim().toLowerCase());
  const updated = exists
    ? current.map((c) => (c.name.trim().toLowerCase() === cat.name.trim().toLowerCase() ? cat : c))
    : [...current, cat];
  if (typeof window !== "undefined") {
    localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function getCustomBrands(): CustomBrandEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CUSTOM_BRANDS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

export function saveCustomBrand(brand: CustomBrandEntry): CustomBrandEntry[] {
  const current = getCustomBrands();
  const brandKey = `${(brand.category || "General").toLowerCase()}:::${brand.brand.trim().toLowerCase()}`;
  const existsIndex = current.findIndex(
    (b) => `${(b.category || "General").toLowerCase()}:::${b.brand.trim().toLowerCase()}` === brandKey
  );

  let updated: CustomBrandEntry[];
  if (existsIndex >= 0) {
    const existing = current[existsIndex];
    const variants = Array.from(new Set([...existing.variants, ...brand.variants]));
    const commonSizes = Array.from(new Set([...existing.commonSizes, ...brand.commonSizes]));
    updated = [...current];
    updated[existsIndex] = { ...existing, ...brand, variants, commonSizes };
  } else {
    updated = [...current, brand];
  }

  if (typeof window !== "undefined") {
    localStorage.setItem(CUSTOM_BRANDS_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function deleteCustomBrand(brandName: string, category?: string): CustomBrandEntry[] {
  const current = getCustomBrands();
  const targetBrand = brandName.trim().toLowerCase();
  const targetCat = category ? category.trim().toLowerCase() : null;

  const updated = current.filter((b) => {
    const bName = b.brand.trim().toLowerCase();
    const bCat = (b.category || "").trim().toLowerCase();
    if (targetCat) {
      return !(bName === targetBrand && bCat === targetCat);
    }
    return bName !== targetBrand;
  });

  if (typeof window !== "undefined") {
    localStorage.setItem(CUSTOM_BRANDS_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function deleteCustomCategory(categoryName: string): CustomCategoryEntry[] {
  const current = getCustomCategories();
  const target = categoryName.trim().toLowerCase();
  const updated = current.filter(
    (c) => c.name.trim().toLowerCase() !== target && c.id.toLowerCase() !== target
  );

  if (typeof window !== "undefined") {
    localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(updated));
  }
  return updated;
}

export async function deleteBrandFromNetwork(brandName: string, category?: string): Promise<{ success: boolean; brands: CustomBrandEntry[] }> {
  deleteCustomBrand(brandName, category);
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_brand", brandName, category, isAdmin: true }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.brands && typeof window !== "undefined") {
        localStorage.setItem(CUSTOM_BRANDS_KEY, JSON.stringify(data.brands));
      }
      return { success: true, brands: data.brands || getCustomBrands() };
    }
  } catch (err) {
    console.warn("deleteBrandFromNetwork failed on server:", err);
  }
  return { success: true, brands: getCustomBrands() };
}

export async function deleteCategoryFromNetwork(
  categoryName: string,
  reassignToCategory?: string
): Promise<{
  success: boolean;
  categories: CustomCategoryEntry[];
  brands: CustomBrandEntry[];
  audits?: AuditRecord[];
}> {
  deleteCustomCategory(categoryName);
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "delete_category",
        categoryName,
        reassignToCategory,
        isAdmin: true,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.categories) {
        safeLocalSetItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(data.categories));
      }
      if (data.brands) {
        safeLocalSetItem(CUSTOM_BRANDS_KEY, JSON.stringify(data.brands));
      }
      if (data.audits) {
        saveAuditsToLocalCache(data.audits);
      }
      return {
        success: true,
        categories: data.categories || getCustomCategories(),
        brands: data.brands || getCustomBrands(),
        audits: data.audits,
      };
    }
  } catch (err) {
    console.warn("deleteCategoryFromNetwork failed on server:", err);
  }
  return {
    success: true,
    categories: getCustomCategories(),
    brands: getCustomBrands(),
  };
}

export async function reassignAuditCategory(
  auditId: string,
  newCategory: string
): Promise<{ success: boolean; audits?: AuditRecord[] }> {
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reassign_audit_category",
        auditId,
        newCategory,
        isAdmin: true,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.audits) {
        saveAuditsToLocalCache(data.audits);
      }
      return { success: true, audits: data.audits };
    }
  } catch (err) {
    console.warn("reassignAuditCategory failed:", err);
  }
  return { success: false };
}

export async function deleteStoreFromNetwork(storeId: string): Promise<{ success: boolean; stores: Store[] }> {
  const current = getStores();
  const updated = current.filter((s) => s.id !== storeId);
  safeLocalSetItem(STORES_STORAGE_KEY, JSON.stringify(updated));
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_store", storeId, isAdmin: true }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.stores) {
        safeLocalSetItem(STORES_STORAGE_KEY, JSON.stringify(data.stores));
      }
      return { success: true, stores: data.stores || updated };
    }
  } catch (err) {
    console.warn("deleteStoreFromNetwork failed on server:", err);
  }
  return { success: true, stores: updated };
}

export async function deleteAuditFromNetwork(auditId: string): Promise<{ success: boolean; audits: AuditRecord[] }> {
  const updated = deleteAudit(auditId);
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_audit", auditId, isAdmin: true }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.audits) {
        saveAuditsToLocalCache(data.audits);
      }
      return { success: true, audits: data.audits || updated };
    }
  } catch (err) {
    console.warn("deleteAuditFromNetwork failed on server:", err);
  }
  return { success: true, audits: updated };
}

export async function saveBrandToNetwork(brand: CustomBrandEntry): Promise<{ success: boolean; brands: CustomBrandEntry[] }> {
  saveCustomBrand(brand);
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brands: [brand], isAdmin: true }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.brands && typeof window !== "undefined") {
        localStorage.setItem(CUSTOM_BRANDS_KEY, JSON.stringify(data.brands));
      }
      return { success: true, brands: data.brands || getCustomBrands() };
    }
  } catch (err) {
    console.warn("saveBrandToNetwork failed:", err);
  }
  return { success: true, brands: getCustomBrands() };
}

export async function saveCategoryToNetwork(cat: CustomCategoryEntry): Promise<{ success: boolean; categories: CustomCategoryEntry[] }> {
  saveCustomCategory(cat);
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categories: [cat], isAdmin: true }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.categories && typeof window !== "undefined") {
        localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(data.categories));
      }
      return { success: true, categories: data.categories || getCustomCategories() };
    }
  } catch (err) {
    console.warn("saveCategoryToNetwork failed:", err);
  }
  return { success: true, categories: getCustomCategories() };
}

export async function mergeDistrictOnNetwork(
  sourceDistrict: string,
  targetDistrict: string
): Promise<{ success: boolean; audits: AuditRecord[]; stores: Store[] }> {
  const srcKey = sourceDistrict.trim().toLowerCase();
  const cleanTarget = targetDistrict.trim();

  const updatedAudits = getAudits().map((a) =>
    (a.district || "Unassigned").trim().toLowerCase() === srcKey
      ? { ...a, district: cleanTarget }
      : a
  );
  const updatedStores = getStores().map((s) =>
    (s.district || "Unassigned").trim().toLowerCase() === srcKey
      ? { ...s, district: cleanTarget }
      : s
  );

  saveAuditsToLocalCache(updatedAudits);
  safeLocalSetItem(STORES_STORAGE_KEY, JSON.stringify(updatedStores));

  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "merge_district",
        sourceDistrict,
        targetDistrict: cleanTarget,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.audits) saveAuditsToLocalCache(data.audits);
      if (data.stores) safeLocalSetItem(STORES_STORAGE_KEY, JSON.stringify(data.stores));
      return {
        success: true,
        audits: data.audits || updatedAudits,
        stores: data.stores || updatedStores,
      };
    }
  } catch (err) {
    console.warn("mergeDistrictOnNetwork failed on server:", err);
  }
  return { success: true, audits: updatedAudits, stores: updatedStores };
}

export async function mergeRepOnNetwork(
  sourceRep: string,
  targetRep: string
): Promise<{ success: boolean; audits: AuditRecord[]; stores: Store[] }> {
  const srcKey = sourceRep.trim().toLowerCase();
  const cleanTarget = targetRep.trim();

  const updatedAudits = getAudits().map((a) =>
    (a.repName || "").trim().toLowerCase() === srcKey ? { ...a, repName: cleanTarget } : a
  );
  const updatedStores = getStores().map((s) =>
    (s.addedByRep || "").trim().toLowerCase() === srcKey ? { ...s, addedByRep: cleanTarget } : s
  );

  saveAuditsToLocalCache(updatedAudits);
  safeLocalSetItem(STORES_STORAGE_KEY, JSON.stringify(updatedStores));

  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "merge_rep",
        sourceRep,
        targetRep: cleanTarget,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.audits) saveAuditsToLocalCache(data.audits);
      if (data.stores) safeLocalSetItem(STORES_STORAGE_KEY, JSON.stringify(data.stores));
      return {
        success: true,
        audits: data.audits || updatedAudits,
        stores: data.stores || updatedStores,
      };
    }
  } catch (err) {
    console.warn("mergeRepOnNetwork failed on server:", err);
  }
  return { success: true, audits: updatedAudits, stores: updatedStores };
}

export async function deleteRepOnNetwork(
  repName: string
): Promise<{ success: boolean; audits: AuditRecord[]; stores: Store[] }> {
  const targetKey = repName.trim().toLowerCase();
  const remainingAudits = getAudits().filter(
    (a) => (a.repName || "").trim().toLowerCase() !== targetKey
  );
  const remainingStoreIds = new Set(remainingAudits.map((a) => a.storeId).filter(Boolean));
  const remainingStores = getStores().filter((s) => {
    const addedByTarget = (s.addedByRep || "").trim().toLowerCase() === targetKey;
    return !addedByTarget || remainingStoreIds.has(s.id);
  });

  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "delete_rep",
        repName,
        isAdmin: true,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.audits) saveAuditsToLocalCache(data.audits);
      if (data.stores) safeLocalSetItem(STORES_STORAGE_KEY, JSON.stringify(data.stores));
      return {
        success: true,
        audits: data.audits || remainingAudits,
        stores: data.stores || remainingStores,
      };
    }
  } catch (err) {
    console.warn("deleteRepOnNetwork failed on server:", err);
  }
  return { success: false, audits: getAudits(), stores: getStores() };
}

// Build merged dynamic product categories combining:
// 1) Base static PRODUCT_CATEGORIES
// 2) Custom categories added by any rep
// 3) Custom brands added by any rep
// 4) Any brand/category/variant harvested from audits
export function buildMergedProductCategories(
  customCategories: CustomCategoryEntry[] = [],
  customBrands: CustomBrandEntry[] = [],
  audits: AuditRecord[] = [],
  allowRepAddCategory: boolean = false,
  isAdminView: boolean = false
): ProductCategoryConfig[] {
  const catMap = new Map<string, ProductCategoryConfig>();

  PRODUCT_CATEGORIES.forEach((cat) => {
    // If category creation is disabled for reps, hide "other-fmcg" / "Other Category"
    if (!allowRepAddCategory && (cat.id === "other-fmcg" || cat.id === "general-fmcg")) {
      return;
    }
    catMap.set(cat.name.toLowerCase(), {
      ...cat,
      brands: cat.brands.map((b) => ({
        ...b,
        priority: b.priority,
        defaultProduct: b.defaultProduct,
        variants: [...b.variants],
        commonSizes: [...b.commonSizes],
      })),
    });
  });

  // 1. Merge custom categories
  // When rep category creation is locked (!allowRepAddCategory), hide rep-added categories from reps
  // while still showing them in Admin view so Admin can review, migrate, or delete them.
  customCategories.forEach((cc) => {
    if (!cc || !cc.name) return;
    const isAdminAdded = cc.addedByRep === "Admin (Executive)";
    if (!allowRepAddCategory && !isAdminView && !isAdminAdded) {
      return;
    }
    const key = cc.name.trim().toLowerCase();
    if (!catMap.has(key)) {
      catMap.set(key, {
        id: cc.id || key.replace(/[^a-z0-9]+/g, "-"),
        name: cc.name.trim(),
        unit: cc.unit || "ml",
        unitStepLabel: cc.unitStepLabel || `per 100${cc.unit || "ml"}`,
        defaultSizes: cc.defaultSizes?.length ? cc.defaultSizes : [50, 100, 200],
        brands: [],
      });
    }
  });

  // 2. Merge custom brands & variants into existing categories
  customBrands.forEach((cb) => {
    if (!cb || !cb.brand) return;
    const catName = cb.category || "General FMCG";
    const catKey = catName.trim().toLowerCase();
    let cat = catMap.get(catKey);
    if (!cat) {
      for (const c of catMap.values()) {
        if (c.id === cb.category) {
          cat = c;
          break;
        }
      }
    }
    if (!cat) {
      if (allowRepAddCategory) {
        cat = {
          id: catKey.replace(/[^a-z0-9]+/g, "-"),
          name: catName,
          unit: cb.unit || "ml",
          unitStepLabel: `per 100${cb.unit || "ml"}`,
          defaultSizes: cb.commonSizes?.length ? cb.commonSizes : [50, 100, 200],
          brands: [],
        };
        catMap.set(catKey, cat);
      } else {
        return;
      }
    }

    const existingBrand = cat.brands.find(
      (b) => b.brand.toLowerCase() === cb.brand.trim().toLowerCase()
    );
    if (existingBrand) {
      (cb.variants || []).forEach((v) => {
        if (v && !existingBrand.variants.some((ev) => ev.toLowerCase() === v.toLowerCase())) {
          existingBrand.variants.push(v);
        }
      });
      (cb.commonSizes || []).forEach((s) => {
        if (s && !existingBrand.commonSizes.includes(s)) {
          existingBrand.commonSizes.push(s);
          existingBrand.commonSizes.sort((a, b) => a - b);
        }
      });
    } else {
      cat.brands.push({
        brand: cb.brand.trim(),
        priority: cb.priority,
        defaultProduct: cb.defaultProduct,
        variants: cb.variants?.length ? [...cb.variants] : ["Standard"],
        commonSizes: cb.commonSizes?.length ? [...cb.commonSizes] : [100],
        typicalMargin: cb.typicalMargin || 20,
      });
    }
  });

  // 3. Harvest brands and variants from audits (do NOT harvest rogue categories from audits)
  audits.forEach((audit) => {
    if (!audit.category || !audit.brand || audit.brand === "Other") return;
    const catKey = audit.category.trim().toLowerCase();
    let cat = catMap.get(catKey);
    // Strict guard: do not create rogue categories from audit typos!
    if (!cat) return;

    const brandName = audit.brand.trim();
    let brandConfig = cat.brands.find(
      (b) => b.brand.toLowerCase() === brandName.toLowerCase()
    );
    if (!brandConfig) {
      brandConfig = {
        brand: brandName,
        variants: audit.variant ? [audit.variant.trim()] : ["Standard"],
        commonSizes: audit.packSize ? [audit.packSize] : [100],
        typicalMargin: audit.retailerMarginPct ? Math.round(audit.retailerMarginPct) : 20,
      };
      cat.brands.push(brandConfig);
    } else {
      if (
        audit.variant &&
        !brandConfig.variants.some((v) => v.toLowerCase() === audit.variant.trim().toLowerCase())
      ) {
        brandConfig.variants.push(audit.variant.trim());
      }
      if (audit.packSize && !brandConfig.commonSizes.includes(audit.packSize)) {
        brandConfig.commonSizes.push(audit.packSize);
        brandConfig.commonSizes.sort((a, b) => a - b);
      }
    }
  });

  // Sort brands in each category: Priority 1, 2, 3... first, followed by others
  catMap.forEach((cat) => {
    cat.brands.sort((a, b) => {
      const pA = a.priority ?? 999;
      const pB = b.priority ?? 999;
      if (pA !== pB) return pA - pB;
      return a.brand.localeCompare(b.brand);
    });
  });

  return Array.from(catMap.values());
}

export function getStores(): Store[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORES_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORES_STORAGE_KEY, JSON.stringify([]));
      return [];
    }
    return JSON.parse(raw);
  } catch (err) {
    console.error("Failed to load stores from storage", err);
    return [];
  }
}

function safeLocalSetItem(key: string, value: string): boolean {
  if (typeof window === "undefined") return true;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    console.warn("localStorage quota exceeded, pruning synced photo cache:", err);
    try {
      const rawAudits = localStorage.getItem(AUDITS_STORAGE_KEY);
      if (rawAudits) {
        const parsed = JSON.parse(rawAudits) as AuditRecord[];
        const pruned = parsed.map((a) => (a.synced && a.photoData ? { ...a, photoData: undefined } : a));
        localStorage.setItem(AUDITS_STORAGE_KEY, JSON.stringify(pruned));
      }
      localStorage.setItem(key, value);
      return true;
    } catch (retryErr) {
      console.error("Failed to persist to localStorage even after pruning:", retryErr);
      return false;
    }
  }
}

function saveAuditsToLocalCache(audits: AuditRecord[]): void {
  if (typeof window === "undefined") return;
  if (!safeLocalSetItem(AUDITS_STORAGE_KEY, JSON.stringify(audits))) {
    const slimAudits = audits.map((a) => ({ ...a, photoData: undefined }));
    safeLocalSetItem(AUDITS_STORAGE_KEY, JSON.stringify(slimAudits));
  }
}

export function saveStore(store: Store): Store[] {
  const current = getStores();
  const exists = current.find((s) => s.id === store.id);
  const updated = exists
    ? current.map((s) => (s.id === store.id ? store : s))
    : [store, ...current];
  safeLocalSetItem(STORES_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

export function getAudits(): AuditRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(AUDITS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(AUDITS_STORAGE_KEY, JSON.stringify([]));
      return [];
    }
    return JSON.parse(raw);
  } catch (err) {
    console.error("Failed to load audits from storage", err);
    return [];
  }
}

export function saveAudit(audit: AuditRecord): AuditRecord[] {
  const current = getAudits();
  const updated = [audit, ...current];
  safeLocalSetItem(AUDITS_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

export function deleteAudit(id: string): AuditRecord[] {
  const current = getAudits();
  const updated = current.filter((a) => a.id !== id);
  saveAuditsToLocalCache(updated);
  return updated;
}

export async function updateAuditOnNetwork(
  auditId: string,
  patch: Partial<Pick<AuditRecord, "mrp" | "shelfFacings" | "shelfPosition" | "turnoverSpeed" | "notes">>,
  repName?: string
): Promise<{ success: boolean; audits: AuditRecord[] }> {
  const local = getAudits().map((a) => {
    if (a.id !== auditId) return a;
    const nextMrp = patch.mrp !== undefined && patch.mrp > 0 ? patch.mrp : a.mrp;
    const nextCustomerPrice = a.customerPrice === a.mrp ? nextMrp : a.customerPrice;
    const nextMarginPct =
      a.retailerCost > 0 && nextMrp > 0
        ? parseFloat((((nextMrp - a.retailerCost) / nextMrp) * 100).toFixed(2))
        : a.retailerMarginPct;

    return {
      ...a,
      mrp: nextMrp,
      customerPrice: nextCustomerPrice,
      retailerMarginPct: nextMarginPct,
      shelfFacings: patch.shelfFacings !== undefined ? patch.shelfFacings : a.shelfFacings,
      shelfPosition: patch.shelfPosition !== undefined ? patch.shelfPosition : a.shelfPosition,
      turnoverSpeed: patch.turnoverSpeed !== undefined ? patch.turnoverSpeed : a.turnoverSpeed,
      notes: patch.notes !== undefined ? patch.notes : a.notes,
    };
  });

  saveAuditsToLocalCache(local);

  try {
    await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_audit", auditId, patch, repName }),
    });
  } catch (err) {
    console.warn("updateAuditOnNetwork failed on server:", err);
  }

  return { success: true, audits: local };
}

// Push local records to Central Repo and pull authorized scope
export async function syncWithCentralRepo(
  repName?: string,
  isAdmin: boolean = false
): Promise<{
  success: boolean;
  audits: AuditRecord[];
  stores: Store[];
  categories: CustomCategoryEntry[];
  brands: CustomBrandEntry[];
  allowRepAddCategory?: boolean;
  resolvedRepName?: string;
  message: string;
}> {
  const localAudits = getAudits();
  const localStores = getStores();
  const localCategories = getCustomCategories();
  const localBrands = getCustomBrands();

  // Step 1: Check which local audits/stores are actually present on the server
  // so missed syncs are recovered, while already-synced audits & old photos are never re-uploaded.
  let serverAuditIds: Set<string> | null = null;
  let serverStoreIds: Set<string> | null = null;
  let serverCatKeys: Set<string> | null = null;
  let serverBrandKeys: Set<string> | null = null;
  let precheckData: any = null;

  try {
    const checkUrl = isAdmin
      ? "/api/sync?isAdmin=true"
      : `/api/sync?repName=${encodeURIComponent(repName || "")}`;
    const checkRes = await fetch(checkUrl, { cache: "no-store" });
    if (checkRes.ok) {
      const checkJson = await checkRes.json();
      if (checkJson?.success && Array.isArray(checkJson.audits) && Array.isArray(checkJson.stores)) {
        precheckData = checkJson;
        serverAuditIds = new Set((checkJson.audits as AuditRecord[]).map((a) => a.id));
        serverStoreIds = new Set((checkJson.stores as Store[]).map((s) => s.id));
        serverCatKeys = new Set(
          ((checkJson.categories || []) as CustomCategoryEntry[]).map((c) => c.name.trim().toLowerCase())
        );
        serverBrandKeys = new Set(
          ((checkJson.brands || []) as CustomBrandEntry[]).map(
            (b) => `${(b.category || "General").toLowerCase()}:::${b.brand.toLowerCase()}`
          )
        );
      }
    }
  } catch {
    // Precheck failed (offline or transient); fall back to !a.synced filter below
  }

  // Upload audits that are unsynced OR missing from the server
  const auditsToUpload = localAudits.filter(
    (a) => !a.synced || (serverAuditIds !== null && !serverAuditIds.has(a.id))
  );
  const storesToUpload =
    serverStoreIds !== null
      ? localStores.filter((s) => !serverStoreIds!.has(s.id))
      : localStores;
  const categoriesToUpload =
    serverCatKeys !== null
      ? localCategories.filter((c) => !serverCatKeys!.has(c.name.trim().toLowerCase()))
      : localCategories;
  const brandsToUpload =
    serverBrandKeys !== null
      ? localBrands.filter(
          (b) =>
            !serverBrandKeys!.has(
              `${(b.category || "General").toLowerCase()}:::${b.brand.toLowerCase()}`
            )
        )
      : localBrands;

  // If everything local is already on the server, skip POST completely and apply latest server state
  if (
    precheckData &&
    auditsToUpload.length === 0 &&
    storesToUpload.length === 0 &&
    categoriesToUpload.length === 0 &&
    brandsToUpload.length === 0
  ) {
    if (typeof window !== "undefined") {
      saveAuditsToLocalCache(precheckData.audits);
      safeLocalSetItem(STORES_STORAGE_KEY, JSON.stringify(precheckData.stores));
      if (precheckData.categories) {
        safeLocalSetItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(precheckData.categories));
      }
      if (precheckData.brands) {
        safeLocalSetItem(CUSTOM_BRANDS_KEY, JSON.stringify(precheckData.brands));
      }
      if (precheckData.allowRepAddCategory !== undefined) {
        safeLocalSetItem(
          ALLOW_REP_CATEGORY_KEY,
          precheckData.allowRepAddCategory ? "true" : "false"
        );
      }
      if (!isAdmin && precheckData.resolvedRepName) {
        safeLocalSetItem("fieldintel_active_rep_v3", precheckData.resolvedRepName);
      }
    }
    return {
      success: true,
      audits: precheckData.audits,
      stores: precheckData.stores,
      categories: precheckData.categories || [],
      brands: precheckData.brands || [],
      allowRepAddCategory: Boolean(precheckData.allowRepAddCategory),
      resolvedRepName: !isAdmin ? precheckData.resolvedRepName : undefined,
      message: isAdmin
        ? `Admin: Synced ${precheckData.totalAudits} total audits across all reps!`
        : `Synced your territory audits to Central Repository!`,
    };
  }

  // Step 2: Upload only missing/unsynced audits in small batches to stay under Vercel's 4.5MB limit
  const BATCH_SIZE = 5;
  const auditBatches: AuditRecord[][] = [];
  if (auditsToUpload.length === 0) {
    auditBatches.push([]);
  } else {
    for (let i = 0; i < auditsToUpload.length; i += BATCH_SIZE) {
      auditBatches.push(auditsToUpload.slice(i, i + BATCH_SIZE));
    }
  }

  let postError = "";
  try {
    let finalData: any = null;
    for (let idx = 0; idx < auditBatches.length; idx++) {
      const isLastBatch = idx === auditBatches.length - 1;
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audits: auditBatches[idx],
          stores: isLastBatch ? storesToUpload : [],
          categories: isLastBatch ? categoriesToUpload : [],
          brands: isLastBatch ? brandsToUpload : [],
          repName: repName || "",
          isAdmin: isAdmin,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        postError = errJson?.error || `HTTP ${res.status}`;
        console.warn("POST /api/sync failed:", postError);
        finalData = null;
        break;
      }

      const data = await res.json();
      if (!data.success || !data.audits || !data.stores) {
        postError = data?.error || "Sync returned unexpected response";
        finalData = null;
        break;
      }
      finalData = data;
    }

    if (finalData) {
      const data = finalData;
      if (typeof window !== "undefined") {
        saveAuditsToLocalCache(data.audits);
        safeLocalSetItem(STORES_STORAGE_KEY, JSON.stringify(data.stores));
        if (data.categories) {
          safeLocalSetItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(data.categories));
        }
        if (data.brands) {
          safeLocalSetItem(CUSTOM_BRANDS_KEY, JSON.stringify(data.brands));
        }
        if (data.allowRepAddCategory !== undefined) {
          safeLocalSetItem(
            ALLOW_REP_CATEGORY_KEY,
            data.allowRepAddCategory ? "true" : "false"
          );
        }
        if (!isAdmin && data.resolvedRepName) {
          safeLocalSetItem("fieldintel_active_rep_v3", data.resolvedRepName);
        }
      }
      return {
        success: true,
        audits: data.audits,
        stores: data.stores,
        categories: data.categories || [],
        brands: data.brands || [],
        allowRepAddCategory: Boolean(data.allowRepAddCategory),
        resolvedRepName: !isAdmin ? data.resolvedRepName : undefined,
        message: isAdmin
          ? `Admin: Synced ${data.totalAudits} total audits across all reps!`
          : `Synced your territory audits to Central Repository!`,
      };
    }
  } catch (err: any) {
    postError = err?.message || "Network error";
    console.warn("Server sync unreachable, keeping local audits queued:", err);
  }

  // Fallback: if POST failed, try read-only GET so reps still receive stores, categories & brands
  try {
    const getUrl = isAdmin
      ? "/api/sync?isAdmin=true"
      : `/api/sync?repName=${encodeURIComponent(repName || "")}`;
    const getRes = await fetch(getUrl);
    if (getRes.ok) {
      const data = await getRes.json();
      if (data.success && data.audits && data.stores) {
        // Merge any unsynced local audits/stores on top so nothing local is hidden
        const serverAuditIds = new Set((data.audits as AuditRecord[]).map((a) => a.id));
        const unsyncedLocal = localAudits.filter((a) => !serverAuditIds.has(a.id));
        const mergedAudits = [...unsyncedLocal, ...(data.audits as AuditRecord[])];

        const serverStoreIds = new Set((data.stores as Store[]).map((s) => s.id));
        const unsyncedStores = localStores.filter((s) => !serverStoreIds.has(s.id));
        const mergedStores = [...unsyncedStores, ...(data.stores as Store[])];

        return {
          success: true,
          audits: mergedAudits,
          stores: mergedStores,
          categories: data.categories || localCategories,
          brands: data.brands || localBrands,
          allowRepAddCategory:
            data.allowRepAddCategory !== undefined
              ? Boolean(data.allowRepAddCategory)
              : getAllowRepAddCategory(),
          resolvedRepName: !isAdmin ? data.resolvedRepName : undefined,
          message:
            unsyncedLocal.length > 0
              ? `Pending upload (${postError || "retry"}): loaded central catalog.`
              : "Loaded latest central catalog.",
        };
      }
    }
  } catch (getErr) {
    console.warn("Fallback GET /api/sync also failed:", getErr);
  }

  // Server unreachable or failed: keep audits queued (do not falsely mark synced)
  return {
    success: false,
    audits: localAudits,
    stores: localStores,
    categories: localCategories,
    brands: localBrands,
    allowRepAddCategory: getAllowRepAddCategory(),
    message: "Server sync failed or offline. Local audits remain queued for retry.",
  };
}

export async function resetSystemFresh(): Promise<{ success: boolean; message: string }> {
  try {
    await fetch("/api/sync", {
      method: "DELETE",
    });
  } catch (err) {
    console.warn("Server reset call failed:", err);
  }

  if (typeof window !== "undefined") {
    localStorage.removeItem(STORES_STORAGE_KEY);
    localStorage.removeItem(AUDITS_STORAGE_KEY);
  }

  return {
    success: true,
    message: "System reset to 100% fresh clean state.",
  };
}

export function clearAllLocalData(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem(STORES_STORAGE_KEY);
    localStorage.removeItem(AUDITS_STORAGE_KEY);
    localStorage.removeItem("fieldintel_active_rep_v3");
  }
}

// Client-side image compressor
export async function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const maxWidth = 500;
        const maxHeight = 500;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(event.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.55);
        resolve(dataUrl);
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

// Export audits to CSV for Excel / Google Sheets (iOS Safari, iOS PWA, Android, Desktop compatible)
export function exportAuditsToCSV(audits: AuditRecord[]): void {
  const escapeCsv = (val: string | number | undefined | null) =>
    `"${String(val ?? "").replace(/"/g, '""')}"`;

  const headers = [
    "Audit ID",
    "Category",
    "Timestamp",
    "Rep Name",
    "Store Name",
    "Store Type",
    "State",
    "District",
    "Area",
    "Brand",
    "Variant",
    "Pack Size",
    "Unit",
    "MRP (INR)",
    "Retailer Cost (INR)",
    "Retailer Margin %",
    "Customer Price (INR)",
    "Rate Per Unit (INR)",
    "Shelf Facings",
    "Shelf Position",
    "Turnover Speed",
    "Tags",
    "Notes",
    "Synced",
  ];

  const rows = audits.map((a) => {
    const ratePerUnit = a.packSize > 0 ? (a.mrp / a.packSize).toFixed(2) : "0";
    return [
      escapeCsv(a.id),
      escapeCsv(a.category || "General"),
      escapeCsv(a.createdAt),
      escapeCsv(a.repName),
      escapeCsv(a.storeName),
      escapeCsv(a.storeType),
      escapeCsv(a.state || ""),
      escapeCsv(a.district || ""),
      escapeCsv(a.area),
      escapeCsv(a.brand),
      escapeCsv(a.variant),
      a.packSize,
      escapeCsv(a.unit || "ml"),
      a.mrp,
      a.retailerCost,
      a.retailerMarginPct.toFixed(1),
      a.customerPrice,
      ratePerUnit,
      a.shelfFacings,
      escapeCsv(a.shelfPosition),
      escapeCsv(a.turnoverSpeed),
      escapeCsv((a.tags || []).join("; ")),
      escapeCsv(a.notes || ""),
      a.synced ? "YES" : "NO",
    ].join(",");
  });

  const csvBody = [headers.join(","), ...rows].join("\r\n");
  const blob = new Blob(["\uFEFF" + csvBody], { type: "text/csv;charset=utf-8;" });
  const filename = `retail_competitor_audit_${new Date().toISOString().slice(0, 10)}.csv`;

  const triggerBlobDownload = () => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const isIOS =
    typeof navigator !== "undefined" &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

  if (
    isIOS &&
    typeof navigator.share === "function" &&
    typeof File !== "undefined"
  ) {
    try {
      const file = new File([blob], filename, { type: "text/csv" });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        navigator
          .share({
            files: [file],
            title: "Retail Competitor Audit CSV",
          })
          .catch((err) => {
            if (err?.name !== "AbortError") {
              triggerBlobDownload();
            }
          });
        return;
      }
    } catch {
      // Fallback to blob download below
    }
  }

  triggerBlobDownload();
}
