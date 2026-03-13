"use client";
import React from 'react';
import { useModal } from '@/context/ModalContext';
import { CheckCircle, TriangleAlert, HelpCircle, Info } from 'lucide-react';

export default function GlobalModal() {
    const { modalState, closeModal } = useModal();
    const { isOpen, type, options } = modalState;

    if (!isOpen) return null;

    const { title, message, confirmText = "ตกลง", cancelText = "ยกเลิก", isDestructive, onConfirm, onCancel } = options;

    const handleConfirm = () => {
        if (onConfirm) onConfirm();
        closeModal();
    };

    const handleCancel = () => {
        if (onCancel) onCancel();
        closeModal();
    };

    // Determine Icon and Color based on type
    let Icon = Info;
    let iconBgClass = "bg-blue-50";
    let iconColorClass = "text-blue-600 dark:text-blue-400";
    let buttonColorClass = "bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500 shadow-md";

    if (type === 'success') {
        Icon = CheckCircle;
        iconBgClass = "bg-green-50";
        iconColorClass = "text-green-600 dark:text-green-400";
    } else if (type === 'confirm') {
        if (isDestructive) {
            Icon = TriangleAlert;
            iconBgClass = "bg-red-50";
            iconColorClass = "text-red-600 dark:text-red-400";
            buttonColorClass = "bg-red-600 hover:bg-red-700 focus:ring-red-500 shadow-md";
        } else {
            Icon = HelpCircle;
            iconBgClass = "bg-blue-50";
            iconColorClass = "text-blue-600 dark:text-blue-400";
        }
    } else if (type === 'alert') {
        Icon = TriangleAlert;
        iconBgClass = "bg-orange-50";
        iconColorClass = "text-orange-600 dark:text-orange-400";
    }

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            {/* Backdrop with enhanced blur */}
            <div
                className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px] transition-opacity"
                onClick={type === 'alert' || type === 'success' ? closeModal : undefined}
            ></div>

            {/* Modal Card - Uses theme variables for bg and border */}
            <div className="relative bg-white border border-gray-200 rounded-2xl shadow-2xl transform transition-all sm:max-w-md w-full p-8 text-center z-[101]">
                <div className={`mx-auto flex items-center justify-center h-16 w-16 rounded-full mb-6 ${iconBgClass} border border-white/10`}>
                    <Icon className={`h-8 w-8 ${iconColorClass}`} />
                </div>

                <h3 className="text-xl font-semibold text-gray-900 mb-3 tracking-tight">
                    {title}
                </h3>

                <div className="mt-2 mb-8">
                    <p className="text-gray-500 text-base leading-relaxed">
                        {message}
                    </p>
                </div>

                <div className={`flex gap-3 ${type === 'confirm' ? 'justify-center' : 'justify-center'}`}>
                    {type === 'confirm' && (
                        <button
                            type="button"
                            className="flex-1 sm:flex-none inline-flex justify-center rounded-xl border border-gray-200 shadow-sm px-6 py-2.5 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:text-sm transition-all"
                            onClick={handleCancel}
                        >
                            {cancelText}
                        </button>
                    )}

                    <button
                        type="button"
                        className={`flex-1 sm:flex-none inline-flex justify-center rounded-xl border border-transparent shadow-sm px-8 py-2.5 text-base font-medium text-white focus:outline-none focus:ring-2 focus:ring-offset-2 ${buttonColorClass} sm:text-sm transition-all active:scale-95`}
                        onClick={handleConfirm}
                    >
                        {confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
}
