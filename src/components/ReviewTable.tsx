import React, { useState, useEffect } from 'react';
import { ExtractedTransaction } from '@/lib/gemini';

interface ReviewTableProps {
    data: ExtractedTransaction[];
    onConfirm: (data: ExtractedTransaction[]) => void;
    onCancel: () => void;
}

export default function ReviewTable({ data, onConfirm, onCancel }: ReviewTableProps) {
    const [transactions, setTransactions] = useState<ExtractedTransaction[]>([]);
    const [bulkProject, setBulkProject] = useState("");
    const [bulkOwner, setBulkOwner] = useState("");

    useEffect(() => {
        setTransactions(data);
    }, [data]);

    const handleChange = (index: number, field: keyof ExtractedTransaction, value: any) => {
        const updated = [...transactions];
        updated[index] = { ...updated[index], [field]: value };
        setTransactions(updated);
    };

    const handleDelete = (index: number) => {
        if (confirm('คุณแน่ใจหรือไม่ที่จะลบรายการนี้?')) {
            const updated = transactions.filter((_, i) => i !== index);
            setTransactions(updated);
        }
    };

    const handleConfirm = () => {
        onConfirm(transactions);
    };

    const applyBulkProject = () => {
        if (!bulkProject.trim()) return;
        const updated = transactions.map(tx => ({ ...tx, projectName: bulkProject }));
        setTransactions(updated);
    };

    const applyBulkOwner = () => {
        if (!bulkOwner.trim()) return;
        const updated = transactions.map(tx => ({ ...tx, ownerEmail: bulkOwner }));
        setTransactions(updated);
    };

    const isValid = (tx: ExtractedTransaction) => {
        return tx.projectName && tx.ownerEmail && tx.date && ((tx.cost || 0) > 0 || (tx.sellingPrice || 0) > 0) && tx.description;
    };

    return (
        <div className="bg-white shadow-lg rounded-xl overflow-hidden flex flex-col h-full border border-gray-200 dark:border-slate-700">
            {/* Header & Global Project Settings */}
            <div className="px-6 py-5 border-b border-gray-200 dark:border-slate-700 bg-white flex flex-col gap-4">
                <div className="flex justify-between items-center">
                    <div>
                        <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2 tracking-tight">
                            <span className="text-2xl">✨</span> ตรวจสอบข้อมูล (Review Data)
                        </h2>
                        <p className="text-sm text-gray-500 mt-1">
                            พบ {transactions.length} รายการ - กรุณาตรวจสอบความถูกต้อง
                        </p>
                    </div>
                </div>

                {/* Global Project & Owner Settings */}
                <div className="bg-indigo-50 dark:bg-indigo-900/20 p-5 rounded-xl border border-indigo-100/50 dark:border-indigo-900/30 flex flex-col md:flex-row gap-5 shadow-sm">
                    <div className="flex-1">
                        <label className="block text-sm font-medium text-gray-700 mb-1">ชื่อโปรเจค (Project Name)</label>
                        <input
                            type="text"
                            value={bulkProject}
                            onChange={(e) => {
                                setBulkProject(e.target.value);
                                // Auto-update all rows immediately for better UX
                                const updated = transactions.map(tx => ({ ...tx, projectName: e.target.value }));
                                setTransactions(updated);
                            }}
                            placeholder="ระบุชื่อโปรเจคสำหรับรายการทั้งหมด..."
                            className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-md focus:ring-indigo-500 focus:border-indigo-500 bg-white text-gray-900"
                        />
                    </div>
                    <div className="flex-1">
                        <label className="block text-sm font-medium text-gray-700 mb-1">เจ้าของโปรเจค (Owner Email)</label>
                        <input
                            type="email"
                            value={bulkOwner}
                            onChange={(e) => {
                                setBulkOwner(e.target.value);
                                // Auto-update all rows immediately
                                const updated = transactions.map(tx => ({ ...tx, ownerEmail: e.target.value }));
                                setTransactions(updated);
                            }}
                            placeholder="ระบุอีเมลเจ้าของงาน..."
                            className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-md focus:ring-indigo-500 focus:border-indigo-500 bg-white text-gray-900"
                        />
                    </div>
                </div>
            </div>

            <div className="flex-1 overflow-auto bg-gray-50 dark:bg-slate-900 relative">
                <table className="min-w-full divide-y divide-gray-200 dark:divide-slate-800 text-sm border-separate border-spacing-0">
                    <thead className="bg-gray-100 dark:bg-slate-800 sticky top-0 z-20 shadow-sm text-gray-900">
                        <tr>
                            <th className="px-3 py-3 text-left font-semibold text-gray-600 w-10 border-b dark:border-slate-700">#</th>
                            <th className="px-3 py-3 text-left font-semibold text-gray-600 w-32 border-b dark:border-slate-700">วันที่</th>
                            <th className="px-3 py-3 text-left font-semibold text-gray-600 min-w-[200px] border-b dark:border-slate-700">รายละเอียด (Description)</th>
                            <th className="px-3 py-3 text-left font-semibold text-gray-600 w-40 border-b dark:border-slate-700">Supplier/Payer</th>

                            {/* Cost Column Group */}
                            <th className="px-3 py-3 text-left font-semibold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border-b dark:border-slate-700 w-48 border-l border-red-100/50 dark:border-red-900/30">
                                ฝั่งต้นทุน (Cost)
                            </th>

                            {/* Revenue Column Group */}
                            <th className="px-3 py-3 text-left font-semibold text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/20 border-b dark:border-slate-700 w-48 border-l border-green-100/50 dark:border-green-900/30">
                                ฝั่งรายรับ (Revenue)
                            </th>

                            <th className="px-2 py-3 text-center font-semibold text-gray-600 w-12 border-b dark:border-slate-700">ลบ</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-100 dark:divide-slate-800 text-gray-900">
                        {transactions.map((tx, index) => {
                            const valid = isValid(tx);
                            const hasCost = (tx.cost || 0) > 0;
                            const hasRevenue = (tx.sellingPrice || 0) > 0;

                            return (
                                <tr key={index} className={`group transition-colors ${!valid ? 'bg-red-50/30 dark:bg-red-900/10' : 'hover:bg-indigo-50/30 dark:hover:bg-indigo-900/10'}`}>
                                    <td className="px-3 py-3 text-gray-400 font-mono text-xs align-top pt-4">{index + 1}</td>

                                    {/* Date */}
                                    <td className="p-2 align-top">
                                        <input
                                            type="date"
                                            value={tx.date}
                                            onChange={(e) => handleChange(index, 'date', e.target.value)}
                                            className={`w-full px-2 py-1.5 rounded border border-gray-200 dark:border-slate-700 focus:ring-1 focus:ring-indigo-500 text-sm bg-white text-gray-900 ${!tx.date ? 'border-red-300 bg-red-50 dark:bg-red-900/20' : ''}`}
                                        />
                                    </td>

                                    {/* Description */}
                                    <td className="p-2 align-top">
                                        <textarea
                                            value={tx.description}
                                            onChange={(e) => handleChange(index, 'description', e.target.value)}
                                            placeholder="รายละเอียด..."
                                            rows={2}
                                            className="w-full px-2 py-1.5 rounded border border-gray-200 dark:border-slate-700 focus:ring-1 focus:ring-indigo-500 text-sm resize-none bg-white text-gray-900"
                                        />
                                        <div className="mt-1 flex gap-2">
                                            <select
                                                value={tx.category}
                                                onChange={(e) => handleChange(index, 'category', e.target.value)}
                                                className="px-2 py-1 rounded border border-gray-200 dark:border-slate-700 text-xs text-gray-600 bg-white w-1/2"
                                            >
                                                <option value="quotation">ใบเสนอราคา</option>
                                                <option value="billing_note">ใบวางบิล</option>
                                                <option value="tax_invoice">ใบกำกับภาษี</option>
                                                <option value="receipt">ใบเสร็จรับเงิน</option>
                                                <option value="other">อื่นๆ</option>
                                            </select>
                                            <select
                                                value={tx.expenseType}
                                                onChange={(e) => handleChange(index, 'expenseType', e.target.value as any)}
                                                className={`px-2 py-1 rounded border border-gray-200 dark:border-slate-700 text-xs w-1/2 bg-white ${tx.expenseType === 'services' ? 'text-indigo-600 dark:text-indigo-400 font-medium' : ''}`}
                                            >
                                                <option value="goods">สินค้า (Goods)</option>
                                                <option value="services">บริการ (Services)</option>
                                            </select>
                                        </div>
                                    </td>

                                    {/* Supplier/Payer */}
                                    <td className="p-2 align-top">
                                        <input
                                            type="text"
                                            value={tx.payer || ''}
                                            onChange={(e) => handleChange(index, 'payer', e.target.value)}
                                            placeholder={tx.expenseType === 'services' || hasCost ? 'ผู้รับเงิน...' : '-'}
                                            className="w-full px-2 py-1.5 rounded border border-gray-200 dark:border-slate-700 focus:ring-1 focus:ring-indigo-500 text-sm bg-white text-gray-900"
                                        />
                                    </td>

                                    {/* COST SECTION */}
                                    <td className="p-2 align-top bg-red-50/10 dark:bg-red-900/5 border-l border-red-100/30 dark:border-red-900/20">
                                        <input
                                            type="number"
                                            value={tx.cost || ''}
                                            onChange={(e) => handleChange(index, 'cost', parseFloat(e.target.value))}
                                            placeholder="0.00"
                                            className={`w-full px-2 py-1.5 rounded border border-gray-200 dark:border-slate-700 focus:ring-1 focus:ring-red-500 text-right font-mono font-medium text-sm mb-2 ${hasCost ? 'text-red-700 dark:text-red-400 bg-white' : 'bg-transparent'}`}
                                        />
                                        <div className="flex flex-col gap-1">
                                            <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={tx.includeVat !== false} // Default true
                                                    onChange={(e) => handleChange(index, 'includeVat', e.target.checked)}
                                                    className="rounded border-gray-300 dark:border-slate-700 text-red-600 focus:ring-red-500 h-3.5 w-3.5"
                                                />
                                                มี VAT 7%
                                            </label>
                                            <select
                                                value={tx.expenseWhtRate || 0}
                                                onChange={(e) => handleChange(index, 'expenseWhtRate', parseFloat(e.target.value))}
                                                className="text-xs border border-gray-200 dark:border-slate-700 rounded px-1 py-0.5 bg-white w-full text-gray-900"
                                            >
                                                <option value={0}>ไม่มีหัก ณ ที่จ่าย</option>
                                                <option value={1}>หัก 1% (ขนส่ง)</option>
                                                <option value={3}>หัก 3% (บริการ)</option>
                                                <option value={5}>หัก 5% (ค่าเช่า)</option>
                                            </select>
                                        </div>
                                    </td>

                                    {/* REVENUE SECTION */}
                                    <td className="p-2 align-top bg-green-50/10 dark:bg-green-900/5 border-l border-green-100/30 dark:border-green-900/20">
                                        <input
                                            type="number"
                                            value={tx.sellingPrice || ''}
                                            onChange={(e) => handleChange(index, 'sellingPrice', parseFloat(e.target.value))}
                                            placeholder="0.00"
                                            className={`w-full px-2 py-1.5 rounded border border-gray-200 dark:border-slate-700 focus:ring-1 focus:ring-green-500 text-right font-mono font-medium text-sm mb-2 ${hasRevenue ? 'text-green-700 dark:text-green-400 bg-white' : 'bg-transparent'}`}
                                        />
                                        <div className="flex flex-col gap-1">
                                            <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={tx.costIncludeVat !== false} // Reusing field/logic? Or need new one? Let's assume standard logic
                                                    onChange={(e) => handleChange(index, 'costIncludeVat', e.target.checked)}
                                                    className="rounded border-gray-300 dark:border-slate-700 text-green-600 focus:ring-green-500 h-3.5 w-3.5"
                                                />
                                                คิด VAT 7%
                                            </label>
                                            <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={tx.includeWht !== false}
                                                    onChange={(e) => handleChange(index, 'includeWht', e.target.checked)}
                                                    className="rounded border-gray-300 dark:border-slate-700 text-green-600 focus:ring-green-500 h-3.5 w-3.5"
                                                />
                                                โดนหัก ณ ที่จ่าย
                                            </label>
                                        </div>
                                    </td>

                                    {/* Delete Action */}
                                    <td className="p-2 align-top text-center pt-4">
                                        <button
                                            onClick={() => handleDelete(index)}
                                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-full transition-colors"
                                            title="ลบรายการ"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                            </svg>
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                        {transactions.length === 0 && (
                            <tr>
                                <td colSpan={8} className="px-6 py-12 text-center text-gray-500 bg-gray-50 dark:bg-slate-900 flex-col">
                                    <div className="flex flex-col items-center justify-center">
                                        <svg className="w-12 h-12 text-gray-300 dark:text-slate-700 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                                        <p className="text-lg font-medium text-gray-900 dark:text-gray-100">ไม่พบรายการข้อมูล</p>
                                        <p className="text-sm text-gray-500 mt-1">ลองอัปโหลดไฟล์ใหม่อีกครั้ง</p>
                                    </div>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Footer with Summary */}
            <div className="bg-white dark:bg-slate-800 px-6 py-4 flex flex-col sm:flex-row justify-between items-center border-t border-gray-200 dark:border-slate-700 gap-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-30">
                <div className="flex gap-6 text-sm">
                    <div className="flex flex-col">
                        <span className="text-gray-500">จำนวนรายการ</span>
                        <span className="font-semibold text-gray-900 text-lg">{transactions.length} รายการ</span>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-gray-500">ต้นทุนรวม (Cost)</span>
                        <span className="font-semibold text-red-600 dark:text-red-400 text-lg">
                            {transactions.reduce((sum, tx) => sum + (Number(tx.cost) || 0), 0).toLocaleString()}
                        </span>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-gray-500">รายรับรวม (Rev)</span>
                        <span className="font-semibold text-green-600 dark:text-green-400 text-lg">
                            {transactions.reduce((sum, tx) => sum + (Number(tx.sellingPrice) || 0), 0).toLocaleString()}
                        </span>
                    </div>
                </div>

                <div className="flex gap-3 w-full sm:w-auto">
                    <button
                        onClick={onCancel}
                        className="flex-1 sm:flex-none px-6 py-2.5 border border-gray-300 dark:border-slate-600 rounded-lg shadow-sm text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors"
                    >
                        ยกเลิก
                    </button>
                    <button
                        onClick={handleConfirm}
                        disabled={transactions.length === 0}
                        className="flex-1 sm:flex-none px-6 py-2.5 border border-transparent text-sm font-medium rounded-lg shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all transform active:scale-95"
                    >
                        ยืนยันและนำเข้าข้อมูล
                    </button>
                </div>
            </div>
        </div>
    );
}
