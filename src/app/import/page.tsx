"use client";
import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { parseCSV, ParseResult } from "@/lib/csvImport";
import { importProjects, ImportProjectData } from "@/lib/firestore";
import { extractColumns, readFileWithMapping, getSampleData, readFileAsText } from "@/lib/fileReader";
import ColumnMapper from "@/components/ColumnMapper";
import ReviewTable from "@/components/ReviewTable";
import { extractDataWithAI, ExtractedTransaction } from "@/lib/gemini";

type ImportMode = 'standard' | 'smart' | 'magic';
type Step = 'upload' | 'mapping' | 'preview' | 'review' | 'complete';

export default function ImportPage() {
    const { user, role, loading } = useAuth();
    const router = useRouter();

    // State
    const [mode, setMode] = useState<ImportMode>('magic');
    const [step, setStep] = useState<Step>('upload');
    const [file, setFile] = useState<File | null>(null);
    const [fileColumns, setFileColumns] = useState<string[]>([]);
    const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
    const [parseResult, setParseResult] = useState<ParseResult | null>(null);
    const [sampleData, setSampleData] = useState<any[]>([]);
    const [extractedData, setExtractedData] = useState<ExtractedTransaction[]>([]);
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState<any>(null);

    // Redirect if not authorized
    if (!loading && (!user || (role !== 'super_admin' && role !== 'owner'))) {
        router.push('/');
        return null;
    }

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (!selectedFile) return;

        // Check file size (5MB limit)
        if (selectedFile.size > 5 * 1024 * 1024) {
            alert('ไฟล์ใหญ่เกินไป (สูงสุด 5MB)');
            return;
        }

        // Check file type
        const fileName = selectedFile.name.toLowerCase();
        if (!fileName.endsWith('.csv') && !fileName.endsWith('.xlsx') && !fileName.endsWith('.xls')) {
            alert('กรุณาเลือกไฟล์ CSV หรือ Excel (.xlsx, .xls) เท่านั้น');
            return;
        }

        setFile(selectedFile);
        setParseResult(null);

        if (mode === 'standard') {
            // Standard mode: parse directly
            const result = await parseCSV(selectedFile);
            setParseResult(result);
            setStep('preview');
        } else if (mode === 'smart') {
            // Smart mode: extract columns and sample data for mapping
            try {
                const [columns, sample] = await Promise.all([
                    extractColumns(selectedFile),
                    getSampleData(selectedFile, 3)
                ]);
                setFileColumns(columns);
                setSampleData(sample);
                setStep('mapping');
            } catch (error: any) {
                alert(`เกิดข้อผิดพลาดในการอ่านไฟล์: ${error.message}`);
            }
        } else if (mode === 'magic') {
            // Magic mode: extract data with AI
            try {
                setImporting(true); // Re-use importing state for loading UI if needed, or create new loading state
                const text = await readFileAsText(selectedFile);
                const data = await extractDataWithAI(text);
                setExtractedData(data);
                setStep('review');
            } catch (error: any) {
                alert(`AI Extraction Failed: ${error.message}`);
            } finally {
                setImporting(false);
            }
        }
    };

    const handleMappingComplete = async (mapping: Record<string, string>) => {
        if (!file) return;

        setColumnMapping(mapping);

        try {
            // Read file with custom mapping
            const mappedData = await readFileWithMapping(file, mapping);

            // Parse the mapped data
            const result = await parseCSV(new File(
                [JSON.stringify(mappedData)],
                'mapped-data.json',
                { type: 'application/json' }
            ));

            // Actually we need to process it differently
            // Let's convert mapped data to CSV format first
            const csvContent = convertToCsv(mappedData, mapping);
            const csvBlob = new Blob([csvContent], { type: 'text/csv' });
            const csvFile = new File([csvBlob], 'mapped.csv', { type: 'text/csv' });

            const parseResult = await parseCSV(csvFile);
            setParseResult(parseResult);
            setStep('preview');
        } catch (error: any) {
            alert(`เกิดข้อผิดพลาด: ${error.message}`);
        }
    };

    const convertToCsv = (data: any[], mapping: Record<string, string>): string => {
        const headers = Object.keys(mapping);
        const rows = data.map(row => {
            return headers.map(h => {
                const value = row[h] || '';
                return `"${value}"`;
            }).join(',');
        });
        return [headers.join(','), ...rows].join('\n');
    };

    const handleImport = async () => {
        if (!parseResult || parseResult.projects.length === 0) return;

        setImporting(true);
        try {
            const projectsToImport: ImportProjectData[] = parseResult.projects.map(p => ({
                projectName: p.projectName,
                ownerEmail: p.ownerEmail,
                ownerName: p.ownerName,
                status: p.status,
                transactions: p.transactions.map(t => ({
                    date: t.date,
                    description: t.description,
                    category: t.category,
                    // Map legacy amount to cost (assume expense)
                    cost: t.amount || 0,
                    sellingPrice: 0,
                    expenseType: t.expenseType,
                    payeeName: t.payeeName,
                    payer: t.payeeName, // Map payeeName to payer
                    payeePercentage: t.payeePercentage
                }))
            }));

            const result = await importProjects(projectsToImport);
            setImportResult(result);
            setStep('complete');

            if (result.success && result.errors.length === 0) {
                setTimeout(() => {
                    router.push('/');
                }, 3000);
            }
        } catch (error: any) {
            alert(`เกิดข้อผิดพลาด: ${error.message}`);
        } finally {
            setImporting(false);
        }
    };

    const handleMagicImport = async (data: ExtractedTransaction[]) => {
        setImporting(true);
        try {
            // For "1 file = 1 project", we take the project name/owner from the FIRST transaction
            // (or from the bulk edit state in ReviewTable, which updates the transactions)
            if (data.length === 0) return;

            const representative = data[0];
            const projectName = representative.projectName || "Unspecified Project";
            const ownerEmail = representative.ownerEmail || user?.email || "";

            // Create ONE project container
            const projectData: ImportProjectData = {
                projectName,
                ownerEmail,
                ownerName: representative.ownerName,
                status: 'draft',
                transactions: []
            };

            data.forEach(tx => {
                // Calculate VAT/WHT if flags are present
                // Note: The ReviewTable updates 'cost' and 'sellingPrice' directly based on user edit
                // We just need to map them to the import structure

                // If we want to store the "includeVat" flag for future reference, we'd need to add it to Firestore schema
                // For now, we assume the user has finalized the 'cost' and 'sellingPrice' in the UI

                projectData.transactions.push({
                    date: tx.date,
                    description: tx.description,
                    cost: tx.cost || 0,
                    sellingPrice: tx.sellingPrice || 0,
                    payer: tx.payer || "",
                    category: tx.category,
                    expenseType: tx.expenseType,
                    payeeName: tx.payer || "",
                });
            });

            // Import as a single project list
            const result = await importProjects([projectData]);
            setImportResult(result);
            setStep('complete');

            if (result.success && result.errors.length === 0) {
                setTimeout(() => {
                    router.push('/');
                }, 3000);
            }

        } catch (error: any) {
            alert(`Import Failed: ${error.message}`);
        } finally {
            setImporting(false);
        }
    };

    const resetImport = () => {
        setFile(null);
        setFileColumns([]);
        setColumnMapping({});
        setExtractedData([]);
        setParseResult(null);
        setImportResult(null);
        setStep('upload');
    };

    if (loading) {
        return <div className="flex h-screen items-center justify-center">กำลังโหลด...</div>;
    }

    return (
        <div className="min-h-screen bg-gray-50 py-8">
            <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
                {/* Header */}
                <div className="mb-6">
                    <Link href="/" className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-900 transition-colors">&larr; กลับหน้าหลัก</Link>
                    <h1 className="text-3xl font-semibold text-gray-900 mt-2">นำเข้าข้อมูล (Import Data)</h1>
                    <p className="text-sm text-gray-500 mt-1">นำเข้าข้อมูลจาก Excel/Google Sheets</p>
                </div>

                {/* Mode Selection */}
                {step === 'upload' && (
                    <div className="bg-white shadow-xl border border-gray-200 rounded-2xl p-6 mb-6">
                        <h2 className="text-lg font-semibold text-gray-900 mb-4">เลือกโหมดการนำเข้า</h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                            <button
                                onClick={() => setMode('magic')}
                                className={`p-5 border-2 rounded-xl text-left transition-all group ${mode === 'magic'
                                    ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-500/20'
                                    : 'border-gray-200 hover:border-indigo-300 hover:bg-gray-50'
                                    }`}
                            >
                                <div className="flex items-center gap-2 mb-2">
                                    <span className="text-2xl group-hover:scale-110 transition-transform">✨</span>
                                    <h3 className="font-semibold text-gray-900">AI Magic Import</h3>
                                </div>
                                <p className="text-sm text-gray-600">
                                    AI จะช่วยดึงข้อมูลและสร้างรายการให้คุณตรวจสอบ (ไม่ต้องจับคู่คอลัมน์)
                                </p>
                                <div className="mt-3 text-xs text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-wider">★ ใหม่! แนะนำสูงสุด</div>
                            </button>

                            <button
                                onClick={() => setMode('smart')}
                                className={`p-5 border-2 rounded-xl text-left transition-all group ${mode === 'smart'
                                    ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-500/20'
                                    : 'border-gray-200 hover:border-indigo-300 hover:bg-gray-50'
                                    }`}
                            >
                                <div className="flex items-center gap-2 mb-2">
                                    <span className="text-2xl group-hover:scale-110 transition-transform">🪄</span>
                                    <h3 className="font-semibold text-gray-900">Smart Mapping</h3>
                                </div>
                                <p className="text-sm text-gray-600">
                                    สำหรับไฟล์ที่มีรูปแบบแปลกๆ - ระบบจะให้คุณจับคู่คอลัมน์เอง
                                </p>
                            </button>

                            <button
                                onClick={() => setMode('standard')}
                                className={`p-5 border-2 rounded-xl text-left transition-all group ${mode === 'standard'
                                    ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-500/20'
                                    : 'border-gray-200 hover:border-indigo-300 hover:bg-gray-50'
                                    }`}
                            >
                                <div className="flex items-center gap-2 mb-2">
                                    <span className="text-2xl">📋</span>
                                    <h3 className="font-semibold text-gray-900">Standard Import</h3>
                                </div>
                                <p className="text-sm text-gray-600">
                                    สำหรับไฟล์ที่มีคอลัมน์ตรงตามรูปแบบมาตรฐาน
                                </p>
                            </button>
                        </div>

                        {/* File Upload */}
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    {mode === 'magic' ? 'อัปโหลดไฟล์เพื่อทำ Magic Import' : 'อัปโหลดไฟล์ CSV หรือ Excel'}
                                </label>
                                <input
                                    type="file"
                                    accept=".csv,.xlsx,.xls"
                                    onChange={handleFileChange}
                                    className="block w-full text-sm text-gray-500
                                        file:mr-4 file:py-2 file:px-4
                                        file:rounded-md file:border-0
                                        file:text-sm file:font-semibold
                                        file:bg-indigo-50 file:text-indigo-700
                                        hover:file:bg-indigo-100
                                        cursor-pointer"
                                />
                                {importing && mode === 'magic' && (
                                    <div className="mt-4 text-center">
                                        <p className="text-sm text-indigo-600 font-medium animate-pulse">
                                            กำลังวิเคราะห์ไฟล์ด้วย AI... กรุณารอสักครู่
                                        </p>
                                    </div>
                                )}
                            </div>

                            {file && (
                                <div className="text-sm text-gray-600">
                                    <strong>ไฟล์:</strong> {file.name} ({(file.size / 1024).toFixed(2)} KB)
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Column Mapping Step */}
                {step === 'mapping' && (
                    <ColumnMapper
                        fileColumns={fileColumns}
                        sampleData={sampleData}
                        onMappingComplete={handleMappingComplete}
                        onCancel={resetImport}
                    />
                )}

                {/* Review Step (Magic Import) */}
                {step === 'review' && (
                    <ReviewTable
                        data={extractedData}
                        onConfirm={handleMagicImport}
                        onCancel={resetImport}
                    />
                )}

                {/* Preview Step */}
                {step === 'preview' && parseResult && (
                    <>
                        <div className="bg-white shadow rounded-lg p-6 mb-6">
                            <h2 className="text-lg font-medium text-gray-900 mb-4">ผลการตรวจสอบ</h2>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                                <div className="bg-blue-50 p-4 rounded-lg">
                                    <div className="text-sm text-blue-600 font-medium">ทั้งหมด</div>
                                    <div className="text-2xl font-bold text-blue-900">{parseResult.totalRows}</div>
                                    <div className="text-xs text-blue-600">แถว</div>
                                </div>
                                <div className="bg-green-50 p-4 rounded-lg">
                                    <div className="text-sm text-green-600 font-medium">ถูกต้อง</div>
                                    <div className="text-2xl font-bold text-green-900">{parseResult.validRows}</div>
                                    <div className="text-xs text-green-600">แถว</div>
                                </div>
                                <div className="bg-red-50 p-4 rounded-lg">
                                    <div className="text-sm text-red-600 font-medium">ผิดพลาด</div>
                                    <div className="text-2xl font-bold text-red-900">{parseResult.errors.length}</div>
                                    <div className="text-xs text-red-600">แถว</div>
                                </div>
                            </div>

                            <div className="bg-indigo-50 p-4 rounded-lg mb-4">
                                <div className="text-sm text-indigo-700">
                                    <strong>โปรเจคที่จะสร้าง:</strong> {parseResult.projects.length} โปรเจค
                                </div>
                            </div>

                            {/* Errors */}
                            {parseResult.errors.length > 0 && (
                                <div className="mb-4">
                                    <h3 className="text-sm font-medium text-red-900 mb-2">ข้อผิดพลาด ({parseResult.errors.length}):</h3>
                                    <div className="bg-red-50 border border-red-200 rounded-lg p-4 max-h-60 overflow-y-auto">
                                        {parseResult.errors.slice(0, 20).map((error, index) => (
                                            <div key={index} className="text-sm text-red-700 mb-1">
                                                <strong>แถว {error.row}:</strong> {error.field} - {error.message}
                                            </div>
                                        ))}
                                        {parseResult.errors.length > 20 && (
                                            <div className="text-sm text-red-600 mt-2">
                                                ... และอีก {parseResult.errors.length - 20} ข้อผิดพลาด
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Preview */}
                            {parseResult.projects.length > 0 && (
                                <div>
                                    <h3 className="text-sm font-medium text-gray-900 mb-2">ตัวอย่างโปรเจค (10 รายการแรก):</h3>
                                    <div className="overflow-x-auto">
                                        <table className="min-w-full divide-y divide-gray-200 text-sm">
                                            <thead className="bg-gray-50">
                                                <tr>
                                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">ชื่อโปรเจค</th>
                                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Owner</th>
                                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">สถานะ</th>
                                                    <th className="px-4 py-2 text-right text-xs font-medium text-gray-500">Transactions</th>
                                                </tr>
                                            </thead>
                                            <tbody className="bg-white divide-y divide-gray-200">
                                                {parseResult.projects.slice(0, 10).map((project, index) => (
                                                    <tr key={index}>
                                                        <td className="px-4 py-2 text-gray-900">{project.projectName}</td>
                                                        <td className="px-4 py-2 text-gray-600">{project.ownerEmail}</td>
                                                        <td className="px-4 py-2">
                                                            <span className={`px-2 py-1 text-xs rounded-full ${project.status === 'completed' ? 'bg-green-100 text-green-800' :
                                                                project.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                                                                    'bg-gray-100 text-gray-800'
                                                                }`}>
                                                                {project.status}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-2 text-right text-gray-900">{project.transactions.length}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    {parseResult.projects.length > 10 && (
                                        <div className="text-sm text-gray-500 mt-2">
                                            ... และอีก {parseResult.projects.length - 10} โปรเจค
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-col sm:flex-row gap-3 justify-end">
                            <button
                                onClick={resetImport}
                                className="px-6 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
                            >
                                ยกเลิก
                            </button>
                            <button
                                onClick={handleImport}
                                disabled={importing || parseResult.projects.length === 0}
                                className="px-6 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {importing ? 'กำลังนำเข้า...' : `นำเข้า ${parseResult.projects.length} โปรเจค`}
                            </button>
                        </div>
                    </>
                )}

                {/* Complete Step */}
                {step === 'complete' && importResult && (
                    <div className="bg-white shadow rounded-lg p-6">
                        <h2 className="text-lg font-medium text-gray-900 mb-4">ผลการนำเข้า</h2>

                        <div className="space-y-4">
                            <div className={`p-4 rounded-lg ${importResult.success && importResult.errors.length === 0 ? 'bg-green-50' : 'bg-yellow-50'}`}>
                                <div className="flex items-center gap-2 mb-2">
                                    {importResult.success && importResult.errors.length === 0 ? (
                                        <>
                                            <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                            </svg>
                                            <span className="text-green-900 font-medium">นำเข้าสำเร็จ!</span>
                                        </>
                                    ) : (
                                        <>
                                            <svg className="w-6 h-6 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                            </svg>
                                            <span className="text-yellow-900 font-medium">นำเข้าบางส่วนสำเร็จ</span>
                                        </>
                                    )}
                                </div>
                                <div className="text-sm space-y-1">
                                    <div className="text-gray-700">✓ สร้างโปรเจค: <strong>{importResult.projectsCreated}</strong> โปรเจค</div>
                                    <div className="text-gray-700">✓ สร้าง Transactions: <strong>{importResult.transactionsCreated}</strong> รายการ</div>
                                </div>
                            </div>

                            {importResult.errors.length > 0 && (
                                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                                    <h3 className="text-sm font-medium text-red-900 mb-2">ข้อผิดพลาด ({importResult.errors.length}):</h3>
                                    <div className="space-y-1 max-h-60 overflow-y-auto">
                                        {importResult.errors.map((error: string, index: number) => (
                                            <div key={index} className="text-sm text-red-700">• {error}</div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="flex justify-end gap-3 pt-4">
                                <Link
                                    href="/"
                                    className="px-6 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700"
                                >
                                    กลับหน้าหลัก
                                </Link>
                            </div>
                        </div>
                    </div>
                )}

                {/* Help Section */}
                <div className="mt-8 bg-blue-50 border border-blue-200 rounded-xl p-5 shadow-sm">
                    <h3 className="text-base font-semibold text-blue-900 flex items-center gap-2 mb-3">
                        <span className="text-xl">💡</span> วิธีการใช้งาน
                    </h3>
                    <ul className="text-sm text-blue-700 space-y-2 list-disc list-inside">
                        <li><strong>Smart Import:</strong> ใช้กับไฟล์ที่มีคอลัมน์ต่างจากมาตรฐาน (แนะนำ)</li>
                        <li><strong>Standard Import:</strong> ใช้กับไฟล์ที่มีคอลัมน์ตรงตามรูปแบบมาตรฐาน</li>
                        <li>รองรับไฟล์ CSV และ Excel (.xlsx, .xls)</li>
                        <li>Owner ต้อง Login เข้าระบบอย่างน้อย 1 ครั้งก่อนนำเข้าข้อมูล</li>
                    </ul>
                </div>
            </div>
        </div>
    );
}
