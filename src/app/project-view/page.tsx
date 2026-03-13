"use client";
import { useEffect, useState, use, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { getProjectById, getTransactionsByProject, addTransaction, deleteTransaction, updateProjectStatus, createPayouts, updateTransaction, getPayoutsByProject, updatePayoutStatus as updatePayoutStatusFS, checkAndCompleteProject, updateProject, deleteProject, deleteProjectWithValidation, deleteProjectCascade, getUser, deletePayoutsByProjectId, softDeleteProject } from "@/lib/firestore";
import { uploadSlip } from "@/lib/storage";
import Link from "next/link";
import { Timestamp, serverTimestamp } from "firebase/firestore";
import { useModal } from "@/context/ModalContext";
import ProjectSettingsModal from "@/components/ProjectSettingsModal";

interface TeamAllocation {
    id: string;
    payeeName: string;
    type: 'percent' | 'amount';
    value: number;
    payeeEmail?: string;
    payeeUid?: string;
}

interface ProjectFinancials {
    totalRevenue: number;
    totalCost: number;
    netProfit: number;
    margin: number;
    updatedAt?: any;
}

interface Project {
    id: string;
    projectName: string;
    note?: string;
    status: string;
    projectDate?: any;  // Firestore Timestamp
    whtRate: number;
    profitShareCompany: number;
    teamAllocations: TeamAllocation[]; // Replaces teamShares
    createdBy: string;
    ownerName?: string;
    ownerEmail?: string;
    financials?: ProjectFinancials;
    projectCode?: string;
}

interface Transaction {
    id?: string;
    name: string;
    note?: string;
    cost: number;
    sellingPrice: number;
    margin: number;
    type: 'supplier' | 'reimbursement';
    payer?: string;
    includeVat?: boolean;
    includeWht?: boolean;
    costIncludeVat?: boolean;
    expenseWhtRate?: number;
    isAbsorb?: boolean;
}

interface Payout {
    id: string;
    projectId: string;
    projectName: string;
    payeeName: string;
    payeeEmail?: string;
    payeeUid?: string;
    totalAmount: number;
    status: string;
    slipUrl?: string;
    paidAt?: any;
}

function ProjectContent() {
    const searchParams = useSearchParams();
    const id = searchParams.get('id');

    const { user, role } = useAuth();
    const router = useRouter();
    const [project, setProject] = useState<Project | null>(null);
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [payouts, setPayouts] = useState<Payout[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const { showModal } = useModal();
    const [noteInput, setNoteInput] = useState("");

    // Authority Checks
    const isSuperAdmin = role === 'super_admin';
    const isFinance = role === 'finance' || role === 'super_admin';
    const isOwner = user?.uid === project?.createdBy || role === 'owner';
    // Project is ONLY editable if it is in DRAFT status
    const isEditable = project?.status === 'draft' && (isSuperAdmin || isFinance || isOwner);
    const isLocked = project?.status !== 'draft';

    // Settings Modal State
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);

    useEffect(() => {
        if (project) {
            setNoteInput(project.note || "");
        }
    }, [project]);

    // Edit State
    const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

    // Payout Modal State
    const [selectedPayout, setSelectedPayout] = useState<Payout | null>(null);
    const [slipFile, setSlipFile] = useState<File | null>(null);
    const [processingPayout, setProcessingPayout] = useState(false);

    // Form State
    const [newTrans, setNewTrans] = useState<Transaction>({
        name: "",
        note: "",
        cost: 0,
        sellingPrice: 0,
        margin: 0,
        type: 'supplier',
        payer: "",
        includeVat: true,
        includeWht: true,
        costIncludeVat: false,
        expenseWhtRate: 0,
        isAbsorb: false
    });

    useEffect(() => {
        if (id) {
            loadData();
        } else {
            setLoading(false);
        }
    }, [id]);

    const loadData = async () => {
        if (!id) return;
        setLoading(true);
        try {
            const p = await getProjectById(id);
            const t = await getTransactionsByProject(id);

            // Legacy Backfill (Display only)
            const projectData = p as any;
            if (projectData && !projectData.ownerName && projectData.createdBy) {
                const ownerUser = await getUser(projectData.createdBy);
                if (ownerUser) {
                    projectData.ownerName = ownerUser.displayName;
                    projectData.ownerEmail = ownerUser.email;
                }
            }

            setProject(p as Project);
            setTransactions(t as Transaction[]);

            // Load payouts if authorized
            if (role === 'finance' || role === 'super_admin') {
                const pay = await getPayoutsByProject(id);
                setPayouts(pay as Payout[]);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    // --- Calculations Helpers ---
    const calculateAccountingExpense = (t: Transaction) => {
        const baseCost = Number(t.cost);
        let expense = baseCost;
        if (t.isAbsorb && t.expenseWhtRate && t.expenseWhtRate > 0) {
            const tax = baseCost * (t.expenseWhtRate / (100 - t.expenseWhtRate));
            expense += tax;
        }
        return expense;
    };

    const calculateNetPayment = (t: Transaction) => {
        const baseCost = Number(t.cost);
        const vat = t.costIncludeVat ? baseCost * 0.07 : 0;
        let whtDeduction = 0;
        if (!t.isAbsorb && t.expenseWhtRate && t.expenseWhtRate > 0) {
            whtDeduction = baseCost * (t.expenseWhtRate / 100);
        }
        return (baseCost - whtDeduction) + vat;
    };
    useEffect(() => {
        if (!loading && project && transactions.length > 0) {
            const calculateStats = () => {
                const totalSales = transactions.reduce((sum, t) => sum + Number(t.sellingPrice), 0);
                const vat = transactions.reduce((sum, t) => {
                    if (t.includeVat === false) return sum;
                    return sum + (Number(t.sellingPrice) * 0.07);
                }, 0);
                const whtRevenue = transactions.reduce((sum, t) => {
                    if (t.includeWht === false) return sum;
                    return sum + (Number(t.sellingPrice) * ((project.whtRate || 0) / 100));
                }, 0);
                const totalRevenue = (totalSales - whtRevenue) + vat;
                const totalRealMargin = transactions.reduce((sum, t) => sum + (Number(t.sellingPrice) - calculateAccountingExpense(t)), 0);
                const netProfit = totalRealMargin - whtRevenue;

                const totalCost = transactions.reduce((sum, t) => {
                    const baseCost = Number(t.cost);
                    let expense = baseCost;
                    if (t.isAbsorb && t.expenseWhtRate && t.expenseWhtRate > 0) {
                        const tax = baseCost * (t.expenseWhtRate / (100 - t.expenseWhtRate));
                        expense += tax;
                    }
                    return sum + expense;
                }, 0);

                return { totalRevenue, totalCost, netProfit, margin: totalRealMargin };
            };

            const current = calculateStats();
            const saved = project.financials;

            // Simple check: if saved is missing OR values differ significantly (> 1.0)
            const needsUpdate = !saved ||
                Math.abs(saved.totalRevenue - current.totalRevenue) > 1 ||
                Math.abs(saved.netProfit - current.netProfit) > 1;

            if (needsUpdate) {
                console.log("Auto-syncing financials...");
                syncProjectStats(project, transactions).then(() => {
                    // Update local state to prevent loop
                    setProject(prev => prev ? ({
                        ...prev,
                        financials: { ...current, updatedAt: new Date() }
                    }) : null);
                });
            }
        }
    }, [loading, project?.id, transactions, project?.whtRate]); // Dep: project.id to avoid deep loop, but need whtRate

    const syncProjectStats = async (proj: Project, trans: Transaction[]) => {
        try {
            const totalSales = trans.reduce((sum, t) => sum + Number(t.sellingPrice), 0);
            const vat = trans.reduce((sum, t) => {
                if (t.includeVat === false) return sum;
                return sum + (Number(t.sellingPrice) * 0.07);
            }, 0);
            const whtRevenue = trans.reduce((sum, t) => {
                if (t.includeWht === false) return sum;
                return sum + (Number(t.sellingPrice) * ((proj.whtRate || 0) / 100));
            }, 0);
            const totalRevenue = (totalSales - whtRevenue) + vat;

            const totalRealMargin = trans.reduce((sum, t) => sum + (Number(t.sellingPrice) - calculateAccountingExpense(t)), 0);
            const netProfit = totalRealMargin - whtRevenue;

            const companyShare = netProfit * ((proj.profitShareCompany || 0) / 100);
            const personPool = netProfit - companyShare;

            const totalCost = trans.reduce((sum, t) => {
                const baseCost = Number(t.cost);
                let expense = baseCost;
                if (t.isAbsorb && t.expenseWhtRate && t.expenseWhtRate > 0) {
                    const tax = baseCost * (t.expenseWhtRate / (100 - t.expenseWhtRate));
                    expense += tax;
                }
                return sum + expense;
            }, 0);

            const financials = {
                totalRevenue,
                totalCost,
                netProfit,
                margin: totalRealMargin,
                updatedAt: serverTimestamp()
            };

            await updateProject(proj.id, {
                totalRevenue,
                netProfit,
                totalCost,
                totalMargin: totalRealMargin,
                companyProfit: companyShare,
                teamProfit: personPool,
                financials
            });
            console.log("Stats synced automatically");
        } catch (error) {
            console.error("Failed to sync stats", error);
        }
    };

    const handleOpenPayoutModal = (payout: Payout) => {
        setSelectedPayout(payout);
        setSlipFile(null);
    };

    const handleClosePayoutModal = () => {
        setSelectedPayout(null);
        setSlipFile(null);
    };

    const handleUploadAndConfirmPayout = async () => {
        if (!selectedPayout) return;
        setProcessingPayout(true);
        try {
            let url = null;
            if (slipFile) {
                try {
                    url = await uploadSlip(slipFile);
                } catch (err) {
                    console.error("Upload failed, proceeding without slip", err);
                    showModal('alert', { title: "แจ้งเตือน", message: "อัปโหลดสลิปไม่สำเร็จ แต่จะดำเนินการต่อ..." });
                }
            }

            await updatePayoutStatusFS(selectedPayout.id, "completed", url);
            await checkAndCompleteProject(selectedPayout.projectId);
            handleClosePayoutModal();
            loadData(); // Refresh all data
        } catch (e) {
            console.error(e);
            showModal('alert', { title: "เกิดข้อผิดพลาด", message: "การอัปเดตสลิปไม่สำเร็จ" });
        } finally {
            setProcessingPayout(false);
        }
    };

    const handleInputChange = (field: keyof Transaction, value: any) => {
        const updated = { ...newTrans, [field]: value };
        if (field === 'cost' || field === 'sellingPrice') {
            updated.margin = Number(updated.sellingPrice) - Number(updated.cost);
        }
        setNewTrans(updated);
    };

    const handleAddOrUpdateTransaction = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!project) return;
        try {
            const dataToSave = {
                ...newTrans,
                note: newTrans.note || "",
                cost: Number(newTrans.cost),
                sellingPrice: Number(newTrans.sellingPrice),
                margin: Number(newTrans.sellingPrice) - Number(newTrans.cost),
                payer: newTrans.type === 'reimbursement' ? newTrans.payer : null,
                // Ensure defaults
                includeVat: newTrans.includeVat ?? true,
                includeWht: newTrans.includeWht ?? true,
                costIncludeVat: newTrans.costIncludeVat ?? false,
                expenseWhtRate: Number(newTrans.expenseWhtRate || 0),
                isAbsorb: newTrans.isAbsorb ?? false
            };

            if (editingTransaction?.id) {
                await updateTransaction(editingTransaction.id, dataToSave);
                setEditingTransaction(null);
            } else {
                await addTransaction(project.id, dataToSave);
            }

            // Sync Stats Automatically
            const freshTrans = await getTransactionsByProject(project.id) as Transaction[];
            await syncProjectStats(project, freshTrans);

            // Reset Form 
            setNewTrans({
                name: "",
                note: "",
                cost: 0,
                sellingPrice: 0,
                margin: 0,
                type: 'supplier',
                payer: "",
                includeVat: true,
                includeWht: true,
                costIncludeVat: false,
                expenseWhtRate: 0,
                isAbsorb: false
            });
            loadData();
        } catch (e) {
            console.error(e);
            showModal('alert', { title: "เกิดข้อผิดพลาด", message: "บันทึกรายการไม่สำเร็จ" });
        }
    };

    const handleEditTransaction = (t: Transaction) => {
        setEditingTransaction(t);
        setNewTrans({
            id: t.id,
            name: t.name,
            note: t.note || "",
            cost: t.cost,
            sellingPrice: t.sellingPrice,
            margin: t.margin,
            type: t.type,
            payer: t.payer || "",
            includeVat: t.includeVat ?? true,
            includeWht: t.includeWht ?? true,
            costIncludeVat: t.costIncludeVat || false,
            expenseWhtRate: t.expenseWhtRate || 0,
            isAbsorb: t.isAbsorb || false
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleCancelEdit = () => {
        setEditingTransaction(null);
        setNewTrans({
            name: "",
            note: "",
            cost: 0,
            sellingPrice: 0,
            margin: 0,
            type: 'supplier',
            payer: "",
            includeVat: true,
            includeWht: true,
            costIncludeVat: false,
            expenseWhtRate: 0,
            isAbsorb: false
        });
    };

    const handleDeleteTransaction = async (tid: string) => {
        showModal('confirm', {
            title: "ยืนยันการลบ",
            message: "คุณแน่ใจหรือไม่ที่จะลบรายการนี้?",
            isDestructive: true,
            confirmText: "ลบรายการ",
            onConfirm: async () => {
                await deleteTransaction(tid);
                const freshTrans = await getTransactionsByProject(project!.id) as Transaction[];
                await syncProjectStats(project!, freshTrans);
                loadData();
            }
        });
    };

    // --- Calculations ---
    const totalSales = transactions.reduce((sum, t) => sum + Number(t.sellingPrice), 0);

    const vat = transactions.reduce((sum, t) => {
        if (t.includeVat === false) return sum;
        return sum + (Number(t.sellingPrice) * 0.07);
    }, 0);

    const whtRevenue = transactions.reduce((sum, t) => {
        if (t.includeWht === false) return sum;
        return sum + (Number(t.sellingPrice) * ((project?.whtRate || 0) / 100));
    }, 0);

    const totalRevenue = (totalSales - whtRevenue) + vat;

    const totalCost = transactions.reduce((sum, t) => {
        const baseCost = Number(t.cost);
        let expense = baseCost;
        if (t.isAbsorb && t.expenseWhtRate && t.expenseWhtRate > 0) {
            const tax = baseCost * (t.expenseWhtRate / (100 - t.expenseWhtRate));
            expense += tax;
        }
        return sum + expense;
    }, 0);

    const totalRealMargin = transactions.reduce((sum, t) => sum + (Number(t.sellingPrice) - calculateAccountingExpense(t)), 0);
    const netProfit = totalRealMargin - whtRevenue;

    const companyShare = netProfit * ((project?.profitShareCompany || 0) / 100);
    const personPool = netProfit - companyShare;

    const handleSubmitForApproval = async () => {
        // Validation: Check if Team Allocation is required
        const isCompany100Percent = project?.profitShareCompany === 100;
        const hasTeamAllocation = project?.teamAllocations && project.teamAllocations.length > 0;

        // If NOT company 100%, require Team Allocation
        if (!isCompany100Percent && !hasTeamAllocation) {
            showModal('alert', {
                title: "ไม่สามารถส่งตรวจสอบได้",
                message: "⚠️ กรุณาเพิ่มโครงสร้างทีมงาน (Team Allocation) ก่อนส่งตรวจสอบ\n\nเนื่องจากโปรเจกต์นี้ไม่ใช่บริษัท 100% จึงต้องระบุการแบ่งกำไรให้ทีมงาน\n\nกรุณาไปที่ ⚙️ Settings เพื่อเพิ่มข้อมูลทีมงาน"
            });
            return;
        }

        showModal('confirm', {
            title: "ยืนยันการส่งอนุมัติ",
            message: "ข้อมูลจะถูกล็อกและสร้างรายการโอนเงิน (Payouts) คุณแน่ใจหรือไม่?",
            confirmText: "ยืนยันส่งตรวจสอบ",
            onConfirm: async () => {
                setSubmitting(true);
                try {
                    // 1. Calculate Payouts
                    const payoutsMap = new Map<string, number>();

                    // Reimbursements (Paynet Amount)
                    transactions.filter(t => t.type === 'reimbursement').forEach(t => {
                        const payee = t.payer || "Unknown";
                        const current = payoutsMap.get(payee) || 0;
                        // Reimburse: Pay back exactly what they paid (Net Payment)
                        payoutsMap.set(payee, current + calculateNetPayment(t));
                    });

                    // Profit Shares
                    project?.teamAllocations.forEach(alloc => {
                        let shareAmount = 0;
                        if (alloc.type === 'percent') {
                            shareAmount = personPool * (alloc.value / 100);
                        } else {
                            shareAmount = alloc.value;
                        }

                        // Use a unique key for grouping that includes metadata
                        const payeeKey = alloc.payeeUid ? `uid_${alloc.payeeUid}` : `name_${alloc.payeeName}`;
                        const current = payoutsMap.get(payeeKey) || 0;
                        payoutsMap.set(payeeKey, current + shareAmount);
                    });

                    const payouts = Array.from(payoutsMap.entries()).map(([key, totalAmount]) => {
                        if (key.startsWith('uid_')) {
                            const uid = key.replace('uid_', '');
                            const alloc = project?.teamAllocations.find(a => a.payeeUid === uid);
                            return {
                                payeeName: alloc?.payeeName || "Unknown",
                                payeeEmail: alloc?.payeeEmail,
                                payeeUid: alloc?.payeeUid,
                                totalAmount
                            };
                        } else if (key.startsWith('name_')) {
                            const name = key.replace('name_', '');
                            return {
                                payeeName: name,
                                totalAmount
                            };
                        } else {
                            // Reimbursements from transactions (currently only name based in UI)
                            return {
                                payeeName: key,
                                totalAmount
                            };
                        }
                    });

                    // 2. Calculate Stats for Dashboard
                    const totalSales = transactions.reduce((sum, t) => sum + Number(t.sellingPrice), 0);
                    const vat = transactions.reduce((sum, t) => {
                        if (t.includeVat === false) return sum;
                        return sum + (Number(t.sellingPrice) * 0.07);
                    }, 0);
                    const whtRevenue = transactions.reduce((sum, t) => {
                        if (t.includeWht === false) return sum;
                        return sum + (Number(t.sellingPrice) * ((project?.whtRate || 0) / 100));
                    }, 0);
                    const totalRevenue = (totalSales - whtRevenue) + vat;

                    const totalRealMargin = transactions.reduce((sum, t) => {
                        const baseCost = Number(t.cost);
                        let expense = baseCost;
                        if (t.isAbsorb && t.expenseWhtRate && t.expenseWhtRate > 0) {
                            const tax = baseCost * (t.expenseWhtRate / (100 - t.expenseWhtRate));
                            expense += tax;
                        }
                        return sum + (Number(t.sellingPrice) - expense);
                    }, 0);

                    const netProfit = totalRealMargin - whtRevenue;

                    // Calculate Shares for DB
                    const companyProfit = netProfit * ((project?.profitShareCompany || 0) / 100);
                    const teamProfit = netProfit - companyProfit;

                    // Total Cost (Accounting)
                    const totalCost = transactions.reduce((sum, t) => {
                        const baseCost = Number(t.cost);
                        let expense = baseCost;
                        if (t.isAbsorb && t.expenseWhtRate && t.expenseWhtRate > 0) {
                            const tax = baseCost * (t.expenseWhtRate / (100 - t.expenseWhtRate));
                            expense += tax;
                        }
                        return sum + expense;
                    }, 0);

                    // 3. Update DB
                    await createPayouts(project!.id, project!.projectName, payouts);
                    // Update Project with Stats and Status
                    await updateProject(project!.id, {
                        status: "pending",
                        totalRevenue,
                        netProfit,
                        totalCost,
                        totalMargin: totalRealMargin,
                        companyProfit,
                        teamProfit
                    });

                    router.push("/");
                    showModal('success', { title: "สำเร็จ", message: "ส่งตรวจสอบเรียบร้อยแล้ว" });
                } catch (e) {
                    console.error(e);
                    showModal('alert', { title: "เกิดข้อผิดพลาด", message: "ส่งตรวจสอบไม่สำเร็จ" });
                } finally {
                    setSubmitting(false);
                }
            }
        });
    };

    const handleRecallProject = async () => {
        showModal('confirm', {
            title: "ยืนยันการยกเลิกการส่ง",
            message: "เมื่อยกเลิกแล้ว โปรเจกต์จะกลับมาแก้ไขได้อีกครั้ง และรายการ Payouts ที่สร้างไว้จะถูกลบ คุณแน่ใจหรือไม่?",
            confirmText: "ยืนยันยกเลิกการส่ง",
            onConfirm: async () => {
                setSubmitting(true);
                try {
                    // 1. Delete generated payouts
                    await deletePayoutsByProjectId(project!.id);

                    // 2. Revert project status to draft
                    await updateProject(project!.id, {
                        status: "draft"
                    });

                    // 3. Reload Page Data
                    loadData();
                    showModal('success', { title: "สำเร็จ", message: "ยกเลิกการส่งเรียบร้อยแล้ว โปรเจกต์กลับเป็นสถานะ Draft" });
                } catch (e) {
                    console.error(e);
                    showModal('alert', { title: "เกิดข้อผิดพลาด", message: "ไม่สามารถยกเลิกการส่งได้" });
                } finally {
                    setSubmitting(false);
                }
            }
        });
    };

    if (loading) return <div className="p-8 text-center text-gray-500">กำลังโหลดข้อมูล...</div>;
    if (!id) return <div className="p-8 text-center text-red-500 dark:text-red-400">ไม่พบ Project ID</div>;
    if (!project) return <div className="p-8 text-center text-red-500 dark:text-red-400">ไม่พบโปรเจกต์</div>;

    const handleGeneratePayouts = async () => {
        showModal('confirm', {
            title: "ยืนยันการสร้าง Payouts",
            message: "ระบบจะสร้างรายการโอนเงินและบันทึกสถิติ คุณแน่ใจหรือไม่?",
            onConfirm: async () => {
                setProcessingPayout(true);
                try {
                    // 1. Calculate Payouts
                    const payoutsMap = new Map<string, number>();

                    // Reimbursements
                    transactions.filter(t => t.type === 'reimbursement').forEach(t => {
                        const payee = t.payer || "Unknown";
                        const current = payoutsMap.get(payee) || 0;
                        payoutsMap.set(payee, current + calculateNetPayment(t));
                    });

                    // Profit Shares
                    project?.teamAllocations.forEach(alloc => {
                        let shareAmount = 0;
                        if (alloc.type === 'percent') {
                            shareAmount = personPool * (alloc.value / 100);
                        } else {
                            shareAmount = alloc.value;
                        }
                        const payeeKey = alloc.payeeUid ? `uid_${alloc.payeeUid}` : `name_${alloc.payeeName}`;
                        const current = payoutsMap.get(payeeKey) || 0;
                        payoutsMap.set(payeeKey, current + shareAmount);
                    });

                    const newPayouts = Array.from(payoutsMap.entries()).map(([key, totalAmount]) => {
                        if (key.startsWith('uid_')) {
                            const uid = key.replace('uid_', '');
                            const alloc = project?.teamAllocations.find(a => a.payeeUid === uid);
                            return {
                                payeeName: alloc?.payeeName || "Unknown",
                                payeeEmail: alloc?.payeeEmail,
                                payeeUid: alloc?.payeeUid,
                                totalAmount
                            };
                        } else if (key.startsWith('name_')) {
                            const name = key.replace('name_', '');
                            return {
                                payeeName: name,
                                totalAmount
                            };
                        } else {
                            return {
                                payeeName: key,
                                totalAmount
                            };
                        }
                    });

                    // 2. Calculate Total Cost (Accounting)
                    const totalCost = transactions.reduce((sum, t) => {
                        const baseCost = Number(t.cost);
                        let expense = baseCost;
                        if (t.isAbsorb && t.expenseWhtRate && t.expenseWhtRate > 0) {
                            const tax = baseCost * (t.expenseWhtRate / (100 - t.expenseWhtRate));
                            expense += tax;
                        }
                        return sum + expense;
                    }, 0);

                    // 3. Update DB
                    await createPayouts(project!.id, project!.projectName, newPayouts);

                    await updateProject(project!.id, {
                        status: project!.status === 'draft' ? "pending" : project!.status,
                        totalRevenue,
                        netProfit,
                        totalCost,
                        totalMargin: totalRealMargin,
                        companyProfit: companyShare,
                        teamProfit: personPool
                    });

                    loadData();
                    showModal('success', { title: "สำเร็จ", message: "สร้างรายการโอนเงินเรียบร้อยแล้ว" });
                } catch (e) {
                    console.error(e);
                    showModal('alert', { title: "เกิดข้อผิดพลาด", message: "สร้าง Payouts ไม่สำเร็จ" });
                } finally {
                    setProcessingPayout(false);
                }
            }
        });
    };

    const handleRecalculateStats = async () => {
        showModal('confirm', {
            title: "ยืนยันการคำนวณใหม่",
            message: "สถิติบน Dashboard จะถูกอัปเดต (จะไม่สร้าง Payouts ซ้ำ) ต้องการดำเนินการต่อหรือไม่?",
            onConfirm: async () => {
                setProcessingPayout(true);
                try {
                    await syncProjectStats(project!, transactions);
                    showModal('success', { title: "สำเร็จ", message: "อัปเดตสถิติเรียบร้อย" });
                    loadData();
                } catch (e) {
                    console.error(e);
                    showModal('alert', { title: "เกิดข้อผิดพลาด", message: "คำนวณสถิติใหม่ไม่สำเร็จ" });
                } finally {
                    setProcessingPayout(false);
                }
            }
        });
    };



    const handleDeleteProject = async () => {
        // First, validate if project can be deleted
        const validation = await deleteProjectWithValidation(project.id);

        if (!validation.success) {
            // Show error if there are pending payouts
            showModal('alert', {
                title: "ไม่สามารถลบโปรเจกต์ได้",
                message: validation.message
            });
            return;
        }

        // Build confirmation message
        let confirmMessage = `คุณแน่ใจหรือไม่ที่จะย้ายโปรเจกต์ "${project.projectName}" ไปที่ถังขยะ?`;
        if (validation.completedPayouts && validation.completedPayouts > 0) {
            confirmMessage += `\n\n⚠️ โปรเจกต์นี้มีรายการจ่ายเงินที่เสร็จสิ้นแล้ว ${validation.completedPayouts} รายการ`;
        }
        confirmMessage += `\n\nโปรเจกต์จะถูกเก็บไว้ในถังขยะและสามารถกู้คืนได้ตามระยะเวลาที่ระบบกำหนด`;

        showModal('confirm', {
            title: "ย้ายไปที่ถังขยะ",
            message: confirmMessage,
            isDestructive: true,
            confirmText: "ย้ายไปถังขยะ",
            onConfirm: async () => {
                try {
                    await softDeleteProject(project.id, user?.uid, user?.email || undefined);
                    showModal('success', {
                        title: "ย้ายสำเร็จ",
                        message: "ย้ายโปรเจกต์ไปที่ถังขยะเรียบร้อยแล้ว",
                        onConfirm: () => router.push("/")
                    });
                } catch (error) {
                    console.error("Error deleting project:", error);
                    showModal('alert', { title: "เกิดข้อผิดพลาด", message: "ลบโปรเจกต์ไม่สำเร็จ" });
                }
            }
        });
    };

    return (
        <div className="min-h-screen bg-gray-50 py-8">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                {/* Header & Actions */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-6 bg-white p-8 rounded-2xl shadow-xl border border-gray-200">
                    <div>
                        <Link href="/" className="text-indigo-600 hover:text-indigo-900 dark:text-indigo-400 dark:hover:text-indigo-300 flex items-center gap-1 text-sm font-medium mb-2">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                            </svg>
                            กลับหน้าหลัก
                        </Link>
                        <div className="flex flex-wrap items-center gap-3">
                            <h1 className="text-2xl sm:text-3xl font-semibold text-gray-900 tracking-tight">
                                {project.projectName}
                            </h1>
                            <span className={`px-3 py-1 text-xs font-bold rounded-full uppercase tracking-widest ${project.status === 'completed'
                                ? 'bg-green-100 text-green-800 border border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800'
                                : project.status === 'pending'
                                    ? 'bg-indigo-100 text-indigo-800 border border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-400 dark:border-indigo-800'
                                    : 'bg-yellow-100 text-yellow-800 border border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-400 dark:border-yellow-800'
                                }`}>
                                {project.status === 'draft' ? 'Draft' : project.status === 'pending' ? 'รอตรวจสอบ' : 'เสร็จสิ้น'}
                            </span>
                            {project.projectCode && (
                                <span className="px-3 py-1 text-xs font-mono font-medium rounded-full bg-gray-50 text-gray-600 border border-gray-200">
                                    {project.projectCode}
                                </span>
                            )}
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center gap-x-4 gap-y-1 mt-2 text-sm text-gray-500">
                            <div className="flex items-center gap-1">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                </svg>
                                <span>{project.ownerName || 'Unknown'}</span>
                            </div>
                            {project.projectDate && (
                                <div className="flex items-center gap-1">
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2-2v12a2 2 0 002 2z" />
                                    </svg>
                                    <span>
                                        {(() => {
                                            const date = project.projectDate.toDate
                                                ? project.projectDate.toDate()
                                                : new Date(project.projectDate.seconds * 1000);
                                            return date.toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' });
                                        })()}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-2 w-full md:w-auto">
                        {(isOwner || isSuperAdmin) && (
                            <button
                                onClick={handleDeleteProject}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white text-red-600 border border-red-200 dark:border-red-900 px-4 py-2 rounded-md hover:bg-red-50 dark:hover:bg-red-900/20 text-sm font-medium transition-colors"
                            >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                                ลบ
                            </button>
                        )}
                        {isOwner && project.status === 'draft' && (
                            <button
                                onClick={handleSubmitForApproval}
                                disabled={submitting}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-indigo-600 text-white px-6 py-2 rounded-md hover:bg-indigo-700 text-sm font-bold shadow-lg shadow-indigo-200 transition-all disabled:bg-gray-400"
                            >
                                {submitting ? (
                                    <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                ) : (
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                )}
                                {submitting ? 'กำลังส่ง...' : 'ส่งตรวจสอบ (Submit)'}
                            </button>
                        )}
                        {isOwner && project.status === 'pending' && (
                            <button
                                onClick={handleRecallProject}
                                disabled={submitting}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white text-amber-600 border border-amber-200 px-4 py-2 rounded-md hover:bg-amber-50 text-sm font-bold shadow-sm transition-all disabled:opacity-50"
                            >
                                {submitting ? (
                                    <svg className="animate-spin h-4 w-4 text-amber-600" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                ) : (
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                                    </svg>
                                )}
                                {submitting ? 'กำลังดำเนินการ...' : 'ยกเลิกการส่ง (Recall)'}
                            </button>
                        )}
                        {isEditable && (
                            <button
                                onClick={() => setIsSettingsOpen(true)}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-200 px-4 py-2 rounded-md hover:bg-gray-50 text-sm font-medium transition-colors"
                            >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924-1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                </svg>
                                Settings
                            </button>
                        )}
                        {isLocked && (
                            <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 text-amber-700 border border-amber-200 rounded-md text-sm font-medium">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                </svg>
                                Locked (Non-editable)
                            </div>
                        )}
                    </div>
                </div>

                {/* Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 relative overflow-hidden">
                        <div className="absolute left-0 top-0 h-full w-1.5 bg-indigo-500"></div>
                        <p className="text-xs font-semibold text-gray-600 uppercase tracking-widest">รายรับรวม (Revenue)</p>
                        <p className="text-2xl font-bold text-gray-900 mt-2">฿{totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                        <div className="text-[10px] text-gray-500 mt-1 font-medium">ยอดขายหัก WHT + VAT 7%</div>
                    </div>
                    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 relative overflow-hidden">
                        <div className="absolute left-0 top-0 h-full w-1.5 bg-red-500"></div>
                        <p className="text-xs font-semibold text-gray-600 uppercase tracking-widest">ต้นทุนรวม (Cost)</p>
                        <p className="text-2xl font-bold text-gray-900 mt-2">฿{totalCost.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                        <div className="text-[10px] text-gray-500 mt-1 font-medium">ต้นทุนจ่ายร้านค้า + ภาษีที่จ่ายแทน</div>
                    </div>
                    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 relative overflow-hidden">
                        <div className="absolute left-0 top-0 h-full w-1.5 bg-green-500"></div>
                        <p className="text-xs font-semibold text-gray-600 uppercase tracking-widest">กำไรสุทธิ (Net Profit)</p>
                        <div className="flex items-baseline gap-2 mt-2">
                            <p className="text-2xl font-bold text-green-600 dark:text-green-400">฿{netProfit.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                            <span className="text-xs font-medium text-green-600 dark:text-green-500">
                                ({totalSales ? ((netProfit / totalSales) * 100).toFixed(1) : 0}%)
                            </span>
                        </div>
                        <div className="text-[10px] text-gray-500 mt-1 font-medium">กำไรหักค่าใช้จ่ายทั้งหมด</div>
                    </div>
                    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 relative overflow-hidden">
                        <div className="absolute left-0 top-0 h-full w-1.5 bg-amber-500"></div>
                        <p className="text-xs font-semibold text-gray-600 uppercase tracking-widest">ส่วนแบ่งบริษัท ({project.profitShareCompany}%)</p>
                        <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-2">฿{companyShare.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                        <div className="text-[10px] text-gray-500 mt-1 font-medium">กำไรที่เข้าบริษัทหลังแบ่งทีม</div>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Left Column: Transactions */}
                    <div className="lg:col-span-2 space-y-6">
                        <div className="bg-white shadow-lg rounded-2xl border border-gray-200 dark:border-slate-700 overflow-hidden">
                            <div className="px-6 py-5 border-b border-gray-200 dark:border-slate-700 flex justify-between items-center bg-gray-50 dark:bg-slate-800/50">
                                <h2 className="text-xl font-bold text-gray-900 flex items-center gap-3">
                                    <div className="p-2 bg-indigo-500 rounded-lg shadow-sm">
                                        <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                                        </svg>
                                    </div>
                                    ตารางสรุปรายการ
                                </h2>
                                <span className="bg-indigo-100 text-indigo-900 px-3 py-1 rounded-full text-xs font-bold ring-1 ring-indigo-300">
                                    {transactions.length} รายการ
                                </span>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y-2 divide-gray-100 dark:divide-slate-800">
                                    <thead className="bg-gray-50 dark:bg-slate-800/50 border-b border-gray-200 dark:border-slate-700">
                                        <tr>
                                            <th className="px-6 py-5 text-left text-[11px] font-semibold text-gray-600 uppercase tracking-[0.15em] min-w-[300px]">รายการ</th>
                                            <th className="px-6 py-5 text-right text-[11px] font-semibold text-gray-600 uppercase tracking-[0.15em]">ทุน (Cost)</th>
                                            <th className="px-6 py-5 text-right text-[11px] font-semibold text-gray-600 uppercase tracking-[0.15em] bg-gray-50 dark:bg-transparent">จ่ายจริง</th>
                                            <th className="px-6 py-5 text-right text-[11px] font-semibold text-gray-600 uppercase tracking-[0.15em]">ราคาขาย</th>
                                            <th className="px-6 py-5 text-right text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 uppercase tracking-[0.15em] bg-indigo-50 dark:bg-indigo-900/20 border-l border-indigo-100 dark:border-indigo-900/30">กำไรสุทธิ</th>
                                            <th className="px-6 py-5 text-center text-[11px] font-semibold text-gray-600 uppercase tracking-[0.15em]">TAX Info</th>
                                            <th className="px-6 py-5 text-center text-[11px] font-semibold text-gray-600 uppercase tracking-[0.15em]">ประเภท</th>
                                            {isEditable && <th className="px-6 py-5"></th>}
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y-2 divide-gray-100 dark:divide-slate-800">
                                        {transactions.map((t) => {
                                            const netPayment = calculateNetPayment(t);
                                            const accountingCost = calculateAccountingExpense(t);
                                            const revenueWht = t.includeWht !== false ? (t.sellingPrice * ((project?.whtRate || 0) / 100)) : 0;
                                            const netProfitItem = (t.sellingPrice - accountingCost) - revenueWht;
                                            const vatAmount = t.costIncludeVat ? t.cost * 0.07 : 0;
                                            const whtAmount = (!t.isAbsorb && t.expenseWhtRate) ? t.cost * (t.expenseWhtRate / 100) : 0;
                                            const tooltip = `Cost (${t.cost.toLocaleString()}) - WHT (${whtAmount.toLocaleString()}) + VAT (${vatAmount.toLocaleString()})`;

                                            return (
                                                <tr key={t.id} className="group hover:bg-gray-50 dark:hover:bg-slate-800/30 transition-colors">
                                                    <td className="px-6 py-5 text-sm align-top">
                                                        <div className="font-semibold text-gray-900 text-sm mb-1">
                                                            {t.name}
                                                        </div>
                                                        {t.note && (
                                                            <div className="mt-2 pl-3 border-l-2 border-indigo-100 text-[11px] text-gray-500 italic leading-relaxed whitespace-pre-wrap break-words font-normal">
                                                                {t.note}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-5 text-right align-top">
                                                        <div className="text-sm font-bold text-gray-900 tracking-tight">
                                                            {t.cost.toLocaleString()}
                                                        </div>
                                                        <div className="text-[10px] text-gray-500 font-medium uppercase tracking-widest mt-1">
                                                            {t.costIncludeVat && <span className="text-green-600/80">+VAT </span>}
                                                            {t.isAbsorb && <span className="text-red-500/80 font-medium">Absorb {t.expenseWhtRate}%</span>}
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-5 text-right align-top bg-gray-50/50 dark:bg-slate-800/20 border-x border-gray-100 dark:border-slate-700" title={tooltip}>
                                                        <div className="text-sm font-semibold text-gray-900">
                                                            ฿{netPayment.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                                        </div>
                                                        <div className="text-[9px] text-gray-500 font-medium uppercase tracking-[0.1em] mt-1">
                                                            (จ่ายสุทธิ)
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-5 text-right align-top">
                                                        <div className="text-sm font-bold text-gray-900 tracking-tight">
                                                            ฿{t.sellingPrice.toLocaleString()}
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-5 text-right align-top bg-indigo-50/30 dark:bg-indigo-900/10 border-l border-indigo-100 dark:border-indigo-900/30">
                                                        <div className={`text-base font-semibold ${netProfitItem >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                                                            ฿{netProfitItem.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                                        </div>
                                                        <div className="text-[9px] text-gray-500 font-medium uppercase tracking-[0.1em] mt-1">
                                                            (Margin)
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-5 text-center align-top">
                                                        <div className="flex flex-col items-center gap-1">
                                                            {t.includeVat !== false && (
                                                                <span className="text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded text-[9px] font-semibold uppercase tracking-tighter">VAT</span>
                                                            )}
                                                            {t.includeWht !== false && (
                                                                <span className="text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded text-[9px] font-semibold uppercase tracking-tighter">WHT</span>
                                                            )}
                                                            {!t.includeVat && !t.includeWht && <span className="text-gray-300">-</span>}
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-5 text-center align-top">
                                                        <span className={`px-2 py-1 inline-flex text-[9px] leading-tight font-semibold uppercase tracking-widest rounded border ${t.type === 'reimbursement'
                                                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                                                            : 'bg-gray-50 text-gray-700 border-gray-200'
                                                            }`}>
                                                            {t.type === 'reimbursement' ? `สำรองจ่าย` : 'Supplier'}
                                                        </span>
                                                        {t.payer && <div className="text-[9px] text-gray-500 mt-2 font-medium truncate max-w-[80px] mx-auto">{t.payer}</div>}
                                                    </td>
                                                    {isEditable && (
                                                        <td className="px-6 py-5 text-right align-top">
                                                            <div className="flex justify-end items-center gap-2">
                                                                <button onClick={() => handleEditTransaction(t)} className="text-gray-700 hover:text-indigo-600 bg-white border border-gray-300 p-2 rounded shadow-sm">
                                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                                                    </svg>
                                                                </button>
                                                                <button onClick={() => handleDeleteTransaction(t.id!)} className="text-red-500 hover:text-red-700 bg-white border border-gray-200 p-2 rounded shadow-sm">
                                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                                    </svg>
                                                                </button>
                                                            </div>
                                                        </td>
                                                    )}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Add/Edit Transaction Form */}
                        {isEditable && (
                            <form onSubmit={handleAddOrUpdateTransaction} className="p-4 bg-gray-50 rounded-xl border border-gray-200 shadow-sm">
                                <h3 className="text-md font-semibold text-gray-900 mb-4">{editingTransaction ? "แก้ไขรายการ" : "เพิ่มรายการใหม่"}</h3>

                                {/* Description */}
                                <div className="mb-4">
                                    <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">รายการ (Description)</label>
                                    <input type="text" placeholder="เช่น ค่าเวที, ค่าไฟ, ค่าทีมงาน..." required
                                        className="w-full border-gray-200 rounded-md shadow-sm p-2 font-normal placeholder-gray-400 focus:ring-indigo-500 focus:border-indigo-500 bg-white text-gray-900"
                                        value={newTrans.name} onChange={e => handleInputChange('name', e.target.value)}
                                    />
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 mb-4">
                                    {/* Cost Section (Red) */}
                                    <div className="p-4 bg-red-50/50 dark:bg-red-900/10 rounded-xl border border-red-100 dark:border-red-900/30">
                                        <label className="block text-sm font-semibold text-red-900 dark:text-red-400 mb-2">ฝั่งต้นทุน (Cost)</label>
                                        <input type="number" placeholder="ทุน (Cost)" required min="0" step="0.01"
                                            className="w-full border-red-200 dark:border-red-800 rounded-lg shadow-sm p-2.5 mb-3 placeholder-gray-400 dark:placeholder-gray-500 bg-white text-gray-900 focus:ring-red-500 focus:border-red-500 font-medium"
                                            value={newTrans.cost} onChange={e => handleInputChange('cost', Number(e.target.value))}
                                        />

                                        <div className="flex flex-col gap-2.5">
                                            <label className="flex items-center text-sm font-bold text-gray-900 dark:text-gray-200">
                                                <input type="checkbox" className="mr-2.5 rounded text-red-600 focus:ring-red-500 w-4 h-4"
                                                    checked={newTrans.costIncludeVat || false}
                                                    onChange={e => handleInputChange('costIncludeVat', e.target.checked)}
                                                />
                                                มี VAT 7%
                                            </label>

                                            <select className="w-full border-gray-200 rounded-lg shadow-sm p-2 text-sm bg-white text-gray-900 focus:ring-red-500 focus:border-red-500"
                                                value={newTrans.expenseWhtRate}
                                                onChange={e => handleInputChange('expenseWhtRate', Number(e.target.value))}
                                            >
                                                <option value={0}>ไม่มีหัก ณ ที่จ่าย (No WHT)</option>
                                                <option value={1}>หัก 1% (ขนส่ง/อื่นๆ)</option>
                                                <option value={3}>หัก 3% (บริการ/จ้างงาน)</option>
                                                <option value={5}>หัก 5% (ค่าเช่า)</option>
                                            </select>

                                            {newTrans.expenseWhtRate && newTrans.expenseWhtRate > 0 ? (
                                                <label className="flex items-center text-sm font-bold text-red-900 dark:text-red-200 bg-red-100/50 dark:bg-red-900/30 p-2 rounded-lg border border-red-200 dark:border-red-800">
                                                    <input type="checkbox" className="mr-2.5 rounded text-red-600 focus:ring-red-500 w-4 h-4"
                                                        checked={newTrans.isAbsorb || false}
                                                        onChange={e => handleInputChange('isAbsorb', e.target.checked)}
                                                    />
                                                    ออกภาษีให้ (Absorb)
                                                </label>
                                            ) : null}
                                        </div>
                                    </div>

                                    {/* Selling Price Section (Green) */}
                                    <div className="p-4 bg-green-50/50 dark:bg-green-900/10 rounded-xl border border-green-100 dark:border-green-900/30">
                                        <label className="block text-sm font-semibold text-green-900 dark:text-green-400 mb-2">ฝั่งรายรับ (Revenue)</label>
                                        <input type="number" placeholder="ราคาขาย (Selling Price)" required min="0" step="0.01"
                                            className="w-full border-green-200 dark:border-green-800 rounded-lg shadow-sm p-2.5 mb-3 placeholder-gray-400 dark:placeholder-gray-500 bg-white text-gray-900 focus:ring-green-500 focus:border-green-500 font-medium"
                                            value={newTrans.sellingPrice} onChange={e => handleInputChange('sellingPrice', Number(e.target.value))}
                                        />
                                        <div className="flex gap-5">
                                            <label className="flex items-center text-sm font-bold text-gray-900 dark:text-gray-200">
                                                <input type="checkbox" className="mr-2.5 rounded text-green-600 focus:ring-green-500 w-4 h-4"
                                                    checked={newTrans.includeVat !== false}
                                                    onChange={e => handleInputChange('includeVat', e.target.checked)}
                                                />
                                                คิด VAT 7%
                                            </label>
                                            <label className="flex items-center text-sm font-semibold text-gray-700 dark:text-gray-200">
                                                <input type="checkbox" className="mr-2.5 rounded text-green-600 focus:ring-green-500 w-4 h-4"
                                                    checked={newTrans.includeWht !== false}
                                                    onChange={e => handleInputChange('includeWht', e.target.checked)}
                                                />
                                                โดนหัก ณ ที่จ่าย
                                            </label>
                                        </div>
                                    </div>
                                </div>

                                {/* Type Section */}
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 mb-4">
                                    <div>
                                        <select className="w-full border-gray-300 dark:border-slate-600 rounded-md shadow-sm p-2 bg-white text-gray-900"
                                            value={newTrans.type} onChange={e => handleInputChange('type', e.target.value as 'supplier' | 'reimbursement')}
                                        >
                                            <option value="supplier">Supplier (ร้านค้าภายนอก)</option>
                                            <option value="reimbursement">Reimbursement (สำรองจ่าย)</option>
                                        </select>
                                    </div>
                                    {newTrans.type === 'reimbursement' && (
                                        <div>
                                            <select className="w-full border-gray-300 dark:border-slate-600 rounded-md shadow-sm p-2 bg-white text-gray-900"
                                                value={newTrans.payer} onChange={e => handleInputChange('payer', e.target.value)}
                                                required
                                            >
                                                <option value="">เลือกผู้สำรองจ่าย</option>
                                                {project.teamAllocations?.map((m, i) => (
                                                    <option key={i} value={m.payeeName}>{m.payeeName}</option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                </div>

                                <div className="mb-4">
                                    <textarea
                                        placeholder="หมายเหตุ (Note)"
                                        rows={2}
                                        className="w-full border-gray-300 dark:border-slate-700 rounded-md shadow-sm p-2 text-sm placeholder-gray-400 dark:placeholder-gray-500 bg-white text-gray-900 font-normal"
                                        value={newTrans.note || ''} onChange={e => handleInputChange('note', e.target.value)}
                                    />
                                </div>

                                <div className="mt-4 flex justify-between items-center border-t border-gray-200 pt-4">
                                    <div className="text-sm">
                                        <span className="text-gray-900 dark:text-gray-200 mr-2 font-bold">Margin เบื้องต้น:</span>
                                        <span className={`font-semibold ${(newTrans.sellingPrice - newTrans.cost) >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                                            {(newTrans.sellingPrice - newTrans.cost).toLocaleString()}
                                        </span>
                                    </div>

                                    <div className="flex gap-2">
                                        <button type="submit" className={`px-4 py-2 rounded-md shadow-sm hover:opacity-90 text-sm font-bold ${editingTransaction ? 'bg-orange-600 text-white' : 'bg-indigo-600 text-white'}`}>
                                            {editingTransaction ? "บันทึกการแก้ไข" : "เพิ่มรายการ"}
                                        </button>
                                        {editingTransaction && (
                                            <button type="button" onClick={handleCancelEdit} className="bg-gray-300 text-gray-700 px-4 py-2 rounded-md shadow-sm hover:bg-gray-400 text-sm font-bold">
                                                ยกเลิก
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </form>
                        )}
                    </div>

                    {/* Right Column: Summary & Payouts */}
                    <div className="lg:col-span-1 space-y-6">
                        <div className="bg-white shadow rounded-xl p-6 border border-gray-200">
                            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">สรุปตัวเลข</h2>
                            <dl className="space-y-3 divide-y divide-gray-100">
                                <div className="flex justify-between py-2">
                                    <dt className="text-sm text-gray-500">ยอดขายรวม</dt>
                                    <dd className="text-sm font-semibold text-gray-900">฿{totalSales.toLocaleString()}</dd>
                                </div>
                                <div className="flex justify-between py-2">
                                    <dt className="text-sm text-gray-500">VAT (7%)</dt>
                                    <dd className="text-sm font-semibold text-gray-900">฿{vat.toLocaleString(undefined, { maximumFractionDigits: 2 })}</dd>
                                </div>
                                <div className="flex justify-between py-2 font-semibold bg-gray-50 px-3 rounded-lg mt-2">
                                    <dt className="text-sm">ยอดรับสุทธิ</dt>
                                    <dd className="text-sm text-indigo-600 dark:text-indigo-400">฿{totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 2 })}</dd>
                                </div>
                                <div className="flex justify-between py-2 mt-4 pt-4 border-t-2">
                                    <dt className="text-sm text-gray-500">รวมต้นทุน</dt>
                                    <dd className="text-sm font-semibold text-gray-900">฿{totalCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}</dd>
                                </div>
                                <div className="flex justify-between py-2">
                                    <dt className="text-sm text-gray-500">กำไรสุทธิ</dt>
                                    <dd className="text-sm font-semibold text-green-600 dark:text-green-400">฿{netProfit.toLocaleString(undefined, { maximumFractionDigits: 2 })}</dd>
                                </div>

                                <div className="pt-4 mt-4 border-t border-gray-200">
                                    <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-widest mb-3">การจัดสรรกำไร</h3>
                                    <div className="flex justify-between py-1">
                                        <dt className="text-sm text-gray-600">บริษัท ({project.profitShareCompany}%)</dt>
                                        <dd className="text-sm font-semibold text-gray-900">฿{companyShare.toLocaleString(undefined, { maximumFractionDigits: 2 })}</dd>
                                    </div>
                                    <div className="flex justify-between py-1">
                                        <dt className="text-sm text-gray-600">ทีมงาน (Person Pool)</dt>
                                        <dd className="text-sm font-semibold text-gray-900">฿{personPool.toLocaleString(undefined, { maximumFractionDigits: 2 })}</dd>
                                    </div>
                                    <ul className="mt-2 pl-4 text-xs text-gray-600 dark:text-gray-400 space-y-1 border-l-2 border-gray-200">
                                        {project.teamAllocations?.map((alloc, i) => {
                                            let amount = 0;
                                            if (alloc.type === 'percent') {
                                                amount = personPool * (alloc.value / 100);
                                            } else {
                                                amount = alloc.value;
                                            }
                                            return (
                                                <li key={i} className="flex justify-between">
                                                    <span>{alloc.payeeName} ({alloc.type === 'percent' ? `${alloc.value}%` : 'Fix'})</span>
                                                    <span>{amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                                                </li>
                                            );
                                        })}
                                        {(() => {
                                            const allocated = project.teamAllocations?.reduce((sum, alloc) => {
                                                return sum + (alloc.type === 'percent' ? personPool * (alloc.value / 100) : alloc.value);
                                            }, 0) || 0;
                                            const remaining = personPool - allocated;
                                            if (remaining > 1) {
                                                return (
                                                    <li className="flex justify-between text-gray-900 dark:text-gray-400 italic mt-1 font-semibold">
                                                        <span>คงเหลือ (Unallocated)</span>
                                                        <span>{remaining.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                                                    </li>
                                                );
                                            }
                                            return null;
                                        })()}
                                    </ul>
                                </div>
                            </dl>
                        </div>

                        {isEditable && (
                            <div className="bg-gradient-to-br from-indigo-700 to-violet-800 rounded-xl shadow-lg p-6 text-white relative overflow-hidden group">
                                <h3 className="font-semibold mb-4 text-white">Project Settings</h3>
                                <button
                                    onClick={() => setIsSettingsOpen(true)}
                                    className="w-full bg-white dark:bg-white/10 text-indigo-700 dark:text-white py-2.5 rounded-lg font-semibold text-sm shadow-md hover:bg-indigo-50 dark:hover:bg-white/20 transition-all flex items-center justify-center gap-2"
                                >
                                    แก้ไขตัวแปร & จัดส่วนแบ่ง
                                </button>
                            </div>
                        )}

                        <div className="bg-white shadow rounded-xl p-6 border border-gray-200">
                            <h3 className="text-sm font-semibold text-gray-900 mb-3">หมายเหตุ (Project Note)</h3>
                            <textarea
                                className="w-full rounded-lg border-gray-200 shadow-sm p-3 text-sm focus:border-indigo-500 focus:ring-indigo-500 bg-gray-50 dark:bg-slate-900 text-gray-900"
                                rows={4}
                                value={noteInput}
                                onChange={(e) => setNoteInput(e.target.value)}
                                disabled={!isEditable}
                            />
                            {isEditable && (
                                <button
                                    onClick={async () => {
                                        await updateProject(project.id, { note: noteInput });
                                        setProject({ ...project, note: noteInput });
                                        showModal('success', { title: "บันทึกข้อมูลเรียบร้อย", message: "อัปเดต Note สำเร็จ" });
                                    }}
                                    className="w-full mt-3 bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 py-2 rounded-lg text-xs font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
                                >
                                    Save Note
                                </button>
                            )}
                        </div>

                        {(isFinance || isSuperAdmin) && (
                            <div className="bg-white shadow rounded-xl p-6 border border-gray-200">
                                <h2 className="text-sm font-semibold text-gray-900 mb-4">Payouts</h2>
                                {payouts.length === 0 ? (
                                    <div className="text-center py-4">
                                        <p className="text-gray-900 dark:text-gray-200 text-xs mb-3 font-semibold">ยังไม่มีรายการโอนเงิน</p>
                                        <button
                                            onClick={handleGeneratePayouts}
                                            disabled={processingPayout}
                                            className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-sm hover:bg-indigo-700 transition-colors disabled:opacity-50"
                                        >
                                            {processingPayout ? "กำลังคำนวณ..." : "Generate Payouts"}
                                        </button>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {payouts.map(p => (
                                            <div key={p.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                                                <div className="flex justify-between items-center mb-2">
                                                    <span className="font-semibold text-sm text-gray-900">{p.payeeName}</span>
                                                    <span className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">฿{p.totalAmount.toLocaleString()}</span>
                                                </div>
                                                <div className="flex justify-between items-center">
                                                    <span className={`px-3 py-1 text-[11px] font-bold rounded-full ${p.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-indigo-100 text-indigo-700'}`}>
                                                        {p.status === 'completed' ? 'เสร็จสิ้น' : 'รอโอนเงิน'}
                                                    </span>
                                                    {p.status === 'pending' ? (
                                                        <button
                                                            onClick={() => handleOpenPayoutModal(p)}
                                                            className="text-[10px] font-semibold text-white bg-indigo-600 px-3 py-1 rounded shadow-sm hover:bg-indigo-700 transition-colors"
                                                        >
                                                            Mark Paid
                                                        </button>
                                                    ) : p.slipUrl && (
                                                        <a href={p.slipUrl} target="_blank" rel="noopener noreferrer" className="text-[10px] font-semibold text-indigo-600 underline">View Slip</a>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <ProjectSettingsModal
                    isOpen={isSettingsOpen}
                    onClose={() => setIsSettingsOpen(false)}
                    project={project}
                    netProfit={netProfit}
                    isLocked={isLocked}
                    onSave={async (newData: Partial<Project>) => {
                        await updateProject(project.id, newData);
                        setProject({ ...project, ...newData } as Project);
                        loadData();
                        showModal('success', { title: "บันทึกสำเร็จ", message: "อัปเดตการตั้งค่าเรียบร้อยแล้ว" });
                    }}
                />

                {selectedPayout && (
                    <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-[100]">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-gray-200">
                            <div className="bg-indigo-600 px-6 py-4 text-white">
                                <h3 className="text-lg font-semibold">ยืนยันการโอนเงิน</h3>
                                <p className="text-indigo-100 text-xs">บันทึกหลักฐานการจ่ายผลตอบแทน</p>
                            </div>
                            <div className="p-6 space-y-6">
                                <div className="flex justify-between items-center bg-gray-50 dark:bg-slate-900 p-4 rounded-xl border border-gray-200">
                                    <div>
                                        <p className="text-xs text-gray-500 uppercase tracking-widest font-semibold">โอนให้</p>
                                        <p className="text-lg font-semibold text-gray-900">{selectedPayout.payeeName}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-xs text-gray-500 uppercase tracking-widest font-semibold">ยอดเงิน</p>
                                        <p className="text-xl font-semibold text-indigo-600 dark:text-indigo-400">฿{selectedPayout.totalAmount.toLocaleString()}</p>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="block text-sm font-bold text-gray-700 dark:text-gray-300">แนบสลิปการโอน</label>
                                    <input
                                        type="file"
                                        className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                                        accept="image/*"
                                        onChange={(e) => setSlipFile(e.target.files ? e.target.files[0] : null)}
                                    />
                                </div>
                            </div>
                            <div className="px-6 py-4 bg-gray-50 dark:bg-slate-900 border-t border-gray-200 flex justify-end gap-3">
                                <button onClick={handleClosePayoutModal} className="px-4 py-2 text-sm font-medium text-gray-500 hover:text-gray-700 transition-colors">ยกเลิก</button>
                                <button
                                    onClick={handleUploadAndConfirmPayout}
                                    disabled={processingPayout}
                                    className="bg-indigo-600 text-white px-6 py-2 rounded-xl text-sm font-medium shadow-lg hover:bg-indigo-700 disabled:opacity-50 transition-all"
                                >
                                    {processingPayout ? "Saving..." : "ยืนยันการโอนเงิน"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function ProjectViewPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading...</div>}>
            <ProjectContent />
        </Suspense>
    );
}
