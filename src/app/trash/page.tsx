"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { getDeletedProjects, restoreProject, deleteProjectCascade, getSystemSettings } from "@/lib/firestore";
import Link from "next/link";
import { useModal } from "@/context/ModalContext";
import { Trash2, RotateCcw, AlertTriangle, Clock, Search } from "lucide-react";

interface DeletedProject {
    id: string;
    projectName: string;
    projectCode?: string;
    deletedAt: any;
    createdBy: string;
    ownerName?: string;
    ownerEmail?: string;
    deletedBy?: string;
    deletedByEmail?: string;
}

export default function TrashPage() {
    const { user, role, loading } = useAuth();
    const router = useRouter();
    const { showModal } = useModal();
    const [projects, setProjects] = useState<DeletedProject[]>([]);
    const [loadingData, setLoadingData] = useState(true);
    const [autoPurgeDays, setAutoPurgeDays] = useState(30);
    const [searchQuery, setSearchQuery] = useState("");

    useEffect(() => {
        if (!loading && (!user || role === 'pending')) {
            router.push("/");
        }
    }, [user, role, loading, router]);

    useEffect(() => {
        if (user && role && role !== 'pending') {
            loadData();
        }
    }, [user, role]);

    const loadData = async () => {
        setLoadingData(true);
        try {
            const [deletedData, settings] = await Promise.all([
                getDeletedProjects(),
                getSystemSettings()
            ]);

            const currentPurgeDays = settings.autoPurgeDays || 30;
            setAutoPurgeDays(currentPurgeDays);

            // Filter data based on role
            let projectsList = deletedData as DeletedProject[];
            if (role !== 'super_admin' && role !== 'finance' && role !== 'owner') {
                // Restricted view for standard 'user' role
                projectsList = projectsList.filter(p =>
                    p.createdBy === user?.uid ||
                    (user?.email && p.ownerEmail === user.email) ||
                    p.deletedBy === user?.uid ||
                    (user?.email && p.deletedByEmail === user.email)
                );
            }

            // Auto-Purge Trigger: Identify expired items (Only for admin roles)
            const now = new Date();
            const expiredIds: string[] = [];

            if (role === 'super_admin' || role === 'finance') {
                projectsList.forEach((p) => {
                    if (p.deletedAt) {
                        const deleteDate = p.deletedAt.toDate ? p.deletedAt.toDate() : new Date(p.deletedAt.seconds * 1000);
                        const purgeDate = new Date(deleteDate.getTime() + currentPurgeDays * 24 * 60 * 60 * 1000);
                        if (purgeDate < now) {
                            expiredIds.push(p.id);
                        }
                    }
                });
            }

            if (expiredIds.length > 0) {
                console.log(`Auto-purging ${expiredIds.length} expired projects...`);
                await Promise.all(expiredIds.map(id => deleteProjectCascade(id)));
                // Fetch fresh data after purge
                loadData();
            } else {
                setProjects(projectsList);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoadingData(false);
        }
    };

    const handleRestore = async (project: DeletedProject) => {
        showModal('confirm', {
            title: "กู้คืนโปรเจกต์",
            message: `คุณต้องการกู้คืนโปรเจกต์ "${project.projectName}" กลับไปที่แดชบอร์ดใช่หรือไม่?`,
            confirmText: "กู้คืนข้อมูล",
            onConfirm: async () => {
                try {
                    await restoreProject(project.id);
                    setProjects(prev => prev.filter(p => p.id !== project.id));
                    showModal('success', {
                        title: "กู้คืนสำเร็จ",
                        message: "กู้คืนโปรเจกต์และข้อมูลที่เกี่ยวข้องเรียบร้อยแล้ว"
                    });
                } catch (error) {
                    console.error(error);
                    showModal('alert', { title: "ข้อผิดพลาด", message: "ไม่สามารถกู้คืนข้อมูลได้" });
                }
            }
        });
    };

    const handlePermanentDelete = (project: DeletedProject) => {
        showModal('confirm', {
            title: "ลบถาวร (กู้คืนไม่ได้)",
            message: `⚠️ ยืนยันการลบโปรเจกต์ "${project.projectName}" ถาวร?\n\nข้อมูลโปรเจกต์ รายการรับ-จ่าย และรายการโอนเงินทั้งหมดจะถูกลบออกจากฐานข้อมูลและไม่สามารถกู้คืนได้อีก`,
            confirmText: "ลบถาวรทันที",
            isDestructive: true,
            onConfirm: async () => {
                try {
                    await deleteProjectCascade(project.id);
                    setProjects(prev => prev.filter(p => p.id !== project.id));
                    showModal('success', { title: "ลบสำเร็จ", message: "ลบข้อมูลออกจากระบบถาวรเรียบร้อยแล้ว" });
                } catch (error) {
                    console.error(error);
                    showModal('alert', { title: "ข้อผิดพลาด", message: "ไม่สามารถลบข้อมูลได้" });
                }
            }
        });
    };

    const getRemainingDays = (deletedAt: any) => {
        if (!deletedAt) return 0;
        const deleteDate = deletedAt.toDate ? deletedAt.toDate() : new Date(deletedAt.seconds * 1000);
        const purgeDate = new Date(deleteDate.getTime() + autoPurgeDays * 24 * 60 * 60 * 1000);
        const now = new Date();
        const diffTime = purgeDate.getTime() - now.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        return diffDays > 0 ? diffDays : 0;
    };

    const filteredProjects = projects.filter(p =>
        p.projectName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.projectCode?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    if (loading || !user || (role !== 'super_admin' && role !== 'finance' && role !== 'owner' && role !== 'user')) return null;

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-slate-900 py-10 transition-colors duration-200">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                {/* Header */}
                <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
                    <div>
                        <Link href="/" className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-900 transition-colors flex items-center gap-1 text-sm font-medium mb-2">&larr; กลับหน้าหลัก</Link>
                        <h1 className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight flex items-center gap-2">
                            <Trash2 className="w-8 h-8 text-red-500" />
                            ถังขยะ (Trash Bin)
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            รายการโปรเจกต์ที่ถูกลบ จะถูกเก็บไว้ <span className="font-semibold text-indigo-600 dark:text-indigo-400">{autoPurgeDays} วัน</span> ก่อนจะถูกลบถาวร
                        </p>
                    </div>

                    <div className="relative w-full md:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                            type="text"
                            placeholder="ค้นหาโปรเจกต์..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all dark:text-white"
                        />
                    </div>
                </div>

                {/* Main Content */}
                <div className="bg-white dark:bg-slate-800 shadow-xl rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700">
                    {loadingData ? (
                        <div className="p-20 text-center">
                            <div className="animate-spin h-10 w-10 border-4 border-indigo-500 border-t-transparent rounded-full mx-auto mb-4"></div>
                            <p className="text-gray-500 dark:text-gray-400">กำลังโหลดรายการขยะ...</p>
                        </div>
                    ) : filteredProjects.length === 0 ? (
                        <div className="p-20 text-center">
                            <div className="bg-gray-50 dark:bg-slate-900/50 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
                                <Trash2 className="w-10 h-10 text-gray-300 dark:text-gray-600" />
                            </div>
                            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">ไม่มีข้อมูลในถังขยะ</h3>
                            <p className="text-gray-500 dark:text-gray-400 max-w-sm mx-auto">ขณะนี้ไม่มีโปรเจกต์ที่ถูกลบหรือรายการทั้งหมดถูกลบถาวรแล้ว</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200 dark:divide-slate-700">
                                <thead className="bg-gray-50 dark:bg-slate-800/50">
                                    <tr>
                                        <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">โปรเจกต์</th>
                                        <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">ผู้สร้าง</th>
                                        <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">ลบเมื่อ</th>
                                        <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">เหลือเวลา</th>
                                        <th className="px-6 py-4 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">จัดการ</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 dark:divide-slate-700">
                                    {filteredProjects.map((project) => {
                                        const remaining = getRemainingDays(project.deletedAt);
                                        return (
                                            <tr key={project.id} className="hover:bg-gray-50 dark:hover:bg-slate-700/30 transition-colors group">
                                                <td className="px-6 py-4">
                                                    <div className="text-sm font-bold text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                                        {project.projectName}
                                                    </div>
                                                    <div className="text-[10px] font-mono text-gray-400 dark:text-slate-500 mt-1 uppercase">
                                                        {project.projectCode || project.id.substring(0, 8)}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 dark:text-slate-300">
                                                    {project.ownerName || "Unknown"}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 dark:text-slate-300">
                                                    {project.deletedAt?.toDate
                                                        ? project.deletedAt.toDate().toLocaleDateString('th-TH')
                                                        : new Date(project.deletedAt?.seconds * 1000).toLocaleDateString('th-TH')}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className={`flex items-center gap-1.5 text-sm font-semibold ${remaining <= 7 ? 'text-red-500 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                                                        }`}>
                                                        <Clock className="w-4 h-4" />
                                                        {remaining} วัน
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                                                    <div className="flex justify-end gap-2">
                                                        <button
                                                            onClick={() => handleRestore(project)}
                                                            className="p-2 text-green-600 hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-900/30 rounded-lg transition-all"
                                                            title="กู้คืน"
                                                        >
                                                            <RotateCcw className="w-5 h-5" />
                                                        </button>
                                                        <button
                                                            onClick={() => handlePermanentDelete(project)}
                                                            className="p-2 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30 rounded-lg transition-all"
                                                            title="ลบถาวร"
                                                        >
                                                            <Trash2 className="w-5 h-5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Footer Warning */}
                <div className="mt-6 flex items-start gap-3 bg-red-50 dark:bg-red-900/20 p-4 rounded-xl border border-red-100 dark:border-red-900/30">
                    <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                    <div>
                        <h4 className="text-sm font-bold text-red-900 dark:text-red-400">ข้อควรระวัง</h4>
                        <p className="text-xs text-red-700 dark:text-red-400/80 mt-1">
                            รายการที่ถูกลบถาวรจะไม่สามารถกู้คืนกลับมาได้ไม่ว่ากรณีใดๆ และการลบโปรเจกต์จะทำการลบรายการรับ-จ่าย (Transactions) และรายการเงินโอน (Payouts) ทั้งหมดที่เกี่ยวข้องออกแบบเบ็ดเสร็จ (Cascade Delete)
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
