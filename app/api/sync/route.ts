import { NextRequest, NextResponse } from "next/server";
import {
  getCentralDataAsync,
  resetCentralDataAsync,
  syncCentralDataAsync,
  deleteCentralBrandAsync,
  deleteCentralCategoryAsync,
  updateAuditCategoryAsync,
  updateCentralAuditAsync,
  mergeDistrictAsync,
  mergeRepAsync,
  deleteRepAsync,
  deleteCentralStoreAsync,
  deleteCentralAuditAsync,
  setCentralAdminPinAsync,
  setCentralCategoryPolicyAsync,
  getAuditPhotoAsync,
  migratePhotosToR2Async,
  isCloudStorageConfigured,
} from "@/lib/serverStorage";

// GET: Retrieve records with strict role separation
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action");

    // On-demand single photo fetch (keeps main sync payload lightweight)
    if (action === "get_photo") {
      const auditId = (searchParams.get("auditId") || "").trim();
      if (!auditId) {
        return NextResponse.json(
          { success: false, error: "auditId is required" },
          { status: 400 }
        );
      }
      const photoData = await getAuditPhotoAsync(auditId);
      return NextResponse.json({
        success: true,
        auditId,
        photoData: photoData || null,
      });
    }

    const isAdmin = searchParams.get("isAdmin") === "true";
    const checkPin = searchParams.get("checkPin") === "true";
    const repName = (searchParams.get("repName") || "").trim().toLowerCase();

    const centralData = await getCentralDataAsync();
    const allAudits = centralData.audits;
    const allStores = centralData.stores;
    const adminPin = centralData.adminPin || "9999";
    const isCloudConfigured = isCloudStorageConfigured();

    // Generate ETag representing current state to prevent downloading unchanged data
    const roleKey = isAdmin ? "admin" : repName || "anon";
    const dataVersion = `W/"${roleKey}-${centralData.lastUpdated || "0"}-${allAudits.length}-${allStores.length}-${centralData.customCategories?.length || 0}-${centralData.customBrands?.length || 0}-${adminPin}-${Boolean(centralData.allowRepAddCategory)}"`;

    const clientIfNoneMatch = req.headers.get("if-none-match");
    if (clientIfNoneMatch && clientIfNoneMatch === dataVersion) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: dataVersion,
          "Cache-Control": "private, no-cache",
        },
      });
    }

    const responseHeaders = {
      ETag: dataVersion,
      "Cache-Control": "private, no-cache",
    };

    // If requested for login check or admin portal
    if (checkPin) {
      return NextResponse.json({
        success: true,
        adminPin,
        isCloudConfigured,
      }, { headers: responseHeaders });
    }

    // Admin sees everything
    if (isAdmin) {
      return NextResponse.json({
        success: true,
        isAdmin: true,
        totalAudits: allAudits.length,
        totalStores: allStores.length,
        audits: allAudits,
        stores: allStores,
        categories: centralData.customCategories || [],
        brands: centralData.customBrands || [],
        adminPin,
        allowRepAddCategory: Boolean(centralData.allowRepAddCategory),
        aiInsights: centralData.aiInsights || null,
        isCloudConfigured,
      }, { headers: responseHeaders });
    }

    // Sales person ONLY sees their own audits, but gets all stores, categories & brands
    const repAliases = centralData.repAliases || {};
    const resolvedRepName = repName ? repAliases[repName] || "" : "";
    const effectiveRepKey = (resolvedRepName || repName).trim().toLowerCase();

    const myAudits = effectiveRepKey
      ? allAudits.filter((a) => a.repName.trim().toLowerCase() === effectiveRepKey)
      : [];

    return NextResponse.json({
      success: true,
      isAdmin: false,
      totalAudits: myAudits.length,
      totalStores: allStores.length,
      audits: myAudits,
      stores: allStores,
      categories: centralData.customCategories || [],
      brands: centralData.customBrands || [],
      allowRepAddCategory: Boolean(centralData.allowRepAddCategory),
      resolvedRepName: resolvedRepName || undefined,
    }, { headers: responseHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch central data" },
      { status: 500 }
    );
  }
}

