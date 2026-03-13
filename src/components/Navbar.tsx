"use client";

import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { usePathname } from "next/navigation";
import ThemeToggle from "@/components/ThemeToggle";
import { Menu, X, Settings, LogOut, Trash2 } from "lucide-react";
import { useState, useEffect } from "react";

export default function Navbar() {
    const { user, role, loading, logout } = useAuth();
    const pathname = usePathname();
    const [isMenuOpen, setIsMenuOpen] = useState(false);

    // Close menu when pathname changes
    useEffect(() => {
        setIsMenuOpen(false);
    }, [pathname]);

    // Don't show Navbar on login page or if not logged in
    if (pathname === '/login' || loading || !user) return null;

    return (
        <nav className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md shadow-sm sticky top-0 z-50 transition-colors duration-200 border-b border-gray-100 dark:border-gray-800">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="flex h-16 justify-between items-center">
                    {/* Logo Area */}
                    <div className="flex flex-shrink-0 items-center">
                        <Link href="/" className="flex items-center gap-2 group">
                            <img src="/logo.png" alt="Logo" className="h-9 w-auto rounded-lg shadow-sm group-hover:scale-105 transition-transform" />
                            <div className="flex flex-col">
                                <span className="text-lg font-bold text-indigo-600 dark:text-indigo-400 leading-tight">SOM KROB KID</span>
                                <span className="text-[10px] text-gray-500 dark:text-gray-400 font-bold tracking-wider uppercase">Cost Management</span>
                            </div>
                        </Link>
                    </div>

                    {/* Desktop Navigation Status/Actions */}
                    <div className="hidden md:flex items-center gap-6">
                        <div className="flex flex-col items-end">
                            <span className="text-sm text-gray-700 dark:text-gray-200 font-semibold leading-none mb-1">
                                {user.displayName}
                            </span>
                            <span className="text-[11px] text-gray-500 dark:text-gray-400 font-medium">
                                {role === 'super_admin' ? 'ผู้ดูแลสูงสุด (Super Admin)' :
                                    role === 'finance' ? 'การเงิน (Finance)' :
                                        role === 'owner' ? 'เจ้าของโครงการ (Owner)' :
                                            role === 'pending' ? 'รออนุมัติ (Pending)' : 'ผู้ใช้ทั่วไป (User)'}
                            </span>
                        </div>

                        <div className="flex items-center gap-3 border-l border-gray-200 dark:border-gray-700 pl-6">
                            {role === 'super_admin' && (
                                <>
                                    <Link
                                        href="/settings"
                                        className="p-2 text-gray-500 hover:text-indigo-600 dark:text-gray-400 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-lg transition-all"
                                        title="ตั้งค่า"
                                    >
                                        <Settings className="w-5 h-5" />
                                    </Link>
                                </>
                            )}
                            <ThemeToggle />
                            <button
                                onClick={() => logout()}
                                className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-all"
                            >
                                <LogOut className="w-4 h-4" />
                                <span>ออกจากระบบ</span>
                            </button>
                        </div>
                    </div>

                    {/* Mobile Menu Button */}
                    <div className="flex md:hidden items-center gap-3">
                        <ThemeToggle />
                        <button
                            onClick={() => setIsMenuOpen(!isMenuOpen)}
                            className="p-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                            aria-label="Toggle menu"
                        >
                            {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                        </button>
                    </div>
                </div>
            </div>

            {/* Mobile Menu (Slide-down Drawer) */}
            <div
                className={`md:hidden overflow-hidden transition-all duration-300 ease-in-out bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 ${isMenuOpen ? 'max-h-[300px] opacity-100' : 'max-h-0 opacity-0'
                    }`}
            >
                <div className="px-4 py-6 space-y-6">
                    <div className="flex items-center gap-4 bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl">
                        <div className="h-10 w-10 rounded-full bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold">
                            {user.displayName?.[0] || 'U'}
                        </div>
                        <div className="flex flex-col">
                            <span className="text-base font-bold text-gray-900 dark:text-white">
                                {user.displayName}
                            </span>
                            <span className="text-xs text-gray-500 dark:text-gray-400">
                                {role === 'super_admin' ? 'ผู้ดูแลสูงสุด (Super Admin)' :
                                    role === 'finance' ? 'การเงิน (Finance)' :
                                        role === 'owner' ? 'เจ้าของโครงการ (Owner)' : 'ผู้ใช้ทั่วไป'}
                            </span>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        {role === 'super_admin' && (
                            <>
                                <Link
                                    href="/settings"
                                    className="flex items-center justify-center gap-2 p-3 text-sm font-semibold text-gray-700 dark:text-gray-200 bg-gray-50 dark:bg-gray-800 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-xl transition-all border border-gray-100 dark:border-gray-700"
                                >
                                    <Settings className="w-4 h-4" />
                                    <span>ตั้งค่า</span>
                                </Link>
                            </>
                        )}
                        <button
                            onClick={() => logout()}
                            className={`flex items-center justify-center gap-2 p-3 text-sm font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-xl transition-all border border-red-100 dark:border-red-800 col-span-2`}
                        >
                            <LogOut className="w-4 h-4" />
                            <span>ออกจากระบบ</span>
                        </button>
                    </div>
                </div>
            </div>
        </nav>
    );
}
