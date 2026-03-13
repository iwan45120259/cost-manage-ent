"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { getProjects, updateUserRole, updateProject, deleteProject, deleteProjectWithValidation, deleteProjectCascade, getAllUsers, softDeleteProject } from "@/lib/firestore";
import Link from "next/link";
import { Timestamp } from "firebase/firestore";
import DashboardCharts from '@/components/DashboardCharts';
import { useModal } from "@/context/ModalContext";
import AdvancedFilters from '@/components/AdvancedFilters';
import { Trash2 } from "lucide-react";

// ... (Interfaces and Helpers remain the same) ...
interface Project {
  createdBy?: string;
  ownerName?: string;
  ownerEmail?: string;
  id: string;
  projectName: string;
  status: string;
  projectDate?: any;  // Firestore Timestamp
  profitShareCompany: number;
  totalRevenue?: number;
  netProfit?: number;
  companyProfit?: number;
  teamProfit?: number;
  createdAt?: any;
  updatedAt?: any;
  completedAt?: any;
  projectCode?: string;
}

const formatDate = (timestamp: any) => {
  if (!timestamp) return "-";
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp.seconds * 1000);
  return date.toLocaleDateString('th-TH', { year: '2-digit', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const getYear = (timestamp: any) => {
  if (!timestamp) return 0;
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp.seconds * 1000);
  return date.getFullYear();
};

const getMonth = (timestamp: any) => {
  if (!timestamp) return -1;
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp.seconds * 1000);
  return date.getMonth();
};

