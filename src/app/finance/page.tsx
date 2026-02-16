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
        <div className="min-h-screen bg-gray-50 py-8">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="mb-6">
                    <Link href="/" className="text-indigo-600 hover:text-indigo-900">&larr; กลับหน้าหลัก</Link>
                    <h1 className="text-3xl font-bold text-gray-900 mt-2">รายการรอจ่าย (Pending Payouts)</h1>
                </div>

                <div className="bg-white shadow overflow-hidden sm:rounded-lg">
                    {payouts.length === 0 ? (
                        <div className="p-6 text-center text-gray-500">
                            ไม่มีรายการรอจ่าย
                        </div>
                    ) : (
                        <>
                            {/* Mobile Card Layout */}
                            <div className="block sm:hidden">
                                {payouts.map((p) => (
                                    <div key={p.id} className="border-b border-gray-200 p-4 hover:bg-gray-50">
                                        <div className="space-y-2">
                                            <div className="flex justify-between items-start">
                                                <div className="flex-1">
                                                    <div className="text-xs text-gray-500 mb-1">โปรเจคต์</div>
                                                    <Link href={`/project-view?id=${p.projectId}`} className="text-sm font-medium text-indigo-600 hover:text-indigo-900 hover:underline">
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
                                                    <div className="text-xs text-gray-500">ยอดโอนสุทธิ</div>
                                                    <div className="text-lg font-bold text-gray-900">{p.totalAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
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
                            <table className="hidden sm:table min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">โปรเจคต์</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ผู้รับเงิน (Payee)</th>
                                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">ยอดโอนสุทธิ</th>
                                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {payouts.map((p) => (
                                        <tr key={p.id}>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                                <Link href={`/project-view?id=${p.projectId}`} className="text-indigo-600 hover:text-indigo-900 hover:underline">
                                                    {p.projectName}
                                                </Link>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{p.payeeName}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-right font-bold">{p.totalAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-center text-sm font-medium">
                                                <button
                                                    onClick={() => handleOpenModal(p)}
                                                    className="text-indigo-600 hover:text-indigo-900"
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
                    <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center p-4 z-50">
                        <div className="bg-white rounded-lg max-w-md w-full p-6">
                            <h3 className="text-lg font-medium text-gray-900 mb-4">ยืนยันการโอนเงิน</h3>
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
                            <div className="mt-6 flex justify-end gap-3">
                                <button
                                    onClick={handleCloseModal}
                                    className="bg-white border border-gray-300 rounded-md px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                                >
                                    ยกเลิก
                                </button>
                                <button
                                    onClick={handleUploadAndConfirm}
                                    disabled={processing}
                                    className="bg-green-600 border border-transparent rounded-md px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                                >
                                    {processing ? "กำลังบันทึก..." : "ยืนยัน (Mark as Paid)"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
}
