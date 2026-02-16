"use client";
import { useState, useEffect } from "react";

export interface FilterPreset {
    id: string;
    name: string;
    filters: {
        searchQuery?: string;
        selectedYear?: number;
        selectedMonth?: string;
        selectedStatus?: string;
        selectedOwner?: string;
        dateFrom?: string;
        dateTo?: string;
        minRevenue?: number;
        maxRevenue?: number;
        minCost?: number;
        maxCost?: number;
    };
}

interface AdvancedFiltersProps {
    searchQuery: string;
    setSearchQuery: (value: string) => void;
    selectedYear: number;
    setSelectedYear: (value: number) => void;
    selectedMonth: string;
    setSelectedMonth: (value: string) => void;
    selectedStatus: string;
    setSelectedStatus: (value: string) => void;
    selectedOwner?: string;
    setSelectedOwner?: (value: string) => void;
    showOwnerFilter?: boolean;
    owners?: Array<{ uid: string; name: string }>;
    // Advanced filters
    dateFrom?: string;
    setDateFrom?: (value: string) => void;
    dateTo?: string;
    setDateTo?: (value: string) => void;
    minRevenue?: number;
    setMinRevenue?: (value: number | undefined) => void;
    maxRevenue?: number;
    setMaxRevenue?: (value: number | undefined) => void;
    minCost?: number;
    setMinCost?: (value: number | undefined) => void;
    maxCost?: number;
    setMaxCost?: (value: number | undefined) => void;
    // Preset management
    presetKey: string; // LocalStorage key for presets
}

