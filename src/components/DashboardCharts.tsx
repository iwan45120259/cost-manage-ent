"use client";
import React from 'react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
    Cell,
    PieChart,
    Pie
} from 'recharts';
import { useTheme } from "@/context/ThemeContext";

interface ProjectFinancials {
    totalRevenue: number;
    totalCost: number;
    netProfit: number;
    margin: number;
}

interface ProjectData {
    id: string;
    projectName: string;
    status: string;
    financials?: ProjectFinancials;
    totalRevenue?: number;
    totalCost?: number;
    netProfit?: number;
    createdAt?: any;
    updatedAt?: any;
}

interface DashboardChartsProps {
    projects: ProjectData[];
}

export default function DashboardCharts({ projects }: DashboardChartsProps) {
    const { theme } = useTheme();
    const isDark = theme === 'dark';

    // Chart Colors
    const textColor = isDark ? '#9ca3af' : '#6b7280'; // gray-400 : gray-500
    const gridColor = isDark ? '#374151' : '#e5e7eb'; // gray-700 : gray-200
    const tooltipBg = isDark ? '#1f2937' : '#ffffff'; // gray-800 : white
    const tooltipBorder = isDark ? '#374151' : '#e5e7eb'; // gray-700 : gray-200
    const tooltipText = isDark ? '#f3f4f6' : '#111827'; // gray-100 : gray-900

    // --- 1. Monthly Performance (Aggregated by Created Date or just showing top projects?) ---
    // Let's do a simple monthly aggregation based on createdAt (mocking month if needed)
    const monthlyData = React.useMemo(() => {
        const map = new Map<string, { name: string, revenue: number, cost: number, profit: number }>();

        if (!projects) return [];

        projects.forEach(p => {
            if (!p.createdAt) return;
            const date = new Date(p.createdAt.seconds * 1000);
            const monthYear = date.toLocaleDateString("th-TH", { month: "short", year: "2-digit" });

            const current = map.get(monthYear) || { name: monthYear, revenue: 0, cost: 0, profit: 0 };

            // Prefer financials object, fallback to flat fields
            const rev = p.financials?.totalRevenue ?? p.totalRevenue ?? 0;
            const cost = p.financials?.totalCost ?? p.totalCost ?? 0;
            const profit = p.financials?.netProfit ?? p.netProfit ?? 0;

            current.revenue += rev;
            current.cost += cost;
            current.profit += profit;

            map.set(monthYear, current);
        });

        // Convert to array and sort by time ideally (difficult with just strings, but if we trust insertion order or sort by date objects...)
        // For simplicity, let's reverse so newest is right? or typical sort.
        // Let's just return array.
        return Array.from(map.values());
    }, [projects]);


    // --- 2. Top 5 Profitable Projects ---
    const topProjects = React.useMemo(() => {
        if (!projects) return [];
        return [...projects]
            .map(p => ({
                name: p.projectName,
                profit: p.financials?.netProfit ?? p.netProfit ?? 0
            }))
            .sort((a, b) => b.profit - a.profit)
            .slice(0, 5);
    }, [projects]);

    // --- 3. Status Distribution ---
    const statusData = React.useMemo(() => {
        const counts: Record<string, number> = { completed: 0, pending: 0, draft: 0 };
        if (!projects) return [];
        projects.forEach(p => {
            const s = p.status || 'draft';
            if (counts[s] !== undefined) counts[s]++;
            else counts[s] = 1;
        });

        return [
            { name: 'Completed', value: counts.completed, color: '#10B981' }, // Green
            { name: 'Pending', value: counts.pending, color: '#F59E0B' }, // Yellow
            { name: 'Draft', value: counts.draft, color: '#9CA3AF' } // Gray
        ];
    }, [projects]);

    // --- 4. Summary Stats ---
    const summary = React.useMemo(() => {
        if (!projects) return { totalRevenue: 0, totalCost: 0, netProfit: 0, margin: 0 };
        const totalRevenue = projects.reduce((sum, p) => sum + (p.financials?.totalRevenue ?? p.totalRevenue ?? 0), 0);
        const totalCost = projects.reduce((sum, p) => sum + (p.financials?.totalCost ?? p.totalCost ?? 0), 0);
        const netProfit = projects.reduce((sum, p) => sum + (p.financials?.netProfit ?? p.netProfit ?? 0), 0);
        const margin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

        return { totalRevenue, totalCost, netProfit, margin };
    }, [projects]);

    if (!projects || projects.length === 0) return null;

    return (
        <div className="mb-8">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                <div className="bg-white dark:bg-slate-800 p-6 rounded-lg shadow border-l-4 border-indigo-500">
                    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">รายรับรวม (Total Revenue)</p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-white mt-2">฿{summary.totalRevenue.toLocaleString()}</p>
                </div>
                <div className="bg-white dark:bg-slate-800 p-6 rounded-lg shadow border-l-4 border-red-500">
                    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">ต้นทุนรวม (Total Cost)</p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-white mt-2">฿{summary.totalCost.toLocaleString()}</p>
                </div>
                <div className="bg-white dark:bg-slate-800 p-6 rounded-lg shadow border-l-4 border-green-500">
                    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">กำไรสุทธิ (Net Profit)</p>
                    <p className="text-2xl font-bold text-green-600 dark:text-green-400 mt-2">฿{summary.netProfit.toLocaleString()}</p>
                </div>
                <div className="bg-white dark:bg-slate-800 p-6 rounded-lg shadow border-l-4 border-blue-500">
                    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">อัตรากำไร (Margin)</p>
                    <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-2">{summary.margin.toFixed(1)}%</p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Monthly Performance */}
                <div className="bg-white dark:bg-slate-800 p-6 rounded-lg shadow lg:col-span-2">
                    <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">ภาพรวมรายรับ-รายจ่าย (Monthly Performance)</h3>
                    <div className="h-80 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={monthlyData}>
                                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                                <XAxis dataKey="name" stroke={textColor} />
                                <YAxis stroke={textColor} />
                                <Tooltip
                                    formatter={(value: number | undefined) => `฿${(value || 0).toLocaleString()}`}
                                    contentStyle={{ backgroundColor: tooltipBg, borderColor: tooltipBorder, color: tooltipText }}
                                    itemStyle={{ color: tooltipText }}
                                />
                                <Legend />
                                <Bar dataKey="revenue" name="รายรับ" fill="#818cf8" radius={[4, 4, 0, 0]} />
                                <Bar dataKey="cost" name="ต้นทุน" fill="#f87171" radius={[4, 4, 0, 0]} />
                                <Bar dataKey="profit" name="กำไร" fill="#34d399" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Top Projects */}
                <div className="bg-white dark:bg-slate-800 p-6 rounded-lg shadow">
                    <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">5 อันดับโปรเจกต์กำไรสูงสุด</h3>
                    <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={topProjects} layout="vertical" margin={{ left: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                                <XAxis type="number" hide />
                                <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 12, fill: textColor }} stroke={textColor} />
                                <Tooltip
                                    formatter={(value: number | undefined) => `฿${(value || 0).toLocaleString()}`}
                                    contentStyle={{ backgroundColor: tooltipBg, borderColor: tooltipBorder, color: tooltipText }}
                                    itemStyle={{ color: tooltipText }}
                                />
                                <Bar dataKey="profit" name="กำไรสุทธิ" fill="#34d399" radius={[0, 4, 4, 0]}>
                                    {topProjects.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={index === 0 ? '#10B981' : '#34d399'} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Status Distribution */}
                <div className="bg-white dark:bg-slate-800 p-6 rounded-lg shadow">
                    <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">สถานะโปรเจกต์ (Status)</h3>
                    <div className="h-64 w-full flex justify-center">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={statusData}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={60}
                                    outerRadius={80}
                                    paddingAngle={5}
                                    dataKey="value"
                                >
                                    {statusData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.color} />
                                    ))}
                                </Pie>
                                <Tooltip
                                    contentStyle={{ backgroundColor: tooltipBg, borderColor: tooltipBorder, color: tooltipText }}
                                    itemStyle={{ color: tooltipText }}
                                />
                                <Legend />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>
        </div>
    );
}