// POST: Receive batch of new audits, shops, custom categories & brands, or perform admin management actions
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body.action;

    // Handle Admin Deletions & Management Actions
    if (action === "migrate_photos_to_r2") {
      const batchLimit = typeof body.batchLimit === "number" ? body.batchLimit : 10;
      const result = await migratePhotosToR2Async(batchLimit);
      if (!result.success) {
        return NextResponse.json(result, { status: 400 });
      }
      return NextResponse.json(result);
    }

    if (action === "set_admin_pin") {
      const { pin } = body;
      if (!pin || String(pin).trim().length < 4) {
        return NextResponse.json(
          { success: false, error: "PIN must be at least 4 digits" },
          { status: 400 }
        );
      }
      const updatedPin = await setCentralAdminPinAsync(String(pin));
      return NextResponse.json({
        success: true,
        message: "Admin PIN updated successfully across the network",
        adminPin: updatedPin,
      });
    }

    if (action === "set_category_policy") {
      const { allowed } = body;
      const updated = await setCentralCategoryPolicyAsync(Boolean(allowed));
      return NextResponse.json({
        success: true,
        message: `Category creation policy updated: ${updated ? "Open to Reps" : "Locked (Admin Only)"}`,
        allowRepAddCategory: updated,
      });
    }

    if (action === "delete_brand") {
      const { brandName, category } = body;
      const updated = await deleteCentralBrandAsync(brandName, category);
      return NextResponse.json({
        success: true,
        message: `Brand "${brandName}" deleted from central catalog`,
        categories: updated.customCategories || [],
        brands: updated.customBrands || [],
        stores: updated.stores,
        audits: updated.audits,
      });
    }

    if (action === "delete_category") {
      const { categoryName, reassignToCategory } = body;
      const updated = await deleteCentralCategoryAsync(categoryName, reassignToCategory);
      return NextResponse.json({
        success: true,
        message: reassignToCategory
          ? `Category "${categoryName}" deleted and audits migrated to "${reassignToCategory}"`
          : `Category "${categoryName}" deleted from central catalog`,
        categories: updated.customCategories || [],
        brands: updated.customBrands || [],
        stores: updated.stores,
        audits: updated.audits,
      });
    }

    if (action === "reassign_audit_category") {
      const { auditId, newCategory } = body;
      const updated = await updateAuditCategoryAsync(auditId, newCategory);
      return NextResponse.json({
        success: true,
        message: `Audit reassigned to "${newCategory}"`,
        audits: updated.audits,
      });
    }

    if (action === "delete_store") {
      const { storeId } = body;
      const updated = await deleteCentralStoreAsync(storeId);
      return NextResponse.json({
        success: true,
        message: `Store deleted from central network`,
        stores: updated.stores,
        audits: updated.audits,
        categories: updated.customCategories || [],
        brands: updated.customBrands || [],
      });
    }

    if (action === "delete_audit") {
      const { auditId } = body;
      const updated = await deleteCentralAuditAsync(auditId);
      return NextResponse.json({
        success: true,
        message: `Audit record deleted from central repository`,
        audits: updated.audits,
        stores: updated.stores,
        categories: updated.customCategories || [],
        brands: updated.customBrands || [],
      });
    }

    if (action === "update_audit") {
      const { auditId, patch } = body;
      if (!auditId || !patch) {
        return NextResponse.json(
          { success: false, error: "auditId and patch are required" },
          { status: 400 }
        );
      }
      const updated = await updateCentralAuditAsync(String(auditId), patch);
      return NextResponse.json({
        success: true,
        message: "Audit updated successfully",
        audits: updated.audits,
      });
    }

    if (action === "merge_district") {
      const { sourceDistrict, targetDistrict } = body;
      if (!sourceDistrict || !targetDistrict) {
        return NextResponse.json(
          { success: false, error: "sourceDistrict and targetDistrict are required" },
          { status: 400 }
        );
      }
      const updated = await mergeDistrictAsync(String(sourceDistrict), String(targetDistrict));
      return NextResponse.json({
        success: true,
        message: `Merged "${sourceDistrict}" into "${targetDistrict}" across all shops and audits`,
        audits: updated.audits,
        stores: updated.stores,
        categories: updated.customCategories || [],
        brands: updated.customBrands || [],
      });
    }

    if (action === "merge_rep") {
      const { sourceRep, targetRep } = body;
      if (!sourceRep || !targetRep) {
        return NextResponse.json(
          { success: false, error: "sourceRep and targetRep are required" },
          { status: 400 }
        );
      }
      const updated = await mergeRepAsync(String(sourceRep), String(targetRep));
      return NextResponse.json({
        success: true,
        message: `Merged "${sourceRep}" into "${targetRep}" across all audits and shops`,
        audits: updated.audits,
        stores: updated.stores,
        categories: updated.customCategories || [],
        brands: updated.customBrands || [],
      });
    }

    if (action === "delete_rep") {
      const { repName: targetRepName } = body;
      if (!targetRepName) {
        return NextResponse.json(
          { success: false, error: "repName is required" },
          { status: 400 }
        );
      }
      const updated = await deleteRepAsync(String(targetRepName));
      return NextResponse.json({
        success: true,
        message: `Deleted sales rep "${targetRepName}" and all associated entries`,
        audits: updated.audits,
        stores: updated.stores,
        categories: updated.customCategories || [],
        brands: updated.customBrands || [],
      });
    }

    const incomingAudits = body.audits || [];
    const incomingStores = body.stores || [];
    const incomingCategories = body.categories || [];
    const incomingBrands = body.brands || [];
    const isAdmin = body.isAdmin === true;
    const repName = (body.repName || "").trim().toLowerCase();

    // Merge into central repository
    const result = await syncCentralDataAsync(
      incomingAudits,
      incomingStores,
      incomingCategories,
      incomingBrands,
      isAdmin
    );

    // If Admin, return full global organization data
    if (isAdmin) {
      return NextResponse.json({
        success: true,
        isAdmin: true,
        message: "Central Repository updated (Full Admin Scope)",
        addedAuditsCount: result.addedAuditsCount,
        addedStoresCount: result.addedStoresCount,
        totalAudits: result.audits.length,
        totalStores: result.stores.length,
        audits: result.audits,
        stores: result.stores,
        categories: result.categories,
        brands: result.brands,
        allowRepAddCategory: result.allowRepAddCategory,
        isCloudConfigured: isCloudStorageConfigured(),
      });
    }

    // If Sales Person, return ONLY their own audits, but all stores, categories & brands
    const repAliases = result.repAliases || {};
    const resolvedRepName = repName ? repAliases[repName] || "" : "";
    const effectiveRepKey = (resolvedRepName || repName).trim().toLowerCase();

    const myAudits = effectiveRepKey
      ? result.audits.filter((a) => a.repName.trim().toLowerCase() === effectiveRepKey)
      : [];

    return NextResponse.json({
      success: true,
      isAdmin: false,
      message: "Your territory audits synced successfully",
      addedAuditsCount: result.addedAuditsCount,
      addedStoresCount: result.addedStoresCount,
      totalAudits: myAudits.length,
      totalStores: result.stores.length,
      audits: myAudits,
      stores: result.stores,
      categories: result.categories,
      brands: result.brands,
      allowRepAddCategory: result.allowRepAddCategory,
      resolvedRepName: resolvedRepName || undefined,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Sync failed" },
      { status: 500 }
    );
  }
}

// DELETE: Admin wipe - reset entire central database back to fresh clean state
export async function DELETE() {
  try {
    await resetCentralDataAsync();
    return NextResponse.json({
      success: true,
      message: "Central server repository wiped clean. System reset to fresh state.",
      totalAudits: 0,
      totalStores: 0,
      audits: [],
      stores: [],
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to reset server repository" },
      { status: 500 }
    );
  }
}
