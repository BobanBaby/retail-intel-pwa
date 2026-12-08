import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          needsApiKey: true,
          error:
            "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to .env.local or Vercel Environment Variables.",
        },
        { status: 400 }
      );
    }

    const body = await req.json();
    const { audioBase64, mimeType = "audio/webm", availableTags = [] } = body as {
      audioBase64?: string;
      mimeType?: string;
      availableTags?: string[];
    };

    if (!audioBase64) {
      return NextResponse.json(
        { success: false, error: "audioBase64 is required." },
        { status: 400 }
      );
    }

    const cleanBase64 = audioBase64.includes(";base64,")
      ? audioBase64.split(";base64,")[1]
      : audioBase64.replace(/^data:.*?,/, "");
    const cleanMime = mimeType.split(";")[0].trim() || "audio/webm";

    const prompt = `You are transcribing a field sales representative's short voice note recorded after visiting a retail shop in Kerala, India.
The speaker may speak in English, Malayalam, or a mix of Malayalam and English ("Manglish").

Listen carefully to the audio and return ONLY valid JSON with these exact keys:
{
  "notes": string (clean, concise English summary of the retailer feedback, trade schemes, discounts, margin, or stock remarks; empty string if nothing intelligible),
  "tags": string[] (pick ONLY matching tags from this exact allowed list: ${JSON.stringify(availableTags)})
}`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: cleanMime,
                    data: cleanBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      }
    );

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
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    const parsed = JSON.parse(cleaned) as { notes?: string; tags?: string[] };
    const validTags = Array.isArray(parsed.tags)
      ? parsed.tags.filter((t) => availableTags.includes(t))
      : [];

    return NextResponse.json({
      success: true,
      notes: (parsed.notes || "").trim(),
      tags: validTags,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to transcribe voice note";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