export default function DashboardPage() {
  const { user, role, loading } = useAuth();
  const { showModal } = useModal();
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [usersMap, setUsersMap] = useState<Record<string, any>>({});

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [yearFilter, setYearFilter] = useState<number>(0);
  const [monthFilter, setMonthFilter] = useState("all");
  // Advanced filters
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [minRevenue, setMinRevenue] = useState<number | undefined>(undefined);
  const [maxRevenue, setMaxRevenue] = useState<number | undefined>(undefined);
  const [minCost, setMinCost] = useState<number | undefined>(undefined);
  const [maxCost, setMaxCost] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      if (user.email === 'nateetorn@gmail.com' && role !== 'super_admin') {
        updateUserRole(user.uid, 'super_admin').then(() => {
          window.location.reload();
        });
        return;
      }

      const fetchProjects = async () => {
        try {
          const [projectsData, usersData] = await Promise.all([
            getProjects(),
            getAllUsers()
          ]);
          setProjects(projectsData as Project[]);

          const uMap: Record<string, any> = {};
          usersData.forEach((u: any) => {
            uMap[u.uid] = u;
          });
          setUsersMap(uMap);
        } catch (error) {
          console.error("Failed to fetch data", error);
        } finally {
          setLoadingProjects(false);
        }
      };
      fetchProjects();
    }
  }, [user, role]);

  const handleDeleteProject = async (project: Project, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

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
    confirmMessage += `\n\nโปรเจกต์จะถูกเก็บไว้ในถังขยะและสามารถกู้คืนได้ตามระยะเวลาที่กำหนด`;

    showModal('confirm', {
      title: "ย้ายไปที่ถังขยะ",
      message: confirmMessage,
      confirmText: "ย้ายไปถังขยะ",
      isDestructive: true,
      onConfirm: async () => {
        try {
          await softDeleteProject(project.id, user?.uid, user?.email || undefined);
          setProjects(prev => prev.filter(p => p.id !== project.id));
          showModal('success', {
            title: "ย้ายสำเร็จ",
            message: `ย้ายโปรเจกต์ "${project.projectName}" ไปที่ถังขยะเรียบร้อยแล้ว`
          });
        } catch (error) {
          console.error(error);
          showModal('alert', {
            title: "เกิดข้อผิดพลาด",
            message: "ลบโปรเจกต์ไม่สำเร็จ กรุณาลองใหม่"
          });
        }
      }
    });
  };

  if (loading) return <div className="flex h-screen items-center justify-center">กำลังโหลดข้อมูล...</div>;
  if (!user) return null;

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">

          {/* Pending State */}
          {role === 'pending' && (
            <div className="text-center py-24 bg-white rounded-xl shadow-sm border border-gray-100">
              <div className="mx-auto h-12 w-12 text-yellow-400 mb-4">
                <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h2 className="text-2xl font-semibold text-gray-900 mb-2">รอการอนุมัติ (Waiting for Approval)</h2>
              <p className="text-gray-500 max-w-md mx-auto">
                บัญชีของคุณกำลังรอการตรวจสอบจากผู้ดูแลระบบ กรุณาติดต่อ Admin เพื่อขอสิทธิ์การใช้งาน
              </p>
            </div>
          )}

          {/* Approved Users Content */}
          {role !== 'pending' && (
            <div>
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
                <div>
                  <h2 className="text-2xl font-semibold text-gray-900 tracking-tight">แผงควบคุม (Dashboard)</h2>
                  <p className="text-sm text-gray-500 mt-1">ภาพรวมโครงการและการเงิน</p>
                </div>
                <div className="w-full grid grid-cols-2 sm:flex sm:flex-wrap gap-3">
                  {(role === 'finance' || role === 'super_admin' || role === 'owner') && (
                    <Link href="/report" className="block w-full sm:w-auto">
                      <div className="flex justify-center items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500">
                        <svg className="-ml-1 mr-2 h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        รายงาน
                      </div>
                    </Link>
                  )}
                  {(role === 'finance' || role === 'super_admin') && (
                    <Link href="/finance" className="block w-full sm:w-auto">
                      <div className="flex justify-center items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500">
                        <svg className="-ml-1 mr-2 h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        การเงิน
                      </div>
                    </Link>
                  )}
                  {role === 'super_admin' && (
                    <Link href="/users" className="block w-full sm:w-auto">
                      <div className="flex justify-center items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-gray-600 hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500">
                        <svg className="-ml-1 mr-2 h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                        </svg>
                        ผู้ใช้งาน
                      </div>
                    </Link>
                  )}
                  {role === 'super_admin' && (
                    <Link href="/import" className="block w-full sm:w-auto">
                      <div className="flex justify-center items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500">
                        <svg className="-ml-1 mr-2 h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                        </svg>
                        นำเข้าข้อมูล
                      </div>
                    </Link>
                  )}
                  <Link href="/project-create" className="block w-full sm:w-auto">
                    <div className="flex justify-center items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500">
                      <svg className="-ml-1 mr-2 h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                      </svg>
                      สร้างใหม่
                    </div>
                  </Link>
                  {role && role !== 'pending' && (
                    <Link href="/trash" className="block w-full sm:w-auto">
                      <div className="flex justify-center items-center px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md shadow-sm text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600 dark:hover:text-red-400 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 transition-all">
                        <Trash2 className="-ml-1 mr-2 h-5 w-5 text-gray-400" />
                        ถังขยะ
                      </div>
                    </Link>
                  )}
                </div>
              </div>

              <DashboardCharts projects={projects} />

              {/* Advanced Filters */}
              {(() => {
                const uniqueOwners = Array.from(new Set(projects.map(p => p.createdBy).filter(Boolean))).map(uid => ({
                  uid: uid as string,
                  name: usersMap[uid || '']?.displayName || "Unknown"
                }));

                return (
                  <div className="mt-10">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                      <h3 className="text-lg font-bold leading-6 text-gray-900 dark:text-white flex items-center gap-2 tracking-tight">
                        <svg className="w-5 h-5 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" />
                        </svg>
                        รายการโปรเจกต์ (Projects)
                      </h3>

                      {role && role !== 'pending' && (
                        <Link
                          href="/trash"
                          className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600 dark:hover:text-red-400 rounded-xl transition-all shadow-sm hover:shadow-md group"
                        >
                          <Trash2 className="w-4 h-4 text-gray-400 group-hover:text-red-500 transition-colors" />
                          <span>ถังขยะ (Trash Bin)</span>
                        </Link>
                      )}
                    </div>
                    <AdvancedFilters
                      searchQuery={searchQuery}
                      setSearchQuery={setSearchQuery}
                      selectedYear={yearFilter}
                      setSelectedYear={setYearFilter}
                      selectedMonth={monthFilter}
                      setSelectedMonth={setMonthFilter}
                      selectedStatus={statusFilter}
                      setSelectedStatus={setStatusFilter}
                      selectedOwner={ownerFilter}
                      setSelectedOwner={setOwnerFilter}
                      showOwnerFilter={role === 'super_admin' || role === 'finance'}
                      owners={uniqueOwners}
                      dateFrom={dateFrom}
                      setDateFrom={setDateFrom}
                      dateTo={dateTo}
                      setDateTo={setDateTo}
                      minRevenue={minRevenue}
                      setMinRevenue={setMinRevenue}
                      maxRevenue={maxRevenue}
                      setMaxRevenue={setMaxRevenue}
                      minCost={minCost}
                      setMinCost={setMinCost}
                      maxCost={maxCost}
                      setMaxCost={setMaxCost}
                      presetKey="dashboard-filters"
                    />
                  </div>
                );
              })()}

              <div className="bg-white shadow-xl overflow-hidden sm:rounded-2xl border border-gray-200">
                {loadingProjects ? (
                  <div className="text-center p-12">
                    <svg className="animate-spin h-8 w-8 text-indigo-500 mx-auto mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <p className="text-gray-600">กำลังโหลดโปรเจกต์...</p>
                  </div>
                ) : projects.length === 0 ? (
                  <div className="text-center p-12">
                    <svg className="mx-auto h-12 w-12 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                    </svg>
                    <h3 className="mt-2 text-sm font-medium text-gray-900">ยังไม่มีโปรเจกต์</h3>
                    <p className="mt-1 text-sm text-gray-600">เริ่มต้นด้วยการสร้างโปรเจกต์ใหม่</p>
                    <div className="mt-6">
                      <Link href="/project-create" className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500">
                        <svg className="-ml-1 mr-2 h-5 w-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                          <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
                        </svg>
                        สร้างโปรเจกต์ใหม่
                      </Link>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Desktop View: Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">ชื่อโปรเจกต์ (Project)</th>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">สถานะ (Status)</th>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">การเงิน (Financials)</th>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">วันที่ (Date)</th>
                            <th scope="col" className="relative px-6 py-3"><span className="sr-only">Delete</span></th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {projects.filter(project => {
                            const pYear = getYear(project.createdAt);
                            const pMonth = getMonth(project.createdAt);
                            const matchesSearch = project.projectName.toLowerCase().includes(searchQuery.toLowerCase());
                            const matchesStatus = statusFilter === 'all' || project.status === statusFilter;
                            const matchesOwner = ownerFilter === 'all' || project.createdBy === ownerFilter;
                            const matchesYear = yearFilter === 0 || pYear === yearFilter;
                            const matchesMonth = monthFilter === 'all' || pMonth === Number(monthFilter);

                            // Advanced filters
                            let matchesDateRange = true;
                            if (dateFrom || dateTo) {
                              const projectDate = project.createdAt?.toDate ? project.createdAt.toDate() : new Date(project.createdAt?.seconds * 1000);
                              if (dateFrom) matchesDateRange = matchesDateRange && projectDate >= new Date(dateFrom);
                              if (dateTo) matchesDateRange = matchesDateRange && projectDate <= new Date(dateTo + 'T23:59:59');
                            }

                            const matchesRevenue = (
                              (minRevenue === undefined || (project.totalRevenue || 0) >= minRevenue) &&
                              (maxRevenue === undefined || (project.totalRevenue || 0) <= maxRevenue)
                            );

                            const matchesCost = (
                              (minCost === undefined || ((project.totalRevenue || 0) - (project.netProfit || 0)) >= minCost) &&
                              (maxCost === undefined || ((project.totalRevenue || 0) - (project.netProfit || 0)) <= maxCost)
                            );

                            return matchesSearch && matchesStatus && matchesOwner && matchesYear && matchesMonth && matchesDateRange && matchesRevenue && matchesCost;
                          }).map((project) => (
                            <tr key={project.id} className="hover:bg-gray-50 transition-colors">
                              <td className="px-6 py-4 whitespace-nowrap">
                                <Link href={`/project-view?id=${project.id}`} className="block group">
                                  <div className="text-sm font-semibold text-gray-900 group-hover:text-indigo-600 transition-colors">{project.projectName}</div>
                                  <div className="text-xs text-gray-600 flex items-center gap-1 mt-1">
                                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                    </svg>
                                    {project.ownerName || usersMap[project.createdBy || '']?.displayName || 'Unknown'}
                                  </div>
                                </Link>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className={`px-2.5 py-1 inline-flex text-xs font-semibold rounded-full uppercase tracking-wider ${project.status === 'completed'
                                  ? 'bg-green-100 text-green-800 border border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800'
                                  : project.status === 'pending'
                                    ? 'bg-indigo-100 text-indigo-800 border border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-400 dark:border-indigo-800'
                                    : 'bg-yellow-100 text-yellow-800 border border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-400 dark:border-yellow-800'
                                  }`}>
                                  {project.status === 'draft' ? 'Draft' : project.status === 'pending' ? 'รอโอนเงิน' : 'เสร็จสิ้น'}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm text-gray-900 font-medium">Rev: {Number(project.totalRevenue || 0).toLocaleString()}</div>
                                <div className={`text-xs font-medium mt-1 ${((project.netProfit || 0) / (project.totalRevenue || 1)) > 0 ? 'text-green-600' : 'text-gray-600'}`}>
                                  Profit: {project.totalRevenue ? ((project.netProfit || 0) / project.totalRevenue * 100).toFixed(1) : '0.0'}%
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                                {project.projectDate ? (() => {
                                  const date = project.projectDate.toDate
                                    ? project.projectDate.toDate()
                                    : new Date(project.projectDate.seconds * 1000);
                                  return date.toLocaleDateString('th-TH', {
                                    year: '2-digit',
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  });
                                })() : '-'}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                {(user?.uid === project.createdBy || role === 'super_admin') && (
                                  <button
                                    onClick={(e) => handleDeleteProject(project, e)}
                                    className="text-red-600 hover:text-red-900 p-2 hover:bg-red-50 rounded-full transition-colors"
                                    title="ลบโปรเจกต์"
                                  >
                                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile View: Compact List */}
                    <div className="md:hidden">
                      <ul role="list" className="divide-y divide-gray-200">
                        {projects.filter(project => {
                          const pYear = getYear(project.createdAt);
                          const pMonth = getMonth(project.createdAt);
                          const matchesSearch = project.projectName.toLowerCase().includes(searchQuery.toLowerCase());
                          const matchesStatus = statusFilter === 'all' || project.status === statusFilter;
                          const matchesOwner = ownerFilter === 'all' || project.createdBy === ownerFilter;
                          const matchesYear = yearFilter === 0 || pYear === yearFilter;
                          const matchesMonth = monthFilter === 'all' || pMonth === Number(monthFilter);
                          return matchesSearch && matchesStatus && matchesOwner && matchesYear && matchesMonth;
                        }).map((project) => (
                          <li key={project.id}>
                            <Link href={`/project-view?id=${project.id}`} className="block hover:bg-gray-50 transition-colors">
                              <div className="px-4 py-4 sm:px-6">
                                <div className="flex items-center justify-between">
                                  <div className="truncate max-w-[70%]">
                                    <p className="text-sm font-medium text-indigo-600 truncate">{project.projectName}</p>
                                    <p className="text-xs text-gray-600 mt-1 flex items-center gap-1">
                                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                      </svg>
                                      {project.ownerName || usersMap[project.createdBy || '']?.displayName || 'Unknown'}
                                    </p>
                                  </div>
                                  <div className="ml-2 flex-shrink-0 flex items-center gap-2">
                                    <span className={`px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full uppercase tracking-wider ${project.status === 'completed'
                                      ? 'bg-green-100 text-green-800 border border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800'
                                      : project.status === 'pending'
                                        ? 'bg-indigo-100 text-indigo-800 border border-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-400 dark:border-indigo-800'
                                        : 'bg-yellow-100 text-yellow-800 border border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-400 dark:border-yellow-800'
                                      }`}>
                                      {project.status === 'draft' ? 'Draft' : project.status === 'pending' ? 'รอ' : 'เสร็จ'}
                                    </span>
                                  </div>
                                </div>
                                <div className="mt-2 sm:flex sm:justify-between">
                                  <div className="sm:flex">
                                    <p className="flex items-center text-sm text-gray-600">
                                      Rev: <span className="text-gray-900 font-medium ml-1">{Number(project.totalRevenue || 0).toLocaleString()}</span>
                                    </p>
                                    <p className="mt-2 flex items-center text-sm text-gray-600 sm:mt-0 sm:ml-6">
                                      Profit: <span className={`font-medium ml-1 ${((project.netProfit || 0) / (project.totalRevenue || 1)) > 0 ? 'text-green-600' : 'text-gray-600'}`}>
                                        {project.totalRevenue ? ((project.netProfit || 0) / project.totalRevenue * 100).toFixed(1) : '0.0'}%
                                      </span>
                                    </p>
                                  </div>
                                  <div className="mt-2 flex items-center text-xs text-gray-600 sm:mt-0">
                                    {formatDate(project.createdAt)}
                                  </div>
                                </div>
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
