"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { getProjects, getAllTransactions, getAllUsers } from "@/lib/firestore";
import Link from "next/link";
import Papa from "papaparse";

// Types
interface Project {
    id: string;
    projectName: string;
    status: string;
    whtRate: number; // Added
    totalRevenue?: number;
    totalCost?: number;
    netProfit?: number;
    totalMargin?: number;
    createdAt?: any;
    completedAt?: any;
    createdBy: string;
    ownerName?: string;
    ownerEmail?: string;
    note?: string;
}

interface Transaction {
    id: string;
    projectId: string;
    name: string;
    cost: number;
    sellingPrice: number;
    margin: number;
    type: string;
    payer?: string;
    createdAt?: any;
    includeVat?: boolean;
    includeWht?: boolean;
    expenseWhtRate?: number;
    costIncludeVat?: boolean;
    isAbsorb?: boolean;
    note?: string;
}

const formatDate = (timestamp: any) => {
    if (!timestamp) return "-";
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp.seconds * 1000);
    return date.toLocaleDateString('th-TH', { year: '2-digit', month: 'short', day: 'numeric' });
};

const getYear = (timestamp: any) => {
    if (!timestamp) return 0;
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp.seconds * 1000);
    return date.getFullYear();
};

const getMonth = (timestamp: any) => {
    // 0-11
    if (!timestamp) return -1;
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp.seconds * 1000);
    return date.getMonth();
};

