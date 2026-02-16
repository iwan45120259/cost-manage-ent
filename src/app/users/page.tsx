"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { getAllUsers, updateUserRole, deleteUserProfile } from "@/lib/firestore";
import Link from "next/link";
import { auth } from "@/lib/firebase";
import { useModal } from "@/context/ModalContext";

interface UserProfile {
    uid: string;
    displayName: string;
    email: string;
    role: string;
    createdAt?: any;
}

export default function UsersPage() {
    const { user, role, loading } = useAuth();
    const router = useRouter();
    const { showModal } = useModal();
    const [users, setUsers] = useState<UserProfile[]>([]);
    const [loadingUsers, setLoadingUsers] = useState(true);

    useEffect(() => {
        if (!loading) {
            if (!user) {
                router.push("/login");
            } else if (role !== 'super_admin') {
                router.push("/"); // Redirect if not super_admin
            }
        }
    }, [user, role, loading, router]);

    useEffect(() => {
        if (role === 'super_admin') {
            fetchUsers();
        }
    }, [role]);

    const fetchUsers = async () => {
        setLoadingUsers(true);
        try {
            const data = await getAllUsers();
            // Sort: Pending first, then by name
            const sorted = (data as UserProfile[]).sort((a, b) => {
                if (a.role === 'pending' && b.role !== 'pending') return -1;
                if (a.role !== 'pending' && b.role === 'pending') return 1;
                return a.displayName.localeCompare(b.displayName);
            });
            setUsers(sorted);
        } catch (error) {
            console.error("Error fetching users:", error);
            showModal('alert', { title: 'ผิดพลาด', message: 'ไม่สามารถดึงข้อมูลผู้ใช้งานได้' });
        } finally {
            setLoadingUsers(false);
        }
    };

    const handleRoleChange = (uid: string, newRole: string) => {
        showModal('confirm', {
            title: 'ยืนยันการเปลี่ยนสิทธิ์',
            message: `ต้องการเปลี่ยนสิทธิ์เป็น ${newRole} ใช่หรือไม่?`,
            confirmText: 'ยืนยัน',
            cancelText: 'ยกเลิก',
            onConfirm: async () => {
                try {
                    await updateUserRole(uid, newRole);
                    setUsers(prev => prev.map(u => u.uid === uid ? { ...u, role: newRole } : u));
                } catch (error) {
                    console.error("Error updating role:", error);
                    showModal('alert', { title: 'ผิดพลาด', message: 'เกิดข้อผิดพลาดในการอัปเดตสิทธิ์' });
                }
            }
        });
    };

    const handleDeleteUser = (targetUser: UserProfile) => {
        showModal('confirm', {
            title: 'ยืนยันการลบผู้ใช้งาน',
            message: `คุณแน่ใจหรือไม่ที่จะลบผู้ใช้ ${targetUser.displayName} (${targetUser.email})? \n\nการกระทำนี้ไม่สามารถกู้คืนได้ และผู้ใช้จะเข้าใช้งานไม่ได้ทันที`,
            confirmText: 'ลบผู้ใช้งาน',
            cancelText: 'ยกเลิก',
            isDestructive: true,
            onConfirm: async () => {
                try {
                    await deleteUserProfile(targetUser.uid);
                    setUsers(prev => prev.filter(u => u.uid !== targetUser.uid));
                    showModal('success', { title: 'สำเร็จ', message: 'ลบผู้ใช้งานเรียบร้อยแล้ว' });
                } catch (error) {
                    console.error("Error deleting user:", error);
                    showModal('alert', { title: 'ผิดพลาด', message: 'เกิดข้อผิดพลาดในการลบผู้ใช้งาน' });
                }
            }
        });
    };

    if (loading || (role !== 'super_admin' && !users.length)) {
        return <div className="p-8 text-center text-gray-500">กำลังโหลด...</div>;
    }

    return (
        <div className="min-h-screen bg-gray-50 py-6 sm:py-8">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <Link href="/" className="text-indigo-600 hover:text-indigo-900 flex items-center gap-1 mb-2">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                            </svg>
                            ← กลับหน้า Dashboard
                        </Link>
                        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">จัดการผู้ใช้งาน (User Management)</h1>
                    </div>
                </div>

                <div className="bg-white shadow overflow-hidden sm:rounded-lg">
                    <div className="px-4 py-5 sm:px-6">
                        <h3 className="text-lg leading-6 font-medium text-gray-900">รายชื่อผู้ใช้งานทั้งหมด</h3>
                        <p className="mt-1 max-w-2xl text-sm text-gray-500">จัดการสิทธิ์การเข้าถึงระบบ (Super Admin Only)</p>
                    </div>
                    <div className="border-t border-gray-200">
                        {loadingUsers ? (
                            <div className="p-8 text-center text-gray-500">กำลังโหลดรายชื่อ...</div>
                        ) : (
                            <ul role="list" className="divide-y divide-gray-200">
                                {users.map((u) => (
                                    <li key={u.uid} className={`px-4 py-5 sm:px-6 ${u.role === 'pending' ? 'bg-yellow-50' : ''}`}>
                                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                                            <div className="flex items-center w-full sm:w-auto">
                                                <div className="flex-shrink-0">
                                                    <span className={`inline-flex items-center justify-center h-10 w-10 rounded-full text-white font-bold ${u.role === 'pending' ? 'bg-yellow-500' : 'bg-gray-500'}`}>
                                                        {u.displayName ? u.displayName.charAt(0).toUpperCase() : "?"}
                                                    </span>
                                                </div>
                                                <div className="ml-4 flex-1 min-w-0">
                                                    <div className="text-sm font-medium text-indigo-600 truncate">
                                                        {u.displayName || "No Name"}
                                                        {u.role === 'pending' && <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">New / Pending</span>}
                                                    </div>
                                                    <div className="text-sm text-gray-500 truncate">{u.email}</div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 w-full sm:w-auto">
                                                {u.uid === user?.uid ? (
                                                    <span className="px-3 py-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800 w-full sm:w-auto justify-center">
                                                        YOU ({u.role})
                                                    </span>
                                                ) : (
                                                    <div className="flex items-center gap-2 w-full sm:w-auto">
                                                        <select
                                                            value={u.role}
                                                            onChange={(e) => handleRoleChange(u.uid, e.target.value)}
                                                            className={`block w-full sm:w-auto pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm rounded-md ${u.role === 'super_admin' ? 'text-red-800 font-bold' :
                                                                u.role === 'finance' ? 'text-blue-600 font-bold' :
                                                                    u.role === 'pending' ? 'text-yellow-600' : 'text-gray-900'
                                                                }`}
                                                        >
                                                            <option value="pending">Pending (รออนุมัติ)</option>
                                                            <option value="user">User (ผู้ใช้ทั่วไป)</option>
                                                            <option value="finance">Finance (การเงิน)</option>
                                                            <option value="super_admin">Super Admin (ผู้ดูแลสูงสุด)</option>
                                                            <option value="owner">Project Owner (Legacy)</option>
                                                        </select>
                                                        <button
                                                            onClick={() => handleDeleteUser(u)}
                                                            className="text-red-600 hover:text-red-900 p-2 hover:bg-red-50 rounded-full transition-colors flex-shrink-0"
                                                            title="ลบผู้ใช้งาน"
                                                        >
                                                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                            </svg>
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
