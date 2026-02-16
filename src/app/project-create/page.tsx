"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { createProject } from "@/lib/firestore";
import Link from "next/link";
import { useModal } from "@/context/ModalContext";

export default function CreateProjectPage() {
    const { user, loading } = useAuth();
    const router = useRouter();
    const { showModal } = useModal();
    const [submitting, setSubmitting] = useState(false);
    const [projectName, setProjectName] = useState("");

    useEffect(() => {
        if (!loading && !user) {
            router.push("/login");
        }
    }, [user, loading, router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;
        setSubmitting(true);

        try {
            // Initialize with defaults
            const projectData = {
                projectName,
                status: "draft",
                whtRate: 3, // Default 3%
                profitShareCompany: 30, // Default 30%
                teamAllocations: [] // New schema
            };

            const userData = {
                uid: user.uid,
                displayName: user.displayName || user.email,
                email: user.email
            };

            const projectId = await createProject(projectData, userData);

            showModal('success', {
                title: "สำเร็จ",
                message: `สร้างโปรเจค "${projectName}" เรียบร้อยแล้ว`,
                onConfirm: () => {
                    router.push(`/project-view?id=${projectId}`);
                }
            });

        } catch (error) {
            console.error(error);
            showModal('alert', {
                title: "เกิดข้อผิดพลาด",
                message: "ไม่สามารถสร้างโปรเจกต์ได้ กรุณาลองใหม่อีกครั้ง"
            });
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) return <div className="p-10 text-center">กำลังโหลด...</div>;

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
            <div className="sm:mx-auto sm:w-full sm:max-w-md">
                <h2 className="mt-6 text-center text-2xl font-bold text-gray-900">
                    สร้างโปรเจคใหม่
                </h2>
                <p className="mt-2 text-center text-sm text-gray-600">
                    กรอกเพียงชื่อโปรเจค แล้วไปตั้งค่าต่อข้างใน
                </p>
            </div>

            <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
                <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
                    <form className="space-y-6" onSubmit={handleSubmit}>
                        <div>
                            <label htmlFor="projectName" className="block text-sm font-medium text-gray-700">
                                ชื่อโปรเจค
                            </label>
                            <div className="mt-1">
                                <input
                                    id="projectName"
                                    name="projectName"
                                    type="text"
                                    required
                                    className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm text-gray-900"
                                    value={projectName}
                                    onChange={(e) => setProjectName(e.target.value)}
                                    placeholder="ระบุชื่อโปรเจค"
                                />
                            </div>
                        </div>

                        <div>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:bg-gray-400"
                            >
                                {submitting ? "กำลังสร้าง..." : "สร้างโปรเจค"}
                            </button>
                        </div>
                    </form>
                    <div className="mt-6">
                        <Link href="/" className="w-full flex justify-center py-2 px-4 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50">
                            ยกเลิก / กลับหน้าหลัก
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