export default function ReportPage() {
    const { user, role, loading } = useAuth();
    const router = useRouter();

    const [projects, setProjects] = useState<Project[]>([]);
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [usersMap, setUsersMap] = useState<Record<string, any>>({});
    const [loadingData, setLoadingData] = useState(true);

    // Filters
    const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
    const [selectedMonth, setSelectedMonth] = useState<string>("all");
    const [selectedStatus, setSelectedStatus] = useState<string>("all");
    const [selectedOwner, setSelectedOwner] = useState<string>("all");
    const [activeTab, setActiveTab] = useState<'project' | 'transaction'>('project');

    useEffect(() => {
        if (!loading && !user) {
            router.push("/login");
        }
    }, [user, loading, router]);

    useEffect(() => {
        if (user) {
            loadAllData();
        }
    }, [user]);

    const loadAllData = async () => {
        setLoadingData(true);
        try {
            const [pData, tData, uData] = await Promise.all([
                getProjects(),
                getAllTransactions(),
                getAllUsers()
            ]);

            // Filter for Owner role
            let finalProjects = pData as Project[];
            let finalTransactions = tData as Transaction[];

            if (role === 'owner') {
                finalProjects = finalProjects.filter(p => p.createdBy === user?.uid);
                // Transactions: Need to filter by projectIds owned by user
                const ownedProjectIds = new Set(finalProjects.map(p => p.id));
                finalTransactions = finalTransactions.filter(t => ownedProjectIds.has(t.projectId));
            }

            // Map Users
            const uMap: Record<string, any> = {};
            uData.forEach((u: any) => uMap[u.uid] = u);
            setUsersMap(uMap);

            // Backfill Owner Names
            finalProjects = finalProjects.map(p => ({
                ...p,
                ownerName: p.ownerName || uMap[p.createdBy]?.displayName || 'Unknown',
                ownerEmail: p.ownerEmail || uMap[p.createdBy]?.email || '-'
            }));

            setProjects(finalProjects);
            setTransactions(finalTransactions);
        } catch (error) {
            console.error(error);
            alert("Failed to load report data");
        } finally {
            setLoadingData(false);
        }
    };

    // --- Filtering Logic ---
    const filteredProjects = projects.filter(p => {
        // Year/Month based on CreatedAt (or CompletedAt? Usually CreatedAt or UpdatedAt logic)
        // Let's use createdAt for filtering Project Period
        const pYear = getYear(p.createdAt);
        const pMonth = getMonth(p.createdAt);

        const matchYear = selectedYear === 0 || pYear === selectedYear;
        const matchMonth = selectedMonth === "all" || pMonth === Number(selectedMonth);
        const matchStatus = selectedStatus === "all" || p.status === selectedStatus;
        const matchOwner = selectedOwner === "all" || p.createdBy === selectedOwner;

        return matchYear && matchMonth && matchStatus && matchOwner;
    });

    const filteredTransactions = transactions.filter(t => {
        // Need Project for Status/Owner check
        const parentProject = projects.find(p => p.id === t.projectId);
        if (!parentProject) return false;

        const tYear = getYear(t.createdAt);
        const tMonth = getMonth(t.createdAt);

        const matchYear = selectedYear === 0 || tYear === selectedYear;
        const matchMonth = selectedMonth === "all" || tMonth === Number(selectedMonth);
        const matchStatus = selectedStatus === "all" || parentProject.status === selectedStatus;
        const matchOwner = selectedOwner === "all" || parentProject.createdBy === selectedOwner;

        return matchYear && matchMonth && matchStatus && matchOwner;
    });

    // --- Summary Stats ---
    // Calculated from filtered TRANSACTIONS for accuracy
    const totalRevenue = filteredTransactions.reduce((sum, t) => sum + Number(t.sellingPrice), 0);
    // Cost logic (simple sum of costs for now, or use accounting logic?)
    // Report usually wants Real Cost.
    // Let's use simple logic: Sum(Cost) directly.
    // Ideally use the calculated `expense` if available.
    // Re-implement calculation logic briefly or trust stored simple Cost?
    // Let's re-calc strict numbers logic from Detail page for consistency
    const totalCost = filteredTransactions.reduce((sum, t) => {
        const baseCost = Number(t.cost);
        let expense = baseCost;
        if (t.isAbsorb && t.expenseWhtRate && t.expenseWhtRate > 0) {
            const tax = baseCost * (t.expenseWhtRate / (100 - t.expenseWhtRate));
            expense += tax;
        }
        return sum + expense;
    }, 0);

    // VAT Collected (Revenue Side)
    const totalVatCollected = filteredTransactions.reduce((sum, t) => {
        return sum + (t.includeVat !== false ? Number(t.sellingPrice) * 0.07 : 0);
    }, 0);

    // WHT Deducted (Revenue Side - money we lost/didn't get)
    const totalWhtDeducted = filteredTransactions.reduce((sum, t) => {
        const parent = projects.find(p => p.id === t.projectId);
        const rate = parent?.whtRate || 0; // Fallback if 0
        // Wait, wht deducted from Revenue depends on Project WHT Rate.
        // We need project whtRate map.
        // Actually t.sellingPrice * rate/100
        // We need to look up project for every transaction.
        return sum + (t.includeWht !== false && parent ? Number(t.sellingPrice) * ((parent.whtRate || 0) / 100) : 0);
    }, 0);

    const netProfit = (totalRevenue - totalWhtDeducted) + totalVatCollected - totalCost; // This is cash flow...
    // Let's stick to "Accounting Profit" = Revenue (Excl VAT) - Cost
    // Total Revenue (Base) - Total Cost (Accounting)
    // Actually, simple Net Profit = SellingPrice - Cost.
    const paddingProfit = filteredTransactions.reduce((sum, t) => sum + (Number(t.sellingPrice) - Number(t.cost)), 0);


    // --- Export ---
    const handleExportCSV = () => {
        if (activeTab === 'project') {
            const data = filteredProjects.map(p => ({
                ProjectName: p.projectName,
                Owner: p.ownerName,
                Status: p.status,
                CreatedDate: formatDate(p.createdAt),
                TotalRevenue: p.totalRevenue || 0,
                TotalCost: p.totalCost || 0,
                NetProfit: p.netProfit || 0,
                ProjectNote: p.note || ""
            }));
            const csv = Papa.unparse(data);
            downloadCSV(csv, "projects_report.csv");
        } else {
            const data = filteredTransactions.map(t => {
                const p = projects.find(proj => proj.id === t.projectId);
                return {
                    Date: formatDate(t.createdAt),
                    Project: p?.projectName || "Unknown",
                    Type: t.type,
                    Description: t.name,
                    Cost: t.cost,
                    SellingPrice: t.sellingPrice,
                    Margin: t.sellingPrice - t.cost,
                    IncludeVAT: t.includeVat ? "Yes" : "No",
                    IncludeWHT: t.includeWht ? "Yes" : "No",
                    TransactionNote: t.note || "",
                    ProjectNote: p?.note || ""
                };
            });
            const csv = Papa.unparse(data);
            downloadCSV(csv, "transactions_report.csv");
        }
    };

    const downloadCSV = (csv: string, filename: string) => {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    if (loading || loadingData) return <div className="p-10 text-center">กำลังโหลดข้อมูลรายงาน...</div>;

    const uniqueOwners = Array.from(new Set(projects.map(p => p.createdBy))).map(uid => ({
        uid,
        name: usersMap[uid]?.displayName || "Unknown"
    }));

    return (
        <div className="min-h-screen bg-gray-50 py-8">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                    <div>
                        <Link href="/" className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-900 transition-colors flex items-center gap-1 text-sm font-medium mb-2">&larr; กลับหน้าหลัก</Link>
                        <h1 className="text-3xl font-semibold text-gray-900 tracking-tight">รายงานสรุป (Financial Report)</h1>
                    </div>
                    <button
                        onClick={handleExportCSV}
                        className="w-full sm:w-auto bg-green-600 text-white px-6 py-2.5 rounded-xl shadow-md hover:bg-green-700 flex items-center justify-center gap-2 text-sm font-medium transition-all active:scale-95"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                        ส่งออก CSV (Export)
                    </button>
                </div>

                {/* Filters */}
                <div className="bg-white p-6 rounded-2xl shadow-xl border border-gray-200 mb-8">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">ปี (Year)</label>
                            <select
                                className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                                value={selectedYear}
                                onChange={(e) => setSelectedYear(Number(e.target.value))}
                            >
                                <option value={0}>ทั้งหมด</option>
                                <option value={2024}>2024</option>
                                <option value={2025}>2025</option>
                                <option value={2026}>2026</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">เดือน (Month)</label>
                            <select
                                className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                                value={selectedMonth}
                                onChange={(e) => setSelectedMonth(e.target.value)}
                            >
                                <option value="all">ทั้งหมด</option>
                                {["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."].map((m, i) => (
                                    <option key={i} value={i}>{m}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">สถานะ (Status)</label>
                            <select
                                className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                                value={selectedStatus}
                                onChange={(e) => setSelectedStatus(e.target.value)}
                            >
                                <option value="all">ทั้งหมด</option>
                                <option value="completed">เสร็จสิ้น</option>
                                <option value="pending">รอโอน</option>
                                <option value="draft">ร่าง</option>
                            </select>
                        </div>
                        {(role === 'super_admin' || role === 'finance') && (
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">เจ้าของ (Owner)</label>
                                <select
                                    className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                                    value={selectedOwner}
                                    onChange={(e) => setSelectedOwner(e.target.value)}
                                >
                                    <option value="all">ทั้งหมด</option>
                                    {uniqueOwners.map(u => (
                                        <option key={u.uid} value={u.uid}>{u.name}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>
                </div>

                {/* Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
                    <div className="bg-white p-6 rounded-2xl shadow-xl border border-gray-100 relative overflow-hidden group">
                        <div className="absolute right-0 top-0 h-full w-1.5 bg-indigo-500"></div>
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest">รายรับรวม (Revenue)</p>
                        <p className="text-3xl font-semibold text-indigo-600 mt-2 tracking-tight">฿{totalRevenue.toLocaleString()}</p>
                    </div>
                    <div className="bg-white p-6 rounded-2xl shadow-xl border border-gray-100 relative overflow-hidden group">
                        <div className="absolute right-0 top-0 h-full w-1.5 bg-red-500"></div>
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest">ต้นทุนรวม (Cost)</p>
                        <p className="text-3xl font-semibold text-red-600 mt-2 tracking-tight">฿{totalCost.toLocaleString()}</p>
                    </div>
                    <div className="bg-white p-6 rounded-2xl shadow-xl border border-gray-100 relative overflow-hidden group">
                        <div className="absolute right-0 top-0 h-full w-1.5 bg-green-500"></div>
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest">กำไรสุทธิ (Net Profit)</p>
                        <p className="text-3xl font-semibold text-green-600 mt-2 tracking-tight">฿{paddingProfit.toLocaleString()}</p>
                        <p className="text-xs text-green-600 mt-2 font-semibold bg-green-50 inline-block px-3 py-1 rounded-full border border-green-100">
                            {totalRevenue ? ((paddingProfit / totalRevenue) * 100).toFixed(1) : 0}% Margin
                        </p>
                    </div>
                    <div className="bg-white p-6 rounded-2xl shadow-xl border border-gray-100 relative overflow-hidden group">
                        <div className="absolute right-0 top-0 h-full w-1.5 bg-yellow-500"></div>
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest">VAT ที่เก็บได้</p>
                        <p className="text-3xl font-semibold text-yellow-600 mt-2 tracking-tight">฿{totalVatCollected.toLocaleString()}</p>
                    </div>
                </div>

                {/* Tabs */}
                <div className="border-b border-gray-200 mb-6 overflow-x-auto">
                    <nav className="-mb-px flex space-x-4 sm:space-x-8 min-w-max">
                        <button
                            onClick={() => setActiveTab('project')}
                            className={`${activeTab === 'project' ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'} py-3 sm:py-4 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-1 sm:gap-2 whitespace-nowrap`}
                        >
                            <svg className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                            </svg>
                            <span className="hidden sm:inline">สรุปรายโปรเจกต์ (Project Summary)</span>
                            <span className="sm:hidden">สรุปรายโปรเจกต์</span>
                        </button>
                        <button
                            onClick={() => setActiveTab('transaction')}
                            className={`${activeTab === 'transaction' ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'} py-3 sm:py-4 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-1 sm:gap-2 whitespace-nowrap`}
                        >
                            <svg className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                            </svg>
                            <span className="hidden sm:inline">รายละเอียดรายการ (Transaction Detail)</span>
                            <span className="sm:hidden">รายละเอียดรายการ</span>
                        </button>
                    </nav>
                </div>

                {/* Tables */}
                <div className="bg-white shadow-xl rounded-2xl border border-gray-200 overflow-hidden">
                    {activeTab === 'project' ? (
                        <>
                            {/* Mobile View: Cards */}
                            <div className="md:hidden divide-y divide-gray-200">
                                {filteredProjects.map((project) => (
                                    <div key={project.id} className="p-4 hover:bg-gray-50">
                                        <Link href={`/project-view?id=${project.id}`} className="block">
                                            <div className="flex justify-between items-start mb-2">
                                                <h3 className="text-sm font-semibold text-gray-900 hover:text-indigo-600">{project.projectName}</h3>
                                                <span className={`px-2.5 py-1 text-[10px] font-bold rounded-full uppercase tracking-wider ${project.status === 'completed'
                                                    ? 'bg-green-100 text-green-800 border border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800'
                                                    : project.status === 'pending'
                                                        ? 'bg-indigo-100 text-indigo-800 border border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-400 dark:border-indigo-800'
                                                        : 'bg-yellow-100 text-yellow-800 border border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-400 dark:border-yellow-800'
                                                    }`}>
                                                    {project.status === 'draft' ? 'Draft' : project.status === 'pending' ? 'รอโอน' : 'เสร็จสิ้น'}
                                                </span>
                                            </div>
                                            <p className="text-xs text-gray-500 mb-3">{project.ownerName}</p>
                                            <div className="grid grid-cols-3 gap-2 text-xs">
                                                <div>
                                                    <p className="text-gray-500">รายรับ</p>
                                                    <p className="font-medium text-gray-900">฿{(project.totalRevenue || 0).toLocaleString()}</p>
                                                </div>
                                                <div>
                                                    <p className="text-gray-500">ต้นทุน</p>
                                                    <p className="font-medium text-gray-900">฿{(project.totalCost || 0).toLocaleString()}</p>
                                                </div>
                                                <div>
                                                    <p className="text-gray-500">กำไร</p>
                                                    <p className="font-medium text-green-600">฿{(project.netProfit || 0).toLocaleString()}</p>
                                                </div>
                                            </div>
                                        </Link>
                                    </div>
                                ))}
                            </div>

                            {/* Desktop View: Table */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead className="bg-gray-50">
                                        <tr>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ชื่อโปรเจกต์ (Project)</th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">เจ้าของ (Owner)</th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">สถานะ (Status)</th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">รายรับ (Revenue)</th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">ต้นทุน (Cost)</th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">กำไร (Profit)</th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y divide-gray-200">
                                        {filteredProjects.map((project) => (
                                            <tr key={project.id} className="hover:bg-gray-50 transition-colors">
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                                                    <Link href={`/project-view?id=${project.id}`} className="hover:text-indigo-600 hover:underline">{project.projectName}</Link>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{project.ownerName}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    <span className={`px-2.5 py-1 inline-flex text-[10px] leading-5 font-bold rounded-full uppercase tracking-wider ${project.status === 'completed'
                                                        ? 'bg-green-100 text-green-800 border border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800'
                                                        : project.status === 'pending'
                                                            ? 'bg-indigo-100 text-indigo-800 border border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-400 dark:border-indigo-800'
                                                            : 'bg-yellow-100 text-yellow-800 border border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-400 dark:border-yellow-800'
                                                        }`}>
                                                        {project.status === 'draft' ? 'Draft' : project.status === 'pending' ? 'รอโอน' : 'เสร็จสิ้น'}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-900">฿{(project.totalRevenue || 0).toLocaleString()}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">฿{(project.totalCost || 0).toLocaleString()}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-medium text-green-600">฿{(project.netProfit || 0).toLocaleString()}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    ) : (
                        <>
                            {/* Mobile View: Cards */}
                            <div className="md:hidden divide-y divide-gray-200">
                                {filteredTransactions.map((t) => {
                                    const p = projects.find(proj => proj.id === t.projectId);
                                    return (
                                        <div key={t.id} className="p-4 hover:bg-gray-50">
                                            <Link href={`/project-view?id=${t.projectId}`} className="block">
                                                <div className="flex justify-between items-start mb-2">
                                                    <h3 className="text-sm font-semibold text-gray-900 hover:text-indigo-600">{p?.projectName || "Unknown"}</h3>
                                                    <span className="text-xs text-gray-500">{formatDate(t.createdAt)}</span>
                                                </div>
                                                <p className="text-xs text-gray-600 mb-3">{t.name}</p>
                                                <div className="grid grid-cols-3 gap-2 text-xs">
                                                    <div>
                                                        <p className="text-gray-500">ต้นทุน</p>
                                                        <p className="font-medium text-red-600">฿{t.cost.toLocaleString()}</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-gray-500">ราคาขาย</p>
                                                        <p className="font-medium text-green-600">฿{t.sellingPrice.toLocaleString()}</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-gray-500">ส่วนต่าง</p>
                                                        <p className="font-medium text-indigo-600">฿{(t.sellingPrice - t.cost).toLocaleString()}</p>
                                                    </div>
                                                </div>
                                            </Link>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Desktop View: Table */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead className="bg-gray-50">
                                        <tr>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">วันที่ (Date)</th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">โปรเจกต์ (Project)</th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">รายการ (Description)</th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">ต้นทุน (Cost)</th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">ราคาขาย (Price)</th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">ส่วนต่าง (Margin)</th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y divide-gray-200">
                                        {filteredTransactions.map((t) => {
                                            const p = projects.find(proj => proj.id === t.projectId);
                                            return (
                                                <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDate(t.createdAt)}</td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 hover:text-indigo-600">
                                                        <Link href={`/project-view?id=${t.projectId}`}>
                                                            {p?.projectName || "Unknown"}
                                                        </Link>
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{t.name}</td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-red-600 font-medium">฿{t.cost.toLocaleString()}</td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-green-600 font-medium">฿{t.sellingPrice.toLocaleString()}</td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-medium text-indigo-600">฿{(t.sellingPrice - t.cost).toLocaleString()}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

