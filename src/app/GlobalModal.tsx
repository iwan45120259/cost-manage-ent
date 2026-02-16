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
    let iconBgClass = "bg-blue-100";
    let iconColorClass = "text-blue-600";
    let buttonColorClass = "bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500";

    if (type === 'success') {
        Icon = CheckCircle;
        iconBgClass = "bg-green-100";
        iconColorClass = "text-green-600";
        buttonColorClass = "bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500";
    } else if (type === 'confirm') {
        if (isDestructive) {
            Icon = TriangleAlert;
            iconBgClass = "bg-red-100";
            iconColorClass = "text-red-600";
            buttonColorClass = "bg-red-600 hover:bg-red-700 focus:ring-red-500";
        } else {
            Icon = HelpCircle;
            iconBgClass = "bg-blue-100";
            iconColorClass = "text-blue-600";
        }
    } else if (type === 'alert') {
        Icon = TriangleAlert;
        iconBgClass = "bg-orange-100";
        iconColorClass = "text-orange-600";
    }

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            {/* Backdrop with blur - solves 'floating' feel */}
            <div
                className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
                onClick={type === 'alert' || type === 'success' ? closeModal : undefined}
            ></div>

            {/* Modal Card */}
            <div className="relative bg-white rounded-xl shadow-2xl transform transition-all sm:max-w-md w-full p-6 text-center z-[101]">
                <div className={`mx-auto flex items-center justify-center h-14 w-14 rounded-full mb-5 ${iconBgClass}`}>
                    <Icon className={`h-8 w-8 ${iconColorClass}`} />
                </div>

                <h3 className="text-xl font-bold text-gray-900 mb-2">
                    {title}
                </h3>

                <div className="mt-2 mb-6">
                    <p className="text-gray-500 text-base leading-relaxed">
                        {message}
                    </p>
                </div>

                <div className={`mt-6 flex ${type === 'confirm' ? 'justify-center gap-3' : 'justify-center'}`}>
                    {type === 'confirm' && (
                        <button
                            type="button"
                            className="inline-flex justify-center w-full rounded-lg border border-gray-300 shadow-sm px-4 py-2.5 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:w-auto sm:text-sm min-w-[100px]"
                            onClick={handleCancel}
                        >
                            {cancelText}
                        </button>
                    )}

                    <button
                        type="button"
                        className={`inline-flex justify-center w-full rounded-lg border border-transparent shadow-sm px-4 py-2.5 text-base font-medium text-white focus:outline-none focus:ring-2 focus:ring-offset-2 ${buttonColorClass} sm:w-auto sm:text-sm min-w-[100px]`}
                        onClick={handleConfirm}
                    >
                        {confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
}
