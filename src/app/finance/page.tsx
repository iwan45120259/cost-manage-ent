"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { getPendingPayouts, updatePayoutStatus, checkAndCompleteProject } from "@/lib/firestore";
import { uploadSlip } from "@/lib/storage";
import { clearUnknownPayouts } from "@/lib/clearPayouts";
import { removeDuplicatePayouts } from "@/lib/removeDuplicatePayouts";
import Link from "next/link";

interface Payout {
    id: string;
    projectId: string;
    projectName: string;
    payeeName: string;
    totalAmount: number;
    status: string;
}

export default function FinancePage() {
    const { user, role, loading } = useAuth();
    const router = useRouter();
    const [payouts, setPayouts] = useState<Payout[]>([]);
    const [loadingData, setLoadingData] = useState(true);

    // Modal State
    const [selectedPayout, setSelectedPayout] = useState<Payout | null>(null);
    const [slipFile, setSlipFile] = useState<File | null>(null);
    const [processing, setProcessing] = useState(false);
    const [cleaning, setCleaning] = useState(false);
    const [removingDuplicates, setRemovingDuplicates] = useState(false);

    useEffect(() => {
        if (!loading && !user) router.push("/login");
        if (!loading && user && role !== 'finance' && role !== 'owner' && role !== 'super_admin') {
            alert("คุณไม่มีสิทธิ์เข้าถึงหน้านี้");
            router.push("/");
        }
    }, [user, role, loading, router]);

    useEffect(() => {
        if (user && (role === 'finance' || role === 'owner' || role === 'super_admin')) {
            loadPayouts();
        }
    }, [user, role]);

    const loadPayouts = async () => {
        setLoadingData(true);
        try {
            const data = await getPendingPayouts();
            setPayouts(data as Payout[]);
        } catch (e) {
            console.error(e);
        } finally {
            setLoadingData(false);
        }
    };

    const handleOpenModal = (payout: Payout) => {
        setSelectedPayout(payout);
        setSlipFile(null);
    };

    const handleCloseModal = () => {
        setSelectedPayout(null);
        setSlipFile(null);
    };

    const handleUploadAndConfirm = async () => {
        if (!selectedPayout) return;
        setProcessing(true);
        try {
            let url = null;
            if (slipFile) {
                try {
                    url = await uploadSlip(slipFile);
                } catch (err) {
                    console.error("Upload failed, proceeding without slip", err);
                    alert("อัปโหลดสลิปไม่สำเร็จ แต่จะดำเนินการต่อ");
                }
            }

            await updatePayoutStatus(selectedPayout.id, "completed", url);
            await checkAndCompleteProject(selectedPayout.projectId);
            handleCloseModal();
            loadPayouts(); // Refresh
        } catch (e) {
            console.error(e);
            alert("เกิดข้อผิดพลาดในการบันทึก");
        } finally {
            setProcessing(false);
        }
    };

    const handleClearUnknownPayouts = async () => {
        if (!confirm('คุณต้องการลบรายการจ่ายเงินที่มีโปรเจกต์เป็น "Unknown" หรือ "test" ทั้งหมดหรือไม่?')) {
            return;
        }

        setCleaning(true);
        try {
            const result = await clearUnknownPayouts();
            if (result.errors.length > 0) {
                alert(`ลบสำเร็จ ${result.deleted} รายการ\nแต่มีข้อผิดพลาด ${result.errors.length} รายการ`);
            } else {
                alert(`✅ ลบสำเร็จ ${result.deleted} รายการ`);
            }
            loadPayouts(); // Refresh
        } catch (e: any) {
            console.error(e);
            alert(`❌ เกิดข้อผิดพลาด: ${e.message}`);
        } finally {
            setCleaning(false);
        }
    };

    const handleRemoveDuplicates = async () => {
        if (!confirm('คุณต้องการลบรายการซ้ำทั้งหมดหรือไม่? (จะเก็บรายการที่สร้างล่าสุด)')) {
            return;
        }

        setRemovingDuplicates(true);
        try {
            const result = await removeDuplicatePayouts();
            if (result.errors.length > 0) {
                alert(`ลบสำเร็จ ${result.deleted} รายการซ้ำ\nแต่มีข้อผิดพลาด ${result.errors.length} รายการ`);
            } else {
                alert(`✅ ลบรายการซ้ำสำเร็จ ${result.deleted} รายการ`);
            }
            loadPayouts(); // Refresh
        } catch (e: any) {
            console.error(e);
            alert(`❌ เกิดข้อผิดพลาด: ${e.message}`);
        } finally {
            setRemovingDuplicates(false);
        }
    };

    if (loading || loadingData) return <div className="flex h-screen items-center justify-center">กำลังโหลด...</div>;

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-slate-950 py-8 transition-colors">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="mb-8">
                    <Link href="/" className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 transition-colors flex items-center gap-1 text-sm font-medium mb-2">&larr; กลับหน้าหลัก</Link>
                    <h1 className="text-3xl font-semibold text-gray-900 dark:text-gray-100 tracking-tight">รายการรอจ่าย (Pending Payouts)</h1>
                </div>

                <div className="bg-white dark:bg-slate-900 shadow-xl overflow-hidden sm:rounded-2xl border border-gray-200 dark:border-slate-800">
                    {payouts.length === 0 ? (
                        <div className="p-6 text-center text-gray-500">
                            ไม่มีรายการรอจ่าย
                        </div>
                    ) : (
                        <>
                            {/* Mobile Card Layout */}
                            <div className="block sm:hidden">
                                {payouts.map((p) => (
                                    <div key={p.id} className="border-b border-gray-200 dark:border-slate-700 p-4 hover:bg-gray-50 dark:hover:bg-slate-800/30 transition-colors">
                                        <div className="space-y-2">
                                            <div className="flex justify-between items-start">
                                                <div className="flex-1">
                                                    <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">โปรเจคต์</div>
                                                    <Link href={`/project-view?id=${p.projectId}`} className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 hover:underline">
                                                        {p.projectName}
                                                    </Link>
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-xs text-gray-500">ผู้รับเงิน (PAYEE)</div>
                                                <div className="text-sm text-gray-900">{p.payeeName}</div>
                                            </div>
                                            <div className="flex justify-between items-center pt-2 border-t border-gray-100">
                                                <div>
                                                    <div className="text-xs text-gray-500 dark:text-gray-400 mb-0.5">ยอดโอนสุทธิ</div>
                                                    <div className="text-lg font-semibold text-gray-900 dark:text-gray-100">฿{p.totalAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
                                                </div>
                                                <button
                                                    onClick={() => handleOpenModal(p)}
                                                    className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-indigo-700 transition-colors"
                                                >
                                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                                    </svg>
                                                    Mark as Paid
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Desktop Table Layout */}
                            <table className="hidden sm:table min-w-full divide-y-2 divide-gray-100 dark:divide-slate-700">
                                <thead className="bg-gray-50 dark:bg-slate-800/50 border-b border-gray-200 dark:border-slate-700">
                                    <tr>
                                        <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">โปรเจคต์</th>
                                        <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">ผู้รับเงิน (Payee)</th>
                                        <th className="px-6 py-4 text-right text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">ยอดโอนสุทธิ</th>
                                        <th className="px-6 py-4 text-center text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white dark:bg-slate-900 divide-y-2 divide-gray-100 dark:divide-slate-700">
                                    {payouts.map((p) => (
                                        <tr key={p.id} className="hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors">
                                            <td className="px-6 py-5 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                                <Link href={`/project-view?id=${p.projectId}`} className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline">
                                                    {p.projectName}
                                                </Link>
                                            </td>
                                            <td className="px-6 py-5 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">{p.payeeName}</td>
                                            <td className="px-6 py-5 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100 text-right font-bold">฿{p.totalAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                                            <td className="px-6 py-5 whitespace-nowrap text-center text-sm">
                                                <button
                                                    onClick={() => handleOpenModal(p)}
                                                    className="px-4 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-all"
                                                >
                                                    Mark as Paid
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </>
                    )}
                </div>

                {/* Modal */}
                {selectedPayout && (
                    <div className="fixed inset-0 flex items-center justify-center p-4 z-50">
                        {/* Backdrop with blur */}
                        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={handleCloseModal}></div>

                        <div className="relative bg-white border border-gray-200 shadow-2xl rounded-2xl max-w-md w-full p-8 text-center">
                            <h3 className="text-xl font-semibold text-gray-900 mb-6 tracking-tight">ยืนยันการโอนเงิน</h3>
                            <div className="space-y-4">
                                <p className="text-sm text-gray-500">
                                    โอนให้: <span className="font-bold text-gray-900">{selectedPayout.payeeName}</span><br />
                                    ยอดเงิน: <span className="font-bold text-gray-900">{selectedPayout.totalAmount.toLocaleString()}</span> บาท
                                </p>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700">แนบสลิปการโอน (ไม่บังคับ / Optional)</label>
                                    <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => setSlipFile(e.target.files ? e.target.files[0] : null)}
                                        className="mt-1 block w-full text-sm text-gray-500
                                  file:mr-4 file:py-2 file:px-4
                                  file:rounded-full file:border-0
                                  file:text-sm file:font-semibold
                                  file:bg-indigo-50 file:text-indigo-700
                                  hover:file:bg-indigo-100"
                                    />
                                </div>
                            </div>
                            <div className="mt-8 flex justify-center gap-3">
                                <button
                                    onClick={handleCloseModal}
                                    className="flex-1 px-6 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 transition-all"
                                >
                                    ยกเลิก
                                </button>
                                <button
                                    onClick={handleUploadAndConfirm}
                                    disabled={processing}
                                    className="flex-1 px-6 py-2.5 bg-green-600 border border-transparent rounded-xl text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50 transition-all shadow-md active:scale-95"
                                >
                                    {processing ? "กำลังบันทึก..." : "ยืนยัน (Paid)"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
}