export default function AdvancedFilters(props: AdvancedFiltersProps) {
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [presets, setPresets] = useState<FilterPreset[]>([]);
    const [selectedPreset, setSelectedPreset] = useState<string>("");
    const [savingPreset, setSavingPreset] = useState(false);
    const [presetName, setPresetName] = useState("");

    // Load presets from LocalStorage
    useEffect(() => {
        const saved = localStorage.getItem(props.presetKey);
        if (saved) {
            try {
                setPresets(JSON.parse(saved));
            } catch (e) {
                console.error("Failed to load presets", e);
            }
        }
    }, [props.presetKey]);

    // Save preset
    const handleSavePreset = () => {
        if (!presetName.trim()) {
            alert("กรุณาใส่ชื่อ Preset");
            return;
        }

        const newPreset: FilterPreset = {
            id: Date.now().toString(),
            name: presetName,
            filters: {
                searchQuery: props.searchQuery,
                selectedYear: props.selectedYear,
                selectedMonth: props.selectedMonth,
                selectedStatus: props.selectedStatus,
                selectedOwner: props.selectedOwner,
                dateFrom: props.dateFrom,
                dateTo: props.dateTo,
                minRevenue: props.minRevenue,
                maxRevenue: props.maxRevenue,
                minCost: props.minCost,
                maxCost: props.maxCost,
            },
        };

        const updated = [...presets, newPreset];
        setPresets(updated);
        localStorage.setItem(props.presetKey, JSON.stringify(updated));
        setPresetName("");
        setSavingPreset(false);
        alert(`✅ บันทึก Preset "${newPreset.name}" เรียบร้อย`);
    };

    // Load preset
    const handleLoadPreset = (presetId: string) => {
        const preset = presets.find((p) => p.id === presetId);
        if (!preset) return;

        const f = preset.filters;
        if (f.searchQuery !== undefined) props.setSearchQuery(f.searchQuery);
        if (f.selectedYear !== undefined) props.setSelectedYear(f.selectedYear);
        if (f.selectedMonth !== undefined) props.setSelectedMonth(f.selectedMonth);
        if (f.selectedStatus !== undefined) props.setSelectedStatus(f.selectedStatus);
        if (f.selectedOwner !== undefined && props.setSelectedOwner) props.setSelectedOwner(f.selectedOwner);
        if (f.dateFrom !== undefined && props.setDateFrom) props.setDateFrom(f.dateFrom);
        if (f.dateTo !== undefined && props.setDateTo) props.setDateTo(f.dateTo);
        if (f.minRevenue !== undefined && props.setMinRevenue) props.setMinRevenue(f.minRevenue);
        if (f.maxRevenue !== undefined && props.setMaxRevenue) props.setMaxRevenue(f.maxRevenue);
        if (f.minCost !== undefined && props.setMinCost) props.setMinCost(f.minCost);
        if (f.maxCost !== undefined && props.setMaxCost) props.setMaxCost(f.maxCost);

        setSelectedPreset(presetId);
    };

    // Delete preset
    const handleDeletePreset = (presetId: string) => {
        if (!confirm("ต้องการลบ Preset นี้หรือไม่?")) return;

        const updated = presets.filter((p) => p.id !== presetId);
        setPresets(updated);
        localStorage.setItem(props.presetKey, JSON.stringify(updated));
        if (selectedPreset === presetId) setSelectedPreset("");
    };

    // Clear all filters
    const handleClearFilters = () => {
        props.setSearchQuery("");
        props.setSelectedYear(0);
        props.setSelectedMonth("all");
        props.setSelectedStatus("all");
        if (props.setSelectedOwner) props.setSelectedOwner("all");
        if (props.setDateFrom) props.setDateFrom("");
        if (props.setDateTo) props.setDateTo("");
        if (props.setMinRevenue) props.setMinRevenue(undefined);
        if (props.setMaxRevenue) props.setMaxRevenue(undefined);
        if (props.setMinCost) props.setMinCost(undefined);
        if (props.setMaxCost) props.setMaxCost(undefined);
        setSelectedPreset("");
    };

    return (
        <div className="bg-white p-4 sm:p-6 rounded-lg shadow-sm border border-gray-200 mb-6">
            {/* Preset Management */}
            <div className="mb-4 flex flex-wrap gap-2 items-center">
                <select
                    value={selectedPreset}
                    onChange={(e) => handleLoadPreset(e.target.value)}
                    className="text-sm border-gray-300 rounded-md shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                >
                    <option value="">-- เลือก Preset --</option>
                    {presets.map((p) => (
                        <option key={p.id} value={p.id}>
                            {p.name}
                        </option>
                    ))}
                </select>

                {selectedPreset && (
                    <button
                        onClick={() => handleDeletePreset(selectedPreset)}
                        className="text-xs text-red-600 hover:text-red-800 px-2 py-1 border border-red-200 rounded"
                    >
                        ลบ Preset
                    </button>
                )}

                <button
                    onClick={() => setSavingPreset(!savingPreset)}
                    className="text-xs text-indigo-600 hover:text-indigo-800 px-2 py-1 border border-indigo-200 rounded"
                >
                    {savingPreset ? "ยกเลิก" : "+ บันทึก Preset"}
                </button>

                <button
                    onClick={handleClearFilters}
                    className="text-xs text-gray-600 hover:text-gray-800 px-2 py-1 border border-gray-200 rounded"
                >
                    ล้างตัวกรอง
                </button>
            </div>

            {/* Save Preset Form */}
            {savingPreset && (
                <div className="mb-4 p-3 bg-indigo-50 rounded-md border border-indigo-200">
                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={presetName}
                            onChange={(e) => setPresetName(e.target.value)}
                            placeholder="ชื่อ Preset"
                            className="flex-1 text-sm border-gray-300 rounded-md shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                        />
                        <button
                            onClick={handleSavePreset}
                            className="bg-indigo-600 text-white px-3 py-1 rounded text-sm hover:bg-indigo-700"
                        >
                            บันทึก
                        </button>
                    </div>
                </div>
            )}

            {/* Basic Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                {/* Search */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">ค้นหา (Search)</label>
                    <input
                        type="text"
                        value={props.searchQuery}
                        onChange={(e) => props.setSearchQuery(e.target.value)}
                        placeholder="ชื่อโปรเจกต์..."
                        className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                    />
                </div>

                {/* Year */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">ปี (Year)</label>
                    <select
                        value={props.selectedYear}
                        onChange={(e) => props.setSelectedYear(Number(e.target.value))}
                        className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                    >
                        <option value={0}>ทั้งหมด</option>
                        <option value={2024}>2024</option>
                        <option value={2025}>2025</option>
                        <option value={2026}>2026</option>
                    </select>
                </div>

                {/* Month */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">เดือน (Month)</label>
                    <select
                        value={props.selectedMonth}
                        onChange={(e) => props.setSelectedMonth(e.target.value)}
                        className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                    >
                        <option value="all">ทั้งหมด</option>
                        {["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."].map((m, i) => (
                            <option key={i} value={i}>
                                {m}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Status */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">สถานะ (Status)</label>
                    <select
                        value={props.selectedStatus}
                        onChange={(e) => props.setSelectedStatus(e.target.value)}
                        className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                    >
                        <option value="all">ทั้งหมด</option>
                        <option value="completed">เสร็จสิ้น</option>
                        <option value="pending">รอโอน</option>
                        <option value="draft">ร่าง</option>
                    </select>
                </div>

                {/* Owner (conditional) */}
                {props.showOwnerFilter && props.setSelectedOwner && (
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">เจ้าของ (Owner)</label>
                        <select
                            value={props.selectedOwner}
                            onChange={(e) => props.setSelectedOwner!(e.target.value)}
                            className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                        >
                            <option value="all">ทั้งหมด</option>
                            {props.owners?.map((o) => (
                                <option key={o.uid} value={o.uid}>
                                    {o.name}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            {/* Advanced Filters Toggle */}
            <button
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="text-sm text-indigo-600 hover:text-indigo-800 flex items-center gap-1 mb-3"
            >
                <svg className={`w-4 h-4 transition-transform ${showAdvanced ? "rotate-90" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
                {showAdvanced ? "ซ่อนตัวกรองขั้นสูง" : "แสดงตัวกรองขั้นสูง"}
            </button>

            {/* Advanced Filters */}
            {showAdvanced && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-4 border-t border-gray-200">
                    {/* Date Range */}
                    {props.setDateFrom && props.setDateTo && (
                        <>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">วันที่เริ่มต้น</label>
                                <input
                                    type="date"
                                    value={props.dateFrom || ""}
                                    onChange={(e) => props.setDateFrom!(e.target.value)}
                                    className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">วันที่สิ้นสุด</label>
                                <input
                                    type="date"
                                    value={props.dateTo || ""}
                                    onChange={(e) => props.setDateTo!(e.target.value)}
                                    className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                                />
                            </div>
                        </>
                    )}

                    {/* Revenue Range */}
                    {props.setMinRevenue && props.setMaxRevenue && (
                        <>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">รายรับขั้นต่ำ (฿)</label>
                                <input
                                    type="number"
                                    value={props.minRevenue || ""}
                                    onChange={(e) => props.setMinRevenue!(e.target.value ? Number(e.target.value) : undefined)}
                                    placeholder="0"
                                    className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">รายรับสูงสุด (฿)</label>
                                <input
                                    type="number"
                                    value={props.maxRevenue || ""}
                                    onChange={(e) => props.setMaxRevenue!(e.target.value ? Number(e.target.value) : undefined)}
                                    placeholder="ไม่จำกัด"
                                    className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                                />
                            </div>
                        </>
                    )}

                    {/* Cost Range */}
                    {props.setMinCost && props.setMaxCost && (
                        <>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">ต้นทุนขั้นต่ำ (฿)</label>
                                <input
                                    type="number"
                                    value={props.minCost || ""}
                                    onChange={(e) => props.setMinCost!(e.target.value ? Number(e.target.value) : undefined)}
                                    placeholder="0"
                                    className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">ต้นทุนสูงสุด (฿)</label>
                                <input
                                    type="number"
                                    value={props.maxCost || ""}
                                    onChange={(e) => props.setMaxCost!(e.target.value ? Number(e.target.value) : undefined)}
                                    placeholder="ไม่จำกัด"
                                    className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm py-2 px-3"
                                />
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
