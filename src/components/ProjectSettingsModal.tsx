import { useState, useEffect } from "react";
import { useModal } from "@/context/ModalContext";
import { getAllUsers } from "@/lib/firestore";

interface TeamAllocation {
    id: string;
    payeeName: string;
    type: 'percent' | 'amount';
    value: number;
    payeeEmail?: string;
    payeeUid?: string;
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
    isLocked?: boolean;
}

export default function ProjectSettingsModal({ isOpen, onClose, project, netProfit, onSave, isLocked = false }: Props) {
    const { showModal } = useModal();
    const [submitting, setSubmitting] = useState(false);
    const [systemUsers, setSystemUsers] = useState<any[]>([]);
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

    useEffect(() => {
        const fetchUsers = async () => {
            const users = await getAllUsers();
            // Filter out pending users if needed, but for now show all who can be payees
            setSystemUsers(users);
        };
        fetchUsers();
    }, []);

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

            <div className="relative w-full max-w-2xl bg-white rounded-lg shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
                <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
                    <h3 className="text-lg leading-6 font-medium text-gray-900" id="modal-title">
                        {isLocked ? "สรุปการตั้งค่าโปรเจค (Read Only)" : "ตั้งค่าโปรเจค & จัดสรรกำไร"}
                    </h3>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-600">
                        <span className="sr-only">Close</span>
                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <div className="px-6 py-4 overflow-y-auto">
                    <div className="space-y-6">
                        {/* General Settings */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-md">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">หัก ณ ที่จ่ายรับ (%)</label>
                                <input
                                    type="number"
                                    value={formData.whtRate}
                                    onChange={(e) => setFormData({ ...formData, whtRate: Number(e.target.value) })}
                                    disabled={isLocked}
                                    className={`mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border bg-white text-gray-900 ${isLocked ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">ส่วนแบ่งบริษัท (%)</label>
                                <div className="relative rounded-md shadow-sm">
                                    <input
                                        type="number"
                                        value={formData.profitShareCompany}
                                        onChange={(e) => setFormData({ ...formData, profitShareCompany: Number(e.target.value) })}
                                        disabled={isLocked}
                                        className={`mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border pr-16 bg-white text-gray-900 ${isLocked ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                                    />
                                    <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                                        <span className="text-gray-600 sm:text-xs">
                                            ≈ {companyShareAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })} THB
                                        </span>
                                    </div>
                                </div>
                            </div>
                            {/* Project Date - Only for Draft */}
                            {project.status === 'draft' && (
                                <div className="sm:col-span-2">
                                    <label className="block text-sm font-medium text-gray-700">
                                        วันที่โปรเจค (Project Date)
                                        <span className="text-gray-600 text-xs ml-1">(ไม่บังคับ)</span>
                                    </label>
                                    <input
                                        type="date"
                                        value={formData.projectDate}
                                        onChange={(e) => setFormData({ ...formData, projectDate: e.target.value })}
                                        disabled={isLocked}
                                        className={`mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border bg-white text-gray-900 ${isLocked ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                                    />
                                    <p className="mt-1 text-xs text-gray-600">
                                        ระบุวันที่อ้างอิงสำหรับโปรเจคนี้ (เช่น วันที่เริ่มงาน หรือวันที่กำหนดเสร็จ)
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Team Allocation */}
                        <div className="border-t pt-4 border-gray-200">
                            <div className="flex justify-between items-center mb-2">
                                <h3 className="text-sm font-medium text-gray-900">โครงสร้างทีมงาน (Team Allocation)</h3>
                                <div className="text-sm font-semibold text-green-900 bg-green-100 px-2 py-1 rounded border border-green-300">
                                    กองกลางทีม: {teamProfitPool.toLocaleString(undefined, { maximumFractionDigits: 0 })} THB
                                </div>
                            </div>

                            <div className="space-y-3">
                                {formData.teamAllocations.map((alloc, index) => {
                                    const calculatedAmount = alloc.type === 'percent'
                                        ? teamProfitPool * (alloc.value / 100)
                                        : alloc.value;

                                    return (
                                        <div key={alloc.id || index} className="flex flex-col sm:flex-row gap-2 items-start sm:items-center bg-white p-3 border border-gray-200 rounded shadow-sm">
                                            <div className="flex-grow w-full sm:w-auto space-y-2">
                                                <div className="relative">
                                                    <select
                                                        className={`block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border bg-white text-gray-900 ${isLocked ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                                                        value={alloc.payeeUid || "custom"}
                                                        disabled={isLocked}
                                                        onChange={(e) => {
                                                            const val = e.target.value;
                                                            if (val === "custom") {
                                                                handleAllocationChange(index, 'payeeUid', undefined);
                                                                handleAllocationChange(index, 'payeeEmail', undefined);
                                                                handleAllocationChange(index, 'payeeName', "");
                                                            } else {
                                                                const chosenUser = systemUsers.find(u => u.uid === val);
                                                                if (chosenUser) {
                                                                    handleAllocationChange(index, 'payeeUid', chosenUser.uid);
                                                                    handleAllocationChange(index, 'payeeEmail', chosenUser.email);
                                                                    handleAllocationChange(index, 'payeeName', chosenUser.displayName);
                                                                }
                                                            }
                                                        }}
                                                    >
                                                        <option value="custom">-- พิมพ์ชื่อเอง (Custom Name) --</option>
                                                        {systemUsers.map(u => (
                                                            <option key={u.uid} value={u.uid}>{u.displayName} ({u.email})</option>
                                                        ))}
                                                    </select>
                                                </div>

                                                {(!alloc.payeeUid || alloc.payeeUid === "custom") && (
                                                    <input
                                                        type="text"
                                                        placeholder="พิมพ์ชื่อผู้รับเงิน..."
                                                        className={`block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border bg-white text-gray-900 placeholder-gray-400 mt-2 ${isLocked ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                                                        value={alloc.payeeName}
                                                        disabled={isLocked}
                                                        onChange={(e) => handleAllocationChange(index, 'payeeName', e.target.value)}
                                                    />
                                                )}

                                                {alloc.payeeUid && (
                                                    <div className="text-xs text-indigo-600 font-medium px-2 py-1 bg-indigo-50 rounded">
                                                        Selected: {alloc.payeeName} ({alloc.payeeEmail})
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex gap-2 w-full sm:w-auto justify-between sm:justify-start">
                                                <div className="flex w-32">
                                                    <select
                                                        className={`block w-14 rounded-l-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-xs p-2 border-r-0 border bg-gray-50 text-gray-900 ${isLocked ? 'cursor-not-allowed' : ''}`}
                                                        value={alloc.type}
                                                        disabled={isLocked}
                                                        onChange={(e) => handleAllocationChange(index, 'type', e.target.value)}
                                                    >
                                                        <option value="percent">%</option>
                                                        <option value="amount">฿</option>
                                                    </select>
                                                    <input
                                                        type="number"
                                                        className={`block w-full rounded-r-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border bg-white text-gray-900 ${isLocked ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                                                        value={alloc.value}
                                                        disabled={isLocked}
                                                        onChange={(e) => handleAllocationChange(index, 'value', Number(e.target.value))}
                                                    />
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <div className="text-xs text-right text-gray-600 w-24">
                                                        {alloc.type === 'percent' ? `≈ ${calculatedAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : '-'}
                                                    </div>
                                                    {!isLocked && (
                                                        <button
                                                            onClick={() => handleRemoveAllocation(index)}
                                                            className="text-red-400 hover:text-red-700 p-1"
                                                        >
                                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                                                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                                            </svg>
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            {!isLocked && (
                                <button
                                    onClick={handleAddAllocation}
                                    className="mt-4 w-full sm:w-auto px-4 py-2 text-sm text-indigo-900 bg-indigo-100 hover:bg-indigo-200 border-2 border-indigo-300 rounded-lg flex items-center justify-center gap-2 font-bold transition-all shadow-sm"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                    </svg>
                                    เพิ่มผู้รับผลประโยชน์
                                </button>
                            )}

                            {/* Summary Footer */}
                            <div className={`mt-4 p-4 rounded-lg flex justify-between items-center text-sm border-2 font-bold ${remainingPool >= 0
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                : 'bg-rose-100 text-rose-900 border-rose-300'
                                }`}>
                                <span className="flex items-center gap-2">
                                    <span className={`w-3 h-3 rounded-full ${remainingPool >= 0 ? 'bg-emerald-600' : 'bg-rose-600'}`}></span>
                                    คงเหลือ (Remaining):
                                </span>
                                <span className="text-xl font-bold tracking-tight">{remainingPool.toLocaleString(undefined, { maximumFractionDigits: 2 })} THB</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-end gap-3 rounded-b-lg">
                    <button
                        type="button"
                        className="inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:text-sm"
                        onClick={onClose}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-indigo-600 text-base font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:text-sm disabled:bg-gray-400"
                        onClick={handleSave}
                        disabled={submitting || isLocked}
                    >
                        {isLocked ? "View Only" : submitting ? "Processing..." : "Save Changes"}
                    </button>
                </div>
            </div>
        </div>
    );
}
