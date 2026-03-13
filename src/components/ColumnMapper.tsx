"use client";
import { useState } from "react";
import { analyzeColumns } from "@/lib/gemini";

interface ColumnMappingProps {
    fileColumns: string[];
    sampleData: any[];
    onMappingComplete: (mapping: Record<string, string>) => void;
    onCancel: () => void;
}

const REQUIRED_FIELDS = [
    { key: 'projectName', label: 'ชื่อโปรเจค (Project Name)', required: true },
    { key: 'ownerEmail', label: 'อีเมล Owner (Owner Email)', required: true },
    { key: 'ownerName', label: 'ชื่อ Owner (Owner Name)', required: false },
    { key: 'status', label: 'สถานะ (Status)', required: false },
    { key: 'transactionDate', label: 'วันที่ (Transaction Date)', required: true },
    { key: 'description', label: 'รายละเอียด (Description)', required: false },
    { key: 'category', label: 'ประเภทเอกสาร (Category)', required: true },
    { key: 'amount', label: 'จำนวนเงิน (Amount)', required: true },
    { key: 'expenseType', label: 'ประเภทค่าใช้จ่าย (Expense Type)', required: true },
    { key: 'payeeName', label: 'ชื่อผู้รับเงิน (Payee Name)', required: false },
    { key: 'payeePercentage', label: 'เปอร์เซ็นต์ (Payee %)', required: false },
];

export default function ColumnMapper({ fileColumns, sampleData, onMappingComplete, onCancel }: ColumnMappingProps) {
    const [mapping, setMapping] = useState<Record<string, string>>({});
    const [analyzing, setAnalyzing] = useState(false);

    const handleMappingChange = (requiredField: string, fileColumn: string) => {
        setMapping(prev => ({
            ...prev,
            [requiredField]: fileColumn
        }));
    };

    const handleAutoMap = () => {
        const autoMapping: Record<string, string> = {};

        REQUIRED_FIELDS.forEach(field => {
            // Try to find matching column (case-insensitive, partial match)
            const match = fileColumns.find(col => {
                const colLower = col.toLowerCase();
                const keyLower = field.key.toLowerCase();
                const labelLower = field.label.toLowerCase();

                return colLower.includes(keyLower) ||
                    colLower.includes(labelLower) ||
                    keyLower.includes(colLower);
            });

            if (match) {
                autoMapping[field.key] = match;
            }
        });

        setMapping(autoMapping);
    };

    const handleAIMap = async () => {
        if (!sampleData || sampleData.length === 0) {
            alert("ไม่พบข้อมูลตัวอย่างสำหรับการวิเคราะห์");
            return;
        }

        setAnalyzing(true);
        try {
            const result = await analyzeColumns(fileColumns, sampleData);

            // Validate mapping results against REQUIRED_FIELDS
            const validMapping: Record<string, string> = {};
            Object.entries(result.mapping).forEach(([inputCol, systemField]) => {
                if (fileColumns.includes(inputCol) && REQUIRED_FIELDS.some(f => f.key === systemField)) {
                    validMapping[systemField] = inputCol;
                }
            });

            setMapping(validMapping);

            if (result.explanation) {
                console.log("AI Explanation:", result.explanation);
                alert(`AI แนะนำการจับคู่ข้อมูลเสร็จสิ้น (${Math.round(result.confidence * 100)}% confidence)\n\nเหตุผล: ${result.explanation}`);
            }
        } catch (error: any) {
            alert(`AI วิเคราะห์ล้มเหลว: ${error.message}`);
        } finally {
            setAnalyzing(false);
        }
    };

    const handleConfirm = () => {
        // Check if all required fields are mapped
        const missingRequired = REQUIRED_FIELDS
            .filter(f => f.required && !mapping[f.key])
            .map(f => f.label);

        if (missingRequired.length > 0) {
            alert(`กรุณาเลือกคอลัมน์สำหรับ: ${missingRequired.join(', ')}`);
            return;
        }

        onMappingComplete(mapping);
    };

    return (
        <div className="bg-white shadow-xl border border-gray-200 rounded-2xl p-8 mb-6">
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-semibold text-gray-900 tracking-tight">จับคู่คอลัมน์ (Column Mapping)</h2>
                <div className="flex gap-4">
                    <button
                        onClick={handleAutoMap}
                        className="text-sm text-gray-600 hover:text-gray-800 font-medium"
                    >
                        🪄 จับคู่อัตโนมัติ
                    </button>
                    <button
                        onClick={handleAIMap}
                        disabled={analyzing}
                        className="text-sm text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1"
                    >
                        {analyzing ? (
                            <>
                                <svg className="animate-spin h-4 w-4 text-indigo-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                กำลังวิเคราะห์...
                            </>
                        ) : (
                            "✨ วิเคราะห์ด้วย AI"
                        )}
                    </button>
                </div>
            </div>

            <p className="text-sm text-gray-600 mb-4">
                เลือกว่าคอลัมน์ในไฟล์ของคุณตรงกับฟิลด์ใดในระบบ
            </p>

            <div className="space-y-3 max-h-96 overflow-y-auto">
                {REQUIRED_FIELDS.map(field => (
                    <div key={field.key} className="flex items-center gap-3">
                        <div className="w-1/2">
                            <label className="block text-sm font-medium text-gray-700">
                                {field.label}
                                {field.required && <span className="text-red-500 ml-1">*</span>}
                            </label>
                        </div>
                        <div className="w-1/2">
                            <select
                                value={mapping[field.key] || ''}
                                onChange={(e) => handleMappingChange(field.key, e.target.value)}
                                className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm"
                            >
                                <option value="">-- เลือกคอลัมน์ --</option>
                                {fileColumns.map(col => (
                                    <option key={col} value={col}>{col}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                ))}
            </div>

            <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-xs text-blue-700">
                    💡 <strong>เคล็ดลับ:</strong> คลิก "จับคู่อัตโนมัติ" เพื่อให้ระบบช่วยจับคู่คอลัมน์ที่มีชื่อคล้ายกัน
                </p>
            </div>

            <div className="mt-6 flex justify-end gap-3">
                <button
                    onClick={onCancel}
                    className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                    ยกเลิก
                </button>
                <button
                    onClick={handleConfirm}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700"
                >
                    ยืนยันและดำเนินการต่อ
                </button>
            </div>
        </div>
    );
}
