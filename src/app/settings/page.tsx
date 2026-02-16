"use client";
import { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getSystemSettings, updateSystemSettings, SystemSettings } from "@/lib/firestore";
import { exportAllData, downloadBackup, parseBackupFile, importBackupData } from "@/lib/backup";
import { testGeminiConnection, TestResult } from "@/lib/gemini";

export default function SettingsPage() {
    const { user, role, loading } = useAuth();
    const router = useRouter();

    const [settings, setSettings] = useState<SystemSettings>({});
    const [apiKey, setApiKey] = useState("");
    const [showApiKey, setShowApiKey] = useState(false);
    const [aiModel, setAiModel] = useState("gemini-1.5-flash"); // Default
    const [saving, setSaving] = useState(false);

    // Backup State
    const [processing, setProcessing] = useState(false);
    const [backupFile, setBackupFile] = useState<File | null>(null);

    // Test AI State
    const [testingAI, setTestingAI] = useState(false);
    const [testResult, setTestResult] = useState<TestResult | null>(null);

    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

    // Redirect if not authorized
    useEffect(() => {
        if (!loading && (!user || (role !== 'super_admin' && role !== 'owner'))) {
            router.push('/');
        }
    }, [user, role, loading, router]);

    // Load settings
    useEffect(() => {
        async function loadSettings() {
            if (user && (role === 'super_admin' || role === 'owner')) {
                const data = await getSystemSettings();
                setSettings(data);
                if (data.geminiApiKey) {
                    setApiKey(data.geminiApiKey);
                }
                if (data.geminiModel) {
                    setAiModel(data.geminiModel);
                }
            }
        }
        loadSettings();
    }, [user, role]);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;

        setSaving(true);
        setMessage(null);

        try {
            await updateSystemSettings({
                geminiApiKey: apiKey,
                geminiModel: aiModel
            }, user.uid);

            setMessage({ type: 'success', text: 'บันทึกการตั้งค่าเรียบร้อยแล้ว' });
            setTimeout(() => setMessage(null), 3000);
        } catch (error: any) {
            setMessage({ type: 'error', text: `เกิดข้อผิดพลาด: ${error.message}` });
        } finally {
            setSaving(false);
        }
    };

    const handleTestConnection = async () => {
        if (!apiKey) {
            setMessage({ type: 'error', text: 'กรุณาระบุ API Key ก่อนทดสอบ' });
            return;
        }

        setTestingAI(true);
        setTestResult(null);

        // 1. Test selected model
        let result = await testGeminiConnection(apiKey, aiModel);

        if (result.success) {
            setTestResult(result);
        } else {
            // 2. If failed, try fallbacks
            const fallbackModels = [
                'gemini-2.5-flash',
                'gemini-1.5-flash',
                'gemini-pro',
                'gemini-1.5-pro',
                'gemini-2.0-flash-exp'
            ].filter(m => m !== aiModel); // Exclude current model

            let workingFallback = null;

            for (const model of fallbackModels) {
                const fallbackResult = await testGeminiConnection(apiKey, model);
                if (fallbackResult.success) {
                    workingFallback = model;
                    break;
                }
            }

            if (workingFallback) {
                setTestResult({
                    success: false,
                    message: `${result.message}. \n\n🎯 ข้อแนะนำ: ระบบพบว่าโมเดล "${workingFallback}" สามารถใช้งานได้! กรุณาเปลี่ยนชื่อโมเดลเป็น "${workingFallback}"`,
                    model: aiModel
                });
            } else {
                setTestResult(result);
            }
        }

        setTestingAI(false);
    };

    const handleBackup = async () => {
        setProcessing(true);
        try {
            const data = await exportAllData();
            downloadBackup(data);
            setMessage({ type: 'success', text: 'ดาวน์โหลด Backup เรียบร้อยแล้ว' });
            setTimeout(() => setMessage(null), 3000);
        } catch (error: any) {
            setMessage({ type: 'error', text: `Backup ล้มเหลว: ${error.message}` });
        } finally {
            setProcessing(false);
        }
    };

    const handleRestore = async () => {
        if (!backupFile || !user) return;

        if (!confirm('คุณแน่ใจหรือไม่ที่จะกู้คืนข้อมูล? ข้อมูลใหม่จะถูกเพิ่มเข้าไปในระบบ')) {
            return;
        }

        setProcessing(true);
        setMessage(null);

        try {
            const backupData = await parseBackupFile(backupFile);
            const result = await importBackupData(backupData, {
                uid: user.uid,
                displayName: user.displayName,
                email: user.email
            });

            if (result.success) {
                let msg = `กู้คืนสำเร็จ! Projects: ${result.imported.projects}, Trans: ${result.imported.transactions}`;
                if (result.skipped.projects > 0) {
                    msg += ` (ข้าม ${result.skipped.projects} รายการที่ซ้ำ)`;
                }
                setMessage({ type: 'success', text: msg });
                setBackupFile(null);
            } else {
                setMessage({ type: 'error', text: `เกิดข้อผิดพลาด: ${result.errors.join(', ')}` });
            }
        } catch (error: any) {
            setMessage({ type: 'error', text: `Restore ล้มเหลว: ${error.message}` });
        } finally {
            setProcessing(false);
        }
    };

    if (loading) {
        return <div className="flex h-screen items-center justify-center">กำลังโหลด...</div>;
    }

    if (!user || (role !== 'super_admin' && role !== 'owner')) {
        return null;
    }

    return (
        <div className="min-h-screen bg-gray-50 py-8">
            <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8">
                {/* Header */}
                <div className="mb-6">
                    <Link href="/" className="text-indigo-600 hover:text-indigo-900">&larr; กลับหน้าหลัก</Link>
                    <h1 className="text-3xl font-bold text-gray-900 mt-2">ตั้งค่าระบบ (Settings)</h1>
                    <p className="text-sm text-gray-600 mt-1">จัดการการตั้งค่ารวมของระบบ</p>
                </div>

                <div className="bg-white shadow rounded-lg overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
                        <h2 className="text-lg font-medium text-gray-900">AI Configuration</h2>
                        <p className="text-sm text-gray-600">ตั้งค่าการเชื่อมต่อกับ AI Service</p>
                    </div>

                    <form onSubmit={handleSave} className="p-6 space-y-6">
                        <div>
                            <label htmlFor="apiKey" className="block text-sm font-medium text-gray-700 mb-1">
                                Google Gemini API Key
                            </label>

                            <div className="relative rounded-md shadow-sm">
                                <input
                                    type={showApiKey ? "text" : "password"}
                                    id="apiKey"
                                    value={apiKey}
                                    onChange={(e) => setApiKey(e.target.value)}
                                    placeholder="AIzs..."
                                    className="block w-full rounded-md border-gray-300 pr-10 focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowApiKey(!showApiKey)}
                                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 hover:text-gray-600 focus:outline-none"
                                >
                                    {showApiKey ? (
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                                        </svg>
                                    ) : (
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                        </svg>
                                    )}
                                </button>
                            </div>
                            <p className="mt-2 text-xs text-gray-500">
                                ใช้สำหรับการวิเคราะห์ข้อมูล Import (Smart Import).
                                <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-indigo-600 hover:text-indigo-500 ml-1">
                                    รับ API Key ฟรีที่นี่
                                </a>
                            </p>
                        </div>

                        <label htmlFor="aiModel" className="block text-sm font-medium text-gray-700 mb-1">
                            AI Model Name (เลือกโมเดล)
                        </label>
                        <div className="flex gap-2">
                            <select
                                id="aiModelSelect"
                                value={["gemini-2.5-flash", "gemini-2.0-flash-lite-001", "gemini-1.5-flash", "gemini-1.5-pro", "gemini-pro"].includes(aiModel) ? aiModel : "custom"}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    if (val !== "custom") {
                                        setAiModel(val);
                                    } else {
                                        // Keep current value but switch to custom mode conceptually
                                    }
                                }}
                                className="block w-1/2 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border"
                            >
                                <option value="gemini-2.5-flash">Gemini 2.5 Flash (ใหม่! แนะนำ)</option>
                                <option value="gemini-2.0-flash-lite-001">Gemini 2.0 Flash Lite (ฟรี & เร็ว)</option>
                                <option value="gemini-1.5-flash">Gemini 1.5 Flash (มาตรฐาน)</option>
                                <option value="gemini-1.5-pro">Gemini 1.5 Pro (ฉลาดที่สุด)</option>
                                <option value="gemini-pro">Gemini 1.0 Pro (รุ่นเก่า)</option>
                                <option value="custom">กำหนดเอง (Custom)...</option>
                            </select>

                            <input
                                type="text"
                                id="aiModel"
                                value={aiModel}
                                onChange={(e) => setAiModel(e.target.value)}
                                placeholder="ใส่ชื่อโมเดล เช่น gemini-2.0-flash"
                                className={`block w-1/2 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border ${["gemini-2.5-flash", "gemini-2.0-flash-lite-001", "gemini-1.5-flash", "gemini-1.5-pro", "gemini-pro"].includes(aiModel) ? 'bg-gray-100 text-gray-500' : ''}`}
                                readOnly={["gemini-2.5-flash", "gemini-2.0-flash-lite-001", "gemini-1.5-flash", "gemini-1.5-pro", "gemini-pro"].includes(aiModel)}
                            />
                        </div>
                        <p className="mt-2 text-xs text-gray-500">
                            แนะนำให้ใช้ <strong>Gemini 2.0 Flash Lite</strong> สำหรับ API Key ทั่วไป
                        </p>

                        {/* Test Connection Button */}
                        <div>
                            <button
                                type="button"
                                onClick={handleTestConnection}
                                disabled={testingAI || !apiKey}
                                className="inline-flex items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                            >
                                {testingAI ? (
                                    <>
                                        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-gray-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                        กำลังทดสอบการเชื่อมต่อ...
                                    </>
                                ) : (
                                    <>
                                        <svg className="mr-2 h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                                        </svg>
                                        ทดสอบการเชื่อมต่อ (Test Connection)
                                    </>
                                )}
                            </button>

                            {testResult && (
                                <div className={`mt-4 p-4 rounded-md ${testResult.success ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
                                    <h4 className={`text-sm font-bold ${testResult.success ? 'text-green-800' : 'text-red-800'}`}>
                                        {testResult.success ? '✅ การเชื่อมต่อสำเร็จ' : '❌ การเชื่อมต่อล้มเหลว'}
                                    </h4>
                                    <p className={`mt-1 text-sm whitespace-pre-wrap ${testResult.success ? 'text-green-700' : 'text-red-700'}`}>
                                        {testResult.message}
                                    </p>
                                    {!testResult.success && (
                                        <p className="mt-2 text-xs text-gray-500">
                                            ตรวจสอบ API Key, ชื่อ Model, หรือโควต้าการใช้งานของคุณ
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>

                        {message && (
                            <div className={`p-4 rounded-md ${message.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                                {message.text}
                            </div>
                        )}

                        <div className="flex justify-end pt-4">
                            <button
                                type="submit"
                                disabled={saving}
                                className="inline-flex justify-center rounded-md border border-transparent bg-indigo-600 py-2 px-4 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50"
                            >
                                {saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่า"}
                            </button>
                        </div>
                    </form>
                </div>

                {/* Backup & Restore Section */}
                <div className="mt-8 bg-white shadow rounded-lg overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
                        <h2 className="text-lg font-medium text-gray-900">Backup & Restore</h2>
                        <p className="text-sm text-gray-600">จัดการข้อมูลสำรองของระบบ</p>
                    </div>

                    <div className="p-6 space-y-6">
                        {/* Backup */}
                        <div className="flex items-center justify-between p-4 bg-blue-50 rounded-lg">
                            <div>
                                <h3 className="text-sm font-medium text-blue-900">สำรองข้อมูล (Backup)</h3>
                                <p className="text-xs text-blue-700 mt-1">ดาวน์โหลดข้อมูลทั้งหมดเป็นไฟล์ JSON</p>
                            </div>
                            <button
                                onClick={handleBackup}
                                disabled={processing}
                                className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 flex items-center gap-2 disabled:opacity-50"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                </svg>
                                {processing ? 'Admin Only...' : 'Download Backup'}
                            </button>
                        </div>

                        <div className="border-t border-gray-200 pt-6">
                            <h3 className="text-sm font-medium text-gray-900 mb-4">กู้คืนข้อมูล (Restore)</h3>

                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm text-gray-700 mb-2">
                                        เลือกไฟล์ Backup (.json)
                                    </label>
                                    <input
                                        type="file"
                                        accept=".json"
                                        onChange={(e) => setBackupFile(e.target.files?.[0] || null)}
                                        className="block w-full text-sm text-gray-500
                                            file:mr-4 file:py-2 file:px-4
                                            file:rounded-md file:border-0
                                            file:text-sm file:font-semibold
                                            file:bg-indigo-50 file:text-indigo-700
                                            hover:file:bg-indigo-100"
                                    />
                                </div>

                                {backupFile && (
                                    <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4">
                                        <div className="flex">
                                            <div className="flex-shrink-0">
                                                <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                                                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                                </svg>
                                            </div>
                                            <div className="ml-3">
                                                <h3 className="text-sm font-medium text-yellow-800">คำเตือน</h3>
                                                <div className="mt-2 text-sm text-yellow-700">
                                                    <p>
                                                        การกู้คืนข้อมูลจะเพิ่มข้อมูลใหม่เข้าไปในระบบ ข้อมูลเดิมที่มีอยู่จะไม่ถูกลบ
                                                        แต่อาจเกิดข้อมูลซ้ำซ้อนได้หากไฟล์ Backup มาจากแหล่งเดียวกัน
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                <div className="flex justify-end">
                                    <button
                                        onClick={handleRestore}
                                        disabled={!backupFile || processing}
                                        className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                                    >
                                        {processing ? (
                                            <>
                                                <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24">
                                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                                </svg>
                                                กำลังกู้คืน...
                                            </>
                                        ) : (
                                            'เริ่มกู้คืนข้อมูล'
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
