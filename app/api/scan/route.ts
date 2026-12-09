import { NextRequest, NextResponse } from "next/server";
import { KERALA_DISTRICTS, PRODUCT_CATEGORIES, normalizeKeralaDistrict } from "@/lib/types";

const STORE_TYPES = [
  "Salon / Parlour",
  "Cosmetic Specialist",
  "Chemist / Pharmacy",
  "Supermarket / Modern Trade",
  "Kirana / General Store",
  "Wholesale / Distributor",
] as const;

const UNITS = ["ml", "gm", "pcs / sachet", "kg", "litres"] as const;

// Cooldown timestamp if Google Search grounding hits quota/rate limit (429)
let searchCooldownUntil = 0;

function extractMimeAndBase64(dataUrl: string): { mimeType: string; data: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: "image/jpeg", data: dataUrl };
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          needsApiKey: true,
          error:
            "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY=... to .env.local (for local testing) or Vercel Environment Variables.",
        },
        { status: 400 }
      );
    }

    const body = await req.json();
    const {
      mode,
      imageBase64,
      images,
      categories = [],
      selectedCategory,
      mrpOnly = false,
    } = body as {
      mode?: "store" | "sku";
      imageBase64?: string;
      images?: string[];
      categories?: string[];
      selectedCategory?: string;
      mrpOnly?: boolean;
    };

    const rawImages = Array.isArray(images) && images.length > 0
      ? images.slice(0, 3)
      : imageBase64
      ? [imageBase64]
      : [];

    if (rawImages.length === 0 || (mode !== "store" && mode !== "sku")) {
      return NextResponse.json(
        { success: false, error: "Valid mode ('store' or 'sku') and at least one image are required." },
        { status: 400 }
      );
    }

    const imageParts = rawImages.map((img) => {
      const { mimeType, data } = extractMimeAndBase64(img);
      return {
        inline_data: {
          mime_type: mimeType,
          data,
        },
      };
    });

    const targetCategories =
      selectedCategory
        ? PRODUCT_CATEGORIES.filter(
            (c) => c.name.trim().toLowerCase() === selectedCategory.trim().toLowerCase() && c.brands.length > 0
          )
        : PRODUCT_CATEGORIES.filter((c) => c.brands.length > 0);

    const catalogReference = targetCategories
      .map((c) => `${c.name}: ${c.brands.map((b) => b.brand).join(", ")}`)
      .join("\n");

    const prompt =
      mode === "store"
        ? `You are reading photo(s) of a retail shop signboard, visiting card, or store bill in Kerala, India.
Extract the shop details as JSON with these exact keys:
{
  "name": string (shop / store name, empty string if unclear),
  "ownerName": string (owner / contact person name if visible, else ""),
  "phone": string (phone/mobile number digits only if visible, else ""),
  "type": one of ${JSON.stringify(STORE_TYPES)} (infer best match from signboard/card, default "Cosmetic Specialist"),
  "district": one of ${JSON.stringify(KERALA_DISTRICTS)} or "" (if city/town/pincode/address indicates a Kerala district, return exact district name, else ""),
  "area": string (street, town, junction, or locality name if visible, else "")
}
Return ONLY valid JSON.`
        : mrpOnly
        ? `You are reading a back-label / price-sticker photo of an FMCG product in India. Extract ONLY the Printed MRP (in INR ₹) and Pack Size if visible:
{
  "mrp": number or null,
  "packSize": number or null,
  "unit": one of ${JSON.stringify(UNITS)} or null
}
Return ONLY valid JSON.`
        : `You are reading ${rawImages.length > 1 ? `${rawImages.length} photos of the SAME` : "a photo of an"} FMCG personal-care / hair-care product bottle, packet, or price tag in India (e.g., front label and/or back MRP sticker).
Use your product knowledge to fix any OCR/blurry spelling mistakes in the brand name or product variant.
Known Brands${selectedCategory ? ` (${selectedCategory})` : ""}:
${catalogReference}

Combine details visible across all provided photos and extract the product details as JSON with these exact keys:
{
  "category": string (pick the closest match from ${JSON.stringify(categories)} if applicable, else ""),
  "brand": string (official brand name with correct spelling),
  "variant": string (official product / formulation name with correct spelling),
  "packSize": number or null (numeric net quantity/volume, e.g. 100, 200, 50),
  "unit": one of ${JSON.stringify(UNITS)} (default "ml" for liquids/oils/shampoos, "gm" for creams/powders),
  "mrp": number or null (Printed MRP in INR ₹ if visible on any label/sticker, e.g. 199, 432, else null)
}
Return ONLY valid JSON.`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const callGemini = (useGoogleSearch: boolean) =>
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }, ...imageParts],
            },
          ],
          ...(useGoogleSearch ? { tools: [{ google_search: {} }] } : {}),
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      });

    // Only attempt Google Search grounding when explicitly enabled via GEMINI_ENABLE_WEB_SEARCH=true
    // This avoids cold-start 429 double-calls on Free Tier.
    const webSearchEnabled = process.env.GEMINI_ENABLE_WEB_SEARCH === "true";
    const canTrySearch = webSearchEnabled && mode === "sku" && !mrpOnly && Date.now() > searchCooldownUntil;
    let verifiedOnline = false;
    let geminiRes = await callGemini(canTrySearch);

    if (canTrySearch && geminiRes.ok) {
      verifiedOnline = true;
    } else if (canTrySearch && !geminiRes.ok) {
      if (geminiRes.status === 429 || geminiRes.status === 403 || geminiRes.status === 400) {
        searchCooldownUntil = Date.now() + 60 * 60 * 1000;
      }
      geminiRes = await callGemini(false);
    }

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return NextResponse.json(
        {
          success: false,
          error: `Gemini API error (${geminiRes.status}): ${errText.slice(0, 200)}`,
        },
        { status: 502 }
      );
    }

    const geminiJson = await geminiRes.json();
    const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const cleanedJsonText = rawText
      .replace(/^```json\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    const parsed = JSON.parse(cleanedJsonText);

    if (mode === "store" && parsed.district) {
      const normalized = normalizeKeralaDistrict(parsed.district);
      if ((KERALA_DISTRICTS as readonly string[]).includes(normalized)) {
        parsed.district = normalized;
      }
    }

    return NextResponse.json({
      success: true,
      mode,
      verifiedOnline,
      data: parsed,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to scan image";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
