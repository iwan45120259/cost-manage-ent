import { useState, useEffect } from "react";
import { useModal } from "@/context/ModalContext";

interface TeamAllocation {
    id: string;
    payeeName: string;
    type: 'percent' | 'amount';
    value: number;
}

interface Project {
    id: string;
    whtRate: number;
    profitShareCompany: number;
    teamAllocations: TeamAllocation[];
    projectDate?: any;  // Firestore Timestamp
    status: string;
    projectCode?: string;
}

interface Props {
    isOpen: boolean;
    onClose: () => void;
    project: Project;
    netProfit: number;
    onSave: (data: Partial<Project>) => Promise<void>;
}

export default function ProjectSettingsModal({ isOpen, onClose, project, netProfit, onSave }: Props) {
    const [submitting, setSubmitting] = useState(false);
    const [formData, setFormData] = useState<{
        whtRate: number;
        profitShareCompany: number;
        teamAllocations: TeamAllocation[];
        projectDate: string;
    }>({
        whtRate: project.whtRate,
        profitShareCompany: project.profitShareCompany,
        teamAllocations: project.teamAllocations || [],
        projectDate: project.projectDate
            ? (project.projectDate.toDate
                ? new Date(project.projectDate.toDate()).toISOString().split('T')[0]
                : new Date(project.projectDate.seconds * 1000).toISOString().split('T')[0])
            : new Date().toISOString().split('T')[0]  // Default to today
    });

    // Reset when open
    useEffect(() => {
        if (isOpen) {
            setFormData({
                whtRate: project.whtRate,
                profitShareCompany: project.profitShareCompany,
                teamAllocations: project.teamAllocations || [],
                projectDate: project.projectDate
                    ? (project.projectDate.toDate
                        ? new Date(project.projectDate.toDate()).toISOString().split('T')[0]
                        : new Date(project.projectDate.seconds * 1000).toISOString().split('T')[0])
                    : new Date().toISOString().split('T')[0]  // Default to today
            });
        }
    }, [isOpen, project]);

    const handleAddAllocation = () => {
        setFormData(prev => ({
            ...prev,
            teamAllocations: [...prev.teamAllocations, { id: Date.now().toString(), payeeName: "", type: 'percent', value: 0 }]
        }));
    };

    const handleRemoveAllocation = (index: number) => {
        setFormData(prev => {
            const newAlloc = [...prev.teamAllocations];
            newAlloc.splice(index, 1);
            return { ...prev, teamAllocations: newAlloc };
        });
    };

    const handleAllocationChange = (index: number, field: keyof TeamAllocation, value: any) => {
        setFormData(prev => {
            const newAlloc = [...prev.teamAllocations];
            (newAlloc[index] as any)[field] = value;
            return { ...prev, teamAllocations: newAlloc };
        });
    };

    const handleSave = async () => {
        setSubmitting(true);
        try {
            // Convert date string to Firestore Timestamp
            const projectDateTimestamp = formData.projectDate
                ? { seconds: new Date(formData.projectDate).getTime() / 1000, nanoseconds: 0 }
                : null;

            await onSave({
                whtRate: formData.whtRate,
                profitShareCompany: formData.profitShareCompany,
                teamAllocations: formData.teamAllocations,
                projectDate: projectDateTimestamp
            });
            onClose();
        } finally {
            setSubmitting(false);
        }
    };

    if (!isOpen) return null;

    // Real-time Calculations
    const companyShareAmount = netProfit * (formData.profitShareCompany / 100);
    const teamProfitPool = netProfit - companyShareAmount;

    // Calculate Allocated Total
    const allocatedTotal = formData.teamAllocations.reduce((sum, alloc) => {
        if (alloc.type === 'percent') {
            return sum + (teamProfitPool * (alloc.value / 100));
        } else {
            return sum + alloc.value;
        }
    }, 0);

    const remainingPool = teamProfitPool - allocatedTotal;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
            <div className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity" onClick={onClose} aria-hidden="true"></div>

            <div className="relative w-full max-w-2xl bg-white dark:bg-slate-800 rounded-lg shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
                <div className="px-6 py-4 border-b border-gray-200 dark:border-slate-700 flex justify-between items-center">
                    <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white" id="modal-title">
                        ตั้งค่าโปรเจค & จัดสรรกำไร
                    </h3>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-600 dark:hover:text-gray-300">
                        <span className="sr-only">Close</span>
                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <div className="px-6 py-4 overflow-y-auto">
                    <div className="space-y-6">
                        {/* General Settings */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 dark:bg-slate-700/50 p-4 rounded-md">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">หัก ณ ที่จ่ายรับ (%)</label>
                                <input
                                    type="number"
                                    value={formData.whtRate}
                                    onChange={(e) => setFormData({ ...formData, whtRate: Number(e.target.value) })}
                                    className="mt-1 block w-full rounded-md border-gray-300 dark:border-slate-600 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border bg-white dark:bg-slate-700 text-gray-900 dark:text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">ส่วนแบ่งบริษัท (%)</label>
                                <div className="relative rounded-md shadow-sm">
                                    <input
                                        type="number"
                                        value={formData.profitShareCompany}
                                        onChange={(e) => setFormData({ ...formData, profitShareCompany: Number(e.target.value) })}
                                        className="mt-1 block w-full rounded-md border-gray-300 dark:border-slate-600 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border pr-16 bg-white dark:bg-slate-700 text-gray-900 dark:text-white"
                                    />
                                    <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                                        <span className="text-gray-600 dark:text-gray-400 sm:text-xs">
                                            ≈ {companyShareAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })} THB
                                        </span>
                                    </div>
                                </div>
                            </div>
                            {/* Project Date - Only for Draft */}
                            {project.status === 'draft' && (
                                <div className="sm:col-span-2">
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                                        วันที่โปรเจค (Project Date)
                                        <span className="text-gray-600 dark:text-gray-400 text-xs ml-1">(ไม่บังคับ)</span>
                                    </label>
                                    <input
                                        type="date"
                                        value={formData.projectDate}
                                        onChange={(e) => setFormData({ ...formData, projectDate: e.target.value })}
                                        className="mt-1 block w-full rounded-md border-gray-300 dark:border-slate-600 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border bg-white dark:bg-slate-700 text-gray-900 dark:text-white dark:[color-scheme:dark]"
                                    />
                                    <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
                                        ระบุวันที่อ้างอิงสำหรับโปรเจคนี้ (เช่น วันที่เริ่มงาน หรือวันที่กำหนดเสร็จ)
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Team Allocation */}
                        <div className="border-t pt-4 border-gray-200 dark:border-slate-700">
                            <div className="flex justify-between items-center mb-2">
                                <h3 className="text-sm font-medium text-gray-900 dark:text-white">โครงสร้างทีมงาน (Team Allocation)</h3>
                                <div className="text-sm font-semibold text-gray-700 dark:text-gray-200 bg-green-50 dark:bg-green-900/30 px-2 py-1 rounded">
                                    กองกลางทีม: {teamProfitPool.toLocaleString(undefined, { maximumFractionDigits: 0 })} THB
                                </div>
                            </div>

                            <div className="space-y-3">
                                {formData.teamAllocations.map((alloc, index) => {
                                    const calculatedAmount = alloc.type === 'percent'
                                        ? teamProfitPool * (alloc.value / 100)
                                        : alloc.value;

                                    return (
                                        <div key={alloc.id || index} className="flex flex-col sm:flex-row gap-2 items-start sm:items-center bg-white dark:bg-slate-800 p-2 border border-gray-200 dark:border-slate-700 rounded shadow-sm">
                                            <div className="flex-grow w-full sm:w-auto">
                                                <input
                                                    type="text"
                                                    placeholder="ชื่อ (Payee Name)"
                                                    className="block w-full rounded-md border-gray-300 dark:border-slate-600 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border bg-white dark:bg-slate-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500"
                                                    value={alloc.payeeName}
                                                    onChange={(e) => handleAllocationChange(index, 'payeeName', e.target.value)}
                                                />
                                            </div>
                                            <div className="flex gap-2 w-full sm:w-auto justify-between sm:justify-start">
                                                <div className="flex w-32">
                                                    <select
                                                        className="block w-14 rounded-l-md border-gray-300 dark:border-slate-600 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-xs p-2 border-r-0 border bg-gray-50 dark:bg-slate-600 text-gray-900 dark:text-white"
                                                        value={alloc.type}
                                                        onChange={(e) => handleAllocationChange(index, 'type', e.target.value)}
                                                    >
                                                        <option value="percent">%</option>
                                                        <option value="amount">฿</option>
                                                    </select>
                                                    <input
                                                        type="number"
                                                        className="block w-full rounded-r-md border-gray-300 dark:border-slate-600 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border bg-white dark:bg-slate-700 text-gray-900 dark:text-white"
                                                        value={alloc.value}
                                                        onChange={(e) => handleAllocationChange(index, 'value', Number(e.target.value))}
                                                    />
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <div className="text-xs text-right text-gray-600 dark:text-gray-400 w-24">
                                                        {alloc.type === 'percent' ? `≈ ${calculatedAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : '-'}
                                                    </div>
                                                    <button
                                                        onClick={() => handleRemoveAllocation(index)}
                                                        className="text-red-400 hover:text-red-700 dark:hover:text-red-300 p-1"
                                                    >
                                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                                            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                                        </svg>
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            <button
                                onClick={handleAddAllocation}
                                className="mt-3 text-sm text-indigo-600 hover:text-indigo-900 dark:text-indigo-400 dark:hover:text-indigo-300 flex items-center gap-1 font-medium"
                            >
                                + เพิ่มผู้รับผลประโยชน์
                            </button>

                            {/* Summary Footer */}
                            <div className={`mt-4 p-3 rounded-md flex justify-between items-center text-sm font-semibold ${remainingPool >= 0 ? 'bg-green-50 dark:bg-green-900/30 text-green-800 dark:text-green-300' : 'bg-red-50 dark:bg-red-900/30 text-red-800 dark:text-red-300'}`}>
                                <span>คงเหลือ (Remaining):</span>
                                <span className="text-lg">{remainingPool.toLocaleString(undefined, { maximumFractionDigits: 2 })} THB</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="px-6 py-4 bg-gray-50 dark:bg-slate-700 border-t border-gray-200 dark:border-slate-600 flex justify-end gap-3 rounded-b-lg">
                    <button
                        type="button"
                        className="inline-flex justify-center rounded-md border border-gray-300 dark:border-slate-500 shadow-sm px-4 py-2 bg-white dark:bg-slate-600 text-base font-medium text-gray-700 dark:text-white hover:bg-gray-50 dark:hover:bg-slate-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:text-sm"
                        onClick={onClose}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-indigo-600 text-base font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:text-sm disabled:bg-gray-400"
                        onClick={handleSave}
                        disabled={submitting}
                    >
                        {submitting ? "Processing..." : "Save Changes"}
                    </button>
                </div>
            </div>
        </div>
    );
}
