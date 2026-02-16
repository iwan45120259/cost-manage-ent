"use client";

import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { auth } from "@/lib/firebase";
import { usePathname } from "next/navigation";
import ThemeToggle from "@/components/ThemeToggle";

export default function Navbar() {
    const { user, role, loading, logout } = useAuth();
    const { theme, toggleTheme } = useTheme();
    const pathname = usePathname();

    // Don't show Navbar on login page
    if (pathname === '/login') return null;

    // Don't show Navbar if user is not logged in (or loading)
    // You might want to show it for public pages, but this app seems private.
    if (loading || !user) return null;

    return (
        <nav className="bg-white shadow-sm">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col md:flex-row h-auto min-h-[4rem] justify-between items-center py-2 md:py-0">
                    <div className="flex w-full md:w-auto justify-center md:justify-start mb-2 md:mb-0">
                        <div className="flex flex-shrink-0 items-center">
                            <Link href="/" className="flex items-center gap-3">
                                <img src="/logo.png" alt="Logo" className="h-10 w-auto rounded-md shadow-sm" />
                                <div className="flex flex-col">
                                    <span className="text-xl font-bold text-indigo-600 leading-tight">SOM KROB KID</span>
                                    <span className="text-xs text-gray-600 font-medium tracking-wider">COST MANAGEMENT</span>
                                </div>
                            </Link>
                        </div>
                    </div>

                    <div className="flex flex-col md:flex-row items-center gap-3 md:gap-4 w-full md:w-auto justify-center md:justify-end">
                        <div className="flex flex-col md:flex-row items-center md:items-baseline gap-1 md:gap-2 text-center md:text-right">
                            <span className="text-sm text-gray-700 font-medium">
                                {user.displayName}
                            </span>
                            <span className="text-xs text-gray-600 font-normal">
                                ({role === 'super_admin' ? 'ผู้ดูแลสูงสุด (Super Admin)' :
                                    role === 'finance' ? 'การเงิน (Finance)' :
                                        role === 'owner' ? 'เจ้าของโครงการ (Owner)' :
                                            role === 'pending' ? 'รออนุมัติ (Pending)' : 'ผู้ใช้ทั่วไป (User)'})
                            </span>
                        </div>
                        {role === 'super_admin' && (
                            <Link
                                href="/settings"
                                className="text-xs md:text-sm font-medium text-indigo-600 hover:text-indigo-800 border border-indigo-200 hover:border-indigo-300 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-md transition-colors flex items-center gap-1"
                            >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                </svg>
                                ตั้งค่า
                            </Link>
                        )}
                        <ThemeToggle />
                        <button
                            onClick={() => logout()}
                            className="text-xs md:text-sm font-medium text-red-600 hover:text-red-800 border border-red-200 hover:border-red-300 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-md transition-colors w-full md:w-auto text-center"
                        >
                            ออกจากระบบ (Logout)
                        </button>
                    </div>
                </div>
            </div>
        </nav>
    );
}
