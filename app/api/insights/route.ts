import { NextRequest, NextResponse } from "next/server";
import { saveCentralAiInsightsAsync } from "@/lib/serverStorage";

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
    const { summary, question } = body as { summary?: unknown; question?: string };

    if (!summary) {
      return NextResponse.json(
        { success: false, error: "Aggregated audit summary is required." },
        { status: 400 }
      );
    }

    const isQuestionMode = Boolean(question && question.trim());

    const prompt = isQuestionMode
      ? `You are a Senior FMCG Retail Data Analyst for a hair-care & personal-care brand in Kerala, India.
Answer the Admin's question strictly using ONLY the collected audit & store data provided below. If the data does not contain the answer, say so clearly without guessing. Keep the answer concise, structured, and use ₹ for Indian Rupees.

Collected Data Summary:
${JSON.stringify(summary)}

Admin Question:
"${question!.trim()}"

Return ONLY valid JSON:
{
  "answer": string (clear, factual answer using bullet points or short paragraphs where helpful)
}`
      : `You are a Senior FMCG Retail Strategy Analyst advising management for a hair-care & personal-care brand launching across Kerala, India.
Analyze the following aggregated competitor field-audit data collected by sales reps across Kerala and produce actionable executive insights.

Data Summary:
${JSON.stringify(summary)}

Return ONLY valid JSON with these exact keys:
{
  "executiveSummary": string (2-3 concise sentences summarizing overall market position, pricing, and coverage),
  "pricingAndMargin": string[] (2-3 bullet insights on competitor MRPs, trade margins %, and pricing sweet spots in ₹),
  "territoryAndCoverage": string[] (2-3 bullet insights on strong vs uncovered Kerala districts and channel types),
  "retailerFeedback": string[] (2-3 bullet insights based on retailer tags, turnover velocity, and field notes),
  "recommendedActions": string[] (3 concrete, prioritized next steps for the Kerala sales team)
}`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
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

    const parsed = JSON.parse(cleaned);

    if (isQuestionMode) {
      return NextResponse.json({
        success: true,
        answer: parsed.answer || "No answer generated.",
      });
    }

    const totalCount =
      typeof (summary as { totalAuditsAnalyzed?: number })?.totalAuditsAnalyzed === "number"
        ? (summary as { totalAuditsAnalyzed: number }).totalAuditsAnalyzed
        : 0;

    const saved = await saveCentralAiInsightsAsync(parsed, totalCount);

    return NextResponse.json({
      success: true,
      insights: parsed,
      generatedAt: saved.generatedAt,
      auditCount: saved.auditCount,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to generate AI insights";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
