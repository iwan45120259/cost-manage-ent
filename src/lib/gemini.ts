import { GoogleGenerativeAI } from "@google/generative-ai";
import { getSystemSettings } from "./firestore";

export interface MappingProposal {
    mapping: Record<string, string>; // Input key -> System field name
    confidence: number;
    explanation: string;
}

const SYSTEM_FIELDS = [
    { name: "projectName", description: "ชื่อโปรเจกต์ หรือชื่อโครงการ" },
    { name: "ownerEmail", description: "อีเมลของเจ้าของโปรเจกต์ (Email)" },
    { name: "transactionDate", description: "วันที่ของรายการ (Date/Time)" },
    { name: "description", description: "รายละเอียดรายการ หรือชื่อค่าใช้จ่าย" },
    { name: "category", description: "หมวดหมู่ (เช่น ใบเสนอราคา, ใบแจ้งหนี้, ใบเสร็จ)" },
    { name: "amount", description: "จำนวนเงิน หรือยอดรวม" },
    { name: "expenseType", description: "ประเภทค่าใช้จ่าย (สินค้า หรือ บริการ)" },
    { name: "payeeName", description: "ชื่อผู้รับเงิน (Payee Name)" },
    { name: "payeePercentage", description: "เปอร์เซ็นต์ส่วนแบ่ง (Percentage/Pool)" },
];

export async function analyzeColumns(headers: string[], sampleData: any[]): Promise<MappingProposal> {
    let apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;

    if (!apiKey) {
        // Try fetching from settings
        const settings = await getSystemSettings();
        apiKey = settings.geminiApiKey;
    }

    if (!apiKey) {
        throw new Error("Gemini API Key is not configured in Settings or Environment Variables.");
    }

    const genAI = new GoogleGenerativeAI(apiKey);

    // Get model from settings or default to gemini-1.5-flash
    const settings = await getSystemSettings();
    const modelName = settings.geminiModel || "gemini-1.5-flash";

    const model = genAI.getGenerativeModel({ model: modelName });

    const prompt = `
    You are an expert data engineer. I need to map columns from a CSV/Excel file to my system's internal fields.
    
    SYSTEM FIELDS:
    ${SYSTEM_FIELDS.map(f => `- ${f.name}: ${f.description}`).join("\n")}
    
    INPUT DATA FOR ANALYSIS:
    - Headers: ${headers.join(", ")}
    - Sample Data (first 3 rows):
    ${JSON.stringify(sampleData.slice(0, 3), null, 2)}
    
    TASK:
    1. Analyze the sample data to determine which input column corresponds to which system field.
    2. Some system fields might not have a corresponding input column.
    3. Return a JSON object with the following structure:
    {
        "mapping": { "input_column_name": "system_field_name", ... },
        "confidence": 0.0 to 1.0,
        "explanation": "Why you chose this mapping"
    }
    
    Return ONLY JSON. No markdown tags.
    `;

    try {
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text().trim().replace(/```json/g, "").replace(/```/g, "");
        return JSON.parse(text);
    } catch (error: any) {
        console.error("Gemini analysis error:", error);
        throw new Error("Failed to analyze columns with AI: " + error.message);
    }
}

export interface TestResult {
    success: boolean;
    message: string;
    model: string;
}

export async function testGeminiConnection(apiKey: string, modelName: string): Promise<TestResult> {
    try {
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: modelName });

        // Simple prompt to test connection
        const result = await model.generateContent("Hello, are you working?");
        const response = await result.response;
        const text = response.text();

        return {
            success: true,
            message: "Connection successful! Response: " + text.slice(0, 50) + "...",
            model: modelName
        };
    } catch (error: any) {
        return {
            success: false,
            message: error.message || "Unknown error",
            model: modelName
        };
    }
}

export interface ExtractedTransaction {
    projectName: string;
    ownerEmail: string;
    ownerName?: string;
    date: string;       // YYYY-MM-DD
    description: string;
    cost: number;       // Replacing generic 'amount' with specific cost/revenue
    sellingPrice: number;
    payer: string;      // Supplier/Vendor/Payer
    category: string;
    expenseType: 'goods' | 'services'; // Still useful for tax logic
    // UI Flags
    includeVat?: boolean;
    costIncludeVat?: boolean;
    includeWht?: boolean;
    expenseWhtRate?: number;
    // Helper fields
    originalRow?: any;
    confidence?: number;
}

export async function extractDataWithAI(fileContent: string): Promise<ExtractedTransaction[]> {
    let apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;

    if (!apiKey) {
        const settings = await getSystemSettings();
        apiKey = settings.geminiApiKey;
    }

    if (!apiKey) {
        throw new Error("Gemini API Key is not configured.");
    }

    // Get model from settings
    const settings = await getSystemSettings();
    const modelName = settings.geminiModel || "gemini-2.0-flash-lite-001";

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: modelName });

    const prompt = `
    You are an expert data extraction assistant. I have a file content that contains transactions (Expenses or Revenues) for projects.
    
    Your task is to EXTRACT structured data and map it to my system's specific fields.
    
    CRITICAL INSTRUCTIONS:
    1. Identify the table or list of transactions.
    2. Extract "Project Name" and "Owner Email" (if present in header/rows).
    3. For each transaction found, extract:
       - projectName: The name of the project.
       - ownerEmail: The email of the project owner.
       - date: Format as YYYY-MM-DD.
       - description: The description of the item (e.g., "Stage Rental", "Electricity").
       - cost: The COST amount (Expense/Buy Price). If the file lists expenses, this is the main amount.
       - sellingPrice: The REVENUE amount (Sell Price/Income). If the file lists invoices being sent out, this is the main amount. If unknown, set to 0.
       - payer: The name of the Supplier/Vendor/Payee (e.g., "7-Eleven", "Grab").
       - category: One of ['quotation', 'billing_note', 'tax_invoice', 'receipt', 'combined_doc', 'wht_cert', 'other'].
       - expenseType: 'goods' or 'services'. Guess based on description.
    
    LOGIC FOR AMOUNT:
    - If the file has separate "Cost" and "Revenue" columns, map accordingly.
    - If the file is a Credit Card Statement or Expense Report, map the amount to 'cost' (sellingPrice = 0).
    - If the file is a Sales Report, map the amount to 'sellingPrice' (cost = 0).
    
    4. Return a JSON ARRAY of objects.
    
    RAW DATA:
    ${fileContent.slice(0, 30000)}
    
    RETURN ONLY JSON (Array of objects). No markdown.
    `;

    try {
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text().trim().replace(/```json/g, "").replace(/```/g, "");
        const data = JSON.parse(text);

        // Basic validation/cleanup
        // Basic validation/cleanup
        return Array.isArray(data) ? data.map(item => ({
            ...item,
            cost: Number(item.cost) || 0,
            sellingPrice: Number(item.sellingPrice) || 0,
            date: item.date || new Date().toISOString().split('T')[0] // Fallback to today if missing
        })) : [];
    } catch (error: any) {
        console.error("AI Extraction Failed:", error);
        throw new Error("Failed to extract data with AI: " + error.message);
    }
}
